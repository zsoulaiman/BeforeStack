"""Epic I2 — gated, reversible retirement sequence (offline invariants).

Verifies the contract the migration relies on, without touching a live stack:

* the sequence is well-ordered and unique;
* every retirement flag maps to the *production* helper the live path calls;
* all flags **default OFF** (a fresh deploy is on the proven legacy path);
* each flag is **reversible** (on → off → unset all restore the legacy path);
* step 5 (retire the Cognitive Core) is a completed, flag-less code change.
"""

from __future__ import annotations

import importlib

import pytest

from runtime.retirement import (
    RETIREMENT_STEPS,
    all_flags,
    flag_enabled,
    flag_states,
    format_plan,
    step_ready,
    to_dict,
)

# Each flag -> (module, function) of the helper the live runtime actually calls.
# Keeping this here (rather than in the module under test) means the test fails
# loudly if a step's flag ever drifts from the real gate it controls.
_FLAG_HELPERS = {
    "DIANA_UNIFIED_RUNTIME": ("runtime.diana_runtime", "unified_runtime_enabled"),
    "DIANA_SKILLS_PROGRESSIVE": ("runtime.native_loop", "progressive_skills_enabled"),
    "DIANA_SUBAGENTS": ("runtime.native_loop", "subagents_enabled"),
    "RETRIEVAL_AS_TOOL": ("runtime.native_loop", "retrieval_as_tool_enabled"),
    "DIANA_COGNITIVE_TOOLS": ("runtime.cognitive_tools", "cognitive_tools_enabled"),
    "DIANA_DISCOVERY_TOOLS": ("runtime.discovery_tools", "discovery_tools_enabled"),
    "DIANA_TERRAFORM_TOOLS": ("runtime.terraform_tools", "terraform_tools_enabled"),
}


def _helper(flag: str):
    mod, fn = _FLAG_HELPERS[flag]
    return getattr(importlib.import_module(mod), fn)


# --- sequence shape --------------------------------------------------------


def test_steps_are_ordered_and_unique():
    orders = [s.order for s in RETIREMENT_STEPS]
    assert orders == sorted(orders)
    assert orders == list(range(1, len(orders) + 1))
    keys = [s.key for s in RETIREMENT_STEPS]
    assert len(keys) == len(set(keys))


def test_every_retirement_flag_has_a_live_helper():
    # Every flag the runbook gates on must map to a real production helper —
    # otherwise the runbook would advertise a flag nothing reads.
    for flag in all_flags():
        assert flag in _FLAG_HELPERS, f"no live helper mapped for {flag}"


def test_plan_renders_and_serialises():
    plan = format_plan()
    assert "Retirement sequence" in plan
    assert "evals.run_eval --check" in plan  # the parity gate is named
    data = to_dict()
    assert len(data["steps"]) == len(RETIREMENT_STEPS)
    assert set(data["flags"]) == set(all_flags())


# --- default OFF -----------------------------------------------------------


def test_all_flags_default_off(monkeypatch):
    for flag in all_flags():
        monkeypatch.delenv(flag, raising=False)
    assert all(v is False for v in flag_states().values())
    # the live helpers must agree — a fresh deploy is on the legacy path
    for flag in all_flags():
        assert _helper(flag)() is False, flag


# --- reversibility ---------------------------------------------------------


@pytest.mark.parametrize("flag", list(_FLAG_HELPERS))
def test_flag_is_reversible(flag, monkeypatch):
    helper = _helper(flag)

    monkeypatch.delenv(flag, raising=False)
    assert helper() is False and flag_enabled(flag) is False

    monkeypatch.setenv(flag, "1")  # opt in
    assert helper() is True and flag_enabled(flag) is True

    monkeypatch.setenv(flag, "0")  # explicit off
    assert helper() is False and flag_enabled(flag) is False

    monkeypatch.setenv(flag, "1")
    monkeypatch.delenv(flag, raising=False)  # unset → restored to legacy
    assert helper() is False


def test_truthy_values_accepted(monkeypatch):
    for val in ("1", "true", "TRUE", "yes", "on"):
        monkeypatch.setenv("DIANA_UNIFIED_RUNTIME", val)
        assert flag_enabled("DIANA_UNIFIED_RUNTIME") is True
    for val in ("0", "false", "no", "off", ""):
        monkeypatch.setenv("DIANA_UNIFIED_RUNTIME", val)
        assert flag_enabled("DIANA_UNIFIED_RUNTIME") is False


# --- step readiness + the completed Cognitive Core retirement --------------


def test_step_ready_tracks_flag_state(monkeypatch):
    step1 = next(s for s in RETIREMENT_STEPS if s.key == "route_through_runtime")
    monkeypatch.delenv("DIANA_UNIFIED_RUNTIME", raising=False)
    assert step_ready(step1) is False
    monkeypatch.setenv("DIANA_UNIFIED_RUNTIME", "1")
    assert step_ready(step1) is True


def test_cognitive_core_step_is_done_and_flagless():
    step5 = next(s for s in RETIREMENT_STEPS if s.key == "retire_cognitive_core")
    assert step5.done is True
    assert step5.flags == []  # a code removal (D5), not a runtime flag
    assert step5.order == max(s.order for s in RETIREMENT_STEPS)
    # a done step is always "ready" regardless of env
    assert step_ready(step5) is True
