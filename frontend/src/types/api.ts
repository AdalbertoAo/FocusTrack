export interface ApiProfile {
  id: string;
  email: string;
  full_name: string | null;
  timezone: string;
  week_starts_on: 0 | 1;
  pomodoro_focus_minutes: number;
  pomodoro_short_break_minutes: number;
  pomodoro_long_break_minutes: number;
  pomodoro_cycles_before_long_break: number;
  sound_enabled: boolean;
  onboarding_completed: boolean;
  google_calendar: {
    connected: boolean;
    sync_enabled: boolean;
    calendar_id: string | null;
    calendar_name: string;
    last_error: string | null;
    connected_at: string | null;
  };
}

export interface ApiTrack {
  id: string;
  name: string;
  track_type: "project" | "subject";
  color: string;
  weekly_goal_minutes: number;
  weekly_focused_minutes: number;
  archived: boolean;
}

export interface ApiTopic {
  id: string;
  track_id: string;
  track_name: string;
  title: string;
  source_url: string | null;
  estimated_minutes: number;
  actual_focus_minutes: number;
  overflow_minutes: number;
  is_overflow: boolean;
  difficulty: "unset" | "easy" | "medium" | "hard";
  status: "todo" | "in_progress" | "done";
  notes: string | null;
  completed_at: string | null;
}

export interface ApiSessionAllocation {
  topic_id: string;
  allocated_minutes: number;
  focused_minutes: number;
  position: number;
  topic_title: string | null;
  track_id: string | null;
  track_name: string | null;
  track_color: string | null;
  source_url: string | null;
}

export interface ApiStudySession {
  id: string;
  title: string | null;
  notes: string | null;
  start_at: string;
  end_at: string;
  duration_minutes: number;
  status: "scheduled" | "in_progress" | "completed" | "cancelled";
  sync_to_google_calendar: boolean;
  google_sync_status: "disabled" | "pending" | "synced" | "error";
  google_sync_error: string | null;
  google_synced_at: string | null;
  allocations: ApiSessionAllocation[];
}

export interface ApiPomodoro {
  id: string;
  session_id: string | null;
  topic_id: string;
  planned_focus_minutes: number;
  actual_focus_minutes: number;
  remaining_seconds: number;
  started_at: string;
  target_end_at: string;
  paused_at: string | null;
  ended_at: string | null;
  accumulated_pause_seconds: number;
  status: "running" | "paused" | "completed" | "interrupted" | "cancelled";
}

export interface ApiWeeklyProgress {
  track_id: string;
  track_name: string;
  track_type: "project" | "subject";
  weekly_goal_minutes: number;
  focused_minutes: number;
  progress_percent: number;
  goal_met: boolean;
}

export interface ApiAnalyticsTrackProgress {
  track_id: string;
  track_name: string;
  track_type: "project" | "subject";
  color: string;
  weekly_goal_minutes: number;
  focused_minutes: number;
  progress_percent: number;
  goal_met: boolean;
}

export interface ApiDifficultyRadarItem {
  topic_id: string;
  track_id: string;
  track_name: string;
  track_color: string;
  title: string;
  source_url: string | null;
  status: "todo" | "in_progress" | "done";
  difficulty: "unset" | "easy" | "medium" | "hard";
  estimated_minutes: number;
  actual_focus_minutes: number;
  overflow_minutes: number;
  is_overflow: boolean;
  priority_score: number;
}

export interface ApiWeeklyAnalytics {
  week_window: {
    start_at: string;
    end_at: string;
    week_offset: number;
    timezone: string;
  };
  summary: {
    total_focused_minutes: number;
    completed_pomodoros: number;
    goals_met: number;
    goals_total: number;
  };
  track_progress: ApiAnalyticsTrackProgress[];
  difficulty_radar: ApiDifficultyRadarItem[];
}

export interface ApiDifficultyTopic {
  topic_id: string;
  track_name: string;
  title: string;
  difficulty: "unset" | "easy" | "medium" | "hard";
  overflow_minutes: number;
  is_overflow: boolean;
}

export interface ApiDashboardToday {
  today_window: {
    start_at: string;
    end_at: string;
    timezone: string;
  };
  today_focused_minutes: number;
  today_completed_pomodoros: number;
  today_sessions: ApiStudySession[];
  weekly_progress: ApiWeeklyProgress[];
  difficulty_radar_top: ApiDifficultyTopic[];
  active_pomodoro: ApiPomodoro | null;
}
