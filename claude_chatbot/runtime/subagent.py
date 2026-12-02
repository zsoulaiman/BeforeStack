"""Subagents for bounded offload (WS1.5 / B6).

The main runtime can spawn a **subagent** to handle one narrow, self-contained
subtask — read-and-analyze, summarise long content, or run-a-retrieval-and-
return-just-the-answer — so the main agent's context stays focused. Subagents:

* get a **clean context** (only the task text + an optional small tool set),
* run a short, budget-bounded Messages-API loop,
* return **only the result string** (the intermediate reasoning/tool chatter
  never pollutes the parent's context),
* are **not** domain specialists and carry no skill tree.

The subagent shares the parent run's :class:`BudgetTracker` and token tally, so
a turn's overall budget cap (B7) still holds across the fan-out.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

from runtime.budget import BudgetTracker
from runtime.native_loop import _account_usage, _response_text

logger = logging.getLogger("runtime.subagent")

_SUBAGENT_MAX_ROUNDS = 4
_DEFAULT_SUBAGENT_TOOLS = ["search_documents"]

_SUBAGENT_SYSTEM = (
    "You are a focused sub-agent spawned by Diana to complete ONE bounded "
    "subtask and return ONLY the result — concise, with no preamble or "
    "meta-commentary. You have a clean context: rely only on the task text and "
    "any tools provided. Do the single task, then answer. If you cannot "
    "complete it, briefly say why."
)


async def run_subagent(
    agent: Any,
    task: str,
    *,
    tool_ids: Optional[List[str]] = None,
    tool_registry: Any = None,
    budget: Optional[BudgetTracker] = None,
    token_usage: Optional[Dict[str, Any]] = None,
    session_id: Optional[str] = None,
    tenant_id: Optional[str] = None,
    max_rounds: int = _SUBAGENT_MAX_ROUNDS,
) -> str:
    """Run a bounded subagent and return only its final result text."""
    from runtime.tool_registry import UnifiedToolRegistry

    registry = tool_registry or UnifiedToolRegistry(agent=agent)

    # Resolve the (optionally) requested tools; default to a read-only set.
    requested = tool_ids if tool_ids else list(_DEFAULT_SUBAGENT_TOOLS)
    allowed = [tid for tid in requested if registry.has(tid)]
    specs = registry.specs_for(allowed)

    sub_max_tokens = min(int(getattr(agent, "max_tokens", 4096) or 4096), 4096)
    messages: List[Dict[str, Any]] = [{"role": "user", "content": task}]

    final_text = ""
    rounds = 0
    while rounds < max_rounds:
        if budget is not None and budget.exceeded():
            logger.warning("subagent: budget exceeded mid-task")
            break

        kwargs: Dict[str, Any] = {
            "model": agent.model,
            "max_tokens": sub_max_tokens,
            "system": _SUBAGENT_SYSTEM,
            "messages": messages,
        }
        if specs:
            kwargs["tools"] = specs
        response = agent.client.messages.create(**kwargs)

        if budget is not None:
            tally = token_usage if token_usage is not None else {
                "input": 0, "output": 0, "cached": 0, "cost": 0
            }
            _account_usage(response, agent.model, budget, tally)

        text_now = _response_text(response)
        if text_now.strip():
            final_text = text_now

        if getattr(response, "stop_reason", None) != "tool_use":
            return final_text.strip()

        tool_results: List[Dict[str, Any]] = []
        for block in response.content:
            if getattr(block, "type", None) != "tool_use":
                continue
            result = await registry.execute(
                block.name, block.input or {}, session_id=session_id, tenant_id=tenant_id
            )
            tool_results.append(
                {"type": "tool_result", "tool_use_id": block.id, "content": result}
            )
        messages.append({"role": "assistant", "content": response.content})
        messages.append({"role": "user", "content": tool_results})
        rounds += 1

    return (final_text or "").strip() or "(subagent produced no result)"
