import { AlertTriangle, Database, RefreshCw, LogIn } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Displays a clear, actionable database connection or RLS permission banner
 * without ever substituting fake or mock product records.
 */
export default function DatabaseErrorBanner({ error, onRetry }) {
  if (!error) return null;

  return (
    <div className="bg-amber-50 border border-amber-300 rounded-xl p-6 text-slate-900 shadow-sm">
      <div className="flex items-start gap-4">
        <div className="p-2.5 bg-amber-100 text-amber-800 rounded-lg shrink-0">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-bold text-slate-900">
            Supabase Database / Security Migration Required
          </h3>
          <p className="text-sm text-slate-700 mt-1 leading-relaxed">{error}</p>

          <div className="mt-4 bg-white border border-amber-200 rounded-lg p-4 text-xs text-slate-700 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Database className="w-4 h-4 text-blue-600" />
              <span>Required SQL Migration & Admin Role Setup:</span>
            </div>
            <p>
              1. Run{' '}
              <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono">
                supabase/migrations/002_public_scanning_images_and_inventory.sql
              </code>{' '}
              in your <strong>Supabase SQL Editor</strong>.
            </p>
            <p>
              2. Ensure your signed-in user has{' '}
              <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono">
                role = &apos;admin&apos;
              </code>{' '}
              in <code className="font-mono">public.profiles</code>.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Supabase Query
              </button>
            )}
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              Administrator Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
