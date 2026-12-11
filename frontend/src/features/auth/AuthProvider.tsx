"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { beginRequestActivity } from "@/lib/requestActivity";
import { ServerRequestLoading } from "@/components/ui/ServerRequestLoading";

interface AuthContextValue {
  session: Session | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: (reconnectCalendar?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ocorreu um erro de autenticação.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void Promise.resolve()
      .then(() => {
        if (!active) return null;
        const supabase = getSupabaseBrowserClient();
        const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
          if (!active) return;
          setSession(nextSession);
          setError(null);
          setLoading(false);
        });
        unsubscribe = () => data.subscription.unsubscribe();
        return supabase.auth.getSession();
      })
      .then((result) => {
        if (!active || !result) return;
        if (result.error) {
          setError(result.error.message);
          return;
        }
        setSession(result.data.session);
      })
      .catch((clientError: unknown) => {
        if (active) setError(errorMessage(clientError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const signInWithGoogle = useCallback(async (reconnectCalendar = false) => {
    const finishRequestActivity = beginRequestActivity();
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback${
            reconnectCalendar ? "?reconnect_calendar=1" : ""
          }`,
          scopes: "openid email profile https://www.googleapis.com/auth/calendar",
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });
      if (signInError) throw signInError;
    } finally {
      finishRequestActivity();
    }
  }, []);

  const signOut = useCallback(async () => {
    const finishRequestActivity = beginRequestActivity();
    try {
      const { error: signOutError } = await getSupabaseBrowserClient().auth.signOut();
      if (signOutError) throw signOutError;
    } finally {
      finishRequestActivity();
    }
  }, []);

  const value = useMemo(
    () => ({ session, loading, error, signInWithGoogle, signOut }),
    [session, loading, error, signInWithGoogle, signOut],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <ServerRequestLoading />
      </Suspense>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth tem de ser usado dentro de AuthProvider.");
  }
  return context;
}
