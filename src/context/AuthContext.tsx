import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  apiGetGoogleAuthUrl,
  apiLogin,
  apiLogout,
  apiSetUsername,
  apiSignUp,
  fetchAuthStatus,
  type AuthUser,
} from '../lib/mongoApi';

interface AuthActionResult {
  error: string | null;
  authenticated?: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  mongoConfigured: boolean;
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mongoConfigured, setMongoConfigured] = useState(false);
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const status = await fetchAuthStatus();
      setMongoConfigured(status.mongoConfigured);
      setGoogleConfigured(status.googleConfigured);
      setConnectionError(status.connectionError ?? null);
      setUser(status.user ?? null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      const data = event.data as { type?: string } | null;
      if (!data || typeof data.type !== 'string') return;
      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        void refreshAuth();
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [refreshAuth]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const res = await apiLogin(email, password);
      if (res.error) return { error: res.error };
      setUser(res.user);
      return { error: null };
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const res = await apiSignUp(email, password);
      if (res.error) return { error: res.error };
      setUser(res.user);
      return { error: null };
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    const res = await apiGetGoogleAuthUrl();
    if (res.error || !res.url) {
      return { error: res.error || 'Google Sign-In is not available right now.' };
    }

    const popup = window.open(
      res.url,
      'meridian_google_oauth',
      'width=520,height=660,menubar=no,toolbar=no,status=no'
    );
    if (!popup) {
      return { error: 'Pop-up was blocked by your browser. Allow pop-ups and try again.' };
    }
    popupRef.current = popup;

    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
    }

    return new Promise<AuthActionResult>((resolve) => {
      let settled = false;
      const finish = (result: AuthActionResult) => {
        if (settled) return;
        settled = true;
        if (pollTimerRef.current !== null) {
          window.clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
        }
        window.removeEventListener('message', handlePopupMessage);
        popupRef.current = null;
        resolve(result);
      };

      const handlePopupMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        if (event.source !== popup) return;
        const data = event.data as { type?: string; error?: string } | null;
        if (!data) return;
        if (data.type === 'OAUTH_AUTH_SUCCESS') {
          void refreshAuth().then(() => finish({ error: null, authenticated: true }));
        } else if (data.type === 'OAUTH_AUTH_ERROR') {
          finish({ error: data.error || 'Google sign-in failed.', authenticated: false });
        }
      };

      window.addEventListener('message', handlePopupMessage);

      pollTimerRef.current = window.setInterval(() => {
        if (popup.closed) {
          void fetchAuthStatus()
            .then((status) => {
              setMongoConfigured(status.mongoConfigured);
              setGoogleConfigured(status.googleConfigured);
              setConnectionError(status.connectionError ?? null);
              setUser(status.user ?? null);
              finish({ error: null, authenticated: Boolean(status.user) });
            })
            .catch(() => finish({ error: null, authenticated: false }));
        }
      }, 500);
    });
  }, [refreshAuth]);

  const updateUsername = useCallback(
    async (username: string): Promise<AuthActionResult> => {
      const res = await apiSetUsername(username);
      if (res.error || !res.user) {
        return { error: res.error || 'Could not save username.' };
      }
      setUser(res.user);
      return { error: null };
    },
    []
  );

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await apiLogout();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      mongoConfigured,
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
      mongoConfigured,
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
