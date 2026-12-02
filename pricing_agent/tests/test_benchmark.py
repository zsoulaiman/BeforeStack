"""Benchmark logic: what is priced, how lines become BOM items, how results compare."""

from __future__ import annotations

from decimal import Decimal
from pathlib import Path

import pytest

from pricing_agent.benchmark import (
    CSV_COLUMNS,
    benchmark_rows,
    bom_item,
    bom_items,
    classify,
    combine,
    compare,
    cross_check_links,
    explain_mismatch,
    is_licence_row,
    licence_reconciliation,
    resolve_product,
    split_compound,
    summarize_benchmark,
)
from pricing_agent.models import ItemResult, LineItem
from pricing_agent.validation import CostingSheet, SheetLine


def _line(
    name: str, spec: str = "Storage: 10 GiB", amount: str = "10", qty: str | None = "1"
):
    return SheetLine(
        "Section",
        name,
        Decimal(qty) if qty else None,
        spec,
        Decimal(amount),
        None,
        None,
    )


SHEET = CostingSheet(
    path=Path("x.xlsx"),
    tab="GCP Resources Cost",
    region="Dammam (me-central2)",
    lines=[],
    total_on_demand=None,
    total_cud_1y=None,
    total_cud_3y=None,
)


@pytest.mark.parametrize(
    "name, reason",
    [
        ("Palo Alto License", "third-party"),
        ("F5 BIG-IP License", "third-party"),
        ("Fortigate License", "third-party"),
        ("Service Agreement", "service fee"),
        ("Savings", "deduction"),
        ("SQL Enterprise License (Production Cloud SQL)", "licence row"),
    ],
)
def test_non_calculator_lines_are_excluded_with_a_reason(name, reason):
    assert reason in classify(_line(name))


def test_google_products_named_managed_service_are_kept_and_zero_lines_excluded():
    assert classify(_line("Managed Service for Prometheus (Cloud Operations)")) is None
    assert "zero-cost" in classify(_line("GCS Storage in me-west1", amount="0"))
    assert "no specification" in classify(_line("Cloud Storage", spec=""))


@pytest.mark.parametrize(
    "name, spec, product",
    [
        ("GKE Prod Cluster (Kubernetes Engine)", "", "Google Kubernetes Engine"),
        ("GKE Prod Nodes (Compute Engine)", "", "Compute Engine"),
        (
            "Persistent Disk Dammam (Compute Engine)",
            "Zonal Balanced PD: 1480 GiB",
            "Hyperdisk and Persistent Disk",
        ),
        (
            "Private Service Connect",
            "",
            "Private Service Connect",
        ),  # not a calculator product
        (
            "Network Connectivity Center",
            "NCC VPN Spoke 2",
            "Network Connectivity Center",
        ),
        ("Network Intelligence (Networking)", "", "Network Intelligence (Networking)"),
        ("Cloud Storage (Storage)", "", "Cloud Storage"),  # "(Storage)" is a category
        ("Data Egress for GKE Backup", "", "Networking"),
        (
            "RMM Jump Server",
            "Machine type: e2-standard-4\nBoot disk type: Balanced",
            "Compute Engine",
        ),
        (
            "Training center",
            "n4-standard-4, vCPUs: 4, 300 GB Zonal Hyperdisk Balanced",
            "Compute Engine",
        ),
        (
            "cPanelVM",
            "Machine type: e2-standard-2\nBoot Disk (OS + MySQL system files)",
            "Compute Engine",
        ),
        ("GCS Backup for Memorystore - Redis Cluster", "", "Cloud Storage"),
        ("Cloud Load Balancer", "", "Networking"),
        ("NAT Gateway (Networking)", "", "Networking"),
        ("Data Transfer EMEA", "", "Networking"),
        ("Cloud Logging (Operations)", "", "Cloud Operations"),
        ("Managed Service for Prometheus", "", "Cloud Operations"),
        ("Cloud SQL - prod", "", "Cloud SQL"),
        ("Cloud Armor Enterprise", "", "Cloud Armor"),
        ("Artifact Registry (CI/CD)", "", "Artifact Registry"),
        ("Snapshots Storage", "", "Hyperdisk and Persistent Disk"),
        ("Machine Images", "", "Compute Engine"),
        ("Filestore", "", "Filestore"),
        ("Gemini 2.5 Flash", "", "Agent Platform GenAI Models"),
        ("Production App Tier", "Machine type: n2-standard-4", "Compute Engine"),
        ("Archive", "Storage class: Standard Storage", "Cloud Storage"),
        (
            "Dev Nodes Environment",
            "e2-custom (vCPUs: 288, RAM: 928 GB), OS: BYOL",
            "Compute Engine",
        ),
        (
            "Roya-db",
            "n2-standard-4 ( vCPUs: 4, RAM: 16 GB), SUSE OS BYOL",
            "Compute Engine",
        ),
        ("Secrets Manager", "", "Secret Manager"),
        ("Prod - NetApp Volume", "", "NetApp Volumes"),
        ("Cloud Composer", "", "Managed Service for Apache Airflow"),
        ("Geocoding API", "", "Google Maps Platform"),
    ],
)
def test_product_resolution(name, spec, product):
    assert resolve_product(_line(name, spec)) == product


def test_bom_item_turns_units_into_numeric_params_and_hides_the_price():
    spec = (
        "Instance-time: 730 Hours\nMachine type: n2-standard-4 (vCPUs: 4, RAM: 16 GB)\n"
        "Boot disk size (GiB): 200 GiB\nNumber of Instances: 3"
    )
    item = bom_item(
        _line("GKE Prod Nodes (Compute Engine)", spec, amount="803.00", qty="3"),
        SHEET,
        "line-6",
    )
    assert item.service == "Compute Engine"
    assert item.params == {
        "instance_time_hours": 730,
        "machine_type": "n2-standard-4 (vCPUs: 4, RAM: 16 GB)",
        "boot_disk_size_gib": 200,
        "number_of_instances": 3,
        "sheet_quantity": 3,
        "region": "Dammam (me-central2)",
    }
    assert "803" not in item.model_dump_json()  # the agent never sees the answer


def test_long_labels_keep_their_unit_within_the_key_limit():
    label = "PD Snapshot Data Transfer between Europe and Middle East"
    item = bom_item(
        _line("Snapshots", f"{label}: 129.86 gibibyte\n{label}: 5 gibibyte"), SHEET, "s"
    )
    keys = [k for k in item.params if k.startswith("pd_snapshot")]
    assert len(keys) == 1  # same label twice: spec_fields keeps the last value
    assert keys[0].endswith("_gibibyte") and len(keys[0]) <= 64


@pytest.mark.parametrize(
    "spec, expected",
    [
        (
            "Logging storage amount 100 GiB, Logging retention duration 2 Months",
            {"logging_storage_amount_gib": 100, "logging_retention_duration_months": 2},
        ),
        (
            "3800 GiB total data size, 3% average daily change rate",
            {"total_data_size_gib": 3800, "average_daily_change_rate": 3},
        ),
        (
            "Logging storage amount\n100 GiB, Logging retention duration\n2 Months",
            {"logging_storage_amount_gib": 100, "logging_retention_duration_months": 2},
        ),
    ],
)
def test_free_text_specs_become_calculator_fields(spec, expected):
    params = bom_item(_line("Cloud Logging", spec), SHEET, "x").params
    assert {k: v for k, v in params.items() if k != "region"} == expected


def test_wordy_chunks_of_a_free_text_spec_are_kept_as_spec_lines():
    spec = "Regional LB, Number of forwarding rules\n5, Amount of inbound  and outbound data\n100 GiB"
    params = bom_item(_line("Cloud Load Balancer", spec), SHEET, "lb").params
    assert params["spec_line_1"] == "Regional LB"
    assert params["number_of_forwarding_rules"] == 5
    assert params["amount_of_inbound_and_outbound_data_gib"] == 100


def test_dash_spec_is_excluded():
    assert "no specification" in classify(_line("Cloud Composer", spec="-"))


def test_vm_with_additional_disk_is_priced_as_vm_plus_disk_group():
    spec = (
        "Instance-time: 730 Hours\nMachine type: n2-standard-8\n"
        "Additional disk type: Zonal balanced persistent disk\n"
        "Additional disk size (GiB): 2048 GiB"
    )
    vm, disk = bom_items(_line("App VM", spec, qty="3"), SHEET, "line-4")
    assert vm.service == "Compute Engine" and "additional_disk_type" not in vm.params
    assert disk.id == "line-4-disk" and disk.service == "Hyperdisk and Persistent Disk"
    assert disk.params == {
        "disk_type": "Zonal balanced persistent disk",
        "size_gib": 2048,
        "number_of_disks": 3,
        "region": "Dammam (me-central2)",
    }
    gke = (
        "Service type: GKE\nNumber of nodes: 4\nMachine type: n2-standard-8\n"
        "Additional disk type: Regional SSD persistent disk\n"
        "Additional disk size (GiB) per node: 200 GiB"
    )
    _, gke_disk = bom_items(_line("Prod GKE (Kubernetes Engine)", gke), SHEET, "line-9")
    assert gke_disk.params["number_of_disks"] == 4
    assert gke_disk.params["disk_type"] == "Regional SSD persistent disk"


def test_node_disks_are_prorated_by_node_usage_hours():
    # Camion Dev GKE: 2 nodes x 160 h; the sheet's $111.12 = the disks billed
    # for 160 of 730 hours, as the calculator bills the nodes' boot disks.
    spec = (
        "Service type: GKE\nAdditional disk type: Zonal SSD persistent disk\n"
        "Additional disk size (GiB) per node: 50 GiB\nNode-time (per node): 160 Hours\n"
        "Total number of Nodes: 2\nMachine type: e2-standard-2"
    )
    _, disk = bom_items(_line("Dev GKE (Kubernetes Engine)", spec), SHEET, "g")
    assert disk.params["number_of_disks"] == 2
    assert disk.params["usage_share_of_month"] == pytest.approx(160 / 730, abs=1e-4)
    size_key = next(k for k in disk.params if k.startswith("size"))
    assert disk.params[size_key] == pytest.approx(50 * 160 / 730, abs=0.01)


def test_compound_lines_are_split_into_fields_but_machine_shapes_stay_whole():
    assert split_compound(
        "Global LB, Number of forwarding rules: 5, Amount of inbound and outbound data: 100 GiB"
    ).splitlines() == [
        "Global LB",
        "Number of forwarding rules: 5",
        "Amount of inbound and outbound data: 100 GiB",
    ]
    assert split_compound(
        "Data Transfer within Google Cloud: 500 GiB, Source region: Middle East, "
        "Destination region: North America"
    ).splitlines()[1:] == [
        "Source region: Middle East",
        "Destination region: North America",
    ]
    shape = "Machine type: e2 custom, vCPUs: 2, RAM: 4 GB"
    assert split_compound(shape) == shape
    assert split_compound("Instance-timeL 730 Hours") == "Instance-time: 730 Hours"
    assert split_compound("Capacity BandL Small Capacity Band") == (
        "Capacity Band: Small Capacity Band"
    )


def test_colon_less_spec_lines_are_kept_not_dropped():
    spec = "n2-standard-4\nvCPUs: 4, RAM: 16 GiB\nOS: Windows"
    params = bom_item(_line("App server", spec), SHEET, "x").params
    assert params["spec_line_1"] == "n2-standard-4"
    combined = combine(
        [_result("100.00", [("core", "100.00")]), _result("40.00", [("disk", "40.00")])]
    )
    assert combined.monthly_cost == Decimal("140.00") and len(combined.line_items) == 2
    assert combine([_result("100.00"), _result(None)]).monthly_cost is None


def test_free_text_spec_is_passed_whole():
    item = bom_item(
        _line("Cloud Load Balancer", "Regional LB, 5 rules, 100 GiB processed"),
        SHEET,
        "lb",
    )
    assert item.params["specification"] == "Regional LB, 5 rules, 100 GiB processed"


def _result(cost: str | None, lines: list[tuple[str, str]] = ()) -> ItemResult:
    return ItemResult(
        item_id="i",
        service="Cloud SQL",
        status="priced" if cost else "failed",
        monthly_cost=Decimal(cost) if cost else None,
        line_items=[
            LineItem(
                group="i",
                product="Cloud SQL",
                description=d,
                quantity=Decimal(1),
                region="me-central2",
                service_id="s",
                sku="k",
                price=Decimal(p),
            )
            for d, p in lines
        ],
    )


def test_compare_match_mismatch_and_unpriced():
    line = _line("Cloud SQL (Production)", amount="6750.01")
    assert compare(line, _result("6750.40"), [])["verdict"] == "match"
    mismatch = compare(line, _result("7000.00"), [])
    assert mismatch["verdict"] == "mismatch" and mismatch["difference"] == "249.99"
    assert compare(line, _result(None), [])["verdict"] == "not priced"


def test_compare_recognises_a_licence_split_onto_its_own_sheet_row():
    line = _line("Cloud SQL (Production)", amount="6750.01")
    licence_row = _line(
        "SQL Enterprise License (Production Cloud SQL)", amount="8234.40"
    )
    result = _result(
        "14984.41",
        [
            ("vCPU in Dammam", "6000.01"),
            ("RAM in Dammam", "750.00"),
            ("Licensing Fee for SQL Server Enterprise", "8234.40"),
        ],
    )
    row = compare(line, result, [licence_row])
    assert row["verdict"] == "match (licence on its own sheet row)"
    assert row["licence_row"] == licence_row.name


def test_estate_wide_licence_row_is_reconciled_per_workbook():
    vm = _line("App VM", amount="200.00")
    estate = _line(
        "Windows Server Licensing", "406 vCPU Windows Server Licensing", amount="134.32"
    )
    result = _result(
        "334.32",
        [("N2 core", "200.00"), ("Licensing Fee for Windows Server", "134.32")],
    )
    row = compare(vm, result, [estate])
    assert row["verdict"] == "match (licence on its own sheet row)"
    other = compare(
        vm,
        _result("250.00", [("core", "200.00"), ("Licensing Fee", "50.00")]),
        [estate],
    )
    assert other["verdict"].startswith("match excluding licence")
    check = licence_reconciliation([row, other], [estate])
    assert check == {
        "sheet_licence_rows": ["Windows Server Licensing"],
        "sheet_total": "134.32",
        "agent_licence_skus": "184.32",
        "matches": False,
    }


@pytest.mark.parametrize(
    "name, spec, expected",
    [
        ("Windows Server Licensing", "406 vCPU Windows Server Licensing", True),
        (
            "Dev Red Hat Enterprise Linux (RHEL)",
            "36 vCPU RHEL 8 License for instances",
            True,
        ),
        (
            "App VM",
            "Machine type: n2-standard-4\nOS: Paid: Windows Server License",
            False,
        ),
    ],
)
def test_licence_row_detection(name, spec, expected):
    assert is_licence_row(_line(name, spec)) is expected


def test_mismatch_explained_when_the_sheet_omits_exactly_one_priced_item():
    row = {
        "verdict": "mismatch",
        "sheet": "794.57",
        "agent": "807.91",
        "skus": [
            {
                "description": "Cloud SQL for MySQL: Zonal - vCPU in Dammam",
                "price": "386.024",
            },
            {"description": "Cloud SQL: Backups in Dammam", "price": "12.8"},
        ],
    }
    assert explain_mismatch(row).startswith("hypothesis:")
    assert "Backups in Dammam" in explain_mismatch(row)
    assert (
        explain_mismatch({**row, "agent": "900.00"}) is None
    )  # no single SKU explains it
    assert explain_mismatch({**row, "verdict": "match"}) is None
    # Three SQL Server VMs, each exactly one Windows licence above the agent.
    double = {
        "verdict": "mismatch",
        "sheet": "873.11",
        "agent": "738.79",
        "skus": [
            {"description": "Licensing Fee for Windows Server 2022", "price": "134.32"}
        ],
    }
    assert "twice" in explain_mismatch(double)


def test_mismatch_is_tied_to_the_sheets_own_link_repriced_today():
    results = [
        {
            "file": "k.xlsx",
            "rows": [
                {
                    "line": "Cloud Load Balancing",
                    "verdict": "mismatch",
                    "sheet": "31.05",
                    "agent": "29.20",
                },
                {
                    "line": "Data Transfer",
                    "verdict": "mismatch",
                    "sheet": "100",
                    "agent": "50",
                },
            ],
        }
    ]
    reprice = [
        {
            "file": "k.xlsx",
            "reprice": [
                {
                    "groups": [
                        {"name": "Cloud Load Balancing (Networking)", "total": "29.20"},
                        {"name": "Data Transfer (Networking)", "total": "194.56"},
                    ]
                }
            ],
        }
    ]
    assert cross_check_links(results, reprice) == 1
    lb, transfer = results[0]["rows"]
    assert lb["link_today"]["total"] == "29.20" and "link_today" not in transfer
    assert "stale" in benchmark_rows(results)[0]["reason"]


def test_benchmark_rows_flatten_for_spreadsheet_review():
    results = [
        {
            "file": "a.xlsx",
            "rows": [
                {
                    "line": "VM",
                    "product": "Compute Engine",
                    "verdict": "mismatch",
                    "sheet": "100",
                    "agent": "120",
                    "difference": "20",
                    "assumptions": ["x", "y"],
                    "estimate_url": "u",
                },
                {
                    "line": "F5",
                    "verdict": "excluded",
                    "reason": "third-party licence",
                    "sheet": "9",
                },
            ],
        }
    ]
    first, second = benchmark_rows(results)
    assert first["difference_usd"] == "20" and first["assumptions"] == "x | y"
    assert second["reason"] == "third-party licence" and second["agent_usd"] == ""
    assert set(first) == set(CSV_COLUMNS)


def test_summary_counts_by_product():
    results = [
        {
            "file": "a.xlsx",
            "rows": [
                {
                    "line": "VM",
                    "product": "Compute Engine",
                    "verdict": "match",
                    "sheet": "1",
                    "agent": "1",
                },
                {
                    "line": "DB",
                    "product": "Cloud SQL",
                    "verdict": "mismatch",
                    "sheet": "100",
                    "agent": "120",
                    "difference": "20",
                },
                {
                    "line": "NAT",
                    "product": "Networking",
                    "verdict": "not priced",
                    "sheet": "5",
                    "missing_inputs": ["data_processed"],
                    "error": "needs input",
                },
                {"line": "F5", "verdict": "excluded", "reason": "third-party licence"},
            ],
        }
    ]
    text = summarize_benchmark(results)
    assert "TOTAL" in text and "MISMATCHES" in text and "NOT PRICED" in text
    assert "1 third-party licence" in text
    assert "needs input: ['data_processed']" in text
