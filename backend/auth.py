import logging
from functools import lru_cache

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
    return create_client(
        settings.supabase_url,
        settings.supabase_key,
        options=SyncClientOptions(
            postgrest_client_timeout=30,
            storage_client_timeout=30,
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

    # --- Try local JWKS-based verification first (asymmetric keys) ---
    try:
        jwks_client = _get_jwks_client()
        signing_key = jwks_client.get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=_ALGORITHMS,
            audience="authenticated",
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except (jwt.InvalidTokenError, jwt.exceptions.PyJWKClientError, jwt.exceptions.PyJWKSetError) as e:
        # JWKS verification failed — try HS256 with the configured JWT secret
        settings = get_settings()
        if settings.supabase_jwt_secret:
            try:
                payload = jwt.decode(
                    token,
                    settings.supabase_jwt_secret,
                    algorithms=["HS256"],
                    audience="authenticated",
                )
            except jwt.ExpiredSignatureError:
                raise HTTPException(status_code=401, detail="Token has expired")
            except jwt.InvalidTokenError:
                raise HTTPException(status_code=401, detail="Invalid token")
        else:
            # Last resort: remote Supabase auth
            logger.warning("JWKS verification failed: %s — falling back to remote auth", e)
            client = get_supabase_client()
            try:
                response = client.auth.get_user(token)
            except Exception:
                raise HTTPException(status_code=401, detail="Invalid token")
            if response.user is None:
                raise HTTPException(status_code=401, detail="Invalid or expired token")
            return response.user

    user_id = payload.get("sub")
    email = payload.get("email", "")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    _app_meta = payload.get("app_metadata") or {}

    class _User:
        def __init__(self, id: str, email: str):
            self.id = id
            self.email = email
            self.email_confirmed_at = payload.get("email_confirmed_at")
            # app_metadata is set server-side by Supabase (not editable by users).
            # Contains is_admin and provider info.
            self.app_metadata: dict = _app_meta

    return _User(id=user_id, email=email)
