"""Runtime-native cognitive tools (Epic D — Tools-as-pull).

Execution helpers for the cognitive capabilities the unified runtime exposes as
**on-demand tools**, dissolving the Cognitive Core's engines into tools without
the agent depending on the ``DianaCognitiveCore`` singleton:

* ``world_model`` (D1) — inspect/update the *designed* architecture: the
  Design -> Proposal -> Terraform handoff. Backed by the architecture-STATE
  repository (``services``/``connections``), **not** the residual NetworkX graph
  (which the convergence is retiring).
* ``predict_cost`` / ``predict_availability`` (D2) — wrap the learning engine's
  predictors. Slim-image safe: the engine already falls back to a heuristic when
  xgboost / trained model artifacts are absent, and we surface the ``mode``
  (``"model"`` vs ``"heuristic"``) so the caller knows.
* ``validate_plan`` (D4) — **deterministic** structural validation of a proposed
  architecture/plan (no LLM call), folding the planner's validation criteria
  (dangling references, duplicate ids, SPOFs, missing HA/cache/monitoring) into
  a cheap, reproducible tool.

Design notes:
  * Every function returns a JSON **string** (ready to hand back as a
    ``tool_result``). They never raise to the caller — failures are returned as
    ``{"error": ...}`` so a tool call can't crash a turn.
  * Imports are lazy: the learning engine (numpy / optional xgboost) is only
    imported when a prediction is actually requested, so a turn that never
    predicts pays nothing and ``import diana.tools_runtime`` stays light.
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict, List, Optional, Tuple

# --- service-key classification (deterministic, substring-based) -------------

_DB_HINTS = ("sql", "database", "firestore", "spanner", "bigtable", "bigquery", "datastore", "mongo", "postgres", "mysql")
_COMPUTE_HINTS = ("compute", "cloud_run", "cloudrun", "gke", "kubernetes", "instance", "vm", "app_engine", "appengine", "function", "ec2", "lambda")
_LB_HINTS = ("load_balanc", "loadbalanc", "load-balanc", "lb", "ingress", "traffic_director", "application_gateway")
_CACHE_HINTS = ("cache", "redis", "memorystore", "memcache", "elasticache")
_MONITORING_HINTS = ("monitor", "logging", "observability", "prometheus", "cloudwatch")


def _service_key(node: Dict[str, Any]) -> str:
    """Best-effort service key from a node (learning-engine or designer shape)."""
    data = node.get("data") if isinstance(node, dict) else None
    if isinstance(data, dict) and data.get("serviceKey"):
        return str(data.get("serviceKey"))
    return str(node.get("serviceKey") or node.get("key") or node.get("id") or "")


def _node_id(node: Dict[str, Any]) -> str:
    if not isinstance(node, dict):
        return ""
    return str(node.get("id") or _service_key(node) or "")


def normalize_architecture(payload: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Coerce an architecture payload into the learning-engine ``(nodes, edges)`` shape.

    Accepts either:
      * the learning-engine shape — ``{"nodes": [...], "edges": [...]}`` (nodes
        carry ``data.serviceKey``; edges carry ``source``/``target``), or
      * the architecture-state shape — ``{"services": [...], "connections": [...]}``
        (services carry ``key``/``label``/``cluster``; connections carry
        ``from``/``to``).

    Returns ``(nodes, edges)`` in the learning-engine shape.
    """
    if not isinstance(payload, dict):
        return [], []

    nodes = payload.get("nodes")
    edges = payload.get("edges")
    if isinstance(nodes, list) or isinstance(edges, list):
        return list(nodes or []), list(edges or [])

    services = payload.get("services") or []
    connections = payload.get("connections") or []
    out_nodes: List[Dict[str, Any]] = []
    for svc in services:
        if not isinstance(svc, dict):
            continue
        key = svc.get("key") or svc.get("serviceKey") or svc.get("id") or "unknown"
        out_nodes.append(
            {
                "id": svc.get("id") or key,
                "data": {
                    "serviceKey": key,
                    "label": svc.get("label") or key,
                    "cluster": svc.get("cluster", ""),
                },
            }
        )
    out_edges: List[Dict[str, Any]] = []
    for conn in connections:
        if not isinstance(conn, dict):
            continue
        out_edges.append(
            {
                "source": conn.get("source") or conn.get("from") or "",
                "target": conn.get("target") or conn.get("to") or "",
            }
        )
    return out_nodes, out_edges


# --- D2: predict_cost / predict_availability ---------------------------------

_LEARNING_ENGINE: Any = None


def _learning_engine() -> Any:
    """Lazily build + cache the shared learning engine (numpy / optional xgboost)."""
    global _LEARNING_ENGINE
    if _LEARNING_ENGINE is None:
        from diana.learning_engine import DianaLearningEngine

        data_dir = os.path.join(os.getenv("DIANA_DATA_DIR", "./diana_data"), "learning")
        _LEARNING_ENGINE = DianaLearningEngine(data_dir=data_dir)
    return _LEARNING_ENGINE


def reset_learning_engine() -> None:
    """Test hook — drop the cached engine so env / data changes take effect."""
    global _LEARNING_ENGINE
    _LEARNING_ENGINE = None


def _prediction_mode(engine: Any, predictor_key: str) -> str:
    """Whether a trained model backs this predictor, or the heuristic fallback."""
    try:
        models = getattr(engine, "models", {}) or {}
        return "model" if models.get(predictor_key) is not None else "heuristic"
    except Exception:  # noqa: BLE001
        return "heuristic"


def execute_predict(kind: str, payload: Optional[Dict[str, Any]]) -> str:
    """Execute ``predict_cost`` / ``predict_availability`` and return JSON."""
    nodes, edges = normalize_architecture(payload or {})
    if not nodes:
        return json.dumps(
            {
                "error": "no architecture provided",
                "hint": "pass the design as nodes+edges or services+connections",
            }
        )
    try:
        engine = _learning_engine()
    except Exception as exc:  # noqa: BLE001 - missing numpy / import failure
        return json.dumps({"error": f"prediction engine unavailable: {exc}"})

    try:
        if kind == "cost":
            res = engine.predict_cost(nodes, edges)
            return json.dumps(
                {
                    "metric": "monthly_cost_usd",
                    "predicted_value": round(float(res.predicted_value), 2),
                    "confidence": round(float(res.confidence), 3),
                    "mode": _prediction_mode(engine, "cost_predictor"),
                    "explanation": res.explanation,
                    "components": len(nodes),
                }
            )
        if kind == "availability":
            res = engine.predict_availability(nodes, edges)
            return json.dumps(
                {
                    "metric": "availability_percent",
                    "predicted_value": round(float(res.predicted_value), 4),
                    "confidence": round(float(res.confidence), 3),
                    "mode": _prediction_mode(engine, "availability_predictor"),
                    "explanation": res.explanation,
                    "components": len(nodes),
                }
            )
    except Exception as exc:  # noqa: BLE001
        return json.dumps({"error": f"prediction failed: {exc}"})
    return json.dumps({"error": f"unknown prediction kind: {kind}"})


# --- D4: validate_plan (deterministic) ---------------------------------------


def execute_validate_plan(payload: Optional[Dict[str, Any]]) -> str:
    """Structurally validate a proposed architecture/plan. No LLM call.

    Folds the planner's validation criteria into a deterministic check:
      * every connection endpoint must reference a known component,
      * no duplicate component ids,
      * best-practice flags: multi-compute without a load balancer, a database
        without a cache, components without monitoring, and single points of
        failure (in-degree >= 2).
    """
    nodes, edges = normalize_architecture(payload or {})
    issues: List[str] = []
    suggestions: List[str] = []

    ids: List[str] = [_node_id(n) for n in nodes if isinstance(n, dict)]
    id_set = {i for i in ids if i}

    # Duplicate component ids.
    seen: set[str] = set()
    dups: set[str] = set()
    for i in ids:
        if i and i in seen:
            dups.add(i)
        seen.add(i)
    for dup in sorted(dups):
        issues.append(f"Duplicate component id '{dup}'.")

    if not nodes:
        issues.append("The design has no components.")

    # Dangling / malformed connections.
    for edge in edges:
        if not isinstance(edge, dict):
            continue
        src = str(edge.get("source") or edge.get("from") or "")
        tgt = str(edge.get("target") or edge.get("to") or "")
        if not src or not tgt:
            issues.append("A connection is missing its source or target.")
            continue
        if src not in id_set:
            issues.append(f"Connection source '{src}' is not a component in the design.")
        if tgt not in id_set:
            issues.append(f"Connection target '{tgt}' is not a component in the design.")

    # Best-practice suggestions (deterministic heuristics).
    keys_blob = " ".join(_service_key(n) for n in nodes if isinstance(n, dict)).lower()

    def _count(hints: Tuple[str, ...]) -> int:
        return sum(1 for n in nodes if any(h in _service_key(n).lower() for h in hints))

    def _has(hints: Tuple[str, ...]) -> bool:
        return any(h in keys_blob for h in hints)

    n_compute = _count(_COMPUTE_HINTS)
    n_db = _count(_DB_HINTS)
    has_lb = _has(_LB_HINTS)
    has_cache = _has(_CACHE_HINTS)
    has_monitoring = _has(_MONITORING_HINTS)

    if n_compute >= 2 and not has_lb:
        suggestions.append(
            "Multiple compute components without a load balancer — add one to "
            "distribute traffic and remove a single point of failure."
        )
    if n_db >= 1 and not has_cache:
        suggestions.append(
            "A database is present without a cache — consider Memorystore/Redis "
            "to cut read load and latency."
        )
    if len(nodes) > 3 and not has_monitoring:
        suggestions.append(
            "No monitoring/observability component — add Cloud Monitoring for "
            "production readiness."
        )

    # Single points of failure: components everything depends on (in-degree >= 2).
    in_degree: Dict[str, int] = {}
    for edge in edges:
        if not isinstance(edge, dict):
            continue
        tgt = str(edge.get("target") or edge.get("to") or "")
        if tgt:
            in_degree[tgt] = in_degree.get(tgt, 0) + 1
    for comp, deg in sorted(in_degree.items()):
        if deg >= 2:
            suggestions.append(
                f"'{comp}' has {deg} inbound dependencies — a potential single "
                "point of failure; consider redundancy."
            )

    score = 1.0 - 0.25 * len(issues) - 0.05 * len(suggestions)
    score = max(0.0, min(1.0, score))
    return json.dumps(
        {
            "is_valid": len(issues) == 0,
            "score": round(score, 3),
            "issues": issues,
            "suggestions": suggestions,
            "components": len(nodes),
            "connections": len(edges),
        }
    )


# --- D1: world_model (architecture-state-backed) -----------------------------

_VALID_OPS = ("get", "upsert_entity", "upsert_relation", "simulate")


def _coerce_service(payload: Dict[str, Any]) -> Dict[str, Any]:
    key = payload.get("key") or payload.get("serviceKey") or payload.get("id")
    out: Dict[str, Any] = {"key": key, "label": payload.get("label") or key, "cluster": payload.get("cluster", "")}
    return {k: v for k, v in out.items() if v is not None}


def _coerce_relation(payload: Dict[str, Any]) -> Dict[str, Any]:
    frm = payload.get("from") or payload.get("source")
    to = payload.get("to") or payload.get("target")
    out: Dict[str, Any] = {"from": frm, "to": to}
    if payload.get("label"):
        out["label"] = payload["label"]
    return out


def execute_world_model(
    repo: Any,
    session_id: Optional[str],
    op: Optional[str],
    payload: Optional[Dict[str, Any]],
) -> str:
    """Inspect/update the designed architecture (the cross-skill handoff state).

    ``repo`` is the agent's architecture-state repository; ``session_id`` keys
    the per-session design. ``op`` is one of ``get`` / ``upsert_entity`` /
    ``upsert_relation`` / ``simulate``; ``payload`` is the entity/relation.
    """
    op = (op or "").strip().lower()
    payload = payload or {}
    if op not in _VALID_OPS:
        return json.dumps({"error": f"unknown op '{op}'", "valid_ops": list(_VALID_OPS)})
    if not session_id:
        return json.dumps({"error": "no session id; cannot access architecture state"})
    if repo is None:
        return json.dumps({"error": "architecture state repository unavailable"})

    try:
        arch = repo.load(session_id) or {}
    except Exception as exc:  # noqa: BLE001
        return json.dumps({"error": f"failed to load architecture state: {exc}"})
    arch.setdefault("services", [])
    arch.setdefault("connections", [])
    arch.setdefault("description", "")

    if op == "get":
        return json.dumps(
            {
                "description": arch.get("description", ""),
                "services": arch["services"],
                "connections": arch["connections"],
                "counts": {
                    "services": len(arch["services"]),
                    "connections": len(arch["connections"]),
                },
            },
            indent=2,
        )

    if op == "upsert_entity":
        svc = _coerce_service(payload)
        if not svc.get("key"):
            return json.dumps({"error": "upsert_entity requires a 'key' (service id)"})
        services = arch["services"]
        for i, existing in enumerate(services):
            if isinstance(existing, dict) and existing.get("key") == svc["key"]:
                services[i] = {**existing, **svc}
                break
        else:
            services.append(svc)
        try:
            repo.save(session_id, arch)
        except Exception as exc:  # noqa: BLE001
            return json.dumps({"error": f"failed to save architecture state: {exc}"})
        return json.dumps(
            {"status": "ok", "op": "upsert_entity", "key": svc["key"], "services": len(services)}
        )

    if op == "upsert_relation":
        rel = _coerce_relation(payload)
        if not rel.get("from") or not rel.get("to"):
            return json.dumps({"error": "upsert_relation requires 'from' and 'to'"})
        connections = arch["connections"]
        for i, existing in enumerate(connections):
            if (
                isinstance(existing, dict)
                and existing.get("from") == rel["from"]
                and existing.get("to") == rel["to"]
            ):
                connections[i] = {**existing, **rel}
                break
        else:
            connections.append(rel)
        try:
            repo.save(session_id, arch)
        except Exception as exc:  # noqa: BLE001
            return json.dumps({"error": f"failed to save architecture state: {exc}"})
        return json.dumps(
            {
                "status": "ok",
                "op": "upsert_relation",
                "from": rel["from"],
                "to": rel["to"],
                "connections": len(connections),
            }
        )

    # op == "simulate": predict cost + availability over the current design.
    nodes, edges = normalize_architecture(arch)
    if not nodes:
        return json.dumps(
            {
                "op": "simulate",
                "note": "no components in the design yet; add entities before simulating",
                "components": 0,
            }
        )
    cost = json.loads(execute_predict("cost", {"nodes": nodes, "edges": edges}))
    availability = json.loads(execute_predict("availability", {"nodes": nodes, "edges": edges}))
    return json.dumps(
        {
            "op": "simulate",
            "components": len(nodes),
            "connections": len(edges),
            "cost": cost,
            "availability": availability,
        }
    )
