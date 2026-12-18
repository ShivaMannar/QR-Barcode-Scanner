import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserCheck,
  QrCode,
  ScanLine,
  LogOut,
  LogIn,
  RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

/**
 * Portal shown when a signed-in user has `role = 'requester'`.
 * Allows scanning QR codes / Code 128 barcodes and refreshing role status
 * once an Administrator promotes their account in `/users`.
 */
export default function CustomerPortal() {
  const { user, profile, signOut, isAdmin, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [refreshing, setRefreshing] = useState(false);

  async function handleSignOut() {
    try {
      await signOut();
      toast.success('Signed out');
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Could not sign out');
    }
  }

  async function handleCheckRole() {
    setRefreshing(true);
    try {
      const updated = await refreshProfile();
      if (updated?.role === 'admin') {
        toast.success('Your account now has Admin access! Redirecting...');
        navigate('/dashboard', { replace: true });
      } else {
        toast('Your current role is Requester.');
      }
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl shadow-md p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Requester Portal
            </h1>
            <p className="text-xs text-slate-500">
              Signed-in product verification &amp; barcode scanning access
            </p>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 space-y-2">
          <p>
            <strong>Signed in as:</strong>{' '}
            <span className="font-mono">{user?.email || 'Guest'}</span>
          </p>
          <p className="flex items-center gap-2">
            <strong>Assigned Role:</strong>{' '}
            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold uppercase text-[11px]">
              {profile?.role || 'requester'}
            </span>
          </p>
          <p className="text-slate-500 pt-1 leading-relaxed">
            Your account is currently set to <strong>Requester</strong>. You can scan QR codes and Code 128 SKU barcodes to view live product details, pricing, and stock availability. An Administrator can change your role to <strong>Admin</strong> anytime from <strong>Users &amp; Roles</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/scanner"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition"
            >
              <ScanLine className="w-4 h-4" />
              <span>Open Barcode &amp; QR Scanner</span>
            </Link>

            {user && !isAdmin && (
              <button
                type="button"
                disabled={refreshing}
                onClick={handleCheckRole}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                />
                <span>Refresh Role</span>
              </button>
            )}
          </div>

          {isAdmin ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
            >
              <QrCode className="w-4 h-4" />
              <span>Admin Dashboard</span>
            </Link>
          ) : user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
