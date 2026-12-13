"""Use cases for scheduling study sessions and pushing to Google Calendar."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from focus_calendar.application.ports.repositories import (
    GoogleConnectionRepository,
    PomodoroLogRepository,
    StudySessionRepository,
    TopicRepository,
    UserProfileRepository,
)
from focus_calendar.application.ports.services import (
    CalendarEventPayload,
    GoogleCalendarClient,
    SecretCipher,
)
from focus_calendar.domain.entities.study import (
    GoogleSyncStatus,
    SessionStatus,
    StudySession,
)
from focus_calendar.domain.errors import ExternalServiceError, NotFoundError, ValidationError
from focus_calendar.domain.services.session_planner import (
    build_validated_allocations,
    compute_session_duration_minutes,
    normalize_utc_datetime,
)

MIN_SESSION_GAP = timedelta(minutes=15)


def parse_iso_datetime(value: object, *, field_name: str) -> datetime:
    if not isinstance(value, str) or not value.strip():
        raise ValidationError(f"'{field_name}' must be an ISO-8601 datetime string.")
    raw = value.strip()
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(raw)
    except ValueError as exc:
        raise ValidationError(f"'{field_name}' is not a valid ISO-8601 datetime.") from exc
    return normalize_utc_datetime(parsed)


def serialize_session(
    session: StudySession,
    *,
    focused_by_topic: dict[tuple[str, str], int] | None = None,
) -> dict[str, object]:
    focused_map = focused_by_topic or {}
    return {
        "id": session.id,
        "title": session.title,
        "notes": session.notes,
        "start_at": session.start_at.isoformat(),
        "end_at": session.end_at.isoformat(),
        "duration_minutes": session.duration_minutes,
        "status": session.status.value,
        "sync_to_google_calendar": session.sync_to_google_calendar,
        "google_event_id": session.google_event_id,
        "google_sync_status": session.google_sync_status.value,
        "google_sync_error": session.google_sync_error,
        "google_synced_at": session.google_synced_at.isoformat() if session.google_synced_at else None,
        "allocations": [
            {
                "topic_id": alloc.topic_id,
                "allocated_minutes": alloc.allocated_minutes,
                "position": alloc.position,
                "topic_title": alloc.topic_title,
                "track_id": alloc.track_id,
                "track_name": alloc.track_name,
                "track_color": alloc.track_color,
                "source_url": alloc.source_url,
                "focused_minutes": focused_map.get((session.id, alloc.topic_id), 0),
            }
            for alloc in session.allocations
        ],
        "created_at": session.created_at.isoformat() if session.created_at else None,
        "updated_at": session.updated_at.isoformat() if session.updated_at else None,
    }


def _build_calendar_payload(session: StudySession, *, timezone_name: str) -> CalendarEventPayload:
    topic_names = [a.topic_title or "Tópico" for a in session.allocations]
    summary = session.title.strip() if session.title and session.title.strip() else f"Estudo: {', '.join(topic_names)}"

    lines: list[str] = ["Sessão agendada no FocusTrack", ""]
    lines.append("Tópicos:")
    for alloc in session.allocations:
        track_label = f"[{alloc.track_name}] " if alloc.track_name else ""
        title_label = alloc.topic_title or alloc.topic_id
        line = f"- {track_label}{title_label} ({alloc.allocated_minutes} min)"
        if alloc.source_url:
            line += f" -> {alloc.source_url}"
        lines.append(line)

    if session.notes and session.notes.strip():
        lines.extend(["", f"Notas: {session.notes.strip()}"])

    return CalendarEventPayload(
        summary=summary,
        description="\n".join(lines),
        start_at=session.start_at,
        end_at=session.end_at,
        timezone=timezone_name,
    )


class SessionUseCases:
    def __init__(
        self,
        *,
        sessions: StudySessionRepository,
        topics: TopicRepository,
        pomodoros: PomodoroLogRepository,
        profiles: UserProfileRepository,
        google_connections: GoogleConnectionRepository,
        calendar_client: GoogleCalendarClient,
        cipher: SecretCipher,
    ) -> None:
        self._sessions = sessions
        self._topics = topics
        self._pomodoros = pomodoros
        self._profiles = profiles
        self._google_connections = google_connections
        self._calendar_client = calendar_client
        self._cipher = cipher

    def list_sessions(
        self,
        user_id: str,
        *,
        start_iso: str,
        end_iso: str,
    ) -> list[dict[str, object]]:
        start_utc = parse_iso_datetime(start_iso, field_name="from")
        end_utc = parse_iso_datetime(end_iso, field_name="to")
        if end_utc <= start_utc:
            raise ValidationError("'to' must be after 'from'.")

        items = self._sessions.list_in_window(user_id, start_utc=start_utc, end_utc=end_utc)
        focused = self._pomodoros.sum_focus_minutes_by_session_topics(user_id, [s.id for s in items])
        return [serialize_session(s, focused_by_topic=focused) for s in items]

    def get_session(self, user_id: str, session_id: str) -> dict[str, object]:
        session = self._sessions.get_by_id(user_id, session_id)
        if session is None:
            raise NotFoundError("Study session not found.")
        focused = self._pomodoros.sum_focus_minutes_by_session_topics(user_id, [session.id])
        return serialize_session(session, focused_by_topic=focused)

    def create_session(self, user_id: str, payload: dict[str, object]) -> dict[str, object]:
        start_at = parse_iso_datetime(payload.get("start_at"), field_name="start_at")
        end_at = parse_iso_datetime(payload.get("end_at"), field_name="end_at")
        duration_minutes = compute_session_duration_minutes(start_at, end_at)
        self._validate_schedule(user_id, start_at, end_at)

        raw_allocs = payload.get("allocations")
        if not isinstance(raw_allocs, list):
            raise ValidationError("'allocations' must be a non-empty list.")

        allocations = build_validated_allocations(
            duration_minutes=duration_minutes,
            raw_allocations=raw_allocs,
        )
        self._ensure_topics_exist(user_id, [a.topic_id for a in allocations])

        sync_enabled = bool(payload.get("sync_to_google_calendar", True))
        session = StudySession(
            id=str(uuid.uuid4()),
            user_id=user_id,
            title=str(payload["title"]).strip() if payload.get("title") is not None else None,
            notes=str(payload["notes"]).strip() if payload.get("notes") is not None else None,
            start_at=start_at,
            end_at=end_at,
            duration_minutes=duration_minutes,
            status=SessionStatus.SCHEDULED,
            sync_to_google_calendar=sync_enabled,
            google_sync_status=GoogleSyncStatus.PENDING if sync_enabled else GoogleSyncStatus.DISABLED,
            allocations=allocations,
        )
        created = self._sessions.create(session)
        self._sync_session_best_effort(user_id, created)
        refreshed = self._sessions.get_by_id(user_id, created.id) or created
        return serialize_session(refreshed)

    def update_session(self, user_id: str, session_id: str, payload: dict[str, object]) -> dict[str, object]:
        existing = self._sessions.get_by_id(user_id, session_id)
        if existing is None:
            raise NotFoundError("Study session not found.")

        start_at = (
            parse_iso_datetime(payload["start_at"], field_name="start_at")
            if "start_at" in payload
            else existing.start_at
        )
        end_at = (
            parse_iso_datetime(payload["end_at"], field_name="end_at")
            if "end_at" in payload
            else existing.end_at
        )
        duration_minutes = compute_session_duration_minutes(start_at, end_at)
        next_status = existing.status
        if "status" in payload:
            try:
                next_status = SessionStatus(str(payload["status"]))
            except ValueError as exc:
                raise ValidationError("'status' must be scheduled, in_progress, completed, or cancelled.") from exc

        schedule_changed = start_at != existing.start_at or end_at != existing.end_at
        reactivating_session = (
            existing.status == SessionStatus.CANCELLED and next_status != SessionStatus.CANCELLED
        )
        scheduling_status_changed = (
            next_status in {SessionStatus.SCHEDULED, SessionStatus.IN_PROGRESS}
            and next_status != existing.status
        )
        if (
            next_status != SessionStatus.CANCELLED
            and (schedule_changed or reactivating_session or scheduling_status_changed)
        ):
            self._validate_schedule(
                user_id,
                start_at,
                end_at,
                exclude_session_id=existing.id,
            )

        if "allocations" in payload:
            raw_allocs = payload["allocations"]
            if not isinstance(raw_allocs, list):
                raise ValidationError("'allocations' must be a list.")
            allocations = build_validated_allocations(
                duration_minutes=duration_minutes,
                raw_allocations=raw_allocs,
            )
            self._ensure_topics_exist(user_id, [a.topic_id for a in allocations])
        else:
            existing_raw = [
                {"topic_id": a.topic_id, "allocated_minutes": a.allocated_minutes}
                for a in existing.allocations
            ]
            allocations = build_validated_allocations(
                duration_minutes=duration_minutes,
                raw_allocations=existing_raw,
            )

        if "title" in payload:
            existing.title = str(payload["title"]).strip() if payload["title"] is not None else None
        if "notes" in payload:
            existing.notes = str(payload["notes"]).strip() if payload["notes"] is not None else None
        existing.status = next_status
        if "sync_to_google_calendar" in payload:
            existing.sync_to_google_calendar = bool(payload["sync_to_google_calendar"])

        existing.start_at = start_at
        existing.end_at = end_at
        existing.duration_minutes = duration_minutes
        existing.allocations = allocations
        existing.google_sync_status = (
            GoogleSyncStatus.PENDING if existing.sync_to_google_calendar else GoogleSyncStatus.DISABLED
        )

        updated = self._sessions.update(existing)
        self._sync_session_best_effort(user_id, updated)
        refreshed = self._sessions.get_by_id(user_id, updated.id) or updated
        focused = self._pomodoros.sum_focus_minutes_by_session_topics(user_id, [refreshed.id])
        return serialize_session(refreshed, focused_by_topic=focused)

    def delete_session(self, user_id: str, session_id: str) -> None:
        existing = self._sessions.get_by_id(user_id, session_id)
        if existing is None:
            raise NotFoundError("Study session not found.")

        if existing.google_event_id:
            self._delete_remote_event_best_effort(user_id, existing.google_event_id)

        self._sessions.delete(user_id, session_id)

    def resync_pending_sessions(self, user_id: str) -> dict[str, int]:
        pending = self._sessions.list_pending_google_sync(user_id)
        synced = 0
        failed = 0
        for session in pending:
            ok = self._sync_session_best_effort(user_id, session)
            if ok:
                synced += 1
            else:
                failed += 1
        return {"processed": len(pending), "synced": synced, "failed": failed}

    def _ensure_topics_exist(self, user_id: str, topic_ids: list[str]) -> None:
        found = self._topics.get_many_by_ids(user_id, topic_ids)
        if len(found) != len(set(topic_ids)):
            raise NotFoundError("One or more selected topics do not exist.")

    def _validate_schedule(
        self,
        user_id: str,
        start_at: datetime,
        end_at: datetime,
        *,
        exclude_session_id: str | None = None,
    ) -> None:
        if start_at <= datetime.now(timezone.utc):
            raise ValidationError("A sessão tem de começar num horário futuro.")

        nearby_sessions = self._sessions.list_in_window(
            user_id,
            start_utc=start_at - MIN_SESSION_GAP,
            end_utc=end_at + MIN_SESSION_GAP,
        )
        for existing in nearby_sessions:
            if existing.id == exclude_session_id or existing.status == SessionStatus.CANCELLED:
                continue
            raise ValidationError("Deve existir um intervalo mínimo de 15 minutos entre sessões.")

    def _get_google_access_context(self, user_id: str) -> tuple[str, str, str] | None:
        conn = self._google_connections.get_by_user_id(user_id)
        if conn is None or not conn.sync_enabled:
            return None
        profile = self._profiles.get_by_id(user_id)
        tz_name = profile.timezone if profile else "Africa/Luanda"
        refresh_token = self._cipher.decrypt(conn.encrypted_refresh_token)
        access_token = self._calendar_client.refresh_access_token(refresh_token)
        calendar_id = conn.calendar_id
        if not calendar_id:
            calendar_id = self._calendar_client.ensure_calendar(
                access_token=access_token,
                calendar_name=conn.calendar_name,
                timezone_name=tz_name,
            )
            self._google_connections.update_sync_state(
                user_id=user_id,
                calendar_id=calendar_id,
                last_error=None,
            )
        return access_token, calendar_id, tz_name

    def _sync_session_best_effort(self, user_id: str, session: StudySession) -> bool:
        if not session.sync_to_google_calendar or session.status == SessionStatus.CANCELLED:
            if session.google_event_id:
                self._delete_remote_event_best_effort(user_id, session.google_event_id)
            self._sessions.update_google_sync(
                user_id=user_id,
                session_id=session.id,
                google_event_id=None,
                sync_status=GoogleSyncStatus.DISABLED.value,
                sync_error=None,
                synced_at=None,
            )
            return True

        try:
            ctx = self._get_google_access_context(user_id)
            if ctx is None:
                self._sessions.update_google_sync(
                    user_id=user_id,
                    session_id=session.id,
                    google_event_id=session.google_event_id,
                    sync_status=GoogleSyncStatus.PENDING.value,
                    sync_error="Google Calendar not connected.",
                    synced_at=None,
                )
                return False

            access_token, calendar_id, tz_name = ctx
            event_payload = _build_calendar_payload(session, timezone_name=tz_name)
            if session.google_event_id:
                event_id = self._calendar_client.update_event(
                    access_token=access_token,
                    calendar_id=calendar_id,
                    event_id=session.google_event_id,
                    payload=event_payload,
                )
            else:
                event_id = self._calendar_client.create_event(
                    access_token=access_token,
                    calendar_id=calendar_id,
                    payload=event_payload,
                )

            now_utc = datetime.now(timezone.utc)
            self._sessions.update_google_sync(
                user_id=user_id,
                session_id=session.id,
                google_event_id=event_id,
                sync_status=GoogleSyncStatus.SYNCED.value,
                sync_error=None,
                synced_at=now_utc,
            )
            self._google_connections.update_sync_state(
                user_id=user_id,
                calendar_id=calendar_id,
                last_error=None,
            )
            return True
        except ExternalServiceError as exc:
            self._sessions.update_google_sync(
                user_id=user_id,
                session_id=session.id,
                google_event_id=session.google_event_id,
                sync_status=GoogleSyncStatus.ERROR.value,
                sync_error=exc.message,
                synced_at=None,
            )
            self._google_connections.update_sync_state(
                user_id=user_id,
                calendar_id=None,
                last_error=exc.message,
            )
            return False

    def _delete_remote_event_best_effort(self, user_id: str, google_event_id: str) -> None:
        try:
            ctx = self._get_google_access_context(user_id)
            if ctx is None:
                return
            access_token, calendar_id, _ = ctx
            self._calendar_client.delete_event(
                access_token=access_token,
                calendar_id=calendar_id,
                event_id=google_event_id,
            )
        except ExternalServiceError:
            # Never block local session deletion if Google Calendar is temporarily unreachable.
            pass
