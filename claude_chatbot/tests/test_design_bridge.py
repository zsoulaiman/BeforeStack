"""B4 — Design no longer bridges to CloudArchitectureAgent; routes via runtime."""

from __future__ import annotations

import re
from pathlib import Path

import pytest

_SA_PATH = (
    Path(__file__).resolve().parents[1]
    / "agents"
    / "specialists"
    / "solutions_architect.py"
)


def test_no_cloudarchitectureagent_import_remains():
    src = _SA_PATH.read_text(encoding="utf-8")
    # No executable import of the legacy agent (docstring mentions are fine).
    assert re.search(r"(?m)^\s*from agent import CloudArchitectureAgent", src) is None
    assert re.search(r"(?m)^\s*import agent\b", src) is None


class _FakeRuntime:
    def __init__(self):
        self.calls = []

    async def run(self, message, context=None, *, stream=False):
        self.calls.append((message, context))
        from runtime.diana_runtime import RuntimeResult

        return RuntimeResult(
            text="design answer",
            used_web_search=False,
            steps=[],
            token_usage={"input": 3, "output": 4},
            skills=["solutions_architect"],
        )


@pytest.mark.asyncio
async def test_specialist_routes_through_unified_runtime(monkeypatch):
    import core.runtime
    from agents.base import SpecialistContext
    from agents.specialists.solutions_architect import SolutionsArchitectSpecialist

    fake = _FakeRuntime()
    monkeypatch.setattr(core.runtime, "diana_runtime", fake, raising=False)

    specialist = SolutionsArchitectSpecialist()
    ctx = SpecialistContext(
        run_id="r1",
        tenant_id="t1",
        user_email=None,
        message="Design a multi-region architecture",
        history=[],
    )
    resp = await specialist.run(ctx)

    assert resp.text == "design answer"
    assert resp.tokens == {"input": 3, "output": 4}
    assert fake.calls, "specialist must dispatch through DianaRuntime.run"
    # the runtime received the design message
    assert fake.calls[0][0] == "Design a multi-region architecture"


def test_specialist_id_is_stable_for_eval_parity():
    from agents.specialists.solutions_architect import SolutionsArchitectSpecialist

    assert SolutionsArchitectSpecialist.id == "solutions_architect"
