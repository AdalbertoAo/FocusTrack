"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthProvider";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) {
      router.replace("/login");
    }
  }, [loading, router, session]);

  if (loading || !session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface-container-lowest px-6 text-on-surface">
        <p role="status" className="font-body-md text-body-md text-on-surface-variant">
          A verificar a sessão...
        </p>
      </main>
    );
  }

  return children;
}
