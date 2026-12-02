"""Client for the Pricing Agent service (``pricing_agent/`` in this repo).

The Pricing Agent prices Google Cloud workloads by operating the official Google
Cloud Pricing Calculator and returns a verified, SKU-level report. Diana calls it
through the ``estimate_pricing`` tool; this module submits the bill of materials,
polls until the run finishes, and turns the report into a compact JSON payload
that tells the model exactly what it may quote.

Configuration:
    PRICING_AGENT_URL        e.g. http://pricing-agent:8100 (unset = tool disabled)
    PRICING_AGENT_TOKEN      shared bearer token (same value as the service)
    PRICING_AGENT_TIMEOUT_S  overall wait for one estimate (default 600)
"""

from __future__ import annotations

import json
import logging
import os
import time
from typing import Any, Callable, Dict, List, Optional

import httpx

logger = logging.getLogger(__name__)

_DEFAULT_TIMEOUT_S = 600.0
_POLL_INTERVAL_S = 2.0
_HTTP_TIMEOUT = httpx.Timeout(30.0, connect=5.0)

_QUOTING_RULES = (
    "Quote ONLY figures from this report; never add, adjust or estimate prices "
    "yourself. Present total_monthly only when status is 'succeeded'. If status is "
    "'needs_input', ask the user for exactly the listed missing_inputs. If "
    "'partial' or 'failed', say which items could not be priced and why, and give "
    "priced_subtotal only as a subtotal of the priced items. Always include "
    "estimate_url so the figures can be checked in Google's own calculator, and "
    "list the assumptions. Prices are Google public list prices in the stated "
    "currency, excluding taxes and any negotiated discounts."
)


def pricing_agent_url() -> str:
    return (os.getenv("PRICING_AGENT_URL") or "").strip().rstrip("/")


def pricing_agent_configured() -> bool:
    """Both URL and token are needed; with only one the tool could never succeed."""
    return bool(pricing_agent_url()) and bool((os.getenv("PRICING_AGENT_TOKEN") or "").strip())


def _timeout_s() -> float:
    raw = os.getenv("PRICING_AGENT_TIMEOUT_S")
    try:
        return float(raw) if raw else _DEFAULT_TIMEOUT_S
    except ValueError:
        return _DEFAULT_TIMEOUT_S


def _error(message: str) -> str:
    return json.dumps(
        {
            "status": "error",
            "error": message,
            "instructions": (
                "Pricing is unavailable right now. Tell the user the estimate could not "
                "be produced and why. Do NOT provide prices from memory instead."
            ),
        }
    )


def _summarize(report: Dict[str, Any], cached: bool) -> str:
    """Keep what the model needs to quote correctly; drop internal detail."""
    items: List[Dict[str, Any]] = []
    for item in report.get("items") or []:
        items.append(
            {
                "id": item.get("item_id"),
                "service": item.get("service"),
                "status": item.get("status"),
                "monthly_cost": item.get("monthly_cost"),
                "line_items": [
                    {
                        "sku": line.get("sku"),
                        "description": line.get("description"),
                        "quantity": line.get("quantity"),
                        "region": line.get("region"),
                        "price": line.get("price"),
                    }
                    for line in item.get("line_items") or []
                ],
                "assumptions": item.get("assumptions") or [],
                "missing_inputs": item.get("missing_inputs") or [],
                "error": item.get("error"),
            }
        )
    return json.dumps(
        {
            "status": report.get("status"),
            "currency": report.get("currency"),
            "total_monthly": report.get("total_monthly"),
            "priced_subtotal": report.get("priced_subtotal"),
            "items": items,
            "estimate_url": report.get("estimate_url"),
            "effective_date": report.get("effective_date"),
            "warnings": report.get("warnings") or [],
            "source": "Google Cloud Pricing Calculator (official), verified export",
            "cached": cached,
            "instructions": _QUOTING_RULES,
        }
    )


def estimate_pricing(
    tool_input: Dict[str, Any],
    *,
    client: Optional[httpx.Client] = None,
    sleep: Callable[[float], None] = time.sleep,
) -> str:
    """Run an estimate on the Pricing Agent and return a JSON string for the model.

    Synchronous by design: ``agent._execute_tool`` is synchronous and is executed
    off the event loop by the runtime.
    """
    base = pricing_agent_url()
    if not base:
        return _error("the pricing service is not configured (PRICING_AGENT_URL)")
    token = (os.getenv("PRICING_AGENT_TOKEN") or "").strip()
    if not token:
        return _error("the pricing service token is not configured (PRICING_AGENT_TOKEN)")
    items = (tool_input or {}).get("items")
    if not isinstance(items, list) or not items:
        return _error("estimate_pricing needs a non-empty 'items' list")

    headers = {"Authorization": f"Bearer {token}"}
    owns_client = client is None
    http = client or httpx.Client(timeout=_HTTP_TIMEOUT)
    try:
        submitted = http.post(f"{base}/v1/estimates", json={"items": items}, headers=headers)
        if submitted.status_code == 422:
            return _error(f"the bill of materials was rejected: {submitted.text[:800]}")
        if submitted.status_code not in (200, 202):
            return _error(f"pricing service returned HTTP {submitted.status_code}")
        body = submitted.json()
        if body.get("report") is not None:
            return _summarize(body["report"], cached=bool(body.get("cached")))

        job_id = body.get("job_id")
        deadline = time.monotonic() + _timeout_s()
        while time.monotonic() < deadline:
            sleep(_POLL_INTERVAL_S)
            polled = http.get(f"{base}/v1/estimates/{job_id}", headers=headers)
            if polled.status_code != 200:
                return _error(f"pricing service returned HTTP {polled.status_code} while polling")
            job = polled.json()
            if job.get("done"):
                if job.get("report") is not None:
                    return _summarize(job["report"], cached=bool(job.get("cached")))
                return _error(job.get("error") or "the estimate failed")
        return _error("the estimate did not finish in time")
    except httpx.HTTPError as exc:
        logger.warning("Pricing agent request failed: %s", exc)
        return _error(f"could not reach the pricing service ({exc.__class__.__name__})")
    except ValueError:
        return _error("the pricing service returned an unreadable response")
    finally:
        if owns_client:
            http.close()
