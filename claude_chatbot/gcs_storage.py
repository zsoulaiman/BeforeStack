"""
Google Cloud Storage Utility for PiSales Backend

Uses two separate buckets:
- custom_platform: For standard/custom platform users
- enterprise_platform: For enterprise platform users

Folder Structure (per bucket):
bucket/
  {user_email}/
    images/     <- User's image files
    files/      <- User's document files
    orgs/
      {org_name}/
        {project_name}/
          files/     <- Project PDF documents
          images/    <- Project image files
"""

import os
import re

from logging_config import get_logger

logger = get_logger(__name__)

# Configuration
SERVICE_ACCOUNT_PATH = os.getenv("GCS_SERVICE_ACCOUNT_PATH", "/app/mistio-account.json")
CUSTOM_PLATFORM_BUCKET = os.getenv("GCS_CUSTOM_BUCKET", "custom_platform")
ENTERPRISE_PLATFORM_BUCKET = os.getenv("GCS_ENTERPRISE_BUCKET", "enterprise_platform")

# Initialize storage client
_storage_client = None
_custom_bucket = None
_enterprise_bucket = None


def _get_storage_client():
    """Get or create the GCS client via the central credential resolver (WS0.2).

    Prefers Workload Identity / ADC (no key at rest); falls back to a local key
    file only when ENV is local/dev. See ``config/gcp_credentials.py``.
    """
    global _storage_client
    if _storage_client is None:
        from config.gcp_credentials import get_storage_client as _resolve

        _storage_client = _resolve()
        if _storage_client is None:
            logger.warning(
                "⚠️ GCS storage client unavailable (no credentials resolved)"
            )
    return _storage_client


def _get_bucket(platform: str = "custom_platform"):
    """Get bucket by platform type"""
    global _custom_bucket, _enterprise_bucket

    client = _get_storage_client()
    if client is None:
        return None

    if platform == "enterprise_platform":
        if _enterprise_bucket is None:
            _enterprise_bucket = client.bucket(ENTERPRISE_PLATFORM_BUCKET)
        return _enterprise_bucket
    else:
        if _custom_bucket is None:
            _custom_bucket = client.bucket(CUSTOM_PLATFORM_BUCKET)
        return _custom_bucket


def _get_bucket_name(platform: str = "custom_platform") -> str:
    """Get bucket name by platform type"""
    return (
        ENTERPRISE_PLATFORM_BUCKET
        if platform == "enterprise_platform"
        else CUSTOM_PLATFORM_BUCKET
    )


def _sanitize_name(name: str) -> str:
    """Sanitize name for use as folder name"""
    sanitized = name.lower()
    sanitized = re.sub(r"[^a-z0-9_-]", "_", sanitized)
    sanitized = re.sub(r"_+", "_", sanitized)
    sanitized = sanitized.strip("_")
    return sanitized


def _sanitize_email(email: str) -> str:
    """Sanitize email for use as folder name"""
    sanitized = email.lower()
    sanitized = sanitized.replace("@", "_at_")
    sanitized = sanitized.replace(".", "_")
    return sanitized


def get_user_base_path(user_email: str) -> str:
    """Get user's base folder path"""
    return _sanitize_email(user_email)


def get_org_path(user_email: str, org_name: str) -> str:
    """Get organization folder path"""
    user_path = get_user_base_path(user_email)
    sanitized_org = _sanitize_name(org_name)
    return f"{user_path}/orgs/{sanitized_org}"


def get_project_path(user_email: str, org_name: str, project_name: str) -> str:
    """Get project folder path"""
    org_path = get_org_path(user_email, org_name)
    sanitized_project = _sanitize_name(project_name)
    return f"{org_path}/{sanitized_project}"


async def _create_placeholder(
    folder_path: str, platform: str = "custom_platform"
) -> bool:
    """Create a placeholder file to represent a folder in GCS"""
    try:
        bucket = _get_bucket(platform)
        if bucket is None:
            return False

        placeholder_path = f"{folder_path}/.keep"
        blob = bucket.blob(placeholder_path)
        blob.upload_from_string("", content_type="text/plain")
        return True
    except Exception as e:
        logger.error(f"❌ Error creating placeholder for {folder_path}: {e}")
        return False


async def ensure_bucket_exists(platform: str = "custom_platform") -> bool:
    """Ensure the bucket exists, create if not"""
    try:
        client = _get_storage_client()
        if client is None:
            return False

        bucket_name = _get_bucket_name(platform)
        bucket = client.bucket(bucket_name)

        if not bucket.exists():
            logger.info(f"📦 Creating bucket: {bucket_name}")
            client.create_bucket(bucket_name, location="europe-west1")
            logger.info(f"✅ Bucket created: {bucket_name}")

        return True
    except Exception as e:
        logger.error(f"❌ Error ensuring bucket exists: {e}")
        return False


async def create_user_folder(
    user_email: str, platform: str = "custom_platform"
) -> dict:
    """
    Create user folder with images and files subfolders
    Structure: bucket/{user_email}/images/ and bucket/{user_email}/files/
    """
    try:
        await ensure_bucket_exists(platform)

        user_path = get_user_base_path(user_email)
        images_path = f"{user_path}/images"
        files_path = f"{user_path}/files"

        # Create user root folder
        await _create_placeholder(user_path, platform)

        # Create images subfolder
        await _create_placeholder(images_path, platform)

        # Create files subfolder
        await _create_placeholder(files_path, platform)

        bucket_name = _get_bucket_name(platform)
        logger.info(
            f"✅ Created user folder in {bucket_name}: {user_path} with /images and /files subfolders"
        )

        return {
            "success": True,
            "path": user_path,
            "images_path": images_path,
            "files_path": files_path,
        }
    except Exception as e:
        logger.error(f"❌ Error creating user folder: {e}")
        return {"success": False, "path": "", "images_path": "", "files_path": ""}


async def create_org_folder(
    user_email: str, org_name: str, platform: str = "custom_platform"
) -> dict:
    """
    Create organization folder under user's orgs directory
    Structure: bucket/{user_email}/orgs/{org_name}/
    """
    try:
        await ensure_bucket_exists(platform)

        org_path = get_org_path(user_email, org_name)
        await _create_placeholder(org_path, platform)

        bucket_name = _get_bucket_name(platform)
        logger.info(f"✅ Created org folder in {bucket_name}: {org_path}")

        return {"success": True, "path": org_path}
    except Exception as e:
        logger.error(f"❌ Error creating org folder: {e}")
        return {"success": False, "path": ""}


async def create_project_folders(
    user_email: str, org_name: str, project_name: str, platform: str = "custom_platform"
) -> dict:
    """
    Create project folder with files and images subfolders
    Structure: bucket/{user_email}/orgs/{org_name}/{project_name}/files/ and /images/
    """
    try:
        await ensure_bucket_exists(platform)

        project_path = get_project_path(user_email, org_name, project_name)
        files_path = f"{project_path}/files"
        images_path = f"{project_path}/images"

        # Create project folder placeholder
        await _create_placeholder(project_path, platform)

        # Create files subfolder
        await _create_placeholder(files_path, platform)

        # Create images subfolder
        await _create_placeholder(images_path, platform)

        bucket_name = _get_bucket_name(platform)
        logger.info(
            f"✅ Created project folders in {bucket_name}: {project_path}/files and {project_path}/images"
        )

        return {
            "success": True,
            "project_path": project_path,
            "files_path": files_path,
            "images_path": images_path,
        }
    except Exception as e:
        logger.error(f"❌ Error creating project folders: {e}")
        return {
            "success": False,
            "project_path": "",
            "files_path": "",
            "images_path": "",
        }
