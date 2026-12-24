import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  beginGoogleSignIn,
  getAuthStatus,
  getCurrentUser,
  signInWithEmail as signInWithEmailRequest,
  signOutRequest,
  signUpWithEmail as signUpWithEmailRequest,
  updateUserUsername,
  type AuthUser,
} from '../lib/accountApi';

export type { AuthUser } from '../lib/accountApi';

interface AuthActionResult {
  error: string | null;
  message?: string;
  authenticated?: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  authConfigured: boolean;
  googleConfigured: boolean;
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

function getGoogleCallbackError(): string | null {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('authError');
  if (!code) return null;
  url.searchParams.delete('authError');
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  if (code === 'google_cancelled') return 'Google sign-in was cancelled.';
  if (code === 'google_state') return 'Google sign-in could not be verified. Please try again.';
  if (code === 'google_not_configured') return 'Google sign-in is not configured on the server.';
  return 'Google sign-in failed. Please try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authConfigured, setAuthConfigured] = useState(false);
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [callbackError] = useState<string | null>(getGoogleCallbackError);
  const [connectionError, setConnectionError] = useState<string | null>(callbackError);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const status = await getAuthStatus();
      setAuthConfigured(status.configured);
      setGoogleConfigured(status.googleConfigured);
      if (!status.configured) {
        setUser(null);
        setConnectionError(null);
        return;
      }
      setUser(await getCurrentUser());
      setConnectionError(callbackError);
    } catch (error) {
      setUser(null);
      setConnectionError(
        error instanceof Error ? error.message : 'Could not reach the account server.'
      );
    } finally {
      setLoading(false);
    }
  }, [callbackError]);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      try {
        setUser(await signInWithEmailRequest(email, password));
        setConnectionError(null);
        return { error: null, authenticated: true };
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : 'Could not sign in. Please try again.',
        };
      }
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      try {
        setUser(await signUpWithEmailRequest(email, password));
        setConnectionError(null);
        return { error: null, authenticated: true };
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : 'Could not create your account.',
        };
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    if (!googleConfigured) {
      return { error: 'Google sign-in is not configured on the server.' };
    }
    beginGoogleSignIn();
    return { error: null };
  }, [googleConfigured]);

  const updateUsername = useCallback(
    async (username: string): Promise<AuthActionResult> => {
      if (!user) return { error: 'Please sign in first.' };
      try {
        const savedUsername = await updateUserUsername(username);
        setUser((previous) =>
          previous ? { ...previous, username: savedUsername } : previous
        );
        return { error: null };
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : 'Could not save username.',
        };
      }
    },
    [user]
  );

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await signOutRequest();
      setConnectionError(null);
    } catch {
      setConnectionError('Could not reach the server to end your session.');
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authConfigured,
      googleConfigured,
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
      authConfigured,
      googleConfigured,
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
