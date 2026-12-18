import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

/**
 * Renders a sharp Code 128 barcode SVG using JsBarcode for a given variant SKU.
 * Never alters or randomizes the SKU.
 */
export default function BarcodeRenderer({
  sku,
  width = 2,
  height = 64,
  displayValue = true,
  fontSize = 14,
  className = '',
  svgRef: externalSvgRef,
}) {
  const internalSvgRef = useRef(null);
  const targetRef = externalSvgRef || internalSvgRef;

  useEffect(() => {
    if (!targetRef.current || !sku) return;
    try {
      JsBarcode(targetRef.current, String(sku).trim(), {
        format: 'CODE128',
        width,
        height,
        displayValue,
        font: 'JetBrains Mono, monospace',
        fontSize,
        textMargin: 6,
        margin: 10,
        background: '#ffffff',
        lineColor: '#0f172a',
      });
    } catch (err) {
      console.error('JsBarcode error for SKU:', sku, err);
    }
  }, [sku, width, height, displayValue, fontSize, targetRef]);

  if (!sku) {
    return (
      <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
        Missing SKU for barcode generation
      </div>
    );
  }

  return (
    <div className={`inline-flex flex-col items-center bg-white ${className}`}>
      <svg ref={targetRef} className="max-w-full h-auto" />
    </div>
  );
}
