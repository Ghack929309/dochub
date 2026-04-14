import asyncio
from types import SimpleNamespace

import pytest

from backend.services.search_service import SearchService


class _FakeEmbeddingService:
    async def embed_single_async(self, _query: str) -> list[float]:
        return [0.1, 0.2, 0.3]


def _result_row(document_id: str, **overrides):
    base = {
        "document_id": document_id,
        "title": f"Document {document_id}",
        "filename": f"{document_id}.pdf",
        "category": "Financial",
        "summary": f"Summary for {document_id}",
        "tags": ["important"],
        "created_at": None,
        "snippet": f"Snippet for {document_id}",
        "score": 0.0,
        "rrf_score": 0.02,
        "similarity": 0.7,
        "kw_score": 0.4,
    }
    base.update(overrides)
    return base


def test_rrf_merge_retains_keyword_score_for_shared_results():
    vector_rows = [
        {
            "document_id": "doc-1",
            "title": "Shared",
            "summary": "Vector summary",
            "chunk_content": "Vector snippet",
            "similarity": 0.83,
        }
    ]
    keyword_rows = [
        {
            "document_id": "doc-1",
            "title": "Shared",
            "summary": "Keyword summary",
            "kw_score": 0.67,
        }
    ]

    rrf_merge = getattr(SearchService, "_rrf_merge")
    merged = rrf_merge(vector_rows, keyword_rows, limit=10)

    assert len(merged) == 1
    assert merged[0]["kw_score"] == pytest.approx(0.67)
    assert merged[0]["chunk_content"] == "Vector snippet"
    assert merged[0]["similarity"] == pytest.approx(0.83)


def test_apply_confidence_scores_is_monotonic_and_normalized():
    rows = [
        _result_row("doc-1", rrf_score=0.036, similarity=0.91, kw_score=0.92),
        _result_row("doc-2", rrf_score=0.028, similarity=0.74, kw_score=0.43),
        _result_row("doc-3", rrf_score=0.019, similarity=0.49, kw_score=0.18),
    ]

    apply_confidence_scores = getattr(SearchService, "_apply_confidence_scores")
    scored = apply_confidence_scores(rows)
    scores = [row["score"] for row in scored]

    assert scores == sorted(scores, reverse=True)
    assert all(0.0 <= score <= 1.0 for score in scores)
    assert scores[0] > scores[-1]


# ── Helpers for async monkeypatching ─────────────────────────────────────


async def _fake_keyword_search(_self, query, user_id, limit, category):
    return [
        {
            "document_id": "doc-a",
            "title": "Alpha",
            "filename": "alpha.pdf",
            "category": "Financial",
            "summary": "Alpha summary",
            "tags": ["tax"],
            "created_at": None,
            "kw_score": 0.8,
        },
        {
            "document_id": "doc-b",
            "title": "Bravo",
            "filename": "bravo.pdf",
            "category": "Financial",
            "summary": "Bravo summary",
            "tags": ["bank"],
            "created_at": None,
            "kw_score": 0.5,
        },
    ]


async def _fake_vector_search(
    _self, query_vector, user_id, limit, category, embedding_model
):
    return [
        {
            "document_id": "doc-a",
            "title": "Alpha",
            "filename": "alpha.pdf",
            "category": "Financial",
            "summary": "Alpha summary",
            "tags": ["tax"],
            "created_at": None,
            "chunk_content": "alpha vector snippet",
            "similarity": 0.86,
        },
        {
            "document_id": "doc-b",
            "title": "Bravo",
            "filename": "bravo.pdf",
            "category": "Financial",
            "summary": "Bravo summary",
            "tags": ["bank"],
            "created_at": None,
            "chunk_content": "bravo vector snippet",
            "similarity": 0.71,
        },
    ]


async def _fake_fuzzy_search(_self, query, user_id, limit, category):
    return []


async def _fake_content_search(_self, query, user_id, limit, category):
    return []


async def _fake_record_analytics(_self, **kwargs):
    pass


# ── Integration-style tests ─────────────────────────────────────────────


@pytest.mark.asyncio
async def test_search_uses_post_rerank_confidence_scores(monkeypatch):
    service = SearchService(embedding_svc=_FakeEmbeddingService(), reranker=object())

    monkeypatch.setattr(
        "backend.services.search_service.get_settings",
        lambda: SimpleNamespace(openai_embedding_model="test-model"),
    )
    monkeypatch.setattr(SearchService, "_keyword_search", _fake_keyword_search)
    monkeypatch.setattr(SearchService, "_vector_search", _fake_vector_search)
    monkeypatch.setattr(SearchService, "_fuzzy_search", _fake_fuzzy_search)
    monkeypatch.setattr(SearchService, "_content_search", _fake_content_search)
    monkeypatch.setattr(SearchService, "_record_analytics", _fake_record_analytics)
    monkeypatch.setattr(
        service,
        "_do_rerank",
        lambda query, rows: [
            {**rows[1], "rerank_score": 4.2},
            {**rows[0], "rerank_score": 1.1},
        ],
    )

    results = await service.search(query="bank documents", user_id="user-1")

    assert [result.document_id for result in results] == ["doc-b", "doc-a"]
    assert all(0.0 <= result.score <= 1.0 for result in results)
    assert results[0].score > results[1].score
    assert results[0].score > 0.5


@pytest.mark.asyncio
async def test_fuzzy_fallback_triggers_when_keyword_returns_empty(monkeypatch):
    """Fuzzy search should be called when keyword search returns 0 results."""

    fuzzy_called = False

    async def _empty_keyword(_self, query, user_id, limit, category):
        return []

    async def _tracking_fuzzy(_self, query, user_id, limit, category):
        nonlocal fuzzy_called
        fuzzy_called = True
        return [
            {
                "document_id": "doc-fuzzy",
                "title": "Fuzzy Match",
                "filename": "fuzzy.pdf",
                "category": "Financial",
                "summary": "Found by fuzzy",
                "tags": ["receipt"],
                "created_at": None,
                "kw_score": 0.45,
            }
        ]

    service = SearchService(embedding_svc=_FakeEmbeddingService(), reranker=None)
    monkeypatch.setattr(
        "backend.services.search_service.get_settings",
        lambda: SimpleNamespace(openai_embedding_model="test-model"),
    )
    monkeypatch.setattr(SearchService, "_keyword_search", _empty_keyword)
    monkeypatch.setattr(SearchService, "_vector_search", _fake_vector_search)
    monkeypatch.setattr(SearchService, "_fuzzy_search", _tracking_fuzzy)
    monkeypatch.setattr(SearchService, "_content_search", _fake_content_search)
    monkeypatch.setattr(SearchService, "_record_analytics", _fake_record_analytics)

    results = await service.search(query="receit", user_id="user-1")

    assert fuzzy_called, "Fuzzy search should be triggered when keyword returns empty"
    doc_ids = [r.document_id for r in results]
    assert "doc-fuzzy" in doc_ids


@pytest.mark.asyncio
async def test_analytics_is_called_with_correct_data(monkeypatch):
    """Verify that _record_analytics is called with the right parameters."""

    captured = {}

    async def _capture_analytics(_self, **kwargs):
        captured.update(kwargs)

    service = SearchService(embedding_svc=_FakeEmbeddingService(), reranker=None)
    monkeypatch.setattr(
        "backend.services.search_service.get_settings",
        lambda: SimpleNamespace(openai_embedding_model="test-model"),
    )
    monkeypatch.setattr(SearchService, "_keyword_search", _fake_keyword_search)
    monkeypatch.setattr(SearchService, "_vector_search", _fake_vector_search)
    monkeypatch.setattr(SearchService, "_fuzzy_search", _fake_fuzzy_search)
    monkeypatch.setattr(SearchService, "_content_search", _fake_content_search)
    monkeypatch.setattr(SearchService, "_record_analytics", _capture_analytics)

    results = await service.search(
        query="tax documents", user_id="user-42", limit=10, category="Financial"
    )
    # Let the fire-and-forget analytics task run
    await asyncio.sleep(0)

    assert captured["user_id"] == "user-42"
    assert captured["query"] == "tax documents"
    assert captured["result_count"] == len(results)
    assert captured["category_filter"] == "Financial"
    assert captured["embedding_source"] in ("cache", "api")
    assert isinstance(captured["latency_ms"], int)
    assert captured["latency_ms"] >= 0
