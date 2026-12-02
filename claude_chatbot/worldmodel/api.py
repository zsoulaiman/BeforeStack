from __future__ import annotations

import os
import uuid
from typing import Dict

from fastapi import APIRouter, Depends

from auth import require_auth_user
from cache import cache, generate_principal_cache_key

from .engine import build_metric, monte_carlo_cost_projection
from .models import (
    SimulationRequest,
    SimulationResponse,
    SimulationResult,
    WorldState,
    WorldStateEdge,
    WorldStateEntity,
    WorldStateRequest,
)

router = APIRouter(prefix="/api/worldmodel", tags=["worldmodel"])


@router.get("/health")
async def health(_: Dict = Depends(require_auth_user)):
    return {"ok": True}


@router.post("/state", response_model=WorldState)
async def state(req: WorldStateRequest, user: Dict = Depends(require_auth_user)):
    ttl = int(os.getenv("WORLDMODEL_STATE_CACHE_TTL_SECONDS") or "300")
    cache_key = generate_principal_cache_key(
        user,
        "worldmodel:state",
        {
            "query": req.query,
            "max_entities": req.max_entities,
            "platform": req.platform,
        },
    )

    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    # Graph + world-model run on the in-memory NetworkX store populated via
    # graphrag ingestion (Neo4j removed; Qdrant handles vector retrieval). This
    # is best-effort and returns an empty state if nothing has been ingested in
    # this server process.
    from graphrag.api import _get_graph_store

    graph = _get_graph_store()
    found = graph.search_entities(req.query, limit=req.max_entities)

    entities = [
        WorldStateEntity(
            id=str(e.id),
            type=str(e.type or "Entity"),
            name=str(e.name or e.id),
            properties=dict(e.properties or {}),
        )
        for e in found
    ]

    edges = []
    seen_edges = set()
    for i in range(len(found) - 1):
        for pth in graph.paths_between(
            found[i].id, found[i + 1].id, max_hops=2, limit=2
        ):
            for r in pth.relationships:
                key = (r.from_id, r.type, r.to_id)
                if key in seen_edges:
                    continue
                seen_edges.add(key)
                edges.append(
                    WorldStateEdge(
                        type=str(r.type or "RELATED"),
                        from_id=str(r.from_id or ""),
                        to_id=str(r.to_id or ""),
                        properties=dict(r.properties or {}),
                    )
                )

    notes = [] if entities else ["No matches"]
    result = WorldState(query=req.query, entities=entities, edges=edges, notes=notes)
    cache.set(cache_key, result.model_dump(mode="json"), ttl)
    return result


@router.post("/simulate", response_model=SimulationResponse)
async def simulate(req: SimulationRequest, _: Dict = Depends(require_auth_user)):
    # This is the beginning of the World Model. We will extend it with more presales metrics
    # (win probability, risk, compliance blockers, migration effort) as the graph becomes richer.
    request_id = uuid.uuid4().hex

    # Defaults can be overridden per scenario
    base_monthly_cost = 5000.0
    growth_mu = 0.03
    growth_sigma = 0.15

    results = []
    for scenario in req.scenarios:
        assumptions = scenario.assumptions or {}
        bmc = float(assumptions.get("base_monthly_cost", base_monthly_cost))
        mu = float(assumptions.get("growth_mu", growth_mu))
        sigma = float(assumptions.get("growth_sigma", growth_sigma))

        samples = monte_carlo_cost_projection(
            runs=req.runs,
            horizon_days=req.horizon_days,
            base_monthly_cost=bmc,
            growth_mu=mu,
            growth_sigma=sigma,
        )

        metric = build_metric("monthly_cost_at_horizon", "USD/month", samples)
        narrative = (
            f"Scenario '{scenario.name}' projected monthly cost at {req.horizon_days} days. "
            f"P50={metric.p50:.2f} {metric.unit} (P10={metric.p10:.2f}, P90={metric.p90:.2f}). "
            f"Assumptions: base_monthly_cost={bmc}, growth_mu={mu}, growth_sigma={sigma}."
        )
        results.append(
            SimulationResult(
                scenario=scenario.name, metrics=[metric], narrative=narrative
            )
        )

    return SimulationResponse(
        request_id=request_id,
        query=req.query,
        results=results,
        trace={"runs": req.runs, "horizon_days": req.horizon_days},
    )
