import { supabase } from './supabase';
import { formatSupabaseError } from './productService';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Checks whether a string is a valid UUID.
 */
export function isValidUuid(value) {
  if (!value || typeof value !== 'string') return false;
  return UUID_REGEX.test(value.trim());
}

/**
 * Returns the configured base public application URL for QR codes.
 * Prioritizes VITE_PUBLIC_APP_URL so deployed QR labels always encode a public HTTPS domain.
 */
export function getPublicAppBaseUrl() {
  const envUrl = import.meta.env.VITE_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  const browserOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : '';

  // 1. Prefer an explicit non-localhost VITE_PUBLIC_APP_URL (works both locally and in production)
  if (envUrl && !isLocalhostUrl(envUrl)) {
    return envUrl;
  }

  // 2. If running on a deployed public HTTPS domain, prefer window.location.origin over localhost
  if (browserOrigin && !isLocalhostUrl(browserOrigin)) {
    return browserOrigin;
  }

  // 3. Otherwise fall back to envUrl or current browser origin (e.g. local dev)
  if (envUrl) return envUrl;
  if (browserOrigin) return browserOrigin;
  return 'https://your-project.pages.dev';
}

/**
 * Checks whether a QR base URL points to localhost or 127.0.0.1,
 * which cannot be opened from a separate mobile phone.
 */
export function isLocalhostUrl(url = getPublicAppBaseUrl()) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(
    String(url || '').trim()
  );
}

/**
 * Builds the permanent public product URL encoded inside the QR code:
 * https://YOUR-PUBLIC-DOMAIN.com/p/PUBLIC_TOKEN
 * Never alters or regenerates the existing public_token.
 */
export function buildPublicProductUrl(publicToken, customBaseUrl = '') {
  if (!publicToken) return '';
  const baseUrl =
    customBaseUrl && customBaseUrl.trim() !== ''
      ? customBaseUrl.trim().replace(/\/+$/, '')
      : getPublicAppBaseUrl();
  return `${baseUrl}/p/${encodeURIComponent(String(publicToken).trim())}`;
}

/**
 * Fetch all QR code records from Supabase (administrator only).
 */
export async function fetchAllQrCodes() {
  const { data, error } = await supabase
    .from('qr_codes')
    .select('id, variant_id, public_token, is_active');

  if (error) {
    throw new Error(formatSupabaseError(error, 'Fetching QR codes'));
  }

  return data || [];
}

/**
 * Fetch the existing QR record for a specific variant_id (administrator only).
 * Never creates a replacement token if one already exists.
 */
export async function fetchQrByVariantId(variantId) {
  const { data, error } = await supabase
    .from('qr_codes')
    .select('id, variant_id, public_token, is_active')
    .eq('variant_id', variantId)
    .maybeSingle();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Fetching variant QR record'));
  }

  return data || null;
}

/**
 * Public lookup for `/p/:token`.
 * Calls the narrowly scoped database RPC `get_public_product_by_token(p_token UUID)`.
 * Never exposes internal IDs or administrator details, and never reduces stock.
 */
export async function fetchPublicProductByToken(publicToken) {
  const cleanToken = String(publicToken || '').trim();

  if (!cleanToken || !isValidUuid(cleanToken)) {
    return {
      success: false,
      error_code: 'NOT_FOUND',
      message: 'Product not found. Please check the QR code.',
    };
  }

  const { data, error } = await supabase.rpc('get_public_product_by_token', {
    p_token: cleanToken,
  });

  if (error) {
    if (error.code === '22P02') {
      return {
        success: false,
        error_code: 'NOT_FOUND',
        message: 'Product not found. Please check the QR code.',
      };
    }
    throw new Error(formatSupabaseError(error, 'Verifying product QR code'));
  }

  if (!data || !data.success) {
    const code = data?.error_code || 'NOT_FOUND';
    let message = 'Product not found. Please check the QR code.';
    if (code === 'INACTIVE_QR') {
      message = 'This product code is currently unavailable.';
    } else if (code === 'UNPUBLISHED') {
      message = data?.message || 'This product is currently unavailable.';
    } else if (data?.message) {
      message = data.message;
    }

    return {
      success: false,
      error_code: code,
      message,
    };
  }

  return {
    success: true,
    data: normalizePublicProductPayload(data.data),
  };
}

/**
 * Public lookup for Code 128 barcode scanning (`/scanner`).
 * Resolves a variant SKU (e.g. `RICE001-1KG`) to its active permanent QR `public_token`
 * via the secure `get_public_qr_by_sku(p_sku TEXT)` database function.
 */
export async function fetchPublicQrBySku(sku) {
  const cleanSku = String(sku || '').trim();
  if (!cleanSku) {
    return {
      success: false,
      error_code: 'SKU_NOT_FOUND',
      message: 'Please scan or enter a valid barcode SKU.',
    };
  }

  const { data, error } = await supabase.rpc('get_public_qr_by_sku', {
    p_sku: cleanSku,
  });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Looking up barcode SKU'));
  }

  if (!data || !data.success) {
    return {
      success: false,
      error_code: data?.error_code || 'SKU_NOT_FOUND',
      message:
        data?.message ||
        `No product variant found for SKU "${cleanSku}". Please check the barcode.`,
    };
  }

  return {
    success: true,
    data: data.data,
  };
}

function normalizePublicProductPayload(raw) {
  const availableQuantity = Math.max(
    0,
    Number(raw?.available_quantity ?? raw?.available_stock ?? 0) || 0
  );
  const availability =
    raw?.product_availability ||
    (availableQuantity > 0 ? 'In Stock' : 'Out of Stock');

  return {
    product_name: raw?.product_name || '',
    brand: raw?.brand || '',
    description: raw?.description || '',
    image_url: raw?.image_url || '',
    sku: raw?.sku || '',
    size: raw?.size ?? null,
    colour: raw?.colour ?? null,
    weight: raw?.weight ?? null,
    unit: raw?.unit ?? null,
    selling_price: Number(raw?.selling_price ?? 0),
    available_quantity: availableQuantity,
    product_availability: availability,
  };
}
