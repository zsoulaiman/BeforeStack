"""Word comment extraction + resolution for the comment-revision mode.

python-docx (1.2) reads/writes comments via ``Document.comments`` / ``add_comment`` but exposes
neither the body runs a comment anchors to nor the resolved (``w15:done``) flag. So we:
  * use lxml to walk ``commentRangeStart``/``commentRangeEnd`` and collect the anchored runs,
  * reuse :func:`tracked_changes.apply_tracked_replacement` to revise those runs, and
  * append the reply note via the public API and best-effort mark the thread done.

v1 handles single-paragraph comment ranges (Word fragments long ranges; multi-paragraph and
creating a missing commentsExtended part are deferred).
"""

from __future__ import annotations

from typing import Any, Dict, List, Tuple

from docx.oxml.ns import qn
from lxml import etree

# Microsoft extension namespaces (not in docx.oxml.ns's qn map).
_W14 = "http://schemas.microsoft.com/office/word/2010/wordml"
_W15 = "http://schemas.microsoft.com/office/word/2012/wordml"
_COMMENTS_EXTENDED_RELTYPE = "http://schemas.microsoft.com/office/2011/relationships/commentsExtended"


def _qn14(local: str) -> str:
    return f"{{{_W14}}}{local}"


def _qn15(local: str) -> str:
    return f"{{{_W15}}}{local}"


def _runs_in_range(body, cid: str) -> Tuple[Any, List[Any]]:
    """Collect the ``<w:r>`` elements (document order) between the comment-range markers for
    ``cid``. Returns ``(paragraph_p, run_elems)`` or ``(None, [])`` if the range isn't found."""
    start = end = None
    for el in body.iter():
        if el.tag == qn("w:commentRangeStart") and el.get(qn("w:id")) == cid:
            start = el
        elif el.tag == qn("w:commentRangeEnd") and el.get(qn("w:id")) == cid:
            end = el
            break
    if start is None or end is None:
        return None, []
    runs, inside = [], False
    for el in body.iter():
        if el is start:
            inside = True
            continue
        if el is end:
            break
        if inside and el.tag == qn("w:r"):
            runs.append(el)
    return start.getparent(), runs


def extract_comments(document) -> Tuple[List[Dict[str, Any]], Dict[str, Dict[str, Any]]]:
    """Return ``(comments_json, locations)``.

    ``locations[cid]`` holds the live lxml ``{paragraph_p, run_elems}`` used by
    :meth:`DocState.apply_comment_fix`; it is never serialized to the client.
    """
    body = document.element.body
    comments: List[Dict[str, Any]] = []
    locations: Dict[str, Dict[str, Any]] = {}

    for c in document.comments:
        cid = str(getattr(c, "comment_id", ""))
        para_p, run_elems = _runs_in_range(body, cid)
        target = "".join(
            "".join(t.text or "" for t in r.findall(qn("w:t"))) for r in run_elems
        )
        comments.append({
            "comment_id": cid,
            "author": getattr(c, "author", "") or "",
            "text": (getattr(c, "text", "") or "").strip(),
            "target_text": target,
            "status": "pending",
        })
        if run_elems:
            locations[cid] = {"paragraph_p": para_p, "run_elems": run_elems}

    return comments, locations


def resolve_comment(document, comment_id: str, *, reply_text: str, author: str) -> None:
    """Append a reply note to the comment thread and best-effort mark it resolved.

    The reply note (public API) is the reliable signal; ``w15:done`` is set only when the doc
    already carries a commentsExtended part (we do not synthesize one in v1). Both steps are
    defensive so a threading quirk never aborts the run.
    """
    cid = str(comment_id)
    target = next((c for c in document.comments if str(c.comment_id) == cid), None)
    if target is None:
        return
    try:
        target.add_paragraph(f"[{author}] {reply_text}")
    except Exception:
        pass
    try:
        _mark_done(document, target)
    except Exception:
        pass


def _mark_done(document, comment) -> None:
    """Set ``w15:done='1'`` on the matching commentEx, linked by the comment's ``w14:paraId``."""
    para_ids = {
        p._p.get(_qn14("paraId"))
        for p in comment.paragraphs
        if p._p.get(_qn14("paraId"))
    }
    if not para_ids:
        return
    ext = next((rel.target_part for rel in document.part.rels.values()
                if rel.reltype == _COMMENTS_EXTENDED_RELTYPE), None)
    if ext is None:
        return
    root = etree.fromstring(ext.blob)
    changed = False
    for cx in root.findall(_qn15("commentEx")):
        if cx.get(_qn15("paraId")) in para_ids:
            cx.set(_qn15("done"), "1")
            changed = True
    if changed:
        ext._blob = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)
