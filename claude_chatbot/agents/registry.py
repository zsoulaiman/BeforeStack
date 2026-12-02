"""Specialist registry — single source of truth for "which specialist owns what".

The registry is a *thin* lookup; it holds:

* the specialist objects (instantiated on first access),
* the catalog metadata (id, title, capabilities) used by the routing
  prompt and the catalog endpoint,
* the shared tool instances handed to each specialist.

Importing this module must not perform any network calls — the live
SDKs are instantiated lazily inside individual tool calls.
"""

from __future__ import annotations

import logging
from typing import Dict, List, Optional

from .base import Specialist, Tool
from .settings import AgentsSettings, get_settings
from .tools import build_default_tools

logger = logging.getLogger("agents.registry")


# ---------------------------------------------------------------------------
# Static catalog — keep in lockstep with Multi-Agent-System.md §1.
# Each entry lists the dotted tool names the specialist needs access to.
# ---------------------------------------------------------------------------

_CATALOG: List[Dict[str, object]] = [
    {
        "id": "finops",
        "title": "FinOps Agent",
        "description": "Cost optimisation, anomaly detection, commitment planning across GCP.",
        "capabilities": (
            "cost",
            "spend",
            "billing",
            "budget",
            "savings",
            "rightsizing",
            "commitments",
            "anomaly",
            "forecast",
            "fin-ops",
            "finops",
            "expensive",
            "invoice",
            "discount",
            "cud",
            "sud",
            "reservation",
            "month",
            "monthly",
            "spend",
        ),
        "category": "operations",
        "tools": (
            "gcp.billing",
            "gcp.monitoring",
            "aws.billing",
            "aws.monitoring",
            "azure.billing",
            "azure.monitoring",
            "github.prs",
        ),
    },
    {
        "id": "sre",
        "title": "Site Reliability Agent",
        "description": "Production health, incident triage, SLO/SLI analysis, deployment correlation.",
        "capabilities": (
            "incident",
            "latency",
            "error",
            "outage",
            "slo",
            "sli",
            "5xx",
            "deployment",
            "rollback",
            "runbook",
            "reliability",
            "uptime",
            "cpu",
            "memory",
            "pod",
            "spike",
            "spiking",
            "crash",
            "restart",
            "oom",
            "downtime",
            "alert",
            "pager",
            "p95",
            "p99",
            "monitoring",
            "metric",
            "log",
        ),
        "category": "operations",
        "tools": (
            "gcp.logging",
            "gcp.monitoring",
            "aws.logging",
            "aws.monitoring",
            "azure.logging",
            "azure.monitoring",
            "tracing",
            "deployments",
            "runbooks",
        ),
    },
    {
        "id": "network",
        "title": "Network Reliability Agent",
        "description": "DNS, load balancers, edge routing, TLS, IaC drift on network resources.",
        "capabilities": (
            "dns",
            "load balancer",
            "lb",
            "tls",
            "ssl",
            "cdn",
            "vpc",
            "subnet",
            "firewall",
            "routing",
            "egress",
            "ingress",
            "network",
        ),
        "category": "operations",
        "tools": (
            "gcp.logging",
            "aws.logging",
            "azure.logging",
            "github.repo",
            "github.prs",
            "dns",
            "iac_state",
        ),
    },
    {
        "id": "security",
        "title": "Cloud Security Agent",
        "description": "IAM hygiene, audit-log anomalies, SCC findings, secrets and posture.",
        "capabilities": (
            "iam",
            "permission",
            "least privilege",
            "audit",
            "scc",
            "vulnerability",
            "cve",
            "posture",
            "secret",
            "key rotation",
            "compromise",
            "exfiltration",
            "security",
        ),
        "category": "operations",
        "tools": (
            "gcp.iam",
            "gcp.audit",
            "gcp.scc",
            "aws.iam",
            "aws.audit",
            "aws.scc",
            "azure.iam",
            "azure.audit",
            "azure.scc",
            "posture",
            "secrets",
            "tickets",
        ),
    },
    {
        "id": "compliance",
        "title": "Compliance & Governance Agent",
        "description": "Control-framework evidence (SOC 2 / ISO / HIPAA), policy drift, audit prep.",
        "capabilities": (
            "soc2",
            "soc 2",
            "iso",
            "hipaa",
            "pci",
            "compliance",
            "audit",
            "policy",
            "governance",
            "evidence",
            "control",
        ),
        "category": "operations",
        "tools": (
            "gcp.audit",
            "gcp.iam",
            "gcp.asset",
            "aws.audit",
            "aws.iam",
            "aws.asset",
            "azure.audit",
            "azure.iam",
            "azure.asset",
            "internal_docs",
            "tickets",
        ),
    },
    {
        "id": "platform_eng",
        "title": "Platform Engineering Agent",
        "description": "Developer-platform health, golden-path templates, CI/CD, internal docs.",
        "capabilities": (
            "platform",
            "developer experience",
            "dx",
            "golden path",
            "template",
            "scaffold",
            "ci",
            "cd",
            "pipeline",
            "backstage",
            "k8s",
            "kubernetes",
        ),
        "category": "operations",
        "tools": (
            "github.repo",
            "github.prs",
            "github.actions",
            "container_orch",
            "internal_docs",
        ),
    },
    {
        "id": "solutions_architect",
        "title": "Diana — Solutions Architect",
        "description": "Design and reason about target-state cloud architectures (Diana's existing role).",
        "capabilities": (
            "architecture",
            "design",
            "diagram",
            "blueprint",
            "migration",
            "well-architected",
            "review",
            "what-if",
            "designer",
            "canvas",
        ),
        "category": "design",
        "tools": (),  # Solutions Architect re-uses Diana's existing tool loop.
    },
]


class SpecialistRegistry:
    """Build + hold the seven specialists, sharing a single tool index."""

    def __init__(self, settings: Optional[AgentsSettings] = None):
        self.settings = settings or get_settings()
        self._tools: Dict[str, Tool] = build_default_tools()
        self._specialists: Dict[str, Specialist] = {}
        self._build_specialists()

    # ------------------------------------------------------------------

    def _build_specialists(self) -> None:
        # Imports are inline to avoid circular imports at module load.
        from .specialists.compliance import ComplianceSpecialist
        from .specialists.finops import FinOpsSpecialist
        from .specialists.network import NetworkSpecialist
        from .specialists.platform_eng import PlatformEngineeringSpecialist
        from .specialists.security import SecuritySpecialist
        from .specialists.solutions_architect import SolutionsArchitectSpecialist
        from .specialists.sre import SreSpecialist

        cls_by_id = {
            "finops": FinOpsSpecialist,
            "sre": SreSpecialist,
            "network": NetworkSpecialist,
            "security": SecuritySpecialist,
            "compliance": ComplianceSpecialist,
            "platform_eng": PlatformEngineeringSpecialist,
            "solutions_architect": SolutionsArchitectSpecialist,
        }
        for entry in _CATALOG:
            sid = str(entry["id"])
            tools = [self._tools[name] for name in entry["tools"] if name in self._tools]  # type: ignore[union-attr]
            cls = cls_by_id.get(sid)
            if cls is None:  # pragma: no cover - guard against typo
                logger.warning("No specialist class registered for %s", sid)
                continue
            try:
                self._specialists[sid] = cls(tools=tools, settings=self.settings)
            except Exception as exc:
                logger.exception("Failed to construct specialist %s: %s", sid, exc)

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def ids(self) -> List[str]:
        return [str(c["id"]) for c in _CATALOG]

    def all(self) -> List[Specialist]:
        return [
            self._specialists[sid] for sid in self.ids() if sid in self._specialists
        ]

    def get(self, specialist_id: str) -> Optional[Specialist]:
        return self._specialists.get(specialist_id)

    def tool(self, name: str) -> Optional[Tool]:
        return self._tools.get(name)

    def tools(self) -> Dict[str, Tool]:
        return dict(self._tools)

    def catalog(self) -> List[Dict[str, object]]:
        """Catalog payload used by the routing prompt + /api/agents."""

        out: List[Dict[str, object]] = []
        for entry in _CATALOG:
            sid = str(entry["id"])
            specialist = self._specialists.get(sid)
            out.append(
                {
                    "id": sid,
                    "title": entry["title"],
                    "description": entry["description"],
                    "capabilities": list(entry["capabilities"]),  # type: ignore[arg-type]
                    "category": entry["category"],
                    "tools": [self._tools[t].describe() for t in entry["tools"] if t in self._tools],  # type: ignore[union-attr]
                    "model": (
                        specialist.model()
                        if specialist
                        else self.settings.default_model
                    ),
                    "available": specialist is not None,
                }
            )
        return out


# Process-wide singleton (cheap to build).
registry = SpecialistRegistry()


def reset_registry() -> None:
    """Test hook — rebuild the singleton (after env changes, etc.)."""

    global registry
    registry = SpecialistRegistry()
