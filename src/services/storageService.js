import { supabase } from './supabase';

export const PRODUCT_IMAGES_BUCKET = 'product-images';
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

/**
 * Validates a selected image file against allowed formats (JPG, JPEG, PNG, WebP)
 * and maximum size (5 MB).
 */
export function validateProductImageFile(file) {
  if (!file) {
    throw new Error('No image file selected.');
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const mimeOk = ALLOWED_IMAGE_MIME_TYPES.includes(
    String(file.type || '').toLowerCase()
  );
  const extOk = ALLOWED_EXTENSIONS.includes(ext);

  if (!mimeOk && !extOk) {
    throw new Error(
      'Unsupported image format. Please choose a JPG, JPEG, PNG, or WebP image.'
    );
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    throw new Error(
      `Image file is too large (${sizeMb} MB). Maximum allowed size is 5 MB.`
    );
  }

  return true;
}

/**
 * Resolves `products.image_url` (either a full https:// URL or a bucket-relative storage path)
 * into a public HTTPS image URL viewable without customer login.
 */
export function resolveProductImageUrl(imageUrlOrPath) {
  if (!imageUrlOrPath || typeof imageUrlOrPath !== 'string') {
    return '';
  }
  const trimmed = imageUrlOrPath.trim();
  if (!trimmed) return '';

  if (/^(https?:\/\/|\/images\/)/i.test(trimmed)) {
    return trimmed;
  }

  const cleanPath = trimmed.replace(/^\/+/, '').replace(/^product-images\//, '');
  const { data } = supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(cleanPath);

  return data?.publicUrl || '';
}

/**
 * Extracts a storage object path inside `product-images` from a full Supabase public URL,
 * or returns null if the URL is external.
 */
export function extractStoragePathFromUrl(imageUrlOrPath) {
  if (!imageUrlOrPath || typeof imageUrlOrPath !== 'string') return null;
  const trimmed = imageUrlOrPath.trim();
  if (!trimmed) return null;

  if (!/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^\/+/, '').replace(/^product-images\//, '');
  }

  const marker = `/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`;
  const idx = trimmed.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(trimmed.slice(idx + marker.length).split('?')[0]);
}

/**
 * Uploads an image File to the `product-images` Supabase Storage bucket using a safe
 * unique path (`products/<timestamp>-<uuid>-<slug>.<ext>`) to prevent overwrites.
 * Restricted by Storage RLS to verified administrators.
 */
export async function uploadProductImage(file, productHint = '') {
  validateProductImageFile(file);

  const rawExt = (file.name.split('.').pop() || 'jpg')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const ext = ALLOWED_EXTENSIONS.includes(rawExt) ? rawExt : 'jpg';

  const baseSource = productHint || file.name.replace(/\.[^/.]+$/, '');
  const safeSlug = String(baseSource || 'product')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);

  const uniqueSuffix =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);

  const filePath = `products/${Date.now()}-${uniqueSuffix}-${safeSlug || 'item'}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
    });

  if (uploadError) {
    const msg = String(uploadError.message || '');
    if (msg.toLowerCase().includes('bucket not found')) {
      throw new Error(
        'Supabase Storage bucket "product-images" was not found. Apply supabase/migrations/002_public_scanning_images_and_inventory.sql.'
      );
    }
    if (
      msg.toLowerCase().includes('row-level security') ||
      msg.toLowerCase().includes('permission')
    ) {
      throw new Error(
        'Upload blocked by Storage RLS: Only signed-in administrators (role = "admin" in public.profiles) can upload or replace product images.'
      );
    }
    throw new Error(`Image upload failed: ${msg}`);
  }

  const { data } = supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(filePath);

  return {
    path: filePath,
    publicUrl: data.publicUrl,
  };
}

/**
 * Deletes an old image from `product-images` Storage bucket (administrator only).
 * Safe no-op if the URL is external or empty.
 */
export async function deleteProductImageFromStorage(imageUrlOrPath) {
  const storagePath = extractStoragePathFromUrl(imageUrlOrPath);
  if (!storagePath) return;

  await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([storagePath]);
}
