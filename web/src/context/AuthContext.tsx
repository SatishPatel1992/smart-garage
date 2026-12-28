import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { auth as apiAuth, setAccessToken, getAccessToken, me as meApi, subscriptions as subscriptionsApi } from '../api/client';
import type { SubscriptionAccessDto } from '../api/client';

type User = { id: string; email: string; name: string | null; role: string | null; branchId?: string | null };

type AuthState = {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  subscription: SubscriptionAccessDto | null;
  subscriptionLoading: boolean;
  subscriptionError: string | null;
};

type AuthContextValue = AuthState & {
  login: (email: string, password: string) => Promise<void>;
  registerGarage: (body: {
    garageName: string;
    ownerName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<void>;
  logout: () => void;
  refreshSubscription: () => Promise<SubscriptionAccessDto | null>;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const sessionEpoch = React.useRef(0);
  const [state, setState] = useState<AuthState>({
    user: null,
    accessToken: getAccessToken(),
    refreshToken: null,
    isLoading: true,
    subscription: null,
    subscriptionLoading: true,
    subscriptionError: null,
  });

  const fetchSubscription = useCallback(async (ticket = sessionEpoch.current) => {
    setState((s) => ({ ...s, subscriptionLoading: true, subscriptionError: null }));
    try {
      const subscription = await subscriptionsApi.current();
      if (ticket !== sessionEpoch.current) return null;
      setState((s) => ({ ...s, subscription, subscriptionLoading: false, subscriptionError: null }));
      return subscription;
    } catch (error) {
      if (ticket !== sessionEpoch.current) return null;
      const message = error instanceof Error ? error.message : 'Could not load subscription access.';
      setState((s) => ({
        ...s,
        subscription: null,
        subscriptionLoading: false,
        subscriptionError: message,
      }));
      throw error;
    }
  }, []);

  useEffect(() => {
    const ticket = sessionEpoch.current;
    const token = getAccessToken();
    if (!token) {
      setState((s) => ({ ...s, isLoading: false, subscriptionLoading: false }));
      return;
    }
    setAccessToken(token);
    meApi.get().then(
      (res) => {
        if (ticket !== sessionEpoch.current) return;
        setState((s) => ({
          ...s,
          user: res.user,
          accessToken: token,
          refreshToken: null,
          isLoading: false,
          subscription: null,
          subscriptionLoading: true,
          subscriptionError: null,
        }));
        void fetchSubscription(ticket).catch((error: unknown) => {
          console.error('Signed-in session could not load subscription access:', error);
        });
      },
      (error: unknown) => {
        if (ticket !== sessionEpoch.current) return;
        setAccessToken(null);
        setState({
          user: null,
          accessToken: null,
          refreshToken: null,
          isLoading: false,
          subscription: null,
          subscriptionLoading: false,
          subscriptionError: null,
        });
        console.error('Unable to restore the saved sign-in session:', error);
      }
    );
  }, [fetchSubscription]);

  const login = useCallback(async (email: string, password: string) => {
    setState((s) => ({ ...s, isLoading: true }));
    try {
      const res = await apiAuth.login(email.trim(), password);
      const ticket = ++sessionEpoch.current;
      setAccessToken(res.accessToken);
      setState({
        user: res.user,
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        isLoading: false,
        subscription: null,
        subscriptionLoading: true,
        subscriptionError: null,
      });
      void fetchSubscription(ticket).catch((error: unknown) => {
        console.error('Signed in, but unable to load subscription access:', error);
      });
    } finally {
      setState((s) => ({ ...s, isLoading: false }));
    }
  }, [fetchSubscription]);

  const registerGarage = useCallback(async (body: {
    garageName: string;
    ownerName: string;
    email: string;
    phone: string;
    password: string;
  }) => {
    setState((s) => ({ ...s, isLoading: true }));
    try {
      const res = await apiAuth.registerGarage({
        garageName: body.garageName.trim(),
        ownerName: body.ownerName.trim(),
        email: body.email.trim(),
        phone: body.phone.trim(),
        password: body.password,
      });
      const ticket = ++sessionEpoch.current;
      setAccessToken(res.accessToken);
      setState({
        user: res.user,
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        isLoading: false,
        subscription: null,
        subscriptionLoading: true,
        subscriptionError: null,
      });
      void fetchSubscription(ticket).catch((error: unknown) => {
        console.error('Garage registered, but unable to load subscription access:', error);
      });
    } finally {
      setState((s) => ({ ...s, isLoading: false }));
    }
  }, [fetchSubscription]);

  const refreshSubscription = fetchSubscription;

  const logout = useCallback(() => {
    sessionEpoch.current += 1;
    setAccessToken(null);
    setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      isLoading: false,
      subscription: null,
      subscriptionLoading: false,
      subscriptionError: null,
    });
  }, []);

  const value: AuthContextValue = {
    ...state,
    login,
    registerGarage,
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
