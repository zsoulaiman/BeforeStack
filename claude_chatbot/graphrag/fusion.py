"""Reciprocal Rank Fusion (WS2.2).

RRF merges several independently-ranked result lists (dense vectors, sparse
BM25, graph traversal) into one ranking without needing comparable scores:

    score(d) = sum_over_lists  1 / (k + rank_list(d))      # rank is 1-based

It is the recommended enterprise default for hybrid retrieval — robust,
parameter-light (only ``k``), and score-scale agnostic. Pure functions, no I/O.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Sequence, Tuple

# Standard RRF constant (Cormack et al. 2009).
DEFAULT_RRF_K = 60


def reciprocal_rank_fusion(
    rankings: Sequence[Sequence[str]],
    k: int = DEFAULT_RRF_K,
) -> List[Tuple[str, float]]:
    """Fuse ranked id-lists (each best-first) into ``[(id, score)]`` desc."""
    scores: Dict[str, float] = {}
    for ranking in rankings:
        for rank, doc_id in enumerate(ranking, start=1):
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda kv: kv[1], reverse=True)


def _result_id(item: Dict[str, Any]) -> Optional[str]:
    md = item.get("metadata") or {}
    return md.get("chunk_id") or md.get("source") or item.get("id")


def fuse_results(
    result_lists: Sequence[List[Dict[str, Any]]],
    *,
    top_k: int = 8,
    k: int = DEFAULT_RRF_K,
) -> List[Dict[str, Any]]:
    """Fuse lists of retriever result-dicts (each best-first) by chunk id.

    Deduplicates across lists, assigns the RRF score, and returns the top_k
    result dicts (same shape as the inputs, with ``score`` replaced by the RRF
    score). Order of ``result_lists`` does not matter.
    """
    representative: Dict[str, Dict[str, Any]] = {}
    rankings: List[List[str]] = []
    for results in result_lists:
        ranking: List[str] = []
        for item in results:
            doc_id = _result_id(item)
            if doc_id is None:
                continue
            ranking.append(doc_id)
            representative.setdefault(doc_id, item)
        rankings.append(ranking)

    fused = reciprocal_rank_fusion(rankings, k=k)
    out: List[Dict[str, Any]] = []
    for doc_id, score in fused[:top_k]:
        item = dict(representative[doc_id])
        item["score"] = score
        out.append(item)
    return out
