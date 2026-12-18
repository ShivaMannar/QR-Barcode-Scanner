import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Boxes,
  Search,
  Save,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Info,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  DEMO_STOCK_REFERENCE_QUANTITIES,
  bulkSetVariantStockQuantities,
  fetchInventoryOverview,
  setVariantStockQuantity,
} from '../services/inventoryService';
import { formatCurrency, formatVariantSpec } from '../utils/formatters';
import DatabaseErrorBanner from '../components/DatabaseErrorBanner';

export default function InventoryManagement() {
  const [inventoryList, setInventoryList] = useState([]);
  const [draftQuantities, setDraftQuantities] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [savingVariantId, setSavingVariantId] = useState(null);
  const [savingAllDemo, setSavingAllDemo] = useState(false);

  const loadInventoryData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const invData = await fetchInventoryOverview();
      setInventoryList(invData);
      const initialDrafts = {};
      invData.forEach((item) => {
        initialDrafts[item.variant_id] = String(item.quantity ?? 0);
      });
      setDraftQuantities(initialDrafts);
    } catch (err) {
      setError(
        err.message ||
          'Failed to load inventory records. Ensure migration 002_public_scanning_images_and_inventory.sql is applied.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventoryData();
  }, [loadInventoryData]);

  const filteredInventory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return inventoryList;
    return inventoryList.filter(
      (item) =>
        item.sku?.toLowerCase().includes(q) ||
        item.product_name?.toLowerCase().includes(q) ||
        item.brand?.toLowerCase().includes(q)
    );
  }, [inventoryList, searchQuery]);

  const totalUnitsInStock = useMemo(
    () => inventoryList.reduce((sum, i) => sum + Number(i.quantity || 0), 0),
    [inventoryList]
  );

  const inStockCount = useMemo(
    () => inventoryList.filter((i) => Number(i.quantity || 0) > 0).length,
    [inventoryList]
  );

  async function handleSaveSingle(item) {
    const rawVal = draftQuantities[item.variant_id];
    const parsed = Number(rawVal);

    if (rawVal === '' || !Number.isInteger(parsed) || parsed < 0) {
      toast.error(
        `Please enter a valid non-negative integer for ${item.sku}.`
      );
      return;
    }

    setSavingVariantId(item.variant_id);
    try {
      await setVariantStockQuantity(item.variant_id, parsed);
      setInventoryList((prev) =>
        prev.map((row) =>
          row.variant_id === item.variant_id
            ? { ...row, quantity: parsed, updated_at: new Date().toISOString() }
            : row
        )
      );
      toast.success(
        `Saved demonstration stock for ${item.sku}: ${parsed} (${
          parsed > 0 ? 'In Stock' : 'Out of Stock'
        })`
      );
    } catch (err) {
      toast.error(err.message || 'Failed to save stock quantity');
    } finally {
      setSavingVariantId(null);
    }
  }

  async function handleLoadAndSaveSampleDemoStock() {
    const matchingEntries = inventoryList
      .filter((item) =>
        Object.prototype.hasOwnProperty.call(
          DEMO_STOCK_REFERENCE_QUANTITIES,
          item.sku?.toUpperCase()
        )
      )
      .map((item) => ({
        variant_id: item.variant_id,
        sku: item.sku,
        quantity: DEMO_STOCK_REFERENCE_QUANTITIES[item.sku.toUpperCase()],
      }));

    if (matchingEntries.length === 0) {
      toast.error('No sample SKUs matched in current variant records.');
      return;
    }

    setSavingAllDemo(true);
    try {
      await bulkSetVariantStockQuantities(matchingEntries);
      toast.success(
        `Saved sample demonstration stock quantities for ${matchingEntries.length} variants!`
      );
      await loadInventoryData();
    } catch (err) {
      toast.error(err.message || 'Failed to apply sample demonstration stock');
    } finally {
      setSavingAllDemo(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">
              Demonstration Inventory Management
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
              Demo Stock Only
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Manually enter or update available product quantities displayed on customer QR & barcode scan pages (`/p/:token`)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadInventoryData}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleLoadAndSaveSampleDemoStock}
            disabled={loading || savingAllDemo || inventoryList.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition shadow-sm disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {savingAllDemo
                ? 'Applying Demo Stock...'
                : 'Apply Sample Demo Quantities'}
            </span>
          </button>
        </div>
      </div>

      {/* Clear Notice Identifying Demo Stock & Read-Only Scan Behavior */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3 text-xs text-blue-900">
        <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold text-sm">
            Demonstration Stock Quantities (No Automatic Deduction on Scan)
          </p>
          <p className="leading-relaxed">
            Quantities managed on this page are <strong>sample demonstration stock values</strong> shown on the public product page (e.g., <em>Available quantity: 20 • In Stock</em>). Scanning a QR code, scanning a Code 128 barcode, or refreshing the product page <strong>never</strong> decreases stock. You can edit any SKU quantity individually below or click <strong>Apply Sample Demo Quantities</strong> (`TSH001-M-BLK: 20`, `TSH001-L-BLK: 15`, `TSH001-XL-WHT: 10`, `TSH002-M-BLU: 12`, `TSH002-L-BLU: 8`, `RICE001-1KG: 50`, `RICE001-5KG: 25`, `FLOUR001-1KG: 40`).
          </p>
        </div>
      </div>

      {error && <DatabaseErrorBanner error={error} onRetry={loadInventoryData} />}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Variant SKUs
            </span>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">
              {inventoryList.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 text-blue-600 border border-blue-200">
            <Boxes className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              In-Stock Variants
            </span>
            <p className="text-3xl font-extrabold text-emerald-700 mt-1">
              {inStockCount} / {inventoryList.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Demo Stock Units
            </span>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">
              {totalUnitsInStock}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-100 text-slate-700 border border-slate-200">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter variants by SKU (e.g. RICE001-1KG), product name, or brand..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </div>
      </div>

      {/* Inventory Table with Direct Quantity Editing */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Variant Available Quantities (`public.inventory`)
          </h2>
          <span className="text-xs text-slate-500">
            Non-negative whole numbers only (`0` = Out of Stock)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Product & Brand</th>
                <th className="py-3 px-4">Specifications</th>
                <th className="py-3 px-4">Selling Price</th>
                <th className="py-3 px-4">Public Status</th>
                <th className="py-3 px-4">Demo Quantity (Editable)</th>
                <th className="py-3 px-4 text-right">Public View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredInventory.map((item) => {
                const inStock = Number(item.quantity || 0) > 0;
                const sampleSuggestion =
                  DEMO_STOCK_REFERENCE_QUANTITIES[item.sku?.toUpperCase()];
                const draftVal =
                  draftQuantities[item.variant_id] ?? String(item.quantity ?? 0);
                const isSaving = savingVariantId === item.variant_id;

                return (
                  <tr key={item.variant_id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 rounded bg-slate-100 border border-slate-200 font-mono text-xs font-bold text-slate-900">
                        {item.sku}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="font-bold text-slate-900 block">
                        {item.product_name}
                      </span>
                      <span className="text-xs text-slate-500">
                        {item.brand} • {item.category_name}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {formatVariantSpec(item)}
                    </td>

                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {formatCurrency(item.selling_price)}
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                          inStock
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {inStock ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {inStock
                            ? `In Stock (${item.quantity})`
                            : 'Out of Stock (0)'}
                        </span>
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={draftVal}
                          onChange={(e) =>
                            setDraftQuantities((prev) => ({
                              ...prev,
                              [item.variant_id]: e.target.value,
                            }))
                          }
                          className="w-24 px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveSingle(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSaving ? 'Saving...' : 'Save'}</span>
                        </button>
                        {sampleSuggestion !== undefined && (
                          <span className="text-[11px] text-slate-400 hidden xl:inline">
                            (Demo ref: {sampleSuggestion})
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      {item.public_token ? (
                        <Link
                          to={`/p/${encodeURIComponent(item.public_token)}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                        >
                          <span>Customer Page</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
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
