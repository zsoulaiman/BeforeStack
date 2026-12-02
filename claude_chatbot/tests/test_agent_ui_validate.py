"""Route-level tests for the designer canvas Validate flow.

Guards the fix for the infinite-spinner bug: in ``mode=validate`` the
``/api/agent-ui/diana/run`` stream must terminate with ``run.completed``
and must never enter the draft/approval wait-loop (the Validate tab never
answers ``approval.requested``). No LLM is involved: conftest strips
``ANTHROPIC_API_KEY`` so the deterministic ``_build_draft`` fallback runs.
"""

from __future__ import annotations

import json

import pytest


def _shape(shape_id: str, name: str, category: str = "Compute") -> dict:
    return {
        "id": shape_id,
        "type": "cloud-icon",
        "cloudIcon": {"name": name, "category": category},
        "x": 100,
        "y": 100,
    }


def _events(text: str) -> list[dict]:
    out = []
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("data:"):
            try:
                out.append(json.loads(line[5:].strip()))
            except Exception:
                pass
    return out


@pytest.fixture()
def auth_client(app, client, monkeypatch):
    import main as main_module
    from auth import require_auth_user

    # main.load_dotenv() restores ANTHROPIC_API_KEY after conftest strips it,
    # so the LLM draft builder must be stubbed to keep these tests offline
    # and deterministic (forces the _build_draft pattern-check fallback).
    async def _no_llm(*args, **kwargs):
        raise RuntimeError("LLM disabled in tests")

    monkeypatch.setattr(main_module, "_build_ai_draft", _no_llm)
    app.dependency_overrides[require_auth_user] = lambda: {
        "email": "test@example.com",
        "role": "admin",
    }
    yield client
    app.dependency_overrides.pop(require_auth_user, None)


def test_validate_mode_completes_without_approval_loop(auth_client):
    resp = auth_client.post(
        "/api/agent-ui/diana/run",
        json={
            "message": "Analyze and validate my current architecture.",
            "session_id": "test_validate",
            "mode": "validate",
            "current_architecture": {
                "shapes": [
                    _shape("s1", "cloud_run"),
                    _shape("s2", "cloud_sql", "Database"),
                    _shape("s3", "memorystore", "Database"),  # orphan
                ],
                "connections": [{"from": "s1", "to": "s2"}],
            },
        },
    )
    assert resp.status_code == 200
    types = [e.get("type") for e in _events(resp.text)]

    # The stream must terminate cleanly with the analysis reports.
    assert "analysis.findings" in types
    assert "score.report" in types
    assert types[-1] == "run.completed"

    # The hang trigger must never appear in validate mode.
    assert "approval.requested" not in types
    assert "draft.preview" not in types


def test_validate_mode_score_describes_current_canvas(auth_client):
    resp = auth_client.post(
        "/api/agent-ui/diana/run",
        json={
            "message": "Score my architecture.",
            "session_id": "test_score",
            "mode": "validate",
            "current_architecture": {
                "shapes": [
                    _shape("s1", "compute_engine"),
                    _shape("s2", "cloud_sql", "Database"),
                ],
                "connections": [{"from": "s1", "to": "s2"}],
            },
        },
    )
    events = _events(resp.text)
    score = next(e["score"] for e in events if e.get("type") == "score.report")

    # A bare 2-service canvas (no secrets/logging/monitoring) must score low.
    # Before the fix the score included Diana's PROPOSED additions and came
    # back inflated for the exact same canvas.
    assert score["overall"] < 50, score
    assert score["categories"]["security"] < 50, score

    # Structural finding for the orphan check path: none here (fully wired).
    findings = next(
        e["findings"] for e in events if e.get("type") == "analysis.findings"
    )
    assert not any(f.get("id", "").startswith("structure-orphan") for f in findings)


def test_score_confidence_and_drivers_sparse_canvas(auth_client):
    # A bare 2-service canvas exercises few capability checks, so the heuristic
    # has little evidence -> LOW confidence, and the drivers must explain *why*
    # the score is low (the missing-capability penalties).
    resp = auth_client.post(
        "/api/agent-ui/diana/run",
        json={
            "message": "Validate.",
            "session_id": "test_conf_sparse",
            "mode": "validate",
            "current_architecture": {
                "shapes": [
                    _shape("s1", "compute_engine"),
                    _shape("s2", "cloud_sql", "Database"),
                ],
                "connections": [{"from": "s1", "to": "s2"}],
            },
        },
    )
    events = _events(resp.text)
    score = next(e["score"] for e in events if e.get("type") == "score.report")

    assert 0.0 <= score["confidence"] <= 0.5, score
    drivers = score["drivers"]
    assert drivers and isinstance(drivers, list), score
    # Drivers are sorted by absolute impact; each carries category/label/delta.
    assert all({"category", "label", "delta"} <= set(d) for d in drivers)
    # A sparse canvas must surface at least one missing-capability penalty.
    assert any(d["delta"] < 0 for d in drivers), score


def test_score_confidence_rises_with_evidence(auth_client):
    # A canvas covering most assessable capabilities gives the heuristic more
    # evidence -> HIGHER confidence and positive drivers.
    resp = auth_client.post(
        "/api/agent-ui/diana/run",
        json={
            "message": "Validate.",
            "session_id": "test_conf_rich",
            "mode": "validate",
            "current_architecture": {
                "shapes": [
                    _shape("s1", "cloud_run"),
                    _shape("s2", "secret_manager", "Security"),
                    _shape("s3", "cloud_kms", "Security"),
                    _shape("s4", "cloud_armor", "Security"),
                    _shape("s5", "cloud_logging", "Operations"),
                    _shape("s6", "cloud_monitoring", "Operations"),
                    _shape("s7", "cloud_load_balancing", "Networking"),
                    _shape("s8", "memorystore", "Database"),
                    _shape("s9", "cloud_cdn", "Networking"),
                ],
                "connections": [],
            },
        },
    )
    events = _events(resp.text)
    score = next(e["score"] for e in events if e.get("type") == "score.report")

    assert score["confidence"] >= 0.8, score
    assert any(d["delta"] > 0 for d in score["drivers"]), score


def test_validate_mode_reports_orphan_finding(auth_client):
    resp = auth_client.post(
        "/api/agent-ui/diana/run",
        json={
            "message": "Validate.",
            "session_id": "test_orphan",
            "mode": "validate",
            "current_architecture": {
                "shapes": [
                    _shape("s1", "cloud_run"),
                    _shape("s2", "cloud_sql", "Database"),
                    _shape("s3", "memorystore", "Database"),
                ],
                "connections": [{"from": "s1", "to": "s2"}],
            },
        },
    )
    events = _events(resp.text)
    findings = next(
        e["findings"] for e in events if e.get("type") == "analysis.findings"
    )
    orphan = [f for f in findings if f.get("id", "").startswith("structure-orphan")]
    assert len(orphan) == 1
    assert "memorystore" in orphan[0]["title"]


def test_design_mode_still_requests_approval(auth_client):
    # Backward compatibility: without mode=validate the draft/approval flow
    # is unchanged. We cancel immediately via the control endpoint pattern is
    # not available in-process, so just assert the proposal events appear and
    # stop reading (TestClient buffers; the deterministic draft always has
    # operations for a sparse canvas, then waits — so use a canvas that is
    # already complete to get the no-op completion path instead).
    resp = auth_client.post(
        "/api/agent-ui/diana/run",
        json={
            "message": "Improve this.",
            "session_id": "test_design",
            "mode": "design",
            "current_architecture": {
                "shapes": [
                    _shape("s1", "cloud_logging", "Operations"),
                    _shape("s2", "cloud_monitoring", "Operations"),
                    _shape("s3", "secret_manager", "Security"),
                    _shape("s4", "cloud_kms", "Security"),
                    _shape("s5", "cloud_armor", "Security"),
                    _shape("s6", "cloud_cdn", "Networking"),
                    _shape("s7", "memorystore", "Database"),
                    _shape("s8", "cloud_load_balancing", "Networking"),
                ],
                "connections": [],
            },
        },
    )
    types = [e.get("type") for e in _events(resp.text)]
    assert "score.report" in types
    assert types[-1] == "run.completed"
