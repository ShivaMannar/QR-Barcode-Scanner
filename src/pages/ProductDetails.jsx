import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Edit3,
  QrCode,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Save,
  RefreshCw,
  Boxes,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { fetchProductById } from '../services/productService';
import { updateVariant } from '../services/variantService';
import { buildPublicProductUrl } from '../services/qrService';
import { formatCurrency, formatVariantSpec } from '../utils/formatters';
import BarcodeRenderer from '../components/BarcodeRenderer';
import DatabaseErrorBanner from '../components/DatabaseErrorBanner';

export default function ProductDetails() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editingPrices, setEditingPrices] = useState({});
  const [savingVariantId, setSavingVariantId] = useState(null);

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchProductById(id);
      setProduct(data);
      const initialPrices = {};
      (data?.variants || []).forEach((v) => {
        initialPrices[v.id] = v.selling_price;
      });
      setEditingPrices(initialPrices);
    } catch (err) {
      setError(err.message || 'Failed to load product details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  async function handleQuickPriceUpdate(variant) {
    const nextPrice = Number(editingPrices[variant.id]);
    if (Number.isNaN(nextPrice) || nextPrice < 0) {
      toast.error('Selling price cannot be negative.');
      return;
    }

    setSavingVariantId(variant.id);
    try {
      await updateVariant(variant.id, {
        ...variant,
        selling_price: nextPrice,
      });
      toast.success(
        `Updated ${variant.sku} selling price to ${formatCurrency(
          nextPrice
        )}. Existing QR code remains unchanged!`
      );
      await loadProduct();
    } catch (err) {
      toast.error(err.message || 'Failed to update price');
    } finally {
      setSavingVariantId(null);
    }
  }

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm">
        <RefreshCw className="w-7 h-7 text-blue-600 animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-800">
          Loading product details...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          to="/products"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Product List
        </Link>
        <DatabaseErrorBanner error={error} onRetry={loadProduct} />
      </div>
    );
  }

  if (!product) return null;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/products"
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900">
                {product.product_name}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                {product.status || 'published'}
              </span>
            </div>
            <p className="text-sm text-slate-500">
              Brand: <strong className="text-slate-700">{product.brand}</strong>{' '}
              • Category:{' '}
              <strong className="text-slate-700">
                {product.category?.name || 'Uncategorized'}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/inventory"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            <Boxes className="w-4 h-4 text-emerald-600" />
            Manage Stock
          </Link>
          <Link
            to={`/codes?productId=${product.id}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-sm"
          >
            <QrCode className="w-4 h-4" />
            Generate QR & Barcode Labels
          </Link>
          <Link
            to={`/products/${product.id}/edit`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            <Edit3 className="w-4 h-4" />
            Edit Product & Image
          </Link>
        </div>
      </div>

      {/* Product Overview Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="md:col-span-1">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.product_name}
              className="w-full h-48 object-cover rounded-lg border border-slate-200 bg-slate-100"
            />
          ) : (
            <div className="w-full h-48 rounded-lg bg-slate-100 border border-slate-200 flex flex-col items-center justify-center text-slate-400 text-xs font-medium p-4 text-center">
              <span>No Product Image</span>
              <Link
                to={`/products/${product.id}/edit`}
                className="mt-2 text-blue-600 font-semibold hover:underline"
              >
                + Upload via Supabase Storage
              </Link>
            </div>
          )}
        </div>
        <div className="md:col-span-3 space-y-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Product Description
            </h3>
            <p className="text-sm text-slate-700 mt-1 leading-relaxed">
              {product.description || 'No description provided for this product.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-100 text-xs">
            <div>
              <span className="text-slate-400 block">Product ID</span>
              <span className="font-mono text-slate-700 break-all">
                {product.id}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Total Variants</span>
              <span className="font-bold text-slate-900 text-sm">
                {product.variants?.length || 0}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Total Units in Stock</span>
              <span className="font-bold text-emerald-700 text-sm">
                {product.total_stock ?? 0} units
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Category Slug</span>
              <span className="font-mono text-slate-700">
                {product.category?.slug || '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Variants, Live Price Editor, Stock, Permanent QR Token & Barcode Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Product Variants, Stock, Permanent QR Tokens & Code 128 Barcodes
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Updating a variant&apos;s selling price updates the customer scan page (`/p/:token`) immediately without generating a new QR code.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Specifications</th>
                <th className="py-3 px-4">Current Stock</th>
                <th className="py-3 px-4">Selling Price (Live Update)</th>
                <th className="py-3 px-4">Permanent QR Token</th>
                <th className="py-3 px-4">Code 128 Barcode</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {(product.variants || []).map((variant) => {
                const qr = variant.qr_code;
                const publicUrl = qr?.public_token
                  ? buildPublicProductUrl(qr.public_token)
                  : null;
                const stock = Number(variant.stock_quantity ?? 0);

                return (
                  <tr key={variant.id} className="hover:bg-slate-50/70 align-middle">
                    <td className="py-4 px-4">
                      <span className="px-2.5 py-1 rounded bg-slate-100 border border-slate-200 font-mono text-xs font-bold text-slate-900">
                        {variant.sku}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-xs text-slate-700 font-medium">
                      {formatVariantSpec(variant)}
                    </td>

                    <td className="py-4 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          stock === 0
                            ? 'bg-red-100 text-red-800'
                            : stock <= 5
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {stock} units
                      </span>
                    </td>

                    <td className="py-4 px-4">
                      <div className="flex items-center gap-2 max-w-[200px]">
                        <div className="relative flex-1">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={
                              editingPrices[variant.id] ?? variant.selling_price
                            }
                            onChange={(e) =>
                              setEditingPrices((prev) => ({
                                ...prev,
                                [variant.id]: e.target.value,
                              }))
                            }
                            className="w-full pl-6 pr-2 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuickPriceUpdate(variant)}
                          disabled={savingVariantId === variant.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      {qr && qr.public_token ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="font-mono text-xs text-slate-800 font-semibold">
                              {qr.public_token}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                qr.is_active
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {qr.is_active ? 'Active' : 'Inactive'}
                            </span>
                            {publicUrl && (
                              <Link
                                to={`/p/${encodeURIComponent(qr.public_token)}`}
                                target="_blank"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                              >
                                <span>Customer View</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 border border-amber-300 text-amber-800 text-xs font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Missing QR Record</span>
                        </div>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      <BarcodeRenderer
                        sku={variant.sku}
                        width={1.3}
                        height={34}
                        fontSize={10}
                      />
                    </td>

                    <td className="py-4 px-4 text-right">
                      <Link
                        to={`/codes?productId=${product.id}&variantId=${variant.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Label</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
