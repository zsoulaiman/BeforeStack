"""Centralised logging configuration for the backend.

Call :func:`setup_logging` once at process start (done in ``main.py``). Modules
should obtain a logger via ``logging.getLogger(__name__)`` and use the standard
level methods (``logger.info`` / ``logger.warning`` / ``logger.error``) instead
of ``print`` so output carries levels, timestamps and module context and can be
filtered/shipped in production.

The log level is controlled by the ``LOG_LEVEL`` environment variable
(default ``INFO``).
"""

from __future__ import annotations

import logging
import os

_CONFIGURED = False

_LOG_FORMAT = "%(asctime)s %(levelname)-8s %(name)s: %(message)s"


def setup_logging(level: str | None = None) -> None:
    """Configure the root logger exactly once (idempotent)."""
    global _CONFIGURED
    if _CONFIGURED:
        return

    resolved = (level or os.getenv("LOG_LEVEL") or "INFO").upper()
    logging.basicConfig(
        level=getattr(logging, resolved, logging.INFO),
        format=_LOG_FORMAT,
    )
    _CONFIGURED = True


def get_logger(name: str) -> logging.Logger:
    """Return a module logger, ensuring logging is configured."""
    setup_logging()
    return logging.getLogger(name)
