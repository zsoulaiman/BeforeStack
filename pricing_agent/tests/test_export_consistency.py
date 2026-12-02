"""The CSV export lags the screen after the last change (observed live)."""

from __future__ import annotations

from decimal import Decimal

import pytest

from pricing_agent import agent as agent_module
from pricing_agent.agent import _export_consistent


class LaggingSession:
    """First exports still reflect the calculator's default region (Iowa)."""

    def __init__(self, stale_exports: int, golden_csv: str) -> None:
        self._stale = stale_exports
        self._golden = golden_csv
        self.exports = 0

    async def settle(self) -> None:
        return None

    async def ui_total(self) -> Decimal:
        return Decimal("1435.98")

    async def export_csv(self) -> str:
        self.exports += 1
        if self.exports <= self._stale:
            return self._golden.replace("1435.9808", "1098.968").replace(
                "582.87872", "245.86592"
            )
        return self._golden


@pytest.fixture(autouse=True)
def _no_sleep(monkeypatch):
    async def instant(_seconds: float) -> None:
        return None

    monkeypatch.setattr(agent_module.asyncio, "sleep", instant)


async def test_retries_until_csv_matches_screen(golden_csv):
    session = LaggingSession(stale_exports=2, golden_csv=golden_csv)
    export, ui_total = await _export_consistent(session, attempts=6)  # type: ignore[arg-type]
    assert session.exports == 3
    assert export.total == Decimal("1435.9808") and ui_total == Decimal("1435.98")


async def test_gives_up_and_returns_last_export_for_reconciliation_to_reject(
    golden_csv,
):
    session = LaggingSession(stale_exports=99, golden_csv=golden_csv)
    export, ui_total = await _export_consistent(session, attempts=3)  # type: ignore[arg-type]
    assert session.exports == 3
    assert export.total == Decimal("1098.968") and ui_total == Decimal("1435.98")


async def test_rejects_zero_attempts(golden_csv):
    with pytest.raises(ValueError):
        await _export_consistent(LaggingSession(0, golden_csv), attempts=0)  # type: ignore[arg-type]
