"""Re-ranking stage (WS2.4) — the final precision filter.

Vector/BM25 ranking is similarity-based, not relevance-based; a cross-encoder
re-ranker is what fixes "top-k noise". Per Anthropic's Contextual Retrieval
results, adding reranking is the single biggest retrieval-failure reduction
(~67% combined). The pattern: retrieve a WIDE candidate set (30–50), rerank,
pass the top 5–8 to the model.

Backend: **ZeroEntropy** (`zerank-*` cross-encoders) via the documented
``/models/rerank`` endpoint. Gated by ``RETRIEVAL_RERANK`` + ``ZEROENTROPY_API_KEY``;
when unavailable the pipeline degrades to the pre-rerank order (no crash).
"""

from __future__ import annotations

import logging
import os
from typing import Any, Dict, List, Optional, Protocol

import requests

logger = logging.getLogger("graphrag.reranker")

_DEFAULT_BASE = "https://api.zeroentropy.dev/v1"
_DEFAULT_MODEL = "zerank-2"
_DEFAULT_TIMEOUT_S = 15


def rerank_enabled() -> bool:
    return (os.getenv("RETRIEVAL_RERANK") or "").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


class Reranker(Protocol):
    def rerank(
        self, query: str, results: List[Dict[str, Any]], top_k: int = 8
    ) -> List[Dict[str, Any]]: ...


class IdentityReranker:
    """No-op reranker — keeps input order, trims to top_k."""

    def rerank(
        self, query: str, results: List[Dict[str, Any]], top_k: int = 8
    ) -> List[Dict[str, Any]]:
        return list(results)[:top_k]


class ZeroEntropyReranker:
    """Cross-encoder reranker backed by the ZeroEntropy ``/models/rerank`` API."""

    def __init__(
        self,
        api_key: str,
        *,
        model: str = _DEFAULT_MODEL,
        base_url: Optional[str] = None,
        timeout_s: int = _DEFAULT_TIMEOUT_S,
    ):
        self._api_key = api_key
        self._model = model
        self._url = (
            base_url or os.getenv("ZEROENTROPY_API_BASE") or _DEFAULT_BASE
        ).rstrip("/") + "/models/rerank"
        self._timeout = timeout_s

    def rerank(
        self, query: str, results: List[Dict[str, Any]], top_k: int = 8
    ) -> List[Dict[str, Any]]:
        if not results:
            return []
        documents = [str(r.get("text", "")) for r in results]
        try:
            resp = requests.post(
                self._url,
                headers={
                    "Authorization": f"Bearer {self._api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": self._model,
                    "query": query,
                    "documents": documents,
                    "top_n": top_k,
                },
                timeout=self._timeout,
            )
            resp.raise_for_status()
            data = resp.json()
        except Exception as exc:  # noqa: BLE001 - reranking must never break retrieval
            logger.warning(
                "rerank failed (%s); falling back to pre-rerank order",
                type(exc).__name__,
            )
            return list(results)[:top_k]

        out: List[Dict[str, Any]] = []
        for item in data.get("results", []):
            idx = item.get("index")
            if not isinstance(idx, int) or idx < 0 or idx >= len(results):
                continue
            reranked = dict(results[idx])
            reranked["score"] = float(
                item.get("relevance_score", reranked.get("score", 0.0))
            )
            out.append(reranked)
        return (out or list(results))[:top_k]


def get_reranker_from_env() -> Optional[Reranker]:
    """Return a reranker if RETRIEVAL_RERANK is on and a key is present, else None."""
    if not rerank_enabled():
        return None
    key = os.getenv("ZEROENTROPY_API_KEY")
    if not key:
        logger.warning(
            "RETRIEVAL_RERANK is on but ZEROENTROPY_API_KEY is unset; skipping rerank"
        )
        return None
    return ZeroEntropyReranker(
        key, model=os.getenv("ZEROENTROPY_RERANK_MODEL") or _DEFAULT_MODEL
    )


def rerank_results(
    query: str,
    results: List[Dict[str, Any]],
    *,
    top_k: int = 8,
    reranker: Optional[Reranker] = None,
) -> List[Dict[str, Any]]:
    """Rerank ``results`` if a reranker is available, else return ``results[:top_k]``."""
    rr = reranker or get_reranker_from_env()
    if rr is None:
        return list(results)[:top_k]
    return rr.rerank(query, results, top_k=top_k)
