from __future__ import annotations

from decimal import Decimal

import pytest

from pricing_agent.csv_export import ExportFormatError, parse_estimate_csv


def test_parses_real_calculator_export(golden_csv):
    export = parse_estimate_csv(golden_csv)
    assert export.currency == "USD"
    assert export.total == Decimal("1435.9808")
    assert export.effective_date and export.effective_date.startswith("2026-09-27")
    assert export.estimate_url and export.estimate_url.startswith(
        "https://cloud.google.com/calculator?dl="
    )

    by_sku = {line.sku: line for line in export.lines}
    assert set(by_sku) == {
        "991C-5F7B-A037",
        "1A14-0BD9-E620",
        "92D2-8A8F-DF54",
        "C93A-0335-C70F",
    }
    assert by_sku["991C-5F7B-A037"].price == Decimal("582.87872")
    assert by_sku["991C-5F7B-A037"].quantity == Decimal("11680.0")  # 8 vCPU x 1460 h
    assert by_sku["92D2-8A8F-DF54"].region == "global"
    assert all(
        line.group == "web-servers" and line.product == "Compute Engine"
        for line in export.lines
    )
    assert export.lines_for("web-servers") == export.lines


def test_columns_are_resolved_by_name_not_position(golden_csv):
    rows = golden_csv.splitlines()
    header = rows[0].split(",")
    # Swap "region" and "quantity" columns in header and first data row.
    header[2], header[3] = header[3], header[2]
    first = rows[1].split(",")
    first[2], first[3] = first[3], first[2]
    text = "\n".join(
        [",".join(header), ",".join(first), ",,,,,Total Price:,582.87872,"]
    )
    export = parse_estimate_csv(text)
    assert export.lines[0].region == "me-central2"
    assert export.lines[0].quantity == Decimal("11680.0")


def test_byte_order_mark_is_tolerated(golden_csv):
    assert parse_estimate_csv("\ufeff" + golden_csv).total == Decimal("1435.9808")


def test_missing_total_row_fails_loudly(golden_csv):
    text = "\n".join(r for r in golden_csv.splitlines() if "Total Price" not in r)
    with pytest.raises(ExportFormatError):
        parse_estimate_csv(text)


def test_changed_header_fails_loudly(golden_csv):
    with pytest.raises(ExportFormatError):
        parse_estimate_csv(golden_csv.replace("service_display_name", "service"))


def test_non_numeric_price_fails_loudly(golden_csv):
    with pytest.raises(ExportFormatError):
        parse_estimate_csv(golden_csv.replace("582.87872", "n/a"))
