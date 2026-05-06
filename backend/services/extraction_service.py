"""Document extraction via LiteParse (LlamaIndex's local PDF parser).

Replaces the previous Docling-based pipeline. Key differences:
  - Parses PDFs by streaming HTTP body from a presigned S3 URL straight into
    `lit parse - --format json` over stdin. No temp file, no full in-memory
    buffer.
  - OCR uses the Tesseract.js engine bundled with the `lit` Node CLI. The
    `eng` traineddata is pre-baked into the container at /opt/tessdata.
  - Token-aware chunking uses `tiktoken` (cl100k_base) with 512 tokens / 64
    overlap. The previous HuggingFace tokenizer dependency is gone.
  - Bounding-box metadata is preserved in the same shape as before — only
    the `bbox_source` value flips from "docling" to "liteparse".
  - GPT Vision fallback for low-text images now passes the *presigned URL*
    to OpenAI (no base64 buffering on our side).
  - Office documents (.docx, .xlsx, .pptx, .odt) are the single exception
    to the no-temp-file rule: LibreOffice (invoked by `lit`) requires a
    real path on disk.
"""

from __future__ import annotations

import json
import logging
import os
import subprocess
import tempfile
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from typing import Iterator

import httpx
import openai
import tiktoken

from backend.config import get_settings
from backend.services.storage_service import StorageService

logger = logging.getLogger(__name__)

# ── Thresholds (preserved from Docling pipeline) ─────────────────────────
_VISION_MIN_CHARS = 500       # trigger GPT Vision fallback below this
_PDF_TEXT_LAYER_MIN_CHARS = 500  # retry PDF with OCR on if below this

_IMAGE_EXTS: dict[str, str] = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".heic": "image/heic",
    ".bmp": "image/bmp",
    ".tiff": "image/tiff",
    ".tif": "image/tiff",
}

_OFFICE_EXTS: set[str] = {
    ".docx", ".doc",
    ".xlsx", ".xls",
    ".pptx", ".ppt",
    ".odt", ".ods", ".odp",
    ".rtf",
}

_PLAIN_TEXT_EXTS: set[str] = {
    ".txt", ".log", ".csv", ".tsv", ".json", ".yaml", ".yml", ".toml",
    ".ini", ".cfg", ".conf", ".env", ".properties",
    ".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".c", ".cpp", ".h",
    ".hpp", ".go", ".rs", ".rb", ".php", ".sh", ".bash", ".zsh", ".sql",
    ".r", ".m", ".swift", ".kt", ".scala",
    ".xml", ".svg", ".css", ".scss", ".less", ".vue", ".svelte",
    ".md", ".rst", ".tex",
}

# ── ISO 639-1 → Tesseract language code map ─────────────────────────────
# Only entries we ship traineddata for in the Docker image (see Dockerfile
# tesseract-ocr-* packages). Languages not in this map fall back to the
# multi-language default in settings.liteparse_ocr_language.
_ISO_TO_TESSERACT: dict[str, str] = {
    "en": "eng",
    "fr": "fra",
    "es": "spa",
    "de": "deu",
    "it": "ita",
    "pt": "por",
    "nl": "nld",
}


def _iso_to_tesseract(iso_code: str | None) -> str | None:
    """Map an ISO 639-1 code (e.g. 'fr') to a Tesseract code (e.g. 'fra')."""
    if not iso_code:
        return None
    return _ISO_TO_TESSERACT.get(iso_code.strip().lower())


_VISION_SYSTEM_PROMPT = """\
You are a document text extractor, visual analyst, AND classifier.
Given an image, you must do THREE things in a single JSON response:

1. **Extract** ALL visible text exactly as it appears.
2. **Describe** what the image visually contains (scene, people, objects, context).
3. **Classify** the document based on what you see (text, logos, layout, visual content).

Respond with ONLY a JSON object in this exact format:
{
  "extracted_text": "<all visible text in markdown format, or empty string if none>",
  "visual_description": "<detailed description of what the image shows>",
  "category": "<one of: Financial, Legal, Medical, Technical, Educational, Personal, Business, Government, Other>",
  "subcategory": "<more specific type or null>",
  "document_title": "<concise descriptive title inferred from the content>",
  "document_date": "<ISO 8601 date (YYYY-MM-DD) if visible, or null>",
  "summary": "<1-2 sentence summary describing both text content AND visual content>",
  "tags": ["<3-10 relevant tags>"],
  "language": "<ISO 639-1 code>"
}

Text extraction rules:
- Extract EVERY piece of text visible in the image
- Preserve the original layout and ordering as much as possible
- For tables, use markdown table format
- For forms, preserve label: value pairs
- If the image is blurry or partially illegible, extract what you can and mark
  unclear parts with [illegible]
- For handwritten text, transcribe as accurately as possible and note it is
  handwritten
- For non-Latin scripts, extract in the original script

Visual description rules (ALWAYS provide, even when text is present):
- Describe people, setting/scene, objects, diagrams, screenshots
- Be specific and concrete — avoid vague descriptions
- This description MUST be rich enough to make the image searchable by its
  visual content

Tagging rules:
- Detect identifiable number patterns and add their TYPE as tags
  (e.g. RUT, NEQ, SIN, SSN, IBAN, passport, account-number, T4, W-2)
- If a number pattern is present, add BOTH the abbreviation AND its full name
- Include the document type as a tag (e.g. tax-slip, bank-statement, invoice)

Respond with ONLY the JSON object, no other text."""


# ── Tiktoken singleton ────────────────────────────────────────────────────
_TOKENIZER_LOCK = threading.Lock()
_TOKENIZER: tiktoken.Encoding | None = None


def _tokenizer() -> tiktoken.Encoding:
    """cl100k_base — encoding shared by text-embedding-3-* and gpt-4o."""
    global _TOKENIZER
    if _TOKENIZER is None:
        with _TOKENIZER_LOCK:
            if _TOKENIZER is None:
                _TOKENIZER = tiktoken.get_encoding("cl100k_base")
    return _TOKENIZER


@dataclass
class ExtractionResult:
    """Output container for a single document extraction.

    ``vision_classification`` is populated only when the GPT-Vision fallback
    runs on an image — it lets the ingestion pipeline skip the separate
    classification step.
    """

    markdown: str
    chunks: list[dict]
    page_count: int
    vision_classification: dict | None = None


# ─────────────────────────────────────────────────────────────────────────
# LiteParse subprocess invocation
# ─────────────────────────────────────────────────────────────────────────

def _lit_argv(
    *,
    ocr: bool,
    language: str,
    dpi: int,
    max_pages: int,
    workers: int,
) -> list[str]:
    """Build argv for `lit parse` reading from stdin and emitting JSON."""
    settings = get_settings()
    argv: list[str] = [
        settings.liteparse_cli_path,
        "parse",
        "-",                       # read from stdin
        "--format", "json",        # JSON output to stdout
        "--ocr", "true" if ocr else "false",
        "--ocr-language", language,
        "--dpi", str(dpi),
        "--workers", str(max(1, workers)),
    ]
    if max_pages and max_pages > 0:
        argv.extend(["--max-pages", str(max_pages)])
    return argv


def _stream_url_to_stdin(url: str, stdin) -> None:
    """Pipe an HTTP body into a subprocess stdin pipe in 64 KiB chunks.

    Uses ``httpx.stream`` so bytes never accumulate in a buffer on our
    side — the kernel pipe applies backpressure once full.
    """
    try:
        with httpx.stream("GET", url, timeout=httpx.Timeout(30.0, read=120.0)) as r:
            r.raise_for_status()
            for chunk in r.iter_bytes(chunk_size=65536):
                if chunk:
                    stdin.write(chunk)
    finally:
        try:
            stdin.close()
        except (BrokenPipeError, OSError):
            pass


def _run_lit_with_stdin_source(
    argv: list[str],
    write_stdin: callable,  # type: ignore[name-defined]
    *,
    timeout: float = 600.0,
) -> dict:
    """Run `lit` with a stdin producer callable; return parsed JSON dict.

    ``write_stdin(stdin_pipe)`` is invoked on a worker thread that writes the
    document bytes into the subprocess. The main thread reads stdout/stderr
    so the pipe never deadlocks on full kernel buffers.
    """
    proc = subprocess.Popen(
        argv,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    feeder_exc: list[BaseException] = []

    def _feeder():
        try:
            write_stdin(proc.stdin)
        except BaseException as exc:  # noqa: BLE001
            feeder_exc.append(exc)
            try:
                proc.stdin.close()
            except OSError:
                pass

    t = threading.Thread(target=_feeder, daemon=True)
    t.start()

    try:
        stdout, stderr = proc.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(timeout=10)
        raise RuntimeError(f"lit parse timed out after {timeout}s")

    t.join(timeout=5)

    if feeder_exc:
        raise RuntimeError(f"input stream failed: {feeder_exc[0]}") from feeder_exc[0]

    if proc.returncode != 0:
        err = stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"lit parse exited {proc.returncode}: {err}")

    try:
        return json.loads(stdout.decode("utf-8", errors="replace"))
    except json.JSONDecodeError as exc:
        snippet = stdout[:500].decode("utf-8", errors="replace")
        raise RuntimeError(f"lit produced non-JSON output: {snippet!r}") from exc


def _parse_pdf_url(url: str, *, ocr: bool, language: str | None = None) -> dict:
    """Stream a presigned PDF URL through `lit parse - --format json`.

    ``language`` overrides ``settings.liteparse_ocr_language`` when an
    AI-detected Tesseract code is available. ``None`` means use the
    configured fallback.
    """
    s = get_settings()
    argv = _lit_argv(
        ocr=ocr,
        language=language or s.liteparse_ocr_language,
        dpi=s.liteparse_dpi,
        max_pages=s.liteparse_max_pages,
        workers=s.liteparse_num_workers,
    )
    return _run_lit_with_stdin_source(argv, lambda stdin: _stream_url_to_stdin(url, stdin))


def _parse_bytes(data: bytes, *, ocr: bool, language: str | None = None) -> dict:
    """Pipe a small in-memory blob (e.g. an image) through `lit parse -`."""
    s = get_settings()
    argv = _lit_argv(
        ocr=ocr,
        language=language or s.liteparse_ocr_language,
        dpi=s.liteparse_dpi,
        max_pages=s.liteparse_max_pages,
        workers=s.liteparse_num_workers,
    )

    def _write(stdin):
        try:
            stdin.write(data)
        finally:
            try:
                stdin.close()
            except OSError:
                pass

    return _run_lit_with_stdin_source(argv, _write)


def _parse_office_path(path: Path) -> dict:
    """Office docs go through LibreOffice which needs a real file path."""
    s = get_settings()
    argv = [
        s.liteparse_cli_path,
        "parse",
        str(path),
        "--format", "json",
        "--ocr", "false",
        "--workers", str(max(1, s.liteparse_num_workers)),
    ]
    proc = subprocess.run(argv, capture_output=True, timeout=600)
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"lit parse exited {proc.returncode}: {err}")
    return json.loads(proc.stdout.decode("utf-8", errors="replace"))


# ─────────────────────────────────────────────────────────────────────────
# Bounding-box helpers (preserve schema used by the frontend overlay)
# ─────────────────────────────────────────────────────────────────────────

def _norm_bbox(item: dict, page_w: float, page_h: float) -> dict | None:
    """Normalize a LiteParse textItem bbox into top-left {x,y,w,h} ∈ [0,1]."""
    if not item or page_w <= 0 or page_h <= 0:
        return None
    try:
        x = float(item.get("x", 0))
        y = float(item.get("y", 0))
        w = float(item.get("width", 0))
        h = float(item.get("height", 0))
    except (TypeError, ValueError):
        return None
    if w <= 0 or h <= 0:
        return None
    nx = max(0.0, min(1.0, x / page_w))
    ny = max(0.0, min(1.0, y / page_h))
    nw = max(0.0, min(1.0 - nx, w / page_w))
    nh = max(0.0, min(1.0 - ny, h / page_h))
    if nw <= 0 or nh <= 0:
        return None
    return {"x": round(nx, 5), "y": round(ny, 5), "w": round(nw, 5), "h": round(nh, 5)}


def _union_bboxes(boxes: list[dict]) -> dict | None:
    """Bounding union of normalized bboxes on the same page."""
    if not boxes:
        return None
    x0 = min(b["x"] for b in boxes)
    y0 = min(b["y"] for b in boxes)
    x1 = max(b["x"] + b["w"] for b in boxes)
    y1 = max(b["y"] + b["h"] for b in boxes)
    return {
        "x": round(x0, 5),
        "y": round(y0, 5),
        "w": round(max(0.0, x1 - x0), 5),
        "h": round(max(0.0, y1 - y0), 5),
    }


# ─────────────────────────────────────────────────────────────────────────
# LiteParse JSON normaliser (defensive against schema drift)
# ─────────────────────────────────────────────────────────────────────────

@dataclass
class _PageView:
    page_no: int
    width: float
    height: float
    items: list[dict] = field(default_factory=list)  # normalized {text,x,y,w,h,bbox}


def _normalize_pages(parsed: dict) -> tuple[str, list[_PageView]]:
    """Extract concatenated text and a list of page views from lit JSON.

    LiteParse's schema may evolve; this routine reads the common shape
    (`pages[*].textItems[*]`) and falls back to whatever text fields exist.
    """
    pages_raw = parsed.get("pages") or []
    pages: list[_PageView] = []
    for idx, page in enumerate(pages_raw):
        page_no = int(page.get("page") or page.get("pageNumber") or (idx + 1))
        width = float(page.get("width") or page.get("pageWidth") or 0) or 612.0
        height = float(page.get("height") or page.get("pageHeight") or 0) or 792.0
        text_items_raw = page.get("textItems") or page.get("items") or []
        items: list[dict] = []
        for it in text_items_raw:
            text = (it.get("text") or it.get("str") or "").strip()
            if not text:
                continue
            bbox = _norm_bbox(it, width, height)
            items.append({"text": text, "bbox": bbox})
        pages.append(_PageView(page_no=page_no, width=width, height=height, items=items))

    # Concatenated markdown-ish text
    if "text" in parsed and isinstance(parsed["text"], str):
        full_text = parsed["text"]
    elif "markdown" in parsed and isinstance(parsed["markdown"], str):
        full_text = parsed["markdown"]
    else:
        full_text = "\n\n".join(
            "\n".join(it["text"] for it in pv.items) for pv in pages
        )

    return full_text, pages


# ─────────────────────────────────────────────────────────────────────────
# Token-aware chunking over LiteParse pages
# ─────────────────────────────────────────────────────────────────────────

def _chunk_pages(
    pages: list[_PageView],
    *,
    max_tokens: int = 512,
    overlap: int = 64,
) -> list[dict]:
    """Greedy token-aware chunker.

    Walks ``textItems`` in document order, accumulating until a chunk would
    exceed ``max_tokens``. Each emitted chunk carries:
        meta = {
          page, bbox (union on page), source_bboxes[],
          page_w, page_h (raw points), bbox_source: "liteparse"
        }

    Cross-page chunks are not emitted — when an item belongs to a new page
    the previous chunk is flushed first.
    """
    enc = _tokenizer()
    chunks: list[dict] = []

    cur_text_parts: list[str] = []
    cur_tokens = 0
    cur_page: _PageView | None = None
    cur_bboxes: list[dict] = []
    cur_source_bboxes: list[dict] = []
    chunk_idx = 0

    def _flush() -> None:
        nonlocal cur_text_parts, cur_tokens, cur_bboxes, cur_source_bboxes, chunk_idx, cur_page
        if not cur_text_parts or cur_page is None:
            cur_text_parts = []
            cur_tokens = 0
            cur_bboxes = []
            cur_source_bboxes = []
            return
        text = "\n".join(cur_text_parts).strip()
        if not text:
            cur_text_parts = []
            cur_tokens = 0
            cur_bboxes = []
            cur_source_bboxes = []
            return
        chunks.append({
            "chunk_index": chunk_idx,
            "text": text,
            "meta": {
                "headings": [],
                "page": cur_page.page_no,
                "bbox": _union_bboxes(cur_bboxes),
                "page_w": round(cur_page.width, 2),
                "page_h": round(cur_page.height, 2),
                "source_bboxes": list(cur_source_bboxes),
                "bbox_source": "liteparse",
            },
        })
        chunk_idx += 1
        # Keep token-overlap from the tail of the flushed chunk
        if overlap > 0:
            tail_ids = enc.encode(text)[-overlap:]
            tail_text = enc.decode(tail_ids).strip()
            if tail_text:
                cur_text_parts = [tail_text]
                cur_tokens = len(tail_ids)
            else:
                cur_text_parts = []
                cur_tokens = 0
        else:
            cur_text_parts = []
            cur_tokens = 0
        cur_bboxes = []
        cur_source_bboxes = []

    for page in pages:
        # New page → flush current chunk so each chunk stays page-scoped.
        if cur_page is not None and page.page_no != cur_page.page_no:
            _flush()
        cur_page = page
        for item in page.items:
            text = item["text"]
            ids = enc.encode(text)
            n = len(ids)

            # Single item larger than max_tokens — split it on token boundaries.
            if n > max_tokens:
                if cur_text_parts:
                    _flush()
                for start in range(0, n, max_tokens - overlap if overlap < max_tokens else max_tokens):
                    seg_ids = ids[start : start + max_tokens]
                    if not seg_ids:
                        break
                    seg_text = enc.decode(seg_ids).strip()
                    if not seg_text:
                        continue
                    bbox_norm = item["bbox"]
                    chunks.append({
                        "chunk_index": chunk_idx,
                        "text": seg_text,
                        "meta": {
                            "headings": [],
                            "page": page.page_no,
                            "bbox": bbox_norm,
                            "page_w": round(page.width, 2),
                            "page_h": round(page.height, 2),
                            "source_bboxes": (
                                [{"page": page.page_no, "bbox": bbox_norm,
                                  "page_w": round(page.width, 2),
                                  "page_h": round(page.height, 2)}]
                                if bbox_norm else []
                            ),
                            "bbox_source": "liteparse",
                        },
                    })
                    chunk_idx += 1
                continue

            if cur_tokens + n > max_tokens and cur_text_parts:
                _flush()

            cur_text_parts.append(text)
            cur_tokens += n
            if item["bbox"]:
                cur_bboxes.append(item["bbox"])
                cur_source_bboxes.append({
                    "page": page.page_no,
                    "bbox": item["bbox"],
                    "page_w": round(page.width, 2),
                    "page_h": round(page.height, 2),
                })

    _flush()
    return chunks


# ─────────────────────────────────────────────────────────────────────────
# Service
# ─────────────────────────────────────────────────────────────────────────

class ExtractionService:
    """Stream a document through LiteParse and return text + chunks.

    For PDFs and images, bytes are streamed from a presigned S3 URL straight
    into the `lit` subprocess via stdin. No temp file, no full in-memory
    buffer. Office documents are the only exception: LibreOffice (invoked
    by `lit`) needs a real path on disk.
    """

    def __init__(self, storage: StorageService):
        self._storage = storage
        settings = get_settings()
        self._openai = openai.OpenAI(api_key=settings.openai_api_key)
        self._vision_model = settings.openai_chat_model
        self._lang_detector = None  # lazy — avoid import cycle on init

    def _detect_tesseract_lang(self, image_url: str) -> str | None:
        """Pre-detect document language via vision; return Tesseract code.

        Returns None if detection fails or the language has no shipped
        traineddata; callers fall back to the multi-language default.
        """
        if self._lang_detector is None:
            from backend.services.classification_service import ClassificationService
            self._lang_detector = ClassificationService()
        iso = self._lang_detector.detect_language(image_url)
        tess = _iso_to_tesseract(iso)
        if iso and not tess:
            logger.info(
                "[lang-detect] AI returned %r, no traineddata for it — "
                "falling back to multi-language default", iso,
            )
        return tess

    # ------------------------------------------------------------------
    # Plain-text fallback (lit doesn't add value for raw text formats)
    # ------------------------------------------------------------------
    def _extract_plain_text_url(
        self, url: str, object_key: str, suffix: str,
    ) -> ExtractionResult:
        # Plain-text bodies are small enough to hold transiently while we
        # split them — no PDF-style streaming concerns apply.
        with httpx.stream("GET", url, timeout=httpx.Timeout(30.0, read=60.0)) as r:
            r.raise_for_status()
            buf = bytearray()
            for chunk in r.iter_bytes(chunk_size=65536):
                buf.extend(chunk)
        text = buf.decode("utf-8", errors="replace")
        paragraphs = text.split("\n\n")
        chunks: list[dict] = []
        buf_str, idx = "", 0
        empty_meta = {
            "headings": [],
            "page": None,
            "bbox": None,
            "page_w": None,
            "page_h": None,
            "source_bboxes": [],
            "bbox_source": "text",
        }
        for para in paragraphs:
            candidate = (buf_str + "\n\n" + para).strip() if buf_str else para.strip()
            if len(candidate) > 1000 and buf_str:
                chunks.append(
                    {"chunk_index": idx, "text": buf_str, "meta": dict(empty_meta)}
                )
                idx += 1
                buf_str = para.strip()
            else:
                buf_str = candidate
        if buf_str:
            chunks.append({"chunk_index": idx, "text": buf_str, "meta": dict(empty_meta)})
        logger.info("Plain-text extraction: %d chunks from %s", len(chunks), object_key)
        return ExtractionResult(markdown=text, chunks=chunks, page_count=0)

    # ------------------------------------------------------------------
    # GPT Vision fallback for images with poor OCR quality
    # ------------------------------------------------------------------
    def _extract_with_vision(self, url: str, object_key: str) -> dict | None:
        """Pass a presigned URL to GPT-4o-mini Vision (no base64 buffering)."""
        t = time.perf_counter()
        try:
            response = self._openai.chat.completions.create(
                model=self._vision_model,
                messages=[
                    {"role": "system", "content": _VISION_SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": [
                            {"type": "text",
                             "text": "Extract all text and classify this document image."},
                            {"type": "image_url",
                             "image_url": {"url": url}},
                        ],
                    },
                ],
                response_format={"type": "json_object"},
                max_tokens=4096,
                temperature=0.0,
            )
            raw = response.choices[0].message.content.strip()
            data = json.loads(raw)
            ms = (time.perf_counter() - t) * 1000
            usage = response.usage
            tokens = usage.total_tokens if usage else 0
            logger.info(
                "[vision] GPT extract+classify: %d chars text, cat=%s, %d tags, "
                "%d tokens, %.0fms — %s",
                len(data.get("extracted_text", "")),
                data.get("category"),
                len(data.get("tags", [])),
                tokens, ms, object_key,
            )
            data["prompt_tokens"] = usage.prompt_tokens if usage else 0
            data["completion_tokens"] = usage.completion_tokens if usage else 0
            data["total_tokens"] = tokens
            return data
        except Exception as exc:
            ms = (time.perf_counter() - t) * 1000
            logger.warning(
                "[vision] GPT extract+classify failed (%.0fms), falling back: %s",
                ms, exc,
            )
            return None

    # ------------------------------------------------------------------
    # Office-doc path (the single temp-file exception)
    # ------------------------------------------------------------------
    def _extract_office(self, url: str, object_key: str, suffix: str) -> dict:
        """Download to a temp file (LibreOffice requires a real path)."""
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp_path = Path(tmp.name)
            with httpx.stream("GET", url, timeout=httpx.Timeout(30.0, read=120.0)) as r:
                r.raise_for_status()
                for chunk in r.iter_bytes(chunk_size=65536):
                    tmp.write(chunk)
        try:
            return _parse_office_path(tmp_path)
        finally:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass

    # ------------------------------------------------------------------
    # Main entry
    # ------------------------------------------------------------------
    def extract(
        self, object_key: str, presigned_url: str | None = None,
    ) -> ExtractionResult:
        """Stream and parse a document by object key.

        ``presigned_url`` should be obtained via
        ``StorageService.presign_get(object_key)`` — pass it explicitly so
        callers control URL lifetime. If omitted we generate one here for
        convenience (older call sites).
        """
        if presigned_url is None:
            presigned_url = self._storage.presign_get(object_key, expires=600)

        suffix = PurePosixPath(object_key).suffix.lower()
        t0 = time.perf_counter()

        # ── Fast path: plain text ────────────────────────────────────────
        if suffix in _PLAIN_TEXT_EXTS:
            return self._extract_plain_text_url(presigned_url, object_key, suffix)

        # ── Office docs: temp file (acknowledged exception) ──────────────
        if suffix in _OFFICE_EXTS:
            t1 = time.perf_counter()
            parsed = self._extract_office(presigned_url, object_key, suffix)
            convert_ms = (time.perf_counter() - t1) * 1000
            markdown, pages = _normalize_pages(parsed)
            chunks = _chunk_pages(pages)
            logger.info(
                "[extract] ✅ %s (office) — %d chunks, %d pages, %.1fs",
                object_key, len(chunks), len(pages), convert_ms / 1000,
            )
            return ExtractionResult(
                markdown=markdown, chunks=chunks, page_count=len(pages),
            )

        # ── Image: stream URL → lit (OCR on) → optional GPT Vision ───────
        if suffix in _IMAGE_EXTS:
            t1 = time.perf_counter()
            # Pre-detect language via cheap vision call so OCR uses the
            # right Tesseract pack instead of a hardcoded default.
            tess_lang = self._detect_tesseract_lang(presigned_url)
            try:
                parsed = _parse_pdf_url(presigned_url, ocr=True, language=tess_lang)
            except Exception as exc:
                logger.warning("[extract] lit failed on image %s: %s — using vision",
                               object_key, exc)
                parsed = {"pages": [], "text": ""}
            convert_ms = (time.perf_counter() - t1) * 1000
            markdown, pages = _normalize_pages(parsed)
            stripped_len = len(markdown.strip())
            vision_classification: dict | None = None

            if stripped_len <= _VISION_MIN_CHARS:
                logger.warning(
                    "[extract] OCR produced only %d chars for image %s — "
                    "triggering GPT Vision fallback",
                    stripped_len, object_key,
                )
                vision_data = self._extract_with_vision(presigned_url, object_key)
                if vision_data:
                    extracted = vision_data.get("extracted_text", "") or ""
                    visual_desc = vision_data.get("visual_description", "") or ""
                    parts: list[str] = []
                    if extracted.strip():
                        parts.append(extracted.strip())
                    if visual_desc.strip():
                        parts.append(f"\n\n## Visual Description\n\n{visual_desc.strip()}")
                    combined = "\n".join(parts)
                    if len(combined.strip()) > stripped_len:
                        markdown = combined
                        pages = []  # provenance no longer matches text
                        vision_classification = {
                            k: vision_data[k]
                            for k in (
                                "category", "subcategory", "document_title",
                                "document_date", "summary", "tags", "language",
                                "prompt_tokens", "completion_tokens", "total_tokens",
                            )
                            if k in vision_data
                        }

            chunks = self._build_chunks(markdown, pages, bbox_source_override=(
                "vision" if vision_classification else None
            ))
            logger.info(
                "[extract] ✅ %s (image) — %d chunks, %.1fs",
                object_key, len(chunks), (time.perf_counter() - t0),
            )
            return ExtractionResult(
                markdown=markdown,
                chunks=chunks,
                page_count=max(1, len(pages)),
                vision_classification=vision_classification,
            )

        # ── PDF (and any unrecognised binary): stream stdin to lit ───────
        # Default to no OCR — most PDFs ship with an embedded text layer
        # and OCR routinely garbles digit-heavy tables. Retry with OCR
        # only if the text layer is sparse.
        t1 = time.perf_counter()
        parsed = _parse_pdf_url(presigned_url, ocr=False)
        convert_ms = (time.perf_counter() - t1) * 1000
        markdown, pages = _normalize_pages(parsed)
        logger.info(
            "[extract] Parsed %s text-layer (%.0fms, %d chars)",
            object_key, convert_ms, len(markdown),
        )

        if len(markdown.strip()) < _PDF_TEXT_LAYER_MIN_CHARS:
            logger.warning(
                "[extract] PDF text layer produced only %d chars for %s — "
                "OCR retry",
                len(markdown.strip()), object_key,
            )
            t2 = time.perf_counter()
            parsed = _parse_pdf_url(presigned_url, ocr=True)
            ocr_ms = (time.perf_counter() - t2) * 1000
            markdown, pages = _normalize_pages(parsed)
            logger.info(
                "[extract] OCR-fallback produced %d chars for %s (%.0fms)",
                len(markdown), object_key, ocr_ms,
            )

        chunks = _chunk_pages(pages)
        if not chunks and markdown.strip():
            chunks = self._build_chunks(markdown, [], bbox_source_override="markdown")

        logger.info(
            "[extract] ✅ %s — %d chunks, %d pages, %.1fs total",
            object_key, len(chunks), len(pages), (time.perf_counter() - t0),
        )
        return ExtractionResult(
            markdown=markdown, chunks=chunks, page_count=len(pages),
        )

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------
    @staticmethod
    def _build_chunks(
        markdown: str,
        pages: list[_PageView],
        *,
        bbox_source_override: str | None = None,
    ) -> list[dict]:
        """Build chunks from pages when available, else fall back to markdown."""
        if pages and not bbox_source_override:
            return _chunk_pages(pages)

        # Fallback: token-split the markdown body
        enc = _tokenizer()
        ids = enc.encode(markdown)
        max_tokens = 512
        overlap = 64
        step = max(1, max_tokens - overlap)
        out: list[dict] = []
        for i, start in enumerate(range(0, len(ids), step)):
            seg_ids = ids[start : start + max_tokens]
            if not seg_ids:
                break
            seg_text = enc.decode(seg_ids).strip()
            if not seg_text:
                continue
            out.append({
                "chunk_index": len(out),
                "text": seg_text,
                "meta": {
                    "headings": [],
                    "page": 1 if bbox_source_override == "vision" else None,
                    "bbox": None,
                    "page_w": None,
                    "page_h": None,
                    "source_bboxes": [],
                    "bbox_source": bbox_source_override or "markdown",
                },
            })
        return out
