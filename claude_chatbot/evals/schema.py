"""Typed records shared across eval suites."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List


@dataclass
class RoutingCase:
    """One golden routing expectation."""

    id: str
    query: str
    expected: List[str]
    mode: str = "subset"  # "subset" (expected ⊆ predicted) | "exact"
    note: str = ""


@dataclass
class RetrievalCase:
    """One golden retrieval expectation (relevant chunk/source ids)."""

    id: str
    query: str
    relevant: List[str]
    k: int = 8
    note: str = ""


@dataclass
class JudgeCase:
    """One golden answer-quality case: a recorded answer scored against a rubric.

    Scoring *recorded* answers (rather than freshly generated ones) keeps the
    suite reproducible — the only variability is the judge model itself.
    """

    id: str
    question: str
    answer: str
    rubric: str
    note: str = ""


@dataclass
class TerraformCase:
    """One golden IaC-generation case (Epic G / I1).

    A World Model fragment (``services`` + ``connections``) plus the Terraform
    resource *types* the generated ``.tf`` must contain.  Scored deterministically
    offline by the real G1 generator + G2 validator — no CLI, no network.
    """

    id: str
    services: List[Dict[str, Any]]
    connections: List[Dict[str, Any]] = field(default_factory=list)
    expected_resources: List[str] = field(default_factory=list)
    provider: str = "gcp"
    note: str = ""


@dataclass
class CaseResult:
    id: str
    query: str
    expected: Any
    predicted: Any
    passed: bool
    detail: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "query": self.query,
            "expected": self.expected,
            "predicted": self.predicted,
            "passed": self.passed,
            "detail": self.detail,
        }


@dataclass
class SuiteResult:
    """Outcome of one eval suite — metrics + per-case breakdown."""

    name: str
    metrics: Dict[str, float] = field(default_factory=dict)
    cases: List[CaseResult] = field(default_factory=list)
    skipped: bool = False
    skip_reason: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "skipped": self.skipped,
            "skip_reason": self.skip_reason,
            "metrics": self.metrics,
            "cases": [c.to_dict() for c in self.cases],
        }


@dataclass
class ScoreCard:
    """Aggregate of every suite run in one eval invocation."""

    suites: List[SuiteResult] = field(default_factory=list)

    def flat_metrics(self) -> Dict[str, float]:
        """Flatten to ``{"<suite>.<metric>": value}`` for baseline diffing."""
        out: Dict[str, float] = {}
        for s in self.suites:
            if s.skipped:
                continue
            for k, v in s.metrics.items():
                out[f"{s.name}.{k}"] = round(float(v), 6)
        return out

    def to_dict(self) -> Dict[str, Any]:
        return {
            "metrics": self.flat_metrics(),
            "suites": [s.to_dict() for s in self.suites],
        }


# ---------------------------------------------------------------------------
# Dataset loaders (JSONL)
# ---------------------------------------------------------------------------

_DATASETS = Path(__file__).resolve().parent / "datasets"


def _load_jsonl(path: Path) -> List[Dict[str, Any]]:
    if not path.exists():
        return []
    rows: List[Dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        rows.append(json.loads(line))
    return rows


def load_routing_cases(path: Path | None = None) -> List[RoutingCase]:
    rows = _load_jsonl(path or _DATASETS / "routing.jsonl")
    return [
        RoutingCase(
            id=str(r["id"]),
            query=str(r["query"]),
            expected=list(r.get("expected", [])),
            mode=str(r.get("mode", "subset")),
            note=str(r.get("note", "")),
        )
        for r in rows
    ]


def load_retrieval_cases(path: Path | None = None) -> List[RetrievalCase]:
    rows = _load_jsonl(path or _DATASETS / "retrieval.jsonl")
    return [
        RetrievalCase(
            id=str(r["id"]),
            query=str(r["query"]),
            relevant=list(r.get("relevant", [])),
            k=int(r.get("k", 8)),
            note=str(r.get("note", "")),
        )
        for r in rows
    ]


def load_judge_cases(path: Path | None = None) -> List[JudgeCase]:
    rows = _load_jsonl(path or _DATASETS / "judge.jsonl")
    return [
        JudgeCase(
            id=str(r["id"]),
            question=str(r["question"]),
            answer=str(r["answer"]),
            rubric=str(r["rubric"]),
            note=str(r.get("note", "")),
        )
        for r in rows
    ]


def load_terraform_cases(path: Path | None = None) -> List[TerraformCase]:
    rows = _load_jsonl(path or _DATASETS / "terraform.jsonl")
    return [
        TerraformCase(
            id=str(r["id"]),
            services=list(r.get("services", [])),
            connections=list(r.get("connections", [])),
            expected_resources=list(r.get("expected_resources", [])),
            provider=str(r.get("provider", "gcp")),
            note=str(r.get("note", "")),
        )
        for r in rows
    ]
