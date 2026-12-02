"""Yellow-highlight placeholder extraction + the in-memory document state.

A placeholder is a contiguous span of yellow-highlighted runs in one paragraph;
the highlighted text is the *instruction* for that field. Contiguous highlighted
runs are coalesced into one placeholder (Word fragments a phrase across runs).
"""

from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from docx import Document
from docx.enum.text import WD_COLOR_INDEX

from .tracked_changes import apply_tracked_replacement


def _is_yellow(run) -> bool:
    try:
        return run.font.highlight_color == WD_COLOR_INDEX.YELLOW
    except Exception:
        return False


def _iter_paragraphs(document):
    """Body paragraphs + table-cell paragraphs (headers/footers are v1 out-of-scope)."""
    for para in document.paragraphs:
        yield para
    for table in document.tables:
        for row in table.rows:
            for cell in row.cells:
                for para in cell.paragraphs:
                    yield para


def extract_placeholders(document) -> Tuple[List[Dict[str, Any]], Dict[str, Dict[str, Any]]]:
    """Return (placeholders_json, locations).

    ``locations[id]`` holds live python-docx objects (``paragraph``, ``runs``)
    used by :meth:`DocState.apply_fill`; it is never serialized to the client.
    """
    placeholders: List[Dict[str, Any]] = []
    locations: Dict[str, Dict[str, Any]] = {}
    counter = 0

    for para in _iter_paragraphs(document):
        runs = para.runs
        i = 0
        while i < len(runs):
            if not _is_yellow(runs[i]):
                i += 1
                continue
            start = i
            parts: List[str] = []
            run_objs = []
            while i < len(runs) and _is_yellow(runs[i]):
                parts.append(runs[i].text or "")
                run_objs.append(runs[i])
                i += 1
            instruction = "".join(parts).strip()
            if not instruction:
                continue
            pid = f"ph_{counter:04d}"
            counter += 1
            full = para.text or ""
            pos = full.find(instruction)
            placeholders.append({
                "id": pid,
                "instruction": instruction,
                "context_before": full[max(0, pos - 120):pos] if pos >= 0 else "",
                "context_after": full[pos + len(instruction): pos + len(instruction) + 120] if pos >= 0 else "",
                "run_count": len(run_objs),
                "status": "pending",
            })
            locations[pid] = {"paragraph": para, "runs": run_objs}

    return placeholders, locations


class DocState:
    """Holds the live Document + placeholder/comment maps; applies tracked changes.

    ``mode="fill"`` extracts yellow-highlighted placeholders; ``mode="comments"`` extracts
    reviewer comments. The unused side is left empty so callers can read both attributes.
    """

    def __init__(self, docx_bytes: bytes, *, author: str = "Diana (proposal-fill)", mode: str = "fill"):
        self.document = Document(io.BytesIO(docx_bytes))
        self.mode = mode
        self.author = author
        self._rev_id = 1000
        self.fills: List[Dict[str, Any]] = []

        if mode == "comments":
            from .comments import extract_comments
            self.placeholders, self._locations = [], {}
            self.comments, self._comment_locations = extract_comments(self.document)
        else:
            self.placeholders, self._locations = extract_placeholders(self.document)
            self.comments, self._comment_locations = [], {}
        self._by_id = {p["id"]: p for p in self.placeholders}

    def pending(self) -> List[Dict[str, Any]]:
        return [p for p in self.placeholders if p["status"] == "pending"]

    def pending_comments(self) -> List[Dict[str, Any]]:
        return [c for c in self.comments if c["status"] == "pending"]

    def get(self, pid: Optional[str]) -> Optional[Dict[str, Any]]:
        return self._by_id.get(pid or "")

    def get_comment(self, cid: Optional[str]) -> Optional[Dict[str, Any]]:
        return next((c for c in self.comments if c["comment_id"] == (cid or "")), None)

    def apply_fill(self, pid: str, text: str, *, when: Optional[str] = None,
                   source_pages: Optional[List[int]] = None) -> Dict[str, Any]:
        ph = self._by_id.get(pid)
        if ph is None:
            raise KeyError(f"unknown placeholder {pid!r}")
        when = when or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        loc = self._locations[pid]
        run_elems = [r._r for r in loc["runs"]]
        self._rev_id = apply_tracked_replacement(
            loc["paragraph"]._p, run_elems, text,
            author=self.author, when=when, rev_id=self._rev_id,
        )
        ph["status"] = "filled"
        record = {
            "id": pid,
            "instruction": ph["instruction"],
            "text": text,
            "source_pages": source_pages or [],
            "remaining": len(self.pending()),
        }
        self.fills.append(record)
        return record

    def apply_comment_fix(self, cid: str, new_text: str, *, when: Optional[str] = None) -> Dict[str, Any]:
        """Revise the text a comment anchors to as a tracked change, then resolve the comment
        with a reply note. Returns a record with the remaining pending-comment count."""
        c = self.get_comment(cid)
        if c is None:
            raise KeyError(f"unknown comment {cid!r}")
        when = when or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        loc = self._comment_locations.get(cid)
        if loc and loc["run_elems"]:
            self._rev_id = apply_tracked_replacement(
                loc["paragraph_p"], loc["run_elems"], new_text,
                author=self.author, when=when, rev_id=self._rev_id,
            )
        from .comments import resolve_comment
        resolve_comment(self.document, cid, reply_text=f"Addressed: {new_text[:200]}", author=self.author)
        c["status"] = "addressed"
        record = {
            "comment_id": cid,
            "text": new_text,
            "instruction": c["text"],
            "remaining": len(self.pending_comments()),
        }
        self.fills.append(record)
        return record

    def save_bytes(self) -> bytes:
        out = io.BytesIO()
        self.document.save(out)
        return out.getvalue()
