import asyncio
import hashlib
import json
import os
import re
from datetime import datetime
from typing import Any, Dict, List, Optional

from anthropic import Anthropic

from cache import cache
from config.models import model_work
from graphrag.embeddings_jina import get_jina_client_from_env

try:
    from embedding_config import ANONYMIZATION_PATTERNS
except Exception:
    ANONYMIZATION_PATTERNS = []


DIANA_CHAT_MODEL = model_work()


def normalize_user_email(user_email: Optional[str]) -> Optional[str]:
    if not user_email:
        return None
    email = str(user_email).strip().lower()
    if not email or email == "anonymous@example.com":
        return None
    return email


def _safe_cache_get(key: str) -> Optional[Any]:
    try:
        return cache.get(key)
    except Exception:
        return None


def _safe_cache_set(key: str, value: Any, ttl: int) -> None:
    try:
        cache.set(key, value, ttl)
    except Exception:
        return


def diana_session_cache_key(user_email: str, session_id: str) -> str:
    return f"diana:session:{user_email}:{session_id}"


def load_session_state(user_email: str, session_id: str) -> Dict[str, Any]:
    key = diana_session_cache_key(user_email, session_id)
    data = _safe_cache_get(key)
    if isinstance(data, dict):
        return data
    return {
        "conversation": [],
        "current_context": {},
        "updated_at": datetime.now().isoformat(),
    }


def save_session_state(user_email: str, session_id: str, state: Dict[str, Any]) -> None:
    key = diana_session_cache_key(user_email, session_id)
    to_save = dict(state or {})
    to_save["updated_at"] = datetime.now().isoformat()
    _safe_cache_set(key, to_save, ttl=60 * 60 * 24 * 7)


def append_session_message(state: Dict[str, Any], role: str, content: str) -> None:
    if role not in {"user", "assistant"}:
        return
    text = str(content or "").strip()
    if not text:
        return
    conv = state.get("conversation")
    if not isinstance(conv, list):
        conv = []
        state["conversation"] = conv
    conv.append({"role": role, "content": text, "ts": datetime.now().isoformat()})


def _hash_payload(payload: Any) -> str:
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def diana_chat_cache_key(
    user_email: Optional[str],
    message: str,
    current_context: Optional[Dict],
    conversation_history: Optional[List[Dict[str, str]]],
    model: Optional[str] = None,
) -> str:
    h = _hash_payload(
        {
            "user_email": user_email or "",
            "message": message or "",
            "model": (model or os.getenv("DIANA_CHAT_MODEL") or "").strip(),
            "current_context": current_context or {},
            "history": conversation_history or [],
        }
    )[:24]
    return f"diana:chat:{h}"


def redact_sensitive(text: str) -> str:
    out = str(text or "")
    for pattern, repl in ANONYMIZATION_PATTERNS:
        try:
            out = re.sub(pattern, repl, out)
        except Exception:
            continue
    return out


class DianaMemoryStore:
    """Per-user durable memory backed by a Qdrant collection (Neo4j removed).

    Memories are filtered by ``user_email`` at query time.
    """

    def __init__(self, client, collection: str, dimensions: int):
        from graphrag.qdrant_store import ensure_collection

        self._client = client
        self._collection = collection
        self._dimensions = int(dimensions)
        ensure_collection(self._client, self._collection, self._dimensions)

    def upsert(
        self,
        *,
        user_email: str,
        content: str,
        category: str,
        tags: List[str],
        embedding: List[float],
        source: str,
        session_id: Optional[str],
    ) -> None:
        from graphrag.qdrant_store import upsert_points

        now = datetime.now().isoformat()
        mem_id = hashlib.sha256(
            f"{user_email}:{category}:{content}".encode("utf-8")
        ).hexdigest()[:24]
        upsert_points(
            self._client,
            self._collection,
            [
                {
                    "id": mem_id,
                    "vector": embedding,
                    "payload": {
                        "id": mem_id,
                        "user_email": user_email,
                        "content": content,
                        "category": category,
                        "tags": tags,
                        "source": source,
                        "session_id": session_id,
                        "updated_at": now,
                    },
                }
            ],
        )

    def search(
        self, *, user_email: str, embedding: List[float], top_k: int
    ) -> List[Dict[str, Any]]:
        from graphrag.qdrant_store import search_points

        query_filter = None
        try:
            from qdrant_client.models import FieldCondition, Filter, MatchValue

            query_filter = Filter(
                must=[
                    FieldCondition(key="user_email", match=MatchValue(value=user_email))
                ]
            )
        except Exception:
            query_filter = None

        out: List[Dict[str, Any]] = []
        for p in search_points(
            self._client, self._collection, embedding, top_k, query_filter=query_filter
        ):
            payload = getattr(p, "payload", None) or {}
            out.append(
                {
                    "id": payload.get("id"),
                    "content": payload.get("content"),
                    "category": payload.get("category"),
                    "tags": payload.get("tags") or [],
                    "score": float(getattr(p, "score", 0.0) or 0.0),
                }
            )
        return out


_memory_store: Optional[DianaMemoryStore] = None


def get_memory_store() -> Optional[DianaMemoryStore]:
    global _memory_store
    if _memory_store is not None:
        return _memory_store

    jina = get_jina_client_from_env()
    if jina is None:
        _memory_store = None
        return None

    from graphrag.qdrant_store import get_qdrant_client_from_env

    client = get_qdrant_client_from_env()
    if client is None:
        _memory_store = None
        return None

    try:
        dims = int(getattr(jina, "dimensions", 2048))
        collection = (os.getenv("QDRANT_MEMORY_COLLECTION") or "diana_memory").strip()
        _memory_store = DianaMemoryStore(
            client=client, collection=collection, dimensions=dims
        )
        return _memory_store
    except Exception:
        _memory_store = None
        return None


def format_memories(memories: List[Dict[str, Any]], max_chars: int = 1800) -> str:
    if not memories:
        return ""
    lines = ["## User Memory (agentic)"]
    for m in memories:
        content = str(m.get("content") or "").strip()
        if not content:
            continue
        cat = str(m.get("category") or "technical")
        lines.append(f"- [{cat}] {content}")
    out = "\n".join(lines).strip()
    return out[:max_chars]


async def retrieve_memory_context(
    user_email: str, query: str, *, top_k: int = 6
) -> str:
    store = get_memory_store()
    jina = get_jina_client_from_env()
    if store is None or jina is None:
        return ""

    cache_key = f"diana:mem:{user_email}:{hashlib.sha256(str(query).encode('utf-8')).hexdigest()[:16]}"
    cached = _safe_cache_get(cache_key)
    if isinstance(cached, list):
        return format_memories(cached)

    try:
        embedding = await asyncio.to_thread(jina.embed_query, query)
        memories = store.search(user_email=user_email, embedding=embedding, top_k=top_k)
        _safe_cache_set(cache_key, memories, ttl=60 * 30)
        return format_memories(memories)
    except Exception:
        return ""


async def auto_extract_and_store_memories(
    *,
    anthropic_client: Anthropic,
    user_email: str,
    session_id: Optional[str],
    conversation: List[Dict[str, Any]],
    final_context: Dict[str, Any],
    include_business: bool,
) -> None:
    user_email_norm = normalize_user_email(user_email)
    if not user_email_norm:
        return

    store = get_memory_store()
    jina = get_jina_client_from_env()
    if store is None or jina is None:
        return

    convo_text = "\n".join(
        [
            f"{(m.get('role') or '').upper()}: {redact_sensitive(m.get('content') or '')}"
            for m in (conversation or [])
            if str(m.get("content") or "").strip()
        ]
    )
    ctx_text = redact_sensitive(json.dumps(final_context or {}, ensure_ascii=False))

    extraction_prompt = f"""You are extracting durable user memory for an AI cloud architect assistant.

Rules:
- Return ONLY valid JSON.
- Never include secrets, credentials, tokens, project IDs, or any sensitive identifiers.
- Extract durable preferences/constraints that will likely matter in future architectures.
- Prefer short, actionable statements.
- Include both technical constraints and business context if include_business_context is true.

Return format:
{{
  \"memories\": [
    {{\"category\": \"technical\"|\"business\", \"content\": \"...\", \"tags\": [\"...\"]}}
  ]
}}

include_business_context={str(include_business).lower()}

Conversation:
{convo_text}

Final gathered context (structured):
{ctx_text}
"""

    try:
        resp = anthropic_client.messages.create(
            model=DIANA_CHAT_MODEL,
            max_tokens=900,
            messages=[{"role": "user", "content": extraction_prompt}],
        )
        text = resp.content[0].text if resp and resp.content else ""
        match = re.search(r"\{[\s\S]*\}", text)
        if not match:
            return

        parsed = json.loads(match.group())
        memories = parsed.get("memories") or []
        if not isinstance(memories, list):
            return
    except Exception:
        return

    for m in memories[:12]:
        if not isinstance(m, dict):
            continue
        category = str(m.get("category") or "technical").strip().lower()
        if category not in {"technical", "business"}:
            category = "technical"
        if category == "business" and not include_business:
            continue

        content = redact_sensitive(str(m.get("content") or "").strip())
        if not content:
            continue

        tags = m.get("tags") or []
        if not isinstance(tags, list):
            tags = []
        tags = [str(t).strip().lower() for t in tags if str(t).strip()][:8]

        try:
            emb = await asyncio.to_thread(jina.embed_query, content)
            store.upsert(
                user_email=user_email_norm,
                content=content,
                category=category,
                tags=tags,
                embedding=emb,
                source="auto_extract",
                session_id=session_id,
            )
        except Exception:
            continue
