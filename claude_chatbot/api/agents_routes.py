"""HTTP surface for the Multi-Agent Cloud Operations system.

All endpoints are mounted under ``/api/agents`` and are auth-protected
by the existing :func:`auth.require_auth_user` dependency.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi import Path as FPath
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from agents import Coordinator, StreamBus, registry
from agents.integrations_catalog import get_cloud_ops_providers
from agents.persistence import (
    fetch_run,
    list_recent_runs,
    record_feedback,
    record_run_finish,
    record_run_start,
)
from auth import require_auth_user

logger = logging.getLogger("agents.api")
router = APIRouter(prefix="/api/agents", tags=["multi-agent"])

# Reuse a single Coordinator process-wide — it's cheap (no network).
_coordinator = Coordinator()


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=10000)
    conversation_id: Optional[str] = None
    force_specialists: Optional[List[str]] = None
    history: Optional[List[Dict[str, Any]]] = Field(
        default=None, description="Prior turns as {role, content}."
    )
    metadata: Optional[Dict[str, Any]] = None


class FeedbackRequest(BaseModel):
    run_id: str
    rating: int = Field(..., ge=1, le=5)
    comment: Optional[str] = Field(default=None, max_length=4000)


class DirectInvokeRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=10000)
    history: Optional[List[Dict[str, Any]]] = None
    metadata: Optional[Dict[str, Any]] = None


# ---------------------------------------------------------------------------
# Catalog
# ---------------------------------------------------------------------------


@router.get("")
async def get_catalog(user: Dict = Depends(require_auth_user)) -> Dict[str, Any]:
    """Return the specialist catalog + tool configuration state."""

    return {
        "specialists": registry.catalog(),
        "tools": [t.describe() for t in registry.tools().values()],
        "tenant_id": user.get("tenant_id"),
    }


@router.get("/integrations/catalog")
async def get_integrations_catalog(
    user: Dict = Depends(require_auth_user),
) -> Dict[str, Any]:
    """Return the recommended provider catalog for the Cloud-Ops integrations tab.

    Each entry includes ``category``, ``specialists`` (which agents need it),
    a ``real`` flag (whether a live connector ships vs. mock placeholder) and a
    connector-maturity ``status`` (``"live"`` | ``"not_configured"`` | ``"mock"``)
    plus a ``configured`` boolean reflecting whether the live credentials resolve
    in this environment (H2).
    """

    providers = get_cloud_ops_providers(tenant_id=user.get("tenant_id"))
    return {"providers": providers, "tenant_id": user.get("tenant_id")}


# ---------------------------------------------------------------------------
# Non-streaming chat
# ---------------------------------------------------------------------------


@router.post("/chat")
async def chat(
    req: ChatRequest, user: Dict = Depends(require_auth_user)
) -> Dict[str, Any]:
    tenant_id = user.get("tenant_id")
    email = user.get("email")
    run = await _coordinator.run(
        req.message,
        tenant_id=tenant_id,
        user_email=email,
        history=req.history or [],
        force_specialists=req.force_specialists,
        metadata={"conversation_id": req.conversation_id, **(req.metadata or {})},
    )
    # Persistence (best-effort, must not fail the request).
    try:
        record_run_start(
            run.run_id,
            tenant_id=tenant_id,
            user_email=email,
            conversation_id=req.conversation_id,
            message=req.message,
            decision=run.decision.to_dict(),
            metadata=req.metadata,
        )
        record_run_finish(run)
    except Exception:
        logger.exception("agents.api: persistence failed (chat)")

    return run.to_dict()


# ---------------------------------------------------------------------------
# Streaming chat
# ---------------------------------------------------------------------------


@router.post("/chat/stream")
async def chat_stream(req: ChatRequest, user: Dict = Depends(require_auth_user)):
    tenant_id = user.get("tenant_id")
    email = user.get("email")
    bus = StreamBus()

    async def runner():
        try:
            run = await _coordinator.run(
                req.message,
                tenant_id=tenant_id,
                user_email=email,
                history=req.history or [],
                force_specialists=req.force_specialists,
                bus=bus,
                metadata={
                    "conversation_id": req.conversation_id,
                    **(req.metadata or {}),
                },
            )
            try:
                record_run_start(
                    run.run_id,
                    tenant_id=tenant_id,
                    user_email=email,
                    conversation_id=req.conversation_id,
                    message=req.message,
                    decision=run.decision.to_dict(),
                    metadata=req.metadata,
                )
                record_run_finish(run)
            except Exception:
                logger.exception("agents.api: persistence failed (chat/stream)")
        except Exception as exc:
            logger.exception("agents.api: stream runner failed")
            await bus.emit("run.error", {"message": str(exc)})
        finally:
            await bus.close()

    task = asyncio.create_task(runner())

    async def event_iter():
        try:
            async for chunk in bus.stream():
                yield chunk
        finally:
            if not task.done():
                task.cancel()

    return StreamingResponse(
        event_iter(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# Audit trail
# ---------------------------------------------------------------------------


@router.get("/runs/{run_id}")
async def get_run(
    run_id: str = FPath(..., min_length=8, max_length=64),
    user: Dict = Depends(require_auth_user),
) -> Dict[str, Any]:
    row = fetch_run(run_id, tenant_id=user.get("tenant_id"))
    if not row:
        raise HTTPException(status_code=404, detail="run not found")
    return row


@router.get("/runs")
async def list_runs(
    limit: int = 20,
    user: Dict = Depends(require_auth_user),
) -> Dict[str, Any]:
    runs = list_recent_runs(
        tenant_id=user.get("tenant_id"),
        user_email=user.get("email"),
        limit=max(1, min(int(limit), 200)),
    )
    return {"runs": runs}


# ---------------------------------------------------------------------------
# Feedback
# ---------------------------------------------------------------------------


@router.post("/feedback")
async def post_feedback(
    req: FeedbackRequest, user: Dict = Depends(require_auth_user)
) -> Dict[str, Any]:
    ok = record_feedback(
        req.run_id,
        user_email=user.get("email"),
        rating=req.rating,
        comment=req.comment,
    )
    if not ok:
        raise HTTPException(status_code=503, detail="feedback storage unavailable")
    return {"ok": True}


# ---------------------------------------------------------------------------
# Direct specialist invocation (QA / legacy compat)
# ---------------------------------------------------------------------------


@router.post("/direct/{specialist_id}")
async def direct_invoke(
    req: DirectInvokeRequest,
    specialist_id: str = FPath(..., min_length=2, max_length=64),
    user: Dict = Depends(require_auth_user),
) -> Dict[str, Any]:
    if registry.get(specialist_id) is None:
        raise HTTPException(
            status_code=404, detail=f"unknown specialist `{specialist_id}`"
        )
    run = await _coordinator.run(
        req.message,
        tenant_id=user.get("tenant_id"),
        user_email=user.get("email"),
        history=req.history or [],
        force_specialists=[specialist_id],
        metadata=req.metadata or {},
    )
    return run.to_dict()
