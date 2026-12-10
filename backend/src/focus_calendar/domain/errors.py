"""Domain and application exception hierarchy mapped to HTTP status codes."""

from __future__ import annotations


class DomainError(Exception):
    """Base error for domain and application failures."""

    status_code: int = 400
    error_code: str = "domain_error"

    def __init__(self, message: str, *, error_code: str | None = None) -> None:
        super().__init__(message)
        self.message = message
        if error_code is not None:
            self.error_code = error_code


class ValidationError(DomainError):
    status_code = 400
    error_code = "validation_error"


class AuthenticationError(DomainError):
    status_code = 401
    error_code = "authentication_error"


class ForbiddenError(DomainError):
    status_code = 403
    error_code = "forbidden"


class NotFoundError(DomainError):
    status_code = 404
    error_code = "not_found"


class ConflictError(DomainError):
    status_code = 409
    error_code = "conflict"


class ExternalServiceError(DomainError):
    status_code = 502
    error_code = "external_service_error"
