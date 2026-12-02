"""
Redis Cache Utility for Mistio Backend
Provides caching for AI responses, embeddings, and general data
"""

import fnmatch
import hashlib
import json
import logging
import os
import time
from functools import wraps
from typing import Any, Optional

import redis
from redis.exceptions import RedisError

logger = logging.getLogger(__name__)

# Redis connection
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")


class InMemoryTTLCache:
    def __init__(self, max_items: int = 20000):
        self._store: dict[str, tuple[Any, float]] = {}
        self._max_items = max_items
        self._hits = 0
        self._misses = 0

    def _now(self) -> float:
        return time.time()

    def _prune_expired(self) -> None:
        now = self._now()
        expired = [k for k, (_, exp) in self._store.items() if exp and exp <= now]
        for k in expired:
            self._store.pop(k, None)

    def _evict_if_needed(self) -> None:
        if len(self._store) <= self._max_items:
            return
        items = sorted(self._store.items(), key=lambda kv: kv[1][1] or float("inf"))
        to_remove = max(0, len(items) - self._max_items)
        for i in range(to_remove):
            self._store.pop(items[i][0], None)

    def get(self, key: str) -> Optional[Any]:
        self._prune_expired()
        item = self._store.get(key)
        if not item:
            self._misses += 1
            return None
        value, exp = item
        if exp and exp <= self._now():
            self._store.pop(key, None)
            self._misses += 1
            return None
        self._hits += 1
        return value

    def set(self, key: str, value: Any, ttl: int = 3600) -> bool:
        exp = self._now() + int(ttl) if ttl and int(ttl) > 0 else 0.0
        self._store[key] = (value, exp)
        self._evict_if_needed()
        return True

    def delete(self, key: str) -> bool:
        self._store.pop(key, None)
        return True

    def delete_pattern(self, pattern: str) -> int:
        self._prune_expired()
        keys = [k for k in list(self._store.keys()) if fnmatch.fnmatch(k, pattern)]
        for k in keys:
            self._store.pop(k, None)
        return len(keys)

    def exists(self, key: str) -> bool:
        return self.get(key) is not None

    def incr(self, key: str, ttl: int = 3600) -> int:
        self._prune_expired()
        current = self.get(key)
        try:
            n = int(current or 0)
        except Exception:
            n = 0
        n += 1
        self.set(key, n, ttl)
        return n

    def get_stats(self) -> dict:
        self._prune_expired()
        return {
            "connected": True,
            "backend": "memory",
            "hits": self._hits,
            "misses": self._misses,
            "keys": len(self._store),
        }


class RedisCache:
    """Redis cache wrapper with connection pooling and error handling"""

    def __init__(self):
        self._client: Optional[redis.Redis] = None
        self._connected = False
        self._fallback = InMemoryTTLCache(
            max_items=int(os.getenv("CACHE_FALLBACK_MAX_ITEMS") or "20000")
        )
        self._connect()

    def _connect(self):
        """Initialize Redis connection"""
        try:
            self._client = redis.from_url(
                REDIS_URL,
                decode_responses=True,
                socket_connect_timeout=5,
                socket_timeout=5,
                retry_on_timeout=True,
            )
            # Test connection
            self._client.ping()
            self._connected = True
            logger.info(f"✅ Redis connected: {REDIS_URL}")
        except RedisError as e:
            logger.warning(f"⚠️ Redis connection failed: {e}. Caching disabled.")
            self._connected = False

    @property
    def is_connected(self) -> bool:
        """Check if Redis is connected"""
        if not self._connected or not self._client:
            return False
        try:
            self._client.ping()
            return True
        except RedisError:
            self._connected = False
            return False

    def get(self, key: str) -> Optional[Any]:
        """Get value from cache"""
        if not self.is_connected:
            return self._fallback.get(key)
        try:
            value = self._client.get(key)
            if value:
                return json.loads(value)
            return None
        except (RedisError, json.JSONDecodeError) as e:
            logger.debug(f"Cache get error for {key}: {e}")
            return self._fallback.get(key)

    def set(self, key: str, value: Any, ttl: int = 3600) -> bool:
        """Set value in cache with TTL (default 1 hour)"""
        if not self.is_connected:
            return self._fallback.set(key, value, ttl)
        try:
            serialized = json.dumps(value)
            self._client.setex(key, ttl, serialized)
            return True
        except (RedisError, TypeError) as e:
            logger.debug(f"Cache set error for {key}: {e}")
            return self._fallback.set(key, value, ttl)

    def delete(self, key: str) -> bool:
        """Delete key from cache"""
        if not self.is_connected:
            return self._fallback.delete(key)
        try:
            self._client.delete(key)
            return True
        except RedisError as e:
            logger.debug(f"Cache delete error for {key}: {e}")
            return self._fallback.delete(key)

    def delete_pattern(self, pattern: str) -> int:
        """Delete all keys matching pattern"""
        if not self.is_connected:
            return self._fallback.delete_pattern(pattern)
        try:
            keys = self._client.keys(pattern)
            if keys:
                return self._client.delete(*keys)
            return 0
        except RedisError as e:
            logger.debug(f"Cache delete pattern error for {pattern}: {e}")
            return self._fallback.delete_pattern(pattern)

    def exists(self, key: str) -> bool:
        """Check if key exists"""
        if not self.is_connected:
            return self._fallback.exists(key)
        try:
            return bool(self._client.exists(key))
        except RedisError:
            return self._fallback.exists(key)

    def incr(self, key: str, ttl: int = 3600) -> int:
        """Increment counter (for rate limiting)"""
        if not self.is_connected:
            return self._fallback.incr(key, ttl)
        try:
            pipe = self._client.pipeline()
            pipe.incr(key)
            pipe.expire(key, ttl)
            results = pipe.execute()
            return results[0]
        except RedisError:
            return self._fallback.incr(key, ttl)

    def get_stats(self) -> dict:
        """Get cache statistics"""
        if not self.is_connected:
            return self._fallback.get_stats()
        try:
            info = self._client.info("stats")
            memory = self._client.info("memory")
            return {
                "connected": True,
                "backend": "redis",
                "hits": info.get("keyspace_hits", 0),
                "misses": info.get("keyspace_misses", 0),
                "used_memory": memory.get("used_memory_human", "0B"),
                "keys": self._client.dbsize(),
            }
        except RedisError:
            return self._fallback.get_stats()


cache = RedisCache()


# =============================================================================
# Cache Key Generators
# =============================================================================


def _principal_prefix(user: dict) -> str:
    tenant_id = (user or {}).get("tenant_id") or "no_tenant"
    user_id = (user or {}).get("user_id") or "anonymous"
    return f"tenant:{tenant_id}:user:{user_id}"


def _tenant_prefix(user: dict) -> str:
    tenant_id = (user or {}).get("tenant_id") or "no_tenant"
    return f"tenant:{tenant_id}"


def generate_principal_cache_key(
    user: dict, resource: str, payload: Any | None = None
) -> str:
    prefix = _principal_prefix(user)
    if payload is None:
        return f"{prefix}:{resource}"
    try:
        raw = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    except Exception:
        raw = str(payload)
    h = hashlib.sha256(raw.encode()).hexdigest()[:24]
    return f"{prefix}:{resource}:{h}"


def invalidate_principal_cache(user: dict, resource_prefix: str) -> int:
    return cache.delete_pattern(f"{_principal_prefix(user)}:{resource_prefix}:*")


def invalidate_tenant_cache(user: dict, resource_prefix: str) -> int:
    return cache.delete_pattern(f"{_tenant_prefix(user)}:user:*:{resource_prefix}:*")


def generate_chat_cache_key(
    message: str, context: str = "", model: str = "claude"
) -> str:
    """Generate cache key for chat responses"""
    content = f"{model}:{message}:{context}"
    hash_val = hashlib.sha256(content.encode()).hexdigest()[:16]
    return f"chat:{hash_val}"


def generate_embedding_cache_key(text: str, model: str = "default") -> str:
    """Generate cache key for embeddings"""
    hash_val = hashlib.sha256(text.encode()).hexdigest()[:16]
    return f"embed:{model}:{hash_val}"


def generate_user_cache_key(user_email: str, resource: str) -> str:
    """Generate cache key for user-specific data"""
    return f"user:{user_email}:{resource}"


def generate_project_cache_key(project_id: int, resource: str) -> str:
    """Generate cache key for project-specific data"""
    return f"project:{project_id}:{resource}"


# =============================================================================
# Cache Decorators
# =============================================================================


def cached(ttl: int = 3600, key_prefix: str = ""):
    """Decorator to cache function results"""

    def decorator(func):
        @wraps(func)
        async def async_wrapper(*args, **kwargs):
            # Generate cache key from function name and arguments
            key_parts = [key_prefix or func.__name__]
            key_parts.extend(str(arg) for arg in args)
            key_parts.extend(f"{k}={v}" for k, v in sorted(kwargs.items()))
            cache_key = hashlib.sha256(":".join(key_parts).encode()).hexdigest()[:24]
            cache_key = f"fn:{key_prefix or func.__name__}:{cache_key}"

            # Try to get from cache
            cached_result = cache.get(cache_key)
            if cached_result is not None:
                logger.debug(f"Cache HIT: {cache_key}")
                return cached_result

            # Execute function and cache result
            result = await func(*args, **kwargs)
            if result is not None:
                cache.set(cache_key, result, ttl)
                logger.debug(f"Cache SET: {cache_key}")

            return result

        @wraps(func)
        def sync_wrapper(*args, **kwargs):
            key_parts = [key_prefix or func.__name__]
            key_parts.extend(str(arg) for arg in args)
            key_parts.extend(f"{k}={v}" for k, v in sorted(kwargs.items()))
            cache_key = hashlib.sha256(":".join(key_parts).encode()).hexdigest()[:24]
            cache_key = f"fn:{key_prefix or func.__name__}:{cache_key}"

            cached_result = cache.get(cache_key)
            if cached_result is not None:
                logger.debug(f"Cache HIT: {cache_key}")
                return cached_result

            result = func(*args, **kwargs)
            if result is not None:
                cache.set(cache_key, result, ttl)
                logger.debug(f"Cache SET: {cache_key}")

            return result

        import asyncio

        if asyncio.iscoroutinefunction(func):
            return async_wrapper
        return sync_wrapper

    return decorator


# =============================================================================
# AI-Specific Caching Functions
# =============================================================================


def cache_ai_response(
    message: str, response: str, context: str = "", ttl: int = 86400
) -> bool:
    """Cache AI response (default 24 hours)"""
    key = generate_chat_cache_key(message, context)
    return cache.set(key, {"response": response, "cached": True}, ttl)


def get_cached_ai_response(message: str, context: str = "") -> Optional[str]:
    """Get cached AI response"""
    key = generate_chat_cache_key(message, context)
    result = cache.get(key)
    if result:
        return result.get("response")
    return None


def cache_embedding(
    text: str, embedding: list, model: str = "default", ttl: int = 604800
) -> bool:
    """Cache embedding vector (default 7 days)"""
    key = generate_embedding_cache_key(text, model)
    return cache.set(key, embedding, ttl)


def get_cached_embedding(text: str, model: str = "default") -> Optional[list]:
    """Get cached embedding"""
    key = generate_embedding_cache_key(text, model)
    return cache.get(key)


# =============================================================================
# Session & Rate Limiting
# =============================================================================

CEO_EMAIL = "so.zarria@gmail.com"
DAILY_MESSAGE_LIMIT = 10


def check_rate_limit(
    user_email: str, action: str = "chat", limit: int = 60, window: int = 60
) -> tuple[bool, int]:
    """
    Check rate limit for user action
    Returns (allowed, remaining_requests)
    """
    key = f"ratelimit:{action}:{user_email}"
    current = cache.incr(key, window)
    remaining = max(0, limit - current)
    return current <= limit, remaining


def check_daily_message_limit(user_email: str) -> tuple[bool, int]:
    """
    Check daily message limit for Diana chat.
    CEO (so.zarria@gmail.com) has infinite messages.
    All other users have 10 messages per day.
    Returns (allowed, remaining_messages)
    """
    if not user_email:
        return False, 0

    email_normalized = user_email.strip().lower()

    if email_normalized == CEO_EMAIL.lower():
        return True, -1

    key = f"diana:daily_limit:{email_normalized}"
    current = cache.get(key) or 0

    if current >= DAILY_MESSAGE_LIMIT:
        return False, 0

    return True, DAILY_MESSAGE_LIMIT - current


def increment_daily_message_count(user_email: str) -> int:
    """
    Increment daily message count for user.
    Returns new count.
    """
    if not user_email:
        return 0

    email_normalized = user_email.strip().lower()

    if email_normalized == CEO_EMAIL.lower():
        return 0

    key = f"diana:daily_limit:{email_normalized}"
    seconds_until_midnight = 86400 - (int(time.time()) % 86400)
    new_count = cache.incr(key, ttl=seconds_until_midnight)
    return new_count


def cache_user_session(user_email: str, session_data: dict, ttl: int = 86400) -> bool:
    """Cache user session data (default 24 hours)"""
    key = generate_user_cache_key(user_email, "session")
    return cache.set(key, session_data, ttl)


def get_user_session(user_email: str) -> Optional[dict]:
    """Get cached user session"""
    key = generate_user_cache_key(user_email, "session")
    return cache.get(key)


def invalidate_user_cache(user_email: str) -> int:
    """Invalidate all cache for a user"""
    return cache.delete_pattern(f"user:{user_email}:*")


def invalidate_project_cache(project_id: int) -> int:
    """Invalidate all cache for a project"""
    return cache.delete_pattern(f"project:{project_id}:*")


# =============================================================================
# Diana Public User Caching
# =============================================================================


def cache_diana_conversation(
    user_email: str, conversation_id: int, messages: list, ttl: int = 3600
) -> bool:
    """Cache Diana public conversation messages (default 1 hour)"""
    key = f"diana:public:{user_email}:conv:{conversation_id}"
    return cache.set(key, {"messages": messages, "updated_at": time.time()}, ttl)


def get_cached_diana_conversation(
    user_email: str, conversation_id: int
) -> Optional[list]:
    """Get cached Diana public conversation messages"""
    key = f"diana:public:{user_email}:conv:{conversation_id}"
    result = cache.get(key)
    if result:
        return result.get("messages")
    return None


def cache_diana_conversations_list(
    user_email: str, conversations: list, ttl: int = 300
) -> bool:
    """Cache Diana public conversations list (default 5 minutes)"""
    key = f"diana:public:{user_email}:conversations"
    return cache.set(key, conversations, ttl)


def get_cached_diana_conversations_list(user_email: str) -> Optional[list]:
    """Get cached Diana public conversations list"""
    key = f"diana:public:{user_email}:conversations"
    return cache.get(key)


def invalidate_diana_conversations_cache(user_email: str) -> int:
    """Invalidate all Diana conversations cache for a user"""
    return cache.delete_pattern(f"diana:public:{user_email}:*")


def cache_diana_architecture(
    user_email: str, session_id: str, architecture: dict, ttl: int = 3600
) -> bool:
    """Cache Diana architecture state per session (default 1 hour)"""
    key = f"diana:arch:{user_email}:{session_id}"
    return cache.set(key, architecture, ttl)


def get_cached_diana_architecture(user_email: str, session_id: str) -> Optional[dict]:
    """Get cached Diana architecture state"""
    key = f"diana:arch:{user_email}:{session_id}"
    return cache.get(key)


def cache_diana_agent_state(
    user_email: str, session_id: str, state: dict, ttl: int = 1800
) -> bool:
    """Cache Diana agent state per session (default 30 minutes)"""
    key = f"diana:agent:{user_email}:{session_id}"
    return cache.set(key, state, ttl)


def get_cached_diana_agent_state(user_email: str, session_id: str) -> Optional[dict]:
    """Get cached Diana agent state"""
    key = f"diana:agent:{user_email}:{session_id}"
    return cache.get(key)
