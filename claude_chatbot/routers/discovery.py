"""Migration-discovery endpoints (Epic E1/E2/E3).

Upload the artifacts a presales/migration engagement collects and turn them into
the target design:

* ``POST /api/discovery/assets``  — parse an asset-inventory ``.xlsx`` (E1).
* ``POST /api/discovery/network`` — parse a network-dependency ``.csv``/``.xlsx``
  and derive move-group / wave clusters (E1 + E2).
* ``POST /api/discovery/design``  — map parsed discovery to World Model
  services/connections + canvas nodes/edges, and persist to the session's
  architecture state (E3).
* ``GET  /api/discovery/health``  — capability probe.

Self-contained: parsing + EDA + mapping live in ``services/discovery``; the
World Model is the shared architecture-state repository (same one the agent's
``world_model`` tool uses).
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from logging_config import get_logger
from services.discovery import (
    apply_to_world_model,
    derive_move_groups,
    discovery_to_world_model,
    parse_asset_inventory,
    parse_network_dependencies,
    summarize,
)
from services.discovery.models import FlowEdge

logger = get_logger(__name__)

router = APIRouter(tags=["discovery"])

# Guard against accidental huge uploads (network captures are the big ones).
_MAX_UPLOAD_BYTES = 200 * 1024 * 1024
# Cap how many records we echo back in a response (the full parse still runs).
_MAX_RECORDS_IN_RESPONSE = 5000


def _to_flow_edge(d: Dict[str, Any]) -> FlowEdge:
    return FlowEdge(
        source=str(d.get("source") or d.get("from") or "").strip(),
        target=str(d.get("target") or d.get("to") or "").strip(),
        port=d.get("port"),
        protocol=str(d.get("protocol") or ""),
        process=str(d.get("process") or ""),
        connections=d.get("connections"),
        bytes=d.get("bytes"),
    )


def _capped(records: List[Any]) -> Dict[str, Any]:
    shown = records[:_MAX_RECORDS_IN_RESPONSE]
    return {
        "records": [r.to_dict() if hasattr(r, "to_dict") else r for r in shown],
        "truncated": len(records) > len(shown),
    }


async def _read_upload(file: UploadFile) -> bytes:
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > _MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds the {_MAX_UPLOAD_BYTES // (1024 * 1024)} MB upload limit.",
        )
    return content


@router.post("/api/discovery/assets")
async def upload_asset_inventory(file: UploadFile = File(...)) -> Dict[str, Any]:
    """Parse an asset-inventory spreadsheet into structured Asset records (E1)."""
    content = await _read_upload(file)
    result = parse_asset_inventory(content, filename=file.filename)
    capped = _capped(result.records)
    return {
        "kind": "assets",
        "summary": result.summary(),
        "records": capped["records"],
        "truncated": capped["truncated"],
        "errors": result.errors,
        "warnings": result.warnings,
    }


@router.post("/api/discovery/network")
async def upload_network_dependencies(file: UploadFile = File(...)) -> Dict[str, Any]:
    """Parse a network-dependency capture and derive move-groups (E1 + E2)."""
    content = await _read_upload(file)
    result = parse_network_dependencies(content, filename=file.filename)
    groups = derive_move_groups(result.records)
    capped = _capped(result.records)
    return {
        "kind": "network",
        "summary": result.summary(),
        "eda": summarize(result.records),
        "move_groups": [g.to_dict() for g in groups],
        "flows": capped["records"],
        "truncated": capped["truncated"],
        "errors": result.errors,
        "warnings": result.warnings,
    }


class DesignRequest(BaseModel):
    session_id: str = Field(..., description="Session whose architecture state to write.")
    assets: List[Dict[str, Any]] = Field(default_factory=list)
    edges: List[Dict[str, Any]] = Field(default_factory=list)
    flows: List[Dict[str, Any]] = Field(default_factory=list)
    move_groups: List[Dict[str, Any]] = Field(default_factory=list)
    derive_groups: bool = True
    persist: bool = True
    provider: str = Field("gcp", description="Target cloud for rehost (gcp | aws | azure).")


@router.post("/api/discovery/design")
async def discovery_to_design(request: DesignRequest) -> Dict[str, Any]:
    """Map parsed discovery to the target topology + persist to World Model (E3)."""
    edges = request.edges or request.flows
    groups: List[Dict[str, Any]] = list(request.move_groups)
    if not groups and request.derive_groups and edges:
        derived = derive_move_groups([_to_flow_edge(e) for e in edges])
        groups = [g.to_dict() for g in derived]

    design = discovery_to_world_model(
        request.assets, edges, groups, provider=request.provider
    )

    persisted: Optional[Dict[str, Any]] = None
    if request.persist:
        try:
            from repositories.architecture_state import (
                get_architecture_state_repository,
            )

            repo = get_architecture_state_repository()
            persisted = apply_to_world_model(
                repo,
                request.session_id,
                design["services"],
                design["connections"],
                description="Imported from migration discovery (assets + network dependencies).",
            )
        except Exception as exc:  # noqa: BLE001
            logger.warning("discovery design persist failed: %s", exc)
            persisted = {"error": str(exc)}

    return {
        "services": design["services"],
        "connections": design["connections"],
        "nodes": design["nodes"],
        "edges": design["edges"],
        "canvas_actions": design["canvas_actions"],
        "move_groups": groups,
        "summary": design["summary"],
        "persisted": persisted,
    }


@router.get("/api/discovery/health")
async def discovery_health() -> Dict[str, Any]:
    """Capability probe for the discovery pipeline."""
    try:
        import openpyxl  # noqa: F401

        xlsx = True
    except Exception:  # noqa: BLE001
        xlsx = False
    return {
        "status": "ok",
        "xlsx_support": xlsx,
        "endpoints": [
            "/api/discovery/assets",
            "/api/discovery/network",
            "/api/discovery/design",
        ],
    }
