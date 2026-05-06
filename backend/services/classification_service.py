import json
import logging

import openai
from pydantic import BaseModel

from backend.config import get_settings

logger = logging.getLogger(__name__)


class ClassificationResult(BaseModel):
    category: str
    subcategory: str | None = None
    document_title: str | None = None
    document_date: str | None = None
    summary: str
    tags: list[str]
    language: str = "en"
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0


SYSTEM_PROMPT = """You are a document classifier. Given a document's text content, respond with a JSON object containing:
- "category": one of ["Financial", "Legal", "Medical", "Technical", "Educational", "Personal", "Business", "Government", "Other"]
- "subcategory": a more specific subcategory (optional, can be null)
- "document_title": a concise, descriptive title based on the document content (e.g. "2024 T4 Tax Slip - Employer Inc" or "Visa Statement - March 2024"). Do NOT use the filename — infer a meaningful title from the content.
- "document_date": the primary date of the document in ISO 8601 format (YYYY-MM-DD), such as the issue date, statement date, or invoice date. null if no date can be determined.
- "summary": a 1-2 sentence summary of the document
- "tags": a list of 3-7 relevant tags (see tagging rules below)
- "language": ISO 639-1 language code (e.g. "en", "fr", "es")

Tagging rules — in addition to topic-based tags, you MUST also:
- Detect any identifiable number patterns in the document and add their TYPE as a tag.
  Examples of number types to detect:
  * Tax IDs: "RUT", "RUC", "RFC", "SIN", "SSN", "NAS", "TIN", "ITIN", "EIN", "NEQ", "BN"
  * Government IDs: "passport", "drivers-license", "national-ID", "DNI", "cedula"
  * Financial: "account-number", "routing-number", "IBAN", "SWIFT", "credit-card"
  * Employment: "T4", "W-2", "1099", "pay-stub", "employee-ID"
  * Health: "health-card", "RAMQ", "insurance-ID", "prescription-number"
- If a number pattern is present, add BOTH the abbreviation (e.g. "RUT") and its
  common full name (e.g. "Chilean tax ID") as separate tags.
- Include the document type as a tag (e.g. "tax-slip", "bank-statement", "invoice").

Respond with ONLY the JSON object, no other text."""


class ClassificationService:
    """Classify documents using GPT-4o."""

    def __init__(self):
        settings = get_settings()
        self._client = openai.OpenAI(api_key=settings.openai_api_key)
        self._model = settings.openai_chat_model

    def classify(self, text: str, filename: str = "") -> ClassificationResult:
        """Classify a document from its extracted text. Truncates to ~500 words."""
        words = text.split()
        truncated = " ".join(words[:500])

        response = self._client.chat.completions.create(
            model=self._model,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": f"Filename: {filename}\n\nDocument text:\n{truncated}",
                },
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
        )

        raw = response.choices[0].message.content
        data = json.loads(raw)

        usage = response.usage
        data["prompt_tokens"] = usage.prompt_tokens if usage else 0
        data["completion_tokens"] = usage.completion_tokens if usage else 0
        data["total_tokens"] = usage.total_tokens if usage else 0

        return ClassificationResult(**data)

    def detect_language(self, image_url: str) -> str | None:
        """Probe an image URL with vision and return ISO 639-1 language code.

        Used to pick the right Tesseract language pack BEFORE OCR. Cheap
        single-token-ish call (~50 tokens). Returns None on any failure so
        callers can fall back to the multi-language default.
        """
        try:
            response = self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You identify the primary language of a document image. "
                            "Reply with ONLY the ISO 639-1 two-letter code (e.g. 'en', "
                            "'fr', 'es', 'de', 'it', 'pt', 'nl', 'ja', 'zh', 'ko', 'ar', "
                            "'ru'). No quotes, no extra text."
                        ),
                    },
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": "Language?"},
                            {"type": "image_url", "image_url": {"url": image_url}},
                        ],
                    },
                ],
                max_tokens=8,
                temperature=0.0,
            )
            raw = (response.choices[0].message.content or "").strip().lower()
            # Pull the first 2-letter alpha token
            code = "".join(c for c in raw[:4] if c.isalpha())[:2]
            if len(code) == 2:
                logger.info("[lang-detect] %s", code)
                return code
            return None
        except Exception as exc:
            logger.warning("[lang-detect] failed: %s", exc)
            return None
