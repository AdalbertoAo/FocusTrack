"""User profile and Google Calendar connection domain entities."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from focus_calendar.domain.errors import ValidationError


def validate_timezone_name(tz_name: str) -> str:
    """Validate an IANA timezone string using Python's stdlib zoneinfo."""
    cleaned = tz_name.strip()
    if not cleaned:
        raise ValidationError("Timezone cannot be empty.")
    try:
        ZoneInfo(cleaned)
    except ZoneInfoNotFoundError as exc:
        raise ValidationError(f"Invalid timezone: '{cleaned}'.") from exc
    return cleaned


def validate_int_range(value: int, *, name: str, min_value: int, max_value: int) -> int:
    """Ensure an integer falls within an inclusive bound."""
    if not isinstance(value, int) or isinstance(value, bool):
        raise ValidationError(f"'{name}' must be an integer.")
    if value < min_value or value > max_value:
        raise ValidationError(f"'{name}' must be between {min_value} and {max_value}.")
    return value


@dataclass(slots=True)
class UserProfile:
    """Application settings and preferences for an authenticated user."""

    id: str
    email: str
    full_name: str | None = None
    timezone: str = "Africa/Luanda"
    week_starts_on: int = 1
    pomodoro_focus_minutes: int = 25
    pomodoro_short_break_minutes: int = 5
    pomodoro_long_break_minutes: int = 15
    pomodoro_cycles_before_long_break: int = 4
    sound_enabled: bool = True
    onboarding_completed: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None

    def validate(self) -> None:
        self.timezone = validate_timezone_name(self.timezone)
        if self.week_starts_on not in (0, 1):
            raise ValidationError("'week_starts_on' must be 0 (Sunday) or 1 (Monday).")
        self.pomodoro_focus_minutes = validate_int_range(
            self.pomodoro_focus_minutes, name="pomodoro_focus_minutes", min_value=1, max_value=180
        )
        self.pomodoro_short_break_minutes = validate_int_range(
            self.pomodoro_short_break_minutes, name="pomodoro_short_break_minutes", min_value=1, max_value=60
        )
        self.pomodoro_long_break_minutes = validate_int_range(
            self.pomodoro_long_break_minutes, name="pomodoro_long_break_minutes", min_value=1, max_value=90
        )
        self.pomodoro_cycles_before_long_break = validate_int_range(
            self.pomodoro_cycles_before_long_break,
            name="pomodoro_cycles_before_long_break",
            min_value=1,
            max_value=12,
        )


@dataclass(slots=True)
class GoogleCalendarConnection:
    """Stored Google Calendar sync metadata and encrypted OAuth refresh token."""

    user_id: str
    encrypted_refresh_token: str
    calendar_id: str | None
    calendar_name: str = "Estudos"
    sync_enabled: bool = True
    last_error: str | None = None
    connected_at: datetime | None = None
    updated_at: datetime | None = None
