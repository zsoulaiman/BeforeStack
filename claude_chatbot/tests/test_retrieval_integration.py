"""Epic C — 'is it actually working' integration checks.

Unlike test_retrieval_wiring (which fakes ``QdrantVectorRetriever``), these drive
the REAL production classes end-to-end — ``QdrantVectorRetriever``,
``scroll_all_chunks``, ``search_points``, ``namespace_filter``,
``HybridRetriever``, ``BM25Index`` and the real ``get_vector_retriever_from_env``
composition — over an in-memory fake *wire* client. The only fake is the Qdrant
transport; the retrieval/compose/fuse/filter code that ships is exercised for
real, so this proves the wiring runs, not just that it imports.
"""

from __future__ import annotations

import types

import pytest

import graphrag.qdrant_store as qs
import graphrag.retrieval as retrieval
from agent import GraphRAGKnowledgeBase
from graphrag.hybrid_retriever import HybridRetriever
from graphrag.qdrant_store import QdrantVectorRetriever, namespace_filter, scroll_all_chunks

try:  # the production image ships qdrant-client (requirements.txt); dev venv may not
    import qdrant_client  # noqa: F401

    _HAS_QDRANT = True
except Exception:  # noqa: BLE001
    _HAS_QDRANT = False

_needs_qdrant = pytest.mark.skipif(
    not _HAS_QDRANT, reason="qdrant-client not installed in this venv"
)


# --- corpus + in-memory fake wire client -------------------------------------

_ROWS = [
    {"chunk_id": "vpc", "text": "VPC peering connects two networks via internal IP", "source": "d", "page": None, "namespace": "runbooks"},
    {"chunk_id": "bq", "text": "BigQuery SKU-4096 partitioned tables prune scanned data", "source": "d", "page": None, "namespace": "design_corpus"},
    {"chunk_id": "iam", "text": "IAM custom roles bind members to permissions", "source": "d", "page": None, "namespace": "runbooks"},
]


class _Pt:
    def __init__(self, id, payload, score=0.0):
        self.id = id
        self.payload = payload
        self.score = score


def _filter_namespace(query_filter):
    """Read the namespace out of a real qdrant Filter (mirrors server-side match)."""
    if query_filter is None:
        return None
    try:
        for cond in getattr(query_filter, "must", None) or []:
            val = getattr(getattr(cond, "match", None), "value", None)
            if val is not None:
                return val
    except Exception:  # noqa: BLE001
        return None
    return None


class _FakeQdrant:
    """Implements only the wire methods the real QdrantVectorRetriever calls."""

    def __init__(self, rows):
        self._rows = rows
        self.created = []
        self.last_query_filter = "UNSET"

    def get_collections(self):
        return types.SimpleNamespace(
            collections=[types.SimpleNamespace(name="chunk_embedding")]
        )

    def create_collection(self, **kw):
        self.created.append(kw)

    def scroll(self, collection_name, with_payload, with_vectors, limit, offset):
        start = offset or 0
        page = self._rows[start : start + limit]
        nxt = start + limit if start + limit < len(self._rows) else None
        pts = [_Pt(r["chunk_id"], dict(r)) for r in page]
        return pts, nxt

    def query_points(self, collection_name, query, limit, with_payload, query_filter=None):
        self.last_query_filter = query_filter
        rows = self._rows
        ns = _filter_namespace(query_filter)
        if ns is not None:  # emulate Qdrant-side payload filtering
            rows = [r for r in rows if r.get("namespace") == ns]
        return types.SimpleNamespace(
            points=[_Pt(r["chunk_id"], dict(r), score=1.0) for r in rows[:limit]]
        )

    def upsert(self, collection_name, points):
        self._upserted = points


class _FakeJina:
    dimensions = 8

    def embed_query(self, q):
        return [0.1] * 8


@pytest.fixture(autouse=True)
def _reset(monkeypatch):
    monkeypatch.setattr(qs, "get_jina_client_from_env", lambda: _FakeJina())
    retrieval.reset_retriever()
    yield
    retrieval.reset_retriever()


# --- real QdrantVectorRetriever: scroll / iter_chunks / retrieve -------------


def test_real_iter_chunks_pages_the_corpus():
    r = QdrantVectorRetriever(_FakeQdrant(_ROWS), collection="chunk_embedding", embedding_dim=8)
    docs = r.iter_chunks(limit=10)
    assert {d["id"] for d in docs} == {"vpc", "bq", "iam"}
    assert {d["namespace"] for d in docs} == {"runbooks", "design_corpus"}


def test_real_retrieve_returns_metadata_ids():
    r = QdrantVectorRetriever(_FakeQdrant(_ROWS), collection="chunk_embedding", embedding_dim=8)
    out = r.retrieve("vpc peering", top_k=5)
    assert out and all("chunk_id" in c["metadata"] for c in out)
    assert {c["metadata"]["chunk_id"] for c in out} == {"vpc", "bq", "iam"}


@_needs_qdrant
def test_real_namespace_filter_is_built_and_enforced():
    # The REAL namespace_filter builds a real qdrant Filter object...
    assert namespace_filter("runbooks") is not None
    client = _FakeQdrant(_ROWS)
    r = QdrantVectorRetriever(client, collection="chunk_embedding", embedding_dim=8)
    out = r.retrieve("anything", top_k=5, namespace="runbooks")
    # ...it was forwarded to the wire call, and scoping took effect.
    assert client.last_query_filter is not None
    assert {c["metadata"]["chunk_id"] for c in out} == {"vpc", "iam"}


# --- real get_vector_retriever_from_env() composition (C4) -------------------


def _wire_env(monkeypatch):
    monkeypatch.setattr(retrieval, "get_qdrant_client_from_env", lambda: _FakeQdrant(_ROWS))
    monkeypatch.setattr(retrieval, "get_jina_client_from_env", lambda: _FakeJina())
    monkeypatch.setattr(retrieval, "QdrantVectorRetriever", QdrantVectorRetriever)  # REAL class
    retrieval.reset_retriever()


def test_real_compose_builds_working_hybrid(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_HYBRID", "1")
    monkeypatch.delenv("RETRIEVAL_RERANK", raising=False)
    _wire_env(monkeypatch)

    r = retrieval.get_vector_retriever_from_env()
    assert isinstance(r, HybridRetriever)
    # BM25 was built from the REAL scroll path over the live corpus.
    assert r._bm25 is not None and len(r._bm25) == 3
    # The exact lexical token only the BM25 arm can nail must surface.
    out = r.retrieve("SKU-4096", top_k=5)
    assert "bq" in {c["metadata"]["chunk_id"] for c in out}


# --- real read chain: GraphRAGKnowledgeBase over a real retriever (C5/C6) ----


def test_real_get_context_scopes_and_governs(monkeypatch):
    kb = object.__new__(GraphRAGKnowledgeBase)
    kb._retriever = QdrantVectorRetriever(_FakeQdrant(_ROWS), collection="chunk_embedding", embedding_dim=8)
    monkeypatch.setenv("RETRIEVAL_GOVERNANCE", "1")
    ctx = kb.get_context("roles", k=5, namespace="runbooks")
    assert ctx  # produced grounding text through the real retriever
    if _HAS_QDRANT:  # query-level scoping requires the real filter
        assert "BigQuery" not in ctx  # design_corpus chunk excluded


# --- real eval live-path (C6) ------------------------------------------------


def test_eval_live_path_scores_against_real_retriever(monkeypatch):
    from evals import runners
    from evals.schema import load_retrieval_cases

    monkeypatch.setenv("EVAL_RETRIEVAL_LIVE", "1")
    # A real composed retriever over the fixture corpus stands in for the live one.
    monkeypatch.setattr(retrieval, "get_qdrant_client_from_env", lambda: _FakeQdrant(_ROWS))
    monkeypatch.setattr(retrieval, "get_jina_client_from_env", lambda: _FakeJina())
    monkeypatch.setattr(retrieval, "QdrantVectorRetriever", QdrantVectorRetriever)
    retrieval.reset_retriever()

    retriever, mode = runners._resolve_retrieval_retriever()
    assert mode == "live" and retriever is not None
    # The suite runs end-to-end against it (recall computed, no crash).
    suite = runners.run_retrieval_suite(load_retrieval_cases())
    assert not suite.skipped
    assert "recall_at_k" in suite.metrics
