"""Contract guard: the full HTTP route inventory must never drift.

This is the primary safety net for the architecture overhaul.  Moving an
endpoint from ``main.py`` into a domain router is allowed; *changing the
path, method, or set of endpoints* is not.  If a refactor adds, removes, or
renames a route this test fails with a precise diff.

To intentionally change the surface (rare), regenerate the baseline:

    .venv/bin/python -m tests.route_inventory > tests/baseline_routes.txt
"""

from __future__ import annotations

import os

from tests.route_inventory import collect_routes

_BASELINE_PATH = os.path.join(os.path.dirname(__file__), "baseline_routes.txt")


def _load_baseline() -> list[str]:
    with open(_BASELINE_PATH, "r", encoding="utf-8") as fh:
        return [line.rstrip("\n") for line in fh if line.strip()]


def test_route_inventory_matches_baseline(app):
    current = collect_routes(app)
    baseline = _load_baseline()

    current_set = set(current)
    baseline_set = set(baseline)

    added = sorted(current_set - baseline_set)
    removed = sorted(baseline_set - current_set)

    assert not added and not removed, (
        "HTTP route inventory drifted from baseline.\n"
        f"  ADDED ({len(added)}):\n    " + "\n    ".join(added) + "\n"
        f"  REMOVED ({len(removed)}):\n    " + "\n    ".join(removed) + "\n"
        "If this change is intentional, regenerate tests/baseline_routes.txt."
    )


def test_route_count_is_stable(app):
    # Cheap canary independent of the set-diff above.
    assert len(collect_routes(app)) == len(_load_baseline())
