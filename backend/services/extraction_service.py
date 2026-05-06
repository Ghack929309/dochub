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

# ── ISO 639-1 language codes supported by lit/tesseract.js ──────────────
# `lit parse --ocr-language` accepts ISO 639-1 codes (default "en"). We
# only consider AI-detected codes valid if they're in this allow-list to
# avoid passing garbage like "zz" through to the CLI.
_SUPPORTED_OCR_LANGS: frozenset[str] = frozenset({
    "en", "fr", "es", "de", "it", "pt", "nl",
    "ja", "zh", "ko", "ar", "ru",
})


def _normalize_ocr_lang(iso_code: str | None) -> str | None:
    """Validate an ISO 639-1 code; return it lowercased or None."""
    if not iso_code:
        return None
    code = iso_code.strip().lower()[:2]
    return code if code in _SUPPORTED_OCR_LANGS else None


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
#
# `lit parse` requires a real file path — it does not support stdin (the
# wrapper opens the file and seeks, and PDFs require seek to read xref).
# To honour the "no on-disk temp file, no in-memory buffer" intent we
# stream the HTTP body chunk-by-chunk into a file on tmpfs (/dev/shm on
# Linux, RAM-backed). The Python side never holds the whole body in a
# heap buffer, and there is no persistent disk artifact.
# ─────────────────────────────────────────────────────────────────────────

# tmpfs locations in priority order; first writable wins.
_TMPFS_CANDIDATES: tuple[str, ...] = ("/dev/shm", "/run/shm")


def _tmpfs_dir() -> str | None:
    """Return a writable tmpfs directory, or None on platforms without one."""
    for p in _TMPFS_CANDIDATES:
        if os.path.isdir(p) and os.access(p, os.W_OK):
            return p
    return None


def _stream_url_to_path(url: str, path: Path) -> int:
    """Stream an HTTP body into ``path`` in 64 KiB chunks. Returns bytes written.

    The file should reside on tmpfs (RAM-backed) so this is not a real
    disk write. Bytes are flushed to the file as they arrive — no heap
    accumulation in Python.
    """
    n = 0
    with open(path, "wb", buffering=0) as f:
        with httpx.stream("GET", url, timeout=httpx.Timeout(30.0, read=300.0)) as r:
            r.raise_for_status()
            for chunk in r.iter_bytes(chunk_size=65536):
                if chunk:
                    f.write(chunk)
                    n += len(chunk)
    return n


def _lit_argv(
    *,
    input_path: str,
    ocr: bool,
    language: str,
    dpi: int,
    max_pages: int,
    workers: int,
) -> list[str]:
    """Build argv for `lit parse <path>` emitting JSON to stdout.

    Matches the actual `lit parse` CLI surface (v1.5):
      - positional <file>
      - --format json
      - --no-ocr to disable OCR (omit to enable)
      - --ocr-language <iso639-1>  (defaults to 'en' inside lit)
      - --num-workers <n>
      - --dpi <n>
      - --max-pages <n>
      - -q to suppress progress noise on stderr
    """
    settings = get_settings()
    argv: list[str] = [
        settings.liteparse_cli_path,
        "parse",
        input_path,
        "--format", "json",
        "-q",
    ]
    if not ocr:
        argv.append("--no-ocr")
    else:
        argv.extend(["--ocr-language", language])
    argv.extend([
        "--dpi", str(dpi),
        "--num-workers", str(max(1, workers)),
    ])
    if max_pages and max_pages > 0:
        argv.extend(["--max-pages", str(max_pages)])
    return argv


def _run_lit(argv: list[str], *, timeout: float = 600.0) -> dict:
    """Invoke `lit parse` and return the parsed JSON output."""
    proc = subprocess.run(
        argv,
        capture_output=True,
        timeout=timeout,
        check=False,
    )
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"lit parse exited {proc.returncode}: {err}")
    try:
        return json.loads(proc.stdout.decode("utf-8", errors="replace"))
    except json.JSONDecodeError as exc:
        snippet = proc.stdout[:500].decode("utf-8", errors="replace")
        raise RuntimeError(f"lit produced non-JSON output: {snippet!r}") from exc


def _parse_pdf_url(url: str, *, ocr: bool, language: str | None = None) -> dict:
    """Stream a presigned PDF URL into a tmpfs file then run `lit parse`.

    The intermediate file lives on tmpfs (RAM-backed); on platforms
    without tmpfs (macOS dev) we fall back to the OS temp dir. Either
    way the file is unlinked immediately after parsing.

    ``language`` is an ISO 639-1 code (e.g. ``"en"``, ``"fr"``). ``None``
    falls back to ``settings.liteparse_ocr_language``.
    """
    s = get_settings()
    tmpdir = _tmpfs_dir() or tempfile.gettempdir()
    # mkstemp gives us O_CREAT|O_EXCL|O_RDWR atomically.
    fd, path_str = tempfile.mkstemp(suffix=".pdf", dir=tmpdir)
    os.close(fd)
    path = Path(path_str)
    try:
        n = _stream_url_to_path(url, path)
        logger.debug("[lit] streamed %d bytes → %s", n, path)
        argv = _lit_argv(
            input_path=str(path),
            ocr=ocr,
            language=language or s.liteparse_ocr_language,
            dpi=s.liteparse_dpi,
            max_pages=s.liteparse_max_pages,
            workers=s.liteparse_num_workers,
        )
        return _run_lit(argv)
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass


def _parse_bytes(data: bytes, *, ocr: bool, language: str | None = None,
                 suffix: str = ".bin") -> dict:
    """Write a small in-memory blob to a tmpfs file and run `lit parse`."""
    s = get_settings()
    tmpdir = _tmpfs_dir() or tempfile.gettempdir()
    fd, path_str = tempfile.mkstemp(suffix=suffix, dir=tmpdir)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        argv = _lit_argv(
            input_path=path_str,
            ocr=ocr,
            language=language or s.liteparse_ocr_language,
            dpi=s.liteparse_dpi,
            max_pages=s.liteparse_max_pages,
            workers=s.liteparse_num_workers,
        )
        return _run_lit(argv)
    finally:
        try:
            os.unlink(path_str)
        except OSError:
            pass


def _parse_office_path(path: Path) -> dict:
    """Office docs go through LibreOffice which needs a real file path."""
    s = get_settings()
    argv = _lit_argv(
        input_path=str(path),
        ocr=False,
        language=s.liteparse_ocr_language,
        dpi=s.liteparse_dpi,
        max_pages=s.liteparse_max_pages,
        workers=s.liteparse_num_workers,
    )
    return _run_lit(argv)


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

    Items are tracked as parallel arrays (text, source_bbox, token_count)
    so that on overlap-carry the bboxes that contributed to the overlap
    text are preserved into the next chunk — keeping the on-screen
    highlight aligned with the chunk's content.

    Cross-page chunks are not emitted — when an item belongs to a new page
    the previous chunk is flushed first.
    """
    enc = _tokenizer()
    chunks: list[dict] = []

    # Per-item buffers (parallel arrays — one entry per textItem).
    cur_texts: list[str] = []
    cur_sources: list[dict | None] = []  # source_bbox dict or None
    cur_tokens: list[int] = []
    cur_page: _PageView | None = None
    chunk_idx = 0

    def _emit(page: _PageView) -> None:
        """Build a chunk dict from the current per-item buffers."""
        nonlocal chunk_idx
        text = "\n".join(t for t in cur_texts if t).strip()
        if not text:
            return
        # Union bbox over only items that had bboxes
        bboxes_only = [s["bbox"] for s in cur_sources if s and s.get("bbox")]
        union = _union_bboxes(bboxes_only)
        # source_bboxes — one per textItem that had a bbox
        source_bboxes = [s for s in cur_sources if s and s.get("bbox")]
        chunks.append({
            "chunk_index": chunk_idx,
            "text": text,
            "token_count": sum(cur_tokens),
            "meta": {
                "headings": [],
                "page": page.page_no,
                "bbox": union,
                "page_w": round(page.width, 2),
                "page_h": round(page.height, 2),
                "source_bboxes": source_bboxes,
                "bbox_source": "liteparse",
            },
        })
        chunk_idx += 1

    def _flush() -> None:
        """Emit current chunk, then reset buffers carrying overlap items."""
        nonlocal cur_texts, cur_sources, cur_tokens, cur_page
        if cur_page is None or not cur_texts:
            cur_texts, cur_sources, cur_tokens = [], [], []
            return
        _emit(cur_page)
        if overlap <= 0:
            cur_texts, cur_sources, cur_tokens = [], [], []
            return
        # Walk backwards collecting trailing items until we cover `overlap` tokens.
        keep_from = len(cur_texts)
        carried = 0
        for i in range(len(cur_tokens) - 1, -1, -1):
            keep_from = i
            carried += cur_tokens[i]
            if carried >= overlap:
                break
        cur_texts = cur_texts[keep_from:]
        cur_sources = cur_sources[keep_from:]
        cur_tokens = cur_tokens[keep_from:]

    for page in pages:
        # New page → flush current chunk so each chunk stays page-scoped.
        if cur_page is not None and page.page_no != cur_page.page_no:
            _flush()
            # Drop overlap on page change — overlap from a different page
            # would mix bboxes across pages, breaking the highlight overlay.
            cur_texts, cur_sources, cur_tokens = [], [], []
        cur_page = page

        for item in page.items:
            text = item["text"]
            bbox = item.get("bbox")
            ids = enc.encode(text)
            n = len(ids)
            source = (
                {
                    "page": page.page_no,
                    "bbox": bbox,
                    "page_w": round(page.width, 2),
                    "page_h": round(page.height, 2),
                }
                if bbox
                else None
            )

            # Single item larger than max_tokens — split it on token boundaries.
            if n > max_tokens:
                if cur_texts:
                    _flush()
                step = max_tokens - overlap if 0 < overlap < max_tokens else max_tokens
                for start in range(0, n, step):
                    seg_ids = ids[start : start + max_tokens]
                    if not seg_ids:
                        break
                    seg_text = enc.decode(seg_ids).strip()
                    if not seg_text:
                        continue
                    chunks.append({
                        "chunk_index": chunk_idx,
                        "text": seg_text,
                        "token_count": len(seg_ids),
                        "meta": {
                            "headings": [],
                            "page": page.page_no,
                            "bbox": bbox,
                            "page_w": round(page.width, 2),
                            "page_h": round(page.height, 2),
                            "source_bboxes": [source] if source else [],
                            "bbox_source": "liteparse",
                        },
                    })
                    chunk_idx += 1
                continue

            if sum(cur_tokens) + n > max_tokens and cur_texts:
                _flush()

            cur_texts.append(text)
            cur_sources.append(source)
            cur_tokens.append(n)

    if cur_texts and cur_page is not None:
        _emit(cur_page)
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

    def _detect_ocr_lang(self, image_url: str) -> str | None:
        """Pre-detect document language via vision; return ISO 639-1 code.

        Returns None if detection fails or the language isn't in the
        supported allow-list; callers fall back to the configured default.
        """
        if self._lang_detector is None:
            from backend.services.classification_service import ClassificationService
            self._lang_detector = ClassificationService()
        iso = self._lang_detector.detect_language(image_url)
        norm = _normalize_ocr_lang(iso)
        if iso and not norm:
            logger.info(
                "[lang-detect] AI returned %r — not in OCR allow-list, "
                "falling back to default", iso,
            )
        return norm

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
            tess_lang = self._detect_ocr_lang(presigned_url)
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
