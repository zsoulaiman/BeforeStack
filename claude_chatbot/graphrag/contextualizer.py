"""Contextual chunk preprocessing (WS2.3).

Independent chunks lose the context that says what they are about (which
document / section / entity). Per Anthropic's Contextual Retrieval results,
prepending a short LLM-generated context blurb to each chunk BEFORE indexing is
the single highest-impact retrieval fix (~35% failure reduction alone, ~49%
combined with contextual BM25). The contextualized text is indexed in BOTH the
dense and BM25 indexes ("contextual embeddings" + "contextual BM25").

Use the FAST model tier and prompt-cache the source document to keep this cheap.
Gated by ``RETRIEVAL_CONTEXTUAL``; when disabled / no API key it returns the raw
chunk unchanged. Idempotent and re-runnable: it strips any prior context block
before regenerating, so re-ingesting never compounds.
"""

from __future__ import annotations

import logging
import os
import re
from typing import Any, Optional

from config.models import model_fast

logger = logging.getLogger("graphrag.contextualizer")

_CONTEXT_OPEN = "<context>"
_CONTEXT_CLOSE = "</context>"
_CONTEXT_BLOCK_RE = re.compile(r"^\s*<context>\n.*?\n</context>\n+", re.DOTALL)

_PROMPT = """<document>
{document}
</document>

Here is a chunk taken from the document above:
<chunk>
{chunk}
</chunk>

Write a short (1-2 sentence) context that situates this chunk within the
document — what it is about and which entity / section / system it belongs to —
so it can be found by search. Answer with ONLY the context, no preamble."""


def contextual_chunking_enabled() -> bool:
    return (os.getenv("RETRIEVAL_CONTEXTUAL") or "").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


def build_context_prompt(
    document_text: str, chunk_text: str, *, max_doc_chars: int = 16000
) -> str:
    return _PROMPT.format(
        document=(document_text or "")[:max_doc_chars], chunk=chunk_text or ""
    )


def strip_context(text: str) -> str:
    """Remove a previously-prepended ``<context>…</context>`` block (idempotency)."""
    return _CONTEXT_BLOCK_RE.sub("", text or "", count=1)


def compose(blurb: str, raw_chunk: str) -> str:
    return f"{_CONTEXT_OPEN}\n{blurb.strip()}\n{_CONTEXT_CLOSE}\n{raw_chunk}"


class Contextualizer:
    """Prepends an LLM-generated context blurb to a chunk before indexing."""

    def __init__(self, client: Any = None, model: Optional[str] = None):
        self._client = client
        self._model = model or model_fast()

    @property
    def client(self) -> Any:
        if self._client is None:
            try:
                from anthropic import Anthropic

                self._client = Anthropic()
            except Exception:  # noqa: BLE001
                self._client = None
        return self._client

    def _generate_blurb(self, document_text: str, raw_chunk: str) -> Optional[str]:
        client = self.client
        if client is None:
            return None
        try:
            resp = client.messages.create(
                model=self._model,
                max_tokens=128,
                messages=[
                    {
                        "role": "user",
                        "content": build_context_prompt(document_text, raw_chunk),
                    }
                ],
            )
            text = resp.content[0].text if resp and resp.content else ""
            return (text or "").strip() or None
        except (
            Exception
        ) as exc:  # noqa: BLE001 - contextualization must never break ingest
            logger.warning("contextualization failed (%s)", type(exc).__name__)
            return None

    def contextualize(self, document_text: str, chunk_text: str) -> str:
        """Return the chunk prefixed with a context block (or the raw chunk).

        Always operates on the *raw* chunk (any prior context block is stripped
        first), so it is idempotent under re-ingest.
        """
        raw = strip_context(chunk_text)
        if not contextual_chunking_enabled():
            return raw
        blurb = self._generate_blurb(document_text, raw)
        if not blurb:
            return raw
        return compose(blurb, raw)
