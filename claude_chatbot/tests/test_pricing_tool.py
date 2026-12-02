"""estimate_pricing: gating, client behaviour, routing, and off-event-loop execution."""

from __future__ import annotations

import asyncio
import json

import httpx
import pytest

from runtime.diana_runtime import DianaRuntime
from runtime.pricing_tools import PRICING_TOOL_NAMES, pricing_tools_enabled
from services.pricing_agent_client import estimate_pricing
from tests.test_cognitive_tools import (
    _bare_agent,
    _FakeAgent,
    _text,
    _tool,
    _tool_names,
)

BOM = {
    "items": [
        {
            "id": "web-servers",
            "service": "Compute Engine",
            "params": {"instances": 2, "machine_type": "n4-standard-8", "region": "me-central2"},
        }
    ]
}
REPORT = {
    "status": "succeeded",
    "currency": "USD",
    "total_monthly": "1435.98",
    "priced_subtotal": "1435.98",
    "estimate_url": "https://cloud.google.com/calculator?dl=abc",
    "effective_date": "2026-09-27T09:46:20.504Z",
    "warnings": [],
    "checks": [{"name": "ui_total_matches", "passed": True}],
    "items": [
        {
            "item_id": "web-servers",
            "service": "Compute Engine",
            "status": "priced",
            "monthly_cost": "1435.98",
            "assumptions": ["Regular (on-demand) provisioning"],
            "applied_fields": [{"role": "combobox", "name": "Region"}],
            "line_items": [
                {
                    "sku": "991C-5F7B-A037",
                    "description": "N4 Instance Core running in Dammam",
                    "quantity": "11680.0",
                    "region": "me-central2",
                    "price": "582.87872",
                    "service_id": "6F81-5844-456A",
                    "group": "web-servers",
                    "product": "Compute Engine",
                }
            ],
        }
    ],
}


@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setenv("PRICING_AGENT_URL", "http://pricing-agent:8100/")
    monkeypatch.setenv("PRICING_AGENT_TOKEN", "tok")


def _client(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_enabled_only_with_url_and_token(monkeypatch):
    monkeypatch.delenv("PRICING_AGENT_URL", raising=False)
    monkeypatch.delenv("PRICING_AGENT_TOKEN", raising=False)
    assert not pricing_tools_enabled()
    monkeypatch.setenv("PRICING_AGENT_URL", "http://pricing-agent:8100")
    assert not pricing_tools_enabled()  # URL alone: every call would fail
    monkeypatch.setenv("PRICING_AGENT_TOKEN", "tok")
    assert pricing_tools_enabled()
    assert PRICING_TOOL_NAMES == ["estimate_pricing"]


@pytest.mark.asyncio
async def test_not_advertised_by_default(monkeypatch):
    monkeypatch.delenv("PRICING_AGENT_URL", raising=False)
    monkeypatch.delenv("PRICING_AGENT_TOKEN", raising=False)
    monkeypatch.delenv("DIANA_SKILLS_PROGRESSIVE", raising=False)
    fake = _FakeAgent([_text("answer")])
    await DianaRuntime(agent=fake).run("price 2 VMs")
    assert "estimate_pricing" not in _tool_names(fake.client.messages.calls[0])


@pytest.mark.asyncio
@pytest.mark.parametrize("progressive", ["", "1"])
async def test_advertised_when_configured(monkeypatch, progressive):
    monkeypatch.setenv("PRICING_AGENT_URL", "http://pricing-agent:8100")
    monkeypatch.setenv("PRICING_AGENT_TOKEN", "tok")
    monkeypatch.setenv("DIANA_SKILLS_PROGRESSIVE", progressive)
    monkeypatch.delenv("DIANA_SUBAGENTS", raising=False)
    fake = _FakeAgent([_text("answer")])
    await DianaRuntime(agent=fake).run("price 2 VMs")
    assert "estimate_pricing" in _tool_names(fake.client.messages.calls[0])


def test_submit_poll_and_summarise(configured):
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((request.method, request.url.path, request.headers.get("authorization")))
        if request.method == "POST":
            assert json.loads(request.content) == BOM
            return httpx.Response(202, json={"job_id": "j1", "status": "queued"})
        if len(seen) == 2:
            return httpx.Response(200, json={"status": "running", "done": False})
        return httpx.Response(200, json={"status": "succeeded", "done": True, "report": REPORT})

    out = json.loads(estimate_pricing(BOM, client=_client(handler), sleep=lambda _s: None))
    assert [s[:2] for s in seen] == [
        ("POST", "/v1/estimates"),
        ("GET", "/v1/estimates/j1"),
        ("GET", "/v1/estimates/j1"),
    ]
    assert all(s[2] == "Bearer tok" for s in seen)
    assert out["status"] == "succeeded" and out["total_monthly"] == "1435.98"
    assert out["estimate_url"].startswith("https://cloud.google.com/calculator")
    assert out["items"][0]["line_items"][0]["sku"] == "991C-5F7B-A037"
    assert "service_id" not in out["items"][0]["line_items"][0]  # internal detail dropped
    assert "never add, adjust or estimate prices" in out["instructions"]


def test_cached_report_is_returned_without_polling(configured):
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.method == "POST"
        return httpx.Response(200, json={"job_id": "j2", "status": "succeeded", "cached": True, "report": REPORT})

    out = json.loads(estimate_pricing(BOM, client=_client(handler)))
    assert out["cached"] is True and out["total_monthly"] == "1435.98"


@pytest.mark.parametrize(
    "env, tool_input, expected",
    [
        ({"PRICING_AGENT_URL": ""}, BOM, "not configured"),
        ({"PRICING_AGENT_TOKEN": ""}, BOM, "token is not configured"),
        ({}, {"items": []}, "non-empty 'items'"),
    ],
)
def test_configuration_and_input_errors(configured, monkeypatch, env, tool_input, expected):
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    out = json.loads(estimate_pricing(tool_input))
    assert out["status"] == "error" and expected in out["error"]
    assert "Do NOT provide prices from memory" in out["instructions"]


def test_rejected_bom_and_unreachable_service(configured):
    rejected = estimate_pricing(
        BOM, client=_client(lambda r: httpx.Response(422, json={"detail": "bad id"}))
    )
    assert "rejected" in json.loads(rejected)["error"]

    def boom(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused", request=request)

    down = json.loads(estimate_pricing(BOM, client=_client(boom)))
    assert down["status"] == "error" and "ConnectError" in down["error"]


def test_failed_job_and_timeout(configured, monkeypatch):
    def failing(request: httpx.Request) -> httpx.Response:
        if request.method == "POST":
            return httpx.Response(202, json={"job_id": "j3"})
        return httpx.Response(200, json={"done": True, "status": "failed", "error": "estimate timed out"})

    out = json.loads(estimate_pricing(BOM, client=_client(failing), sleep=lambda _s: None))
    assert out["error"] == "estimate timed out"

    monkeypatch.setenv("PRICING_AGENT_TIMEOUT_S", "0")
    slow = _client(lambda r: httpx.Response(202, json={"job_id": "j4"}))
    assert "did not finish" in json.loads(estimate_pricing(BOM, client=slow))["error"]


def test_legacy_path_advertises_pricing_only_when_configured(monkeypatch):
    agent = _bare_agent()
    agent.tools = [{"name": "search_web", "input_schema": {"type": "object"}}]
    monkeypatch.delenv("PRICING_AGENT_URL", raising=False)
    assert [t["name"] for t in agent._advertised_tools()] == ["search_web"]

    monkeypatch.setenv("PRICING_AGENT_URL", "http://pricing-agent:8100")
    monkeypatch.setenv("PRICING_AGENT_TOKEN", "tok")
    assert [t["name"] for t in agent._advertised_tools()] == ["search_web", "estimate_pricing"]
    assert [t["name"] for t in agent.tools] == ["search_web"]  # base list untouched

    agent.tools.append({"name": "estimate_pricing", "input_schema": {"type": "object"}})
    names = [t["name"] for t in agent._advertised_tools()]
    assert names.count("estimate_pricing") == 1  # never two tools with one name


def test_execute_tool_routes_estimate_pricing(monkeypatch):
    monkeypatch.delenv("PRICING_AGENT_URL", raising=False)
    out = json.loads(_bare_agent()._execute_tool("estimate_pricing", BOM, "s1"))
    assert out["status"] == "error" and "not configured" in out["error"]


@pytest.mark.asyncio
async def test_native_loop_runs_tools_off_the_event_loop(monkeypatch):
    """A slow tool (estimate_pricing runs for minutes) must not block the API."""
    monkeypatch.setenv("PRICING_AGENT_URL", "http://pricing-agent:8100")
    monkeypatch.setenv("PRICING_AGENT_TOKEN", "tok")
    monkeypatch.delenv("DIANA_SKILLS_PROGRESSIVE", raising=False)

    fake = _FakeAgent([_tool("estimate_pricing", BOM), _text("priced")])
    on_loop: list[bool] = []

    def execute(name, tool_input, session_id=None):
        try:
            asyncio.get_running_loop()
            on_loop.append(True)
        except RuntimeError:
            on_loop.append(False)
        return "{}"

    fake._execute_tool = execute
    await DianaRuntime(agent=fake).run("price 2 VMs")
    assert on_loop == [False]
