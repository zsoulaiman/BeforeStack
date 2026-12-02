"""Pure logic of the deterministic rule operator and its product adapters."""

from __future__ import annotations

from decimal import Decimal

import pytest

from pricing_agent.adapters import _internet_zone, _region_for, _side, amount_unit
from pricing_agent.models import BomItem
from pricing_agent.rules import (
    _label,
    _ram_gib,
    _RuleRun,
    _similarity,
    _tokens,
    disk_option,
    os_option,
)
from pricing_agent.snapshot import ControlState


@pytest.mark.parametrize(
    "value, expected",
    [
        ("580 GiB (Inter-Region Egress)", (Decimal("580"), "GiB")),
        ("6 TiB SSD", (Decimal("6"), "TiB")),
        ("500 GB", (Decimal("500"), "GB")),  # decimal GB is its own calculator unit
        ("1 TB", (Decimal("1"), "TB")),
        ("1,520.19 gibibyte", (Decimal("1520.19"), "GiB")),
        (730, (Decimal("730"), None)),
        ("Premium tier", (None, None)),
    ],
)
def test_amount_unit(value, expected):
    assert amount_unit(value) == expected


@pytest.mark.parametrize(
    "control, cleaned",
    [
        ("Boot disk size (GiB) tooltip", "boot disk size (gib)"),
        ("Number of instances*", "number of instances"),
        ("Storage (Provisioned Amount)* tooltip", "storage (provisioned amount)"),
    ],
)
def test_label_strips_required_marker_and_tooltip(control, cleaned):
    assert _label(control) == cleaned


def test_param_names_match_their_calculator_labels():
    assert _similarity("boot_disk_size_gib", "Boot disk size (GiB) tooltip") == 1.0
    assert _similarity("zonal_balanced_pd_gib", "Zonal Balanced PD tooltip") == 1.0
    assert _similarity("ips_used", "Number of IP addresses used tooltip") >= 0.5
    assert (
        _similarity("logging_storage_amount_gib", "Logging retention duration tooltip")
        < 0.5
    )
    assert _tokens("Number of IP addresses") == {"ip", "address"}


def _pd_form() -> list[ControlState]:
    names = [
        "Zonal Balanced PD tooltip",
        "Regional Balanced PD tooltip",
        "Zonal SSD PD tooltip",
    ]
    return [ControlState("spinbutton", n, None, False, False) for n in names]


def _run() -> _RuleRun:
    item = BomItem(id="pd", service="Hyperdisk and Persistent Disk", params={"x": 1})
    return _RuleRun(None, item, set(), True, None, None)  # type: ignore[arg-type]


@pytest.mark.parametrize(
    "key, raw, field, expected",
    [
        # Copied from a calculator summary next to its own field: decimal unit.
        ("amount_of_data_gb", 500, "Amount of data tooltip", "GB"),
        (
            "storage_provisioned_amount_tb",
            1,
            "Storage (Provisioned Amount)* tooltip",
            "TB",
        ),
        # Hand-written: GB means GiB (those sheets match to the cent as GiB).
        ("storage", "100 GB SSD", "Storage (Provisioned Amount)* tooltip", "GiB"),
        ("size_gb", 10, "Zonal Balanced PD tooltip", "GiB"),
    ],
)
def test_decimal_or_binary_unit_as_the_author_meant(key, raw, field, expected):
    run = _run()
    run.item = run.item.model_copy(update={"params": {key: raw}})
    assert (
        run._unit_as_meant(
            key, "GB" if "gb" in key or "GB" in str(raw) else "TB", field
        )
        == expected
    )


def test_label_matching_finds_the_exact_disk_field():
    run, form = _run(), _pd_form()
    assert (
        form[run._match_control("zonal_balanced_pd_gib", form)].name
        == "Zonal Balanced PD tooltip"
    )


def test_a_partial_match_never_lands_on_a_sibling_field():
    run, form = _run(), _pd_form()
    run.used_controls.add(("spinbutton", "Zonal Balanced PD tooltip", 0))
    # Once its own field is taken, "zonal balanced" must not fall onto
    # "Regional Balanced PD" (2 of 4 words in common).
    assert run._match_control("zonal_balanced_pd_gib", form) is None


@pytest.mark.parametrize(
    "raw, option",
    [
        ("BYOL: RHEL", "Free: Debian, CentOS, CoreOS, Ubuntu or BYOL"),
        ("Container-optimized", "Free: Container-optimized"),
        ("Paid: Windows Server 2022", "Paid: Windows Server"),
        ("Paid: Red Hat Enterprise Linux", "Paid: Red Hat Enterprise Linux"),
        ("SQL Server Standard", "Paid: SQL Server Standard"),
        ("SUSE OS BYOL", "Free: Debian, CentOS, CoreOS, Ubuntu or BYOL"),
    ],
)
def test_os_option(raw, option):
    assert os_option(raw) == option


def test_sql_server_image_wins_over_plain_windows_and_unknown_os_is_refused():
    # Sheet: "Windows Server 2022/2025 + SQL Server Standard" was priced as
    # Windows only, $700.80 short = 4 vCPU x 730 h x the SQL Standard rate.
    assert os_option(
        "Paid: Windows Server 2022 + SQL Server Standard Edition 2019"
    ) == ("Paid: SQL Server Standard")
    assert os_option("Windows Server, SQL Server (BYOL)") == "Paid: Windows Server"
    with pytest.raises(ValueError):
        os_option("Oracle Solaris")
    with pytest.raises(ValueError):
        os_option("SQL Server")  # edition missing: never guessed


@pytest.mark.parametrize(
    "raw, option",
    [
        ("Zonal balanced persistent disk", "Balanced persistent disk"),
        ("Zonal SSD persistent disk", "SSD persistent disk"),
        ("Hyperdisk Balanced", "Hyperdisk Balanced"),
        ("Standard persistent disk", "Standard persistent disk"),
    ],
)
def test_disk_option(raw, option):
    assert disk_option(raw) == option


def test_ram_parsing_handles_gb_and_mb():
    assert _ram_gib("custom, vCPUs: 24, RAM: 64 GB") == Decimal("64")
    assert _ram_gib("RAM: 8192 MB") == Decimal("8")


@pytest.mark.parametrize(
    "text, zone",
    [
        ("EMEA", "Europe"),
        ("Saudi Arabia", "Saudi Arabia"),
        ("Americas", "North America"),
        ("APAC", "Asia (excluding Korea & Indonesia)"),
    ],
)
def test_internet_egress_destinations_are_price_zones(text, zone):
    assert _internet_zone(text) == zone


def test_regions_are_read_from_egress_wording():
    text = "inter region network egress dammam to belgium region gib 1141.2"
    assert _region_for(_side(text, "from")) == "Dammam (me-central2)"
    assert _region_for(_side(text, "to")) == "Belgium (europe-west1)"


def test_inter_region_destination_uses_a_region_of_that_continent():
    assert _region_for("Data Transfer Americas (Networking)") == "Iowa (us-central1)"
    assert _region_for("Data Transfer Mid-East (Networking)") == "Doha (me-central1)"
    assert _region_for("Dammam (me-central2)") == "Dammam (me-central2)"
    assert _region_for("somewhere") is None
