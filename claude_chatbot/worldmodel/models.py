from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal

from pydantic import BaseModel, Field


class WorldStateRequest(BaseModel):
    query: str
    platform: Literal["custom_platform", "enterprise_platform"] = "custom_platform"
    max_entities: int = 25


class WorldStateEntity(BaseModel):
    id: str
    type: str
    name: str
    properties: Dict[str, Any] = Field(default_factory=dict)


class WorldStateEdge(BaseModel):
    type: str
    from_id: str
    to_id: str
    properties: Dict[str, Any] = Field(default_factory=dict)


class WorldState(BaseModel):
    generated_at: datetime = Field(default_factory=datetime.utcnow)
    query: str
    entities: List[WorldStateEntity] = Field(default_factory=list)
    edges: List[WorldStateEdge] = Field(default_factory=list)
    notes: List[str] = Field(default_factory=list)


class SimulationScenario(BaseModel):
    name: str
    assumptions: Dict[str, Any] = Field(default_factory=dict)


class SimulationRequest(BaseModel):
    query: str
    scenarios: List[SimulationScenario]
    runs: int = 200
    horizon_days: int = 365
    platform: Literal["custom_platform", "enterprise_platform"] = "custom_platform"


class SimulationMetric(BaseModel):
    name: str
    unit: str
    samples: List[float]
    p10: float
    p50: float
    p90: float


class SimulationResult(BaseModel):
    scenario: str
    metrics: List[SimulationMetric]
    narrative: str


class SimulationResponse(BaseModel):
    request_id: str
    created_at: datetime = Field(default_factory=datetime.utcnow)
    query: str
    results: List[SimulationResult]
    trace: Dict[str, Any] = Field(default_factory=dict)
