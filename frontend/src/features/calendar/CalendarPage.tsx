"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Clock3,
  ExternalLink,
  LoaderCircle,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { SidebarNav, type NavRoute } from "@/components/layout/SidebarNav";
import { useAuth } from "@/features/auth/AuthProvider";
import { apiRequest } from "@/lib/api";
import type { ApiProfile, ApiStudySession, ApiTopic, ApiTrack } from "@/types/api";

interface ItemsResponse<T> {
  items: T[];
}

interface AllocationDraft {
  topicId: string;
  minutes: string;
}

interface SessionDraft {
  date: string;
  startTime: string;
  endTime: string;
  title: string;
  notes: string;
  trackId: string;
  syncToGoogle: boolean;
  allocations: AllocationDraft[];
}

const HOUR_HEIGHT = 56;
const FIRST_HOUR = 0;
const VISIBLE_HOURS = 24;
const VISIBLE_MINUTES = VISIBLE_HOURS * 60;
const MIN_SESSION_GAP_MINUTES = 15;
const HOURS = Array.from({ length: VISIBLE_HOURS }, (_, index) => index);

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function dateKeyFromParts(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return dateKeyFromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function getZonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: dateKeyFromParts(Number(values.year), Number(values.month), Number(values.day)),
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

function getTodayKey(timeZone: string): string {
  return getZonedParts(new Date(), timeZone).date;
}

function getWeekStartKey(dateKey: string, weekStartsOn: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return addDays(dateKey, -((weekday - weekStartsOn + 7) % 7));
}

function zonedDateTimeToIso(dateKey: string, time: string, timeZone: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  let timestamp = targetAsUtc;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const local = getZonedParts(new Date(timestamp), timeZone);
    const [localYear, localMonth, localDay] = local.date.split("-").map(Number);
    const localAsUtc = Date.UTC(localYear, localMonth - 1, localDay, local.hour, local.minute);
    const difference = targetAsUtc - localAsUtc;
    timestamp += difference;
    if (difference === 0) break;
  }

  const resolved = getZonedParts(new Date(timestamp), timeZone);
  if (
    resolved.date !== dateKey ||
    resolved.hour !== hour ||
    resolved.minute !== minute
  ) {
    throw new Error("Este horário local não existe devido à mudança de horário.");
  }

  return new Date(timestamp).toISOString();
}

function dateLabel(dateKey: string, options: Intl.DateTimeFormatOptions): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-PT", { ...options, timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, day, 12)),
  );
}

function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(new Date(iso));
}

function getScheduleValidationError(
  startAt: string,
  endAt: string,
  sessions: ApiStudySession[],
  excludeSessionId?: string,
): string | null {
  const start = Date.parse(startAt);
  const end = Date.parse(endAt);
  if (start <= Date.now()) {
    return "A sessão tem de começar num horário futuro.";
  }

  const gap = MIN_SESSION_GAP_MINUTES * 60_000;
  const hasConflict = sessions.some((studySession) => {
    if (
      studySession.id === excludeSessionId ||
      studySession.status === "cancelled"
    ) {
      return false;
    }

    const existingStart = Date.parse(studySession.start_at);
    const existingEnd = Date.parse(studySession.end_at);
    return start < existingEnd + gap && end + gap > existingStart;
  });

  return hasConflict
    ? "Deixa pelo menos 15 minutos entre esta sessão e as outras."
    : null;
}

function addMinutesToTime(time: string, minutes: number): string {
  const [hour, minute] = time.split(":").map(Number);
  const total = (hour * 60 + minute + minutes) % (24 * 60);
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

type DraftTimeRange =
  | { startAt: string; endAt: string; durationMinutes: number }
  | { error: string };

function getDraftTimeRange(
  draft: SessionDraft,
  timeZone: string,
  topics: ApiTopic[],
  estimateFromTopics: boolean,
): DraftTimeRange {
  if (estimateFromTopics) {
    const durationMinutes = draft.allocations.reduce((total, allocation) => {
      const topic = topics.find((item) => item.id === allocation.topicId);
      return total + (topic?.estimated_minutes ?? 0);
    }, 0);
    if (durationMinutes <= 0) {
      return { error: "Seleciona pelo menos um tópico com tempo estimado." };
    }

    try {
      const startAt = zonedDateTimeToIso(draft.date, draft.startTime, timeZone);
      const endAt = new Date(Date.parse(startAt) + durationMinutes * 60_000).toISOString();
      return { startAt, endAt, durationMinutes };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : "Não foi possível validar o horário.",
      };
    }
  }

  if (draft.startTime === draft.endTime) {
    return { error: "A hora de fim deve ser diferente da hora de início." };
  }
  const endDate = draft.endTime <= draft.startTime ? addDays(draft.date, 1) : draft.date;
  try {
    const startAt = zonedDateTimeToIso(draft.date, draft.startTime, timeZone);
    const endAt = zonedDateTimeToIso(endDate, draft.endTime, timeZone);
    const durationMilliseconds = Date.parse(endAt) - Date.parse(startAt);
    if (durationMilliseconds <= 0 || durationMilliseconds % 60_000 !== 0) {
      return { error: "O horário de fim deve ser posterior ao início e ter uma duração válida." };
    }
    return { startAt, endAt, durationMinutes: durationMilliseconds / 60_000 };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Não foi possível validar o horário.",
    };
  }
}

function getSyncLabel(session: ApiStudySession): string {
  switch (session.google_sync_status) {
    case "synced":
      return "Sincronizada com o Google Calendar";
    case "pending":
      return "Sincronização pendente";
    case "error":
      return session.google_sync_error || "Erro ao sincronizar com o Google Calendar";
    default:
      return "Não sincronizada com o Google Calendar";
  }
}

function getSessionColor(session: ApiStudySession): string {
  return session.allocations[0]?.track_color || "#8083ff";
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível carregar o calendário.";
}

export function CalendarPage() {
  const { session, signOut } = useAuth();
  const router = useRouter();
  const accessToken = session?.access_token;
  const [profile, setProfile] = useState<ApiProfile | null>(null);
  const [tracks, setTracks] = useState<ApiTrack[]>([]);
  const [topics, setTopics] = useState<ApiTopic[]>([]);
  const [sessions, setSessions] = useState<ApiStudySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [viewMode, setViewMode] = useState<"daily" | "weekly">("weekly");
  const [isMobile, setIsMobile] = useState(false);
  const [selectedDayKey, setSelectedDayKey] = useState(() => getTodayKey("UTC"));
  const [weekStartKey, setWeekStartKey] = useState(() => getWeekStartKey(getTodayKey("UTC"), 1));
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<ApiStudySession | null>(null);
  const [draft, setDraft] = useState<SessionDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const openedFromQuery = useRef(false);

  const timeZone = profile?.timezone || "UTC";
  const todayKey = getTodayKey(timeZone);
  const weekStartsOn = profile?.week_starts_on ?? 1;
  const displayName =
    profile?.full_name ||
    (typeof session?.user.user_metadata.full_name === "string"
      ? session.user.user_metadata.full_name
      : session?.user.email) ||
    "Estudante";
  const avatarValue =
    session?.user.user_metadata.avatar_url ?? session?.user.user_metadata.picture;
  const avatarUrl = typeof avatarValue === "string" ? avatarValue : undefined;
  const canSyncToGoogle = Boolean(
    profile?.google_calendar.connected && profile.google_calendar.sync_enabled,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 639px)");
    const updateMobileLayout = () => {
      setIsMobile(mediaQuery.matches);
      if (mediaQuery.matches) setViewMode("daily");
    };
    updateMobileLayout();
    mediaQuery.addEventListener("change", updateMobileLayout);
    return () => mediaQuery.removeEventListener("change", updateMobileLayout);
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;

    void Promise.all([
      apiRequest<ApiProfile>("/api/me", accessToken),
      apiRequest<ItemsResponse<ApiTrack>>("/api/tracks", accessToken),
      apiRequest<ItemsResponse<ApiTopic>>("/api/topics", accessToken),
    ])
      .then(([profileData, trackResponse, topicResponse]) => {
        if (!active) return;
        const today = getTodayKey(profileData.timezone);
        setError(null);
        setProfile(profileData);
        setSelectedDayKey(today);
        setWeekStartKey(getWeekStartKey(today, profileData.week_starts_on));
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

  const requestStartKey = viewMode === "daily" ? selectedDayKey : weekStartKey;
  const mobileStripStartKey =
    viewMode === "daily"
      ? getWeekStartKey(selectedDayKey, weekStartsOn)
      : weekStartKey;
  const mobileDayKeys = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(mobileStripStartKey, index)),
    [mobileStripStartKey],
  );
  const visibleDayKeys = useMemo(
    () =>
      viewMode === "daily"
        ? [selectedDayKey]
        : Array.from({ length: 7 }, (_, index) => addDays(weekStartKey, index)),
    [selectedDayKey, viewMode, weekStartKey],
  );
  const sessionDayKeys =
    isMobile && viewMode === "daily" ? mobileDayKeys : visibleDayKeys;
  const queryStartKey =
    isMobile && viewMode === "daily" ? mobileStripStartKey : requestStartKey;
  const queryDayCount = viewMode === "weekly" || isMobile ? 7 : 1;

  useEffect(() => {
    if (!accessToken || !profile) return;
    let active = true;
    const endDay = addDays(queryStartKey, queryDayCount);
    const from = zonedDateTimeToIso(queryStartKey, "00:00", timeZone);
    const to = zonedDateTimeToIso(endDay, "00:00", timeZone);
    const query = new URLSearchParams({ from, to });

    void apiRequest<ItemsResponse<ApiStudySession>>(
      `/api/sessions?${query.toString()}`,
      accessToken,
    )
      .then((response) => {
        if (active) {
          setError(null);
          setSessions(
            [...response.items].sort(
              (first, second) => Date.parse(first.start_at) - Date.parse(second.start_at),
            ),
          );
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(messageFrom(requestError));
      });

    return () => {
      active = false;
    };
  }, [accessToken, profile, queryDayCount, queryStartKey, reloadKey, timeZone]);

  const sessionsByDay = useMemo(() => {
    const byDay = new Map<string, { session: ApiStudySession; top: number; height: number }[]>();
    const dayWindows = sessionDayKeys.map((dayKey) => ({
      dayKey,
      start: Date.parse(zonedDateTimeToIso(dayKey, "00:00", timeZone)),
      end: Date.parse(zonedDateTimeToIso(addDays(dayKey, 1), "00:00", timeZone)),
    }));

    for (const { dayKey } of dayWindows) byDay.set(dayKey, []);
    for (const studySession of sessions) {
      const sessionStart = Date.parse(studySession.start_at);
      const sessionEnd = Date.parse(studySession.end_at);

      for (const { dayKey, start: dayStart, end: dayEnd } of dayWindows) {
        const visibleStart = Math.max(sessionStart, dayStart);
        const visibleEnd = Math.min(sessionEnd, dayEnd);
        if (visibleStart >= visibleEnd) continue;

        const startParts = getZonedParts(new Date(visibleStart), timeZone);
        const endParts = getZonedParts(new Date(visibleEnd), timeZone);
        const startMinutes =
          visibleStart === dayStart ? 0 : startParts.hour * 60 + startParts.minute;
        const endMinutes =
          visibleEnd === dayEnd ? VISIBLE_MINUTES : endParts.hour * 60 + endParts.minute;
        const wallDuration =
          endMinutes > startMinutes
            ? endMinutes - startMinutes
            : (visibleEnd - visibleStart) / 60_000;

        byDay.get(dayKey)?.push({
          session: studySession,
          top: (startMinutes / 60) * HOUR_HEIGHT,
          height: Math.max(24, (wallDuration / 60) * HOUR_HEIGHT),
        });
      }
    }

    return byDay;
  }, [sessions, sessionDayKeys, timeZone]);

  const openNewSession = useCallback(
    (date: string, startTime: string, preferredTopicId?: string) => {
      const preferredTopic = topics.find((topic) => topic.id === preferredTopicId) ?? null;
      const defaultTrack =
        tracks.find((track) => track.id === preferredTopic?.track_id) ??
        tracks.find((track) =>
          topics.some((topic) => topic.track_id === track.id && topic.status !== "done"),
        );
      setEditingSession(null);
      setDraft({
        date,
        startTime,
        endTime: addMinutesToTime(startTime, 60),
        title: "",
        notes: "",
        trackId: defaultTrack?.id ?? tracks[0]?.id ?? "",
        syncToGoogle: canSyncToGoogle,
        allocations: preferredTopic
          ? [{ topicId: preferredTopic.id, minutes: String(preferredTopic.estimated_minutes) }]
          : [],
      });
      setModalError(null);
      setModalOpen(true);
    },
    [canSyncToGoogle, topics, tracks],
  );

  useEffect(() => {
    if (!profile || openedFromQuery.current) return;
    const query = new URLSearchParams(window.location.search);
    if (query.get("new") !== "1") return;
    const topicId = query.get("topic") ?? undefined;
    const timeout = window.setTimeout(() => {
      if (openedFromQuery.current) return;
      openedFromQuery.current = true;
      openNewSession(todayKey, "20:00", topicId);
      router.replace("/calendar");
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [openNewSession, profile, router, todayKey]);

  const openEditSession = (studySession: ApiStudySession) => {
    const startParts = getZonedParts(new Date(studySession.start_at), timeZone);
    const endParts = getZonedParts(new Date(studySession.end_at), timeZone);
    setEditingSession(studySession);
    setDraft({
      date: startParts.date,
      startTime: `${pad(startParts.hour)}:${pad(startParts.minute)}`,
      endTime: `${pad(endParts.hour)}:${pad(endParts.minute)}`,
      title: studySession.title || "",
      notes: studySession.notes || "",
      trackId: studySession.allocations[0]?.track_id || tracks[0]?.id || "",
      syncToGoogle: studySession.sync_to_google_calendar,
      allocations: studySession.allocations.map((allocation) => ({
        topicId: allocation.topic_id,
        minutes: String(allocation.allocated_minutes),
      })),
    });
    setModalError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setDraft(null);
    setEditingSession(null);
    setModalError(null);
  };

  const handleSaveSession = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accessToken || !draft) return;
    setModalError(null);

    const timeRange = getDraftTimeRange(draft, timeZone, topics, !editingSession);
    if ("error" in timeRange) {
      setModalError(timeRange.error);
      return;
    }
    const scheduleChanged =
      !editingSession ||
      Date.parse(timeRange.startAt) !== Date.parse(editingSession.start_at) ||
      Date.parse(timeRange.endAt) !== Date.parse(editingSession.end_at);
    if (scheduleChanged && editingSession?.status !== "cancelled") {
      const scheduleError = getScheduleValidationError(
        timeRange.startAt,
        timeRange.endAt,
        sessions,
        editingSession?.id,
      );
      if (scheduleError) {
        setModalError(scheduleError);
        return;
      }
    }
    const durationMinutes = timeRange.durationMinutes;
    if (draft.allocations.length === 0 || draft.allocations.some((item) => !item.topicId)) {
      setModalError("Seleciona pelo menos um tópico para a sessão.");
      return;
    }

    const allocations = draft.allocations.map((allocation) => ({
      topic_id: allocation.topicId,
      allocated_minutes: editingSession
        ? draft.allocations.length === 1
          ? durationMinutes
          : Number(allocation.minutes)
        : topics.find((topic) => topic.id === allocation.topicId)?.estimated_minutes ?? 0,
    }));
    if (allocations.some((allocation) => !Number.isInteger(allocation.allocated_minutes) || allocation.allocated_minutes <= 0)) {
      setModalError("Cada tópico precisa de uma alocação de tempo válida.");
      return;
    }
    if (allocations.reduce((sum, allocation) => sum + allocation.allocated_minutes, 0) !== durationMinutes) {
      setModalError(`A soma das alocações tem de ser igual à duração da sessão (${durationMinutes} min).`);
      return;
    }

    const selectedTopics = allocations
      .map((allocation) => topics.find((topic) => topic.id === allocation.topic_id))
      .filter((topic): topic is ApiTopic => topic !== undefined);
    const generatedTitle =
      selectedTopics.length === 1
        ? selectedTopics[0].title
        : selectedTopics.map((topic) => topic.title).join(" + ");

    const body = {
      title: draft.title.trim() || generatedTitle.slice(0, 160),
      notes: draft.notes.trim() || null,
      start_at: timeRange.startAt,
      end_at: timeRange.endAt,
      sync_to_google_calendar: canSyncToGoogle
        ? draft.syncToGoogle
        : editingSession?.sync_to_google_calendar ?? false,
      allocations,
    };

    setSaving(true);
    try {
      const saved = editingSession
        ? await apiRequest<ApiStudySession>(
            `/api/sessions/${editingSession.id}`,
            accessToken,
            { method: "PATCH", body },
          )
        : await apiRequest<ApiStudySession>("/api/sessions", accessToken, {
            method: "POST",
            body,
          });
      setSessions((current) =>
        [...current.filter((item) => item.id !== saved.id), saved].sort(
          (first, second) => Date.parse(first.start_at) - Date.parse(second.start_at),
        ),
      );
      setModalOpen(false);
      setDraft(null);
      setEditingSession(null);
    } catch (requestError) {
      setModalError(messageFrom(requestError));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!accessToken || !editingSession) return;
    if (!window.confirm(`Excluir a sessão “${editingSession.title || "Sessão de estudo"}”?`)) {
      return;
    }
    setSaving(true);
    setModalError(null);
    try {
      await apiRequest<void>(`/api/sessions/${editingSession.id}`, accessToken, {
        method: "DELETE",
      });
      setSessions((current) => current.filter((item) => item.id !== editingSession.id));
      setModalOpen(false);
      setDraft(null);
      setEditingSession(null);
    } catch (requestError) {
      setModalError(messageFrom(requestError));
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteSession = async () => {
    if (!accessToken || !editingSession || editingSession.status === "completed") return;
    setSaving(true);
    setModalError(null);
    try {
      const completed = await apiRequest<ApiStudySession>(
        `/api/sessions/${editingSession.id}`,
        accessToken,
        { method: "PATCH", body: { status: "completed" } },
      );
      setSessions((current) =>
        current.map((item) => (item.id === completed.id ? completed : item)),
      );
      setModalOpen(false);
      setDraft(null);
      setEditingSession(null);
    } catch (requestError) {
      setModalError(messageFrom(requestError));
    } finally {
      setSaving(false);
    }
  };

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

  const changePeriod = (direction: -1 | 1) => {
    setError(null);
    if (viewMode === "daily") {
      setSelectedDayKey((current) => addDays(current, direction));
    } else {
      setWeekStartKey((current) => addDays(current, direction * 7));
    }
  };

  const goToToday = () => {
    setError(null);
    setSelectedDayKey(todayKey);
    setWeekStartKey(getWeekStartKey(todayKey, weekStartsOn));
  };

  const headerLabel =
    viewMode === "daily"
      ? dateLabel(selectedDayKey, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : `${dateLabel(weekStartKey, { day: "2-digit", month: "short" })} – ${dateLabel(
          addDays(weekStartKey, 6),
          { day: "2-digit", month: "short", year: "numeric" },
        )}`;

  const timeZoneLabel =
    new Intl.DateTimeFormat("pt-PT", { timeZone, timeZoneName: "short" })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value || timeZone;
  const currentHourInTimeZone = getZonedParts(new Date(), timeZone).hour;

  const draftTimeRange = draft
    ? getDraftTimeRange(draft, timeZone, topics, !editingSession)
    : null;
  const draftScheduleChanged =
    Boolean(draft && !editingSession) ||
    Boolean(
      draftTimeRange &&
        "startAt" in draftTimeRange &&
        editingSession &&
        (Date.parse(draftTimeRange.startAt) !== Date.parse(editingSession.start_at) ||
          Date.parse(draftTimeRange.endAt) !== Date.parse(editingSession.end_at)),
    );
  const draftScheduleError =
    draftTimeRange &&
    "startAt" in draftTimeRange &&
    draftScheduleChanged &&
    editingSession?.status !== "cancelled"
      ? getScheduleValidationError(
          draftTimeRange.startAt,
          draftTimeRange.endAt,
          sessions,
          editingSession?.id,
        )
      : null;
  const draftDuration =
    draftTimeRange && "durationMinutes" in draftTimeRange
      ? draftTimeRange.durationMinutes
      : 0;
  const allocatedMinutes =
    !draft
      ? 0
      : editingSession
        ? draft.allocations.length === 1
          ? draftDuration
          : draft.allocations.reduce((total, item) => total + (Number(item.minutes) || 0), 0)
        : draft.allocations.reduce(
            (total, item) =>
              total +
              (topics.find((topic) => topic.id === item.topicId)?.estimated_minutes ?? 0),
            0,
          );
  const draftEndParts =
    draftTimeRange && "endAt" in draftTimeRange
      ? getZonedParts(new Date(draftTimeRange.endAt), timeZone)
      : null;

  return (
    <div className="min-h-screen bg-surface text-on-surface antialiased selection:bg-primary-container selection:text-on-primary-container">
      <SidebarNav
        activeRoute="calendario"
        onNavigate={navigate}
        onNewSession={() => openNewSession(requestStartKey, "20:00")}
        avatarUrl={avatarUrl}
        displayName={displayName}
        onSignOut={() => void handleSignOut()}
      />

      <div className="min-h-screen pb-20 lg:pb-8 lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-outline-variant/60 bg-surface/95 px-4 py-3 backdrop-blur-md sm:px-6 sm:py-4">
          <div className="mx-auto flex max-w-[1500px] flex-col gap-3 sm:gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center justify-between gap-3 xl:justify-start">
              <div>
                <h1 className="text-2xl font-semibold leading-8 tracking-tight text-on-surface sm:font-headline-lg sm:text-headline-lg">
                  Calendário
                </h1>
                <p className="mt-1 hidden items-center gap-1.5 font-body-sm text-body-sm text-on-surface-variant sm:flex">
                  <Clock3 aria-hidden="true" size={14} />
                  Horário local · {timeZoneLabel}
                </p>
              </div>
              <div className="flex shrink-0 items-center rounded-lg border border-outline-variant/70 bg-surface-container-low p-0.5 sm:p-1">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setViewMode("daily");
                  }}
                  aria-pressed={viewMode === "daily"}
                  className={`rounded-md px-2.5 py-1 font-label-md text-label-md transition-colors sm:px-3 sm:py-1.5 ${
                    viewMode === "daily"
                      ? "bg-surface-container-high font-semibold text-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Diária
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setViewMode("weekly");
                  }}
                  aria-pressed={viewMode === "weekly"}
                  className={`rounded-md px-2.5 py-1 font-label-md text-label-md transition-colors sm:px-3 sm:py-1.5 ${
                    viewMode === "weekly"
                      ? "bg-surface-container-high font-semibold text-primary"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Semanal
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 sm:flex-wrap xl:justify-end">
              <div className="flex min-w-0 flex-1 items-center gap-1 rounded-lg border border-outline-variant/70 bg-surface-container-low p-0.5 sm:flex-none sm:p-1">
                <button
                  type="button"
                  onClick={() => changePeriod(-1)}
                  aria-label={viewMode === "daily" ? "Dia anterior" : "Semana anterior"}
                  className="shrink-0 rounded-md p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface sm:p-2"
                >
                  <ChevronLeft aria-hidden="true" size={18} />
                </button>
                <span className="min-w-0 flex-1 truncate px-1 text-center font-label-md text-label-md capitalize text-on-surface sm:hidden">
                  {viewMode === "daily"
                    ? dateLabel(selectedDayKey, {
                        weekday: "short",
                        day: "2-digit",
                        month: "short",
                      }).replace(".", "") 
                    : headerLabel}
                </span>
                <span className="hidden min-w-40 px-2 text-center font-label-md text-label-md capitalize text-on-surface sm:inline">
                  {headerLabel}
                </span>
                <button
                  type="button"
                  onClick={() => changePeriod(1)}
                  aria-label={viewMode === "daily" ? "Próximo dia" : "Próxima semana"}
                  className="shrink-0 rounded-md p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface sm:p-2"
                >
                  <ChevronRight aria-hidden="true" size={18} />
                </button>
              </div>
              <button
                type="button"
                onClick={goToToday}
                className="shrink-0 rounded-lg border border-outline-variant/70 px-2.5 py-1.5 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high sm:px-3 sm:py-2"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => openNewSession(requestStartKey, "20:00")}
                className="hidden items-center gap-2 rounded-lg bg-primary-container px-3.5 py-2 font-label-md text-label-md font-semibold text-on-primary-container transition-opacity hover:opacity-90 sm:inline-flex"
              >
                <CalendarPlus aria-hidden="true" size={16} />
                Nova sessão
              </button>
            </div>
          </div>
        </header>

        <section
          aria-label="Dias da semana"
          className="grid grid-cols-7 gap-1.5 border-b border-outline-variant/30 bg-surface-container-low/50 px-4 py-2 sm:hidden"
        >
          {mobileDayKeys.map((dayKey) => {
            const isSelected = dayKey === selectedDayKey;
            const isToday = dayKey === todayKey;
            const dayColors = [
              ...new Set(
                (sessionsByDay.get(dayKey) ?? []).map(({ session: studySession }) =>
                  getSessionColor(studySession),
                ),
              ),
            ].slice(0, 3);
            return (
              <button
                key={dayKey}
                type="button"
                aria-pressed={isSelected}
                aria-label={dateLabel(dayKey, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
                onClick={() => {
                  setSelectedDayKey(dayKey);
                  setViewMode("daily");
                }}
                className={`flex min-w-0 flex-col items-center rounded-xl border py-2 transition-colors ${
                  isSelected
                    ? "border-primary bg-primary-container/20 text-primary"
                    : "border-outline-variant/30 bg-surface-container-low text-on-surface-variant"
                }`}
              >
                <span className="font-label-sm text-[10px] uppercase leading-4">
                  {dateLabel(dayKey, { weekday: "short" }).replace(".", "")}
                </span>
                <span
                  className={`mt-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full font-mono-data text-mono-data ${
                    isToday && !isSelected
                      ? "bg-primary-container/30 text-primary"
                      : ""
                  }`}
                >
                  {dayKey.slice(-2)}
                </span>
                <span className="mt-1 flex h-1.5 items-center gap-0.5">
                  {dayColors.map((color) => (
                    <span
                      key={color}
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </section>

        <main className="mx-auto w-full max-w-[1500px] space-y-3 px-4 pt-3 sm:space-y-5 sm:px-6 sm:pt-5">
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

          <section
            aria-label="Legenda do calendário"
            className="flex items-center gap-3 border-b border-outline-variant/30 py-2 sm:hidden"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto">
              {tracks.map((track) => (
                <span
                  key={track.id}
                  className="inline-flex shrink-0 items-center gap-1.5 font-label-sm text-label-sm text-on-surface-variant"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: track.color }}
                  />
                  {track.name}
                </span>
              ))}
            </div>
            <span
              title={
                canSyncToGoogle
                  ? "Sincronização com o Google Calendar ativa"
                  : "Google Calendar não está ligado"
              }
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 font-label-sm text-label-sm ${
                canSyncToGoogle
                  ? "bg-secondary/10 text-secondary"
                  : "bg-surface-container-high text-on-surface-variant"
              }`}
            >
              <Cloud aria-hidden="true" size={14} />
              GCal
            </span>
          </section>

          <section className="overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-low shadow-xl">
            <div className="hidden flex-wrap items-center justify-between gap-3 border-b border-outline-variant/40 bg-surface-container/50 px-4 py-3 sm:flex sm:px-5">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <span className="inline-flex items-center gap-2 font-label-sm text-label-sm text-on-surface-variant">
                  <span className="h-2 w-2 rounded-full bg-secondary" />
                  Sincronizada
                </span>
                <span className="inline-flex items-center gap-2 font-label-sm text-label-sm text-on-surface-variant">
                  <span className="h-2 w-2 rounded-full bg-tertiary" />
                  Pendente
                </span>
                <span className="inline-flex items-center gap-2 font-label-sm text-label-sm text-on-surface-variant">
                  <span className="h-2 w-2 rounded-full bg-error" />
                  Erro de sincronização
                </span>
                <span className="inline-flex items-center gap-2 font-label-sm text-label-sm text-on-surface-variant">
                  <span className="h-2 w-2 rounded-full bg-secondary" />
                  Concluída
                </span>
              </div>
              {!canSyncToGoogle && (
                <span className="font-label-sm text-label-sm text-on-surface-variant">
                  Google Calendar não ligado
                </span>
              )}
            </div>

            {loading ? (
              <div className="flex min-h-72 items-center justify-center gap-2 text-on-surface-variant">
                <LoaderCircle aria-hidden="true" className="animate-spin" size={20} />
                <span className="font-body-sm text-body-sm">A carregar calendário...</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div
                  className={
                    viewMode === "weekly"
                      ? "min-w-[1050px]"
                      : "w-full min-w-0 sm:min-w-[760px]"
                  }
                >
                  <div
                    className={`grid border-b border-outline-variant/50 ${
                      viewMode === "daily" ? "hidden sm:grid" : ""
                    }`}
                    style={{
                      gridTemplateColumns: `clamp(48px, 5vw, 72px) repeat(${visibleDayKeys.length}, minmax(0, 1fr))`,
                    }}
                  >
                    <div className="flex items-end border-r border-outline-variant/40 px-2 pb-3 font-label-sm text-label-sm text-on-surface-variant sm:px-3">
                      Hora
                    </div>
                    {visibleDayKeys.map((dayKey) => {
                      const isToday = dayKey === todayKey;
                      return (
                        <button
                          key={dayKey}
                          type="button"
                          onClick={() => {
                            setSelectedDayKey(dayKey);
                            setViewMode("daily");
                          }}
                          className={`border-r border-outline-variant/30 px-2 py-3 text-center transition-colors last:border-r-0 hover:bg-surface-container-high/40 ${
                            isToday ? "bg-primary-container/10" : ""
                          }`}
                        >
                          <span className="block font-label-sm text-label-sm uppercase text-on-surface-variant">
                            {dateLabel(dayKey, { weekday: "short" }).replace(".", "")}
                          </span>
                          <span
                            className={`mt-1 inline-flex h-8 min-w-8 items-center justify-center rounded-full font-mono-data text-mono-data ${
                              isToday
                                ? "bg-primary-container font-semibold text-on-primary-container"
                                : "text-on-surface"
                            }`}
                          >
                            {dayKey.slice(-2)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="grid"
                    style={{
                      gridTemplateColumns: `clamp(48px, 5vw, 72px) repeat(${visibleDayKeys.length}, minmax(0, 1fr))`,
                    }}
                  >
                    <div className="relative">
                      {HOURS.map((hourOffset) => {
                        const hour = (FIRST_HOUR + hourOffset) % 24;
                        return (
                          <div
                            key={hourOffset}
                            className="relative border-r border-outline-variant/40 text-right"
                            style={{ height: HOUR_HEIGHT }}
                          >
                            <span className="absolute -top-2 right-2 font-mono-data text-[11px] text-on-surface-variant">
                              {pad(hour)}:00
                            </span>
                          </div>
                        );
                      })}
                      <div className="absolute bottom-1 right-2 font-mono-data text-[11px] text-on-surface-variant">
                        24:00
                      </div>
                    </div>

                    {visibleDayKeys.map((dayKey) => (
                      <div key={dayKey} className="relative border-r border-outline-variant/30 last:border-r-0">
                        {HOURS.map((hourOffset) => {
                          const clockHour = FIRST_HOUR + hourOffset;
                          const slotDate = dayKey;
                          const slotTime = `${pad(clockHour)}:00`;
                          const slotIsPast =
                            slotDate < todayKey ||
                            (slotDate === todayKey && clockHour <= currentHourInTimeZone);
                          return (
                            <button
                              key={hourOffset}
                              type="button"
                              disabled={slotIsPast}
                              aria-label={`Agendar sessão em ${dateLabel(slotDate, {
                                weekday: "long",
                                day: "numeric",
                                month: "long",
                              })} às ${slotTime}`}
                              onClick={() => openNewSession(slotDate, slotTime)}
                              className="group relative flex w-full items-center justify-center border-b border-outline-variant/20 text-center transition-colors hover:bg-surface-container-high/40 disabled:cursor-not-allowed disabled:bg-surface-container-lowest/40 disabled:hover:bg-surface-container-lowest/40"
                              style={{ height: HOUR_HEIGHT }}
                            >
                              <span className="pointer-events-none rounded bg-surface-container px-2 py-1 font-label-sm text-label-sm text-primary opacity-0 transition-opacity group-hover:opacity-100">
                                + Agendar {slotTime}
                              </span>
                            </button>
                          );
                        })}

                        {(sessionsByDay.get(dayKey) ?? []).map(({ session: studySession, top, height }) => {
                          const color = getSessionColor(studySession);
                          const isCompleted = studySession.status === "completed";
                          const syncStatus = studySession.google_sync_status;
                          const SyncIcon =
                            isCompleted || syncStatus === "synced"
                              ? Check
                              : syncStatus === "pending"
                                ? RefreshCw
                                : syncStatus === "error"
                                  ? AlertCircle
                                  : CalendarCheck;
                          const topicSummary = studySession.allocations
                            .map((allocation) => allocation.topic_title || "Tópico")
                            .join(", ");
                          return (
                            <button
                              key={studySession.id}
                              type="button"
                              onClick={() => openEditSession(studySession)}
                              title={`${studySession.title || topicSummary}\n${formatTime(
                                studySession.start_at,
                                timeZone,
                              )} – ${formatTime(studySession.end_at, timeZone)}\n${getSyncLabel(
                                studySession,
                              )}${isCompleted ? "\nSessão concluída" : ""}`}
                              aria-label={`${studySession.title || topicSummary || "Sessão de estudo"}${
                                isCompleted ? ", concluída" : ""
                              }`}
                              className={`absolute left-1 right-1 z-10 flex min-h-6 flex-col justify-between overflow-hidden rounded-lg border border-l-[3px] p-1.5 text-left shadow-md transition-colors sm:p-2 ${
                                isCompleted
                                  ? "border-secondary/60 bg-secondary/10 hover:bg-secondary/20"
                                  : "bg-surface-container hover:bg-surface-container-high"
                              }`}
                              style={{
                                top,
                                height,
                                borderColor: isCompleted ? undefined : `${color}66`,
                                borderLeftColor: isCompleted ? undefined : color,
                              }}
                            >
                              <span className="flex items-start justify-between gap-1">
                                <span
                                  className={`line-clamp-2 min-w-0 font-label-sm text-label-sm font-semibold leading-tight ${
                                    isCompleted
                                      ? "text-on-surface-variant line-through"
                                      : "text-on-surface"
                                  }`}
                                >
                                  {studySession.title || topicSummary || "Sessão de estudo"}
                                </span>
                                {isCompleted ? (
                                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-secondary/20 px-1 py-0.5 font-label-sm text-[9px] font-semibold text-secondary">
                                    <Check aria-hidden="true" size={11} />
                                    Concluída
                                  </span>
                                ) : (
                                  <SyncIcon
                                    aria-hidden="true"
                                    size={14}
                                    className={`shrink-0 ${
                                      syncStatus === "synced"
                                        ? "text-secondary"
                                        : syncStatus === "pending"
                                          ? "animate-spin text-tertiary"
                                          : syncStatus === "error"
                                            ? "text-error"
                                            : "text-on-surface-variant"
                                    }`}
                                  />
                                )}
                              </span>
                              <span className="mt-1 flex items-center justify-between gap-1 font-mono-data text-[10px] text-on-surface-variant sm:text-[11px]">
                                <span className="truncate" style={{ color }}>
                                  {formatTime(studySession.start_at, timeZone)} –{" "}
                                  {formatTime(studySession.end_at, timeZone)}
                                </span>
                                <span className="shrink-0">
                                  {studySession.allocations.length} tóp.
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="hidden flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-outline-variant/40 bg-surface-container-low p-4 sm:flex">
            <span className="font-label-sm text-label-sm font-semibold text-on-surface">
              Frentes
            </span>
            {tracks.length ? (
              tracks.map((track) => (
                <span
                  key={track.id}
                  className="inline-flex items-center gap-2 font-body-sm text-body-sm text-on-surface-variant"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: track.color }}
                  />
                  {track.name}
                </span>
              ))
            ) : (
              <span className="font-body-sm text-body-sm text-on-surface-variant">
                Cria uma frente e adiciona tópicos para começares a agendar.
              </span>
            )}
          </section>
        </main>
      </div>

      <MobileBottomNav
        activeRoute="calendario"
        onNavigate={navigate}
        onNewSession={() => openNewSession(requestStartKey, "20:00")}
      />

      {modalOpen && draft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-surface-container-lowest/80 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-session-title"
            className="my-auto max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-xl border border-outline-variant bg-surface-container p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2
                  id="calendar-session-title"
                  className="font-headline-sm text-headline-sm text-on-surface"
                >
                  {editingSession ? "Editar sessão" : "Agendar sessão de estudo"}
                </h2>
                <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
                  {editingSession
                    ? "Define o horário e distribui o tempo pelos tópicos."
                    : "Seleciona os tópicos e a hora de início; a duração é calculada pelas estimativas."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Fechar modal"
                className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
              >
                <X aria-hidden="true" size={19} />
              </button>
            </div>

            <form className="space-y-4" onSubmit={(event) => void handleSaveSession(event)}>
              <div className="space-y-1.5">
                <label
                  htmlFor="calendar-track"
                  className="font-label-md text-label-md text-on-surface-variant"
                >
                  Frente de estudo
                </label>
                <select
                  id="calendar-track"
                  value={draft.trackId}
                  onChange={(event) => {
                    const trackId = event.target.value;
                    setDraft((current) =>
                      current
                        ? {
                            ...current,
                            trackId,
                            allocations: editingSession ? current.allocations : [],
                          }
                        : current,
                    );
                  }}
                  className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3.5 py-2.5 font-body-md text-body-md text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                >
                  <option value="">Seleciona uma frente</option>
                  {tracks.map((track) => (
                    <option key={track.id} value={track.id}>
                      {track.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-1">
                  <label
                    htmlFor="calendar-date"
                    className="font-label-md text-label-md text-on-surface-variant"
                  >
                    Dia
                  </label>
                  <input
                    id="calendar-date"
                    type="date"
                    required
                    min={editingSession ? undefined : todayKey}
                    value={draft.date}
                    onChange={(event) =>
                      setDraft((current) =>
                        current ? { ...current, date: event.target.value } : current,
                      )
                    }
                    className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 py-2.5 font-mono-data text-mono-data text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="calendar-start"
                    className="font-label-md text-label-md text-on-surface-variant"
                  >
                    Início
                  </label>
                  <input
                    id="calendar-start"
                    type="time"
                    required
                    step={300}
                    value={draft.startTime}
                    onChange={(event) =>
                      setDraft((current) =>
                        current ? { ...current, startTime: event.target.value } : current,
                      )
                    }
                    className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 py-2.5 font-mono-data text-mono-data text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                  />
                </div>
                {editingSession ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="calendar-end"
                      className="font-label-md text-label-md text-on-surface-variant"
                    >
                      Fim
                    </label>
                    <input
                      id="calendar-end"
                      type="time"
                      required
                      step={300}
                      value={draft.endTime}
                      onChange={(event) =>
                        setDraft((current) =>
                          current ? { ...current, endTime: event.target.value } : current,
                        )
                      }
                      className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 py-2.5 font-mono-data text-mono-data text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <span className="font-label-md text-label-md text-on-surface-variant">
                      Fim calculado
                    </span>
                    <div className="rounded-lg border border-outline-variant/70 bg-surface-container-low px-3 py-2.5 font-mono-data text-mono-data text-on-surface">
                      {draftTimeRange && "endAt" in draftTimeRange
                        ? `${formatTime(draftTimeRange.endAt, timeZone)}${
                            draftEndParts?.date !== draft.date
                              ? ` · ${dateLabel(draftEndParts?.date ?? draft.date, {
                                  day: "2-digit",
                                  month: "short",
                                })}`
                              : ""
                          }`
                        : "--:--"}
                    </div>
                  </div>
                )}
              </div>
              <p className="font-label-sm text-label-sm text-on-surface-variant">
                {draftTimeRange && "error" in draftTimeRange
                  ? draftTimeRange.error
                  : `Duração: ${Math.floor(draftDuration / 60)}h ${pad(draftDuration % 60)}min${
                      !editingSession ? " · calculada pelas estimativas dos tópicos" : ""
                    }`}
                {editingSession && draft.endTime <= draft.startTime && draftDuration > 0
                  ? " · termina no dia seguinte"
                  : ""}
              </p>
              {draftScheduleError && (
                <p role="alert" className="font-label-sm text-label-sm text-error">
                  {draftScheduleError}
                </p>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="calendar-title"
                  className="font-label-md text-label-md text-on-surface-variant"
                >
                  Título da sessão{editingSession ? "" : " (opcional)"}
                </label>
                <input
                  id="calendar-title"
                  type="text"
                  maxLength={160}
                  value={draft.title}
                  onChange={(event) =>
                    setDraft((current) =>
                      current ? { ...current, title: event.target.value } : current,
                    )
                  }
                  placeholder={
                    !editingSession && draft.allocations.length
                      ? topics
                          .filter((topic) =>
                            draft.allocations.some((allocation) => allocation.topicId === topic.id),
                          )
                          .map((topic) => topic.title)
                          .join(" + ")
                          .slice(0, 160)
                      : "Ex.: Rever algoritmos de grafos"
                  }
                  className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3.5 py-2.5 font-body-md text-body-md text-on-surface outline-none transition placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/25"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-label-md text-label-md text-on-surface-variant">
                    {editingSession
                      ? "Tópicos e alocação de tempo"
                      : "Tópicos (tempo estimado)"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextTopic = topics.find(
                        (topic) =>
                          topic.track_id === draft.trackId &&
                          !draft.allocations.some((allocation) => allocation.topicId === topic.id),
                      );
                      if (nextTopic) {
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                allocations: [
                                  ...current.allocations,
                                  {
                                    topicId: nextTopic.id,
                                    minutes: String(
                                      editingSession
                                        ? Math.max(1, draftDuration - allocatedMinutes)
                                        : nextTopic.estimated_minutes,
                                    ),
                                  },
                                ],
                              }
                            : current,
                        );
                      }
                    }}
                    disabled={
                      !topics.some(
                        (topic) =>
                          topic.track_id === draft.trackId &&
                          !draft.allocations.some((allocation) => allocation.topicId === topic.id),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-label-sm text-label-sm text-primary transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus aria-hidden="true" size={14} />
                    Adicionar tópico
                  </button>
                </div>

                {draft.allocations.map((allocation, index) => (
                  <div
                    key={`${index}-${allocation.topicId}`}
                    className="grid grid-cols-[minmax(0,1fr)_88px_34px] gap-2"
                  >
                    <select
                      aria-label={`Tópico ${index + 1}`}
                      value={allocation.topicId}
                      onChange={(event) =>
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                allocations: current.allocations.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? { ...item, topicId: event.target.value }
                                    : item,
                                ),
                              }
                            : current,
                        )
                      }
                      className="min-w-0 rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 py-2.5 font-body-sm text-body-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
                    >
                      <option value="">Seleciona um tópico</option>
                      {topics
                        .filter(
                          (topic) => editingSession || topic.track_id === draft.trackId,
                        )
                        .map((topic) => (
                        <option
                          key={topic.id}
                          value={topic.id}
                          disabled={draft.allocations.some(
                            (item, itemIndex) =>
                              itemIndex !== index && item.topicId === topic.id,
                          )}
                        >
                          {topic.track_name} · {topic.title}
                        </option>
                      ))}
                    </select>
                    {editingSession ? (
                      <div className="relative">
                        <input
                          aria-label={`Minutos alocados ao tópico ${index + 1}`}
                          type="number"
                          min="1"
                          step="1"
                          disabled={draft.allocations.length === 1}
                          value={draft.allocations.length === 1 ? draftDuration : allocation.minutes}
                          onChange={(event) =>
                            setDraft((current) =>
                              current
                                ? {
                                    ...current,
                                    allocations: current.allocations.map((item, itemIndex) =>
                                      itemIndex === index
                                        ? { ...item, minutes: event.target.value }
                                        : item,
                                    ),
                                  }
                                : current,
                            )
                          }
                          className="w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-2 py-2.5 pr-8 font-mono-data text-mono-data text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-70"
                        />
                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-label-sm text-label-sm text-on-surface-variant">
                          min
                        </span>
                      </div>
                    ) : (
                      <div
                        aria-label={`Tempo estimado do tópico ${index + 1}`}
                        className="flex items-center justify-center rounded-lg border border-outline-variant/70 bg-surface-container-low px-2 py-2.5 font-mono-data text-mono-data text-on-surface"
                      >
                        {topics.find((topic) => topic.id === allocation.topicId)
                          ?.estimated_minutes ?? 0}
                        <span className="ml-1 font-label-sm text-label-sm text-on-surface-variant">
                          min
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={`Remover tópico ${index + 1}`}
                      disabled={draft.allocations.length <= 1}
                      onClick={() =>
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                allocations: current.allocations.filter(
                                  (_, itemIndex) => itemIndex !== index,
                                ),
                              }
                            : current,
                        )
                      }
                      className="flex items-center justify-center rounded-lg text-on-surface-variant transition hover:bg-error-container/30 hover:text-error disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <X aria-hidden="true" size={16} />
                    </button>
                  </div>
                ))}
                <p
                  className={`font-label-sm text-label-sm ${
                    allocatedMinutes === draftDuration
                      ? "text-secondary"
                      : "text-tertiary"
                  }`}
                >
                  {editingSession
                    ? `${allocatedMinutes} de ${draftDuration} minutos alocados`
                    : `${allocatedMinutes} minutos estimados no total`}
                  {editingSession && draft.allocations.length === 1
                    ? " (o tópico recebe a sessão toda)"
                    : ""}
                </p>
                {topics.length === 0 && (
                  <p className="rounded-lg border border-tertiary/30 bg-tertiary/10 p-3 font-body-sm text-body-sm text-tertiary">
                    Ainda não existem tópicos disponíveis. Cria um tópico numa frente antes de
                    agendar uma sessão.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="calendar-notes"
                  className="font-label-md text-label-md text-on-surface-variant"
                >
                  Notas <span className="font-normal text-outline">(opcional)</span>
                </label>
                <textarea
                  id="calendar-notes"
                  rows={2}
                  maxLength={2000}
                  value={draft.notes}
                  onChange={(event) =>
                    setDraft((current) =>
                      current ? { ...current, notes: event.target.value } : current,
                    )
                  }
                  className="w-full resize-y rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3.5 py-2.5 font-body-sm text-body-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
                />
              </div>

              <label className="flex items-start gap-3 rounded-lg border border-outline-variant/50 bg-surface-container-lowest p-3">
                <input
                  type="checkbox"
                  checked={draft.syncToGoogle}
                  disabled={!canSyncToGoogle}
                  onChange={(event) =>
                    setDraft((current) =>
                      current ? { ...current, syncToGoogle: event.target.checked } : current,
                    )
                  }
                  className="mt-0.5 h-4 w-4 accent-primary"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-label-md text-label-md text-on-surface">
                    <CalendarDays aria-hidden="true" size={15} />
                    Sincronizar com Google Calendar
                  </span>
                  {!canSyncToGoogle && (
                    <span className="mt-1 block font-label-sm text-label-sm text-on-surface-variant">
                      Liga a sincronização Google Calendar na tua conta para ativar esta opção.
                    </span>
                  )}
                </span>
                {canSyncToGoogle && (
                  <span className="inline-flex items-center gap-1 font-label-sm text-label-sm text-secondary">
                    <ExternalLink aria-hidden="true" size={13} />
                    Ligado
                  </span>
                )}
              </label>

              {modalError && (
                <p role="alert" className="rounded-lg border border-error/40 bg-error-container/20 p-3 font-body-sm text-body-sm text-error">
                  {modalError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/40 pt-4">
                {editingSession && editingSession.status !== "cancelled" ? (
                  <div className="flex flex-wrap items-center gap-1">
                    {editingSession.status !== "completed" && (
                      <button
                        type="button"
                        onClick={() => void handleCompleteSession()}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-label-md text-label-md text-secondary transition-colors hover:bg-secondary/10 disabled:opacity-50"
                      >
                        <Check aria-hidden="true" size={16} />
                        Marcar como concluída
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteSession()}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-label-md text-label-md text-error transition-colors hover:bg-error-container/25 disabled:opacity-50"
                    >
                      <Trash2 aria-hidden="true" size={16} />
                      Excluir
                    </button>
                  </div>
                ) : editingSession ? (
                  <button
                    type="button"
                    onClick={() => void handleDeleteSession()}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-label-md text-label-md text-error transition-colors hover:bg-error-container/25 disabled:opacity-50"
                  >
                    <Trash2 aria-hidden="true" size={16} />
                    Excluir
                  </button>
                ) : (
                  <span />
                )}
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="rounded-lg border border-outline-variant/70 px-4 py-2 font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-high disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving || topics.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-4 py-2 font-label-md text-label-md font-semibold text-on-primary-container transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? (
                      <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
                    ) : (
                      <Check aria-hidden="true" size={16} />
                    )}
                    {editingSession ? "Guardar alterações" : "Salvar sessão"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
