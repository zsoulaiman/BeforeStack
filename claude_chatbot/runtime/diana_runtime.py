"""DianaRuntime — the single unified agent entrypoint (WS1.1).

Per the convergence spec, Diana's two architectures (the legacy
``CloudArchitectureAgent`` loop and the multi-agent Coordinator) collapse into
ONE runtime. This is the substrate for that: a single ``run()`` entrypoint
built on the raw Anthropic **Messages API**, reusing ``agent.py``'s
battle-tested tool loop. (We deliberately do **not** use the Claude Agent SDK,
which spawns the Node Claude Code CLI as a subprocess per run — a poor fit for
this concurrent FastAPI backend and the slim image.)

Rollout discipline (spec hard constraint): everything is gated behind
``DIANA_UNIFIED_RUNTIME``. Migrate one endpoint at a time and prove parity on
the eval set before retiring a legacy path.

B1 increment: ``run()`` now drives its **own** native Anthropic Messages-API
tool loop (``runtime.native_loop.run_native_turn``) instead of delegating to
``CloudArchitectureAgent.process_message``. The runtime is the execution
substrate; it reuses the agent's proven building blocks (client, tools,
``_execute_tool``, system prompt, knowledge base) by composition, so output is
parity-by-construction. The legacy ``process_message`` brain is no longer on the
call path for flag-on turns. (Full deletion of the ``CloudArchitectureAgent``
bridge is B4; the unified tool registry is B5.)

Rollout: keep ``DIANA_UNIFIED_RUNTIME`` off until the eval gate proves parity on
a live stack; flag-off continues to use the legacy path untouched.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

_TRUE = {"1", "true", "yes", "on"}


def unified_runtime_enabled() -> bool:
    """True when the unified runtime should serve flag-gated endpoints."""
    return (os.getenv("DIANA_UNIFIED_RUNTIME") or "").strip().lower() in _TRUE


@dataclass
class RuntimeContext:
    """Per-turn context handed to the runtime."""

    session_id: Optional[str] = None
    history: List[Dict[str, Any]] = field(default_factory=list)
    force_web_search: bool = False
    cloud_provider: Optional[str] = None
    tenant_id: Optional[str] = None
    user_email: Optional[str] = None


@dataclass
class RuntimeResult:
    """Uniform result mirroring ``CloudArchitectureAgent.process_message``."""

    text: str
    used_web_search: bool = False
    steps: List[Dict[str, Any]] = field(default_factory=list)
    token_usage: Dict[str, Any] = field(default_factory=dict)
    # WS1.2 integration: the skill(s) this turn maps to (skill discovery
    # replacing the coordinator routing call). Informational for now — the
    # unified loop will use the matched skill's allowed-tools in WS1.4.
    skills: List[str] = field(default_factory=list)

    def as_legacy_tuple(self):
        """Return the legacy ``(text, used_web_search, steps, token_usage)`` tuple."""
        return self.text, self.used_web_search, self.steps, self.token_usage


class DianaRuntime:
    """One agent loop to rule them all (built incrementally)."""

    def __init__(self, agent: Any = None, skill_registry: Any = None):
        # ``agent`` is injected (the shared CloudArchitectureAgent singleton).
        # Tests pass a fake; production wires the singleton in core/runtime.py.
        self._agent = agent
        self._skill_registry = skill_registry

    @property
    def agent(self) -> Any:
        if self._agent is None:
            # Lazy fallback so the runtime is usable even if constructed bare.
            from core.runtime import agent as shared_agent

            self._agent = shared_agent
        return self._agent

    @property
    def skill_registry(self) -> Any:
        if self._skill_registry is None:
            from skills.loader import registry as default_skill_registry

            self._skill_registry = default_skill_registry
        return self._skill_registry

    def discover_skills(self, message: str) -> List[str]:
        """Skill(s) this turn maps to (skill discovery replacing routing)."""
        try:
            return self.skill_registry.discover(message)
        except Exception:  # noqa: BLE001 - discovery must never break a turn
            return []

    async def run(
        self,
        message: str,
        context: Optional[RuntimeContext] = None,
        *,
        stream: bool = False,
    ) -> RuntimeResult:
        """Execute one Diana turn through the runtime-owned native tool loop.

        The runtime owns the Anthropic Messages-API loop (``run_native_turn``)
        and reuses the agent's proven building blocks by composition, so output
        is parity-by-construction. ``CloudArchitectureAgent.process_message`` is
        no longer on the call path.
        """
        ctx = context or RuntimeContext()
        if stream:
            raise NotImplementedError(
                "Use DianaRuntime.run_stream() for streaming; run() is non-streaming."
            )
        from runtime.native_loop import run_native_turn

        trace: Dict[str, Any] = {}
        text, used_web_search, steps, token_usage = await run_native_turn(
            self.agent,
            message,
            chat_history=ctx.history,
            force_web_search=ctx.force_web_search,
            session_id=ctx.session_id,
            cloud_provider=ctx.cloud_provider,
            tenant_id=ctx.tenant_id,
            out_trace=trace,
        )
        return RuntimeResult(
            text=text,
            used_web_search=bool(used_web_search),
            steps=steps or [],
            token_usage=token_usage or {},
            skills=self._turn_skills(message, trace),
        )

    def _turn_skills(self, message: str, trace: Dict[str, Any]) -> List[str]:
        """Skills for the turn: those actually loaded (B2) ∪ discovery fallback."""
        loaded = list(trace.get("loaded_skills") or [])
        discovered = self.discover_skills(message)
        return list(dict.fromkeys(loaded + discovered))

    async def run_stream(
        self,
        message: str,
        context: Optional[RuntimeContext] = None,
    ):
        """Stream one Diana turn (B8) as SSE-shaped event dicts.

        Emits the same event vocabulary as the legacy ``/api/diana/chat/stream``:
        ``stream.start`` → ``stream.delta`` (repeated) → ``stream.complete``,
        with ``stream.error`` on failure. The HTTP layer serialises each event
        as an SSE ``data:`` line.
        """
        ctx = context or RuntimeContext()
        from runtime.native_loop import run_native_turn_stream

        yield {
            "type": "stream.start",
            "session_id": ctx.session_id,
            "model": getattr(self.agent, "model", None),
        }
        try:
            async for ev in run_native_turn_stream(
                self.agent,
                message,
                chat_history=ctx.history,
                force_web_search=ctx.force_web_search,
                session_id=ctx.session_id,
                cloud_provider=ctx.cloud_provider,
                tenant_id=ctx.tenant_id,
            ):
                if ev["type"] == "delta":
                    if ev.get("text"):
                        yield {"type": "stream.delta", "content": ev["text"]}
                elif ev["type"] == "final":
                    yield {
                        "type": "stream.complete",
                        "result": {
                            "type": "answer",
                            "response": ev.get("text", ""),
                            "questions": [],
                            "context": {},
                        },
                        "used_web_search": bool(ev.get("used_web_search")),
                        "token_usage": ev.get("token_usage") or {},
                        "skills": self._turn_skills(message, {}),
                    }
        except Exception as exc:  # noqa: BLE001 - stream errors surface to the client
            yield {"type": "stream.error", "error": str(exc)}
