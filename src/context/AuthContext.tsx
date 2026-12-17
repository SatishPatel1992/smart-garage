import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { auth as apiAuth, setAccessToken, setSessionRefresher } from '../api/client';
import { clearSession, loadSession, saveSession, type StoredSession, type StoredUser } from '../auth/session';

type User = StoredUser;

type AuthState = {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
};

type AuthContextValue = AuthState & {
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function applySession(session: StoredSession): AuthState {
  setAccessToken(session.accessToken);
  return { ...session, isLoading: false };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    accessToken: null,
    refreshToken: null,
    isLoading: true,
  });
  const refreshTokenRef = useRef<string | null>(null);

  const persist = useCallback(async (session: StoredSession) => {
    refreshTokenRef.current = session.refreshToken;
    setState(applySession(session));
    await saveSession(session);
  }, []);

  const logout = useCallback(() => {
    refreshTokenRef.current = null;
    setAccessToken(null);
    setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      isLoading: false,
    });
    void clearSession();
  }, []);

  const renewAccess = useCallback(async (): Promise<boolean> => {
    const refreshToken = refreshTokenRef.current;
    if (!refreshToken) return false;
    try {
      const res = await apiAuth.refresh(refreshToken);
      await persist({
        accessToken: res.accessToken,
        refreshToken,
        user: res.user,
      });
      return true;
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) logout();
      return false;
    }
  }, [logout, persist]);

  useEffect(() => {
    setSessionRefresher(renewAccess);
    return () => setSessionRefresher(null);
  }, [renewAccess]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadSession();
      if (cancelled) return;
      if (!saved) {
        setState((current) => ({ ...current, isLoading: false }));
        return;
      }
      refreshTokenRef.current = saved.refreshToken;
      setAccessToken(saved.accessToken);
      try {
        const res = await apiAuth.refresh(saved.refreshToken);
        if (cancelled) return;
        await persist({
          accessToken: res.accessToken,
          refreshToken: saved.refreshToken,
          user: res.user,
        });
      } catch (err) {
        if (cancelled) return;
        const status = (err as { status?: number }).status;
        if (status === 401) {
          refreshTokenRef.current = null;
          setAccessToken(null);
          await clearSession();
          setState({ user: null, accessToken: null, refreshToken: null, isLoading: false });
          return;
        }
        setState(applySession(saved));
      }
    })();
    return () => { cancelled = true; };
  }, [persist]);

  const login = useCallback(async (email: string, password: string) => {
    setState((current) => ({ ...current, isLoading: true }));
    try {
      const res = await apiAuth.login(email.trim(), password);
      await persist({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        user: res.user,
      });
    } finally {
      setState((current) => ({ ...current, isLoading: false }));
    }
  }, [persist]);

  const value: AuthContextValue = {
    ...state,
    login,
    logout,
    isAuthenticated: !!state.accessToken,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
