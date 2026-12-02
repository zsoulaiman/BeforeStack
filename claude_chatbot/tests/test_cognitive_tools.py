"""Epic D — Tools-as-pull / Cognitive Core dissolution (offline).

Covers the cognitive capabilities re-expressed as on-demand tools, all flag-gated
behind ``DIANA_COGNITIVE_TOOLS`` (default off → unified path unchanged):

* D1 ``world_model`` — get/upsert_entity/upsert_relation/simulate over the
  architecture-STATE repository; and the removal of the per-turn World Model
  auto-inject from ``search_documents`` when the flag is on.
* D2 ``predict_cost`` / ``predict_availability`` — wrap the learning engine
  (heuristic fallback, ``mode`` flagged).
* D4 ``validate_plan`` — deterministic structural validation.
* D3 — runtime-native multi-hop (decompose → retrieve-per-hop → synthesize).

Tools route through ``agent._execute_tool`` (verified here against the real
``CloudArchitectureAgent._execute_tool`` via ``object.__new__`` so __init__'s
heavy deps are skipped) and are advertised by the unified loop.
"""

from __future__ import annotations

import json

import pytest

import diana.tools_runtime as tr
from runtime.cognitive_tools import (
    COGNITIVE_TOOL_NAMES,
    cognitive_tool_specs,
    cognitive_tools_enabled,
)
from runtime.diana_runtime import DianaRuntime


# --- isolation: tmp learning-engine data dir + cache reset -------------------


@pytest.fixture(autouse=True)
def _isolate_learning_engine(monkeypatch, tmp_path):
    monkeypatch.setenv("DIANA_DATA_DIR", str(tmp_path))
    tr.reset_learning_engine()
    yield
    tr.reset_learning_engine()


# --- fake architecture-state repo (in-memory, copy-on-read like the real one)-


class _FakeRepo:
    def __init__(self):
        self.store = {}

    def load(self, session_id):
        default = {"services": [], "connections": [], "description": "", "history": []}
        return json.loads(json.dumps(self.store.get(session_id, default)))

    def save(self, session_id, arch):
        self.store[session_id] = json.loads(json.dumps(arch))


# ===========================================================================
# normalize_architecture
# ===========================================================================


def test_normalize_services_connections_to_nodes_edges():
    nodes, edges = tr.normalize_architecture(
        {
            "services": [{"key": "cloud_run", "label": "Run", "cluster": "c"}],
            "connections": [{"from": "cloud_run", "to": "cloud_sql"}],
        }
    )
    assert nodes[0]["data"]["serviceKey"] == "cloud_run"
    assert edges[0] == {"source": "cloud_run", "target": "cloud_sql"}


def test_normalize_passthrough_nodes_edges():
    payload = {"nodes": [{"id": "a"}], "edges": [{"source": "a", "target": "b"}]}
    nodes, edges = tr.normalize_architecture(payload)
    assert nodes == [{"id": "a"}]
    assert edges == [{"source": "a", "target": "b"}]


# ===========================================================================
# D2 — predict_cost / predict_availability
# ===========================================================================


def _design():
    return {
        "nodes": [
            {"id": "run", "data": {"serviceKey": "cloud_run"}},
            {"id": "db", "data": {"serviceKey": "cloud_sql"}},
        ],
        "edges": [{"source": "run", "target": "db"}],
    }


def test_predict_cost_heuristic_mode_and_value():
    out = json.loads(tr.execute_predict("cost", _design()))
    assert out["metric"] == "monthly_cost_usd"
    assert out["predicted_value"] > 0
    assert out["mode"] == "heuristic"  # no trained model artifact in tests
    assert out["components"] == 2


def test_predict_availability_in_range():
    out = json.loads(tr.execute_predict("availability", _design()))
    assert out["metric"] == "availability_percent"
    assert 90.0 <= out["predicted_value"] <= 100.0
    assert out["mode"] == "heuristic"


def test_predict_accepts_services_connections_shape():
    out = json.loads(
        tr.execute_predict(
            "cost",
            {"services": [{"key": "cloud_run"}], "connections": []},
        )
    )
    assert out["predicted_value"] > 0


def test_predict_empty_architecture_errors():
    out = json.loads(tr.execute_predict("cost", {}))
    assert "error" in out


# ===========================================================================
# D4 — validate_plan (deterministic)
# ===========================================================================


def test_validate_plan_clean_design_is_valid():
    out = json.loads(
        tr.execute_validate_plan(
            {
                "nodes": [
                    {"id": "lb", "data": {"serviceKey": "cloud_load_balancing"}},
                    {"id": "run", "data": {"serviceKey": "cloud_run"}},
                    {"id": "db", "data": {"serviceKey": "cloud_sql"}},
                    {"id": "cache", "data": {"serviceKey": "memorystore"}},
                    {"id": "mon", "data": {"serviceKey": "cloud_monitoring"}},
                ],
                "edges": [
                    {"source": "lb", "target": "run"},
                    {"source": "run", "target": "db"},
                    {"source": "run", "target": "cache"},
                ],
            }
        )
    )
    assert out["is_valid"] is True
    assert out["issues"] == []
    assert out["score"] == 1.0


def test_validate_plan_flags_dangling_connection():
    out = json.loads(
        tr.execute_validate_plan(
            {"nodes": [{"id": "a"}], "edges": [{"source": "a", "target": "ghost"}]}
        )
    )
    assert out["is_valid"] is False
    assert any("ghost" in i for i in out["issues"])


def test_validate_plan_flags_duplicate_ids():
    out = json.loads(
        tr.execute_validate_plan({"nodes": [{"id": "x"}, {"id": "x"}], "edges": []})
    )
    assert any("Duplicate" in i for i in out["issues"])


def test_validate_plan_flags_spof_and_missing_lb():
    out = json.loads(
        tr.execute_validate_plan(
            {
                "nodes": [
                    {"id": "c1", "data": {"serviceKey": "cloud_run"}},
                    {"id": "c2", "data": {"serviceKey": "cloud_run"}},
                    {"id": "db", "data": {"serviceKey": "cloud_sql"}},
                ],
                "edges": [
                    {"source": "c1", "target": "db"},
                    {"source": "c2", "target": "db"},
                ],
            }
        )
    )
    sugg = " ".join(out["suggestions"]).lower()
    assert "single point of failure" in sugg  # db has in-degree 2
    assert "load balancer" in sugg  # 2 compute, no LB


# ===========================================================================
# D1 — world_model over the architecture-state repo
# ===========================================================================


def test_world_model_get_upsert_roundtrip():
    repo = _FakeRepo()
    # empty get
    out = json.loads(tr.execute_world_model(repo, "s1", "get", {}))
    assert out["counts"] == {"services": 0, "connections": 0}
    # add a service
    out = json.loads(
        tr.execute_world_model(repo, "s1", "upsert_entity", {"key": "cloud_run", "label": "Run"})
    )
    assert out["status"] == "ok" and out["services"] == 1
    # add a relation
    out = json.loads(
        tr.execute_world_model(repo, "s1", "upsert_relation", {"from": "cloud_run", "to": "cloud_sql"})
    )
    assert out["connections"] == 1
    # get reflects both
    out = json.loads(tr.execute_world_model(repo, "s1", "get", {}))
    assert out["counts"] == {"services": 1, "connections": 1}
    assert out["services"][0]["key"] == "cloud_run"


def test_world_model_upsert_entity_is_idempotent_by_key():
    repo = _FakeRepo()
    tr.execute_world_model(repo, "s1", "upsert_entity", {"key": "cloud_run", "label": "Run"})
    tr.execute_world_model(repo, "s1", "upsert_entity", {"key": "cloud_run", "label": "Run v2"})
    out = json.loads(tr.execute_world_model(repo, "s1", "get", {}))
    assert out["counts"]["services"] == 1  # updated, not duplicated
    assert out["services"][0]["label"] == "Run v2"


def test_world_model_simulate_predicts_over_current_design():
    repo = _FakeRepo()
    tr.execute_world_model(repo, "s1", "upsert_entity", {"key": "cloud_run"})
    tr.execute_world_model(repo, "s1", "upsert_entity", {"key": "cloud_sql"})
    out = json.loads(tr.execute_world_model(repo, "s1", "simulate", {}))
    assert out["op"] == "simulate" and out["components"] == 2
    assert out["cost"]["predicted_value"] > 0
    assert "predicted_value" in out["availability"]


def test_world_model_unknown_op_and_missing_session():
    repo = _FakeRepo()
    assert "error" in json.loads(tr.execute_world_model(repo, "s1", "frobnicate", {}))
    assert "error" in json.loads(tr.execute_world_model(repo, None, "get", {}))


# ===========================================================================
# _execute_tool routing (real CloudArchitectureAgent, __init__ skipped)
# ===========================================================================


def _bare_agent():
    from agent import CloudArchitectureAgent

    a = object.__new__(CloudArchitectureAgent)
    a.rag_enabled = False
    a.knowledge_base = None
    a._cloud_provider = None
    a.architecture_state_repo = _FakeRepo()
    a._get_world_model_snapshot = lambda q, *a_, **k_: "WORLD-MODEL-SNAPSHOT"
    return a


def test_execute_tool_routes_cognitive_tools():
    a = _bare_agent()
    assert "ok" in a._execute_tool(
        "world_model", {"op": "upsert_entity", "payload": {"key": "cloud_run"}}, "s1"
    )
    assert json.loads(a._execute_tool("predict_cost", _design()))["predicted_value"] > 0
    assert json.loads(a._execute_tool("predict_availability", _design()))["predicted_value"] > 0
    assert json.loads(a._execute_tool("validate_plan", _design()))["is_valid"] in (True, False)


def test_search_documents_bundles_world_model_snapshot_by_default(monkeypatch):
    monkeypatch.delenv("DIANA_COGNITIVE_TOOLS", raising=False)
    a = _bare_agent()
    out = a._execute_tool("search_documents", {"query": "anything"})
    assert "WORLD-MODEL-SNAPSHOT" in out  # legacy auto-inject preserved


def test_search_documents_drops_snapshot_when_cognitive_tools_on(monkeypatch):
    monkeypatch.setenv("DIANA_COGNITIVE_TOOLS", "1")
    a = _bare_agent()
    out = a._execute_tool("search_documents", {"query": "anything"})
    assert "WORLD-MODEL-SNAPSHOT" not in out  # D1: pushed via the tool instead


# ===========================================================================
# Flag gating + advertising through the unified loop
# ===========================================================================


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


class _FakeAgent:
    def __init__(self, responses):
        self.client = _FakeClient(responses)
        self.model = "claude-sonnet-4-6"
        self.max_tokens = 2048
        self.use_prompt_caching = True
        self.tools = [
            {"name": n, "description": n, "input_schema": {"type": "object", "properties": {}}}
            for n in ("search_web", "search_documents", "query_cloud_icons", "get_current_architecture")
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


def test_flag_default_off():
    import os

    assert "DIANA_COGNITIVE_TOOLS" not in os.environ or not cognitive_tools_enabled()
    assert set(COGNITIVE_TOOL_NAMES) == {
        "world_model",
        "predict_cost",
        "predict_availability",
        "validate_plan",
    }


@pytest.mark.asyncio
async def test_cognitive_tools_not_advertised_by_default(monkeypatch):
    monkeypatch.delenv("DIANA_COGNITIVE_TOOLS", raising=False)
    monkeypatch.delenv("DIANA_SKILLS_PROGRESSIVE", raising=False)
    fake = _FakeAgent([_text("answer")])
    await DianaRuntime(agent=fake).run("design a web app")
    names = _tool_names(fake.client.messages.calls[0])
    assert not any(n in names for n in COGNITIVE_TOOL_NAMES)


@pytest.mark.asyncio
async def test_cognitive_tools_advertised_when_flag_on(monkeypatch):
    monkeypatch.setenv("DIANA_COGNITIVE_TOOLS", "1")
    monkeypatch.delenv("DIANA_SKILLS_PROGRESSIVE", raising=False)
    fake = _FakeAgent([_text("answer")])
    await DianaRuntime(agent=fake).run("design a web app")
    names = _tool_names(fake.client.messages.calls[0])
    for n in COGNITIVE_TOOL_NAMES:
        assert n in names


@pytest.mark.asyncio
async def test_cognitive_tools_advertised_in_progressive_loop(monkeypatch):
    monkeypatch.setenv("DIANA_COGNITIVE_TOOLS", "1")
    monkeypatch.setenv("DIANA_SKILLS_PROGRESSIVE", "1")
    monkeypatch.delenv("DIANA_SUBAGENTS", raising=False)
    fake = _FakeAgent([_text("answer")])
    await DianaRuntime(agent=fake).run("design a web app")
    names = _tool_names(fake.client.messages.calls[0])
    assert "world_model" in names and "validate_plan" in names


# ===========================================================================
# D3 — runtime-native multi-hop
# ===========================================================================


@pytest.mark.asyncio
async def test_runtime_multi_hop_decompose_retrieve_synthesize(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_AS_TOOL", "1")
    monkeypatch.delenv("DIANA_SKILLS_PROGRESSIVE", raising=False)
    fake = _FakeAgent(
        [
            _tool("retrieve", {"query": "hop 1: what is service A"}, id="h1"),
            _tool("retrieve", {"query": "hop 2: what is service B"}, id="h2"),
            _text("Synthesized comparison of A and B from both hops."),
        ]
    )
    result = await DianaRuntime(agent=fake).run("compare A and B")
    retrieve_calls = [e for e in fake.executed if e[0] == "retrieve"]
    assert len(retrieve_calls) == 2  # decomposed into two hops
    assert "Synthesized" in result.text  # then synthesized one answer
