from __future__ import annotations

import os
import uuid
from datetime import datetime
from typing import Dict

from fastapi import APIRouter, Depends, HTTPException

from auth import require_auth_user
from cache import cache, generate_principal_cache_key, invalidate_tenant_cache

from .chunking import chunk_text
from .embeddings_jina import get_jina_client_from_env
from .extraction import extract_entities_and_relationships
from .models import (
    ApproveProposalRequest,
    IngestProposal,
    IngestTextRequest,
    RejectProposalRequest,
    RetrievalRequest,
    RetrievalResult,
    TextChunk,
)
from .networkx_store import NetworkXGraphStore
from .retrieval import get_vector_retriever_from_env

router = APIRouter(prefix="/api/graphrag", tags=["graphrag"])

_PROPOSALS: Dict[str, IngestProposal] = {}

_GRAPH_STORE = None


def _get_graph_store():
    """Process-local in-memory graph store (Neo4j removed; Qdrant handles vectors).

    The graph + world-model features are best-effort and live in memory for the
    lifetime of the server process. They are populated via the ingestion API
    (``/ingest/text`` -> ``/approve``) and are not persisted across restarts.
    """
    global _GRAPH_STORE
    if _GRAPH_STORE is None:
        _GRAPH_STORE = NetworkXGraphStore()
    return _GRAPH_STORE


@router.get("/health")
async def health(_: Dict = Depends(require_auth_user)):
    return {"ok": True, "timestamp": datetime.utcnow().isoformat()}


@router.post("/query", response_model=RetrievalResult)
async def query(req: RetrievalRequest, user: Dict = Depends(require_auth_user)):
    ttl = int(os.getenv("GRAPHRAG_QUERY_CACHE_TTL_SECONDS") or "300")
    cache_key = generate_principal_cache_key(
        user,
        "graphrag:query",
        {
            "query": req.query,
            "mode": req.mode,
            "top_k": req.top_k,
            "platform": req.platform,
        },
    )

    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    trace: Dict[str, object] = {"mode": req.mode, "top_k": req.top_k}

    retriever = get_vector_retriever_from_env()
    vector_chunks: list[TextChunk] = []
    if req.mode in ("vector", "hybrid") and retriever is not None:
        raw = retriever.retrieve(req.query, top_k=req.top_k)
        vector_chunks = [
            TextChunk(
                id=str((c.get("metadata") or {}).get("chunk_id") or ""),
                text=str(c.get("text") or ""),
                source=str((c.get("metadata") or {}).get("source") or "unknown"),
                page=(c.get("metadata") or {}).get("page"),
                score=float(c.get("score") or 0.0),
            )
            for c in raw
        ]
        trace["vector_used"] = True
    else:
        trace["vector_used"] = False

    graph = _get_graph_store()
    entities = []
    paths = []
    if req.mode in ("graph", "hybrid"):
        # In-memory NetworkX graph: substring entity search over what has been
        # ingested via the /ingest + /approve API in this server process.
        entities = graph.search_entities(req.query, limit=req.top_k)

        trace["graph_entities"] = len(entities)
        if len(entities) >= 2:
            paths = graph.paths_between(
                entities[0].id, entities[1].id, max_hops=3, limit=3
            )
            trace["graph_paths"] = len(paths)

    fused_parts = []
    if vector_chunks:
        fused_parts.append("\n\n".join([c.text for c in vector_chunks[: req.top_k]]))
    if entities:
        fused_parts.append(
            "\n".join([f"[ENTITY] {e.type}: {e.name}" for e in entities[: req.top_k]])
        )

    fused_context = "\n\n".join([p for p in fused_parts if p]).strip()

    result = RetrievalResult(
        query=req.query,
        mode=req.mode,
        vector_chunks=vector_chunks,
        entities=entities,
        paths=paths,
        fused_context=fused_context,
        trace=trace,
    )

    cache.set(cache_key, result.model_dump(mode="json"), ttl)
    return result


@router.post("/ingest/text", response_model=IngestProposal)
async def ingest_text(req: IngestTextRequest, user: Dict = Depends(require_auth_user)):
    proposal_id = uuid.uuid4().hex

    # 1) Chunk + embed
    jina = get_jina_client_from_env()
    if jina is None:
        raise HTTPException(status_code=400, detail="JINA_API_KEY not configured")

    parts = chunk_text(req.text)
    embeddings = jina.embed_passages(parts) if parts else []

    chunks: list[TextChunk] = []
    for i, text in enumerate(parts):
        cid = f"chunk_{proposal_id}_{i}"
        emb = embeddings[i] if i < len(embeddings) else None
        chunks.append(
            TextChunk(id=cid, text=text, source=req.source, page=None, embedding=emb)
        )

    # 2) Extract entities/relationships with Claude
    extraction = extract_entities_and_relationships(req.text, source=req.source)

    proposal = IngestProposal(
        proposal_id=proposal_id,
        entities=extraction.entities,
        relationships=extraction.relationships,
        chunks=chunks,
        confidence=extraction.confidence,
        created_at=datetime.utcnow(),
        source=req.source,
        status="pending",
    )

    _PROPOSALS[proposal_id] = proposal
    return proposal


@router.post("/proposals/{proposal_id}/approve")
async def approve_proposal(
    proposal_id: str, _: ApproveProposalRequest, user: Dict = Depends(require_auth_user)
):
    p = _PROPOSALS.get(proposal_id)
    if not p:
        raise HTTPException(status_code=404, detail="Proposal not found")

    # Entities/relationships -> in-memory NetworkX graph (best-effort).
    graph = _get_graph_store()
    graph.upsert_entities(p.entities)
    graph.upsert_relationships(p.relationships)

    # Chunk embeddings -> Qdrant vector store (the source of truth for RAG).
    retriever = get_vector_retriever_from_env()
    chunks_upserted = 0
    if retriever is not None:
        chunk_rows = [
            {
                "id": ch.id,
                "text": ch.text,
                "source": ch.source,
                "page": ch.page,
                "embedding": ch.embedding,
            }
            for ch in (p.chunks or [])
            if ch.embedding is not None
        ]
        if chunk_rows:
            chunks_upserted = retriever.upsert_chunks(chunk_rows)

    invalidate_tenant_cache(user, "graphrag:query")
    invalidate_tenant_cache(user, "worldmodel:state")

    p.status = "approved"
    _PROPOSALS[proposal_id] = p
    return {"success": True, "proposal": p, "chunks_upserted": chunks_upserted}


@router.post("/proposals/{proposal_id}/reject")
async def reject_proposal(
    proposal_id: str, _: RejectProposalRequest, __: Dict = Depends(require_auth_user)
):
    p = _PROPOSALS.get(proposal_id)
    if not p:
        raise HTTPException(status_code=404, detail="Proposal not found")
    p.status = "rejected"
    _PROPOSALS[proposal_id] = p
    return {"success": True, "proposal": p}
