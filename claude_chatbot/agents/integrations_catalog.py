"""Static catalog of operational integration providers.

Used by the future Cloud-Operations integrations tab.  Backend-only for
now; the UI will consume :func:`get_cloud_ops_providers` via
``/api/agents/integrations/catalog``.

Each entry maps to one row in the ``integrations`` table with the new
``category`` + ``specialists`` columns (see ``postgres-init/08-agents.sql``).
"""

from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional, Tuple

CLOUD_OPS_PROVIDERS: List[Dict[str, Any]] = [
    # Source control
    {
        "provider": "github",
        "name": "GitHub",
        "category": "source_control",
        "specialists": ["network", "platform_eng", "finops"],
        "real": True,
    },
    {
        "provider": "gitlab",
        "name": "GitLab",
        "category": "source_control",
        "specialists": ["network", "platform_eng", "finops"],
        "real": False,
    },
    {
        "provider": "bitbucket",
        "name": "Bitbucket",
        "category": "source_control",
        "specialists": ["platform_eng"],
        "real": False,
    },
    # GCP services
    {
        "provider": "gcp_billing",
        "name": "GCP Cloud Billing",
        "category": "billing",
        "specialists": ["finops"],
        "real": True,
    },
    {
        "provider": "gcp_monitoring",
        "name": "GCP Cloud Monitoring",
        "category": "monitoring",
        "specialists": ["sre", "finops"],
        "real": True,
    },
    {
        "provider": "gcp_logging",
        "name": "GCP Cloud Logging",
        "category": "logging",
        "specialists": ["sre", "network"],
        "real": True,
    },
    {
        "provider": "gcp_audit",
        "name": "GCP Cloud Audit Logs",
        "category": "audit",
        "specialists": ["security", "compliance"],
        "real": True,
    },
    {
        "provider": "gcp_iam",
        "name": "GCP IAM",
        "category": "iam",
        "specialists": ["security", "compliance"],
        "real": True,
    },
    {
        "provider": "gcp_asset",
        "name": "GCP Cloud Asset Inventory",
        "category": "audit",
        "specialists": ["compliance", "security"],
        "real": True,
    },
    {
        "provider": "gcp_scc",
        "name": "GCP Security Command Center",
        "category": "posture",
        "specialists": ["security"],
        "real": True,
    },
    {
        "provider": "gcp_secret_manager",
        "name": "GCP Secret Manager",
        "category": "secrets",
        "specialists": ["security"],
        "real": False,
    },
    # CI/CD
    {
        "provider": "github_actions",
        "name": "GitHub Actions",
        "category": "ci_cd",
        "specialists": ["platform_eng"],
        "real": True,
    },
    {
        "provider": "gitlab_ci",
        "name": "GitLab CI",
        "category": "ci_cd",
        "specialists": ["platform_eng"],
        "real": False,
    },
    {
        "provider": "circleci",
        "name": "CircleCI",
        "category": "ci_cd",
        "specialists": ["platform_eng"],
        "real": False,
    },
    {
        "provider": "cloudbuild",
        "name": "Cloud Build",
        "category": "ci_cd",
        "specialists": ["platform_eng"],
        "real": False,
    },
    # Tickets
    {
        "provider": "jira",
        "name": "Jira",
        "category": "tickets",
        "specialists": ["security", "compliance"],
        "real": False,
    },
    {
        "provider": "servicenow",
        "name": "ServiceNow",
        "category": "tickets",
        "specialists": ["security", "compliance"],
        "real": False,
    },
    {
        "provider": "linear",
        "name": "Linear",
        "category": "tickets",
        "specialists": ["platform_eng"],
        "real": False,
    },
    # DNS
    {
        "provider": "cloudflare",
        "name": "Cloudflare DNS",
        "category": "dns",
        "specialists": ["network"],
        "real": False,
    },
    {
        "provider": "route53",
        "name": "AWS Route 53",
        "category": "dns",
        "specialists": ["network"],
        "real": False,
    },
    {
        "provider": "google_dns",
        "name": "Google Cloud DNS",
        "category": "dns",
        "specialists": ["network"],
        "real": False,
    },
    # Posture / CSPM
    {
        "provider": "wiz",
        "name": "Wiz",
        "category": "posture",
        "specialists": ["security"],
        "real": False,
    },
    {
        "provider": "prisma_cloud",
        "name": "Prisma Cloud",
        "category": "posture",
        "specialists": ["security"],
        "real": False,
    },
    {
        "provider": "snyk_cloud",
        "name": "Snyk Cloud",
        "category": "posture",
        "specialists": ["security"],
        "real": False,
    },
    # IaC / Runbooks / Internal docs / Container orchestration
    {
        "provider": "terraform_cloud",
        "name": "Terraform Cloud",
        "category": "iac",
        "specialists": ["network", "platform_eng"],
        "real": False,
    },
    {
        "provider": "runbooks",
        "name": "Internal Runbooks",
        "category": "runbooks",
        "specialists": ["sre"],
        "real": False,
    },
    {
        "provider": "backstage",
        "name": "Backstage",
        "category": "internal_docs",
        "specialists": ["platform_eng"],
        "real": False,
    },
    {
        "provider": "kubernetes",
        "name": "Kubernetes (GKE/EKS/AKS)",
        "category": "container_orch",
        "specialists": ["platform_eng", "sre"],
        "real": False,
    },
]


# ---------------------------------------------------------------------------
# Connector maturity (H2)
# ---------------------------------------------------------------------------
#
# Each provider carries a static ``real`` flag — whether a *live* connector
# ships in this release (vs. a mock placeholder).  For the connectors whose
# ``real`` flag is True we can go one step further and report whether the live
# credentials are actually present in this environment, giving the UI an
# honest tri-state:
#
#   * ``mock``           — no live connector ships (``real`` is False).
#   * ``not_configured`` — a live connector ships, but its credentials are
#                          absent (the tool falls back to mock data at runtime).
#   * ``live``           — a live connector ships and its credentials resolve.
#
# The credential predicates reuse the exact same resolvers the tools use at
# call time, so the status the UI shows matches what a real run would do.


def _gcp_configured(tenant_id: Optional[str]) -> bool:
    try:
        from agents.tools._gcp_creds import get_gcp_creds

        return bool(get_gcp_creds(tenant_id).configured)
    except Exception:  # noqa: BLE001 - never let a status probe break the catalog
        return False


def _github_configured(tenant_id: Optional[str]) -> bool:
    try:
        from agents.tools._github import get_github_token

        return bool(get_github_token(tenant_id))
    except Exception:  # noqa: BLE001
        return False


# provider id -> predicate(tenant_id) -> credentials present?  Only the
# ``real`` providers need an entry; everything else is a mock placeholder.
_CRED_RESOLVERS: Dict[str, Callable[[Optional[str]], bool]] = {
    "github": _github_configured,
    "github_actions": _github_configured,
    "gcp_billing": _gcp_configured,
    "gcp_monitoring": _gcp_configured,
    "gcp_logging": _gcp_configured,
    "gcp_audit": _gcp_configured,
    "gcp_iam": _gcp_configured,
    "gcp_asset": _gcp_configured,
    "gcp_scc": _gcp_configured,
}


def provider_status(
    provider: str, real: bool, tenant_id: Optional[str] = None
) -> Tuple[str, bool]:
    """Return ``(status, configured)`` for one provider.

    ``status`` is one of ``"mock"`` | ``"not_configured"`` | ``"live"``.
    Never raises — a probe failure degrades to ``not_configured``.
    """
    if not real:
        return "mock", False
    resolver = _CRED_RESOLVERS.get(provider)
    configured = bool(resolver(tenant_id)) if resolver else False
    return ("live" if configured else "not_configured"), configured


def get_cloud_ops_providers(tenant_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """Return the provider catalog, each enriched with a maturity ``status``.

    ``status``/``configured`` reflect whether a live connector ships *and*
    whether its credentials resolve in this environment (see ``provider_status``).
    """
    out: List[Dict[str, Any]] = []
    for p in CLOUD_OPS_PROVIDERS:
        entry = dict(p)
        status, configured = provider_status(
            str(entry.get("provider")), bool(entry.get("real")), tenant_id
        )
        entry["status"] = status
        entry["configured"] = configured
        out.append(entry)
    return out
