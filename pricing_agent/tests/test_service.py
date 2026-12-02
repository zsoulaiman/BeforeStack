"""HTTP service: auth, queueing, workers, caching, crash isolation, recovery."""

from __future__ import annotations

import asyncio
import time
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from pricing_agent.config import Settings
from pricing_agent.jobs import MemoryJobStore
from pricing_agent.models import EstimateRequest, ItemResult, PricingReport
from pricing_agent.service import create_app

TOKEN = "s3cret-token"
AUTH = {"Authorization": f"Bearer {TOKEN}"}
BODY = {
    "items": [
        {"id": "vm", "service": "Compute Engine", "params": {"region": "me-central2"}}
    ]
}


class FakeAgent:
    def __init__(self, outcomes: list[str]) -> None:
        self._outcomes = list(outcomes)
        self.runs = 0

    async def run(self, request: EstimateRequest, on_event=None) -> PricingReport:
        self.runs += 1
        outcome = self._outcomes.pop(0) if self._outcomes else "succeeded"
        if on_event:
            await on_event({"type": "item.started", "item_id": request.items[0].id})
        await asyncio.sleep(0)
        if outcome == "crash":
            raise RuntimeError("browser exploded")
        priced = outcome == "succeeded"
        item = ItemResult(
            item_id=request.items[0].id,
            service=request.items[0].service,
            status="priced" if priced else "failed",
            monthly_cost=Decimal("10.00") if priced else None,
        )
        return PricingReport(
            status=outcome,  # type: ignore[arg-type]
            total_monthly=Decimal("10.00") if priced else None,
            priced_subtotal=Decimal("10.00") if priced else Decimal("0"),
            items=[item],
        )


def _client(
    agent: FakeAgent, store: MemoryJobStore | None = None, **overrides
) -> TestClient:
    settings = Settings(
        PRICING_AGENT_TOKEN=TOKEN, PRICING_REDIS_URL="memory://", **overrides
    )
    app = create_app(settings, store or MemoryJobStore(), agent_factory=lambda _s: agent)  # type: ignore[arg-type,return-value]
    return TestClient(app)


def _wait(client: TestClient, job_id: str, timeout: float = 10.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        body = client.get(f"/v1/estimates/{job_id}", headers=AUTH).json()
        if body["done"]:
            return body
        time.sleep(0.05)
    raise AssertionError(f"job {job_id} did not finish")


@pytest.mark.parametrize(
    "headers", [{}, {"Authorization": "Bearer wrong"}, {"Authorization": TOKEN}]
)
def test_rejects_missing_or_wrong_token(headers):
    with _client(FakeAgent([])) as client:
        assert (
            client.post("/v1/estimates", json=BODY, headers=headers).status_code == 401
        )
        assert client.get("/v1/estimates/x", headers=headers).status_code == 401


def test_rejects_everything_when_no_token_is_configured():
    app = create_app(
        Settings(PRICING_REDIS_URL="memory://"),
        MemoryJobStore(),
        agent_factory=lambda _s: FakeAgent([]),
    )  # type: ignore[arg-type,return-value]
    with TestClient(app) as client:
        assert client.post("/v1/estimates", json=BODY, headers=AUTH).status_code == 401


def test_submit_run_and_fetch_report_then_serve_from_cache():
    agent = FakeAgent(["succeeded"])
    with _client(agent) as client:
        submitted = client.post("/v1/estimates", json=BODY, headers=AUTH)
        assert submitted.status_code == 202 and submitted.json()["status"] == "queued"
        done = _wait(client, submitted.json()["job_id"])
        assert done["status"] == "succeeded"
        assert done["report"]["total_monthly"] == "10.00"
        assert [e["type"] for e in done["events"]] == ["item.started"]

        again = client.post("/v1/estimates", json=BODY, headers=AUTH)
        assert again.status_code == 200 and again.json()["cached"] is True
        assert again.json()["report"]["total_monthly"] == "10.00"
        assert agent.runs == 1


def test_non_successful_reports_are_never_cached():
    agent = FakeAgent(["needs_input", "succeeded"])
    with _client(agent) as client:
        first = _wait(
            client,
            client.post("/v1/estimates", json=BODY, headers=AUTH).json()["job_id"],
        )
        assert first["status"] == "needs_input"
        second = client.post("/v1/estimates", json=BODY, headers=AUTH)
        assert second.status_code == 202
        assert _wait(client, second.json()["job_id"])["status"] == "succeeded"
        assert agent.runs == 2


def test_a_crashing_job_fails_alone_and_the_worker_keeps_going():
    agent = FakeAgent(["crash", "succeeded"])
    other = {"items": [{"id": "db", "service": "Cloud SQL", "params": {}}]}
    with _client(agent) as client:
        crashed = _wait(
            client,
            client.post("/v1/estimates", json=BODY, headers=AUTH).json()["job_id"],
        )
        assert crashed["status"] == "failed" and "RuntimeError" in crashed["error"]
        ok = _wait(
            client,
            client.post("/v1/estimates", json=other, headers=AUTH).json()["job_id"],
        )
        assert ok["status"] == "succeeded"


def test_timeout_fails_the_job():
    class Slow(FakeAgent):
        async def run(self, request, on_event=None):
            await asyncio.sleep(5)

    with _client(Slow([]), PRICING_JOB_TIMEOUT_S=1) as client:
        job = _wait(
            client,
            client.post("/v1/estimates", json=BODY, headers=AUTH).json()["job_id"],
        )
        assert job["status"] == "failed" and job["error"] == "estimate timed out"


def test_validation_and_unknown_job():
    with _client(FakeAgent([])) as client:
        bad = {"items": [{"id": "Bad Id", "service": "Compute Engine"}]}
        assert client.post("/v1/estimates", json=bad, headers=AUTH).status_code == 422
        assert client.get("/v1/estimates/nope", headers=AUTH).status_code == 404
        assert client.get("/healthz").json() == {"status": "ok", "store": True}


def test_orphaned_running_jobs_are_failed_on_startup():
    store = MemoryJobStore()

    async def seed() -> None:
        await store.create(
            "orphan", {"status": "running", "request": BODY, "cache_key": "k"}, 60
        )
        await store.mark_running("orphan")

    asyncio.run(seed())
    with _client(FakeAgent([]), store=store) as client:
        job = client.get("/v1/estimates/orphan", headers=AUTH).json()
        assert job["status"] == "failed" and "restarted" in job["error"]
