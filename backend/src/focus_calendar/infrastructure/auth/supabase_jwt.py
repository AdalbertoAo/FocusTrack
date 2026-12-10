"""Supabase Auth JWT verification supporting both JWKS (ES256/RS256) and legacy HS256."""

from __future__ import annotations

from typing import Any

from focus_calendar.application.ports.services import AuthIdentity
from focus_calendar.domain.errors import AuthenticationError


class SupabaseJwtVerifier:
    """Verifies Bearer JWTs issued by Supabase Auth."""

    def __init__(
        self,
        *,
        supabase_url: str,
        audience: str = "authenticated",
        jwt_secret: str | None = None,
    ) -> None:
        try:
            import jwt
            from jwt import PyJWKClient
        except ImportError as exc:  # pragma: no cover - runtime dependency check
            raise RuntimeError("The 'PyJWT[crypto]' package is required for JWT verification.") from exc

        self._jwt = jwt
        self._supabase_url = supabase_url.rstrip("/")
        self._issuer = f"{self._supabase_url}/auth/v1"
        self._audience = audience
        self._jwt_secret = jwt_secret
        self._jwk_client = PyJWKClient(
            f"{self._issuer}/.well-known/jwks.json",
            cache_keys=True,
            lifespan=3600,
        )

    def verify(self, token: str) -> AuthIdentity:
        if not token or not token.strip():
            raise AuthenticationError("Missing bearer token.")

        try:
            header = self._jwt.get_unverified_header(token)
            alg = str(header.get("alg", ""))

            if alg.startswith("HS"):
                if not self._jwt_secret:
                    raise AuthenticationError("Server missing SUPABASE_JWT_SECRET for HS256 token.")
                signing_key: Any = self._jwt_secret
                algorithms = [alg]
            else:
                signing_key = self._jwk_client.get_signing_key_from_jwt(token).key
                algorithms = [alg] if alg else ["ES256", "RS256"]

            claims = self._jwt.decode(
                token,
                signing_key,
                algorithms=algorithms,
                audience=self._audience,
                issuer=self._issuer,
            )
        except AuthenticationError:
            raise
        except Exception as exc:
            raise AuthenticationError(f"Invalid or expired authentication token: {exc}") from exc

        user_id = str(claims.get("sub", "")).strip()
        if not user_id:
            raise AuthenticationError("Token missing 'sub' claim.")

        email = str(claims.get("email", "")).strip()
        user_meta = claims.get("user_metadata")
        full_name: str | None = None
        if isinstance(user_meta, dict):
            raw_name = user_meta.get("full_name") or user_meta.get("name")
            if isinstance(raw_name, str) and raw_name.strip():
                full_name = raw_name.strip()

        return AuthIdentity(user_id=user_id, email=email, full_name=full_name)
