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

    _PLAIN_TEXT_EXTS: set[str] = {
        ".txt", ".log", ".csv", ".tsv", ".json", ".yaml", ".yml",
        ".toml", ".ini", ".cfg", ".conf", ".env", ".properties",
        ".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".c", ".cpp",
        ".h", ".hpp", ".go", ".rs", ".rb", ".php", ".sh", ".bash",
        ".zsh", ".sql", ".r", ".m", ".swift", ".kt", ".scala",
        ".xml", ".svg", ".css", ".scss", ".less", ".vue", ".svelte",
        ".md", ".rst", ".tex",
    }

    def __init__(self, storage: StorageService):
        self._storage = storage
        self._converter = DocumentConverter()

    # ------------------------------------------------------------------
    # Plain-text fallback (Docling doesn't support .txt, .log, etc.)
    # ------------------------------------------------------------------
    def _extract_plain_text(
        self, tmp_path: Path, object_key: str
    ) -> ExtractionResult:
        text = tmp_path.read_text(encoding="utf-8", errors="replace")
        paragraphs = text.split("\n\n")
        chunks: list[dict] = []
        buf, idx = "", 0
        for para in paragraphs:
            candidate = (buf + "\n\n" + para).strip() if buf else para.strip()
            if len(candidate) > 1000 and buf:
                chunks.append(
                    {"chunk_index": idx, "text": buf, "meta": {"headings": []}}
                )
                idx += 1
                buf = para.strip()
            else:
                buf = candidate
        if buf:
            chunks.append(
                {"chunk_index": idx, "text": buf, "meta": {"headings": []}}
            )

        logger.info(
            "Plain-text extraction: %d chunks from %s", len(chunks), object_key
        )
        return ExtractionResult(markdown=text, chunks=chunks, page_count=0)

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
            # Use plain-text fallback for unsupported formats
            if suffix.lower() in self._PLAIN_TEXT_EXTS:
                return self._extract_plain_text(tmp_path, object_key)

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
