"""B5 — UnifiedToolRegistry tests (offline)."""

from __future__ import annotations

import json

import pytest

from runtime.tool_registry import UnifiedToolRegistry, to_anthropic_name


# --- fakes -------------------------------------------------------------------


class _FakeAgent:
    def __init__(self):
        self.tools = [
            {
                "name": "search_web",
                "description": "web",
                "input_schema": {"type": "object", "properties": {}},
            },
            {
                "name": "search_documents",
                "description": "kb",
                "input_schema": {"type": "object", "properties": {}},
            },
            {
                "name": "query_cloud_icons",
                "description": "icons",
                "input_schema": {"type": "object", "properties": {}},
            },
            {
                "name": "get_current_architecture",
                "description": "arch",
                "input_schema": {"type": "object", "properties": {}},
            },
        ]
        self.executed = []

    def _execute_tool(self, name, tool_input, session_id=None):
        self.executed.append((name, tool_input, session_id))
        return f"native:{name}"


class _ToolResult:
    def __init__(self, status="ok", data=None, mock=False, error=None):
        self.status = status
        self.data = data
        self.mock = mock
        self.error = error


class _FakeTool:
    def __init__(self, name, status="ok", data=None, mock=False):
        self.name = name
        self.description = f"{name} tool"
        self.input_schema = {"type": "object", "properties": {}}
        self._status = status
        self._data = data
        self._mock = mock
        self.calls = []

    async def safe_call(self, tenant_id, inputs):
        self.calls.append((tenant_id, inputs))
        return _ToolResult(status=self._status, data=self._data, mock=self._mock)


class _FakeSpecialistRegistry:
    def __init__(self, tools):
        self._tools = tools

    def tools(self):
        return dict(self._tools)

    def tool(self, name):
        return self._tools.get(name)


def _registry():
    specialists = {
        "gcp.billing": _FakeTool("gcp.billing", data={"spend": 42}),
        "github.prs": _FakeTool(
            "github.prs", status="not_configured", mock=True
        ),
    }
    return UnifiedToolRegistry(
        agent=_FakeAgent(),
        specialist_registry=_FakeSpecialistRegistry(specialists),
    )


# --- tests -------------------------------------------------------------------


def test_dotted_names_sanitised_for_wire():
    assert to_anthropic_name("gcp.billing") == "gcp_billing"
    assert to_anthropic_name("github.prs") == "github_prs"
    assert to_anthropic_name("search_web") == "search_web"


def test_base_tools_are_native_only():
    reg = _registry()
    base = reg.base_tool_ids()
    assert set(base) == {
        "search_web",
        "search_documents",
        "query_cloud_icons",
        "get_current_architecture",
    }
    # Specialist (ops) tools are NOT in the base surface — they are skill-gated.
    assert "gcp.billing" not in base


def test_specs_for_returns_wire_specs_and_dedups():
    reg = _registry()
    specs = reg.specs_for(["search_web", "gcp.billing", "search_web"])
    names = [s["name"] for s in specs]
    assert names == ["search_web", "gcp_billing"]  # deduped, sanitised
    for s in specs:
        assert "input_schema" in s and s["input_schema"]["type"] == "object"


def test_unknown_tool_ids_are_skipped_in_specs():
    reg = _registry()
    specs = reg.specs_for(["does_not_exist", "search_documents"])
    assert [s["name"] for s in specs] == ["search_documents"]


@pytest.mark.asyncio
async def test_execute_native_tool_runs_agent_execute_tool():
    reg = _registry()
    out = await reg.execute("search_web", {"query": "x"}, session_id="s1")
    assert out == "native:search_web"


@pytest.mark.asyncio
async def test_execute_specialist_tool_preserves_toolresult_contract():
    reg = _registry()
    # gcp.billing -> wire name gcp_billing
    out = await reg.execute("gcp_billing", {"window": "30d"}, tenant_id="t1")
    payload = json.loads(out)
    assert payload["tool"] == "gcp.billing"
    assert payload["status"] == "ok"
    assert payload["data"] == {"spend": 42}


@pytest.mark.asyncio
async def test_not_configured_tool_surfaces_status_and_note():
    reg = _registry()
    out = await reg.execute("github_prs", {}, tenant_id="t1")
    payload = json.loads(out)
    assert payload["status"] == "not_configured"
    assert payload["mock"] is True
    assert "note" in payload  # tells the model not to invent data


@pytest.mark.asyncio
async def test_execute_unknown_tool_returns_error_string():
    reg = _registry()
    out = await reg.execute("nope", {})
    assert out.startswith("Error: unknown tool")
