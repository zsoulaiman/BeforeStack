"""RFP ingestion: page-addressable text -> section index (titles + summaries + pages).

The pre-pass that runs before the agent. Uses pymupdf (already a dependency) for page
text, then segments into sections by: stripping repeating header/footer lines (the
boilerplate that pollutes a form-style PDF — form numbers, "Page x of y", doc refs),
detecting real headings with a strict heuristic, merging tiny fragments, and falling
back to one-section-per-page when heading detection is unreliable. A cheap LLM pass then
generates a title + 1-2 sentence summary per section via structured outputs. Plain-text
keyword search backs the agent's ``search_rfp`` tool.
"""

from __future__ import annotations

import asyncio
import json
import math
import os
import re
from collections import Counter
from typing import Any, Awaitable, Callable, Dict, List

import fitz  # pymupdf

from config.models import model_fast
from logging_config import get_logger

logger = get_logger(__name__)

# A real heading is either a numbered clause followed by a SHORT Title-Case/UPPER phrase
# ("1. Quotation Contents", "2.1 Scope of Work") or a short multi-word ALL-CAPS line
# ("PREPARATION & SUBMIT"). Numbered LIST items ("1) ...", "29. <long sentence>") and
# single ALL-CAPS tokens ("GOSI", "HILTI") are deliberately excluded.
_NUM_HEADING = re.compile(r"^\d+(?:\.\d+){0,2}\.?\s+[A-Z][A-Za-z0-9 &/\-]{1,48}$")
_CAPS_HEADING = re.compile(r"^[A-Z][A-Z0-9&/\-]*(?: [A-Z0-9&/\-]+){1,8}$")
_MIN_SECTION_CHARS = 120   # merge fragments smaller than this into the previous section


def extract_pages(pdf_bytes: bytes) -> List[str]:
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        return [doc[i].get_text("text") for i in range(doc.page_count)]
    finally:
        doc.close()


def _repeating_lines(pages: List[str]) -> set:
    """Lines that recur on many pages — headers/footers/form chrome — to strip before
    segmentation (otherwise every page's footer looks like a new heading)."""
    if len(pages) < 3:
        return set()
    freq: Counter = Counter()
    for text in pages:
        for line in {x.strip() for x in text.splitlines() if x.strip()}:
            freq[line] += 1
    threshold = max(3, math.ceil(0.4 * len(pages)))
    return {line for line, count in freq.items() if count >= threshold}


def _is_heading(line: str, boiler: set) -> bool:
    s = line.strip()
    if not s or len(s) > 60 or s.endswith(".") or s in boiler:
        return False
    return bool(_NUM_HEADING.match(s) or _CAPS_HEADING.match(s))


def segment_sections(pages: List[str]) -> List[Dict[str, Any]]:
    boiler = _repeating_lines(pages)
    sections: List[Dict[str, Any]] = []
    current = {"title": "Preamble", "pages": [], "text": ""}

    def push():
        if current["text"].strip() or current["pages"]:
            sections.append(current)

    for pageno, text in enumerate(pages, start=1):
        for line in text.splitlines():
            s = line.strip()
            if s in boiler:                       # drop repeating header/footer chrome
                continue
            if _is_heading(line, boiler):
                push()
                current = {"title": s[:120], "pages": [pageno], "text": ""}
            else:
                current["text"] += line + "\n"
                if pageno not in current["pages"]:
                    current["pages"].append(pageno)
    push()

    # Merge fragments (e.g. a wrapped heading) into the preceding section.
    merged: List[Dict[str, Any]] = []
    for sec in sections:
        if merged and len(sec["text"].strip()) < _MIN_SECTION_CHARS:
            merged[-1]["text"] += "\n" + sec["text"]
            for p in sec["pages"]:
                if p not in merged[-1]["pages"]:
                    merged[-1]["pages"].append(p)
        else:
            merged.append(sec)
    sections = merged

    # Fallback: heading detection was unreliable (none found, everything collapsed into one
    # section across multiple pages, or a pathological explosion) -> one section per page.
    # This is what keeps the segmenter format-agnostic: any RFP whose headings don't match the
    # heuristic still yields clean, page-addressable sections instead of a useless blob.
    if (not sections) or (len(sections) <= 1 < len(pages)) or (len(sections) > 3 * len(pages)):
        sections = [{"title": f"Page {i + 1}", "pages": [i + 1], "text": t}
                    for i, t in enumerate(pages)]

    for idx, sec in enumerate(sections):
        sec["section_id"] = f"s{idx:02d}"
    return sections


# Structured-output schema: the model returns a generated title + summary as JSON so the
# section index reads cleanly regardless of how the heading appeared in the PDF.
_SECTION_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["title", "summary"],
    "additionalProperties": False,
}

_SUMMARIZE_SYSTEM = (
    "You label one section of an RFP (request for quotations). Produce a concise descriptive "
    "title (max ~8 words, no numbering) and a 1-2 sentence summary of what the section covers, "
    "so a reader can decide whether to open it. Base both only on the text provided."
)


def _summarize_one(sec: Dict[str, Any], *, client, max_chars: int = 6000) -> None:
    """Generate the section's title + summary via structured outputs (JSON schema), so the
    agent gets a clean, model-written title rather than the raw heading line, plus a summary
    used for routing. Falls back to the provisional title + a text snippet on any error."""
    body = (sec.get("text") or "").strip()
    if not body:
        sec["summary"] = ""
        return
    try:
        msg = client.messages.create(
            model=model_fast(),
            max_tokens=300,
            system=_SUMMARIZE_SYSTEM,
            messages=[{"role": "user", "content": body[:max_chars]}],
            output_config={"format": {"type": "json_schema", "schema": _SECTION_SCHEMA}},
        )
        text = "".join(
            getattr(b, "text", "") for b in msg.content if getattr(b, "type", None) == "text"
        )
        data = json.loads(text)
        title = (data.get("title") or "").strip()
        if title:
            sec["title"] = title[:120]
        sec["summary"] = (data.get("summary") or "").strip()
    except Exception as exc:
        logger.info(f"section summarize failed for {sec.get('section_id')}: {exc}")
        sec["summary"] = body[:200]


def summarize_sections(sections: List[Dict[str, Any]], *, client=None, max_chars: int = 6000) -> None:
    if client is None:
        from anthropic import Anthropic
        client = Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))
    for sec in sections:
        _summarize_one(sec, client=client, max_chars=max_chars)


def _assemble_index(pages: List[str], sections: List[Dict[str, Any]]) -> Dict[str, Any]:
    public_sections = [
        {"section_id": s["section_id"], "title": s["title"], "pages": s["pages"], "summary": s.get("summary", "")}
        for s in sections
    ]
    section_text = {s["section_id"]: s.get("text", "") for s in sections}
    return {
        "pages": len(pages),
        "page_text": pages,
        "sections": public_sections,
        "_section_text": section_text,
    }


def build_rfp_index(pdf_bytes: bytes, *, summarize: bool = True, client=None) -> Dict[str, Any]:
    pages = extract_pages(pdf_bytes)
    sections = segment_sections(pages)
    if summarize:
        summarize_sections(sections, client=client)
    return _assemble_index(pages, sections)


async def build_rfp_index_streaming(
    pdf_bytes: bytes,
    emit: Callable[[str, Dict[str, Any]], Awaitable[None]],
    *,
    summarize: bool = True,
    client=None,
) -> Dict[str, Any]:
    """Same result as :func:`build_rfp_index`, but emits one event per pre-pass step so the
    GUI can show the RFP being read. Blocking work runs in threads so the loop stays free.
    Does NOT emit ``context.ready`` — the router does, to avoid importing the agent here.
    """
    if summarize and client is None:
        from anthropic import Anthropic
        client = Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

    await emit("rfp.extract.start", {})
    pages = await asyncio.to_thread(extract_pages, pdf_bytes)
    await emit("rfp.extract.done", {"pages": len(pages)})

    sections = await asyncio.to_thread(segment_sections, pages)
    await emit("rfp.segment.done", {
        "count": len(sections),
        "sections": [{"section_id": s["section_id"], "title": s["title"], "pages": s["pages"]} for s in sections],
    })

    if summarize:
        for sec in sections:
            await asyncio.to_thread(_summarize_one, sec, client=client)
            await emit("rfp.summarize", {
                "section_id": sec["section_id"], "title": sec["title"], "summary": sec.get("summary", "")})

    return _assemble_index(pages, sections)


def keyword_search(pages: List[str], query: str, *, max_hits: int = 6, window: int = 160) -> Dict[str, Any]:
    q = (query or "").strip().lower()
    if not q:
        return {"query": query, "hits": [], "pages": []}
    terms = [t for t in re.split(r"\W+", q) if len(t) > 2]
    hits: List[Dict[str, Any]] = []
    for pageno, text in enumerate(pages, start=1):
        low = text.lower()
        pos = low.find(q)
        if pos < 0:
            for t in terms:
                pos = low.find(t)
                if pos >= 0:
                    break
        if pos >= 0:
            snippet = text[max(0, pos - window): pos + window].replace("\n", " ").strip()
            hits.append({"page": pageno, "snippet": snippet})
            if len(hits) >= max_hits:
                break
    return {"query": query, "hits": hits, "pages": sorted({h["page"] for h in hits})}
