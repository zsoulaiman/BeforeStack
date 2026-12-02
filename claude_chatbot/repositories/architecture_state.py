"""Swappable persistence for per-session architecture state (WS0.1).

Diana's tool loop kept per-session architecture state in
``architecture_states/<session>.json`` on the container filesystem.  Two
backend replicas therefore diverge — the #1 horizontal-scaling blocker.

This module puts every read/write behind a repository interface so the
storage backend is swappable without touching the agent:

* :class:`FilesystemArchitectureStateRepository` — the original on-disk
  behaviour (default; correct for single-node / local dev).
* :class:`PostgresArchitectureStateRepository` — shared, multi-replica-safe
  storage in ``architecture_session_state`` (migration ``007``).

Selection via ``ARCHITECTURE_STATE_BACKEND``:

* ``filesystem`` (default) — on-disk, behaviour-preserving.
* ``postgres``             — shared DB store.  **Set this in any multi-replica
  deployment** so a session started on replica A is readable on replica B.

The Postgres backend is intentionally opt-in: enable it and run the 2-replica
acceptance check (spec WS0.1) in an environment with Postgres before promoting
it to the default.
"""

from __future__ import annotations

import abc
import json
import logging
import os
from typing import Any, Dict, Optional

logger = logging.getLogger("repositories.architecture_state")

_TABLE = "architecture_session_state"


def _default_state() -> Dict[str, Any]:
    return {"services": [], "connections": [], "description": "", "history": []}


def _safe_session_id(session_id: str) -> str:
    return (session_id or "default").replace("/", "_").replace("\\", "_")


class ArchitectureStateRepository(abc.ABC):
    """Load/save the per-session architecture state dict."""

    @abc.abstractmethod
    def load(self, session_id: str) -> Dict[str, Any]: ...

    @abc.abstractmethod
    def save(self, session_id: str, arch: Dict[str, Any]) -> None: ...


class FilesystemArchitectureStateRepository(ArchitectureStateRepository):
    """Original on-disk behaviour: one JSON file per session."""

    def __init__(self, base_dir: str):
        self.base_dir = base_dir
        try:
            os.makedirs(self.base_dir, exist_ok=True)
        except Exception as exc:  # noqa: BLE001
            logger.warning("could not create state dir %s: %s", self.base_dir, exc)

    def path(self, session_id: str) -> str:
        return os.path.join(self.base_dir, f"{_safe_session_id(session_id)}.json")

    def load(self, session_id: str) -> Dict[str, Any]:
        p = self.path(session_id)
        if os.path.exists(p):
            try:
                with open(p, "r") as f:
                    return json.load(f)
            except Exception as exc:  # noqa: BLE001
                logger.warning("failed to read architecture state %s: %s", p, exc)
        return _default_state()

    def save(self, session_id: str, arch: Dict[str, Any]) -> None:
        p = self.path(session_id)
        with open(p, "w") as f:
            json.dump(arch, f, indent=2)
        logger.info("architecture state saved (filesystem): %s", p)


def _get_connection_manager():
    """Resolve the shared DB manager lazily (mirrors agents.persistence)."""
    try:
        from database import db_manager  # type: ignore

        return db_manager
    except Exception:
        try:
            from database import DatabaseManager  # type: ignore

            return DatabaseManager()
        except Exception as exc:  # noqa: BLE001
            logger.debug("no DB manager available: %s", exc)
            return None


class PostgresArchitectureStateRepository(ArchitectureStateRepository):
    """Shared store keyed by ``session_id`` — multi-replica safe."""

    def load(self, session_id: str) -> Dict[str, Any]:
        manager = _get_connection_manager()
        if manager is None:
            logger.warning("no DB manager; returning empty architecture state")
            return _default_state()
        try:
            with manager.get_connection() as conn:
                cur = conn.cursor()
                try:
                    cur.execute(
                        f"SELECT state FROM {_TABLE} WHERE session_id = %s",
                        (_safe_session_id(session_id),),
                    )
                    row = cur.fetchone()
                    if row and row[0]:
                        return (
                            row[0] if isinstance(row[0], dict) else json.loads(row[0])
                        )
                finally:
                    cur.close()
        except Exception as exc:  # noqa: BLE001
            logger.warning("architecture state load (postgres) failed: %s", exc)
        return _default_state()

    def save(self, session_id: str, arch: Dict[str, Any]) -> None:
        manager = _get_connection_manager()
        if manager is None:
            logger.warning(
                "no DB manager; architecture state NOT persisted for %s", session_id
            )
            return
        try:
            with manager.get_connection() as conn:
                cur = conn.cursor()
                try:
                    cur.execute(
                        f"""
                        INSERT INTO {_TABLE} (session_id, state, updated_at)
                        VALUES (%s, %s::jsonb, NOW())
                        ON CONFLICT (session_id)
                        DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()
                        """,
                        (_safe_session_id(session_id), json.dumps(arch, default=str)),
                    )
                    conn.commit()
                finally:
                    cur.close()
            logger.info("architecture state saved (postgres): %s", session_id)
        except Exception as exc:  # noqa: BLE001
            logger.warning("architecture state save (postgres) failed: %s", exc)


_singleton: Optional[ArchitectureStateRepository] = None


def get_architecture_state_repository(
    base_dir: Optional[str] = None,
) -> ArchitectureStateRepository:
    """Return the process-wide repository, selected by env (cached)."""
    global _singleton
    if _singleton is not None:
        return _singleton

    backend = (os.getenv("ARCHITECTURE_STATE_BACKEND") or "filesystem").strip().lower()
    if backend == "postgres":
        _singleton = PostgresArchitectureStateRepository()
        logger.info("architecture state backend: postgres")
    else:
        base = base_dir or os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "architecture_states",
        )
        _singleton = FilesystemArchitectureStateRepository(base)
        logger.info("architecture state backend: filesystem (%s)", base)
    return _singleton


def reset_repository_cache() -> None:
    """Test hook — drop the cached singleton so env changes take effect."""
    global _singleton
    _singleton = None
