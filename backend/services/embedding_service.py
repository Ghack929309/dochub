import logging

import openai

from backend.config import get_settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Generate embeddings via OpenAI text-embedding-3-small."""

    def __init__(self):
        settings = get_settings()
        self._client = openai.OpenAI(api_key=settings.openai_api_key)
        self._model = settings.openai_embedding_model

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        """Embed a batch of texts. Returns list of 1536-dim vectors."""
        if not texts:
            return []

        response = self._client.embeddings.create(
            model=self._model,
            input=texts,
        )
        return [item.embedding for item in response.data]

    def embed_single(self, text: str) -> list[float]:
        """Embed a single text string."""
        return self.embed_texts([text])[0]
