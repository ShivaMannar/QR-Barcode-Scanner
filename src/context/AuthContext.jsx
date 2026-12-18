import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import {
  fetchVerifiedUserProfile,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async (currentUser) => {
    if (!currentUser) {
      setProfile(null);
      return null;
    }
    try {
      const verified = await fetchVerifiedUserProfile(currentUser);
      setProfile(verified);
      return verified;
    } catch {
      const fallback = {
        id: currentUser.id,
        email: currentUser.email,
        full_name: '',
        role: 'requester',
        isAdmin: false,
      };
      setProfile(fallback);
      return fallback;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data: { session: activeSession } }) => {
        if (!mounted) return;
        setSession(activeSession);
        const currentUser = activeSession?.user ?? null;
        setUser(currentUser);
        if (currentUser) {
          await refreshProfile(currentUser);
        } else {
          setProfile(null);
        }
        if (mounted) {
          setLoading(false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      const nextUser = nextSession?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        setLoading(true);
        await refreshProfile(nextUser);
        if (mounted) setLoading(false);
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [refreshProfile]);

  async function signIn(email, password) {
    const data = await signInWithEmail(email, password);
    const verifiedProfile = await refreshProfile(data.user);
    return { ...data, profile: verifiedProfile };
  }

  async function signUp({ email, password, fullName }) {
    const data = await signUpWithEmail({ email, password, fullName });
    if (data?.session && data?.user) {
      const verifiedProfile = await refreshProfile(data.user);
      return { ...data, profile: verifiedProfile };
    }
    return { ...data, profile: null };
  }

  async function signOut() {
    await signOutUser();
    setSession(null);
    setUser(null);
    setProfile(null);
  }

  const isAuthenticated = Boolean(user);
  const isAdmin = Boolean(user && profile?.role === 'admin');

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        isAuthenticated,
        isAdmin,
        signIn,
        signUp,
        signOut,
        refreshProfile: () => refreshProfile(user),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
