"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
} from "lucide-react";
import { SidebarNav, type NavRoute } from "@/components/layout/SidebarNav";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { QuickFocusModal } from "@/components/today/QuickFocusModal";
import { WrapUpFocusModal, type FocusDifficulty, type WrapUpData } from "@/components/today/WrapUpFocusModal";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { formatClock } from "@/features/dashboard/mappers";
import { apiRequest } from "@/lib/api";
import type {
  ApiDashboardToday,
  ApiPomodoro,
  ApiProfile,
  ApiStudySession,
  ApiTopic,
  ApiTrack,
} from "@/types/api";

interface ItemsResponse<T> {
  items: T[];
}

interface ActiveResponse {
  active: ApiPomodoro | null;
}

type FocusMode = "focus" | "short" | "long";
type TopicMutation = Omit<ApiTopic, "track_name">;
const RING_CIRCUMFERENCE = 741.4;

const MODE_LABELS: Record<FocusMode, string> = {
  focus: "Foco",
  short: "Pausa Curta",
  long: "Pausa Longa",
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível executar esta ação.";
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (!hours) return `${remaining}m`;
  return remaining ? `${hours}h ${remaining}m` : `${hours}h`;
}

function getPlannedFocusMinutes(
  topic: ApiTopic | null,
  baseMinutes: number,
  additionalFocusedMinutes = 0,
): number {
  if (!topic) return baseMinutes;
  const remainingEstimate =
    topic.estimated_minutes - topic.actual_focus_minutes - additionalFocusedMinutes;
  return remainingEstimate > 0 ? Math.min(baseMinutes, remainingEstimate) : baseMinutes;
}

const DIFFICULTY_OPTIONS: { value: FocusDifficulty; label: string; selected: string }[] = [
  { value: "easy", label: "Fácil", selected: "border-secondary/40 bg-secondary/15 text-secondary" },
  { value: "medium", label: "Médio", selected: "border-tertiary/40 bg-tertiary/15 text-tertiary" },
  { value: "hard", label: "Difícil", selected: "border-error/40 bg-error/15 text-error" },
];

export function FocusPage() {
  const { session, signOut } = useAuth();
  const router = useRouter();
  const accessToken = session?.access_token;
  const [profile, setProfile] = useState<ApiProfile | null>(null);
  const [tracks, setTracks] = useState<ApiTrack[]>([]);
  const [topics, setTopics] = useState<ApiTopic[]>([]);
  const [todaySessions, setTodaySessions] = useState<ApiStudySession[]>([]);
  const [activePomodoro, setActivePomodoro] = useState<ApiPomodoro | null>(null);
  const [activeSession, setActiveSession] = useState<ApiStudySession | null>(null);
  const [contextSessionId, setContextSessionId] = useState<string | null>(null);
  const [completedPomodorosToday, setCompletedPomodorosToday] = useState(0);
  const [selectedTopicId, setSelectedTopicId] = useState("");
  const [mode, setMode] = useState<FocusMode>("focus");
  const [breakSeconds, setBreakSeconds] = useState(0);
  const [breakDeadline, setBreakDeadline] = useState<number | null>(null);
  const [breakRunning, setBreakRunning] = useState(false);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quickFocusOpen, setQuickFocusOpen] = useState(false);
  const [wrapUpOpen, setWrapUpOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [cycleBonus, setCycleBonus] = useState(0);
  const toastTimeoutRef = useRef<number | null>(null);
  const wrapUpOpenedForRef = useRef<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimeoutRef.current !== null) window.clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;

    void Promise.all([
      apiRequest<ApiProfile>("/api/me", accessToken),
      apiRequest<ApiDashboardToday>("/api/dashboard/today", accessToken),
      apiRequest<ItemsResponse<ApiTrack>>("/api/tracks", accessToken),
      apiRequest<ItemsResponse<ApiTopic>>("/api/topics", accessToken),
      apiRequest<ActiveResponse>("/api/pomodoros/active", accessToken),
    ])
      .then(([profileData, dashboard, trackResponse, topicResponse, activeResponse]) => {
        if (!active) return;
        const pomodoro = activeResponse.active;
        setProfile(profileData);
        setCompletedPomodorosToday(dashboard.today_completed_pomodoros);
        setTodaySessions(dashboard.today_sessions);
        setTracks(trackResponse.items.filter((track) => !track.archived));
        setTopics(topicResponse.items);
        setActivePomodoro(pomodoro);
        setContextSessionId(pomodoro?.session_id ?? null);
        setActiveSession(
          dashboard.today_sessions.find((item) => item.id === pomodoro?.session_id) ?? null,
        );
        setSelectedTopicId(pomodoro?.topic_id ?? topicResponse.items[0]?.id ?? "");
      })
      .catch((requestError: unknown) => {
        if (active) setError(errorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken]);

  useEffect(() => {
    const sessionId = activePomodoro?.session_id;
    if (!accessToken || !sessionId) return;
    const todaySession = todaySessions.find((item) => item.id === sessionId);
    if (todaySession) return;
    let active = true;

    void apiRequest<ApiStudySession>(`/api/sessions/${sessionId}`, accessToken)
      .then((sessionData) => {
        if (active) setActiveSession(sessionData);
      })
      .catch((requestError: unknown) => {
        if (active) showToast(errorMessage(requestError));
      });

    return () => {
      active = false;
    };
  }, [accessToken, activePomodoro?.session_id, showToast, todaySessions]);

  useEffect(() => {
    const interval = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const activeTopic = topics.find((topic) => topic.id === activePomodoro?.topic_id) ?? null;
  const selectedTopic = topics.find((topic) => topic.id === selectedTopicId) ?? activeTopic;
  const selectedFocusMinutes = getPlannedFocusMinutes(
    selectedTopic,
    profile?.pomodoro_focus_minutes ?? 25,
  );
  const selectedEstimateRemaining = selectedTopic
    ? Math.max(0, selectedTopic.estimated_minutes - selectedTopic.actual_focus_minutes)
    : 0;

  useEffect(() => {
    if (!breakRunning || breakDeadline === null) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      setClockNow(now);
      if (breakDeadline <= now) {
        setBreakSeconds(0);
        setBreakDeadline(null);
        setBreakRunning(false);
        showToast("Pausa concluída. Podes retomar o foco.");
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [breakDeadline, breakRunning, showToast]);

  useEffect(() => () => {
    if (toastTimeoutRef.current !== null) window.clearTimeout(toastTimeoutRef.current);
  }, []);

  const focusRemaining = activePomodoro
    ? activePomodoro.status === "running"
      ? Math.max(0, Math.floor((Date.parse(activePomodoro.target_end_at) - clockNow) / 1000))
      : activePomodoro.remaining_seconds
    : selectedFocusMinutes * 60;
  const elapsedSeconds = activePomodoro
    ? Math.max(0, activePomodoro.planned_focus_minutes * 60 - focusRemaining)
    : 0;
  const breakRemaining = breakRunning && breakDeadline !== null
    ? Math.max(0, Math.ceil((breakDeadline - clockNow) / 1000))
    : breakSeconds;
  const timerTotal = mode === "focus"
    ? (activePomodoro?.planned_focus_minutes ?? selectedFocusMinutes) * 60
    : (mode === "short"
      ? (profile?.pomodoro_short_break_minutes ?? 5)
      : (profile?.pomodoro_long_break_minutes ?? 15)) * 60;
  const timerRemaining = mode === "focus" ? focusRemaining : breakRemaining;
  const ringProgress = timerTotal > 0
    ? Math.min(1, Math.max(0, (timerTotal - timerRemaining) / timerTotal))
    : 0;
  const ringOffset = RING_CIRCUMFERENCE * ringProgress;

  const sessionDetails = activeSession?.id === contextSessionId ? activeSession : null;
  const sessionTitle = sessionDetails?.title?.trim();
  const sessionTrack = sessionDetails?.allocations[0]?.track_name ?? activeTopic?.track_name;
  const sessionLabel = sessionDetails
    ? `Sessão Agendada • ${formatClock(sessionDetails.start_at, profile?.timezone ?? "Africa/Luanda")} – ${formatClock(sessionDetails.end_at, profile?.timezone ?? "Africa/Luanda")} • ${sessionTitle || sessionTrack || "Estudos"}`
    : activePomodoro
      ? `Foco Rápido • ${activeTopic?.track_name ?? "Estudos"}`
      : "Pronto para iniciar uma sessão de foco";
  const cyclesPerLongBreak = profile?.pomodoro_cycles_before_long_break ?? 4;
  const completedCycles = (completedPomodorosToday + cycleBonus) % cyclesPerLongBreak;
  const topicChips = sessionDetails
    ? sessionDetails.allocations
    : selectedTopic
      ? [{
          topic_id: selectedTopic.id,
          topic_title: selectedTopic.title,
          allocated_minutes: selectedTopic.estimated_minutes,
          focused_minutes: selectedTopic.actual_focus_minutes,
          track_name: selectedTopic.track_name,
          source_url: selectedTopic.source_url,
          track_id: selectedTopic.track_id,
          track_color: null,
          position: 0,
        }]
      : [];

  useEffect(() => {
    if (
      mode === "focus" &&
      activePomodoro?.status === "running" &&
      focusRemaining === 0 &&
      wrapUpOpenedForRef.current !== activePomodoro.id
    ) {
      wrapUpOpenedForRef.current = activePomodoro.id;
      setWrapUpOpen(true);
    }
  }, [activePomodoro, focusRemaining, mode]);

  const startPomodoro = async (
    topicId: string,
    focusMinutes: number,
    sessionId?: string | null,
    additionalFocusedMinutes = 0,
  ) => {
    if (!accessToken) throw new Error("A sessão expirou. Inicia sessão novamente.");
    const plannedFocusMinutes = getPlannedFocusMinutes(
      topics.find((topic) => topic.id === topicId) ?? null,
      focusMinutes,
      additionalFocusedMinutes,
    );
    const started = await apiRequest<ApiPomodoro>("/api/pomodoros/start", accessToken, {
      method: "POST",
      body: {
        topic_id: topicId,
        planned_focus_minutes: plannedFocusMinutes,
        ...(sessionId ? { session_id: sessionId } : {}),
      },
    });
    wrapUpOpenedForRef.current = null;
    setActivePomodoro(started);
    setContextSessionId(sessionId ?? null);
    setSelectedTopicId(topicId);
    setMode("focus");
    setBreakRunning(false);
    setBreakDeadline(null);
    setBreakSeconds(0);
    setQuickFocusOpen(false);
    showToast(
      plannedFocusMinutes < focusMinutes
        ? `Ciclo ajustado a ${plannedFocusMinutes} min restantes da estimativa.`
        : "Foco iniciado.",
    );
  };

  const addTopicFocusMinutes = (topicId: string, focusedMinutes: number) => {
    if (focusedMinutes <= 0) return;
    setTopics((current) =>
      current.map((topic) =>
        topic.id === topicId
          ? {
              ...topic,
              actual_focus_minutes: topic.actual_focus_minutes + focusedMinutes,
              overflow_minutes: Math.max(
                0,
                topic.actual_focus_minutes + focusedMinutes - topic.estimated_minutes,
              ),
              is_overflow:
                topic.actual_focus_minutes + focusedMinutes > topic.estimated_minutes,
            }
          : topic,
      ),
    );
  };

  const handleStartFromQuickFocus = (topicId: string, focusMinutes: number) =>
    startPomodoro(topicId, focusMinutes);

  const toggleFocusPause = async () => {
    if (!accessToken || !activePomodoro) return;
    const action = activePomodoro.status === "running" ? "pause" : "resume";
    const updated = await apiRequest<ApiPomodoro>(
      `/api/pomodoros/${activePomodoro.id}/${action}`,
      accessToken,
      { method: "POST" },
    );
    setActivePomodoro(updated);
  };

  const toggleBreak = () => {
    if (breakRunning && breakDeadline !== null) {
      setBreakSeconds(Math.max(0, Math.ceil((breakDeadline - clockNow) / 1000)));
      setBreakDeadline(null);
      setBreakRunning(false);
      return;
    }
    const seconds = breakRemaining || timerTotal;
    setBreakSeconds(seconds);
    setBreakDeadline(clockNow + seconds * 1000);
    setBreakRunning(true);
  };

  const selectMode = async (nextMode: FocusMode) => {
    if (!profile || nextMode === mode) return;
    if (mode === "focus" && focusRemaining === 0 && activePomodoro) {
      setWrapUpOpen(true);
      return;
    }
    if (mode !== "focus" && breakRunning && breakDeadline !== null) {
      setBreakSeconds(Math.max(0, Math.ceil((breakDeadline - clockNow) / 1000)));
      setBreakDeadline(null);
      setBreakRunning(false);
    }
    if (nextMode !== "focus" && activePomodoro?.status === "running") {
      await toggleFocusPause();
    } else if (nextMode === "focus" && activePomodoro?.status === "paused") {
      await toggleFocusPause();
    }
    setMode(nextMode);
    if (nextMode === "short") {
      setBreakSeconds(profile.pomodoro_short_break_minutes * 60);
      setBreakDeadline(null);
      setBreakRunning(false);
    } else if (nextMode === "long") {
      setBreakSeconds(profile.pomodoro_long_break_minutes * 60);
      setBreakDeadline(null);
      setBreakRunning(false);
    }
  };

  const toggleTimer = async () => {
    if (!profile) return;
    setMutating(true);
    try {
      if (mode !== "focus") {
        toggleBreak();
      } else if (activePomodoro) {
        await toggleFocusPause();
      } else if (selectedTopicId) {
        await startPomodoro(
          selectedTopicId,
          profile.pomodoro_focus_minutes,
          sessionDetails?.id,
        );
      } else {
        setQuickFocusOpen(true);
      }
    } catch (requestError) {
      showToast(errorMessage(requestError));
    } finally {
      setMutating(false);
    }
  };

  const resetCycle = async () => {
    if (!profile) return;
    setMutating(true);
    try {
      if (mode !== "focus") {
        setBreakSeconds(timerTotal);
        setBreakDeadline(null);
        setBreakRunning(false);
      } else if (activePomodoro && accessToken) {
        const previous = activePomodoro;
        const finished = await apiRequest<ApiPomodoro>(
          `/api/pomodoros/${previous.id}/finish`,
          accessToken,
          {
          method: "POST",
          body: { completed: false },
          },
        );
        addTopicFocusMinutes(previous.topic_id, finished.actual_focus_minutes);
        setActivePomodoro(null);
        await startPomodoro(
          previous.topic_id,
          profile.pomodoro_focus_minutes,
          previous.session_id,
          finished.actual_focus_minutes,
        );
        showToast("Ciclo reiniciado; o tempo anterior foi guardado.");
      }
    } catch (requestError) {
      showToast(errorMessage(requestError));
    } finally {
      setMutating(false);
    }
  };

  const skipPause = async () => {
    setMutating(true);
    try {
      await selectMode(mode === "focus" ? "short" : "focus");
    } catch (requestError) {
      showToast(errorMessage(requestError));
    } finally {
      setMutating(false);
    }
  };

  const handleSelectMode = async (nextMode: FocusMode) => {
    setMutating(true);
    try {
      await selectMode(nextMode);
    } catch (requestError) {
      showToast(errorMessage(requestError));
    } finally {
      setMutating(false);
    }
  };

  const switchTopic = async (topicId: string) => {
    if (topicId === selectedTopicId) return;
    if (!activePomodoro) {
      setSelectedTopicId(topicId);
      return;
    }
    if (!accessToken || focusRemaining === 0) {
      setWrapUpOpen(true);
      return;
    }

    setMutating(true);
    try {
      const previous = activePomodoro;
      const finished = await apiRequest<ApiPomodoro>(
        `/api/pomodoros/${previous.id}/finish`,
        accessToken,
        {
        method: "POST",
        body: { completed: false },
        },
      );
      addTopicFocusMinutes(previous.topic_id, finished.actual_focus_minutes);
      const next = await apiRequest<ApiPomodoro>("/api/pomodoros/start", accessToken, {
        method: "POST",
        body: {
          topic_id: topicId,
          planned_focus_minutes: getPlannedFocusMinutes(
            topics.find((topic) => topic.id === topicId) ?? null,
            profile?.pomodoro_focus_minutes ?? 25,
          ),
          ...(previous.session_id ? { session_id: previous.session_id } : {}),
        },
      });
      setActivePomodoro(next);
      setSelectedTopicId(topicId);
      setMode("focus");
      setBreakRunning(false);
      setBreakDeadline(null);
      setBreakSeconds(0);
    } catch (requestError) {
      showToast(errorMessage(requestError));
    } finally {
      setMutating(false);
    }
  };

  const updateDifficulty = async (difficulty: FocusDifficulty) => {
    if (!accessToken || !selectedTopic) return;
    const nextDifficulty = selectedTopic.difficulty === difficulty ? "unset" : difficulty;
    try {
      const updated = await apiRequest<TopicMutation>(`/api/topics/${selectedTopic.id}`, accessToken, {
        method: "PATCH",
        body: { difficulty: nextDifficulty },
      });
      setTopics((current) =>
        current.map((topic) =>
          topic.id === updated.id ? { ...updated, track_name: topic.track_name } : topic,
        ),
      );
    } catch (requestError) {
      showToast(errorMessage(requestError));
    }
  };

  const completeTopic = async () => {
    if (!accessToken || !selectedTopic || selectedTopic.status === "done") return;
    try {
      const updated = await apiRequest<TopicMutation>(`/api/topics/${selectedTopic.id}`, accessToken, {
        method: "PATCH",
        body: { status: "done" },
      });
      setTopics((current) =>
        current.map((topic) =>
          topic.id === updated.id ? { ...updated, track_name: topic.track_name } : topic,
        ),
      );
      showToast("Tópico marcado como concluído.");
    } catch (requestError) {
      showToast(errorMessage(requestError));
    }
  };

  const finishPomodoro = async (data: WrapUpData) => {
    if (!accessToken || !activePomodoro) throw new Error("Não existe uma sessão de foco ativa.");
    const finished = await apiRequest<ApiPomodoro>(
      `/api/pomodoros/${activePomodoro.id}/finish`,
      accessToken,
      {
        method: "POST",
        body: {
          completed: data.completed,
          topic_difficulty: data.topicDifficulty ?? undefined,
          mark_topic_done: data.markTopicDone,
        },
      },
    );
    setTopics((current) =>
      current.map((topic) =>
        topic.id === activePomodoro.topic_id
          ? {
              ...topic,
              actual_focus_minutes: topic.actual_focus_minutes + finished.actual_focus_minutes,
              overflow_minutes: Math.max(
                0,
                topic.actual_focus_minutes +
                  finished.actual_focus_minutes -
                  topic.estimated_minutes,
              ),
              is_overflow:
                topic.actual_focus_minutes + finished.actual_focus_minutes >
                topic.estimated_minutes,
              difficulty: data.topicDifficulty ?? topic.difficulty,
              status: data.markTopicDone ? "done" : topic.status,
            }
          : topic,
      ),
    );
    setActivePomodoro(null);
    setWrapUpOpen(false);
    if (data.completed && profile) {
      const completedToday =
        (completedPomodorosToday + cycleBonus + 1) % profile.pomodoro_cycles_before_long_break;
      setCycleBonus((current) => current + 1);
      const nextMode = completedToday === 0 ? "long" : "short";
      setMode(nextMode);
      setBreakSeconds(
        (nextMode === "long"
          ? profile.pomodoro_long_break_minutes
          : profile.pomodoro_short_break_minutes) * 60,
      );
      setBreakDeadline(null);
      setBreakRunning(false);
    }
    showToast("Sessão de foco guardada.");
  };

  const discardPomodoro = async () => {
    if (!accessToken || !activePomodoro) throw new Error("Não existe uma sessão de foco ativa.");
    await apiRequest<ApiPomodoro>(`/api/pomodoros/${activePomodoro.id}/cancel`, accessToken, {
      method: "POST",
    });
    setActivePomodoro(null);
    setWrapUpOpen(false);
    showToast("Sessão descartada.");
  };

  const openNewFocus = () => {
    if (activePomodoro) {
      showToast("Já existe um Pomodoro ativo. Encerra-o antes de iniciar outro.");
    } else {
      setQuickFocusOpen(true);
    }
  };

  const navigate = (route: NavRoute) => {
    if (route === "hoje") router.push("/today");
    else if (route === "frentes") router.push("/tracks");
    else if (route === "calendario") router.push("/calendar");
    else if (route === "metricas") router.push("/metrics");
    else if (route === "foco") router.push("/focus");
    else if (route === "configuracoes") router.push("/settings");
    else showToast("Esta área ainda não está disponível.");
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      router.replace("/login");
    } catch (signOutError) {
      showToast(errorMessage(signOutError));
    }
  };

  const userMetadata = session?.user.user_metadata ?? {};
  const nameFromMetadata = userMetadata.full_name ?? userMetadata.name;
  const avatarFromMetadata = userMetadata.avatar_url ?? userMetadata.picture;
  const displayName =
    (typeof nameFromMetadata === "string" && nameFromMetadata.trim()) ||
    session?.user.email ||
    "Estudante";
  const avatarUrl = typeof avatarFromMetadata === "string" ? avatarFromMetadata : undefined;
  const timerIsRunning = mode === "focus"
    ? activePomodoro?.status === "running"
    : breakRunning;
  const playPauseLabel = timerIsRunning ? "Pausar" : mode === "focus" && activePomodoro?.status === "paused" ? "Retomar" : "Iniciar";
  const topicColor = sessionDetails?.allocations.find((allocation) => allocation.topic_id === selectedTopic?.id)?.track_color;

  return (
    <div className="min-h-screen overflow-x-hidden bg-surface font-body-md text-body-md text-on-surface antialiased selection:bg-primary/25 selection:text-primary">
      <SidebarNav
        activeRoute="foco"
        onNavigate={navigate}
        onNewSession={openNewFocus}
        avatarUrl={avatarUrl}
        displayName={displayName}
        onSignOut={() => void handleSignOut()}
      />

      <main className="relative flex min-h-screen flex-col justify-between pb-20 lg:pb-0 lg:pl-60">
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden lg:left-60">
          <div className="absolute left-1/2 top-1/4 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-primary-container/5 blur-[120px]" />
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-md flex-col items-center gap-4 px-4 py-4 sm:max-w-3xl sm:gap-8 sm:px-6 sm:py-10">
          {loading ? (
            <p role="status" className="py-24 text-on-surface-variant">A carregar o modo foco...</p>
          ) : error ? (
            <section role="alert" className="w-full rounded-xl border border-error/30 bg-error-container/20 p-5 text-error">
              <p>{error}</p>
              <button type="button" onClick={() => window.location.reload()} className="mt-3 underline">
                Tentar novamente
              </button>
            </section>
          ) : profile ? (
            <>
              <header className="flex w-full flex-col items-center gap-2 text-center sm:gap-4">
                <div className="inline-flex max-w-full items-center gap-2.5 rounded-full border border-outline-variant/50 bg-surface-container-low px-4 py-1.5 text-on-surface-variant">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${activePomodoro?.status === "running" ? "animate-pulse bg-secondary" : "bg-outline"}`} />
                  <span className="truncate font-label-md text-label-md tracking-wide">{sessionLabel}</span>
                </div>
                {topicChips.length > 0 && (
                  <div
                    aria-label="Tópicos da sessão"
                    className="flex w-full flex-nowrap items-center justify-start gap-2.5 overflow-x-auto pb-1 sm:flex-wrap sm:justify-center sm:overflow-visible"
                    role="group"
                  >
                    {topicChips.map((allocation) => {
                      const topicId = allocation.topic_id;
                      const topic = topics.find((item) => item.id === topicId);
                      const isSelected = selectedTopic?.id === topicId;
                      const focused = allocation.focused_minutes +
                        (activePomodoro?.topic_id === topicId ? Math.floor(elapsedSeconds / 60) : 0);
                      return (
                        <button
                          key={topicId}
                          type="button"
                          disabled={mutating}
                          onClick={() => void switchTopic(topicId)}
                          className={`group inline-flex shrink-0 items-center gap-2.5 rounded-full border px-3.5 py-2 transition-all duration-150 disabled:opacity-60 ${
                            isSelected
                              ? "border-primary/50 bg-primary/15 text-primary"
                              : "border-outline-variant/50 bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                          }`}
                        >
                          <span className={`h-2 w-2 rounded-full ${isSelected ? "bg-primary" : "bg-outline"}`} style={topicColor && isSelected ? { backgroundColor: topicColor } : undefined} />
                          <span className="font-label-md text-label-md">{allocation.topic_title || topic?.title || "Tópico"}</span>
                          <span className="font-mono-data text-mono-data font-medium">
                            {formatMinutes(focused)} / {formatMinutes(allocation.allocated_minutes)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </header>

              <section aria-label="Temporizador Pomodoro" className="flex w-full flex-col items-center gap-4 py-1 sm:gap-6 sm:py-2">
                <div
                  aria-label="Modo Pomodoro"
                  className="grid w-full max-w-sm grid-cols-3 items-center rounded-lg border border-outline-variant/40 bg-surface-container-low p-1 sm:inline-flex sm:w-auto sm:grid-cols-none sm:rounded-full"
                  role="group"
                >
                  {(["focus", "short", "long"] as const).map((timerMode) => (
                    <button
                      key={timerMode}
                      type="button"
                      disabled={mutating}
                      aria-pressed={mode === timerMode}
                      onClick={() => void handleSelectMode(timerMode)}
                      className={`min-w-0 rounded-md px-2 py-2 font-label-md text-label-md transition-all disabled:opacity-50 sm:rounded-full sm:px-4 sm:py-1.5 ${
                        mode === timerMode
                          ? "border border-primary/30 bg-primary/20 text-primary"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      {MODE_LABELS[timerMode]}
                    </button>
                  ))}
                </div>

                <div className="relative flex h-56 w-56 items-center justify-center sm:h-72 sm:w-72">
                  <svg aria-hidden="true" className="h-full w-full -rotate-90 transform" viewBox="0 0 260 260">
                    <circle className="text-surface-container-high" cx="130" cy="130" fill="none" r="118" stroke="currentColor" strokeWidth="4" />
                    <circle
                      className={`transition-[stroke-dashoffset] duration-500 ${mode === "focus" ? "text-primary" : "text-secondary"}`}
                      cx="130"
                      cy="130"
                      fill="none"
                      r="118"
                      stroke="currentColor"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={ringOffset}
                      strokeLinecap="round"
                      strokeWidth="5"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span aria-live="polite" className="font-mono-timer text-mono-timer tracking-tight tabular-nums text-on-surface sm:text-[52px] sm:leading-[60px]">
                      {formatTime(timerRemaining)}
                    </span>
                    <span className="mt-1 max-w-[160px] truncate font-headline-sm text-headline-sm text-primary sm:mt-2 sm:font-label-md sm:text-label-md sm:text-on-surface-variant">
                      {mode === "focus" ? selectedTopic?.title ?? "Escolhe um tópico" : MODE_LABELS[mode]}
                    </span>
                    <div
                      aria-label={`Ciclos concluídos: ${completedCycles} de ${cyclesPerLongBreak}`}
                      className="mt-4 flex items-center gap-2"
                    >
                      {Array.from({ length: Math.min(cyclesPerLongBreak, 8) }, (_, index) => (
                        <span
                          key={index}
                          className={`h-2.5 w-2.5 rounded-full ${
                            index < completedCycles ? "bg-primary" : "border border-outline-variant bg-surface-container-highest"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex w-full max-w-sm flex-col items-center gap-2 sm:max-w-none sm:flex-row sm:flex-wrap sm:justify-center sm:gap-3">
                  {mode === "focus" &&
                    !activePomodoro &&
                    selectedTopic &&
                    (selectedEstimateRemaining === 0 ||
                      selectedFocusMinutes < (profile?.pomodoro_focus_minutes ?? 25)) && (
                      <p className="w-full text-center font-label-sm text-label-sm text-on-surface-variant">
                        {selectedEstimateRemaining > 0
                          ? `Ciclo ajustado aos ${selectedFocusMinutes} min restantes da estimativa.`
                          : "Estimativa atingida; será usado o tempo padrão do Pomodoro."}
                      </p>
                    )}
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() => void toggleTimer()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary-container px-6 py-3.5 font-headline-sm text-headline-sm text-on-primary-container shadow-sm transition-colors hover:bg-primary disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:py-2.5 sm:font-label-md sm:text-label-md"
                  >
                    {timerIsRunning ? <Pause aria-hidden="true" size={19} /> : <Play aria-hidden="true" size={19} fill="currentColor" />}
                    {mutating ? "A atualizar..." : playPauseLabel}
                  </button>
                  <div className="grid w-full grid-cols-2 gap-2 sm:contents">
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => void resetCycle()}
                      className="flex min-w-0 items-center justify-center gap-1.5 rounded-lg border border-outline-variant/60 bg-surface-container-low px-2 py-2.5 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high disabled:opacity-50 sm:gap-2 sm:px-4"
                    >
                      <RotateCcw aria-hidden="true" size={18} />
                      Resetar ciclo
                    </button>
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => void skipPause()}
                      className="flex min-w-0 items-center justify-center gap-1.5 rounded-lg border border-outline-variant/60 bg-surface-container-low px-2 py-2.5 font-label-md text-label-md text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50 sm:gap-2 sm:px-4"
                    >
                      <SkipForward aria-hidden="true" size={18} />
                      {mode === "focus" ? "Pular para pausa" : "Pular pausa"}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={!activePomodoro}
                    onClick={() => setWrapUpOpen(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-transparent px-4 py-2.5 font-label-md text-label-md text-error transition-colors hover:border-error/30 hover:bg-error-container/20 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
                  >
                    <Square aria-hidden="true" size={17} />
                    Encerrar Sessão
                  </button>
                </div>
                {!activePomodoro && (
                  <p className="text-center font-body-sm text-body-sm text-on-surface-variant">
                    {selectedTopic
                      ? "Inicia o temporizador para registar esta sessão."
                      : "Cria ou seleciona uma frente e um tópico para começar."}
                  </p>
                )}
              </section>

              <section aria-label="Detalhes do tópico ativo" className="flex w-full flex-col gap-4 rounded-xl border border-outline-variant/50 bg-surface-container-low p-4 sm:gap-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-label-sm text-label-sm uppercase tracking-wider text-primary">Tópico Ativo</span>
                      <span className="text-outline-variant">•</span>
                      <span className="font-mono-data text-mono-data text-on-surface-variant">
                        {selectedTopic?.track_name ?? "Sem frente"}
                      </span>
                    </div>
                    <h2 className="font-headline-sm text-headline-sm text-on-surface">
                      {selectedTopic?.title ?? "Nenhum tópico selecionado"}
                    </h2>
                  </div>
                  {selectedTopic?.source_url && (
                    <a
                      href={selectedTopic.source_url}
                      rel="noopener noreferrer"
                      target="_blank"
                      className="inline-flex w-fit items-center gap-2 rounded-lg border border-outline-variant/60 bg-surface-container px-3.5 py-2 font-label-md text-label-md text-on-surface transition-colors hover:border-primary/50 hover:text-primary"
                    >
                      Abrir recurso
                      <ExternalLink aria-hidden="true" size={16} />
                    </a>
                  )}
                </div>
                <div className="h-px w-full bg-outline-variant/30" />
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="flex flex-col items-stretch gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                    <span className="font-label-md text-label-md text-on-surface-variant">Dificuldade Manual:</span>
                    <div aria-label="Dificuldade manual" className="grid w-full grid-cols-3 gap-2 sm:inline-flex sm:w-auto sm:items-center sm:gap-1.5" role="group">
                      {DIFFICULTY_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          disabled={!selectedTopic}
                          aria-pressed={selectedTopic?.difficulty === option.value}
                          onClick={() => void updateDifficulty(option.value)}
                          className={`min-w-0 rounded-lg border px-2 py-2 font-label-md text-label-md transition-colors disabled:opacity-50 sm:rounded-full sm:px-3 sm:py-1 ${
                            selectedTopic?.difficulty === option.value
                              ? option.selected
                              : "border-outline-variant/50 bg-surface-container text-on-surface-variant hover:text-on-surface"
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!selectedTopic || selectedTopic.status === "done"}
                    onClick={() => void completeTopic()}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 font-label-md text-label-md transition-colors disabled:cursor-not-allowed sm:w-auto ${
                      selectedTopic?.status === "done"
                        ? "border-secondary/40 bg-secondary text-on-secondary"
                        : "border-secondary/40 bg-secondary/15 text-secondary hover:bg-secondary/25 disabled:opacity-50"
                    }`}
                  >
                    <CheckCircle2 aria-hidden="true" size={18} />
                    {selectedTopic?.status === "done" ? "Tópico Concluído" : "Marcar Tópico como Concluído"}
                  </button>
                </div>
              </section>
            </>
          ) : null}
        </div>

        <MobileBottomNav
          activeRoute="foco"
          onNavigate={navigate}
          onNewSession={openNewFocus}
        />
      </main>

      {profile && (
        <QuickFocusModal
          isOpen={quickFocusOpen}
          tracks={tracks}
          topics={topics}
          profile={profile}
          onClose={() => setQuickFocusOpen(false)}
          onCreateTopic={async (trackId, title, estimatedMinutes) => {
            if (!accessToken) throw new Error("A sessão expirou. Inicia sessão novamente.");
            const created = await apiRequest<TopicMutation>("/api/topics", accessToken, {
              method: "POST",
              body: {
                track_id: trackId,
                title,
                source_url: null,
                estimated_minutes: estimatedMinutes,
                difficulty: "unset",
                status: "todo",
              },
            });
            const trackName = tracks.find((track) => track.id === created.track_id)?.name;
            if (!trackName) throw new Error("A frente selecionada já não está disponível.");
            const topic: ApiTopic = { ...created, track_name: trackName };
            setTopics((current) => [topic, ...current]);
            return topic;
          }}
          onStart={handleStartFromQuickFocus}
        />
      )}
      {activePomodoro && (
        <WrapUpFocusModal
          isOpen={wrapUpOpen}
          pomodoro={activePomodoro}
          topic={activeTopic}
          elapsedSeconds={elapsedSeconds}
          onClose={() => setWrapUpOpen(false)}
          onDiscard={discardPomodoro}
          onFinish={finishPomodoro}
        />
      )}
      <Toast message={toastMessage} />
    </div>
  );
}
