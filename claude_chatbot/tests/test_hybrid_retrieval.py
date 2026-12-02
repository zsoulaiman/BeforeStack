"""WS2.2 — hybrid retrieval primitives (BM25 + RRF) tests (offline)."""

from __future__ import annotations

from graphrag.bm25_index import BM25Index, tokenize
from graphrag.fusion import fuse_results, reciprocal_rank_fusion
from graphrag.hybrid_retriever import HybridRetriever, retrieval_hybrid_enabled

DOCS = [
    {
        "id": "a",
        "text": "general overview of cloud storage classes and options",
        "source": "doc1",
    },
    {
        "id": "b",
        "text": "the error code SKU-4096 indicates a quota exceeded condition",
        "source": "doc2",
    },
    {
        "id": "c",
        "text": "networking and load balancing best practices",
        "source": "doc3",
    },
]


class _FakeDense:
    """Dense retriever stub that always returns chunk 'a' (semantic-ish hit)."""

    def retrieve(self, query, top_k=6):
        return [
            {
                "text": "general",
                "score": 0.9,
                "metadata": {"chunk_id": "a", "source": "doc1"},
            }
        ]


def test_tokenize_keeps_identifiers():
    assert "gcp.billing" in tokenize("Use gcp.billing for spend")
    assert "sku-4096" in tokenize("error SKU-4096 here")


def test_bm25_exact_term_match_ranks_first():
    # The whole point of BM25: an exact rare-token match (SKU, error code) beats
    # docs the dense retriever might surface semantically.
    results = BM25Index(DOCS).search("SKU-4096 quota", top_k=3)
    assert results, "expected a lexical match"
    assert results[0]["metadata"]["chunk_id"] == "b"


def test_bm25_empty_query_returns_empty():
    assert BM25Index(DOCS).search("", top_k=3) == []


def test_rrf_ranks_shared_docs_above_singletons():
    fused = reciprocal_rank_fusion([["a", "b", "c"], ["b", "a", "d"]])
    ids = [doc_id for doc_id, _ in fused]
    assert set(ids) == {"a", "b", "c", "d"}
    assert set(ids[:2]) == {"a", "b"}  # present in both lists → ranked higher


def test_fuse_results_dedupes_by_chunk_id():
    dense = [
        {"text": "x", "score": 0.9, "metadata": {"chunk_id": "a", "source": "doc1"}}
    ]
    sparse = [
        {"text": "y", "score": 4.2, "metadata": {"chunk_id": "b", "source": "doc2"}},
        {"text": "x", "score": 1.0, "metadata": {"chunk_id": "a", "source": "doc1"}},
    ]
    fused = fuse_results([dense, sparse], top_k=5)
    ids = sorted(r["metadata"]["chunk_id"] for r in fused)
    assert ids == ["a", "b"]  # 'a' deduped across both lists


def test_hybrid_combines_dense_and_sparse():
    hybrid = HybridRetriever(_FakeDense(), BM25Index(DOCS))
    out = hybrid.retrieve("SKU-4096", top_k=3)
    ids = {r["metadata"]["chunk_id"] for r in out}
    assert "b" in ids  # sparse contributes the exact-term doc the dense arm missed
    assert "a" in ids  # dense arm's hit is preserved


def test_hybrid_falls_back_to_dense_without_lexical_hit():
    hybrid = HybridRetriever(_FakeDense(), BM25Index(DOCS))
    out = hybrid.retrieve("zzzzz nonexistent", top_k=3)
    assert [r["metadata"]["chunk_id"] for r in out] == ["a"]


def test_flag_defaults_off(monkeypatch):
    monkeypatch.delenv("RETRIEVAL_HYBRID", raising=False)
    assert retrieval_hybrid_enabled() is False
    monkeypatch.setenv("RETRIEVAL_HYBRID", "1")
    assert retrieval_hybrid_enabled() is True
