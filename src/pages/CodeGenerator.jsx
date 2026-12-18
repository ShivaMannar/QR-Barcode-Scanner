import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  QrCode,
  Barcode,
  Layers,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Copy,
  Sparkles,
  Smartphone,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { fetchProducts } from '../services/productService';
import {
  buildPublicProductUrl,
  getPublicAppBaseUrl,
  isLocalhostUrl,
} from '../services/qrService';
import {
  downloadDataUrl,
  formatCurrency,
  formatVariantSpec,
  svgElementToPngDataUrl,
} from '../utils/formatters';
import ProductLabelCard from '../components/ProductLabelCard';
import DatabaseErrorBanner from '../components/DatabaseErrorBanner';

export default function CodeGenerator() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedProductId, setSelectedProductId] = useState(
    searchParams.get('productId') || ''
  );
  const [selectedVariantId, setSelectedVariantId] = useState(
    searchParams.get('variantId') || ''
  );
  const [codeType, setCodeType] = useState('both'); // 'qr' | 'barcode' | 'both'
  const [labelCopies, setLabelCopies] = useState(1);
  const [customBaseUrl, setCustomBaseUrl] = useState(() =>
    getPublicAppBaseUrl()
  );
  const [isGenerated, setIsGenerated] = useState(true);

  const qrSvgRef = useRef(null);
  const barcodeSvgRef = useRef(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const prods = await fetchProducts();
      setProducts(prods);

      if (prods.length > 0) {
        const paramProdId = searchParams.get('productId');
        const paramVarId = searchParams.get('variantId');

        const initialProduct =
          prods.find((p) => String(p.id) === String(paramProdId)) || prods[0];

        setSelectedProductId(String(initialProduct.id));

        const variants = initialProduct.variants || [];
        if (variants.length > 0) {
          const initialVariant =
            variants.find((v) => String(v.id) === String(paramVarId)) ||
            variants[0];
          setSelectedVariantId(String(initialVariant.id));
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to retrieve products from Supabase.');
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const selectedProduct = useMemo(
    () =>
      products.find((p) => String(p.id) === String(selectedProductId)) || null,
    [products, selectedProductId]
  );

  const availableVariants = useMemo(
    () => selectedProduct?.variants || [],
    [selectedProduct]
  );

  const selectedVariant = useMemo(
    () =>
      availableVariants.find(
        (v) => String(v.id) === String(selectedVariantId)
      ) || null,
    [availableVariants, selectedVariantId]
  );

  const existingQrRecord = selectedVariant?.qr_code || null;
  const publicToken = existingQrRecord?.public_token || '';
  const activeBaseUrl = customBaseUrl?.trim() || getPublicAppBaseUrl();
  const publicProductUrl = publicToken
    ? buildPublicProductUrl(publicToken, activeBaseUrl)
    : '';
  const usingLocalhost = isLocalhostUrl(activeBaseUrl);

  function handleProductChange(nextProdId) {
    setSelectedProductId(nextProdId);
    const prod = products.find((p) => String(p.id) === String(nextProdId));
    const firstVar = prod?.variants?.[0];
    const nextVarId = firstVar ? String(firstVar.id) : '';
    setSelectedVariantId(nextVarId);
    setSearchParams(
      nextProdId
        ? {
            productId: nextProdId,
            ...(nextVarId ? { variantId: nextVarId } : {}),
          }
        : {}
    );
  }

  function handleVariantChange(nextVarId) {
    setSelectedVariantId(nextVarId);
    setSearchParams({
      ...(selectedProductId ? { productId: selectedProductId } : {}),
      ...(nextVarId ? { variantId: nextVarId } : {}),
    });
  }

  function handleQuickSelectSku(sku) {
    for (const p of products) {
      const matched = (p.variants || []).find(
        (v) => v.sku?.toUpperCase() === sku.toUpperCase()
      );
      if (matched) {
        setSelectedProductId(String(p.id));
        setSelectedVariantId(String(matched.id));
        setIsGenerated(true);
        toast.success(`Selected ${matched.sku} (${p.product_name})`);
        return;
      }
    }
    toast.error(`SKU ${sku} was not found in the current Supabase records.`);
  }

  function handleGenerateClick(e) {
    e.preventDefault();
    if (!selectedProduct || !selectedVariant) {
      toast.error('Please select a product and variant first.');
      return;
    }
    setIsGenerated(true);
    toast.success(
      `Generated ${
        codeType === 'qr'
          ? 'QR Code'
          : codeType === 'barcode'
          ? 'Code 128 Barcode'
          : 'QR Code & Code 128 Barcode'
      } for ${selectedVariant.sku}`
    );
  }

  async function handleDownloadQr() {
    if (!qrSvgRef.current || !publicToken) {
      toast.error(
        'Cannot download QR code: No permanent QR token is available or QR view is not active.'
      );
      return;
    }
    try {
      const dataUrl = await svgElementToPngDataUrl(qrSvgRef.current, 4);
      downloadDataUrl(dataUrl, `QR_${selectedVariant.sku}.png`);
      toast.success(`Downloaded QR_${selectedVariant.sku}.png`);
    } catch (err) {
      toast.error(err.message || 'Failed to download QR code PNG');
    }
  }

  async function handleDownloadBarcode() {
    if (!barcodeSvgRef.current || !selectedVariant?.sku) {
      toast.error('Cannot download barcode: Ensure Barcode or Both is selected.');
      return;
    }
    try {
      const dataUrl = await svgElementToPngDataUrl(barcodeSvgRef.current, 3);
      downloadDataUrl(dataUrl, `BARCODE_${selectedVariant.sku}.png`);
      toast.success(`Downloaded BARCODE_${selectedVariant.sku}.png`);
    } catch (err) {
      toast.error(err.message || 'Failed to download barcode PNG');
    }
  }

  async function handleDownloadBoth() {
    if (!selectedProduct || !selectedVariant) return;
    if (!qrSvgRef.current && !barcodeSvgRef.current) {
      toast.error('Please generate the preview first.');
      return;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1120;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 20px Inter, sans-serif';
      ctx.fillText(
        (selectedProduct.brand || 'BRAND').toUpperCase(),
        60,
        82
      );

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 34px Inter, sans-serif';
      ctx.fillText(selectedProduct.product_name, 60, 126);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 18px Inter, sans-serif';
      ctx.fillText('SELLING PRICE', canvas.width - 60, 82);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'extrabold 42px Inter, sans-serif';
      ctx.fillText(
        formatCurrency(selectedVariant.selling_price),
        canvas.width - 60,
        128
      );
      ctx.textAlign = 'left';

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(60, 156);
      ctx.lineTo(canvas.width - 60, 156);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(60, 180, canvas.width - 120, 96);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.strokeRect(60, 180, canvas.width - 120, 96);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px JetBrains Mono, monospace';
      ctx.fillText(`SKU: ${selectedVariant.sku}`, 84, 222);

      ctx.fillStyle = '#334155';
      ctx.font = '600 20px Inter, sans-serif';
      ctx.fillText(formatVariantSpec(selectedVariant), 84, 256);

      let currentY = 315;

      if (qrSvgRef.current && publicToken) {
        const qrDataUrl = await svgElementToPngDataUrl(qrSvgRef.current, 4);
        const qrImg = await loadImage(qrDataUrl);
        const qrSize = 320;
        ctx.drawImage(
          qrImg,
          (canvas.width - qrSize) / 2,
          currentY,
          qrSize,
          qrSize
        );
        currentY += qrSize + 30;

        ctx.textAlign = 'center';
        ctx.fillStyle = '#475569';
        ctx.font = '600 18px Inter, sans-serif';
        ctx.fillText(
          'Scan QR code for live price & authenticity verification',
          canvas.width / 2,
          currentY
        );
        currentY += 26;
        ctx.fillStyle = '#94a3b8';
        ctx.font = '15px JetBrains Mono, monospace';
        ctx.fillText(`Token: ${publicToken}`, canvas.width / 2, currentY);
        ctx.textAlign = 'left';
        currentY += 45;
      }

      if (barcodeSvgRef.current) {
        const barDataUrl = await svgElementToPngDataUrl(barcodeSvgRef.current, 3);
        const barImg = await loadImage(barDataUrl);
        const barWidth = 560;
        const barHeight = 200;
        ctx.drawImage(
          barImg,
          (canvas.width - barWidth) / 2,
          currentY,
          barWidth,
          barHeight
        );
      }

      downloadDataUrl(
        canvas.toDataURL('image/png'),
        `LABEL_${selectedVariant.sku}.png`
      );
      toast.success(
        `Downloaded full printable label LABEL_${selectedVariant.sku}.png`
      );
    } catch (err) {
      toast.error(err.message || 'Failed to export combined label image');
    }
  }

  function handlePrintLabel() {
    window.print();
  }

  async function handleCopyUrl() {
    if (!publicProductUrl) return;
    try {
      await navigator.clipboard.writeText(publicProductUrl);
      toast.success('Copied permanent QR URL to clipboard');
    } catch {
      toast.error('Could not copy URL');
    }
  }

  const allVariantSkus = useMemo(
    () =>
      products.flatMap((p) =>
        (p.variants || []).map((v) => ({
          sku: v.sku,
          productId: p.id,
          variantId: v.id,
          hasQr: Boolean(v.qr_code?.public_token),
        }))
      ),
    [products]
  );

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            QR Code & Code 128 Barcode Generator
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Generates scannable labels using existing permanent{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-xs">
              public_token
            </code>{' '}
            and variant{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-xs">
              sku
            </code>{' '}
            records from Supabase
          </p>
        </div>

        <button
          type="button"
          onClick={loadProducts}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Reload Supabase Data
        </button>
      </div>

      {/* Mobile Phone QR Warning if Base URL is Localhost */}
      {usingLocalhost && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-900 no-print">
          <Smartphone className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-sm">
              Mobile Phone Scanning Notice (`localhost` URL Detected)
            </p>
            <p>
              Your QR base URL is currently set to{' '}
              <code className="font-mono font-bold bg-amber-100 px-1.5 py-0.5 rounded">
                {activeBaseUrl}
              </code>
              . Because <code className="font-mono">localhost</code> on a mobile phone points to the phone itself, any QR labels generated with <code className="font-mono">localhost</code> will not open on phones and <strong>must be regenerated and reprinted</strong> once deployed. Set{' '}
              <code className="font-mono font-bold">VITE_PUBLIC_APP_URL</code>{' '}
              (e.g. <code className="font-mono">https://your-project.pages.dev</code>) in Cloudflare Pages and redeploy—your existing permanent <code className="font-mono">public_token</code> values in Supabase remain completely unchanged.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="no-print">
          <DatabaseErrorBanner error={error} onRetry={loadProducts} />
        </div>
      )}

      {/* Quick Sample SKU Picker Bar */}
      {!loading && allVariantSkus.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm no-print">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mr-1">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              Quick Select Supabase Variant SKU:
            </span>
            {allVariantSkus.map((item) => {
              const isSelected =
                String(item.variantId) === String(selectedVariantId);
              return (
                <button
                  key={item.variantId}
                  type="button"
                  onClick={() => handleQuickSelectSku(item.sku)}
                  className={`px-2.5 py-1 rounded-md font-mono text-xs font-semibold border transition ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {item.sku}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Two-Column Generator & Preview Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5 no-print">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            1. Select Product, Variant & Code Format
          </h2>

          <form onSubmit={handleGenerateClick} className="space-y-4">
            {/* Product Dropdown */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Product Dropdown (from Supabase)
              </label>
              <select
                value={selectedProductId}
                onChange={(e) => handleProductChange(e.target.value)}
                disabled={loading || products.length === 0}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              >
                {products.length === 0 ? (
                  <option value="">No products loaded from Supabase</option>
                ) : (
                  products.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.product_name} — {prod.brand} (
                      {prod.category?.name || 'General'})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Variant Dropdown */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Variant Dropdown (Filtered by Selected Product)
              </label>
              <select
                value={selectedVariantId}
                onChange={(e) => handleVariantChange(e.target.value)}
                disabled={availableVariants.length === 0}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              >
                {availableVariants.length === 0 ? (
                  <option value="">No variants for this product</option>
                ) : (
                  availableVariants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.sku} | {formatVariantSpec(v)} |{' '}
                      {formatCurrency(v.selling_price)} (Stock:{' '}
                      {v.stock_quantity ?? 0})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Code Type Selector */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Code Type Selection
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCodeType('qr')}
                  className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border text-xs font-bold transition ${
                    codeType === 'qr'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <QrCode className="w-5 h-5" />
                  <span>QR Code</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCodeType('barcode')}
                  className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border text-xs font-bold transition ${
                    codeType === 'barcode'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Barcode className="w-5 h-5" />
                  <span>Barcode</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCodeType('both')}
                  className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border text-xs font-bold transition ${
                    codeType === 'both'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Layers className="w-5 h-5" />
                  <span>Both</span>
                </button>
              </div>
            </div>

            {/* Public Domain Base URL Override (for Mobile Testing / Production) */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Public App Base URL (`VITE_PUBLIC_APP_URL`)
              </label>
              <input
                type="url"
                value={customBaseUrl}
                onChange={(e) => setCustomBaseUrl(e.target.value)}
                placeholder="https://your-deployed-domain.com"
                className="w-full px-3.5 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Used to form <code className="font-mono">{activeBaseUrl}/p/PUBLIC_TOKEN</code>
              </p>
            </div>

            {/* Number of Print Copies */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Print Copies (Multi-Label Sheet Support)
              </label>
              <input
                type="number"
                min="1"
                max="24"
                value={labelCopies}
                onChange={(e) => setLabelCopies(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={!selectedProduct || !selectedVariant}
              className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition disabled:opacity-50 shadow-sm"
            >
              Generate Label Preview
            </button>
          </form>

          {/* Retrieved Database Record Inspector */}
          {selectedVariant && (
            <div className="pt-4 border-t border-slate-200 space-y-3 text-xs">
              <h3 className="font-bold uppercase tracking-wider text-slate-500">
                Verified Supabase Variant & Token Details
              </h3>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">
                    Existing SKU (Code 128):
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {selectedVariant.sku}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Current Selling Price:</span>
                  <span className="font-bold text-slate-900">
                    {formatCurrency(selectedVariant.selling_price)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Available Stock:</span>
                  <span className="font-bold text-emerald-700">
                    {selectedVariant.stock_quantity ?? 0} units
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <span className="text-slate-500 block mb-1">
                    Existing QR Record (`qr_codes.public_token`):
                  </span>
                  {existingQrRecord && publicToken ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span className="font-mono break-all">
                          {publicToken}
                        </span>
                      </div>
                      <div className="bg-white border border-slate-200 rounded p-2 font-mono text-[11px] text-slate-700 break-all flex items-center justify-between gap-2">
                        <span>{publicProductUrl}</span>
                        <button
                          type="button"
                          onClick={handleCopyUrl}
                          title="Copy QR URL"
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-end pt-1">
                        <Link
                          to={`/p/${encodeURIComponent(publicToken)}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                        >
                          <span>Test Customer Scan Page</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>Missing QR Record in Supabase</span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        Variant <strong>{selectedVariant.sku}</strong> does not have an existing record in the{' '}
                        <code className="font-mono">qr_codes</code> table.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Label Preview & Export Panel */}
        <div className="lg:col-span-7 space-y-4">
          {/* Action Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 no-print">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                2. Printable Product Label Preview
              </h2>
              <p className="text-xs text-slate-500">
                Mode:{' '}
                <strong className="text-slate-800">
                  {codeType === 'qr'
                    ? 'QR Code Only'
                    : codeType === 'barcode'
                    ? 'Code 128 Barcode Only'
                    : 'Both QR Code & Code 128 Barcode'}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(codeType === 'qr' || codeType === 'both') && (
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  disabled={!publicToken}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span>Download QR Code</span>
                </button>
              )}

              {(codeType === 'barcode' || codeType === 'both') && (
                <button
                  type="button"
                  onClick={handleDownloadBarcode}
                  disabled={!selectedVariant?.sku}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Download Barcode</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadBoth}
                disabled={!selectedVariant}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Download Both / Full Label</span>
              </button>

              <button
                type="button"
                onClick={handlePrintLabel}
                disabled={!selectedVariant}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition shadow-sm disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Label</span>
              </button>
            </div>
          </div>

          {/* Label Preview Canvas */}
          <div className="bg-slate-100 border border-slate-200 rounded-xl p-6 sm:p-8 flex items-center justify-center min-h-[460px]">
            {selectedProduct && selectedVariant && isGenerated ? (
              <ProductLabelCard
                product={selectedProduct}
                variant={selectedVariant}
                qrRecord={existingQrRecord}
                codeType={codeType}
                customBaseUrl={activeBaseUrl}
                qrSvgRef={qrSvgRef}
                barcodeSvgRef={barcodeSvgRef}
                copies={labelCopies}
              />
            ) : (
              <div className="text-center text-slate-500 text-sm">
                Select a product and variant on the left to generate its label preview.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
