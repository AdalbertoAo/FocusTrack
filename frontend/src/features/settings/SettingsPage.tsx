"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarDays,
  Check,
  ExternalLink,
  LoaderCircle,
  LogOut,
  RefreshCw,
  Save,
  Settings,
  Timer,
  Volume2,
  VolumeX,
} from "lucide-react";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { SidebarNav, type NavRoute } from "@/components/layout/SidebarNav";
import { useAuth } from "@/features/auth/AuthProvider";
import { apiRequest } from "@/lib/api";
import type { ApiProfile } from "@/types/api";

interface SettingsDraft {
  timezone: string;
  weekStartsOn: 0 | 1;
  focusMinutes: string;
  shortBreakMinutes: string;
  longBreakMinutes: string;
  cyclesBeforeLongBreak: string;
  soundEnabled: boolean;
}

interface ResyncResponse {
  processed: number;
  synced: number;
  failed: number;
}

const TIMEZONE_OPTIONS = [
  "Africa/Luanda",
  "Europe/Lisbon",
  "Europe/London",
  "America/Sao_Paulo",
  "America/Fortaleza",
  "America/Manaus",
  "America/New_York",
  "UTC",
];

function draftFromProfile(profile: ApiProfile): SettingsDraft {
  return {
    timezone: profile.timezone,
    weekStartsOn: profile.week_starts_on,
    focusMinutes: String(profile.pomodoro_focus_minutes),
    shortBreakMinutes: String(profile.pomodoro_short_break_minutes),
    longBreakMinutes: String(profile.pomodoro_long_break_minutes),
    cyclesBeforeLongBreak: String(profile.pomodoro_cycles_before_long_break),
    soundEnabled: profile.sound_enabled,
  };
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível concluir esta ação.";
}

function formatConnectedDate(value: string | null): string {
  if (!value) return "Data de ligação indisponível";
  return new Intl.DateTimeFormat("pt-PT", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function parseBoundedInteger(
  value: string,
  label: string,
  minimum: number,
  maximum: number,
): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${label}: indica um número inteiro entre ${minimum} e ${maximum}.`);
  }
  return parsed;
}

export function SettingsPage() {
  const { session, signInWithGoogle, signOut } = useAuth();
  const router = useRouter();
  const accessToken = session?.access_token;
  const [profile, setProfile] = useState<ApiProfile | null>(null);
  const [draft, setDraft] = useState<SettingsDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const userMetadata = session?.user.user_metadata ?? {};
  const nameFromMetadata = userMetadata.full_name ?? userMetadata.name;
  const avatarFromMetadata = userMetadata.avatar_url ?? userMetadata.picture;
  const displayName =
    profile?.full_name ||
    (typeof nameFromMetadata === "string" && nameFromMetadata.trim()) ||
    session?.user.email ||
    "Estudante";
  const avatarUrl = typeof avatarFromMetadata === "string" ? avatarFromMetadata : undefined;
  const timezoneOptions = profile && !TIMEZONE_OPTIONS.includes(profile.timezone)
    ? [...TIMEZONE_OPTIONS, profile.timezone]
    : TIMEZONE_OPTIONS;

  useEffect(() => {
    if (!accessToken) return;
    let active = true;

    void apiRequest<ApiProfile>("/api/me", accessToken)
      .then((profileData) => {
        if (!active) return;
        setProfile(profileData);
        setDraft(draftFromProfile(profileData));
        setError(null);
      })
      .catch((requestError: unknown) => {
        if (active) setError(messageFrom(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken, reloadKey]);

  const navigate = (route: NavRoute) => {
    if (route === "hoje") router.push("/today");
    else if (route === "frentes") router.push("/tracks");
    else if (route === "calendario") router.push("/calendar");
    else if (route === "metricas") router.push("/metrics");
    else if (route === "foco") router.push("/focus");
    else if (route === "configuracoes") router.push("/settings");
    else setError("Esta área ainda não está disponível.");
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      router.replace("/login");
    } catch (signOutError) {
      setError(messageFrom(signOutError));
    }
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accessToken || !draft) return;
    setSaving(true);
    setError(null);
    setFeedback(null);

    try {
      const updatedProfile = await apiRequest<ApiProfile>("/api/me", accessToken, {
        method: "PATCH",
        body: {
          timezone: draft.timezone,
          week_starts_on: draft.weekStartsOn,
          pomodoro_focus_minutes: parseBoundedInteger(
            draft.focusMinutes,
            "Foco",
            1,
            180,
          ),
          pomodoro_short_break_minutes: parseBoundedInteger(
            draft.shortBreakMinutes,
            "Pausa curta",
            1,
            60,
          ),
          pomodoro_long_break_minutes: parseBoundedInteger(
            draft.longBreakMinutes,
            "Pausa longa",
            1,
            90,
          ),
          pomodoro_cycles_before_long_break: parseBoundedInteger(
            draft.cyclesBeforeLongBreak,
            "Ciclos até à pausa longa",
            1,
            12,
          ),
          sound_enabled: draft.soundEnabled,
        },
      });
      setProfile(updatedProfile);
      setDraft(draftFromProfile(updatedProfile));
      setFeedback("As definições foram guardadas.");
    } catch (saveError) {
      setError(messageFrom(saveError));
    } finally {
      setSaving(false);
    }
  };

  const handleResync = async () => {
    if (!accessToken) return;
    setSyncing(true);
    setError(null);
    setFeedback(null);
    try {
      const result = await apiRequest<ResyncResponse>(
        "/api/google-calendar/resync",
        accessToken,
        { method: "POST" },
      );
      const updatedProfile = await apiRequest<ApiProfile>("/api/me", accessToken);
      setProfile(updatedProfile);
      setFeedback(
        result.failed > 0
          ? `${result.synced} de ${result.processed} sessões sincronizadas; ${result.failed} falharam.`
          : result.processed > 0
            ? `${result.synced} sessões sincronizadas com o Google Calendar.`
            : "Não há sessões pendentes de sincronização.",
      );
    } catch (syncError) {
      setError(messageFrom(syncError));
    } finally {
      setSyncing(false);
    }
  };

  const handleReconnect = async () => {
    setReconnecting(true);
    setError(null);
    setFeedback(null);
    try {
      await signInWithGoogle(true);
    } catch (reconnectError) {
      setError(messageFrom(reconnectError));
      setReconnecting(false);
    }
  };

  const handleTimezoneChange = (timezone: string) => {
    setDraft((current) => (current ? { ...current, timezone } : current));
  };

  const handleNumberChange = (
    field: "focusMinutes" | "shortBreakMinutes" | "longBreakMinutes" | "cyclesBeforeLongBreak",
    value: string,
  ) => {
    setDraft((current) => (current ? { ...current, [field]: value } : current));
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface antialiased selection:bg-primary-container selection:text-on-primary-container">
      <SidebarNav
        activeRoute="configuracoes"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
        avatarUrl={avatarUrl}
        displayName={displayName}
        onSignOut={() => void handleSignOut()}
      />

      <div className="min-h-screen pb-20 lg:pb-8 lg:pl-60">
        <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-8 sm:py-12">
          <header className="flex flex-col gap-1 pb-2">
            <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface sm:font-headline-lg sm:text-headline-lg">
              Definições
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant">
              Gere o temporizador Pomodoro, as integrações e as preferências da tua conta.
            </p>
            {profile?.email && (
              <p className="mt-1 font-label-sm text-label-sm text-outline">{profile.email}</p>
            )}
          </header>

          {error && (
            <section
              role="alert"
              className="flex items-start justify-between gap-4 rounded-xl border border-error/40 bg-error-container/20 p-4 text-error"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
                <p className="font-body-sm text-body-sm">{error}</p>
              </div>
              {!profile && (
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setError(null);
                    setReloadKey((key) => key + 1);
                  }}
                  className="shrink-0 rounded-md px-2 py-1 font-label-sm text-label-sm hover:bg-error-container/30"
                >
                  Tentar novamente
                </button>
              )}
            </section>
          )}

          {feedback && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-lg border border-secondary/30 bg-secondary/10 px-4 py-3 font-body-sm text-body-sm text-secondary"
            >
              <Check aria-hidden="true" size={16} />
              {feedback}
            </p>
          )}

          {loading || !profile || !draft ? (
            <section className="flex min-h-64 items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface-variant">
              <LoaderCircle aria-hidden="true" className="animate-spin" size={20} />
              <span className="font-body-sm text-body-sm">A carregar as definições...</span>
            </section>
          ) : (
            <form className="flex flex-col gap-6" onSubmit={(event) => void handleSave(event)}>
              <section className="flex flex-col gap-6 rounded-xl border border-outline-variant bg-surface-container-low p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3 border-b border-outline-variant pb-4">
                  <div className="flex items-center gap-2.5">
                    <Timer aria-hidden="true" className="text-primary" size={20} />
                    <h2 className="font-headline-sm text-headline-sm text-on-surface">
                      Pomodoro
                    </h2>
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface-variant">
                    Durações em minutos
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <NumberSetting
                    id="pomodoro-focus"
                    label="Foco"
                    value={draft.focusMinutes}
                    min={1}
                    max={180}
                    onChange={(value) => handleNumberChange("focusMinutes", value)}
                  />
                  <NumberSetting
                    id="pomodoro-short"
                    label="Pausa curta"
                    value={draft.shortBreakMinutes}
                    min={1}
                    max={60}
                    onChange={(value) => handleNumberChange("shortBreakMinutes", value)}
                  />
                  <NumberSetting
                    id="pomodoro-long"
                    label="Pausa longa"
                    value={draft.longBreakMinutes}
                    min={1}
                    max={90}
                    onChange={(value) => handleNumberChange("longBreakMinutes", value)}
                  />
                  <NumberSetting
                    id="pomodoro-cycles"
                    label="Ciclos até à pausa longa"
                    value={draft.cyclesBeforeLongBreak}
                    min={1}
                    max={12}
                    unit="ciclos"
                    onChange={(value) => handleNumberChange("cyclesBeforeLongBreak", value)}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-outline-variant pt-4">
                  <div className="flex items-start gap-3">
                    {draft.soundEnabled ? (
                      <Volume2 aria-hidden="true" className="mt-0.5 text-primary" size={18} />
                    ) : (
                      <VolumeX aria-hidden="true" className="mt-0.5 text-on-surface-variant" size={18} />
                    )}
                    <div className="flex flex-col gap-0.5">
                      <span className="font-body-md text-body-md text-on-surface">
                        Alerta sonoro
                      </span>
                      <span className="font-body-sm text-body-sm text-on-surface-variant">
                        Tocar um alerta ao terminar cada ciclo de foco ou pausa.
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Alerta sonoro"
                    aria-checked={draft.soundEnabled}
                    onClick={() =>
                      setDraft((current) =>
                        current ? { ...current, soundEnabled: !current.soundEnabled } : current,
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-primary-container/40 ${
                      draft.soundEnabled
                        ? "bg-primary-container"
                        : "bg-surface-container-highest"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 rounded-full shadow transition-transform ${
                        draft.soundEnabled
                          ? "translate-x-5 bg-on-primary-container"
                          : "translate-x-0.5 bg-on-surface-variant"
                      }`}
                    />
                  </button>
                </div>
              </section>

              <section className="flex flex-col gap-5 rounded-xl border border-outline-variant bg-surface-container-low p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-4">
                  <div className="flex items-center gap-2.5">
                    <CalendarDays aria-hidden="true" className="text-primary" size={20} />
                    <h2 className="font-headline-sm text-headline-sm text-on-surface">
                      Google Calendar
                    </h2>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-label-md text-label-md ${
                      profile.google_calendar.connected
                        ? "bg-secondary/15 text-secondary"
                        : "bg-surface-container-high text-on-surface-variant"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        profile.google_calendar.connected ? "bg-secondary" : "bg-outline"
                      }`}
                    />
                    {profile.google_calendar.connected ? "Conectado" : "Desconectado"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1 rounded-lg border border-outline-variant bg-surface-container p-3.5">
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      Conta ligada
                    </span>
                    <span className="break-all font-mono-data text-mono-data text-on-surface">
                      {profile.google_calendar.connected
                        ? profile.email
                        : "Nenhuma conta ligada"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 rounded-lg border border-outline-variant bg-surface-container p-3.5">
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      Agenda dedicada
                    </span>
                    <span className="flex items-center gap-2 font-body-md text-body-md font-medium text-on-surface">
                      <span className="h-2 w-2 rounded-full bg-primary-container" />
                      {profile.google_calendar.connected
                        ? profile.google_calendar.calendar_name
                        : "Estudos"}
                    </span>
                  </div>
                </div>

                {profile.google_calendar.connected && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline-variant/50 bg-surface-container/60 px-3.5 py-3">
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      Estado da sincronização
                    </span>
                    <span className="font-label-sm text-label-sm text-on-surface">
                      {profile.google_calendar.sync_enabled ? "Ativa" : "Pausada"}
                    </span>
                  </div>
                )}

                {profile.google_calendar.last_error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-error/35 bg-error-container/15 p-3 font-body-sm text-body-sm text-error"
                  >
                    {profile.google_calendar.last_error}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleResync()}
                    disabled={
                      syncing ||
                      !profile.google_calendar.connected ||
                      !profile.google_calendar.sync_enabled
                    }
                    className="inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-high px-4 py-2 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-variant disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {syncing ? (
                      <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
                    ) : (
                      <RefreshCw aria-hidden="true" size={17} />
                    )}
                    {syncing ? "A sincronizar..." : "Forçar ressincronização"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReconnect()}
                    disabled={reconnecting}
                    className="inline-flex items-center gap-2 rounded-lg border border-outline-variant px-4 py-2 font-label-md text-label-md text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:cursor-wait disabled:opacity-60"
                  >
                    {reconnecting ? (
                      <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
                    ) : (
                      <ExternalLink aria-hidden="true" size={17} />
                    )}
                    {profile.google_calendar.connected ? "Reconectar conta" : "Ligar conta"}
                  </button>
                </div>

                {profile.google_calendar.connected && (
                  <p className="font-label-sm text-label-sm text-on-surface-variant">
                    Ligado em {formatConnectedDate(profile.google_calendar.connected_at)}.
                  </p>
                )}
              </section>

              <section className="flex flex-col gap-6 rounded-xl border border-outline-variant bg-surface-container-low p-5 sm:p-6">
                <div className="flex items-center gap-2.5 border-b border-outline-variant pb-4">
                  <Settings aria-hidden="true" className="text-primary" size={20} />
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">
                    Preferências
                  </h2>
                </div>

                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex flex-col gap-0.5">
                    <label
                      htmlFor="timezone-select"
                      className="font-body-md text-body-md text-on-surface"
                    >
                      Fuso horário
                    </label>
                    <span className="font-body-sm text-body-sm text-on-surface-variant">
                      Usado para alinhar blocos de estudo e eventos do calendário.
                    </span>
                  </div>
                  <select
                    id="timezone-select"
                    value={draft.timezone}
                    onChange={(event) => handleTimezoneChange(event.target.value)}
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono-data text-mono-data text-on-surface outline-none transition focus:border-primary-container focus:ring-2 focus:ring-primary-container/25 sm:w-64"
                  >
                    {timezoneOptions.map((timezone) => (
                      <option key={timezone} value={timezone}>
                        {timezone}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col justify-between gap-3 border-t border-outline-variant pt-4 sm:flex-row sm:items-center">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-body-md text-body-md text-on-surface">
                      Dia de início da semana
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant">
                      Define o primeiro dia apresentado na grelha semanal.
                    </span>
                  </div>
                  <div
                    aria-label="Dia de início da semana"
                    className="inline-flex rounded-lg border border-outline-variant bg-surface-container-lowest p-1"
                    role="group"
                  >
                    <button
                      type="button"
                      aria-pressed={draft.weekStartsOn === 1}
                      onClick={() =>
                        setDraft((current) =>
                          current ? { ...current, weekStartsOn: 1 } : current,
                        )
                      }
                      className={`rounded-md px-4 py-1.5 font-label-md text-label-md transition-colors ${
                        draft.weekStartsOn === 1
                          ? "bg-surface-container-high text-on-surface"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      Segunda
                    </button>
                    <button
                      type="button"
                      aria-pressed={draft.weekStartsOn === 0}
                      onClick={() =>
                        setDraft((current) =>
                          current ? { ...current, weekStartsOn: 0 } : current,
                        )
                      }
                      className={`rounded-md px-4 py-1.5 font-label-md text-label-md transition-colors ${
                        draft.weekStartsOn === 0
                          ? "bg-surface-container-high text-on-surface"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      Domingo
                    </button>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-3 border-t border-outline-variant pt-4 sm:flex-row sm:items-center">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-body-md text-body-md text-on-surface">
                      Sessão da conta
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant">
                      Encerrar a sessão atual neste dispositivo.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="inline-flex items-center gap-2 self-start rounded-lg px-3.5 py-2 font-label-md text-label-md text-error transition-colors hover:bg-error-container/30 sm:self-auto"
                  >
                    <LogOut aria-hidden="true" size={17} />
                    Sair
                  </button>
                </div>
              </section>

              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 font-label-md text-label-md font-semibold text-on-primary-container transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
                >
                  {saving ? (
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
                  ) : (
                    <Save aria-hidden="true" size={17} />
                  )}
                  {saving ? "A guardar..." : "Guardar definições"}
                </button>
              </div>
            </form>
          )}
        </main>
      </div>

      <MobileBottomNav
        activeRoute="configuracoes"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
      />
    </div>
  );
}

function NumberSetting({
  id,
  label,
  value,
  min,
  max,
  unit = "min",
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  min: number;
  max: number;
  unit?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-label-md text-label-md text-on-surface-variant">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          step={1}
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 pr-16 font-mono-data text-mono-data text-on-surface outline-none transition focus:border-primary-container focus:ring-2 focus:ring-primary-container/25"
        />
        <span className="pointer-events-none absolute right-3 font-mono-data text-mono-data text-on-surface-variant">
          {unit}
        </span>
      </div>
      <span className="font-label-sm text-label-sm text-outline">
        Entre {min} e {max}
      </span>
    </div>
  );
}
