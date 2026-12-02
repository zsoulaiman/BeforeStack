"""In-memory run store for the two-request prepare -> run flow.

v1: single-process, in-memory (prepare and run are separate HTTP calls but hit
the same worker). Production should persist the index + template to GCS/DB and
rehydrate per run; tracked here as a known limitation.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from typing import Any, Dict, Optional

from .placeholders import DocState


@dataclass
class RunState:
    run_id: str
    user_email: Optional[str]
    tenant_id: Optional[str]
    index: Dict[str, Any]
    doc: DocState
    mode: str = "fill"   # "fill" (placeholders) | "comments" (reviewer comments)


_RUNS: Dict[str, RunState] = {}


def new_run_id() -> str:
    return "pf_" + secrets.token_hex(8)


def put(state: RunState) -> None:
    _RUNS[state.run_id] = state


def get(run_id: str, *, user_email: Optional[str] = None) -> Optional[RunState]:
    st = _RUNS.get(run_id)
    if st is None:
        return None
    # Scope to the owner when both sides carry an email.
    if user_email is not None and st.user_email is not None and st.user_email != user_email:
        return None
    return st


def drop(run_id: str) -> None:
    _RUNS.pop(run_id, None)
