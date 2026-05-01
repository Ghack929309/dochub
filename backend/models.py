"""
Shared Pydantic models for DocOrganizer API.

Supabase `documents` table schema (create via Supabase SQL editor):

CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    sha256_hash TEXT NOT NULL,
    object_key TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'uploaded',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_documents_user_hash ON documents (user_id, sha256_hash);
CREATE INDEX idx_documents_user_id ON documents (user_id);
"""

from pydantic import BaseModel, Field


ACCEPTED_CONTENT_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/png",
    "image/jpeg",
    "image/heic",
    "text/plain",
    "text/csv",
}

MAX_FILE_SIZE = 100 * 1024 * 1024  # 100 MB


class PresignRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    content_type: str
    file_size: int = Field(..., gt=0, le=MAX_FILE_SIZE)
    sha256_hash: str = Field(..., pattern=r"^[a-f0-9]{64}$")


class PresignResponse(BaseModel):
    upload_url: str
    object_key: str


class DuplicateCheckRequest(BaseModel):
    sha256_hashes: list[str] = Field(..., min_length=1, max_length=100)


class DuplicateMatch(BaseModel):
    sha256_hash: str
    document_id: str
    filename: str


class DuplicateCheckResponse(BaseModel):
    duplicates: list[DuplicateMatch]


class ConfirmUploadRequest(BaseModel):
    object_key: str
    filename: str
    content_type: str
    file_size: int
    sha256_hash: str
    title: str | None = None
    source: str = "Upload"


class DocumentRecord(BaseModel):
    id: str
    user_id: str
    title: str
    filename: str | None = None
    content_type: str | None = None
    file_type: str = "PDF"
    file_size: int = 0
    sha256_hash: str | None = None
    object_key: str | None = None
    status: str = "READY"
    source: str = "Upload"
    category: str = "Other"
    created_at: str | None = None


# ── Search ────────────────────────────────────────────────


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    limit: int = Field(20, ge=1, le=50)
    category: str | None = None


class SearchResultItem(BaseModel):
    document_id: str
    title: str
    filename: str | None = None
    category: str = "Other"
    summary: str | None = None
    tags: list[str] = []
    created_at: str | None = None
    snippet: str
    score: float = Field(
        ...,
        ge=0,
        le=1,
        description="Final normalized confidence score for the ranked result.",
    )


class SearchResponse(BaseModel):
    results: list[SearchResultItem]
    query: str
    total: int


# ── Chat ──────────────────────────────────────────────────


class ChatMessage(BaseModel):
    role: str = Field(..., pattern=r"^(user|assistant|system)$")
    content: str = Field(..., min_length=1, max_length=8000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(..., min_length=1, max_length=40)
    scope: str = Field("global", pattern=r"^(global|document)$")
    document_id: str | None = None
    limit: int = Field(8, ge=1, le=20)


class ChatBbox(BaseModel):
    x: float
    y: float
    w: float
    h: float


class ChatSource(BaseModel):
    n: int
    document_id: str
    title: str
    filename: str | None = None
    category: str = "Other"
    page: int | None = None
    bbox: ChatBbox | None = None
    bbox_source: str | None = None
    snippet: str
    score: float
