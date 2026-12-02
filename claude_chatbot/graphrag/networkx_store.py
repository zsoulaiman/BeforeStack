from __future__ import annotations

from typing import Iterable, List, Optional

import networkx as nx

from .graph_store import GraphStore
from .models import GraphEntity, GraphPath, GraphRelationship


class NetworkXGraphStore(GraphStore):
    def __init__(self):
        self._g = nx.MultiDiGraph()

    def upsert_entities(self, entities: Iterable[GraphEntity]) -> None:
        for e in entities:
            self._g.add_node(
                e.id,
                id=e.id,
                type=e.type,
                name=e.name,
                aliases=e.aliases,
                confidence=e.confidence,
                observed_at=e.observed_at,
                valid_from=e.valid_from,
                valid_to=e.valid_to,
                source=e.source,
                **(e.properties or {}),
            )

    def upsert_relationships(self, relationships: Iterable[GraphRelationship]) -> None:
        for r in relationships:
            self._g.add_edge(
                r.from_id,
                r.to_id,
                key=r.id,
                id=r.id,
                type=r.type,
                confidence=r.confidence,
                observed_at=r.observed_at,
                valid_from=r.valid_from,
                valid_to=r.valid_to,
                source=r.source,
                **(r.properties or {}),
            )

    def get_entity(self, entity_id: str) -> Optional[GraphEntity]:
        if entity_id not in self._g:
            return None
        props = dict(self._g.nodes[entity_id])
        return GraphEntity(
            id=props.get("id", entity_id),
            type=props.get("type", "Entity"),
            name=props.get("name", entity_id),
            aliases=list(props.get("aliases") or []),
            confidence=float(props.get("confidence") or 0.7),
            observed_at=props.get("observed_at"),
            valid_from=props.get("valid_from"),
            valid_to=props.get("valid_to"),
            source=props.get("source"),
            properties={
                k: v
                for k, v in props.items()
                if k
                not in {
                    "id",
                    "type",
                    "name",
                    "aliases",
                    "confidence",
                    "observed_at",
                    "valid_from",
                    "valid_to",
                    "source",
                }
            },
        )

    def search_entities(self, query: str, limit: int = 10) -> List[GraphEntity]:
        q = query.strip().lower()
        if not q:
            return []
        out: List[GraphEntity] = []
        for node_id, props in self._g.nodes(data=True):
            name = str(props.get("name", "")).lower()
            aliases = [str(a).lower() for a in (props.get("aliases") or [])]
            if q in name or any(q in a for a in aliases):
                out.append(
                    self.get_entity(str(node_id))
                    or GraphEntity(id=str(node_id), type="Entity", name=str(node_id))
                )
                if len(out) >= limit:
                    break
        return out

    def paths_between(
        self, from_id: str, to_id: str, max_hops: int = 3, limit: int = 5
    ) -> List[GraphPath]:
        if from_id not in self._g or to_id not in self._g:
            return []
        out: List[GraphPath] = []
        try:
            for path in nx.all_simple_paths(
                self._g, source=from_id, target=to_id, cutoff=max_hops
            ):
                nodes = [self.get_entity(n) for n in path]
                nodes = [n for n in nodes if n is not None]
                rels: List[GraphRelationship] = []
                for a, b in zip(path, path[1:]):
                    for key, edge_props in (self._g.get_edge_data(a, b) or {}).items():
                        rels.append(
                            GraphRelationship(
                                id=str(edge_props.get("id") or key),
                                type=str(edge_props.get("type") or "RELATED"),
                                from_id=str(a),
                                to_id=str(b),
                                confidence=float(edge_props.get("confidence") or 0.7),
                                observed_at=edge_props.get("observed_at"),
                                valid_from=edge_props.get("valid_from"),
                                valid_to=edge_props.get("valid_to"),
                                source=edge_props.get("source"),
                                properties={
                                    k: v
                                    for k, v in dict(edge_props).items()
                                    if k
                                    not in {
                                        "id",
                                        "type",
                                        "confidence",
                                        "observed_at",
                                        "valid_from",
                                        "valid_to",
                                        "source",
                                    }
                                },
                            )
                        )
                        break
                out.append(GraphPath(nodes=nodes, relationships=rels, score=0.0))
                if len(out) >= limit:
                    break
        except Exception:
            return []
        return out
