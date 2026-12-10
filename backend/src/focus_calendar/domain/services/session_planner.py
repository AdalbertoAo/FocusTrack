"""Pure domain rules for study session scheduling and topic time allocation."""

from __future__ import annotations

from datetime import datetime, timezone

from focus_calendar.domain.entities.study import SessionTopicAllocation
from focus_calendar.domain.errors import ValidationError


def normalize_utc_datetime(dt: datetime) -> datetime:
    """Ensure a datetime is timezone-aware and normalized to UTC."""
    if dt.tzinfo is None:
        raise ValidationError("Datetimes must include timezone information (ISO-8601).")
    return dt.astimezone(timezone.utc)


def compute_session_duration_minutes(start_at: datetime, end_at: datetime) -> int:
    """Compute exact integer session duration in minutes and enforce positive bounds."""
    start_utc = normalize_utc_datetime(start_at)
    end_utc = normalize_utc_datetime(end_at)
    if end_utc <= start_utc:
        raise ValidationError("'end_at' must be strictly after 'start_at'.")

    delta_seconds = int((end_utc - start_utc).total_seconds())
    if delta_seconds % 60 != 0:
        raise ValidationError("Session duration must be an exact number of minutes.")
    duration_minutes = delta_seconds // 60
    if duration_minutes <= 0:
        raise ValidationError("Session duration must be at least 1 minute.")
    return duration_minutes


def build_validated_allocations(
    *,
    duration_minutes: int,
    raw_allocations: list[dict[str, object]],
) -> list[SessionTopicAllocation]:
    """Validate and normalize topic time allocations for a scheduled session.

    Business rules:
    - A session must reference at least 1 unique topic.
    - If there is exactly 1 topic, it automatically receives 100% of `duration_minutes`.
    - If there are 2+ topics, each topic must declare `allocated_minutes > 0` and
      the sum of all allocations must equal `duration_minutes` exactly.
    """
    if not raw_allocations:
        raise ValidationError("A study session must contain at least one topic.")

    seen_topic_ids: set[str] = set()
    topic_entries: list[tuple[str, int | None]] = []

    for item in raw_allocations:
        topic_id = str(item.get("topic_id", "")).strip()
        if not topic_id:
            raise ValidationError("Every topic allocation must include a valid 'topic_id'.")
        if topic_id in seen_topic_ids:
            raise ValidationError(f"Duplicate topic '{topic_id}' in session allocations.")
        seen_topic_ids.add(topic_id)

        raw_minutes = item.get("allocated_minutes")
        if raw_minutes is not None:
            if not isinstance(raw_minutes, int) or isinstance(raw_minutes, bool) or raw_minutes <= 0:
                raise ValidationError("'allocated_minutes' must be a positive integer.")
        topic_entries.append((topic_id, raw_minutes))

    if len(topic_entries) == 1:
        only_topic_id, _ = topic_entries[0]
        return [
            SessionTopicAllocation(
                topic_id=only_topic_id,
                allocated_minutes=duration_minutes,
                position=0,
            )
        ]

    allocations: list[SessionTopicAllocation] = []
    total_allocated = 0
    for idx, (topic_id, minutes) in enumerate(topic_entries):
        if minutes is None:
            raise ValidationError(
                "When a session has multiple topics, 'allocated_minutes' is required for every topic."
            )
        total_allocated += minutes
        allocations.append(
            SessionTopicAllocation(
                topic_id=topic_id,
                allocated_minutes=minutes,
                position=idx,
            )
        )

    if total_allocated != duration_minutes:
        raise ValidationError(
            f"Allocated topic time ({total_allocated} min) must equal session duration ({duration_minutes} min)."
        )

    return allocations
