"""Application configuration loaded from environment variables and `.env`."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def load_dotenv(env_path: Path) -> None:
    """Populate `os.environ` with values from a `.env` file if present.

    Existing process environment variables take precedence over `.env` entries.
    """
    if not env_path.exists() or not env_path.is_file():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        if key and key not in os.environ:
            os.environ[key] = value


@dataclass(frozen=True, slots=True)
class Settings:
    """Immutable runtime configuration for the backend service."""

    app_env: str
    host: str
    port: int
    cors_allowed_origins: tuple[str, ...]
    database_url: str
    supabase_url: str
    supabase_jwt_audience: str
    supabase_jwt_secret: str | None
    google_client_id: str
    google_client_secret: str
    google_calendar_name: str
    token_encryption_key: str

    @classmethod
    def from_env(cls, env_file: Path | None = None) -> "Settings":
        """Load and validate configuration from environment variables."""
        if env_file is not None:
            load_dotenv(env_file)

        origins_raw = os.environ.get("CORS_ALLOWED_ORIGINS", "http://localhost:3000")
        origins = tuple(o.strip() for o in origins_raw.split(",") if o.strip())

        required = {
            "DATABASE_URL": os.environ.get("DATABASE_URL", "").strip(),
            "SUPABASE_URL": os.environ.get("SUPABASE_URL", "").strip().rstrip("/"),
            "TOKEN_ENCRYPTION_KEY": os.environ.get("TOKEN_ENCRYPTION_KEY", "").strip(),
        }
        missing = [name for name, val in required.items() if not val]
        if missing:
            raise RuntimeError(f"Missing required environment variables: {', '.join(missing)}")

        jwt_secret = os.environ.get("SUPABASE_JWT_SECRET", "").strip() or None

        return cls(
            app_env=os.environ.get("APP_ENV", "development").strip(),
            host=os.environ.get("HOST", "127.0.0.1").strip(),
            port=int(os.environ.get("PORT", "8000").strip()),
            cors_allowed_origins=origins,
            database_url=required["DATABASE_URL"],
            supabase_url=required["SUPABASE_URL"],
            supabase_jwt_audience=os.environ.get("SUPABASE_JWT_AUDIENCE", "authenticated").strip(),
            supabase_jwt_secret=jwt_secret,
            google_client_id=os.environ.get("GOOGLE_CLIENT_ID", "").strip(),
            google_client_secret=os.environ.get("GOOGLE_CLIENT_SECRET", "").strip(),
            google_calendar_name=os.environ.get("GOOGLE_CALENDAR_NAME", "Estudos").strip() or "Estudos",
            token_encryption_key=required["TOKEN_ENCRYPTION_KEY"],
        )
