import logging

import openai

from backend.config import get_settings

logger = logging.getLogger(__name__)

# Only expand queries with this many words or fewer
MAX_WORDS_FOR_EXPANSION = 3

EXPANSION_PROMPT = """You are a search query expander for a document management system.
Given a short search query, expand it into a richer query that includes synonyms,
related terms, and common document types that match the intent.

Rules:
- Return ONLY the expanded query text, nothing else
- Keep the original terms and add 3-5 related terms
- Focus on document-related terminology
- Do not add explanations or formatting

Examples:
- "tax" -> "tax return W-2 1099 tax filing IRS"
- "car" -> "car vehicle automobile insurance registration title"
- "medical" -> "medical records health insurance prescription doctor visit"

Query: {query}
Expanded query:"""


class QueryExpansionService:
    """Expands short/vague queries using GPT-4o-mini for better search recall."""

    def __init__(self):
        settings = get_settings()
        self._client = openai.OpenAI(api_key=settings.openai_api_key)
        self._model = settings.openai_chat_model  # gpt-4o-mini

    def should_expand(self, query: str) -> bool:
        """Return True if query is short enough to benefit from expansion."""
        return len(query.split()) <= MAX_WORDS_FOR_EXPANSION

    def expand(self, query: str) -> str:
        """
        Expand a short query into a richer search query.
        Returns the original query if expansion fails or is not needed.
        """
        if not self.should_expand(query):
            return query

        try:
            response = self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "user", "content": EXPANSION_PROMPT.format(query=query)}
                ],
                max_tokens=100,
                temperature=0.0,
            )
            expanded = response.choices[0].message.content.strip()
            if expanded:
                logger.info("Query expanded: %r -> %r", query, expanded)
                return expanded
        except Exception as exc:
            logger.warning("Query expansion failed, using original: %s", exc)

        return query
