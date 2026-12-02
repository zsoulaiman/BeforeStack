"""Multi-Agent Cloud Operations package.

This package implements the multi-agent system described in
``Multi-Agent-System.md``.  Diana becomes the *Coordinator* that routes
each user turn to one or more domain specialists (FinOps, SRE, Network,
Security, Compliance, Platform Engineering and Solutions Architect),
each backed by its own prompt, tool surface and model.

Public surface:

    from agents import (
        Coordinator,
        SpecialistRegistry,
        registry,
        AgentRun,
    )

Importing this package must never break the legacy Diana endpoints — it
is a *pure addition*; the legacy code path lives untouched in
``agent.py`` and is exposed via the :class:`SolutionsArchitectSpecialist`
adapter when (and only when) the coordinator forces it.
"""

from .base import Specialist, SpecialistResponse, Tool, ToolResult  # noqa: F401
from .coordinator import AgentRun, Coordinator, RouteDecision  # noqa: F401
from .registry import SpecialistRegistry, registry  # noqa: F401
from .settings import AgentsSettings, get_settings  # noqa: F401
from .streaming import StreamBus  # noqa: F401

__all__ = [
    "Specialist",
    "SpecialistResponse",
    "Tool",
    "ToolResult",
    "SpecialistRegistry",
    "registry",
    "AgentsSettings",
    "get_settings",
    "Coordinator",
    "RouteDecision",
    "AgentRun",
    "StreamBus",
]
