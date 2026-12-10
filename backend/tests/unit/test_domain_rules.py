"""Unit tests for pure domain services (session allocation, Pomodoro timer, analytics)."""

from __future__ import annotations

import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))

from focus_calendar.domain.entities.study import StudyTrack, TrackType
from focus_calendar.domain.errors import ConflictError, ValidationError
from focus_calendar.domain.services.analytics import (
    build_difficulty_radar,
    compute_weekly_track_progress,
    get_day_window_utc,
    get_week_window_utc,
)
from focus_calendar.domain.services.pomodoro_timer import (
    build_new_pomodoro_log,
    compute_remaining_seconds,
    finish_pomodoro,
    pause_pomodoro,
    resume_pomodoro,
)
from focus_calendar.domain.services.session_planner import (
    build_validated_allocations,
    compute_session_duration_minutes,
)


class SessionPlannerTests(unittest.TestCase):
    def test_cross_midnight_duration_computes_exact_minutes(self) -> None:
        # 23:30 UTC+1 to 02:00 UTC+1 next day = 150 minutes
        start = datetime.fromisoformat("2026-12-09T23:30:00+01:00")
        end = datetime.fromisoformat("2026-12-10T02:00:00+01:00")
        self.assertEqual(compute_session_duration_minutes(start, end), 150)

    def test_single_topic_receives_full_session_duration(self) -> None:
        allocs = build_validated_allocations(
            duration_minutes=120,
            raw_allocations=[{"topic_id": "t1"}],
        )
        self.assertEqual(len(allocs), 1)
        self.assertEqual(allocs[0].topic_id, "t1")
        self.assertEqual(allocs[0].allocated_minutes, 120)

    def test_multi_topic_requires_exact_sum(self) -> None:
        with self.assertRaises(ValidationError):
            build_validated_allocations(
                duration_minutes=120,
                raw_allocations=[
                    {"topic_id": "t1", "allocated_minutes": 60},
                    {"topic_id": "t2", "allocated_minutes": 30},
                ],
            )

        allocs = build_validated_allocations(
            duration_minutes=120,
            raw_allocations=[
                {"topic_id": "t1", "allocated_minutes": 75},
                {"topic_id": "t2", "allocated_minutes": 45},
            ],
        )
        self.assertEqual(sum(a.allocated_minutes for a in allocs), 120)

    def test_duplicate_topics_rejected(self) -> None:
        with self.assertRaises(ValidationError):
            build_validated_allocations(
                duration_minutes=60,
                raw_allocations=[
                    {"topic_id": "t1", "allocated_minutes": 30},
                    {"topic_id": "t1", "allocated_minutes": 30},
                ],
            )


class PomodoroTimerTests(unittest.TestCase):
    def test_pause_resume_and_interrupted_finish_exclude_paused_time(self) -> None:
        t0 = datetime(2026, 12, 9, 22, 0, 0, tzinfo=timezone.utc)
        log = build_new_pomodoro_log(
            log_id="p1",
            user_id="u1",
            topic_id="t1",
            planned_focus_minutes=25,
            now=t0,
        )

        # Focused 10 minutes, then paused
        t_pause = t0 + timedelta(minutes=10)
        self.assertEqual(compute_remaining_seconds(log, now=t_pause), 15 * 60)
        pause_pomodoro(log, now=t_pause)

        with self.assertRaises(ConflictError):
            pause_pomodoro(log, now=t_pause)

        # Paused for 5 minutes, then resumed
        t_resume = t_pause + timedelta(minutes=5)
        resume_pomodoro(log, now=t_resume)
        self.assertEqual(compute_remaining_seconds(log, now=t_resume), 15 * 60)

        # Focused 6 more minutes (total 16m active), then stopped early
        t_stop = t_resume + timedelta(minutes=6)
        finish_pomodoro(log, completed=False, now=t_stop)
        self.assertEqual(log.actual_focus_minutes, 16)
        self.assertEqual(compute_remaining_seconds(log, now=t_stop), 0)


class AnalyticsTests(unittest.TestCase):
    def test_day_and_week_windows_respect_luanda_timezone(self) -> None:
        # 2026-12-09T23:30:00Z is already 2026-12-10 00:30 in Africa/Luanda (UTC+1)
        ref = datetime(2026, 12, 9, 23, 30, 0, tzinfo=timezone.utc)
        day_win = get_day_window_utc(ref, tz_name="Africa/Luanda")
        self.assertEqual(day_win.start_utc, datetime(2026, 12, 9, 23, 0, 0, tzinfo=timezone.utc))
        self.assertEqual(day_win.end_utc, datetime(2026, 12, 10, 23, 0, 0, tzinfo=timezone.utc))

        # 2026-12-10 is Thursday -> Monday start of week is 2026-12-07 00:00 UTC+1 = 2026-12-06 23:00Z
        week_win = get_week_window_utc(ref, tz_name="Africa/Luanda", week_starts_on=1)
        self.assertEqual(week_win.start_utc, datetime(2026, 12, 6, 23, 0, 0, tzinfo=timezone.utc))

    def test_weekly_progress_and_difficulty_radar_ranking(self) -> None:
        tracks = [
            StudyTrack(id="tr1", user_id="u1", name="42: Minishell", track_type=TrackType.PROJECT, weekly_goal_minutes=600),
            StudyTrack(id="tr2", user_id="u1", name="Japonês", track_type=TrackType.SUBJECT, weekly_goal_minutes=300),
        ]
        progress = compute_weekly_track_progress(tracks, {"tr1": 450, "tr2": 320})
        self.assertEqual(progress[0].progress_percent, 75.0)
        self.assertFalse(progress[0].goal_met)
        self.assertEqual(progress[1].progress_percent, 100.0)
        self.assertTrue(progress[1].goal_met)

        radar = build_difficulty_radar(
            [
                {
                    "topic_id": "t_easy",
                    "track_id": "tr2",
                    "track_name": "Japonês",
                    "track_color": "#10B981",
                    "title": "Hiragana",
                    "estimated_minutes": 60,
                    "actual_focus_minutes": 45,
                    "difficulty": "easy",
                    "status": "in_progress",
                },
                {
                    "topic_id": "t_overflow",
                    "track_id": "tr1",
                    "track_name": "42: Minishell",
                    "track_color": "#3B82F6",
                    "title": "Pipes e Redirecionamentos",
                    "estimated_minutes": 60,
                    "actual_focus_minutes": 135,
                    "difficulty": "hard",
                    "status": "in_progress",
                },
                {
                    "topic_id": "t_medium",
                    "track_id": "tr2",
                    "track_name": "Japonês",
                    "track_color": "#10B981",
                    "title": "Partículas は vs が",
                    "estimated_minutes": 50,
                    "actual_focus_minutes": 50,
                    "difficulty": "medium",
                    "status": "todo",
                },
            ]
        )
        self.assertEqual([item.topic_id for item in radar], ["t_overflow", "t_medium"])
        self.assertEqual(radar[0].overflow_minutes, 75)
        self.assertTrue(radar[0].is_overflow)


if __name__ == "__main__":
    unittest.main()
