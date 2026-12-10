"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SidebarNav, type NavRoute } from "@/components/layout/SidebarNav";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { ArchivedEmptyState } from "@/components/tracks/ArchivedEmptyState";
import { NewTrackModal } from "@/components/tracks/NewTrackModal";
import { TrackCard, type StudyTrack, type TrackType } from "@/components/tracks/TrackCard";
import { TopicModal, type TopicFormData } from "@/components/tracks/TopicModal";
import { TracksHeader, type TrackFilter } from "@/components/tracks/TracksHeader";
import { Toast } from "@/components/ui/Toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { formatMinutes } from "@/features/dashboard/mappers";
import { apiRequest } from "@/lib/api";
import type { ApiProfile, ApiTopic, ApiTrack } from "@/types/api";

interface ItemsResponse<T> {
  items: T[];
}

type ApiTopicMutation = Omit<ApiTopic, "track_name">;

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível carregar as frentes.";
}

function mapTrack(track: ApiTrack): StudyTrack {
  const goalReached =
    track.weekly_goal_minutes > 0 &&
    track.weekly_focused_minutes >= track.weekly_goal_minutes;

  return {
    id: track.id,
    title: track.name,
    type: track.track_type === "project" ? "Projeto" : "Matéria",
    weeklyGoalHours: Number((track.weekly_goal_minutes / 60).toFixed(2)),
    weeklyFocusedMinutes: track.weekly_focused_minutes,
    color: track.color,
    completedLabel: formatMinutes(track.weekly_focused_minutes),
    percentage:
      track.weekly_goal_minutes > 0
        ? Math.min((track.weekly_focused_minutes / track.weekly_goal_minutes) * 100, 100)
        : 0,
    goalReached,
    topicsSummary: "",
    archived: track.archived,
  };
}

function getTopicsSummary(topics: ApiTopic[]): string {
  const completed = topics.filter((topic) => topic.status === "done").length;
  return `${topics.length - completed} pendentes • ${completed} concluídos`;
}

function toApiTrackType(type: TrackType): ApiTrack["track_type"] {
  return type === "Projeto" ? "project" : "subject";
}

export function TracksPage() {
  const { session, signOut } = useAuth();
  const router = useRouter();
  const accessToken = session?.access_token;
  const [tracks, setTracks] = useState<StudyTrack[]>([]);
  const [topics, setTopics] = useState<ApiTopic[]>([]);
  const [filter, setFilter] = useState<TrackFilter>("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<StudyTrack | null>(null);
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<ApiTopic | null>(null);
  const [initialTopicTrackId, setInitialTopicTrackId] = useState<string | null>(null);
  const [pomodoroFocusMinutes, setPomodoroFocusMinutes] = useState(25);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;

    void Promise.all([
      apiRequest<ApiProfile>("/api/me", accessToken),
      apiRequest<ItemsResponse<ApiTrack>>("/api/tracks?include_archived=true", accessToken),
      apiRequest<ItemsResponse<ApiTopic>>("/api/topics", accessToken),
    ])
      .then(([profile, trackResponse, topicResponse]) => {
        if (!active) return;
        setPomodoroFocusMinutes(profile.pomodoro_focus_minutes);
        setTopics(topicResponse.items);
        setTracks(trackResponse.items.map(mapTrack));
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

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(null), 2600);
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
      setError(messageFrom(signOutError));
    }
  };

  const handleSaveTrack = async (data: {
    title: string;
    type: TrackType;
    color: string;
    weeklyGoalMinutes: number;
  }) => {
    if (!accessToken) throw new Error("A sessão expirou. Inicia sessão novamente.");

    const body = {
      name: data.title,
      track_type: toApiTrackType(data.type),
      color: data.color,
      weekly_goal_minutes: data.weeklyGoalMinutes,
    };

    if (editingTrack) {
      const updated = await apiRequest<ApiTrack>(`/api/tracks/${editingTrack.id}`, accessToken, {
        method: "PATCH",
        body,
      });
      setTracks((currentTracks) =>
        currentTracks.map((track) =>
          track.id === updated.id
            ? mapTrack({ ...updated, weekly_focused_minutes: track.weeklyFocusedMinutes })
            : track,
        ),
      );
    } else {
      const created = await apiRequest<ApiTrack>("/api/tracks", accessToken, {
        method: "POST",
        body,
      });
      setTracks((currentTracks) => [mapTrack(created), ...currentTracks]);
      setFilter("active");
    }
    setEditingTrack(null);
  };

  const handleToggleArchive = async (trackId: string) => {
    if (!accessToken) return;
    const track = tracks.find((item) => item.id === trackId);
    if (!track) return;
    setError(null);
    try {
      const updated = await apiRequest<ApiTrack>(`/api/tracks/${trackId}`, accessToken, {
        method: "PATCH",
        body: { archived: !track.archived },
      });
      setTracks((currentTracks) =>
        currentTracks.map((item) =>
          item.id === trackId ? { ...item, archived: updated.archived } : item,
        ),
      );
    } catch (requestError) {
      setError(messageFrom(requestError));
    }
  };

  const handleDeleteTrack = async (trackId: string) => {
    const track = tracks.find((item) => item.id === trackId);
    if (!accessToken || !track) return;
    if (!window.confirm(`Tens a certeza de que queres excluir “${track.title}”?`)) return;
    setError(null);
    try {
      await apiRequest<void>(`/api/tracks/${trackId}`, accessToken, { method: "DELETE" });
      setTracks((currentTracks) => currentTracks.filter((item) => item.id !== trackId));
      setTopics((currentTopics) => currentTopics.filter((topic) => topic.track_id !== trackId));
    } catch (requestError) {
      setError(messageFrom(requestError));
    }
  };

  const openNewTrackModal = () => {
    setEditingTrack(null);
    setIsModalOpen(true);
  };

  const openNewTopicModal = (trackId: string | null = null) => {
    setEditingTopic(null);
    setInitialTopicTrackId(trackId);
    setIsTopicModalOpen(true);
  };

  const openEditTopicModal = (topic: ApiTopic) => {
    setEditingTopic(topic);
    setInitialTopicTrackId(topic.track_id);
    setIsTopicModalOpen(true);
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
      ? await apiRequest<ApiTopicMutation>(`/api/topics/${editingTopic.id}`, accessToken, {
          method: "PATCH",
          body,
        })
      : await apiRequest<ApiTopicMutation>("/api/topics", accessToken, {
          method: "POST",
          body,
        });
    const trackName = tracks.find((track) => track.id === saved.track_id)?.title;
    if (!trackName) throw new Error("A frente selecionada já não está disponível.");
    const savedTopic: ApiTopic = { ...saved, track_name: trackName };

    setTopics((currentTopics) =>
      editingTopic
        ? currentTopics.map((topic) => (topic.id === savedTopic.id ? savedTopic : topic))
        : [savedTopic, ...currentTopics],
    );
    setEditingTopic(null);
  };

  const visibleTracks = tracks
    .filter((track) => (filter === "archived" ? Boolean(track.archived) : !track.archived))
    .map((track) => ({
      ...track,
      topicsSummary: getTopicsSummary(topics.filter((topic) => topic.track_id === track.id)),
    }));
  const activeTracks = tracks.filter((track) => !track.archived);
  const userMetadata = session?.user.user_metadata ?? {};
  const nameFromMetadata = userMetadata.full_name ?? userMetadata.name;
  const avatarFromMetadata = userMetadata.avatar_url ?? userMetadata.picture;
  const displayName =
    (typeof nameFromMetadata === "string" && nameFromMetadata.trim()) ||
    session?.user.email ||
    "Estudante";
  const avatarUrl = typeof avatarFromMetadata === "string" ? avatarFromMetadata : undefined;

  return (
    <div className="min-h-screen bg-surface font-body-md text-body-md text-on-surface antialiased selection:bg-primary/20 selection:text-primary">
      <SidebarNav
        activeRoute="frentes"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
        avatarUrl={avatarUrl}
        displayName={displayName}
        onSignOut={() => void handleSignOut()}
      />

      <main className="min-h-screen pb-24 lg:pb-12 lg:pl-60">
        <div className="mx-auto max-w-md px-4 pt-4 sm:max-w-7xl sm:px-6 sm:pt-8 lg:px-8">
          <TracksHeader
            filter={filter}
            onFilterChange={setFilter}
            onOpenModal={openNewTrackModal}
            onOpenTopicModal={() => openNewTopicModal()}
            canCreateTopic={activeTracks.length > 0}
          />

          {error && (
            <section
              role="alert"
              className="mt-5 rounded-xl border border-error/30 bg-error-container/30 p-4 text-on-surface"
            >
              <p>{error}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setReloadKey((key) => key + 1);
                }}
                className="mt-3 rounded-lg bg-primary-container px-4 py-2 font-label-md text-label-md font-semibold text-on-primary-container"
              >
                Atualizar dados
              </button>
            </section>
          )}

          {loading ? (
            <p role="status" className="pt-8 text-on-surface-variant">
              A carregar as frentes...
            </p>
          ) : visibleTracks.length > 0 ? (
            <section className="grid grid-cols-1 gap-3 pt-3 sm:gap-4 sm:pt-6 md:grid-cols-2 xl:grid-cols-3">
              {visibleTracks.map((track) => (
                <TrackCard
                  key={track.id}
                  track={track}
                  topics={topics.filter((topic) => topic.track_id === track.id)}
                  onView={(selectedTrack) => router.push(`/tracks/${selectedTrack.id}`)}
                  onEdit={(selectedTrack) => {
                    setEditingTrack(selectedTrack);
                    setIsModalOpen(true);
                  }}
                  onToggleArchive={(id) => void handleToggleArchive(id)}
                  onDelete={(id) => void handleDeleteTrack(id)}
                  onAddTopic={(trackId) => openNewTopicModal(trackId)}
                  onEditTopic={openEditTopicModal}
                />
              ))}
            </section>
          ) : (
            <ArchivedEmptyState
              title={
                filter === "archived"
                  ? "Nenhuma frente arquivada"
                  : "Nenhuma frente ativa encontrada"
              }
              description={
                filter === "archived"
                  ? "Frentes concluídas ou pausadas aparecerão aqui quando arquivadas."
                  : 'Cria a tua primeira frente clicando em "Nova Frente".'
              }
            />
          )}
        </div>
      </main>

      <MobileBottomNav
        activeRoute="frentes"
        onNavigate={navigate}
        onNewSession={() => router.push("/calendar?new=1")}
      />

      <NewTrackModal
        isOpen={isModalOpen}
        editingTrack={editingTrack}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTrack(null);
        }}
        onCreateTrack={handleSaveTrack}
      />
      <TopicModal
        isOpen={isTopicModalOpen}
        tracks={tracks}
        editingTopic={editingTopic}
        initialTrackId={initialTopicTrackId}
        pomodoroFocusMinutes={pomodoroFocusMinutes}
        onClose={() => {
          setIsTopicModalOpen(false);
          setEditingTopic(null);
          setInitialTopicTrackId(null);
        }}
        onSaveTopic={handleSaveTopic}
      />
      <Toast message={toastMessage} />
    </div>
  );
}
