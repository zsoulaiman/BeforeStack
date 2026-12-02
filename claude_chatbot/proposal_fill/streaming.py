"""Minimal SSE event bus for the proposal-fill agent.

A self-contained copy of the multi-agent ``StreamBus`` (``agents/streaming.py``)
so the ``proposal_fill`` package stays isolated — it imports nothing from the
Diana/agents packages. Same wire format (``event:``/``data:`` SSE frames).
"""

from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass, field
from typing import Any, Dict, Optional


def sse_format(event: str, payload: Dict[str, Any]) -> str:
    body = json.dumps({"event": event, "data": payload}, default=str)
    return f"event: {event}\ndata: {body}\n\n"


@dataclass
class StreamBus:
    """In-memory async event queue with an SSE adapter."""

    _queue: "asyncio.Queue[Optional[Dict[str, Any]]]" = field(
        default_factory=lambda: asyncio.Queue(maxsize=512)
    )
    closed: bool = False

    async def emit(self, event: str, payload: Dict[str, Any]) -> None:
        if self.closed:
            return
        await self._queue.put({"event": event, "payload": payload})

    async def close(self) -> None:
        if self.closed:
            return
        self.closed = True
        await self._queue.put(None)

    async def stream(self):
        while True:
            item = await self._queue.get()
            if item is None:
                return
            yield sse_format(item["event"], item["payload"])
