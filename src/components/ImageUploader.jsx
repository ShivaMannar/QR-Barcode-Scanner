import { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Image as ImageIcon,
  X,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  resolveProductImageUrl,
  uploadProductImage,
  validateProductImageFile,
} from '../services/storageService';

/**
 * Reusable Product Image Uploader backed by Supabase Storage (`product-images`).
 * - Supports desktop and mobile image selection (JPG, JPEG, PNG, WebP up to 5 MB).
 * - Shows instant image preview before/during upload and placeholder when empty.
 * - Uploads to Supabase Storage using unique paths and returns the public URL via `onChange`.
 */
export default function ImageUploader({
  imageUrl,
  onChange,
  productName = '',
}) {
  const fileInputRef = useRef(null);
  const [localPreview, setLocalPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [previewError, setPreviewError] = useState(false);

  useEffect(() => {
    return () => {
      if (localPreview) {
        URL.revokeObjectURL(localPreview);
      }
    };
  }, [localPreview]);

  const resolvedUrl = resolveProductImageUrl(imageUrl);
  const displayUrl = localPreview || resolvedUrl;
  const hasExistingImage = Boolean(resolvedUrl);

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      validateProductImageFile(file);
    } catch (validationErr) {
      toast.error(validationErr.message);
      e.target.value = '';
      return;
    }

    if (localPreview) {
      URL.revokeObjectURL(localPreview);
    }
    const previewObjectUrl = URL.createObjectURL(file);
    setLocalPreview(previewObjectUrl);
    setPreviewError(false);
    setUploading(true);

    try {
      const { publicUrl } = await uploadProductImage(file, productName);
      onChange(publicUrl);
      toast.success('Product image uploaded to Supabase Storage!');
    } catch (err) {
      toast.error(err.message || 'Failed to upload product image');
      URL.revokeObjectURL(previewObjectUrl);
      setLocalPreview('');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleClear() {
    if (localPreview) {
      URL.revokeObjectURL(localPreview);
    }
    setLocalPreview('');
    setPreviewError(false);
    onChange('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-3">
      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
        Product Image (Supabase Storage:{' '}
        <code className="font-mono">product-images</code>)
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
        {/* Image Preview or Placeholder */}
        <div className="sm:col-span-4">
          <div className="relative w-full h-40 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center">
            {displayUrl && !previewError ? (
              <>
                <img
                  src={displayUrl}
                  alt={productName || 'Product preview'}
                  onError={() => setPreviewError(true)}
                  className="w-full h-full object-contain bg-white"
                />
                {!uploading && (
                  <button
                    type="button"
                    onClick={handleClear}
                    title="Clear product image"
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            ) : (
              <div className="text-center p-4 text-slate-400">
                <ImageIcon className="w-8 h-8 mx-auto mb-1.5 opacity-60" />
                <span className="text-xs font-semibold text-slate-500 block">
                  Image not uploaded
                </span>
                <span className="text-[11px] text-slate-400">
                  Placeholder shown until uploaded
                </span>
              </div>
            )}

            {uploading && (
              <div className="absolute inset-0 bg-slate-900/65 flex flex-col items-center justify-center text-white text-xs font-semibold gap-1.5">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Uploading to Storage...</span>
              </div>
            )}
          </div>
        </div>

        {/* Upload / Replace Controls */}
        <div className="sm:col-span-8 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition shadow-sm disabled:opacity-50"
            >
              {hasExistingImage ? (
                <RefreshCw className="w-3.5 h-3.5" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {uploading
                  ? 'Uploading...'
                  : hasExistingImage
                  ? 'Replace Image'
                  : 'Upload Image'}
              </span>
            </button>

            {hasExistingImage && !uploading && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Image Ready</span>
              </span>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            Formats: <strong>JPG, JPEG, PNG, WebP</strong> • Max size:{' '}
            <strong>5 MB</strong> • Works on desktop & mobile cameras/galleries.
          </p>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Public Image URL (<code className="font-mono">products.image_url</code>):
            </label>
            <input
              type="url"
              value={imageUrl || ''}
              onChange={(e) => {
                if (localPreview) {
                  URL.revokeObjectURL(localPreview);
                  setLocalPreview('');
                }
                setPreviewError(false);
                onChange(e.target.value);
              }}
              placeholder="https://efchjrdnbtlrmxcnidpf.supabase.co/storage/v1/object/public/product-images/products/..."
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
