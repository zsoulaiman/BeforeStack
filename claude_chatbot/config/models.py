"""Single source of truth for Claude model selection (WS0.3).

Exactly **one** place maps the three logical tiers to concrete Claude model
identifiers.  Everything in the backend resolves its model through the helpers
below instead of hard-coding a ``claude-*`` literal:

    MODEL_TIER_FAST      routing / classification / cheap calls   -> current-gen Haiku
    MODEL_TIER_WORK      default chat + specialist work           -> current-gen Sonnet
    MODEL_TIER_FRONTIER  hard architecture reasoning + synthesis  -> current-gen Opus

Resolution order per tier:

    1. The canonical tier env var (``MODEL_TIER_FAST`` / ``_WORK`` / ``_FRONTIER``).
    2. A legacy env var historically mapped to that tier (deprecated; kept only
       so existing deployments that still set them keep working).
    3. The verified default below.

Model identifiers were verified against docs.claude.com (Models overview).

    IMPORTANT: ``claude-sonnet-4-20250514`` and ``claude-opus-4-20250514`` are
    DEPRECATED and retire on **2026-06-15**.  Do not reintroduce them as
    defaults — Anthropic's migration targets are ``claude-sonnet-4-6`` and
    ``claude-opus-4-8`` respectively.  The previous fast default
    ``claude-3-haiku-20240307`` is superseded by ``claude-haiku-4-5``.
"""

from __future__ import annotations

import os
from enum import Enum
from typing import Optional, Sequence


class ModelTier(str, Enum):
    """The three logical model tiers."""

    FAST = "fast"
    WORK = "work"
    FRONTIER = "frontier"


# --- The ONE mapping: tier -> concrete model id ----------------------------
# Verified current-gen, non-deprecated, pinned snapshots / canonical IDs.
_DEFAULTS = {
    ModelTier.FAST: "claude-haiku-4-5-20251001",
    ModelTier.WORK: "claude-sonnet-4-6",
    ModelTier.FRONTIER: "claude-opus-4-5-20251101",
}

# Canonical, forward-looking tier env vars.
_TIER_ENV = {
    ModelTier.FAST: "MODEL_TIER_FAST",
    ModelTier.WORK: "MODEL_TIER_WORK",
    ModelTier.FRONTIER: "MODEL_TIER_FRONTIER",
}

# Deprecated env vars, kept ONLY as a back-compat fallback.  New code must use
# the tier env vars above; do not extend this map.
_LEGACY_ENV = {
    ModelTier.FAST: ("DIANA_FAST_MODEL",),
    ModelTier.WORK: ("DIANA_CHAT_MODEL", "DIANA_AGENT_MODEL"),
    ModelTier.FRONTIER: ("CLAUDE_MODEL",),
}


def _first_env(names: Sequence[str]) -> Optional[str]:
    for name in names:
        value = os.getenv(name)
        if value and value.strip():
            return value.strip()
    return None


def model_for_tier(tier: ModelTier) -> str:
    """Resolve a tier to a concrete Claude model id (env-overridable)."""
    explicit = os.getenv(_TIER_ENV[tier])
    if explicit and explicit.strip():
        return explicit.strip()
    legacy = _first_env(_LEGACY_ENV[tier])
    if legacy:
        return legacy
    return _DEFAULTS[tier]


def model_fast() -> str:
    """Cheap/fast tier — routing, classification, lightweight extraction."""
    return model_for_tier(ModelTier.FAST)


def model_work() -> str:
    """Default working tier — chat, specialists, document/RFP analysis."""
    return model_for_tier(ModelTier.WORK)


def model_frontier() -> str:
    """Frontier tier — hard architecture reasoning and synthesis."""
    return model_for_tier(ModelTier.FRONTIER)


__all__ = [
    "ModelTier",
    "model_for_tier",
    "model_fast",
    "model_work",
    "model_frontier",
]
