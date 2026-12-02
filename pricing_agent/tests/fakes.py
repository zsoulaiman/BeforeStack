"""In-memory stand-ins for the browser session and the Anthropic client.

``FakeCalculator`` mimics the one coupling that matters most in real use: the
calculator recomputes "Total instance usage time" whenever the instance count
changes (730 h x instances), exactly as observed on the live site.
"""

from __future__ import annotations

import copy
import itertools
from types import SimpleNamespace
from typing import Any

from pricing_agent.browser import ProductNotFound, SetResult
from pricing_agent.matching import displayed_matches, match_option, values_equal
from pricing_agent.snapshot import Node, controls, render

HOURS = ("spinbutton", "Total instance usage time*")
INSTANCES = ("spinbutton", "Number of instances*")


class FakeCalculator:
    def __init__(
        self, catalog: tuple[str, ...] = ("Compute Engine", "Cloud SQL")
    ) -> None:
        self.catalog = catalog
        self.values: dict[tuple[str, str], Any] = {
            INSTANCES: "1",
            HOURS: "730",
            ("combobox", "Machine type"): "n4-standard-2",
            ("combobox", "Region"): "Iowa (us-central1)",
            ("radio", "Regular"): True,
            ("radio", "Spot (Preemptible VM)"): False,
        }
        self.options = {
            "Machine type": [
                "n4-standard-2 vCPUs: 2, RAM: 8GiB",
                "n4-standard-8 vCPUs: 8, RAM: 32GiB",
            ],
            "Region": ["Iowa (us-central1)", "Dammam (me-central2)"],
        }
        self.groups: list[str] = []
        self.calls: list[tuple[str, ...]] = []

    def _nodes(self) -> list[Node]:
        nodes = []
        for (role, name), value in self.values.items():
            if role == "radio":
                nodes.append(
                    Node(role=role, name=name, attrs={"checked": True} if value else {})
                )
            else:
                nodes.append(Node(role=role, name=name, value=value))
        return nodes

    async def observe(self) -> str:
        return render(self._nodes())

    async def nodes(self) -> list[Node]:
        return self._nodes()

    async def control_states(self):
        return {(c.role, c.name): c for c in controls(self._nodes())}

    async def add_product(self, product: str) -> str:
        self.calls.append(("add_product", product))
        if product not in self.catalog:
            raise ProductNotFound(product, list(self.catalog))
        return product

    async def rename_new_group(self, new_name: str, taken: set[str]) -> None:
        self.groups.append(new_name)

    async def recover(self) -> None:
        """Nothing to close in the fake page."""

    async def list_options(self, name: str, occurrence: int | None = None) -> list[str]:
        return self.options[name]

    async def click(self, role: str, name: str) -> None:
        self.calls.append(("click", role, name))

    async def set_field(
        self, role: str, name: str, value: str, occurrence: int | None = None
    ) -> SetResult:
        self.calls.append(("set_field", role, name, value))
        key = (role, name)
        if role == "combobox":
            label = match_option(value, self.options[name])
            self.values[key] = label.split(" ")[0] if name == "Machine type" else label
            shown = self.values[key]
            return SetResult(role, name, label, shown, displayed_matches(shown, label))
        if role == "radio":
            if str(value).casefold() not in ("true", "1", "yes", "on"):
                name = match_option(
                    value, [k[1] for k in self.values if k[0] == "radio"]
                )
                key = (role, name)
            for other in [k for k in self.values if k[0] == "radio"]:
                self.values[other] = other == key
            return SetResult(role, name, "true", "true", True)
        self.values[key] = str(value)
        if key == INSTANCES:
            self.values[HOURS] = str(730 * int(value))
        return SetResult(
            role,
            name,
            str(value),
            self.values[key],
            values_equal(self.values[key], value),
        )


class FakeAnthropic:
    """Replays a script of model turns; records every request it receives."""

    def __init__(self, turns: list[list[dict[str, Any]]]) -> None:
        self._turns = iter(turns)
        self.requests: list[dict[str, Any]] = []
        self._ids = itertools.count(1)
        self.messages = SimpleNamespace(create=self._create)

    async def _create(self, **kwargs: Any) -> SimpleNamespace:
        # Snapshot at call time: the operator keeps mutating its message list.
        self.requests.append(copy.deepcopy(kwargs))
        try:
            blocks = next(self._turns)
        except StopIteration:
            blocks = [{"text": "I am done."}]
        content = []
        for block in blocks:
            if "tool" in block:
                content.append(
                    SimpleNamespace(
                        type="tool_use",
                        id=f"t{next(self._ids)}",
                        name=block["tool"],
                        input=block.get("input", {}),
                    )
                )
            else:
                content.append(SimpleNamespace(type="text", text=block["text"]))
        return SimpleNamespace(
            content=content, usage=SimpleNamespace(input_tokens=1000, output_tokens=50)
        )


def tool(tool_name: str, /, **inputs: Any) -> dict[str, Any]:
    return {"tool": tool_name, "input": inputs}


def last_tool_results(client: FakeAnthropic) -> list[dict[str, Any]]:
    """Tool results sent back to the model on the most recent request."""
    return client.requests[-1]["messages"][-1]["content"]
