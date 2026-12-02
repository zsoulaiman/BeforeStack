"""Discovery tool spec + flag (Epic E3 — discovery → canvas).

Exposes the migration-discovery → World Model capability as an **on-demand
tool** the unified runtime advertises when ``DIANA_DISCOVERY_TOOLS`` is on,
executed through the agent's ``_execute_tool`` (implementation in
``services/discovery/world_model_mapping.py::execute_ingest_discovery``).

``ingest_discovery`` lets the Design skill turn inventory + network-dependency
data the user provides in chat into the target topology: it derives move-group
waves (filtering tooling/infra noise), maps each VM to Compute Engine clustered
by wave, persists to the session's World Model, and returns the canvas actions
to draw. Default off → the unified path is unchanged.
"""

from __future__ import annotations

import os
from typing import Any, Dict, List

_TRUTHY = {"1", "true", "yes", "on"}


def discovery_tools_enabled() -> bool:
    """E3 — advertise the ``ingest_discovery`` tool. Default off (B/C/D-style)."""
    return (os.getenv("DIANA_DISCOVERY_TOOLS") or "").strip().lower() in _TRUTHY


_INGEST_DISCOVERY_SPEC: Dict[str, Any] = {
    "name": "ingest_discovery",
    "description": (
        "Turn migration-discovery data into the target architecture on the "
        "Designer canvas and the World Model. Provide 'assets' (inventory: "
        "[{name, os, cpu_cores, memory_gb, storage_gb, role}]) and/or 'edges' "
        "(network flows: [{source, target, port, protocol, process}]). The tool "
        "derives application-affinity move-group waves (excluding patch/EDR/"
        "monitoring/backup and shared-infra noise), maps each discovered VM to a "
        "Compute Engine instance clustered by its wave, persists the topology to "
        "the World Model, and returns the canvas actions to draw. Use this when "
        "the user supplies discovery / inventory / network-dependency data and "
        "wants the migration target designed."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "assets": {
                "type": "array",
                "items": {"type": "object"},
                "description": "Inventory rows: {name, os?, cpu_cores?, memory_gb?, storage_gb?, role?}.",
            },
            "edges": {
                "type": "array",
                "items": {"type": "object"},
                "description": "Network flows: {source, target, port?, protocol?, process?}.",
            },
            "move_groups": {
                "type": "array",
                "items": {"type": "object"},
                "description": "Optional pre-computed move-groups; derived from edges if omitted.",
            },
            "persist": {
                "type": "boolean",
                "description": "Persist the mapped topology to the World Model (default true).",
            },
        },
        "required": [],
    },
}

_SPECS: List[Dict[str, Any]] = [_INGEST_DISCOVERY_SPEC]

DISCOVERY_TOOL_NAMES: List[str] = [s["name"] for s in _SPECS]


def discovery_tool_specs() -> List[Dict[str, Any]]:
    """Fresh copies of the discovery tool specs (Anthropic tool format)."""
    return [dict(spec) for spec in _SPECS]
