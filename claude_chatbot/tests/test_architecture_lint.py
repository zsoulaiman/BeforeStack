"""Unit tests for ArchitectureValidator.lint (A5 — inline lint + one-click autofix).

Fully offline/deterministic — no app, no LLM, no network.
"""

from __future__ import annotations

from architecture_enhancements import ArchitectureValidator


def _node(node_id: str, service_key: str) -> dict:
    return {"id": node_id, "data": {"serviceKey": service_key, "label": service_key}}


def _ids(report: dict) -> set:
    return {it["id"] for it in report["items"]}


def test_lint_items_have_required_shape():
    report = ArchitectureValidator.lint([_node("n1", "cloud_run")], [], "gcp")
    assert isinstance(report["items"], list) and report["items"]
    for it in report["items"]:
        assert {"id", "severity", "category", "title", "detail", "fix"} <= set(it)
        if it["fix"] is not None:
            assert it["fix"]["action"] == "add_service"
            assert it["fix"]["service_key"] and it["fix"]["label"]


def test_sparse_canvas_flags_autofixable_gaps():
    # A bare compute node is missing secrets, logging, and monitoring — each a
    # high-severity, one-click-fixable finding.
    report = ArchitectureValidator.lint([_node("n1", "cloud_run")], [], "gcp")
    ids = _ids(report)
    assert {"lint-secrets", "lint-logging", "lint-monitoring"} <= ids

    by_id = {it["id"]: it for it in report["items"]}
    assert by_id["lint-secrets"]["fix"]["service_key"] == "secret_manager"
    assert by_id["lint-logging"]["fix"]["service_key"] == "cloud_logging"
    # High-severity items must sort to the front.
    assert report["items"][0]["severity"] == "high"


def test_provider_specific_autofix_service():
    report = ArchitectureValidator.lint([_node("n1", "ec2")], [], "aws")
    by_id = {it["id"]: it for it in report["items"]}
    assert by_id["lint-secrets"]["fix"]["service_key"] == "secrets_manager"
    assert report["provider"] == "aws"


def test_rich_canvas_clears_capability_findings():
    nodes = [
        _node("n1", "cloud_run"),
        _node("n2", "secret_manager"),
        _node("n3", "cloud_kms"),
        _node("n4", "cloud_logging"),
        _node("n5", "cloud_monitoring"),
    ]
    ids = _ids(ArchitectureValidator.lint(nodes, [], "gcp"))
    assert not (
        {"lint-secrets", "lint-kms", "lint-logging", "lint-monitoring"} & ids
    )


def test_public_entry_without_waf_is_flagged_and_fixable():
    nodes = [_node("n1", "cloud_load_balancing"), _node("n2", "cloud_run")]
    report = ArchitectureValidator.lint(nodes, [], "gcp")
    by_id = {it["id"]: it for it in report["items"]}
    assert "lint-waf" in by_id
    assert by_id["lint-waf"]["fix"]["service_key"] == "cloud_armor"

    # Add Cloud Armor and the WAF finding disappears.
    nodes.append(_node("n3", "cloud_armor"))
    assert "lint-waf" not in _ids(ArchitectureValidator.lint(nodes, [], "gcp"))
