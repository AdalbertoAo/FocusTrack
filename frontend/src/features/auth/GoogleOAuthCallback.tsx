"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, LoaderCircle, ShieldCheck, Zap } from "lucide-react";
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
  const [message, setMessage] = useState("A validar a sessão Google...");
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
        setMessage("A acordar o servidor e a preparar o teu perfil...");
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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0b0f17] px-6 py-10 text-[#e5e7eb]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-[#6366f1]/10 to-transparent"
      />
      <section className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#151923] p-7 text-center shadow-2xl shadow-black/30 sm:p-9">
        <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-xl border border-[#6366f1]/30 bg-[#6366f1]/15 text-[#a5a6ff]">
          <Zap aria-hidden="true" size={24} />
        </div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          A preparar o teu espaço
        </h1>
        <div
          role={visibleError ? "alert" : "status"}
          aria-live="polite"
          className="mt-5 flex items-center justify-center gap-2 text-sm text-[#c7c9d2]"
        >
          {visibleError ? (
            <AlertCircle aria-hidden="true" className="shrink-0 text-[#ffb4ab]" size={18} />
          ) : (
            <LoaderCircle
              aria-hidden="true"
              className="shrink-0 animate-spin text-[#a5a6ff]"
              size={18}
            />
          )}
          <span>{visibleError ?? message}</span>
        </div>
        {!visibleError && (
          <>
            <p className="mt-4 text-sm leading-relaxed text-[#a3a8b7]">
              Se o servidor esteve inativo, pode demorar um pouco a iniciar. Estamos a tratar do
              teu perfil e do calendário.
            </p>
            <div className="mt-6 flex items-center justify-center gap-2 text-xs text-[#a3a8b7]/80">
              <ShieldCheck aria-hidden="true" className="text-[#4edea3]" size={15} />
              A tua sessão está protegida
            </div>
          </>
        )}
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
