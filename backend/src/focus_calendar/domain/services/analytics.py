"""Pure domain helpers for weekly boundaries, goal progress, and difficulty radar."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from focus_calendar.domain.entities.study import Difficulty, StudyTrack, TopicStatus


@dataclass(frozen=True, slots=True)
class TimeWindow:
    start_utc: datetime
    end_utc: datetime


@dataclass(frozen=True, slots=True)
class WeeklyTrackProgress:
    track_id: str
    track_name: str
    track_type: str
    color: str
    weekly_goal_minutes: int
    focused_minutes: int
    progress_percent: float
    goal_met: bool


@dataclass(frozen=True, slots=True)
class DifficultyRadarItem:
    topic_id: str
    track_id: str
    track_name: str
    track_color: str
    title: str
    source_url: str | None
    status: str
    difficulty: str
    estimated_minutes: int
    actual_focus_minutes: int
    overflow_minutes: int
    is_overflow: bool
    priority_score: int


def get_day_window_utc(reference_utc: datetime, *, tz_name: str) -> TimeWindow:
    """Return [00:00, next 00:00) in the user's timezone, converted to UTC."""
    tz = ZoneInfo(tz_name)
    local_dt = reference_utc.astimezone(tz)
    local_start = datetime.combine(local_dt.date(), time.min, tzinfo=tz)
    local_end = local_start + timedelta(days=1)
    return TimeWindow(
        start_utc=local_start.astimezone(timezone.utc),
        end_utc=local_end.astimezone(timezone.utc),
    )


def get_week_window_utc(
    reference_utc: datetime,
    *,
    tz_name: str,
    week_starts_on: int = 1,
    week_offset: int = 0,
) -> TimeWindow:
    """Return [week_start, week_end) in the user's timezone converted to UTC.

    `week_starts_on`: 0 = Sunday, 1 = Monday.
    `week_offset`: 0 = current week, -1 = previous week, etc.
    """
    tz = ZoneInfo(tz_name)
    local_date = reference_utc.astimezone(tz).date()
    # Python weekday(): Monday=0 .. Sunday=6
    python_start_weekday = 6 if week_starts_on == 0 else 0
    days_since_start = (local_date.weekday() - python_start_weekday) % 7
    week_start_date = local_date - timedelta(days=days_since_start) + timedelta(weeks=week_offset)
    local_start = datetime.combine(week_start_date, time.min, tzinfo=tz)
    local_end = local_start + timedelta(days=7)
    return TimeWindow(
        start_utc=local_start.astimezone(timezone.utc),
        end_utc=local_end.astimezone(timezone.utc),
    )


def compute_weekly_track_progress(
    tracks: list[StudyTrack],
    focused_minutes_by_track: dict[str, int],
) -> list[WeeklyTrackProgress]:
    """Build weekly goal progress entries for active tracks."""
    results: list[WeeklyTrackProgress] = []
    for track in tracks:
        if track.archived:
            continue
        focused = focused_minutes_by_track.get(track.id, 0)
        goal = track.weekly_goal_minutes
        if goal > 0:
            percent = round(min(100.0, (focused / goal) * 100.0), 1)
            goal_met = focused >= goal
        else:
            percent = 100.0 if focused > 0 else 0.0
            goal_met = False

        results.append(
            WeeklyTrackProgress(
                track_id=track.id,
                track_name=track.name,
                track_type=track.track_type.value,
                color=track.color,
                weekly_goal_minutes=goal,
                focused_minutes=focused,
                progress_percent=percent,
                goal_met=goal_met,
            )
        )
    return results


def build_difficulty_radar(topic_rows: list[dict[str, object]]) -> list[DifficultyRadarItem]:
    """Identify and rank topics needing extra attention ("Onde Apertar").

    Includes topics that are not completed (or still flagged hard) where either:
    - actual_focus_minutes > estimated_minutes (time overflow), or
    - manual difficulty is MEDIUM or HARD.
    """
    items: list[DifficultyRadarItem] = []

    for row in topic_rows:
        estimated = int(row["estimated_minutes"])
        actual = int(row["actual_focus_minutes"])
        difficulty = str(row["difficulty"])
        status = str(row["status"])
        overflow = max(0, actual - estimated)
        is_overflow = actual > estimated

        is_flagged_difficulty = difficulty in {Difficulty.HARD.value, Difficulty.MEDIUM.value}
        if not is_overflow and not is_flagged_difficulty:
            continue
        # Completed easy/medium topics without overflow don't need attention;
        # completed hard or overflow topics remain visible only while active or hard.
        if status == TopicStatus.DONE.value and difficulty != Difficulty.HARD.value:
            continue

        score = 0
        if difficulty == Difficulty.HARD.value:
            score += 100
        elif difficulty == Difficulty.MEDIUM.value:
            score += 40
        if is_overflow:
            ratio_bonus = min(100, int((overflow / max(1, estimated)) * 50))
            score += 50 + ratio_bonus
        if status != TopicStatus.DONE.value:
            score += 20

        items.append(
            DifficultyRadarItem(
                topic_id=str(row["topic_id"]),
                track_id=str(row["track_id"]),
                track_name=str(row["track_name"]),
                track_color=str(row["track_color"]),
                title=str(row["title"]),
                source_url=row.get("source_url") if isinstance(row.get("source_url"), str) else None,
                status=status,
                difficulty=difficulty,
                estimated_minutes=estimated,
                actual_focus_minutes=actual,
                overflow_minutes=overflow,
                is_overflow=is_overflow,
                priority_score=score,
            )
        )

    items.sort(key=lambda item: (-item.priority_score, -item.overflow_minutes, item.title.lower()))
    return items
