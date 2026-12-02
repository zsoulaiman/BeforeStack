"""Pricing tool spec + flag.

Exposes the Pricing Agent (official Google Cloud Pricing Calculator, operated by
an AI browser agent and verified against the calculator's own export) as an
**on-demand tool** the unified runtime advertises when ``PRICING_AGENT_URL`` and
``PRICING_AGENT_TOKEN`` are both configured, executed through the agent's
``_execute_tool`` (implementation in
``services/pricing_agent_client.py::estimate_pricing``). Otherwise the unified
path is unchanged.
"""

from __future__ import annotations

from typing import Any, Dict, List

from services.pricing_agent_client import pricing_agent_configured


def pricing_tools_enabled() -> bool:
    """Advertise ``estimate_pricing`` only when the service is configured."""
    return pricing_agent_configured()


_ESTIMATE_PRICING_SPEC: Dict[str, Any] = {
    "name": "estimate_pricing",
    "description": (
        "Price Google Cloud services on the OFFICIAL Google Cloud Pricing Calculator "
        "(public list prices) and get a verified, SKU-level report with a shareable "
        "calculator link. Use it for ANY Google Cloud price, cost estimate, BOM or TCO "
        "- never quote Google Cloud prices from memory. Send one item per product "
        "group with every sizing detail as snake_case params, e.g. region (required, "
        "e.g. 'me-central2'), instances, machine_type, operating_system, "
        "provisioning_model, boot_disk_type, boot_disk_size_gib, hours_per_month "
        "(730 = always on), storage_gib, database_engine, edition, high_availability. "
        "Runs take from ~20 seconds to several minutes. If the result lists "
        "missing_inputs, ask the user for exactly those; quote total_monthly only "
        "when status is 'succeeded'."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "items": {
                "type": "array",
                "minItems": 1,
                "maxItems": 25,
                "items": {
                    "type": "object",
                    "properties": {
                        "id": {
                            "type": "string",
                            "description": (
                                "Unique slug: lowercase letters, digits, hyphens "
                                "(e.g. 'web-servers')."
                            ),
                        },
                        "service": {
                            "type": "string",
                            "description": (
                                "Calculator product name, e.g. 'Compute Engine', "
                                "'Cloud SQL', 'Cloud Storage', 'Google Kubernetes Engine'."
                            ),
                        },
                        "description": {"type": "string"},
                        "params": {
                            "type": "object",
                            "description": "Sizing details, snake_case keys.",
                        },
                    },
                    "required": ["id", "service", "params"],
                },
            }
        },
        "required": ["items"],
    },
}

_SPECS: List[Dict[str, Any]] = [_ESTIMATE_PRICING_SPEC]

PRICING_TOOL_NAMES: List[str] = [s["name"] for s in _SPECS]


def pricing_tool_specs() -> List[Dict[str, Any]]:
    """Fresh copies of the pricing tool specs (Anthropic tool format)."""
    return [dict(spec) for spec in _SPECS]
