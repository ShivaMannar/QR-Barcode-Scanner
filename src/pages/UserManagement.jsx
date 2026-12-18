import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  ShieldCheck,
  UserCheck,
  MailPlus,
  RefreshCw,
  Save,
  Trash2,
  Info,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  fetchAllUserProfiles,
  fetchPreassignedRoles,
  removePreassignedRole,
  savePreassignedRole,
  updateUserRole,
} from '../services/userService';
import { DEFAULT_ADMIN_EMAIL } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import DatabaseErrorBanner from '../components/DatabaseErrorBanner';

export default function UserManagement() {
  const { user, refreshProfile } = useAuth();

  const [profiles, setProfiles] = useState([]);
  const [preassigned, setPreassigned] = useState([]);
  const [draftRoles, setDraftRoles] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingUserId, setSavingUserId] = useState(null);

  // Pre-assign email form state
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState('requester');
  const [addingPreassigned, setAddingPreassigned] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profilesData, preassignedData] = await Promise.all([
        fetchAllUserProfiles(),
        fetchPreassignedRoles(),
      ]);
      setProfiles(profilesData);
      setPreassigned(preassignedData);

      const drafts = {};
      profilesData.forEach((p) => {
        drafts[p.id] = p.role;
      });
      setDraftRoles(drafts);
    } catch (err) {
      setError(
        err.message ||
          'Failed to load users and roles. Ensure migration 003_roles_user_management_and_demo_stock.sql is applied.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const adminCount = useMemo(
    () => profiles.filter((p) => p.role === 'admin').length,
    [profiles]
  );

  const requesterCount = useMemo(
    () => profiles.filter((p) => p.role !== 'admin').length,
    [profiles]
  );

  async function handleRoleSave(profileRow) {
    const selectedRole = draftRoles[profileRow.id] || profileRow.role;
    if (selectedRole === profileRow.role) {
      toast('Role is already set to ' + selectedRole);
      return;
    }

    if (profileRow.role === 'admin' && selectedRole !== 'admin' && adminCount <= 1) {
      toast.error(
        'Cannot demote the last remaining administrator. Promote another user to Admin first.'
      );
      return;
    }

    setSavingUserId(profileRow.id);
    try {
      await updateUserRole(profileRow.id, selectedRole);
      toast.success(
        `Updated ${profileRow.email} role to ${
          selectedRole === 'admin' ? 'Admin' : 'Requester'
        }`
      );
      await loadUsers();
      if (profileRow.id === user?.id) {
        await refreshProfile();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to update user role');
    } finally {
      setSavingUserId(null);
    }
  }

  async function handlePreassignSubmit(e) {
    e.preventDefault();
    if (!newEmail.trim()) {
      toast.error('Please enter an email address.');
      return;
    }

    setAddingPreassigned(true);
    try {
      await savePreassignedRole(newEmail, newRole);
      toast.success(
        `Saved role "${newRole}" for ${newEmail.trim().toLowerCase()}`
      );
      setNewEmail('');
      setNewRole('requester');
      await loadUsers();
    } catch (err) {
      toast.error(err.message || 'Failed to pre-assign email role');
    } finally {
      setAddingPreassigned(false);
    }
  }

  async function handleRemovePreassigned(targetEmail) {
    if (targetEmail.toLowerCase() === DEFAULT_ADMIN_EMAIL.toLowerCase()) {
      toast.error('Default administrator email cannot be removed.');
      return;
    }

    try {
      await removePreassignedRole(targetEmail);
      toast.success(`Removed pre-assigned role for ${targetEmail}`);
      await loadUsers();
    } catch (err) {
      toast.error(err.message || 'Failed to remove pre-assigned role');
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            User &amp; Role Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage registered accounts and assign <strong>Admin</strong> or{' '}
            <strong>Requester</strong> roles (`public.profiles`)
          </p>
        </div>

        <button
          type="button"
          onClick={loadUsers}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Users</span>
        </button>
      </div>

      {/* Role Permissions Explanation */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3 text-xs text-blue-900">
        <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <p className="font-bold text-sm">How Roles Work (`Admin` vs `Requester`)</p>
          <p>
            <strong>Admin</strong> accounts have full access to manage products, upload Supabase Storage images, update demonstration stock, generate QR/barcode labels, and change other users&apos; roles. <strong>Requester</strong> accounts can sign in to the Requester Portal and scan/verify products, and can be promoted to <strong>Admin</strong> (or switched back to <strong>Requester</strong>) anytime below.
          </p>
        </div>
      </div>

      {error && <DatabaseErrorBanner error={error} onRetry={loadUsers} />}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Registered Users
            </span>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">
              {profiles.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 text-blue-600 border border-blue-200">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Active Admins
            </span>
            <p className="text-3xl font-extrabold text-emerald-700 mt-1">
              {adminCount}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Requesters
            </span>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">
              {requesterCount}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-100 text-slate-700 border border-slate-200">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Registered Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Registered Accounts (`public.profiles`)
          </h2>
          <span className="text-xs text-slate-500">
            Select a role and click Save Role
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <RefreshCw className="w-5 h-5 text-blue-600 animate-spin mx-auto mb-2" />
            Loading registered users...
          </div>
        ) : profiles.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No users have signed up yet. Create an account on <code>/login</code> to see it listed here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">User &amp; Email</th>
                  <th className="py-3 px-4">Current Role</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Change Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {profiles.map((p) => {
                  const isCurrentUser = p.id === user?.id;
                  const isDefaultAdmin =
                    String(p.email || '').toLowerCase() ===
                    DEFAULT_ADMIN_EMAIL.toLowerCase();
                  const selectedRole = draftRoles[p.id] || p.role;
                  const isSaving = savingUserId === p.id;
                  const isSoleAdmin = p.role === 'admin' && adminCount <= 1;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">
                            {p.full_name || p.email}
                          </span>
                          {isCurrentUser && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                              You
                            </span>
                          )}
                          {isDefaultAdmin && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Default Admin
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-xs text-slate-500 block mt-0.5">
                          {p.email}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                            p.role === 'admin'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {p.role === 'admin' ? (
                            <ShieldCheck className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          <span>{p.role}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-slate-500">
                        {p.created_at
                          ? new Date(p.created_at).toLocaleDateString()
                          : '—'}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <select
                            value={selectedRole}
                            disabled={isSaving || isSoleAdmin}
                            onChange={(e) =>
                              setDraftRoles((prev) => ({
                                ...prev,
                                [p.id]: e.target.value,
                              }))
                            }
                            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                          >
                            <option value="admin">Admin</option>
                            <option value="requester">Requester</option>
                          </select>

                          <button
                            type="button"
                            disabled={
                              isSaving ||
                              selectedRole === p.role ||
                              isSoleAdmin
                            }
                            onClick={() => handleRoleSave(p)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition disabled:opacity-40"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{isSaving ? 'Saving...' : 'Save Role'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pre-Assign Role by Email (Before User Signs Up) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <MailPlus className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Pre-Assign Email Roles (Default Admin &amp; Invited Users)
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Assign <strong>Admin</strong> or <strong>Requester</strong> to an email address ahead of time. When that person signs up on <code>/login</code>, they automatically get the assigned role.
          </p>
        </div>

        <form
          onSubmit={handlePreassignSubmit}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="teammate@example.com"
            className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            className="px-3.5 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-slate-50"
          >
            <option value="requester">Requester</option>
            <option value="admin">Admin</option>
          </select>
          <button
            type="submit"
            disabled={addingPreassigned}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition disabled:opacity-50"
          >
            {addingPreassigned ? 'Saving...' : 'Save Email Role'}
          </button>
        </form>

        {preassigned.length > 0 && (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden text-xs">
            {preassigned.map((item) => {
              const isDefault =
                item.email.toLowerCase() === DEFAULT_ADMIN_EMAIL.toLowerCase();
              return (
                <div
                  key={item.email}
                  className="px-4 py-2.5 flex items-center justify-between bg-slate-50/60"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-semibold text-slate-900">
                      {item.email}
                    </span>
                    {isDefault && (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        Default Admin
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                        item.role === 'admin'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-white text-slate-700 border border-slate-200'
                      }`}
                    >
                      {item.role}
                    </span>
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => handleRemovePreassigned(item.email)}
                        title="Remove pre-assignment"
                        className="p-1 text-slate-400 hover:text-red-600 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
