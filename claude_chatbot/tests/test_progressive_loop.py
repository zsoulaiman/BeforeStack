"""B2 / B5 / B6 — progressive disclosure, dynamic registration, subagents."""

from __future__ import annotations

import pytest

from runtime.diana_runtime import DianaRuntime, RuntimeContext


# --- fakes -------------------------------------------------------------------


class _Block:
    def __init__(self, *, text=None, type="text", name=None, input=None, id=None):
        if text is not None:
            self.text = text
        self.type = type
        self.name = name
        self.input = input
        self.id = id


class _Usage:
    def __init__(self, i=5, o=5, cache_read=0):
        self.input_tokens = i
        self.output_tokens = o
        self.cache_read_input_tokens = cache_read


class _Resp:
    def __init__(self, content, stop_reason, usage=None):
        self.content = content
        self.stop_reason = stop_reason
        self.usage = usage or _Usage()


def _text(text):
    return _Resp([_Block(text=text)], "end_turn")


def _tool(name, tool_input, *, id="t1", text=None):
    blocks = []
    if text is not None:
        blocks.append(_Block(text=text))
    blocks.append(_Block(type="tool_use", name=name, input=tool_input, id=id))
    return _Resp(blocks, "tool_use")


class _FakeMessages:
    def __init__(self, responses):
        self._queue = list(responses)
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if self._queue:
            return self._queue.pop(0)
        return _text("(no more scripted responses)")


class _FakeClient:
    def __init__(self, responses):
        self.messages = _FakeMessages(responses)


class _FakeCache:
    def get(self, *a, **k):
        return None

    def set(self, *a, **k):
        pass


class _FakeAgent:
    def __init__(self, responses):
        self.client = _FakeClient(responses)
        self.model = "claude-sonnet-4-6"
        self.max_tokens = 2048
        self.use_prompt_caching = True
        self.tools = [
            {"name": n, "description": n, "input_schema": {"type": "object", "properties": {}}}
            for n in (
                "search_web",
                "search_documents",
                "query_cloud_icons",
                "get_current_architecture",
            )
        ]
        self.system_message = "SYS"
        self.rag_enabled = False
        self.knowledge_base = None
        self.response_cache = _FakeCache()
        self.executed = []

    def _execute_tool(self, name, tool_input, session_id=None):
        self.executed.append((name, tool_input, session_id))
        return f"native:{name}"


def _tool_names(call):
    return [t["name"] for t in (call.get("tools") or [])]


# --- B2 / B5 -----------------------------------------------------------------


@pytest.mark.asyncio
async def test_progressive_off_by_default_uses_base_loop(monkeypatch):
    monkeypatch.delenv("DIANA_SKILLS_PROGRESSIVE", raising=False)
    fake = _FakeAgent([_text("plain answer")])
    rt = DianaRuntime(agent=fake)
    result = await rt.run("explain bigquery partitioning")
    assert result.text == "plain answer"
    # Default path advertises the agent's native tools, NOT load_skill.
    assert "load_skill" not in _tool_names(fake.client.messages.calls[0])


@pytest.mark.asyncio
async def test_load_skill_is_offered_when_flag_on(monkeypatch):
    monkeypatch.setenv("DIANA_SKILLS_PROGRESSIVE", "1")
    fake = _FakeAgent([_text("answered with base tools")])
    rt = DianaRuntime(agent=fake)
    result = await rt.run("explain bigquery partitioning")
    assert result.text == "answered with base tools"
    names = _tool_names(fake.client.messages.calls[0])
    assert "load_skill" in names
    # Base surface only at the start — ops tools are NOT advertised yet.
    assert "gcp_billing" not in names


@pytest.mark.asyncio
async def test_load_skill_progressive_disclosure_registers_tools(monkeypatch):
    monkeypatch.setenv("DIANA_SKILLS_PROGRESSIVE", "1")
    monkeypatch.delenv("DIANA_SUBAGENTS", raising=False)
    fake = _FakeAgent(
        [
            _tool("load_skill", {"skill_id": "operations"}, id="a"),  # open mode
            _tool("load_skill", {"skill_id": "finops"}, id="b"),  # load sub-skill
            _text("here is your spend analysis"),
        ]
    )
    rt = DianaRuntime(agent=fake)
    result = await rt.run("what did we spend on bigquery last month?")

    assert result.text == "here is your spend analysis"
    # The finops skill was actually loaded (recorded for tracing/evals).
    assert "finops" in result.skills
    # After loading finops, its ops tools become advertised on the next call.
    third_call_tools = _tool_names(fake.client.messages.calls[2])
    assert "gcp_billing" in third_call_tools
    # ...but they were NOT present before the skill was loaded.
    assert "gcp_billing" not in _tool_names(fake.client.messages.calls[0])


@pytest.mark.asyncio
async def test_unknown_skill_id_is_handled_gracefully(monkeypatch):
    monkeypatch.setenv("DIANA_SKILLS_PROGRESSIVE", "1")
    fake = _FakeAgent(
        [
            _tool("load_skill", {"skill_id": "nonsense"}, id="a"),
            _text("recovered"),
        ]
    )
    rt = DianaRuntime(agent=fake)
    result = await rt.run("do something")
    assert result.text == "recovered"
    assert "nonsense" not in result.skills


@pytest.mark.asyncio
async def test_progressive_executes_registered_specialist_tool(monkeypatch):
    monkeypatch.setenv("DIANA_SKILLS_PROGRESSIVE", "1")
    fake = _FakeAgent(
        [
            _tool("load_skill", {"skill_id": "sre"}, id="a"),
            _tool("gcp_monitoring", {"metric": "cpu"}, id="b"),  # registered by sre
            _text("CPU looks fine"),
        ]
    )
    rt = DianaRuntime(agent=fake)
    result = await rt.run("why is cpu spiking?")
    assert result.text == "CPU looks fine"
    assert "sre" in result.skills


# --- B6 ----------------------------------------------------------------------


@pytest.mark.asyncio
async def test_spawn_subagent_offloads_and_returns_result(monkeypatch):
    monkeypatch.setenv("DIANA_SKILLS_PROGRESSIVE", "1")
    monkeypatch.setenv("DIANA_SUBAGENTS", "1")
    fake = _FakeAgent(
        [
            _tool("spawn_subagent", {"task": "summarise the doc"}, id="a"),  # parent
            _text("SUBRESULT: three bullet points"),  # subagent (clean context)
            _text("Final synthesis using the summary"),  # parent
        ]
    )
    rt = DianaRuntime(agent=fake)
    result = await rt.run("read and summarise then advise")
    assert result.text == "Final synthesis using the summary"
    # three LLM calls: parent -> subagent -> parent
    assert len(fake.client.messages.calls) == 3


@pytest.mark.asyncio
async def test_spawn_subagent_not_offered_unless_flag_on(monkeypatch):
    monkeypatch.setenv("DIANA_SKILLS_PROGRESSIVE", "1")
    monkeypatch.delenv("DIANA_SUBAGENTS", raising=False)
    fake = _FakeAgent([_text("ok")])
    rt = DianaRuntime(agent=fake)
    await rt.run("review our current spend report please")
    assert "spawn_subagent" not in _tool_names(fake.client.messages.calls[0])


@pytest.mark.asyncio
async def test_run_subagent_unit_returns_only_final_text(monkeypatch):
    from runtime.budget import BudgetTracker, RunBudget
    from runtime.subagent import run_subagent
    from runtime.tool_registry import UnifiedToolRegistry

    fake = _FakeAgent([_text("just the answer")])
    registry = UnifiedToolRegistry(agent=fake)
    budget = BudgetTracker(RunBudget.from_env())
    out = await run_subagent(
        fake,
        "summarise this",
        tool_registry=registry,
        budget=budget,
        token_usage={"input": 0, "output": 0, "cached": 0, "cost": 0},
    )
    assert out == "just the answer"
