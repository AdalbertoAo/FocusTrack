"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  CalendarPlus,
  Check,
  Clock3,
  Flag,
  LoaderCircle,
  Timer,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { SidebarNav, type NavRoute } from "@/components/layout/SidebarNav";
import { useAuth } from "@/features/auth/AuthProvider";
import { apiRequest } from "@/lib/api";
import type {
  ApiAnalyticsTrackProgress,
  ApiDifficultyRadarItem,
  ApiProfile,
  ApiWeeklyAnalytics,
} from "@/types/api";

type MetricsPeriod = "this-week" | "last-week" | "last-4-weeks";

interface MetricsData {
  weekWindow: ApiWeeklyAnalytics["week_window"];
  summary: ApiWeeklyAnalytics["summary"];
  trackProgress: ApiAnalyticsTrackProgress[];
  difficultyRadar: ApiDifficultyRadarItem[];
  periodWeeks: number;
  comparisonSummary: ApiWeeklyAnalytics["summary"] | null;
}

const PERIOD_OPTIONS: { value: MetricsPeriod; label: string }[] = [
  { value: "this-week", label: "Esta semana" },
  { value: "last-week", label: "Semana passada" },
  { value: "last-4-weeks", label: "Últimas 4 semanas" },
];

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível carregar as métricas.";
}

function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = Math.round(minutes % 60);
  if (!hours) return `${remainingMinutes}m`;
  if (!remainingMinutes) return `${hours}h`;
  return `${hours}h ${String(remainingMinutes).padStart(2, "0")}m`;
}

function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

function sumSummary(
  summaries: ApiWeeklyAnalytics["summary"][],
): ApiWeeklyAnalytics["summary"] {
  return summaries.reduce(
    (total, summary) => ({
      total_focused_minutes: total.total_focused_minutes + summary.total_focused_minutes,
      completed_pomodoros: total.completed_pomodoros + summary.completed_pomodoros,
      goals_met: total.goals_met + summary.goals_met,
      goals_total: total.goals_total + summary.goals_total,
    }),
    {
      total_focused_minutes: 0,
      completed_pomodoros: 0,
      goals_met: 0,
      goals_total: 0,
    },
  );
}

function buildMetricsData(
  periodWeeks: ApiWeeklyAnalytics[],
  comparison: ApiWeeklyAnalytics | null,
): MetricsData {
  const firstWeek = periodWeeks[0];
  if (periodWeeks.length === 1) {
    return {
      weekWindow: firstWeek.week_window,
      summary: firstWeek.summary,
      trackProgress: firstWeek.track_progress,
      difficultyRadar: firstWeek.difficulty_radar,
      periodWeeks: 1,
      comparisonSummary: comparison?.summary ?? null,
    };
  }

  const summary = sumSummary(periodWeeks.map((week) => week.summary));
  const tracks = new Map<string, ApiAnalyticsTrackProgress>();
  for (const track of firstWeek.track_progress) {
    const focusedTotal = periodWeeks.reduce(
      (total, week) =>
        total +
        (week.track_progress.find((item) => item.track_id === track.track_id)?.focused_minutes ??
          0),
      0,
    );
    const averageFocused = Math.round(focusedTotal / periodWeeks.length);
    const progressPercent =
      track.weekly_goal_minutes > 0
        ? Math.min(100, Math.round((averageFocused / track.weekly_goal_minutes) * 1000) / 10)
        : averageFocused > 0
          ? 100
          : 0;
    tracks.set(track.track_id, {
      ...track,
      focused_minutes: averageFocused,
      progress_percent: progressPercent,
      goal_met: track.weekly_goal_minutes > 0 && averageFocused >= track.weekly_goal_minutes,
    });
  }

  const oldestWeek = periodWeeks[periodWeeks.length - 1];
  return {
    weekWindow: {
      ...firstWeek.week_window,
      start_at: oldestWeek.week_window.start_at,
      week_offset: -3,
    },
    summary,
    trackProgress: [...tracks.values()],
    difficultyRadar: firstWeek.difficulty_radar,
    periodWeeks: periodWeeks.length,
    comparisonSummary: null,
  };
}

function formatWindow(window: MetricsData["weekWindow"]): string {
  const start = new Intl.DateTimeFormat("pt-PT", {
    day: "numeric",
    month: "short",
    timeZone: window.timezone,
  }).format(new Date(window.start_at));
  const lastDay = new Date(Date.parse(window.end_at) - 1000);
  const end = new Intl.DateTimeFormat("pt-PT", {
    day: "numeric",
    month: "short",
    timeZone: window.timezone,
  }).format(lastDay);
  return `${start} – ${end}`;
}

function difficultyLabel(difficulty: ApiDifficultyRadarItem["difficulty"]): string {
  switch (difficulty) {
    case "hard":
      return "Difícil";
    case "medium":
      return "Médio";
    case "easy":
      return "Fácil";
    default:
      return "Não avaliado";
  }
}

function difficultyClass(difficulty: ApiDifficultyRadarItem["difficulty"]): string {
  if (difficulty === "hard") return "border-tertiary/35 bg-tertiary/15 text-tertiary";
  if (difficulty === "medium") return "border-primary/30 bg-primary/10 text-primary";
  if (difficulty === "easy") return "border-secondary/30 bg-secondary/10 text-secondary";
  return "border-outline-variant bg-surface-container-high text-on-surface-variant";
}

function overflowLabel(item: ApiDifficultyRadarItem): string {
  if (!item.is_overflow) return "Sem estouro";
  const overrunPercent = Math.round(
    (item.overflow_minutes / Math.max(1, item.estimated_minutes)) * 100,
  );
  return `+${formatMinutes(item.overflow_minutes)} (+${overrunPercent}%)`;
}

export function MetricsPage() {
  const { session, signOut } = useAuth();
  const router = useRouter();
  const accessToken = session?.access_token;
  const [profile, setProfile] = useState<ApiProfile | null>(null);
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [period, setPeriod] = useState<MetricsPeriod>("this-week");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    const selectedOffsets =
      period === "this-week"
        ? [0]
        : period === "last-week"
          ? [-1]
          : [0, -1, -2, -3];
    const comparisonOffset = period === "this-week" ? -1 : -2;
    const offsets =
      period === "last-4-weeks"
        ? selectedOffsets
        : [...selectedOffsets, comparisonOffset];

    void Promise.all([
      apiRequest<ApiProfile>("/api/me", accessToken),
      Promise.all(
        offsets.map((offset) => {
          const query = new URLSearchParams({ week_offset: String(offset) });
          return apiRequest<ApiWeeklyAnalytics>(`/api/analytics?${query}`, accessToken);
        }),
      ),
    ])
      .then(([profileData, reports]) => {
        if (!active) return;
        const selectedReports =
          period === "last-4-weeks" ? reports : [reports[0]];
        const comparison = period === "last-4-weeks" ? null : reports[1];
        setProfile(profileData);
        setMetrics(buildMetricsData(selectedReports, comparison));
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
  }, [accessToken, period, reloadKey]);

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

  const choosePeriod = (nextPeriod: MetricsPeriod) => {
    setPeriod(nextPeriod);
    setLoading(true);
    setError(null);
  };

  const scheduleTopic = (topicId: string) => {
    router.push(`/calendar?new=1&topic=${encodeURIComponent(topicId)}`);
  };

  const focusChange =
    metrics?.comparisonSummary && metrics.comparisonSummary.total_focused_minutes > 0
      ? Math.round(
          ((metrics.summary.total_focused_minutes -
            metrics.comparisonSummary.total_focused_minutes) /
            metrics.comparisonSummary.total_focused_minutes) *
            100,
        )
      : null;
  const goalsPercent =
    metrics && metrics.summary.goals_total > 0
      ? (metrics.summary.goals_met / metrics.summary.goals_total) * 100
      : 0;
  const rangeLabel = metrics ? formatWindow(metrics.weekWindow) : "";

  return (
    <div className="min-h-screen bg-surface text-on-surface antialiased selection:bg-primary-container selection:text-on-primary-container">
      <SidebarNav
        activeRoute="metricas"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
        avatarUrl={avatarUrl}
        displayName={displayName}
        onSignOut={() => void handleSignOut()}
      />

      <div className="min-h-screen pb-20 lg:pb-8 lg:pl-60">
        <main className="mx-auto flex w-full max-w-[1500px] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
          <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface sm:font-headline-lg sm:text-headline-lg">
                Métricas &amp; Radar
              </h1>
              <p className="font-body-md text-body-md text-on-surface-variant">
                Acompanha o teu foco e identifica tópicos que precisam de atenção.
              </p>
              {rangeLabel && (
                <span className="mt-1 font-label-sm text-label-sm text-outline">
                  {rangeLabel} · {metrics?.weekWindow.timezone}
                </span>
              )}
            </div>
            <div
              aria-label="Seletor de período"
              className="inline-flex max-w-full self-start overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-low p-1 sm:self-auto"
              role="group"
            >
              {PERIOD_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={period === option.value}
                  onClick={() => choosePeriod(option.value)}
                  className={`shrink-0 rounded-md px-3 py-1.5 font-label-md text-label-md transition-colors ${
                    period === option.value
                      ? "bg-surface-container-high font-semibold text-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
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
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setLoading(true);
                  setReloadKey((key) => key + 1);
                }}
                className="shrink-0 rounded-md px-2 py-1 font-label-sm text-label-sm hover:bg-error-container/30"
              >
                Tentar novamente
              </button>
            </section>
          )}

          {loading || !metrics || !profile ? (
            <section className="flex min-h-72 items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low text-on-surface-variant">
              <LoaderCircle aria-hidden="true" className="animate-spin" size={20} />
              <span className="font-body-sm text-body-sm">A carregar métricas...</span>
            </section>
          ) : (
            <>
              <section aria-label="Resumo do período" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <MetricCard
                  label={
                    metrics.periodWeeks > 1
                      ? "Tempo focado no período"
                      : "Total focado na semana"
                  }
                  icon={<Clock3 aria-hidden="true" size={18} />}
                  color="primary"
                  value={formatMinutes(metrics.summary.total_focused_minutes)}
                  detail={
                    focusChange === null ? null : (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-label-sm text-label-sm ${
                          focusChange >= 0
                            ? "bg-secondary/15 text-secondary"
                            : "bg-error/15 text-error"
                        }`}
                      >
                        {focusChange >= 0 ? (
                          <TrendingUp aria-hidden="true" size={13} />
                        ) : (
                          <TrendingDown aria-hidden="true" size={13} />
                        )}
                        {focusChange > 0 ? "+" : ""}
                        {focusChange}%
                      </span>
                    )
                  }
                />
                <MetricCard
                  label="Pomodoros concluídos"
                  icon={<Timer aria-hidden="true" size={18} />}
                  color="secondary"
                  value={`${metrics.summary.completed_pomodoros} ciclos`}
                  detail={
                    <span className="font-mono-data text-[11px] text-on-surface-variant">
                      {profile.pomodoro_focus_minutes} min / ciclo
                    </span>
                  }
                />
                <MetricCard
                  label={metrics.periodWeeks > 1 ? "Metas semanais batidas" : "Metas batidas"}
                  icon={<Flag aria-hidden="true" size={18} />}
                  color="tertiary"
                  value={`${metrics.summary.goals_met} de ${metrics.summary.goals_total}`}
                  detail={
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      {formatPercent(goalsPercent)} do período
                    </span>
                  }
                />
              </section>

              <section
                aria-labelledby="chart-title"
                className="flex flex-col gap-5 rounded-xl border border-outline-variant bg-surface-container-low p-4 sm:p-5"
              >
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h2 id="chart-title" className="font-headline-sm text-headline-sm text-on-surface">
                      Horas focadas vs. meta semanal por frente
                    </h2>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      {metrics.periodWeeks > 1
                        ? "Média semanal do período comparada com a meta definida."
                        : "Tempo líquido de foco comparado com a meta desta semana."}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 font-label-sm text-label-sm text-on-surface-variant">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                      Focado
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full border border-outline-variant bg-surface-container-highest" />
                      Meta
                    </span>
                  </div>
                </div>

                {metrics.trackProgress.length ? (
                  <div className="flex flex-col gap-4">
                    {metrics.trackProgress.map((track) => (
                      <div key={track.track_id} className="flex flex-col gap-1.5">
                        <div className="flex flex-col justify-between gap-1 text-body-sm sm:flex-row sm:items-center">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: track.color }}
                            />
                            <span className="font-medium text-on-surface">{track.track_name}</span>
                            {track.weekly_goal_minutes > 0 && track.goal_met && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-secondary/15 px-2 py-0.5 font-label-sm text-label-sm text-secondary">
                                <Check aria-hidden="true" size={12} />
                                Meta batida
                              </span>
                            )}
                          </div>
                          <span className="font-mono-data text-mono-data text-on-surface">
                            {formatMinutes(track.focused_minutes)}
                            <span className="text-on-surface-variant">
                              {" "}
                              /{" "}
                              {track.weekly_goal_minutes > 0
                                ? `${formatMinutes(track.weekly_goal_minutes)}${
                                    metrics.periodWeeks > 1 ? " / sem" : ""
                                  }`
                                : "sem meta"}
                            </span>
                          </span>
                        </div>
                        <div
                          className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container-highest"
                          aria-label={`${track.track_name}: ${track.progress_percent}% da meta semanal`}
                          role="img"
                        >
                          <div
                            className="h-full rounded-full transition-[width]"
                            style={{
                              width:
                                track.weekly_goal_minutes > 0
                                  ? `${Math.min(100, track.progress_percent)}%`
                                  : "0%",
                              backgroundColor: track.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-outline-variant/50 bg-surface-container p-4 font-body-sm text-body-sm text-on-surface-variant">
                    Ainda não tens frentes ativas para apresentar.
                  </p>
                )}
              </section>

              <section
                aria-labelledby="radar-title"
                className="flex flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-outline-variant bg-surface-container p-4 sm:flex-row sm:items-center sm:p-5">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-error/30 bg-error-container/40 text-error">
                      <BarChart3 aria-hidden="true" size={19} />
                    </div>
                    <div>
                      <h2 id="radar-title" className="font-headline-sm text-headline-sm text-on-surface">
                        Radar de dificuldade
                      </h2>
                      <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
                        Tópicos prioritários por estouro de tempo e dificuldade manual.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-error/20 bg-error-container/30 px-2.5 py-1 font-label-sm text-label-sm text-error sm:self-auto">
                    <span className="h-1.5 w-1.5 rounded-full bg-error" />
                    {metrics.difficultyRadar.length}{" "}
                    {metrics.difficultyRadar.length === 1 ? "tópico crítico" : "tópicos críticos"}
                  </span>
                </div>

                {metrics.difficultyRadar.length ? (
                  <>
                    <div className="hidden overflow-x-auto lg:block">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-outline-variant bg-surface-container-lowest/60 font-label-sm text-label-sm text-on-surface-variant">
                            <th className="px-4 py-3 font-medium">Tópico</th>
                            <th className="px-4 py-3 font-medium">Frente</th>
                            <th className="px-4 py-3 text-right font-medium">Estimado</th>
                            <th className="px-4 py-3 text-right font-medium">Focado real</th>
                            <th className="px-4 py-3 font-medium">Diferença</th>
                            <th className="px-4 py-3 font-medium">Dificuldade manual</th>
                            <th className="px-4 py-3 text-right font-medium">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/60 font-body-md text-body-md">
                          {metrics.difficultyRadar.map((item) => (
                            <tr
                              key={item.topic_id}
                              className="transition-colors hover:bg-surface-container-high/40"
                            >
                              <td className="px-4 py-3.5 font-medium text-on-surface">
                                {item.title}
                              </td>
                              <td className="px-4 py-3.5">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-high px-2.5 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: item.track_color }}
                                  />
                                  {item.track_name}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono-data text-mono-data text-on-surface-variant">
                                {formatMinutes(item.estimated_minutes)}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono-data text-mono-data text-on-surface">
                                {formatMinutes(item.actual_focus_minutes)}
                              </td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 font-mono-data text-[11px] ${
                                    item.is_overflow
                                      ? "border-error/25 bg-error-container/50 text-error"
                                      : "border-outline-variant bg-surface-container-high text-on-surface-variant"
                                  }`}
                                >
                                  {overflowLabel(item)}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <DifficultyBadge difficulty={item.difficulty} />
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => scheduleTopic(item.topic_id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-3 py-1.5 font-label-md text-label-md text-on-primary-container transition-colors hover:bg-primary"
                                >
                                  <CalendarPlus aria-hidden="true" size={15} />
                                  Agendar sessão
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="divide-y divide-outline-variant/60 lg:hidden">
                      {metrics.difficultyRadar.map((item) => (
                        <article key={item.topic_id} className="flex flex-col gap-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-col gap-1">
                              <h3 className="font-body-md text-body-md font-semibold text-on-surface">
                                {item.title}
                              </h3>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: item.track_color }}
                                  />
                                  {item.track_name}
                                </span>
                                <DifficultyBadge difficulty={item.difficulty} />
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-full border px-2 py-0.5 font-mono-data text-[11px] ${
                                item.is_overflow
                                  ? "border-error/25 bg-error-container/50 text-error"
                                  : "border-outline-variant bg-surface-container-high text-on-surface-variant"
                              }`}
                            >
                              {overflowLabel(item)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-label-sm text-label-sm text-on-surface-variant">
                              <span>
                                Estimado:{" "}
                                <strong className="font-mono-data text-on-surface">
                                  {formatMinutes(item.estimated_minutes)}
                                </strong>
                              </span>
                              <span>
                                Real:{" "}
                                <strong className="font-mono-data text-on-surface">
                                  {formatMinutes(item.actual_focus_minutes)}
                                </strong>
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => scheduleTopic(item.topic_id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-primary-container px-3 py-1.5 font-label-md text-label-md text-on-primary-container"
                            >
                              <CalendarPlus aria-hidden="true" size={15} />
                              Agendar
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="p-5 font-body-sm text-body-sm text-on-surface-variant">
                    Ainda não há tópicos críticos. Continua a registar o teu foco e a avaliar as
                    dificuldades.
                  </p>
                )}
              </section>
            </>
          )}
        </main>
      </div>

      <MobileBottomNav
        activeRoute="metricas"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
      />
    </div>
  );
}

function MetricCard({
  label,
  icon,
  color,
  value,
  detail,
}: {
  label: string;
  icon: ReactNode;
  color: "primary" | "secondary" | "tertiary";
  value: string;
  detail: ReactNode;
}) {
  const colorClasses = {
    primary: "bg-primary-container/15 text-primary",
    secondary: "bg-secondary/15 text-secondary",
    tertiary: "bg-tertiary/15 text-tertiary",
  }[color];

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="font-label-md text-label-md text-on-surface-variant">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${colorClasses}`}>
          {icon}
        </span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <strong className="font-mono-data text-2xl font-medium text-on-surface">{value}</strong>
        {detail}
      </div>
    </article>
  );
}

function DifficultyBadge({
  difficulty,
}: {
  difficulty: ApiDifficultyRadarItem["difficulty"];
}) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-label-sm text-label-sm ${difficultyClass(
        difficulty,
      )}`}
    >
      {difficultyLabel(difficulty)}
    </span>
  );
}
