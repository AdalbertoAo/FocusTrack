"""End-to-end unit tests for use cases, HTTP router, and stdlib HTTP server."""

from __future__ import annotations

import json
import sys
import threading
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import Mock
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))

from focus_calendar.application.ports.services import AuthIdentity, CalendarEventPayload
from focus_calendar.application.use_cases.analytics_use_cases import AnalyticsUseCases
from focus_calendar.application.use_cases.pomodoro_use_cases import PomodoroUseCases
from focus_calendar.application.use_cases.profile_use_cases import ProfileUseCases
from focus_calendar.application.use_cases.session_use_cases import SessionUseCases
from focus_calendar.application.use_cases.track_topic_use_cases import TopicUseCases, TrackUseCases
from focus_calendar.domain.entities.study import (
    PomodoroLog,
    PomodoroStatus,
    StudySession,
    StudyTrack,
    Topic,
)
from focus_calendar.domain.entities.user import GoogleCalendarConnection, UserProfile
from focus_calendar.domain.errors import AuthenticationError, ExternalServiceError
from focus_calendar.infrastructure.http.router import HttpRequest, HttpResponse
from focus_calendar.infrastructure.http.routes import AppUseCases, build_router
from focus_calendar.infrastructure.http.server import create_http_server, make_handler_class
from focus_calendar.infrastructure.calendar.google_calendar_client import HttpGoogleCalendarClient


class FakeTokenVerifier:
    def verify(self, token: str) -> AuthIdentity:
        if token == "valid-token":
            return AuthIdentity(user_id="user-1", email="student@42luanda.ao", full_name="Estudante 42")
        raise AuthenticationError("Invalid test token.")


class FakeCipher:
    def encrypt(self, plaintext: str) -> str:
        return f"enc:{plaintext}"

    def decrypt(self, ciphertext: str) -> str:
        return ciphertext.removeprefix("enc:")


class FakeGoogleCalendarClient:
    def __init__(self) -> None:
        self.fail_next_create = False
        self.events: dict[str, CalendarEventPayload] = {}
        self._counter = 0

    def refresh_access_token(self, refresh_token: str) -> str:
        return f"access-for-{refresh_token}"

    def ensure_calendar(self, *, access_token: str, calendar_name: str, timezone_name: str) -> str:
        return "cal-estudos-1"

    def create_event(self, *, access_token: str, calendar_id: str, payload: CalendarEventPayload) -> str:
        if self.fail_next_create:
            self.fail_next_create = False
            raise ExternalServiceError("Simulated Google API outage.")
        self._counter += 1
        event_id = f"g-evt-{self._counter}"
        self.events[event_id] = payload
        return event_id

    def update_event(
        self,
        *,
        access_token: str,
        calendar_id: str,
        event_id: str,
        payload: CalendarEventPayload,
    ) -> str:
        self.events[event_id] = payload
        return event_id

    def delete_event(self, *, access_token: str, calendar_id: str, event_id: str) -> None:
        self.events.pop(event_id, None)


class InMemoryStore:
    def __init__(self) -> None:
        self.profiles: dict[str, UserProfile] = {}
        self.google_connections: dict[str, GoogleCalendarConnection] = {}
        self.tracks: dict[str, StudyTrack] = {}
        self.topics: dict[str, Topic] = {}
        self.sessions: dict[str, StudySession] = {}
        self.pomodoros: dict[str, PomodoroLog] = {}


class InMemoryProfileRepo:
    def __init__(self, store: InMemoryStore) -> None:
        self._store = store

    def get_by_id(self, user_id: str) -> UserProfile | None:
        return self._store.profiles.get(user_id)

    def upsert_from_auth(self, *, user_id: str, email: str, full_name: str | None) -> UserProfile:
        existing = self._store.profiles.get(user_id)
        if existing:
            return existing
        profile = UserProfile(id=user_id, email=email, full_name=full_name)
        self._store.profiles[user_id] = profile
        return profile

    def update(self, profile: UserProfile) -> UserProfile:
        self._store.profiles[profile.id] = profile
        return profile


class InMemoryGoogleRepo:
    def __init__(self, store: InMemoryStore) -> None:
        self._store = store

    def get_by_user_id(self, user_id: str) -> GoogleCalendarConnection | None:
        return self._store.google_connections.get(user_id)

    def upsert(self, connection: GoogleCalendarConnection) -> GoogleCalendarConnection:
        self._store.google_connections[connection.user_id] = connection
        return connection

    def update_sync_state(self, *, user_id: str, calendar_id: str | None, last_error: str | None) -> None:
        conn = self._store.google_connections.get(user_id)
        if conn:
            if calendar_id is not None:
                conn.calendar_id = calendar_id
            conn.last_error = last_error


class InMemoryTrackRepo:
    def __init__(self, store: InMemoryStore) -> None:
        self._store = store

    def list_by_user(self, user_id: str, *, include_archived: bool = False) -> list[StudyTrack]:
        return [
            t
            for t in self._store.tracks.values()
            if t.user_id == user_id and (include_archived or not t.archived)
        ]

    def get_by_id(self, user_id: str, track_id: str) -> StudyTrack | None:
        t = self._store.tracks.get(track_id)
        return t if t and t.user_id == user_id else None

    def create(self, track: StudyTrack) -> StudyTrack:
        self._store.tracks[track.id] = track
        return track

    def update(self, track: StudyTrack) -> StudyTrack:
        self._store.tracks[track.id] = track
        return track

    def delete(self, user_id: str, track_id: str) -> bool:
        t = self.get_by_id(user_id, track_id)
        if not t:
            return False
        del self._store.tracks[track_id]
        return True


class InMemoryTopicRepo:
    def __init__(self, store: InMemoryStore) -> None:
        self._store = store

    def list_by_user(
        self,
        user_id: str,
        *,
        track_id: str | None = None,
        status: str | None = None,
        difficulty: str | None = None,
    ) -> list[dict[str, object]]:
        rows: list[dict[str, object]] = []
        for t in self._store.topics.values():
            if t.user_id != user_id:
                continue
            if track_id and t.track_id != track_id:
                continue
            if status and t.status.value != status:
                continue
            if difficulty and t.difficulty.value != difficulty:
                continue
            track = self._store.tracks[t.track_id]
            focused = sum(
                p.actual_focus_minutes
                for p in self._store.pomodoros.values()
                if p.user_id == user_id
                and p.topic_id == t.id
                and p.status in {PomodoroStatus.COMPLETED, PomodoroStatus.INTERRUPTED}
            )
            rows.append(
                {
                    "id": t.id,
                    "topic_id": t.id,
                    "track_id": t.track_id,
                    "track_name": track.name,
                    "track_color": track.color,
                    "title": t.title,
                    "source_url": t.source_url,
                    "estimated_minutes": t.estimated_minutes,
                    "actual_focus_minutes": focused,
                    "difficulty": t.difficulty.value,
                    "status": t.status.value,
                    "notes": t.notes,
                }
            )
        return rows

    def get_by_id(self, user_id: str, topic_id: str) -> Topic | None:
        t = self._store.topics.get(topic_id)
        return t if t and t.user_id == user_id else None

    def get_many_by_ids(self, user_id: str, topic_ids: list[str]) -> list[Topic]:
        return [t for tid in topic_ids if (t := self.get_by_id(user_id, tid)) is not None]

    def create(self, topic: Topic) -> Topic:
        self._store.topics[topic.id] = topic
        return topic

    def update(self, topic: Topic) -> Topic:
        self._store.topics[topic.id] = topic
        return topic

    def delete(self, user_id: str, topic_id: str) -> bool:
        t = self.get_by_id(user_id, topic_id)
        if not t:
            return False
        del self._store.topics[topic_id]
        return True


class InMemorySessionRepo:
    def __init__(self, store: InMemoryStore) -> None:
        self._store = store

    def list_in_window(self, user_id: str, *, start_utc: datetime, end_utc: datetime) -> list[StudySession]:
        return [
            self._hydrate(s)
            for s in self._store.sessions.values()
            if s.user_id == user_id and s.start_at < end_utc and s.end_at > start_utc
        ]

    def list_pending_google_sync(self, user_id: str) -> list[StudySession]:
        return [
            self._hydrate(s)
            for s in self._store.sessions.values()
            if s.user_id == user_id
            and s.sync_to_google_calendar
            and s.google_sync_status.value in {"pending", "error"}
        ]

    def get_by_id(self, user_id: str, session_id: str) -> StudySession | None:
        s = self._store.sessions.get(session_id)
        return self._hydrate(s) if s and s.user_id == user_id else None

    def create(self, session: StudySession) -> StudySession:
        self._store.sessions[session.id] = session
        return self._hydrate(session)

    def update(self, session: StudySession) -> StudySession:
        self._store.sessions[session.id] = session
        return self._hydrate(session)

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
        s = self._store.sessions[session_id]
        s.google_event_id = google_event_id
        from focus_calendar.domain.entities.study import GoogleSyncStatus

        s.google_sync_status = GoogleSyncStatus(sync_status)
        s.google_sync_error = sync_error
        s.google_synced_at = synced_at

    def delete(self, user_id: str, session_id: str) -> bool:
        if session_id in self._store.sessions and self._store.sessions[session_id].user_id == user_id:
            del self._store.sessions[session_id]
            return True
        return False

    def _hydrate(self, session: StudySession) -> StudySession:
        for alloc in session.allocations:
            topic = self._store.topics.get(alloc.topic_id)
            if topic:
                alloc.topic_title = topic.title
                alloc.source_url = topic.source_url
                track = self._store.tracks.get(topic.track_id)
                if track:
                    alloc.track_id = track.id
                    alloc.track_name = track.name
                    alloc.track_color = track.color
        return session


class InMemoryPomodoroRepo:
    def __init__(self, store: InMemoryStore) -> None:
        self._store = store

    def get_active(self, user_id: str) -> PomodoroLog | None:
        for log in self._store.pomodoros.values():
            if log.user_id == user_id and log.status in {PomodoroStatus.RUNNING, PomodoroStatus.PAUSED}:
                return log
        return None

    def get_by_id(self, user_id: str, log_id: str) -> PomodoroLog | None:
        log = self._store.pomodoros.get(log_id)
        return log if log and log.user_id == user_id else None

    def create(self, log: PomodoroLog) -> PomodoroLog:
        self._store.pomodoros[log.id] = log
        return log

    def update(self, log: PomodoroLog) -> PomodoroLog:
        self._store.pomodoros[log.id] = log
        return log

    def sum_focus_minutes_by_track(self, user_id: str, *, start_utc: datetime, end_utc: datetime) -> dict[str, int]:
        totals: dict[str, int] = {}
        for log in self._store.pomodoros.values():
            if (
                log.user_id == user_id
                and log.status in {PomodoroStatus.COMPLETED, PomodoroStatus.INTERRUPTED}
                and start_utc <= log.started_at < end_utc
            ):
                topic = self._store.topics.get(log.topic_id)
                if topic:
                    totals[topic.track_id] = totals.get(topic.track_id, 0) + log.actual_focus_minutes
        return totals

    def get_period_summary(self, user_id: str, *, start_utc: datetime, end_utc: datetime) -> dict[str, int]:
        focused = 0
        completed = 0
        for log in self._store.pomodoros.values():
            if log.user_id == user_id and start_utc <= log.started_at < end_utc:
                if log.status in {PomodoroStatus.COMPLETED, PomodoroStatus.INTERRUPTED}:
                    focused += log.actual_focus_minutes
                if log.status == PomodoroStatus.COMPLETED:
                    completed += 1
        return {"focused_minutes": focused, "completed_pomodoros": completed}

    def sum_focus_minutes_by_session_topics(self, user_id: str, session_ids: list[str]) -> dict[tuple[str, str], int]:
        totals: dict[tuple[str, str], int] = {}
        sid_set = set(session_ids)
        for log in self._store.pomodoros.values():
            if (
                log.user_id == user_id
                and log.session_id in sid_set
                and log.status in {PomodoroStatus.COMPLETED, PomodoroStatus.INTERRUPTED}
            ):
                key = (log.session_id, log.topic_id)
                totals[key] = totals.get(key, 0) + log.actual_focus_minutes
        return totals


def _build_test_app():
    store = InMemoryStore()
    profiles = InMemoryProfileRepo(store)
    google_conns = InMemoryGoogleRepo(store)
    tracks = InMemoryTrackRepo(store)
    topics = InMemoryTopicRepo(store)
    sessions = InMemorySessionRepo(store)
    pomodoros = InMemoryPomodoroRepo(store)
    calendar_client = FakeGoogleCalendarClient()
    cipher = FakeCipher()

    use_cases = AppUseCases(
        profiles=ProfileUseCases(
            profiles=profiles,
            google_connections=google_conns,
            calendar_client=calendar_client,
            cipher=cipher,
        ),
        tracks=TrackUseCases(tracks=tracks, pomodoros=pomodoros, profiles=profiles),
        topics=TopicUseCases(topics=topics, tracks=tracks),
        sessions=SessionUseCases(
            sessions=sessions,
            topics=topics,
            pomodoros=pomodoros,
            profiles=profiles,
            google_connections=google_conns,
            calendar_client=calendar_client,
            cipher=cipher,
        ),
        pomodoros=PomodoroUseCases(
            pomodoros=pomodoros,
            topics=topics,
            sessions=sessions,
            profiles=profiles,
        ),
        analytics=AnalyticsUseCases(
            profiles=profiles,
            tracks=tracks,
            topics=topics,
            sessions=sessions,
            pomodoros=pomodoros,
        ),
    )
    router = build_router(token_verifier=FakeTokenVerifier(), use_cases=use_cases)
    return router, calendar_client


def _req(method: str, path: str, body: dict[str, object] | None = None, *, token: str | None = "valid-token") -> HttpRequest:
    headers = {}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    raw = json.dumps(body).encode("utf-8") if body is not None else b""
    return HttpRequest(method=method, path=path, headers=headers, body_bytes=raw)


class EndToEndRouterAndServerTests(unittest.TestCase):
    def test_auth_and_full_study_flow_with_resilient_google_sync(self) -> None:
        router, calendar_client = _build_test_app()

        # 1. Public healthcheck vs protected endpoint
        self.assertEqual(router.dispatch(_req("GET", "/health", token=None)).status, 200)
        self.assertEqual(router.dispatch(_req("GET", "/api/tracks", token=None)).status, 401)

        # 2. Profile & Google Calendar connection
        me_resp = router.dispatch(_req("GET", "/api/me"))
        self.assertEqual(me_resp.status, 200)
        conn_resp = router.dispatch(
            _req("POST", "/api/google-calendar/connect", {"provider_refresh_token": "g-refresh-123"})
        )
        self.assertEqual(conn_resp.status, 200)
        self.assertTrue(conn_resp.body["google_calendar"]["connected"])

        # 3. Create track and 2 topics
        track_resp = router.dispatch(
            _req(
                "POST",
                "/api/tracks",
                {
                    "name": "42: Minishell",
                    "track_type": "project",
                    "color": "#3B82F6",
                    "weekly_goal_minutes": 600,
                },
            )
        )
        self.assertEqual(track_resp.status, 201)
        track_id = track_resp.body["id"]

        t1 = router.dispatch(
            _req(
                "POST",
                "/api/topics",
                {
                    "track_id": track_id,
                    "title": "Pipes e Redirecionamentos",
                    "source_url": "https://t.me/study/42",
                    "estimated_minutes": 20,
                },
            )
        ).body
        t2 = router.dispatch(
            _req(
                "POST",
                "/api/topics",
                {
                    "track_id": track_id,
                    "title": "Signals",
                    "estimated_minutes": 60,
                },
            )
        ).body

        # 4. Creating multi-topic session with mismatched allocation fails (400)
        now = (datetime.now(timezone.utc) + timedelta(hours=2)).replace(second=0, microsecond=0)
        bad_session = router.dispatch(
            _req(
                "POST",
                "/api/sessions",
                {
                    "start_at": now.isoformat(),
                    "end_at": (now + timedelta(minutes=120)).isoformat(),
                    "allocations": [
                        {"topic_id": t1["id"], "allocated_minutes": 50},
                        {"topic_id": t2["id"], "allocated_minutes": 50},
                    ],
                },
            )
        )
        self.assertEqual(bad_session.status, 400)

        # 5. Resilient sync: simulate Google API outage -> session still saves with sync_status='error'
        calendar_client.fail_next_create = True
        sess_resp = router.dispatch(
            _req(
                "POST",
                "/api/sessions",
                {
                    "start_at": now.isoformat(),
                    "end_at": (now + timedelta(minutes=120)).isoformat(),
                    "allocations": [
                        {"topic_id": t1["id"], "allocated_minutes": 60},
                        {"topic_id": t2["id"], "allocated_minutes": 60},
                    ],
                },
            )
        )
        self.assertEqual(sess_resp.status, 201)
        self.assertEqual(sess_resp.body["google_sync_status"], "error")
        session_id = sess_resp.body["id"]

        # 6. Resync heals pending/error sessions
        resync_resp = router.dispatch(_req("POST", "/api/google-calendar/resync"))
        self.assertEqual(resync_resp.status, 200)
        self.assertEqual(resync_resp.body["synced"], 1)
        self.assertEqual(len(calendar_client.events), 1)

        # 7. Pomodoro execution + conflict guard + wrap-up difficulty rating
        pomo_start = router.dispatch(
            _req(
                "POST",
                "/api/pomodoros/start",
                {"session_id": session_id, "topic_id": t1["id"], "planned_focus_minutes": 25},
            )
        )
        self.assertEqual(pomo_start.status, 201)
        log_id = pomo_start.body["id"]

        pomo_conflict = router.dispatch(
            _req("POST", "/api/pomodoros/start", {"topic_id": t2["id"], "planned_focus_minutes": 25})
        )
        self.assertEqual(pomo_conflict.status, 409)

        pomo_finish = router.dispatch(
            _req(
                "POST",
                f"/api/pomodoros/{log_id}/finish",
                {"completed": True, "topic_difficulty": "hard"},
            )
        )
        self.assertEqual(pomo_finish.status, 200)
        self.assertEqual(pomo_finish.body["actual_focus_minutes"], 25)

        # 8. Dashboard & Analytics reflect focused minutes and difficulty overflow (25 > 20)
        dash = router.dispatch(_req("GET", "/api/dashboard/today"))
        self.assertEqual(dash.status, 200)
        self.assertEqual(dash.body["today_focused_minutes"], 25)
        self.assertEqual(dash.body["difficulty_radar_top"][0]["topic_id"], t1["id"])
        self.assertEqual(dash.body["difficulty_radar_top"][0]["overflow_minutes"], 5)

        # 9. Deleting session removes Google Calendar event
        del_resp = router.dispatch(_req("DELETE", f"/api/sessions/{session_id}"))
        self.assertEqual(del_resp.status, 204)
        self.assertEqual(len(calendar_client.events), 0)

    def test_real_stdlib_http_server_handles_cors_and_requests(self) -> None:
        router, _ = _build_test_app()
        server = create_http_server(
            host="127.0.0.1",
            port=0,
            router=router,
            allowed_origins=("http://localhost:3000",),
        )
        port = server.server_address[1]
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with urlopen(f"http://127.0.0.1:{port}/health", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                self.assertEqual(json.loads(resp.read().decode("utf-8")), {"status": "ok"})

            head_request = Request(f"http://127.0.0.1:{port}/", method="HEAD")
            with urlopen(head_request, timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                self.assertEqual(resp.read(), b"")

            req = Request(
                f"http://127.0.0.1:{port}/api/me",
                headers={"Origin": "http://localhost:3000"},
            )
            with self.assertRaises(HTTPError) as ctx:
                urlopen(req, timeout=5)
            self.assertEqual(ctx.exception.code, 401)
            self.assertEqual(ctx.exception.headers.get("Access-Control-Allow-Origin"), "http://localhost:3000")
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)

    def test_server_ignores_broken_pipe_when_client_disconnects(self) -> None:
        router, _ = _build_test_app()
        handler_class = make_handler_class(router, allowed_origins=())
        handler = object.__new__(handler_class)
        handler.command = "GET"
        handler.headers = {}
        handler.send_response = Mock()
        handler.send_header = Mock()
        handler.end_headers = Mock()
        handler.wfile = Mock()
        handler.wfile.write.side_effect = BrokenPipeError()

        handler._write_response(HttpResponse(200, {"status": "ok"}))

        handler.wfile.write.assert_called_once()


class GoogleCalendarEventPayloadTests(unittest.TestCase):
    def test_calendar_events_include_email_and_popup_reminders(self) -> None:
        payload = CalendarEventPayload(
            summary="Estudar",
            description="Sessão de estudo",
            start_at=datetime(2026, 12, 14, 10, 0, tzinfo=timezone.utc),
            end_at=datetime(2026, 12, 14, 11, 0, tzinfo=timezone.utc),
            timezone="UTC",
        )

        body = HttpGoogleCalendarClient._to_google_event_body(payload)

        self.assertEqual(
            body["reminders"],
            {
                "useDefault": False,
                "overrides": [
                    {"method": "email", "minutes": 15},
                    {"method": "popup", "minutes": 15},
                ],
            },
        )


class SessionScheduleValidationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.router, _ = _build_test_app()
        track_response = self.router.dispatch(
            _req(
                "POST",
                "/api/tracks",
                {
                    "name": "Programação",
                    "track_type": "subject",
                    "color": "#3B82F6",
                    "weekly_goal_minutes": 300,
                },
            )
        )
        self.assertEqual(track_response.status, 201)
        topic_response = self.router.dispatch(
            _req(
                "POST",
                "/api/topics",
                {
                    "track_id": track_response.body["id"],
                    "title": "Algoritmos",
                    "estimated_minutes": 30,
                },
            )
        )
        self.assertEqual(topic_response.status, 201)
        self.topic_id = topic_response.body["id"]

    def create_session(self, start_at: datetime) -> HttpResponse:
        return self.router.dispatch(
            _req(
                "POST",
                "/api/sessions",
                {
                    "start_at": start_at.isoformat(),
                    "end_at": (start_at + timedelta(minutes=30)).isoformat(),
                    "allocations": [{"topic_id": self.topic_id, "allocated_minutes": 30}],
                    "sync_to_google_calendar": False,
                },
            )
        )

    def test_create_rejects_a_past_session(self) -> None:
        response = self.create_session(datetime.now(timezone.utc) - timedelta(hours=1))

        self.assertEqual(response.status, 400)
        self.assertEqual(response.body["error"]["code"], "validation_error")

    def test_create_requires_fifteen_minute_gap(self) -> None:
        first_start = datetime.now(timezone.utc) + timedelta(days=2)
        first = self.create_session(first_start)
        self.assertEqual(first.status, 201)

        too_soon = self.create_session(first_start + timedelta(minutes=44))
        self.assertEqual(too_soon.status, 400)
        self.assertEqual(too_soon.body["error"]["code"], "validation_error")

        valid_gap = self.create_session(first_start + timedelta(minutes=45))
        self.assertEqual(valid_gap.status, 201)

    def test_update_rejects_a_session_that_breaks_the_gap(self) -> None:
        first_start = datetime.now(timezone.utc) + timedelta(days=3)
        first = self.create_session(first_start)
        second = self.create_session(first_start + timedelta(minutes=45))
        self.assertEqual(first.status, 201)
        self.assertEqual(second.status, 201)

        collision = self.router.dispatch(
            _req(
                "PATCH",
                f"/api/sessions/{second.body['id']}",
                {
                    "start_at": (first_start + timedelta(minutes=40)).isoformat(),
                    "end_at": (first_start + timedelta(minutes=70)).isoformat(),
                },
            )
        )

        self.assertEqual(collision.status, 400)
        self.assertEqual(collision.body["error"]["code"], "validation_error")

    def test_session_can_be_marked_completed_without_rescheduling_it(self) -> None:
        created = self.create_session(datetime.now(timezone.utc) + timedelta(days=5))
        self.assertEqual(created.status, 201)

        completed = self.router.dispatch(
            _req(
                "PATCH",
                f"/api/sessions/{created.body['id']}",
                {"status": "completed"},
            )
        )

        self.assertEqual(completed.status, 200)
        self.assertEqual(completed.body["status"], "completed")


if __name__ == "__main__":
    unittest.main()
