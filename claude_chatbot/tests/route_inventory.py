"""Canonical FastAPI route inventory.

Single source of truth for the "what endpoints exist" contract used by the
architecture-overhaul safety net (plan ``architecture-overhaul-21e4fe``).

The :func:`collect_routes` helper returns a sorted list of ``"<METHOD> <path>"``
strings.  ``HEAD`` / ``OPTIONS`` are stripped because FastAPI adds them
automatically and they are noise for contract diffing.

Run as a script to (re)generate the committed baseline:

    .venv/bin/python -m tests.route_inventory > tests/baseline_routes.txt
"""

from __future__ import annotations

from typing import List

# Methods auto-added by Starlette/FastAPI that we don't want to track.
_IGNORED_METHODS = {"HEAD", "OPTIONS"}


def collect_routes(app) -> List[str]:
    """Return a sorted, de-duplicated list of ``"<METHOD> <path>"`` rows."""

    rows = set()
    for route in app.routes:
        path = getattr(route, "path", None)
        if not path:
            continue
        methods = sorted(
            m
            for m in (getattr(route, "methods", None) or [])
            if m not in _IGNORED_METHODS
        )
        if not methods:
            # Mounts (e.g. StaticFiles) have no methods; record the path alone.
            rows.add(f"{'MOUNT':6} {path}")
            continue
        for method in methods:
            rows.add(f"{method:6} {path}")
    return sorted(rows)


def render(app) -> str:
    return "\n".join(collect_routes(app)) + "\n"


if __name__ == "__main__":  # pragma: no cover - regeneration helper
    import contextlib
    import io
    import sys

    # ``import main`` prints startup banners to stdout; silence them so the
    # generated baseline contains only route rows.
    with contextlib.redirect_stdout(io.StringIO()):
        import main  # noqa: WPS433  (deliberate late import)

    sys.stdout.write(render(main.app))
