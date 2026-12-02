from __future__ import annotations

import math
import random
from typing import List, Tuple

from .models import SimulationMetric

# The world-model graph snapshot now lives in ``worldmodel/api.py`` and reads
# from the in-memory NetworkX graph store (Neo4j removed; Qdrant handles
# vectors). This module keeps the pure, dependency-free Monte-Carlo helpers
# used by the ``/simulate`` endpoint.


def summarize_samples(samples: List[float]) -> Tuple[float, float, float]:
    if not samples:
        return 0.0, 0.0, 0.0
    xs = sorted(samples)

    def pct(p: float) -> float:
        idx = int((len(xs) - 1) * p)
        return float(xs[idx])

    return pct(0.1), pct(0.5), pct(0.9)


def monte_carlo_cost_projection(
    runs: int,
    horizon_days: int,
    base_monthly_cost: float,
    growth_mu: float,
    growth_sigma: float,
) -> List[float]:
    """Simple log-normal growth model to simulate cost at horizon."""
    horizon_months = max(1.0, horizon_days / 30.0)
    out: List[float] = []
    for _ in range(runs):
        # lognormal multiplier per month
        monthly_multiplier = math.exp(random.gauss(growth_mu, growth_sigma))
        cost = base_monthly_cost * (monthly_multiplier**horizon_months)
        out.append(float(cost))
    return out


def build_metric(name: str, unit: str, samples: List[float]) -> SimulationMetric:
    p10, p50, p90 = summarize_samples(samples)
    return SimulationMetric(
        name=name, unit=unit, samples=samples, p10=p10, p50=p50, p90=p90
    )
