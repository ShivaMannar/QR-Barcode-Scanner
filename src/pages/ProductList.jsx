import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Filter,
  Plus,
  QrCode,
  CheckCircle2,
  AlertCircle,
  Eye,
  Edit3,
  RefreshCw,
  PackageOpen,
  Layers,
  Boxes,
} from 'lucide-react';
import { fetchCategories, fetchProducts } from '../services/productService';
import { formatCurrency } from '../utils/formatters';
import DatabaseErrorBanner from '../components/DatabaseErrorBanner';

export default function ProductList() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catsData, prodsData] = await Promise.all([
        fetchCategories(),
        fetchProducts(),
      ]);
      setCategories(catsData);
      setProducts(prodsData);
    } catch (err) {
      setError(err.message || 'Failed to retrieve products from Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'ALL' ||
        String(product.category_id) === String(selectedCategory) ||
        product.category?.slug === selectedCategory;

      if (!matchesCategory) return false;
      if (!query) return true;

      const nameMatch = product.product_name?.toLowerCase().includes(query);
      const brandMatch = product.brand?.toLowerCase().includes(query);
      const catMatch = product.category?.name?.toLowerCase().includes(query);
      const skuMatch = (product.variants || []).some((v) =>
        v.sku?.toLowerCase().includes(query)
      );

      return nameMatch || brandMatch || catMatch || skuMatch;
    });
  }, [products, searchQuery, selectedCategory]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Product Inventory</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live records retrieved from Supabase (`products`, `categories`, `product_variants`, `qr_codes`, `inventory`)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <Link
            to="/inventory"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            <Boxes className="w-3.5 h-3.5 text-emerald-600" />
            Manage Stock
          </Link>

          <Link
            to="/codes"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            <QrCode className="w-3.5 h-3.5 text-blue-600" />
            QR & Barcode Generator
          </Link>

          <Link
            to="/products/add"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </Link>
        </div>
      </div>

      {/* Search & Category Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product name, brand, category, or variant SKU (e.g., TSH001-M-BLK)..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span>Category:</span>
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Categories ({products.length})</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Error State */}
      {error && <DatabaseErrorBanner error={error} onRetry={loadData} />}

      {/* Loading Skeleton */}
      {loading && !error && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm">
          <RefreshCw className="w-7 h-7 text-blue-600 animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-800">
            Retrieving products, variants, stock quantities, and QR records from Supabase...
          </p>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredProducts.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
            <PackageOpen className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {products.length === 0
              ? 'No Products Found in Supabase'
              : 'No Matching Products Found'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
            {products.length === 0
              ? 'The Supabase products table returned 0 records. We never substitute fake or mock data.'
              : 'Try clearing your search filter or selecting a different category.'}
          </p>
        </div>
      )}

      {/* Products Table */}
      {!loading && !error && filteredProducts.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">Product Name & Brand</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4 text-center">Variants</th>
                  <th className="py-3.5 px-4">Variant SKUs & Stock</th>
                  <th className="py-3.5 px-4">Selling Prices</th>
                  <th className="py-3.5 px-4">QR Code Availability</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredProducts.map((product) => {
                  const variants = product.variants || [];
                  const variantsWithQr = variants.filter(
                    (v) => v.qr_code && v.qr_code.public_token
                  );
                  const allHaveQr =
                    variants.length > 0 &&
                    variantsWithQr.length === variants.length;
                  const missingQrSkus = variants
                    .filter((v) => !v.qr_code || !v.qr_code.public_token)
                    .map((v) => v.sku);

                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-slate-50/80 transition align-top"
                    >
                      {/* Product Name & Brand */}
                      <td className="py-4 px-4">
                        <div className="flex items-start gap-3">
                          {product.image_url ? (
                            <img
                              src={product.image_url}
                              alt={product.product_name}
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0 font-bold text-xs">
                              {product.product_name
                                ?.slice(0, 2)
                                .toUpperCase() || 'PR'}
                            </div>
                          )}
                          <div>
                            <Link
                              to={`/products/${product.id}`}
                              className="font-bold text-slate-900 hover:text-blue-600 transition block"
                            >
                              {product.product_name}
                            </Link>
                            <span className="text-xs text-slate-500 font-medium block mt-0.5">
                              Brand:{' '}
                              <strong className="text-slate-700">
                                {product.brand}
                              </strong>
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold mt-1.5 uppercase ${
                                String(product.status).toLowerCase() ===
                                'published'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {product.status || 'published'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-4 px-4">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          {product.category?.name || 'Uncategorized'}
                        </span>
                      </td>

                      {/* Number of Variants */}
                      <td className="py-4 px-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800">
                          <Layers className="w-3.5 h-3.5 text-slate-500" />
                          {variants.length}
                        </span>
                      </td>

                      {/* Variant SKUs & Stock */}
                      <td className="py-4 px-4">
                        {variants.length === 0 ? (
                          <span className="text-xs text-amber-600 italic">
                            No variants found
                          </span>
                        ) : (
                          <div className="space-y-1 max-w-xs">
                            {variants.map((v) => (
                              <div
                                key={v.id}
                                className="flex items-center justify-between gap-2 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-xs"
                              >
                                <span className="font-mono font-semibold text-slate-800">
                                  {v.sku}
                                </span>
                                <span
                                  className={`font-bold text-[11px] px-1.5 py-0.2 rounded ${
                                    Number(v.stock_quantity || 0) === 0
                                      ? 'text-red-700 bg-red-50'
                                      : Number(v.stock_quantity || 0) <= 5
                                      ? 'text-amber-700 bg-amber-50'
                                      : 'text-emerald-700 bg-emerald-50'
                                  }`}
                                >
                                  Stock: {v.stock_quantity ?? 0}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Selling Prices */}
                      <td className="py-4 px-4">
                        {variants.length === 0 ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : (
                          <div className="space-y-1">
                            {variants.map((v) => (
                              <div
                                key={v.id}
                                className="text-xs flex items-center justify-between gap-2 bg-slate-50 px-2 py-1 rounded border border-slate-100"
                              >
                                <span className="text-slate-500 font-mono text-[11px]">
                                  {v.size
                                    ? `${v.size}${
                                        v.colour ? `/${v.colour}` : ''
                                      }`
                                    : v.weight
                                    ? `${v.weight}${v.unit || ''}`
                                    : v.sku}
                                </span>
                                <span className="font-bold text-slate-900">
                                  {formatCurrency(v.selling_price)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* QR Code Availability */}
                      <td className="py-4 px-4">
                        {variants.length === 0 ? (
                          <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 font-medium">
                            <AlertCircle className="w-3.5 h-3.5" />
                            No variants
                          </span>
                        ) : allHaveQr ? (
                          <div className="space-y-1">
                            <span className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {variantsWithQr.length}/{variants.length} QR Ready
                            </span>
                            <p className="text-[11px] text-slate-500">
                              All permanent tokens verified
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <span className="text-xs text-amber-800 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 font-semibold">
                              <AlertCircle className="w-3.5 h-3.5" />
                              {variantsWithQr.length}/{variants.length} QR Records
                            </span>
                            <p className="text-[11px] text-red-600 font-medium">
                              Missing QR: {missingQrSkus.join(', ')}
                            </p>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            to={`/codes?productId=${product.id}`}
                            title="Generate QR & Barcode Labels"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold transition"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Codes</span>
                          </Link>
                          <Link
                            to={`/products/${product.id}`}
                            title="View Product Details"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                          <Link
                            to={`/products/${product.id}/edit`}
                            title="Edit Product, Image & Prices"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition"
                          >
                            <Edit3 className="w-4 h-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
