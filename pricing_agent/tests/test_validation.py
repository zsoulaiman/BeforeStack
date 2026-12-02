"""Costing-workbook parsing, spec -> BOM mapping, and comparison logic.

Workbooks are generated here with openpyxl in the shapes observed in real
costing sheets; no customer data is stored in the repository.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

openpyxl = pytest.importorskip("openpyxl")

from pricing_agent.validation import (  # noqa: E402
    GroupTotal,
    SheetLine,
    best_total_match,
    compute_engine_item,
    compute_engine_recipe,
    load_costing_sheet,
    reconcile_lines,
    sheet_consistency,
    spec_fields,
    summarize,
)

LINK = "https://cloud.google.com/products/calculator?hl=en&dl=CjhDaVJoTURS"
VM_SPEC = (
    "Instance-time: 730 Hours\n"
    "Machine type: e2-standard-4, vCPUs: 4, RAM: 16 GB\n"
    "Boot disk type: Zonal balanced persistent disk\n"
    "Boot disk size (GiB): 150 GiB\n"
    "Number of Instances: 3\n"
    "Operating System / Software: Paid: Windows Server 2022"
)


def _workbook(
    tmp_path, *, inline_region: bool, lb_3y: float = 29.2, total_3y: float = 810.49
):
    wb = openpyxl.Workbook()
    wb.active.title = "SUMMARY COST"
    ws = wb.create_sheet("GCP Resources Cost")
    if inline_region:
        ws["B2"] = "GCP Resources Cost Summary | Dammam (me-central2)"
    else:
        ws["B2"], ws["C2"] = "GCP Resources Cost Summary", "Dammam (me-central2)"
    ws.append([])
    headers = [
        "",
        "Service Name",
        "Qty",
        "Specifications",
        "On-Demand Cost/Month",
        "1 Year Resource CUD\nCost/Month",
        "3 Year Resource CUD\nCost/Month",
    ]
    for col, value in enumerate(headers, start=1):
        ws.cell(row=3, column=col, value=value)
    rows = [
        ["", "Compute & Storage Resources"],
        ["", "Compute Engine", 3, VM_SPEC, 944.58, 770.82, 686.29],
        ["", "Network Resources"],
        ["", "Cloud Load Balancer", 1, "Regional LB", 29.2, 29.2, lb_3y],
        ["", "Data Transfer", 1, "Premium tier", 95.0, 95.0, 95.0],
        [
            "",
            "Total Monthly (USD)",
            None,
            None,
            1068.78,
            895.02,
            total_3y + (lb_3y - 29.2),
        ],
        ["", "Total for 1 Year (USD)", None, None, 12825.36],
    ]
    for r, row in enumerate(rows, start=4):
        for c, value in enumerate(row, start=1):
            ws.cell(row=r, column=c, value=value)
    link_cell = ws.cell(row=12, column=2, value="Pricing Calculator")
    link_cell.hyperlink = LINK
    path = tmp_path / "sheet.xlsx"
    wb.save(path)
    return path


@pytest.mark.parametrize("inline_region", [True, False])
def test_parses_lines_sections_totals_region_and_link(tmp_path, inline_region):
    sheet = load_costing_sheet(_workbook(tmp_path, inline_region=inline_region))
    assert sheet is not None and sheet.tab == "GCP Resources Cost"
    assert sheet.region_code == "me-central2"
    assert [(ln.section, ln.name) for ln in sheet.lines] == [
        ("Compute & Storage Resources", "Compute Engine"),
        ("Network Resources", "Cloud Load Balancer"),
        ("Network Resources", "Data Transfer"),
    ]
    assert sheet.lines[0].qty == Decimal("3") and sheet.lines[0].on_demand == Decimal(
        "944.58"
    )
    assert sheet.total_on_demand == Decimal("1068.78")
    assert sheet.calculator_links == [LINK]


def test_one_time_tables_are_dropped_and_merged_name_rows_kept(tmp_path):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "GCP Resources Cost"
    header = ["Service Name", "Qty", "Specifications", "On-Demand Cost/month"]
    rows = [
        ["GCP Resources Cost Summary |"],
        header,
        ["Backup Resources (One-Time Only)"],
        ["Data Egress (One-Time Only)", 1, "Initial copy", 1316.81],
        [],
        ["GCP Resources Cost Summary |"],
        header,
        ["Compute Resources"],
        ["GKE cluster", 1, "Number of Zonal clusters: 1", 73],
        [None, 8, "Boot disk type: Balanced persistent disk", 7387.76],
        ["Total Monthly (USD)", None, None, 7460.76],
    ]
    for row in rows:
        ws.append(row)
    path = tmp_path / "multi.xlsx"
    wb.save(path)
    sheet = load_costing_sheet(path)
    assert [(ln.name, ln.on_demand) for ln in sheet.lines] == [
        ("GKE cluster", Decimal("73")),
        ("GKE cluster (continued)", Decimal("7387.76")),
    ]
    assert all(c["consistent"] for c in sheet_consistency(sheet)["columns"])


def test_savings_rows_are_deductions_and_sar_columns_are_recognised(tmp_path):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "GCP Resources Cost"
    ws.append(
        [
            "Service Name",
            "Qty",
            "Specifications",
            "On-Demand Cost/month",
            "1 Year CUD Cost/Month",
            "3 Year CUD Cost/Month",
        ]
    )
    ws.append(["Compute", 1, "spec", 100.0, 300.0, 70.0])  # 1y column in SAR
    ws.append(
        ["Logging", 1, "Pricing: 30% committed use discount applied", 50.0, 150.0, 40.0]
    )
    ws.append([None, None, "Savings", 20.0, 0.0, 10.0])
    # Totals as the sheet computes them: on-demand subtracts savings; 1y
    # divides the SAR column by 3.75; 3y subtracts savings.
    ws.append(["Total Monthly (USD)", None, None, 130.0, 120.0, 100.0])
    path = tmp_path / "savings.xlsx"
    wb.save(path)
    sheet = load_costing_sheet(path)
    assert sheet.lines[-1].name == "Savings / discount"
    assert sheet.lines[-1].on_demand == Decimal("-20.0")
    report = sheet_consistency(sheet)
    assert all(c["consistent"] for c in report["columns"])
    assert [c.get("note") for c in report["columns"]] == [
        None,
        "lines entered in SAR; total converts to USD",
        None,
    ]
    assert report["suspect_cells"] == []


def test_sar_priced_sheet_is_converted_and_table_ends_at_first_total(tmp_path):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "GCP Resources Cost"
    for row in [
        ["Service Name", "Qty", "Specifications", "On-Demand Cost/month"],
        ["Google Cloud Storage", 1, "Storage class: Standard", 34616.25],
        ["Cloud VPN", 2, "HA VPN Gateway", 438],
        ["Total Monthly (SAR)", None, None, 35054.25],
        ["Total Contract Value (TCV)"],
        ["All GCP Resources", "After Implementation", "12 months", 420651],
    ]:
        ws.append(row)
    path = tmp_path / "sar.xlsx"
    wb.save(path)
    sheet = load_costing_sheet(path)
    assert sheet.source_currency == "SAR"
    assert [(ln.name, ln.on_demand) for ln in sheet.lines] == [
        ("Google Cloud Storage", Decimal("9231.0000")),
        ("Cloud VPN", Decimal("116.8000")),
    ]
    assert sheet.total_on_demand == Decimal("9347.8000")


def test_workbook_without_resources_tab_is_skipped(tmp_path):
    wb = openpyxl.Workbook()
    wb.active.title = "Implementation Cost"
    path = tmp_path / "ps_only.xlsx"
    wb.save(path)
    assert load_costing_sheet(path) is None


def test_spec_fields_and_compute_engine_mapping():
    assert spec_fields(VM_SPEC)["boot disk size (gib)"] == "150 GiB"
    line = SheetLine(
        "Compute",
        "Compute Engine",
        Decimal("3"),
        VM_SPEC,
        Decimal("944.58"),
        None,
        None,
    )
    item = compute_engine_item(line, "Dammam (me-central2)", "line-1")
    assert item.params == {
        "instances": 3,
        "hours_per_month": 730.0,
        "series": "E2",
        "machine_type": "e2-standard-4",
        "operating_system": "Paid: Windows Server",
        "region": "me-central2",
        "boot_disk_type": "Balanced persistent disk",
        "boot_disk_size_gib": 150,
    }
    assert [s.name for s in compute_engine_recipe(set(item.params))][-1] == "Region"


def test_spec_synonyms_and_shared_core_shapes():
    spec = (
        "Instance-time (per instance): 730 hours\nMachine type: e2-medium (vCPUs: 1, RAM: 4 GB)\n"
        "Boot disk: Balanced PD\nNumber of VMs: 2\nOS: (Free) Debian, CentOS, CoreOS, Ubuntu, or BYOL"
    )
    line = SheetLine("", "VM", Decimal("1"), spec, Decimal("50"), None, None)
    params = compute_engine_item(line, "Doha (me-central1)", "vm").params
    assert params["machine_type"] == "e2-medium" and params["instances"] == 2
    assert params["boot_disk_type"] == "Balanced persistent disk"
    assert params["operating_system"].startswith("Free:")


@pytest.mark.parametrize(
    "os_text, expected",
    [
        ("BYOL: RHEL", "Free: Debian, CentOS, CoreOS, Ubuntu or BYOL"),
        ("Free/BYOL", "Free: Debian, CentOS, CoreOS, Ubuntu or BYOL"),
        ("Paid: Red Hat Enterprise Linux", "Paid: Red Hat Enterprise Linux"),
        ("Paid: Windows Server 2022", "Paid: Windows Server"),
        ("SLES", "Paid: SLES"),
    ],
)
def test_os_licence_mapping(os_text, expected):
    spec = f"Instance-time: 730 Hours\nMachine type: e2-standard-4\nOperating System: {os_text}"
    line = SheetLine("", "VM", Decimal("1"), spec, Decimal("1"), None, None)
    assert (
        compute_engine_item(line, "Dammam (me-central2)", "vm").params[
            "operating_system"
        ]
        == expected
    )


@pytest.mark.parametrize(
    "time_line, expected",
    [
        ("Instance-time : 1460 Hours", 730.0),  # calculator summary: total for 2 VMs
        ("Per Instance-time: 730 Hours", 730.0),
        ("Instance-time: 730 Hours", 730.0),  # 730 per VM (always on)
        ("Instance-time (per instance): 1000 hours", 1000.0),  # stated, kept as-is
    ],
)
def test_instance_time_total_vs_per_instance(time_line, expected):
    spec = (
        f"{time_line}\nMachine type : n4-standard-4, vCPUs: 4\nNumber of Instances : 2"
    )
    line = SheetLine("", "VMs", Decimal("2"), spec, Decimal("1"), None, None)
    params = compute_engine_item(line, "Dammam (me-central2)", "vm").params
    assert params["hours_per_month"] == expected and params["instances"] == 2


@pytest.mark.parametrize(
    "spec, reason",
    [
        (
            "Instance-time: 730 Hours\nMachine type: n2 custom, vCPUs: 12, RAM: 32 GB",
            "custom",
        ),
        (
            VM_SPEC + "\nAdditional disk size (GiB): 2048 GiB",
            "outside the fixed recipe",
        ),
        (
            "Instance-time: 730 Hours\nMachine type: a2-highgpu-1g, vCPUs: 12",
            "general-purpose",
        ),
        ("Machine type: e2-standard-4", "no instance time"),
        (
            "Instance-time: 730 Hours\nMachine type: n2-standard-4\nOS: SQL Server Enterprise",
            "SQL Server",
        ),
    ],
)
def test_lines_needing_the_ai_operator_are_refused_with_a_reason(spec, reason):
    line = SheetLine("", "VM", Decimal("1"), spec, Decimal("1"), None, None)
    with pytest.raises(ValueError, match=reason):
        compute_engine_item(line, "Dammam (me-central2)", "vm")


def test_column_is_chosen_by_line_structure_not_nearest_total(tmp_path):
    # The 3-year LB cell holds SAR (29.20 x 3.75) - a real error seen in a sheet.
    sheet = load_costing_sheet(_workbook(tmp_path, inline_region=True, lb_3y=109.5))
    groups = [
        GroupTotal("Instances (Compute Engine)", Decimal("686.29")),
        GroupTotal("Cloud Load Balancing (Networking)", Decimal("29.20")),
        GroupTotal("Data Transfer (Networking)", Decimal("95.00")),
    ]
    comparison, lines = best_total_match(sheet, groups, Decimal("810.49"))
    assert comparison.column == "cud_3y"
    assert comparison.difference == Decimal("810.49") - sheet.total_cud_3y
    assert [ln.name for ln in lines.sheet_only] == ["Cloud Load Balancer"]
    assert [g.name for g in lines.calculator_only] == [
        "Cloud Load Balancing (Networking)"
    ]

    report = sheet_consistency(sheet)
    assert report["suspect_cells"] == [
        {
            "line": "Cloud Load Balancer",
            "column": "cud_3y",
            "value": "109.50",
            "note": "equals on_demand x 3.75 - looks like SAR in a USD column",
        }
    ]
    assert all(c["consistent"] for c in report["columns"])


def test_consistency_flags_a_total_that_omits_a_line(tmp_path):
    path = _workbook(tmp_path, inline_region=True)
    wb = openpyxl.load_workbook(path)
    wb["GCP Resources Cost"]["E9"] = 1041.78  # stated total skips a $27 line
    wb.save(path)
    columns = {
        c["column"]: c for c in sheet_consistency(load_costing_sheet(path))["columns"]
    }
    assert not columns["on_demand"]["consistent"]
    assert columns["on_demand"]["difference"] == "-27.00"


def test_summary_combines_links_and_reports_each_section(tmp_path):
    path = _workbook(tmp_path, inline_region=True, lb_3y=109.5)
    sheet = load_costing_sheet(path)
    report = [
        {
            "file": path.name,
            "sheet_consistency": sheet_consistency(sheet),
            # The estimate was split over two links; only together do they
            # cover the sheet.
            "reprice": [
                {
                    "calculator_total_today": "715.49",
                    "groups": [
                        {"name": "Instances (Compute Engine)", "total": "686.29"},
                        {"name": "LB (Networking)", "total": "29.20"},
                    ],
                },
                {
                    "calculator_total_today": "95.00",
                    "groups": [{"name": "Egress (Networking)", "total": "95.00"}],
                },
            ],
            "reproduce": [
                {
                    "line": "Compute Engine",
                    "status": "priced",
                    "sheet": "944.58",
                    "agent": "944.58",
                    "difference": "0.00",
                    "matches": True,
                },
                {
                    "line": "Custom VM",
                    "skipped": "custom machine shape needs the AI operator",
                },
            ],
        }
    ]
    text = summarize(report, tmp_path)
    assert "attempted 1 | priced 1 | exact 1 | different 0" in text
    assert "skipped x1: custom machine shape needs the AI operator" in text
    assert "today      810.49" in text and "lines equal today 2/3" in text
    assert "price today equals a sheet line exactly: 2/3" in text
    assert "SAR?" in text and "Cloud Load Balancer" in text


def test_reconcile_lines_pairs_by_amount_one_to_one():
    lines = [
        SheetLine("", "a", None, "", Decimal("10.00"), None, None),
        SheetLine("", "b", None, "", Decimal("10.00"), None, None),
        SheetLine("", "manual", None, "", Decimal("5.00"), None, None),
    ]
    groups = [GroupTotal("x", Decimal("10.03")), GroupTotal("y", Decimal("99"))]
    result = reconcile_lines(lines, groups)
    assert [(ln.name, g.name) for ln, g in result.matched] == [("a", "x")]
    assert [ln.name for ln in result.sheet_only] == ["b", "manual"]
    assert [g.name for g in result.calculator_only] == ["y"]
