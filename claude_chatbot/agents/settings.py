"""Centralised settings for the multi-agent system.

Every knob is overridable via environment variables — see ``BUILD.md``
for the full list.  Defaults are chosen so the system is *safe* (small
fan-out, conservative timeouts, low tool budget) without being so
restrictive that the worked examples from ``Multi-Agent-System.md`` are
unable to complete.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Dict

from config.models import model_work


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw == "":
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class AgentsSettings:
    enabled: bool = True
    default_model: str = field(default_factory=model_work)
    coordinator_model: str = field(default_factory=model_work)
    synthesizer_model: str = field(default_factory=model_work)

    # Routing / fan-out limits
    max_fanout: int = 4
    specialist_timeout_s: int = 30
    tool_timeout_s: int = 10
    max_tool_calls: int = 6
    max_specialist_iterations: int = 4
    confidence_clarify_threshold: float = 0.4

    # Per-specialist model overrides (env: AGENTS_<ID>_MODEL).  Resolved lazily.
    specialist_models: Dict[str, str] = field(default_factory=dict)

    # Tool kill-switches keyed by tool name (e.g. ``gcp.billing``).
    tool_enabled: Dict[str, bool] = field(default_factory=dict)

    def model_for(self, specialist_id: str) -> str:
        return self.specialist_models.get(specialist_id) or self.default_model

    def is_tool_enabled(self, tool_name: str) -> bool:
        return self.tool_enabled.get(tool_name, True)


_KNOWN_SPECIALIST_IDS = (
    "finops",
    "sre",
    "network",
    "security",
    "compliance",
    "platform_eng",
    "solutions_architect",
)

_KNOWN_TOOL_ENV_KEYS = (
    ("gcp.billing", "TOOL_GCP_BILLING_ENABLED"),
    ("gcp.monitoring", "TOOL_GCP_MONITORING_ENABLED"),
    ("gcp.logging", "TOOL_GCP_LOGGING_ENABLED"),
    ("gcp.audit", "TOOL_GCP_AUDIT_ENABLED"),
    ("gcp.iam", "TOOL_GCP_IAM_ENABLED"),
    ("gcp.asset", "TOOL_GCP_ASSET_ENABLED"),
    ("gcp.scc", "TOOL_GCP_SCC_ENABLED"),
    ("github.repo", "TOOL_GITHUB_ENABLED"),
    ("github.prs", "TOOL_GITHUB_ENABLED"),
    ("github.actions", "TOOL_GITHUB_ENABLED"),
)


@lru_cache(maxsize=1)
def get_settings() -> AgentsSettings:
    """Resolve env-var overrides exactly once per process."""

    specialist_models: Dict[str, str] = {}
    for sid in _KNOWN_SPECIALIST_IDS:
        v = os.getenv(f"AGENTS_{sid.upper()}_MODEL")
        if v:
            specialist_models[sid] = v

    tool_enabled: Dict[str, bool] = {}
    for tool, env in _KNOWN_TOOL_ENV_KEYS:
        tool_enabled[tool] = _env_bool(env, True)

    work_model = os.getenv("AGENTS_DEFAULT_MODEL") or model_work()
    return AgentsSettings(
        enabled=_env_bool("AGENTS_ENABLED", True),
        default_model=work_model,
        coordinator_model=os.getenv("AGENTS_COORDINATOR_MODEL") or work_model,
        synthesizer_model=os.getenv("AGENTS_SYNTHESIZER_MODEL") or work_model,
        max_fanout=_env_int("AGENTS_MAX_FANOUT", 4),
        specialist_timeout_s=_env_int("AGENTS_SPECIALIST_TIMEOUT_S", 30),
        tool_timeout_s=_env_int("AGENTS_TOOL_TIMEOUT_S", 10),
        max_tool_calls=_env_int("AGENTS_MAX_TOOL_CALLS", 6),
        max_specialist_iterations=_env_int("AGENTS_MAX_SPECIALIST_ITERATIONS", 4),
        confidence_clarify_threshold=float(
            os.getenv("AGENTS_CONFIDENCE_CLARIFY_THRESHOLD", "0.4") or 0.4
        ),
        specialist_models=specialist_models,
        tool_enabled=tool_enabled,
    )


def reset_settings_cache() -> None:
    """Test hook — clear the lru_cache so env-var changes take effect."""

    get_settings.cache_clear()
