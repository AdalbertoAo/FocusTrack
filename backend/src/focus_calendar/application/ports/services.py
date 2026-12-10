"""External service port interfaces (Auth, Encryption, Google Calendar)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol


@dataclass(frozen=True, slots=True)
class AuthIdentity:
    """Verified user identity extracted from a Supabase Auth JWT."""

    user_id: str
    email: str
    full_name: str | None = None


@dataclass(frozen=True, slots=True)
class CalendarEventPayload:
    """Normalized event data sent to Google Calendar API."""

    summary: str
    description: str
    start_at: datetime
    end_at: datetime
    timezone: str


class TokenVerifier(Protocol):
    def verify(self, token: str) -> AuthIdentity: ...


class SecretCipher(Protocol):
    def encrypt(self, plaintext: str) -> str: ...
    def decrypt(self, ciphertext: str) -> str: ...


class GoogleCalendarClient(Protocol):
    def refresh_access_token(self, refresh_token: str) -> str: ...
    def ensure_calendar(self, *, access_token: str, calendar_name: str, timezone_name: str) -> str: ...
    def create_event(self, *, access_token: str, calendar_id: str, payload: CalendarEventPayload) -> str: ...
    def update_event(
        self,
        *,
        access_token: str,
        calendar_id: str,
        event_id: str,
        payload: CalendarEventPayload,
    ) -> str: ...
    def delete_event(self, *, access_token: str, calendar_id: str, event_id: str) -> None: ...
