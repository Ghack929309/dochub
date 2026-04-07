import logging
import os
import sys
import tempfile
import threading
import time
import warnings
from contextlib import contextmanager
from pathlib import Path, PurePosixPath

from docling.document_converter import DocumentConverter, PdfFormatOption, ImageFormatOption
from docling.chunking import HybridChunker
from docling.datamodel.pipeline_options import (
    AcceleratorOptions,
    PdfPipelineOptions,
    TableFormerMode,
    TableStructureOptions,
)
from docling.datamodel.base_models import InputFormat
from docling_core.transforms.chunker.tokenizer.huggingface import HuggingFaceTokenizer

# macOS-native OCR is best on Apple Silicon; fall back to auto for portability
try:
    from docling.datamodel.pipeline_options import OcrMacOptions as _OcrEngine

    _ocr_options = _OcrEngine(force_full_page_ocr=True, recognition="accurate")
except ImportError:
    from docling.datamodel.pipeline_options import OcrAutoOptions as _OcrEngine  # type: ignore[assignment]

    _ocr_options = _OcrEngine(force_full_page_ocr=True)

from backend.services.storage_service import StorageService

logger = logging.getLogger(__name__)


# ── Noise suppression for libjpeg / Pillow stderr messages ────────────────
_STDERR_NOISE = ("Corrupt JPEG data", "extraneous bytes", "Decompression", "cannot be loaded by Pillow")


@contextmanager
def _quiet_stderr():
    """Capture stderr at the fd level, filter out known image-library noise."""
    try:
        stderr_fd = sys.stderr.fileno()
    except (AttributeError, ValueError):
        yield  # not a real fd (e.g. pytest capture) — skip
        return

    saved_fd = os.dup(stderr_fd)
    tmp = tempfile.TemporaryFile(mode="w+b")
    os.dup2(tmp.fileno(), stderr_fd)
    try:
        yield
    finally:
        os.dup2(saved_fd, stderr_fd)
        os.close(saved_fd)
        tmp.seek(0)
        captured = tmp.read().decode("utf-8", errors="replace")
        tmp.close()
        for line in captured.splitlines():
            stripped = line.strip()
            if not stripped:
                continue
            if any(noise in stripped for noise in _STDERR_NOISE):
                logger.debug("[extract] suppressed image noise: %s", stripped)
            else:
                sys.stderr.write(line + "\n")


class QuietHuggingFaceTokenizer(HuggingFaceTokenizer):
    """Count tokens without triggering transformers max-length warnings."""

    def count_tokens(self, text: str):
        encoded = self.tokenizer(
            text,
            add_special_tokens=False,
            truncation=False,
            return_attention_mask=False,
            return_token_type_ids=False,
            verbose=False,
        )
        return len(encoded["input_ids"])


def _split_text_by_tokens(
    text: str,
    tokenizer: QuietHuggingFaceTokenizer,
    max_tokens: int,
) -> list[str]:
    normalized = text.strip()
    if not normalized:
        return []

    base_tokenizer = tokenizer.get_tokenizer()
    encoded = base_tokenizer(
        normalized,
        add_special_tokens=False,
        truncation=False,
        return_attention_mask=False,
        return_token_type_ids=False,
        verbose=False,
    )
    input_ids = encoded["input_ids"]

    if len(input_ids) <= max_tokens:
        return [normalized]

    parts: list[str] = []
    for start in range(0, len(input_ids), max_tokens):
        segment_ids = input_ids[start : start + max_tokens]
        segment_text = base_tokenizer.decode(
            segment_ids,
            skip_special_tokens=True,
            clean_up_tokenization_spaces=True,
        ).strip()
        if segment_text:
            parts.append(segment_text)

    return parts


class ExtractionResult:
    """Container for extraction output."""

    __slots__ = ("markdown", "chunks", "page_count")

    def __init__(self, markdown: str, chunks: list[dict], page_count: int):
        self.markdown = markdown
        self.chunks = chunks
        self.page_count = page_count


# ── Module-level singletons (loaded once, reused across all jobs) ─────────
_converter_lock = threading.Lock()
_converter_instance: DocumentConverter | None = None


def _get_converter() -> DocumentConverter:
    """Lazy-init a singleton DocumentConverter with optimized pipeline options."""
    global _converter_instance
    if _converter_instance is None:
        with _converter_lock:
            if _converter_instance is None:
                _shared_accel = AcceleratorOptions(num_threads=2)
                _shared_table = TableStructureOptions(mode=TableFormerMode.ACCURATE)

                # PDF pipeline: OCR enabled but not forced full-page (PDFs have embedded text)
                pdf_pipeline_opts = PdfPipelineOptions(
                    do_ocr=True,
                    do_table_structure=True,
                    table_structure_options=_shared_table,
                    accelerator_options=_shared_accel,
                )

                # IMAGE pipeline: force full-page OCR + native macOS Vision (or auto fallback)
                image_pipeline_opts = PdfPipelineOptions(
                    do_ocr=True,
                    ocr_options=_ocr_options,
                    do_table_structure=True,
                    table_structure_options=_shared_table,
                    accelerator_options=_shared_accel,
                    generate_picture_images=True,
                )

                _converter_instance = DocumentConverter(
                    format_options={
                        InputFormat.PDF: PdfFormatOption(
                            pipeline_options=pdf_pipeline_opts,
                        ),
                        InputFormat.IMAGE: ImageFormatOption(
                            pipeline_options=image_pipeline_opts,
                        ),
                    }
                )
                logger.info("DocumentConverter singleton initialized")
    return _converter_instance


_chunker_lock = threading.Lock()
_chunker_instance: HybridChunker | None = None


def _get_chunker() -> HybridChunker:
    """Lazy-init a singleton HybridChunker (tokenizer loaded once)."""
    global _chunker_instance
    if _chunker_instance is None:
        with _chunker_lock:
            if _chunker_instance is None:
                tokenizer = QuietHuggingFaceTokenizer.from_pretrained(
                    model_name="sentence-transformers/all-MiniLM-L6-v2",
                    max_tokens=512,
                )
                _chunker_instance = HybridChunker(
                    tokenizer=tokenizer,
                    merge_peers=True,
                )
                logger.info("HybridChunker singleton initialized")
    return _chunker_instance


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
        t0 = time.perf_counter()
        tmp_path = self._storage.download_to_tempfile(object_key, suffix=suffix)
        download_ms = (time.perf_counter() - t0) * 1000
        logger.info(
            "[extract] Downloaded %s (%.0f ms)", object_key, download_ms
        )

        try:
            # Use plain-text fallback for unsupported formats
            if suffix.lower() in self._PLAIN_TEXT_EXTS:
                return self._extract_plain_text(tmp_path, object_key)

            converter = _get_converter()
            t1 = time.perf_counter()
            # Suppress libjpeg/Pillow corrupt-data noise during conversion
            with _quiet_stderr():
                result = converter.convert(str(tmp_path))
            convert_ms = (time.perf_counter() - t1) * 1000
            doc = result.document

            markdown = doc.export_to_markdown()
            logger.info(
                "[extract] Converted %s (%.0f ms, %d chars markdown)",
                object_key, convert_ms, len(markdown),
            )

            chunker = _get_chunker()
            tokenizer = chunker.tokenizer
            chunks = []
            next_chunk_index = 0
            for i, chunk in enumerate(chunker.chunk(doc)):
                text = chunker.contextualize(chunk)
                headings = [h for h in (chunk.meta.headings or [])]
                segment_texts = _split_text_by_tokens(
                    text=text,
                    tokenizer=tokenizer,
                    max_tokens=chunker.max_tokens,
                )
                if len(segment_texts) > 1:
                    logger.warning(
                        "Chunk %d for %s exceeded %d tokens after contextualize; split into %d segments",
                        i,
                        object_key,
                        chunker.max_tokens,
                        len(segment_texts),
                    )
                for segment_text in segment_texts:
                    chunks.append(
                        {
                            "chunk_index": next_chunk_index,
                            "text": segment_text,
                            "meta": {"headings": headings},
                        }
                    )
                    next_chunk_index += 1

            # Fallback: if chunker returned nothing but markdown has content,
            # split markdown into token-safe chunks so the document is still searchable.
            if not chunks and markdown and markdown.strip():
                fallback_segments = _split_text_by_tokens(
                    text=markdown,
                    tokenizer=tokenizer,
                    max_tokens=chunker.max_tokens,
                )
                for i, segment_text in enumerate(fallback_segments):
                    chunks.append(
                        {
                            "chunk_index": i,
                            "text": segment_text,
                            "meta": {"headings": []},
                        }
                    )
                logger.warning(
                    "Chunker returned 0 chunks; using %d fallback markdown chunks for %s",
                    len(chunks),
                    object_key,
                )

            page_count = doc.num_pages() if hasattr(doc, "num_pages") else 0

            total_ms = (time.perf_counter() - t0) * 1000
            logger.info(
                "[extract] ✅ %s — %d chunks, %d pages, %.1fs total",
                object_key,
                len(chunks),
                page_count,
                total_ms / 1000,
            )
            return ExtractionResult(
                markdown=markdown, chunks=chunks, page_count=page_count
            )
        finally:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
