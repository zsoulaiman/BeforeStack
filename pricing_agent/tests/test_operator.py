"""The operator loop, driven by a scripted model against an in-memory calculator."""

from __future__ import annotations

import json

import pytest

from pricing_agent.config import Settings
from pricing_agent.models import BomItem
from pricing_agent.operator import Operator
from tests.fakes import FakeAnthropic, FakeCalculator, last_tool_results, tool

ITEM = BomItem(
    id="web-servers",
    service="Compute Engine",
    params={
        "instances": 2,
        "machine_type": "n4-standard-8",
        "region": "me-central2",
        "hours_per_month": 730,
    },
)


@pytest.fixture
def settings() -> Settings:
    return Settings(ANTHROPIC_API_KEY="test", PRICING_MAX_TURNS_PER_ITEM=12)


async def _configure(client, calc, settings, item=ITEM, group_created=True):
    return await Operator(client, settings).configure(  # type: ignore[arg-type]
        calc,
        item,
        taken_groups=set(),
        group_created=group_created,
        situation="Group added.",
    )


async def test_verification_catches_the_usage_trap_and_the_model_fixes_it(settings):
    calc = FakeCalculator()
    client = FakeAnthropic(
        [
            # Mistake: types per-instance hours as a literal, then raises the instance count.
            [
                tool(
                    "set_field",
                    role="spinbutton",
                    name="Total instance usage time*",
                    value="730",
                ),
                tool(
                    "set_field",
                    role="spinbutton",
                    name="Number of instances*",
                    param_key="instances",
                ),
                tool(
                    "set_field",
                    role="combobox",
                    name="Machine type",
                    param_key="machine_type",
                ),
                tool("set_field", role="combobox", name="Region", param_key="region"),
            ],
            [tool("finish_item", assumptions=["Regular (on-demand) provisioning"])],
            # Told about drift + uncovered param, it derives the total properly.
            [
                tool(
                    "set_field",
                    role="spinbutton",
                    name="Total instance usage time*",
                    value_expr="hours_per_month * instances",
                )
            ],
            [tool("finish_item", assumptions=["Regular (on-demand) provisioning"])],
        ]
    )
    outcome = await _configure(client, calc, settings)

    assert outcome.status == "configured", outcome.error
    assert outcome.assumptions == ["Regular (on-demand) provisioning"]
    assert calc.values[("spinbutton", "Total instance usage time*")] == "1460"
    assert calc.values[("combobox", "Region")] == "Dammam (me-central2)"

    # The instance-count result told the model the usage field moved.
    first_turn_results = client.requests[1]["messages"][-1]["content"]
    instances_result = json.loads(first_turn_results[1]["content"])
    assert any(
        "Total instance usage time*" in s and "1460" in s
        for s in instances_result["side_effects"]
    )

    # The first finish was rejected with both problems spelled out.
    rejection = client.requests[2]["messages"][-1]["content"][0]
    assert rejection["is_error"]
    assert "1460" in rejection["content"] and "hours_per_month" in rejection["content"]

    # Recorded provenance makes the recipe replayable for other instance counts.
    usage_steps = [s for s in outcome.steps if s.name == "Total instance usage time*"]
    assert usage_steps[-1].value_expr == "hours_per_month * instances"
    assert outcome.llm_turns == 4


async def test_missing_region_becomes_needs_input(settings):
    item = ITEM.model_copy(
        update={"params": {"instances": 2, "machine_type": "n4-standard-8"}}
    )
    client = FakeAnthropic(
        [[tool("fail_item", reason="No region given", missing_inputs=["region"])]]
    )
    outcome = await _configure(client, FakeCalculator(), settings, item=item)
    assert outcome.status == "needs_input"
    assert outcome.missing_inputs == ["region"]


async def test_bad_tool_input_is_returned_to_the_model_not_raised(settings):
    client = FakeAnthropic(
        [
            [
                tool("set_field", role="combobox", name="Region", param_key="zone"),
                tool("set_field", role="combobox", name="Region", value="me-central9"),
                tool("set_field", role="button", name="Add to estimate", value="x"),
            ],
            [tool("fail_item", reason="giving up")],
        ]
    )
    outcome = await _configure(client, FakeCalculator(), settings)
    results = client.requests[1]["messages"][-1]["content"]
    assert all(r["is_error"] for r in results)
    assert "Unknown param_key 'zone'" in results[0]["content"]
    assert "Dammam (me-central2)" in results[1]["content"]  # candidates offered
    assert "use click" in results[2]["content"]
    assert outcome.status == "failed"


async def test_model_that_stops_using_tools_fails_cleanly(settings):
    client = FakeAnthropic([[{"text": "Looks fine."}]] * 3)
    outcome = await _configure(client, FakeCalculator(), settings)
    assert outcome.status == "failed" and "stopped using tools" in (outcome.error or "")


async def test_repeated_failed_verification_gives_up(settings):
    finish = [tool("finish_item", assumptions=[])]
    client = FakeAnthropic([finish, finish, finish])
    outcome = await _configure(client, FakeCalculator(), settings)
    assert outcome.status == "failed" and outcome.error == "verification kept failing"
    assert any(not c.passed and c.name == "coverage" for c in outcome.checks)


async def test_product_can_be_added_by_the_model_when_initial_add_failed(settings):
    calc = FakeCalculator()
    client = FakeAnthropic(
        [
            [tool("set_field", role="combobox", name="Region", param_key="region")],
            [tool("add_product", product="Compute Engine")],
            [tool("add_product", product="Compute Engine")],
            [tool("fail_item", reason="stop")],
        ]
    )
    outcome = await _configure(client, calc, settings, group_created=False)
    results_1 = client.requests[1]["messages"][-1]["content"]
    assert results_1[0]["is_error"] and "add_product first" in results_1[0]["content"]
    results_2 = client.requests[2]["messages"][-1]["content"]
    assert not results_2[0]["is_error"] and calc.groups == ["web-servers"]
    assert last_tool_results(client)[0]["is_error"]  # third call: already exists
    assert outcome.group_created and outcome.steps[0].kind == "add_product"


async def test_only_the_newest_snapshot_is_kept_in_context(settings):
    client = FakeAnthropic(
        [[tool("observe")], [tool("observe")], [tool("fail_item", reason="x")]]
    )
    await _configure(client, FakeCalculator(), settings)
    messages = client.requests[-1]["messages"]
    assert "omitted" in messages[0]["content"][1]["text"]  # initial snapshot pruned
    observes = [
        m["content"][0]["content"]
        for m in messages[2::2]
        if isinstance(m["content"], list)
    ]
    assert "omitted" in observes[0] and "omitted" not in observes[-1]
