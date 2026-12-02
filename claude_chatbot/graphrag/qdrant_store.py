"""Qdrant-backed vector store for Diana GraphRAG.

Replaces the previous Neo4j vector index (``chunk_embedding``). The public
``QdrantVectorRetriever`` mirrors the old ``Neo4jVectorRetriever`` API
(``retrieve(query, top_k) -> List[{text, score, metadata}]``) so existing call
sites (``agent.py``, ``services/diana/helpers.py``, ``graphrag/api.py``) are
unchanged.

Configuration (env):
- ``QDRANT_URL``        e.g. ``http://qdrant:6333`` (required to enable)
- ``QDRANT_API_KEY``    optional
- ``QDRANT_COLLECTION`` chunk collection name (default ``chunk_embedding``)

Embeddings are produced by Jina (see ``embeddings_jina``); dimension defaults
to 2048 to match ``jina-embeddings-v4``.
"""

from __future__ import annotations

import os
import uuid
from typing import Any, Dict, List, Optional

from .embeddings_jina import get_jina_client_from_env

DEFAULT_COLLECTION = "chunk_embedding"
DEFAULT_DIM = 2048


def get_qdrant_client_from_env():
    """Return a configured QdrantClient, or ``None`` if Qdrant is not set up.

    Best-effort: never raises so callers can degrade gracefully.
    """
    url = (os.getenv("QDRANT_URL") or "").strip()
    if not url:
        return None
    try:
        from qdrant_client import QdrantClient
    except Exception:
        return None
    api_key = (os.getenv("QDRANT_API_KEY") or "").strip() or None
    try:
        return QdrantClient(url=url, api_key=api_key, timeout=30.0)
    except Exception:
        return None


def _point_id(raw: str) -> str:
    """Qdrant point ids must be unsigned ints or UUIDs.

    The codebase uses string ids (e.g. ``doc:hash:chunk_3``), so derive a
    deterministic UUID from the string (re-ingesting the same id overwrites).
    """
    return str(uuid.uuid5(uuid.NAMESPACE_URL, str(raw)))


def ensure_collection(client, collection: str, dim: int) -> None:
    """Create the collection (cosine) if it does not already exist."""
    try:
        from qdrant_client.models import Distance, VectorParams

        existing = {c.name for c in client.get_collections().collections}
        if collection not in existing:
            client.create_collection(
                collection_name=collection,
                vectors_config=VectorParams(size=int(dim), distance=Distance.COSINE),
            )
    except Exception:
        # Best-effort; a real upsert/search will surface hard failures.
        return


def upsert_points(client, collection: str, points: List[Dict[str, Any]]) -> int:
    """Upsert ``[{id, vector, payload}]`` rows. Returns count upserted."""
    if not points:
        return 0
    try:
        from qdrant_client.models import PointStruct

        structs = [
            PointStruct(
                id=_point_id(p["id"]),
                vector=list(p["vector"]),
                payload=dict(p.get("payload") or {}),
            )
            for p in points
            if p.get("vector")
        ]
        if not structs:
            return 0
        client.upsert(collection_name=collection, points=structs)
        return len(structs)
    except Exception:
        return 0


def namespace_filter(namespace: Optional[str]):
    """Build a Qdrant filter matching ``payload.namespace == namespace``.

    Returns ``None`` (no filtering) when ``namespace`` is falsy or the
    ``qdrant_client`` models are unavailable, so callers degrade to unscoped
    search rather than crashing.
    """
    if not namespace:
        return None
    try:
        from qdrant_client.models import FieldCondition, Filter, MatchValue
    except Exception:
        return None
    return Filter(
        must=[FieldCondition(key="namespace", match=MatchValue(value=str(namespace)))]
    )


def scroll_all_chunks(
    client, collection: str, *, limit: int = 5000, batch: int = 256
) -> List[Dict[str, Any]]:
    """Page the whole collection into ``[{id, text, source, page, namespace}]``.

    Used to (re)build the in-memory BM25 index from the live corpus (C4). Caps
    at ``limit`` documents and never raises (returns what it gathered so a slow
    or partial scroll still yields a usable lexical index).
    """
    out: List[Dict[str, Any]] = []
    offset = None
    try:
        while len(out) < limit:
            points, offset = client.scroll(
                collection_name=collection,
                with_payload=True,
                with_vectors=False,
                limit=min(batch, limit - len(out)),
                offset=offset,
            )
            if not points:
                break
            for p in points:
                payload = getattr(p, "payload", None) or {}
                out.append(
                    {
                        "id": payload.get("chunk_id") or str(getattr(p, "id", "")),
                        "text": payload.get("text") or "",
                        "source": payload.get("source"),
                        "page": payload.get("page"),
                        "namespace": payload.get("namespace"),
                    }
                )
            if offset is None:
                break
    except Exception:
        return out
    return out


def search_points(
    client, collection: str, vector: List[float], top_k: int, query_filter=None
) -> List[Any]:
    """Vector search returning Qdrant scored points (newest API, with fallback)."""
    try:
        res = client.query_points(
            collection_name=collection,
            query=list(vector),
            limit=int(top_k),
            with_payload=True,
            query_filter=query_filter,
        )
        return list(getattr(res, "points", []) or [])
    except Exception:
        try:  # older qdrant-client
            return list(
                client.search(
                    collection_name=collection,
                    query_vector=list(vector),
                    limit=int(top_k),
                    with_payload=True,
                    query_filter=query_filter,
                )
            )
        except Exception:
            return []


class QdrantVectorRetriever:
    """Vector retriever over a Qdrant collection of text chunks."""

    def __init__(
        self,
        client,
        collection: str = DEFAULT_COLLECTION,
        embedding_dim: int = DEFAULT_DIM,
    ):
        self._client = client
        self._collection = collection
        self._dim = int(embedding_dim)
        ensure_collection(self._client, self._collection, self._dim)

    def close(self) -> None:
        try:
            self._client.close()
        except Exception:
            return

    def upsert_chunks(self, chunks: List[Dict[str, Any]]) -> int:
        """Upsert chunk dicts ``{id, text, source?, page?, embedding}`` to Qdrant."""
        points: List[Dict[str, Any]] = []
        for ch in chunks or []:
            emb = ch.get("embedding")
            if not emb:
                continue
            raw_id = str(ch.get("id") or uuid.uuid4().hex)
            points.append(
                {
                    "id": raw_id,
                    "vector": emb,
                    "payload": {
                        "text": ch.get("text") or "",
                        "source": ch.get("source"),
                        "page": ch.get("page"),
                        "chunk_id": raw_id,
                        # C5: skill-scoped corpus namespace (None until ingest
                        # stamps it; the retrieve filter degrades gracefully).
                        "namespace": ch.get("namespace"),
                    },
                }
            )
        return upsert_points(self._client, self._collection, points)

    def iter_chunks(self, limit: int = 5000) -> List[Dict[str, Any]]:
        """Return the corpus as plain chunk dicts (for building the BM25 index)."""
        return scroll_all_chunks(self._client, self._collection, limit=limit)

    def retrieve(
        self, query: str, top_k: int = 6, namespace: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        jina = get_jina_client_from_env()
        if jina is None:
            return []
        try:
            embedding = jina.embed_query(query)
        except Exception:
            return []

        query_filter = namespace_filter(namespace)
        out: List[Dict[str, Any]] = []
        for p in search_points(
            self._client, self._collection, embedding, top_k, query_filter=query_filter
        ):
            payload = getattr(p, "payload", None) or {}
            out.append(
                {
                    "text": payload.get("text") or "",
                    "score": float(getattr(p, "score", 0.0) or 0.0),
                    "metadata": {
                        "source": payload.get("source"),
                        "chunk_id": payload.get("chunk_id"),
                        "page": payload.get("page"),
                        "namespace": payload.get("namespace"),
                    },
                }
            )
        return out
