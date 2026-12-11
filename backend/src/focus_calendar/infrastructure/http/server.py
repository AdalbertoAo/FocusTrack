"""Standard-library ThreadingHTTPServer adapter with CORS and graceful shutdown."""

from __future__ import annotations

import logging
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlsplit

from focus_calendar.infrastructure.http.router import HttpRequest, HttpResponse, Router, parse_query

logger = logging.getLogger(__name__)

MAX_BODY_BYTES = 1024 * 1024  # 1 MiB


def make_handler_class(router: Router, *, allowed_origins: tuple[str, ...]) -> type[BaseHTTPRequestHandler]:
    """Build a request handler class bound to a Router instance."""

    class FocusRequestHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def do_OPTIONS(self) -> None:  # noqa: N802
            self._send_cors_preflight()

        def do_GET(self) -> None:  # noqa: N802
            self._handle("GET")

        def do_HEAD(self) -> None:  # noqa: N802
            self._handle("GET")

        def do_POST(self) -> None:  # noqa: N802
            self._handle("POST")

        def do_PATCH(self) -> None:  # noqa: N802
            self._handle("PATCH")

        def do_PUT(self) -> None:  # noqa: N802
            self._handle("PUT")

        def do_DELETE(self) -> None:  # noqa: N802
            self._handle("DELETE")

        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            logger.info("%s - %s", self.address_string(), format % args)

        def _handle(self, method: str) -> None:
            parsed_url = urlsplit(self.path)
            body_bytes = self._read_body()
            if body_bytes is None:
                return

            req = HttpRequest(
                method=method,
                path=parsed_url.path,
                query_params=parse_query(parsed_url.query),
                headers={k: v for k, v in self.headers.items()},
                body_bytes=body_bytes,
            )
            resp = router.dispatch(req)
            self._write_response(resp)

        def _read_body(self) -> bytes | None:
            raw_len = self.headers.get("Content-Length")
            if not raw_len:
                return b""
            try:
                length = int(raw_len)
            except ValueError:
                self._write_response(
                    HttpResponse(400, {"error": {"code": "invalid_content_length", "message": "Invalid Content-Length."}})
                )
                return None
            if length < 0:
                self._write_response(
                    HttpResponse(400, {"error": {"code": "invalid_content_length", "message": "Negative Content-Length."}})
                )
                return None
            if length > MAX_BODY_BYTES:
                self._write_response(
                    HttpResponse(413, {"error": {"code": "payload_too_large", "message": "Payload exceeds 1 MiB limit."}})
                )
                return None
            return self.rfile.read(length) if length > 0 else b""

        def _cors_origin(self) -> str | None:
            origin = self.headers.get("Origin")
            if not origin:
                return None
            if "*" in allowed_origins:
                return origin
            if origin in allowed_origins:
                return origin
            return None

        def _append_cors_headers(self) -> None:
            allowed = self._cors_origin()
            if allowed:
                self.send_header("Access-Control-Allow-Origin", allowed)
                self.send_header("Vary", "Origin")
                self.send_header("Access-Control-Allow-Credentials", "true")
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS")

        def _send_cors_preflight(self) -> None:
            self.send_response(204)
            self._append_cors_headers()
            self.send_header("Content-Length", "0")
            self.end_headers()

        def _write_response(self, resp: HttpResponse) -> None:
            payload = resp.to_bytes()
            self.send_response(resp.status)
            self._append_cors_headers()
            if resp.body is not None:
                self.send_header("Content-Type", "application/json; charset=utf-8")
            for k, v in resp.headers.items():
                self.send_header(k, v)
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            if payload and self.command != "HEAD":
                try:
                    self.wfile.write(payload)
                except (BrokenPipeError, ConnectionResetError):
                    logger.debug("Client disconnected before the response body was sent.")

    return FocusRequestHandler


def create_http_server(
    *,
    host: str,
    port: int,
    router: Router,
    allowed_origins: tuple[str, ...],
) -> ThreadingHTTPServer:
    """Create a configured ThreadingHTTPServer without starting the accept loop."""
    handler_cls = make_handler_class(router, allowed_origins=allowed_origins)
    ThreadingHTTPServer.allow_reuse_address = True
    return ThreadingHTTPServer((host, port), handler_cls)


def run_http_server(
    *,
    host: str,
    port: int,
    router: Router,
    allowed_origins: tuple[str, ...],
) -> None:
    server = create_http_server(host=host, port=port, router=router, allowed_origins=allowed_origins)
    logger.info("FocusTrack API listening on http://%s:%s", host, port)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        logger.info("Shutting down HTTP server...")
    finally:
        server.server_close()
