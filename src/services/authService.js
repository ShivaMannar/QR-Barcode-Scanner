import { supabase } from './supabase';

export const DEFAULT_ADMIN_EMAIL = 'venkatavasukrotha@gmail.com';

/**
 * Sign in with email and password via Supabase Auth.
 */
export async function signInWithEmail(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Register a new user account via Supabase Auth.
 * Database trigger `public.handle_new_user()` automatically assigns `admin`
 * to `venkatavasukrotha@gmail.com` (or pre-assigned admins) and `requester` to others.
 */
export async function signUpWithEmail({ email, password, fullName = '' }) {
  const cleanEmail = email.trim();
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        full_name: fullName.trim(),
      },
    },
  });

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Sign out current session.
 */
export async function signOutUser() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw error;
  }
}

/**
 * Fetch the authenticated user's profile and role (`admin` | `requester`) from `public.profiles`
 * and verify administrator status via `public.is_admin()`.
 */
export async function fetchVerifiedUserProfile(user) {
  if (!user?.id) {
    return null;
  }

  let profileData = null;
  let isAdminVerified = false;

  const { data: row, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', user.id)
    .maybeSingle();

  if (!profileError && row) {
    profileData = row;
    isAdminVerified = String(row.role || '').toLowerCase() === 'admin';
  }

  const { data: rpcAdmin, error: rpcError } = await supabase.rpc('is_admin');
  if (!rpcError && typeof rpcAdmin === 'boolean') {
    isAdminVerified = rpcAdmin;
  }

  const rawRole = String(profileData?.role || 'requester').toLowerCase();
  const resolvedRole = isAdminVerified
    ? 'admin'
    : rawRole === 'customer'
    ? 'requester'
    : rawRole || 'requester';

  return {
    id: user.id,
    email: profileData?.email || user.email,
    full_name: profileData?.full_name || user.user_metadata?.full_name || '',
    role: resolvedRole,
    isAdmin: resolvedRole === 'admin',
  };
}
