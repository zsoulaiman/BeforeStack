from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass
from typing import Any, Dict, List

from anthropic import Anthropic

from config.models import model_work

from .config import get_schema
from .models import GraphEntity, GraphRelationship


@dataclass
class ExtractionResult:
    entities: List[GraphEntity]
    relationships: List[GraphRelationship]
    confidence: float


def _extract_json(text: str) -> Dict[str, Any]:
    try:
        return json.loads(text)
    except Exception:
        pass

    patterns = [
        r"```json\s*([\s\S]*?)\s*```",
        r"```\s*([\s\S]*?)\s*```",
        r"(\{[\s\S]*\})",
    ]

    for p in patterns:
        m = re.search(p, text)
        if m:
            blob = m.group(1) if "```" in p else m.group(0)
            try:
                return json.loads(blob.strip())
            except Exception:
                continue

    return {}


def extract_entities_and_relationships(text: str, source: str) -> ExtractionResult:
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        return ExtractionResult(entities=[], relationships=[], confidence=0.0)

    schema = get_schema()

    prompt = {
        "domain": schema.domain,
        "entity_types": list(schema.entities.keys()),
        "relationship_types": list(schema.relationships.keys()),
        "rules": {
            "confidence": "0..1",
            "ids": "Use stable snake_case ids, e.g. provider_gcp, service_cloud_run, compliance_hipaa",
        },
        "input": {"source": source, "text": text[:12000]},
        "output_format": {
            "entities": [
                {
                    "id": "string",
                    "type": "EntityType",
                    "name": "string",
                    "aliases": ["string"],
                    "properties": {"k": "v"},
                    "confidence": 0.0,
                }
            ],
            "relationships": [
                {
                    "id": "string",
                    "type": "RELATIONSHIP_TYPE",
                    "from_id": "string",
                    "to_id": "string",
                    "properties": {"k": "v"},
                    "confidence": 0.0,
                }
            ],
            "confidence": 0.0,
        },
    }

    client = Anthropic(api_key=api_key)
    resp = client.messages.create(
        model=os.getenv("CLAUDE_EXTRACT_MODEL") or model_work(),
        max_tokens=2000,
        messages=[
            {
                "role": "user",
                "content": f"Extract a presales knowledge graph from this content. Return ONLY valid JSON.\n\n{json.dumps(prompt)}",
            }
        ],
    )

    raw = resp.content[0].text if resp and resp.content else "{}"
    data = _extract_json(raw)

    entities: List[GraphEntity] = []
    relationships: List[GraphRelationship] = []

    for e in data.get("entities", []) or []:
        try:
            entities.append(
                GraphEntity(
                    id=str(e.get("id")),
                    type=str(e.get("type")),
                    name=str(e.get("name")),
                    aliases=list(e.get("aliases") or []),
                    properties=dict(e.get("properties") or {}),
                    confidence=float(e.get("confidence") or 0.7),
                    source=source,
                )
            )
        except Exception:
            continue

    for r in data.get("relationships", []) or []:
        try:
            relationships.append(
                GraphRelationship(
                    id=str(r.get("id")),
                    type=str(r.get("type")),
                    from_id=str(r.get("from_id")),
                    to_id=str(r.get("to_id")),
                    properties=dict(r.get("properties") or {}),
                    confidence=float(r.get("confidence") or 0.7),
                    source=source,
                )
            )
        except Exception:
            continue

    conf = float(
        data.get("confidence") or (0.0 if not entities and not relationships else 0.6)
    )
    return ExtractionResult(
        entities=entities, relationships=relationships, confidence=conf
    )
