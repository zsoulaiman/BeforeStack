"""Legacy conversation + architecture persistence endpoints.

Extracted verbatim from ``main.py`` during the architecture overhaul.
Self-contained: depends only on the shared ``db`` handle.

Registration order note: these are included before ``main.py``'s inline routes
(same as the original top-to-bottom order), so the relative ordering of the
``/architecture/{session_id|identifier}`` catch-alls vs the later
``/architecture/save`` and ``/architecture/conversation/{id}`` routes is
preserved exactly.
"""

from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException

from core.runtime import db
from logging_config import get_logger

logger = get_logger(__name__)

router = APIRouter(tags=["conversations"])


@router.get("/conversations/{user_email}")
async def get_user_conversations(user_email: str):
    """Get all conversations for a user"""
    try:
        conversations_list = db.get_user_conversations(user_email)
        return {"conversations": conversations_list}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/conversation/{conversation_id}/messages")
async def get_conversation_messages(
    conversation_id: int, platform: str = "custom_platform"
):
    """Get all messages for a specific conversation"""
    try:
        messages = db.get_conversation_messages(conversation_id, platform)
        return {"messages": messages}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/conversation/{conversation_id}")
async def delete_conversation(
    conversation_id: int, user_email: str, platform: str = "custom_platform"
):
    """Delete a conversation"""
    try:
        success = db.delete_conversation(conversation_id, user_email, platform)
        if success:
            return {"message": "Conversation deleted successfully"}
        else:
            raise HTTPException(
                status_code=404, detail="Conversation not found or unauthorized"
            )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/architecture/save")
async def save_architecture_for_conversation(payload: dict = Body(...)):
    """Save architecture by conversation_id.

    Must be registered BEFORE the ``/architecture/{session_id}`` catch-all:
    previously the catch-all captured this path and stored the architecture
    under the literal session id "save", silently losing the canvas state
    the presales-bot page persists after each generation.
    """
    try:
        conversation_id = payload.get("conversation_id")
        platform = payload.get("platform") or "custom_platform"
        if not conversation_id:
            raise HTTPException(status_code=422, detail="conversation_id is required")

        conversation = db.get_conversation_by_id(int(conversation_id), platform)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")

        from datetime import datetime

        architecture = {
            "nodes": payload.get("nodes") or [],
            "edges": payload.get("edges") or [],
            "timestamp": datetime.now().isoformat(),
        }
        db.update_architecture(
            conversation["session_id"], architecture, platform=platform
        )
        logger.info(
            f"💾 Saved architecture for conversation {conversation_id}: "
            f"{len(architecture['nodes'])} nodes, {len(architecture['edges'])} edges"
        )
        return {
            "success": True,
            "message": f"Architecture saved for conversation {conversation_id}",
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error saving architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/architecture/{session_id}")
async def save_architecture(
    session_id: str, architecture: dict = Body(...), platform: str = "custom_platform"
):
    """Save architecture for a conversation"""
    try:
        logger.info(f"📥 Saving architecture for session: {session_id}")
        logger.info(
            f"   Nodes: {len(architecture.get('nodes', []))}, Edges: {len(architecture.get('edges', []))}"
        )
        db.update_architecture(session_id, architecture, platform=platform)
        return {"message": "Architecture saved successfully"}
    except Exception as e:
        logger.error(f"❌ Error saving architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/architecture/{identifier}")
async def get_architecture(identifier: str, platform: str = "custom_platform"):
    """Get architecture for a conversation by session_id OR conversation_id"""
    try:
        # First try as session_id
        architecture = db.get_architecture(identifier, platform)
        if architecture:
            return {
                "nodes": architecture.get("nodes", []),
                "edges": architecture.get("edges", []),
            }

        # Try as conversation_id (integer)
        try:
            conv_id = int(identifier)
            conversation = db.get_conversation_by_id(conv_id, platform)
            if conversation and conversation.get("architecture"):
                arch = conversation["architecture"]
                return {"nodes": arch.get("nodes", []), "edges": arch.get("edges", [])}
        except (ValueError, TypeError):
            pass

        return {"nodes": [], "edges": []}
    except Exception as e:
        logger.info(f"Error loading architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/chat/history/{session_id}")
async def get_history(session_id: str, platform: str = "custom_platform"):
    """Legacy endpoint - get conversation by session_id"""
    try:
        conversation = db.get_conversation_by_session(session_id, platform)
        if not conversation:
            return {"messages": []}
        messages = db.get_conversation_messages(conversation["id"], platform)
        return {"messages": messages}
    except Exception:
        return {"messages": []}
