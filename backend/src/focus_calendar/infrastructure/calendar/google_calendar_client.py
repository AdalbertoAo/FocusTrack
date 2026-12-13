"""Google OAuth token refresh and Google Calendar v3 REST client."""

from __future__ import annotations

from typing import Any
from urllib.parse import quote

from focus_calendar.application.ports.services import CalendarEventPayload
from focus_calendar.domain.errors import ExternalServiceError

GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_CALENDAR_BASE = "https://www.googleapis.com/calendar/v3"
EVENT_REMINDER_MINUTES = 15


class HttpGoogleCalendarClient:
    """Thin HTTP client for one-way pushing study sessions to Google Calendar."""

    def __init__(
        self,
        *,
        client_id: str,
        client_secret: str,
        timeout_seconds: float = 10.0,
    ) -> None:
        try:
            import requests
        except ImportError as exc:  # pragma: no cover - runtime dependency check
            raise RuntimeError("The 'requests' package is required for Google Calendar sync.") from exc

        self._client_id = client_id
        self._client_secret = client_secret
        self._timeout = timeout_seconds
        self._session = requests.Session()

    def refresh_access_token(self, refresh_token: str) -> str:
        if not self._client_id or not self._client_secret:
            raise ExternalServiceError("Google OAuth client credentials are not configured on the server.")

        try:
            resp = self._session.post(
                GOOGLE_TOKEN_URL,
                data={
                    "client_id": self._client_id,
                    "client_secret": self._client_secret,
                    "refresh_token": refresh_token,
                    "grant_type": "refresh_token",
                },
                timeout=self._timeout,
            )
        except Exception as exc:
            raise ExternalServiceError(f"Failed to contact Google OAuth endpoint: {exc}") from exc

        if resp.status_code >= 400:
            raise ExternalServiceError(f"Google OAuth token refresh failed ({resp.status_code}).")

        data = resp.json()
        access_token = str(data.get("access_token", "")).strip()
        if not access_token:
            raise ExternalServiceError("Google OAuth response did not contain an access_token.")
        return access_token

    def ensure_calendar(self, *, access_token: str, calendar_name: str, timezone_name: str) -> str:
        page_token: str | None = None
        while True:
            params = {"minAccessRole": "writer"}
            if page_token:
                params["pageToken"] = page_token
            data = self._request_json(
                "GET",
                f"{GOOGLE_CALENDAR_BASE}/users/me/calendarList",
                access_token=access_token,
                params=params,
            )
            for item in data.get("items", []):
                if str(item.get("summary", "")).strip().lower() == calendar_name.strip().lower():
                    return str(item["id"])
            page_token = data.get("nextPageToken")
            if not page_token:
                break

        created = self._request_json(
            "POST",
            f"{GOOGLE_CALENDAR_BASE}/calendars",
            access_token=access_token,
            json_body={
                "summary": calendar_name,
                "description": "Sessões de estudo sincronizadas pelo FocusTrack.",
                "timeZone": timezone_name,
            },
        )
        return str(created["id"])

    def create_event(self, *, access_token: str, calendar_id: str, payload: CalendarEventPayload) -> str:
        cal_id = quote(calendar_id, safe="")
        created = self._request_json(
            "POST",
            f"{GOOGLE_CALENDAR_BASE}/calendars/{cal_id}/events",
            access_token=access_token,
            json_body=self._to_google_event_body(payload),
        )
        return str(created["id"])

    def update_event(
        self,
        *,
        access_token: str,
        calendar_id: str,
        event_id: str,
        payload: CalendarEventPayload,
    ) -> str:
        cal_id = quote(calendar_id, safe="")
        ev_id = quote(event_id, safe="")
        try:
            updated = self._request_json(
                "PATCH",
                f"{GOOGLE_CALENDAR_BASE}/calendars/{cal_id}/events/{ev_id}",
                access_token=access_token,
                json_body=self._to_google_event_body(payload),
            )
            return str(updated["id"])
        except ExternalServiceError as exc:
            # If the event was deleted manually in Google Calendar, recreate it.
            if "(404)" in exc.message or "(410)" in exc.message:
                return self.create_event(access_token=access_token, calendar_id=calendar_id, payload=payload)
            raise

    def delete_event(self, *, access_token: str, calendar_id: str, event_id: str) -> None:
        cal_id = quote(calendar_id, safe="")
        ev_id = quote(event_id, safe="")
        try:
            self._request_json(
                "DELETE",
                f"{GOOGLE_CALENDAR_BASE}/calendars/{cal_id}/events/{ev_id}",
                access_token=access_token,
                allow_empty=True,
            )
        except ExternalServiceError as exc:
            if "(404)" in exc.message or "(410)" in exc.message:
                return
            raise

    @staticmethod
    def _to_google_event_body(payload: CalendarEventPayload) -> dict[str, Any]:
        return {
            "summary": payload.summary,
            "description": payload.description,
            "start": {
                "dateTime": payload.start_at.isoformat(),
                "timeZone": payload.timezone,
            },
            "end": {
                "dateTime": payload.end_at.isoformat(),
                "timeZone": payload.timezone,
            },
            "reminders": {
                "useDefault": False,
                "overrides": [
                    {"method": "email", "minutes": EVENT_REMINDER_MINUTES},
                    {"method": "popup", "minutes": EVENT_REMINDER_MINUTES},
                ],
            },
        }

    def _request_json(
        self,
        method: str,
        url: str,
        *,
        access_token: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | None = None,
        allow_empty: bool = False,
    ) -> dict[str, Any]:
        try:
            resp = self._session.request(
                method,
                url,
                headers={"Authorization": f"Bearer {access_token}"},
                params=params,
                json=json_body,
                timeout=self._timeout,
            )
        except Exception as exc:
            raise ExternalServiceError(f"Google Calendar request failed: {exc}") from exc

        if resp.status_code >= 400:
            raise ExternalServiceError(f"Google Calendar API error ({resp.status_code}).")

        if allow_empty or resp.status_code == 204 or not resp.content:
            return {}
        return resp.json()
