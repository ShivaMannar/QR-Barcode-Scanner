import { supabase } from './supabase';
import { formatSupabaseError } from './productService';

/**
 * Fetch all registered user profiles (`public.profiles`) — Administrator only.
 */
export async function fetchAllUserProfiles() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, created_at, updated_at')
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Fetching registered users'));
  }

  return (data || []).map((row) => ({
    ...row,
    role:
      String(row.role || 'requester').toLowerCase() === 'admin'
        ? 'admin'
        : 'requester',
  }));
}

/**
 * Update a registered user's role (`admin` or `requester`) — Administrator only.
 * Protected server-side by RLS + `prevent_self_role_change` trigger.
 */
export async function updateUserRole(userId, nextRole) {
  const normalizedRole =
    String(nextRole || '').toLowerCase() === 'admin' ? 'admin' : 'requester';

  const { data, error } = await supabase
    .from('profiles')
    .update({
      role: normalizedRole,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('id, email, full_name, role, updated_at')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Updating user role'));
  }

  return data;
}

/**
 * Fetch pre-assigned email roles (`public.preassigned_roles`) — Administrator only.
 */
export async function fetchPreassignedRoles() {
  const { data, error } = await supabase
    .from('preassigned_roles')
    .select('email, role, created_at, updated_at')
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Fetching pre-assigned roles'));
  }

  return data || [];
}

/**
 * Pre-assign an email address to `admin` or `requester` (and update `public.profiles`
 * immediately if that user has already registered).
 */
export async function savePreassignedRole(email, role) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }

  const normalizedRole =
    String(role || '').toLowerCase() === 'admin' ? 'admin' : 'requester';

  const { data, error } = await supabase
    .from('preassigned_roles')
    .upsert(
      {
        email: cleanEmail,
        role: normalizedRole,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'email' }
    )
    .select('email, role, updated_at')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Saving pre-assigned role'));
  }

  // If a user with this email already signed up, sync their profile role too
  await supabase
    .from('profiles')
    .update({
      role: normalizedRole,
      updated_at: new Date().toISOString(),
    })
    .ilike('email', cleanEmail);

  return data;
}

/**
 * Remove a pre-assigned email role entry.
 */
export async function removePreassignedRole(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const { error } = await supabase
    .from('preassigned_roles')
    .delete()
    .eq('email', cleanEmail);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Removing pre-assigned role'));
  }
}
