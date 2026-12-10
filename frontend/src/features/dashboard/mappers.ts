import type {
  ApiDashboardToday,
  ApiDifficultyTopic,
  ApiStudySession,
  ApiWeeklyProgress,
} from "@/types/api";
import type { BottleneckTopic } from "@/components/today/BottlenecksCard";
import type { StudySessionBlock } from "@/components/today/SessionBlockCard";
import type { WeeklyGoal } from "@/components/today/WeeklyGoalsCard";

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours === 0) return `${remainingMinutes}m`;
  if (remainingMinutes === 0) return `${hours}h`;
  return `${hours}h ${remainingMinutes}m`;
}

export function formatDashboardDate(date: Date, timeZone: string): string {
  const formatted = new Intl.DateTimeFormat("pt-PT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatClock(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(new Date(value));
}

function localDate(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).format(new Date(value));
}

export function mapSessions(
  sessions: ApiStudySession[],
  timeZone: string,
): StudySessionBlock[] {
  return [...sessions]
    .sort((left, right) => Date.parse(left.start_at) - Date.parse(right.start_at))
    .map((session, index) => {
    const trackNames = [...new Set(
      session.allocations
        .map((allocation) => allocation.track_name)
        .filter((name): name is string => Boolean(name)),
    )];
    const title = session.title?.trim();
    return {
      id: session.id,
      startAt: session.start_at,
      endAt: session.end_at,
      startTime: formatClock(session.start_at, timeZone),
      endTime: formatClock(session.end_at, timeZone),
      status: session.status,
      midnightCrossing:
        localDate(session.start_at, timeZone) !== localDate(session.end_at, timeZone),
      trackName: title || trackNames.join(", ") || "Sessão de estudo",
      accent: index % 2 === 0 ? "secondary" : "primary",
      syncStatus: session.google_sync_status,
      topics: session.allocations.map((allocation) => ({
        id: allocation.topic_id,
        title: allocation.topic_title || "Tópico sem título",
        durationLabel: formatMinutes(allocation.allocated_minutes),
      })),
    };
    });
}

export function mapWeeklyGoals(progress: ApiWeeklyProgress[]): WeeklyGoal[] {
  return progress.map((item, index) => {
    const remaining = Math.max(0, item.weekly_goal_minutes - item.focused_minutes);
    return {
      id: item.track_id,
      title: item.track_name,
      progressText:
        item.weekly_goal_minutes > 0
          ? `${formatMinutes(item.focused_minutes)} / ${formatMinutes(item.weekly_goal_minutes)}`
          : `${formatMinutes(item.focused_minutes)} focados`,
      percentage: Math.min(item.progress_percent, 100),
      remainingText:
        item.weekly_goal_minutes === 0
          ? "Sem meta semanal"
          : remaining > 0
            ? `Faltam ${formatMinutes(remaining)}`
            : "Meta atingida",
      accent: index % 2 === 0 ? "secondary" : "primary",
    };
  });
}

export function mapBottlenecks(items: ApiDifficultyTopic[]): BottleneckTopic[] {
  return items.map((item) => ({
    id: item.topic_id,
    title: item.title,
    contextLabel: `${item.track_name} • ${item.difficulty === "unset" ? "Sem classificação" : item.difficulty}`,
    overrunBadge: item.overflow_minutes > 0
      ? `+${formatMinutes(item.overflow_minutes)} acima`
      : item.difficulty === "hard"
        ? "Difícil"
        : "Atenção",
  }));
}

export function dashboardRangeLabel(data: ApiDashboardToday): string {
  const { timezone, start_at, end_at } = data.today_window;
  return `${formatClock(start_at, timezone)} — ${formatClock(end_at, timezone)}`;
}
