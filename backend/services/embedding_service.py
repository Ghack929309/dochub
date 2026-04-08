import logging
from dataclasses import dataclass

import openai
import tiktoken

from backend.config import get_settings

logger = logging.getLogger(__name__)

_MAX_EMBEDDING_TOKENS = 8191

# Short texts (< 2 000 chars) are always under the 8 191-token limit.
# Skipping tiktoken tokenisation saves ~5-10 ms per search query.
_FAST_PATH_CHAR_LIMIT = 2000


@dataclass
class EmbeddingResult:
    vectors: list[list[float]]
    total_tokens: int


class EmbeddingService:
    """Generate embeddings via OpenAI text-embedding-3-large.

    Exposes both synchronous helpers (used by the ingestion pipeline) and an
    async helper (used by the search service) backed by ``openai.AsyncOpenAI``
    for zero-thread-pool overhead and HTTP/2 connection reuse.
    """

    def __init__(self):
        settings = get_settings()
        self._client = openai.OpenAI(api_key=settings.openai_api_key)
        self._async_client = openai.AsyncOpenAI(api_key=settings.openai_api_key)
        self._model = settings.openai_embedding_model
        self._dimensions = settings.openai_embedding_dimensions
        self._enc = tiktoken.encoding_for_model(self._model)

    @property
    def model_name(self) -> str:
        return self._model

    def _truncate(self, text: str) -> str:
        """Truncate text to fit within OpenAI's embedding token limit.

        Fast-path: texts shorter than ``_FAST_PATH_CHAR_LIMIT`` characters are
        returned as-is because they can never exceed the 8 191-token limit.
        """
        if len(text) < _FAST_PATH_CHAR_LIMIT:
            return text
        tokens = self._enc.encode(text)
        if len(tokens) <= _MAX_EMBEDDING_TOKENS:
            return text
        logger.warning(
            "Truncating embedding input from %d to %d tokens",
            len(tokens), _MAX_EMBEDDING_TOKENS,
        )
        return self._enc.decode(tokens[:_MAX_EMBEDDING_TOKENS])

    # ── Sync helpers (ingestion pipeline) ────────────────────────────────

    def embed_texts(self, texts: list[str]) -> EmbeddingResult:
        """Embed a batch of texts. Returns vectors + token usage."""
        if not texts:
            return EmbeddingResult(vectors=[], total_tokens=0)

        texts = [self._truncate(t) for t in texts]

        response = self._client.embeddings.create(
            model=self._model,
            input=texts,
            dimensions=self._dimensions,
        )
        vectors = [item.embedding for item in response.data]
        total_tokens = response.usage.total_tokens if response.usage else 0
        return EmbeddingResult(vectors=vectors, total_tokens=total_tokens)

    def embed_single(self, text: str) -> list[float]:
        """Embed a single text string (sync)."""
        result = self.embed_texts([text])
        return result.vectors[0]

    # ── Async helpers (search service) ───────────────────────────────────

    async def embed_single_async(self, text: str) -> list[float]:
        """Embed a single text using the async OpenAI client.

        Avoids ``run_in_executor`` overhead and benefits from httpx HTTP/2
        connection multiplexing and persistent TLS sessions.
        """
        text = self._truncate(text)
        response = await self._async_client.embeddings.create(
            model=self._model,
            input=[text],
            dimensions=self._dimensions,
        )
        return response.data[0].embedding

    async def warmup(self) -> None:
        """Pre-warm the async OpenAI connection (TLS handshake + HTTP/2).

        Call once during application startup so the first real search query
        does not pay the ~100-300 ms TLS negotiation cost.
        """
        try:
            await self._async_client.embeddings.create(
                model=self._model,
                input=["warmup"],
                dimensions=self._dimensions,
            )
            logger.info("OpenAI async connection pre-warmed")
        except Exception as exc:
            logger.warning("OpenAI warmup failed (non-fatal): %s", exc)
