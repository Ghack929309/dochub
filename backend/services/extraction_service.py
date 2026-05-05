import base64
import io
import json
import logging
import os
import sys
import tempfile
import threading
import time
from contextlib import contextmanager
from pathlib import Path, PurePosixPath

from docling.document_converter import (
    DocumentConverter,
    PdfFormatOption,
    ImageFormatOption,
)
from docling.chunking import HybridChunker
from docling.datamodel.pipeline_options import (
    AcceleratorOptions,
    PdfPipelineOptions,
    TableFormerMode,
    TableStructureOptions,
)
from docling.datamodel.base_models import InputFormat
from docling_core.transforms.chunker.tokenizer.huggingface import HuggingFaceTokenizer

# macOS-native OCR is best on Apple Silicon; Linux containers must use EasyOCR.
import platform as _platform

if _platform.system() == "Darwin":
    try:
        from docling.datamodel.pipeline_options import OcrMacOptions as _OcrEngine

        _ocr_options = _OcrEngine(force_full_page_ocr=True, recognition="accurate")
    except ImportError:
        from docling.datamodel.pipeline_options import OcrAutoOptions as _OcrEngine  # type: ignore[assignment]

        _ocr_options = _OcrEngine(force_full_page_ocr=True)
else:
    from docling.datamodel.pipeline_options import EasyOcrOptions as _OcrEngine  # type: ignore[assignment]

    _ocr_options = _OcrEngine(force_full_page_ocr=True)


import openai

from backend.config import get_settings
from backend.services.storage_service import StorageService

logger = logging.getLogger(__name__)

# ── GPT Vision fallback constants ────────────────────────────────────────
_VISION_MIN_CHARS = 500  # trigger vision fallback if OCR produces ≤ this many chars
_PDF_TEXT_LAYER_MIN_CHARS = 500  # below this, retry PDF with OCR (likely scanned)
# White padding (in PDF points; 72pt = 1in) added around each PDF page before
# sending to Docling. Workaround for docling-project/docling#2965 — the layout
# model (Heron/Egret) fails to detect tables that extend to or near the page
# edges. Without padding, edge-to-edge invoice/receipt line-item tables are
# completely dropped: TableFormer never receives the region and the rows are
# lost. Adding ~40pt of margin on all sides recovers them. The native fix is
# tracked upstream but not yet merged.
_PDF_PAGE_PADDING_PT = 40.0
_IMAGE_EXTS: dict[str, str] = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
}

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
- Describe people: count, approximate age range, gender, clothing, expressions,
  actions (e.g. "two adults in business attire shaking hands")
- Describe the setting/scene: indoor/outdoor, location type, background
- Describe objects: furniture, vehicles, equipment, food, etc.
- For diagrams/charts: describe the chart type, axes, labels, trends, data
- For screenshots: describe the application/UI shown
- For receipts/documents at angles: describe the physical condition and what is
  visible
- Be specific and concrete — avoid vague descriptions
- This description MUST be rich enough to make the image searchable by its
  visual content

Tagging rules:
- Detect identifiable number patterns and add their TYPE as tags
  (e.g. RUT, NEQ, SIN, SSN, IBAN, passport, account-number, T4, W-2)
- If a number pattern is present, add BOTH the abbreviation AND its full name
- Include the document type as a tag (e.g. tax-slip, bank-statement, invoice)
- Use visual cues: logos, headers, form layouts, stamps, signatures
- For photos: add descriptive tags (e.g. portrait, group-photo, landscape,
  selfie, event, meeting, family)

Respond with ONLY the JSON object, no other text."""


# ── Noise suppression for libjpeg / Pillow stderr messages ────────────────
_STDERR_NOISE = (
    "Corrupt JPEG data",
    "extraneous bytes",
    "Decompression",
    "cannot be loaded by Pillow",
)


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


def _page_size(doc, page_no: int) -> tuple[float, float] | None:
    """Best-effort page width/height lookup from a Docling document.

    Returns ``(width, height)`` in Docling's native units (typically points),
    or ``None`` if the page can't be resolved. Defensive against API changes.
    """
    try:
        pages = getattr(doc, "pages", None)
        if pages is None:
            return None
        page = None
        if isinstance(pages, dict):
            page = pages.get(page_no) or pages.get(str(page_no))
        else:
            try:
                page = pages[page_no - 1] if page_no > 0 else pages[0]
            except (IndexError, KeyError, TypeError):
                page = None
        if page is None:
            return None
        size = getattr(page, "size", None)
        if size is None:
            return None
        w = float(getattr(size, "width", 0) or 0)
        h = float(getattr(size, "height", 0) or 0)
        if w <= 0 or h <= 0:
            return None
        return w, h
    except Exception:
        return None


def _bbox_to_normalized(bbox, page_w: float, page_h: float) -> dict | None:
    """Convert a Docling ``BoundingBox`` to a normalized top-left dict.

    Output: ``{"x": 0..1, "y": 0..1, "w": 0..1, "h": 0..1}`` with origin at the
    page's top-left. Returns ``None`` if the bbox can't be interpreted.
    """
    if bbox is None or page_w <= 0 or page_h <= 0:
        return None
    try:
        # Convert to TOP-LEFT origin if the bbox exposes the helper.
        to_top_left = getattr(bbox, "to_top_left_origin", None)
        bb = to_top_left(page_h) if callable(to_top_left) else bbox
        l = float(getattr(bb, "l", 0))
        t = float(getattr(bb, "t", 0))
        r = float(getattr(bb, "r", 0))
        b = float(getattr(bb, "b", 0))
    except Exception:
        return None
    x = max(0.0, min(1.0, l / page_w))
    y = max(0.0, min(1.0, t / page_h))
    w = max(0.0, min(1.0 - x, (r - l) / page_w))
    h = max(0.0, min(1.0 - y, (b - t) / page_h))
    if w <= 0 or h <= 0:
        return None
    return {"x": round(x, 5), "y": round(y, 5), "w": round(w, 5), "h": round(h, 5)}


def _union_bboxes(boxes: list[dict]) -> dict | None:
    """Compute the bounding union of normalized bboxes (same page)."""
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


def _chunk_provenance(doc, chunk) -> dict:
    """Extract page + bbox metadata from a Docling chunk.

    Walks ``chunk.meta.doc_items[*].prov`` and returns:
        {
          "page": int | None,           # primary page (first prov)
          "bbox": {x,y,w,h} | None,     # union over provs on the primary page
          "source_bboxes": [            # all provs, normalized
            {"page": int, "bbox": {x,y,w,h}}, ...
          ],
          "bbox_source": "docling" | "none"
        }
    """
    payload: dict = {
        "page": None,
        "bbox": None,
        "page_w": None,   # raw page width (pts) — for frontend overlay calibration
        "page_h": None,   # raw page height (pts)
        "source_bboxes": [],
        "bbox_source": "none",
    }
    meta = getattr(chunk, "meta", None)
    doc_items = getattr(meta, "doc_items", None) if meta is not None else None
    if not doc_items:
        return payload

    by_page: dict[int, list[dict]] = {}
    page_sizes: dict[int, tuple[float, float]] = {}
    primary_page: int | None = None
    for item in doc_items:
        provs = getattr(item, "prov", None) or []
        for prov in provs:
            page_no = getattr(prov, "page_no", None)
            bbox = getattr(prov, "bbox", None)
            if page_no is None or bbox is None:
                continue
            size = _page_size(doc, page_no)
            if size is None:
                continue
            norm = _bbox_to_normalized(bbox, size[0], size[1])
            if norm is None:
                continue
            if primary_page is None:
                primary_page = page_no
            page_sizes[page_no] = size
            by_page.setdefault(page_no, []).append(norm)
            payload["source_bboxes"].append({
                "page": page_no,
                "bbox": norm,
                "page_w": round(size[0], 2),
                "page_h": round(size[1], 2),
            })

    if primary_page is not None:
        payload["page"] = primary_page
        payload["bbox"] = _union_bboxes(by_page.get(primary_page, []))
        payload["bbox_source"] = "docling"
        if primary_page in page_sizes:
            payload["page_w"] = round(page_sizes[primary_page][0], 2)
            payload["page_h"] = round(page_sizes[primary_page][1], 2)
    return payload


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
    """Container for extraction output.

    When the GPT Vision fallback path runs, it also produces classification
    data in one shot (category, tags, title, etc.) — stored in
    ``vision_classification``.  The ingestion pipeline checks this field
    and skips the separate classification API call when it is present.
    """

    __slots__ = ("markdown", "chunks", "page_count", "vision_classification")

    def __init__(
        self,
        markdown: str,
        chunks: list[dict],
        page_count: int,
        vision_classification: dict | None = None,
    ):
        self.markdown = markdown
        self.chunks = chunks
        self.page_count = page_count
        self.vision_classification = vision_classification


# ── Module-level singletons (loaded once, reused across all jobs) ─────────
_converter_lock = threading.Lock()
_converter_instance: DocumentConverter | None = None


def _get_converter() -> DocumentConverter:
    """Lazy-init a singleton DocumentConverter with optimized pipeline options.

    Two converters are configured:
      - PDF pipeline: OCR DISABLED. Most PDFs (invoices, receipts, exports)
        have an embedded text layer; running OCR on top of it corrupts
        characters (e.g. "37.50" becomes "741415236"). When the embedded
        text layer is empty, ``extract()`` retries with the OCR pipeline.
      - PDF-OCR pipeline: OCR ENABLED, used as fallback for scanned PDFs.
      - IMAGE pipeline: OCR forced (images have no text layer).
    """
    global _converter_instance
    if _converter_instance is None:
        with _converter_lock:
            if _converter_instance is None:
                _num_threads = int(os.environ.get("DOCLING_NUM_THREADS", get_settings().docling_num_threads))
                _shared_accel = AcceleratorOptions(num_threads=_num_threads)
                # do_cell_matching=False instructs TableFormer to use its own
                # predicted text cells instead of mapping back to PDF cells.
                # Per Docling docs this resolves the common failure mode where
                # "multiple columns in extracted tables are erroneously merged
                # into one".
                _shared_table = TableStructureOptions(
                    mode=TableFormerMode.ACCURATE,
                    do_cell_matching=False,
                )

                # PDF pipeline: rely on embedded text layer only — no OCR.
                # This preserves exact characters for digits, decimals, and
                # tabular data which OCR engines routinely garble.
                pdf_pipeline_opts = PdfPipelineOptions(
                    do_ocr=False,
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
                logger.info(
                    "DocumentConverter singleton initialized (PDF: text-layer only, no OCR)"
                )
    return _converter_instance


_pdf_ocr_converter_lock = threading.Lock()
_pdf_ocr_converter_instance: DocumentConverter | None = None


def _get_pdf_ocr_converter() -> DocumentConverter:
    """Lazy-init the OCR-enabled PDF converter used as fallback for scanned PDFs."""
    global _pdf_ocr_converter_instance
    if _pdf_ocr_converter_instance is None:
        with _pdf_ocr_converter_lock:
            if _pdf_ocr_converter_instance is None:
                _num_threads = int(os.environ.get("DOCLING_NUM_THREADS", get_settings().docling_num_threads))
                _shared_accel = AcceleratorOptions(num_threads=_num_threads)
                _shared_table = TableStructureOptions(
                    mode=TableFormerMode.ACCURATE,
                    do_cell_matching=False,
                )
                pdf_ocr_opts = PdfPipelineOptions(
                    do_ocr=True,
                    ocr_options=_ocr_options,
                    do_table_structure=True,
                    table_structure_options=_shared_table,
                    accelerator_options=_shared_accel,
                )
                _pdf_ocr_converter_instance = DocumentConverter(
                    format_options={
                        InputFormat.PDF: PdfFormatOption(pipeline_options=pdf_ocr_opts),
                    }
                )
                logger.info("PDF-OCR fallback converter initialized")
    return _pdf_ocr_converter_instance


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


def _pad_pdf_for_layout(src_path: Path, padding_pt: float = _PDF_PAGE_PADDING_PT) -> Path | None:
    """Add white padding around each PDF page to help Docling detect edge tables.

    Workaround for docling-project/docling#2965: the layout model misses tables
    that touch or nearly touch the page edges, dropping line-item rows from
    invoices/receipts entirely. Adding ~40pt of margin recovers them.

    Returns the path to a new padded PDF (in the same temp dir as ``src_path``),
    or ``None`` if padding fails — caller should fall back to the original.
    """
    try:
        from pypdf import PdfReader, PdfWriter

        with open(src_path, "rb") as fp:
            reader = PdfReader(fp)
            writer = PdfWriter()
            for page in reader.pages:
                w = float(page.mediabox.width)
                h = float(page.mediabox.height)
                blank = writer.add_blank_page(
                    width=w + 2 * padding_pt,
                    height=h + 2 * padding_pt,
                )
                blank.merge_translated_page(page, tx=padding_pt, ty=padding_pt)
            buf = io.BytesIO()
            writer.write(buf)
        out_path = src_path.with_name(src_path.stem + ".padded.pdf")
        out_path.write_bytes(buf.getvalue())
        return out_path
    except Exception as exc:
        logger.warning("[extract] PDF padding failed (%s) — using original", exc)
        return None


class ExtractionService:
    """Download a document from S3, convert with Docling, and return text + chunks."""

    _PLAIN_TEXT_EXTS: set[str] = {
        ".txt",
        ".log",
        ".csv",
        ".tsv",
        ".json",
        ".yaml",
        ".yml",
        ".toml",
        ".ini",
        ".cfg",
        ".conf",
        ".env",
        ".properties",
        ".py",
        ".js",
        ".ts",
        ".jsx",
        ".tsx",
        ".java",
        ".c",
        ".cpp",
        ".h",
        ".hpp",
        ".go",
        ".rs",
        ".rb",
        ".php",
        ".sh",
        ".bash",
        ".zsh",
        ".sql",
        ".r",
        ".m",
        ".swift",
        ".kt",
        ".scala",
        ".xml",
        ".svg",
        ".css",
        ".scss",
        ".less",
        ".vue",
        ".svelte",
        ".md",
        ".rst",
        ".tex",
    }

    def __init__(self, storage: StorageService):
        self._storage = storage
        settings = get_settings()
        self._openai = openai.OpenAI(api_key=settings.openai_api_key)
        self._vision_model = settings.openai_chat_model

    # ------------------------------------------------------------------
    # Plain-text fallback (Docling doesn't support .txt, .log, etc.)
    # ------------------------------------------------------------------
    def _extract_plain_text(self, tmp_path: Path, object_key: str) -> ExtractionResult:
        text = tmp_path.read_text(encoding="utf-8", errors="replace")
        paragraphs = text.split("\n\n")
        chunks: list[dict] = []
        buf, idx = "", 0
        _empty_meta = {
            "headings": [],
            "page": None,
            "bbox": None,
            "source_bboxes": [],
            "bbox_source": "text",
        }
        for para in paragraphs:
            candidate = (buf + "\n\n" + para).strip() if buf else para.strip()
            if len(candidate) > 1000 and buf:
                chunks.append(
                    {"chunk_index": idx, "text": buf, "meta": dict(_empty_meta)}
                )
                idx += 1
                buf = para.strip()
            else:
                buf = candidate
        if buf:
            chunks.append({"chunk_index": idx, "text": buf, "meta": dict(_empty_meta)})

        logger.info("Plain-text extraction: %d chunks from %s", len(chunks), object_key)
        return ExtractionResult(markdown=text, chunks=chunks, page_count=0)

    # ------------------------------------------------------------------
    # GPT Vision fallback (poor OCR quality on images)
    # ------------------------------------------------------------------
    def _extract_with_vision(
        self,
        tmp_path: Path,
        object_key: str,
    ) -> dict | None:
        """Send the image to GPT-4o-mini Vision for extraction + classification.

        Returns a dict with ``extracted_text`` and classification fields
        (category, tags, title, summary, etc.), or None on failure.
        """
        suffix = tmp_path.suffix.lower()
        mime_type = _IMAGE_EXTS.get(suffix)
        if mime_type is None:
            logger.info("[vision] Unsupported image format %s — skipping", suffix)
            return None

        t = time.perf_counter()
        try:
            with open(tmp_path, "rb") as f:
                b64_image = base64.b64encode(f.read()).decode("utf-8")

            response = self._openai.chat.completions.create(
                model=self._vision_model,
                messages=[
                    {"role": "system", "content": _VISION_SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": "Extract all text and classify this document image.",
                            },
                            {
                                "type": "image_url",
                                "image_url": {
                                    "url": f"data:{mime_type};base64,{b64_image}",
                                },
                            },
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
                tokens,
                ms,
                object_key,
            )
            # Attach token usage so the ingestion pipeline can track cost
            data["prompt_tokens"] = usage.prompt_tokens if usage else 0
            data["completion_tokens"] = usage.completion_tokens if usage else 0
            data["total_tokens"] = tokens
            return data
        except Exception as exc:
            ms = (time.perf_counter() - t) * 1000
            logger.warning(
                "[vision] GPT extract+classify failed (%.0fms), using OCR result: %s",
                ms,
                exc,
            )
            return None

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
        logger.info("[extract] Downloaded %s (%.0f ms)", object_key, download_ms)

        padded_path: Path | None = None
        try:
            # Use plain-text fallback for unsupported formats
            if suffix.lower() in self._PLAIN_TEXT_EXTS:
                return self._extract_plain_text(tmp_path, object_key)

            converter = _get_converter()
            t1 = time.perf_counter()

            # ── PDF page padding (workaround for docling#2965) ───────────
            # The layout model misses tables touching page edges. Padding
            # the page with white margins recovers them. We only do this
            # for PDFs (other formats don't go through layout detection).
            convert_path = tmp_path
            if suffix.lower() == ".pdf":
                padded_path = _pad_pdf_for_layout(tmp_path)
                if padded_path is not None:
                    convert_path = padded_path

            # Suppress libjpeg/Pillow corrupt-data noise during conversion
            with _quiet_stderr():
                result = converter.convert(str(convert_path))
            convert_ms = (time.perf_counter() - t1) * 1000
            doc = result.document

            # Include FURNITURE (page headers/footers) per docling#1916 —
            # invoices put supplier name / invoice # in headers and the
            # default BODY-only export drops them.
            try:
                from docling_core.types.doc.document import ContentLayer  # type: ignore

                markdown = doc.export_to_markdown(
                    included_content_layers={ContentLayer.BODY, ContentLayer.FURNITURE}
                )
            except Exception:
                markdown = doc.export_to_markdown()
            logger.info(
                "[extract] Converted %s (%.0f ms, %d chars markdown)",
                object_key,
                convert_ms,
                len(markdown),
            )

            # ── PDF OCR-fallback for scanned PDFs (no text layer) ────────
            # Default PDF pipeline runs WITHOUT OCR to preserve exact chars
            # from the embedded text layer. When that layer is empty/sparse
            # (scanned PDF), re-run with OCR enabled.
            is_pdf = suffix.lower() == ".pdf"
            if is_pdf and len(markdown.strip()) < _PDF_TEXT_LAYER_MIN_CHARS:
                logger.warning(
                    "[extract] PDF text layer produced only %d chars for %s — "
                    "retrying with OCR pipeline",
                    len(markdown.strip()),
                    object_key,
                )
                try:
                    ocr_converter = _get_pdf_ocr_converter()
                    t2 = time.perf_counter()
                    with _quiet_stderr():
                        result = ocr_converter.convert(str(convert_path))
                    ocr_ms = (time.perf_counter() - t2) * 1000
                    doc = result.document
                    try:
                        from docling_core.types.doc.document import ContentLayer  # type: ignore

                        markdown = doc.export_to_markdown(
                            included_content_layers={ContentLayer.BODY, ContentLayer.FURNITURE}
                        )
                    except Exception:
                        markdown = doc.export_to_markdown()
                    logger.info(
                        "[extract] OCR-fallback produced %d chars markdown "
                        "for %s (%.0f ms)",
                        len(markdown),
                        object_key,
                        ocr_ms,
                    )
                except Exception as exc:
                    logger.warning(
                        "[extract] PDF OCR fallback failed for %s: %s",
                        object_key,
                        exc,
                    )

            # ── GPT Vision fallback for images with poor OCR ─────────────
            vision_classification = None
            stripped_len = len(markdown.strip())
            is_image = suffix.lower() in _IMAGE_EXTS
            if is_image and stripped_len <= _VISION_MIN_CHARS:
                logger.warning(
                    "[extract] OCR produced only %d chars for image %s — "
                    "triggering GPT Vision fallback",
                    stripped_len,
                    object_key,
                )
                vision_data = self._extract_with_vision(tmp_path, object_key)
                if vision_data:
                    extracted = vision_data.get("extracted_text", "")
                    visual_desc = vision_data.get("visual_description", "")

                    # Build combined content: text + visual description
                    # When text is minimal, the visual description becomes the
                    # primary searchable content for this image.
                    parts = []
                    if extracted.strip():
                        parts.append(extracted.strip())
                    if visual_desc.strip():
                        parts.append(
                            f"\n\n## Visual Description\n\n{visual_desc.strip()}"
                        )
                    combined = "\n".join(parts) if parts else ""

                    if len(combined.strip()) > stripped_len:
                        markdown = combined
                        # Carry classification data so ingestion skips the classify step
                        vision_classification = {
                            k: vision_data[k]
                            for k in (
                                "category",
                                "subcategory",
                                "document_title",
                                "document_date",
                                "summary",
                                "tags",
                                "language",
                                "prompt_tokens",
                                "completion_tokens",
                                "total_tokens",
                            )
                            if k in vision_data
                        }
                        logger.info(
                            "[extract] GPT Vision produced %d chars text + "
                            "%d chars visual desc (was %d) + classification for %s",
                            len(extracted),
                            len(visual_desc),
                            stripped_len,
                            object_key,
                        )

            chunker = _get_chunker()
            tokenizer = chunker.tokenizer
            chunks = []
            next_chunk_index = 0
            # When the GPT Vision fallback rewrote the markdown, page/bbox
            # provenance from Docling no longer matches the chunk text — flag
            # those chunks as vision-sourced (page-level only).
            bbox_source_override = "vision" if vision_classification else None
            for i, chunk in enumerate(chunker.chunk(doc)):
                text = chunker.contextualize(chunk)
                headings = [h for h in (chunk.meta.headings or [])]
                prov = _chunk_provenance(doc, chunk)
                if bbox_source_override:
                    prov = {
                        "page": prov.get("page"),
                        "bbox": None,
                        "page_w": None,
                        "page_h": None,
                        "source_bboxes": [],
                        "bbox_source": bbox_source_override,
                    }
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
                            "meta": {
                                "headings": headings,
                                "page": prov["page"],
                                "bbox": prov["bbox"],
                                "page_w": prov.get("page_w"),
                                "page_h": prov.get("page_h"),
                                "source_bboxes": prov["source_bboxes"],
                                "bbox_source": prov["bbox_source"],
                            },
                        }
                    )
                    next_chunk_index += 1

            # ── Explicit table chunks (insurance against HybridChunker fragmentation) ──
            # HybridChunker can fragment or drop table rows when merging small cells.
            # We always add one chunk per detected table using export_to_markdown(),
            # which serializes the full table (header + all rows) as a proper markdown
            # table.  Duplicate content is acceptable — it improves recall in RAG.
            if not bbox_source_override:  # skip when GPT Vision rewrote the markdown
                for table_idx, table_item in enumerate(getattr(doc, "tables", [])):
                    try:
                        table_md = table_item.export_to_markdown()
                        if not table_md or not table_md.strip():
                            continue

                        # Provenance from the table item's own prov list
                        t_prov: dict = {
                            "page": None,
                            "bbox": None,
                            "source_bboxes": [],
                            "bbox_source": "none",
                        }
                        item_provs = getattr(table_item, "prov", None) or []
                        if item_provs:
                            first = item_provs[0]
                            pg = getattr(first, "page_no", None)
                            bb = getattr(first, "bbox", None)
                            if pg is not None and bb is not None:
                                sz = _page_size(doc, pg)
                                if sz:
                                    norm = _bbox_to_normalized(bb, sz[0], sz[1])
                                    if norm:
                                        t_prov = {
                                            "page": pg,
                                            "bbox": norm,
                                            "source_bboxes": [{"page": pg, "bbox": norm}],
                                            "bbox_source": "docling",
                                        }

                        for seg in _split_text_by_tokens(
                            text=table_md.strip(),
                            tokenizer=tokenizer,
                            max_tokens=chunker.max_tokens,
                        ):
                            chunks.append(
                                {
                                    "chunk_index": next_chunk_index,
                                    "text": seg,
                                    "meta": {
                                        "headings": [],
                                        "page": t_prov["page"],
                                        "bbox": t_prov["bbox"],
                                        "source_bboxes": t_prov["source_bboxes"],
                                        "bbox_source": t_prov["bbox_source"],
                                    },
                                }
                            )
                            next_chunk_index += 1

                        logger.info(
                            "[extract] Added explicit table chunk %d (%d chars) for %s",
                            table_idx,
                            len(table_md),
                            object_key,
                        )
                    except Exception as _table_exc:
                        logger.warning(
                            "[extract] Failed to export table %d for %s: %s",
                            table_idx,
                            object_key,
                            _table_exc,
                        )

            # Fallback: if chunker returned nothing but markdown has content,
            # split markdown into token-safe chunks so the document is still searchable.
            if not chunks and markdown and markdown.strip():
                fallback_segments = _split_text_by_tokens(
                    text=markdown,
                    tokenizer=tokenizer,
                    max_tokens=chunker.max_tokens,
                )
                fallback_source = bbox_source_override or "markdown"
                for i, segment_text in enumerate(fallback_segments):
                    chunks.append(
                        {
                            "chunk_index": i,
                            "text": segment_text,
                            "meta": {
                                "headings": [],
                                "page": 1 if fallback_source == "vision" else None,
                                "bbox": None,
                                "source_bboxes": [],
                                "bbox_source": fallback_source,
                            },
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
                markdown=markdown,
                chunks=chunks,
                page_count=page_count,
                vision_classification=vision_classification,
            )
        finally:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
            if padded_path is not None:
                try:
                    os.unlink(padded_path)
                except OSError:
                    pass
