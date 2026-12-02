"""Chat session endpoints (frontend sidebar).

Extracted verbatim from ``main.py``.  Depends on the shared ``db`` handle and
the Diana conversation-list cache helpers.
"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from cache import (
    cache_diana_conversations_list,
    get_cached_diana_conversations_list,
    invalidate_diana_conversations_cache,
)
from core.runtime import db
from logging_config import get_logger

logger = get_logger(__name__)

router = APIRouter(tags=["chat-sessions"])


@router.get("/api/chat/sessions")
async def get_chat_sessions(
    user_email: str, project_id: Optional[int] = None, platform: str = "custom_platform"
):
    """Get all chat sessions for a user, filtered by project and platform"""
    try:
        # Check cache for public_diana platform
        if platform == "public_diana":
            cached = get_cached_diana_conversations_list(user_email)
            if cached:
                return cached

        conversations_list = db.get_user_conversations(user_email, project_id, platform)
        # Format for frontend
        sessions = []
        for conv in conversations_list:
            sessions.append(
                {
                    "id": conv["id"],
                    "session_id": conv["session_id"],
                    "title": conv["title"] or "Untitled Chat",
                    "project_id": conv.get("project_id"),
                    "created_at": (
                        conv["created_at"].isoformat() if conv["created_at"] else None
                    ),
                    "updated_at": (
                        conv["updated_at"].isoformat() if conv["updated_at"] else None
                    ),
                    "message_count": conv.get("message_count", 0),
                    "first_message": (
                        conv.get("first_message", "")[:100]
                        if conv.get("first_message")
                        else None
                    ),
                    "has_architecture": conv.get("architecture") is not None,
                }
            )

        # Cache for public_diana platform
        if platform == "public_diana":
            cache_diana_conversations_list(user_email, sessions)

        return sessions
    except Exception as e:
        logger.info(f"Error getting chat sessions: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/chat/session/{session_id}")
async def get_chat_session(session_id: str, platform: str = "custom_platform"):
    """Get a specific chat session by session_id"""
    try:
        conversation = db.get_conversation_by_session(session_id, platform)
        if not conversation:
            raise HTTPException(status_code=404, detail="Session not found")
        return {
            "id": conversation["id"],
            "session_id": conversation["session_id"],
            "title": conversation["title"],
            "created_at": (
                conversation["created_at"].isoformat()
                if conversation["created_at"]
                else None
            ),
            "updated_at": (
                conversation["updated_at"].isoformat()
                if conversation["updated_at"]
                else None
            ),
            "architecture": conversation.get("architecture"),
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error getting chat session: {e}")
        raise HTTPException(status_code=500, detail=str(e))


class UpdateChatSessionRequest(BaseModel):
    title: str
    user_email: str


@router.put("/api/chat/sessions/{session_id}")
async def update_chat_session(
    session_id: str, data: UpdateChatSessionRequest, platform: str = "custom_platform"
):
    """Update a chat session (rename)"""
    try:
        # Verify ownership
        conversation = db.get_conversation_by_session(session_id, platform)
        if not conversation:
            raise HTTPException(status_code=404, detail="Session not found")
        if conversation.get("user_email") != data.user_email:
            raise HTTPException(status_code=403, detail="Not authorized")

        # Update title
        db.update_conversation_title_by_session(session_id, data.title, platform)

        # Invalidate cache for public_diana platform
        if platform == "public_diana":
            invalidate_diana_conversations_cache(data.user_email)

        return {"success": True, "message": "Session renamed"}
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error updating chat session: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/api/chat/sessions/{session_id}")
async def delete_chat_session(
    session_id: str, user_email: str, platform: str = "custom_platform"
):
    """Delete a chat session"""
    try:
        # Verify ownership
        conversation = db.get_conversation_by_session(session_id, platform)
        if not conversation:
            raise HTTPException(status_code=404, detail="Session not found")
        if conversation.get("user_email") != user_email:
            raise HTTPException(status_code=403, detail="Not authorized")

        # Delete conversation
        db.delete_conversation_by_session(session_id, user_email, platform)

        # Invalidate cache for public_diana platform
        if platform == "public_diana":
            invalidate_diana_conversations_cache(user_email)

        return {"success": True, "message": "Session deleted"}
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error deleting chat session: {e}")
        raise HTTPException(status_code=500, detail=str(e))
