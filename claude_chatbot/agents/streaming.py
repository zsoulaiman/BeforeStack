"""SSE helpers + canonical event types for the multi-agent stream.

The set of events emitted onto ``/api/agents/chat/stream`` is defined
in section 1 of ``multi-agent-cloud-ops-3d1629.md``.  This module owns
both the *vocabulary* (the constants below) and the *wire format* (SSE
``data:`` lines with JSON payloads).
"""

from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass, field
from typing import Any, Dict, Optional

# Event type vocabulary -----------------------------------------------------

EVENT_ROUTE_DECISION = "route.decision"
EVENT_CLARIFICATION = "clarification.requested"
EVENT_SPECIALIST_STARTED = "specialist.started"
EVENT_SPECIALIST_TOOL = "specialist.tool"
EVENT_SPECIALIST_DELTA = "specialist.delta"
EVENT_SPECIALIST_COMPLETE = "specialist.complete"
EVENT_SYNTHESIS_DELTA = "synthesis.delta"
EVENT_SYNTHESIS_COMPLETE = "synthesis.complete"
EVENT_RUN_COMPLETE = "run.complete"
EVENT_RUN_ERROR = "run.error"


def sse_format(event: str, payload: Dict[str, Any]) -> str:
    body = json.dumps({"event": event, "data": payload}, default=str)
    return f"event: {event}\ndata: {body}\n\n"


@dataclass
class StreamBus:
    """In-memory async event queue with an SSE adapter.

    The coordinator uses :meth:`emit` to push structured events.  The
    HTTP handler iterates over :meth:`stream` to forward them.
    """

    _queue: "asyncio.Queue[Optional[Dict[str, Any]]]" = field(
        default_factory=lambda: asyncio.Queue(maxsize=512)
    )
    closed: bool = False

    async def emit(self, event: str, payload: Dict[str, Any]) -> None:
        if self.closed:
            return
        try:
            await self._queue.put({"event": event, "payload": payload})
        except asyncio.CancelledError:
            self.closed = True
            raise

    async def close(self) -> None:
        if self.closed:
            return
        self.closed = True
        await self._queue.put(None)

    async def stream(self):
        """Async iterator yielding SSE-formatted strings until closed."""

        while True:
            item = await self._queue.get()
            if item is None:
                return
            yield sse_format(item["event"], item["payload"])
