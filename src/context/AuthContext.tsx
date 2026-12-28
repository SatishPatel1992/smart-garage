import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { auth as apiAuth, me as meApi, setAccessToken, setSessionRefresher, subscriptions as subscriptionsApi } from '../api/client';
import type { SubscriptionAccessDto } from '../api/client';
import { clearSession, loadSession, saveSession, type StoredSession, type StoredUser } from '../auth/session';

type User = StoredUser;

type AuthState = {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  subscription: SubscriptionAccessDto | null;
  subscriptionLoading: boolean;
};

type AuthContextValue = AuthState & {
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshSubscription: () => Promise<SubscriptionAccessDto | null>;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function applySession(session: StoredSession, subscription: SubscriptionAccessDto | null = null): AuthState {
  setAccessToken(session.accessToken);
  return { ...session, isLoading: false, subscription, subscriptionLoading: false };
}

async function loadCurrentSubscription(): Promise<SubscriptionAccessDto | null> {
  try {
    return await subscriptionsApi.current();
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    accessToken: null,
    refreshToken: null,
    isLoading: true,
    subscription: null,
    subscriptionLoading: true,
  });
  const refreshTokenRef = useRef<string | null>(null);
  const sessionEpoch = useRef(0);

  const persist = useCallback(async (session: StoredSession, ticket = sessionEpoch.current) => {
    await saveSession(session);
    if (ticket !== sessionEpoch.current) {
      refreshTokenRef.current = null;
      setAccessToken(null);
      await clearSession();
      return;
    }
    refreshTokenRef.current = session.refreshToken;
    setAccessToken(session.accessToken);
    const [subscription, me] = await Promise.all([
      loadCurrentSubscription(),
      meApi.get().catch(() => null),
    ]);
    if (ticket !== sessionEpoch.current) return;
    const nextSession = me?.user
      ? { ...session, user: { ...session.user, role: me.user.role, branchId: me.user.branchId ?? null, name: me.user.name } }
      : session;
    await saveSession(nextSession);
    setState(applySession(nextSession, subscription));
  }, []);

  const logout = useCallback(() => {
    sessionEpoch.current += 1;
    refreshTokenRef.current = null;
    setAccessToken(null);
    setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      isLoading: false,
      subscription: null,
      subscriptionLoading: false,
    });
    void clearSession();
  }, []);

  const renewAccess = useCallback(async (): Promise<boolean> => {
    const ticket = sessionEpoch.current;
    const refreshToken = refreshTokenRef.current;
    if (!refreshToken) return false;
    try {
      const res = await apiAuth.refresh(refreshToken);
      if (ticket !== sessionEpoch.current) return false;
      await persist({
        accessToken: res.accessToken,
        refreshToken,
        user: res.user,
      }, ticket);
      return ticket === sessionEpoch.current;
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401 && ticket === sessionEpoch.current) logout();
      return false;
    }
  }, [logout, persist]);

  useEffect(() => {
    setSessionRefresher(renewAccess);
    return () => setSessionRefresher(null);
  }, [renewAccess]);

  useEffect(() => {
    let cancelled = false;
    const ticket = sessionEpoch.current;
    (async () => {
      const saved = await loadSession();
      if (cancelled || ticket !== sessionEpoch.current) return;
      if (!saved) {
        setState((current) => ({ ...current, isLoading: false, subscriptionLoading: false }));
        return;
      }
      refreshTokenRef.current = saved.refreshToken;
      setAccessToken(saved.accessToken);
      try {
        const res = await apiAuth.refresh(saved.refreshToken);
        if (cancelled || ticket !== sessionEpoch.current) return;
        await persist({
          accessToken: res.accessToken,
          refreshToken: saved.refreshToken,
          user: res.user,
        }, ticket);
      } catch (err) {
        if (cancelled || ticket !== sessionEpoch.current) return;
        const status = (err as { status?: number }).status;
        if (status === 401) {
          refreshTokenRef.current = null;
          setAccessToken(null);
          await clearSession();
          setState({ user: null, accessToken: null, refreshToken: null, isLoading: false, subscription: null, subscriptionLoading: false });
          return;
        }
        const subscription = await loadCurrentSubscription();
        if (cancelled || ticket !== sessionEpoch.current) return;
        setState(applySession(saved, subscription));
      }
    })();
    return () => { cancelled = true; };
  }, [persist]);

  const login = useCallback(async (email: string, password: string) => {
    setState((current) => ({ ...current, isLoading: true }));
    try {
      const res = await apiAuth.login(email.trim(), password);
      const ticket = ++sessionEpoch.current;
      await persist({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        user: res.user,
      }, ticket);
    } finally {
      setState((current) => ({ ...current, isLoading: false }));
    }
  }, [persist]);

  const refreshSubscription = useCallback(async () => {
    const subscription = await loadCurrentSubscription();
    setState((current) => ({ ...current, subscription, subscriptionLoading: false }));
    return subscription;
  }, []);

  const value: AuthContextValue = {
    ...state,
    login,
    logout,
    refreshSubscription,
    isAuthenticated: !!state.accessToken,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
