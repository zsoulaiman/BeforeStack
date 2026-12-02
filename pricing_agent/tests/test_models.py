from __future__ import annotations

import pytest
from pydantic import ValidationError

from pricing_agent.models import BomItem, EstimateRequest


def test_valid_item():
    item = BomItem(id="web-servers", service="Compute Engine", params={"instances": 2})
    assert item.params["instances"] == 2


@pytest.mark.parametrize(
    "bad_id", ["Web", "web servers", "a(b)", "a,b", "-x", "x" * 41, ""]
)
def test_item_id_must_be_csv_safe(bad_id):
    with pytest.raises(ValidationError):
        BomItem(id=bad_id, service="Compute Engine")


@pytest.mark.parametrize("bad_key", ["Instances", "2x", "hours-per-month", "a b"])
def test_param_keys_must_be_identifiers(bad_key):
    with pytest.raises(ValidationError):
        BomItem(id="vm", service="Compute Engine", params={bad_key: 1})


def test_request_rejects_duplicates_and_empty():
    item = BomItem(id="vm", service="Compute Engine")
    with pytest.raises(ValidationError, match="duplicate"):
        EstimateRequest(items=[item, item])
    with pytest.raises(ValidationError):
        EstimateRequest(items=[])


def test_models_are_immutable():
    item = BomItem(id="vm", service="Compute Engine")
    with pytest.raises(ValidationError):
        item.id = "other"  # type: ignore[misc]
