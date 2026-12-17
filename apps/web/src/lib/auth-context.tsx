"use client";

import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { getServerBaseUrl } from "./env";

const TOKEN_STORAGE_KEY = "riffwave:access_token";

/**
 * Backoff schedule for re-verifying a stored token when the backend is
 * unreachable / returns a transient 5xx. The last value repeats indefinitely
 * so a short network or backend blip never forces the user back to /login.
 */
const AUTH_RETRY_DELAYS_MS = [400, 1000, 2000, 4000];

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

function readStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Monotonic id for in-flight /api/auth/me verifications. Any newer
  // verification (or an explicit sign-in/sign-out) invalidates older ones.
  const verifySeqRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPendingVerification = useCallback(() => {
    verifySeqRef.current += 1;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const verifyStoredToken = useCallback(
    (token: string) => {
      cancelPendingVerification();
      const seq = verifySeqRef.current;
      setLoading(true);

      const run = async (attempt: number): Promise<void> => {
        if (seq !== verifySeqRef.current) return;

        // Token was removed or replaced while we were waiting — stop.
        if (readStoredToken() !== token) {
          if (seq === verifySeqRef.current) {
            setSession(null);
            setUser(null);
            setLoading(false);
          }
          return;
        }

        try {
          const res = await fetch(`${getServerBaseUrl()}/api/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (seq !== verifySeqRef.current) return;

          // Only an explicit 401/403 means the token is really rejected
          // (expired / invalid / account suspended). Only then clear it.
          if (res.status === 401 || res.status === 403) {
            if (readStoredToken() === token) {
              try {
                window.localStorage.removeItem(TOKEN_STORAGE_KEY);
              } catch {
                // ignore storage failures
              }
            }
            setSession(null);
            setUser(null);
            setLoading(false);
            return;
          }

          if (!res.ok) {
            throw new Error(
              `GET /api/auth/me failed with status ${res.status}`,
            );
          }

          const data = (await res.json()) as { user?: AuthUser };
          if (seq !== verifySeqRef.current) return;
          if (!data?.user?.id) {
            throw new Error("GET /api/auth/me returned no user");
          }

          setUser(data.user);
          setSession({ access_token: token, user: data.user });
          setLoading(false);
        } catch {
          if (seq !== verifySeqRef.current) return;
          // Network error / timeout / 5xx / aborted navigation: this does NOT
          // mean the token is invalid. Keep the stored token and retry with
          // backoff instead of wiping the login state.
          const delay =
            AUTH_RETRY_DELAYS_MS[
              Math.min(attempt, AUTH_RETRY_DELAYS_MS.length - 1)
            ];
          retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            void run(attempt + 1);
          }, delay);
        }
      };

      void run(0);
    },
    [cancelPendingVerification],
  );

  useEffect(() => {
    // The throwaway "open new tab" loading page never consumes auth state.
    // Skipping the probe there avoids aborting an in-flight /api/auth/me when
    // the parent immediately redirects the tab to /canvas.
    if (
      typeof window !== "undefined" &&
      window.location.pathname.replace(/\/+$/, "") === "/loading-preview"
    ) {
      return cancelPendingVerification;
    }

    const token = readStoredToken();
    if (token) {
      verifyStoredToken(token);
    } else {
      setLoading(false);
    }
    return cancelPendingVerification;
  }, [verifyStoredToken, cancelPendingVerification]);

  // Keep tabs in sync: signing in/out in one tab updates localStorage, which
  // fires a `storage` event in every other open tab.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== TOKEN_STORAGE_KEY) return;
      const token = readStoredToken();
      if (!token) {
        cancelPendingVerification();
        setSession(null);
        setUser(null);
        setLoading(false);
        return;
      }
      verifyStoredToken(token);
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [verifyStoredToken, cancelPendingVerification]);

  const setSessionFromToken = useCallback(
    (token: string, nextUser: AuthUser) => {
      cancelPendingVerification();
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
        } catch {
          // ignore storage failures
        }
      }
      setUser(nextUser);
      setSession({ access_token: token, user: nextUser });
      setLoading(false);
    },
    [cancelPendingVerification],
  );

  const signOut = useCallback(async () => {
    cancelPendingVerification();
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      } catch {
        // ignore storage failures
      }
    }
    await fetch(`${getServerBaseUrl()}/api/auth/logout`, {
      method: "POST",
    }).catch(() => {});
    setSession(null);
    setUser(null);
    setLoading(false);
  }, [cancelPendingVerification]);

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
