"""Gated, reversible retirement sequence (Epic I2).

Codifies ``TARGET_ARCHITECTURE.md`` §12 — the order in which the legacy brain
(``CloudArchitectureAgent`` + the keyword coordinator + the standalone Cognitive
Core) is retired in favour of the unified runtime.  Each step is guarded by one
or more feature flags (all **default OFF**) so the migration is:

  * **gated** — a flag is flipped on only after the eval gate (``evals.run_eval
    --check``) holds parity on a running stack;
  * **reversible** — flip the flag(s) OFF to instantly restore the legacy path.

This module is the single source of truth for the sequence.  ``scripts/retire.sh``
drives it and ``tests/test_retirement.py`` verifies the invariants.  It performs
**no** migration itself — it only reads flag state and renders the plan, so it is
safe to run anywhere (including offline / CI).
"""

from __future__ import annotations

import argparse
import json
import os
from dataclasses import dataclass
from typing import Dict, List, Optional

_TRUTHY = {"1", "true", "yes", "on"}


def flag_enabled(name: str) -> bool:
    """Same truthy semantics the runtime helpers use (default OFF)."""
    return (os.getenv(name) or "").strip().lower() in _TRUTHY


@dataclass(frozen=True)
class RetirementStep:
    order: int
    key: str
    title: str
    #: Feature flags that must be ON for this step (empty = a code change).
    flags: List[str]
    description: str
    rollback: str
    #: True when the step was completed by a code change (not a runtime flag).
    done: bool = False


# The ordered sequence (TARGET_ARCHITECTURE §12).  Steps 1–4 are flag-gated and
# reversible; step 5 is a code removal completed in D5.
RETIREMENT_STEPS: List[RetirementStep] = [
    RetirementStep(
        order=1,
        key="route_through_runtime",
        title="Route endpoints through DianaRuntime",
        flags=["DIANA_UNIFIED_RUNTIME"],
        description=(
            "Serve chat/design endpoints via the unified runtime's native "
            "Messages-API loop (legacy response shapes preserved)."
        ),
        rollback="Unset DIANA_UNIFIED_RUNTIME → endpoints fall back to "
        "CloudArchitectureAgent.process_message.",
    ),
    RetirementStep(
        order=2,
        key="load_skill_discovery",
        title="Replace the router with load_skill discovery",
        flags=["DIANA_SKILLS_PROGRESSIVE", "DIANA_SUBAGENTS"],
        description=(
            "Progressive load_skill disclosure over the 4-mode task tree plus "
            "bounded subagents replace the keyword coordinator router."
        ),
        rollback="Unset DIANA_SKILLS_PROGRESSIVE (and DIANA_SUBAGENTS) → the "
        "base single-shot loop serves with the legacy routing.",
    ),
    RetirementStep(
        order=3,
        key="dissolve_sa_bridge",
        title="Dissolve the solutions_architect → CloudArchitectureAgent bridge",
        flags=["DIANA_UNIFIED_RUNTIME", "DIANA_SKILLS_PROGRESSIVE"],
        description=(
            "The design loop becomes runtime-native (reusing the agent's "
            "building blocks by composition), so the legacy bridge is no longer "
            "on the call path."
        ),
        rollback="Unset the unified-runtime / progressive flags → the legacy "
        "design bridge serves again.",
    ),
    RetirementStep(
        order=4,
        key="tools_as_pull",
        title="Unify the tool registry; World Model / prediction / retrieval → tools",
        flags=[
            "DIANA_COGNITIVE_TOOLS",
            "RETRIEVAL_AS_TOOL",
            "DIANA_DISCOVERY_TOOLS",
            "DIANA_TERRAFORM_TOOLS",
        ],
        description=(
            "Cognitive capabilities, retrieval, discovery and terraform are "
            "exposed as on-demand pull tools in the unified registry instead of "
            "push / auto-inject."
        ),
        rollback="Unset the tool flags → capabilities revert to auto-inject / "
        "unavailable; the loop still runs.",
    ),
    RetirementStep(
        order=5,
        key="retire_cognitive_core",
        title="Retire the standalone Cognitive Core",
        flags=[],
        description=(
            "The /diana/* router and the diana_core singleton are removed and "
            "DianaCognitiveCore is off every live code path (completed in D5)."
        ),
        rollback="Revert the D5 commit (re-register the /diana/* router and "
        "rebuild diana_core) to restore the standalone core.",
        done=True,
    ),
]


def all_flags() -> List[str]:
    """All distinct flags across the sequence, in first-appearance order."""
    seen: List[str] = []
    for step in RETIREMENT_STEPS:
        for flag in step.flags:
            if flag not in seen:
                seen.append(flag)
    return seen


def flag_states() -> Dict[str, bool]:
    """Current on/off state of every retirement flag."""
    return {flag: flag_enabled(flag) for flag in all_flags()}


def step_ready(step: RetirementStep) -> bool:
    """True when every flag this step needs is currently ON (or it is done)."""
    if step.done:
        return True
    return all(flag_enabled(flag) for flag in step.flags) if step.flags else True


def format_plan() -> str:
    """Render the human-readable runbook with current flag state."""
    lines: List[str] = []
    lines.append("Retirement sequence (TARGET_ARCHITECTURE §12) — flags default OFF")
    lines.append("=" * 68)
    for step in RETIREMENT_STEPS:
        if step.done:
            status = "DONE (code change)"
        elif step.flags and step_ready(step):
            status = "ENABLED"
        else:
            status = "pending"
        lines.append(f"\n[{step.order}] {step.title}  —  {status}")
        lines.append(f"    {step.description}")
        if step.flags:
            flagbits = ", ".join(
                f"{f}={'on' if flag_enabled(f) else 'off'}" for f in step.flags
            )
            lines.append(f"    flags:    {flagbits}")
        else:
            lines.append("    flags:    (none — code change)")
        lines.append(f"    rollback: {step.rollback}")
    lines.append("\nParity gate (run before flipping the next flag):")
    lines.append("    python -m evals.run_eval --check")
    lines.append(
        "\nThis tool never flips a flag for you — each step is a human decision "
        "taken only after the gate is green on a live stack."
    )
    return "\n".join(lines)


def to_dict() -> Dict[str, object]:
    return {
        "flags": flag_states(),
        "steps": [
            {
                "order": s.order,
                "key": s.key,
                "title": s.title,
                "flags": s.flags,
                "done": s.done,
                "ready": step_ready(s),
                "rollback": s.rollback,
            }
            for s in RETIREMENT_STEPS
        ],
    }


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Gated retirement runbook (I2)")
    parser.add_argument("--json", action="store_true", help="emit the plan as JSON")
    args = parser.parse_args(argv)
    if args.json:
        print(json.dumps(to_dict(), indent=2))
    else:
        print(format_plan())
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
