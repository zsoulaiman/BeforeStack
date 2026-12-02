"""Cognitive tool specs + flag (Epic D — Tools-as-pull).

The Cognitive Core's capabilities become **on-demand tools** the unified runtime
advertises when ``DIANA_COGNITIVE_TOOLS`` is on, executed through the agent's
``_execute_tool`` (see ``diana/tools_runtime.py`` for the implementations):

* ``world_model``         (D1) — inspect/update the designed architecture.
* ``predict_cost``        (D2) — predict monthly cost for an architecture.
* ``predict_availability``(D2) — predict availability for an architecture.
* ``validate_plan``       (D4) — deterministic structural validation of a plan.

Default off → the unified path is unchanged: no new tools are advertised and the
World Model snapshot is still bundled into ``search_documents`` (auto-inject).
When on, retrieval-style "pull" replaces the auto-inject: the model calls
``world_model`` when it needs the design, instead of it being pushed every turn.
"""

from __future__ import annotations

import os
from typing import Any, Dict, List

_TRUTHY = {"1", "true", "yes", "on"}


def cognitive_tools_enabled() -> bool:
    """D1/D2/D4 — expose the cognitive tools and stop auto-injecting the World
    Model snapshot into ``search_documents``. Default off (B/C-style rollout)."""
    return (os.getenv("DIANA_COGNITIVE_TOOLS") or "").strip().lower() in _TRUTHY


_WORLD_MODEL_SPEC: Dict[str, Any] = {
    "name": "world_model",
    "description": (
        "Inspect or update the current/designed architecture (the shared "
        "Design->Proposal->Terraform handoff state). Use op='get' to read the "
        "design, 'upsert_entity' to add/update a service, 'upsert_relation' to "
        "add/update a connection, and 'simulate' to predict cost + availability "
        "for the current design. Call this instead of assuming the architecture."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "op": {
                "type": "string",
                "enum": ["get", "upsert_entity", "upsert_relation", "simulate"],
                "description": "The operation to perform on the world model.",
            },
            "payload": {
                "type": "object",
                "description": (
                    "For upsert_entity: {key, label?, cluster?}. For "
                    "upsert_relation: {from, to, label?}. Omitted for get/simulate."
                ),
            },
        },
        "required": ["op"],
    },
}

_PREDICT_COST_SPEC: Dict[str, Any] = {
    "name": "predict_cost",
    "description": (
        "Predict the monthly cost (USD) for an architecture. Provide the design "
        "as nodes+edges or services+connections. Returns the prediction and "
        "whether it came from a trained model or the heuristic fallback."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "nodes": {"type": "array", "items": {"type": "object"}, "description": "Components."},
            "edges": {"type": "array", "items": {"type": "object"}, "description": "Connections."},
            "services": {"type": "array", "items": {"type": "object"}},
            "connections": {"type": "array", "items": {"type": "object"}},
        },
        "required": [],
    },
}

_PREDICT_AVAILABILITY_SPEC: Dict[str, Any] = {
    "name": "predict_availability",
    "description": (
        "Predict the availability (percent) for an architecture. Provide the "
        "design as nodes+edges or services+connections. Returns the prediction "
        "and whether it came from a trained model or the heuristic fallback."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "nodes": {"type": "array", "items": {"type": "object"}, "description": "Components."},
            "edges": {"type": "array", "items": {"type": "object"}, "description": "Connections."},
            "services": {"type": "array", "items": {"type": "object"}},
            "connections": {"type": "array", "items": {"type": "object"}},
        },
        "required": [],
    },
}

_VALIDATE_PLAN_SPEC: Dict[str, Any] = {
    "name": "validate_plan",
    "description": (
        "Validate a proposed architecture/plan structurally before applying it: "
        "checks that every connection references a real component, flags "
        "duplicate ids, single points of failure, and missing HA/cache/"
        "monitoring. Deterministic (no extra model call). Provide the plan as "
        "nodes+edges or services+connections."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "nodes": {"type": "array", "items": {"type": "object"}},
            "edges": {"type": "array", "items": {"type": "object"}},
            "services": {"type": "array", "items": {"type": "object"}},
            "connections": {"type": "array", "items": {"type": "object"}},
        },
        "required": [],
    },
}

# Order matters only for stable advertising; world_model first (most-used).
_SPECS: List[Dict[str, Any]] = [
    _WORLD_MODEL_SPEC,
    _PREDICT_COST_SPEC,
    _PREDICT_AVAILABILITY_SPEC,
    _VALIDATE_PLAN_SPEC,
]

COGNITIVE_TOOL_NAMES: List[str] = [s["name"] for s in _SPECS]


def cognitive_tool_specs() -> List[Dict[str, Any]]:
    """Fresh copies of the cognitive tool specs (Anthropic tool format)."""
    return [dict(spec) for spec in _SPECS]
