import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  Search,
  QrCode,
  Barcode,
  AlertCircle,
  Info,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  fetchPublicQrBySku,
  isValidUuid,
} from '../services/qrService';
import { extractTokenFromScan } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

const SAMPLE_SKUS = [
  'TSH001-M-BLK',
  'TSH001-L-BLK',
  'TSH001-XL-WHT',
  'TSH002-M-BLU',
  'TSH002-L-BLU',
  'RICE001-1KG',
  'RICE001-5KG',
  'FLOUR001-1KG',
];

/**
 * Public Mobile-Friendly QR & Code 128 Barcode Scanner (`/scanner`).
 * - Accessible from any mobile browser without requiring customer login.
 * - Uses `html5-qrcode` to scan both QR codes (`/p/:token`) and Code 128 barcodes (`SKU`).
 * - QR Code -> navigates directly to `/p/:token`.
 * - Barcode -> looks up variant by SKU and its linked permanent QR record via
 *   `get_public_qr_by_sku`, then navigates to `/p/:token`.
 * - Includes manual SKU / QR entry fallback when camera permission is unavailable.
 */
export default function Scanner() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const [cameraActive, setCameraActive] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [manualInput, setManualInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [scanError, setScanError] = useState(null);

  const html5QrCodeRef = useRef(null);
  const processingRef = useRef(false);
  const scannerRegionId = 'smart-qr-barcode-reader';

  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current) {
        try {
          if (html5QrCodeRef.current.isScanning) {
            html5QrCodeRef.current.stop().catch(() => {});
          }
        } catch {
          // Ignore unmount cleanup errors
        }
      }
    };
  }, []);

  async function stopCamera() {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        await html5QrCodeRef.current.clear();
      } catch {
        // Ignore stop errors
      }
    }
    setCameraActive(false);
  }

  async function startCamera() {
    setCameraError(null);
    setScanError(null);
    setStartingCamera(true);
    processingRef.current = false;

    try {
      await stopCamera();

      const instance = new Html5Qrcode(scannerRegionId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.CODE_128,
        ],
        verbose: false,
      });
      html5QrCodeRef.current = instance;

      await instance.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => ({
            width: Math.min(280, Math.max(180, Math.floor(viewfinderWidth * 0.85))),
            height: Math.min(180, Math.max(110, Math.floor(viewfinderHeight * 0.55))),
          }),
        },
        async (decodedText) => {
          if (processingRef.current) return;
          processingRef.current = true;
          await stopCamera();
          await handleDecodedValue(decodedText);
        },
        () => {}
      );

      setCameraActive(true);
    } catch (err) {
      setCameraError(
        err?.message ||
          'Camera access is unavailable or permission was denied. Please enter the product SKU manually below.'
      );
      setCameraActive(false);
    } finally {
      setStartingCamera(false);
    }
  }

  async function handleDecodedValue(rawInput) {
    const cleaned = String(rawInput || '').trim();
    if (!cleaned) {
      processingRef.current = false;
      return;
    }

    setSearching(true);
    setScanError(null);

    try {
      // 1. Check if scanned text is a QR URL containing `/p/:token`
      const urlToken = extractTokenFromScan(cleaned);
      if (urlToken) {
        toast.success('QR code detected! Opening product page...');
        navigate(`/p/${encodeURIComponent(urlToken)}`);
        return;
      }

      // 2. Check if scanned text is a raw permanent UUID QR token
      if (isValidUuid(cleaned)) {
        toast.success('QR token detected! Opening product page...');
        navigate(`/p/${encodeURIComponent(cleaned)}`);
        return;
      }

      // 3. Otherwise treat as a Code 128 Barcode SKU (e.g. RICE001-1KG, TSH001-M-BLK)
      const skuLookup = await fetchPublicQrBySku(cleaned);
      if (skuLookup.success && skuLookup.data?.public_token) {
        toast.success(`Barcode SKU ${skuLookup.data.sku} matched!`);
        navigate(`/p/${encodeURIComponent(skuLookup.data.public_token)}`);
        return;
      }

      setScanError(
        skuLookup.message ||
          `No product found for SKU "${cleaned}". Please check the barcode and try again.`
      );
    } catch (err) {
      setScanError(err.message || 'Unable to look up scanned code.');
    } finally {
      setSearching(false);
      processingRef.current = false;
    }
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualInput.trim()) {
      toast.error('Please enter a barcode SKU (e.g. RICE001-1KG) or QR URL.');
      return;
    }
    handleDecodedValue(manualInput);
  }

  return (
    <div className="min-h-screen bg-slate-100 py-5 px-4 sm:py-8 flex flex-col items-center">
      {/* Top Navigation Bar */}
      <div className="max-w-lg w-full mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-900 leading-tight">
              Product QR & Barcode Scanner
            </h1>
            <p className="text-[11px] text-slate-500">
              Scan a QR label or Code 128 SKU barcode
            </p>
          </div>
        </div>

        {isAdmin ? (
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Admin Dashboard</span>
          </Link>
        ) : (
          <Link
            to="/login"
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
          >
            Admin Login
          </Link>
        )}
      </div>

      <div className="max-w-lg w-full space-y-4">
        {/* Camera Scanner Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Camera className="w-4 h-4 text-blue-600" />
              <span>Mobile Camera Scanner</span>
            </div>

            {!cameraActive ? (
              <button
                type="button"
                disabled={startingCamera}
                onClick={startCamera}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm disabled:opacity-50"
              >
                {startingCamera ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>{startingCamera ? 'Opening Camera...' : 'Open Camera'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition shadow-sm"
              >
                <CameraOff className="w-4 h-4" />
                <span>Stop Camera</span>
              </button>
            )}
          </div>

          {cameraError && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
              <strong className="block font-bold mb-0.5">
                Camera Unavailable
              </strong>
              {cameraError}
            </div>
          )}

          <div className="relative rounded-xl overflow-hidden bg-slate-900 min-h-[250px] flex items-center justify-center border border-slate-800">
            <div id={scannerRegionId} className="w-full" />
            {!cameraActive && (
              <div className="text-center p-6 text-slate-400 space-y-2">
                <div className="flex items-center justify-center gap-3 opacity-70">
                  <QrCode className="w-8 h-8" />
                  <Barcode className="w-8 h-8" />
                </div>
                <p className="text-xs font-medium max-w-xs mx-auto">
                  Tap <strong>Open Camera</strong> to scan any product QR code or Code 128 barcode label
                </p>
              </div>
            )}
          </div>

          {scanError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-sm">Product Not Found</p>
                <p>{scanError}</p>
              </div>
            </div>
          )}
        </div>

        {/* Manual SKU Entry Fallback */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Manual SKU or QR Code Lookup
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              If camera permission is unavailable, enter a barcode SKU (e.g.{' '}
              <code className="font-mono font-semibold text-slate-700">
                RICE001-1KG
              </code>
              ) below
            </p>
          </div>

          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Enter SKU (e.g. TSH001-M-BLK)"
                className="w-full pl-10 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition disabled:opacity-50 shrink-0"
            >
              {searching ? 'Checking...' : 'Find Product'}
            </button>
          </form>

          {/* Quick Demo SKUs */}
          <div className="pt-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
              Quick Demo Barcode SKUs:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_SKUS.map((sku) => (
                <button
                  key={sku}
                  type="button"
                  disabled={searching}
                  onClick={() => {
                    setManualInput(sku);
                    handleDecodedValue(sku);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 font-mono text-xs font-semibold text-slate-700 transition"
                >
                  {sku}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Helpful Note Explaining QR vs Code 128 */}
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-blue-900">
          <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>QR Code vs. Code 128 Barcode:</strong> Standard phone cameras open QR code URLs directly. Code 128 barcodes store a variant SKU (like{' '}
            <code className="font-mono font-bold">RICE001-1KG</code>), so use this scanner page to read Code 128 barcodes on mobile devices.
          </p>
        </div>
      </div>
    </div>
  );
}
