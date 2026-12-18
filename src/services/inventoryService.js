import { supabase } from './supabase';
import {
  extractInventoryQuantity,
  extractQrRecord,
  formatSupabaseError,
} from './productService';
import { resolveProductImageUrl } from './storageService';

/**
 * Sample demonstration stock quantities for client demo reference only.
 * Not applied automatically—administrators can apply or edit them at any time in `/inventory`.
 */
export const DEMO_STOCK_REFERENCE_QUANTITIES = {
  'TSH001-M-BLK': 20,
  'TSH001-L-BLK': 15,
  'TSH001-XL-WHT': 10,
  'TSH002-M-BLU': 12,
  'TSH002-L-BLU': 8,
  'RICE001-1KG': 50,
  'RICE001-5KG': 25,
  'FLOUR001-1KG': 40,
};

/**
 * Fetch all variants with their current `inventory` quantity, product metadata, and permanent QR token.
 */
export async function fetchInventoryOverview() {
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
        product_name,
        brand,
        image_url,
        status,
        categories (
          id,
          name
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
    throw new Error(formatSupabaseError(error, 'Fetching inventory records'));
  }

  return (data || []).map((v) => {
    const inv = Array.isArray(v.inventory) ? v.inventory[0] : v.inventory;
    const qr = extractQrRecord(v.qr_codes);
    return {
      variant_id: v.id,
      product_id: v.product_id,
      sku: v.sku,
      size: v.size,
      colour: v.colour,
      weight: v.weight,
      unit: v.unit,
      selling_price: Number(v.selling_price ?? 0),
      product_name: v.products?.product_name || 'Unknown Product',
      brand: v.products?.brand || '',
      category_name: v.products?.categories?.name || 'General',
      image_url: resolveProductImageUrl(v.products?.image_url || ''),
      status: v.products?.status || 'published',
      public_token: qr?.public_token || null,
      quantity: extractInventoryQuantity(v.inventory),
      updated_at: inv?.updated_at || null,
    };
  });
}

/**
 * Set the available stock quantity for a single variant in `public.inventory`.
 * Enforces non-negative whole numbers (`quantity >= 0`).
 */
export async function setVariantStockQuantity(variantId, quantity) {
  if (!variantId) {
    throw new Error('Variant ID is required.');
  }

  const parsed = Number(quantity);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error('Quantity must be a non-negative whole number (0 or greater).');
  }

  const { data, error } = await supabase
    .from('inventory')
    .upsert(
      {
        variant_id: variantId,
        quantity: parsed,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'variant_id' }
    )
    .select('id, variant_id, quantity, updated_at')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Saving variant stock quantity'));
  }

  return data;
}

/**
 * Bulk-save multiple `{ variant_id, quantity }` updates (administrator action).
 */
export async function bulkSetVariantStockQuantities(entries) {
  const payload = entries.map((entry) => {
    const parsed = Number(entry.quantity);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw new Error(
        `Invalid quantity for ${entry.sku || entry.variant_id}: must be a non-negative whole number.`
      );
    }
    return {
      variant_id: entry.variant_id,
      quantity: parsed,
      updated_at: new Date().toISOString(),
    };
  });

  const { data, error } = await supabase
    .from('inventory')
    .upsert(payload, { onConflict: 'variant_id' })
    .select('id, variant_id, quantity, updated_at');

  if (error) {
    throw new Error(formatSupabaseError(error, 'Saving demonstration stock quantities'));
  }

  return data || [];
}
