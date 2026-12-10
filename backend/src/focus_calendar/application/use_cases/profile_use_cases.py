"""Use cases for user profile settings and Google Calendar connection."""

from __future__ import annotations

from dataclasses import asdict

from focus_calendar.application.ports.repositories import (
    GoogleConnectionRepository,
    UserProfileRepository,
)
from focus_calendar.application.ports.services import (
    AuthIdentity,
    GoogleCalendarClient,
    SecretCipher,
)
from focus_calendar.domain.entities.user import GoogleCalendarConnection, UserProfile
from focus_calendar.domain.errors import NotFoundError, ValidationError


def serialize_profile_response(
    profile: UserProfile,
    connection: GoogleCalendarConnection | None,
) -> dict[str, object]:
    data = asdict(profile)
    data["created_at"] = profile.created_at.isoformat() if profile.created_at else None
    data["updated_at"] = profile.updated_at.isoformat() if profile.updated_at else None
    data["google_calendar"] = {
        "connected": connection is not None,
        "sync_enabled": connection.sync_enabled if connection else False,
        "calendar_id": connection.calendar_id if connection else None,
        "calendar_name": connection.calendar_name if connection else "Estudos",
        "last_error": connection.last_error if connection else None,
        "connected_at": connection.connected_at.isoformat() if (connection and connection.connected_at) else None,
    }
    return data


class ProfileUseCases:
    """Manage user profile preferences and Google Calendar OAuth connection."""

    def __init__(
        self,
        *,
        profiles: UserProfileRepository,
        google_connections: GoogleConnectionRepository,
        calendar_client: GoogleCalendarClient,
        cipher: SecretCipher,
        default_calendar_name: str = "Estudos",
    ) -> None:
        self._profiles = profiles
        self._google_connections = google_connections
        self._calendar_client = calendar_client
        self._cipher = cipher
        self._default_calendar_name = default_calendar_name

    def get_me(self, identity: AuthIdentity) -> dict[str, object]:
        profile = self._profiles.upsert_from_auth(
            user_id=identity.user_id,
            email=identity.email,
            full_name=identity.full_name,
        )
        connection = self._google_connections.get_by_user_id(identity.user_id)
        return serialize_profile_response(profile, connection)

    def update_settings(self, user_id: str, payload: dict[str, object]) -> dict[str, object]:
        profile = self._profiles.get_by_id(user_id)
        if profile is None:
            raise NotFoundError("User profile not found.")

        if "full_name" in payload:
            raw_name = payload["full_name"]
            profile.full_name = str(raw_name).strip() if raw_name is not None else None
        if "timezone" in payload:
            profile.timezone = str(payload["timezone"])
        if "week_starts_on" in payload:
            profile.week_starts_on = payload["week_starts_on"]  # type: ignore[assignment]
        if "pomodoro_focus_minutes" in payload:
            profile.pomodoro_focus_minutes = payload["pomodoro_focus_minutes"]  # type: ignore[assignment]
        if "pomodoro_short_break_minutes" in payload:
            profile.pomodoro_short_break_minutes = payload["pomodoro_short_break_minutes"]  # type: ignore[assignment]
        if "pomodoro_long_break_minutes" in payload:
            profile.pomodoro_long_break_minutes = payload["pomodoro_long_break_minutes"]  # type: ignore[assignment]
        if "pomodoro_cycles_before_long_break" in payload:
            profile.pomodoro_cycles_before_long_break = payload["pomodoro_cycles_before_long_break"]  # type: ignore[assignment]
        if "sound_enabled" in payload:
            profile.sound_enabled = bool(payload["sound_enabled"])
        if "onboarding_completed" in payload:
            profile.onboarding_completed = bool(payload["onboarding_completed"])

        profile.validate()
        updated = self._profiles.update(profile)
        connection = self._google_connections.get_by_user_id(user_id)
        return serialize_profile_response(updated, connection)

    def connect_google_calendar(self, identity: AuthIdentity, payload: dict[str, object]) -> dict[str, object]:
        refresh_token = str(payload.get("provider_refresh_token", "")).strip()
        if not refresh_token:
            raise ValidationError("'provider_refresh_token' is required to connect Google Calendar.")

        profile = self._profiles.upsert_from_auth(
            user_id=identity.user_id,
            email=identity.email,
            full_name=identity.full_name,
        )
        calendar_name = str(payload.get("calendar_name", "")).strip() or self._default_calendar_name

        # Verify refresh token immediately and ensure dedicated secondary calendar exists
        access_token = self._calendar_client.refresh_access_token(refresh_token)
        calendar_id = self._calendar_client.ensure_calendar(
            access_token=access_token,
            calendar_name=calendar_name,
            timezone_name=profile.timezone,
        )

        encrypted = self._cipher.encrypt(refresh_token)
        connection = self._google_connections.upsert(
            GoogleCalendarConnection(
                user_id=identity.user_id,
                encrypted_refresh_token=encrypted,
                calendar_id=calendar_id,
                calendar_name=calendar_name,
                sync_enabled=True,
                last_error=None,
            )
        )
        return serialize_profile_response(profile, connection)
