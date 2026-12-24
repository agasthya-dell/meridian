import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import {
  fetchUserUsername,
  isSupabaseConfigured,
  supabase,
  updateUserUsername,
} from '../lib/supabase';
import { getAuthErrorMessage } from '../utils/accountSync';

export interface AuthUser {
  id: string;
  email: string;
  username?: string;
  name?: string;
  provider: string;
}

interface AuthActionResult {
  error: string | null;
  message?: string;
  authenticated?: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  supabaseConfigured: boolean;
  connectionError: string | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signInWithGoogle: () => Promise<AuthActionResult>;
  updateUsername: (username: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function mapSupabaseUser(sbUser: User): Promise<AuthUser> {
  const username = await fetchUserUsername(sbUser.id);
  const fullName =
    typeof sbUser.user_metadata?.full_name === 'string'
      ? sbUser.user_metadata.full_name.trim()
      : typeof sbUser.user_metadata?.name === 'string'
      ? sbUser.user_metadata.name.trim()
      : undefined;
  const provider =
    typeof sbUser.app_metadata?.provider === 'string' ? sbUser.app_metadata.provider : 'email';

  return {
    id: sbUser.id,
    email: sbUser.email || '',
    username,
    name: fullName || undefined,
    provider,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const refreshAuth = useCallback(async () => {
    if (!supabase) {
      setUser(null);
      setConnectionError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        setConnectionError(getAuthErrorMessage(error.message));
        setUser(null);
      } else if (data.session?.user) {
        setConnectionError(null);
        setUser(await mapSupabaseUser(data.session.user));
      } else {
        setConnectionError(null);
        setUser(null);
      }
    } catch {
      setConnectionError('Could not reach Supabase Auth. Check your project URL and key.');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    void supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!active) return;
        if (error) {
          setConnectionError(getAuthErrorMessage(error.message));
          setUser(null);
        } else if (data.session?.user) {
          setConnectionError(null);
          const mapped = await mapSupabaseUser(data.session.user);
          if (active) setUser(mapped);
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        if (active) {
          setConnectionError('Could not reach Supabase Auth. Check your project URL and key.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session?.user) {
        setUser(null);
        return;
      }
      void mapSupabaseUser(session.user).then((mapped) => {
        if (active) setUser(mapped);
      });
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return { error: 'Supabase is not configured yet.' };
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        return { error: getAuthErrorMessage(error?.message) };
      }
      setUser(await mapSupabaseUser(data.user));
      return { error: null, authenticated: true };
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return { error: 'Supabase is not configured yet.' };
      }
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        return { error: getAuthErrorMessage(error.message) };
      }
      if (data.session?.user) {
        setUser(await mapSupabaseUser(data.session.user));
        return { error: null, authenticated: true };
      }
      return {
        error: null,
        authenticated: false,
        message: 'Check your email inbox to confirm your account, then sign in.',
      };
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    if (!supabase) {
      return { error: 'Supabase is not configured yet.' };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) {
      return { error: getAuthErrorMessage(error.message), authenticated: false };
    }
    return { error: null };
  }, []);

  const updateUsername = useCallback(
    async (username: string): Promise<AuthActionResult> => {
      if (!user) {
        return { error: 'Please sign in first.' };
      }
      const res = await updateUserUsername(user.id, username);
      if (res.error || !res.username) {
        return { error: res.error || 'Could not save username.' };
      }
      setUser((prev) => (prev ? { ...prev, username: res.username! } : prev));
      return { error: null };
    },
    [user]
  );

  const signOut = useCallback(async (): Promise<void> => {
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore network errors during sign out and still clear local state
      }
    }
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      supabaseConfigured: isSupabaseConfigured,
      connectionError,
      loading,
      refreshAuth,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      updateUsername,
      signOut,
    }),
    [
      user,
      connectionError,
      loading,
      refreshAuth,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      updateUsername,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
