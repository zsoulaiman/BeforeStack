"""C4 — hybrid + rerank wired into the single shared retriever entry point.

Verifies that ``get_vector_retriever_from_env`` composes dense + BM25 (+ rerank)
under ``RETRIEVAL_HYBRID`` while staying dense-only by default, that the BM25
index is built from the live corpus, and that namespace scoping + ingest
passthroughs work — all with fakes (no live Qdrant/Jina).
"""

from __future__ import annotations

import types

import pytest

import graphrag.retrieval as retrieval
from graphrag.bm25_index import BM25Index
from graphrag.hybrid_retriever import HybridRetriever
from graphrag.qdrant_store import namespace_filter, scroll_all_chunks


# --- fakes -------------------------------------------------------------------


class _FakeDense:
    """Stands in for QdrantVectorRetriever: retrieve + iter_chunks + upsert."""

    def __init__(self):
        self._corpus = [
            {"id": "a", "text": "alpha runbook restart pod", "namespace": "runbooks"},
            {"id": "b", "text": "beta design canvas diagram", "namespace": "design_corpus"},
            {"id": "c", "text": "gamma runbook oncall page", "namespace": "runbooks"},
        ]
        self.calls = []

    def retrieve(self, query, top_k=6, namespace=None):
        self.calls.append((query, top_k, namespace))
        docs = self._corpus
        if namespace:
            docs = [d for d in docs if d["namespace"] == namespace]
        return [
            {
                "text": d["text"],
                "score": 1.0,
                "metadata": {"chunk_id": d["id"], "source": "s", "namespace": d["namespace"]},
            }
            for d in docs
        ]

    def iter_chunks(self, limit=5000):
        return list(self._corpus)[:limit]

    def upsert_chunks(self, chunks):
        self._corpus.extend(chunks)
        return len(chunks)

    def close(self):
        pass


@pytest.fixture(autouse=True)
def _reset_retriever_cache():
    """Drop the shared module-global retriever before and after each test so a
    faked retriever never leaks across tests."""
    retrieval.reset_retriever()
    yield
    retrieval.reset_retriever()


def _wire_env(monkeypatch, dense):
    monkeypatch.setattr(retrieval, "get_qdrant_client_from_env", lambda: object())
    monkeypatch.setattr(
        retrieval, "get_jina_client_from_env", lambda: types.SimpleNamespace(dimensions=8)
    )
    monkeypatch.setattr(retrieval, "QdrantVectorRetriever", lambda **kw: dense)
    retrieval.reset_retriever()


# --- entry-point composition (C4) -------------------------------------------


def test_dense_only_by_default(monkeypatch):
    monkeypatch.delenv("RETRIEVAL_HYBRID", raising=False)
    dense = _FakeDense()
    _wire_env(monkeypatch, dense)
    got = retrieval.get_vector_retriever_from_env()
    assert got is dense  # zero behaviour change when the flag is off


def test_hybrid_composed_when_flag_on(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_HYBRID", "1")
    monkeypatch.delenv("RETRIEVAL_RERANK", raising=False)
    dense = _FakeDense()
    _wire_env(monkeypatch, dense)
    got = retrieval.get_vector_retriever_from_env()
    assert isinstance(got, HybridRetriever)
    # BM25 was built from the dense corpus (3 docs) — lexical arm is live.
    assert got._bm25 is not None and len(got._bm25) == 3
    retrieval.reset_retriever()


def test_hybrid_empty_corpus_stays_dense_only(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_HYBRID", "1")
    dense = _FakeDense()
    dense._corpus = []
    _wire_env(monkeypatch, dense)
    got = retrieval.get_vector_retriever_from_env()
    assert isinstance(got, HybridRetriever) and got._bm25 is None
    retrieval.reset_retriever()


# --- namespace scoping (C5 foundation) --------------------------------------


def test_hybrid_namespace_scopes_both_arms():
    dense = _FakeDense()
    bm25 = BM25Index(dense.iter_chunks())
    hybrid = HybridRetriever(dense, bm25)
    out = hybrid.retrieve("runbook", top_k=5, namespace="runbooks")
    ids = {r["metadata"]["chunk_id"] for r in out}
    # Only the two runbooks chunks survive; the design chunk is filtered out.
    assert ids == {"a", "c"}
    assert dense.calls[-1][2] == "runbooks"  # namespace forwarded to dense arm


def test_hybrid_passthrough_upsert_and_iter():
    dense = _FakeDense()
    hybrid = HybridRetriever(dense, None)
    n = hybrid.upsert_chunks([{"id": "z", "text": "zeta", "namespace": "runbooks"}])
    assert n == 1
    assert any(c["id"] == "z" for c in hybrid.iter_chunks())


# --- corpus scroll + filter helpers -----------------------------------------


def test_scroll_all_chunks_pages_until_exhausted():
    def _pt(i, ns):
        return types.SimpleNamespace(
            id=i, payload={"chunk_id": f"c{i}", "text": f"t{i}", "namespace": ns}
        )

    class _Client:
        def __init__(self):
            self._pages = [([_pt(1, "runbooks"), _pt(2, "runbooks")], "off1"), ([_pt(3, "design_corpus")], None)]
            self._i = 0

        def scroll(self, **kw):
            page = self._pages[self._i]
            self._i += 1
            return page

    docs = scroll_all_chunks(_Client(), "col", limit=10)
    assert [d["id"] for d in docs] == ["c1", "c2", "c3"]
    assert docs[0]["namespace"] == "runbooks"


def test_namespace_filter_graceful_without_qdrant():
    # No namespace → no filter. Unimportable qdrant models → None (no crash).
    assert namespace_filter("") is None
    assert namespace_filter(None) is None
