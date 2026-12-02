"""DB-backed audit trail for the multi-agent system.

The functions below are the *only* place that touches the `agent_runs`,
`specialist_invocations` and `agent_feedback` tables.  They are
intentionally tolerant of:

* the `database` module not being importable (tests that don't have
  Postgres running),
* the DB pool not being available (CI),
* connection errors (the run still completes; we just lose the audit
  trail for that turn and log a warning).
"""

from __future__ import annotations

import json
import logging
import uuid
from contextlib import contextmanager
from typing import Any, Dict, List, Optional

from .coordinator import AgentRun

logger = logging.getLogger("agents.persistence")


# ---------------------------------------------------------------------------
# Connection helper
# ---------------------------------------------------------------------------


def _get_db_manager():
    """Resolve the shared :class:`DatabaseManager` instance lazily.

    Defensive: returns ``None`` if the module isn't importable or no
    pool is configured — the coordinator continues to work without
    persistence in that case (e.g. unit tests).
    """

    try:
        from database import db_manager  # type: ignore
    except Exception:
        try:
            from database import DatabaseManager  # type: ignore

            return DatabaseManager()
        except Exception as exc:
            logger.debug("agents.persistence: no DB manager available (%s)", exc)
            return None
    return db_manager


@contextmanager
def _db_cursor():
    manager = _get_db_manager()
    if manager is None:
        yield None
        return
    try:
        with manager.get_connection() as conn:
            cur = conn.cursor()
            try:
                yield cur
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                cur.close()
    except Exception as exc:
        logger.warning("agents.persistence: connection failed (%s)", exc)
        yield None


# ---------------------------------------------------------------------------
# Writes
# ---------------------------------------------------------------------------


def record_run_start(
    run_id: str,
    *,
    tenant_id: Optional[str],
    user_email: Optional[str],
    conversation_id: Optional[str],
    message: str,
    decision: Dict[str, Any],
    metadata: Optional[Dict[str, Any]] = None,
) -> None:
    with _db_cursor() as cur:
        if cur is None:
            return
        try:
            cur.execute(
                """
                INSERT INTO agent_runs (
                    id, tenant_id, user_email, conversation_id,
                    message, route_decision, status, metadata, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s::jsonb, 'running', %s::jsonb, NOW())
                ON CONFLICT (id) DO NOTHING
                """,
                (
                    run_id,
                    tenant_id or "unknown",
                    user_email or "unknown",
                    conversation_id,
                    message,
                    json.dumps(decision, default=str),
                    json.dumps(metadata or {}, default=str),
                ),
            )
        except Exception as exc:
            logger.warning("agents.persistence: record_run_start failed: %s", exc)


def record_run_finish(run: AgentRun) -> None:
    with _db_cursor() as cur:
        if cur is None:
            return
        try:
            cur.execute(
                """
                UPDATE agent_runs SET
                    status = %s,
                    synthesized_text = %s,
                    total_ms = %s,
                    total_cost_usd = %s,
                    total_tokens = %s::jsonb,
                    error_message = %s,
                    completed_at = NOW()
                WHERE id = %s
                """,
                (
                    run.status,
                    run.synthesized_text,
                    run.total_ms,
                    run.cost_usd,
                    json.dumps(run.total_tokens, default=str),
                    run.error,
                    run.run_id,
                ),
            )
            for inv in run.specialist_responses:
                inv_id = str(uuid.uuid4())
                cur.execute(
                    """
                    INSERT INTO specialist_invocations (
                        id, run_id, specialist_id, status, response,
                        tools_used, tokens, cost_usd, duration_ms, error_message,
                        started_at, completed_at
                    ) VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s::jsonb, %s, %s, %s, NOW(), NOW())
                    """,
                    (
                        inv_id,
                        run.run_id,
                        inv.specialist_id,
                        inv.status,
                        inv.text,
                        json.dumps(inv.tools_used, default=str),
                        json.dumps(inv.tokens, default=str),
                        inv.cost_usd,
                        inv.duration_ms,
                        inv.error,
                    ),
                )
                # Per-tool-call audit (queryable across runs) — best effort.
                for tu in inv.tools_used or []:
                    if not isinstance(tu, dict):
                        continue
                    cur.execute(
                        """
                        INSERT INTO tool_invocations (
                            id, run_id, specialist_invocation_id, specialist_id,
                            tool, status, latency_ms, mock, created_at
                        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, NOW())
                        """,
                        (
                            str(uuid.uuid4()),
                            run.run_id,
                            inv_id,
                            inv.specialist_id,
                            tu.get("tool"),
                            tu.get("status"),
                            tu.get("latency_ms"),
                            bool(tu.get("mock", False)),
                        ),
                    )
        except Exception as exc:
            logger.warning("agents.persistence: record_run_finish failed: %s", exc)


def record_feedback(
    run_id: str,
    *,
    user_email: Optional[str],
    rating: int,
    comment: Optional[str],
) -> bool:
    with _db_cursor() as cur:
        if cur is None:
            return False
        try:
            cur.execute(
                """
                INSERT INTO agent_feedback (id, run_id, user_email, rating, comment)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (
                    str(uuid.uuid4()),
                    run_id,
                    user_email or "unknown",
                    int(rating),
                    comment,
                ),
            )
            return True
        except Exception as exc:
            logger.warning("agents.persistence: record_feedback failed: %s", exc)
            return False


# ---------------------------------------------------------------------------
# Reads
# ---------------------------------------------------------------------------


def fetch_run(
    run_id: str, *, tenant_id: Optional[str] = None
) -> Optional[Dict[str, Any]]:
    with _db_cursor() as cur:
        if cur is None:
            return None
        try:
            cur.execute(
                """
                SELECT id, tenant_id, user_email, conversation_id, message,
                       route_decision, synthesized_text, total_ms, total_cost_usd,
                       total_tokens, status, error_message, metadata,
                       created_at, completed_at
                FROM agent_runs WHERE id = %s
                """,
                (run_id,),
            )
            row = cur.fetchone()
            if not row:
                return None
            cols = [
                "id",
                "tenant_id",
                "user_email",
                "conversation_id",
                "message",
                "route_decision",
                "synthesized_text",
                "total_ms",
                "total_cost_usd",
                "total_tokens",
                "status",
                "error_message",
                "metadata",
                "created_at",
                "completed_at",
            ]
            data = dict(zip(cols, row))
            if tenant_id and data.get("tenant_id") not in (None, tenant_id):
                return None

            cur.execute(
                """
                SELECT id, specialist_id, status, response, tools_used, tokens,
                       duration_ms, error_message, started_at, completed_at
                FROM specialist_invocations WHERE run_id = %s
                ORDER BY started_at ASC
                """,
                (run_id,),
            )
            inv_cols = [
                "id",
                "specialist_id",
                "status",
                "response",
                "tools_used",
                "tokens",
                "duration_ms",
                "error_message",
                "started_at",
                "completed_at",
            ]
            invocations: List[Dict[str, Any]] = [
                dict(zip(inv_cols, r)) for r in cur.fetchall()
            ]
            data["specialist_invocations"] = invocations
            return data
        except Exception as exc:
            logger.warning("agents.persistence: fetch_run failed: %s", exc)
            return None


def list_recent_runs(
    *,
    tenant_id: Optional[str] = None,
    user_email: Optional[str] = None,
    limit: int = 20,
) -> List[Dict[str, Any]]:
    with _db_cursor() as cur:
        if cur is None:
            return []
        try:
            params: List[Any] = []
            where: List[str] = []
            if tenant_id:
                where.append("tenant_id = %s")
                params.append(tenant_id)
            if user_email:
                where.append("user_email = %s")
                params.append(user_email)
            sql = (
                "SELECT id, tenant_id, user_email, message, route_decision, "
                "status, total_ms, total_cost_usd, created_at "
                "FROM agent_runs"
            )
            if where:
                sql += " WHERE " + " AND ".join(where)
            sql += " ORDER BY created_at DESC LIMIT %s"
            params.append(int(limit))
            cur.execute(sql, params)
            cols = [
                "id",
                "tenant_id",
                "user_email",
                "message",
                "route_decision",
                "status",
                "total_ms",
                "total_cost_usd",
                "created_at",
            ]
            return [dict(zip(cols, r)) for r in cur.fetchall()]
        except Exception as exc:
            logger.warning("agents.persistence: list_recent_runs failed: %s", exc)
            return []
