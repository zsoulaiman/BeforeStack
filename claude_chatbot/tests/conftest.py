"""Shared fixtures for the backend characterization (safety-net) suite.

These tests guard the architecture overhaul: they prove the public HTTP
contract (every route + method + path) and the import/boot behaviour stay
identical while internals are refactored.

The ``app`` is imported once with stdout silenced (``main`` prints startup
banners) and with ``ANTHROPIC_API_KEY`` removed so no test can accidentally
make a live LLM call.
"""

from __future__ import annotations

import contextlib
import io
import os

import pytest


@pytest.fixture(scope="session")
def app():
    """Import and return the FastAPI app, silencing import-time banners."""

    os.environ.pop("ANTHROPIC_API_KEY", None)
    with contextlib.redirect_stdout(io.StringIO()):
        import main  # noqa: WPS433  (deliberate late import)

    return main.app


@pytest.fixture(scope="session")
def client(app):
    from fastapi.testclient import TestClient

    return TestClient(app, raise_server_exceptions=False)
