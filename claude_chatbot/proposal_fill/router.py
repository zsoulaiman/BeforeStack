"""Isolated FastAPI router for the proposal template-fill feature.

Endpoints (all auth-scoped via require_auth_user):
  POST /api/proposal-fill/prepare      upload template (+ RFP) -> index + placeholders + run_id
  POST /api/proposal-fill/run          run the agent, return the summary
  POST /api/proposal-fill/run/stream   run the agent, stream activity (SSE)
  GET  /api/proposal-fill/download/{id}  download the filled .docx (tracked changes)
"""

from __future__ import annotations

import asyncio
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse

from auth import require_auth_user
from logging_config import get_logger

from . import store
from .agent import ProposalFillAgent, SYSTEM, section_index_text
from .placeholders import DocState
from .rfp_index import build_rfp_index, build_rfp_index_streaming
from .streaming import StreamBus

logger = get_logger(__name__)

router = APIRouter(prefix="/api/proposal-fill", tags=["proposal-fill"])

_DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


async def _resolve_rfp_bytes(rfp: Optional[UploadFile], rfp_analysis_id: Optional[int]) -> bytes:
    if rfp is not None:
        name = (rfp.filename or "").lower()
        if not name.endswith(".pdf"):
            raise HTTPException(status_code=415, detail="The RFP must be a PDF in this version.")
        return await rfp.read()
    if rfp_analysis_id is not None:
        # v1: the prior-analysis path needs DB + GCS plumbing; not wired yet.
        raise HTTPException(status_code=501, detail="Selecting a prior RFP analysis is not wired yet — upload a PDF.")
    raise HTTPException(status_code=400, detail="Provide an RFP PDF (field 'rfp') or an 'rfp_analysis_id'.")


def _validate_template(template: UploadFile) -> None:
    tname = (template.filename or "").lower()
    if tname.endswith(".doc") and not tname.endswith(".docx"):
        raise HTTPException(status_code=415, detail="Legacy .doc is not supported. Save the template as .docx.")
    if not tname.endswith(".docx"):
        raise HTTPException(status_code=415, detail="The template must be a .docx.")


def _normalize_mode(mode: Optional[str]) -> str:
    m = (mode or "fill").lower()
    if m not in ("fill", "comments"):
        raise HTTPException(status_code=400, detail="mode must be 'fill' or 'comments'.")
    return m


_EMPTY_INDEX = {"pages": 0, "page_text": [], "sections": [], "_section_text": {}}


async def _resolve_index(rfp, rfp_analysis_id, mode: str) -> bytes:
    """In comments mode the RFP is an optional grounding aid; in fill mode it is required.
    Returns the index dict (built or empty)."""
    if mode == "comments" and rfp is None and rfp_analysis_id is None:
        return dict(_EMPTY_INDEX)
    pdf_bytes = await _resolve_rfp_bytes(rfp, rfp_analysis_id)
    try:
        return await asyncio.to_thread(build_rfp_index, pdf_bytes)
    except Exception as exc:
        logger.info(f"RFP index build failed: {exc}")
        raise HTTPException(status_code=400, detail=f"Failed to read the RFP PDF: {exc}")


def _build_doc(template_bytes: bytes, mode: str) -> DocState:
    try:
        return DocState(template_bytes, mode=mode)
    except Exception as exc:
        logger.info(f"docx parse failed: {exc}")
        raise HTTPException(status_code=400, detail=f"Failed to read the .docx: {exc}")


def _prepared_payload(run_id: str, mode: str, index: dict, doc: DocState) -> dict:
    return {
        "run_id": run_id,
        "mode": mode,
        "pages": index["pages"],
        "sections": index["sections"],            # public: id/title/pages/summary only
        "placeholders": doc.placeholders,
        "comments": doc.comments,
    }


@router.post("/prepare")
async def prepare(
    template: UploadFile = File(...),
    rfp: Optional[UploadFile] = File(None),
    rfp_analysis_id: Optional[int] = Form(None),
    mode: str = Form("fill"),
    user=Depends(require_auth_user),
):
    _validate_template(template)
    mode = _normalize_mode(mode)
    template_bytes = await template.read()
    index = await _resolve_index(rfp, rfp_analysis_id, mode)
    doc = _build_doc(template_bytes, mode)

    run_id = store.new_run_id()
    store.put(store.RunState(
        run_id=run_id,
        user_email=user.get("email"),
        tenant_id=user.get("tenant_id"),
        index=index,
        doc=doc,
        mode=mode,
    ))
    return _prepared_payload(run_id, mode, index, doc)


@router.post("/prepare/stream")
async def prepare_stream(
    template: UploadFile = File(...),
    rfp: Optional[UploadFile] = File(None),
    rfp_analysis_id: Optional[int] = Form(None),
    mode: str = Form("fill"),
    user=Depends(require_auth_user),
):
    """Same as /prepare but streams the RFP pre-pass (extract -> segment -> summarize) and the
    final agent context, then emits a `prepared` event carrying the run_id."""
    _validate_template(template)
    mode = _normalize_mode(mode)
    template_bytes = await template.read()
    # UploadFile must be read inside the request scope, before the background task runs.
    has_rfp = rfp is not None or rfp_analysis_id is not None
    pdf_bytes = None if (mode == "comments" and not has_rfp) else await _resolve_rfp_bytes(rfp, rfp_analysis_id)

    bus = StreamBus()

    async def _build():
        try:
            index = (dict(_EMPTY_INDEX) if pdf_bytes is None
                     else await build_rfp_index_streaming(pdf_bytes, bus.emit))
            doc = DocState(template_bytes, mode=mode)
            await bus.emit("context.ready", {
                "system_preamble": SYSTEM, "section_index": section_index_text(index)})
            run_id = store.new_run_id()
            store.put(store.RunState(
                run_id=run_id, user_email=user.get("email"), tenant_id=user.get("tenant_id"),
                index=index, doc=doc, mode=mode))
            await bus.emit("prepared", _prepared_payload(run_id, mode, index, doc))
        except Exception as exc:
            logger.info(f"prepare/stream failed: {exc}")
            await bus.emit("run.error", {"message": str(exc)})
        finally:
            await bus.close()

    asyncio.create_task(_build())
    return StreamingResponse(bus.stream(), media_type="text/event-stream")


@router.post("/run")
async def run(run_id: str = Form(...), user=Depends(require_auth_user)):
    st = store.get(run_id, user_email=user.get("email"))
    if st is None:
        raise HTTPException(status_code=404, detail="run not found (it may have expired)")
    agent = ProposalFillAgent(st.index, st.doc, run_id=run_id, mode=st.mode)
    return await agent.run()


@router.post("/run/stream")
async def run_stream(run_id: str = Form(...), user=Depends(require_auth_user)):
    st = store.get(run_id, user_email=user.get("email"))
    if st is None:
        raise HTTPException(status_code=404, detail="run not found (it may have expired)")
    bus = StreamBus()
    agent = ProposalFillAgent(st.index, st.doc, run_id=run_id, mode=st.mode)
    asyncio.create_task(agent.run_streaming(bus))
    return StreamingResponse(bus.stream(), media_type="text/event-stream")


@router.get("/download/{run_id}")
async def download(run_id: str, user=Depends(require_auth_user)):
    st = store.get(run_id, user_email=user.get("email"))
    if st is None:
        raise HTTPException(status_code=404, detail="run not found (it may have expired)")
    data = st.doc.save_bytes()
    return Response(
        content=data,
        media_type=_DOCX_MIME,
        headers={"Content-Disposition": f'attachment; filename="proposal-filled-{run_id}.docx"'},
    )
