"""Pure scoring functions (no I/O) — unit-testable in isolation."""

from __future__ import annotations

from typing import Dict, Iterable, List, Sequence


def mean(xs: Iterable[float]) -> float:
    xs = list(xs)
    return sum(xs) / len(xs) if xs else 0.0


def set_scores(expected: Sequence[str], predicted: Sequence[str]) -> Dict[str, float]:
    """Precision / recall / F1 treating both sides as sets."""
    e, p = set(expected), set(predicted)
    if not e and not p:
        return {"precision": 1.0, "recall": 1.0, "f1": 1.0}
    tp = len(e & p)
    precision = tp / len(p) if p else 0.0
    recall = tp / len(e) if e else 0.0
    f1 = (
        (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0
    )
    return {"precision": precision, "recall": recall, "f1": f1}


def routing_passed(
    expected: Sequence[str], predicted: Sequence[str], mode: str
) -> bool:
    """Pass logic mirroring the existing routing tests.

    * ``exact``  — predicted set equals expected set.
    * ``subset`` — expected ⊆ predicted; but an *empty* expected set
      (out-of-scope) requires an empty prediction.
    """
    e, p = set(expected), set(predicted)
    if mode == "exact":
        return e == p
    if not e:  # out-of-scope must yield no specialists
        return not p
    return e.issubset(p)


def recall_at_k(relevant: Sequence[str], ranked: Sequence[str], k: int) -> float:
    """Fraction of relevant ids present in the top-``k`` ranked ids."""
    rel = set(relevant)
    if not rel:
        return 1.0
    topk = set(list(ranked)[: max(0, k)])
    return len(rel & topk) / len(rel)


def aggregate_micro(pairs: List[Dict[str, float]]) -> Dict[str, float]:
    """Average a list of per-case ``set_scores`` dicts."""
    if not pairs:
        return {"precision": 0.0, "recall": 0.0, "f1": 0.0}
    return {
        "precision": mean(d["precision"] for d in pairs),
        "recall": mean(d["recall"] for d in pairs),
        "f1": mean(d["f1"] for d in pairs),
    }
