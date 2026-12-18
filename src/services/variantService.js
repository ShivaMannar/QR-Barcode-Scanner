import { supabase } from './supabase';
import {
  extractInventoryQuantity,
  extractQrRecord,
  formatSupabaseError,
} from './productService';
import { resolveProductImageUrl } from './storageService';

/**
 * Fetch all product variants with their product, QR code record, and inventory stock.
 */
export async function fetchAllVariants() {
  const { data, error } = await supabase
    .from('product_variants')
    .select(`
      id,
      product_id,
      sku,
      size,
      colour,
      weight,
      unit,
      selling_price,
      products (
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
        )
      ),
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
    `)
    .order('sku', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Fetching product variants'));
  }

  return (data || []).map((v) => ({
    ...v,
    selling_price:
      v.selling_price !== null && v.selling_price !== undefined
        ? Number(v.selling_price)
        : 0,
    product: v.products
      ? {
          ...v.products,
          image_url: resolveProductImageUrl(v.products.image_url),
        }
      : null,
    qr_code: extractQrRecord(v.qr_codes),
    stock_quantity: extractInventoryQuantity(v.inventory),
  }));
}

/**
 * Search for a single variant by its exact SKU (case-insensitive) for Code 128 barcode scanning.
 * Retrieves product name, SKU, selling_price, permanent QR token, and current inventory stock.
 */
export async function fetchVariantBySku(sku) {
  const cleanSku = sku?.trim();
  if (!cleanSku) {
    throw new Error('Please enter or scan a valid SKU.');
  }

  let { data, error } = await supabase
    .from('product_variants')
    .select(`
      id,
      product_id,
      sku,
      size,
      colour,
      weight,
      unit,
      selling_price,
      products (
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
        )
      ),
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
    `)
    .ilike('sku', cleanSku)
    .maybeSingle();

  if (error && String(error.message || '').includes('inventory')) {
    const fallbackRes = await supabase
      .from('product_variants')
      .select(`
        id,
        product_id,
        sku,
        size,
        colour,
        weight,
        unit,
        selling_price,
        products (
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
          )
        ),
        qr_codes (
          id,
          variant_id,
          public_token,
          is_active
        )
      `)
      .ilike('sku', cleanSku)
      .maybeSingle();
    data = fallbackRes.data;
    error = fallbackRes.error;
  }

  if (error) {
    throw new Error(formatSupabaseError(error, 'Looking up SKU'));
  }

  if (!data) return null;

  return {
    ...data,
    selling_price:
      data.selling_price !== null && data.selling_price !== undefined
        ? Number(data.selling_price)
        : 0,
    product: data.products
      ? {
          ...data.products,
          image_url: resolveProductImageUrl(data.products.image_url),
        }
      : null,
    qr_code: extractQrRecord(data.qr_codes),
    stock_quantity: extractInventoryQuantity(data.inventory),
  };
}

/**
 * Update a variant's details or selling_price in Supabase.
 * Note: Never changes the permanent QR public_token.
 */
export async function updateVariant(variantId, updates) {
  const price = Number(updates.selling_price);
  if (Number.isNaN(price) || price < 0) {
    throw new Error('Selling price must be a non-negative number.');
  }

  const payload = {
    sku: updates.sku?.trim().toUpperCase(),
    size: updates.size?.trim() || null,
    colour: updates.colour?.trim() || null,
    weight:
      updates.weight !== '' &&
      updates.weight !== null &&
      updates.weight !== undefined
        ? Number(updates.weight)
        : null,
    unit: updates.unit?.trim() || null,
    selling_price: price,
  };

  const { data, error } = await supabase
    .from('product_variants')
    .update(payload)
    .eq('id', variantId)
    .select('id, product_id, sku, size, colour, weight, unit, selling_price')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Updating variant'));
  }

  return data;
}

/**
 * Add a new variant to an existing product, create its permanent QR record, and initialize inventory.
 */
export async function addVariantToProduct(productId, variantInput) {
  if (!variantInput.sku?.trim()) {
    throw new Error('SKU is required.');
  }
  const price = Number(variantInput.selling_price);
  if (Number.isNaN(price) || price < 0) {
    throw new Error('Selling price must be a non-negative number.');
  }

  const { data: createdVariant, error: variantError } = await supabase
    .from('product_variants')
    .insert({
      product_id: productId,
      sku: variantInput.sku.trim().toUpperCase(),
      size: variantInput.size?.trim() || null,
      colour: variantInput.colour?.trim() || null,
      weight:
        variantInput.weight !== '' &&
        variantInput.weight !== null &&
        variantInput.weight !== undefined
          ? Number(variantInput.weight)
          : null,
      unit: variantInput.unit?.trim() || null,
      selling_price: price,
    })
    .select('id, product_id, sku, size, colour, weight, unit, selling_price')
    .single();

  if (variantError) {
    throw new Error(formatSupabaseError(variantError, 'Adding variant'));
  }

  const { data: createdQr, error: qrError } = await supabase
    .from('qr_codes')
    .insert({
      variant_id: createdVariant.id,
      public_token: crypto.randomUUID(),
      is_active: true,
    })
    .select('id, variant_id, public_token, is_active')
    .single();

  if (qrError) {
    await supabase.from('product_variants').delete().eq('id', createdVariant.id);
    throw new Error(
      formatSupabaseError(qrError, 'Creating permanent QR record for variant')
    );
  }

  await supabase
    .from('inventory')
    .upsert(
      { variant_id: createdVariant.id, quantity: 0 },
      { onConflict: 'variant_id' }
    );

  return {
    ...createdVariant,
    qr_code: createdQr,
    stock_quantity: 0,
  };
}
