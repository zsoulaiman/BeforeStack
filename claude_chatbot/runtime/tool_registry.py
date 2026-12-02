"""Unified tool registry + dynamic per-turn registration (WS1.4 / B5).

The convergence's target is **one** tool registry where a tool is exposed to a
turn only when the active skill registers it — so each turn carries a small,
relevant tool surface instead of the full catalog.

This registry unifies the two tool families that exist today:

* **Native Diana tools** — the four tools baked into ``agent.py``
  (``search_web``, ``search_documents``, ``query_cloud_icons``,
  ``get_current_architecture``). Executed through the agent's proven
  ``_execute_tool`` (synchronous; run off the event loop).
* **Specialist tools** — the ~20 :class:`agents.base.Tool` instances
  (``gcp.billing``, ``github.prs``, mocks, …). Executed through
  :meth:`agents.base.Tool.safe_call`, which preserves the v1 ``ToolResult``
  contract: kill-switch + timeout + ``ok``/``not_configured``/``error``.

Anthropic tool names must match ``^[a-zA-Z0-9_-]{1,64}$``, so dotted ids like
``gcp.billing`` are sanitised to ``gcp_billing`` for the wire and mapped back on
execution.

The native loop holds a per-turn set of active tool ids (base tools + whatever
the active skills register) and asks this registry for (a) the Anthropic specs
to advertise and (b) the executor for a tool the model called.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from dataclasses import dataclass
from typing import Any, Dict, Iterable, List, Optional

logger = logging.getLogger("runtime.tool_registry")

_INVALID_NAME = re.compile(r"[^a-zA-Z0-9_-]")

# The always-on base surface for Diana under the unified runtime: her native
# design/Q&A tools. Specialist (ops) tools are gated behind skill load (B2).
_BASE_NATIVE_TOOLS = (
    "search_web",
    "search_documents",
    "query_cloud_icons",
    "get_current_architecture",
)


def to_anthropic_name(tool_id: str) -> str:
    """Map a canonical tool id to a wire-safe Anthropic tool name."""
    return _INVALID_NAME.sub("_", tool_id)[:64]


@dataclass
class RegisteredTool:
    tool_id: str  # canonical id ("gcp.billing", "search_web")
    anthropic_name: str  # wire-safe name advertised to the model
    spec: Dict[str, Any]  # Anthropic tool spec
    kind: str  # "native" | "specialist"


class UnifiedToolRegistry:
    """One registry over native + specialist tools, with dynamic per-turn specs."""

    def __init__(
        self,
        agent: Any = None,
        specialist_registry: Any = None,
    ):
        self._agent = agent
        self._specialist_registry = specialist_registry
        self._by_id: Dict[str, RegisteredTool] = {}
        self._by_anthropic: Dict[str, RegisteredTool] = {}
        self._build()

    # ------------------------------------------------------------------
    # Construction
    # ------------------------------------------------------------------

    @property
    def agent(self) -> Any:
        if self._agent is None:
            from core.runtime import agent as shared_agent

            self._agent = shared_agent
        return self._agent

    @property
    def specialist_registry(self) -> Any:
        if self._specialist_registry is None:
            from agents.registry import registry as default_registry

            self._specialist_registry = default_registry
        return self._specialist_registry

    def _register(self, rt: RegisteredTool) -> None:
        self._by_id[rt.tool_id] = rt
        self._by_anthropic[rt.anthropic_name] = rt

    def register_native_spec(self, spec: Dict[str, Any]) -> None:
        """Register an extra runtime-owned native tool (e.g. C5 ``retrieve``).

        Executed through the agent's ``_execute_tool`` like the other native
        tools. Names are assumed wire-safe (Anthropic-valid) already.
        """
        name = spec.get("name")
        if not name:
            return
        self._register(
            RegisteredTool(
                tool_id=name, anthropic_name=name, spec=dict(spec), kind="native"
            )
        )

    def _build(self) -> None:
        # Native Diana tools — names are already wire-safe.
        for spec in list(getattr(self.agent, "tools", []) or []):
            name = spec.get("name")
            if not name:
                continue
            self._register(
                RegisteredTool(
                    tool_id=name,
                    anthropic_name=name,
                    spec=dict(spec),
                    kind="native",
                )
            )
        # Specialist tools — dotted ids sanitised for the wire.
        try:
            specialist_tools = self.specialist_registry.tools()
        except Exception as exc:  # noqa: BLE001 - registry must never break a turn
            logger.warning("tool_registry: specialist tools unavailable: %s", exc)
            specialist_tools = {}
        for tool_id, tool in specialist_tools.items():
            an = to_anthropic_name(tool_id)
            schema = getattr(tool, "input_schema", None) or {}
            if not isinstance(schema, dict) or "type" not in schema:
                schema = {"type": "object", "properties": {}}
            description = (
                getattr(tool, "description", "") or f"{tool_id} specialist tool."
            )
            self._register(
                RegisteredTool(
                    tool_id=tool_id,
                    anthropic_name=an,
                    spec={
                        "name": an,
                        "description": description,
                        "input_schema": schema,
                    },
                    kind="specialist",
                )
            )

    # ------------------------------------------------------------------
    # Lookup
    # ------------------------------------------------------------------

    def base_tool_ids(self) -> List[str]:
        """The always-on tools for a turn (Diana's native surface)."""
        return [tid for tid in _BASE_NATIVE_TOOLS if tid in self._by_id]

    def has(self, tool_id: str) -> bool:
        return tool_id in self._by_id

    def resolve(self, tool_id: str) -> Optional[RegisteredTool]:
        return self._by_id.get(tool_id)

    def resolve_anthropic(self, anthropic_name: str) -> Optional[RegisteredTool]:
        return self._by_anthropic.get(anthropic_name)

    def anthropic_name_for(self, tool_id: str) -> Optional[str]:
        rt = self._by_id.get(tool_id)
        return rt.anthropic_name if rt else None

    def specs_for(self, tool_ids: Iterable[str]) -> List[Dict[str, Any]]:
        """Anthropic specs for the given tool ids (deduped, order-preserving)."""
        specs: List[Dict[str, Any]] = []
        seen: set[str] = set()
        for tid in tool_ids:
            rt = self._by_id.get(tid)
            if rt is None or rt.anthropic_name in seen:
                continue
            seen.add(rt.anthropic_name)
            specs.append(dict(rt.spec))
        return specs

    # ------------------------------------------------------------------
    # Execution — preserves the ToolResult contract for specialist tools
    # ------------------------------------------------------------------

    async def execute(
        self,
        anthropic_name: str,
        tool_input: Optional[Dict[str, Any]],
        *,
        session_id: Optional[str] = None,
        tenant_id: Optional[str] = None,
    ) -> str:
        """Execute a tool the model called; return string content for tool_result."""
        rt = self._by_anthropic.get(anthropic_name)
        if rt is None:
            return f"Error: unknown tool '{anthropic_name}'."

        if rt.kind == "native":
            try:
                # agent._execute_tool is synchronous (may do network I/O) — run
                # it off the event loop so the async runtime is not blocked.
                result = await asyncio.to_thread(
                    self.agent._execute_tool, rt.tool_id, tool_input or {}, session_id
                )
                return str(result)
            except Exception as exc:  # noqa: BLE001
                logger.exception("tool_registry: native tool %s failed", rt.tool_id)
                return f"Error executing {rt.tool_id}: {exc}"

        # Specialist tool — go through safe_call to keep the v1 contract.
        tool = self.specialist_registry.tool(rt.tool_id)
        if tool is None:
            return f"Error: tool '{rt.tool_id}' not available."
        try:
            res = await tool.safe_call(tenant_id, tool_input or {})
        except Exception as exc:  # noqa: BLE001 - safe_call already guards, belt+braces
            logger.exception("tool_registry: specialist tool %s failed", rt.tool_id)
            return f"Error executing {rt.tool_id}: {exc}"
        return self._format_tool_result(rt.tool_id, res)

    @staticmethod
    def _format_tool_result(tool_id: str, res: Any) -> str:
        """Render a ToolResult into model-facing content, surfacing status/mock."""
        status = getattr(res, "status", "ok")
        payload: Dict[str, Any] = {
            "tool": tool_id,
            "status": status,
            "data": getattr(res, "data", None),
            "mock": bool(getattr(res, "mock", False)),
        }
        error = getattr(res, "error", None)
        if error:
            payload["error"] = error
        if status == "not_configured":
            payload["note"] = (
                "This integration is not configured; treat the result as "
                "unavailable and say so rather than inventing data."
            )
        try:
            return json.dumps(payload, default=str)[:8000]
        except Exception:  # noqa: BLE001
            return str(payload)[:8000]
