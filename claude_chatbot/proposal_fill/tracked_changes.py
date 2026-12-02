"""Write replacements into a .docx as Word tracked changes (revisions).

``python-docx`` parses runs but has no revisions API, so we build the ``w:ins`` / ``w:del``
elements on the underlying lxml tree.

The replacement text may carry **WordprocessingML run markup** so the agent can format the
field (bold/italic/underline, line breaks) — see ``_runs_from_markup``. We never graft the
agent's parsed XML into the document; every run is rebuilt from a whitelist, so malformed or
unexpected input degrades to plain text rather than corrupting the file. Each inserted run
inherits the placeholder run's ``rPr`` (font/size/colour) with ``<w:highlight>`` stripped, so
an accepted change matches the template formatting and loses the yellow marker.
"""

from __future__ import annotations

from copy import deepcopy
from typing import List

from lxml import etree

from docx.oxml import OxmlElement
from docx.oxml.ns import qn

_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
# xml:space lives in the reserved XML namespace; qn() doesn't map the "xml" prefix.
_XML_SPACE = "{http://www.w3.org/XML/1998/namespace}space"
# Run-property toggles the agent may set inside <w:rPr>; anything else there is ignored.
_RUN_TOGGLES = ("b", "i", "u", "strike", "caps", "smallCaps")


def _clone_rpr_without_highlight(rpr):
    if rpr is None:
        return None
    clone = deepcopy(rpr)
    for hl in clone.findall(qn("w:highlight")):
        clone.remove(hl)
    return clone


def _build_rpr(base_rpr, toggles):
    """Run properties for an inserted run: the template's rPr (font/size/colour, minus the
    yellow highlight) plus the agent-requested toggles (bold/italic/underline/…)."""
    rpr = deepcopy(base_rpr) if base_rpr is not None else OxmlElement("w:rPr")
    for tag in toggles:
        if rpr.find(qn(f"w:{tag}")) is None:
            el = OxmlElement(f"w:{tag}")
            if tag == "u":
                el.set(qn("w:val"), "single")
            rpr.append(el)
    return rpr


def _text_run(text: str, base_rpr, toggles=()):
    """A <w:r> with the given toggles; newlines become Word line breaks (<w:br/>) since a
    raw "\\n" inside <w:t> does not break a line."""
    r = OxmlElement("w:r")
    rpr = _build_rpr(base_rpr, toggles)
    if len(rpr):
        r.append(rpr)
    for i, segment in enumerate((text or "").split("\n")):
        if i:
            r.append(OxmlElement("w:br"))
        t = OxmlElement("w:t")
        t.set(_XML_SPACE, "preserve")
        t.text = segment
        r.append(t)
    return r


def _break_run(base_rpr):
    r = OxmlElement("w:r")
    rpr = _build_rpr(base_rpr, ())
    if len(rpr):
        r.append(rpr)
    r.append(OxmlElement("w:br"))
    return r


def _toggles_of(w_r) -> tuple:
    rpr = w_r.find(qn("w:rPr"))
    if rpr is None:
        return ()
    return tuple(etree.QName(c).localname for c in rpr
                 if etree.QName(c).localname in _RUN_TOGGLES)


def _run_text(w_r) -> str:
    """Text of a parsed <w:r>, with <w:br/> -> '\\n' and <w:tab/> -> '\\t', document order."""
    out = []
    for node in w_r.iter():
        local = etree.QName(node).localname
        if local == "t":
            out.append(node.text or "")
        elif local == "br":
            out.append("\n")
        elif local == "tab":
            out.append("\t")
    return "".join(out)


def _runs_from_markup(markup: str, base_rpr) -> List:
    """Parse the agent's whitelisted WordprocessingML run markup into freshly-built <w:r>
    elements. Plain text (no ``<w:`` tags) and any parse failure fall back to a single
    line-break-aware run, so the document is never corrupted by unexpected input."""
    markup = markup or ""
    if "<w:" not in markup:
        return [_text_run(markup, base_rpr)]
    try:
        root = etree.fromstring(f'<root xmlns:w="{_W}">{markup}</root>')
    except Exception:
        return [_text_run(markup, base_rpr)]   # malformed markup -> insert verbatim, don't crash

    runs: List = []

    def add_text(s):
        if s:
            runs.append(_text_run(s, base_rpr))

    add_text(root.text)
    for child in root:
        local = etree.QName(child).localname
        if local == "r":
            runs.append(_text_run(_run_text(child), base_rpr, _toggles_of(child)))
        elif local == "br":
            runs.append(_break_run(base_rpr))
        elif local == "t":
            add_text(child.text)
        elif local == "tab":
            tr = OxmlElement("w:r")
            tr.append(OxmlElement("w:tab"))
            runs.append(tr)
        else:                                   # unknown element -> keep its visible text
            add_text("".join(child.itertext()))
        add_text(child.tail)

    return runs or [_text_run("", base_rpr)]


def apply_tracked_replacement(paragraph_p, run_elems: List, new_text: str, *, author: str, when: str, rev_id: int) -> int:
    """Replace ``run_elems`` (the placeholder's <w:r> elements) with ``new_text`` as tracked
    changes. ``new_text`` may contain whitelisted WordprocessingML run markup (bold/italic/
    underline/breaks); see :func:`_runs_from_markup`. Returns the next free revision id.
    """
    if not run_elems:
        return rev_id

    first_r = run_elems[0]
    template_rpr = first_r.find(qn("w:rPr"))
    clean_rpr = _clone_rpr_without_highlight(template_rpr)

    # --- <w:ins> carrying the replacement run(s) ---
    ins = OxmlElement("w:ins")
    ins.set(qn("w:id"), str(rev_id))
    ins.set(qn("w:author"), author)
    ins.set(qn("w:date"), when)
    rev_id += 1

    for r in _runs_from_markup(new_text, clean_rpr):
        ins.append(r)
    first_r.addprevious(ins)

    # --- <w:del> wrapping the original placeholder runs (w:t -> w:delText) ---
    delete = OxmlElement("w:del")
    delete.set(qn("w:id"), str(rev_id))
    delete.set(qn("w:author"), author)
    delete.set(qn("w:date"), when)
    rev_id += 1

    for r in run_elems:
        parent = r.getparent()
        if parent is not None:
            parent.remove(r)
        for wt in r.findall(qn("w:t")):
            wt.tag = qn("w:delText")
        delete.append(r)
    ins.addnext(delete)

    return rev_id
