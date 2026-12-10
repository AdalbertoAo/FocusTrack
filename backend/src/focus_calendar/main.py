"""Composition root and entrypoint for the FocusTrack pure Python backend."""

from __future__ import annotations

import logging
import sys
from pathlib import Path

from focus_calendar.application.use_cases.analytics_use_cases import AnalyticsUseCases
from focus_calendar.application.use_cases.pomodoro_use_cases import PomodoroUseCases
from focus_calendar.application.use_cases.profile_use_cases import ProfileUseCases
from focus_calendar.application.use_cases.session_use_cases import SessionUseCases
from focus_calendar.application.use_cases.track_topic_use_cases import TopicUseCases, TrackUseCases
from focus_calendar.config import Settings
from focus_calendar.infrastructure.auth.supabase_jwt import SupabaseJwtVerifier
from focus_calendar.infrastructure.auth.token_cipher import FernetTokenCipher
from focus_calendar.infrastructure.calendar.google_calendar_client import HttpGoogleCalendarClient
from focus_calendar.infrastructure.db.postgres import PostgresDatabase
from focus_calendar.infrastructure.db.repositories import (
    PostgresGoogleConnectionRepository,
    PostgresPomodoroLogRepository,
    PostgresStudySessionRepository,
    PostgresStudyTrackRepository,
    PostgresTopicRepository,
    PostgresUserProfileRepository,
)
from focus_calendar.infrastructure.http.routes import AppUseCases, build_router
from focus_calendar.infrastructure.http.server import run_http_server


def create_app_router(settings: Settings):
    """Wire all repositories, external adapters, use cases, and HTTP routes."""
    db = PostgresDatabase(settings.database_url)
    profiles = PostgresUserProfileRepository(db)
    google_connections = PostgresGoogleConnectionRepository(db)
    tracks = PostgresStudyTrackRepository(db)
    topics = PostgresTopicRepository(db)
    sessions = PostgresStudySessionRepository(db)
    pomodoros = PostgresPomodoroLogRepository(db)

    cipher = FernetTokenCipher(settings.token_encryption_key)
    calendar_client = HttpGoogleCalendarClient(
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
    )
    verifier = SupabaseJwtVerifier(
        supabase_url=settings.supabase_url,
        audience=settings.supabase_jwt_audience,
        jwt_secret=settings.supabase_jwt_secret,
    )

    use_cases = AppUseCases(
        profiles=ProfileUseCases(
            profiles=profiles,
            google_connections=google_connections,
            calendar_client=calendar_client,
            cipher=cipher,
            default_calendar_name=settings.google_calendar_name,
        ),
        tracks=TrackUseCases(tracks=tracks, pomodoros=pomodoros, profiles=profiles),
        topics=TopicUseCases(topics=topics, tracks=tracks),
        sessions=SessionUseCases(
            sessions=sessions,
            topics=topics,
            pomodoros=pomodoros,
            profiles=profiles,
            google_connections=google_connections,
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
    return build_router(token_verifier=verifier, use_cases=use_cases)


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    backend_root = Path(__file__).resolve().parents[2]
    settings = Settings.from_env(backend_root / ".env")
    router = create_app_router(settings)
    run_http_server(
        host=settings.host,
        port=settings.port,
        router=router,
        allowed_origins=settings.cors_allowed_origins,
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Startup error: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc
