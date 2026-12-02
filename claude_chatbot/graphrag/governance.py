"""Retrieval governance (WS3.3 / C6) — ACL scoping + PII handling.

Pure, dependency-free functions applied AFTER candidate retrieval and BEFORE
passages reach the model, so they compose with any retriever (dense, hybrid,
reranked). Gated by ``RETRIEVAL_GOVERNANCE`` at the call sites (default off →
behaviour unchanged).

Two controls:

* **ACL** — drop chunks whose ``metadata.namespace`` is not in the caller's
  allowed set. Unlabeled (namespace-less) chunks are treated as public by
  default; pass ``allow_unlabeled=False`` for fail-closed ACL.
* **PII** — drop chunks explicitly flagged ``metadata.pii`` truthy, and/or
  redact common PII patterns (emails, phone numbers, API keys/secrets) from the
  surfaced text so they never reach the model.
"""

from __future__ import annotations

import os
import re
from typing import Any, Dict, Iterable, List, Optional

_TRUTHY = {"1", "true", "yes", "on"}


def governance_enabled() -> bool:
    return (os.getenv("RETRIEVAL_GOVERNANCE") or "").strip().lower() in _TRUTHY


# High-precision PII patterns (conservative — avoid mangling normal prose).
_EMAIL = re.compile(r"\b[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}\b")
_PHONE = re.compile(r"\b(?:\+?\d{1,3}[ .\-]?)?(?:\(?\d{3}\)?[ .\-]?)\d{3}[ .\-]?\d{4}\b")
_SECRET = re.compile(
    r"\b(?:sk-[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_\-]{20,})\b"
)


def redact_pii(text: str) -> str:
    """Replace emails / secrets / phone numbers with explicit placeholders."""
    if not text:
        return text
    t = _EMAIL.sub("[REDACTED_EMAIL]", text)
    t = _SECRET.sub("[REDACTED_SECRET]", t)
    t = _PHONE.sub("[REDACTED_PHONE]", t)
    return t


def _meta(chunk: Any) -> Dict[str, Any]:
    return (chunk.get("metadata") or {}) if isinstance(chunk, dict) else {}


def _is_allowed(chunk: Any, allowed: Optional[set], allow_unlabeled: bool) -> bool:
    if not allowed:
        return True
    ns = _meta(chunk).get("namespace")
    if ns is None:
        return allow_unlabeled
    return ns in allowed


def _is_pii_blocked(chunk: Any) -> bool:
    val = _meta(chunk).get("pii")
    if val is None:
        return False
    return str(val).strip().lower() not in {"false", "0", "no", ""}


def apply_governance(
    chunks: Iterable[Dict[str, Any]],
    *,
    allowed_namespaces: Optional[Iterable[str]] = None,
    drop_pii: bool = True,
    redact: bool = True,
    allow_unlabeled: bool = True,
) -> List[Dict[str, Any]]:
    """Filter + redact retrieved chunks for the caller's scope (C6).

    * ACL: keep only chunks in ``allowed_namespaces`` (when provided).
    * PII: drop chunks flagged ``pii``; redact PII patterns from surfaced text.
    Order is preserved; inputs are not mutated.
    """
    allowed = set(allowed_namespaces) if allowed_namespaces else None
    out: List[Dict[str, Any]] = []
    for ch in chunks or []:
        if not _is_allowed(ch, allowed, allow_unlabeled):
            continue
        if drop_pii and _is_pii_blocked(ch):
            continue
        if redact and isinstance(ch, dict) and "text" in ch:
            ch = dict(ch)
            ch["text"] = redact_pii(ch.get("text") or "")
        out.append(ch)
    return out
