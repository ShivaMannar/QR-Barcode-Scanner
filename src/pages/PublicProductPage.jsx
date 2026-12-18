import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ShieldCheck,
  AlertTriangle,
  Package,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ScanLine,
} from 'lucide-react';
import { fetchPublicProductByToken } from '../services/qrService';
import { resolveProductImageUrl } from '../services/storageService';
import { formatCurrency } from '../utils/formatters';

/**
 * Customer-facing Public Product Page (`/p/:token`).
 * - Accessible on Android and iPhone browsers without login.
 * - Calls `get_public_product_by_token(p_token UUID)`.
 * - Displays product image, name, brand, description, SKU, size/colour or weight/unit,
 *   current selling price in INR, available quantity, and In Stock / Out of Stock status.
 * - Never reduces stock when scanned, viewed, or refreshed.
 */
export default function PublicProductPage() {
  const { token } = useParams();

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [imageBroken, setImageBroken] = useState(false);

  const loadPublicProduct = useCallback(async () => {
    setLoading(true);
    setError(null);
    setImageBroken(false);
    try {
      const res = await fetchPublicProductByToken(token);
      setResult(res);
    } catch (err) {
      setError(
        err.message || 'Unable to retrieve product details right now. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadPublicProduct();
  }, [loadPublicProduct]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mb-3" />
        <h2 className="text-base font-bold text-slate-900">
          Loading Product Details...
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Verifying QR code and retrieving live product information
        </p>
      </div>
    );
  }

  if (error || !result?.success) {
    const errorCode = result?.error_code;
    let displayMessage =
      error || result?.message || 'Product not found. Please check the QR code.';

    if (!error) {
      if (errorCode === 'INACTIVE_QR') {
        displayMessage = 'This product code is currently unavailable.';
      } else if (errorCode === 'UNPUBLISHED') {
        displayMessage = 'This product is currently unavailable.';
      } else if (errorCode === 'NOT_FOUND') {
        displayMessage = 'Product not found. Please check the QR code.';
      }
    }

    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-5">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">{displayMessage}</h1>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={loadPublicProduct}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
            <Link
              to="/scanner"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span>Open Scanner</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const item = result.data;
  const availableQuantity = Number(item.available_quantity ?? 0);
  const inStock =
    item.product_availability === 'In Stock' || availableQuantity > 0;
  const statusLabel = inStock ? 'In Stock' : 'Out of Stock';
  const imageUrl = resolveProductImageUrl(item.image_url);
  const hasWeight =
    item.weight !== null && item.weight !== undefined && item.weight !== '';

  return (
    <div className="min-h-screen bg-slate-100 py-5 px-4 sm:py-8 flex flex-col items-center">
      {/* Top Bar */}
      <div className="max-w-lg w-full mb-3 flex items-center justify-between">
        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
          SmartQR Product Verification
        </span>
        <Link
          to="/scanner"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-800 text-xs font-semibold shadow-sm hover:bg-slate-50 transition"
        >
          <ScanLine className="w-3.5 h-3.5 text-blue-600" />
          <span>Scan Barcode / QR</span>
        </Link>
      </div>

      {/* Main Product Card */}
      <article className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl shadow-md overflow-hidden">
        {/* Authentic Banner */}
        <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="text-xs font-bold tracking-wide uppercase">
              Verified Product Information
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              inStock
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                : 'bg-red-500/20 text-red-300 border border-red-400/30'
            }`}
          >
            {inStock ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : (
              <XCircle className="w-3 h-3" />
            )}
            <span>{statusLabel}</span>
          </span>
        </div>

        {/* 1. Prominent Product Image */}
        {imageUrl && !imageBroken ? (
          <div className="w-full aspect-square sm:aspect-[4/3] bg-slate-50 border-b border-slate-200 overflow-hidden flex items-center justify-center">
            <img
              src={imageUrl}
              alt={item.product_name}
              onError={() => setImageBroken(true)}
              className="w-full h-full object-contain bg-white"
            />
          </div>
        ) : (
          <div className="w-full h-64 bg-slate-50 border-b border-slate-200 flex flex-col items-center justify-center text-slate-400 p-6 text-center">
            <Package className="w-12 h-12 mb-2 opacity-60" />
            <span className="text-sm font-semibold text-slate-500">
              Product Image Not Uploaded Yet
            </span>
            <span className="text-xs text-slate-400 mt-0.5">
              {item.product_name}
            </span>
          </div>
        )}

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* 2 & 3 & 4. Brand, Product Name & Description */}
          <div>
            {item.brand && (
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                Brand: {item.brand}
              </p>
            )}
            <h1 className="text-2xl font-extrabold text-slate-900 mt-1 leading-tight">
              {item.product_name}
            </h1>
            {item.description && (
              <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                {item.description}
              </p>
            )}
          </div>

          {/* 8, 9 & 10. Selling Price (INR), Available Quantity & Stock Status */}
          <div
            className={`border rounded-xl p-4 flex items-center justify-between gap-4 ${
              inStock
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-red-50/70 border-red-200'
            }`}
          >
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                Price
              </span>
              <div className="text-3xl font-extrabold text-slate-900">
                {formatCurrency(item.selling_price)}
              </div>
            </div>

            <div className="text-right space-y-1">
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  inStock
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {inStock ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                <span>Status: {statusLabel}</span>
              </div>
              <p className="text-sm font-bold text-slate-800">
                Available quantity: {availableQuantity}
              </p>
            </div>
          </div>

          {/* 5, 6 & 7. Product Specifications (SKU, Size/Colour or Weight/Unit) */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Product Specifications
            </h2>

            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-white border border-slate-200/80 rounded-lg p-3 col-span-2 sm:col-span-1">
                <dt className="text-xs text-slate-500">SKU</dt>
                <dd className="font-mono font-bold text-slate-900 mt-0.5 break-all">
                  {item.sku}
                </dd>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-lg p-3 col-span-2 sm:col-span-1">
                <dt className="text-xs text-slate-500">Brand</dt>
                <dd className="font-bold text-slate-900 mt-0.5">
                  {item.brand || '—'}
                </dd>
              </div>

              {item.size && (
                <div className="bg-white border border-slate-200/80 rounded-lg p-3">
                  <dt className="text-xs text-slate-500">Size</dt>
                  <dd className="font-bold text-slate-900 mt-0.5">
                    {item.size}
                  </dd>
                </div>
              )}

              {item.colour && (
                <div className="bg-white border border-slate-200/80 rounded-lg p-3">
                  <dt className="text-xs text-slate-500">Colour</dt>
                  <dd className="font-bold text-slate-900 mt-0.5">
                    {item.colour}
                  </dd>
                </div>
              )}

              {hasWeight && (
                <div className="bg-white border border-slate-200/80 rounded-lg p-3 col-span-2 sm:col-span-1">
                  <dt className="text-xs text-slate-500">Weight</dt>
                  <dd className="font-bold text-slate-900 mt-0.5">
                    {item.weight} {item.unit || ''}
                  </dd>
                </div>
              )}

              <div className="bg-white border border-slate-200/80 rounded-lg p-3">
                <dt className="text-xs text-slate-500">Available quantity</dt>
                <dd className="font-bold text-slate-900 mt-0.5">
                  {availableQuantity}
                </dd>
              </div>
            </dl>
          </div>

          {/* Footer Refresh */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Live verified product record</span>
            <button
              type="button"
              onClick={loadPublicProduct}
              className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Details</span>
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}
