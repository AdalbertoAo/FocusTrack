"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SidebarNav, type NavRoute } from "@/components/layout/SidebarNav";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { TodayHeader } from "@/components/today/TodayHeader";
import { TodayTimeline } from "@/components/today/TodayTimeline";
import type { StudySessionBlock } from "@/components/today/SessionBlockCard";
import { PomodoroTimerCard } from "@/components/today/PomodoroTimerCard";
import { QuickFocusModal } from "@/components/today/QuickFocusModal";
import { WrapUpFocusModal, type WrapUpData } from "@/components/today/WrapUpFocusModal";
import { WeeklyGoalsCard } from "@/components/today/WeeklyGoalsCard";
import { BottlenecksCard } from "@/components/today/BottlenecksCard";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  dashboardRangeLabel,
  formatDashboardDate,
  formatMinutes,
  mapBottlenecks,
  mapSessions,
  mapWeeklyGoals,
} from "@/features/dashboard/mappers";
import { apiRequest } from "@/lib/api";
import type {
  ApiDashboardToday,
  ApiPomodoro,
  ApiProfile,
  ApiTopic,
  ApiTrack,
} from "@/types/api";

interface ItemsResponse<T> {
  items: T[];
}

type ApiTopicMutation = Omit<ApiTopic, "track_name">;

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível carregar o dashboard.";
}

export function TodayPage() {
  const { session, signOut } = useAuth();
  const router = useRouter();
  const [dashboard, setDashboard] = useState<ApiDashboardToday | null>(null);
  const [profile, setProfile] = useState<ApiProfile | null>(null);
  const [tracks, setTracks] = useState<ApiTrack[]>([]);
  const [topics, setTopics] = useState<ApiTopic[]>([]);
  const [activePomodoro, setActivePomodoro] = useState<ApiPomodoro | null>(null);
  const [quickFocusOpen, setQuickFocusOpen] = useState(false);
  const [wrapUpOpen, setWrapUpOpen] = useState(false);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const autoWrapUpIdRef = useRef<string | null>(null);
  const accessToken = session?.access_token;
  const activePomodoroId = activePomodoro?.id;
  const activePomodoroStatus = activePomodoro?.status;

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;

    void Promise.all([
      apiRequest<ApiProfile>("/api/me", accessToken),
      apiRequest<ApiDashboardToday>("/api/dashboard/today", accessToken),
      apiRequest<ItemsResponse<ApiTrack>>("/api/tracks", accessToken),
      apiRequest<ItemsResponse<ApiTopic>>("/api/topics", accessToken),
    ])
      .then(([profileData, data, trackResponse, topicResponse]) => {
        if (!active) return;
        setProfile(profileData);
        setDashboard(data);
        setActivePomodoro(data.active_pomodoro);
        setTracks(trackResponse.items.filter((track) => !track.archived));
        setTopics(topicResponse.items);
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

  useEffect(() => {
    if (!activePomodoroId || activePomodoroStatus !== "running") return;
    const interval = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [activePomodoroId, activePomodoroStatus]);

  useEffect(() => () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
  }, []);

  const remainingSeconds = activePomodoro
    ? activePomodoro.status === "running"
      ? Math.max(0, Math.floor((Date.parse(activePomodoro.target_end_at) - clockNow) / 1000))
      : activePomodoro.remaining_seconds
    : 0;
  const elapsedSeconds = activePomodoro
    ? Math.max(0, activePomodoro.planned_focus_minutes * 60 - remainingSeconds)
    : 0;
  const activeTopic = activePomodoro
    ? topics.find((topic) => topic.id === activePomodoro.topic_id) ?? null
    : null;

  useEffect(() => {
    if (
      activePomodoro?.status === "running" &&
      remainingSeconds === 0 &&
      autoWrapUpIdRef.current !== activePomodoro.id
    ) {
      autoWrapUpIdRef.current = activePomodoro.id;
      setWrapUpOpen(true);
    }
  }, [activePomodoro, remainingSeconds]);

  const handleCreateQuickTopic = async (
    trackId: string,
    title: string,
    estimatedMinutes: number,
  ): Promise<ApiTopic> => {
    if (!accessToken) throw new Error("A sessão expirou. Inicia sessão novamente.");
    const saved = await apiRequest<ApiTopicMutation>("/api/topics", accessToken, {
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
    const trackName = tracks.find((track) => track.id === saved.track_id)?.name;
    if (!trackName) throw new Error("A frente selecionada já não está disponível.");
    const createdTopic: ApiTopic = { ...saved, track_name: trackName };
    setTopics((current) => [createdTopic, ...current]);
    return createdTopic;
  };

  const handleStartPomodoro = async (topicId: string, focusMinutes: number) => {
    if (!accessToken) throw new Error("A sessão expirou. Inicia sessão novamente.");
    const started = await apiRequest<ApiPomodoro>("/api/pomodoros/start", accessToken, {
      method: "POST",
      body: { topic_id: topicId, planned_focus_minutes: focusMinutes },
    });
    autoWrapUpIdRef.current = null;
    setActivePomodoro(started);
    setTopics((current) =>
      current.map((topic) =>
        topic.id === topicId && topic.status === "todo"
          ? { ...topic, status: "in_progress" }
          : topic,
      ),
    );
    setQuickFocusOpen(false);
    setClockNow(Date.now());
    showToast("Sessão de foco iniciada.");
    router.push("/focus");
  };

  const handleStartScheduledSession = async (studySession: StudySessionBlock) => {
    if (activePomodoro) {
      router.push("/focus");
      return;
    }
    if (!accessToken || !profile) {
      showToast("Os dados da sessão ainda estão a carregar.");
      return;
    }
    const firstTopic = studySession.topics[0];
    if (!firstTopic) {
      showToast("Esta sessão não tem tópicos para iniciar.");
      return;
    }

    try {
      const started = await apiRequest<ApiPomodoro>("/api/pomodoros/start", accessToken, {
        method: "POST",
        body: {
          topic_id: firstTopic.id,
          session_id: studySession.id,
          planned_focus_minutes: profile.pomodoro_focus_minutes,
        },
      });
      setActivePomodoro(started);
      setTopics((current) =>
        current.map((topic) =>
          topic.id === firstTopic.id && topic.status === "todo"
            ? { ...topic, status: "in_progress" }
            : topic,
        ),
      );
      router.push("/focus");
    } catch (requestError) {
      showToast(messageFrom(requestError));
    }
  };

  const handleTogglePause = async () => {
    if (!accessToken || !activePomodoro) return;
    const action = activePomodoro.status === "paused" ? "resume" : "pause";
    try {
      const updated = await apiRequest<ApiPomodoro>(
        `/api/pomodoros/${activePomodoro.id}/${action}`,
        accessToken,
        { method: "POST" },
      );
      setActivePomodoro(updated);
      setClockNow(Date.now());
    } catch (requestError) {
      showToast(messageFrom(requestError));
    }
  };

  const handleFinishPomodoro = async (data: WrapUpData) => {
    if (!accessToken || !activePomodoro) throw new Error("Não existe uma sessão de foco ativa.");
    await apiRequest<ApiPomodoro>(`/api/pomodoros/${activePomodoro.id}/finish`, accessToken, {
      method: "POST",
      body: {
        completed: data.completed,
        topic_difficulty: data.topicDifficulty ?? undefined,
        mark_topic_done: data.markTopicDone,
      },
    });
    setTopics((current) =>
      current.map((topic) =>
        topic.id === activePomodoro.topic_id
          ? {
              ...topic,
              difficulty: data.topicDifficulty ?? topic.difficulty,
              status: data.markTopicDone ? "done" : topic.status,
            }
          : topic,
      ),
    );
    setActivePomodoro(null);
    setWrapUpOpen(false);
    setReloadKey((key) => key + 1);
    showToast("Sessão de foco guardada.");
  };

  const handleDiscardPomodoro = async () => {
    if (!accessToken || !activePomodoro) throw new Error("Não existe uma sessão de foco ativa.");
    await apiRequest<ApiPomodoro>(`/api/pomodoros/${activePomodoro.id}/cancel`, accessToken, {
      method: "POST",
    });
    setActivePomodoro(null);
    setWrapUpOpen(false);
    setReloadKey((key) => key + 1);
    showToast("Sessão descartada.");
  };

  const userMetadata = session?.user.user_metadata ?? {};
  const nameFromMetadata = userMetadata.full_name ?? userMetadata.name;
  const avatarFromMetadata = userMetadata.avatar_url ?? userMetadata.picture;
  const displayName =
    (typeof nameFromMetadata === "string" && nameFromMetadata.trim()) ||
    session?.user.email ||
    "Estudante";
  const avatarUrl = typeof avatarFromMetadata === "string" ? avatarFromMetadata : undefined;
  const weeklyFocusedMinutes =
    dashboard?.weekly_progress.reduce((total, item) => total + item.focused_minutes, 0) ?? 0;
  const weeklyGoalMinutes =
    dashboard?.weekly_progress.reduce((total, item) => total + item.weekly_goal_minutes, 0) ?? 0;
  const weeklySummary = dashboard?.weekly_progress.length
    ? `${formatMinutes(weeklyFocusedMinutes)} / ${formatMinutes(weeklyGoalMinutes)}`
    : "Esta semana";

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
      setError(messageFrom(signOutError));
    }
  };

  const pageMessage = loading
    ? "A carregar os teus dados..."
    : error;

  return (
    <div className="min-h-screen bg-surface text-on-surface antialiased selection:bg-primary-container selection:text-on-primary-container">
      <SidebarNav
        activeRoute="hoje"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
        avatarUrl={avatarUrl}
        displayName={displayName}
        onSignOut={() => void handleSignOut()}
      />

      <div className="min-h-screen pb-20 lg:pb-8 lg:pl-60">
        {dashboard && (
          <TodayHeader
            dateTitle={formatDashboardDate(
              new Date(dashboard.today_window.start_at),
              dashboard.today_window.timezone,
            )}
            focusedSummary={formatMinutes(dashboard.today_focused_minutes)}
            subtitle={`${dashboard.today_completed_pomodoros} Pomodoros concluídos hoje`}
            onQuickFocus={() =>
              activePomodoro
                ? showToast("Já existe um Pomodoro ativo. Encerra-o antes de iniciar outro.")
                : setQuickFocusOpen(true)
            }
            onScheduleSession={() => router.push("/calendar?new=1")}
          />
        )}

        <main className="mx-auto w-full max-w-md flex-1 px-4 pt-3 sm:max-w-7xl sm:px-6 sm:pt-6">
          {pageMessage ? (
            <section
              role={error ? "alert" : "status"}
              className="rounded-xl border border-outline-variant bg-surface-container-low p-6 text-on-surface-variant"
            >
              <p>{pageMessage}</p>
              {error && (
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setError(null);
                    setReloadKey((key) => key + 1);
                  }}
                  className="mt-4 rounded-lg bg-primary-container px-4 py-2 font-label-md text-label-md font-semibold text-on-primary-container"
                >
                  Tentar novamente
                </button>
              )}
            </section>
          ) : dashboard ? (
            <>
              {activePomodoro && (
                <PomodoroTimerCard
                  pomodoro={activePomodoro}
                  topic={activeTopic}
                  remainingSeconds={remainingSeconds}
                  onTogglePause={() => void handleTogglePause()}
                  onFinish={() => setWrapUpOpen(true)}
                />
              )}
              <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
                <TodayTimeline
                  rangeLabel={dashboardRangeLabel(dashboard)}
                  sessions={mapSessions(dashboard.today_sessions, dashboard.today_window.timezone)}
                  onStartSession={(studySession) => void handleStartScheduledSession(studySession)}
                />
                <aside className="space-y-6 xl:col-span-4">
                  <WeeklyGoalsCard
                    weekLabel={weeklySummary}
                    goals={mapWeeklyGoals(dashboard.weekly_progress)}
                  />
                  <BottlenecksCard
                    items={mapBottlenecks(dashboard.difficulty_radar_top)}
                    onScheduleReview={(item) =>
                      showToast(`O agendamento de revisão para “${item.title}” estará disponível em breve.`)
                    }
                  />
                </aside>
              </div>
            </>
          ) : null}
        </main>
      </div>

      <MobileBottomNav
        activeRoute="hoje"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
      />
      {profile && (
        <QuickFocusModal
          isOpen={quickFocusOpen && !activePomodoro}
          tracks={tracks}
          topics={topics}
          profile={profile}
          onClose={() => setQuickFocusOpen(false)}
          onCreateTopic={handleCreateQuickTopic}
          onStart={handleStartPomodoro}
        />
      )}
      {activePomodoro && (
        <WrapUpFocusModal
          isOpen={wrapUpOpen}
          pomodoro={activePomodoro}
          topic={activeTopic}
          elapsedSeconds={elapsedSeconds}
          onClose={() => setWrapUpOpen(false)}
          onDiscard={handleDiscardPomodoro}
          onFinish={handleFinishPomodoro}
        />
      )}
      <Toast message={toastMessage} />
    </div>
  );
}
