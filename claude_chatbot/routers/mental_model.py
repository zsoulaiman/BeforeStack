"""Client mental-model endpoints.

Extracted verbatim from ``main.py``.  Depends only on the shared ``db`` handle
and its own request models.
"""

from __future__ import annotations

from typing import Dict, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from core.runtime import db

router = APIRouter(tags=["mental-model"])


class MentalModelCreate(BaseModel):
    client_id: str
    project_id: Optional[int] = None
    initial_data: Optional[Dict] = None


class MentalModelUpdate(BaseModel):
    persona: Optional[Dict] = None
    communication: Optional[Dict] = None
    decision_psychology: Optional[Dict] = None
    context_inference: Optional[Dict] = None
    org_maturity: Optional[Dict] = None
    constraints: Optional[Dict] = None
    knowledge_state: Optional[Dict] = None
    behavior_policy: Optional[Dict] = None


class EvidenceEntry(BaseModel):
    signal: str
    inference: str
    field: str
    confidence: float
    source: str = "chat"


@router.get("/api/mental-model/{client_id}")
async def get_mental_model(
    client_id: str, user_email: str, platform: str = "custom_platform"
):
    """Get the mental model for a specific client"""
    try:
        model = db.get_mental_model(client_id, user_email, platform)
        if not model:
            raise HTTPException(status_code=404, detail="Mental model not found")
        return model
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/mental-model")
async def create_mental_model(
    data: MentalModelCreate, user_email: str, platform: str = "custom_platform"
):
    """Create a new mental model for a client"""
    try:
        model = db.create_mental_model(
            client_id=data.client_id,
            user_email=user_email,
            project_id=data.project_id,
            initial_data=data.initial_data,
            platform=platform,
        )
        return model
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/api/mental-model/{client_id}")
async def update_mental_model(
    client_id: str,
    data: MentalModelUpdate,
    user_email: str,
    platform: str = "custom_platform",
):
    """Update specific fields of a mental model"""
    try:
        updates = {k: v for k, v in data.dict().items() if v is not None}
        if not updates:
            raise HTTPException(status_code=400, detail="No updates provided")

        model = db.update_mental_model(client_id, user_email, updates, platform)
        if not model:
            raise HTTPException(status_code=404, detail="Mental model not found")
        return model
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/mental-model/{client_id}/evidence")
async def add_evidence(
    client_id: str,
    evidence: EvidenceEntry,
    user_email: str,
    platform: str = "custom_platform",
):
    """Add evidence to a mental model's evidence log"""
    try:
        # Ensure mental model exists first
        existing = db.get_mental_model(client_id, user_email, platform)
        if not existing:
            # Create a new one if it doesn't exist
            db.create_mental_model(client_id, user_email, platform=platform)

        model = db.add_evidence_to_mental_model(
            client_id=client_id,
            user_email=user_email,
            signal=evidence.signal,
            inference=evidence.inference,
            field=evidence.field,
            confidence=evidence.confidence,
            source=evidence.source,
            platform=platform,
        )
        return model
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/mental-model/{client_id}/behavior-policy")
async def get_behavior_policy(
    client_id: str, user_email: str, platform: str = "custom_platform"
):
    """Get the derived behavior policy for Diana based on client mental model"""
    try:
        policy = db.get_behavior_policy_for_client(client_id, user_email, platform)
        return policy
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/project/{project_id}/mental-models")
async def get_project_mental_models(
    project_id: int, user_email: str, platform: str = "custom_platform"
):
    """Get all mental models for a project"""
    try:
        models = db.get_mental_models_for_project(project_id, user_email, platform)
        return models
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/api/mental-model/{client_id}")
async def delete_mental_model(
    client_id: str, user_email: str, platform: str = "custom_platform"
):
    """Delete a mental model"""
    try:
        deleted = db.delete_mental_model(client_id, user_email, platform)
        if not deleted:
            raise HTTPException(status_code=404, detail="Mental model not found")
        return {"success": True, "message": "Mental model deleted"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
