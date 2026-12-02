"""Suite runners — turn golden cases into :class:`SuiteResult` scorecards."""

from __future__ import annotations

import logging
import os
from typing import Any, List

from . import metrics
from .schema import (
    CaseResult,
    JudgeCase,
    RetrievalCase,
    RoutingCase,
    SuiteResult,
    TerraformCase,
)

logger = logging.getLogger("evals.runners")


# ---------------------------------------------------------------------------
# Routing — does the coordinator pick the right specialist(s)?
# ---------------------------------------------------------------------------


async def run_routing_suite(cases: List[RoutingCase]) -> SuiteResult:
    """Score routing accuracy.

    Deterministic by default: uses the heuristic keyword router so the
    baseline is free and reproducible in CI.  Set ``EVAL_ROUTING_USE_LLM=1``
    (with an API key present) to exercise the production LLM router instead.
    """
    if not cases:
        return SuiteResult(
            name="routing", skipped=True, skip_reason="no routing golden cases"
        )

    from agents.coordinator import Coordinator

    coordinator = Coordinator()
    catalog = coordinator.registry.catalog()
    use_llm = os.getenv("EVAL_ROUTING_USE_LLM") == "1" and bool(
        os.getenv("ANTHROPIC_API_KEY")
    )

    results: List[CaseResult] = []
    set_pairs: List[dict] = []
    for case in cases:
        if use_llm:
            decision = await coordinator._route(case.query, history=[])
        else:
            decision = coordinator._heuristic_route(case.query, catalog)
        predicted = list(decision.specialists)
        passed = metrics.routing_passed(case.expected, predicted, case.mode)
        set_pairs.append(metrics.set_scores(case.expected, predicted))
        results.append(
            CaseResult(
                id=case.id,
                query=case.query,
                expected=case.expected,
                predicted=predicted,
                passed=passed,
                detail=f"mode={case.mode} confidence={decision.confidence:.2f}",
            )
        )

    micro = metrics.aggregate_micro(set_pairs)
    return SuiteResult(
        name="routing",
        metrics={
            "accuracy": metrics.mean(1.0 if r.passed else 0.0 for r in results),
            "precision": micro["precision"],
            "recall": micro["recall"],
            "f1": micro["f1"],
            "n": float(len(results)),
            "router": 1.0 if use_llm else 0.0,  # 1=LLM, 0=heuristic
        },
        cases=results,
    )


# ---------------------------------------------------------------------------
# Skill discovery — does the skill registry pick the right skill(s)?
# (WS1.2 — replaces the coordinator routing call; deterministic trigger match.)
# ---------------------------------------------------------------------------


def run_skill_discovery_suite(cases: List[RoutingCase]) -> SuiteResult:
    """Score the SKILL.md registry's discovery against the golden routing set."""
    if not cases:
        return SuiteResult(
            name="skill_discovery", skipped=True, skip_reason="no routing golden cases"
        )
    try:
        from skills.loader import SkillRegistry

        registry = SkillRegistry()
    except Exception as exc:  # noqa: BLE001
        return SuiteResult(
            name="skill_discovery",
            skipped=True,
            skip_reason=f"skill registry unavailable: {exc}",
        )

    results: List[CaseResult] = []
    set_pairs: List[dict] = []
    for case in cases:
        predicted = registry.discover(case.query)
        passed = metrics.routing_passed(case.expected, predicted, case.mode)
        set_pairs.append(metrics.set_scores(case.expected, predicted))
        results.append(
            CaseResult(
                case.id,
                case.query,
                case.expected,
                predicted,
                passed,
                detail="skill discovery",
            )
        )
    micro = metrics.aggregate_micro(set_pairs)
    return SuiteResult(
        name="skill_discovery",
        metrics={
            "accuracy": metrics.mean(1.0 if r.passed else 0.0 for r in results),
            "precision": micro["precision"],
            "recall": micro["recall"],
            "f1": micro["f1"],
            "n": float(len(results)),
        },
        cases=results,
    )


# ---------------------------------------------------------------------------
# Retrieval — recall@k / failure-rate over a golden query set.
# ---------------------------------------------------------------------------


def _chunk_id(chunk: Any) -> str:
    """Best-effort stable id across possible retriever return shapes.

    The dense/hybrid retrievers nest the id under ``metadata.chunk_id`` (and
    ``metadata.source``), so inspect that too — otherwise recall@k can never
    match a relevant id against a live or fixture retriever result.
    """
    for attr in ("id", "chunk_id", "source", "source_id", "uri"):
        v = getattr(chunk, attr, None)
        if v:
            return str(v)
    if isinstance(chunk, dict):
        for key in ("id", "chunk_id", "source", "source_id", "uri"):
            if chunk.get(key):
                return str(chunk[key])
        md = chunk.get("metadata") or {}
        for key in ("chunk_id", "source", "id", "uri"):
            if md.get(key):
                return str(md[key])
    return str(chunk)[:120]


def _load_retrieval_corpus() -> List[dict]:
    """Load the bundled offline fixture corpus (id + text) for BM25 scoring."""
    import json
    from pathlib import Path

    path = Path(__file__).resolve().parent / "datasets" / "retrieval_corpus.jsonl"
    docs: List[dict] = []
    if not path.exists():
        return docs
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        try:
            docs.append(json.loads(line))
        except Exception:  # noqa: BLE001
            continue
    return docs


class _FixtureBM25Retriever:
    """Deterministic, offline retriever over the bundled fixture corpus (C6).

    Exercises the real C1 BM25 primitive so recall@k is reported in CI without
    a live Qdrant/Jina stack.
    """

    def __init__(self, docs: List[dict]):
        from graphrag.bm25_index import BM25Index

        self._idx = BM25Index(docs)

    def retrieve(self, query: str, top_k: int = 8):
        return self._idx.search(query, top_k=top_k)


def _resolve_retrieval_retriever():
    """Live retriever when ``EVAL_RETRIEVAL_LIVE=1`` and configured, else the
    offline BM25 fixture so the gate always reports a deterministic recall@k."""
    if os.getenv("EVAL_RETRIEVAL_LIVE") == "1":
        try:
            from graphrag.retrieval import get_vector_retriever_from_env

            live = get_vector_retriever_from_env()
            if live is not None:
                return live, "live"
        except Exception as exc:  # noqa: BLE001
            logger.warning("retrieval eval: live retriever unavailable (%s)", exc)
    docs = _load_retrieval_corpus()
    if not docs:
        return None, "none"
    return _FixtureBM25Retriever(docs), "fixture"


def run_retrieval_suite(cases: List[RetrievalCase]) -> SuiteResult:
    """Score retrieval recall@k.  Skipped when no cases or no live retriever."""
    if not cases:
        return SuiteResult(
            name="retrieval", skipped=True, skip_reason="no retrieval golden cases"
        )

    retriever, mode = _resolve_retrieval_retriever()
    if retriever is None:
        return SuiteResult(
            name="retrieval",
            skipped=True,
            skip_reason="no retrieval corpus/retriever available",
        )
    logger.info("retrieval eval: scoring against the %s retriever", mode)

    results: List[CaseResult] = []
    recalls: List[float] = []
    failures = 0
    for case in cases:
        try:
            chunks = retriever.retrieve(case.query, top_k=case.k)
            ranked = [_chunk_id(c) for c in chunks]
        except Exception as exc:  # noqa: BLE001
            failures += 1
            results.append(
                CaseResult(
                    case.id,
                    case.query,
                    case.relevant,
                    [],
                    False,
                    detail=f"retrieve error: {exc}",
                )
            )
            continue
        recall = metrics.recall_at_k(case.relevant, ranked, case.k)
        recalls.append(recall)
        passed = recall >= 1.0
        if not passed:
            failures += 1
        results.append(
            CaseResult(
                case.id,
                case.query,
                case.relevant,
                ranked[: case.k],
                passed,
                detail=f"recall@{case.k}={recall:.2f}",
            )
        )

    n = len(cases)
    return SuiteResult(
        name="retrieval",
        metrics={
            "recall_at_k": metrics.mean(recalls),
            "failure_rate": (failures / n) if n else 0.0,
            "n": float(n),
        },
        cases=results,
    )


# ---------------------------------------------------------------------------
# Judge — LLM-as-judge answer quality over recorded answers.
# ---------------------------------------------------------------------------


def run_judge_suite(cases: List[JudgeCase]) -> SuiteResult:
    """Score recorded answers against per-case rubrics via the LLM judge.

    Opt-in and offline-safe by design, mirroring ``EVAL_ROUTING_USE_LLM`` so the
    default CI run stays free and deterministic:

    * no golden cases              -> skipped;
    * ``EVAL_RUN_JUDGE`` != ``1``  -> skipped (judge is opt-in);
    * no ``ANTHROPIC_API_KEY``     -> skipped (judge unavailable).

    When armed, each *recorded* answer is scored 0..1 against its rubric.  A case
    passes at/above ``EVAL_JUDGE_PASS_THRESHOLD`` (default ``0.7``).  ``quality``
    and ``pass_rate`` are higher-is-better; ``failure_rate`` (judge transport
    errors) is lower-is-better — all three gate once a baseline is recorded.
    """
    from .judge import judge_answer, judge_available

    if not cases:
        return SuiteResult(
            name="judge", skipped=True, skip_reason="no judge golden cases"
        )
    if os.getenv("EVAL_RUN_JUDGE") != "1":
        return SuiteResult(
            name="judge",
            skipped=True,
            skip_reason=(
                "judge is opt-in — set EVAL_RUN_JUDGE=1 (with ANTHROPIC_API_KEY) "
                "to score recorded answers"
            ),
        )
    if not judge_available():
        return SuiteResult(
            name="judge",
            skipped=True,
            skip_reason="no ANTHROPIC_API_KEY — answer-quality scoring unavailable",
        )

    try:
        threshold = float(os.getenv("EVAL_JUDGE_PASS_THRESHOLD", "0.7"))
    except ValueError:
        threshold = 0.7

    results: List[CaseResult] = []
    scores: List[float] = []
    transport_failures = 0
    for case in cases:
        score = judge_answer(case.question, case.answer, case.rubric)
        if score is None:
            transport_failures += 1
            results.append(
                CaseResult(
                    case.id,
                    case.question,
                    f">={threshold:.2f}",
                    "judge-error",
                    False,
                    detail="judge returned no score",
                )
            )
            continue
        scores.append(score)
        results.append(
            CaseResult(
                case.id,
                case.question,
                f">={threshold:.2f}",
                round(score, 3),
                score >= threshold,
                detail=f"score={score:.3f} threshold={threshold:.2f}",
            )
        )

    n = len(cases)
    return SuiteResult(
        name="judge",
        metrics={
            "quality": metrics.mean(scores),
            "pass_rate": metrics.mean(1.0 if r.passed else 0.0 for r in results),
            "failure_rate": (transport_failures / n) if n else 0.0,
            "n": float(n),
        },
        cases=results,
    )


# ---------------------------------------------------------------------------
# Terraform — does the World Model render to valid IaC with the right resources?
# (Epic G / I1 — deterministic + offline: real G1 generator + G2 validator.)
# ---------------------------------------------------------------------------


def run_terraform_suite(cases: List[TerraformCase]) -> SuiteResult:
    """Score IaC generation: valid HCL + expected resource-type coverage.

    Fully deterministic and offline — it runs the real ``generate_terraform``
    (G1) and ``validate_hcl`` (G2) over each World Model fixture, so the gate
    reports IaC quality in CI without a terraform CLI or cloud creds.  A case
    passes when the generated ``.tf`` is structurally valid *and* contains every
    expected resource type.  ``valid_rate``/``resource_coverage``/``pass_rate``
    are higher-is-better; ``failure_rate`` (invalid HCL) is lower-is-better — all
    four gate once a baseline is recorded.
    """
    if not cases:
        return SuiteResult(
            name="terraform", skipped=True, skip_reason="no terraform golden cases"
        )
    try:
        from services.terraform import generate_terraform, validate_hcl
    except Exception as exc:  # noqa: BLE001
        return SuiteResult(
            name="terraform",
            skipped=True,
            skip_reason=f"terraform service unavailable: {exc}",
        )

    results: List[CaseResult] = []
    valids: List[float] = []
    coverages: List[float] = []
    failures = 0
    for case in cases:
        try:
            out = generate_terraform(
                case.services, case.connections, provider=case.provider
            )
            report = validate_hcl(out["files"])
            valid = bool(report.get("ok"))
            produced = {
                str(r.get("address", "")).split(".", 1)[0]
                for r in out.get("resources", [])
            }
        except Exception as exc:  # noqa: BLE001
            failures += 1
            valids.append(0.0)
            coverages.append(0.0)
            results.append(
                CaseResult(
                    case.id,
                    case.id,
                    case.expected_resources,
                    [],
                    False,
                    detail=f"generate/validate error: {exc}",
                )
            )
            continue

        expected = set(case.expected_resources)
        coverage = (len(expected & produced) / len(expected)) if expected else 1.0
        passed = valid and coverage >= 1.0
        if not valid:
            failures += 1
        valids.append(1.0 if valid else 0.0)
        coverages.append(coverage)
        detail = f"valid={valid} coverage={coverage:.2f}"
        if not valid:
            detail += f" errors={(report.get('errors') or [])[:2]}"
        elif expected - produced:
            detail += f" missing={sorted(expected - produced)}"
        results.append(
            CaseResult(
                case.id,
                case.id,
                sorted(expected),
                sorted(produced),
                passed,
                detail=detail,
            )
        )

    n = len(cases)
    return SuiteResult(
        name="terraform",
        metrics={
            "valid_rate": metrics.mean(valids),
            "resource_coverage": metrics.mean(coverages),
            "pass_rate": metrics.mean(1.0 if r.passed else 0.0 for r in results),
            "failure_rate": (failures / n) if n else 0.0,
            "n": float(n),
        },
        cases=results,
    )
