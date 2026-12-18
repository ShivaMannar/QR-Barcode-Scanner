import { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import BarcodeRenderer from './BarcodeRenderer';
import { formatCurrency } from '../utils/formatters';
import { buildPublicProductUrl } from '../services/qrService';

/**
 * Professional Printable Product Label Component.
 * Displays:
 * - Product name
 * - Brand
 * - SKU
 * - Size or weight
 * - Colour where applicable
 * - Current selling price
 * - QR code and/or Code 128 barcode based on selected codeType ('qr' | 'barcode' | 'both')
 */
export default function ProductLabelCard({
  product,
  variant,
  qrRecord,
  codeType = 'both',
  customBaseUrl = '',
  qrSvgRef: externalQrRef,
  barcodeSvgRef: externalBarcodeRef,
  copies = 1,
}) {
  const internalQrRef = useRef(null);
  const internalBarcodeRef = useRef(null);

  const qrRef = externalQrRef || internalQrRef;
  const barcodeRef = externalBarcodeRef || internalBarcodeRef;

  if (!product || !variant) {
    return null;
  }

  const publicToken = qrRecord?.public_token || '';
  const publicUrl = publicToken
    ? buildPublicProductUrl(publicToken, customBaseUrl)
    : '';
  const showQr = codeType === 'qr' || codeType === 'both';
  const showBarcode = codeType === 'barcode' || codeType === 'both';

  const count = Math.max(1, Math.min(24, Number(copies) || 1));
  const items = Array.from({ length: count }, (_, idx) => idx);

  return (
    <div id="printable-label-area" className="w-full">
      <div
        className={`grid gap-6 ${
          count > 1
            ? 'grid-cols-1 md:grid-cols-2'
            : 'grid-cols-1 max-w-md mx-auto'
        }`}
      >
        {items.map((idx) => (
          <div
            key={idx}
            className="bg-white border-2 border-slate-900 rounded-xl p-6 shadow-sm text-slate-900 break-inside-avoid"
          >
            {/* Header: Brand & Category Badge */}
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3 mb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
                  {product.brand || 'Brand'}
                </p>
                <h3 className="text-lg font-bold text-slate-900 leading-snug mt-0.5">
                  {product.product_name}
                </h3>
              </div>
              <div className="text-right">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                  MRP / Price
                </span>
                <span className="text-2xl font-extrabold text-slate-900">
                  {formatCurrency(variant.selling_price)}
                </span>
              </div>
            </div>

            {/* Variant Metadata Grid */}
            <div className="grid grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3 mb-5 text-xs">
              <div>
                <span className="text-slate-500 block font-medium">SKU</span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {variant.sku}
                </span>
              </div>

              {variant.size && (
                <div>
                  <span className="text-slate-500 block font-medium">Size</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {variant.size}
                  </span>
                </div>
              )}

              {variant.colour && (
                <div>
                  <span className="text-slate-500 block font-medium">
                    Colour
                  </span>
                  <span className="font-bold text-slate-900 text-sm">
                    {variant.colour}
                  </span>
                </div>
              )}

              {variant.weight !== null &&
                variant.weight !== undefined &&
                variant.weight !== '' && (
                  <div>
                    <span className="text-slate-500 block font-medium">
                      Net Weight
                    </span>
                    <span className="font-bold text-slate-900 text-sm">
                      {variant.weight} {variant.unit || ''}
                    </span>
                  </div>
                )}
            </div>

            {/* Codes Container */}
            <div
              className={`flex flex-col items-center justify-center gap-5 pt-2 ${
                showQr && showBarcode
                  ? 'divide-y divide-dashed divide-slate-300'
                  : ''
              }`}
            >
              {/* QR Code Section */}
              {showQr && (
                <div className="flex flex-col items-center text-center w-full">
                  {publicToken ? (
                    <>
                      <div className="p-3 bg-white border border-slate-200 rounded-lg inline-block">
                        <QRCodeSVG
                          ref={idx === 0 ? qrRef : undefined}
                          value={publicUrl}
                          size={148}
                          level="M"
                          includeMargin={false}
                          bgColor="#ffffff"
                          fgColor="#0f172a"
                        />
                      </div>
                      <p className="text-[11px] font-semibold text-slate-600 mt-2">
                        Scan QR for live price & product verification
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 mt-0.5 break-all">
                        Token: {publicToken}
                      </p>
                    </>
                  ) : (
                    <div className="w-full p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
                      No permanent QR record exists in Supabase for variant{' '}
                      <span className="font-mono font-bold">{variant.sku}</span>.
                    </div>
                  )}
                </div>
              )}

              {/* Barcode Section */}
              {showBarcode && (
                <div
                  className={`flex flex-col items-center w-full ${
                    showQr ? 'pt-4' : ''
                  }`}
                >
                  <BarcodeRenderer
                    sku={variant.sku}
                    width={1.9}
                    height={56}
                    fontSize={13}
                    svgRef={idx === 0 ? barcodeRef : undefined}
                  />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
