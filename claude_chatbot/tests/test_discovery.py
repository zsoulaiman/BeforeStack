"""Epic E — Design skill & discovery inputs (offline).

Covers the discovery pipeline end to end without a live stack:

* E1 — parse asset-inventory (.xlsx) and network-dependency (.csv/.xlsx)
  artifacts into structured records, with flexible header detection and per-row
  error reporting (malformed rows reported, not fatal).
* E2 — derive application-affinity move-group / wave clusters from a flow
  capture, excluding tooling/infra noise.
* E3 — map discovery (assets + flows + move-groups) to World Model
  services/connections + canvas nodes/edges, persist idempotently, and the
  ``ingest_discovery`` tool executor.
* Routes — the /api/discovery/* endpoints over the real FastAPI app.
"""

from __future__ import annotations

import csv
import io
import json

from services.discovery import (
    apply_to_world_model,
    derive_move_groups,
    discovery_to_world_model,
    drop_tooling_noise,
    execute_ingest_discovery,
    is_tooling_noise,
    parse_asset_inventory,
    parse_network_dependencies,
)
from services.discovery.eda_vm_network import build_graph
from services.discovery.models import Asset, FlowEdge, MoveGroup

# --- fixtures / helpers ------------------------------------------------------


def _xlsx_bytes(headers, rows) -> bytes:
    import openpyxl

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(list(headers))
    for row in rows:
        ws.append(list(row))
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _csv_bytes(headers, rows) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(list(headers))
    for row in rows:
        writer.writerow(list(row))
    return buf.getvalue().encode("utf-8")


class _FakeRepo:
    """In-memory architecture-state repo (copy-on-read, like the real one)."""

    def __init__(self):
        self.store = {}

    def load(self, session_id):
        default = {"services": [], "connections": [], "description": "", "history": []}
        return json.loads(json.dumps(self.store.get(session_id, default)))

    def save(self, session_id, arch):
        self.store[session_id] = json.loads(json.dumps(arch))


_ASSET_HEADERS = ["VM Name", "Operating System", "vCPUs", "Memory (MB)", "Disk (GB)", "IP Address", "Licensing"]
_NET_HEADERS = ["Source", "Destination", "Port", "Protocol", "Process"]


# ===========================================================================
# E1 — asset inventory parsing
# ===========================================================================


def test_parse_asset_inventory_basic_and_units():
    data = _xlsx_bytes(
        _ASSET_HEADERS,
        [
            ["web-01", "Ubuntu 22.04", 4, 8192, 100, "10.0.0.1", "BYOL"],
            ["db-01", "Windows Server 2022", 8, 16384, 500, "10.0.0.3;10.0.0.4", "SQL Standard"],
        ],
    )
    result = parse_asset_inventory(data, filename="inventory.xlsx")
    assert len(result.records) == 2
    assert not result.errors
    web = result.records[0]
    assert web.name == "web-01"
    assert web.cpu_cores == 4
    assert web.memory_gb == 8.0  # 8192 MB normalized to GB
    assert web.storage_gb == 100
    assert web.os == "Ubuntu 22.04"
    db = result.records[1]
    assert db.ip_addresses == ["10.0.0.3", "10.0.0.4"]  # multi-IP split


def test_parse_asset_inventory_reports_malformed_rows():
    data = _xlsx_bytes(
        _ASSET_HEADERS,
        [
            ["web-01", "Ubuntu", 2, 4096, 50, "10.0.0.1", ""],
            ["", "Windows", 2, 4096, 50, "10.0.0.2", ""],  # no machine name
        ],
    )
    result = parse_asset_inventory(data, filename="inventory.xlsx")
    assert len(result.records) == 1
    assert len(result.errors) == 1
    assert result.errors[0]["row"] == 3  # header=1, web-01=2, bad=3
    assert "machine name" in result.errors[0]["error"]


def test_parse_asset_inventory_detects_xlsx_by_magic_bytes():
    data = _xlsx_bytes(_ASSET_HEADERS, [["h1", "Linux", 1, 1024, 10, "1.1.1.1", ""]])
    # No filename -> must sniff the zip magic bytes.
    result = parse_asset_inventory(data)
    assert len(result.records) == 1
    assert result.records[0].memory_gb == 1.0


def test_parse_asset_inventory_empty_is_not_fatal():
    result = parse_asset_inventory(b"", filename="empty.xlsx")
    assert result.records == []
    assert result.warnings  # reported, not raised


# ===========================================================================
# E1 — network dependency parsing
# ===========================================================================


def test_parse_network_dependencies_csv():
    data = _csv_bytes(
        _NET_HEADERS,
        [
            ["app-01", "db-01", "1433", "TCP", "sqlservr"],
            ["web-01", "app-01", "8080", "TCP", "nginx"],
        ],
    )
    result = parse_network_dependencies(data, filename="flows.csv")
    assert len(result.records) == 2
    first = result.records[0]
    assert first.source == "app-01" and first.target == "db-01"
    assert first.port == 1433 and first.protocol == "TCP"


def test_parse_network_dependencies_reports_missing_endpoints():
    data = _csv_bytes(
        _NET_HEADERS,
        [
            ["app-01", "db-01", "1433", "TCP", "sqlservr"],
            ["", "db-01", "443", "TCP", "nginx"],  # missing source
        ],
    )
    result = parse_network_dependencies(data, filename="flows.csv")
    assert len(result.records) == 1
    assert len(result.errors) == 1


def test_parse_network_dependencies_missing_columns_warns():
    data = _csv_bytes(["foo", "bar"], [["a", "b"]])
    result = parse_network_dependencies(data, filename="flows.csv")
    assert result.records == []
    assert result.warnings


# ===========================================================================
# E2 — move-group EDA
# ===========================================================================


def test_is_tooling_noise_by_process_and_port():
    assert is_tooling_noise(FlowEdge("a", "b", process="CrowdStrike Falcon"))
    assert is_tooling_noise(FlowEdge("a", "b", port=53))  # DNS
    assert not is_tooling_noise(FlowEdge("a", "b", port=1433, process="sqlservr"))


def test_drop_tooling_noise_filters():
    edges = [
        FlowEdge("app-01", "db-01", port=1433, process="sqlservr"),
        FlowEdge("app-01", "mon-01", port=161, process="snmp"),  # infra port
        FlowEdge("web-01", "patch-01", process="qualys-agent"),  # tooling process
    ]
    clean = drop_tooling_noise(edges)
    assert len(clean) == 1
    assert clean[0].target == "db-01"


def test_derive_move_groups_two_clusters_excluding_noise():
    edges = [
        FlowEdge("web-01", "app-01", port=8080),
        FlowEdge("app-01", "db-01", port=1433, process="sqlservr"),
        FlowEdge("svc-01", "svc-02", port=9000),
        FlowEdge("app-01", "mon-01", port=161, process="snmp"),  # noise
        FlowEdge("web-01", "patch-01", process="bigfix"),  # noise
    ]
    groups = derive_move_groups(edges)
    assert len(groups) == 2
    biggest = groups[0]
    assert biggest.members == ["app-01", "db-01", "web-01"]
    assert biggest.wave == 1
    # Noise endpoints must not appear in any group.
    all_members = {m for g in groups for m in g.members}
    assert "mon-01" not in all_members
    assert "patch-01" not in all_members


def test_build_graph_accumulates_weight():
    g = build_graph(
        [
            FlowEdge("a", "b", connections=3),
            FlowEdge("a", "b", connections=2),
        ]
    )
    assert g["a"]["b"]["weight"] == 5
    assert g["a"]["b"]["flows"] == 2


# ===========================================================================
# E3 — discovery -> World Model / canvas mapping
# ===========================================================================


def test_discovery_to_world_model_shapes_and_clusters():
    assets = [
        Asset(name="web-01", os="Ubuntu", cpu_cores=4, memory_gb=8.0),
        Asset(name="db-01", os="Windows", cpu_cores=8, memory_gb=16.0),
    ]
    edges = [FlowEdge("web-01", "db-01", port=1433, protocol="tcp")]
    groups = [MoveGroup(id="mg-1", name="web-01 cluster", members=["web-01", "db-01"], wave=1)]

    design = discovery_to_world_model(assets, edges, groups)

    assert len(design["services"]) == 2
    keys = {s["key"] for s in design["services"]}
    assert keys == {"compute_engine_web_01", "compute_engine_db_01"}
    assert all(s["serviceKey"] == "compute_engine" for s in design["services"])
    assert all(s["cluster"] == "web-01 cluster" for s in design["services"])

    assert len(design["connections"]) == 1
    conn = design["connections"][0]
    assert conn["from"] == "compute_engine_web_01"
    assert conn["to"] == "compute_engine_db_01"
    assert conn["label"] == "TCP/1433"

    assert design["nodes"][0]["type"] == "gcpService"
    assert design["nodes"][0]["data"]["serviceKey"] == "compute_engine"
    types = {a["type"] for a in design["canvas_actions"]}
    assert types == {"service", "connection"}


def test_discovery_to_world_model_honors_target_provider():
    # A rehost migration targeting AWS/Azure must land the discovered VM on that
    # cloud's VM service (not always GCP Compute Engine), so the World Model and
    # generated IaC stay consistent with the chosen provider.
    assets = [Asset(name="web-01", os="Ubuntu", cpu_cores=4, memory_gb=8.0)]
    edges = [FlowEdge("web-01", "db-01", port=1433, protocol="tcp")]

    aws = discovery_to_world_model(assets, edges, [], provider="aws")
    assert {s["serviceKey"] for s in aws["services"]} == {"ec2"}
    assert {s["key"] for s in aws["services"]} == {"ec2_web_01", "ec2_db_01"}
    assert aws["nodes"][0]["data"]["provider"] == "aws"
    assert "EC2" in aws["services"][0]["spec"]
    assert aws["connections"][0]["from"] == "ec2_web_01"

    azure = discovery_to_world_model(assets, edges, [], provider="azure")
    assert {s["serviceKey"] for s in azure["services"]} == {"azure_vm"}
    assert "Azure VM" in azure["services"][0]["spec"]


def test_discovery_unknown_provider_falls_back_to_gcp():
    design = discovery_to_world_model([Asset(name="web-01")], [], [], provider="bogus")
    assert design["services"][0]["serviceKey"] == "compute_engine"


def test_execute_ingest_discovery_honors_provider():
    repo = _FakeRepo()
    out = json.loads(
        execute_ingest_discovery(
            repo,
            "s1",
            {
                "provider": "aws",
                "assets": [{"name": "web-01", "cpu_cores": 4}],
                "edges": [{"source": "web-01", "target": "db-01", "port": 1433}],
            },
        )
    )
    assert out["persisted"]["status"] == "ok"
    assert {s["serviceKey"] for s in repo.store["s1"]["services"]} == {"ec2"}


def test_discovery_to_world_model_excludes_noise_connections():
    edges = [
        FlowEdge("web-01", "db-01", port=1433),
        FlowEdge("web-01", "dns-01", port=53),  # infra noise -> no connection
    ]
    design = discovery_to_world_model([], edges, [])
    # dns-01 is reachable only via a noise flow -> not a service, no connection.
    assert len(design["connections"]) == 1
    assert all("dns" not in s["key"] for s in design["services"])


def test_apply_to_world_model_is_idempotent():
    repo = _FakeRepo()
    assets = [Asset(name="web-01", cpu_cores=2)]
    edges = [FlowEdge("web-01", "db-01", port=1433)]
    design = discovery_to_world_model(assets, edges, [])

    r1 = apply_to_world_model(repo, "s1", design["services"], design["connections"])
    assert r1["status"] == "ok"
    n_services, n_conns = r1["services"], r1["connections"]

    r2 = apply_to_world_model(repo, "s1", design["services"], design["connections"])
    assert r2["services"] == n_services  # merged by key, not duplicated
    assert r2["connections"] == n_conns


def test_execute_ingest_discovery_persists_and_summarizes():
    repo = _FakeRepo()
    out = json.loads(
        execute_ingest_discovery(
            repo,
            "s1",
            {
                "assets": [{"name": "web-01", "cpu_cores": 4}],
                "edges": [{"source": "web-01", "target": "db-01", "port": 1433, "protocol": "tcp"}],
            },
        )
    )
    assert out["summary"]["services"] == 2
    assert out["persisted"]["status"] == "ok"
    assert out["move_groups"]  # derived from the edges
    assert any(a["type"] == "connection" for a in out["canvas_actions"])
    # Actually wrote to the repo.
    assert len(repo.store["s1"]["services"]) == 2


def test_execute_ingest_discovery_requires_input():
    out = json.loads(execute_ingest_discovery(_FakeRepo(), "s1", {}))
    assert "error" in out


# ===========================================================================
# Routes — /api/discovery/* over the real app
# ===========================================================================


def test_route_discovery_health(client):
    resp = client.get("/api/discovery/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_route_upload_assets(client):
    data = _xlsx_bytes(
        _ASSET_HEADERS,
        [["web-01", "Ubuntu", 4, 8192, 100, "10.0.0.1", "BYOL"]],
    )
    resp = client.post(
        "/api/discovery/assets",
        files={"file": ("inventory.xlsx", data, "application/octet-stream")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["summary"]["parsed"] == 1
    assert body["records"][0]["name"] == "web-01"


def test_route_upload_network_with_move_groups(client):
    data = _csv_bytes(
        _NET_HEADERS,
        [
            ["web-01", "app-01", "8080", "TCP", "nginx"],
            ["app-01", "db-01", "1433", "TCP", "sqlservr"],
            ["app-01", "mon-01", "161", "UDP", "snmp"],  # noise
        ],
    )
    resp = client.post(
        "/api/discovery/network",
        files={"file": ("flows.csv", data, "text/csv")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["summary"]["parsed"] == 3
    assert body["eda"]["noise_flows"] >= 1
    assert len(body["move_groups"]) >= 1


def test_route_design_maps_without_persist(client):
    payload = {
        "session_id": "test-discovery",
        "assets": [{"name": "web-01", "cpu_cores": 4}],
        "edges": [{"source": "web-01", "target": "db-01", "port": 1433, "protocol": "tcp"}],
        "persist": False,
    }
    resp = client.post("/api/discovery/design", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["services"]) == 2
    assert len(body["connections"]) == 1
    assert body["persisted"] is None
    assert body["move_groups"]  # derived from edges
