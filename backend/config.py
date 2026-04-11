from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_ENV_FILE = Path(__file__).resolve().parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    app_env: str = "development"
    app_debug: bool = True
    app_version: str = "0.1.0"

    # API — CORS (comma-separated list of allowed origins)
    cors_origins: str = "http://localhost:5173"

    # Supabase (Phase 2+)
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_service_role_key: str = ""
    supabase_secret_key: str = ""

    @property
    def supabase_key(self) -> str:
        """Resolve the Supabase service key from either env var name."""
        return self.supabase_service_role_key or self.supabase_secret_key

    # Redis / arq worker queue (Phase 4+)
    redis_url: str = "redis://localhost:6379"

    # Tigris — S3-compatible object storage (Phase 3+)
    tigris_access_key_id: str = ""
    tigris_secret_access_key: str = ""
    tigris_endpoint_url: str 
    tigris_bucket_name: str 

    # OpenAI (Phase 4+)
    openai_api_key: str = ""
    openai_chat_model: str 
    openai_embedding_model: str 
    openai_embedding_dimensions: int = 1536

    # Direct Postgres connection (for vector search)
    database_url: str = ""

    # OAuth connectors (Phase 6)
    google_client_id: str = ""
    google_client_secret: str = ""
    dropbox_app_key: str = ""
    dropbox_app_secret: str = ""
    onedrive_client_id: str = ""
    onedrive_client_secret: str = ""

    # Integration services (Phase 9)
    oauth_encryption_key: str = ""
    whatsapp_sidecar_url: str = "http://localhost:3001"
    webhook_base_url: str = ""
    # Token appended as ?token=<value> to Google Pub/Sub push subscription URL;
    # verified on every incoming push notification.  Leave empty to skip
    # verification in local development.
    pubsub_verification_token: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
