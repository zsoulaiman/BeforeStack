"""Recipe replay and report assembly (no browser, no model)."""

from __future__ import annotations

from decimal import Decimal

from pricing_agent.agent import PricingAgent, _ItemState, _Stats, build_report
from pricing_agent.config import Settings
from pricing_agent.csv_export import parse_estimate_csv
from pricing_agent.models import BomItem
from pricing_agent.recipes import RecipeStep, RecipeStore
from tests.fakes import FakeCalculator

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
RECIPE_STEPS = [
    RecipeStep(kind="add_product", product="Compute Engine"),
    RecipeStep(
        kind="set_field",
        role="spinbutton",
        name="Number of instances*",
        param_key="instances",
    ),
    RecipeStep(
        kind="set_field",
        role="spinbutton",
        name="Total instance usage time*",
        value_expr="hours_per_month * instances",
    ),
    RecipeStep(
        kind="set_field", role="combobox", name="Machine type", param_key="machine_type"
    ),
    RecipeStep(kind="set_field", role="combobox", name="Region", param_key="region"),
]


def _agent(tmp_path) -> tuple[PricingAgent, RecipeStore]:
    settings = Settings(PRICING_RECIPE_DIR=str(tmp_path))
    store = RecipeStore(tmp_path)
    return PricingAgent(settings, client=None, recipes=store), store


async def test_saved_recipe_replays_without_any_model_call(tmp_path):
    agent, store = _agent(tmp_path)
    store.save_success(
        "Compute Engine", sorted(ITEM.params), RECIPE_STEPS, assumptions=["Regular"]
    )
    calc = FakeCalculator()
    stats = _Stats()

    three = ITEM.model_copy(update={"params": {**ITEM.params, "instances": 3}})
    state = await agent._configure_item(calc, three, set(), stats)  # type: ignore[arg-type]

    assert state.status == "configured" and state.source == "recipe"
    assert stats.recipe_hits == 1 and stats.llm_turns == 0
    assert (
        calc.values[("spinbutton", "Total instance usage time*")] == "2190"
    )  # 730 x 3
    assert state.assumptions == ["Regular"]
    assert store.get("Compute Engine", sorted(ITEM.params)).successes == 2


async def test_radio_choice_follows_the_new_param_on_replay(tmp_path):
    agent, store = _agent(tmp_path)
    params = {**ITEM.params, "provisioning_model": "Regular"}
    steps = [
        *RECIPE_STEPS,
        RecipeStep(
            kind="set_field",
            role="radio",
            name="Regular",
            param_key="provisioning_model",
        ),
    ]
    store.save_success("Compute Engine", sorted(params), steps)
    spot = ITEM.model_copy(update={"params": {**params, "provisioning_model": "Spot"}})
    calc = FakeCalculator()
    state = await agent._configure_item(calc, spot, set(), _Stats())  # type: ignore[arg-type]
    assert state.status == "configured"
    assert calc.values[("radio", "Spot (Preemptible VM)")] is True
    assert calc.values[("radio", "Regular")] is False
    radio = [a for a in state.actions if a.role == "radio"][-1]
    assert radio.name == "Spot (Preemptible VM)"  # verification checks the right radio


async def test_stale_recipe_without_model_falls_back_to_the_rule_operator(tmp_path):
    agent, store = _agent(tmp_path)
    broken = [
        *RECIPE_STEPS[:1],
        RecipeStep(
            kind="set_field", role="combobox", name="Machine family", literal="General"
        ),
    ]
    store.save_success("Compute Engine", sorted(ITEM.params), broken)
    calc = FakeCalculator()
    state = await agent._configure_item(calc, ITEM, set(), _Stats())  # type: ignore[arg-type]
    assert state.status == "configured" and state.source == "rules"
    assert calc.values[("spinbutton", "Total instance usage time*")] == "1460"
    assert calc.values[("combobox", "Region")] == "Dammam (me-central2)"
    assert calc.values[("combobox", "Machine type")] == "n4-standard-8"
    # Rule-operator steps are literal values: never saved over the recipe.
    assert store.get("Compute Engine", sorted(ITEM.params)).steps == broken


async def test_rule_operator_refuses_to_price_the_default_region(tmp_path):
    agent, _ = _agent(tmp_path)
    params = {k: v for k, v in ITEM.params.items() if k != "region"}
    item = ITEM.model_copy(update={"params": params})
    state = await agent._configure_item(FakeCalculator(), item, set(), _Stats())  # type: ignore[arg-type]
    assert state.status == "failed" and "no region" in (state.error or "")


async def test_rule_operator_reports_fields_it_cannot_map(tmp_path):
    agent, _ = _agent(tmp_path)
    item = ITEM.model_copy(update={"params": {**ITEM.params, "gpu_model": "NVIDIA L4"}})
    state = await agent._configure_item(FakeCalculator(), item, set(), _Stats())  # type: ignore[arg-type]
    assert state.status == "failed"
    assert "gpu_model" in (state.error or "")


def _configured(item: BomItem = ITEM) -> _ItemState:
    return _ItemState(item, "configured", True, source="agent")


def test_report_for_fully_priced_estimate(golden_csv):
    export = parse_estimate_csv(golden_csv)
    report = build_report(
        [_configured()], export, Decimal("1435.98"), [], _Stats(), 12.3
    )
    assert report.status == "succeeded"
    assert report.total_monthly == Decimal("1435.98")
    assert report.priced_subtotal == Decimal("1435.98")
    (item,) = report.items
    assert item.monthly_cost == Decimal("1435.98") and len(item.line_items) == 4
    assert report.estimate_url and report.effective_date
    assert all(c.passed for c in report.checks)


def test_total_is_withheld_when_an_item_needs_input(golden_csv):
    export = parse_estimate_csv(golden_csv)
    db = BomItem(id="db", service="Cloud SQL", params={})
    states = [
        _configured(),
        _ItemState(db, "needs_input", False, missing_inputs=["region"]),
    ]
    report = build_report(states, export, Decimal("1435.98"), [], _Stats(), 1.0)
    assert report.status == "needs_input"
    assert report.total_monthly is None
    assert report.priced_subtotal == Decimal("1435.98")
    assert report.items[1].missing_inputs == ["region"]


def test_reconciliation_failure_withholds_all_figures(golden_csv):
    export = parse_estimate_csv(golden_csv)
    report = build_report([_configured()], export, Decimal("901.00"), [], _Stats(), 1.0)
    assert report.status == "failed"
    assert report.total_monthly is None and report.priced_subtotal == Decimal("0")
    assert report.items[0].status == "failed"
    assert any("reconciliation" in w for w in report.warnings)


def test_unconfigured_group_rows_are_excluded_and_flagged(golden_csv):
    # The golden rows belong to "web-servers"; here that item failed to verify.
    export = parse_estimate_csv(golden_csv)
    failed = _ItemState(ITEM, "failed", True, error="verification kept failing")
    db = BomItem(id="db", service="Cloud SQL", params={})
    report = build_report(
        [failed, _ItemState(db, "failed", False)],
        export,
        Decimal("1435.98"),
        [],
        _Stats(),
        1.0,
    )
    assert report.status == "failed" and report.priced_subtotal == Decimal("0")
    assert any(
        "web-servers: not configured" in w and "1435.98" in w for w in report.warnings
    )


def test_configured_item_without_any_export_rows_is_not_quoted_as_zero(golden_csv):
    # Verified live: a Filestore tier not offered in the region exports no
    # rows at all; that must never be reported as "priced $0".
    export = parse_estimate_csv(golden_csv)
    files = BomItem(id="files", service="Filestore", params={})
    report = build_report(
        [_configured(), _configured(files)],
        export,
        Decimal("1435.98"),
        [],
        _Stats(),
        1.0,
    )
    assert report.items[1].status == "failed" and report.items[1].monthly_cost is None
    assert "no line items" in (report.items[1].error or "")
    assert report.total_monthly is None  # a failed item withholds the total


def test_failed_export_reports_configured_items_as_not_priced():
    report = build_report(
        [_configured()], None, None, ["Estimate export failed"], _Stats(), 1.0
    )
    assert report.status == "failed" and report.total_monthly is None
    assert report.items[0].error == "configured, but the estimate could not be exported"


def test_nothing_configured_is_a_failure():
    state = _ItemState(ITEM, "failed", False, error="boom")
    report = build_report([state], None, None, [], _Stats(), 1.0)
    assert report.status == "failed" and report.total_monthly is None
    assert report.items[0].error == "boom"
