"""Use cases for Today's dashboard, weekly goals, and difficulty radar analytics."""

from __future__ import annotations

from dataclasses import asdict
from datetime import datetime, timezone

from focus_calendar.application.ports.repositories import (
    PomodoroLogRepository,
    StudySessionRepository,
    StudyTrackRepository,
    TopicRepository,
    UserProfileRepository,
)
from focus_calendar.application.use_cases.pomodoro_use_cases import serialize_pomodoro
from focus_calendar.application.use_cases.session_use_cases import serialize_session
from focus_calendar.domain.errors import NotFoundError
from focus_calendar.domain.services.analytics import (
    build_difficulty_radar,
    compute_weekly_track_progress,
    get_day_window_utc,
    get_week_window_utc,
)


class AnalyticsUseCases:
    def __init__(
        self,
        *,
        profiles: UserProfileRepository,
        tracks: StudyTrackRepository,
        topics: TopicRepository,
        sessions: StudySessionRepository,
        pomodoros: PomodoroLogRepository,
    ) -> None:
        self._profiles = profiles
        self._tracks = tracks
        self._topics = topics
        self._sessions = sessions
        self._pomodoros = pomodoros

    def get_dashboard_today(self, user_id: str) -> dict[str, object]:
        profile = self._profiles.get_by_id(user_id)
        if profile is None:
            raise NotFoundError("User profile not found.")

        now_utc = datetime.now(timezone.utc)
        day_window = get_day_window_utc(now_utc, tz_name=profile.timezone)
        week_window = get_week_window_utc(
            now_utc,
            tz_name=profile.timezone,
            week_starts_on=profile.week_starts_on,
        )

        today_sessions = self._sessions.list_in_window(
            user_id,
            start_utc=day_window.start_utc,
            end_utc=day_window.end_utc,
        )
        focused_by_session = self._pomodoros.sum_focus_minutes_by_session_topics(
            user_id,
            [s.id for s in today_sessions],
        )

        today_summary = self._pomodoros.get_period_summary(
            user_id,
            start_utc=day_window.start_utc,
            end_utc=day_window.end_utc,
        )
        tracks = self._tracks.list_by_user(user_id, include_archived=False)
        week_focus_by_track = self._pomodoros.sum_focus_minutes_by_track(
            user_id,
            start_utc=week_window.start_utc,
            end_utc=week_window.end_utc,
        )
        weekly_progress = compute_weekly_track_progress(tracks, week_focus_by_track)

        topic_rows = self._topics.list_by_user(user_id)
        radar = build_difficulty_radar(topic_rows)
        active_pomodoro = self._pomodoros.get_active(user_id)

        return {
            "today_window": {
                "start_at": day_window.start_utc.isoformat(),
                "end_at": day_window.end_utc.isoformat(),
                "timezone": profile.timezone,
            },
            "today_focused_minutes": today_summary["focused_minutes"],
            "today_completed_pomodoros": today_summary["completed_pomodoros"],
            "today_sessions": [
                serialize_session(s, focused_by_topic=focused_by_session)
                for s in today_sessions
            ],
            "weekly_progress": [asdict(item) for item in weekly_progress],
            "difficulty_radar_top": [asdict(item) for item in radar[:3]],
            "active_pomodoro": serialize_pomodoro(active_pomodoro, now=now_utc) if active_pomodoro else None,
        }

    def get_weekly_analytics(self, user_id: str, *, week_offset: int = 0) -> dict[str, object]:
        profile = self._profiles.get_by_id(user_id)
        if profile is None:
            raise NotFoundError("User profile not found.")

        now_utc = datetime.now(timezone.utc)
        week_window = get_week_window_utc(
            now_utc,
            tz_name=profile.timezone,
            week_starts_on=profile.week_starts_on,
            week_offset=week_offset,
        )

        tracks = self._tracks.list_by_user(user_id, include_archived=False)
        week_focus_by_track = self._pomodoros.sum_focus_minutes_by_track(
            user_id,
            start_utc=week_window.start_utc,
            end_utc=week_window.end_utc,
        )
        weekly_progress = compute_weekly_track_progress(tracks, week_focus_by_track)
        period_summary = self._pomodoros.get_period_summary(
            user_id,
            start_utc=week_window.start_utc,
            end_utc=week_window.end_utc,
        )
        topic_rows = self._topics.list_by_user(user_id)
        radar = build_difficulty_radar(topic_rows)

        goals_met = sum(1 for item in weekly_progress if item.weekly_goal_minutes > 0 and item.goal_met)
        goals_total = sum(1 for item in weekly_progress if item.weekly_goal_minutes > 0)

        return {
            "week_window": {
                "start_at": week_window.start_utc.isoformat(),
                "end_at": week_window.end_utc.isoformat(),
                "week_offset": week_offset,
                "timezone": profile.timezone,
            },
            "summary": {
                "total_focused_minutes": period_summary["focused_minutes"],
                "completed_pomodoros": period_summary["completed_pomodoros"],
                "goals_met": goals_met,
                "goals_total": goals_total,
            },
            "track_progress": [asdict(item) for item in weekly_progress],
            "difficulty_radar": [asdict(item) for item in radar],
        }
