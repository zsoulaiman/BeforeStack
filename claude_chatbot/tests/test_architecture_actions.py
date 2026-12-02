"""Golden-scenario tests for the architecture action parser + validator.

These guard the AI output pipeline: malformed actions must be reported (not
silently dropped), hallucinated service keys must be flagged, and broken
graphs (orphans, dangling connections, duplicate keys) must be caught before
the UI renders them.
"""

from __future__ import annotations

from architecture_actions import (
    actions_from_canvas,
    allowed_keys_for,
    base_service_key,
    parse_actions,
    validate_architecture,
    validation_markdown,
)


def _svc(key: str, cluster: str = "Compute", label: str | None = None) -> str:
    return (
        f'<action>{{"type":"service","key":"{key}","label":"{label or key}",'
        f'"cluster":"{cluster}","spec":"test spec"}}</action>'
    )


def _conn(src: str, dst: str) -> str:
    return f'<action>{{"type":"connection","from":"{src}","to":"{dst}","label":"flow"}}</action>'


# ---------------------------------------------------------------------------
# Parsing
# ---------------------------------------------------------------------------


def test_parse_valid_actions():
    text = (
        _svc("cloud_run")
        + _conn("cloud_run", "cloud_sql")
        + _svc("cloud_sql", "Database")
    )
    actions, errors = parse_actions(text)
    assert len(actions) == 3
    assert errors == []


def test_parse_reports_malformed_json_instead_of_dropping():
    text = (
        _svc("cloud_run")
        + "<action>{broken json,}</action>"
        + _svc("cloud_sql", "Database")
    )
    actions, errors = parse_actions(text)
    assert len(actions) == 2
    assert len(errors) == 1
    assert "broken json" in errors[0]


def test_parse_handles_empty_and_non_object():
    text = "<action></action><action>[1,2]</action>"
    actions, errors = parse_actions(text)
    assert actions == []
    assert len(errors) == 1  # empty block skipped silently, array reported


# ---------------------------------------------------------------------------
# Service key knowledge
# ---------------------------------------------------------------------------


def test_base_service_key_strips_uniqueness_suffixes():
    assert base_service_key("cloud_sql_primary") == "cloud_sql"
    assert base_service_key("cloud_sql_dr") == "cloud_sql"
    assert base_service_key("compute_engine_sql_replica") == "compute_engine"
    assert base_service_key("cloud_storage_backup") == "cloud_storage"


def test_allowed_keys_include_external_and_source_systems():
    keys = allowed_keys_for("gcp")
    assert "payment_gateway" in keys  # external systems are valid nodes
    assert "oracle" in keys  # migration source systems are valid nodes
    assert "vertex_ai_search" in keys  # search is expressible
    assert "cloud_monitoring" in keys


# ---------------------------------------------------------------------------
# Validation: golden scenarios
# ---------------------------------------------------------------------------


def test_valid_architecture_passes():
    text = (
        _svc("cloud_cdn", "Networking")
        + _svc("cloud_run")
        + _svc("cloud_sql", "Database")
        + _svc("cloud_armor", "Security")  # intentionally unconnected
        + _svc("cloud_monitoring", "Operations")  # intentionally unconnected
        + _conn("cloud_cdn", "cloud_run")
        + _conn("cloud_run", "cloud_sql")
    )
    actions, errors = parse_actions(text)
    report = validate_architecture(actions, provider="gcp", parse_errors=errors)
    assert report.ok, report.issues
    assert report.service_count == 5
    assert report.connection_count == 2


def test_hallucinated_service_key_is_flagged():
    # "cloud_sql_for_oracle" does not exist on GCP — the live-review trap.
    text = (
        _svc("cloud_sql_for_oracle", "Database")
        + _svc("cloud_run")
        + _conn("cloud_run", "cloud_sql_for_oracle")
    )
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert not report.ok
    assert any("cloud_sql_for_oracle" in s for s in report.unknown_services)


def test_orphan_service_is_flagged():
    # The exact defect observed live: an unconnected Cloud SQL node.
    text = (
        _svc("cloud_run")
        + _svc("cloud_sql", "Database")
        + _conn("cloud_run", "memorystore")
        + _svc("memorystore", "Database")
    )
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert "cloud_sql" in report.orphan_services


def test_security_and_operations_clusters_may_be_unconnected():
    text = (
        _svc("cloud_run")
        + _svc("cloud_sql", "Database")
        + _conn("cloud_run", "cloud_sql")
        + _svc("secret_manager", "Security & Identity")
        + _svc("cloud_logging", "Observability")
    )
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert report.orphan_services == []
    assert report.ok


def test_connection_to_missing_service_is_flagged():
    text = _svc("cloud_run") + _conn("cloud_run", "nonexistent_service")
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert any("nonexistent_service" in issue for issue in report.broken_connections)


def test_duplicate_keys_are_flagged():
    text = (
        _svc("cloud_sql", "Database")
        + _svc("cloud_sql", "Database")
        + _svc("cloud_run")
        + _conn("cloud_run", "cloud_sql")
    )
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert "cloud_sql" in report.duplicate_keys


def test_multi_region_dr_suffixes_are_valid_keys():
    # Multi-region designs use _dr suffixed keys; they must not be flagged.
    text = (
        _svc("cloud_sql_primary", "Database")
        + _svc("cloud_sql_dr", "Database")
        + _svc("cloud_run")
        + _conn("cloud_run", "cloud_sql_primary")
        + _conn("cloud_sql_primary", "cloud_sql_dr")
    )
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert report.ok, report.issues


# ---------------------------------------------------------------------------
# Canvas validation (designer Validate tab path)
# ---------------------------------------------------------------------------


def _shape(shape_id: str, name: str, category: str = "Compute") -> dict:
    return {
        "id": shape_id,
        "type": "cloud-icon",
        "cloudIcon": {"name": name, "category": category},
        "x": 0,
        "y": 0,
    }


def test_actions_from_canvas_maps_ids_to_keys():
    shapes = [
        _shape("s1", "cloud_run"),
        _shape("s2", "cloud_sql", "Database"),
        {"id": "t1", "type": "text", "text": "note"},  # non-service shape ignored
    ]
    connections = [{"from": "s1", "to": "s2"}]
    actions = actions_from_canvas(shapes, connections)
    assert {a["key"] for a in actions if a["type"] == "service"} == {
        "cloud_run",
        "cloud_sql",
    }
    conns = [a for a in actions if a["type"] == "connection"]
    assert conns == [{"type": "connection", "from": "cloud_run", "to": "cloud_sql"}]


def test_actions_from_canvas_uniquifies_repeated_services():
    shapes = [_shape("s1", "compute_engine"), _shape("s2", "compute_engine")]
    actions = actions_from_canvas(shapes, [])
    keys = [a["key"] for a in actions]
    assert keys == ["compute_engine", "compute_engine_2"]


def test_canvas_orphan_detected_with_trusted_keys():
    shapes = [
        _shape("s1", "cloud_run"),
        _shape("s2", "cloud_sql", "Database"),
        _shape("s3", "memorystore", "Database"),  # orphan: never connected
    ]
    connections = [{"from": "s1", "to": "s2"}]
    actions = actions_from_canvas(shapes, connections)
    report = validate_architecture(actions, provider="gcp", trust_service_keys=True)
    assert report.orphan_services == ["memorystore"]
    # Palette-sourced keys are trusted: AWS-style names must not be "unknown".
    aws_actions = actions_from_canvas(
        [_shape("a1", "API-Gateway"), _shape("a2", "Lambda")],
        [{"from": "a1", "to": "a2"}],
    )
    aws_report = validate_architecture(
        aws_actions, provider="gcp", trust_service_keys=True
    )
    assert aws_report.unknown_services == []


# ---------------------------------------------------------------------------
# Markdown rendering
# ---------------------------------------------------------------------------


def test_validation_markdown_ok_and_failure_paths():
    good = validate_architecture(
        parse_actions(
            _svc("cloud_run")
            + _svc("cloud_sql", "Database")
            + _conn("cloud_run", "cloud_sql")
        )[0]
    )
    md = validation_markdown(good)
    assert "Design Validation" in md and "passed" in md

    bad = validate_architecture(parse_actions(_svc("fake_service_xyz"))[0])
    md_bad = validation_markdown(bad)
    assert "Design Validation" in md_bad and "fake_service_xyz" in md_bad


# ---------------------------------------------------------------------------
# Convention-based breadth: GCP/AWS/Azure have hundreds of services, so a
# real-but-uncatalogued key must be accepted (non-blocking), not rejected as a
# hallucination — while malformed keys and impossible variants stay hard errors.
# ---------------------------------------------------------------------------


def test_uncatalogued_real_service_is_accepted_non_blocking():
    text = (
        _svc("cloud_run")
        + _svc("cloud_healthcare_api", "Compute")
        + _conn("cloud_run", "cloud_healthcare_api")
    )
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert report.ok, report.issues  # uncatalogued != failure
    assert "cloud_healthcare_api" not in report.unknown_services
    assert "cloud_healthcare_api" in report.unverified_services


def test_breadth_long_tail_services_are_not_hallucinations():
    # An uncatalogued-but-real service for each provider must not be flagged as
    # an unknown/hallucinated key.
    for prov, anchor, tail in [
        ("gcp", "cloud_run", "cloud_healthcare_api"),
        ("aws", "lambda", "elastic_disaster_recovery"),
        ("azure", "azure_functions", "azure_digital_twins"),
    ]:
        text = _svc(anchor) + _svc(tail, "Compute") + _conn(anchor, tail)
        actions, _ = parse_actions(text)
        report = validate_architecture(actions, provider=prov)
        assert report.unknown_services == [], (prov, report.unknown_services)
        assert tail in report.unverified_services, (prov, tail)
        assert report.ok, (prov, report.issues)


def test_unverified_services_surface_as_info_note():
    text = (
        _svc("cloud_run")
        + _svc("cloud_quantum_xyz", "Compute")
        + _conn("cloud_run", "cloud_quantum_xyz")
    )
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert report.ok
    md = validation_markdown(report)
    assert "cloud_quantum_xyz" in md and "not in the built-in catalog" in md


def test_malformed_service_key_is_still_a_hard_error():
    # Garbage keys (leading digit / symbols) are not plausible services.
    text = _svc("123_not::valid", "Compute")
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert any("123_not" in k for k in report.unknown_services)
    assert "123_not::valid" not in report.unverified_services


def test_impossible_variant_still_flagged_even_with_breadth():
    # cloud_sql_for_oracle resolves to a real base (cloud_sql) but is impossible;
    # it must remain a hard error, never silently "unverified".
    text = (
        _svc("cloud_run")
        + _svc("cloud_sql_for_oracle", "Database")
        + _conn("cloud_run", "cloud_sql_for_oracle")
    )
    actions, _ = parse_actions(text)
    report = validate_architecture(actions, provider="gcp")
    assert not report.ok
    assert "cloud_sql_for_oracle" in report.unknown_services
    assert "cloud_sql_for_oracle" not in report.unverified_services
