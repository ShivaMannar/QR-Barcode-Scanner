import { supabase } from './supabase';
import { resolveProductImageUrl } from './storageService';

/**
 * Normalizes a QR record whether returned as a single object or an array by PostgREST.
 */
export function extractQrRecord(qrField) {
  if (!qrField) return null;
  if (Array.isArray(qrField)) {
    return qrField.length > 0 ? qrField[0] : null;
  }
  return qrField;
}

/**
 * Normalizes an inventory record whether returned as a single object or an array by PostgREST.
 */
export function extractInventoryQuantity(invField) {
  if (!invField) return 0;
  if (Array.isArray(invField)) {
    return invField.length > 0 ? Number(invField[0]?.quantity ?? 0) : 0;
  }
  return Number(invField.quantity ?? 0);
}

/**
 * Formats a database permission/RLS error into a clear, actionable message
 * without ever substituting fake or mock product data.
 */
export function formatSupabaseError(error, context = 'Database request') {
  if (!error) return null;
  const code = error.code || '';
  const msg = error.message || 'Unknown Supabase error';

  if (code === '42501' || msg.toLowerCase().includes('permission denied')) {
    return `${context} failed: Permission denied (PostgreSQL 42501). Ensure you are signed in with a verified administrator account (role = 'admin' in public.profiles) and have applied supabase/migrations/002_public_scanning_images_and_inventory.sql.`;
  }
  return `${context} failed: ${msg}`;
}

/**
 * Fetch all categories from Supabase: id, name, slug
 */
export async function fetchCategories() {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, slug')
    .order('name', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Fetching categories'));
  }

  return data || [];
}

const PRODUCT_RELATIONAL_SELECT_WITH_INVENTORY = `
  id,
  category_id,
  product_name,
  brand,
  description,
  image_url,
  status,
  categories (
    id,
    name,
    slug
  ),
  product_variants (
    id,
    product_id,
    sku,
    size,
    colour,
    weight,
    unit,
    selling_price,
    qr_codes (
      id,
      variant_id,
      public_token,
      is_active
    ),
    inventory (
      id,
      variant_id,
      quantity,
      updated_at
    )
  )
`;

const PRODUCT_RELATIONAL_SELECT_FALLBACK = `
  id,
  category_id,
  product_name,
  brand,
  description,
  image_url,
  status,
  categories (
    id,
    name,
    slug
  ),
  product_variants (
    id,
    product_id,
    sku,
    size,
    colour,
    weight,
    unit,
    selling_price,
    qr_codes (
      id,
      variant_id,
      public_token,
      is_active
    )
  )
`;

/**
 * Fetch all products with their category, product_variants, qr_codes, and inventory
 * using actual Supabase foreign key relationships.
 */
export async function fetchProducts() {
  let { data, error } = await supabase
    .from('products')
    .select(PRODUCT_RELATIONAL_SELECT_WITH_INVENTORY)
    .order('product_name', { ascending: true });

  // Graceful fallback if migration 002 (inventory table) has not been executed yet
  if (error && String(error.message || '').includes('inventory')) {
    const fallbackRes = await supabase
      .from('products')
      .select(PRODUCT_RELATIONAL_SELECT_FALLBACK)
      .order('product_name', { ascending: true });
    data = fallbackRes.data;
    error = fallbackRes.error;
  }

  if (error) {
    throw new Error(formatSupabaseError(error, 'Fetching products'));
  }

  return (data || []).map(normalizeProductRecord);
}

/**
 * Fetch a single product by ID with its category, variants, QR records, and inventory.
 */
export async function fetchProductById(productId) {
  let { data, error } = await supabase
    .from('products')
    .select(PRODUCT_RELATIONAL_SELECT_WITH_INVENTORY)
    .eq('id', productId)
    .single();

  if (error && String(error.message || '').includes('inventory')) {
    const fallbackRes = await supabase
      .from('products')
      .select(PRODUCT_RELATIONAL_SELECT_FALLBACK)
      .eq('id', productId)
      .single();
    data = fallbackRes.data;
    error = fallbackRes.error;
  }

  if (error) {
    throw new Error(formatSupabaseError(error, 'Fetching product details'));
  }

  return normalizeProductRecord(data);
}

/**
 * Create a new product with variants, permanent QR records, and initial inventory records in Supabase.
 */
export async function createProduct({
  product_name,
  brand,
  category_id,
  description,
  image_url,
  status = 'published',
  variants = [],
}) {
  if (!product_name?.trim()) throw new Error('Product name is required.');
  if (!brand?.trim()) throw new Error('Brand is required.');
  if (!category_id) throw new Error('Category is required.');
  if (!Array.isArray(variants) || variants.length === 0) {
    throw new Error('At least one product variant is required.');
  }

  for (const v of variants) {
    if (!v.sku?.trim()) throw new Error('Each variant must have a unique SKU.');
    const price = Number(v.selling_price);
    if (Number.isNaN(price) || price < 0) {
      throw new Error(`Variant ${v.sku} has an invalid or negative selling price.`);
    }
    const initStock = Number(v.initial_stock ?? 0);
    if (Number.isNaN(initStock) || initStock < 0) {
      throw new Error(`Variant ${v.sku} cannot have negative initial stock.`);
    }
  }

  const normalizedStatus = String(status || 'published').toLowerCase();

  // 1. Insert product
  const { data: createdProduct, error: productError } = await supabase
    .from('products')
    .insert({
      product_name: product_name.trim(),
      brand: brand.trim(),
      category_id,
      description: description?.trim() || null,
      image_url: image_url?.trim() || null,
      status: normalizedStatus,
    })
    .select('id, category_id, product_name, brand, description, image_url, status')
    .single();

  if (productError) {
    throw new Error(formatSupabaseError(productError, 'Creating product'));
  }

  // 2. Insert variants
  const variantPayloads = variants.map((v) => ({
    product_id: createdProduct.id,
    sku: v.sku.trim().toUpperCase(),
    size: v.size?.trim() || null,
    colour: v.colour?.trim() || null,
    weight:
      v.weight !== '' && v.weight !== null && v.weight !== undefined
        ? Number(v.weight)
        : null,
    unit: v.unit?.trim() || null,
    selling_price: Number(v.selling_price),
  }));

  const { data: createdVariants, error: variantsError } = await supabase
    .from('product_variants')
    .insert(variantPayloads)
    .select('id, product_id, sku, size, colour, weight, unit, selling_price');

  if (variantsError) {
    await supabase.from('products').delete().eq('id', createdProduct.id);
    throw new Error(formatSupabaseError(variantsError, 'Creating product variants'));
  }

  // 3. Create one permanent QR record for each created variant
  const qrPayloads = (createdVariants || []).map((v) => ({
    variant_id: v.id,
    public_token: crypto.randomUUID(),
    is_active: true,
  }));

  const { error: qrError } = await supabase.from('qr_codes').insert(qrPayloads);

  if (qrError) {
    await supabase.from('products').delete().eq('id', createdProduct.id);
    throw new Error(formatSupabaseError(qrError, 'Creating permanent QR records'));
  }

  // 4. Initialize inventory records for each created variant
  for (let i = 0; i < (createdVariants || []).length; i += 1) {
    const createdVar = createdVariants[i];
    const requestedInitialStock = Math.max(
      0,
      parseInt(variants[i]?.initial_stock ?? 0, 10) || 0
    );

    await supabase
      .from('inventory')
      .upsert(
        {
          variant_id: createdVar.id,
          quantity: requestedInitialStock,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'variant_id' }
      );
  }

  return createdProduct;
}

/**
 * Update ONLY a product's `image_url` field in `public.products` (used by Admin Image Management).
 * Never creates duplicate products or alters variants/QR tokens.
 */
export async function updateProductImage(productId, imageUrl) {
  const { data, error } = await supabase
    .from('products')
    .update({
      image_url: imageUrl?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', productId)
    .select('id, product_name, brand, image_url, status')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Updating product image URL'));
  }

  return data;
}

/**
 * Update an existing product's metadata.
 */
export async function updateProduct(productId, updates) {
  const payload = {
    product_name: updates.product_name?.trim(),
    brand: updates.brand?.trim(),
    category_id: updates.category_id,
    description: updates.description?.trim() || null,
    image_url: updates.image_url?.trim() || null,
    status: String(updates.status || 'published').toLowerCase(),
  };

  const { data, error } = await supabase
    .from('products')
    .update(payload)
    .eq('id', productId)
    .select('id, category_id, product_name, brand, description, image_url, status')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Updating product'));
  }

  return data;
}

/**
 * Normalizes product record structure from Supabase relational select.
 */
export function normalizeProductRecord(product) {
  if (!product) return null;
  const variants = Array.isArray(product.product_variants)
    ? product.product_variants.map((v) => ({
        ...v,
        selling_price:
          v.selling_price !== null && v.selling_price !== undefined
            ? Number(v.selling_price)
            : 0,
        qr_code: extractQrRecord(v.qr_codes),
        stock_quantity: extractInventoryQuantity(v.inventory),
      }))
    : [];

  return {
    ...product,
    image_url: resolveProductImageUrl(product.image_url),
    category: product.categories || null,
    variants,
    total_stock: variants.reduce(
      (sum, v) => sum + Number(v.stock_quantity || 0),
      0
    ),
  };
}
