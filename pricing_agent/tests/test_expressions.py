from __future__ import annotations

import pytest

from pricing_agent.expressions import ExpressionError, evaluate, format_number, names

PARAMS = {"hours_per_month": 730, "instances": 2, "label": "x", "flag": True}


def test_total_usage_is_derived_from_params():
    assert evaluate("hours_per_month * instances", PARAMS) == 1460
    assert evaluate("(hours_per_month - 30) / 2 + -1", PARAMS) == 349


def test_format_number():
    assert format_number(1460.0) == "1460"
    assert format_number(12.5) == "12.5"


def test_names_lists_dependencies():
    assert names("hours_per_month * instances") == {"hours_per_month", "instances"}
    assert names("not valid (") == set()


@pytest.mark.parametrize(
    "expression",
    [
        "__import__('os').system('id')",
        "instances.real",
        "instances[0]",
        "missing * 2",
        "label * 2",
        "flag + 1",
        "instances / 0",
        "instances ** 2",
    ],
)
def test_rejects_anything_but_plain_arithmetic(expression):
    with pytest.raises(ExpressionError):
        evaluate(expression, PARAMS)
