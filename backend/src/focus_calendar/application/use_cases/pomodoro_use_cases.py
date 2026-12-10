"""Use cases for Pomodoro execution (scheduled sessions and quick focus)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from focus_calendar.application.ports.repositories import (
    PomodoroLogRepository,
    StudySessionRepository,
    TopicRepository,
    UserProfileRepository,
)
from focus_calendar.domain.entities.study import (
    Difficulty,
    PomodoroLog,
    SessionStatus,
    TopicStatus,
)
from focus_calendar.domain.errors import ConflictError, NotFoundError, ValidationError
from focus_calendar.domain.services.pomodoro_timer import (
    build_new_pomodoro_log,
    cancel_pomodoro,
    compute_remaining_seconds,
    finish_pomodoro,
    pause_pomodoro,
    resume_pomodoro,
)


def serialize_pomodoro(log: PomodoroLog, *, now: datetime | None = None) -> dict[str, object]:
    return {
        "id": log.id,
        "session_id": log.session_id,
        "topic_id": log.topic_id,
        "planned_focus_minutes": log.planned_focus_minutes,
        "actual_focus_minutes": log.actual_focus_minutes,
        "remaining_seconds": compute_remaining_seconds(log, now=now),
        "started_at": log.started_at.isoformat(),
        "target_end_at": log.target_end_at.isoformat(),
        "paused_at": log.paused_at.isoformat() if log.paused_at else None,
        "ended_at": log.ended_at.isoformat() if log.ended_at else None,
        "accumulated_pause_seconds": log.accumulated_pause_seconds,
        "status": log.status.value,
    }


class PomodoroUseCases:
    def __init__(
        self,
        *,
        pomodoros: PomodoroLogRepository,
        topics: TopicRepository,
        sessions: StudySessionRepository,
        profiles: UserProfileRepository,
    ) -> None:
        self._pomodoros = pomodoros
        self._topics = topics
        self._sessions = sessions
        self._profiles = profiles

    def get_active(self, user_id: str) -> dict[str, object] | None:
        active = self._pomodoros.get_active(user_id)
        if active is None:
            return None
        return serialize_pomodoro(active)

    def start(self, user_id: str, payload: dict[str, object]) -> dict[str, object]:
        if self._pomodoros.get_active(user_id) is not None:
            raise ConflictError("An active Pomodoro is already running or paused.")

        topic_id = str(payload.get("topic_id", "")).strip()
        topic = self._topics.get_by_id(user_id, topic_id) if topic_id else None
        if topic is None:
            raise NotFoundError("Topic not found.")

        session_id_raw = payload.get("session_id")
        session_id = str(session_id_raw).strip() if session_id_raw else None
        if session_id is not None:
            session = self._sessions.get_by_id(user_id, session_id)
            if session is None:
                raise NotFoundError("Study session not found.")
            if not any(alloc.topic_id == topic_id for alloc in session.allocations):
                raise ValidationError("Selected topic does not belong to this study session.")
            if session.status == SessionStatus.SCHEDULED:
                session.status = SessionStatus.IN_PROGRESS
                self._sessions.update(session)

        planned_raw = payload.get("planned_focus_minutes")
        if planned_raw is None:
            profile = self._profiles.get_by_id(user_id)
            planned_minutes = profile.pomodoro_focus_minutes if profile else 25
        else:
            if not isinstance(planned_raw, int) or isinstance(planned_raw, bool):
                raise ValidationError("'planned_focus_minutes' must be an integer.")
            planned_minutes = planned_raw

        log = build_new_pomodoro_log(
            log_id=str(uuid.uuid4()),
            user_id=user_id,
            topic_id=topic_id,
            planned_focus_minutes=planned_minutes,
            session_id=session_id,
        )
        created = self._pomodoros.create(log)

        if topic.status == TopicStatus.TODO:
            topic.status = TopicStatus.IN_PROGRESS
            self._topics.update(topic)

        return serialize_pomodoro(created)

    def pause(self, user_id: str, log_id: str) -> dict[str, object]:
        log = self._require_log(user_id, log_id)
        pause_pomodoro(log)
        updated = self._pomodoros.update(log)
        return serialize_pomodoro(updated)

    def resume(self, user_id: str, log_id: str) -> dict[str, object]:
        log = self._require_log(user_id, log_id)
        resume_pomodoro(log)
        updated = self._pomodoros.update(log)
        return serialize_pomodoro(updated)

    def finish(self, user_id: str, log_id: str, payload: dict[str, object]) -> dict[str, object]:
        log = self._require_log(user_id, log_id)
        completed = bool(payload.get("completed", True))
        finish_pomodoro(log, completed=completed)
        updated_log = self._pomodoros.update(log)

        # Optional wrap-up evaluation (WrapUpFocusModal)
        topic_difficulty = payload.get("topic_difficulty")
        mark_topic_done = bool(payload.get("mark_topic_done", False))
        if topic_difficulty is not None or mark_topic_done:
            topic = self._topics.get_by_id(user_id, updated_log.topic_id)
            if topic is not None:
                if topic_difficulty is not None:
                    try:
                        topic.difficulty = Difficulty(str(topic_difficulty))
                    except ValueError as exc:
                        raise ValidationError("'topic_difficulty' must be unset, easy, medium, or hard.") from exc
                if mark_topic_done:
                    topic.status = TopicStatus.DONE
                    topic.completed_at = datetime.now(timezone.utc)
                self._topics.update(topic)

        return serialize_pomodoro(updated_log)

    def cancel(self, user_id: str, log_id: str) -> dict[str, object]:
        log = self._require_log(user_id, log_id)
        cancel_pomodoro(log)
        updated = self._pomodoros.update(log)
        return serialize_pomodoro(updated)

    def _require_log(self, user_id: str, log_id: str) -> PomodoroLog:
        log = self._pomodoros.get_by_id(user_id, log_id)
        if log is None:
            raise NotFoundError("Pomodoro log not found.")
        return log
