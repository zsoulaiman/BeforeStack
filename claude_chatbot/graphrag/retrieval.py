from __future__ import annotations

import logging
import os
from typing import Any, Optional

from .embeddings_jina import get_jina_client_from_env
from .qdrant_store import QdrantVectorRetriever, get_qdrant_client_from_env

logger = logging.getLogger("graphrag.retrieval")

# Backwards-compatible alias: call sites historically imported the retriever
# class from this module. The implementation now lives in ``qdrant_store`` and
# is backed by Qdrant (Neo4j vector index removed).
VectorRetriever = QdrantVectorRetriever

# The single shared retriever (C4). Holds either the dense Qdrant retriever or,
# when ``RETRIEVAL_HYBRID`` is on, a ``HybridRetriever`` composed of dense +
# BM25 (+ optional rerank). ``HybridRetriever`` passes ``upsert_chunks`` /
# ``iter_chunks`` through to the dense arm, so it stays a drop-in for every call
# site (ingest + read) — a single entry point, as the backlog requires.
_RETRIEVER: Optional[Any] = None


def reset_retriever() -> None:
    """Test/ops hook — drop the cached retriever so the next call rebuilds it.

    The hybrid/rerank composition + BM25 index are decided once at first build
    (from env flags + the live corpus); call this after changing flags or
    re-ingesting so the change takes effect.
    """
    global _RETRIEVER
    _RETRIEVER = None


def _build_bm25_from_dense(dense: Any):
    """Build a BM25 index from the live corpus (best-effort). ``None`` on failure."""
    try:
        from .bm25_index import BM25Index

        max_docs = int(os.getenv("RETRIEVAL_BM25_MAX_DOCS") or "5000")
        docs = dense.iter_chunks(limit=max_docs)
        if not docs:
            logger.warning("retrieval: BM25 corpus empty; staying dense-only")
            return None
        logger.info("retrieval: built BM25 index over %d chunks", len(docs))
        return BM25Index(docs)
    except Exception as exc:  # noqa: BLE001 - hybrid is best-effort
        logger.warning("retrieval: BM25 index build failed (%s)", type(exc).__name__)
        return None


def _compose_read_retriever(dense: QdrantVectorRetriever) -> Any:
    """Wrap the dense retriever with BM25 + rerank when the flags are on (C4)."""
    from .hybrid_retriever import retrieval_hybrid_enabled

    if not retrieval_hybrid_enabled():
        return dense

    from .hybrid_retriever import HybridRetriever
    from .reranker import get_reranker_from_env

    bm25 = _build_bm25_from_dense(dense)
    reranker = get_reranker_from_env()
    logger.info(
        "retrieval: hybrid enabled (bm25=%s, rerank=%s)",
        bool(bm25),
        bool(reranker),
    )
    return HybridRetriever(dense, bm25, reranker=reranker)


def get_vector_retriever_from_env() -> Optional[Any]:
    """Return the shared retriever when QDRANT_URL + JINA_API_KEY are set (C4).

    * Default (``RETRIEVAL_HYBRID`` off): a dense Qdrant retriever — unchanged.
    * ``RETRIEVAL_HYBRID=1``: a ``HybridRetriever`` (dense + BM25, RRF-fused),
      plus reranking when ``RETRIEVAL_RERANK=1`` + ``ZEROENTROPY_API_KEY``.

    Returns ``None`` (RAG disabled) if Qdrant or Jina is unconfigured, mirroring
    the previous best-effort behaviour so callers degrade gracefully.
    """
    global _RETRIEVER
    if _RETRIEVER is not None:
        return _RETRIEVER

    client = get_qdrant_client_from_env()
    if client is None:
        return None

    jina = get_jina_client_from_env()
    if jina is None:
        return None

    try:
        dim = int(getattr(jina, "dimensions", 2048))
    except Exception:
        dim = 2048

    collection = (os.getenv("QDRANT_COLLECTION") or "chunk_embedding").strip()
    try:
        dense = QdrantVectorRetriever(
            client=client, collection=collection, embedding_dim=dim
        )
        _RETRIEVER = _compose_read_retriever(dense)
    except Exception:
        _RETRIEVER = None
    return _RETRIEVER
