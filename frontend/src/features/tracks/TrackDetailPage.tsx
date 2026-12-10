"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  ListFilter,
  Pencil,
  Play,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { SidebarNav, type NavRoute } from "@/components/layout/SidebarNav";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { TopicModal, type TopicFormData } from "@/components/tracks/TopicModal";
import type { StudyTrack } from "@/components/tracks/TrackCard";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { formatMinutes } from "@/features/dashboard/mappers";
import { apiRequest } from "@/lib/api";
import type { ApiProfile, ApiTopic, ApiTrack } from "@/types/api";

interface ItemsResponse<T> {
  items: T[];
}

type TopicMutation = Omit<ApiTopic, "track_name">;
type StatusFilter = "all" | ApiTopic["status"];

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "todo", label: "A estudar" },
  { value: "in_progress", label: "Em andamento" },
  { value: "done", label: "Concluído" },
];

const STATUS_LABELS: Record<ApiTopic["status"], string> = {
  todo: "A estudar",
  in_progress: "Em andamento",
  done: "Concluído",
};

const STATUS_STYLES: Record<ApiTopic["status"], string> = {
  todo: "bg-surface-container-high text-on-surface-variant",
  in_progress: "bg-primary-container/20 text-primary",
  done: "bg-secondary-container/25 text-secondary",
};

const DIFFICULTY_LABELS: Record<ApiTopic["difficulty"], string> = {
  unset: "Não avaliado",
  easy: "Fácil",
  medium: "Médio",
  hard: "Difícil",
};

const DIFFICULTY_STYLES: Record<ApiTopic["difficulty"], string> = {
  unset: "bg-surface-container-high text-on-surface-variant",
  easy: "bg-secondary-container/25 text-secondary",
  medium: "bg-tertiary-container/30 text-tertiary",
  hard: "bg-error-container/40 text-error",
};

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível carregar os detalhes da frente.";
}

function safeExternalUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:", "tg:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function toStudyTrack(track: ApiTrack): StudyTrack {
  const percentage = track.weekly_goal_minutes
    ? Math.min((track.weekly_focused_minutes / track.weekly_goal_minutes) * 100, 100)
    : 0;
  return {
    id: track.id,
    title: track.name,
    type: track.track_type === "project" ? "Projeto" : "Matéria",
    color: track.color,
    weeklyGoalHours: Number((track.weekly_goal_minutes / 60).toFixed(2)),
    weeklyFocusedMinutes: track.weekly_focused_minutes,
    completedLabel: formatMinutes(track.weekly_focused_minutes),
    percentage,
    goalReached: track.weekly_goal_minutes > 0 && percentage >= 100,
    topicsSummary: "",
    archived: track.archived,
  };
}

export function TrackDetailPage({ trackId }: { trackId: string }) {
  const { session, signOut } = useAuth();
  const router = useRouter();
  const accessToken = session?.access_token;
  const [apiTracks, setApiTracks] = useState<ApiTrack[]>([]);
  const [topics, setTopics] = useState<ApiTopic[]>([]);
  const [profile, setProfile] = useState<ApiProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [difficultyOnly, setDifficultyOnly] = useState(false);
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<ApiTopic | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);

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
      apiRequest<ItemsResponse<ApiTrack>>("/api/tracks?include_archived=true", accessToken),
      apiRequest<ItemsResponse<ApiTopic>>("/api/topics", accessToken),
    ])
      .then(([profileData, trackResponse, topicResponse]) => {
        if (!active) return;
        setProfile(profileData);
        setApiTracks(trackResponse.items);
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

  useEffect(() => () => {
    if (toastTimeoutRef.current !== null) window.clearTimeout(toastTimeoutRef.current);
  }, []);

  const apiTrack = apiTracks.find((track) => track.id === trackId) ?? null;
  const track = apiTrack ? toStudyTrack(apiTrack) : null;
  const trackTopics = topics.filter((topic) => topic.track_id === trackId);
  const filteredTopics = trackTopics.filter((topic) => {
    const matchesStatus = statusFilter === "all" || topic.status === statusFilter;
    const matchesDifficulty =
      !difficultyOnly || topic.difficulty === "medium" || topic.difficulty === "hard";
    return matchesStatus && matchesDifficulty;
  });
  const studyTracks = apiTracks.map(toStudyTrack);
  const nameFromMetadata = session?.user.user_metadata?.full_name ?? session?.user.user_metadata?.name;
  const displayName =
    (typeof nameFromMetadata === "string" && nameFromMetadata.trim()) ||
    session?.user.email ||
    "Estudante";
  const avatarValue = session?.user.user_metadata?.avatar_url ?? session?.user.user_metadata?.picture;
  const avatarUrl = typeof avatarValue === "string" ? avatarValue : undefined;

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
      showToast(messageFrom(signOutError));
    }
  };

  const handleSaveTopic = async (data: TopicFormData) => {
    if (!accessToken) throw new Error("A sessão expirou. Inicia sessão novamente.");
    const body = {
      track_id: data.trackId,
      title: data.title,
      source_url: data.sourceUrl || null,
      estimated_minutes: data.estimatedMinutes,
      difficulty: data.difficulty,
      status: data.status,
    };
    const saved = editingTopic
      ? await apiRequest<TopicMutation>(`/api/topics/${editingTopic.id}`, accessToken, {
          method: "PATCH",
          body,
        })
      : await apiRequest<TopicMutation>("/api/topics", accessToken, {
          method: "POST",
          body,
        });
    const trackName = apiTracks.find((item) => item.id === saved.track_id)?.name;
    if (!trackName) throw new Error("A frente selecionada já não está disponível.");
    const savedTopic: ApiTopic = { ...saved, track_name: trackName };
    setTopics((current) =>
      editingTopic
        ? current.map((topic) => topic.id === savedTopic.id ? savedTopic : topic)
        : [savedTopic, ...current],
    );
    setEditingTopic(null);
  };

  const focusTopic = async (topic: ApiTopic) => {
    if (!accessToken || !profile) return;
    try {
      const { active } = await apiRequest<{ active: unknown }>("/api/pomodoros/active", accessToken);
      if (active) {
        router.push("/focus");
        return;
      }
      await apiRequest("/api/pomodoros/start", accessToken, {
        method: "POST",
        body: {
          topic_id: topic.id,
          planned_focus_minutes: profile.pomodoro_focus_minutes,
        },
      });
      router.push("/focus");
    } catch (requestError) {
      showToast(messageFrom(requestError));
    }
  };

  const deleteTopic = async (topic: ApiTopic) => {
    if (!accessToken) return;
    if (!window.confirm(`Tens a certeza de que queres excluir “${topic.title}”?`)) return;
    try {
      await apiRequest<void>(`/api/topics/${topic.id}`, accessToken, { method: "DELETE" });
      setTopics((current) => current.filter((item) => item.id !== topic.id));
      showToast("Tópico excluído.");
    } catch (requestError) {
      showToast(messageFrom(requestError));
    }
  };

  const openNewTopic = () => {
    setEditingTopic(null);
    setTopicModalOpen(true);
  };

  const openEditTopic = (topic: ApiTopic) => {
    setEditingTopic(topic);
    setTopicModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-surface font-body-md text-body-md text-on-surface antialiased selection:bg-primary-container selection:text-on-primary-container">
      <SidebarNav
        activeRoute="frentes"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
        avatarUrl={avatarUrl}
        displayName={displayName}
        onSignOut={() => void handleSignOut()}
      />

      <main className="min-h-screen pb-24 lg:pb-12 lg:pl-60">
        <div className="mx-auto max-w-md space-y-4 px-4 pt-3 sm:max-w-6xl sm:space-y-6 sm:px-6 sm:pt-6">
          <nav
            aria-label="Breadcrumb"
            className="-mx-4 sticky top-0 z-30 flex items-center justify-between gap-3 bg-surface/95 px-4 py-3 font-body-sm text-body-sm text-on-surface-variant backdrop-blur-md sm:static sm:mx-0 sm:justify-start sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none"
          >
            <button type="button" onClick={() => router.push("/tracks")} className="inline-flex items-center gap-1.5 transition-colors hover:text-on-surface">
              <ArrowLeft aria-hidden="true" size={16} />
              Frentes
            </button>
            <span className="hidden text-outline sm:inline">/</span>
            <span className="min-w-0 flex-1 truncate text-on-surface sm:flex-none">
              {track?.title ?? "Detalhes da frente"}
            </span>
          </nav>

          {loading ? (
            <p role="status" className="py-8 text-on-surface-variant">A carregar detalhes da frente...</p>
          ) : error ? (
            <section role="alert" className="rounded-xl border border-error/30 bg-error-container/30 p-5 text-on-surface">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setReloadKey((key) => key + 1);
                }}
                className="mt-3 underline"
              >
                Tentar novamente
              </button>
            </section>
          ) : !track || !apiTrack ? (
            <section className="rounded-xl border border-outline-variant bg-surface-container-low p-8 text-center">
              <p className="font-headline-sm text-headline-sm text-on-surface">Frente não encontrada</p>
              <button type="button" onClick={() => router.push("/tracks")} className="mt-4 inline-flex items-center gap-2 text-primary hover:underline">
                <ArrowLeft aria-hidden="true" size={16} />
                Voltar às frentes
              </button>
            </section>
          ) : (
            <>
              <header className="rounded-xl border border-outline-variant bg-surface-container-low p-4 sm:p-5 md:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="w-full space-y-3 lg:max-w-2xl">
                    <div className="flex flex-wrap items-center gap-3">
                      <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: track.color }} />
                      <h1 className="min-w-0 flex-1 font-headline-lg-mobile text-2xl leading-8 tracking-tight text-on-surface sm:flex-none sm:font-headline-lg sm:text-headline-lg">
                        {track.title}
                      </h1>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-label-md text-label-md"
                        style={{
                          backgroundColor: `${track.color}26`,
                          color: track.color,
                          borderColor: `${track.color}55`,
                        }}
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: track.color }} />
                        {track.type}
                      </span>
                      {track.archived && (
                        <span className="rounded-full bg-surface-container-high px-2.5 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
                          Arquivada
                        </span>
                      )}
                    </div>
                    <div className="max-w-md space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-body-sm text-body-sm">
                        <span className="text-on-surface-variant">Meta semanal</span>
                        <span className="font-mono-data text-mono-data text-on-surface">
                          {apiTrack.weekly_goal_minutes > 0
                            ? `${formatMinutes(apiTrack.weekly_focused_minutes)} / ${formatMinutes(apiTrack.weekly_goal_minutes)} esta semana`
                            : `${formatMinutes(apiTrack.weekly_focused_minutes)} esta semana`}
                          {" • "}
                          <span className="font-semibold" style={{ color: track.color }}>{Math.round(track.percentage)}%</span>
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Progresso da meta semanal"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(track.percentage)}
                        className="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest"
                      >
                        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${track.percentage}%`, backgroundColor: track.color }} />
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={track.archived}
                    onClick={openNewTopic}
                    className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-primary-container px-4 py-2.5 font-label-md text-label-md font-semibold text-on-primary-container transition-colors hover:bg-primary disabled:cursor-not-allowed disabled:opacity-50 lg:w-auto"
                  >
                    <Plus aria-hidden="true" size={17} />
                    Novo Tópico
                  </button>
                </div>
              </header>

              <section aria-label="Filtros de tópicos" className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
                <div
                  aria-label="Filtrar por estado"
                  className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
                  role="group"
                >
                  {STATUS_FILTERS.map((filter) => (
                    <button
                      key={filter.value}
                      type="button"
                      aria-pressed={statusFilter === filter.value}
                      onClick={() => setStatusFilter(filter.value)}
                      className={`shrink-0 rounded-full border px-3 py-1.5 font-label-md text-label-md transition-colors ${
                        statusFilter === filter.value
                          ? "border-primary-container bg-primary-container font-semibold text-on-primary-container"
                          : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  aria-pressed={difficultyOnly}
                  onClick={() => setDifficultyOnly((current) => !current)}
                  className={`inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1.5 font-label-md text-label-md transition-colors sm:self-auto ${
                    difficultyOnly
                      ? "border-error/40 bg-error-container/30 text-error"
                      : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                  }`}
                >
                  {difficultyOnly ? (
                    <TriangleAlert aria-hidden="true" className="text-error" size={17} />
                  ) : (
                    <ListFilter aria-hidden="true" size={17} />
                  )}
                  Apenas com dificuldade
                </button>
              </section>

              <section
                aria-label="Tópicos da frente"
                className="lg:overflow-hidden lg:rounded-xl lg:border lg:border-outline-variant lg:bg-surface-container-low"
              >
                <div className="hidden grid-cols-12 gap-4 border-b border-outline-variant bg-surface-container/60 px-5 py-3 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant lg:grid">
                  <div className="col-span-4">Tópico</div>
                  <div className="col-span-3">Tempo (Est. vs Real)</div>
                  <div className="col-span-2">Dificuldade</div>
                  <div className="col-span-1">Status</div>
                  <div className="col-span-2 text-right">Ações</div>
                </div>
                {filteredTopics.length === 0 ? (
                  <div className="space-y-2 px-4 py-12 text-center">
                    <ListFilter aria-hidden="true" className="mx-auto text-on-surface-variant" size={30} />
                    <p className="font-body-md text-body-md text-on-surface-variant">
                      {trackTopics.length === 0
                        ? "Ainda não há tópicos nesta frente."
                        : "Nenhum tópico encontrado com os filtros selecionados."}
                    </p>
                    {trackTopics.length === 0 && !track.archived && (
                      <button type="button" onClick={openNewTopic} className="text-label-md text-primary hover:underline">
                        Criar o primeiro tópico
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 lg:divide-y lg:divide-outline-variant lg:space-y-0">
                    {filteredTopics.map((topic) => {
                      const overflow = Math.max(
                        topic.overflow_minutes,
                        topic.actual_focus_minutes - topic.estimated_minutes,
                      );
                      const resourceUrl = safeExternalUrl(topic.source_url);
                      return (
                        <article
                          key={topic.id}
                          className="grid grid-cols-1 items-start gap-3 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-4 transition-colors hover:bg-surface-container/50 lg:grid-cols-12 lg:items-center lg:gap-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5 lg:col-span-4">
                            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: track.color }} />
                            <span className="min-w-0 flex-1 font-headline-sm text-headline-sm text-on-surface">
                              {topic.title}
                            </span>
                            {resourceUrl && (
                              <a
                                href={resourceUrl}
                                rel="noopener noreferrer"
                                target="_blank"
                                title="Abrir referência externa"
                                aria-label={`Abrir recurso de ${topic.title}`}
                                className="shrink-0 text-on-surface-variant transition-colors hover:text-primary"
                              >
                                <ExternalLink aria-hidden="true" size={17} />
                              </a>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 lg:col-span-3">
                            <span className="font-mono-data text-mono-data text-on-surface-variant">
                              Est: {formatMinutes(topic.estimated_minutes)} | Real:{" "}
                              <span className="text-on-surface">{formatMinutes(topic.actual_focus_minutes)}</span>
                            </span>
                            {overflow > 0 && (
                              <span className="inline-flex items-center rounded-full border border-error/20 bg-error-container/40 px-2 py-0.5 font-label-sm text-label-sm text-error">
                                +{formatMinutes(overflow)} acima
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 lg:contents">
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 lg:contents">
                              <div className="lg:col-span-2">
                                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-label-md text-label-md ${DIFFICULTY_STYLES[topic.difficulty]}`}>
                                  <span className={`h-1.5 w-1.5 ${
                                    topic.difficulty === "unset" ? "bg-outline" :
                                      topic.difficulty === "easy" ? "bg-secondary" :
                                        topic.difficulty === "medium" ? "bg-tertiary" : "bg-error"
                                  } rounded-full`} />
                                  {DIFFICULTY_LABELS[topic.difficulty]}
                                </span>
                              </div>
                              <div className="lg:col-span-1">
                                <span className={`inline-flex rounded-full px-2.5 py-0.5 font-label-sm text-label-sm ${STATUS_STYLES[topic.status]}`}>
                                  {STATUS_LABELS[topic.status]}
                                </span>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5 lg:col-span-2 lg:justify-end">
                              <button
                                type="button"
                                onClick={() => void focusTopic(topic)}
                                disabled={track.archived}
                                className="inline-flex items-center gap-1 rounded-md bg-primary-container/20 px-2.5 py-1.5 font-label-md text-label-md font-medium text-primary transition-colors hover:bg-primary-container hover:text-on-primary-container disabled:opacity-50"
                              >
                                <Play aria-hidden="true" size={14} />
                                Focar
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditTopic(topic)}
                                title="Editar tópico"
                                aria-label={`Editar ${topic.title}`}
                                className="rounded-md p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
                              >
                                <Pencil aria-hidden="true" size={16} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteTopic(topic)}
                                title="Excluir tópico"
                                aria-label={`Excluir ${topic.title}`}
                                className="rounded-md p-1.5 text-on-surface-variant transition-colors hover:bg-error-container/30 hover:text-error"
                              >
                                <Trash2 aria-hidden="true" size={16} />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>

      <MobileBottomNav
        activeRoute="frentes"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
      />
      {profile && (
        <TopicModal
          isOpen={topicModalOpen}
          tracks={studyTracks}
          editingTopic={editingTopic}
          initialTrackId={trackId}
          pomodoroFocusMinutes={profile.pomodoro_focus_minutes}
          onClose={() => {
            setTopicModalOpen(false);
            setEditingTopic(null);
          }}
          onSaveTopic={handleSaveTopic}
        />
      )}
      <Toast message={toastMessage} />
    </div>
  );
}
