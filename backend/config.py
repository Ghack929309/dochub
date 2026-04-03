from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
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

    # Redis / arq worker queue (Phase 4+)
    redis_url: str = "redis://localhost:6379"

    # Tigris — S3-compatible object storage (Phase 3+)
    tigris_access_key_id: str = ""
    tigris_secret_access_key: str = ""
    tigris_endpoint_url: str = "https://fly.storage.tigris.dev"
    tigris_bucket_name: str = "docorganizer-docs"

    # OpenAI (Phase 4+)
    openai_api_key: str = ""
    openai_chat_model: str = "gpt-4o"
    openai_embedding_model: str = "text-embedding-3-small"

    # OAuth connectors (Phase 6)
    google_client_id: str = ""
    google_client_secret: str = ""
    dropbox_app_key: str = ""
    dropbox_app_secret: str = ""
    onedrive_client_id: str = ""
    onedrive_client_secret: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
