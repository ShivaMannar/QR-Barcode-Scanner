import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

/**
 * Protects authenticated & administrator routes:
 * 1. Waits for Supabase session + profile verification on page load/refresh.
 * 2. Redirects unauthenticated visitors to `/login`.
 * 3. Redirects non-admin (`role = 'requester'`) users to `/requester`.
 */
export default function ProtectedRoute({ requireAdmin = true }) {
  const { loading, isAuthenticated, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <RefreshCw className="w-7 h-7 text-blue-600 animate-spin mb-3" />
        <p className="text-sm font-bold text-slate-900">
          Verifying Session & Role Permissions...
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Checking Supabase Auth session and assigned role
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/requester" replace />;
  }

  return <Outlet />;
}
