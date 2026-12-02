from __future__ import annotations

from pathlib import Path
from typing import Dict, List, Optional

import yaml
from pydantic import BaseModel, Field


class EntityTypeConfig(BaseModel):
    identity_keys: List[str] = Field(default_factory=list)
    aliases: List[str] = Field(default_factory=list)


class RelationshipTypeConfig(BaseModel):
    from_: List[str] = Field(default_factory=list, alias="from")
    to: List[str] = Field(default_factory=list)


class GraphRAGSettings(BaseModel):
    normalize_aliases: bool = True
    min_confidence: float = 0.6
    dedupe_threshold: float = 0.92


class GraphRAGSchema(BaseModel):
    domain: str
    entities: Dict[str, EntityTypeConfig]
    relationships: Dict[str, RelationshipTypeConfig]
    settings: GraphRAGSettings = Field(default_factory=GraphRAGSettings)


def load_schema(path: str) -> GraphRAGSchema:
    p = Path(path)
    raw = yaml.safe_load(p.read_text())
    return GraphRAGSchema.model_validate(raw)


def default_schema_path() -> str:
    return str(Path(__file__).resolve().parent.parent / "graphrag_schema.yaml")


_SCHEMA_CACHE: Optional[GraphRAGSchema] = None


def get_schema() -> GraphRAGSchema:
    global _SCHEMA_CACHE
    if _SCHEMA_CACHE is None:
        _SCHEMA_CACHE = load_schema(default_schema_path())
    return _SCHEMA_CACHE
