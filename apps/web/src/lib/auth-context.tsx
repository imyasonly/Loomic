"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { getServerBaseUrl } from "./env";

const TOKEN_STORAGE_KEY = "riffwave:access_token";

export interface AuthUser {
  id: string;
  email?: string;
  displayName?: string;
  avatarUrl?: string | null;
  user_metadata?: Record<string, unknown>;
}

export interface AuthSession {
  access_token: string;
  user: AuthUser;
}

interface AuthContextValue {
  user: AuthUser | null;
  session: AuthSession | null;
  loading: boolean;
  setSessionFromToken: (token: string, user: AuthUser) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem(TOKEN_STORAGE_KEY)
        : null;

    if (!token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetch(`${getServerBaseUrl()}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("unauthorized");
        const data = (await res.json()) as { user: AuthUser };
        if (cancelled) return;
        setUser(data.user);
        setSession({ access_token: token, user: data.user });
      })
      .catch(() => {
        if (cancelled) return;
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
        setSession(null);
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const setSessionFromToken = useCallback((token: string, nextUser: AuthUser) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
    setUser(nextUser);
    setSession({ access_token: token, user: nextUser });
  }, []);

  const signOut = useCallback(async () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    await fetch(`${getServerBaseUrl()}/api/auth/logout`, { method: "POST" }).catch(() => {});
    setSession(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, session, loading, setSessionFromToken, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
