"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { readPendingOnboarding, PENDING_ONBOARDING_KEY } from "@/features/auth/onboarding";
import type { ApiProfile } from "@/types/api";

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível concluir a autenticação.";
}

export function GoogleOAuthCallback() {
  const router = useRouter();
  const { session, loading, error: authError } = useAuth();
  const started = useRef(false);
  const [message, setMessage] = useState("A concluir o login Google...");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!session) return;
    if (started.current) return;
    started.current = true;

    void (async () => {
      try {
        const reconnectCalendar =
          new URLSearchParams(window.location.search).get("reconnect_calendar") === "1";
        setMessage("A preparar o teu perfil...");
        const profile = await apiRequest<ApiProfile>("/api/me", session.access_token);

        const preferences = readPendingOnboarding();
        if (preferences) {
          await apiRequest<ApiProfile>("/api/me", session.access_token, {
            method: "PATCH",
            body: {
              timezone: preferences.timezone,
              pomodoro_focus_minutes: preferences.focusMinutes,
              pomodoro_short_break_minutes: preferences.breakMinutes,
              onboarding_completed: true,
            },
          });
          window.localStorage.removeItem(PENDING_ONBOARDING_KEY);
        }

        if (reconnectCalendar) {
          if (!session.provider_refresh_token) {
            throw new Error("O Google não devolveu um token de renovação. Tenta novamente.");
          }
          setMessage("A reconectar o Google Calendar...");
          await apiRequest<ApiProfile>("/api/google-calendar/connect", session.access_token, {
            method: "POST",
            body: {
              provider_refresh_token: session.provider_refresh_token,
              calendar_name: profile.google_calendar.calendar_name || "Estudos",
            },
          });
        } else if (session.provider_refresh_token && !profile.google_calendar.connected) {
          setMessage("A ligar o Google Calendar...");
          await apiRequest<ApiProfile>("/api/google-calendar/connect", session.access_token, {
            method: "POST",
            body: {
              provider_refresh_token: session.provider_refresh_token,
              calendar_name: "Estudos",
            },
          });
        }

        router.replace(reconnectCalendar ? "/settings" : "/today");
      } catch (setupError) {
        setError(
          `O login Google foi concluído, mas não foi possível sincronizar o perfil ou o calendário: ${getErrorMessage(setupError)}`,
        );
      }
    })();
  }, [authError, loading, router, session]);

  const missingSessionError =
    !loading && !session
      ? authError ?? "A sessão Google não foi recebida. Tenta iniciar sessão novamente."
      : null;
  const visibleError = error ?? missingSessionError;

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-container-lowest px-6 text-on-surface">
      <section className="w-full max-w-lg rounded-xl border border-outline-variant bg-surface-container-low p-6 text-center">
        <h1 className="font-headline-md text-headline-md">A autenticar</h1>
        <p role={visibleError ? "alert" : "status"} className="mt-3 font-body-sm text-body-sm text-on-surface-variant">
          {visibleError ?? message}
        </p>
        {visibleError && (
          <div className="mt-5 flex justify-center gap-3">
            {session && (
              <button
                type="button"
                onClick={() =>
                  router.replace(
                    new URLSearchParams(window.location.search).get("reconnect_calendar") === "1"
                      ? "/settings"
                      : "/today",
                  )
                }
                className="rounded-lg bg-primary-container px-4 py-2 font-label-md text-label-md text-on-primary-container"
              >
                Continuar
              </button>
            )}
            <button
              type="button"
              onClick={() => router.replace("/login")}
              className="rounded-lg border border-outline-variant px-4 py-2 font-label-md text-label-md"
            >
              Voltar ao login
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
