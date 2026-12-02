from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class GraphEntity(BaseModel):
    id: str
    type: str
    name: str
    properties: Dict[str, Any] = Field(default_factory=dict)
    aliases: List[str] = Field(default_factory=list)
    confidence: float = 0.7
    observed_at: datetime = Field(default_factory=datetime.utcnow)
    valid_from: Optional[datetime] = None
    valid_to: Optional[datetime] = None
    source: Optional[str] = None


class TextChunk(BaseModel):
    id: str
    text: str
    source: str
    page: Optional[int] = None
    embedding: Optional[List[float]] = None
    score: Optional[float] = None


class GraphRelationship(BaseModel):
    id: str
    type: str
    from_id: str
    to_id: str
    properties: Dict[str, Any] = Field(default_factory=dict)
    confidence: float = 0.7
    observed_at: datetime = Field(default_factory=datetime.utcnow)
    valid_from: Optional[datetime] = None
    valid_to: Optional[datetime] = None
    source: Optional[str] = None


class GraphPath(BaseModel):
    nodes: List[GraphEntity]
    relationships: List[GraphRelationship]
    score: float = 0.0


class RetrievalMode(str):
    pass


class RetrievalRequest(BaseModel):
    query: str
    mode: Literal["vector", "graph", "hybrid"] = "hybrid"
    top_k: int = 6
    platform: Literal["custom_platform", "enterprise_platform"] = "custom_platform"


class RetrievalResult(BaseModel):
    query: str
    mode: Literal["vector", "graph", "hybrid"]
    vector_chunks: List[TextChunk] = Field(default_factory=list)
    entities: List[GraphEntity] = Field(default_factory=list)
    paths: List[GraphPath] = Field(default_factory=list)
    fused_context: str = ""
    trace: Dict[str, Any] = Field(default_factory=dict)


class IngestTextRequest(BaseModel):
    text: str
    source: str
    platform: Literal["custom_platform", "enterprise_platform"] = "custom_platform"
    auto_apply: bool = False


class IngestProposal(BaseModel):
    proposal_id: str
    entities: List[GraphEntity]
    relationships: List[GraphRelationship]
    chunks: List[TextChunk] = Field(default_factory=list)
    confidence: float
    created_at: datetime
    source: str
    status: Literal["pending", "approved", "rejected"] = "pending"


class ApproveProposalRequest(BaseModel):
    apply: bool = True


class RejectProposalRequest(BaseModel):
    reason: Optional[str] = None
