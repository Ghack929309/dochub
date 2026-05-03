import asyncio
import logging
import threading
import time

from sentence_transformers import CrossEncoder

logger = logging.getLogger(__name__)

_model_lock = threading.Lock()
_model: CrossEncoder | None = None


def _preview_text(value: str, max_len: int = 120) -> str:
    normalized = " ".join(value.split())
    if len(normalized) <= max_len:
        return normalized
    return f"{normalized[: max_len - 3]}..."


def _get_model() -> CrossEncoder:
    """Lazy-init singleton CrossEncoder (loads ~100MB model on first call)."""
    global _model
    if _model is None:
        with _model_lock:
            if _model is None:
                _model = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")
                logger.info("CrossEncoder ms-marco-MiniLM-L6-v2 loaded")
    return _model


def warmup_reranker() -> None:
    """Pre-load the cross-encoder model so the first search is fast.

    Call this explicitly from the API app lifespan (app.py) so the model
    only loads in the API process — NOT in the worker or any other importer.
    """
    try:
        _get_model()
    except Exception as exc:
        logger.warning("Reranker warmup failed (non-fatal): %s", exc)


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
            logger.info("Reranker skipped: no results to score")
            return results

        model = _get_model()

        logger.info(
            "Reranker start: query=%r candidates=%d content_key=%s top_k=%s",
            query,
            len(results),
            content_key,
            top_k if top_k is not None else "all",
        )

        empty_candidates = 0
        for index, result in enumerate(results[:5], start=1):
            content = str(result.get(content_key, "") or "")
            if not content.strip():
                empty_candidates += 1
            logger.info(
                "Reranker input[%d]: doc=%s title=%r base_score=%s snippet_len=%d snippet=%r",
                index,
                result.get("document_id"),
                result.get("title"),
                result.get("score"),
                len(content),
                _preview_text(content),
            )

        for result in results[5:]:
            content = str(result.get(content_key, "") or "")
            if not content.strip():
                empty_candidates += 1

        if empty_candidates:
            logger.info(
                "Reranker input contains %d empty candidates",
                empty_candidates,
            )

        # Build query-document pairs for the cross-encoder
        pairs = [(query, r.get(content_key, "")) for r in results]

        # Score all pairs in one batch (fast — ~30ms for 20 pairs on CPU)
        started_at = time.perf_counter()
        scores = model.predict(pairs)
        elapsed_ms = (time.perf_counter() - started_at) * 1000

        score_values = [float(score) for score in scores]
        logger.info(
            "Reranker scored %d candidates in %.1fms (min=%.4f max=%.4f avg=%.4f)",
            len(score_values),
            elapsed_ms,
            min(score_values),
            max(score_values),
            sum(score_values) / len(score_values),
        )

        # Attach scores and sort descending
        for result, score in zip(results, scores):
            result["rerank_score"] = float(score)

        reranked = sorted(results, key=lambda r: r["rerank_score"], reverse=True)

        for index, result in enumerate(reranked[:5], start=1):
            logger.info(
                "Reranker output[%d]: doc=%s title=%r base_score=%s rerank_score=%.4f",
                index,
                result.get("document_id"),
                result.get("title"),
                result.get("score"),
                float(result["rerank_score"]),
            )

        if top_k is not None:
            reranked = reranked[:top_k]
            logger.info("Reranker truncated output to top_k=%d", top_k)

        logger.info("Reranker complete: returning %d results", len(reranked))

        return reranked

    async def rerank_async(
        self,
        query: str,
        results: list[dict],
        content_key: str = "snippet",
        top_k: int | None = None,
    ) -> list[dict]:
        """Non-blocking wrapper around :meth:`rerank`.

        Offloads CPU-bound cross-encoder inference to a thread pool so the
        asyncio event loop is not stalled during the ~55ms (avg) prediction
        step. Safe to call with ``await`` from any async context.
        """
        return await asyncio.to_thread(
            self.rerank, query, results, content_key, top_k
        )
