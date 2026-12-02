"""Boot / import smoke tests.

Prove that the application assembles correctly regardless of how the code is
organised internally: the app object exists, the modular routers are mounted,
the OpenAPI schema generates, and the no-DB-required endpoints respond.
"""

from __future__ import annotations

# A representative slice of the public surface across the busiest domains.
# (The exhaustive guard lives in test_route_inventory; this list documents the
# critical user-facing flows in a human-readable way.)
_CRITICAL_ROUTES = [
    ("POST", "/api/diana/chat"),
    ("POST", "/api/diana/chat/stream"),
    ("POST", "/chat"),
    ("POST", "/chat/stream"),
    ("GET", "/api/projects"),
    ("POST", "/api/projects"),
    ("POST", "/api/architecture/analyze"),
    ("POST", "/api/rfp/analyze"),
    ("GET", "/api/designer/architectures"),
    ("POST", "/api/agents/chat"),
    ("POST", "/api/agents/chat/stream"),
    ("GET", "/api/agents"),
]

# Routes intentionally removed during the security hardening pass.  The
# Next.js layer owns authentication and mints the JWT consumed by
# ``require_auth_user``; the backend must never expose its own login.
_FORBIDDEN_ROUTES = [
    ("POST", "/api/auth/login"),
    ("POST", "/api/auth/register"),
]

# Modular routers that must stay mounted.
_MODULAR_PREFIXES = ["/api/graphrag", "/api/worldmodel", "/api/agents"]


def _route_pairs(app):
    pairs = set()
    for route in app.routes:
        path = getattr(route, "path", None)
        for method in getattr(route, "methods", None) or []:
            pairs.add((method, path))
    return pairs


def test_app_object_exists(app):
    assert app is not None
    assert app.title


def test_critical_routes_present(app):
    pairs = _route_pairs(app)
    missing = [r for r in _CRITICAL_ROUTES if tuple(r) not in pairs]
    assert not missing, f"Critical routes missing: {missing}"


def test_forbidden_routes_absent(app):
    pairs = _route_pairs(app)
    present = [r for r in _FORBIDDEN_ROUTES if tuple(r) in pairs]
    assert not present, f"Security-removed routes have returned: {present}"


def test_modular_routers_mounted(app):
    paths = {getattr(r, "path", "") for r in app.routes}
    for prefix in _MODULAR_PREFIXES:
        assert any(p.startswith(prefix) for p in paths), f"No routes under {prefix}"


def test_openapi_schema_generates(app):
    schema = app.openapi()
    assert schema["info"]["title"]
    assert schema["paths"], "OpenAPI schema has no paths"


def test_health_endpoint_responds(client):
    resp = client.get("/health")
    assert resp.status_code == 200


def test_root_endpoint_responds(client):
    resp = client.get("/")
    assert resp.status_code in (200, 307, 404)
