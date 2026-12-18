import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Layers,
  QrCode,
  Barcode,
  Plus,
  ArrowRight,
  RefreshCw,
  Boxes,
  AlertTriangle,
  Image as ImageIcon,
  Upload,
  CheckCircle2,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  fetchProducts,
  updateProductImage,
} from '../services/productService';
import {
  resolveProductImageUrl,
  uploadProductImage,
  validateProductImageFile,
} from '../services/storageService';
import { formatCurrency } from '../utils/formatters';
import DatabaseErrorBanner from '../components/DatabaseErrorBanner';

const LOW_STOCK_THRESHOLD = 5;

export default function Dashboard() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [uploadingProductId, setUploadingProductId] = useState(null);
  const [confirmedUploads, setConfirmedUploads] = useState({});
  const fileInputRefs = useRef({});

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const prods = await fetchProducts();
      setProducts(prods);
    } catch (err) {
      setError(
        err.message || 'Failed to load dashboard statistics from Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleProductImageSelect(product, event) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      validateProductImageFile(file);
    } catch (validationErr) {
      toast.error(validationErr.message);
      event.target.value = '';
      return;
    }

    setUploadingProductId(product.id);
    try {
      const { publicUrl } = await uploadProductImage(
        file,
        product.product_name
      );
      await updateProductImage(product.id, publicUrl);

      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, image_url: publicUrl } : p
        )
      );
      setConfirmedUploads((prev) => ({
        ...prev,
        [product.id]: true,
      }));

      toast.success(
        `Image uploaded and saved for "${product.product_name} — ${product.brand}"!`
      );
    } catch (err) {
      toast.error(err.message || 'Failed to upload product image');
    } finally {
      setUploadingProductId(null);
      event.target.value = '';
    }
  }

  const totalProducts = products.length;
  const allVariants = products.flatMap((p) =>
    (p.variants || []).map((v) => ({
      ...v,
      product_name: p.product_name,
      brand: p.brand,
      category_name: p.category?.name || 'General',
    }))
  );
  const totalVariants = allVariants.length;
  const activeQrCodes = allVariants.filter(
    (v) => v.qr_code && v.qr_code.public_token
  ).length;
  const productsWithImages = products.filter((p) =>
    Boolean(resolveProductImageUrl(p.image_url))
  ).length;
  const totalAvailableStock = allVariants.reduce(
    (sum, v) => sum + Number(v.stock_quantity || 0),
    0
  );
  const lowStockVariants = allVariants.filter(
    (v) => Number(v.stock_quantity || 0) <= LOW_STOCK_THRESHOLD
  );

  const stats = [
    {
      label: 'Total Products',
      value: totalProducts,
      sub: 'Published in Supabase',
      icon: Package,
      color: 'bg-blue-50 text-blue-600 border-blue-200',
    },
    {
      label: 'Total Product Variants',
      value: totalVariants,
      sub: 'Unique SKUs tracked',
      icon: Layers,
      color: 'bg-indigo-50 text-indigo-600 border-indigo-200',
    },
    {
      label: 'Active QR Codes',
      value: activeQrCodes,
      sub: 'Permanent UUID tokens',
      icon: QrCode,
      color: 'bg-emerald-50 text-emerald-600 border-emerald-200',
    },
    {
      label: 'Products With Images',
      value: `${productsWithImages}/${totalProducts}`,
      sub: 'Supabase Storage (product-images)',
      icon: ImageIcon,
      color: 'bg-purple-50 text-purple-600 border-purple-200',
    },
    {
      label: 'Demo Stock Units',
      value: totalAvailableStock,
      sub: 'Total available quantity',
      icon: Boxes,
      color: 'bg-teal-50 text-teal-700 border-teal-200',
    },
    {
      label: 'Code 128 Barcodes',
      value: totalVariants,
      sub: 'SKU barcode labels ready',
      icon: Barcode,
      color: 'bg-slate-100 text-slate-700 border-slate-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Administrator Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage product images, permanent QR labels, Code 128 SKU barcodes, and demonstration stock quantities
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Supabase
          </button>
          <Link
            to="/inventory"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
          >
            <Boxes className="w-4 h-4" />
            Manage Demo Stock
          </Link>
          <Link
            to="/codes"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
          >
            <QrCode className="w-4 h-4" />
            QR & Barcode Generator
          </Link>
          <Link
            to="/products/add"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </Link>
        </div>
      </div>

      {error && <DatabaseErrorBanner error={error} onRetry={loadDashboard} />}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-start justify-between"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {item.label}
                </p>
                <p className="text-3xl font-extrabold text-slate-900 mt-2">
                  {loading ? '—' : item.value}
                </p>
                <p className="text-xs text-slate-500 mt-1">{item.sub}</p>
              </div>
              <div className={`p-3 rounded-xl border ${item.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* PHASE 6: Product Image Management Section */}
      <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">
                Product Image Management (Supabase Storage: <code className="font-mono text-xs">product-images</code>)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload or replace images for your existing products (JPG, JPEG, PNG, WebP up to 5 MB). Updates <code className="font-mono">products.image_url</code> directly without creating duplicate records.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 self-start sm:self-auto">
            {productsWithImages} of {totalProducts} Uploaded
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <RefreshCw className="w-5 h-5 text-blue-600 animate-spin mx-auto mb-2" />
            Loading products from Supabase...
          </div>
        ) : products.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No products found in Supabase.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-6">
            {products.map((product) => {
              const imageUrl = resolveProductImageUrl(product.image_url);
              const hasImage = Boolean(imageUrl);
              const isUploading = uploadingProductId === product.id;
              const wasJustUploaded = Boolean(confirmedUploads[product.id]);
              const sampleQrToken =
                product.variants?.find((v) => v.qr_code?.public_token)?.qr_code
                  ?.public_token || null;

              return (
                <div
                  key={product.id}
                  className="border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-4 items-start bg-slate-50/50"
                >
                  {/* Thumbnail or "Image not uploaded" */}
                  <div className="relative w-full sm:w-32 h-32 rounded-xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0">
                    {hasImage ? (
                      <img
                        src={imageUrl}
                        alt={product.product_name}
                        className="w-full h-full object-contain bg-white"
                      />
                    ) : (
                      <div className="text-center p-2 text-slate-400">
                        <ImageIcon className="w-7 h-7 mx-auto mb-1 opacity-60" />
                        <span className="text-[11px] font-bold text-amber-700 block">
                          Image not uploaded
                        </span>
                      </div>
                    )}

                    {isUploading && (
                      <div className="absolute inset-0 bg-slate-900/65 flex flex-col items-center justify-center text-white text-[11px] font-semibold gap-1">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Uploading...</span>
                      </div>
                    )}
                  </div>

                  {/* Product Info + Upload / Replace Buttons */}
                  <div className="flex-1 min-w-0 space-y-2.5 w-full">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 leading-snug">
                        {product.product_name} — {product.brand}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        SKUs:{' '}
                        <span className="font-mono text-slate-700">
                          {(product.variants || []).map((v) => v.sku).join(', ') || '—'}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {hasImage ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>
                            {wasJustUploaded
                              ? 'Upload Confirmed'
                              : 'Image Uploaded'}
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          Image not uploaded
                        </span>
                      )}

                      {sampleQrToken && (
                        <Link
                          to={`/p/${encodeURIComponent(sampleQrToken)}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                        >
                          <span>Preview Public Page</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>

                    <input
                      ref={(el) => {
                        fileInputRefs.current[product.id] = el;
                      }}
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => handleProductImageSelect(product, e)}
                      className="hidden"
                    />

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isUploading || hasImage}
                        onClick={() =>
                          fileInputRefs.current[product.id]?.click()
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Image</span>
                      </button>

                      <button
                        type="button"
                        disabled={isUploading || !hasImage}
                        onClick={() =>
                          fileInputRefs.current[product.id]?.click()
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Replace Image</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Low-Stock Alert Section */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              Variants With Low or Zero Demo Stock ({lowStockVariants.length})
            </h2>
          </div>
          <Link
            to="/inventory"
            className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
          >
            <span>Set Demo Stock Quantities</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {lowStockVariants.length === 0 ? (
          <div className="p-6 text-xs text-emerald-700 font-semibold">
            All product variants currently have demonstration stock above {LOW_STOCK_THRESHOLD} units.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold text-[10px]">
                  <th className="py-2.5 px-4">SKU</th>
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4">Price</th>
                  <th className="py-2.5 px-4">Available Quantity</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowStockVariants.slice(0, 8).map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                      {v.sku}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">
                      {v.product_name}{' '}
                      <span className="text-slate-400">({v.brand})</span>
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      {formatCurrency(v.selling_price)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          Number(v.stock_quantity || 0) === 0
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {v.stock_quantity ?? 0} units
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <Link
                        to="/inventory"
                        className="text-blue-600 font-semibold hover:underline"
                      >
                        Update Demo Stock →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
