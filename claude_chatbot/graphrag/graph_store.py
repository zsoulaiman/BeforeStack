from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Iterable, List, Optional

from .models import GraphEntity, GraphPath, GraphRelationship


class GraphStore(ABC):
    @abstractmethod
    def upsert_entities(self, entities: Iterable[GraphEntity]) -> None:
        raise NotImplementedError

    @abstractmethod
    def upsert_relationships(self, relationships: Iterable[GraphRelationship]) -> None:
        raise NotImplementedError

    @abstractmethod
    def get_entity(self, entity_id: str) -> Optional[GraphEntity]:
        raise NotImplementedError

    @abstractmethod
    def search_entities(self, query: str, limit: int = 10) -> List[GraphEntity]:
        raise NotImplementedError

    @abstractmethod
    def paths_between(
        self, from_id: str, to_id: str, max_hops: int = 3, limit: int = 5
    ) -> List[GraphPath]:
        raise NotImplementedError
