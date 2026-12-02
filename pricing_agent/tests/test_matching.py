from __future__ import annotations

import pytest

from pricing_agent.matching import (
    AmbiguousOption,
    NoMatchingOption,
    displayed_matches,
    match_option,
    values_equal,
)


def test_region_code_identifies_the_option_despite_different_wording():
    options = [
        "Doha (me-central1)",
        "Dammam (me-central2)",
        "Low CO2 Belgium (europe-west1)",
    ]
    assert (
        match_option("Dammam Region (me-central2)", options) == "Dammam (me-central2)"
    )
    assert match_option("europe-west1", options) == "Low CO2 Belgium (europe-west1)"
    with pytest.raises(NoMatchingOption):
        match_option("Riyadh (me-central9)", options)


MACHINES = [
    "n4-standard-4 vCPUs: 4, RAM: 16GiB",
    "n4-standard-8 vCPUs: 8, RAM: 32GiB",
    "n4-standard-80 vCPUs: 80, RAM: 320GiB",
]
SERIES = [
    "N4 Flexible & cost-optimized",
    "N4D Engineered for cost optimization",
    "N4A Flexible & cost-optimized Arm-based VMs",
]
OS = [
    "Free: Debian, CentOS",
    "Paid: Ubuntu Pro",
    "Paid: Windows Server",
    "Paid: SQL Server Standard",
]
REGIONS = ["Doha (me-central1)", "Dammam (me-central2)", "Tel Aviv (me-west1)"]


def test_machine_type_does_not_collide_with_longer_sibling():
    assert match_option("n4-standard-8", MACHINES) == MACHINES[1]


def test_series_code_is_unique_despite_shared_prefix():
    assert match_option("N4", SERIES) == SERIES[0]


def test_region_code_matches_parenthesised_label():
    assert match_option("me-central2", REGIONS) == "Dammam (me-central2)"


def test_product_phrase_inside_label():
    assert match_option("Windows Server", OS) == "Paid: Windows Server"


def test_exact_label_wins():
    assert match_option("Paid: Windows Server", OS) == "Paid: Windows Server"


def test_ambiguous_value_refuses_to_guess():
    with pytest.raises(AmbiguousOption) as err:
        match_option("Paid", OS)
    assert len(err.value.candidates) == 3


def test_unknown_value_reports_candidates():
    with pytest.raises(NoMatchingOption) as err:
        match_option("me-central9", REGIONS)
    assert err.value.candidates == REGIONS


def test_displayed_short_label_matches_applied_option():
    assert displayed_matches("n4-standard-8", MACHINES[1])
    assert displayed_matches("N4", SERIES[0])
    assert not displayed_matches("n4-standard-80", MACHINES[1])
    assert not displayed_matches(None, MACHINES[1])


def test_displayed_value_without_option_badge_matches():
    # Observed live: green regions carry a "Low CO2" badge in the option name.
    assert displayed_matches("Belgium (europe-west1)", "Low CO2 Belgium (europe-west1)")
    assert not displayed_matches("Belgium (europe-west1)", "Low CO2 Iowa (us-central1)")
    assert match_option("europe-west1", ["Low CO2 Belgium (europe-west1)"]) == (
        "Low CO2 Belgium (europe-west1)"
    )


def test_numeric_equality():
    assert values_equal("200", "200.0")
    assert values_equal("1,460", "1460")
    assert not values_equal("730", "1460")
    assert values_equal("GiB", "gib")
