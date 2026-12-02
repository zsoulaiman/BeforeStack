"""Eval gate CLI.

    python -m evals.run_eval                 # run + print scorecard, write latest.json
    python -m evals.run_eval --update-baseline  # record current scores as the baseline
    python -m evals.run_eval --check         # exit 1 if any metric regresses beyond --tolerance

The ``--check`` form is what CI runs (see ``scripts/verify.sh``).  The first
time it runs with no baseline it passes and prints a hint to record one.
"""

from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path
from typing import List, Optional

from . import runners
from .judge import judge_available
from .schema import (
    ScoreCard,
    load_judge_cases,
    load_retrieval_cases,
    load_routing_cases,
    load_terraform_cases,
)

_BASELINE_DIR = Path(__file__).resolve().parent / "baselines"
_BASELINE = _BASELINE_DIR / "baseline.json"
_LATEST = _BASELINE_DIR / "latest.json"

# Metrics where a *higher* value is worse (regression = increase).
_LOWER_IS_BETTER = ("failure_rate",)
# Metrics that are informational only and never gate.
_INFORMATIONAL = (".n", ".router")


def build_scorecard() -> ScoreCard:
    routing_cases = load_routing_cases()
    routing = asyncio.run(runners.run_routing_suite(routing_cases))
    skill_discovery = runners.run_skill_discovery_suite(routing_cases)
    retrieval = runners.run_retrieval_suite(load_retrieval_cases())
    terraform = runners.run_terraform_suite(load_terraform_cases())
    judge = runners.run_judge_suite(load_judge_cases())
    return ScoreCard(suites=[routing, skill_discovery, retrieval, terraform, judge])


def _is_informational(metric_key: str) -> bool:
    return any(metric_key.endswith(suffix) for suffix in _INFORMATIONAL)


def _print_scorecard(card: ScoreCard) -> None:
    print("\n=== Diana eval scorecard ===")
    for suite in card.suites:
        if suite.skipped:
            print(f"  [skip] {suite.name}: {suite.skip_reason}")
            continue
        passed = sum(1 for c in suite.cases if c.passed)
        print(f"  [{suite.name}] {passed}/{len(suite.cases)} cases passed")
        for key, val in suite.metrics.items():
            print(f"      {key:14s} = {val:.4f}")
    if not judge_available():
        print(
            "  [note] LLM-as-judge unavailable (no ANTHROPIC_API_KEY) — "
            "answer-quality scoring skipped."
        )
    print()


def _check_regression(card: ScoreCard, tolerance: float) -> int:
    if not _BASELINE.exists():
        print(
            "No baseline recorded yet — run: python -m evals.run_eval --update-baseline"
        )
        return 0
    baseline = json.loads(_BASELINE.read_text(encoding="utf-8")).get("metrics", {})
    current = card.flat_metrics()
    regressed: List[str] = []
    for key, base_val in baseline.items():
        if _is_informational(key):
            continue
        cur_val = current.get(key)
        if cur_val is None:
            continue
        if any(key.endswith(s) for s in _LOWER_IS_BETTER):
            if cur_val > base_val + tolerance:
                regressed.append(
                    f"  {key}: baseline={base_val:.4f} now={cur_val:.4f} (worse)"
                )
        else:
            if cur_val < base_val - tolerance:
                regressed.append(
                    f"  {key}: baseline={base_val:.4f} now={cur_val:.4f} (worse)"
                )
    if regressed:
        print("EVAL REGRESSION detected (beyond tolerance " f"{tolerance}):")
        print("\n".join(regressed))
        return 1
    print(f"Eval check passed — no regression beyond tolerance {tolerance}.")
    return 0


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Diana answer-quality eval gate")
    parser.add_argument(
        "--update-baseline",
        action="store_true",
        help="record the current scores as the regression baseline",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="exit non-zero if any metric regressed beyond --tolerance",
    )
    parser.add_argument(
        "--tolerance",
        type=float,
        default=0.02,
        help="allowed absolute metric drop before failing --check",
    )
    parser.add_argument(
        "--json", action="store_true", help="print the scorecard as JSON"
    )
    args = parser.parse_args(argv)

    # Load .env for local runs so ANTHROPIC_API_KEY / EVAL_* are picked up
    # (CI passes these as real environment variables instead).
    try:
        from dotenv import load_dotenv

        load_dotenv()
    except Exception:
        pass

    card = build_scorecard()
    _BASELINE_DIR.mkdir(parents=True, exist_ok=True)
    _LATEST.write_text(json.dumps(card.to_dict(), indent=2), encoding="utf-8")

    if args.json:
        print(json.dumps(card.to_dict(), indent=2))
    else:
        _print_scorecard(card)

    if args.update_baseline:
        _BASELINE.write_text(json.dumps(card.to_dict(), indent=2), encoding="utf-8")
        print(f"Baseline recorded -> {_BASELINE}")
        return 0

    if args.check:
        return _check_regression(card, args.tolerance)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
