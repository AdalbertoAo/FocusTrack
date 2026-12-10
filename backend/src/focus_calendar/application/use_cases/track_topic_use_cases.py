"""Use cases for managing StudyTracks (projects/subjects) and Topics."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from focus_calendar.application.ports.repositories import (
    PomodoroLogRepository,
    StudyTrackRepository,
    TopicRepository,
    UserProfileRepository,
)
from focus_calendar.domain.entities.study import (
    Difficulty,
    StudyTrack,
    Topic,
    TopicStatus,
    TrackType,
)
from focus_calendar.domain.errors import NotFoundError, ValidationError
from focus_calendar.domain.services.analytics import get_week_window_utc


def serialize_track(track: StudyTrack, *, weekly_focused_minutes: int = 0) -> dict[str, object]:
    return {
        "id": track.id,
        "name": track.name,
        "track_type": track.track_type.value,
        "color": track.color,
        "weekly_goal_minutes": track.weekly_goal_minutes,
        "weekly_focused_minutes": weekly_focused_minutes,
        "archived": track.archived,
        "created_at": track.created_at.isoformat() if track.created_at else None,
        "updated_at": track.updated_at.isoformat() if track.updated_at else None,
    }


def serialize_topic(topic: Topic, *, actual_focus_minutes: int = 0) -> dict[str, object]:
    overflow_minutes = max(0, actual_focus_minutes - topic.estimated_minutes)
    return {
        "id": topic.id,
        "track_id": topic.track_id,
        "title": topic.title,
        "source_url": topic.source_url,
        "estimated_minutes": topic.estimated_minutes,
        "actual_focus_minutes": actual_focus_minutes,
        "overflow_minutes": overflow_minutes,
        "is_overflow": actual_focus_minutes > topic.estimated_minutes,
        "difficulty": topic.difficulty.value,
        "status": topic.status.value,
        "notes": topic.notes,
        "completed_at": topic.completed_at.isoformat() if topic.completed_at else None,
        "created_at": topic.created_at.isoformat() if topic.created_at else None,
        "updated_at": topic.updated_at.isoformat() if topic.updated_at else None,
    }


class TrackUseCases:
    def __init__(
        self,
        *,
        tracks: StudyTrackRepository,
        pomodoros: PomodoroLogRepository,
        profiles: UserProfileRepository,
    ) -> None:
        self._tracks = tracks
        self._pomodoros = pomodoros
        self._profiles = profiles

    def list_tracks(self, user_id: str, *, include_archived: bool = False) -> list[dict[str, object]]:
        tracks = self._tracks.list_by_user(user_id, include_archived=include_archived)
        profile = self._profiles.get_by_id(user_id)
        tz_name = profile.timezone if profile else "Africa/Luanda"
        week_starts_on = profile.week_starts_on if profile else 1
        window = get_week_window_utc(datetime.now(timezone.utc), tz_name=tz_name, week_starts_on=week_starts_on)
        focused_by_track = self._pomodoros.sum_focus_minutes_by_track(
            user_id,
            start_utc=window.start_utc,
            end_utc=window.end_utc,
        )
        return [
            serialize_track(t, weekly_focused_minutes=focused_by_track.get(t.id, 0))
            for t in tracks
        ]

    def get_track(self, user_id: str, track_id: str) -> dict[str, object]:
        track = self._tracks.get_by_id(user_id, track_id)
        if track is None:
            raise NotFoundError("Study track not found.")
        profile = self._profiles.get_by_id(user_id)
        tz_name = profile.timezone if profile else "Africa/Luanda"
        week_starts_on = profile.week_starts_on if profile else 1
        window = get_week_window_utc(datetime.now(timezone.utc), tz_name=tz_name, week_starts_on=week_starts_on)
        focused_by_track = self._pomodoros.sum_focus_minutes_by_track(
            user_id,
            start_utc=window.start_utc,
            end_utc=window.end_utc,
        )
        return serialize_track(track, weekly_focused_minutes=focused_by_track.get(track.id, 0))

    def create_track(self, user_id: str, payload: dict[str, object]) -> dict[str, object]:
        try:
            track_type = TrackType(str(payload.get("track_type", "subject")))
        except ValueError as exc:
            raise ValidationError("'track_type' must be 'project' or 'subject'.") from exc

        weekly_goal = payload.get("weekly_goal_minutes", 0)
        if not isinstance(weekly_goal, int) or isinstance(weekly_goal, bool):
            raise ValidationError("'weekly_goal_minutes' must be an integer.")

        track = StudyTrack(
            id=str(uuid.uuid4()),
            user_id=user_id,
            name=str(payload.get("name", "")),
            track_type=track_type,
            color=str(payload.get("color", "#3B82F6")),
            weekly_goal_minutes=weekly_goal,
            archived=bool(payload.get("archived", False)),
        )
        track.validate()
        created = self._tracks.create(track)
        return serialize_track(created)

    def update_track(self, user_id: str, track_id: str, payload: dict[str, object]) -> dict[str, object]:
        track = self._tracks.get_by_id(user_id, track_id)
        if track is None:
            raise NotFoundError("Study track not found.")

        if "name" in payload:
            track.name = str(payload["name"])
        if "track_type" in payload:
            try:
                track.track_type = TrackType(str(payload["track_type"]))
            except ValueError as exc:
                raise ValidationError("'track_type' must be 'project' or 'subject'.") from exc
        if "color" in payload:
            track.color = str(payload["color"])
        if "weekly_goal_minutes" in payload:
            goal = payload["weekly_goal_minutes"]
            if not isinstance(goal, int) or isinstance(goal, bool):
                raise ValidationError("'weekly_goal_minutes' must be an integer.")
            track.weekly_goal_minutes = goal
        if "archived" in payload:
            track.archived = bool(payload["archived"])

        track.validate()
        updated = self._tracks.update(track)
        return serialize_track(updated)

    def delete_track(self, user_id: str, track_id: str) -> None:
        if not self._tracks.delete(user_id, track_id):
            raise NotFoundError("Study track not found.")


class TopicUseCases:
    def __init__(self, *, topics: TopicRepository, tracks: StudyTrackRepository) -> None:
        self._topics = topics
        self._tracks = tracks

    def list_topics(
        self,
        user_id: str,
        *,
        track_id: str | None = None,
        status: str | None = None,
        difficulty: str | None = None,
        only_difficult: bool = False,
    ) -> list[dict[str, object]]:
        rows = self._topics.list_by_user(
            user_id,
            track_id=track_id,
            status=status,
            difficulty=difficulty,
        )
        results: list[dict[str, object]] = []
        for row in rows:
            estimated = int(row["estimated_minutes"])
            actual = int(row["actual_focus_minutes"])
            diff = str(row["difficulty"])
            is_overflow = actual > estimated
            if only_difficult and not (is_overflow or diff in {Difficulty.HARD.value, Difficulty.MEDIUM.value}):
                continue
            results.append(
                {
                    **row,
                    "overflow_minutes": max(0, actual - estimated),
                    "is_overflow": is_overflow,
                }
            )
        return results

    def create_topic(self, user_id: str, payload: dict[str, object]) -> dict[str, object]:
        track_id = str(payload.get("track_id", "")).strip()
        if not track_id or self._tracks.get_by_id(user_id, track_id) is None:
            raise NotFoundError("Target study track not found.")

        estimated = payload.get("estimated_minutes")
        if not isinstance(estimated, int) or isinstance(estimated, bool):
            raise ValidationError("'estimated_minutes' must be a positive integer.")

        difficulty = _parse_difficulty(payload.get("difficulty", Difficulty.UNSET.value))
        status = _parse_topic_status(payload.get("status", TopicStatus.TODO.value))
        completed_at = datetime.now(timezone.utc) if status == TopicStatus.DONE else None

        topic = Topic(
            id=str(uuid.uuid4()),
            user_id=user_id,
            track_id=track_id,
            title=str(payload.get("title", "")),
            source_url=str(payload["source_url"]) if payload.get("source_url") is not None else None,
            estimated_minutes=estimated,
            difficulty=difficulty,
            status=status,
            notes=str(payload["notes"]) if payload.get("notes") is not None else None,
            completed_at=completed_at,
        )
        topic.validate()
        created = self._topics.create(topic)
        return serialize_topic(created)

    def update_topic(self, user_id: str, topic_id: str, payload: dict[str, object]) -> dict[str, object]:
        topic = self._topics.get_by_id(user_id, topic_id)
        if topic is None:
            raise NotFoundError("Topic not found.")

        if "track_id" in payload:
            new_track_id = str(payload["track_id"]).strip()
            if self._tracks.get_by_id(user_id, new_track_id) is None:
                raise NotFoundError("Target study track not found.")
            topic.track_id = new_track_id
        if "title" in payload:
            topic.title = str(payload["title"])
        if "source_url" in payload:
            topic.source_url = str(payload["source_url"]) if payload["source_url"] is not None else None
        if "estimated_minutes" in payload:
            est = payload["estimated_minutes"]
            if not isinstance(est, int) or isinstance(est, bool):
                raise ValidationError("'estimated_minutes' must be a positive integer.")
            topic.estimated_minutes = est
        if "difficulty" in payload:
            topic.difficulty = _parse_difficulty(payload["difficulty"])
        if "status" in payload:
            new_status = _parse_topic_status(payload["status"])
            if new_status == TopicStatus.DONE and topic.status != TopicStatus.DONE:
                topic.completed_at = datetime.now(timezone.utc)
            elif new_status != TopicStatus.DONE:
                topic.completed_at = None
            topic.status = new_status
        if "notes" in payload:
            topic.notes = str(payload["notes"]) if payload["notes"] is not None else None

        topic.validate()
        updated = self._topics.update(topic)
        return serialize_topic(updated)

    def delete_topic(self, user_id: str, topic_id: str) -> None:
        if not self._topics.delete(user_id, topic_id):
            raise NotFoundError("Topic not found.")


def _parse_difficulty(raw: object) -> Difficulty:
    try:
        return Difficulty(str(raw))
    except ValueError as exc:
        raise ValidationError("'difficulty' must be one of: unset, easy, medium, hard.") from exc


def _parse_topic_status(raw: object) -> TopicStatus:
    try:
        return TopicStatus(str(raw))
    except ValueError as exc:
        raise ValidationError("'status' must be one of: todo, in_progress, done.") from exc
