import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  QrCode,
  Lock,
  Mail,
  User,
  ShieldCheck,
  ScanLine,
  CheckCircle2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_ADMIN_EMAIL } from '../services/authService';

export default function Login() {
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmationNotice, setConfirmationNotice] = useState('');

  const { signIn, signUp, isAuthenticated, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loading && isAuthenticated) {
      if (isAdmin) {
        const target = location.state?.from?.pathname || '/dashboard';
        navigate(target, { replace: true });
      } else {
        navigate('/requester', { replace: true });
      }
    }
  }, [loading, isAuthenticated, isAdmin, navigate, location.state]);

  async function handleSubmit(e) {
    e.preventDefault();
    setConfirmationNotice('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      toast.error('Please enter your email address and password.');
      return;
    }

    if (mode === 'signup' && password.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const { profile } = await signIn(cleanEmail, password);
        if (profile?.role === 'admin') {
          toast.success('Signed in as Administrator');
          const target = location.state?.from?.pathname || '/dashboard';
          navigate(target, { replace: true });
        } else {
          toast.success('Signed in as Requester');
          navigate('/requester', { replace: true });
        }
      } else {
        const res = await signUp({
          email: cleanEmail,
          password,
          fullName,
        });

        if (res?.session) {
          const assignedRole = res.profile?.role || 'requester';
          toast.success(
            `Account created! Signed in as ${
              assignedRole === 'admin' ? 'Administrator' : 'Requester'
            }.`
          );
          navigate(assignedRole === 'admin' ? '/dashboard' : '/requester', {
            replace: true,
          });
        } else {
          setConfirmationNotice(
            `Account registered for ${cleanEmail}! Please check your inbox and click the confirmation link from Supabase, then sign in below.`
          );
          setMode('signin');
          toast.success('Account created! Please check your email to confirm.');
        }
      }
    } catch (err) {
      toast.error(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center items-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="p-7 pb-5">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-sm">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900 leading-tight">
                  SmartQR Portal Login
                </h1>
                <p className="text-xs text-slate-500">
                  Admin &amp; Requester Access
                </p>
              </div>
            </div>

            <Link
              to="/scanner"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
            >
              <ScanLine className="w-3.5 h-3.5 text-blue-600" />
              <span>Public Scanner</span>
            </Link>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setConfirmationNotice('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                mode === 'signin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setConfirmationNotice('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="px-7 pb-7 space-y-4">
          {confirmationNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{confirmationNotice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your Name"
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition disabled:opacity-50 shadow-sm"
            >
              {submitting
                ? mode === 'signin'
                  ? 'Signing In...'
                  : 'Creating Account...'
                : mode === 'signin'
                ? 'Sign In'
                : 'Create Account'}
            </button>
          </form>

          {/* Role Assignment Explanation */}
          <div className="pt-4 border-t border-slate-200 space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Role-Based Access (`Admin` &amp; `Requester`)</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Default Admin (<code className="font-mono font-semibold text-slate-700">{DEFAULT_ADMIN_EMAIL}</code>) automatically receives <strong>Admin</strong> access on registration. Other users register as <strong>Requester</strong> and can be switched between <strong>Admin</strong> and <strong>Requester</strong> anytime by an Administrator under <strong>Users &amp; Roles</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
