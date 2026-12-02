"""Native Anthropic Messages-API tool loop (WS1.1 / B1).

This is the real execution substrate for :class:`DianaRuntime`. Instead of
delegating to ``CloudArchitectureAgent.process_message`` (the legacy "brain"),
the runtime owns its **own** Messages-API tool loop here. It reuses ``agent.py``'s
proven *building blocks* by composition — the Anthropic client, model/limits,
tool specs, ``_execute_tool`` implementations, system prompt and knowledge base —
so output is parity-by-construction, while the loop itself is no longer
``CloudArchitectureAgent``'s.

What this reproduces from the legacy loop, on purpose (parity):
  * automatic GraphRAG context, wrapped as untrusted data (H1 guard);
  * chat-history assembly (last 10, truncated) + optional forced web search;
  * the prompt-caching request shape (system + tools cache_control);
  * the agentic tool loop (<= 5 tool rounds) with token accounting;
  * per-run budget enforcement with graceful partial abort (B7);
  * ``<action>`` tag parsing + architecture persistence + diagram append;
  * response caching (skipped when the answer carries action tags).

Tool *implementations* are still shared with the legacy agent (and move into the
unified registry in B5; the legacy bridge is deleted in B4). The legacy
``process_message`` brain is no longer on the call path for turns served by the
unified runtime.

Returns the legacy ``(text, used_web_search, steps, token_usage)`` tuple so the
unified path is a drop-in for the legacy one.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from typing import Any, Dict, List, Optional, Tuple

from guards.injection import wrap_untrusted
from runtime.budget import BudgetTracker, RunBudget
from runtime.cognitive_tools import cognitive_tool_specs, cognitive_tools_enabled
from runtime.discovery_tools import discovery_tool_specs, discovery_tools_enabled
from runtime.pricing_tools import pricing_tool_specs, pricing_tools_enabled
from runtime.terraform_tools import terraform_tool_specs, terraform_tools_enabled

logger = logging.getLogger("runtime.native_loop")

_MAX_TOOL_CALLS = 5
_ACTION_PATTERN = r"<action>(.*?)</action>"

# Pre-loop short-circuits, mirrored from agent.py::process_message for parity.
# (Duplicated here while the legacy bridge still exists; unified in B4.)
_UPDATE_WORDS = [
    "remove", "delete", "add", "modify", "change",
    "update", "connect", "disconnect", "replace", "move", "rename",
]
_SIMPLE_GREETINGS = [
    "hi", "hello", "hey", "greetings", "good morning", "good afternoon",
    "good evening", "who are you", "introduce yourself", "tell me about yourself",
]
_GREETING_FALLBACK = (
    "Hello! I'm Diana, your cloud architecture assistant. I can help with "
    "designing cloud solutions, cost estimation, or answering technical "
    "questions about GCP, AWS, or Azure. What are you working on?"
)
_ZERO_USAGE = {"input": 0, "output": 0, "cached": 0, "cost": 0}

_TRUTHY = {"1", "true", "yes", "on"}


def _flag(name: str) -> bool:
    return (os.getenv(name) or "").strip().lower() in _TRUTHY


def progressive_skills_enabled() -> bool:
    """B2/B5 — in-loop ``load_skill`` + dynamic tool registration (default off)."""
    return _flag("DIANA_SKILLS_PROGRESSIVE")


def subagents_enabled() -> bool:
    """B6 — ``spawn_subagent`` bounded offload (default off)."""
    return _flag("DIANA_SUBAGENTS")


def retrieval_as_tool_enabled() -> bool:
    """C5 — retrieval becomes a pull tool (``retrieve``) instead of an auto-inject.

    When on, the unified loop stops auto-injecting GraphRAG context into the
    system prompt and instead advertises the ``retrieve`` tool, scoped to the
    active skill's corpus namespace. Default off → B1 auto-inject parity.
    """
    return _flag("RETRIEVAL_AS_TOOL")


# Meta-tools owned by the runtime loop (not domain tools in the registry).
_LOAD_SKILL_SPEC = {
    "name": "load_skill",
    "description": (
        "Enter a task mode or sub-skill to load its instructions and register "
        "its tools. Call with a top-level mode id (operations, design, qa, "
        "terraform) to reveal its sub-skills, then call again with a sub-skill "
        "id to activate it. Only load what the task needs."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "skill_id": {
                "type": "string",
                "description": "A mode id or sub-skill id to load.",
            }
        },
        "required": ["skill_id"],
    },
}

_SPAWN_SUBAGENT_SPEC = {
    "name": "spawn_subagent",
    "description": (
        "Offload one bounded subtask to a subagent with a clean context; it "
        "does the single task and returns only the result. Use for "
        "read-and-analyze, summarising long content, or run-a-retrieval-and-"
        "return-just-the-answer — to keep your own context focused."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "task": {
                "type": "string",
                "description": "The single, self-contained subtask to perform.",
            },
            "tools": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Optional tool ids the subagent may use (default: read-only).",
            },
        },
        "required": ["task"],
    },
}

# C5 — retrieval-as-a-tool. Advertised only when RETRIEVAL_AS_TOOL is on; the
# namespace is bound by the ACTIVE SKILL (agent._active_retrieval_scope), not by
# model input, so a turn only ever reads its own skill's corpus.
_RETRIEVE_SPEC = {
    "name": "retrieve",
    "description": (
        "Search the active skill's knowledge corpus for grounding passages. "
        "Call this when you need facts/documentation to ground an answer; the "
        "corpus is scoped to the task mode you are in."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "What to look up."},
            "top_k": {"type": "integer", "description": "Max passages (default 6)."},
        },
        "required": ["query"],
    },
}


def _base_specs(agent: Any) -> List[Dict[str, Any]]:
    """Agent's native tool specs, plus the ``retrieve`` tool (C5) and the
    cognitive tools (D1/D2/D4) when their flags are on."""
    specs = list(getattr(agent, "tools", []) or [])
    if retrieval_as_tool_enabled():
        specs = specs + [dict(_RETRIEVE_SPEC)]
    if cognitive_tools_enabled():
        specs = specs + cognitive_tool_specs()
    if discovery_tools_enabled():
        specs = specs + discovery_tool_specs()
    if terraform_tools_enabled():
        specs = specs + terraform_tool_specs()
    if pricing_tools_enabled():
        specs = specs + pricing_tool_specs()
    return specs


# Service-name normalisation for the forced remove-connection heuristic
# (mirrors agent.py to preserve canvas parity).
_SERVICE_MAP = {
    "cloud_iam": "identity_and_access_management",
    "iam": "identity_and_access_management",
    "cloudiam": "identity_and_access_management",
    "dataflow": "dataflow",
    "data_flow": "dataflow",
    "bigquery": "bigquery",
    "big_query": "bigquery",
    "bq": "bigquery",
    "pubsub": "pubsub",
    "pub_sub": "pubsub",
    "pub/sub": "pubsub",
    "bigtable": "bigtable",
    "big_table": "bigtable",
    "cloud_storage": "cloud_storage",
    "gcs": "cloud_storage",
    "storage": "cloud_storage",
    "cloud_functions": "cloud_functions",
    "functions": "cloud_functions",
    "cloud_run": "cloud_run",
    "run": "cloud_run",
    "vertex_ai": "vertex_ai",
    "vertex": "vertex_ai",
    "cloud_kms": "key_management_service",
    "kms": "key_management_service",
    "firestore": "firestore",
    "looker": "looker",
}


def _truncate_text(text: Any, max_chars: int) -> str:
    s = str(text or "")
    if max_chars <= 0:
        return ""
    return s if len(s) <= max_chars else s[:max_chars]


def _assemble_messages(
    agent: Any, message: str, chat_history: Optional[List[Dict]], force_web_search: bool
) -> Tuple[List[Dict[str, Any]], bool]:
    """Build the initial Messages-API ``messages`` list (parity with legacy)."""
    messages: List[Dict[str, Any]] = []

    if chat_history:
        recent = chat_history[-10:] if len(chat_history) > 10 else chat_history
        for msg in recent:
            messages.append(
                {
                    "role": msg["role"],
                    "content": _truncate_text(msg.get("content"), 1400),
                }
            )

    used_web_search = False
    web_context = ""
    if force_web_search:
        try:
            from tools.perplexity_search import perplexity_search

            web_context = _truncate_text(perplexity_search(message), 2000)
            used_web_search = True
        except Exception as exc:  # noqa: BLE001 - web search must never break a turn
            logger.warning("native_loop: forced web search failed: %s", exc)

    if web_context:
        messages.append(
            {
                "role": "user",
                "content": (
                    f"{message}\n\n[Web Search Results]:\n{web_context}\n\n"
                    "Use this real-time information to provide an accurate "
                    "response. Synthesize with your expertise."
                ),
            }
        )
    else:
        messages.append({"role": "user", "content": message})

    return messages, used_web_search


def _build_graphrag_context(agent: Any, message: str) -> str:
    """Auto-retrieve context and wrap it as untrusted data (H1)."""
    if not (getattr(agent, "rag_enabled", False) and getattr(agent, "knowledge_base", None)):
        return ""
    try:
        ctx = agent.knowledge_base.get_context(
            message,
            k=4,
            max_chars=int(os.getenv("DIANA_AGENT_GRAPHRAG_MAX_CHARS") or "1800"),
            max_chunk_chars=int(os.getenv("DIANA_AGENT_GRAPHRAG_MAX_CHUNK_CHARS") or "600"),
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("native_loop: GraphRAG retrieval failed: %s", exc)
        return ""
    if ctx:
        # H1: the retrieved context is injected into the system prompt — wrap it
        # as untrusted data so embedded instructions can't hijack the agent.
        return wrap_untrusted(ctx, source="knowledge_base")
    return ""


def _build_request_kwargs(
    agent: Any,
    base_system: str,
    graphrag_context: str,
    messages: List[Dict[str, Any]],
    *,
    tools: Optional[List[Dict[str, Any]]] = None,
    extra_system: str = "",
) -> Dict[str, Any]:
    """Build Messages-API kwargs (shared by create + stream), with caching shape."""
    tool_specs = agent.tools if tools is None else tools
    kwargs: Dict[str, Any] = {
        "model": agent.model,
        "max_tokens": agent.max_tokens,
        "messages": messages,
    }
    if getattr(agent, "use_prompt_caching", False):
        system_with_cache = [
            {"type": "text", "text": base_system, "cache_control": {"type": "ephemeral"}}
        ]
        if extra_system:
            system_with_cache.append({"type": "text", "text": extra_system})
        if graphrag_context:
            system_with_cache.append(
                {
                    "type": "text",
                    "text": (
                        "#############################################################\n"
                        "# GRAPHRAG KNOWLEDGE CONTEXT (TRUNCATED)\n"
                        "#############################################################\n"
                        f"{graphrag_context}\n"
                    ),
                    "cache_control": {"type": "ephemeral"},
                }
            )
        tools_with_cache = []
        for i, tool in enumerate(tool_specs):
            tool_copy = dict(tool)
            if i == len(tool_specs) - 1:
                tool_copy["cache_control"] = {"type": "ephemeral"}
            tools_with_cache.append(tool_copy)
        kwargs["system"] = system_with_cache
        kwargs["tools"] = tools_with_cache
        kwargs["extra_headers"] = {"anthropic-beta": "prompt-caching-2024-07-31"}
        return kwargs

    system_no_cache = base_system
    if extra_system:
        system_no_cache = f"{system_no_cache}\n\n{extra_system}"
    if graphrag_context:
        system_no_cache = (
            f"{system_no_cache}\n\n"
            "#############################################################\n"
            "# GRAPHRAG KNOWLEDGE CONTEXT (TRUNCATED)\n"
            "#############################################################\n"
            f"{graphrag_context}\n"
        )
    kwargs["system"] = system_no_cache
    kwargs["tools"] = tool_specs
    return kwargs


def _create_response(
    agent: Any,
    base_system: str,
    graphrag_context: str,
    messages: List[Dict[str, Any]],
    *,
    tools: Optional[List[Dict[str, Any]]] = None,
    extra_system: str = "",
):
    """Call the Messages API, mirroring legacy prompt-caching request shape.

    ``tools`` defaults to the agent's native tool list (B1 parity); the
    progressive path (B2) passes a dynamic per-turn spec list. ``extra_system``
    appends a cached system block (used for the skills/modes addendum).
    """
    kwargs = _build_request_kwargs(
        agent, base_system, graphrag_context, messages, tools=tools, extra_system=extra_system
    )
    return agent.client.messages.create(**kwargs)


def _account_usage(response: Any, model: str, budget: BudgetTracker, token_usage: Dict[str, Any]) -> None:
    usage = getattr(response, "usage", None)
    if usage is None:
        return
    input_tokens = int(getattr(usage, "input_tokens", 0) or 0)
    output_tokens = int(getattr(usage, "output_tokens", 0) or 0)
    cache_read = int(getattr(usage, "cache_read_input_tokens", 0) or 0)
    non_cached_input = max(0, input_tokens - cache_read)
    cost = non_cached_input * 0.000003 + cache_read * 0.0000003 + output_tokens * 0.000015
    token_usage["input"] += input_tokens
    token_usage["output"] += output_tokens
    token_usage["cached"] += cache_read
    token_usage["cost"] += cost
    budget.add(model=model, input_tokens=input_tokens, output_tokens=output_tokens)


def _response_text(response: Any) -> str:
    return "".join(
        getattr(b, "text", "") or "" for b in response.content if getattr(b, "text", "")
    )


def _force_remove_action(message: str, final_text: str, actions: List[str]) -> Tuple[str, List[str]]:
    """Reproduce the legacy forced remove-connection action injection."""
    message_lower = message.lower()
    has_remove = any('"type": "remove_' in a or '"type":"remove_' in a for a in actions)
    if has_remove or not ("remove" in message_lower or "delete" in message_lower):
        return final_text, actions
    conn_match = re.search(
        r"(?:remove|delete)\s+(?:the\s+)?connection\s+(?:between\s+)?"
        r"([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+(?:and|to)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)",
        message,
        re.IGNORECASE,
    )
    if not conn_match:
        return final_text, actions
    frm = conn_match.group(1).strip().lower().replace(" ", "_")
    to = conn_match.group(2).strip().lower().replace(" ", "_")
    frm = _SERVICE_MAP.get(frm, frm)
    to = _SERVICE_MAP.get(to, to)
    tag = (
        f'<action>{{"type": "remove_connection", "from": "{frm}", "to": "{to}", '
        f'"message": "Removing connection between {frm} and {to}"}}</action>'
    )
    final_text = tag + "\n\n" + final_text
    return final_text, re.findall(_ACTION_PATTERN, final_text, re.DOTALL)


def _persist_actions(actions: List[str], session_id: Optional[str]) -> None:
    """Parse ``<action>`` tags and persist architecture nodes/edges (parity)."""
    if not actions:
        return
    nodes: List[Dict[str, Any]] = []
    edges: List[Dict[str, Any]] = []
    action_types: Dict[str, int] = {}
    for action_json in actions:
        try:
            action = json.loads(action_json.strip())
        except Exception:  # noqa: BLE001
            continue
        atype = action.get("type", "unknown")
        action_types[atype] = action_types.get(atype, 0) + 1
        if atype == "service":
            nodes.append(
                {
                    "id": action.get("key"),
                    "type": "gcpService",
                    "data": {
                        "serviceKey": action.get("key"),
                        "label": action.get("label"),
                        "cluster": action.get("cluster", ""),
                    },
                    "position": {"x": 0, "y": 0},
                }
            )
        elif atype == "connection":
            edges.append(
                {
                    "id": f"{action.get('from')}-{action.get('to')}",
                    "source": action.get("from"),
                    "target": action.get("to"),
                    "label": action.get("label", ""),
                }
            )
    is_new = action_types.get("clear", 0) > 0
    if nodes and session_id:
        try:
            from database import db

            db.update_architecture(
                session_id,
                {"nodes": nodes, "edges": edges, "timestamp": json.dumps({})},
                is_new=is_new,
            )
            logger.info(
                "native_loop: architecture saved (%d nodes, %d edges, new=%s)",
                len(nodes),
                len(edges),
                is_new,
            )
        except Exception as exc:  # noqa: BLE001
            logger.error("native_loop: failed to persist architecture: %s", exc)


def _finalize_answer(
    agent: Any,
    message: str,
    final_text: str,
    *,
    used_web_search: bool,
    steps: List[Dict[str, Any]],
    token_usage: Dict[str, Any],
    session_id: Optional[str],
) -> Tuple[str, bool, List[Dict[str, Any]], Dict[str, Any]]:
    """Shared final-answer handling (action parsing, persistence, caching)."""
    actions = re.findall(_ACTION_PATTERN, final_text, re.DOTALL)
    final_text, actions = _force_remove_action(message, final_text, actions)
    _persist_actions(actions, session_id)

    steps.append(
        {"step": "Response Ready", "description": "Analysis complete", "status": "completed"}
    )

    if "<action>" not in final_text:
        try:
            agent.response_cache.set(
                message,
                {
                    "response": final_text,
                    "used_web_search": used_web_search,
                    "token_usage": dict(token_usage),
                },
                session_id or "",
            )
        except Exception:  # noqa: BLE001 - caching is best-effort
            pass
    return final_text, used_web_search, steps, token_usage


def _maybe_cached_response(
    agent: Any, message: str, session_id: Optional[str], force_web_search: bool
) -> Optional[Tuple[str, bool, List[Dict[str, Any]], Dict[str, Any]]]:
    """Return a cached response tuple (parity with legacy), else ``None``.

    Mirrors ``agent.py``: skip cache for update requests and forced web search.
    """
    if any(word in message.lower() for word in _UPDATE_WORDS):
        return None
    if force_web_search:
        return None
    cache = getattr(agent, "response_cache", None)
    if cache is None:
        return None
    try:
        cached = cache.get(message, session_id or "")
    except Exception:  # noqa: BLE001
        return None
    if not cached:
        return None
    return (
        cached["response"],
        cached.get("used_web_search", False),
        [{"type": "cache", "description": "Retrieved from cache"}],
        cached.get("token_usage", dict(_ZERO_USAGE)),
    )


def _greeting_fast_path(agent: Any, message: str) -> Optional[str]:
    """Return a fast greeting response (parity with legacy), else ``None``."""
    message_lower = message.lower().strip()
    is_designer_message = "ARCHITECTURE DESIGNER" in message or "ACTION MODE" in message
    has_architecture_keywords = any(
        kw in message_lower for kw in ["design", "architecture", "diagram", "build", "create"]
    )
    is_simple_greeting = message_lower in _SIMPLE_GREETINGS or (
        len(message.split()) <= 3
        and any(
            message_lower == g
            or message_lower.startswith(g + " ")
            or message_lower.startswith(g + ",")
            for g in _SIMPLE_GREETINGS
        )
    )
    if not (is_simple_greeting and not is_designer_message and not has_architecture_keywords):
        return None

    intro_response: Optional[str] = None
    if getattr(agent, "rag_enabled", False) and getattr(agent, "knowledge_base", None):
        try:
            intro_context = agent.knowledge_base.get_context(
                "Diana greeting hello introduction Flow 1 New User", k=3
            )
            if intro_context and len(intro_context) > 100:
                diana_response: List[str] = []
                capture = False
                for line in intro_context.split("\n"):
                    line_clean = line.strip()
                    if "Diana:" in line and ("Hello" in line or "cloud architecture" in line):
                        diana_response.append(line.split("Diana:", 1)[1].strip())
                        capture = True
                    elif (
                        capture
                        and line_clean
                        and not line_clean.startswith("[")
                        and not line_clean.startswith("User:")
                    ):
                        if "Diana:" in line_clean or "User:" in line_clean:
                            break
                        diana_response.append(line_clean)
                    elif "User:" in line and capture:
                        break
                if diana_response:
                    intro_response = " ".join(diana_response)
        except Exception as exc:  # noqa: BLE001
            logger.warning("native_loop: greeting RAG lookup failed: %s", exc)

    if not intro_response or len(intro_response) < 50:
        intro_response = _GREETING_FALLBACK
    return intro_response


def _buffer_append(agent: Any, role: str, content: str) -> None:
    buf = getattr(agent, "conversation_buffer", None)
    if buf is not None:
        try:
            buf.append({"role": role, "content": content})
        except Exception:  # noqa: BLE001
            pass


async def run_native_turn(
    agent: Any,
    message: str,
    *,
    chat_history: Optional[List[Dict]] = None,
    force_web_search: bool = False,
    session_id: Optional[str] = None,
    cloud_provider: Optional[str] = None,
    tenant_id: Optional[str] = None,
    out_trace: Optional[Dict[str, Any]] = None,
) -> Tuple[str, bool, List[Dict[str, Any]], Dict[str, Any]]:
    """Run one Diana turn through the runtime-owned native tool loop.

    ``out_trace`` (optional) is populated with ``loaded_skills`` and
    ``tool_calls`` for the caller (DianaRuntime) to surface for tracing/evals.
    """
    if out_trace is not None:
        out_trace.setdefault("loaded_skills", [])
        out_trace.setdefault("tool_calls", [])

    # Per-turn state exposed to tool execution (parity with legacy process_message).
    agent._current_session_id = session_id
    agent._cloud_provider = cloud_provider
    agent._token_usage = dict(_ZERO_USAGE)
    # C5: active skill's corpus namespace for the `retrieve` tool. Set when a
    # skill is loaded (progressive path); None = unscoped/global.
    agent._active_retrieval_scope = None

    # Pre-loop short-circuits (parity): cached response, then greeting fast-path.
    cached = _maybe_cached_response(agent, message, session_id, force_web_search)
    if cached is not None:
        logger.info("native_loop: returning cached response")
        _buffer_append(agent, "assistant", cached[0])
        return cached

    _buffer_append(agent, "user", message)

    greeting = _greeting_fast_path(agent, message)
    if greeting is not None:
        logger.info("native_loop: greeting fast-path")
        _buffer_append(agent, "assistant", greeting)
        return (
            greeting,
            False,
            [{"step": "Quick Response", "description": "Fast greeting response", "status": "completed"}],
            dict(_ZERO_USAGE),
        )

    steps: List[Dict[str, Any]] = []
    token_usage: Dict[str, Any] = {"input": 0, "output": 0, "cached": 0, "cost": 0}
    budget = BudgetTracker(RunBudget.from_env())

    base_system = agent.system_message
    # C5: when retrieval is a pull tool, do NOT auto-inject context — the model
    # calls `retrieve` (scoped to the active skill) when it needs grounding.
    graphrag_context = (
        "" if retrieval_as_tool_enabled() else _build_graphrag_context(agent, message)
    )
    if graphrag_context:
        steps.append(
            {
                "step": "Knowledge Retrieval",
                "description": "Retrieved relevant knowledge from Qdrant (vector store)",
                "status": "completed",
            }
        )

    messages, used_web_search = _assemble_messages(
        agent, message, chat_history, force_web_search
    )

    # B2/B5/B6 — progressive disclosure + dynamic tool registration + subagents.
    # Flag-gated so the default unified path stays at B1 parity.
    if progressive_skills_enabled():
        return await _run_progressive_loop(
            agent,
            message,
            base_system=base_system,
            graphrag_context=graphrag_context,
            messages=messages,
            used_web_search=used_web_search,
            steps=steps,
            token_usage=token_usage,
            budget=budget,
            session_id=session_id,
            tenant_id=tenant_id,
            out_trace=out_trace,
        )

    partial_text = ""
    tool_call_count = 0
    while tool_call_count < _MAX_TOOL_CALLS:
        # B7: graceful budget abort with a partial, honest answer.
        if budget.exceeded():
            logger.warning("native_loop: run budget exceeded: %s", budget.reason())
            notice = budget.partial_notice()
            final = f"{partial_text.strip()}\n\n{notice}".strip() if partial_text.strip() else notice
            return final, used_web_search, steps, token_usage

        response = _create_response(
            agent, base_system, graphrag_context, messages, tools=_base_specs(agent)
        )
        _account_usage(response, agent.model, budget, token_usage)

        text_now = _response_text(response)
        if text_now.strip():
            partial_text = text_now

        if response.stop_reason == "tool_use":
            tool_results = []
            for block in response.content:
                if getattr(block, "type", None) == "tool_use":
                    if block.name == "search_web":
                        used_web_search = True
                    # _execute_tool is synchronous and may block for a long time
                    # (network I/O; estimate_pricing runs for minutes) — run it
                    # off the event loop, as the tool registry already does.
                    result = await asyncio.to_thread(
                        agent._execute_tool, block.name, block.input, session_id
                    )
                    tool_results.append(
                        {
                            "type": "tool_result",
                            "tool_use_id": block.id,
                            "content": result,
                        }
                    )
            messages.append({"role": "assistant", "content": response.content})
            messages.append({"role": "user", "content": tool_results})
            tool_call_count += 1
            continue

        # Final answer.
        return _finalize_answer(
            agent,
            message,
            _response_text(response),
            used_web_search=used_web_search,
            steps=steps,
            token_usage=token_usage,
            session_id=session_id,
        )

    # Tool-call ceiling hit without a final answer: return best partial text.
    logger.warning("native_loop: max tool calls (%d) reached", _MAX_TOOL_CALLS)
    return (partial_text or "").strip(), used_web_search, steps, token_usage


# ---------------------------------------------------------------------------
# B2/B5/B6 — progressive disclosure, dynamic tool registration, subagents
# ---------------------------------------------------------------------------

_MAX_PROGRESSIVE_ROUNDS = 10


def _skills_addendum(skill_registry: Any) -> str:
    """System addendum that turns the loop into a load_skill-driven agent."""
    lines = [
        "# TASK MODES — progressive disclosure",
        "",
        "You begin with a small base tool surface (web/doc search, cloud-icon "
        "lookup, current-architecture read). For specialised work, call the "
        "`load_skill` tool with a top-level MODE id to reveal its sub-skills, "
        "then call `load_skill` again with a SUB-SKILL id to register that "
        "skill's tools and open its retrieval scope. Load only what the task "
        "needs; answer directly with base tools when that is sufficient.",
        "",
        # D3 — runtime-native multi-hop reasoning. The loop itself does the
        # decomposition; this nudges the model to work a hard question in hops
        # using the `retrieve` tool, rather than answering in one shot.
        "For multi-part, comparative or chained questions, decompose the "
        "question into sub-questions and work them one hop at a time: retrieve "
        "(or use a tool) for each sub-question, reason over what comes back, "
        "then synthesise a single grounded answer. Offload a self-contained hop "
        "to a subagent when it would otherwise bloat your context.",
        "",
        "Top-level modes:",
    ]
    try:
        for mode in skill_registry.modes():
            lines.append(f"- {mode.id}: {mode.description}")
    except Exception:  # noqa: BLE001
        pass
    return "\n".join(lines)


def _open_mode_text(result: Any) -> str:
    lines = [f"Mode '{result.id}' opened — {result.title}.", "", "Sub-skills (call load_skill with one of these ids):"]
    for sub in result.sub_skills:
        flag = " [planned]" if sub.status != "active" else ""
        lines.append(f"- {sub.id}{flag}: {sub.description}")
    lines.append("")
    lines.append("Base tools remain available. Load a sub-skill to add its tools.")
    return "\n".join(lines)


def _load_skill_text(result: Any, registered: List[str]) -> str:
    parts = [f"Skill '{result.id}' loaded — {result.title}."]
    if registered:
        parts.append("Registered tools: " + ", ".join(registered) + ".")
    else:
        parts.append("No extra tools needed beyond the base surface.")
    if result.retrieval_scope:
        parts.append(f"Retrieval scope: {result.retrieval_scope}.")
    if result.status != "active":
        parts.append(
            "NOTE: this sub-skill is planned — its deep tooling is not built "
            "yet; do the best you can with available tools and say so."
        )
    if result.instructions:
        parts.append("\nInstructions:\n" + _truncate_text(result.instructions, 1200))
    return "\n".join(parts)


async def _run_progressive_loop(
    agent: Any,
    message: str,
    *,
    base_system: str,
    graphrag_context: str,
    messages: List[Dict[str, Any]],
    used_web_search: bool,
    steps: List[Dict[str, Any]],
    token_usage: Dict[str, Any],
    budget: BudgetTracker,
    session_id: Optional[str],
    tenant_id: Optional[str],
    out_trace: Optional[Dict[str, Any]],
) -> Tuple[str, bool, List[Dict[str, Any]], Dict[str, Any]]:
    """Load-on-demand loop: base tools + load_skill (+ spawn_subagent)."""
    from runtime.tool_registry import UnifiedToolRegistry
    from skills.loader import registry as skill_registry

    tool_registry = UnifiedToolRegistry(agent=agent)

    # Per-turn active tool surface starts at the base (B5).
    active_tool_ids: List[str] = list(tool_registry.base_tool_ids())
    # C5: expose `retrieve` (scoped to the active skill) as a base pull tool.
    if retrieval_as_tool_enabled():
        tool_registry.register_native_spec(_RETRIEVE_SPEC)
        active_tool_ids.append("retrieve")
    # D1/D2/D4: expose the cognitive tools (world_model, predict_cost,
    # predict_availability, validate_plan) as base pull tools when
    # DIANA_COGNITIVE_TOOLS is on. Executed via agent._execute_tool.
    if cognitive_tools_enabled():
        for spec in cognitive_tool_specs():
            tool_registry.register_native_spec(spec)
            if spec["name"] not in active_tool_ids:
                active_tool_ids.append(spec["name"])
    # E3: expose `ingest_discovery` (discovery -> World Model + canvas) as a
    # base pull tool when DIANA_DISCOVERY_TOOLS is on. Executed via
    # agent._execute_tool.
    if discovery_tools_enabled():
        for spec in discovery_tool_specs():
            tool_registry.register_native_spec(spec)
            if spec["name"] not in active_tool_ids:
                active_tool_ids.append(spec["name"])
    # G: expose the `terraform` tool (World Model -> .tf, validate, plan,
    # drift) as a base pull tool when DIANA_TERRAFORM_TOOLS is on. Executed
    # via agent._execute_tool.
    if terraform_tools_enabled():
        for spec in terraform_tool_specs():
            tool_registry.register_native_spec(spec)
            if spec["name"] not in active_tool_ids:
                active_tool_ids.append(spec["name"])
    # Pricing: expose `estimate_pricing` (official Google Cloud calculator via
    # the Pricing Agent) when PRICING_AGENT_URL is configured. Executed via
    # agent._execute_tool.
    if pricing_tools_enabled():
        for spec in pricing_tool_specs():
            tool_registry.register_native_spec(spec)
            if spec["name"] not in active_tool_ids:
                active_tool_ids.append(spec["name"])
    meta_specs: List[Dict[str, Any]] = [dict(_LOAD_SKILL_SPEC)]
    if subagents_enabled():
        meta_specs.append(dict(_SPAWN_SUBAGENT_SPEC))
    addendum = _skills_addendum(skill_registry)

    def _trace_tool(tool_id: str, kind: str) -> None:
        if out_trace is not None:
            out_trace["tool_calls"].append({"tool": tool_id, "kind": kind})

    def _record_skill(skill_id: str) -> None:
        if out_trace is not None and skill_id not in out_trace["loaded_skills"]:
            out_trace["loaded_skills"].append(skill_id)
        steps.append(
            {"step": "Skill Loaded", "description": f"load_skill({skill_id})", "status": "completed"}
        )

    partial_text = ""
    rounds = 0
    while rounds < _MAX_PROGRESSIVE_ROUNDS:
        if budget.exceeded():
            logger.warning("native_loop[prog]: run budget exceeded: %s", budget.reason())
            notice = budget.partial_notice()
            final = f"{partial_text.strip()}\n\n{notice}".strip() if partial_text.strip() else notice
            return final, used_web_search, steps, token_usage

        specs = tool_registry.specs_for(active_tool_ids) + meta_specs
        response = _create_response(
            agent, base_system, graphrag_context, messages, tools=specs, extra_system=addendum
        )
        _account_usage(response, agent.model, budget, token_usage)

        text_now = _response_text(response)
        if text_now.strip():
            partial_text = text_now

        if response.stop_reason != "tool_use":
            return _finalize_answer(
                agent,
                message,
                _response_text(response),
                used_web_search=used_web_search,
                steps=steps,
                token_usage=token_usage,
                session_id=session_id,
            )

        tool_results: List[Dict[str, Any]] = []
        for block in response.content:
            if getattr(block, "type", None) != "tool_use":
                continue
            name = block.name
            tool_input = block.input or {}

            if name == "load_skill":
                skill_id = str(tool_input.get("skill_id") or "").strip()
                result = skill_registry.load(skill_id)
                _trace_tool(f"load_skill:{skill_id}", "meta")
                if result.kind == "mode":
                    content = _open_mode_text(result)
                elif result.kind == "skill":
                    registered = [
                        tid for tid in result.register_tools if tool_registry.has(tid)
                    ]
                    for tid in registered:
                        if tid not in active_tool_ids:
                            active_tool_ids.append(tid)
                    # C5: bind the `retrieve` tool to this skill's corpus.
                    agent._active_retrieval_scope = result.retrieval_scope
                    _record_skill(result.id)
                    content = _load_skill_text(result, registered)
                else:
                    modes = ", ".join(skill_registry.mode_ids())
                    content = (
                        f"Unknown skill '{skill_id}'. Available modes: {modes}. "
                        "Call load_skill with a mode id first."
                    )
            elif name == "spawn_subagent":
                _trace_tool("spawn_subagent", "meta")
                content = await _dispatch_subagent(
                    agent,
                    tool_registry,
                    tool_input,
                    budget=budget,
                    token_usage=token_usage,
                    session_id=session_id,
                    tenant_id=tenant_id,
                )
            else:
                if name == "search_web":
                    used_web_search = True
                _trace_tool(name, "domain")
                content = await tool_registry.execute(
                    name, tool_input, session_id=session_id, tenant_id=tenant_id
                )

            tool_results.append(
                {"type": "tool_result", "tool_use_id": block.id, "content": content}
            )

        messages.append({"role": "assistant", "content": response.content})
        messages.append({"role": "user", "content": tool_results})
        rounds += 1

    logger.warning("native_loop[prog]: max rounds (%d) reached", _MAX_PROGRESSIVE_ROUNDS)
    return (partial_text or "").strip(), used_web_search, steps, token_usage


async def _dispatch_subagent(
    agent: Any,
    tool_registry: Any,
    tool_input: Dict[str, Any],
    *,
    budget: BudgetTracker,
    token_usage: Dict[str, Any],
    session_id: Optional[str],
    tenant_id: Optional[str],
) -> str:
    """Run a bounded subagent (B6) and return only its result text."""
    from runtime.subagent import run_subagent

    task = str(tool_input.get("task") or "").strip()
    if not task:
        return "Error: spawn_subagent requires a non-empty 'task'."
    requested = [str(t) for t in (tool_input.get("tools") or [])]
    try:
        return await run_subagent(
            agent,
            task,
            tool_ids=requested,
            tool_registry=tool_registry,
            budget=budget,
            token_usage=token_usage,
            session_id=session_id,
            tenant_id=tenant_id,
        )
    except Exception as exc:  # noqa: BLE001 - subagent must never crash the parent
        logger.exception("native_loop: subagent failed")
        return f"Subagent error: {exc}"


# ---------------------------------------------------------------------------
# B8 — streaming through the unified loop
# ---------------------------------------------------------------------------


async def run_native_turn_stream(
    agent: Any,
    message: str,
    *,
    chat_history: Optional[List[Dict]] = None,
    force_web_search: bool = False,
    session_id: Optional[str] = None,
    cloud_provider: Optional[str] = None,
    tenant_id: Optional[str] = None,
    system_override: Optional[str] = None,
    persist: bool = True,
):
    """Async generator streaming one Diana turn through the unified loop.

    Yields event dicts:
      * ``{"type": "delta", "text": <chunk>}`` — answer text as it arrives;
      * ``{"type": "final", "text", "used_web_search", "steps", "token_usage"}``.

    Streams text deltas each round via the Messages **stream** API, executing any
    tool rounds in between (non-streamed).

    ``system_override`` replaces ``agent.system_message`` for this turn (used by
    ``/chat/stream`` to pass its provider-aware, arch-aware designer prompt).
    ``persist=False`` is **endpoint-owned mode**: skip the cache short-circuit and
    the loop's own action→architecture persistence so the caller can apply its
    own (e.g. the canvas React-Flow node shape + versioning) — the loop just
    streams text + runs tools and returns the raw final text.
    """
    agent._current_session_id = session_id
    agent._cloud_provider = cloud_provider
    agent._token_usage = dict(_ZERO_USAGE)

    if persist:
        cached = _maybe_cached_response(agent, message, session_id, force_web_search)
        if cached is not None:
            text, uws, steps, tu = cached
            _buffer_append(agent, "assistant", text)
            if text:
                yield {"type": "delta", "text": text}
            yield {"type": "final", "text": text, "used_web_search": uws, "steps": steps, "token_usage": tu}
            return

    _buffer_append(agent, "user", message)

    if persist:
        greeting = _greeting_fast_path(agent, message)
        if greeting is not None:
            _buffer_append(agent, "assistant", greeting)
            yield {"type": "delta", "text": greeting}
            yield {
                "type": "final",
                "text": greeting,
                "used_web_search": False,
                "steps": [{"step": "Quick Response", "description": "Fast greeting response", "status": "completed"}],
                "token_usage": dict(_ZERO_USAGE),
            }
            return

    steps: List[Dict[str, Any]] = []
    token_usage: Dict[str, Any] = {"input": 0, "output": 0, "cached": 0, "cost": 0}
    budget = BudgetTracker(RunBudget.from_env())
    base_system = system_override or agent.system_message
    graphrag_context = _build_graphrag_context(agent, message)
    if graphrag_context:
        steps.append(
            {
                "step": "Knowledge Retrieval",
                "description": "Retrieved relevant knowledge from Qdrant (vector store)",
                "status": "completed",
            }
        )
    messages, used_web_search = _assemble_messages(
        agent, message, chat_history, force_web_search
    )

    partial_text = ""
    rounds = 0
    while rounds < _MAX_TOOL_CALLS:
        if budget.exceeded():
            notice = budget.partial_notice()
            yield {"type": "delta", "text": "\n\n" + notice}
            final = f"{partial_text.strip()}\n\n{notice}".strip() if partial_text.strip() else notice
            yield {"type": "final", "text": final, "used_web_search": used_web_search, "steps": steps, "token_usage": token_usage}
            return

        kwargs = _build_request_kwargs(agent, base_system, graphrag_context, messages)
        round_text = ""
        final_message = None
        with agent.client.messages.stream(**kwargs) as stream:
            for chunk in stream.text_stream:
                if chunk:
                    round_text += chunk
                    yield {"type": "delta", "text": chunk}
            final_message = stream.get_final_message()

        _account_usage(final_message, agent.model, budget, token_usage)
        if round_text.strip():
            partial_text = round_text

        if getattr(final_message, "stop_reason", None) == "tool_use":
            tool_results = []
            for block in final_message.content:
                if getattr(block, "type", None) == "tool_use":
                    if block.name == "search_web":
                        used_web_search = True
                    # Off the event loop — see run_native_turn.
                    result = await asyncio.to_thread(
                        agent._execute_tool, block.name, block.input, session_id
                    )
                    tool_results.append(
                        {"type": "tool_result", "tool_use_id": block.id, "content": result}
                    )
            messages.append({"role": "assistant", "content": final_message.content})
            messages.append({"role": "user", "content": tool_results})
            rounds += 1
            continue

        if persist:
            final_text, used_web_search, steps, token_usage = _finalize_answer(
                agent,
                message,
                _response_text(final_message),
                used_web_search=used_web_search,
                steps=steps,
                token_usage=token_usage,
                session_id=session_id,
            )
        else:
            # Endpoint-owned mode: return raw text; caller handles persistence.
            final_text = _response_text(final_message)
        yield {"type": "final", "text": final_text, "used_web_search": used_web_search, "steps": steps, "token_usage": token_usage}
        return

    logger.warning("native_loop[stream]: max tool calls reached")
    yield {
        "type": "final",
        "text": (partial_text or "").strip(),
        "used_web_search": used_web_search,
        "steps": steps,
        "token_usage": token_usage,
    }
