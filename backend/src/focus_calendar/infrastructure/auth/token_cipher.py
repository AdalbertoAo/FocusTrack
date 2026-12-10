"""Symmetric at-rest encryption adapter for OAuth refresh tokens."""

from __future__ import annotations

from focus_calendar.domain.errors import ExternalServiceError


class FernetTokenCipher:
    """Encrypts and decrypts OAuth refresh tokens using Fernet (AES-128-CBC + HMAC)."""

    def __init__(self, key: str) -> None:
        try:
            from cryptography.fernet import Fernet
        except ImportError as exc:  # pragma: no cover - runtime dependency check
            raise RuntimeError("The 'cryptography' package is required for token encryption.") from exc

        try:
            self._fernet = Fernet(key.encode("utf-8"))
        except Exception as exc:
            raise ValueError("TOKEN_ENCRYPTION_KEY must be a valid 32-byte urlsafe base64 Fernet key.") from exc

    def encrypt(self, plaintext: str) -> str:
        return self._fernet.encrypt(plaintext.encode("utf-8")).decode("utf-8")

    def decrypt(self, ciphertext: str) -> str:
        try:
            return self._fernet.decrypt(ciphertext.encode("utf-8")).decode("utf-8")
        except Exception as exc:
            raise ExternalServiceError("Stored Google Calendar credentials could not be decrypted.") from exc
