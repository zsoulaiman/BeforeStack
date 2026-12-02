"""WS2.4 — reranker tests (offline; the ZeroEntropy HTTP call is mocked)."""

from __future__ import annotations

from graphrag.reranker import (
    IdentityReranker,
    ZeroEntropyReranker,
    get_reranker_from_env,
    rerank_enabled,
    rerank_results,
)

RESULTS = [
    {"text": "doc a", "score": 0.1, "metadata": {"chunk_id": "a"}},
    {"text": "doc b", "score": 0.2, "metadata": {"chunk_id": "b"}},
    {"text": "doc c", "score": 0.3, "metadata": {"chunk_id": "c"}},
]


def _ids(results):
    return [r["metadata"]["chunk_id"] for r in results]


def test_identity_reranker_trims():
    assert _ids(IdentityReranker().rerank("q", RESULTS, top_k=2)) == ["a", "b"]


def test_flag_default_off(monkeypatch):
    monkeypatch.delenv("RETRIEVAL_RERANK", raising=False)
    assert rerank_enabled() is False
    monkeypatch.setenv("RETRIEVAL_RERANK", "1")
    assert rerank_enabled() is True


def test_rerank_results_without_reranker_returns_prefix(monkeypatch):
    monkeypatch.delenv("RETRIEVAL_RERANK", raising=False)
    assert _ids(rerank_results("q", RESULTS, top_k=2)) == ["a", "b"]


def test_get_reranker_requires_flag_and_key(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_RERANK", "1")
    monkeypatch.delenv("ZEROENTROPY_API_KEY", raising=False)
    assert get_reranker_from_env() is None
    monkeypatch.setenv("ZEROENTROPY_API_KEY", "ze_test")
    assert isinstance(get_reranker_from_env(), ZeroEntropyReranker)


def test_zeroentropy_maps_results_by_index(monkeypatch):
    captured = {}

    class _Resp:
        def raise_for_status(self):
            return None

        def json(self):
            # API returns reranked order c, b, a (by index 2,1,0)
            return {
                "results": [
                    {"index": 2, "relevance_score": 0.99},
                    {"index": 1, "relevance_score": 0.50},
                    {"index": 0, "relevance_score": 0.10},
                ]
            }

    def fake_post(url, headers=None, json=None, timeout=None):
        captured.update(url=url, headers=headers, json=json)
        return _Resp()

    monkeypatch.setattr("graphrag.reranker.requests.post", fake_post)
    out = ZeroEntropyReranker("ze_test", model="zerank-2").rerank("q", RESULTS, top_k=2)
    assert _ids(out) == ["c", "b"]
    assert out[0]["score"] == 0.99
    assert captured["json"]["model"] == "zerank-2"
    assert captured["json"]["documents"] == ["doc a", "doc b", "doc c"]
    assert captured["headers"]["Authorization"] == "Bearer ze_test"


def test_zeroentropy_falls_back_on_error(monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError("network down")

    monkeypatch.setattr("graphrag.reranker.requests.post", boom)
    out = ZeroEntropyReranker("ze_test").rerank("q", RESULTS, top_k=2)
    assert _ids(out) == ["a", "b"]  # graceful: pre-rerank order preserved


def test_hybrid_invokes_reranker():
    from graphrag.bm25_index import BM25Index
    from graphrag.hybrid_retriever import HybridRetriever

    docs = [
        {"id": "a", "text": "alpha alpha", "source": "d1"},
        {"id": "b", "text": "beta beta", "source": "d2"},
    ]

    class _FakeDense:
        def retrieve(self, query, top_k=6):
            return [
                {
                    "text": "alpha",
                    "score": 0.9,
                    "metadata": {"chunk_id": "a", "source": "d1"},
                }
            ]

    class _ReverseReranker:
        def rerank(self, query, results, top_k=8):
            return list(reversed(results))[:top_k]

    hybrid = HybridRetriever(_FakeDense(), BM25Index(docs), reranker=_ReverseReranker())
    out = hybrid.retrieve("beta", top_k=2)
    assert set(_ids(out)) == {"a", "b"} and len(out) == 2
