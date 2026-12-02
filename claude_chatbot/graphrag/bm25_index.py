"""In-memory Okapi BM25 sparse index (WS2.2).

Dense vector similarity alone misses *exact* matches — service names, SKUs,
error codes, IAM role strings — which are exactly the tokens that matter in
cloud/architecture Q&A. BM25 is the lexical complement; fused with the dense
retriever via RRF it forms the hybrid retriever.

This is a self-contained, dependency-free implementation suitable for the
current small corpus (the Neo4j dataset is intentionally tiny). For a large
corpus, back it with Postgres full-text search or an external index behind the
same ``search()`` interface.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from typing import Any, Dict, List, Sequence

_TOKEN_RE = re.compile(r"[a-z0-9._-]+")


def tokenize(text: str) -> List[str]:
    """Lowercase tokeniser that keeps dotted/hyphenated identifiers intact
    (e.g. ``gcp.billing``, ``sku-4096``, ``roles/owner``)."""
    return _TOKEN_RE.findall((text or "").lower())


class BM25Index:
    """Okapi BM25 over an in-memory document set.

    Each document is a dict with at least ``id`` and ``text`` (optionally
    ``source`` / ``page`` or a nested ``metadata`` dict). ``search`` returns the
    same result-dict shape as ``Neo4jVectorRetriever.retrieve`` so the two can
    be fused directly.
    """

    def __init__(
        self, documents: Sequence[Dict[str, Any]], *, k1: float = 1.5, b: float = 0.75
    ):
        self._docs: List[Dict[str, Any]] = list(documents or [])
        self._k1 = k1
        self._b = b
        self._tokens: List[List[str]] = [
            tokenize(d.get("text", "")) for d in self._docs
        ]
        self._doc_len: List[int] = [len(t) for t in self._tokens]
        self._tf: List[Counter] = [Counter(t) for t in self._tokens]
        self._n = len(self._docs)
        self._avgdl = (sum(self._doc_len) / self._n) if self._n else 0.0

        df: Counter = Counter()
        for toks in self._tokens:
            for term in set(toks):
                df[term] += 1
        # BM25 idf with +1 smoothing so it never goes negative.
        self._idf: Dict[str, float] = {
            term: math.log(1 + (self._n - freq + 0.5) / (freq + 0.5))
            for term, freq in df.items()
        }

    def __len__(self) -> int:
        return self._n

    def _score_doc(self, i: int, query_terms: Sequence[str]) -> float:
        if self._avgdl == 0:
            return 0.0
        tf = self._tf[i]
        dl = self._doc_len[i]
        score = 0.0
        for term in query_terms:
            freq = tf.get(term, 0)
            if not freq:
                continue
            idf = self._idf.get(term, 0.0)
            denom = freq + self._k1 * (1 - self._b + self._b * dl / self._avgdl)
            score += idf * (freq * (self._k1 + 1)) / denom
        return score

    def search(self, query: str, top_k: int = 8) -> List[Dict[str, Any]]:
        query_terms = tokenize(query)
        if not query_terms:
            return []
        scored = []
        for i in range(self._n):
            s = self._score_doc(i, query_terms)
            if s > 0:
                scored.append((i, s))
        scored.sort(key=lambda pair: pair[1], reverse=True)

        out: List[Dict[str, Any]] = []
        for i, score in scored[:top_k]:
            d = self._docs[i]
            md = d.get("metadata") or {}
            out.append(
                {
                    "text": d.get("text", ""),
                    "score": float(score),
                    "metadata": {
                        "source": d.get("source") or md.get("source"),
                        "chunk_id": d.get("id") or md.get("chunk_id"),
                        "page": d.get("page") or md.get("page"),
                        "namespace": d.get("namespace") or md.get("namespace"),
                    },
                }
            )
        return out
