"""
Query Understanding Service — multilingual, domain-aware query rewriting.

Translates non-English queries, expands domain-specific abbreviations
(NEQ, RUT, SIN, SSN, etc.), and enriches search terms so both keyword
and vector search produce better results.
"""

import json
import logging
import time

import openai

from backend.config import get_settings

logger = logging.getLogger(__name__)


SYSTEM_PROMPT = """\
You are a query understanding engine for a personal document management system.
Your job is to rewrite user search queries so they find the right documents.

The user stores personal documents: tax forms, bank statements, IDs, bills,
contracts, medical records, immigration papers, pay stubs, receipts, etc.

Given a user query (in ANY language), respond with a JSON object:

{
  "english_query": "<the query translated to English, preserving intent>",
  "keyword_terms": "<space-separated English search terms for full-text search>",
  "detected_language": "<ISO 639-1 code, e.g. en, fr, es>"
}

Rules for keyword_terms:
- ALWAYS include the core English terms from the translated query
- Expand abbreviations and domain-specific codes to their full forms AND common
  document names that contain them. Examples:
  * "NEQ" → "NEQ numéro entreprise Québec business number registration"
  * "RUT" → "RUT Rol Único Tributario Chilean tax ID identification number"
  * "SIN" → "SIN Social Insurance Number Canada"
  * "SSN" → "SSN Social Security Number"
  * "NAS" → "NAS numéro assurance sociale Social Insurance Number"
  * "T4" → "T4 tax slip employment income"
  * "W-2" → "W-2 wage tax statement"
- If the user asks for a "number" (e.g. "find my rut number"), include number
  format patterns and related document types that would CONTAIN such a number
- Include 4-8 terms total, prioritizing the most discriminating terms
- Do NOT include generic filler words (the, my, all, find, etc.)

Respond with ONLY the JSON object, no other text."""


class QueryUnderstandingResult:
    """Result of query understanding — provides separate queries for keyword and vector search."""

    __slots__ = (
        "english_query",
        "keyword_terms",
        "detected_language",
        "original_query",
    )

    def __init__(
        self,
        original_query: str,
        english_query: str,
        keyword_terms: str,
        detected_language: str,
    ):
        self.original_query = original_query
        self.english_query = english_query
        self.keyword_terms = keyword_terms
        self.detected_language = detected_language

    @property
    def embedding_query(self) -> str:
        """Query for embedding — use the English translation for consistency."""
        return self.english_query

    @property
    def search_query(self) -> str:
        """Query for keyword/fuzzy search — enriched terms."""
        return self.keyword_terms


class QueryUnderstandingService:
    """Translates, expands, and enriches search queries using GPT-4o-mini.

    Runs asynchronously via AsyncOpenAI so it can overlap with the embedding call.
    """

    def __init__(self):
        settings = get_settings()
        self._async_client = openai.AsyncOpenAI(api_key=settings.openai_api_key)
        self._model = settings.openai_chat_model

    async def understand(self, query: str) -> QueryUnderstandingResult:
        """Rewrite a user query into optimised search terms.

        Returns a QueryUnderstandingResult with separate queries for
        keyword search (expanded English terms) and embedding (English translation).
        On failure, falls back to using the original query for both.
        """
        t = time.perf_counter()
        try:
            response = await self._async_client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": query},
                ],
                response_format={"type": "json_object"},
                max_tokens=200,
                temperature=0.0,
            )
            raw = response.choices[0].message.content.strip()
            data = json.loads(raw)

            result = QueryUnderstandingResult(
                original_query=query,
                english_query=data.get("english_query", query),
                keyword_terms=data.get("keyword_terms", query),
                detected_language=data.get("detected_language", "en"),
            )
            ms = (time.perf_counter() - t) * 1000
            logger.info(
                "query_understand: lang=%s %.0fms  %r → kw=%r  emb=%r",
                result.detected_language,
                ms,
                query,
                result.keyword_terms,
                result.english_query,
            )
            return result
        except Exception as exc:
            ms = (time.perf_counter() - t) * 1000
            logger.warning(
                "query_understand failed (%.0fms), using original: %s", ms, exc
            )
            return QueryUnderstandingResult(
                original_query=query,
                english_query=query,
                keyword_terms=query,
                detected_language="en",
            )
