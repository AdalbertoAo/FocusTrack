"""Lightweight framework-free HTTP router, request/response models, and error mapper."""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import parse_qs

from focus_calendar.application.ports.services import AuthIdentity, TokenVerifier
from focus_calendar.domain.errors import AuthenticationError, DomainError, ValidationError

logger = logging.getLogger(__name__)

_PARAM_PATTERN = re.compile(r"\{([a-zA-Z_][a-zA-Z0-9_]*)\}")


@dataclass(slots=True)
class HttpRequest:
    method: str
    path: str
    query_params: dict[str, list[str]] = field(default_factory=dict)
    headers: dict[str, str] = field(default_factory=dict)
    body_bytes: bytes = b""
    path_params: dict[str, str] = field(default_factory=dict)
    identity: AuthIdentity | None = None

    def query_one(self, key: str, default: str | None = None) -> str | None:
        values = self.query_params.get(key)
        if not values:
            return default
        return values[0]

    def query_bool(self, key: str, default: bool = False) -> bool:
        val = self.query_one(key)
        if val is None:
            return default
        return val.strip().lower() in {"1", "true", "yes"}

    def json(self) -> dict[str, Any]:
        if not self.body_bytes:
            return {}
        try:
            parsed = json.loads(self.body_bytes.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValidationError("Request body must be valid UTF-8 JSON.") from exc
        if not isinstance(parsed, dict):
            raise ValidationError("JSON request body must be an object.")
        return parsed


@dataclass(frozen=True, slots=True)
class HttpResponse:
    status: int
    body: Any = None
    headers: dict[str, str] = field(default_factory=dict)

    def to_bytes(self) -> bytes:
        if self.body is None:
            return b""
        return json.dumps(self.body, ensure_ascii=False).encode("utf-8")


RouteHandler = Callable[[HttpRequest], HttpResponse]


@dataclass(frozen=True, slots=True)
class _RouteEntry:
    method: str
    regex: re.Pattern[str]
    handler: RouteHandler
    require_auth: bool


def _compile_path(pattern: str) -> re.Pattern[str]:
    escaped = _PARAM_PATTERN.sub(r"(?P<\1>[^/]+)", pattern.rstrip("/") or "/")
    return re.compile(f"^{escaped}$")


class Router:
    """Regex-based HTTP router with built-in auth middleware and domain error handling."""

    def __init__(self, *, token_verifier: TokenVerifier) -> None:
        self._token_verifier = token_verifier
        self._routes: list[_RouteEntry] = []

    def add(
        self,
        method: str,
        pattern: str,
        handler: RouteHandler,
        *,
        require_auth: bool = True,
    ) -> None:
        self._routes.append(
            _RouteEntry(
                method=method.upper(),
                regex=_compile_path(pattern),
                handler=handler,
                require_auth=require_auth,
            )
        )

    def dispatch(self, request: HttpRequest) -> HttpResponse:
        normalized_path = request.path.rstrip("/") or "/"
        method = request.method.upper()

        matched_other_method = False
        for entry in self._routes:
            match = entry.regex.match(normalized_path)
            if not match:
                continue
            if entry.method != method:
                matched_other_method = True
                continue

            request.path_params = match.groupdict()
            try:
                if entry.require_auth:
                    token = _extract_bearer_token(request.headers)
                    request.identity = self._token_verifier.verify(token)
                return entry.handler(request)
            except DomainError as exc:
                return HttpResponse(
                    status=exc.status_code,
                    body={"error": {"code": exc.error_code, "message": exc.message}},
                )
            except Exception:
                logger.exception("Unhandled exception while handling %s %s", method, normalized_path)
                return HttpResponse(
                    status=500,
                    body={"error": {"code": "internal_error", "message": "Internal server error."}},
                )

        if matched_other_method:
            return HttpResponse(
                status=405,
                body={"error": {"code": "method_not_allowed", "message": "Method not allowed."}},
            )
        return HttpResponse(
            status=404,
            body={"error": {"code": "not_found", "message": "Route not found."}},
        )


def parse_query(query_string: str) -> dict[str, list[str]]:
    return parse_qs(query_string, keep_blank_values=False)


def _extract_bearer_token(headers: dict[str, str]) -> str:
    auth_header = ""
    for k, v in headers.items():
        if k.lower() == "authorization":
            auth_header = v
            break
    if not auth_header.lower().startswith("bearer "):
        raise AuthenticationError("Missing or malformed Authorization header.")
    token = auth_header[7:].strip()
    if not token:
        raise AuthenticationError("Empty bearer token.")
    return token
