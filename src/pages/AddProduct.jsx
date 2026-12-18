import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { createProduct, fetchCategories } from '../services/productService';
import ImageUploader from '../components/ImageUploader';

export default function AddProduct() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    product_name: '',
    brand: '',
    category_id: '',
    description: '',
    image_url: '',
    status: 'published',
  });

  const [variants, setVariants] = useState([
    {
      sku: '',
      size: '',
      colour: '',
      weight: '',
      unit: 'kg',
      selling_price: '',
      initial_stock: '0',
    },
  ]);

  useEffect(() => {
    fetchCategories()
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) {
          setForm((prev) => ({ ...prev, category_id: cats[0].id }));
        }
      })
      .catch((err) => {
        toast.error(err.message || 'Could not load categories');
      });
  }, []);

  const selectedCategory = categories.find(
    (c) => String(c.id) === String(form.category_id)
  );
  const isGrocery =
    selectedCategory?.name?.toLowerCase().includes('grocery') ||
    selectedCategory?.slug?.toLowerCase().includes('grocery');

  function handleAddVariantRow() {
    setVariants((prev) => [
      ...prev,
      {
        sku: '',
        size: '',
        colour: '',
        weight: '',
        unit: 'kg',
        selling_price: '',
        initial_stock: '0',
      },
    ]);
  }

  function handleRemoveVariantRow(index) {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleVariantChange(index, field, value) {
    setVariants((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.product_name.trim() || !form.brand.trim() || !form.category_id) {
      toast.error('Please fill in Product Name, Brand, and Category.');
      return;
    }

    const skus = new Set();
    for (const v of variants) {
      const cleanSku = v.sku.trim().toUpperCase();
      if (!cleanSku) {
        toast.error('Every variant row must have a unique SKU.');
        return;
      }
      if (skus.has(cleanSku)) {
        toast.error(`Duplicate SKU "${cleanSku}" in form.`);
        return;
      }
      skus.add(cleanSku);

      if (v.selling_price === '' || Number(v.selling_price) < 0) {
        toast.error(
          `Variant ${cleanSku} must have a valid non-negative selling price.`
        );
        return;
      }
      if (Number(v.initial_stock || 0) < 0) {
        toast.error(`Variant ${cleanSku} cannot have negative initial stock.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const created = await createProduct({
        ...form,
        variants,
      });
      toast.success(
        'Product, variants, permanent QR tokens, and inventory records saved to Supabase!'
      );
      navigate(`/products/${created.id}`);
    } catch (err) {
      toast.error(err.message || 'Failed to save product');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/products"
          className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Add New Product</h1>
          <p className="text-sm text-slate-500">
            Creates the product, uploads its image to Supabase Storage, creates SKU variants, permanent QR tokens, and initial inventory records
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Product Metadata Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            1. General Product Information & Image Upload
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={form.product_name}
                onChange={(e) =>
                  setForm({ ...form, product_name: e.target.value })
                }
                placeholder="e.g., Premium Cotton T-Shirt"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Brand *
              </label>
              <input
                type="text"
                required
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="e.g., Fashion Hub"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Category *
              </label>
              <select
                value={form.category_id}
                onChange={(e) =>
                  setForm({ ...form, category_id: e.target.value })
                }
                required
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>

            <div className="sm:col-span-2 pt-2">
              <ImageUploader
                imageUrl={form.image_url}
                productName={form.product_name}
                onChange={(url) => setForm((prev) => ({ ...prev, image_url: url }))}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Description
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Describe the product..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Variants Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                2. Product Variants & Initial Inventory (
                {isGrocery ? 'Grocery Weight/Unit' : 'Clothing Size/Colour'})
              </h2>
              <p className="text-xs text-slate-500">
                Each variant receives a unique SKU, a permanent QR code token, and an inventory record
              </p>
            </div>

            <button
              type="button"
              onClick={handleAddVariantRow}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Variant Row
            </button>
          </div>

          <div className="space-y-3">
            {variants.map((v, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    SKU *
                  </label>
                  <input
                    type="text"
                    required
                    value={v.sku}
                    onChange={(e) =>
                      handleVariantChange(idx, 'sku', e.target.value)
                    }
                    placeholder={isGrocery ? 'RICE002-1KG' : 'TSH003-M-BLK'}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                {!isGrocery ? (
                  <>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                        Size
                      </label>
                      <input
                        type="text"
                        value={v.size}
                        onChange={(e) =>
                          handleVariantChange(idx, 'size', e.target.value)
                        }
                        placeholder="M, L, XL"
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                        Colour
                      </label>
                      <input
                        type="text"
                        value={v.colour}
                        onChange={(e) =>
                          handleVariantChange(idx, 'colour', e.target.value)
                        }
                        placeholder="Black, White"
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                        Weight
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={v.weight}
                        onChange={(e) =>
                          handleVariantChange(idx, 'weight', e.target.value)
                        }
                        placeholder="1, 5"
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                        Unit
                      </label>
                      <select
                        value={v.unit}
                        onChange={(e) =>
                          handleVariantChange(idx, 'unit', e.target.value)
                        }
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                      >
                        <option value="kg">kg</option>
                        <option value="g">g</option>
                        <option value="litre">litre</option>
                        <option value="ml">ml</option>
                        <option value="pack">pack</option>
                      </select>
                    </div>
                  </>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={v.selling_price}
                    onChange={(e) =>
                      handleVariantChange(idx, 'selling_price', e.target.value)
                    }
                    placeholder="499"
                    className="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Initial Stock
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={v.initial_stock}
                    onChange={(e) =>
                      handleVariantChange(idx, 'initial_stock', e.target.value)
                    }
                    placeholder="0"
                    className="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={variants.length <= 1}
                    onClick={() => handleRemoveVariantRow(idx)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <Link
            to="/products"
            className="px-4 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition shadow-sm disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>
              {submitting
                ? 'Saving to Supabase...'
                : 'Save Product & Generate QR Tokens'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
