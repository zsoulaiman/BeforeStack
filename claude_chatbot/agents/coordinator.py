"""Coordinator — routes a user turn to specialists and merges their replies.

Public entry points:

* :meth:`Coordinator.run` — non-streaming.  Returns a fully-resolved
  :class:`AgentRun`.
* :meth:`Coordinator.run_streaming` — pushes events into a
  :class:`StreamBus` instance (which the HTTP handler turns into SSE).

Both honour the limits configured in :class:`AgentsSettings`.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from .base import SpecialistContext, SpecialistResponse, new_run_id
from .registry import SpecialistRegistry
from .registry import registry as default_registry
from .settings import AgentsSettings, get_settings
from .streaming import (
    EVENT_CLARIFICATION,
    EVENT_ROUTE_DECISION,
    EVENT_RUN_COMPLETE,
    EVENT_RUN_ERROR,
    EVENT_SYNTHESIS_COMPLETE,
    EVENT_SYNTHESIS_DELTA,
    StreamBus,
)

logger = logging.getLogger("agents.coordinator")

_PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"


# ---------------------------------------------------------------------------
# Data types
# ---------------------------------------------------------------------------


@dataclass
class RouteDecision:
    specialists: List[str]
    reasoning: str
    confidence: float
    needs_clarification: bool = False
    clarification_question: Optional[str] = None
    forced: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "specialists": self.specialists,
            "reasoning": self.reasoning,
            "confidence": self.confidence,
            "needs_clarification": self.needs_clarification,
            "clarification_question": self.clarification_question,
            "forced": self.forced,
        }


@dataclass
class AgentRun:
    run_id: str
    tenant_id: Optional[str]
    user_email: Optional[str]
    message: str
    decision: RouteDecision
    specialist_responses: List[SpecialistResponse] = field(default_factory=list)
    synthesized_text: str = ""
    status: str = "complete"  # complete | clarification | error
    error: Optional[str] = None
    started_at: float = 0.0
    completed_at: float = 0.0
    total_tokens: Dict[str, int] = field(
        default_factory=lambda: {"input": 0, "output": 0}
    )
    cost_usd: float = 0.0

    @property
    def total_ms(self) -> int:
        if not self.started_at:
            return 0
        return int((self.completed_at - self.started_at) * 1000)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "run_id": self.run_id,
            "tenant_id": self.tenant_id,
            "user_email": self.user_email,
            "message": self.message,
            "decision": self.decision.to_dict(),
            "specialist_responses": [r.to_dict() for r in self.specialist_responses],
            "synthesized_text": self.synthesized_text,
            "status": self.status,
            "error": self.error,
            "total_ms": self.total_ms,
            "total_tokens": self.total_tokens,
            "cost_usd": self.cost_usd,
        }


# ---------------------------------------------------------------------------
# Coordinator
# ---------------------------------------------------------------------------


class Coordinator:
    """Routes one user turn through the specialist mesh."""

    def __init__(
        self,
        reg: Optional[SpecialistRegistry] = None,
        settings: Optional[AgentsSettings] = None,
    ):
        self.registry = reg or default_registry
        self.settings = settings or get_settings()

    # ------------------------------------------------------------------

    async def run(
        self,
        message: str,
        *,
        tenant_id: Optional[str] = None,
        user_email: Optional[str] = None,
        history: Optional[List[Dict[str, Any]]] = None,
        force_specialists: Optional[Sequence[str]] = None,
        bus: Optional[StreamBus] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> AgentRun:
        run_id = new_run_id()
        started = time.perf_counter()
        history = history or []
        metadata = metadata or {}

        async def emit(event: str, payload: Dict[str, Any]) -> None:
            if bus is not None:
                await bus.emit(event, payload)

        # ---- routing ---------------------------------------------------
        if force_specialists:
            decision = RouteDecision(
                specialists=list(force_specialists),
                reasoning="Forced by caller (legacy endpoint or QA bypass).",
                confidence=1.0,
                forced=True,
            )
        else:
            try:
                decision = await self._route(message, history)
            except Exception as exc:
                logger.exception("Routing failed: %s", exc)
                decision = RouteDecision(
                    specialists=[],
                    reasoning=f"router failure: {exc}",
                    confidence=0.0,
                    needs_clarification=False,
                )

        await emit(
            EVENT_ROUTE_DECISION,
            {"run_id": run_id, **decision.to_dict()},
        )

        # ---- clarification path ---------------------------------------
        if decision.needs_clarification and decision.clarification_question:
            await emit(
                EVENT_CLARIFICATION,
                {"run_id": run_id, "question": decision.clarification_question},
            )
            run = AgentRun(
                run_id=run_id,
                tenant_id=tenant_id,
                user_email=user_email,
                message=message,
                decision=decision,
                status="clarification",
                started_at=started,
                completed_at=time.perf_counter(),
            )
            await emit(
                EVENT_RUN_COMPLETE,
                {"run_id": run_id, "total_ms": run.total_ms, "status": run.status},
            )
            return run

        # ---- empty / not-in-scope -------------------------------------
        if not decision.specialists:
            text = (
                "I'm not sure which area this falls under.  Could you tell me more "
                "about whether you're asking about cost, reliability, security, "
                "network/DNS, compliance, the developer platform, or an "
                "architecture/design question?"
            )
            await emit(EVENT_SYNTHESIS_DELTA, {"run_id": run_id, "text": text})
            await emit(
                EVENT_SYNTHESIS_COMPLETE,
                {"run_id": run_id, "text": text, "attributions": []},
            )
            run = AgentRun(
                run_id=run_id,
                tenant_id=tenant_id,
                user_email=user_email,
                message=message,
                decision=decision,
                synthesized_text=text,
                started_at=started,
                completed_at=time.perf_counter(),
            )
            await emit(
                EVENT_RUN_COMPLETE,
                {"run_id": run_id, "total_ms": run.total_ms, "status": run.status},
            )
            return run

        # ---- enforce fan-out cap --------------------------------------
        if len(decision.specialists) > self.settings.max_fanout:
            decision.specialists = decision.specialists[: self.settings.max_fanout]

        # ---- specialist fan-out ---------------------------------------
        responses = await self._invoke_specialists(
            run_id=run_id,
            tenant_id=tenant_id,
            user_email=user_email,
            message=message,
            history=history,
            decision=decision,
            bus=bus,
            metadata=metadata,
        )

        # ---- synthesis -------------------------------------------------
        if len(responses) == 1 and not decision.forced:
            synthesized = responses[0].text
            await emit(EVENT_SYNTHESIS_DELTA, {"run_id": run_id, "text": synthesized})
            await emit(
                EVENT_SYNTHESIS_COMPLETE,
                {
                    "run_id": run_id,
                    "text": synthesized,
                    "attributions": [
                        {
                            "specialist_id": responses[0].specialist_id,
                            "span": [0, len(synthesized)],
                        }
                    ],
                },
            )
        elif len(responses) == 1 and decision.forced:
            # Legacy compat path — Diana invoked directly; just pass through.
            synthesized = responses[0].text
            await emit(EVENT_SYNTHESIS_DELTA, {"run_id": run_id, "text": synthesized})
            await emit(
                EVENT_SYNTHESIS_COMPLETE,
                {
                    "run_id": run_id,
                    "text": synthesized,
                    "attributions": [
                        {
                            "specialist_id": responses[0].specialist_id,
                            "span": [0, len(synthesized)],
                        }
                    ],
                },
            )
        else:
            synthesized = await self._synthesize(
                message, responses, bus=bus, run_id=run_id
            )

        # ---- finalise --------------------------------------------------
        run = AgentRun(
            run_id=run_id,
            tenant_id=tenant_id,
            user_email=user_email,
            message=message,
            decision=decision,
            specialist_responses=responses,
            synthesized_text=synthesized,
            status="complete" if responses else "error",
            started_at=started,
            completed_at=time.perf_counter(),
        )
        run.total_tokens = {
            "input": sum(r.tokens.get("input", 0) for r in responses),
            "output": sum(r.tokens.get("output", 0) for r in responses),
        }
        # Cost estimate: Claude Sonnet 4 → $3/M input, $15/M output (rough).
        run.cost_usd = round(
            run.total_tokens["input"] * 3e-6 + run.total_tokens["output"] * 15e-6,
            6,
        )
        if not responses:
            run.error = "all specialists failed"

        await emit(
            EVENT_RUN_COMPLETE,
            {
                "run_id": run.run_id,
                "total_ms": run.total_ms,
                "status": run.status,
                "cost_usd": run.cost_usd,
                "total_tokens": run.total_tokens,
            },
        )
        return run

    # Streaming variant — identical body, just always passes a bus.
    async def run_streaming(self, bus: StreamBus, **kwargs: Any) -> AgentRun:
        try:
            return await self.run(bus=bus, **kwargs)
        except Exception as exc:
            await bus.emit(EVENT_RUN_ERROR, {"message": str(exc)})
            raise
        finally:
            await bus.close()

    # ------------------------------------------------------------------
    # Routing
    # ------------------------------------------------------------------

    async def _route(
        self, message: str, history: List[Dict[str, Any]]
    ) -> RouteDecision:
        api_key = os.getenv("ANTHROPIC_API_KEY")
        catalog = self.registry.catalog()
        # Heuristic fallback when no API key — pick by keyword match.
        if not api_key:
            return self._heuristic_route(message, catalog)

        from anthropic import AsyncAnthropic

        client = AsyncAnthropic(api_key=api_key)
        prompt = _PROMPTS_DIR / "coordinator.md"
        system_prompt = prompt.read_text(encoding="utf-8") if prompt.exists() else ""
        catalog_summary = [
            {
                "id": c["id"],
                "title": c["title"],
                "description": c["description"],
                "capabilities": c["capabilities"],
            }
            for c in catalog
        ]
        user_payload = json.dumps(
            {
                "catalog": catalog_summary,
                "message": message,
                "recent_history": [
                    {"role": h.get("role"), "content": h.get("content")}
                    for h in (history or [])[-6:]
                    if h.get("role") in {"user", "assistant"}
                ],
            },
            default=str,
        )

        try:
            resp = await asyncio.wait_for(
                client.messages.create(
                    model=self.settings.coordinator_model,
                    max_tokens=512,
                    system=system_prompt,
                    messages=[{"role": "user", "content": user_payload}],
                ),
                timeout=self.settings.specialist_timeout_s,
            )
        except Exception as exc:
            logger.warning(
                "Coordinator LLM call failed (%s); falling back to heuristics.", exc
            )
            return self._heuristic_route(message, catalog)

        text = ""
        for block in resp.content or []:
            if getattr(block, "type", None) == "text":
                text += getattr(block, "text", "") or ""
        return self._parse_route(text, catalog, message)

    def _parse_route(
        self,
        raw: str,
        catalog: List[Dict[str, Any]],
        message: str,
    ) -> RouteDecision:
        match = re.search(r"\{[\s\S]*\}", raw or "")
        if not match:
            return self._heuristic_route(message, catalog)
        try:
            j = json.loads(match.group(0))
        except json.JSONDecodeError:
            return self._heuristic_route(message, catalog)

        known_ids = {c["id"] for c in catalog}
        specialists = [
            s
            for s in (j.get("specialists") or [])
            if isinstance(s, str) and s in known_ids
        ]
        confidence = float(j.get("confidence") or 0.0)
        needs_clarification = bool(j.get("needs_clarification"))
        clarification_q = (
            j.get("clarification_question") if needs_clarification else None
        )
        reasoning = str(j.get("reasoning") or "")

        # Confidence-based clarification fallback.
        if (
            not needs_clarification
            and specialists
            and confidence < self.settings.confidence_clarify_threshold
        ):
            needs_clarification = True
            clarification_q = (
                "I have a few interpretations of your question — could you tell me "
                "which area you're focused on (cost, reliability, security, network, "
                "compliance, platform engineering, or architecture/design)?"
            )

        return RouteDecision(
            specialists=specialists if not needs_clarification else [],
            reasoning=reasoning,
            confidence=confidence,
            needs_clarification=needs_clarification,
            clarification_question=clarification_q,
        )

    def _heuristic_route(
        self, message: str, catalog: List[Dict[str, Any]]
    ) -> RouteDecision:
        """Lightweight keyword router used when no LLM is available."""

        msg = (message or "").lower()
        hits: List[tuple[str, int]] = []
        for entry in catalog:
            score = 0
            for kw in entry.get("capabilities") or []:
                if not isinstance(kw, str):
                    continue
                if kw in msg:
                    score += 2 if " " in kw else 1
            if score:
                hits.append((str(entry["id"]), score))
        hits.sort(key=lambda x: -x[1])
        chosen = [h[0] for h in hits[: self.settings.max_fanout]]
        if not chosen:
            return RouteDecision(
                specialists=[],
                reasoning="No specialist keywords matched; treating as out-of-scope.",
                confidence=0.0,
            )
        confidence = min(0.95, 0.5 + 0.1 * hits[0][1])
        return RouteDecision(
            specialists=chosen,
            reasoning=f"Heuristic keyword router picked: {chosen}",
            confidence=confidence,
        )

    # ------------------------------------------------------------------
    # Fan-out
    # ------------------------------------------------------------------

    async def _invoke_specialists(
        self,
        *,
        run_id: str,
        tenant_id: Optional[str],
        user_email: Optional[str],
        message: str,
        history: List[Dict[str, Any]],
        decision: RouteDecision,
        bus: Optional[StreamBus],
        metadata: Dict[str, Any],
    ) -> List[SpecialistResponse]:
        async def emit(event: str, payload: Dict[str, Any]) -> None:
            if bus is not None:
                await bus.emit(event, payload)

        async def _invoke_one(sid: str) -> SpecialistResponse:
            specialist = self.registry.get(sid)
            if specialist is None:
                return SpecialistResponse(
                    specialist_id=sid,
                    text=f"_(Unknown specialist `{sid}`.)_",
                    status="error",
                    error="unknown specialist",
                )
            ctx = SpecialistContext(
                run_id=run_id,
                tenant_id=tenant_id,
                user_email=user_email,
                message=message,
                history=history,
                emit=emit,
                metadata=metadata,
            )
            try:
                return await asyncio.wait_for(
                    specialist.run(ctx),
                    timeout=self.settings.specialist_timeout_s,
                )
            except asyncio.TimeoutError:
                return SpecialistResponse(
                    specialist_id=sid,
                    text=f"_({specialist.title} timed out after "
                    f"{self.settings.specialist_timeout_s}s.)_",
                    status="timeout",
                    error="timeout",
                )
            except Exception as exc:
                logger.exception("Specialist %s crashed", sid)
                return SpecialistResponse(
                    specialist_id=sid,
                    text=f"_({specialist.title} failed: {exc})_",
                    status="error",
                    error=str(exc),
                )

        return await asyncio.gather(*(_invoke_one(sid) for sid in decision.specialists))

    # ------------------------------------------------------------------
    # Synthesis
    # ------------------------------------------------------------------

    async def _synthesize(
        self,
        message: str,
        responses: List[SpecialistResponse],
        *,
        bus: Optional[StreamBus],
        run_id: str,
    ) -> str:
        async def emit(event: str, payload: Dict[str, Any]) -> None:
            if bus is not None:
                await bus.emit(event, payload)

        # Quick fallback: simple Markdown concatenation when no LLM key.
        api_key = os.getenv("ANTHROPIC_API_KEY")
        if not api_key:
            joined = self._concat_responses(responses)
            await emit(EVENT_SYNTHESIS_DELTA, {"run_id": run_id, "text": joined})
            await emit(
                EVENT_SYNTHESIS_COMPLETE,
                {
                    "run_id": run_id,
                    "text": joined,
                    "attributions": self._span_attributions(joined, responses),
                },
            )
            return joined

        from anthropic import AsyncAnthropic

        client = AsyncAnthropic(api_key=api_key)
        prompt = _PROMPTS_DIR / "synthesizer.md"
        system_prompt = prompt.read_text(encoding="utf-8") if prompt.exists() else ""
        specialist_payload = "\n\n".join(
            f"### Specialist: {r.specialist_id}\n{r.text}" for r in responses
        )
        user_payload = (
            f"User question:\n{message}\n\n---\n\n"
            f"Specialist responses ({len(responses)} agents):\n\n{specialist_payload}"
        )

        try:
            resp = await asyncio.wait_for(
                client.messages.create(
                    model=self.settings.synthesizer_model,
                    max_tokens=2048,
                    system=system_prompt,
                    messages=[{"role": "user", "content": user_payload}],
                ),
                timeout=self.settings.specialist_timeout_s,
            )
        except Exception as exc:
            logger.warning("Synthesizer LLM failed (%s); concatenating.", exc)
            joined = self._concat_responses(responses)
            await emit(EVENT_SYNTHESIS_DELTA, {"run_id": run_id, "text": joined})
            await emit(
                EVENT_SYNTHESIS_COMPLETE,
                {
                    "run_id": run_id,
                    "text": joined,
                    "attributions": self._span_attributions(joined, responses),
                },
            )
            return joined

        out = ""
        for block in resp.content or []:
            if getattr(block, "type", None) == "text":
                out += getattr(block, "text", "") or ""
        await emit(EVENT_SYNTHESIS_DELTA, {"run_id": run_id, "text": out})
        await emit(
            EVENT_SYNTHESIS_COMPLETE,
            {
                "run_id": run_id,
                "text": out,
                "attributions": self._span_attributions(out, responses),
            },
        )
        return out

    def _concat_responses(self, responses: List[SpecialistResponse]) -> str:
        parts = ["## Multi-agent synthesis", ""]
        for r in responses:
            parts.append(f"### {r.specialist_id}")
            parts.append(r.text or "_(empty)_")
            parts.append("")
        parts.append("## Confidence")
        parts.append("medium — synthesised offline (no LLM)")
        return "\n".join(parts)

    def _span_attributions(
        self,
        text: str,
        responses: List[SpecialistResponse],
    ) -> List[Dict[str, Any]]:
        attributions: List[Dict[str, Any]] = []
        for r in responses:
            # Find a stable anchor — the first 24 chars of the specialist text.
            anchor = (r.text or "")[:24]
            if anchor and anchor in text:
                idx = text.index(anchor)
                attributions.append(
                    {"specialist_id": r.specialist_id, "span": [idx, idx + len(anchor)]}
                )
            else:
                attributions.append({"specialist_id": r.specialist_id, "span": None})
        return attributions
