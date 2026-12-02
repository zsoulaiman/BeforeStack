"""Epic G — Terraform / IaC skill (offline).

Covers rendering the World Model to deployable IaC and closing the loop:

* G1 — `generate_terraform`: World Model services/connections → a valid `.tf`
  set (providers/variables/resources/outputs), with the discovery key
  convention (`compute_engine_web_01`) resolving to the right resource type and
  unmapped keys producing valid stubs.
* G2 — `validate_hcl`: offline structural validation (brace/quote/comment-aware)
  + the `terraform` CLI path reporting `not_configured` when unavailable.
* G3 — `detect_drift`: desired (World Model) vs current (`.tf`) added/removed/
  changed.
* The op-dispatched `terraform` tool executor over inline + persisted World Model.
"""

from __future__ import annotations

import json

from services.terraform import (
    combined_hcl,
    detect_drift,
    diff_text,
    execute_terraform,
    generate_terraform,
    run_terraform_cli,
    terraform_cli_available,
    validate_hcl,
)
from services.terraform.cost import infracost_available, run_infracost
from services.terraform.security import run_security, tf_security_enabled


class _FakeRepo:
    def __init__(self, store=None):
        self.store = store or {}

    def load(self, session_id):
        default = {"services": [], "connections": [], "description": "", "history": []}
        return json.loads(json.dumps(self.store.get(session_id, default)))

    def save(self, session_id, arch):
        self.store[session_id] = json.loads(json.dumps(arch))


_SERVICES = [
    {"key": "compute_engine_web_01", "serviceKey": "compute_engine", "label": "web-01", "cluster": "App"},
    {"key": "cloud_sql_primary", "serviceKey": "cloud_sql", "label": "db", "cluster": "Data"},
]
_CONNS = [{"from": "compute_engine_web_01", "to": "cloud_sql_primary", "label": "TCP/5432"}]


# ===========================================================================
# G1 — generate
# ===========================================================================


def test_generate_emits_full_tf_set():
    out = generate_terraform(_SERVICES, _CONNS, provider="gcp")
    files = out["files"]
    assert set(files) == {"providers.tf", "variables.tf", "main.tf", "outputs.tf"}
    assert 'provider "google"' in files["providers.tf"]
    assert 'variable "project_id"' in files["variables.tf"]
    assert out["summary"]["resource_count"] == 2
    assert out["summary"]["connection_count"] == 1


def test_generate_resolves_resource_types_incl_discovery_suffix():
    out = generate_terraform(_SERVICES, _CONNS)
    addrs = {r["address"] for r in out["resources"]}
    assert "google_compute_instance.compute_engine_web_01" in addrs
    assert "google_sql_database_instance.cloud_sql_primary" in addrs
    assert all(r["resolved"] for r in out["resources"])
    # outputs: one per resource
    assert files_output_count(out["files"]["outputs.tf"]) == 2


def files_output_count(outputs_tf: str) -> int:
    return sum(1 for line in outputs_tf.splitlines() if line.startswith("output "))


def test_generate_unmapped_key_is_valid_stub():
    out = generate_terraform([{"key": "totally_unknown_thing"}])
    assert out["unresolved"] == ["totally_unknown_thing"]
    # Still produces a resource and still valid HCL.
    assert out["summary"]["resource_count"] == 1
    assert validate_hcl(out["files"])["ok"]


def test_generated_hcl_passes_validator_roundtrip():
    out = generate_terraform(_SERVICES, _CONNS)
    report = validate_hcl(out["files"])
    assert report["ok"], report["errors"]
    assert report["resource_count"] == 2
    # combined document also valid
    assert validate_hcl(combined_hcl(out["files"]))["ok"]


def test_generate_aws_provider():
    out = generate_terraform([{"key": "ec2_app", "serviceKey": "ec2"}], provider="aws")
    assert 'provider "aws"' in out["files"]["providers.tf"]
    assert "aws_instance.ec2_app" in {r["address"] for r in out["resources"]}


def test_diff_text_reports_changes():
    a = generate_terraform([_SERVICES[0]])
    b = generate_terraform(_SERVICES)
    d = diff_text(combined_hcl(a["files"]), combined_hcl(b["files"]))
    assert "cloud_sql_primary" in d and d.startswith("---")


# ===========================================================================
# G2 — validate
# ===========================================================================


def test_validate_good_hcl():
    hcl = 'resource "google_pubsub_topic" "t" {\n  name = "t"\n}\n'
    report = validate_hcl(hcl)
    assert report["ok"] and report["resource_count"] == 1


def test_validate_unbalanced_braces():
    hcl = 'resource "google_pubsub_topic" "t" {\n  name = "t"\n'  # missing close
    report = validate_hcl(hcl)
    assert not report["ok"]
    assert any("brace" in e for e in report["errors"])


def test_validate_ignores_braces_in_strings_and_comments():
    hcl = (
        'resource "google_storage_bucket" "b" {\n'
        '  name = "x-${var.project_id}"   # a comment with a } brace\n'
        "}\n"
    )
    assert validate_hcl(hcl)["ok"]


def test_validate_flags_malformed_resource_header():
    hcl = 'resource "onlytype" {\n}\n'  # missing name label
    report = validate_hcl(hcl)
    assert not report["ok"]
    assert any("malformed" in e or "name" in e for e in report["errors"])


def test_validate_empty_is_not_ok():
    report = validate_hcl("")
    assert not report["ok"]


def test_terraform_cli_not_configured_by_default():
    assert terraform_cli_available() is False
    res = run_terraform_cli({"main.tf": 'resource "x" "y" {}\n'})
    assert res["mode"] == "not_configured"


# ===========================================================================
# G3 — drift
# ===========================================================================


def test_drift_in_sync_when_existing_matches_generated():
    gen = generate_terraform(_SERVICES, _CONNS)
    drift = detect_drift(_SERVICES, _CONNS, gen["files"]["main.tf"])
    assert drift["in_sync"]
    assert drift["added"] == [] and drift["removed"] == [] and drift["changed"] == []


def test_drift_detects_added_and_removed():
    # Existing .tf only has the web instance + an orphan not in the World Model.
    existing = (
        'resource "google_compute_instance" "compute_engine_web_01" {\n'
        "  name = \"web-01\"\n  machine_type = var.machine_type\n  zone = var.zone\n\n"
        "  boot_disk {\n    initialize_params {\n      image = \"debian-cloud/debian-12\"\n    }\n  }\n\n"
        "  network_interface {\n    network = \"default\"\n    access_config {}\n  }\n\n"
        "  labels = {\n    cluster = \"app\"\n  }\n}\n\n"
        'resource "google_storage_bucket" "orphan_bucket" {\n  name = "orphan"\n}\n'
    )
    drift = detect_drift(_SERVICES, _CONNS, existing)
    assert "google_sql_database_instance.cloud_sql_primary" in drift["added"]
    assert "google_storage_bucket.orphan_bucket" in drift["removed"]
    assert not drift["in_sync"]


def test_drift_detects_changed_body():
    existing = (
        'resource "google_compute_instance" "compute_engine_web_01" {\n'
        '  machine_type = "e2-micro"\n}\n'
        'resource "google_sql_database_instance" "cloud_sql_primary" {\n'
        '  database_version = "MYSQL_8_0"\n}\n'
    )
    drift = detect_drift(_SERVICES, _CONNS, existing)
    assert "google_compute_instance.compute_engine_web_01" in drift["changed"]


# ===========================================================================
# terraform tool executor
# ===========================================================================


def test_tool_generate_inline():
    out = json.loads(
        execute_terraform(None, None, {"op": "generate", "services": _SERVICES, "connections": _CONNS})
    )
    assert out["op"] == "generate"
    assert out["summary"]["resource_count"] == 2
    assert "main.tf" in out["files"]


def test_tool_generate_from_persisted_world_model():
    repo = _FakeRepo({"s1": {"services": _SERVICES, "connections": _CONNS}})
    out = json.loads(execute_terraform(repo, "s1", {"op": "generate"}))
    assert out["summary"]["resource_count"] == 2


def test_tool_generate_without_world_model_errors():
    out = json.loads(execute_terraform(None, None, {"op": "generate"}))
    assert "error" in out


def test_tool_validate_op():
    out = json.loads(execute_terraform(None, None, {"op": "validate", "services": _SERVICES}))
    assert out["op"] == "validate" and out["ok"]


def test_tool_plan_lists_creates():
    out = json.loads(execute_terraform(None, None, {"op": "plan", "services": _SERVICES}))
    assert out["op"] == "plan"
    assert len(out["to_add"]) == 2 and out["to_remove"] == []


def test_tool_drift_op():
    gen = generate_terraform(_SERVICES, _CONNS)
    out = json.loads(
        execute_terraform(
            None,
            None,
            {"op": "drift", "services": _SERVICES, "connections": _CONNS, "existing_hcl": gen["files"]["main.tf"]},
        )
    )
    assert out["op"] == "drift" and out["in_sync"]


def test_tool_drift_requires_existing_hcl():
    out = json.loads(execute_terraform(None, None, {"op": "drift", "services": _SERVICES}))
    assert "error" in out


def test_tool_unknown_op():
    out = json.loads(execute_terraform(None, None, {"op": "frobnicate", "services": _SERVICES}))
    assert "error" in out


# ===========================================================================
# Bundle B — cost (Infracost) + security (Checkov/Trivy): opt-in + graceful
# ===========================================================================


def _force_scanners_off(monkeypatch):
    monkeypatch.delenv("DIANA_INFRACOST", raising=False)
    monkeypatch.delenv("DIANA_TF_SECURITY", raising=False)


def test_cost_not_configured_by_default(monkeypatch):
    _force_scanners_off(monkeypatch)
    assert infracost_available() is False
    assert run_infracost({"main.tf": 'resource "x" "y" {}\n'})["mode"] == "not_configured"


def test_security_not_configured_by_default(monkeypatch):
    _force_scanners_off(monkeypatch)
    assert tf_security_enabled() is False
    assert run_security({"main.tf": 'resource "x" "y" {}\n'})["mode"] == "not_configured"


def test_tool_validate_attaches_cost_and_security(monkeypatch):
    _force_scanners_off(monkeypatch)
    out = json.loads(execute_terraform(None, None, {"op": "validate", "services": _SERVICES}))
    assert out["op"] == "validate"
    assert out["cost"]["mode"] == "not_configured"
    assert out["security"]["mode"] == "not_configured"


def test_tool_estimate_op(monkeypatch):
    _force_scanners_off(monkeypatch)
    out = json.loads(execute_terraform(None, None, {"op": "estimate", "services": _SERVICES}))
    assert out["op"] == "estimate" and out["cost"]["mode"] == "not_configured"


def test_tool_scan_op(monkeypatch):
    _force_scanners_off(monkeypatch)
    out = json.loads(execute_terraform(None, None, {"op": "scan", "services": _SERVICES}))
    assert out["op"] == "scan" and out["security"]["mode"] == "not_configured"


def test_tool_estimate_requires_input():
    out = json.loads(execute_terraform(None, None, {"op": "estimate"}))
    assert "error" in out


def test_tool_unknown_op_lists_all_ops():
    out = json.loads(execute_terraform(None, None, {"op": "frobnicate"}))
    assert set(out["ops"]) == {"generate", "validate", "plan", "drift", "estimate", "scan"}
