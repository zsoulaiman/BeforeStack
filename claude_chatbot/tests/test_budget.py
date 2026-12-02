"""WS3.2 — per-run budget cap tests (offline, pure logic)."""

from __future__ import annotations

from runtime.budget import (
    BudgetTracker,
    RunBudget,
    estimate_cost_usd,
    price_for_model,
)


def test_price_for_model_by_family():
    assert price_for_model("claude-sonnet-4-6") == (3.0, 15.0)
    assert price_for_model("claude-haiku-4-5-20251001") == (1.0, 5.0)
    assert price_for_model("claude-opus-4-5-20251101") == (5.0, 25.0)
    assert price_for_model("some-unknown-model") == (3.0, 15.0)  # default


def test_estimate_cost():
    assert estimate_cost_usd("claude-sonnet-4-6", 1_000_000, 1_000_000) == 18.0
    assert estimate_cost_usd("claude-haiku-4-5", 1_000_000, 0) == 1.0


def test_unlimited_budget_never_exceeds():
    t = BudgetTracker()  # no caps
    t.add(model="claude-opus-4-5", input_tokens=10_000_000, output_tokens=10_000_000)
    assert t.exceeded() is False
    assert t.reason() is None


def test_token_cap_aborts():
    t = BudgetTracker(RunBudget(max_tokens=100))
    t.add(model="claude-haiku-4-5", input_tokens=60, output_tokens=50)
    assert t.total_tokens == 110
    assert t.exceeded() is True
    assert "token budget" in t.reason()
    assert "partial answer" in t.partial_notice()


def test_cost_cap_aborts():
    t = BudgetTracker(RunBudget(max_usd=0.001))
    # opus: 1000 in * $5/M + 1000 out * $25/M = 0.005 + 0.025 = $0.03
    t.add(model="claude-opus-4-5", input_tokens=1000, output_tokens=1000)
    assert t.exceeded() is True
    assert "cost budget" in t.reason()


def test_under_cap_does_not_abort():
    t = BudgetTracker(RunBudget(max_tokens=10_000, max_usd=1.0))
    t.add(model="claude-sonnet-4-6", input_tokens=100, output_tokens=100)
    assert t.exceeded() is False
    snap = t.snapshot()
    assert snap["total_tokens"] == 200
    assert snap["cost_usd"] >= 0.0


def test_from_env(monkeypatch):
    monkeypatch.setenv("AGENTS_RUN_BUDGET_TOKENS", "5000")
    monkeypatch.setenv("AGENTS_RUN_BUDGET_USD", "2.5")
    b = RunBudget.from_env()
    assert b.max_tokens == 5000
    assert b.max_usd == 2.5
    monkeypatch.delenv("AGENTS_RUN_BUDGET_TOKENS", raising=False)
    monkeypatch.delenv("AGENTS_RUN_BUDGET_USD", raising=False)
    b2 = RunBudget.from_env()
    assert b2.max_tokens is None and b2.max_usd is None
