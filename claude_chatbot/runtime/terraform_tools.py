"""Terraform tool spec + flag (Epic G — IaC skill).

Exposes the World-Model → Terraform capability as an **on-demand tool** the
unified runtime advertises when ``DIANA_TERRAFORM_TOOLS`` is on, executed
through the agent's ``_execute_tool`` (implementation in
``services/terraform/tool.py::execute_terraform``).

The ``terraform`` tool is op-dispatched (``generate`` / ``validate`` / ``plan``
/ ``drift``) over the same architecture-state World Model the Design skill and
discovery (E3) populate — closing discovery → canvas → ``.tf``. Default off →
the unified path is unchanged.
"""

from __future__ import annotations

import os
from typing import Any, Dict, List

_TRUTHY = {"1", "true", "yes", "on"}


def terraform_tools_enabled() -> bool:
    """G — advertise the ``terraform`` tool. Default off (B/C/D/E-style)."""
    return (os.getenv("DIANA_TERRAFORM_TOOLS") or "").strip().lower() in _TRUTHY


_TERRAFORM_SPEC: Dict[str, Any] = {
    "name": "terraform",
    "description": (
        "Generate and check Infrastructure-as-Code for the designed architecture "
        "(the World Model). Ops: 'generate' renders a Terraform .tf set "
        "(providers/variables/resources/outputs) from the current World Model "
        "services/connections; 'validate' structurally validates HCL (offline, "
        "or the real terraform CLI when configured); 'plan' reports what would be "
        "created/changed/removed; 'drift' diffs the World Model against an "
        "existing .tf set ('existing_hcl'). 'estimate' returns an Infracost cost "
        "breakdown and 'scan' runs a Checkov/Trivy security scan (both opt-in). "
        "The desired state defaults to the session's World Model, or pass "
        "'services'/'connections' inline. Use after a design/discovery is "
        "captured to produce deployable IaC. 'validate' also returns cost + "
        "security when DIANA_INFRACOST / DIANA_TF_SECURITY are enabled."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "op": {
                "type": "string",
                "enum": ["generate", "validate", "plan", "drift", "estimate", "scan"],
                "description": (
                    "Operation (default 'generate'). 'estimate' = Infracost cost "
                    "breakdown; 'scan' = Checkov/Trivy security scan."
                ),
            },
            "provider": {
                "type": "string",
                "enum": ["gcp", "aws", "azure"],
                "description": "Target cloud (default 'gcp').",
            },
            "services": {
                "type": "array",
                "items": {"type": "object"},
                "description": "Optional inline World Model services (else the session's).",
            },
            "connections": {"type": "array", "items": {"type": "object"}},
            "hcl": {"type": "string", "description": "HCL to validate."},
            "files": {"type": "object", "description": "Filename→HCL map to validate."},
            "existing_hcl": {
                "type": "string",
                "description": "Current .tf content for 'drift'/'plan'.",
            },
            "previous_hcl": {
                "type": "string",
                "description": "Baseline .tf for a 'generate' diff.",
            },
        },
        "required": [],
    },
}

_SPECS: List[Dict[str, Any]] = [_TERRAFORM_SPEC]

TERRAFORM_TOOL_NAMES: List[str] = [s["name"] for s in _SPECS]


def terraform_tool_specs() -> List[Dict[str, Any]]:
    """Fresh copies of the terraform tool specs (Anthropic tool format)."""
    return [dict(spec) for spec in _SPECS]
