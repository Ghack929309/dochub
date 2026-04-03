from functools import lru_cache

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel
from supabase import create_client, Client
from supabase.lib.client_options import ClientOptions

from backend.config import get_settings


class UserInfo(BaseModel):
    id: str
    email: str
    email_confirmed_at: str | None = None


@lru_cache
def get_supabase_client() -> Client:
    settings = get_settings()
    return create_client(
        settings.supabase_url,
        settings.supabase_service_role_key,
        options=ClientOptions(
            auto_refresh_token=False,
            persist_session=False,
        ),
    )


async def get_current_user(request: Request):
    auth_header = request.headers.get("authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid authorization header",
        )
    token = auth_header.split(" ", 1)[1]
    client = get_supabase_client()
    response = client.auth.get_user(token)
    if response.user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return response.user
