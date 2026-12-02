"""GCP credential resolution (WS0.2).

Goal: **no long-lived service-account key on the filesystem in production.**
The previous chain ended at ``mistio-account.json`` mounted into the
container — a secret-in-object-store red flag.

Resolution order:

  1. **Secret Manager** — if ``GCP_SA_SECRET_NAME`` is set, fetch the
     service-account JSON at runtime (held in memory, never written to disk).
     Explicit opt-in.
  2. **Workload Identity / Application Default Credentials (ADC)** — the
     preferred keyless production path (``storage.Client()`` with no args).
  3. **Local key file** (``GOOGLE_APPLICATION_CREDENTIALS`` →
     ``GCS_SERVICE_ACCOUNT_PATH`` → ``./mistio-account.json``) — **only when
     ``ENV`` is local/dev**. The local-development fallback.

Secret material is never logged.

Secret Manager support is an optional dependency (``google-cloud-secret-manager``);
the preferred Workload Identity path needs no extra package.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Optional

logger = logging.getLogger("config.gcp_credentials")

_LOCAL_ENVS = {"local", "dev", "development", "test"}


def env_is_local() -> bool:
    """True only when ENV/ENVIRONMENT explicitly marks a local/dev environment."""
    val = (os.getenv("ENV") or os.getenv("ENVIRONMENT") or "").strip().lower()
    return val in _LOCAL_ENVS


def _local_key_path() -> Optional[str]:
    for path in (
        os.getenv("GOOGLE_APPLICATION_CREDENTIALS"),
        os.getenv("GCS_SERVICE_ACCOUNT_PATH"),
        os.path.join(os.getcwd(), "mistio-account.json"),
    ):
        if path and os.path.exists(path):
            return path
    return None


def _service_account_info_from_secret_manager(secret_name: str) -> Optional[dict]:
    """Fetch the SA JSON from Secret Manager. Returns None on any failure."""
    try:
        from google.cloud import secretmanager  # optional dependency
    except Exception:
        logger.error(
            "GCP_SA_SECRET_NAME is set but google-cloud-secret-manager is not "
            "installed; cannot resolve credentials from Secret Manager."
        )
        return None
    try:
        client = secretmanager.SecretManagerServiceClient()
        name = (
            secret_name
            if "/versions/" in secret_name
            else f"{secret_name}/versions/latest"
        )
        resp = client.access_secret_version(name=name)
        return json.loads(resp.payload.data.decode("utf-8"))
    except Exception as exc:  # noqa: BLE001 — never leak secret material in logs
        logger.error(
            "Failed to fetch service account from Secret Manager: %s",
            type(exc).__name__,
        )
        return None


def get_storage_client():
    """Return a ``google.cloud.storage.Client``, or ``None`` if no creds resolve.

    Never raises — a missing-credential environment degrades to ``None`` (GCS
    disabled), exactly like the previous behaviour when the key file was absent.
    """
    from google.cloud import storage

    # 1. Secret Manager (explicit opt-in; keyless at rest).
    secret_name = os.getenv("GCP_SA_SECRET_NAME")
    if secret_name:
        info = _service_account_info_from_secret_manager(secret_name)
        if info:
            logger.info("GCS auth: Secret Manager service account.")
            return storage.Client.from_service_account_info(info)
        logger.warning("Secret Manager resolution failed; falling through to ADC.")

    # 2. Workload Identity / ADC — preferred keyless production path.
    try:
        client = storage.Client()
        logger.info("GCS auth: Application Default Credentials / Workload Identity.")
        return client
    except Exception as exc:  # noqa: BLE001
        logger.debug("ADC/Workload Identity unavailable: %s", type(exc).__name__)

    # 3. Local key file — ONLY in local/dev.
    if env_is_local():
        path = _local_key_path()
        if path:
            logger.warning(
                "GCS auth: LOCAL service-account key file (ENV=local): %s", path
            )
            return storage.Client.from_service_account_json(path)
        logger.warning("ENV is local but no local service-account key file was found.")
    else:
        logger.warning(
            "No keyless credentials (Workload Identity/ADC) and ENV is not local; "
            "refusing to read a local key file. GCS disabled."
        )
    return None
