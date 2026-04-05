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
- "tags": a list of 3-7 relevant tags
- "language": ISO 639-1 language code (e.g. "en", "fr", "es")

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
