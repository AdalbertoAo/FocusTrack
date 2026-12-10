"""PostgreSQL connection and transaction helper using psycopg 3."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any


class PostgresDatabase:
    """Thin connection factory compatible with Supabase Session and Transaction Poolers."""

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    @contextmanager
    def connection(self) -> Iterator[Any]:
        try:
            import psycopg
            from psycopg.rows import dict_row
        except ImportError as exc:  # pragma: no cover - runtime dependency check
            raise RuntimeError("The 'psycopg[binary]' package is required for database access.") from exc

        # prepare_threshold=None disables server-side prepared statements for PgBouncer compatibility.
        conn = psycopg.connect(
            self._database_url,
            row_factory=dict_row,
            prepare_threshold=None,
            autocommit=True,
        )
        try:
            yield conn
        finally:
            conn.close()

    @contextmanager
    def transaction(self) -> Iterator[Any]:
        try:
            import psycopg
            from psycopg.rows import dict_row
        except ImportError as exc:  # pragma: no cover - runtime dependency check
            raise RuntimeError("The 'psycopg[binary]' package is required for database access.") from exc

        conn = psycopg.connect(
            self._database_url,
            row_factory=dict_row,
            prepare_threshold=None,
            autocommit=False,
        )
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
