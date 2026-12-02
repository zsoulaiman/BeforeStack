"""File upload + static file-serving endpoints.

Extracted verbatim from ``main.py`` during the architecture overhaul.
Owns the ``UPLOAD_DIR`` location (previously a ``main.py`` module global) and
depends only on the shared ``db`` handle.
"""

from __future__ import annotations

import json
import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from core.runtime import db
from logging_config import get_logger

logger = get_logger(__name__)

router = APIRouter(tags=["uploads"])

# Create upload directories.
# Primary location is the Docker volume ``/app/uploads``; the local-dev fallback
# must resolve to ``claude_chatbot/uploads`` (the backend root), so we go up one
# level from this ``routers/`` package to preserve the original path.
UPLOAD_DIR = Path("/app/uploads")
if not UPLOAD_DIR.parent.exists():
    UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
(UPLOAD_DIR / "logos").mkdir(exist_ok=True)
(UPLOAD_DIR / "icons").mkdir(exist_ok=True)
(UPLOAD_DIR / "service_accounts").mkdir(exist_ok=True)


@router.post("/api/upload/logo")
async def upload_logo(file: UploadFile = File(...)):
    """Upload organization logo"""
    try:
        # Validate file type
        if not file.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail="File must be an image")

        # Generate unique filename
        ext = Path(file.filename).suffix or ".png"
        filename = f"{uuid.uuid4()}{ext}"
        filepath = UPLOAD_DIR / "logos" / filename

        # Save file
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        return {"url": f"/uploads/logos/{filename}"}
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error uploading logo: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/upload/icon")
async def upload_icon(file: UploadFile = File(...)):
    """Upload project icon"""
    try:
        if not file.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail="File must be an image")

        ext = Path(file.filename).suffix or ".png"
        filename = f"{uuid.uuid4()}{ext}"
        filepath = UPLOAD_DIR / "icons" / filename

        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        return {"url": f"/uploads/icons/{filename}"}
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error uploading icon: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/upload/service-account")
async def upload_service_account(file: UploadFile = File(...), project_id: int = None):
    """Upload service account JSON file"""
    try:
        if not file.filename.endswith(".json"):
            raise HTTPException(status_code=400, detail="File must be a JSON file")

        # Read and validate JSON
        content = await file.read()
        try:
            json.loads(content)
        except json.JSONDecodeError:
            raise HTTPException(status_code=400, detail="Invalid JSON file")

        # Save with project ID in filename
        filename = (
            f"sa_{project_id}_{uuid.uuid4()}.json"
            if project_id
            else f"sa_{uuid.uuid4()}.json"
        )
        filepath = UPLOAD_DIR / "service_accounts" / filename

        with open(filepath, "wb") as buffer:
            buffer.write(content)

        # Update project to mark service account as loaded
        if project_id:
            db.update_project_by_id(project_id, {"service_account_loaded": True})

        return {"url": f"/uploads/service_accounts/{filename}", "loaded": True}
    except HTTPException:
        raise
    except Exception as e:
        logger.info(f"Error uploading service account: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/upload/document")
async def upload_document(file: UploadFile = File(...), deal_id: str = None):
    """Upload document for a deal"""
    try:
        docs_dir = UPLOAD_DIR / "documents"
        docs_dir.mkdir(parents=True, exist_ok=True)
        ext = file.filename.split(".")[-1] if "." in file.filename else "file"
        filename = (
            f"doc_{deal_id}_{uuid.uuid4()}.{ext}"
            if deal_id
            else f"doc_{uuid.uuid4()}.{ext}"
        )
        filepath = docs_dir / filename
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        return {"url": f"/uploads/documents/{filename}", "filename": file.filename}
    except Exception as e:
        logger.info(f"Error uploading document: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/uploads/{folder}/{filename}")
async def get_uploaded_file(folder: str, filename: str):
    """Serve uploaded files"""
    filepath = UPLOAD_DIR / folder / filename
    if not filepath.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(filepath)
