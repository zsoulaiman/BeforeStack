from __future__ import annotations

import pytest
from pydantic import ValidationError

from pricing_agent.recipes import RecipeStep, RecipeStore, compact_steps, recipe_key


def _steps() -> list[RecipeStep]:
    return [
        RecipeStep(kind="add_product", product="Compute Engine"),
        RecipeStep(
            kind="set_field",
            role="spinbutton",
            name="Number of instances*",
            param_key="instances",
        ),
        RecipeStep(
            kind="set_field",
            role="combobox",
            name="Series",
            literal="N4 Flexible & cost-optimized",
        ),
        RecipeStep(
            kind="set_field",
            role="combobox",
            name="Machine type",
            param_key="machine_type",
        ),
        RecipeStep(
            kind="set_field",
            role="spinbutton",
            name="Total instance usage time*",
            value_expr="hours_per_month * instances",
        ),
    ]


def test_key_is_order_independent_and_service_normalised():
    assert recipe_key("Compute Engine", ["b", "a"]) == recipe_key(
        "  compute   engine ", ["a", "b"]
    )
    assert recipe_key("Compute Engine", ["a"]) != recipe_key("Cloud SQL", ["a"])


def test_values_are_rederived_from_new_params():
    params = {
        "instances": 3,
        "machine_type": "n4-standard-4",
        "hours_per_month": 730,
        "ha": True,
    }
    steps = _steps()
    assert steps[1].resolve_value(params) == "3"
    assert steps[3].resolve_value(params) == "n4-standard-4"
    assert steps[4].resolve_value(params) == "2190"  # 730 x 3, not the recorded 1460
    assert steps[2].resolve_value(params) == "N4 Flexible & cost-optimized"
    ha = RecipeStep(kind="set_field", role="switch", name="HA", param_key="ha")
    assert ha.resolve_value(params) == "true"


def test_missing_param_on_replay_raises():
    with pytest.raises(KeyError):
        _steps()[1].resolve_value({})


def test_compact_keeps_last_write_per_control_in_order():
    series_again = RecipeStep(
        kind="set_field", role="combobox", name="Series", literal="N4"
    )
    machine_again = RecipeStep(
        kind="set_field", role="combobox", name="Machine type", param_key="machine_type"
    )
    compacted = compact_steps([*_steps(), series_again, machine_again])
    names = [s.name or s.product for s in compacted]
    assert names == [
        "Compute Engine",
        "Number of instances*",
        "Total instance usage time*",
        "Series",
        "Machine type",
    ]
    assert compacted[3].literal == "N4"


def test_save_load_and_success_counter(tmp_path):
    store = RecipeStore(tmp_path)
    keys = ["instances", "machine_type", "hours_per_month"]
    first = store.save_success(
        "Compute Engine", keys, _steps(), assumptions=["Regular"]
    )
    assert first.successes == 1
    loaded = store.get("Compute Engine", list(reversed(keys)))
    assert (
        loaded is not None
        and loaded.steps == first.steps
        and loaded.assumptions == ["Regular"]
    )

    again = store.save_success("Compute Engine", keys, _steps(), previous=loaded)
    assert again.successes == 2 and again.created_at == first.created_at

    changed = store.save_success("Compute Engine", keys, _steps()[:3], previous=again)
    assert changed.successes == 1  # the UI changed; the new recipe starts over

    assert not list(tmp_path.glob(".recipe-*.tmp")), "atomic write left temp files"


def test_corrupt_recipe_is_ignored(tmp_path):
    store = RecipeStore(tmp_path)
    (tmp_path / f"{recipe_key('Cloud SQL', ['x'])}.json").write_text("{not json")
    assert store.get("Cloud SQL", ["x"]) is None


def test_step_shape_is_validated():
    with pytest.raises(ValidationError):
        RecipeStep(kind="set_field", role="combobox", name="Region")  # no value source
    with pytest.raises(ValidationError):
        RecipeStep(
            kind="set_field",
            role="combobox",
            name="Region",
            literal="a",
            param_key="region",
        )
    with pytest.raises(ValidationError):
        RecipeStep(kind="add_product")
