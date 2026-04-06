import logging
import threading

from sentence_transformers import CrossEncoder

logger = logging.getLogger(__name__)

_model_lock = threading.Lock()
_model: CrossEncoder | None = None


def _get_model() -> CrossEncoder:
    """Lazy-init singleton CrossEncoder (loads ~100MB model on first call)."""
    global _model
    if _model is None:
        with _model_lock:
            if _model is None:
                _model = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")
                logger.info("CrossEncoder ms-marco-MiniLM-L6-v2 loaded")
    return _model


class RerankerService:
    """Re-scores search results using a cross-encoder for better ranking."""

    def rerank(
        self,
        query: str,
        results: list[dict],
        content_key: str = "snippet",
        top_k: int | None = None,
    ) -> list[dict]:
        """
        Re-rank results by cross-encoder score.

        Args:
            query: The user's search query
            results: List of result dicts (must have content_key field)
            content_key: Key in each result dict containing the text to score
            top_k: If set, return only top_k results after reranking

        Returns:
            Results list reordered by cross-encoder score (highest first).
            Each result dict gets a 'rerank_score' field added.
        """
        if not results:
            return results

        model = _get_model()

        # Build query-document pairs for the cross-encoder
        pairs = [(query, r.get(content_key, "")) for r in results]

        # Score all pairs in one batch (fast — ~30ms for 20 pairs on CPU)
        scores = model.predict(pairs)

        # Attach scores and sort descending
        for result, score in zip(results, scores):
            result["rerank_score"] = float(score)

        reranked = sorted(results, key=lambda r: r["rerank_score"], reverse=True)

        if top_k is not None:
            reranked = reranked[:top_k]

        return reranked
