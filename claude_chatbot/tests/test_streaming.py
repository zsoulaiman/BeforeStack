"""B8 — streaming through the unified DianaRuntime loop."""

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


class _Msg:
    def __init__(self, content, stop_reason, usage=None):
        self.content = content
        self.stop_reason = stop_reason
        self.usage = usage or _Usage()


class _FakeStream:
    def __init__(self, chunks, final_message):
        self._chunks = chunks
        self._final = final_message

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    @property
    def text_stream(self):
        return iter(self._chunks)

    def get_final_message(self):
        return self._final


class _FakeStreamMessages:
    def __init__(self, scripted, raise_on_stream=False):
        self._queue = list(scripted)  # list of (chunks, final_message)
        self.stream_calls = []
        self._raise = raise_on_stream

    def stream(self, **kwargs):
        self.stream_calls.append(kwargs)
        if self._raise:
            raise RuntimeError("boom")
        chunks, final = self._queue.pop(0)
        return _FakeStream(chunks, final)


class _FakeClient:
    def __init__(self, scripted, raise_on_stream=False):
        self.messages = _FakeStreamMessages(scripted, raise_on_stream)


class _FakeCache:
    def get(self, *a, **k):
        return None

    def set(self, *a, **k):
        pass


class _RecordingCache:
    def __init__(self, hit=None):
        self._hit = hit
        self.sets = []

    def get(self, *a, **k):
        return self._hit

    def set(self, *a, **k):
        self.sets.append((a, k))


class _FakeAgent:
    def __init__(self, scripted, raise_on_stream=False, rag_enabled=False):
        self.client = _FakeClient(scripted, raise_on_stream)
        self.model = "claude-sonnet-4-6"
        self.max_tokens = 2048
        self.use_prompt_caching = True
        self.tools = [
            {"name": "search_documents", "description": "kb", "input_schema": {"type": "object", "properties": {}}}
        ]
        self.system_message = "SYS"
        self.rag_enabled = rag_enabled
        self.knowledge_base = None
        self.response_cache = _FakeCache()
        self.executed = []

    def _execute_tool(self, name, tool_input, session_id=None):
        self.executed.append((name, tool_input, session_id))
        return f"native:{name}"


async def _collect(agen):
    return [ev async for ev in agen]


# --- tests -------------------------------------------------------------------


@pytest.mark.asyncio
async def test_stream_emits_start_deltas_and_complete():
    final = _Msg([_Block(text="Hello world")], "end_turn")
    agent = _FakeAgent([(["Hello", " world"], final)])
    rt = DianaRuntime(agent=agent)
    events = await _collect(rt.run_stream("explain bigquery partitioning"))

    types = [e["type"] for e in events]
    assert types[0] == "stream.start"
    assert "stream.delta" in types
    assert types[-1] == "stream.complete"
    deltas = "".join(e["content"] for e in events if e["type"] == "stream.delta")
    assert deltas == "Hello world"
    complete = events[-1]
    assert complete["result"]["response"] == "Hello world"


@pytest.mark.asyncio
async def test_stream_runs_tool_round_then_streams_answer():
    tool_msg = _Msg(
        [_Block(type="tool_use", name="search_documents", input={"q": "x"}, id="t1")],
        "tool_use",
    )
    answer_msg = _Msg([_Block(text="grounded answer")], "end_turn")
    agent = _FakeAgent([([], tool_msg), (["grounded answer"], answer_msg)])
    rt = DianaRuntime(agent=agent)
    events = await _collect(rt.run_stream("look it up in the kb"))

    assert agent.executed and agent.executed[0][0] == "search_documents"
    complete = events[-1]
    assert complete["type"] == "stream.complete"
    assert complete["result"]["response"] == "grounded answer"


@pytest.mark.asyncio
async def test_stream_greeting_short_circuits_without_calling_model():
    agent = _FakeAgent([])  # no scripted stream responses needed
    rt = DianaRuntime(agent=agent)
    events = await _collect(rt.run_stream("hello"))

    assert events[0]["type"] == "stream.start"
    assert events[-1]["type"] == "stream.complete"
    assert "Diana" in events[-1]["result"]["response"]
    # greeting fast-path must not hit the streaming model
    assert agent.client.messages.stream_calls == []


@pytest.mark.asyncio
async def test_stream_emits_error_event_on_failure():
    agent = _FakeAgent([(["x"], _Msg([_Block(text="x")], "end_turn"))], raise_on_stream=True)
    rt = DianaRuntime(agent=agent)
    events = await _collect(rt.run_stream("explain bigquery partitioning"))
    assert events[0]["type"] == "stream.start"
    assert events[-1]["type"] == "stream.error"
    assert "boom" in events[-1]["error"]


@pytest.mark.asyncio
async def test_run_with_stream_true_raises():
    agent = _FakeAgent([])
    rt = DianaRuntime(agent=agent)
    with pytest.raises(NotImplementedError):
        await rt.run("hi", stream=True)


# --- B8 /chat/stream contract: system_override + persist=False ---------------


@pytest.mark.asyncio
async def test_stream_persist_false_skips_cache_and_uses_system_override():
    """/chat/stream mode: own the system prompt, ignore cache, own persistence."""
    from runtime.native_loop import run_native_turn_stream

    final = _Msg([_Block(text="FRESH ANSWER")], "end_turn")
    agent = _FakeAgent([(["FRESH ", "ANSWER"], final)])
    # A cache hit that WOULD short-circuit if persist=True.
    agent.response_cache = _RecordingCache(
        hit={"response": "STALE CACHED", "used_web_search": False, "token_usage": {}}
    )

    events = [
        ev
        async for ev in run_native_turn_stream(
            agent,
            "explain bigquery partitioning",
            system_override="DESIGNER_SYSTEM_PROMPT",
            persist=False,
        )
    ]

    # Not short-circuited by cache — it streamed fresh.
    assert agent.client.messages.stream_calls, "persist=False must not use the cache"
    deltas = "".join(e["text"] for e in events if e["type"] == "delta")
    assert deltas == "FRESH ANSWER"
    # system_override is what was sent (prompt-caching wraps it in a block list).
    sys_arg = agent.client.messages.stream_calls[0]["system"]
    sys_text = sys_arg[0]["text"] if isinstance(sys_arg, list) else sys_arg
    assert sys_text == "DESIGNER_SYSTEM_PROMPT"
    # persist=False must NOT write the loop's own cache/persistence.
    assert agent.response_cache.sets == []
    finals = [e for e in events if e["type"] == "final"]
    assert finals and finals[0]["text"] == "FRESH ANSWER"


@pytest.mark.asyncio
async def test_stream_persist_true_finalizes_and_caches():
    """Default streaming still finalizes (caches answers without action tags)."""
    from runtime.native_loop import run_native_turn_stream

    final = _Msg([_Block(text="plain answer")], "end_turn")
    agent = _FakeAgent([(["plain answer"], final)])
    agent.response_cache = _RecordingCache(hit=None)

    _ = [
        ev
        async for ev in run_native_turn_stream(agent, "explain bigquery partitioning")
    ]
    assert agent.response_cache.sets, "persist=True (default) should cache the answer"


@pytest.mark.asyncio
async def test_stream_persist_false_runs_tool_round():
    """Endpoint-owned mode still supports the tool loop (e.g. query_cloud_icons)."""
    from runtime.native_loop import run_native_turn_stream

    tool_msg = _Msg(
        [_Block(type="tool_use", name="search_documents", input={"q": "x"}, id="t1")],
        "tool_use",
    )
    answer = _Msg([_Block(text="<action>{}</action> done")], "end_turn")
    agent = _FakeAgent([([], tool_msg), (["<action>{}</action> done"], answer)])
    agent.response_cache = _RecordingCache(hit=None)

    events = [
        ev
        async for ev in run_native_turn_stream(
            agent, "design something", system_override="SYS", persist=False
        )
    ]
    assert agent.executed and agent.executed[0][0] == "search_documents"
    finals = [e for e in events if e["type"] == "final"]
    assert finals and "done" in finals[0]["text"]
    # persist=False → loop does not persist; endpoint owns action handling.
    assert agent.response_cache.sets == []
