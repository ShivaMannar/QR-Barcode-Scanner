import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save, Plus, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  fetchCategories,
  fetchProductById,
  updateProduct,
} from '../services/productService';
import {
  addVariantToProduct,
  updateVariant,
} from '../services/variantService';
import ImageUploader from '../components/ImageUploader';

export default function EditProduct() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    product_name: '',
    brand: '',
    category_id: '',
    description: '',
    image_url: '',
    status: 'published',
  });

  const [variants, setVariants] = useState([]);
  const [newVariant, setNewVariant] = useState({
    sku: '',
    size: '',
    colour: '',
    weight: '',
    unit: 'kg',
    selling_price: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, prod] = await Promise.all([
        fetchCategories(),
        fetchProductById(id),
      ]);
      setCategories(cats);
      setForm({
        product_name: prod.product_name || '',
        brand: prod.brand || '',
        category_id: prod.category_id || '',
        description: prod.description || '',
        image_url: prod.image_url || '',
        status: String(prod.status || 'published').toLowerCase(),
      });
      setVariants(prod.variants || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load product for editing');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function handleVariantFieldChange(variantId, field, value) {
    setVariants((prev) =>
      prev.map((v) => (v.id === variantId ? { ...v, [field]: value } : v))
    );
  }

  async function handleSaveAll(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProduct(id, form);
      for (const v of variants) {
        await updateVariant(v.id, v);
      }
      toast.success(
        'Product details, image, and variant prices updated! Existing QR codes automatically reflect the new prices.'
      );
      navigate(`/products/${id}`);
    } catch (err) {
      toast.error(err.message || 'Failed to update product');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddNewVariant(e) {
    e.preventDefault();
    if (!newVariant.sku.trim() || newVariant.selling_price === '') {
      toast.error('Please enter a SKU and selling price for the new variant.');
      return;
    }
    try {
      await addVariantToProduct(id, newVariant);
      toast.success(
        `Added variant ${newVariant.sku.toUpperCase()} with permanent QR token & inventory row`
      );
      setNewVariant({
        sku: '',
        size: '',
        colour: '',
        weight: '',
        unit: 'kg',
        selling_price: '',
      });
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to add variant');
    }
  }

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <RefreshCw className="w-7 h-7 text-blue-600 animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-800">Loading product...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to={`/products/${id}`}
          className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Edit Product, Image & Variant Prices
          </h1>
          <p className="text-sm text-slate-500">
            Updating selling prices or uploading a new image preserves all permanent QR tokens in Supabase
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveAll} className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Product Details & Image
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Product Name
              </label>
              <input
                type="text"
                required
                value={form.product_name}
                onChange={(e) =>
                  setForm({ ...form, product_name: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Brand
              </label>
              <input
                type="text"
                required
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Category
              </label>
              <select
                value={form.category_id}
                onChange={(e) =>
                  setForm({ ...form, category_id: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>

            <div className="sm:col-span-2 pt-2">
              <ImageUploader
                imageUrl={form.image_url}
                productName={form.product_name}
                onChange={(url) =>
                  setForm((prev) => ({ ...prev, image_url: url }))
                }
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Description
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Existing Variants Editor */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">
              Existing Variants & Selling Prices
            </h2>
            <Link
              to="/inventory"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Manage Stock Quantities →
            </Link>
          </div>

          <div className="space-y-3">
            {variants.map((v) => (
              <div
                key={v.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    SKU
                  </label>
                  <input
                    type="text"
                    value={v.sku}
                    onChange={(e) =>
                      handleVariantFieldChange(v.id, 'sku', e.target.value)
                    }
                    className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Size
                  </label>
                  <input
                    type="text"
                    value={v.size || ''}
                    onChange={(e) =>
                      handleVariantFieldChange(v.id, 'size', e.target.value)
                    }
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Colour
                  </label>
                  <input
                    type="text"
                    value={v.colour || ''}
                    onChange={(e) =>
                      handleVariantFieldChange(v.id, 'colour', e.target.value)
                    }
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Weight
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={v.weight ?? ''}
                    onChange={(e) =>
                      handleVariantFieldChange(v.id, 'weight', e.target.value)
                    }
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Unit
                  </label>
                  <input
                    type="text"
                    value={v.unit || ''}
                    onChange={(e) =>
                      handleVariantFieldChange(v.id, 'unit', e.target.value)
                    }
                    className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={v.selling_price}
                    onChange={(e) =>
                      handleVariantFieldChange(
                        v.id,
                        'selling_price',
                        e.target.value
                      )
                    }
                    className="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition shadow-sm disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {saving
                  ? 'Saving Changes...'
                  : 'Save Product & Variant Changes'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Add Additional Variant Form */}
      <form
        onSubmit={handleAddNewVariant}
        className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
          Add Additional Variant to This Product
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              SKU *
            </label>
            <input
              type="text"
              value={newVariant.sku}
              onChange={(e) =>
                setNewVariant({ ...newVariant, sku: e.target.value })
              }
              placeholder="TSH001-XXL-BLK"
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Size
            </label>
            <input
              type="text"
              value={newVariant.size}
              onChange={(e) =>
                setNewVariant({ ...newVariant, size: e.target.value })
              }
              placeholder="XXL"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Colour
            </label>
            <input
              type="text"
              value={newVariant.colour}
              onChange={(e) =>
                setNewVariant({ ...newVariant, colour: e.target.value })
              }
              placeholder="Black"
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Weight
            </label>
            <input
              type="number"
              step="0.01"
              value={newVariant.weight}
              onChange={(e) =>
                setNewVariant({ ...newVariant, weight: e.target.value })
              }
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
              Selling Price (₹) *
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                value={newVariant.selling_price}
                onChange={(e) =>
                  setNewVariant({
                    ...newVariant,
                    selling_price: e.target.value,
                  })
                }
                placeholder="599"
                className="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
