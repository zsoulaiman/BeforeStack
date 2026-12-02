"""Per-run budget caps (WS3.2).

Cost is tracked but uncapped — a deep fan-out on a frontier model can run away.
This adds hard per-run token and dollar ceilings: the runtime loop calls
``tracker.add(...)`` after each LLM call and checks ``exceeded()`` before the
next, aborting *gracefully* with a partial, honest answer instead of an
unbounded bill. The final snapshot feeds the ``run.complete`` SSE event.

Pricing constants are approximate USD/1M tokens by model family and exist only
to enforce a safety ceiling; tune via the constants or the env caps. Enforcement
(token/$ ceiling, graceful abort) is exact regardless of the price estimates.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Dict, Optional, Tuple

# Approximate USD per 1M tokens: (input, output), by model-family substring.
_PRICING: Dict[str, Tuple[float, float]] = {
    "haiku": (1.0, 5.0),
    "sonnet": (3.0, 15.0),
    "opus": (5.0, 25.0),
}
_DEFAULT_PRICE: Tuple[float, float] = (3.0, 15.0)


def price_for_model(model: str) -> Tuple[float, float]:
    m = (model or "").lower()
    for family, price in _PRICING.items():
        if family in m:
            return price
    return _DEFAULT_PRICE


def estimate_cost_usd(model: str, input_tokens: int, output_tokens: int) -> float:
    price_in, price_out = price_for_model(model)
    return (input_tokens / 1_000_000.0) * price_in + (
        output_tokens / 1_000_000.0
    ) * price_out


def _int_or_none(value: Optional[str]) -> Optional[int]:
    if value is None or str(value).strip() == "":
        return None
    try:
        return int(value)
    except ValueError:
        return None


def _float_or_none(value: Optional[str]) -> Optional[float]:
    if value is None or str(value).strip() == "":
        return None
    try:
        return float(value)
    except ValueError:
        return None


@dataclass
class RunBudget:
    """Per-run ceilings. ``None`` means unlimited for that dimension."""

    max_tokens: Optional[int] = None
    max_usd: Optional[float] = None

    @classmethod
    def from_env(cls) -> "RunBudget":
        return cls(
            max_tokens=_int_or_none(os.getenv("AGENTS_RUN_BUDGET_TOKENS")),
            max_usd=_float_or_none(os.getenv("AGENTS_RUN_BUDGET_USD")),
        )


@dataclass
class BudgetTracker:
    """Accumulates tokens + estimated cost for one run and enforces the cap."""

    budget: RunBudget = field(default_factory=RunBudget)
    input_tokens: int = 0
    output_tokens: int = 0
    cost_usd: float = 0.0

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens

    def add(self, *, model: str, input_tokens: int = 0, output_tokens: int = 0) -> None:
        self.input_tokens += max(0, int(input_tokens))
        self.output_tokens += max(0, int(output_tokens))
        self.cost_usd += estimate_cost_usd(
            model, max(0, int(input_tokens)), max(0, int(output_tokens))
        )

    def reason(self) -> Optional[str]:
        b = self.budget
        if b.max_tokens is not None and self.total_tokens >= b.max_tokens:
            return f"token budget reached ({self.total_tokens}/{b.max_tokens})"
        if b.max_usd is not None and self.cost_usd >= b.max_usd:
            return f"cost budget reached (${self.cost_usd:.4f}/${b.max_usd:.4f})"
        return None

    def exceeded(self) -> bool:
        return self.reason() is not None

    def partial_notice(self) -> str:
        return (
            "This run hit its configured budget cap "
            f"({self.reason()}); returning a partial answer. Raise "
            "AGENTS_RUN_BUDGET_TOKENS / AGENTS_RUN_BUDGET_USD to allow more."
        )

    def snapshot(self) -> Dict[str, float]:
        return {
            "input_tokens": self.input_tokens,
            "output_tokens": self.output_tokens,
            "total_tokens": self.total_tokens,
            "cost_usd": round(self.cost_usd, 6),
        }
