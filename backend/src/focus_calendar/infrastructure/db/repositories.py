"""PostgreSQL implementations of all application repository ports."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from focus_calendar.domain.entities.study import (
    Difficulty,
    GoogleSyncStatus,
    PomodoroLog,
    PomodoroStatus,
    SessionStatus,
    SessionTopicAllocation,
    StudySession,
    StudyTrack,
    Topic,
    TopicStatus,
    TrackType,
)
from focus_calendar.domain.entities.user import GoogleCalendarConnection, UserProfile
from focus_calendar.domain.errors import ConflictError
from focus_calendar.infrastructure.db.postgres import PostgresDatabase


def _row_to_profile(row: dict[str, Any]) -> UserProfile:
    return UserProfile(
        id=str(row["id"]),
        email=row["email"],
        full_name=row["full_name"],
        timezone=row["timezone"],
        week_starts_on=int(row["week_starts_on"]),
        pomodoro_focus_minutes=int(row["pomodoro_focus_minutes"]),
        pomodoro_short_break_minutes=int(row["pomodoro_short_break_minutes"]),
        pomodoro_long_break_minutes=int(row["pomodoro_long_break_minutes"]),
        pomodoro_cycles_before_long_break=int(row["pomodoro_cycles_before_long_break"]),
        sound_enabled=bool(row["sound_enabled"]),
        onboarding_completed=bool(row["onboarding_completed"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_google_conn(row: dict[str, Any]) -> GoogleCalendarConnection:
    return GoogleCalendarConnection(
        user_id=str(row["user_id"]),
        encrypted_refresh_token=row["encrypted_refresh_token"],
        calendar_id=row["calendar_id"],
        calendar_name=row["calendar_name"],
        sync_enabled=bool(row["sync_enabled"]),
        last_error=row["last_error"],
        connected_at=row["connected_at"],
        updated_at=row["updated_at"],
    )


def _row_to_track(row: dict[str, Any]) -> StudyTrack:
    return StudyTrack(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        name=row["name"],
        track_type=TrackType(row["track_type"]),
        color=row["color"],
        weekly_goal_minutes=int(row["weekly_goal_minutes"]),
        archived=bool(row["archived"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_topic(row: dict[str, Any]) -> Topic:
    return Topic(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        track_id=str(row["track_id"]),
        title=row["title"],
        source_url=row["source_url"],
        estimated_minutes=int(row["estimated_minutes"]),
        difficulty=Difficulty(row["difficulty"]),
        status=TopicStatus(row["status"]),
        notes=row["notes"],
        completed_at=row["completed_at"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_pomodoro(row: dict[str, Any]) -> PomodoroLog:
    return PomodoroLog(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        session_id=str(row["session_id"]) if row["session_id"] else None,
        topic_id=str(row["topic_id"]),
        planned_focus_minutes=int(row["planned_focus_minutes"]),
        actual_focus_minutes=int(row["actual_focus_minutes"]),
        started_at=row["started_at"],
        target_end_at=row["target_end_at"],
        paused_at=row["paused_at"],
        ended_at=row["ended_at"],
        accumulated_pause_seconds=int(row["accumulated_pause_seconds"]),
        status=PomodoroStatus(row["status"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


class PostgresUserProfileRepository:
    def __init__(self, db: PostgresDatabase) -> None:
        self._db = db

    def get_by_id(self, user_id: str) -> UserProfile | None:
        sql = "SELECT * FROM public.user_profiles WHERE id = %s"
        with self._db.connection() as conn:
            row = conn.execute(sql, (user_id,)).fetchone()
        return _row_to_profile(row) if row else None

    def upsert_from_auth(self, *, user_id: str, email: str, full_name: str | None) -> UserProfile:
        sql = """
            INSERT INTO public.user_profiles (id, email, full_name)
            VALUES (%s, %s, %s)
            ON CONFLICT (id) DO UPDATE
            SET email = CASE WHEN EXCLUDED.email <> '' THEN EXCLUDED.email ELSE public.user_profiles.email END,
                full_name = COALESCE(public.user_profiles.full_name, EXCLUDED.full_name)
            RETURNING *
        """
        with self._db.connection() as conn:
            row = conn.execute(sql, (user_id, email, full_name)).fetchone()
        return _row_to_profile(row)

    def update(self, profile: UserProfile) -> UserProfile:
        sql = """
            UPDATE public.user_profiles
            SET full_name = %s,
                timezone = %s,
                week_starts_on = %s,
                pomodoro_focus_minutes = %s,
                pomodoro_short_break_minutes = %s,
                pomodoro_long_break_minutes = %s,
                pomodoro_cycles_before_long_break = %s,
                sound_enabled = %s,
                onboarding_completed = %s
            WHERE id = %s
            RETURNING *
        """
        with self._db.connection() as conn:
            row = conn.execute(
                sql,
                (
                    profile.full_name,
                    profile.timezone,
                    profile.week_starts_on,
                    profile.pomodoro_focus_minutes,
                    profile.pomodoro_short_break_minutes,
                    profile.pomodoro_long_break_minutes,
                    profile.pomodoro_cycles_before_long_break,
                    profile.sound_enabled,
                    profile.onboarding_completed,
                    profile.id,
                ),
            ).fetchone()
        return _row_to_profile(row)


class PostgresGoogleConnectionRepository:
    def __init__(self, db: PostgresDatabase) -> None:
        self._db = db

    def get_by_user_id(self, user_id: str) -> GoogleCalendarConnection | None:
        sql = "SELECT * FROM public.google_calendar_connections WHERE user_id = %s"
        with self._db.connection() as conn:
            row = conn.execute(sql, (user_id,)).fetchone()
        return _row_to_google_conn(row) if row else None

    def upsert(self, connection: GoogleCalendarConnection) -> GoogleCalendarConnection:
        sql = """
            INSERT INTO public.google_calendar_connections (
                user_id, encrypted_refresh_token, calendar_id, calendar_name, sync_enabled, last_error
            )
            VALUES (%s, %s, %s, %s, %s, %s)
            ON CONFLICT (user_id) DO UPDATE
            SET encrypted_refresh_token = EXCLUDED.encrypted_refresh_token,
                calendar_id = EXCLUDED.calendar_id,
                calendar_name = EXCLUDED.calendar_name,
                sync_enabled = EXCLUDED.sync_enabled,
                last_error = EXCLUDED.last_error
            RETURNING *
        """
        with self._db.connection() as conn:
            row = conn.execute(
                sql,
                (
                    connection.user_id,
                    connection.encrypted_refresh_token,
                    connection.calendar_id,
                    connection.calendar_name,
                    connection.sync_enabled,
                    connection.last_error,
                ),
            ).fetchone()
        return _row_to_google_conn(row)

    def update_sync_state(
        self,
        *,
        user_id: str,
        calendar_id: str | None,
        last_error: str | None,
    ) -> None:
        sql = """
            UPDATE public.google_calendar_connections
            SET calendar_id = COALESCE(%s, calendar_id),
                last_error = %s
            WHERE user_id = %s
        """
        with self._db.connection() as conn:
            conn.execute(sql, (calendar_id, last_error, user_id))


class PostgresStudyTrackRepository:
    def __init__(self, db: PostgresDatabase) -> None:
        self._db = db

    def list_by_user(self, user_id: str, *, include_archived: bool = False) -> list[StudyTrack]:
        if include_archived:
            sql = "SELECT * FROM public.study_tracks WHERE user_id = %s ORDER BY archived ASC, created_at ASC"
            params: tuple[Any, ...] = (user_id,)
        else:
            sql = "SELECT * FROM public.study_tracks WHERE user_id = %s AND archived = FALSE ORDER BY created_at ASC"
            params = (user_id,)
        with self._db.connection() as conn:
            rows = conn.execute(sql, params).fetchall()
        return [_row_to_track(r) for r in rows]

    def get_by_id(self, user_id: str, track_id: str) -> StudyTrack | None:
        sql = "SELECT * FROM public.study_tracks WHERE id = %s AND user_id = %s"
        with self._db.connection() as conn:
            row = conn.execute(sql, (track_id, user_id)).fetchone()
        return _row_to_track(row) if row else None

    def create(self, track: StudyTrack) -> StudyTrack:
        sql = """
            INSERT INTO public.study_tracks (id, user_id, name, track_type, color, weekly_goal_minutes, archived)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING *
        """
        with self._db.connection() as conn:
            row = conn.execute(
                sql,
                (
                    track.id,
                    track.user_id,
                    track.name,
                    track.track_type.value,
                    track.color,
                    track.weekly_goal_minutes,
                    track.archived,
                ),
            ).fetchone()
        return _row_to_track(row)

    def update(self, track: StudyTrack) -> StudyTrack:
        sql = """
            UPDATE public.study_tracks
            SET name = %s,
                track_type = %s,
                color = %s,
                weekly_goal_minutes = %s,
                archived = %s
            WHERE id = %s AND user_id = %s
            RETURNING *
        """
        with self._db.connection() as conn:
            row = conn.execute(
                sql,
                (
                    track.name,
                    track.track_type.value,
                    track.color,
                    track.weekly_goal_minutes,
                    track.archived,
                    track.id,
                    track.user_id,
                ),
            ).fetchone()
        return _row_to_track(row)

    def delete(self, user_id: str, track_id: str) -> bool:
        sql = "DELETE FROM public.study_tracks WHERE id = %s AND user_id = %s RETURNING id"
        with self._db.connection() as conn:
            row = conn.execute(sql, (track_id, user_id)).fetchone()
        return row is not None


class PostgresTopicRepository:
    def __init__(self, db: PostgresDatabase) -> None:
        self._db = db

    def list_by_user(
        self,
        user_id: str,
        *,
        track_id: str | None = None,
        status: str | None = None,
        difficulty: str | None = None,
    ) -> list[dict[str, object]]:
        clauses = ["t.user_id = %s"]
        params: list[Any] = [user_id]
        if track_id is not None:
            clauses.append("t.track_id = %s")
            params.append(track_id)
        if status is not None:
            clauses.append("t.status = %s")
            params.append(status)
        if difficulty is not None:
            clauses.append("t.difficulty = %s")
            params.append(difficulty)

        where_sql = " AND ".join(clauses)
        sql = f"""
            SELECT
                t.id AS topic_id,
                t.track_id,
                st.name AS track_name,
                st.color AS track_color,
                t.title,
                t.source_url,
                t.estimated_minutes,
                t.difficulty,
                t.status,
                t.notes,
                t.completed_at,
                t.created_at,
                t.updated_at,
                COALESCE(SUM(pl.actual_focus_minutes) FILTER (
                    WHERE pl.status IN ('completed', 'interrupted')
                ), 0) AS actual_focus_minutes
            FROM public.topics t
            JOIN public.study_tracks st ON st.id = t.track_id AND st.user_id = t.user_id
            LEFT JOIN public.pomodoro_logs pl ON pl.topic_id = t.id AND pl.user_id = t.user_id
            WHERE {where_sql}
            GROUP BY t.id, st.id
            ORDER BY t.created_at DESC
        """
        with self._db.connection() as conn:
            rows = conn.execute(sql, tuple(params)).fetchall()

        return [
            {
                "id": str(r["topic_id"]),
                "topic_id": str(r["topic_id"]),
                "track_id": str(r["track_id"]),
                "track_name": r["track_name"],
                "track_color": r["track_color"],
                "title": r["title"],
                "source_url": r["source_url"],
                "estimated_minutes": int(r["estimated_minutes"]),
                "actual_focus_minutes": int(r["actual_focus_minutes"]),
                "difficulty": r["difficulty"],
                "status": r["status"],
                "notes": r["notes"],
                "completed_at": r["completed_at"].isoformat() if r["completed_at"] else None,
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
                "updated_at": r["updated_at"].isoformat() if r["updated_at"] else None,
            }
            for r in rows
        ]

    def get_by_id(self, user_id: str, topic_id: str) -> Topic | None:
        sql = "SELECT * FROM public.topics WHERE id = %s AND user_id = %s"
        with self._db.connection() as conn:
            row = conn.execute(sql, (topic_id, user_id)).fetchone()
        return _row_to_topic(row) if row else None

    def get_many_by_ids(self, user_id: str, topic_ids: list[str]) -> list[Topic]:
        if not topic_ids:
            return []
        sql = "SELECT * FROM public.topics WHERE user_id = %s AND id = ANY(%s::uuid[])"
        with self._db.connection() as conn:
            rows = conn.execute(sql, (user_id, topic_ids)).fetchall()
        return [_row_to_topic(r) for r in rows]

    def create(self, topic: Topic) -> Topic:
        sql = """
            INSERT INTO public.topics (
                id, user_id, track_id, title, source_url, estimated_minutes, difficulty, status, notes, completed_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
        """
        with self._db.connection() as conn:
            row = conn.execute(
                sql,
                (
                    topic.id,
                    topic.user_id,
                    topic.track_id,
                    topic.title,
                    topic.source_url,
                    topic.estimated_minutes,
                    topic.difficulty.value,
                    topic.status.value,
                    topic.notes,
                    topic.completed_at,
                ),
            ).fetchone()
        return _row_to_topic(row)

    def update(self, topic: Topic) -> Topic:
        sql = """
            UPDATE public.topics
            SET track_id = %s,
                title = %s,
                source_url = %s,
                estimated_minutes = %s,
                difficulty = %s,
                status = %s,
                notes = %s,
                completed_at = %s
            WHERE id = %s AND user_id = %s
            RETURNING *
        """
        with self._db.connection() as conn:
            row = conn.execute(
                sql,
                (
                    topic.track_id,
                    topic.title,
                    topic.source_url,
                    topic.estimated_minutes,
                    topic.difficulty.value,
                    topic.status.value,
                    topic.notes,
                    topic.completed_at,
                    topic.id,
                    topic.user_id,
                ),
            ).fetchone()
        return _row_to_topic(row)

    def delete(self, user_id: str, topic_id: str) -> bool:
        sql = "DELETE FROM public.topics WHERE id = %s AND user_id = %s RETURNING id"
        with self._db.connection() as conn:
            row = conn.execute(sql, (topic_id, user_id)).fetchone()
        return row is not None


class PostgresStudySessionRepository:
    def __init__(self, db: PostgresDatabase) -> None:
        self._db = db

    def list_in_window(
        self,
        user_id: str,
        *,
        start_utc: datetime,
        end_utc: datetime,
    ) -> list[StudySession]:
        sql = """
            SELECT *
            FROM public.study_sessions
            WHERE user_id = %s
              AND start_at < %s
              AND end_at > %s
            ORDER BY start_at ASC
        """
        with self._db.connection() as conn:
            rows = conn.execute(sql, (user_id, end_utc, start_utc)).fetchall()
            allocs = self._fetch_allocations(conn, user_id, [str(r["id"]) for r in rows])
        return [self._hydrate_session(r, allocs.get(str(r["id"]), [])) for r in rows]

    def list_pending_google_sync(self, user_id: str) -> list[StudySession]:
        sql = """
            SELECT *
            FROM public.study_sessions
            WHERE user_id = %s
              AND sync_to_google_calendar = TRUE
              AND status <> 'cancelled'
              AND google_sync_status IN ('pending', 'error')
            ORDER BY start_at ASC
        """
        with self._db.connection() as conn:
            rows = conn.execute(sql, (user_id,)).fetchall()
            allocs = self._fetch_allocations(conn, user_id, [str(r["id"]) for r in rows])
        return [self._hydrate_session(r, allocs.get(str(r["id"]), [])) for r in rows]

    def get_by_id(self, user_id: str, session_id: str) -> StudySession | None:
        sql = "SELECT * FROM public.study_sessions WHERE id = %s AND user_id = %s"
        with self._db.connection() as conn:
            row = conn.execute(sql, (session_id, user_id)).fetchone()
            if not row:
                return None
            allocs = self._fetch_allocations(conn, user_id, [session_id])
        return self._hydrate_session(row, allocs.get(session_id, []))

    def create(self, session: StudySession) -> StudySession:
        insert_session_sql = """
            INSERT INTO public.study_sessions (
                id, user_id, title, notes, start_at, end_at, duration_minutes,
                status, sync_to_google_calendar, google_event_id, google_sync_status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
        """
        insert_alloc_sql = """
            INSERT INTO public.session_topics (user_id, session_id, topic_id, allocated_minutes, position)
            VALUES (%s, %s, %s, %s, %s)
        """
        with self._db.transaction() as conn:
            row = conn.execute(
                insert_session_sql,
                (
                    session.id,
                    session.user_id,
                    session.title,
                    session.notes,
                    session.start_at,
                    session.end_at,
                    session.duration_minutes,
                    session.status.value,
                    session.sync_to_google_calendar,
                    session.google_event_id,
                    session.google_sync_status.value,
                ),
            ).fetchone()
            for alloc in session.allocations:
                conn.execute(
                    insert_alloc_sql,
                    (
                        session.user_id,
                        session.id,
                        alloc.topic_id,
                        alloc.allocated_minutes,
                        alloc.position,
                    ),
                )
            allocs = self._fetch_allocations(conn, session.user_id, [session.id])
        return self._hydrate_session(row, allocs.get(session.id, []))

    def update(self, session: StudySession) -> StudySession:
        update_session_sql = """
            UPDATE public.study_sessions
            SET title = %s,
                notes = %s,
                start_at = %s,
                end_at = %s,
                duration_minutes = %s,
                status = %s,
                sync_to_google_calendar = %s,
                google_sync_status = %s
            WHERE id = %s AND user_id = %s
            RETURNING *
        """
        delete_allocs_sql = "DELETE FROM public.session_topics WHERE session_id = %s AND user_id = %s"
        insert_alloc_sql = """
            INSERT INTO public.session_topics (user_id, session_id, topic_id, allocated_minutes, position)
            VALUES (%s, %s, %s, %s, %s)
        """
        with self._db.transaction() as conn:
            row = conn.execute(
                update_session_sql,
                (
                    session.title,
                    session.notes,
                    session.start_at,
                    session.end_at,
                    session.duration_minutes,
                    session.status.value,
                    session.sync_to_google_calendar,
                    session.google_sync_status.value,
                    session.id,
                    session.user_id,
                ),
            ).fetchone()
            conn.execute(delete_allocs_sql, (session.id, session.user_id))
            for alloc in session.allocations:
                conn.execute(
                    insert_alloc_sql,
                    (
                        session.user_id,
                        session.id,
                        alloc.topic_id,
                        alloc.allocated_minutes,
                        alloc.position,
                    ),
                )
            allocs = self._fetch_allocations(conn, session.user_id, [session.id])
        return self._hydrate_session(row, allocs.get(session.id, []))

    def update_google_sync(
        self,
        *,
        user_id: str,
        session_id: str,
        google_event_id: str | None,
        sync_status: str,
        sync_error: str | None,
        synced_at: datetime | None,
    ) -> None:
        sql = """
            UPDATE public.study_sessions
            SET google_event_id = %s,
                google_sync_status = %s,
                google_sync_error = %s,
                google_synced_at = %s
            WHERE id = %s AND user_id = %s
        """
        with self._db.connection() as conn:
            conn.execute(sql, (google_event_id, sync_status, sync_error, synced_at, session_id, user_id))

    def delete(self, user_id: str, session_id: str) -> bool:
        sql = "DELETE FROM public.study_sessions WHERE id = %s AND user_id = %s RETURNING id"
        with self._db.connection() as conn:
            row = conn.execute(sql, (session_id, user_id)).fetchone()
        return row is not None

    def _fetch_allocations(
        self,
        conn: Any,
        user_id: str,
        session_ids: list[str],
    ) -> dict[str, list[SessionTopicAllocation]]:
        if not session_ids:
            return {}
        sql = """
            SELECT
                st_map.session_id,
                st_map.topic_id,
                st_map.allocated_minutes,
                st_map.position,
                t.title AS topic_title,
                t.source_url,
                tr.id AS track_id,
                tr.name AS track_name,
                tr.color AS track_color
            FROM public.session_topics st_map
            JOIN public.topics t ON t.id = st_map.topic_id AND t.user_id = st_map.user_id
            JOIN public.study_tracks tr ON tr.id = t.track_id AND tr.user_id = t.user_id
            WHERE st_map.user_id = %s
              AND st_map.session_id = ANY(%s::uuid[])
            ORDER BY st_map.position ASC
        """
        rows = conn.execute(sql, (user_id, session_ids)).fetchall()
        grouped: dict[str, list[SessionTopicAllocation]] = {}
        for r in rows:
            sid = str(r["session_id"])
            grouped.setdefault(sid, []).append(
                SessionTopicAllocation(
                    topic_id=str(r["topic_id"]),
                    allocated_minutes=int(r["allocated_minutes"]),
                    position=int(r["position"]),
                    topic_title=r["topic_title"],
                    track_id=str(r["track_id"]),
                    track_name=r["track_name"],
                    track_color=r["track_color"],
                    source_url=r["source_url"],
                )
            )
        return grouped

    @staticmethod
    def _hydrate_session(row: dict[str, Any], allocations: list[SessionTopicAllocation]) -> StudySession:
        return StudySession(
            id=str(row["id"]),
            user_id=str(row["user_id"]),
            title=row["title"],
            notes=row["notes"],
            start_at=row["start_at"],
            end_at=row["end_at"],
            duration_minutes=int(row["duration_minutes"]),
            status=SessionStatus(row["status"]),
            sync_to_google_calendar=bool(row["sync_to_google_calendar"]),
            google_event_id=row["google_event_id"],
            google_sync_status=GoogleSyncStatus(row["google_sync_status"]),
            google_sync_error=row["google_sync_error"],
            google_synced_at=row["google_synced_at"],
            allocations=allocations,
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )


class PostgresPomodoroLogRepository:
    def __init__(self, db: PostgresDatabase) -> None:
        self._db = db

    def get_active(self, user_id: str) -> PomodoroLog | None:
        sql = """
            SELECT *
            FROM public.pomodoro_logs
            WHERE user_id = %s AND status IN ('running', 'paused')
            LIMIT 1
        """
        with self._db.connection() as conn:
            row = conn.execute(sql, (user_id,)).fetchone()
        return _row_to_pomodoro(row) if row else None

    def get_by_id(self, user_id: str, log_id: str) -> PomodoroLog | None:
        sql = "SELECT * FROM public.pomodoro_logs WHERE id = %s AND user_id = %s"
        with self._db.connection() as conn:
            row = conn.execute(sql, (log_id, user_id)).fetchone()
        return _row_to_pomodoro(row) if row else None

    def create(self, log: PomodoroLog) -> PomodoroLog:
        sql = """
            INSERT INTO public.pomodoro_logs (
                id, user_id, session_id, topic_id, planned_focus_minutes, actual_focus_minutes,
                started_at, target_end_at, paused_at, ended_at, accumulated_pause_seconds, status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
        """
        try:
            with self._db.connection() as conn:
                row = conn.execute(
                    sql,
                    (
                        log.id,
                        log.user_id,
                        log.session_id,
                        log.topic_id,
                        log.planned_focus_minutes,
                        log.actual_focus_minutes,
                        log.started_at,
                        log.target_end_at,
                        log.paused_at,
                        log.ended_at,
                        log.accumulated_pause_seconds,
                        log.status.value,
                    ),
                ).fetchone()
        except Exception as exc:
            if exc.__class__.__name__ == "UniqueViolation":
                raise ConflictError("An active Pomodoro is already running or paused.") from exc
            raise
        return _row_to_pomodoro(row)

    def update(self, log: PomodoroLog) -> PomodoroLog:
        sql = """
            UPDATE public.pomodoro_logs
            SET actual_focus_minutes = %s,
                target_end_at = %s,
                paused_at = %s,
                ended_at = %s,
                accumulated_pause_seconds = %s,
                status = %s
            WHERE id = %s AND user_id = %s
            RETURNING *
        """
        with self._db.connection() as conn:
            row = conn.execute(
                sql,
                (
                    log.actual_focus_minutes,
                    log.target_end_at,
                    log.paused_at,
                    log.ended_at,
                    log.accumulated_pause_seconds,
                    log.status.value,
                    log.id,
                    log.user_id,
                ),
            ).fetchone()
        return _row_to_pomodoro(row)

    def sum_focus_minutes_by_track(
        self,
        user_id: str,
        *,
        start_utc: datetime,
        end_utc: datetime,
    ) -> dict[str, int]:
        sql = """
            SELECT t.track_id, COALESCE(SUM(pl.actual_focus_minutes), 0) AS minutes
            FROM public.pomodoro_logs pl
            JOIN public.topics t ON t.id = pl.topic_id AND t.user_id = pl.user_id
            WHERE pl.user_id = %s
              AND pl.status IN ('completed', 'interrupted')
              AND pl.started_at >= %s
              AND pl.started_at < %s
            GROUP BY t.track_id
        """
        with self._db.connection() as conn:
            rows = conn.execute(sql, (user_id, start_utc, end_utc)).fetchall()
        return {str(r["track_id"]): int(r["minutes"]) for r in rows}

    def get_period_summary(
        self,
        user_id: str,
        *,
        start_utc: datetime,
        end_utc: datetime,
    ) -> dict[str, int]:
        sql = """
            SELECT
                COALESCE(SUM(actual_focus_minutes) FILTER (WHERE status IN ('completed', 'interrupted')), 0) AS focused_minutes,
                COUNT(*) FILTER (WHERE status = 'completed') AS completed_pomodoros
            FROM public.pomodoro_logs
            WHERE user_id = %s
              AND started_at >= %s
              AND started_at < %s
        """
        with self._db.connection() as conn:
            row = conn.execute(sql, (user_id, start_utc, end_utc)).fetchone()
        return {
            "focused_minutes": int(row["focused_minutes"]),
            "completed_pomodoros": int(row["completed_pomodoros"]),
        }

    def sum_focus_minutes_by_session_topics(
        self,
        user_id: str,
        session_ids: list[str],
    ) -> dict[tuple[str, str], int]:
        if not session_ids:
            return {}
        sql = """
            SELECT session_id, topic_id, COALESCE(SUM(actual_focus_minutes), 0) AS minutes
            FROM public.pomodoro_logs
            WHERE user_id = %s
              AND session_id = ANY(%s::uuid[])
              AND status IN ('completed', 'interrupted')
            GROUP BY session_id, topic_id
        """
        with self._db.connection() as conn:
            rows = conn.execute(sql, (user_id, session_ids)).fetchall()
        return {(str(r["session_id"]), str(r["topic_id"])): int(r["minutes"]) for r in rows}
