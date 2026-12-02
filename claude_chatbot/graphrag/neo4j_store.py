from __future__ import annotations

from typing import Iterable, List, Optional

from .graph_store import GraphStore
from .models import GraphEntity, GraphPath, GraphRelationship


class Neo4jGraphStore(GraphStore):
    """Deprecated stub: Neo4j removed (Qdrant handles vectors; NetworkX handles
    the graph). Retained only so any stale import does not crash at module load.
    Instantiating it is an error \u2014 use ``NetworkXGraphStore`` instead."""

    def __init__(self, *args, **kwargs):
        raise RuntimeError(
            "Neo4j removed — use NetworkXGraphStore (graphrag.networkx_store) instead"
        )

    def _ensure_constraints(self) -> None:
        cypher = """
        CREATE CONSTRAINT entity_id IF NOT EXISTS
        FOR (e:Entity) REQUIRE e.id IS UNIQUE;

        CREATE CONSTRAINT chunk_id IF NOT EXISTS
        FOR (c:Chunk) REQUIRE c.id IS UNIQUE;
        """
        try:
            with self._driver.session() as s:
                for stmt in [q.strip() for q in cypher.split(";") if q.strip()]:
                    s.run(stmt)
        except Exception:
            # Constraints are best-effort; don't prevent app boot.
            return

    def close(self) -> None:
        self._driver.close()

    def upsert_entities(self, entities: Iterable[GraphEntity]) -> None:
        rows = [e.model_dump() for e in entities]
        if not rows:
            return
        cypher = """
        UNWIND $rows AS row
        MERGE (n:Entity {id: row.id})
        SET n += row.properties,
            n.name = row.name,
            n.type = row.type,
            n.aliases = row.aliases,
            n.confidence = row.confidence,
            n.observed_at = row.observed_at,
            n.valid_from = row.valid_from,
            n.valid_to = row.valid_to,
            n.source = row.source
        WITH n, row
        CALL apoc.create.addLabels(n, [row.type]) YIELD node
        RETURN count(node) AS updated
        """
        with self._driver.session() as s:
            s.run(cypher, rows=rows)

    def upsert_relationships(self, relationships: Iterable[GraphRelationship]) -> None:
        rows = [r.model_dump() for r in relationships]
        if not rows:
            return
        cypher = """
        UNWIND $rows AS row
        MATCH (a:Entity {id: row.from_id})
        MATCH (b:Entity {id: row.to_id})
        CALL apoc.merge.relationship(a, row.type, {id: row.id}, row.properties, b, {}) YIELD rel
        SET rel.confidence = row.confidence,
            rel.observed_at = row.observed_at,
            rel.valid_from = row.valid_from,
            rel.valid_to = row.valid_to,
            rel.source = row.source
        RETURN count(rel) AS updated
        """
        with self._driver.session() as s:
            s.run(cypher, rows=rows)

    def get_entity(self, entity_id: str) -> Optional[GraphEntity]:
        cypher = "MATCH (n:Entity {id:$id}) RETURN n LIMIT 1"
        with self._driver.session() as s:
            rec = s.run(cypher, id=entity_id).single()
            if not rec:
                return None
            n = rec["n"]
            props = dict(n)
            return GraphEntity(
                id=props.get("id"),
                type=props.get("type") or "Entity",
                name=props.get("name") or props.get("id"),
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
                aliases=list(props.get("aliases") or []),
                confidence=float(props.get("confidence") or 0.7),
                observed_at=props.get("observed_at"),
                valid_from=props.get("valid_from"),
                valid_to=props.get("valid_to"),
                source=props.get("source"),
            )

    def _row_to_entity(self, node) -> GraphEntity:
        props = dict(node)
        return GraphEntity(
            id=props.get("id"),
            type=props.get("type") or "Entity",
            name=props.get("name") or props.get("id"),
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
            aliases=list(props.get("aliases") or []),
            confidence=float(props.get("confidence") or 0.7),
            observed_at=props.get("observed_at"),
            valid_from=props.get("valid_from"),
            valid_to=props.get("valid_to"),
            source=props.get("source"),
        )

    def search_entities(self, query: str, limit: int = 10) -> List[GraphEntity]:
        q = query.strip().lower()
        if not q:
            return []
        cypher = """
        MATCH (n:Entity)
        WHERE toLower(n.name) CONTAINS $q OR any(a IN coalesce(n.aliases, []) WHERE toLower(a) CONTAINS $q)
        RETURN n
        LIMIT $limit
        """
        with self._driver.session() as s:
            res = s.run(cypher, q=q, limit=limit)
            out: List[GraphEntity] = []
            for rec in res:
                n = rec["n"]
                props = dict(n)
                out.append(
                    GraphEntity(
                        id=props.get("id"),
                        type=props.get("type") or "Entity",
                        name=props.get("name") or props.get("id"),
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
                        aliases=list(props.get("aliases") or []),
                        confidence=float(props.get("confidence") or 0.7),
                        observed_at=props.get("observed_at"),
                        valid_from=props.get("valid_from"),
                        valid_to=props.get("valid_to"),
                        source=props.get("source"),
                    )
                )
            return out

    def paths_between(
        self, from_id: str, to_id: str, max_hops: int = 3, limit: int = 5
    ) -> List[GraphPath]:
        cypher = """
        MATCH (a:Entity {id:$from_id}), (b:Entity {id:$to_id})
        MATCH p = (a)-[*1..$max_hops]->(b)
        RETURN p
        LIMIT $limit
        """
        with self._driver.session() as s:
            res = s.run(
                cypher, from_id=from_id, to_id=to_id, max_hops=max_hops, limit=limit
            )
            out: List[GraphPath] = []
            for rec in res:
                p = rec["p"]
                nodes = []
                rels = []
                for n in p.nodes:
                    props = dict(n)
                    nodes.append(
                        GraphEntity(
                            id=props.get("id"),
                            type=props.get("type") or "Entity",
                            name=props.get("name") or props.get("id"),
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
                            aliases=list(props.get("aliases") or []),
                            confidence=float(props.get("confidence") or 0.7),
                            observed_at=props.get("observed_at"),
                            valid_from=props.get("valid_from"),
                            valid_to=props.get("valid_to"),
                            source=props.get("source"),
                        )
                    )
                for r in p.relationships:
                    props = dict(r)
                    rels.append(
                        GraphRelationship(
                            id=props.get("id")
                            or f"{r.start_node.id}-{r.type}-{r.end_node.id}",
                            type=r.type,
                            from_id=r.start_node["id"],
                            to_id=r.end_node["id"],
                            properties={
                                k: v
                                for k, v in props.items()
                                if k
                                not in {
                                    "id",
                                    "confidence",
                                    "observed_at",
                                    "valid_from",
                                    "valid_to",
                                    "source",
                                }
                            },
                            confidence=float(props.get("confidence") or 0.7),
                            observed_at=props.get("observed_at"),
                            valid_from=props.get("valid_from"),
                            valid_to=props.get("valid_to"),
                            source=props.get("source"),
                        )
                    )
                out.append(GraphPath(nodes=nodes, relationships=rels, score=0.0))
            return out
