"""Organization CRUD endpoints.

Extracted verbatim from ``main.py``.  Depends only on the shared ``db`` handle
and its own request models.
"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from core.runtime import db
from logging_config import get_logger

logger = get_logger(__name__)

router = APIRouter(tags=["organizations"])


class OrganizationCreate(BaseModel):
    name: str
    description: Optional[str] = None
    logo_url: Optional[str] = None


class OrganizationUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None


@router.get("/api/organizations")
async def get_organizations(user_email: str):
    """Get all organizations for a user"""
    try:
        organizations = db.get_user_organizations(user_email)
        return organizations
    except Exception as e:
        logger.info(f"Error getting organizations: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/organizations")
async def create_organization(user_email: str, org: OrganizationCreate):
    """Create a new organization"""
    try:
        new_org = db.create_organization(
            user_email=user_email,
            name=org.name,
            description=org.description,
            logo_url=org.logo_url,
        )
        return new_org
    except Exception as e:
        logger.info(f"Error creating organization: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/organizations/{org_id}")
async def get_organization(org_id: int, user_email: str):
    """Get a specific organization"""
    try:
        org = db.get_organization(org_id, user_email)
        if not org:
            raise HTTPException(status_code=404, detail="Organization not found")
        return org
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error getting organization: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/api/organizations/{org_id}")
async def update_organization(org_id: int, user_email: str, org: OrganizationUpdate):
    """Update an organization"""
    try:
        update_data = {k: v for k, v in org.dict().items() if v is not None}
        updated = db.update_organization(org_id, user_email, **update_data)
        if not updated:
            raise HTTPException(status_code=404, detail="Organization not found")
        return updated
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error updating organization: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/api/organizations/{org_id}")
async def delete_organization(org_id: int, user_email: str):
    """Delete an organization"""
    try:
        deleted = db.delete_organization(org_id, user_email)
        if not deleted:
            raise HTTPException(status_code=404, detail="Organization not found")
        return {"success": True}
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error deleting organization: {e}")
        raise HTTPException(status_code=500, detail=str(e))
