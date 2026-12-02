"""C5 — retrieval-as-a-tool + skill-scoped namespaces (offline).

Verifies that under ``RETRIEVAL_AS_TOOL`` the unified loop stops auto-injecting
GraphRAG context and instead advertises the ``retrieve`` tool, that loading a
skill binds the retrieve namespace to that skill's corpus, and that the agent's
``retrieve`` execution scopes + governs the result. Default off = B1 parity.
"""

from __future__ import annotations

import pytest

from runtime.diana_runtime import DianaRuntime


# --- fakes (same shape as test_progressive_loop) -----------------------------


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


def _tool(name, tool_input, *, id="t1"):
    return _Resp([_Block(type="tool_use", name=name, input=tool_input, id=id)], "tool_use")


class _FakeMessages:
    def __init__(self, responses):
        self._queue = list(responses)
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return self._queue.pop(0) if self._queue else _text("(no more)")


class _FakeClient:
    def __init__(self, responses):
        self.messages = _FakeMessages(responses)


class _FakeCache:
    def get(self, *a, **k):
        return None

    def set(self, *a, **k):
        pass


class _KB:
    """Records get_context calls so we can prove auto-inject on/off."""

    def __init__(self, ctx="KB CONTEXT"):
        self.ctx = ctx
        self.calls = []

    def get_context(self, query, k=4, cloud_provider=None, namespace=None, **kw):
        self.calls.append({"query": query, "k": k, "namespace": namespace})
        return self.ctx


class _FakeAgent:
    def __init__(self, responses, *, rag=False):
        self.client = _FakeClient(responses)
        self.model = "claude-sonnet-4-6"
        self.max_tokens = 2048
        self.use_prompt_caching = True
        self.tools = [
            {"name": n, "description": n, "input_schema": {"type": "object", "properties": {}}}
            for n in ("search_web", "search_documents", "query_cloud_icons", "get_current_architecture")
        ]
        self.system_message = "SYS"
        self.rag_enabled = rag
        self.knowledge_base = _KB() if rag else None
        self.response_cache = _FakeCache()
        self.executed = []

    def _execute_tool(self, name, tool_input, session_id=None):
        self.executed.append((name, tool_input, session_id))
        return f"native:{name}"


def _tool_names(call):
    return [t["name"] for t in (call.get("tools") or [])]


def _system_text(call):
    sys = call.get("system")
    if isinstance(sys, list):
        return " ".join(b.get("text", "") for b in sys)
    return str(sys or "")


# --- advertising + auto-inject gating ----------------------------------------


@pytest.mark.asyncio
async def test_default_autoinjects_and_hides_retrieve(monkeypatch):
    monkeypatch.delenv("RETRIEVAL_AS_TOOL", raising=False)
    monkeypatch.delenv("DIANA_SKILLS_PROGRESSIVE", raising=False)
    fake = _FakeAgent([_text("answer")], rag=True)
    await DianaRuntime(agent=fake).run("explain bigquery partitioning")
    call0 = fake.client.messages.calls[0]
    assert "retrieve" not in _tool_names(call0)
    assert "GRAPHRAG KNOWLEDGE CONTEXT" in _system_text(call0)  # auto-injected
    assert fake.knowledge_base.calls  # get_context auto-called


@pytest.mark.asyncio
async def test_retrieval_as_tool_advertises_and_suppresses_autoinject(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_AS_TOOL", "1")
    monkeypatch.delenv("DIANA_SKILLS_PROGRESSIVE", raising=False)
    fake = _FakeAgent([_text("answer")], rag=True)
    await DianaRuntime(agent=fake).run("explain bigquery partitioning")
    call0 = fake.client.messages.calls[0]
    assert "retrieve" in _tool_names(call0)
    assert "GRAPHRAG KNOWLEDGE CONTEXT" not in _system_text(call0)  # NOT auto-injected
    assert fake.knowledge_base.calls == []  # retrieval is now pull-only


@pytest.mark.asyncio
async def test_progressive_binds_retrieve_scope_to_loaded_skill(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_AS_TOOL", "1")
    monkeypatch.setenv("DIANA_SKILLS_PROGRESSIVE", "1")
    monkeypatch.delenv("DIANA_SUBAGENTS", raising=False)
    fake = _FakeAgent(
        [
            _tool("load_skill", {"skill_id": "operations"}, id="a"),
            _tool("load_skill", {"skill_id": "finops"}, id="b"),
            _text("done"),
        ]
    )
    await DianaRuntime(agent=fake).run("what did we spend last month?")
    # retrieve advertised from the very first call (base pull tool)
    assert "retrieve" in _tool_names(fake.client.messages.calls[0])
    # finops lives in the operations mode → its corpus namespace is 'runbooks'
    assert fake._active_retrieval_scope == "runbooks"


# --- execution routing + scoped/governed retrieval ---------------------------


@pytest.mark.asyncio
async def test_registry_routes_retrieve_to_agent(monkeypatch):
    from runtime.tool_registry import UnifiedToolRegistry

    fake = _FakeAgent([])
    reg = UnifiedToolRegistry(agent=fake)
    reg.register_native_spec(
        {"name": "retrieve", "description": "d", "input_schema": {"type": "object", "properties": {}}}
    )
    assert reg.has("retrieve")
    out = await reg.execute("retrieve", {"query": "x"}, session_id="s")
    assert out == "native:retrieve"
    assert fake.executed[0][0] == "retrieve"


def test_get_context_scopes_namespace_and_governs(monkeypatch):
    from agent import GraphRAGKnowledgeBase

    class _R:
        def __init__(self):
            self.calls = []

        def retrieve(self, query, top_k=6, namespace=None):
            self.calls.append(namespace)
            return [
                {
                    "text": "page admin@example.com to rotate keys",
                    "score": 1.0,
                    "metadata": {"chunk_id": "1", "source": "rb", "namespace": "runbooks"},
                },
                {
                    "text": "internal secret",
                    "score": 0.9,
                    "metadata": {"chunk_id": "2", "source": "rb", "namespace": "runbooks", "pii": True},
                },
            ]

    kb = object.__new__(GraphRAGKnowledgeBase)
    kb._retriever = _R()
    monkeypatch.setenv("RETRIEVAL_GOVERNANCE", "1")
    out = kb.get_context("rotate keys", k=6, namespace="runbooks")
    assert kb._retriever.calls == ["runbooks"]  # C5: scoped to the active skill
    assert "[REDACTED_EMAIL]" in out  # C6: PII redacted
    assert "internal secret" not in out  # C6: pii-flagged chunk dropped
