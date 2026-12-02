from __future__ import annotations

from dataclasses import replace
from decimal import Decimal

from pricing_agent.csv_export import parse_estimate_csv
from pricing_agent.models import BomItem, FieldAction
from pricing_agent.snapshot import parse_aria_snapshot
from pricing_agent.verifier import (
    latest_actions,
    reconcile,
    requested_region,
    verify_coverage,
    verify_fields,
)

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

GOOD_ACTIONS = [
    FieldAction(
        role="spinbutton", name="Number of instances*", value="2", param_key="instances"
    ),
    FieldAction(
        role="spinbutton",
        name="Total instance usage time*",
        value="1460",
        value_expr="hours_per_month * instances",
    ),
    FieldAction(
        role="combobox",
        name="Machine type",
        value="n4-standard-8 vCPUs: 8, RAM: 32GiB",
        param_key="machine_type",
    ),
    FieldAction(
        role="combobox", name="Region", value="Dammam (me-central2)", param_key="region"
    ),
    FieldAction(role="radio", name="Regular", value="true"),
]


def test_fields_match_the_configured_page(configured_yaml):
    checks = verify_fields(GOOD_ACTIONS, parse_aria_snapshot(configured_yaml))
    assert all(c.passed for c in checks), [c for c in checks if not c.passed]


def test_detects_value_recomputed_by_a_coupled_field(configured_yaml):
    # Agent typed 730, then raised the instance count: the page now says 1460.
    stale = [*GOOD_ACTIONS[:1], replace_value(GOOD_ACTIONS[1], "730")]
    failures = [
        c
        for c in verify_fields(stale, parse_aria_snapshot(configured_yaml))
        if not c.passed
    ]
    assert [c.name for c in failures] == ["field:Total instance usage time*"]
    assert "1460" in failures[0].detail


def test_duplicate_named_controls_are_verified_by_occurrence():
    nodes = parse_aria_snapshot('- combobox "Unit": TiB\n- combobox "Unit": GiB\n')
    second = FieldAction(role="combobox", name="Unit", value="GiB", occurrence=1)
    first_wrong = FieldAction(role="combobox", name="Unit", value="GiB", occurrence=0)
    unaddressed = FieldAction(role="combobox", name="Unit", value="GiB")
    assert verify_fields([second], nodes)[0].passed
    assert not verify_fields([first_wrong], nodes)[0].passed
    (check,) = verify_fields([unaddressed], nodes)
    assert not check.passed and "share this name" in check.detail
    # Different occurrences are different controls for "latest action" purposes.
    assert latest_actions([first_wrong, second]) == [first_wrong, second]


def test_missing_control_fails(configured_yaml):
    ghost = [FieldAction(role="combobox", name="Database version", value="POSTGRES_15")]
    (check,) = verify_fields(ghost, parse_aria_snapshot(configured_yaml))
    assert not check.passed and "no longer" in check.detail


def test_latest_action_per_control_wins():
    first = FieldAction(role="combobox", name="Series", value="C3")
    second = FieldAction(role="combobox", name="Series", value="N4")
    other = FieldAction(role="combobox", name="Machine type", value="n4-standard-8")
    assert latest_actions([first, other, second]) == [other, second]


def test_coverage_requires_every_param():
    check = verify_coverage(ITEM, GOOD_ACTIONS[:3], {})
    assert not check.passed and "region" in check.detail
    assert verify_coverage(ITEM, GOOD_ACTIONS, {}).passed
    assert verify_coverage(ITEM, GOOD_ACTIONS[:3], {"region": "global service"}).passed


def test_requested_region_accepts_code_or_label():
    assert requested_region(ITEM) == "me-central2"
    labelled = ITEM.model_copy(update={"params": {"region": "Dammam (me-central2)"}})
    assert requested_region(labelled) == "me-central2"
    multi = ITEM.model_copy(update={"params": {"location": "EU"}})
    assert requested_region(multi) is None


def test_reconciliation_passes_for_the_golden_export(golden_csv):
    checks = reconcile(
        parse_estimate_csv(golden_csv), Decimal("1435.98"), {"web-servers"}, [ITEM]
    )
    assert all(c.passed for c in checks), [c for c in checks if not c.passed]
    assert {c.name for c in checks} == {
        "csv_total_consistent",
        "ui_total_matches",
        "rows_attributed",
        "region:web-servers",
    }


def test_reconciliation_catches_wrong_region(golden_csv):
    riyadh = ITEM.model_copy(
        update={"params": {**ITEM.params, "region": "me-central1"}}
    )
    checks = {
        c.name: c
        for c in reconcile(
            parse_estimate_csv(golden_csv),
            Decimal("1435.98"),
            {"web-servers"},
            [riyadh],
        )
    }
    assert not checks["region:web-servers"].passed


def test_reconciliation_catches_stray_rows_and_screen_mismatch(golden_csv):
    export = parse_estimate_csv(golden_csv)
    checks = {c.name: c for c in reconcile(export, Decimal("901.00"), {"other"}, [])}
    assert not checks["rows_attributed"].passed
    assert not checks["ui_total_matches"].passed


def test_reconciliation_catches_inconsistent_csv(golden_csv):
    export = parse_estimate_csv(golden_csv)
    tampered = replace(export, total=Decimal("900"))
    checks = {c.name: c for c in reconcile(tampered, None, {"web-servers"}, [])}
    assert not checks["csv_total_consistent"].passed
    assert not checks["ui_total_matches"].passed


def replace_value(action: FieldAction, value: str) -> FieldAction:
    return action.model_copy(update={"value": value})
