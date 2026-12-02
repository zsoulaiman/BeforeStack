from __future__ import annotations

from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture
def configured_yaml() -> str:
    """Accessibility snapshot of the calculator after configuring the golden case."""
    return (FIXTURES / "compute_engine_configured.yml").read_text(encoding="utf-8")


@pytest.fixture
def two_groups_yaml() -> str:
    return (FIXTURES / "two_groups.yml").read_text(encoding="utf-8")


@pytest.fixture
def dialog_yaml() -> str:
    return (FIXTURES / "add_product_dialog.yml").read_text(encoding="utf-8")


@pytest.fixture
def golden_csv() -> str:
    """Real CSV export: 2 x n4-standard-8, Windows, 200 GiB Hyperdisk, Dammam."""
    return (FIXTURES / "estimate_n4_dammam.csv").read_text(encoding="utf-8")
