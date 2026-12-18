/**
 * Format a numeric amount in Indian Rupees (₹).
 */
export function formatCurrency(amount) {
  const num = Number(amount);
  if (Number.isNaN(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

/**
 * Format variant attribute specifications (Size / Colour / Weight + Unit).
 */
export function formatVariantSpec(variant) {
  if (!variant) return 'Standard';
  const parts = [];
  if (variant.size) parts.push(`Size: ${variant.size}`);
  if (variant.colour) parts.push(`Colour: ${variant.colour}`);
  if (variant.weight !== null && variant.weight !== undefined && variant.weight !== '') {
    parts.push(`${variant.weight}${variant.unit ? ` ${variant.unit}` : ''}`);
  }
  return parts.length > 0 ? parts.join(' • ') : 'Standard Variant';
}

/**
 * Extracts a public token from either a full `/p/:token` URL or a raw token string.
 */
export function extractTokenFromScan(scannedText) {
  if (!scannedText) return null;
  const trimmed = scannedText.trim();

  // Check if it contains /p/<token>
  const match = trimmed.match(/\/p\/([^/?#\s]+)/i);
  if (match && match[1]) {
    return decodeURIComponent(match[1]);
  }
  return null;
}

/**
 * Helper to trigger a browser file download from a data URL.
 */
export function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Converts an SVG DOM element into a sharp high-DPI PNG data URL.
 */
export function svgElementToPngDataUrl(svgElement, scale = 3, backgroundColor = '#ffffff') {
  return new Promise((resolve, reject) => {
    try {
      const serializer = new XMLSerializer();
      let svgString = serializer.serializeToString(svgElement);
      if (!svgString.match(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)) {
        svgString = svgString.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
      }

      const bbox = svgElement.getBoundingClientRect();
      const width = (Number(svgElement.getAttribute('width')) || bbox.width || 240) * scale;
      const height = (Number(svgElement.getAttribute('height')) || bbox.height || 120) * scale;

      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();

      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      };

      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };

      img.src = url;
    } catch (err) {
      reject(err);
    }
  });
}
