import logging
import os
from pathlib import Path, PurePosixPath

from docling.document_converter import DocumentConverter
from docling.chunking import HybridChunker

from backend.services.storage_service import StorageService

logger = logging.getLogger(__name__)


class ExtractionResult:
    """Container for extraction output."""

    __slots__ = ("markdown", "chunks", "page_count")

    def __init__(self, markdown: str, chunks: list[dict], page_count: int):
        self.markdown = markdown
        self.chunks = chunks
        self.page_count = page_count


class ExtractionService:
    """Download a document from S3, convert with Docling, and return text + chunks."""

    def __init__(self, storage: StorageService):
        self._storage = storage
        self._converter = DocumentConverter()

    def extract(self, object_key: str) -> ExtractionResult:
        """
        1. Download the file from Tigris to a local temp file.
        2. Run Docling DocumentConverter on it.
        3. Export full markdown + produce HybridChunker chunks.
        4. Clean up temp file.
        """
        suffix = PurePosixPath(object_key).suffix  # e.g. ".pdf"
        tmp_path = self._storage.download_to_tempfile(object_key, suffix=suffix)

        try:
            result = self._converter.convert(str(tmp_path))
            doc = result.document

            markdown = doc.export_to_markdown()

            # Use HybridChunker for tokenization-aware chunking
            chunker = HybridChunker(
                tokenizer="sentence-transformers/all-MiniLM-L6-v2",
                max_tokens=256,
                merge_peers=True,
            )
            chunks = []
            for i, chunk in enumerate(chunker.chunk(doc)):
                text = chunker.contextualize(chunk)
                chunks.append(
                    {
                        "chunk_index": i,
                        "text": text,
                        "meta": {
                            "headings": [h for h in (chunk.meta.headings or [])],
                        },
                    }
                )

            page_count = doc.num_pages() if hasattr(doc, "num_pages") else 0

            logger.info(
                "Extracted %d chunks from %s (%d pages)",
                len(chunks),
                object_key,
                page_count,
            )
            return ExtractionResult(
                markdown=markdown, chunks=chunks, page_count=page_count
            )
        finally:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
