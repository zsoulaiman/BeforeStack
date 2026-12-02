"""Project CRUD endpoints.

Extracted verbatim from ``main.py``.  Depends on the shared ``db`` handle, its
own request models, and ``create_project_folders`` (GCS folder bootstrap).

Note: ``POST /api/projects/initialize-with-ai`` is intentionally *not* here —
it is tightly coupled to Diana/agent state and remains in ``main.py`` until the
Diana domain is extracted.
"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from core.runtime import db
from gcs_storage import create_project_folders
from logging_config import get_logger

logger = get_logger(__name__)

router = APIRouter(tags=["projects"])


class ProjectCreate(BaseModel):
    name: str
    client_name: str
    organization_id: Optional[int] = None
    provider: str = "gcp"
    purpose: Optional[str] = None
    description: Optional[str] = None
    architects: Optional[str] = None
    service_account_loaded: bool = False


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    client_name: Optional[str] = None
    organization_id: Optional[int] = None
    provider: Optional[str] = None
    purpose: Optional[str] = None
    description: Optional[str] = None
    architects: Optional[str] = None
    service_account_loaded: Optional[bool] = None
    icon_url: Optional[str] = None
    status: Optional[str] = None
    closed_at: Optional[str] = None


@router.get("/api/projects")
async def get_projects(user_email: str, organization_id: Optional[int] = None):
    """Get all projects for a user, optionally filtered by organization"""
    try:
        projects = db.get_user_projects(user_email, organization_id)
        return projects
    except Exception as e:
        logger.info(f"Error getting projects: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/projects")
async def create_project(user_email: str, project: ProjectCreate):
    """Create a new project"""
    try:
        # Get organization name if organization_id is provided
        org_name = None
        if project.organization_id:
            org = db.get_organization(project.organization_id, user_email)
            if org:
                org_name = org.get("name")

        new_project = db.create_project(
            user_email=user_email,
            name=project.name,
            client_name=project.client_name,
            organization_id=project.organization_id,
            provider=project.provider,
            purpose=project.purpose,
            description=project.description,
            architects=project.architects,
            service_account_loaded=project.service_account_loaded,
        )

        # Create project folders in GCS (files/ and images/)
        if org_name:
            try:
                storage_result = await create_project_folders(
                    user_email=user_email,
                    org_name=org_name,
                    project_name=project.name,
                    platform="custom_platform",
                )
                if storage_result.get("success"):
                    new_project["files_path"] = storage_result.get("files_path", "")
                    new_project["images_path"] = storage_result.get("images_path", "")
                    logger.info(f"✅ Created GCS folders for project: {project.name}")
                else:
                    logger.warning(
                        f"⚠️ Failed to create GCS folders for project: {project.name}"
                    )
            except Exception as gcs_error:
                logger.warning(f"⚠️ GCS folder creation error (non-fatal): {gcs_error}")

        return new_project
    except Exception as e:
        logger.info(f"Error creating project: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/projects/{project_id}")
async def get_project(project_id: int, user_email: str):
    """Get a specific project"""
    try:
        project = db.get_project(project_id, user_email)
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")
        return project
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error getting project: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/api/projects/{project_id}")
async def update_project(project_id: int, user_email: str, project: ProjectUpdate):
    """Update a project"""
    try:
        update_data = {k: v for k, v in project.dict().items() if v is not None}
        logger.info(f"🔍 UPDATE PROJECT {project_id} - Received data: {update_data}")
        updated = db.update_project(project_id, user_email, **update_data)
        logger.info(f"✅ UPDATE PROJECT {project_id} - Result: {updated}")
        if not updated:
            raise HTTPException(status_code=404, detail="Project not found")
        return updated
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error updating project: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/api/projects/{project_id}")
async def delete_project(project_id: int, user_email: str):
    """Delete a project"""
    try:
        deleted = db.delete_project(project_id, user_email)
        if not deleted:
            raise HTTPException(status_code=404, detail="Project not found")
        return {"success": True}
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error deleting project: {e}")
        raise HTTPException(status_code=500, detail=str(e))
