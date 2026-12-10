"""Pure domain state machine and clock math for Pomodoro focus blocks."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from focus_calendar.domain.entities.study import PomodoroLog, PomodoroStatus
from focus_calendar.domain.errors import ConflictError, ValidationError


def _utc_now(now: datetime | None = None) -> datetime:
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None:
        return current.replace(tzinfo=timezone.utc)
    return current.astimezone(timezone.utc)


def compute_remaining_seconds(log: PomodoroLog, *, now: datetime | None = None) -> int:
    """Compute remaining focus seconds safely across pauses and browser refreshes."""
    if log.status in {PomodoroStatus.COMPLETED, PomodoroStatus.INTERRUPTED, PomodoroStatus.CANCELLED}:
        return 0

    reference = log.paused_at if (log.status == PomodoroStatus.PAUSED and log.paused_at is not None) else _utc_now(now)
    remaining = int((log.target_end_at - reference).total_seconds())
    return max(0, remaining)


def compute_elapsed_focus_seconds(log: PomodoroLog, *, now: datetime | None = None) -> int:
    """Return total active focus seconds excluding paused time."""
    reference = log.paused_at if (log.status == PomodoroStatus.PAUSED and log.paused_at is not None) else _utc_now(now)
    total_wall_seconds = int((reference - log.started_at).total_seconds())
    active_seconds = max(0, total_wall_seconds - log.accumulated_pause_seconds)
    max_planned_seconds = log.planned_focus_minutes * 60
    return min(active_seconds, max_planned_seconds)


def pause_pomodoro(log: PomodoroLog, *, now: datetime | None = None) -> PomodoroLog:
    if log.status != PomodoroStatus.RUNNING:
        raise ConflictError("Only a running Pomodoro can be paused.")
    current = _utc_now(now)
    log.status = PomodoroStatus.PAUSED
    log.paused_at = current
    return log


def resume_pomodoro(log: PomodoroLog, *, now: datetime | None = None) -> PomodoroLog:
    if log.status != PomodoroStatus.PAUSED or log.paused_at is None:
        raise ConflictError("Only a paused Pomodoro can be resumed.")
    current = _utc_now(now)
    paused_delta = max(0, int((current - log.paused_at).total_seconds()))
    log.accumulated_pause_seconds += paused_delta
    log.target_end_at = log.target_end_at + timedelta(seconds=paused_delta)
    log.paused_at = None
    log.status = PomodoroStatus.RUNNING
    return log


def finish_pomodoro(
    log: PomodoroLog,
    *,
    completed: bool,
    now: datetime | None = None,
) -> PomodoroLog:
    if log.status not in {PomodoroStatus.RUNNING, PomodoroStatus.PAUSED}:
        raise ConflictError("Pomodoro is already closed.")

    current = _utc_now(now)
    if log.status == PomodoroStatus.PAUSED and log.paused_at is not None:
        paused_delta = max(0, int((current - log.paused_at).total_seconds()))
        log.accumulated_pause_seconds += paused_delta
        log.paused_at = None

    elapsed_seconds = compute_elapsed_focus_seconds(log, now=current)
    if completed:
        log.actual_focus_minutes = log.planned_focus_minutes
        log.status = PomodoroStatus.COMPLETED
    else:
        # Credit whole minutes focused; if >= 30s spent, credit at least 1 minute.
        whole_minutes = elapsed_seconds // 60
        if whole_minutes == 0 and elapsed_seconds >= 30:
            whole_minutes = 1
        log.actual_focus_minutes = whole_minutes
        log.status = PomodoroStatus.INTERRUPTED

    log.ended_at = current
    return log


def cancel_pomodoro(log: PomodoroLog, *, now: datetime | None = None) -> PomodoroLog:
    if log.status not in {PomodoroStatus.RUNNING, PomodoroStatus.PAUSED}:
        raise ConflictError("Pomodoro is already closed.")
    current = _utc_now(now)
    log.status = PomodoroStatus.CANCELLED
    log.actual_focus_minutes = 0
    log.paused_at = None
    log.ended_at = current
    return log


def build_new_pomodoro_log(
    *,
    log_id: str,
    user_id: str,
    topic_id: str,
    planned_focus_minutes: int,
    session_id: str | None = None,
    now: datetime | None = None,
) -> PomodoroLog:
    if planned_focus_minutes < 1 or planned_focus_minutes > 180:
        raise ValidationError("'planned_focus_minutes' must be between 1 and 180.")
    started = _utc_now(now)
    return PomodoroLog(
        id=log_id,
        user_id=user_id,
        session_id=session_id,
        topic_id=topic_id,
        planned_focus_minutes=planned_focus_minutes,
        started_at=started,
        target_end_at=started + timedelta(minutes=planned_focus_minutes),
        status=PomodoroStatus.RUNNING,
    )
