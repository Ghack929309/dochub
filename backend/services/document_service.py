import logging
from datetime import datetime

from fastapi import HTTPException
from supabase import Client

from backend.models import DocumentRecord

logger = logging.getLogger(__name__)


class DocumentService:
    """CRUD operations for the documents table."""

    def __init__(self, supabase: Client):
        self._db = supabase

    def get_by_id(self, document_id: str, user_id: str) -> dict:
        result = (
            self._db.table("documents")
            .select("*")
            .eq("id", document_id)
            .eq("user_id", user_id)
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="Document not found")
        return result.data[0]

    def list_documents(
        self,
        user_id: str,
        limit: int = 50,
        offset: int = 0,
        status: str | None = None,
        category: str | None = None,
        search: str | None = None,
    ) -> list[dict]:
        query = (
            self._db.table("documents")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )
        if status:
            query = query.eq("status", status)
        if category:
            query = query.eq("category", category)
        if search:
            query = query.ilike("title", f"%{search}%")
        result = query.execute()
        return result.data or []

    def update(self, document_id: str, user_id: str, updates: dict) -> dict:
        # Verify ownership
        self.get_by_id(document_id, user_id)

        updates["updated_at"] = datetime.utcnow().isoformat()
        result = (
            self._db.table("documents")
            .update(updates)
            .eq("id", document_id)
            .eq("user_id", user_id)
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=500, detail="Failed to update document")
        return result.data[0]

    def delete(self, document_id: str, user_id: str) -> None:
        self.get_by_id(document_id, user_id)
        self._db.table("documents").delete().eq("id", document_id).eq(
            "user_id", user_id
        ).execute()

    def set_status(self, document_id: str, status: str, extra: dict | None = None) -> dict:
        """Update document status (used internally by ingestion pipeline)."""
        updates = {"status": status, "updated_at": datetime.utcnow().isoformat()}
        if extra:
            updates.update(extra)
        result = (
            self._db.table("documents")
            .update(updates)
            .eq("id", document_id)
            .execute()
        )
        return result.data[0] if result.data else {}
