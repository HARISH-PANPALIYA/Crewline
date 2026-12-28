"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { apiFetch, setAuthTokens, silentRefresh } from "@/lib/api";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { UserSummary } from "@/lib/types";

interface AuthContextValue {
  user: UserSummary | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserSummary>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasRole: (role: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async (): Promise<UserSummary | null> => {
    try {
      const me = await apiFetch<UserSummary>("/users/me");
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const sb = getSupabase();

    if (isSupabaseConfigured && sb) {
      sb.auth.getSession().then(async ({ data }) => {
        if (data.session?.access_token) {
          setAuthTokens(data.session.access_token, null);
          if (mounted) await fetchMe();
        } else if (mounted) {
          setUser(null);
        }
        if (mounted) setLoading(false);
      });

      const { data: sub } = sb.auth.onAuthStateChange(async (_event, session) => {
        if (session?.access_token) {
          setAuthTokens(session.access_token, null);
          if (mounted) await fetchMe();
        } else {
          setAuthTokens(null, null);
          if (mounted) setUser(null);
        }
      });

      return () => {
        mounted = false;
        sub.subscription.unsubscribe();
      };
    }

    (async () => {
      const ok = await silentRefresh();
      if (ok && mounted) {
        await fetchMe();
      }
      if (mounted) setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [fetchMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      if (isSupabaseConfigured) {
        const sb = getSupabase();
        if (!sb) throw new Error("Supabase client is not initialized.");
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
        if (!data.session?.access_token) {
          throw new Error("Please verify your email address before signing in.");
        }
        setAuthTokens(data.session.access_token, null);
        const me = await fetchMe();
        if (!me) throw new Error("Failed to sync your account with the Crewline API.");
        return me;
      }

      const res = await apiFetch<{
        access_token: string;
        csrf_token: string;
        user: UserSummary;
      }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        skipAuth: true,
      });
      setAuthTokens(res.access_token, res.csrf_token);
      setUser(res.user);
      return res.user;
    },
    [fetchMe]
  );

  const logout = useCallback(async () => {
    if (isSupabaseConfigured) {
      const sb = getSupabase();
      await sb?.auth.signOut();
    } else {
      try {
        await apiFetch("/auth/logout", { method: "POST" });
      } catch {
        // Clear local state regardless
      }
    }
    setAuthTokens(null, null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    await fetchMe();
  }, [fetchMe]);

  const hasRole = useCallback(
    (role: string) => Boolean(user?.roles.includes(role)),
    [user]
  );

  const value = useMemo(
    () => ({ user, loading, login, logout, refreshUser, hasRole }),
    [user, loading, login, logout, refreshUser, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
