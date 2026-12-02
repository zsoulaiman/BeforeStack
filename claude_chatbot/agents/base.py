"""Abstract base classes for specialists and tools.

The design goal here is to keep specialists and tools *boring*: a
specialist is a deterministic prompt + tool list + model choice, and a
tool is a single async function that returns a strongly-typed
:class:`ToolResult`.  Composition lives in :mod:`agents.coordinator`.
"""

from __future__ import annotations

import abc
import asyncio
import logging
import time
import uuid
from dataclasses import dataclass, field
from typing import (
    Any,
    Awaitable,
    Callable,
    Dict,
    List,
    Optional,
    Sequence,
)

from .settings import AgentsSettings, get_settings

logger = logging.getLogger("agents.base")


# ---------------------------------------------------------------------------
# Tool layer
# ---------------------------------------------------------------------------


@dataclass
class ToolResult:
    """Uniform envelope returned by every tool call.

    ``status`` values:
      * ``ok``              — call succeeded; ``data`` is populated.
      * ``not_configured``  — required credentials or integration missing.
      * ``error``           — call failed (timeout, upstream 5xx, etc.).
    """

    status: str
    data: Any = None
    error: Optional[str] = None
    mock: bool = False
    latency_ms: int = 0
    tool: str = ""
    tenant_id: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "status": self.status,
            "data": self.data,
            "error": self.error,
            "mock": self.mock,
            "latency_ms": self.latency_ms,
            "tool": self.tool,
        }


class Tool(abc.ABC):
    """Abstract base class every tool must implement.

    A tool is identified by its dotted ``name`` (e.g. ``gcp.billing``).
    The :meth:`call` method is wrapped by :meth:`safe_call` which adds:

      * environment-variable kill-switch
      * timeout (``AGENTS_TOOL_TIMEOUT_S``)
      * structured logging
      * uniform error envelope

    Concrete tools only need to implement :meth:`_run` (the async body)
    and declare metadata.
    """

    #: Dotted, lowercase identifier (``gcp.billing``, ``github.repo``).
    name: str = ""
    #: Human-friendly description used in the registry endpoint.
    description: str = ""
    #: JSON-Schema-like input spec used by tests + UI.
    input_schema: Dict[str, Any] = {}
    #: Whether this tool ships as a mock; surfaced to the UI.
    is_mock: bool = False
    #: Optional integration key (matches ``integrations.provider``).
    requires_integration: Optional[str] = None
    #: Optional kill-switch env var.  If unset, defaults to enabled.
    enabled_env: Optional[str] = None

    def __init__(self, settings: Optional[AgentsSettings] = None):
        self.settings = settings or get_settings()

    # -- subclass hooks ----------------------------------------------------

    @abc.abstractmethod
    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        """Subclasses implement the actual call here."""

    # -- public surface ----------------------------------------------------

    async def safe_call(
        self,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
        timeout_s: Optional[int] = None,
    ) -> ToolResult:
        timeout = timeout_s or self.settings.tool_timeout_s
        if not self.settings.is_tool_enabled(self.name):
            return ToolResult(
                status="not_configured",
                error=f"Tool {self.name} disabled via env var.",
                mock=self.is_mock,
                tool=self.name,
                tenant_id=tenant_id,
            )

        start = time.perf_counter()
        try:
            result = await asyncio.wait_for(
                self._run(tenant_id, inputs or {}),
                timeout=timeout,
            )
        except asyncio.TimeoutError:
            return ToolResult(
                status="error",
                error=f"Tool {self.name} timed out after {timeout}s",
                mock=self.is_mock,
                latency_ms=int((time.perf_counter() - start) * 1000),
                tool=self.name,
                tenant_id=tenant_id,
            )
        except Exception as exc:  # pragma: no cover - defensive
            logger.exception("Tool %s raised: %s", self.name, exc)
            return ToolResult(
                status="error",
                error=f"{type(exc).__name__}: {exc}",
                mock=self.is_mock,
                latency_ms=int((time.perf_counter() - start) * 1000),
                tool=self.name,
                tenant_id=tenant_id,
            )

        # Normalise – subclass may return None or a raw dict.
        if result is None:
            result = ToolResult(status="ok", data=None, mock=self.is_mock)
        elif isinstance(result, dict):
            result = ToolResult(status="ok", data=result, mock=self.is_mock)
        if not result.tool:
            result.tool = self.name
        result.latency_ms = result.latency_ms or int(
            (time.perf_counter() - start) * 1000
        )
        result.tenant_id = tenant_id
        if result.mock is False and self.is_mock:
            result.mock = True
        return result

    def describe(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "description": self.description,
            "is_mock": self.is_mock,
            "input_schema": self.input_schema,
            "requires_integration": self.requires_integration,
            "enabled": self.settings.is_tool_enabled(self.name),
        }


# ---------------------------------------------------------------------------
# Specialist layer
# ---------------------------------------------------------------------------


@dataclass
class SpecialistResponse:
    specialist_id: str
    text: str
    status: str = "complete"  # complete | timeout | error | unavailable
    tools_used: List[Dict[str, Any]] = field(default_factory=list)
    tokens: Dict[str, int] = field(default_factory=dict)
    cost_usd: float = 0.0
    error: Optional[str] = None
    started_at: float = 0.0
    completed_at: float = 0.0

    @property
    def duration_ms(self) -> int:
        if not self.started_at:
            return 0
        return int((self.completed_at - self.started_at) * 1000)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "specialist_id": self.specialist_id,
            "text": self.text,
            "status": self.status,
            "tools_used": self.tools_used,
            "tokens": self.tokens,
            "cost_usd": self.cost_usd,
            "error": self.error,
            "duration_ms": self.duration_ms,
        }


# Event emitter callable used by the coordinator to stream progress.
EventEmitter = Callable[[str, Dict[str, Any]], Awaitable[None]]


async def _noop_emitter(
    event: str, payload: Dict[str, Any]
) -> None:  # pragma: no cover
    return None


@dataclass
class SpecialistContext:
    """Per-turn invocation context handed to every specialist."""

    run_id: str
    tenant_id: Optional[str]
    user_email: Optional[str]
    message: str
    history: List[Dict[str, Any]] = field(default_factory=list)
    emit: EventEmitter = _noop_emitter
    metadata: Dict[str, Any] = field(default_factory=dict)


class Specialist(abc.ABC):
    """Abstract base class for the seven domain specialists.

    A specialist owns:
      * its prompt (loaded from ``agents/prompts/<id>.md``),
      * the model id (resolved through :class:`AgentsSettings`),
      * a fixed list of :class:`Tool` instances,
      * the per-turn iterations limit.

    Subclasses implement :meth:`run` and may opt-in to streaming by
    yielding deltas via the ``context.emit`` callback.
    """

    #: Stable id used everywhere (``finops``, ``sre``, ...).
    id: str = ""
    #: Human title shown in the UI badge.
    title: str = ""
    #: Short description for the catalog endpoint.
    description: str = ""
    #: Capability keywords used by the router as a hint.
    capabilities: Sequence[str] = ()
    #: Category — informational only.
    category: str = "specialist"

    def __init__(
        self,
        tools: Optional[Sequence[Tool]] = None,
        settings: Optional[AgentsSettings] = None,
    ):
        self.tools: List[Tool] = list(tools or [])
        self.settings = settings or get_settings()
        self._tool_index: Dict[str, Tool] = {t.name: t for t in self.tools}

    # -- subclass hooks ----------------------------------------------------

    @abc.abstractmethod
    async def run(self, context: SpecialistContext) -> SpecialistResponse:
        """Execute one turn for this specialist."""

    # -- helpers -----------------------------------------------------------

    def model(self) -> str:
        return self.settings.model_for(self.id)

    def get_tool(self, name: str) -> Optional[Tool]:
        return self._tool_index.get(name)

    def describe(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "capabilities": list(self.capabilities),
            "category": self.category,
            "model": self.model(),
            "tools": [t.describe() for t in self.tools],
        }


def new_run_id() -> str:
    return uuid.uuid4().hex
