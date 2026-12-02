"""Parsing + validation for Diana's canvas <action> stream.

Replaces the old silent-drop regex parsing: every malformed action is
recorded, and the final architecture graph is validated for hallucinated
service keys, duplicate keys, broken connections and orphan nodes before
the UI renders it.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

# Source systems usable in migration diagrams (always allowed).
SOURCE_SYSTEM_KEYS = {
    "sap",
    "oracle",
    "salesforce",
    "mysql",
    "postgresql",
    "mongodb",
    "kafka",
    "on_premise",
    "legacy_system",
}

# External/third-party systems (rendered as external nodes).
EXTERNAL_SYSTEM_KEYS = {
    "payment_gateway",
    "external_api",
    "identity_provider",
    "email_provider",
}

# Cross-provider operational services.
COMMON_SERVICE_KEYS = {
    "cloud_monitoring",
    "cloud_logging",
    "secret_manager",
    "cloud_kms",
}

PROVIDER_SERVICE_KEYS: Dict[str, set] = {
    "gcp": {
        "cloud_run",
        "cloud_sql",
        "bigquery",
        "pubsub",
        "dataflow",
        "cloud_storage",
        "cloud_cdn",
        "cloud_load_balancing",
        "memorystore",
        "cloud_armor",
        "vertex_ai",
        "cloud_functions",
        "gke",
        "compute_engine",
        "cloud_spanner",
        "firestore",
        "api_gateway",
        "cloud_composer",
        "dataproc",
        "cloud_bigtable",
        "vertex_ai_search",
        "cloud_dns",
        "vpc",
        "cloud_nat",
        "cloud_vpn",
        "cloud_interconnect",
        "filestore",
        "cloud_tasks",
        "cloud_scheduler",
        "artifact_registry",
        "cloud_build",
        # Broadened seed (non-exhaustive — convention-based acceptance covers the
        # long tail of real GCP services that aren't enumerated here).
        "app_engine",
        "cloud_run_jobs",
        "batch",
        "alloydb",
        "cloud_endpoints",
        "apigee",
        "eventarc",
        "workflows",
        "cloud_deploy",
        "cloud_workstations",
        "datastore",
        "datastream",
        "data_fusion",
        "dataplex",
        "data_catalog",
        "looker",
        "vertex_ai_pipelines",
        "document_ai",
        "vision_ai",
        "speech_to_text",
        "text_to_speech",
        "translation",
        "dialogflow",
        "cloud_trace",
        "error_reporting",
        "certificate_manager",
        "binary_authorization",
        "vpc_service_controls",
        "recaptcha_enterprise",
        "cloud_ids",
        "network_connectivity_center",
        "traffic_director",
        "pubsub_lite",
        "container_registry",
    },
    "aws": {
        "lambda",
        "ec2",
        "rds",
        "dynamodb",
        "s3",
        "cloudfront",
        "elb",
        "elasticache",
        "waf",
        "sagemaker",
        "api_gateway",
        "eks",
        "ecs",
        "aurora",
        "sns",
        "sqs",
        "kinesis",
        "emr",
        "redshift",
        "eventbridge",
        "route53",
        "opensearch",
        # Broadened seed (non-exhaustive).
        "fargate",
        "ecr",
        "app_runner",
        "lightsail",
        "batch",
        "step_functions",
        "msk",
        "mq",
        "appflow",
        "glue",
        "athena",
        "lake_formation",
        "quicksight",
        "documentdb",
        "neptune",
        "keyspaces",
        "timestream",
        "memorydb",
        "efs",
        "ebs",
        "fsx",
        "s3_glacier",
        "backup",
        "storage_gateway",
        "app_mesh",
        "global_accelerator",
        "direct_connect",
        "transit_gateway",
        "vpc",
        "privatelink",
        "cognito",
        "secrets_manager",
        "kms",
        "shield",
        "guardduty",
        "security_hub",
        "inspector",
        "macie",
        "iam",
        "cloudwatch",
        "cloudtrail",
        "x_ray",
        "config",
        "systems_manager",
        "bedrock",
        "comprehend",
        "rekognition",
        "textract",
        "transcribe",
        "polly",
        "translate",
        "lex",
        "kendra",
    },
    "azure": {
        "azure_functions",
        "azure_vm",
        "azure_sql",
        "cosmos_db",
        "blob_storage",
        "azure_cdn",
        "azure_lb",
        "azure_cache",
        "azure_waf",
        "azure_ml",
        "azure_api_management",
        "aks",
        "azure_container_apps",
        "synapse",
        "event_hub",
        "service_bus",
        "azure_databricks",
        "azure_dns",
        "azure_cognitive_search",
        # Broadened seed (non-exhaustive).
        "azure_container_instances",
        "azure_app_service",
        "azure_batch",
        "azure_service_fabric",
        "azure_vmss",
        "azure_files",
        "azure_queue_storage",
        "azure_table_storage",
        "azure_managed_disks",
        "azure_data_lake_storage",
        "azure_postgresql",
        "azure_mysql",
        "azure_sql_managed_instance",
        "azure_data_factory",
        "azure_stream_analytics",
        "azure_event_grid",
        "azure_logic_apps",
        "azure_front_door",
        "azure_application_gateway",
        "azure_traffic_manager",
        "azure_expressroute",
        "azure_virtual_network",
        "azure_firewall",
        "azure_key_vault",
        "azure_active_directory",
        "azure_sentinel",
        "azure_defender",
        "azure_ddos_protection",
        "azure_cognitive_services",
        "azure_openai",
        "azure_bot_service",
        "azure_monitor",
        "azure_log_analytics",
        "azure_application_insights",
        "azure_container_registry",
    },
}

# Clusters that intentionally hold unconnected (global) services.
UNCONNECTED_CLUSTER_HINTS = (
    "security",
    "operations",
    "observability",
    "identity",
    "monitoring",
)

# Known hallucination traps: service variants that DO NOT exist, even though
# suffix-stripping would resolve them to a valid base key.
# e.g. "cloud_sql_for_oracle" → base "cloud_sql" is valid, but GCP has no
# Cloud SQL for Oracle (Oracle needs Bare Metal Solution, Compute Engine, or
# Oracle Database@Google Cloud).
IMPOSSIBLE_VARIANTS: Dict[str, set] = {
    "cloud_sql": {"oracle"},
    "rds": {"spanner", "bigtable"},
    "azure_sql": {"oracle"},
}

# A well-formed service key: lowercase, starts with a letter, snake_case, bounded
# length. GCP/AWS/Azure each expose hundreds of services, so membership in the
# seed lists above is NOT required — any convention-following key is accepted as
# a real (if uncatalogued) service. This is what lets the design tackle the full
# breadth of all three clouds instead of a hardcoded subset.
_WELL_FORMED_KEY = re.compile(r"^[a-z][a-z0-9_]{1,63}$")


def _is_plausible_service_key(key: str) -> bool:
    """True if ``key`` looks like a real cloud service key (snake_case, bounded).

    Rejects only obvious garbage (empty, symbols, leading digit, absurd length);
    everything well-formed is treated as a genuine — if uncatalogued — service.
    """
    return bool(_WELL_FORMED_KEY.match((key or "").strip().lower()))


def allowed_keys_for(provider: str) -> set:
    base = PROVIDER_SERVICE_KEYS.get(provider, PROVIDER_SERVICE_KEYS["gcp"])
    return base | SOURCE_SYSTEM_KEYS | EXTERNAL_SYSTEM_KEYS | COMMON_SERVICE_KEYS


def base_service_key(key: str) -> str:
    """Strip uniqueness suffixes: cloud_sql_primary -> cloud_sql."""
    lower = (key or "").strip().lower()
    all_known: set = set()
    for keys in PROVIDER_SERVICE_KEYS.values():
        all_known |= keys
    all_known |= SOURCE_SYSTEM_KEYS | EXTERNAL_SYSTEM_KEYS | COMMON_SERVICE_KEYS
    candidates = sorted(all_known, key=len, reverse=True)
    for known in candidates:
        if lower == known or lower.startswith(known + "_"):
            return known
    return lower


@dataclass
class ValidationReport:
    """Outcome of validating a parsed action stream."""

    parse_errors: List[str] = field(default_factory=list)
    unknown_services: List[str] = field(default_factory=list)
    unverified_services: List[str] = field(default_factory=list)
    duplicate_keys: List[str] = field(default_factory=list)
    broken_connections: List[str] = field(default_factory=list)
    orphan_services: List[str] = field(default_factory=list)
    service_count: int = 0
    connection_count: int = 0

    @property
    def issues(self) -> List[str]:
        out: List[str] = []
        out.extend(f"Malformed action skipped: {e}" for e in self.parse_errors)
        out.extend(
            f"Unknown service key '{k}' (not a real service for this provider)"
            for k in self.unknown_services
        )
        out.extend(
            f"Duplicate service key '{k}' (connections may attach to the wrong node)"
            for k in self.duplicate_keys
        )
        out.extend(self.broken_connections)
        out.extend(
            f"Orphan service '{k}' has no connections" for k in self.orphan_services
        )
        return out

    @property
    def ok(self) -> bool:
        return not self.issues


def parse_actions(text: str) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Parse every <action>...</action> block.

    Returns (actions, parse_errors). Nothing is silently dropped: malformed
    JSON is reported so the caller can surface it.
    """
    actions: List[Dict[str, Any]] = []
    errors: List[str] = []
    for m in re.finditer(r"<action>([\s\S]*?)</action>", text or ""):
        raw = (m.group(1) or "").strip()
        if not raw:
            continue
        try:
            obj = json.loads(raw)
        except Exception as exc:  # noqa: BLE001 - we report, never raise
            snippet = raw[:80].replace("\n", " ")
            errors.append(f"{snippet}\u2026 ({exc.__class__.__name__})")
            continue
        if isinstance(obj, dict):
            actions.append(obj)
        else:
            errors.append(f"Non-object action: {str(obj)[:60]}")
    return actions, errors


def validate_architecture(
    actions: List[Dict[str, Any]],
    provider: str = "gcp",
    parse_errors: Optional[List[str]] = None,
    trust_service_keys: bool = False,
) -> ValidationReport:
    """Validate the architecture graph encoded in the action stream.

    ``trust_service_keys`` skips the unknown-key check — use it for canvases
    where services come from the icon palette (real by construction) instead
    of from LLM output.
    """
    report = ValidationReport(parse_errors=list(parse_errors or []))
    allowed = allowed_keys_for(provider)

    services: Dict[str, Dict[str, Any]] = {}
    connections: List[Dict[str, Any]] = []

    for action in actions:
        a_type = action.get("type")
        if a_type == "service":
            key = str(action.get("key") or "").strip()
            if not key:
                report.parse_errors.append("Service action missing 'key'")
                continue
            if key in services:
                report.duplicate_keys.append(key)
            services[key] = action
            if trust_service_keys:
                continue
            base = base_service_key(key)
            suffix = key.lower()[len(base) :]
            forbidden = IMPOSSIBLE_VARIANTS.get(base, set())
            if forbidden and any(word in suffix for word in forbidden):
                # Known-impossible variant (e.g. cloud_sql_for_oracle) — hard error.
                report.unknown_services.append(key)
            elif base in allowed:
                pass  # catalogued service — known-good
            elif _is_plausible_service_key(key):
                # Real-but-uncatalogued service: GCP/AWS/Azure have hundreds of
                # services, so a convention-following key is accepted. Surfaced as
                # a non-blocking "verify this exists" note, never a hard failure.
                report.unverified_services.append(key)
            else:
                # Malformed / garbage key — hard error.
                report.unknown_services.append(key)
        elif a_type == "connection":
            connections.append(action)

    report.service_count = len(services)
    report.connection_count = len(connections)

    connected: set = set()
    for conn in connections:
        src = str(conn.get("from") or "").strip()
        dst = str(conn.get("to") or "").strip()
        for endpoint in (src, dst):
            if endpoint and endpoint not in services:
                report.broken_connections.append(
                    f"Connection references missing service '{endpoint}'"
                )
        connected.add(src)
        connected.add(dst)

    for key, action in services.items():
        if key in connected:
            continue
        cluster = str(action.get("cluster") or "").lower()
        # Global infra clusters are intentionally unconnected.
        if any(hint in cluster for hint in UNCONNECTED_CLUSTER_HINTS):
            continue
        report.orphan_services.append(key)

    return report


def actions_from_canvas(
    shapes: Optional[List[Dict[str, Any]]],
    connections: Optional[List[Dict[str, Any]]],
) -> List[Dict[str, Any]]:
    """Convert designer canvas shapes/connections into the action format.

    Canvas connections reference shape ids, so endpoints are remapped to the
    derived service keys (with ``_2``/``_3`` suffixes for repeated services).
    Connections touching non-service shapes (text, boxes) are ignored.
    """
    actions: List[Dict[str, Any]] = []
    id_to_key: Dict[str, str] = {}
    used: Dict[str, int] = {}

    for s in shapes or []:
        if not isinstance(s, dict):
            continue
        icon = s.get("cloudIcon") or {}
        if str(s.get("type") or "") != "cloud-icon" and not icon:
            continue
        raw = str(
            icon.get("name") or s.get("serviceKey") or s.get("text") or ""
        ).strip()
        shape_id = str(s.get("id") or "").strip()
        if not raw or not shape_id:
            continue
        key = re.sub(r"[^a-z0-9]+", "_", raw.lower()).strip("_")
        if not key:
            continue
        count = used.get(key, 0)
        used[key] = count + 1
        unique = key if count == 0 else f"{key}_{count + 1}"
        id_to_key[shape_id] = unique
        actions.append(
            {
                "type": "service",
                "key": unique,
                "label": icon.get("name") or s.get("text") or raw,
                "cluster": str(icon.get("category") or s.get("cluster") or ""),
            }
        )

    for c in connections or []:
        if not isinstance(c, dict):
            continue
        src = id_to_key.get(str(c.get("from") or c.get("source") or "").strip())
        dst = id_to_key.get(str(c.get("to") or c.get("target") or "").strip())
        if src and dst:
            actions.append({"type": "connection", "from": src, "to": dst})

    return actions


def validation_markdown(report: ValidationReport) -> str:
    """Human-readable validation block appended to the response."""
    unverified = sorted(set(report.unverified_services))
    note = ""
    if unverified:
        shown = ", ".join(unverified[:8]) + (" …" if len(unverified) > 8 else "")
        note = (
            f"\n\n\u2139\ufe0f {len(unverified)} service(s) are not in the built-in "
            f"catalog — confirm they exist for this provider: {shown}."
        )
    if report.ok:
        return (
            "\n\n## Design Validation\n"
            f"\u2705 {report.service_count} services and {report.connection_count} "
            "connections passed automated checks (connectivity, no orphans)." + note
        )
    lines = [
        "\n\n## Design Validation",
        f"\u26a0\ufe0f Automated checks found {len(report.issues)} issue(s) to review:",
        "",
    ]
    lines.extend(f"- {issue}" for issue in report.issues)
    return "\n".join(lines) + note
