import logging
from functools import lru_cache

import httpx
import jwt
from jwt import PyJWKClient
from fastapi import HTTPException, Request
from pydantic import BaseModel
from supabase import create_client, Client
from supabase.lib.client_options import SyncClientOptions

from backend.config import get_settings

logger = logging.getLogger(__name__)

# Supported algorithms for Supabase JWT signing keys
_ALGORITHMS = ["ES256", "RS256", "EdDSA", "HS256"]


class UserInfo(BaseModel):
    id: str
    email: str
    email_confirmed_at: str | None = None


@lru_cache
def get_supabase_client() -> Client:
    settings = get_settings()
    # Custom httpx transport with a keepalive_expiry shorter than the typical
    # 30s idle timeout of intermediary proxies (Caddy, Docker NAT, etc.).
    # Without this, a connection idle for >30s gets silently dropped by the
    # proxy, httpx tries to reuse it, and the request hangs for 3-5s waiting
    # for the OS TCP timeout before failing and opening a fresh connection.
    http_client = httpx.Client(
        limits=httpx.Limits(
            max_keepalive_connections=5,
            max_connections=10,
            keepalive_expiry=20,
        ),
    )
    return create_client(
        settings.supabase_url,
        settings.supabase_key,
        options=SyncClientOptions(
            postgrest_client_timeout=30,
            storage_client_timeout=30,
            httpx_client=http_client,
        ),
    )


@lru_cache
def _get_jwks_client() -> PyJWKClient:
    """JWKS client that fetches public keys from Supabase's discovery endpoint.

    PyJWKClient caches keys in memory (default 300s / 5 min).
    """
    settings = get_settings()
    jwks_url = f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
    return PyJWKClient(jwks_url, cache_jwk_set=True, lifespan=300)


async def get_current_user(request: Request):
    auth_header = request.headers.get("authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid authorization header",
        )
    token = auth_header.split(" ", 1)[1]

    settings = get_settings()

    # ── Fast path: local HS256 verification (no network, no I/O) ──────────
    # Self-hosted Supabase uses HS256 by default. Trying this first avoids a
    # synchronous JWKS network fetch that would block the event loop thread.
    # If the token uses an asymmetric algorithm (ES256/RS256 for Supabase Cloud)
    # the decode will raise InvalidTokenError and we fall through to JWKS.
    if settings.supabase_jwt_secret:
        try:
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
            # HS256 verification succeeded — build user and return immediately.
            return _build_user(payload)
        except jwt.ExpiredSignatureError as exc:
            raise HTTPException(status_code=401, detail="Token has expired") from exc
        except jwt.InvalidTokenError:
            pass  # asymmetric token — fall through to JWKS

    # ── Fallback: JWKS-based verification (asymmetric keys / Supabase Cloud) ──
    try:
        jwks_client = _get_jwks_client()
        signing_key = jwks_client.get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=_ALGORITHMS,
            audience="authenticated",
        )
        return _build_user(payload)
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=401, detail="Token has expired") from exc
    except (jwt.InvalidTokenError, jwt.exceptions.PyJWKClientError, jwt.exceptions.PyJWKSetError) as e:
        # Last resort: remote Supabase auth API
        logger.warning("JWKS verification failed: %s — falling back to remote auth", e)
        client = get_supabase_client()
        try:
            response = client.auth.get_user(token)
        except Exception as exc:
            raise HTTPException(status_code=401, detail="Invalid token") from exc
        if response.user is None:
            raise HTTPException(status_code=401, detail="Invalid or expired token") from e
        return response.user


def _build_user(payload: dict):
    """Construct a user object from a decoded JWT payload."""
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    _app_meta = payload.get("app_metadata") or {}

    class _User:
        def __init__(self, user_id: str, email: str):
            self.id = user_id
            self.email = email
            self.email_confirmed_at = payload.get("email_confirmed_at")
            self.app_metadata: dict = _app_meta

    return _User(user_id=user_id, email=payload.get("email", ""))
