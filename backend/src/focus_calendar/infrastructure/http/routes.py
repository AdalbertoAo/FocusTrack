"""HTTP endpoint bindings connecting REST routes to application use cases."""

from __future__ import annotations

from dataclasses import dataclass

from focus_calendar.application.ports.services import TokenVerifier
from focus_calendar.application.use_cases.analytics_use_cases import AnalyticsUseCases
from focus_calendar.application.use_cases.pomodoro_use_cases import PomodoroUseCases
from focus_calendar.application.use_cases.profile_use_cases import ProfileUseCases
from focus_calendar.application.use_cases.session_use_cases import SessionUseCases
from focus_calendar.application.use_cases.track_topic_use_cases import (
    TopicUseCases,
    TrackUseCases,
)
from focus_calendar.domain.errors import ValidationError
from focus_calendar.infrastructure.http.router import HttpRequest, HttpResponse, Router


@dataclass(frozen=True, slots=True)
class AppUseCases:
    profiles: ProfileUseCases
    tracks: TrackUseCases
    topics: TopicUseCases
    sessions: SessionUseCases
    pomodoros: PomodoroUseCases
    analytics: AnalyticsUseCases


def build_router(*, token_verifier: TokenVerifier, use_cases: AppUseCases) -> Router:
    router = Router(token_verifier=token_verifier)

    # Healthcheck & Root
    router.add(
        "GET",
        "/",
        lambda _req: HttpResponse(200, {"service": "FocusTrack API", "status": "ok", "health": "/health"}),
        require_auth=False,
    )
    router.add("GET", "/health", lambda _req: HttpResponse(200, {"status": "ok"}), require_auth=False)

    # Profile & Google Calendar connection
    router.add("GET", "/api/me", lambda req: HttpResponse(200, use_cases.profiles.get_me(req.identity)))  # type: ignore[arg-type]
    router.add(
        "PATCH",
        "/api/me",
        lambda req: HttpResponse(200, use_cases.profiles.update_settings(req.identity.user_id, req.json())),  # type: ignore[union-attr]
    )
    router.add(
        "POST",
        "/api/google-calendar/connect",
        lambda req: HttpResponse(200, use_cases.profiles.connect_google_calendar(req.identity, req.json())),  # type: ignore[arg-type]
    )
    router.add(
        "POST",
        "/api/google-calendar/resync",
        lambda req: HttpResponse(200, use_cases.sessions.resync_pending_sessions(req.identity.user_id)),  # type: ignore[union-attr]
    )

    # Study Tracks
    router.add(
        "GET",
        "/api/tracks",
        lambda req: HttpResponse(
            200,
            {"items": use_cases.tracks.list_tracks(req.identity.user_id, include_archived=req.query_bool("include_archived"))},  # type: ignore[union-attr]
        ),
    )
    router.add(
        "POST",
        "/api/tracks",
        lambda req: HttpResponse(201, use_cases.tracks.create_track(req.identity.user_id, req.json())),  # type: ignore[union-attr]
    )
    router.add(
        "GET",
        "/api/tracks/{track_id}",
        lambda req: HttpResponse(200, use_cases.tracks.get_track(req.identity.user_id, req.path_params["track_id"])),  # type: ignore[union-attr]
    )
    router.add(
        "PATCH",
        "/api/tracks/{track_id}",
        lambda req: HttpResponse(
            200,
            use_cases.tracks.update_track(req.identity.user_id, req.path_params["track_id"], req.json()),  # type: ignore[union-attr]
        ),
    )
    router.add(
        "DELETE",
        "/api/tracks/{track_id}",
        lambda req: _delete_track(use_cases, req),
    )

    # Topics
    router.add(
        "GET",
        "/api/topics",
        lambda req: HttpResponse(
            200,
            {
                "items": use_cases.topics.list_topics(
                    req.identity.user_id,  # type: ignore[union-attr]
                    track_id=req.query_one("track_id"),
                    status=req.query_one("status"),
                    difficulty=req.query_one("difficulty"),
                    only_difficult=req.query_bool("only_difficult"),
                )
            },
        ),
    )
    router.add(
        "POST",
        "/api/topics",
        lambda req: HttpResponse(201, use_cases.topics.create_topic(req.identity.user_id, req.json())),  # type: ignore[union-attr]
    )
    router.add(
        "PATCH",
        "/api/topics/{topic_id}",
        lambda req: HttpResponse(
            200,
            use_cases.topics.update_topic(req.identity.user_id, req.path_params["topic_id"], req.json()),  # type: ignore[union-attr]
        ),
    )
    router.add(
        "DELETE",
        "/api/topics/{topic_id}",
        lambda req: _delete_topic(use_cases, req),
    )

    # Study Sessions
    router.add("GET", "/api/sessions", lambda req: _list_sessions(use_cases, req))
    router.add(
        "POST",
        "/api/sessions",
        lambda req: HttpResponse(201, use_cases.sessions.create_session(req.identity.user_id, req.json())),  # type: ignore[union-attr]
    )
    router.add(
        "GET",
        "/api/sessions/{session_id}",
        lambda req: HttpResponse(200, use_cases.sessions.get_session(req.identity.user_id, req.path_params["session_id"])),  # type: ignore[union-attr]
    )
    router.add(
        "PATCH",
        "/api/sessions/{session_id}",
        lambda req: HttpResponse(
            200,
            use_cases.sessions.update_session(req.identity.user_id, req.path_params["session_id"], req.json()),  # type: ignore[union-attr]
        ),
    )
    router.add(
        "DELETE",
        "/api/sessions/{session_id}",
        lambda req: _delete_session(use_cases, req),
    )

    # Pomodoros
    router.add(
        "GET",
        "/api/pomodoros/active",
        lambda req: HttpResponse(200, {"active": use_cases.pomodoros.get_active(req.identity.user_id)}),  # type: ignore[union-attr]
    )
    router.add(
        "POST",
        "/api/pomodoros/start",
        lambda req: HttpResponse(201, use_cases.pomodoros.start(req.identity.user_id, req.json())),  # type: ignore[union-attr]
    )
    router.add(
        "POST",
        "/api/pomodoros/{log_id}/pause",
        lambda req: HttpResponse(200, use_cases.pomodoros.pause(req.identity.user_id, req.path_params["log_id"])),  # type: ignore[union-attr]
    )
    router.add(
        "POST",
        "/api/pomodoros/{log_id}/resume",
        lambda req: HttpResponse(200, use_cases.pomodoros.resume(req.identity.user_id, req.path_params["log_id"])),  # type: ignore[union-attr]
    )
    router.add(
        "POST",
        "/api/pomodoros/{log_id}/finish",
        lambda req: HttpResponse(
            200,
            use_cases.pomodoros.finish(req.identity.user_id, req.path_params["log_id"], req.json()),  # type: ignore[union-attr]
        ),
    )
    router.add(
        "POST",
        "/api/pomodoros/{log_id}/cancel",
        lambda req: HttpResponse(200, use_cases.pomodoros.cancel(req.identity.user_id, req.path_params["log_id"])),  # type: ignore[union-attr]
    )

    # Dashboard & Analytics
    router.add(
        "GET",
        "/api/dashboard/today",
        lambda req: HttpResponse(200, use_cases.analytics.get_dashboard_today(req.identity.user_id)),  # type: ignore[union-attr]
    )
    router.add("GET", "/api/analytics", lambda req: _get_analytics(use_cases, req))

    return router


def _delete_track(use_cases: AppUseCases, req: HttpRequest) -> HttpResponse:
    use_cases.tracks.delete_track(req.identity.user_id, req.path_params["track_id"])  # type: ignore[union-attr]
    return HttpResponse(204)


def _delete_topic(use_cases: AppUseCases, req: HttpRequest) -> HttpResponse:
    use_cases.topics.delete_topic(req.identity.user_id, req.path_params["topic_id"])  # type: ignore[union-attr]
    return HttpResponse(204)


def _delete_session(use_cases: AppUseCases, req: HttpRequest) -> HttpResponse:
    use_cases.sessions.delete_session(req.identity.user_id, req.path_params["session_id"])  # type: ignore[union-attr]
    return HttpResponse(204)


def _list_sessions(use_cases: AppUseCases, req: HttpRequest) -> HttpResponse:
    start_iso = req.query_one("from")
    end_iso = req.query_one("to")
    if not start_iso or not end_iso:
        raise ValidationError("Query parameters 'from' and 'to' (ISO-8601) are required.")
    items = use_cases.sessions.list_sessions(
        req.identity.user_id,  # type: ignore[union-attr]
        start_iso=start_iso,
        end_iso=end_iso,
    )
    return HttpResponse(200, {"items": items})


def _get_analytics(use_cases: AppUseCases, req: HttpRequest) -> HttpResponse:
    raw_offset = req.query_one("week_offset", "0") or "0"
    try:
        week_offset = int(raw_offset)
    except ValueError as exc:
        raise ValidationError("'week_offset' must be an integer.") from exc
    data = use_cases.analytics.get_weekly_analytics(req.identity.user_id, week_offset=week_offset)  # type: ignore[union-attr]
    return HttpResponse(200, data)
