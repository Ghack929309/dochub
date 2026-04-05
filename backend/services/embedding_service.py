import logging
from dataclasses import dataclass

import openai

from backend.config import get_settings

logger = logging.getLogger(__name__)


@dataclass
class EmbeddingResult:
    vectors: list[list[float]]
    total_tokens: int


class EmbeddingService:
    """Generate embeddings via OpenAI text-embedding-3-small."""

    def __init__(self):
        settings = get_settings()
        self._client = openai.OpenAI(api_key=settings.openai_api_key)
        self._model = settings.openai_embedding_model

    def embed_texts(self, texts: list[str]) -> EmbeddingResult:
        """Embed a batch of texts. Returns vectors + token usage."""
        if not texts:
            return EmbeddingResult(vectors=[], total_tokens=0)

        response = self._client.embeddings.create(
            model=self._model,
            input=texts,
        )
        vectors = [item.embedding for item in response.data]
        total_tokens = response.usage.total_tokens if response.usage else 0
        return EmbeddingResult(vectors=vectors, total_tokens=total_tokens)

    def embed_single(self, text: str) -> list[float]:
        """Embed a single text string."""
        result = self.embed_texts([text])
        return result.vectors[0]
