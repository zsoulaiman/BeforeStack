"""Architecture enhancement endpoints (templates, validate, versions, export).

Extracted verbatim from ``main.py`` during the architecture overhaul.
Self-contained: each endpoint lazily imports from ``architecture_enhancements``
(so the module only loads on first use); no other shared state.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Body, HTTPException

router = APIRouter(tags=["architecture-enhancement"])


@router.get("/api/architecture/templates")
async def get_architecture_templates(provider: str = None):
    """List available architecture templates, optionally filtered by provider."""
    try:
        from architecture_enhancements import list_templates

        templates = list_templates(provider)
        return {"templates": templates}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/architecture/templates/{template_id}")
async def get_architecture_template(template_id: str):
    """Get a specific architecture template with full nodes and edges."""
    try:
        from architecture_enhancements import (
            generate_action_tags_from_template,
            get_template,
        )

        tmpl = get_template(template_id)
        if not tmpl:
            raise HTTPException(
                status_code=404, detail=f"Template '{template_id}' not found"
            )
        return {
            "template": tmpl,
            "action_tags": generate_action_tags_from_template(template_id),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/architecture/validate")
async def validate_architecture(request: Dict = Body(...)):
    """Validate an architecture for completeness and correctness."""
    try:
        from architecture_enhancements import ArchitectureValidator

        nodes = request.get("nodes", [])
        edges = request.get("edges", [])
        provider = request.get("provider", "aws")
        result = ArchitectureValidator.validate(nodes, edges, provider)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/architecture/lint")
async def lint_architecture(request: Dict = Body(...)):
    """Lint an architecture: structured, individually-actionable findings.

    Returns ``{items, score, valid, stats, provider}`` where each item carries an
    optional one-click ``fix`` (``{action: "add_service", service_key, label}``).
    """
    try:
        from architecture_enhancements import ArchitectureValidator

        nodes = request.get("nodes", [])
        edges = request.get("edges", [])
        provider = request.get("provider", "gcp")
        return ArchitectureValidator.lint(nodes, edges, provider)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/architecture/versions/{session_id}")
async def get_architecture_versions(session_id: str):
    """Get all architecture versions for a session."""
    try:
        from architecture_enhancements import ArchitectureVersioning

        versioning = ArchitectureVersioning()
        versions = versioning.get_versions(session_id)
        return {"session_id": session_id, "versions": versions, "count": len(versions)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/architecture/versions/{session_id}/diff")
async def get_architecture_diff(session_id: str, v1: int = 1, v2: int = 2):
    """Get diff between two architecture versions."""
    try:
        from architecture_enhancements import ArchitectureVersioning

        versioning = ArchitectureVersioning()
        diff = versioning.diff(session_id, v1, v2)
        return diff
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/architecture/export/terraform")
async def export_terraform(request: Dict = Body(...)):
    """Export architecture to Terraform HCL scaffold."""
    try:
        from architecture_enhancements import ArchitectureExporter

        nodes = request.get("nodes", [])
        edges = request.get("edges", [])
        provider = request.get("provider", "aws")
        tf_code = ArchitectureExporter.to_terraform(nodes, edges, provider)
        return {"format": "terraform", "provider": provider, "code": tf_code}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/architecture/export/cloudformation")
async def export_cloudformation(request: Dict = Body(...)):
    """Export architecture to CloudFormation YAML scaffold."""
    try:
        from architecture_enhancements import ArchitectureExporter

        nodes = request.get("nodes", [])
        edges = request.get("edges", [])
        cfn_code = ArchitectureExporter.to_cloudformation(nodes, edges)
        return {"format": "cloudformation", "code": cfn_code}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ===========================================================================
# AI-powered Terraform generation (broad, multi-cloud, best-practice)
# ===========================================================================
#
# The architecture canvas is the source of truth. Unlike the deterministic
# scaffolds above (capped to a curated resource map), this endpoint asks Diana
# to emit a complete, production-grade, multi-file Terraform module for ANY
# GCP / AWS / Azure service in the design, then validates the result offline.
# If the model/key is unavailable or output is unusable, it falls back to the
# deterministic generator so the IDE always receives HCL.

_PROVIDER_NAMES = {
    "gcp": "Google Cloud (terraform provider: google / google-beta)",
    "aws": "AWS (terraform provider: aws)",
    "azure": "Azure (terraform provider: azurerm)",
}

_TF_SYSTEM_PROMPT = """You are a principal cloud infrastructure (Terraform/IaC) engineer. You write \
production-grade, idiomatic HashiCorp Terraform for Google Cloud, AWS and Azure.

You are given an architecture (services + connections) that is the SOURCE OF TRUTH, plus \
generation options. Produce a COMPLETE, multi-file Terraform module that provisions EXACTLY \
those services and wires their dependencies.

Hard requirements (best practices):
- Use the REAL, current resource types and required arguments for EVERY service, whatever the \
provider. You are NOT limited to a fixed list of services — emit correct HCL for any real \
GCP/AWS/Azure service present in the design.
- Multi-file layout: versions.tf, providers.tf, variables.tf, locals.tf, then one file per \
logical layer (network.tf, security.tf, identity.tf, compute.tf, data.tf, analytics.tf, \
messaging.tf, integration.tf, monitoring.tf as needed), outputs.tf, terraform.tfvars.example, \
README.md.
- versions.tf: required_version >= 1.5.0 with pinned provider versions, and configure the \
matching provider(s): google (+google-beta when needed) for GCP, aws for AWS, azurerm for \
Azure. If the design spans multiple clouds, declare and configure EVERY provider it needs.
- Parameterize via typed variables with descriptions, sane defaults and validation blocks; \
never hardcode project ids, subscription ids, regions, account ids or secrets.
- Naming convention: "<name_prefix>-<environment>-<service>". Tag/label EVERY resource with a \
common set (environment, managed-by=terraform) via locals — use `labels` on GCP, `tags` on \
AWS/Azure.
- Remote state: emit the matching backend block (gcs/s3/azurerm). If no bucket/container is \
provided, include it commented with a clear TODO.
- Security by default: least-privilege IAM / service accounts / managed identities, private \
networking where possible, encryption at rest (KMS/CMEK), no public exposure unless the design \
implies it, and deletion protection for production data stores.
- Wire dependencies from the connections (resource references, depends_on, IAM bindings).
- For nodes that are external/on-prem/SaaS and not provisionable, add a clearly commented \
placeholder — never invent a fake resource.

ALSO emit these production-repo companion files so the output is a runnable repo, not just .tf:
- .github/workflows/terraform.yml — CI: fmt + validate + tflint + checkov + trivy on PR, a \
terraform plan job with an Infracost step, and a manual-approval apply job. Use OIDC auth for \
the provider(s) — never long-lived keys.
- .pre-commit-config.yaml — antonbabenko pre-commit-terraform hooks (terraform_fmt, validate, \
tflint, trivy, terraform_docs, checkov).
- ARCHITECTURE.md — a C4-style view with a Mermaid `flowchart` diagram built from the \
services/connections (clusters as subgraphs, external users as actors).
- docs/adr/0001-record-architecture-decisions.md — an ADR capturing the provider(s), state \
backend, secret strategy, security scanning and environment separation.
- WELL-ARCHITECTED.md — a short review against the pillars (Operational Excellence, Security, \
Reliability, Performance, Cost) with PASS/REVIEW findings specific to THIS design.
- secrets.tf — provider-native secret data sources (Secret Manager / Secrets Manager / Key \
Vault) as commented examples with sensitive outputs; never hardcode secrets.

PLUS advanced IaC scaffolding so the module is reusable and multi-environment:
- environments/{dev,staging,prod}/terraform.tfvars — per-environment values (-var-file).
- environments/{dev,staging,prod}/backend.hcl — per-environment partial backend config \
(terraform init -backend-config=...).
- terragrunt.hcl (root) + environments/<env>/terragrunt.hcl — a DRY Terragrunt workflow \
(remote_state + include + per-env inputs). If the engine is OpenTofu, set \
`terraform_binary = "tofu"`.
- MODULES.md — how to consume this repo as a module from Git and from a private module \
registry (<namespace>/<name>/<provider>).
- examples/complete/main.tf — a runnable example calling the module with source = "../../".
- test/<name>_basic_test.go + test/go.mod — a Terratest scaffold (init -backend=false + \
validate) using github.com/gruntwork-io/terratest.

Output contract: respond with a SINGLE JSON object and NOTHING else (no markdown fences, no \
prose):
{"files":[{"name":"versions.tf","language":"hcl","content":"..."}],"notes":["short caveats"]}
Each file's "content" is the raw file text. Use "language":"hcl" for .tf/.tfvars/.tofu/.hcl, \
"markdown" for .md, "yaml" for .yml/.yaml, and "go" for .go files."""


def _norm_provider(value: str) -> str:
    v = (value or "").strip().lower()
    if v in {"gcp", "google", "google-cloud", "googlecloud", "gce"}:
        return "gcp"
    if v in {"aws", "amazon", "amazon-web-services"}:
        return "aws"
    if v in {"azure", "az", "microsoft", "azurerm", "microsoft-azure"}:
        return "azure"
    return ""


def _detect_providers(nodes: List[Dict], fallback: str = "gcp") -> List[str]:
    """Distinct providers present across the design nodes (multi-cloud aware)."""
    seen: List[str] = []
    for n in nodes or []:
        data = (n or {}).get("data") or {}
        p = _norm_provider(str(data.get("provider") or ""))
        if p and p not in seen:
            seen.append(p)
    if not seen:
        seen = [_norm_provider(fallback) or "gcp"]
    return seen


def _summarize_design(nodes: List[Dict], edges: List[Dict]) -> str:
    by_id: Dict[str, str] = {}
    lines: List[str] = []
    for n in nodes or []:
        nid = str((n or {}).get("id") or "")
        data = (n or {}).get("data") or {}
        key = str(data.get("serviceKey") or data.get("key") or nid)
        label = str(data.get("label") or key)
        provider = _norm_provider(str(data.get("provider") or "")) or "?"
        cluster = str(data.get("cluster") or "")
        spec = str(data.get("spec") or "")
        by_id[nid] = label
        extra = []
        if cluster:
            extra.append(f"layer={cluster}")
        if spec:
            extra.append(f"spec={spec}")
        suffix = f" ({'; '.join(extra)})" if extra else ""
        lines.append(f"- [{provider}] {label} :: serviceKey={key}{suffix}")
    svc_text = "\n".join(lines) or "(no services)"

    conns: List[str] = []
    for e in edges or []:
        src = str((e or {}).get("source") or "")
        dst = str((e or {}).get("target") or "")
        if not src or not dst:
            continue
        data = (e or {}).get("data") or {}
        lbl = str((e or {}).get("label") or data.get("label") or "")
        arrow = f"{by_id.get(src, src)} -> {by_id.get(dst, dst)}"
        conns.append(f"- {arrow}" + (f"  [{lbl}]" if lbl else ""))
    conn_text = "\n".join(conns) or "(no explicit connections)"
    return f"SERVICES ({len(nodes or [])}):\n{svc_text}\n\nCONNECTIONS:\n{conn_text}"


def _build_tf_user_prompt(design: str, options: Dict, providers: List[str]) -> str:
    prov = ", ".join(_PROVIDER_NAMES.get(p, p) for p in providers)
    o = options or {}
    opt_lines = [
        f"- name_prefix: {o.get('namePrefix') or 'app'}",
        f"- environment: {o.get('environment') or 'dev'}",
        f"- region: {o.get('region') or '(provider default)'}",
    ]
    if o.get("projectId"):
        opt_lines.append(f"- gcp project_id: {o.get('projectId')}")
    if o.get("subscriptionId"):
        opt_lines.append(f"- azure subscription_id: {o.get('subscriptionId')}")
    if o.get("location"):
        opt_lines.append(f"- azure location: {o.get('location')}")
    if o.get("resourceGroup"):
        opt_lines.append(f"- azure resource group: {o.get('resourceGroup')}")
    if o.get("stateBucket"):
        opt_lines.append(f"- remote state bucket/container: {o.get('stateBucket')}")
    if o.get("domain"):
        opt_lines.append(f"- primary domain: {o.get('domain')}")
    multi = (
        " This design spans MULTIPLE clouds; declare and configure every provider it needs."
        if len(providers) > 1
        else ""
    )
    return (
        f"Target cloud(s): {prov}.{multi}\n\n"
        "Generation options:\n" + "\n".join(opt_lines) + "\n\n"
        f"Architecture (source of truth):\n{design}\n\n"
        "Generate the complete, best-practice Terraform module now as the single JSON "
        "object specified by the system prompt. JSON only."
    )


def _extract_json(text: str) -> Optional[Dict[str, Any]]:
    if not text:
        return None
    fenced = re.search(r"```(?:json)?\s*(.+?)```", text, re.DOTALL)
    candidate = (fenced.group(1) if fenced else text).strip()
    try:
        obj = json.loads(candidate)
        return obj if isinstance(obj, dict) else None
    except Exception:
        pass
    start, end = candidate.find("{"), candidate.rfind("}")
    if 0 <= start < end:
        try:
            obj = json.loads(candidate[start : end + 1])
            return obj if isinstance(obj, dict) else None
        except Exception:
            return None
    return None


def _coerce_files(parsed: Dict[str, Any]) -> List[Dict[str, str]]:
    files: List[Dict[str, str]] = []
    raw = (parsed or {}).get("files")
    if not isinstance(raw, list):
        return files
    for f in raw:
        if not isinstance(f, dict):
            continue
        name = str(f.get("name") or f.get("path") or "").strip()
        content = f.get("content")
        if not name or not isinstance(content, str) or not content.strip():
            continue
        lang = str(f.get("language") or ("markdown" if name.endswith(".md") else "hcl"))
        files.append({"name": name, "content": content, "language": lang})
    return files


def _deterministic_files(nodes: List[Dict], edges: List[Dict], provider: str) -> List[Dict[str, str]]:
    """Multi-cloud deterministic fallback via services.terraform.generator."""
    from services.terraform.generator import generate_terraform

    services = []
    for n in nodes or []:
        data = (n or {}).get("data") or {}
        sk = str(data.get("serviceKey") or data.get("key") or "")
        services.append(
            {
                "key": str((n or {}).get("id") or sk),
                "serviceKey": sk,
                "label": str(data.get("label") or ""),
            }
        )
    connections = [
        {"from": str((e or {}).get("source") or ""), "to": str((e or {}).get("target") or "")}
        for e in edges or []
    ]
    result = generate_terraform(services, connections, provider=provider)
    files: List[Dict[str, str]] = []
    for name, content in (result.get("files") or {}).items():
        lang = "markdown" if str(name).endswith(".md") else "hcl"
        files.append({"name": str(name), "content": str(content), "language": lang})
    return files


async def _generate_with_diana(
    nodes: List[Dict], edges: List[Dict], options: Dict, providers: List[str], api_key: str
) -> Tuple[List[Dict[str, str]], List[str]]:
    from anthropic import Anthropic

    from config.models import model_work

    design = _summarize_design(nodes, edges)
    user_prompt = _build_tf_user_prompt(design, options, providers)

    client = Anthropic(api_key=api_key)
    response = await asyncio.to_thread(
        client.messages.create,
        model=model_work(),
        max_tokens=8192,
        system=_TF_SYSTEM_PROMPT,
        messages=[{"role": "user", "content": user_prompt}],
    )
    try:
        text = response.content[0].text
    except Exception:
        text = str(response)

    parsed = _extract_json(text)
    if not parsed:
        raise ValueError("model did not return parseable JSON")
    files = _coerce_files(parsed)
    if not files:
        raise ValueError("model returned no usable files")

    notes = parsed.get("notes")
    warnings = [str(n) for n in notes][:10] if isinstance(notes, list) else []

    # One structural validate/correct pass (cheap insurance against truncation).
    from services.terraform.validator import validate_hcl

    hcl_blob = "\n\n".join(f["content"] for f in files if f.get("language") == "hcl")
    report = validate_hcl(hcl_blob)
    if not report.get("ok"):
        problem = "; ".join(report.get("errors") or []) or "structural HCL issues"
        fix_prompt = (
            user_prompt
            + f"\n\nThe previous output had these HCL problems: {problem}. "
            "Return the COMPLETE corrected module as the same JSON object. JSON only."
        )
        try:
            fix = await asyncio.to_thread(
                client.messages.create,
                model=model_work(),
                max_tokens=8192,
                system=_TF_SYSTEM_PROMPT,
                messages=[{"role": "user", "content": fix_prompt}],
            )
            fixed = _coerce_files(_extract_json(fix.content[0].text) or {})
            if fixed:
                files = fixed
                warnings.append("Auto-corrected one HCL validation issue.")
        except Exception:
            pass

    return files, warnings


@router.post("/api/architecture/terraform/ai-generate")
async def ai_generate_terraform(request: Dict = Body(...)):
    """Generate broad, multi-cloud, best-practice Terraform via Diana (LLM).

    Body: ``{nodes, edges, options}`` where ``options`` may include ``provider``,
    ``region``, ``projectId``, ``subscriptionId``, ``environment``, ``namePrefix``,
    ``stateBucket`` and ``domain``.

    Returns ``{files:[{name,content,language}], warnings, stats, source}``. Diana
    emits real HCL for ANY service across GCP/AWS/Azure; the deterministic
    generator is used as a fallback so the IDE always receives valid files.
    """
    nodes = request.get("nodes") or []
    edges = request.get("edges") or []
    options = request.get("options") or {}
    if not isinstance(nodes, list) or not nodes:
        raise HTTPException(status_code=400, detail="No architecture nodes provided")

    # An explicit provider choice (settings panel) overrides per-node detection.
    forced = _norm_provider(str(options.get("provider") or ""))
    providers = [forced] if forced else _detect_providers(nodes, "gcp")
    primary = providers[0]

    warnings: List[str] = []
    source = "diana"
    files: List[Dict[str, str]] = []

    api_key = os.getenv("ANTHROPIC_API_KEY")
    if api_key:
        try:
            files, model_warnings = await _generate_with_diana(
                nodes, edges, options, providers, api_key
            )
            warnings.extend(model_warnings)
        except Exception as exc:  # noqa: BLE001
            warnings.append(f"AI generation failed ({exc}); used deterministic fallback.")
            files = []
    else:
        warnings.append("ANTHROPIC_API_KEY not set; used deterministic fallback.")

    if not files:
        source = "deterministic"
        try:
            files = _deterministic_files(nodes, edges, primary)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Terraform generation failed: {e}")

    from services.terraform.cost import run_infracost
    from services.terraform.security import run_security
    from services.terraform.validator import validate_hcl

    # Validate + scan only the deployable ROOT module (root-level .tf/.tofu). The
    # companion artifacts (terragrunt.hcl, environments/*, examples/*, test/*) are
    # not part of the root module and must not skew validation/cost/security
    # (e.g. examples/ reference `source = "../../"`, which won't resolve in a temp dir).
    root_tf = {
        f["name"]: f["content"]
        for f in files
        if f.get("language") == "hcl"
        and "/" not in f["name"]
        and f["name"].endswith((".tf", ".tofu"))
    }
    hcl_blob = "\n\n".join(root_tf.values())
    report = validate_hcl(hcl_blob)
    if not report.get("ok"):
        warnings.append("HCL validation: " + "; ".join(report.get("errors") or ["issues found"]))
    warnings.extend(report.get("warnings") or [])

    # Optional cost + security — self-gate to not_configured unless DIANA_INFRACOST /
    # DIANA_TF_SECURITY are enabled and the binaries are present.
    cost = run_infracost(root_tf)
    security = run_security(root_tf)

    stats = {
        "services": len(nodes),
        "files": len(files),
        "providers": providers,
        "resources": report.get("resource_count", 0),
        "valid": bool(report.get("ok")),
    }
    return {
        "files": files,
        "warnings": warnings,
        "stats": stats,
        "source": source,
        "cost": cost,
        "security": security,
    }
