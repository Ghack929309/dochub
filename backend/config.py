import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_BASE_DIR = Path(__file__).resolve().parent
_APP_ENV = os.getenv("APP_ENV", "development")

# pydantic-settings gives priority to the LAST file in the tuple.
# Load .env first (base defaults), then .env.{APP_ENV} second (overrides).
_ENV_FILES: tuple[str, ...] = tuple(
    str(p)
    for p in [_BASE_DIR / ".env", _BASE_DIR / f".env.{_APP_ENV}"]
    if p.exists()
)
print(f"app_env={_APP_ENV}, env_files={[Path(p).name for p in _ENV_FILES]}")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=_ENV_FILES,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    app_env: str = "development"
    app_debug: bool = True
    app_version: str = "0.1.0"

    # API — CORS (comma-separated list of allowed origins)
    cors_origins: str = "http://localhost:5173,https://docsavvy.io"

    # Supabase (Phase 2+)
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    @property
    def supabase_key(self) -> str:
        """Resolve the best available Supabase key.

        Prefers service_role key (bypasses RLS) when present; falls back to
        anon key for self-hosted instances that have not configured a separate
        service role key yet.
        """
        return self.supabase_service_role_key or self.supabase_anon_key

    # Tigris — S3-compatible object storage (Phase 3+)
    tigris_access_key_id: str = ""
    tigris_secret_access_key: str = ""
    tigris_endpoint_url: str = ""
    tigris_bucket_name: str = ""

    # OpenAI (Phase 4+)
    openai_api_key: str = ""
    openai_chat_model: str = "gpt-4o-mini"
    openai_chat_model_conversational: str = "gpt-4o"
    openai_embedding_model: str = "text-embedding-3-large"
    openai_embedding_dimensions: int = 1536

    # Chat / RAG tuning
    chat_max_context_chunks: int = 16
    chat_history_max_turns: int = 8
    chat_hnsw_ef_search: int = 48
    # Relevance filtering for chat citations. Sources whose blended
    # confidence falls below this threshold are dropped from the surfaced
    # citation list (the top match is always kept so the UI never shows a
    # lonely empty state when *any* candidate exists).
    chat_min_source_confidence: float = 0.35
    # Hard cap on the number of citations shown to the user. The model
    # still sees every retrieved chunk above the threshold, but the UI
    # only renders this many to keep the answer scannable.
    chat_max_sources: int = 5
    # Cross-encoder reranking inside chat. When enabled, _retrieve returns
    # up to chat_rerank_candidates (wider net), then the reranker cuts
    # them to chat_max_context_chunks (better precision). Net latency is
    # often negative because the concurrent understand+embed restructuring
    # saves more time than the ~55ms CPU rerank costs.
    chat_reranker_in_chat: bool = True
    chat_rerank_candidates: int = 20

    # Direct Postgres connection (for vector search)
    database_url: str = ""
    direct_url: str = ""

    # Feature toggles
    enable_reranker: bool = True

    # ── Worker scaling ────────────────────────────────────────────────────
    # Number of OS processes to fork for the PGMQ worker. Each child runs
    # its own asyncio event loop. Default 4 saturates an 8-core VPS while
    # leaving headroom for the API container.
    worker_processes: int = 3
    # ── LiteParse extraction tuning ───────────────────────────────────────
    # Worker threads inside the `lit` Node CLI for intra-document
    # parallelism (page-level OCR/parse fan-out).
    liteparse_num_workers: int = 2
    # Render DPI for OCR / image rasterisation steps. 150 is the LiteParse
    # default and gives a good speed/accuracy tradeoff on receipts/invoices.
    liteparse_dpi: int = 150
    # Hard cap on pages parsed per document (0 = no cap). Guard against
    # malicious or accidentally huge PDFs eating worker time.
    liteparse_max_pages: int = 0
    # Tesseract language pack(s). Multiple languages can be combined with
    # '+' (e.g. "eng+fra"). This value is the FALLBACK only — used when AI
    # language detection fails or for documents we can't probe up-front.
    # We default to a broad European set so multi-language docs OCR
    # reasonably without configuration. AI-detected language (returned
    # by the classification/vision call) overrides this at runtime.
    liteparse_ocr_language: str = "eng+fra+spa+deu+ita+por"
    # Path to the `lit` CLI binary. Override only if a non-standard
    # install location is used (e.g. unprivileged dev environments).
    liteparse_cli_path: str = "lit"
    # How many documents a single reindex job processes concurrently.
    reindex_concurrency: int = 4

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
