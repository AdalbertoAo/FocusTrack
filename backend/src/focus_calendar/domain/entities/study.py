"""Core study planning, scheduling, and Pomodoro domain entities."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum

from focus_calendar.domain.errors import ValidationError

HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")


class TrackType(StrEnum):
    PROJECT = "project"
    SUBJECT = "subject"


class Difficulty(StrEnum):
    UNSET = "unset"
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class TopicStatus(StrEnum):
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    DONE = "done"


class SessionStatus(StrEnum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class GoogleSyncStatus(StrEnum):
    DISABLED = "disabled"
    PENDING = "pending"
    SYNCED = "synced"
    ERROR = "error"


class PomodoroStatus(StrEnum):
    RUNNING = "running"
    PAUSED = "paused"
    COMPLETED = "completed"
    INTERRUPTED = "interrupted"
    CANCELLED = "cancelled"


def validate_non_empty_text(value: str, *, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValidationError(f"'{field_name}' cannot be empty.")
    return cleaned


def validate_optional_url(url: str | None) -> str | None:
    if url is None:
        return None
    cleaned = url.strip()
    if not cleaned:
        return None
    if not cleaned.startswith(("http://", "https://", "tg://")):
        raise ValidationError("'source_url' must start with http://, https://, or tg://.")
    return cleaned


@dataclass(slots=True)
class StudyTrack:
    """A study track: either a 42-style project or a continuous subject."""

    id: str
    user_id: str
    name: str
    track_type: TrackType
    color: str = "#3B82F6"
    weekly_goal_minutes: int = 0
    archived: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None

    def validate(self) -> None:
        self.name = validate_non_empty_text(self.name, field_name="name")
        if not HEX_COLOR_RE.match(self.color):
            raise ValidationError("'color' must be a valid 6-digit hex color (e.g. #3B82F6).")
        if self.weekly_goal_minutes < 0:
            raise ValidationError("'weekly_goal_minutes' cannot be negative.")


@dataclass(slots=True)
class Topic:
    """A concrete study topic belonging to a StudyTrack."""

    id: str
    user_id: str
    track_id: str
    title: str
    estimated_minutes: int
    source_url: str | None = None
    difficulty: Difficulty = Difficulty.UNSET
    status: TopicStatus = TopicStatus.TODO
    notes: str | None = None
    completed_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    def validate(self) -> None:
        self.title = validate_non_empty_text(self.title, field_name="title")
        self.source_url = validate_optional_url(self.source_url)
        if self.estimated_minutes <= 0:
            raise ValidationError("'estimated_minutes' must be greater than zero.")


@dataclass(slots=True)
class SessionTopicAllocation:
    """Allocated study time for one topic inside a scheduled StudySession."""

    topic_id: str
    allocated_minutes: int
    position: int = 0
    topic_title: str | None = None
    track_id: str | None = None
    track_name: str | None = None
    track_color: str | None = None
    source_url: str | None = None


@dataclass(slots=True)
class StudySession:
    """A scheduled study block supporting cross-midnight UTC intervals."""

    id: str
    user_id: str
    start_at: datetime
    end_at: datetime
    duration_minutes: int
    title: str | None = None
    notes: str | None = None
    status: SessionStatus = SessionStatus.SCHEDULED
    sync_to_google_calendar: bool = True
    google_event_id: str | None = None
    google_sync_status: GoogleSyncStatus = GoogleSyncStatus.PENDING
    google_sync_error: str | None = None
    google_synced_at: datetime | None = None
    allocations: list[SessionTopicAllocation] = field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None


@dataclass(slots=True)
class PomodoroLog:
    """A single Pomodoro focus block linked to a topic (and optionally a session)."""

    id: str
    user_id: str
    topic_id: str
    planned_focus_minutes: int
    started_at: datetime
    target_end_at: datetime
    session_id: str | None = None
    actual_focus_minutes: int = 0
    paused_at: datetime | None = None
    ended_at: datetime | None = None
    accumulated_pause_seconds: int = 0
    status: PomodoroStatus = PomodoroStatus.RUNNING
    created_at: datetime | None = None
    updated_at: datetime | None = None
