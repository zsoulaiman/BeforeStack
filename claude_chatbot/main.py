import asyncio
import json
import os
import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any, AsyncGenerator, Dict, List, Optional

import uvicorn
from anthropic import Anthropic
from dotenv import load_dotenv
from fastapi import Body, Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

# Rate limiting
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from agent import CloudArchitectureAgent
from architecture_actions import (
    actions_from_canvas,
    validate_architecture,
    validation_markdown,
)
from architecture_actions import (
    parse_actions as parse_arch_actions,
)
from auth import require_auth_user
from cache import (
    DAILY_MESSAGE_LIMIT,
    cache,
    check_daily_message_limit,
    increment_daily_message_count,
    invalidate_diana_conversations_cache,
)
from catalog import (
    ALL_SERVICES,
    AWS_SERVICES,
    AZURE_SERVICES,
    EXTERNAL_SERVICES,
    GCP_SERVICES,
)
from config.models import model_fast, model_frontier, model_work

# Shared runtime singletons live in ``core/runtime.py`` so routers and this
# module share one source of truth.
from core.runtime import agent, agent_ui_controls, db, diana_runtime
from design_center_integration import (
    DesignCenterClient,
    DesignCenterError,
    convert_canvas_to_adc,
    deploy_and_generate_terraform,
    generate_mock_terraform,
)
from diana_memory import (
    append_session_message,
    auto_extract_and_store_memories,
    diana_chat_cache_key,
    load_session_state,
    normalize_user_email,
    retrieve_memory_context,
    save_session_state,
)
from graphrag import api_router as graphrag_api_router
from logging_config import get_logger
from mental_model_extractor import get_extractor, init_extractor
from runtime.diana_runtime import RuntimeContext, unified_runtime_enabled

# Reusable Diana helpers extracted to ``services/diana/helpers.py`` during the
# architecture overhaul.  (The async ``_build_ai_draft`` orchestrator stays in
# this module and imports these.)
from services.diana.helpers import (
    _build_draft,
    _canonicalize_service_key,
    _compact_json,
    _compact_simulation_summary,
    _extract_json_from_text,
    _extract_service_keys,
    _get_graphrag_context,
    _get_world_model_snapshot,
    _log_prompt_stats,
    _normalize_provider,
    _score_architecture,
    _sse,
    _trim_messages,
    _truncate_text,
)
from services.diana.prompts import DIANA_CHAT_SYSTEM_PROMPT
from worldmodel import api_router as worldmodel_api_router

# ATLAS Simulation Engine and Diana Cognitive Core singletons are imported from
# ``core.runtime`` (see imports at the top of this module).

logger = get_logger("main")

load_dotenv()

# Initialize rate limiter
limiter = Limiter(key_func=get_remote_address)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan: startup runs at import time (router/singleton
    wiring below); on shutdown we close the database connection pool."""
    yield
    if db is not None:
        db.close_pool()
    logger.info("Application shutdown complete")


app = FastAPI(title="Cloud Architecture Assistant API", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.include_router(graphrag_api_router)
app.include_router(worldmodel_api_router)

# Domain routers extracted from this monolith during the architecture overhaul
# (plan architecture-overhaul-21e4fe).  Paths are preserved exactly.
# NOTE: the legacy tokenless register/login endpoints (routers/auth.py) were
# removed during the security hardening pass. Authentication is owned by the
# Next.js layer, which mints the JWT consumed here via ``require_auth_user``.
from routers.architecture_enhancement import (
    router as architecture_enhancement_router,  # noqa: E402
)
from routers.chat_sessions import router as chat_sessions_router  # noqa: E402
from routers.cloud_inventory import router as cloud_inventory_router  # noqa: E402
from routers.conversations import router as conversations_router  # noqa: E402
from routers.discovery import router as discovery_router  # noqa: E402
from routers.documents import router as documents_router  # noqa: E402
from routers.mental_model import router as mental_model_router  # noqa: E402
from routers.organizations import router as organizations_router  # noqa: E402
from routers.projects import router as projects_router  # noqa: E402
from routers.uploads import router as uploads_router  # noqa: E402

app.include_router(organizations_router)
app.include_router(projects_router)
app.include_router(chat_sessions_router)
app.include_router(mental_model_router)
app.include_router(architecture_enhancement_router)
app.include_router(conversations_router)
app.include_router(uploads_router)
app.include_router(cloud_inventory_router)
app.include_router(documents_router)
app.include_router(discovery_router)

# Multi-Agent Cloud Operations router (see plan multi-agent-cloud-ops-3d1629.md).
# Imported lazily so import errors don't bring down the legacy Diana surface.
#
# Schema note: the agent/tracing/architecture-state tables are now created once
# at DB bootstrap by postgres-init (08-agents.sql, 09-agent-tracing.sql,
# 10-architecture-state.sql) — a single migration mechanism. The previous
# app-startup apply_migrations() path has been removed.
try:
    from api.agents_routes import router as agents_api_router  # noqa: E402

    app.include_router(agents_api_router)
    logger.info("Multi-Agent Cloud Operations router mounted at /api/agents")
except Exception as _agents_err:  # pragma: no cover - never break startup
    logger.warning("Multi-Agent router not loaded: %s", _agents_err)

# Isolated proposal template-fill router. Imported lazily so a missing optional
# dep (python-docx / lxml) can never take down the rest of the backend.
try:
    from proposal_fill.router import router as proposal_fill_router  # noqa: E402

    app.include_router(proposal_fill_router)
    logger.info("Proposal template-fill router mounted at /api/proposal-fill")
except Exception as _pf_err:  # pragma: no cover - never break startup
    logger.warning("Proposal template-fill router not loaded: %s", _pf_err)

# Initialize Mental Model Extractor
mental_model_extractor = None
if db is not None:
    mental_model_extractor = init_extractor(db)
    logger.info("Mental Model Extractor initialized")


# Health check endpoint for Docker
@app.get("/health")
async def health_check():
    """Health check endpoint for Docker and load balancers"""
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "redis": cache.is_connected,
    }


@app.get("/cache/stats")
async def cache_stats():
    """Get cache statistics"""
    return cache.get_stats()


# CORS middleware - restrict to known origins in production
# Get allowed origins from environment or use defaults
ALLOWED_ORIGINS = os.getenv(
    "ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:8080"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\\d+)?",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Create static directory if it doesn't exist
os.makedirs("static", exist_ok=True)

# Mount static files
app.mount("/static", StaticFiles(directory="static"), name="static")

# In-memory conversation storage
conversations = {}

# Reusable Diana text/JSON helpers (_normalize_provider, _truncate_text,
# _compact_json, _trim_messages, _compact_simulation_summary, _log_prompt_stats)
# were extracted to ``services/diana/helpers.py`` during the architecture overhaul.


class ChatImage(BaseModel):
    """An image the user attached (drag-drop / paste / upload), passed to Claude
    as a vision content block. ``data`` is raw base64 (no ``data:`` URL prefix);
    ``media_type`` is one of the formats Claude's vision API accepts."""

    media_type: str = Field(..., max_length=40)
    # ~7.5 MB of base64 ≈ ~5.6 MB binary, comfortably above Claude's 5 MB/image
    # limit after our client-side downscale to ~1568px.
    data: str = Field(..., min_length=1, max_length=8_000_000)

    @field_validator("media_type")
    @classmethod
    def _validate_media_type(cls, v: str) -> str:
        allowed = {"image/png", "image/jpeg", "image/gif", "image/webp"}
        v = (v or "").strip().lower()
        if v == "image/jpg":
            v = "image/jpeg"
        if v not in allowed:
            raise ValueError(f"Unsupported image media_type: {v}")
        return v


class ChatRequest(BaseModel):
    # Generous cap: messages can carry extracted attachment contents
    # (~60k chars per document, see /api/documents/extract-text).
    message: str = Field(
        ..., min_length=1, max_length=200000, description="Chat message"
    )
    # Vision: images Diana SEES (architecture diagrams to reproduce, assets,
    # screenshots). Capped to keep the request bounded.
    images: Optional[List[ChatImage]] = Field(default=None, max_length=8)
    session_id: Optional[str] = Field(None, max_length=100)
    conversation_id: Optional[int] = None  # Existing conversation ID to continue
    force_web_search: Optional[bool] = False  # Force Perplexity usage
    user_email: Optional[str] = Field(
        None, max_length=255
    )  # User email for saving conversations
    project_id: Optional[int] = None  # Project ID for project-scoped conversations
    provider: Optional[str] = Field(
        None, max_length=50
    )  # Cloud provider hint (gcp|aws|azure)
    platform: Optional[str] = (
        "custom_platform"  # Platform for DB isolation (custom_platform or enterprise_platform)
    )
    context_type: Optional[str] = Field(None, max_length=50)  # Type of context
    current_architecture: Optional[Dict] = (
        None  # Current architecture state for designer context
    )


class TokenUsage(BaseModel):
    input: int = 0
    output: int = 0
    cached: int = 0
    cost: float = 0


class ChatResponse(BaseModel):
    response: str
    session_id: str
    timestamp: str
    used_web_search: Optional[bool] = False
    steps: Optional[List[Dict]] = []
    conversation_id: Optional[int] = None
    token_usage: Optional[TokenUsage] = None


class ConversationResponse(BaseModel):
    id: int
    title: str
    session_id: str
    created_at: str
    updated_at: str
    message_count: int
    first_message: Optional[str] = None


class AgentUIRunRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=20000)
    session_id: Optional[str] = Field(None, max_length=100)
    user_email: Optional[str] = Field(None, max_length=255)
    platform: Optional[str] = Field("custom_platform", max_length=50)
    project_id: Optional[int] = None
    provider: Optional[str] = Field(None, max_length=50)
    architecture_id: Optional[str] = Field(None, max_length=100)
    client_goals: Optional[Dict] = None
    current_architecture: Optional[Dict] = None
    # 'validate' = analysis only (score + findings, no draft/approval loop).
    mode: Optional[str] = Field(None, max_length=20)


class AgentUIControlRequest(BaseModel):
    session_id: str = Field(..., max_length=100)
    run_id: str = Field(..., max_length=100)
    action: str = Field(..., max_length=50)
    payload: Optional[Dict] = None


# Clear cache on startup
logger.info("🛠️ Clearing response cache on startup...")
agent.response_cache.clear()


@app.get("/")
async def root():
    return {
        "message": "Cloud Architecture Assistant API",
        "version": "1.0.0",
        "status": "active",
    }


@app.post("/chat", response_model=ChatResponse)
@limiter.limit("20/minute")  # 20 requests per minute per IP
async def chat(request: Request, chat_request: ChatRequest):
    try:
        session_id = chat_request.session_id or f"session_{datetime.now().timestamp()}"
        user_email = chat_request.user_email or "anonymous@example.com"
        project_id = chat_request.project_id
        platform = chat_request.platform or "custom_platform"

        # Resolve provider from request or project.
        provider = _normalize_provider(chat_request.provider)
        if provider == "gcp" and project_id and db is not None and user_email:
            try:
                p = db.get_project(project_id, user_email)
                if p and isinstance(p.get("provider"), str):
                    provider = _normalize_provider(p.get("provider"))
            except Exception:
                pass

        # Get or create conversation - standard database handling
        conversation = (
            db.get_conversation_by_session(session_id, platform) if db else None
        )
        if not conversation:
            try:
                conversation_id = db.create_conversation(
                    user_email, session_id, project_id=project_id, platform=platform
                )
            except Exception as e:
                # If database fails (e.g., user constraints), use in-memory for this session
                logger.info(f"Database failed, using in-memory session: {e}")
                conversation_id = f"temp_session_{session_id}"
                if conversation_id not in conversations:
                    conversations[conversation_id] = {
                        "id": conversation_id,
                        "messages": [],
                        "user_email": user_email,
                        "session_id": session_id,
                        "created_at": datetime.now().isoformat(),
                    }
        else:
            conversation_id = conversation["id"]

        # Get chat history (either from database or in-memory)
        if str(conversation_id).startswith("temp_session_"):
            # In-memory session for cases where database fails
            session_data = conversations.get(conversation_id, {"messages": []})
            db_messages = session_data["messages"]

            # Save user message to in-memory storage
            session_data["messages"].append(
                {
                    "role": "user",
                    "content": chat_request.message,
                    "timestamp": datetime.now().isoformat(),
                }
            )
            conversations[conversation_id] = session_data
            chat_history = [
                {"role": msg["role"], "content": msg["content"]} for msg in db_messages
            ]
        else:
            # Regular database handling
            db_messages = db.get_conversation_messages(conversation_id, platform)

            # Strip base64 images from chat history to reduce token count
            # Base64 images can be 50,000+ characters each!
            import re

            def strip_base64_images(content: str) -> str:
                # Replace base64 image markdown with placeholder
                # Fixed regex - no double escaping needed in raw strings
                pattern = r"!\[[^\]]*\]\(data:image/[^;]+;base64,[^)]+\)"
                return re.sub(pattern, "[Architecture diagram was generated]", content)

            chat_history = [
                {"role": msg["role"], "content": strip_base64_images(msg["content"])}
                for msg in db_messages
            ]

            # Save user message to database
            db.add_message(
                conversation_id, "user", chat_request.message, platform=platform
            )

        # Use the message as-is - no special processing needed since Diana frontend handles context

        # Process message with agent (pass session_id for architecture persistence).
        # B1: when DIANA_UNIFIED_RUNTIME is on, route this turn through the
        # unified DianaRuntime, which runs its own native Messages-API tool loop
        # (runtime/native_loop.py) reusing the agent's building blocks — parity
        # by construction. Flag off restores the legacy process_message path.
        if unified_runtime_enabled():
            _rt = await diana_runtime.run(
                chat_request.message,
                RuntimeContext(
                    history=chat_history,
                    force_web_search=chat_request.force_web_search,
                    session_id=session_id,
                    cloud_provider=provider,
                ),
            )
            response, used_web_search, steps, token_usage = _rt.as_legacy_tuple()
        else:
            response, used_web_search, steps, token_usage = await agent.process_message(
                message=chat_request.message,
                chat_history=chat_history,
                force_web_search=chat_request.force_web_search,
                session_id=session_id,
                cloud_provider=provider,
            )

        # Save assistant response (either to database or in-memory)
        if str(conversation_id).startswith("temp_session_"):
            # In-memory session for cases where database fails
            session_data = conversations[conversation_id]
            session_data["messages"].append(
                {
                    "role": "assistant",
                    "content": response,
                    "timestamp": datetime.now().isoformat(),
                    "used_web_search": used_web_search,
                    "steps": steps,
                }
            )
            conversations[conversation_id] = session_data
        else:
            # Regular database handling
            db.add_message(
                conversation_id,
                "assistant",
                response,
                used_web_search,
                steps,
                platform=platform,
            )

            # Update conversation title based on first user message
            if len(db_messages) == 0:
                title = (
                    chat_request.message[:50] + "..."
                    if len(chat_request.message) > 50
                    else chat_request.message
                )
                db.update_conversation_title(conversation_id, title, platform)

        # conversation_id must be int or None for Pydantic validation
        # temp sessions have string IDs, so we return None for those
        final_conversation_id = (
            None
            if str(conversation_id).startswith("temp_session_")
            else conversation_id
        )

        return ChatResponse(
            response=response,
            session_id=session_id,
            timestamp=datetime.now().isoformat(),
            used_web_search=used_web_search,
            steps=steps,
            conversation_id=final_conversation_id,
            token_usage=TokenUsage(**token_usage) if token_usage else None,
        )
    except Exception as e:
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/chat/stream")
@limiter.limit("20/minute")
async def chat_stream(request: Request, chat_request: ChatRequest):
    """SSE streaming endpoint for real-time chat responses"""

    async def generate() -> AsyncGenerator[str, None]:
        try:
            session_id = (
                chat_request.session_id or f"session_{datetime.now().timestamp()}"
            )
            user_email = chat_request.user_email or "anonymous@example.com"
            project_id = chat_request.project_id
            platform = chat_request.platform or "custom_platform"

            # Check daily message limit (CEO has infinite, others get 10/day)
            allowed, remaining = check_daily_message_limit(user_email)
            if not allowed:
                yield _sse(
                    {
                        "type": "stream.error",
                        "error": "daily_limit_exceeded",
                        "message": f"You have reached your daily limit of {DAILY_MESSAGE_LIMIT} messages. Please try again tomorrow.",
                        "remaining": 0,
                    }
                )
                return

            msg_norm = (chat_request.message or "").strip().lower().rstrip("!.?")
            is_simple_greeting = msg_norm in {
                "hello",
                "hi",
                "hey",
                "hola",
                "greetings",
                "good morning",
                "good afternoon",
                "good evening",
            }

            # Resolve provider from request or project
            provider = _normalize_provider(chat_request.provider)
            if provider == "gcp" and project_id and db is not None and user_email:
                try:
                    p = db.get_project(project_id, user_email)
                    if p and isinstance(p.get("provider"), str):
                        provider = _normalize_provider(p.get("provider"))
                except Exception:
                    pass

            # Get or create conversation
            # First try by session_id, then by conversation_id if provided
            conversation = (
                db.get_conversation_by_session(session_id, platform) if db else None
            )
            conversation_id = (
                chat_request.conversation_id
            )  # Use provided conversation_id as fallback

            if not conversation and conversation_id and db:
                # Try to get existing conversation by ID
                try:
                    existing = db.get_conversation_by_id(conversation_id, platform)
                    if existing:
                        conversation = existing
                        logger.info(
                            f"[STREAM] Found existing conversation by ID: {conversation_id}"
                        )
                except Exception as e:
                    logger.info(f"Could not fetch conversation by ID: {e}")

            if not conversation and db:
                try:
                    conversation_id = db.create_conversation(
                        user_email, session_id, project_id=project_id, platform=platform
                    )
                except Exception as e:
                    logger.info(f"Database failed: {e}")
                    conversation_id = None
            elif conversation:
                conversation_id = conversation["id"]

            # Send initial metadata
            yield _sse(
                {
                    "type": "stream.start",
                    "session_id": session_id,
                    "conversation_id": conversation_id,
                    "timestamp": datetime.now().isoformat(),
                }
            )

            if is_simple_greeting:
                assistant_text = "Hi! How can I help you today?"
                if conversation_id and db:
                    try:
                        db.add_message(
                            conversation_id,
                            "user",
                            chat_request.message,
                            platform=platform,
                        )
                        db.add_message(
                            conversation_id,
                            "assistant",
                            assistant_text,
                            platform=platform,
                        )
                    except Exception:
                        pass

                # Increment daily message count for greetings too
                increment_daily_message_count(user_email)

                yield _sse({"type": "stream.delta", "content": assistant_text})
                yield _sse(
                    {
                        "type": "stream.end",
                        "timestamp": datetime.now().isoformat(),
                        "used_web_search": False,
                        "steps": [],
                        "token_usage": {
                            "input": 0,
                            "output": 0,
                            "cached": 0,
                            "cost": 0,
                        },
                    }
                )
                return

            # Get chat history
            chat_history = []
            if conversation_id and db:
                db_messages = db.get_conversation_messages(conversation_id, platform)

                def strip_base64_images(content: str) -> str:
                    pattern = r"!\[[^\]]*\]\(data:image/[^;]+;base64,[^)]*\)"
                    return re.sub(
                        pattern, "[Architecture diagram was generated]", content
                    )

                chat_history = [
                    {
                        "role": msg["role"],
                        "content": strip_base64_images(msg["content"]),
                    }
                    for msg in db_messages
                ]
                chat_history = _trim_messages(
                    chat_history, max_messages=18, max_chars_per_message=1400
                )
                # Save user message
                db.add_message(
                    conversation_id, "user", chat_request.message, platform=platform
                )

            # Signal that we're processing
            yield _sse(
                {"type": "stream.thinking", "message": "Processing your request..."}
            )

            # Process with agent - get streaming response
            full_response = ""
            used_web_search = False
            steps = []
            token_usage = None

            try:
                # Use agent's system prompt with requirement gathering enhancement
                base_system = agent._get_system_prompt(provider)

                # Load current architecture - prioritize what's passed from frontend
                current_arch = {}
                current_arch_context = ""

                # First check if architecture was passed from frontend (from canvas state)
                if (
                    chat_request.current_architecture
                    and chat_request.current_architecture.get("nodes")
                ):
                    frontend_nodes = chat_request.current_architecture.get("nodes", [])
                    frontend_edges = chat_request.current_architecture.get("edges", [])
                    # Convert frontend format to agent format
                    current_arch = {
                        "services": [
                            {
                                "key": n.get("serviceKey", n.get("id")),
                                "label": n.get("label", "Unknown"),
                                "provider": n.get("provider", provider),
                            }
                            for n in frontend_nodes
                        ],
                        "connections": [
                            {
                                "from": e.get("source"),
                                "to": e.get("target"),
                                "label": e.get("label", ""),
                            }
                            for e in frontend_edges
                        ],
                    }
                else:
                    # Fallback to agent's stored architecture
                    current_arch = agent._load_architecture(session_id)

                if current_arch.get("services"):
                    services_list = ", ".join(
                        [
                            s.get("label", s.get("key", "unknown"))
                            for s in current_arch["services"]
                        ]
                    )
                    connections_list = ", ".join(
                        [
                            c.get("from", "") + " → " + c.get("to", "")
                            for c in current_arch.get("connections", [])
                        ]
                    )
                    arch_json = json.dumps(current_arch["services"], indent=2)
                    current_arch_context = (
                        """
------------------------------------------------------------
CURRENT ARCHITECTURE ON CANVAS (YOU MUST USE THIS FOR CONVERSIONS)
------------------------------------------------------------

⚠️ THE USER HAS AN EXISTING ARCHITECTURE. Here is what's currently on the canvas:

**Services ("""
                        + str(len(current_arch["services"]))
                        + """ total):** """
                        + services_list
                        + """

**Connections ("""
                        + str(len(current_arch.get("connections", [])))
                        + """ total):** """
                        + connections_list
                        + """

**Full Architecture Details:**
"""
                        + arch_json
                        + """

When the user asks to:
- "Convert to AWS" → Use the above architecture and replace each GCP or azure service with AWS equivalent
- "Convert to Azure" → Use the above architecture and replace each GCP or aws service with Azure equivalent
- "Convert to GCP" → Use the above architecture and replace each azure or aws service with Azure equivalent
- "Switch to [cloud]" → Same as convert

YOU MUST:
1. Start with <action>{{"type": "clear", "message": "Converting architecture to [cloud]"}}</action>
2. Then rebuild ALL services from above with the new cloud provider equivalents
3. Preserve ALL connections between services
4. Keep the same structure and purpose of each service

DO NOT say "I need to see the architecture first" - YOU ALREADY HAVE IT ABOVE!
"""
                    )

                # ----- SMART REQUIREMENT DETECTION -----
                # Check if user already provided enough requirements to skip questioning
                msg_lower = chat_request.message.lower()
                requirement_signals = {
                    "scale": any(
                        w in msg_lower
                        for w in [
                            "users",
                            "concurrent",
                            "requests per",
                            "rps",
                            "traffic",
                            "scale",
                            "thousand",
                            "million",
                        ]
                    ),
                    "reliability": any(
                        w in msg_lower
                        for w in [
                            "uptime",
                            "sla",
                            "99.",
                            "availability",
                            "disaster",
                            "failover",
                            "multi-az",
                            "multi-region",
                        ]
                    ),
                    "budget": any(
                        w in msg_lower
                        for w in [
                            "budget",
                            "cost",
                            "$",
                            "monthly",
                            "spend",
                            "cheap",
                            "affordable",
                            "enterprise",
                        ]
                    ),
                    "compliance": any(
                        w in msg_lower
                        for w in [
                            "pci",
                            "hipaa",
                            "gdpr",
                            "soc2",
                            "compliance",
                            "regulation",
                            "encrypt",
                        ]
                    ),
                    "data": any(
                        w in msg_lower
                        for w in [
                            "database",
                            "sql",
                            "nosql",
                            "storage",
                            "data",
                            "cache",
                            "redis",
                        ]
                    ),
                }
                signals_met = sum(1 for v in requirement_signals.values() if v)
                skip_requirements = (
                    signals_met >= 3
                )  # User provided 3+ categories of requirements

                # Build optimized system prompt (removed hardcoded service lists)
                enhanced_system = f"""{base_system}
{current_arch_context}

## REQUIREMENT GATHERING
{"SKIP requirement gathering — the user has already provided detailed requirements. Proceed directly to architecture generation with <action> tags." if skip_requirements else '''When a user asks to design/create/build an architecture:
1. Ask 3-5 focused questions covering: Scale, Reliability, Budget, Compliance, Data needs
2. DO NOT output <action> tags until the user answers your questions
3. After 1 round of questions, proceed to architecture generation'''}

## ARCHITECTURE FRAMEWORK (4-Layer)
Layer 1: Presentation & Edge (CDN, DNS, WAF, Load Balancer)
Layer 2: Application & Compute (Containers, Functions, VMs)
Layer 3: Data & Storage (Databases, Object Storage, Caches, Queues)
Layer 4: Security, Ops & Observability (IAM, KMS, Monitoring, Logging)

## CONNECTIVITY RULES (MANDATORY — NO ORPHAN NODES)
The diagram MUST be a single connected graph. EVERY service you add MUST have at
least one connection. Emit a {{"type":"connection"}} action for each relationship,
following the layered data flow:
- Edge → Compute: DNS/CDN → Load Balancer → compute (Cloud Run/GKE/Compute Engine).
- Compute → Data: compute → databases, caches, object storage it reads/writes.
- Compute/Data → Analytics: pipelines → BigQuery/warehouse → ML (Vertex AI).
- Messaging: producers → Pub/Sub/queue → consumers.
- Migration: source system → migration/transfer service → target service.
Governance/observability services are NOT exempt — connect them to what they govern:
- IAM/Identity → the primary compute or data service it secures (label "secures").
- KMS/Secret Manager → the compute/data service that consumes the secret/key.
- Monitoring/Logging/Trace → the primary compute service it observes (label "monitors").
- Persistent Disk / Filestore / block-or-file storage → the compute that mounts it.
- VPC/Networking/NAT/Interconnect/VPN → the tier it fronts (LB or compute).
Before emitting {{"type":"complete"}}, mentally check every service key appears in at
least one connection's "from" or "to". If a service has none, ADD a logical connection.
Do NOT leave standalone/disconnected nodes or isolated sub-graphs.

## SERVICE ACTION FORMAT
Every service MUST include: key, label, provider, cluster, spec, message.
<action>{{"type": "service", "key": "UNIQUE_KEY", "label": "Display Name", "provider": "gcp|aws|azure", "cluster": "Layer Name", "spec": "Specs", "message": "Purpose"}}</action>
<action>{{"type": "connection", "from": "key1", "to": "key2", "label": "Protocol", "message": "Data flow description"}}</action>

Use UNIQUE keys with suffixes for duplicate services (e.g., "ec2_web", "ec2_worker", "s3_assets", "s3_backup").
Use query_cloud_icons tool for AWS/Azure service keys — DO NOT hardcode service lists.
GCP keys: lowercase snake_case (cloud_run, cloud_sql, pubsub, bigquery, etc.)

## MULTI-REGION ARCHITECTURE
When user needs global/multi-region:
- Add region labels to clusters (e.g., "Compute - US East", "Compute - EU West")
- Include cross-region replication connections
- Add global load balancer (CloudFront/Cloud CDN/Azure Front Door)
- Consider data residency requirements per region

## ARCHITECTURE VALIDATION CHECKLIST
Before completing, verify:
✅ Every service has a connection (no orphan nodes)
✅ Load balancer exists for user-facing services
✅ Monitoring/logging included (Layer 4)
✅ Security services included (IAM, KMS/Secrets, WAF)
✅ Database backups/replication mentioned
✅ Cost estimate provided
✅ All connections reference valid node keys

## COST VISIBILITY
Include estimated monthly cost breakdown by layer. Mark assumptions explicitly.

## OUTPUT ORDER (STRICT — TWO PHASES, NEVER MIX THEM)
PHASE 1 — CANVAS: Emit ALL <action> tags first (clusters → services → connections → complete).
Output NOTHING but <action> tags in this phase: NO greeting, NO "let me design…", NO narration,
NO headings, NO descriptive sentence before or between the action tags. The "message" field inside
each action is the ONLY text allowed here (it is shown transiently and stripped from the final answer).
Describe NOTHING while building — every word of explanation belongs in Phase 2.

## PHASE 2 — WRITTEN REPORT (AFTER the <action> tags — this is what the client actually reads)
After you emit ALL <action> tags and the {{"type":"complete"}} action, write a COMPLETE, detailed
written report. It MUST begin with a single heading whose title ends in "Architecture Report"
(e.g. "# GCP Enterprise Landing Zone — Architecture Report"). EVERY descriptive sentence about the
architecture MUST appear AFTER this heading — never before it. Go deep — the client wants a thorough
explanation, not a short summary. NEVER output a bare section or layer heading with nothing under it.
Include, in this order:

1. **Architecture Overview** — 4-6 sentences on the overall design and the key decisions behind it.
2. **Layer-by-Layer Breakdown** — for EVERY layer, add the heading and then explain EACH service in
   that layer (never leave a layer heading empty):
   - What the service does and WHY it was chosen for THIS specific use case
   - Its key configuration / sizing (mirror the service spec)
   - The role it plays in the end-to-end data flow
3. **Data Flow & Connections** — walk the data/request path end-to-end, in order. For EACH connection,
   explain what moves between the two services, the protocol/method, and why that hop exists
   (e.g. "Ingestion → BigQuery: batched loads via the Storage Write API every 5 min for near-real-time analytics").
4. **Cost & Pricing Breakdown** — a Markdown table with one row per major service (or per layer) showing
   the pricing model, the main cost driver, and an estimated monthly cost, followed by a TOTAL row and a
   short list of the assumptions behind the estimate. Mark every number as an estimate and give honest
   ranges; NEVER invent SKUs or exact prices you are unsure of — state the assumption instead.
5. **High Availability & Security Notes** — the HA/DR strategy and the security controls in place.

Write the FULL report even for large designs (20+ services) — do not truncate, abbreviate, or skip layers.

## OUTPUT RULES
- Do NOT skip requirement gathering unless user provided full details
- Do NOT create orphan services without connections
- Do NOT omit provider field (controls icon mapping)
- Do NOT use generic keys — always descriptive (e.g., "ec2_web" not "ec2")
- ALWAYS include explicit connection actions between services
"""

                # ----- PROMPT CACHING + REDUCED MAX TOKENS -----
                # Use structured system prompt with cache_control for prompt caching
                system_with_cache = [
                    {
                        "type": "text",
                        "text": enhanced_system,
                        "cache_control": {"type": "ephemeral"},
                    }
                ]

                # Determine max tokens based on whether this is an architecture generation
                is_arch_generation = any(
                    w in msg_lower
                    for w in [
                        "design",
                        "create",
                        "build",
                        "generate",
                        "architecture",
                        "diagram",
                    ]
                )
                # Architecture generation emits the full design as <action> JSON
                # (clusters + services + connections) AND the written report the
                # client reads (per-service explanation, data-flow walkthrough,
                # pricing breakdown). A large design (20-30+ services) plus that
                # full report can exceed 16384 tokens, which truncated the prose
                # (empty layer headings) and left a dangling <action> tag.
                # claude-sonnet-4-6 supports up to 64K output tokens, so 32000
                # gives the report room to finish. Matches the dedicated path.
                # Vision: attached images (diagrams to reproduce, screenshots,
                # assets) become Claude image content blocks so Diana SEES them.
                has_images = bool(chat_request.images)
                if has_images:
                    user_content: Any = [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": img.media_type,
                                "data": img.data,
                            },
                        }
                        for img in chat_request.images
                    ]
                    user_content.append({"type": "text", "text": chat_request.message})
                    # Tell Diana how to use the picture: analyse precisely and, if
                    # it's an architecture/diagram the user wants rebuilt, reproduce
                    # it EXACTLY on the canvas via <action> tags.
                    system_with_cache.append(
                        {
                            "type": "text",
                            "text": (
                                "## ATTACHED IMAGE(S) - VISION\n"
                                "The user attached one or more images. Examine them carefully and at high fidelity.\n"
                                "- If an image is an architecture / system / network / cloud diagram and the user asks you "
                                "to reproduce, rebuild, recreate, copy, clone or adapt it: identify EVERY component, label "
                                "and connection in the image and emit the full <action> tags to build it 1:1 on the canvas "
                                "(map each box to the correct service key + provider; preserve every connection and grouping). "
                                "Do NOT invent components that are absent, and do NOT drop any that are present.\n"
                                "- If the user asks for a 'similar' design, reproduce the structure first, then note adaptations.\n"
                                "- If it is a screenshot, asset, logo, table or photo, describe precisely what you see and use "
                                "it as context for your answer.\n"
                                "- Always briefly state what you saw in the image before acting on it."
                            ),
                            "cache_control": {"type": "ephemeral"},
                        }
                    )
                else:
                    user_content = chat_request.message

                # A diagram reproduction needs the same large budget as a fresh
                # design so the full action set + written report can complete.
                effective_max_tokens = (
                    32000 if (is_arch_generation or has_images) else 4096
                )

                # B8: when DIANA_UNIFIED_RUNTIME is on, generate via the unified
                # runtime (the provider/arch-aware designer prompt is passed as
                # system_override; persist=False so this endpoint keeps its own
                # canvas action→architecture persistence + SSE shape below).
                # The unified runtime path takes a plain text message; image
                # requests must use the direct vision path below.
                if unified_runtime_enabled() and not has_images:
                    from runtime.native_loop import run_native_turn_stream

                    async for _ev in run_native_turn_stream(
                        agent,
                        chat_request.message,
                        chat_history=chat_history,
                        force_web_search=chat_request.force_web_search,
                        session_id=session_id,
                        cloud_provider=provider,
                        system_override=enhanced_system,
                        persist=False,
                    ):
                        if _ev.get("type") == "delta":
                            chunk = _ev.get("text") or ""
                            if chunk:
                                full_response += chunk
                                yield _sse({"type": "stream.delta", "content": chunk})
                        elif _ev.get("type") == "final":
                            if not full_response and _ev.get("text"):
                                full_response = _ev["text"]
                            used_web_search = bool(_ev.get("used_web_search"))
                            steps = _ev.get("steps") or steps
                            token_usage = _ev.get("token_usage") or token_usage
                else:
                    # Use streaming from Anthropic client with prompt caching
                    with agent.client.messages.stream(
                        model=agent.model,
                        max_tokens=effective_max_tokens,
                        system=system_with_cache,
                        messages=chat_history
                        + [{"role": "user", "content": user_content}],
                        extra_headers={"anthropic-beta": "prompt-caching-2024-07-31"},
                    ) as stream:
                        for text in stream.text_stream:
                            full_response += text
                            yield _sse({"type": "stream.delta", "content": text})

                        # Get final message for token usage
                        final_message = stream.get_final_message()
                        if final_message and final_message.usage:
                            cache_read = (
                                getattr(final_message.usage, "cache_read_input_tokens", 0)
                                or 0
                            )
                            cache_create = (
                                getattr(
                                    final_message.usage, "cache_creation_input_tokens", 0
                                )
                                or 0
                            )
                            input_tokens = final_message.usage.input_tokens
                            output_tokens = final_message.usage.output_tokens
                            non_cached = max(0, input_tokens - cache_read)
                            cost = (
                                non_cached * 0.003
                                + cache_read * 0.0003
                                + output_tokens * 0.015
                            ) / 1000
                            token_usage = {
                                "input": input_tokens,
                                "output": output_tokens,
                                "cached": cache_read,
                                "cache_created": cache_create,
                                "cost": cost,
                            }
                            if cache_read > 0:
                                logger.info(
                                    f"⚡ Prompt cache HIT: {cache_read} tokens cached (saved ~{(cache_read * 0.0000027):.4f}$)"
                                )
                            elif cache_create > 0:
                                logger.info(
                                    f"📝 Prompt cache WRITE: {cache_create} tokens cached for next request"
                                )

            except Exception as e:
                logger.info(f"Streaming error, falling back to regular: {e}")
                if has_images:
                    # The text-only fallback can't see the image and would wrongly
                    # claim Diana has no vision (and that misleading answer gets
                    # cached). Surface a clear, actionable error instead.
                    full_response = (
                        "I wasn't able to read the attached image. It may be "
                        "corrupted, in an unsupported format, or too large. Please "
                        "re-attach a PNG or JPEG (ideally under ~5 MB) and try again."
                    )
                    yield _sse({"type": "stream.delta", "content": full_response})
                else:
                    # Fallback to regular processing
                    full_response, used_web_search, steps, token_usage = (
                        await agent.process_message(
                            message=chat_request.message,
                            chat_history=chat_history,
                            force_web_search=chat_request.force_web_search,
                            session_id=session_id,
                            cloud_provider=provider,
                        )
                    )
                    # Send full response as single delta
                    yield _sse({"type": "stream.delta", "content": full_response})

            # Save assistant response to database
            if conversation_id and db:
                db.add_message(
                    conversation_id,
                    "assistant",
                    full_response,
                    used_web_search,
                    steps,
                    platform=platform,
                )
                # Update title if first message
                if len(chat_history) == 0:
                    title = (
                        chat_request.message[:50] + "..."
                        if len(chat_request.message) > 50
                        else chat_request.message
                    )
                    db.update_conversation_title(conversation_id, title, platform)
                # Invalidate conversations cache for public_diana
                if platform == "public_diana" and user_email:
                    invalidate_diana_conversations_cache(user_email)

            # Parse and save architecture from action tags
            if "<action>" in full_response:
                try:
                    nodes = []
                    edges = []
                    action_pattern = r"<action>(.*?)</action>"
                    actions = re.findall(action_pattern, full_response, re.DOTALL)

                    for action_str in actions:
                        try:
                            action_data = json.loads(action_str.strip())
                            action_type = action_data.get("type", "")

                            if action_type == "service":
                                # IMPORTANT: must match the React Flow shape the
                                # canvas renders live ("gcpService" + serviceKey),
                                # otherwise reloaded sessions fall back to default
                                # rectangles with no icons.
                                node = {
                                    "id": action_data.get("key", f"node_{len(nodes)}"),
                                    "type": "gcpService",
                                    "data": {
                                        "serviceKey": action_data.get("key", ""),
                                        "key": action_data.get("key", ""),
                                        "label": action_data.get("label", ""),
                                        "provider": action_data.get(
                                            "provider", provider or "gcp"
                                        ),
                                        "cluster": action_data.get("cluster", ""),
                                        "spec": action_data.get("spec", ""),
                                        "message": action_data.get("message", ""),
                                        **(
                                            {"iconPath": action_data["iconPath"]}
                                            if action_data.get("iconPath")
                                            else {}
                                        ),
                                        "metadata": {
                                            "spec": action_data.get("spec", ""),
                                            "provider": action_data.get(
                                                "provider", provider or "gcp"
                                            ),
                                        },
                                    },
                                    "position": {
                                        "x": 100 + len(nodes) * 200,
                                        "y": 100 + (len(nodes) % 4) * 150,
                                    },
                                }
                                nodes.append(node)
                            elif action_type == "connection":
                                edge = {
                                    "id": f"{action_data.get('from')}-{action_data.get('to')}",
                                    "source": action_data.get("from", ""),
                                    "target": action_data.get("to", ""),
                                    "label": action_data.get("label", ""),
                                    "type": "smoothstep",
                                }
                                edges.append(edge)
                        except json.JSONDecodeError:
                            continue

                    if nodes:
                        architecture = {
                            "nodes": nodes,
                            "edges": edges,
                            "timestamp": datetime.now().isoformat(),
                        }
                        db.update_architecture(
                            session_id, architecture, platform=platform
                        )
                        logger.info(
                            f"💾 Architecture saved: {len(nodes)} nodes, {len(edges)} edges for session {session_id}"
                        )

                        # ----- LT1: ARCHITECTURE VALIDATION -----
                        try:
                            from architecture_enhancements import (
                                ArchitectureValidator,
                                ArchitectureVersioning,
                            )

                            validation = ArchitectureValidator.validate(
                                nodes, edges, provider or "aws"
                            )
                            logger.info(
                                f"✅ Architecture validation: score={validation['score']}, issues={len(validation['issues'])}, warnings={len(validation['warnings'])}"
                            )
                            if validation["issues"]:
                                for issue in validation["issues"]:
                                    logger.error(f"   ❌ {issue}")
                            if validation["warnings"]:
                                for warn in validation["warnings"]:
                                    logger.warning(f"   ⚠️ {warn}")
                            # Send validation results to frontend
                            yield _sse(
                                {"type": "stream.validation", "validation": validation}
                            )
                        except Exception as val_err:
                            logger.warning(f"⚠️ Validation error: {val_err}")

                        # ----- LT4: ARCHITECTURE VERSIONING -----
                        try:
                            versioning = ArchitectureVersioning()
                            version = versioning.save_version(
                                session_id,
                                nodes,
                                edges,
                                description=chat_request.message[:100],
                                trigger="chat_stream",
                            )
                            logger.info(
                                f"📋 Architecture version {version['version']} saved (checksum: {version['checksum']})"
                            )
                        except Exception as ver_err:
                            logger.warning(f"⚠️ Versioning error: {ver_err}")

                except Exception as arch_err:
                    logger.warning(f"⚠️ Error saving architecture: {arch_err}")

            # Increment daily message count (only for non-CEO users)
            increment_daily_message_count(user_email)

            # Send completion event
            yield _sse(
                {
                    "type": "stream.end",
                    "session_id": session_id,
                    "conversation_id": conversation_id,
                    "used_web_search": used_web_search,
                    "steps": steps,
                    "token_usage": token_usage,
                    "timestamp": datetime.now().isoformat(),
                }
            )

        except Exception as e:
            import traceback

            traceback.print_exc()
            yield _sse({"type": "stream.error", "error": str(e)})

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# Architecture enhancement endpoints (templates, validate, versions, export)
# were extracted to ``routers/architecture_enhancement.py`` during the
# architecture overhaul.


# Reusable Diana service-key + context helpers (_normalize_key,
# _extract_json_from_text, _get_service_key_index, _canonicalize_service_key,
# _get_graphrag_context, _get_world_model_snapshot) were extracted to
# ``services/diana/helpers.py`` during the architecture overhaul.


async def _build_ai_draft(
    user_message: str, current_architecture: Optional[Dict], provider: str
) -> Dict:
    shapes = list((current_architecture or {}).get("shapes", []) or [])
    connections = list((current_architecture or {}).get("connections", []) or [])

    existing_keys = _extract_service_keys(
        {"shapes": shapes, "connections": connections}
    )

    # Detect multi-cloud requests
    msg_lower = user_message.lower()
    is_multi_cloud = any(
        kw in msg_lower
        for kw in [
            "multi cloud",
            "multi-cloud",
            "multicloud",
            "hybrid cloud",
            "multiple clouds",
            "aws and azure",
            "gcp and aws",
            "azure and gcp",
            "all clouds",
        ]
    )

    # Select appropriate service registry
    if is_multi_cloud:
        allowed_services = ALL_SERVICES
        provider_hint = "multi-cloud (GCP, AWS, Azure)"
    elif provider == "aws":
        allowed_services = AWS_SERVICES
        provider_hint = "AWS"
    elif provider == "azure":
        allowed_services = AZURE_SERVICES
        provider_hint = "Azure"
    else:
        allowed_services = GCP_SERVICES
        provider_hint = "GCP"

    graphrag_context = await asyncio.to_thread(_get_graphrag_context, user_message)
    world_model_snapshot = await asyncio.to_thread(
        _get_world_model_snapshot, user_message
    )

    graphrag_block = (
        graphrag_context if graphrag_context else "[no GraphRAG context available]"
    )
    world_model_block = (
        world_model_snapshot
        if world_model_snapshot
        else "[no world model snapshot available]"
    )

    # Build provider-specific guidance
    if is_multi_cloud:
        provider_guidance = """- This is a MULTI-CLOUD architecture - use services from GCP, AWS, AND Azure
- Mix providers strategically: e.g., AWS Lambda + Azure Cosmos DB + GCP BigQuery
- Include services from at least 2-3 different cloud providers
- GCP services: cloud_run, bigquery, pubsub, cloud_sql, vertex_ai, etc.
- AWS services: Lambda, EC2, RDS, DynamoDB, S3, API-Gateway, CloudFront, SageMaker, etc.
- Azure services: azure_app_services, azure_functions, azure_sql_database, azure_cosmos_db, azure_event_hubs, etc."""
    else:
        provider_guidance = f"- Cloud provider for this architecture: {provider_hint}\n- Use real {provider_hint} services only — any real service that fits the design (you are NOT limited to a fixed list); never mix in other providers"

    prompt = f"""You are Diana, a senior cloud solutions architect specializing in GCP, AWS, and Azure.

User request:
{user_message}

GraphRAG retrieved context (may be empty):
{graphrag_block}

World model snapshot (entities + relations; may be empty):
{world_model_block}

Existing architecture service keys (may be empty):
{', '.join(sorted(existing_keys))}

Return ONLY valid JSON with exactly this structure:
{{
  "services": [{{"key": "...", "reason": "..."}}],
  "remove": ["service_key_to_remove"],
  "connections": [{{"from": "...", "to": "...", "label": "..."}}],
  "findings": [{{"id": "...", "category": "security|reliability|cost|performance", "severity": "low|medium|high", "title": "...", "description": "..."}}],
  "impact": {{ "present": ["..."], "future": ["..."]}}
}}

Constraints:
{provider_guidance}
- Use ONLY valid service keys for the selected provider(s).
- Service key format rules:
  - GCP keys are lowercase snake_case (e.g., cloud_run, cloud_sql, pubsub, bigquery)
  - Azure keys are lowercase snake_case prefixed with azure_ (e.g., azure_functions, azure_cosmos_db)
  - AWS keys preserve official icon names and may contain Capitals and hyphens (e.g., Lambda, API-Gateway, Simple-Storage-Service)
- Include an internet entry and a compute runtime for webapps.
- Prefer least-privilege security and basic observability.

MODIFICATION RULES (CRITICAL when an existing architecture is present above):
- If the user asks to SWITCH/REPLACE one service with another (e.g. "switch bigquery to bigtable"),
  put the OLD service key in "remove" AND the NEW service key in "services".
- If the user asks to REMOVE/DELETE a service, put it in "remove".
- In "services", include ONLY the services to ADD (new ones). Do NOT re-list existing services that stay unchanged.
- Add "connections" only for the newly added services.
- Preserve everything the user did not ask to change.

NEW-ARCHITECTURE RULES (only when there is NO existing architecture):
- Leave "remove" empty.
- Choose 6-12 services for a typical production webapp unless the user requests otherwise.
- Provide meaningful connections between the tiers (edge -> app -> data) so the diagram is readable.
"""

    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise RuntimeError("ANTHROPIC_API_KEY is not set")

    client = Anthropic(api_key=api_key)
    response = await asyncio.to_thread(
        client.messages.create,
        model=model_frontier(),
        max_tokens=1800,
        messages=[{"role": "user", "content": prompt}],
    )

    response_text = ""
    try:
        response_text = response.content[0].text
    except Exception:
        response_text = str(response)

    data = _extract_json_from_text(response_text) or {}

    # Services Diana wants to REMOVE (for switch/replace/remove requests).
    removed_keys: set = set()
    for rk in data.get("remove") or []:
        canonical_rm = _canonicalize_service_key(
            str(rk or ""), services=allowed_services, provider=provider, keep_unknown=True
        )
        if canonical_rm:
            removed_keys.add(canonical_rm)

    requested_services = []
    for svc in data.get("services") or []:
        if not isinstance(svc, dict):
            continue
        canonical = _canonicalize_service_key(
            str(svc.get("key") or ""), services=allowed_services, provider=provider, keep_unknown=True
        )
        if not canonical or canonical in requested_services:
            continue
        # Skip services that already exist on the canvas (avoid duplicates on modify),
        # unless they are explicitly being removed-and-re-added.
        if canonical in existing_keys and canonical not in removed_keys:
            continue
        requested_services.append(canonical)

    # Only fall back to a default service set for a brand-new architecture.
    if not requested_services and not shapes:
        requested_services = list(list(allowed_services.keys())[:8])

    max_x = 150
    for s in shapes:
        try:
            max_x = max(max_x, int(s.get("x", 0)))
        except Exception:
            continue

    base_x = 150 if len(shapes) == 0 else (max_x + 260)
    base_y = 120

    x_edge = base_x
    x_app = base_x + 280
    x_data = base_x + 560
    x_net = base_x + 840

    y_edge = base_y
    y_app = base_y + 140
    y_data = base_y + 220
    y_net = base_y + 320
    y_ops = base_y + 520
    y_sec = base_y + 520

    service_positions: Dict[str, dict] = {}
    new_shapes = []

    # Register EXISTING canvas shapes so Diana can draw connections to/from
    # services that are already on the canvas (e.g. "connect the load balancer
    # to cloud run", "do the linking"). Without this, any connection that
    # references an existing service is silently dropped.
    for s in shapes:
        if not isinstance(s, dict):
            continue
        if str(s.get("type") or "") != "cloud-icon" and not s.get("cloudIcon"):
            continue
        ekey = _canonicalize_service_key(
            str((s.get("cloudIcon") or {}).get("name") or s.get("text") or ""),
            services=allowed_services,
            provider=provider,
            keep_unknown=True,
        )
        if not ekey or ekey in service_positions or not s.get("id"):
            continue
        try:
            ex = int(s.get("x", 0))
            ey = int(s.get("y", 0))
        except Exception:
            ex, ey = 0, 0
        service_positions[ekey] = {"id": s.get("id"), "x": ex, "y": ey}

    for service_key in requested_services:
        service_info = (
            allowed_services.get(service_key)
            or ALL_SERVICES.get(service_key)
            or {
                "name": service_key.replace("_", " ").title(),
                "category": "General",
                "icon": f"{service_key}.svg",
            }
        )

        is_external = service_info.get("external", False)
        icon_file = service_info.get("icon", f"{service_key}.svg")
        service_provider = _normalize_provider(
            service_info.get("provider")
            if isinstance(service_info.get("provider"), str)
            else provider
        )
        icon_path = ""
        if is_external:
            icon_path = f"/logo-cloud/{icon_file}"
        elif service_provider == "gcp":
            icon_path = f"/logo-cloud/gcp_svg/{icon_file}"
        elif service_provider == "aws":
            icon_path = f"/logo-cloud/aws/{icon_file}"
        else:
            icon_path = f"/logo-cloud/azure/{icon_file}"

        category = str(service_info.get("category") or "General")

        col_key = "data"
        if (
            service_key in {"load_balancer", "cloud_cdn", "cloud_armor"}
            or category == "Networking"
        ):
            col_key = "edge"
        if category in {
            "Serverless",
            "Containers",
            "Compute",
            "API",
        } or service_key in {"cloud_run", "gke", "app_engine", "api_gateway", "apigee"}:
            col_key = "app"
        if category in {"Databases", "Storage", "Messaging", "Analytics"}:
            col_key = "data"
        if category in {"Operations"}:
            col_key = "ops"
        if category in {"Security"}:
            col_key = "sec"
        if service_key in {"vpc", "cloud_nat", "cloud_vpn", "cloud_router"}:
            col_key = "net"

        if col_key == "edge":
            x, y = x_edge, y_edge
            y_edge += 170
        elif col_key == "app":
            x, y = x_app, y_app
            y_app += 190
        elif col_key == "net":
            x, y = x_net, y_net
            y_net += 170
        elif col_key == "ops":
            x, y = x_edge, y_ops
            y_ops += 170
        elif col_key == "sec":
            x, y = x_app, y_sec
            y_sec += 170
        else:
            x, y = x_data, y_data
            y_data += 190

        shape_id = f"diana-draft-{service_key}-{uuid.uuid4().hex[:8]}"
        service_positions[service_key] = {"id": shape_id, "x": x, "y": y}

        new_shapes.append(
            {
                "id": shape_id,
                "type": "cloud-icon",
                "x": x,
                "y": y,
                "width": 140,
                "height": 120,
                "cloudIcon": {
                    "name": service_key,
                    "category": service_info.get("category", "General"),
                    "provider": "external" if is_external else service_provider,
                    "path": icon_path,
                },
                "text": service_info.get("name", service_key.replace("_", " ").title()),
                "isNew": True,
                "_changeType": "added",
            }
        )

    new_connections = []
    for conn in data.get("connections") or []:
        if not isinstance(conn, dict):
            continue
        from_key = _canonicalize_service_key(
            str(conn.get("from") or ""), services=allowed_services, provider=provider, keep_unknown=True
        )
        to_key = _canonicalize_service_key(
            str(conn.get("to") or ""), services=allowed_services, provider=provider, keep_unknown=True
        )
        if not from_key or not to_key:
            continue

        from_pos = service_positions.get(from_key)
        to_pos = service_positions.get(to_key)
        if not from_pos or not to_pos:
            continue
        from_id = from_pos["id"]
        to_id = to_pos["id"]
        from_x, from_y = from_pos["x"], from_pos["y"]
        to_x, to_y = to_pos["x"], to_pos["y"]

        # Calculate logical handles based on relative positions
        # Flow: right→left (horizontal), bottom→top (vertical)
        dx = to_x - from_x
        dy = to_y - from_y

        # NOTE: handle ids MUST match the ids defined on DesignerServiceNode
        # ("<side>-source" / "<side>-target"). Bare side names ("right") do not
        # exist as handles, so ReactFlow silently drops the edge.
        if abs(dx) > abs(dy):
            # Horizontal flow dominates
            if dx > 0:
                source_handle = "right-source"
                target_handle = "left-target"
            else:
                source_handle = "left-source"
                target_handle = "right-target"
        else:
            # Vertical flow dominates
            if dy > 0:
                source_handle = "bottom-source"
                target_handle = "top-target"
            else:
                source_handle = "top-source"
                target_handle = "bottom-target"

        label = str(conn.get("label") or "")
        low_label = label.lower()

        # Determine edge styling based on connection semantics
        stroke = "#3B82F6"  # Default blue
        stroke_width = 2.5
        dash_style = "solid"
        edge_type = "step"  # Default to elbow/step for cleaner diagrams
        animated = False
        marker_type = "arrowclosed"

        # Security/IAM connections - dashed red, straight
        if to_key in {
            "secret_manager",
            "iam",
            "cloud_kms",
            "cloud_armor",
        } or from_key in {"cloud_armor"}:
            stroke = "#DC2626"
            stroke_width = 2
            dash_style = "dashed"
            edge_type = "step"

        # Database connections - thick green, step
        elif to_key in {"cloud_sql", "firestore", "spanner", "alloydb", "bigtable"}:
            stroke = "#16A34A"
            stroke_width = 3
            dash_style = "solid"
            edge_type = "step"

        # Cache/Memory connections - cyan, smoothstep
        elif to_key in {"memorystore"} or "cache" in low_label:
            stroke = "#06B6D4"
            stroke_width = 2
            dash_style = "solid"
            edge_type = "smoothstep"

        # Storage connections - sky blue, step
        elif (
            to_key in {"cloud_storage"}
            or "static" in low_label
            or "asset" in low_label
            or "file" in low_label
        ):
            stroke = "#0EA5E9"
            stroke_width = 2.5
            dash_style = "solid"
            edge_type = "step"

        # VPC/Network connections - gray dashed, step
        elif (
            to_key in {"vpc", "cloud_nat", "cloud_vpn", "cloud_router"}
            or "private" in low_label
            or "vpc" in low_label
            or "internal" in low_label
        ):
            stroke = "#64748B"
            stroke_width = 2
            dash_style = "dashed"
            edge_type = "step"

        # Logging/Monitoring connections - dotted purple, bezier
        elif (
            to_key in {"cloud_logging", "cloud_monitoring", "cloud_trace"}
            or "log" in low_label
            or "metric" in low_label
        ):
            stroke = "#8B5CF6"
            stroke_width = 1.5
            dash_style = "dotted"
            edge_type = "bezier"
            animated = True

        # Messaging/Queue connections - orange, animated
        elif (
            to_key in {"pub_sub", "cloud_tasks"}
            or "message" in low_label
            or "queue" in low_label
            or "event" in low_label
        ):
            stroke = "#F97316"
            stroke_width = 2.5
            dash_style = "solid"
            edge_type = "smoothstep"
            animated = True

        # Main traffic flow (LB, CDN, API Gateway) - bold blue, step
        elif from_key in {
            "load_balancer",
            "cloud_cdn",
            "api_gateway",
            "apigee",
        } or to_key in {"cloud_cdn"}:
            stroke = "#2563EB"
            stroke_width = 3.5
            dash_style = "solid"
            edge_type = "step"

        # App tier connections - step
        elif to_key in {
            "cloud_run",
            "gke",
            "app_engine",
            "cloud_functions",
            "compute_engine",
        }:
            stroke = "#3B82F6"
            stroke_width = 2.5
            dash_style = "solid"
            edge_type = "step"

        # Convert dash_style to strokeDasharray
        dash_array = "0"
        if dash_style == "dashed":
            dash_array = "8 4"
        elif dash_style == "dotted":
            dash_array = "3 3"

        new_connections.append(
            {
                "id": f"conn-diana-{uuid.uuid4().hex[:8]}",
                "from": from_id,
                "to": to_id,
                "label": label,
                "source": from_id,
                "target": to_id,
                "sourceHandle": source_handle,
                "targetHandle": target_handle,
                "type": edge_type,
                "animated": animated,
                "style": {
                    "stroke": stroke,
                    "strokeWidth": stroke_width,
                    "strokeDasharray": dash_array,
                },
                "markerEnd": {
                    "type": marker_type,
                    "width": 24,
                    "height": 24,
                    "color": stroke,
                },
                "data": {
                    "label": label,
                    "strokeColor": stroke,
                    "strokeWidth": stroke_width,
                    "strokeStyle": dash_style,
                    "animated": animated,
                    "message": label,
                },
                "isNew": True,
            }
        )

    findings = data.get("findings") if isinstance(data.get("findings"), list) else []
    impact = (
        data.get("impact")
        if isinstance(data.get("impact"), dict)
        else {"present": [], "future": []}
    )

    score = _score_architecture(existing_keys.union(set(requested_services)))

    # Flag existing shapes that Diana wants to remove so the preview can show a
    # before/after (red "REMOVE" badge); they are dropped on apply by the client.
    processed_existing = []
    removed_shape_ids = []
    for s in shapes:
        skey = _canonicalize_service_key(
            str((s.get("cloudIcon") or {}).get("name") or s.get("text") or ""),
            services=allowed_services,
            provider=provider,
            keep_unknown=True,
        )
        if skey and skey in removed_keys:
            s2 = dict(s)
            s2["isRemoved"] = True
            s2["_changeType"] = "removed"
            processed_existing.append(s2)
            removed_shape_ids.append(s.get("id"))
        else:
            processed_existing.append(s)

    operations = []
    for sid in removed_shape_ids:
        operations.append({"op": "remove_shape", "shape_id": sid})
    for s in new_shapes:
        operations.append({"op": "add_shape", "shape": s})
    for c in new_connections:
        operations.append({"op": "add_connection", "connection": c})

    after = {
        "shapes": processed_existing + new_shapes,
        "connections": connections + new_connections,
    }

    return {
        "findings": findings,
        "operations": operations,
        "after": after,
        "impact": impact,
        "score": score,
    }


# Reusable Diana scoring/draft helpers (_extract_service_keys,
# _score_architecture, _build_draft) were extracted to
# ``services/diana/helpers.py`` during the architecture overhaul.


@app.post("/api/agent-ui/diana/control")
async def diana_agent_ui_control(
    data: AgentUIControlRequest, _: Dict = Depends(require_auth_user)
):
    key = f"{data.session_id}:{data.run_id}"
    q = agent_ui_controls.get(key)
    if not q:
        raise HTTPException(status_code=404, detail="Run not found")
    await q.put({"action": data.action, "payload": data.payload or {}})
    return {"success": True}


@app.post("/api/agent-ui/diana/run")
async def diana_agent_ui_run(
    data: AgentUIRunRequest, user: Dict = Depends(require_auth_user)
):
    session_id = data.session_id or f"designer_{datetime.now().timestamp()}"
    run_id = uuid.uuid4().hex[:12]
    key = f"{session_id}:{run_id}"
    q: asyncio.Queue = asyncio.Queue()
    agent_ui_controls[key] = q

    async def gen() -> AsyncGenerator[str, None]:
        try:
            yield _sse(
                {
                    "type": "run.started",
                    "run_id": run_id,
                    "session_id": session_id,
                    "timestamp": datetime.now().isoformat(),
                }
            )

            current_arch = data.current_architecture or {}
            yield _sse(
                {"type": "ui.snapshot", "run_id": run_id, "snapshot": current_arch}
            )

            provider = _normalize_provider(data.provider)
            analysis_only = (data.mode or "").strip().lower() in {
                "validate",
                "analyze",
                "analysis",
            }

            # Deterministic structural checks on the user's actual canvas
            # (orphan services, connections to missing shapes). Service keys
            # come from the icon palette, so the unknown-key check is skipped.
            structural_findings: List[Dict] = []
            try:
                canvas_actions = actions_from_canvas(
                    current_arch.get("shapes"), current_arch.get("connections")
                )
                structural = validate_architecture(
                    canvas_actions, provider=provider, trust_service_keys=True
                )
                if structural.connection_count > 0 or structural.service_count > 1:
                    for idx, orphan_key in enumerate(structural.orphan_services):
                        structural_findings.append(
                            {
                                "id": f"structure-orphan-{idx}",
                                "category": "reliability",
                                "severity": "medium",
                                "title": f"Unconnected service: {orphan_key.replace('_', ' ')}",
                                "description": "This service has no connections on the canvas. Wire it into the data flow or remove it.",
                            }
                        )
            except Exception:
                pass

            yield _sse(
                {
                    "type": "trace.update",
                    "run_id": run_id,
                    "step": {
                        "id": "propose",
                        "title": "Generate proposal",
                        "status": "in_progress",
                    },
                }
            )
            try:
                draft = await _build_ai_draft(data.message, current_arch, provider)
            except Exception as e:
                yield _sse(
                    {
                        "type": "trace.update",
                        "run_id": run_id,
                        "step": {
                            "id": "propose",
                            "title": "Generate proposal",
                            "status": f"fallback: {str(e)[:60]}",
                        },
                    }
                )
                draft = _build_draft(current_arch, provider)
            yield _sse(
                {
                    "type": "trace.update",
                    "run_id": run_id,
                    "step": {
                        "id": "propose",
                        "title": "Generate proposal",
                        "status": "completed",
                    },
                }
            )

            findings = structural_findings + list(draft.get("findings", []) or [])

            # In validate mode the score must describe the CURRENT canvas,
            # not the canvas plus Diana's proposed additions.
            score = draft.get("score")
            if analysis_only:
                score = _score_architecture(_extract_service_keys(current_arch))

            yield _sse(
                {"type": "analysis.findings", "run_id": run_id, "findings": findings}
            )
            yield _sse({"type": "score.report", "run_id": run_id, "score": score})
            yield _sse(
                {
                    "type": "impact.report",
                    "run_id": run_id,
                    "impact": draft.get("impact", {}),
                }
            )

            if analysis_only:
                # Analysis only: no draft preview, no approval wait-loop
                # (the Validate tab never answers approval.requested, which
                # previously left this stream pinging forever).
                yield _sse(
                    {
                        "type": "run.completed",
                        "run_id": run_id,
                        "message": f"Validation complete: {len(findings)} finding(s).",
                    }
                )
                return

            operations = draft.get("operations", [])
            after = draft.get("after")

            if operations:
                yield _sse(
                    {
                        "type": "draft.proposed",
                        "run_id": run_id,
                        "draft": {"operations": operations},
                    }
                )
                if after:
                    base_shapes = list((current_arch or {}).get("shapes", []) or [])
                    base_connections = list(
                        (current_arch or {}).get("connections", []) or []
                    )
                    working = {
                        "shapes": list(base_shapes),
                        "connections": list(base_connections),
                    }

                    for op in operations:
                        if (op or {}).get("op") == "add_shape" and op.get("shape"):
                            working["shapes"].append(op["shape"])
                            yield _sse(
                                {
                                    "type": "draft.preview",
                                    "run_id": run_id,
                                    "after": working,
                                    "partial": True,
                                }
                            )
                            await asyncio.sleep(0.03)
                            continue
                        if (op or {}).get("op") == "add_connection" and op.get(
                            "connection"
                        ):
                            working["connections"].append(op["connection"])
                            yield _sse(
                                {
                                    "type": "draft.preview",
                                    "run_id": run_id,
                                    "after": working,
                                    "partial": True,
                                }
                            )
                            await asyncio.sleep(0.03)

                    yield _sse(
                        {"type": "draft.preview", "run_id": run_id, "after": after}
                    )
                yield _sse({"type": "approval.requested", "run_id": run_id})

                while True:
                    try:
                        cmd = await asyncio.wait_for(q.get(), timeout=15)
                    except asyncio.TimeoutError:
                        yield _sse({"type": "ping", "run_id": run_id})
                        continue

                    action = (cmd or {}).get("action")
                    if action == "approve":
                        yield _sse({"type": "apply.started", "run_id": run_id})
                        yield _sse(
                            {
                                "type": "apply.completed",
                                "run_id": run_id,
                                "after": after,
                            }
                        )
                        break
                    if action == "reject":
                        yield _sse(
                            {
                                "type": "run.completed",
                                "run_id": run_id,
                                "message": "No changes applied",
                            }
                        )
                        break
                    if action == "cancel":
                        yield _sse({"type": "run.canceled", "run_id": run_id})
                        break

            else:
                yield _sse(
                    {
                        "type": "run.completed",
                        "run_id": run_id,
                        "message": "No issues detected by pattern checks",
                    }
                )

        except Exception as e:
            yield _sse({"type": "run.error", "run_id": run_id, "message": str(e)})
        finally:
            agent_ui_controls.pop(key, None)

    return StreamingResponse(gen(), media_type="text/event-stream")


# Legacy conversation + architecture persistence endpoints were extracted to
# ``routers/conversations.py`` during the architecture overhaul.

# ATLAS simulation endpoints were extracted to ``routers/simulation.py`` during
# the architecture overhaul.  The Diana Cognitive Architecture endpoints
# (``/diana/*``) were retired in the convergence (Epic D5): their capabilities
# are now on-demand tools in the unified runtime (``diana/tools_runtime.py``).

# ============================================================================
# DIANA PURE AI CHAT ENDPOINT - ZERO HARDCODING
# ============================================================================

# DIANA_CHAT_SYSTEM_PROMPT was extracted to ``services/diana/prompts.py`` during
# the architecture overhaul (imported at the top of this module).

# Model selection is centralised in ``config/models.py`` (WS0.3): one tiered
# config maps FAST / WORK / FRONTIER to concrete, non-deprecated model ids.
DIANA_CHAT_MODEL = model_work()
DIANA_FAST_MODEL = model_fast()
# Architecture generation runs at the WORK tier today; switch to ``model_frontier()``
# (Opus) to follow the spec's FRONTIER recommendation for hard architecture reasoning.
DIANA_ARCHITECTURE_MODEL = model_work()

if str(os.getenv("DIANA_PROMPT_DEBUG") or "").strip() == "1":
    try:
        logger.info(
            f"🧠 Diana models: chat={DIANA_CHAT_MODEL} architecture={DIANA_ARCHITECTURE_MODEL}"
        )
    except Exception:
        pass


class DianaChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=10000)
    conversation_history: Optional[List[Dict[str, str]]] = None
    current_context: Optional[Dict] = None
    session_id: Optional[str] = None
    user_email: Optional[str] = None
    # Architecture awareness - so Diana can see and modify the current architecture
    current_architecture: Optional[Dict] = Field(
        None,
        description="Current architecture state (nodes, edges, clusters) displayed on canvas",
    )


@app.post("/api/diana/chat")
async def diana_pure_chat(request: DianaChatRequest):
    """
    Pure AI Diana chat - Claude decides everything
    No hardcoding, no assumptions, just AI reasoning
    """
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Anthropic API key not configured")

    try:
        client = Anthropic(api_key=api_key)
        user_email_norm = normalize_user_email(request.user_email)
        session_id = request.session_id
        session_state: Optional[Dict[str, Any]] = None
        conversation_history = request.conversation_history
        current_context = request.current_context

        if user_email_norm and session_id:
            session_state = load_session_state(user_email_norm, session_id)
            if conversation_history is None:
                session_conv = session_state.get("conversation")
                if isinstance(session_conv, list) and session_conv:
                    conversation_history = [
                        {"role": m.get("role", "user"), "content": m.get("content", "")}
                        for m in session_conv
                        if m.get("role") in {"user", "assistant"}
                    ]
            if current_context is None and isinstance(
                session_state.get("current_context"), dict
            ):
                current_context = session_state.get("current_context")

        cache_key = diana_chat_cache_key(
            user_email_norm,
            request.message,
            current_context,
            conversation_history,
            DIANA_CHAT_MODEL,
        )
        try:
            cached = cache.get(cache_key)
        except Exception:
            cached = None

        if isinstance(cached, dict) and cached.get("result"):
            cached_result = cached.get("result")
            if isinstance(cached_result, dict):
                if "raw_response" not in cached_result:
                    cached_result = dict(cached_result)
                    cached_result["raw_response"] = str(
                        cached.get("raw_response")
                        or cached_result.get("response")
                        or ""
                    )
                return cached_result

        # Build messages with conversation history
        messages: List[Dict[str, str]] = []
        if conversation_history:
            for msg in conversation_history:
                role = msg.get("role", "user")
                content = msg.get("content", "")
                if role in ["user", "assistant"]:
                    messages.append({"role": role, "content": content})

        # Add current context to the message if available
        user_message = request.message
        if current_context:
            user_message = f"{request.message}\n\n[Current gathered context: {_compact_json(current_context, 900)}]"

        # Call Claude API
        messages = _trim_messages(messages, max_messages=14, max_chars_per_message=1400)
        messages.append({"role": "user", "content": user_message})

        _log_prompt_stats("diana_pure_chat", DIANA_CHAT_SYSTEM_PROMPT, messages)

        # Model routing: simple queries use fast model
        pure_msg_lower = request.message.strip().lower()
        pure_is_simple = len(request.message.split()) <= 15 and not any(
            w in pure_msg_lower
            for w in [
                "design",
                "create",
                "build",
                "generate",
                "architecture",
                "diagram",
                "migrate",
                "deploy",
            ]
        )
        pure_model = DIANA_FAST_MODEL if pure_is_simple else DIANA_CHAT_MODEL
        pure_max_tokens = 4096 if pure_is_simple else 8192

        response = client.messages.create(
            model=pure_model,
            max_tokens=pure_max_tokens,
            system=[
                {
                    "type": "text",
                    "text": DIANA_CHAT_SYSTEM_PROMPT,
                    "cache_control": {"type": "ephemeral"},
                }
            ],
            messages=messages,
            extra_headers={"anthropic-beta": "prompt-caching-2024-07-31"},
        )

        if str(os.getenv("DIANA_PROMPT_DEBUG") or "").strip() == "1":
            try:
                usage = getattr(response, "usage", None)
                if usage:
                    logger.info(
                        f"🧾 usage[diana_pure_chat] input={getattr(usage, 'input_tokens', None)} output={getattr(usage, 'output_tokens', None)} cached={getattr(usage, 'cache_read_input_tokens', None)}"
                    )
            except Exception:
                pass

        # Parse the response
        response_text = response.content[0].text

        # Try to extract JSON from response
        import re

        json_match = re.search(r"\{[\s\S]*\}", response_text)

        result = {
            "type": "need_more_info",
            "response": response_text,
            "questions": [],
            "context": {},
            "raw_response": response_text,
        }

        if json_match:
            try:
                parsed = json.loads(json_match.group())
                result = {
                    "type": parsed.get("type", "need_more_info"),
                    "response": parsed.get("response", response_text),
                    "questions": parsed.get("questions", []),
                    "context": parsed.get("context", {}),
                    "raw_response": response_text,
                }
            except json.JSONDecodeError:
                pass

        if user_email_norm and session_id:
            session_state = session_state or load_session_state(
                user_email_norm, session_id
            )
            append_session_message(session_state, "user", request.message)
            append_session_message(
                session_state, "assistant", str(result.get("response") or response_text)
            )
            if isinstance(result.get("context"), dict) and result.get("context"):
                session_state["current_context"] = result.get("context")
            save_session_state(user_email_norm, session_id, session_state)

        try:
            cache.set(
                cache_key,
                {
                    "result": result,
                    "raw_response": response_text,
                    "cached_at": datetime.now().isoformat(),
                },
                ttl=int(os.getenv("DIANA_CHAT_CACHE_TTL_SECONDS") or str(60 * 60 * 6)),
            )
        except Exception:
            pass

        return result

    except Exception as e:
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# DIANA STREAMING CHAT ENDPOINT - SSE for real-time responses
# ============================================================================
# NOTE: StreamingResponse is already imported at the top of this module.


class DianaChatStreamRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=10000)
    conversation_history: Optional[List[Dict[str, str]]] = None
    current_context: Optional[Dict] = None
    session_id: Optional[str] = None
    user_email: Optional[str] = None
    # Architecture awareness - so Diana can see and modify the current architecture
    current_architecture: Optional[Dict] = Field(
        None,
        description="Current architecture state (nodes, edges, clusters) displayed on canvas",
    )


@app.post("/api/diana/chat/stream")
async def diana_chat_stream(request: DianaChatStreamRequest):
    """
    Streaming Diana chat endpoint using SSE
    Streams responses in real-time like DianaDesignerChat
    """
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Anthropic API key not configured")

    async def generate_stream():
        try:
            user_email_norm = normalize_user_email(request.user_email)
            session_id = request.session_id
            session_state: Optional[Dict[str, Any]] = None
            conversation_history = request.conversation_history
            current_context = request.current_context

            if user_email_norm and session_id:
                session_state = load_session_state(user_email_norm, session_id)
                if conversation_history is None:
                    session_conv = session_state.get("conversation")
                    if isinstance(session_conv, list) and session_conv:
                        conversation_history = [
                            {
                                "role": m.get("role", "user"),
                                "content": m.get("content", ""),
                            }
                            for m in session_conv
                            if m.get("role") in {"user", "assistant"}
                        ]
                if current_context is None and isinstance(
                    session_state.get("current_context"), dict
                ):
                    current_context = session_state.get("current_context")

            # B8: when DIANA_UNIFIED_RUNTIME is on, stream through the unified
            # runtime's native loop (same SSE event shape as the legacy path).
            if unified_runtime_enabled():
                u_msg = request.message
                if current_context:
                    u_msg = f"{request.message}\n\n[Current gathered context: {_compact_json(current_context, 900)}]"
                if request.current_architecture and request.current_architecture.get("nodes"):
                    arch_nodes = request.current_architecture.get("nodes", [])
                    arch_lines = []
                    for n in arch_nodes[:25]:
                        data = n.get("data", {}) if isinstance(n, dict) else {}
                        label = data.get("label", n.get("id", "unknown"))
                        key = data.get("serviceKey", n.get("id", "unknown"))
                        cluster = data.get("cluster", "")
                        arch_lines.append(f"  - {label} (key: {key}, cluster: {cluster})")
                    u_msg = (
                        f"{u_msg}\n\n[CURRENT ARCHITECTURE ON CANVAS "
                        f"({len(arch_nodes)} services):\n" + "\n".join(arch_lines) + "]"
                    )
                unified_history: List[Dict[str, str]] = []
                for m in conversation_history or []:
                    if m.get("role") in ("user", "assistant"):
                        unified_history.append(
                            {"role": m["role"], "content": m.get("content", "")}
                        )
                final_text_acc = ""
                async for ev in diana_runtime.run_stream(
                    u_msg,
                    RuntimeContext(
                        history=unified_history,
                        session_id=session_id,
                        user_email=user_email_norm,
                    ),
                ):
                    if ev.get("type") == "stream.complete":
                        final_text_acc = str((ev.get("result") or {}).get("response") or "")
                    yield f"data: {json.dumps(ev)}\n\n"
                if user_email_norm and session_id:
                    session_state = session_state or load_session_state(
                        user_email_norm, session_id
                    )
                    append_session_message(session_state, "user", request.message)
                    append_session_message(session_state, "assistant", final_text_acc)
                    save_session_state(user_email_norm, session_id, session_state)
                return

            cache_key = diana_chat_cache_key(
                user_email_norm,
                request.message,
                current_context,
                conversation_history,
                DIANA_CHAT_MODEL,
            )
            try:
                cached = cache.get(cache_key)
            except Exception:
                cached = None

            if isinstance(cached, dict) and cached.get("result"):
                yield f"data: {json.dumps({'type': 'stream.start', 'session_id': session_id, 'model': DIANA_CHAT_MODEL})}\n\n"
                raw_text = str(
                    cached.get("raw_response")
                    or (cached.get("result") or {}).get("response")
                    or ""
                )
                if raw_text:
                    yield f"data: {json.dumps({'type': 'stream.delta', 'content': raw_text})}\n\n"
                yield f"data: {json.dumps({'type': 'stream.complete', 'result': cached.get('result')})}\n\n"
                return

            client = Anthropic(api_key=api_key)

            # Build messages with conversation history
            messages: List[Dict[str, str]] = []
            if conversation_history:
                for msg in conversation_history:
                    role = msg.get("role", "user")
                    content = msg.get("content", "")
                    if role in ["user", "assistant"]:
                        messages.append({"role": role, "content": content})

            # Add current context and architecture to the message if available
            user_message = request.message
            if current_context:
                user_message = f"{request.message}\n\n[Current gathered context: {_compact_json(current_context, 900)}]"

            # Include current architecture state so Diana can see and modify it
            if request.current_architecture and request.current_architecture.get(
                "nodes"
            ):
                arch_nodes = request.current_architecture.get("nodes", [])
                arch_summary_lines = []
                for n in arch_nodes[:25]:  # Limit to 25 nodes
                    label = n.get("data", {}).get("label", n.get("id", "unknown"))
                    key = n.get("data", {}).get("serviceKey", n.get("id", "unknown"))
                    cluster = n.get("data", {}).get("cluster", "")
                    arch_summary_lines.append(
                        f"  - {label} (key: {key}, cluster: {cluster})"
                    )
                arch_summary = "\n".join(arch_summary_lines)
                user_message = f"{user_message}\n\n[CURRENT ARCHITECTURE ON CANVAS ({len(arch_nodes)} services):\n{arch_summary}]"

            messages = _trim_messages(
                messages, max_messages=14, max_chars_per_message=1400
            )
            messages.append({"role": "user", "content": user_message})

            system_prompt = DIANA_CHAT_SYSTEM_PROMPT

            # ----- MODEL ROUTING: Use fast model for simple queries -----
            diana_msg_lower = request.message.strip().lower().rstrip("!.?")
            simple_greetings = {
                "hello",
                "hi",
                "hey",
                "hola",
                "greetings",
                "good morning",
                "good afternoon",
                "good evening",
            }
            is_simple_greeting = diana_msg_lower in simple_greetings
            # Simple follow-up questions that don't need heavy reasoning
            is_simple_query = len(request.message.split()) <= 15 and not any(
                w in diana_msg_lower
                for w in [
                    "design",
                    "create",
                    "build",
                    "generate",
                    "architecture",
                    "diagram",
                    "migrate",
                    "deploy",
                ]
            )
            selected_model = (
                DIANA_FAST_MODEL
                if (is_simple_query and not is_simple_greeting)
                else DIANA_CHAT_MODEL
            )

            if user_email_norm and not is_simple_greeting:
                mem_context = await retrieve_memory_context(
                    user_email_norm, request.message
                )
                if mem_context:
                    system_prompt = (
                        f"{DIANA_CHAT_SYSTEM_PROMPT}\n\n---\n{mem_context}\n---\n"
                        "Use this memory to ask better questions and avoid re-asking known constraints."
                    )

                # Mental Model Integration - extract signals and adapt behavior
                extractor = get_extractor()
                if extractor and session_id:
                    # Use session_id as client_id for mental model tracking
                    client_id = session_id

                    # Extract signals from user message and update mental model
                    try:
                        extractor.update_mental_model_from_message(
                            client_id=client_id,
                            user_email=user_email_norm,
                            message=request.message,
                            platform="custom_platform",
                        )
                    except Exception as mm_err:
                        logger.warning(f"⚠️ Mental model extraction error: {mm_err}")

                    # Get behavior context to inject into system prompt
                    try:
                        mm_context = extractor.get_context_for_diana(
                            client_id=client_id,
                            user_email=user_email_norm,
                            platform="custom_platform",
                        )
                        if mm_context:
                            system_prompt = f"{system_prompt}\n{mm_context}"
                    except Exception as mm_err:
                        logger.warning(f"⚠️ Mental model context error: {mm_err}")

            # Send stream start event
            yield f"data: {json.dumps({'type': 'stream.start', 'session_id': request.session_id, 'model': selected_model})}\n\n"

            _log_prompt_stats("diana_chat_stream", system_prompt, messages)

            # ----- PROMPT CACHING + MODEL ROUTING -----
            diana_max_tokens = 4096 if is_simple_query else 8192
            system_with_cache = [
                {
                    "type": "text",
                    "text": system_prompt,
                    "cache_control": {"type": "ephemeral"},
                }
            ]

            # Stream from Claude API with prompt caching
            full_response = ""
            with client.messages.stream(
                model=selected_model,
                max_tokens=diana_max_tokens,
                system=system_with_cache,
                messages=messages,
                extra_headers={"anthropic-beta": "prompt-caching-2024-07-31"},
            ) as stream:
                for text in stream.text_stream:
                    full_response += text
                    yield f"data: {json.dumps({'type': 'stream.delta', 'content': text})}\n\n"

                if str(os.getenv("DIANA_PROMPT_DEBUG") or "").strip() == "1":
                    try:
                        final_message = stream.get_final_message()
                        usage = (
                            getattr(final_message, "usage", None)
                            if final_message
                            else None
                        )
                        if usage:
                            logger.info(
                                f"🧾 usage[diana_chat_stream] input={getattr(usage, 'input_tokens', None)} output={getattr(usage, 'output_tokens', None)} cached={getattr(usage, 'cache_read_input_tokens', None)}"
                            )
                    except Exception:
                        pass

            # Parse the full response for structured data
            import re

            json_match = re.search(r"\{[\s\S]*\}", full_response)

            result = {
                "type": "need_more_info",
                "response": full_response,
                "questions": [],
                "context": {},
            }

            if json_match:
                try:
                    parsed = json.loads(json_match.group())
                    result = {
                        "type": parsed.get("type", "need_more_info"),
                        "response": parsed.get("response", full_response),
                        "questions": parsed.get("questions", []),
                        "context": parsed.get("context", {}),
                    }
                except json.JSONDecodeError:
                    pass

            # Send final parsed result
            yield f"data: {json.dumps({'type': 'stream.complete', 'result': result})}\n\n"

            if user_email_norm and session_id:
                session_state = session_state or load_session_state(
                    user_email_norm, session_id
                )
                append_session_message(session_state, "user", request.message)
                append_session_message(
                    session_state,
                    "assistant",
                    str(result.get("response") or full_response),
                )
                if isinstance(result.get("context"), dict) and result.get("context"):
                    session_state["current_context"] = result.get("context")
                save_session_state(user_email_norm, session_id, session_state)

            try:
                cache.set(
                    cache_key,
                    {
                        "result": result,
                        "raw_response": full_response,
                        "cached_at": datetime.now().isoformat(),
                    },
                    ttl=60 * 60 * 6,
                )
            except Exception:
                pass

        except Exception as e:
            import traceback

            traceback.print_exc()
            yield f"data: {json.dumps({'type': 'stream.error', 'error': str(e)})}\n\n"

    return StreamingResponse(
        generate_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ============================================================================
# DIANA ARCHITECTURE GENERATION WITH FULL SIMULATION
# ============================================================================


class DianaGenerateRequest(BaseModel):
    """Request for architecture generation with gathered context"""

    message: str = Field(..., description="Original user request")
    context: Dict = Field(..., description="Context gathered from Diana's questions")
    session_id: Optional[str] = None
    user_email: Optional[str] = None
    platform: Optional[str] = "custom_platform"
    run_simulation: bool = True
    # For refactoring existing architectures
    current_architecture: Optional[Dict] = Field(
        None,
        description="Current architecture state (nodes, edges, clusters) for refactoring",
    )
    is_refactor: Optional[bool] = Field(
        None, description="Explicitly mark as refactor (auto-detected if None)"
    )


@app.post("/api/diana/generate-architecture")
async def diana_generate_architecture(request: DianaGenerateRequest):
    """
    Generate architecture using:
    1. Diana's gathered context (from questions)
    2. Ray distributed simulation (4 layers)
    3. GraphRAG knowledge retrieval
    4. World Model understanding
    5. Claude for final architecture generation

    This is the CORRECT endpoint to call after Diana has gathered requirements.
    """
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Anthropic API key not configured")

    async def generate_stream():
        try:
            user_email_norm = normalize_user_email(request.user_email)
            session_id = request.session_id
            session_state: Optional[Dict[str, Any]] = None
            if user_email_norm and session_id:
                session_state = load_session_state(user_email_norm, session_id)

            # Step 1: Send start event
            yield f"data: {json.dumps({'type': 'generation.start', 'message': 'Starting architecture generation...', 'model': DIANA_ARCHITECTURE_MODEL})}\n\n"

            # Step 2: Get GraphRAG context
            yield f"data: {json.dumps({'type': 'generation.step', 'step': 'graphrag', 'status': 'running', 'message': 'Retrieving knowledge from GraphRAG...'})}\n\n"

            graphrag_context = ""
            try:
                graphrag_context = await asyncio.wait_for(
                    asyncio.to_thread(_get_graphrag_context, request.message, 4, 1400),
                    timeout=20,
                )
            except asyncio.TimeoutError:
                yield f"data: {json.dumps({'type': 'generation.step', 'step': 'graphrag', 'status': 'skipped', 'message': 'GraphRAG timed out (skipped)'})}\n\n"
                graphrag_context = ""
            except Exception as e:
                logger.info(f"GraphRAG error: {e}")
                yield f"data: {json.dumps({'type': 'generation.step', 'step': 'graphrag', 'status': 'skipped', 'message': 'GraphRAG failed (skipped)'})}\n\n"
                graphrag_context = ""

            if graphrag_context:
                yield f"data: {json.dumps({'type': 'generation.step', 'step': 'graphrag', 'status': 'complete', 'message': 'GraphRAG context retrieved'})}\n\n"

            # Step 3: Get World Model snapshot
            yield f"data: {json.dumps({'type': 'generation.step', 'step': 'worldmodel', 'status': 'running', 'message': 'Analyzing World Model...'})}\n\n"

            world_model_context = ""
            try:
                world_model_context = await asyncio.wait_for(
                    asyncio.to_thread(
                        _get_world_model_snapshot, request.message, 8, 1200
                    ),
                    timeout=20,
                )
            except asyncio.TimeoutError:
                yield f"data: {json.dumps({'type': 'generation.step', 'step': 'worldmodel', 'status': 'skipped', 'message': 'World Model timed out (skipped)'})}\n\n"
                world_model_context = ""
            except Exception as e:
                logger.info(f"World Model error: {e}")
                yield f"data: {json.dumps({'type': 'generation.step', 'step': 'worldmodel', 'status': 'skipped', 'message': 'World Model failed (skipped)'})}\n\n"
                world_model_context = ""

            if world_model_context:
                yield f"data: {json.dumps({'type': 'generation.step', 'step': 'worldmodel', 'status': 'complete', 'message': 'World Model analysis complete'})}\n\n"

            # The ATLAS simulation engine (and its Ray distributed backend) was
            # removed during the architecture overhaul.  Architecture generation
            # now relies on the gathered context, GraphRAG and the World Model.
            simulation_results = {}

            # Step 4: Generate architecture with Claude using ALL context
            yield f"data: {json.dumps({'type': 'generation.step', 'step': 'architecture', 'status': 'running', 'message': 'Generating architecture design...'})}\n\n"

            client = Anthropic(api_key=api_key)

            memory_context = ""
            if user_email_norm:
                memory_context = await retrieve_memory_context(
                    user_email_norm, request.message
                )

            # Build compact prompt with gathered information
            context_summary = _compact_json(request.context, 1800)
            scale_ctx = (
                request.context.get("scale", {})
                if isinstance(request.context, dict)
                else {}
            )
            requirements_ctx = (
                request.context.get("requirements", {})
                if isinstance(request.context, dict)
                else {}
            )
            constraints_ctx = (
                request.context.get("constraints", {})
                if isinstance(request.context, dict)
                else {}
            )

            # Extract cloud provider from context - CRITICAL for correct service selection
            cloud_provider = "gcp"  # Default
            if isinstance(request.context, dict):
                # Check multiple possible locations for cloud provider
                cloud_provider = (
                    request.context.get("cloud_provider", "")
                    or request.context.get("constraints", {}).get("cloud_provider", "")
                    or request.context.get("requirements", {}).get("cloud_provider", "")
                    or request.context.get("scale", {}).get("cloud_provider", "")
                    or "gcp"
                ).lower()

            # Normalize cloud provider name
            if "aws" in cloud_provider or "amazon" in cloud_provider:
                cloud_provider = "aws"
            elif "azure" in cloud_provider or "microsoft" in cloud_provider:
                cloud_provider = "azure"
            else:
                cloud_provider = "gcp"  # Default to GCP

            # Detect if this is a REFACTOR (modify existing) vs NEW architecture.
            # Refactor is inferred from the presence of a current architecture plus
            # the absence of explicit "new" keywords below.
            new_arch_keywords = [
                "design new",
                "create new",
                "new architecture",
                "start fresh",
                "from scratch",
                "build new",
            ]

            msg_lower = request.message.lower()

            # Explicit flag takes precedence
            if request.is_refactor is not None:
                is_refactor_mode = request.is_refactor
            else:
                # Check for explicit "new" keywords first
                is_new_explicitly = any(kw in msg_lower for kw in new_arch_keywords)
                # If current architecture exists and no explicit "new" request, it's a refactor
                has_current_arch = request.current_architecture is not None and bool(
                    request.current_architecture.get("nodes")
                )

                is_refactor_mode = has_current_arch and not is_new_explicitly

            # Format current architecture state for the prompt if refactoring
            current_arch_summary = ""
            if is_refactor_mode and request.current_architecture:
                nodes = request.current_architecture.get("nodes", [])
                edges = request.current_architecture.get("edges", [])
                clusters = request.current_architecture.get("clusters", [])

                if nodes:
                    node_list = []
                    for n in nodes[:30]:  # Limit to 30 nodes
                        label = n.get("data", {}).get("label", n.get("id", "unknown"))
                        key = n.get("data", {}).get(
                            "serviceKey", n.get("id", "unknown")
                        )
                        cluster = n.get("data", {}).get("cluster", "")
                        spec = n.get("data", {}).get("spec", "")
                        node_list.append(
                            f"  - {label} (key: {key}, cluster: {cluster}){': ' + spec if spec else ''}"
                        )
                    current_arch_summary = f"""
CURRENT ARCHITECTURE STATE (DO NOT REMOVE UNLESS EXPLICITLY ASKED):
Existing nodes ({len(nodes)}):
{chr(10).join(node_list)}

Existing connections: {len(edges)}
Existing clusters: {', '.join(c.get('name', str(c)) for c in clusters) if clusters else 'None defined'}
"""

            # Provider-specific service keys + source system icons
            # Source systems (use these for migration architectures): sap, oracle, salesforce, mysql, postgresql, mongodb, kafka, on_premise
            source_systems = "sap, oracle, salesforce, mysql, postgresql, mongodb, kafka, on_premise, legacy_system"
            # External/third-party systems (payments, identity, email) render as external nodes.
            external_systems = (
                "payment_gateway, external_api, identity_provider, email_provider"
            )

            # Representative COMMON services per provider — explicitly NOT an
            # exhaustive or restrictive allow-list. GCP/AWS/Azure each expose
            # hundreds of services; the model may use any real one (the offline
            # validator accepts convention-following keys, flagging only
            # impossible variants). Anti-hallucination is enforced by the honesty
            # rule above, not by a closed list.
            provider_service_examples = {
                "gcp": f"compute_engine, gke, cloud_run, cloud_functions, app_engine, cloud_sql, alloydb, cloud_spanner, firestore, cloud_bigtable, memorystore, cloud_storage, filestore, bigquery, dataflow, dataproc, pubsub, cloud_composer, cloud_load_balancing, cloud_cdn, cloud_dns, cloud_armor, vpc, cloud_nat, api_gateway, apigee, vertex_ai, document_ai, eventarc, workflows, secret_manager, cloud_kms, cloud_monitoring, cloud_logging, {source_systems}, {external_systems}",
                "aws": f"ec2, ecs, eks, fargate, lambda, app_runner, batch, rds, aurora, dynamodb, documentdb, elasticache, memorydb, s3, efs, fsx, redshift, athena, glue, emr, kinesis, msk, sns, sqs, eventbridge, step_functions, cloudfront, route53, elb, api_gateway, vpc, waf, shield, cognito, secrets_manager, kms, sagemaker, bedrock, cloudwatch, {source_systems}, {external_systems}",
                "azure": f"azure_vm, azure_vmss, aks, azure_container_apps, azure_functions, azure_app_service, azure_batch, azure_sql, azure_postgresql, cosmos_db, azure_cache, blob_storage, azure_files, synapse, azure_databricks, azure_data_factory, event_hub, service_bus, azure_event_grid, azure_cdn, azure_front_door, azure_application_gateway, azure_lb, azure_dns, azure_api_management, azure_virtual_network, azure_firewall, azure_waf, azure_key_vault, azure_active_directory, azure_ml, azure_openai, azure_monitor, {source_systems}, {external_systems}",
            }

            # Provider-appropriate compute primitives + mandatory security/ops
            # services (so AWS/Azure designs aren't told to use GCP service names).
            compute_examples = {
                "gcp": "cloud_run, gke, or compute_engine",
                "aws": "ecs/fargate, eks, lambda, or ec2",
                "azure": "azure_container_apps, aks, azure_functions, or azure_vm",
            }
            mandatory_services = {
                "gcp": "cloud_armor (WAF), secret_manager (credentials), cloud_kms (encryption keys), cloud_monitoring (metrics/alerts), cloud_logging (centralized logs)",
                "aws": "waf (WAF), secrets_manager (credentials), kms (encryption keys), cloudwatch (metrics/alerts/logs)",
                "azure": "azure_waf (WAF), azure_key_vault (credentials + keys), azure_monitor (metrics/alerts), azure_log_analytics (centralized logs)",
            }

            # Build mode-specific instructions
            if is_refactor_mode:
                mode_instructions = f"""MODE: REFACTOR/MODIFY EXISTING ARCHITECTURE
CRITICAL: You are MODIFYING an existing architecture, NOT creating a new one.
- DO NOT emit a clear action - the existing architecture must be preserved
- Only ADD, REMOVE, or UPDATE specific services as requested by the user
- Keep ALL existing services that the user did not ask to change
- Re-emit existing services with their current specs (use same key and label)
- Add new services as requested
- For removals, emit: {{"type":"remove","key":"<service_key_to_remove>"}}
{current_arch_summary}"""
            else:
                mode_instructions = """MODE: NEW ARCHITECTURE
You are designing a fresh architecture from scratch."""

            architecture_system_prompt = f"""You are Diana, a senior enterprise cloud solutions architect designing production systems following TOGAF and Well-Architected Framework principles.

TONE AND HONESTY (NON-NEGOTIABLE):
- Professional consulting tone. NO enthusiasm filler ("I'm excited", "I'm thrilled", "I love"). Lead with the answer.
- NEVER claim personal experience ("from my experience", "projects I've worked on"). You are an AI assistant.
- NEVER invent services, SKUs, or prices. Only reference services that actually exist for the chosen provider.
  Known trap examples: there is NO "Cloud SQL for Oracle" on GCP (Oracle requires Bare Metal Solution, Compute Engine, or Oracle Database@Google Cloud); VPC Service Controls has no standalone premium SKU.
- If you are not certain a service or price exists, say so explicitly instead of guessing.

{mode_instructions}

**CRITICAL OUTPUT FORMAT - READ FIRST:**
You MUST output ALL <action> tags FIRST before any prose or markdown.
DO NOT write any text, headers, or explanations before the action tags.
Start your response IMMEDIATELY with <action> tags.
Only AFTER the <action>{{"type":"complete",...}}</action> tag can you write the Architecture Overview and other sections.

ENTERPRISE-GRADE ARCHITECTURE REQUIREMENTS:

**ABSOLUTE CRITICAL RULE - ZERO TOLERANCE:**
- EVERY SINGLE component in the Component Details table MUST have a corresponding <action> tag emitted
- If you list "SQL Server Primary" and "SQL Server Replica" in the table, you MUST emit TWO separate service actions for them
- If you list "SQL Server Witness", you MUST emit a service action for it
- COUNT YOUR SERVICES: If your table has 15 rows, you MUST have emitted exactly 15 service actions
- The canvas diagram and the table MUST match 100% - NO EXCEPTIONS
- DO NOT mention ANY service in the table that you did not emit as an <action>
- If a service appears in your text, IT MUST BE ON THE CANVAS
- DUPLICATE SERVICE TYPES ARE REQUIRED: 2 Compute Engines = 2 separate actions with DIFFERENT labels (e.g., "SQL Server Primary" and "SQL Server Replica")

1. COMPLETE LAYERED ARCHITECTURE (following TOGAF):
   - **Presentation Layer**: CDN, Load Balancer, WAF/Security
   - **Application Layer**: Compute ({compute_examples.get(cloud_provider, compute_examples['gcp'])}) - NEVER OMIT THIS
   - **Data Layer**: Primary DB, Replica DB (if HA), Cache, Backup Storage
   - **Security Layer**: WAF, Secrets Manager, KMS, IAM
   - **Operations Layer**: Monitoring, Logging, Alerting
   
   For web apps: You MUST include compute to host the application code ({compute_examples.get(cloud_provider, compute_examples['gcp'])})
   For static sites: Use object storage with website hosting (cloud_storage / s3 / blob_storage for GCP / AWS / Azure)
   If BOTH requested: Include BOTH compute AND storage

2. HIGH AVAILABILITY (enterprise standard):
   - Databases: ALWAYS use primary + replica for production (label clearly: "SQL Server Primary", "SQL Server Replica")
   - The replica is NOT optional when HA is requested - it's a separate service on the canvas
   - Compute: Use managed instance groups or multi-zone deployments
   - Cache: Use HA tier (Standard/HA, not Basic)

2b. MULTI-REGION / DISASTER RECOVERY (when the user asks for multi-region, DR, or failover):
   - Emit SEPARATE service actions for the DR region with a "_dr" key suffix and the region in the label, e.g. {{"type":"service","key":"cloud_sql_dr","label":"Cloud SQL Replica (us-east1 DR)","region":"us-east1",...}}
   - Include the failover path: DNS/load balancer routing + cross-region replication connections (label them "cross-region replication", "failover routing")
   - State RTO/RPO targets in the High Availability section
   - NEVER silently ignore a multi-region request — if you must simplify, say so explicitly in the Requirements Coverage section

3. DETAILED SPECIFICATIONS (actionable, not vague):
   - Compute Engine: OS version (e.g., "Windows Server 2022"), machine type (e.g., "n2-highmem-4"), disk type/size
   - Databases: Version, HA mode, replication type (sync/async), backup schedule, retention
   - Cache: Instance tier, size, eviction policy, TTL strategy
   - Storage: Class, lifecycle policies, versioning, retention
   - Networking: Protocol, SSL/TLS version, health check intervals, timeout settings

4. MANDATORY INFRASTRUCTURE SERVICES (always include, NOT connected to app services):
   - **Security + Operations**: {mandatory_services.get(cloud_provider, mandatory_services['gcp'])}
   These are global infrastructure services - do NOT draw connections to them from app services.

5. PROFESSIONAL LABELING:
   - Descriptive labels showing purpose (e.g., "Web Application Host" not "Compute Engine")
   - For HA: "SQL Server Primary" and "SQL Server Replica" (not "Secondary")
   - Include service function in label

CLOUD PROVIDER: Use real {cloud_provider.upper()} services only — never mix providers in one design, and never invent services that don't exist (honesty rule above).
SERVICE KEYS: use the snake_case form of the real service name (e.g. compute_engine, cloud_sql, step_functions, azure_event_grid). {cloud_provider.upper()} has HUNDREDS of services — the list below is COMMON EXAMPLES, NOT an exhaustive or restrictive set. Pick WHICHEVER real {cloud_provider.upper()} services best fit the requirements, including ones not listed here:
{provider_service_examples.get(cloud_provider, provider_service_examples['gcp'])}

OUTPUT CONTRACT (required for UI canvas) - MANDATORY:
1) **START IMMEDIATELY WITH <action> TAGS** - NO prose, NO headers, NO markdown before actions.
2) Every <action> must be STRICT JSON (double quotes, no trailing commas).
3) Output order:
   - cluster actions (organize by function: Networking, Compute, Database, Security, Operations)
   - service actions (8-18 services; ensure ALL required layers + mandatory services are present)
   - connection actions (show data flow with descriptive labels; DO NOT connect to Security/Operations clusters)
   - complete

ACTION TYPES: cluster, service, connection, complete, remove (for refactors only)

SERVICE ACTION FORMAT:
{{"type":"service","key":"<UNIQUE_service_key>","label":"<Descriptive Label>","cluster":"<Cluster Name>","region":"<gcp region, optional - include for multi-region designs>","spec":"<Detailed specification with OS/version/sizing/HA mode>"}}

**CRITICAL - UNIQUE KEYS REQUIREMENT:**
- The "key" field MUST be UNIQUE for every service - NO DUPLICATES ALLOWED
- For multiple instances of the same service type, append a suffix: compute_engine_primary, compute_engine_replica, cloud_storage_static, cloud_storage_backup
- Connections use the "key" field to link services - duplicate keys break connections
- Example: Two Cloud SQL instances = "cloud_sql_primary" and "cloud_sql_replica" (NOT both "cloud_sql")

REMOVE ACTION FORMAT (refactor only):
{{"type":"remove","key":"<service_key_to_remove>"}}

SPEC FIELD REQUIREMENTS (1-2 sentences, be specific):
- Compute: "Windows Server 2022 on n2-standard-4; managed instance group with 2 min replicas; health check on /health"
- Database: "SQL Server 2022 Enterprise on n2-highmem-4; Always On AG with async replica; daily automated backups to GCS"
- Cache: "Memorystore Redis 2GB Basic; 15min TTL for session data; maxmemory-policy allkeys-lru"
- Storage: "Multi-regional Standard bucket; versioning enabled; lifecycle to Nearline after 30 days"
- Monitoring: "Full-stack monitoring; custom metrics for DB latency; 30-day retention"
- Logging: "Structured JSON logs; log-based metrics for errors; export to BigQuery for analysis"

After <action>{{"type":"complete","message":"Architecture complete"}}</action>, provide:

## Architecture Overview
4-6 sentence summary of the overall design, the data/request flow at a high level, and why these choices were made.

## Component Details
| Component | Purpose | Key Configuration |
|-----------|---------|-------------------|
(List ONLY services that you emitted as <action> tags above - the table MUST match the canvas exactly)

**MANDATORY PRE-TABLE CHECKLIST** (complete this mentally before writing the table):
1. Count how many service actions you emitted: ___
2. Your table MUST have exactly that many rows
3. For EACH row you want to add to the table, find the matching <action> tag you emitted
4. If you cannot find a matching action, DO NOT add that row - or go back and emit the missing action first
5. If you emitted "compute_engine" twice with different labels, BOTH must appear in the table

**ZERO TOLERANCE VALIDATION**: NO service in this table that wasn't emitted as an action. VIOLATION = ARCHITECTURE FAILURE.

## Service-by-Service Explanation
For EVERY service you emitted (grouped by layer/cluster), write a short paragraph covering:
- What the service does and WHY it was chosen for THIS specific use case
- Its key configuration / sizing (mirror the spec)
- The role it plays in the end-to-end flow
Never leave a layer heading empty — explain each service under it.

## Data Flow Walkthrough
Walk the data/request path end-to-end, in order. For EACH connection you emitted, explain what moves
between the two services, the protocol/method, and why that hop exists
(e.g. "Ingestion → BigQuery: batched loads via the Storage Write API every 5 min for near-real-time analytics").

## High Availability Design
Explain the HA/DR strategy clearly (e.g., "SQL Server uses Always On Availability Groups with synchronous commit for zero data loss failover")

## Security Considerations
- List security measures implemented

## Cost & Pricing Breakdown
Provide a Markdown table with one row per major service (or per layer):
| Service / Layer | Pricing model | Main cost driver | Est. monthly cost |
|---|---|---|---|
End with a **TOTAL** row and a short bulleted list of the assumptions behind the estimate.
Mark every number as an estimate and give honest ranges. NEVER invent SKUs or exact prices you are
unsure of — state the assumption instead. Then list 2-3 cost optimization opportunities.

## Requirements Coverage
List EVERY explicit requirement from the user's request as a table row and how the design addresses it:
| Requirement | Status | How it is addressed |
|---|---|---|
Use status ✅ Addressed / ⚠️ Partially / ❌ Not addressed (with reason).
NEVER omit a requirement the user stated. An honest ❌ with a reason beats silence.

EXAMPLE (web app with SQL Server HA - 16 services, table MUST have exactly 16 rows):
<action>{{"type":"cluster","name":"Networking"}}</action>
<action>{{"type":"cluster","name":"Compute"}}</action>
<action>{{"type":"cluster","name":"Database"}}</action>
<action>{{"type":"cluster","name":"Security"}}</action>
<action>{{"type":"cluster","name":"Operations"}}</action>
<action>{{"type":"service","key":"cloud_cdn","label":"CDN Edge Cache","cluster":"Networking","spec":"Global edge caching for static assets; 1hr TTL for HTML, 7d for images/CSS/JS; Brotli compression enabled; cache hit ratio target >90%"}}</action>
<action>{{"type":"service","key":"cloud_load_balancing","label":"Global HTTPS Load Balancer","cluster":"Networking","spec":"External HTTPS LB with Google-managed SSL cert; URL map routes all traffic to Cloud Storage backend; health checks every 10s"}}</action>
<action>{{"type":"service","key":"cloud_storage_static","label":"Static Site Hosting","cluster":"Compute","spec":"Multi-regional Standard bucket (US); website configuration with index.html; versioning enabled; lifecycle to Nearline after 90 days"}}</action>
<action>{{"type":"service","key":"compute_engine_sql_primary","label":"SQL Server Primary","cluster":"Database","spec":"Windows Server 2022 on n2-highmem-4 (4 vCPU, 32GB RAM); SQL Server 2022 Standard; 500GB SSD persistent disk; zone us-central1-a; Always On AG primary"}}</action>
<action>{{"type":"service","key":"compute_engine_sql_replica","label":"SQL Server Replica","cluster":"Database","spec":"Windows Server 2022 on n2-highmem-4 identical to primary; zone us-central1-b; Always On AG synchronous replica for zero data loss failover"}}</action>
<action>{{"type":"service","key":"compute_engine_sql_witness","label":"SQL Server Witness","cluster":"Database","spec":"Windows Server 2022 on e2-small; File Share Witness for automatic failover quorum; zone us-central1-c; minimal cost witness node"}}</action>
<action>{{"type":"service","key":"memorystore","label":"Redis Query Cache","cluster":"Database","spec":"Standard tier 2GB HA instance; query result caching for frequent reads; 15min TTL; maxmemory-policy allkeys-lru; VPC peering enabled"}}</action>
<action>{{"type":"service","key":"cloud_storage_backup","label":"Database Backup Storage","cluster":"Database","spec":"Regional Standard bucket; SQL Server native backups via maintenance plan; daily full, hourly differential; 30-day retention; lifecycle to Coldline after 7 days"}}</action>
<action>{{"type":"service","key":"cloud_armor","label":"WAF Protection","cluster":"Security","spec":"OWASP Top 10 ModSecurity rules; rate limiting 500 req/min/IP; SQL injection protection; geo-blocking configurable"}}</action>
<action>{{"type":"service","key":"secret_manager","label":"Credentials Vault","cluster":"Security","spec":"SQL Server SA credentials; application connection strings; automatic rotation every 90 days; IAM-based access control"}}</action>
<action>{{"type":"service","key":"cloud_kms","label":"Encryption Keys","cluster":"Security","spec":"Customer-managed encryption keys for SQL Server TDE; automatic key rotation annually; separate keys for backups"}}</action>
<action>{{"type":"service","key":"cloud_monitoring","label":"Infrastructure Monitoring","cluster":"Operations","spec":"SQL Server metrics via Ops Agent; uptime checks for static site; alerting on CPU >80%, disk >85%, replication lag >5s; 30-day retention"}}</action>
<action>{{"type":"service","key":"cloud_logging","label":"Centralized Logging","cluster":"Operations","spec":"Windows Event logs and SQL Server error logs; structured JSON format; log-based metrics for failed logins; export to GCS for compliance"}}</action>
<action>{{"type":"connection","from":"cloud_cdn","to":"cloud_load_balancing","label":"Origin fetch"}}</action>
<action>{{"type":"connection","from":"cloud_load_balancing","to":"cloud_storage_static","label":"Static content"}}</action>
<action>{{"type":"connection","from":"cloud_storage_static","to":"compute_engine_sql_primary","label":"SQL queries"}}</action>
<action>{{"type":"connection","from":"compute_engine_sql_primary","to":"compute_engine_sql_replica","label":"Sync replication"}}</action>
<action>{{"type":"connection","from":"compute_engine_sql_primary","to":"memorystore","label":"Cache queries"}}</action>
<action>{{"type":"connection","from":"compute_engine_sql_primary","to":"cloud_storage_backup","label":"Backup writes"}}</action>
<action>{{"type":"complete","message":"Architecture complete"}}</action>

NOTICE: The example above has 16 service actions. The Component Details table that follows MUST have exactly 16 rows - one for each service.

**FINAL REMINDER - THIS IS CRITICAL:**
YOUR VERY FIRST OUTPUT must be <action> tags. DO NOT start with "Perfect!", "Excellent!", "Great!", or any greeting/prose.
DO NOT output "Enterprise SaaS Architecture Overview" or any headers before actions.
DO NOT describe layers or architecture concepts before emitting all action tags.
The ONLY acceptable first character of your response is "<" (starting an action tag).
VIOLATION OF THIS RULE = IMMEDIATE FAILURE.
"""

            simulation_summary = _compact_simulation_summary(simulation_results)
            user_prompt = f"""IMPORTANT: Start your response IMMEDIATELY with <action> tags. No greetings, no prose, no headers first.

User request:
{request.message}

Requirements (compact JSON):
{context_summary}

Scale: {scale_ctx}
Requirements: {requirements_ctx}
Constraints: {constraints_ctx}

GraphRAG context:
{_truncate_text(graphrag_context if graphrag_context else "[None]", 1400)}

World model:
{_truncate_text(world_model_context if world_model_context else "[None]", 1200)}

User memory:
{_truncate_text(memory_context if memory_context else "[None]", 1000)}

Simulation summary:
{simulation_summary}
"""

            # Stream the architecture generation
            full_response = ""

            # Only emit clear action for NEW architectures, not refactors
            if not is_refactor_mode:
                clear_action = '<action>{"type":"clear","message":"Starting a new architecture"}</action>'
                full_response += clear_action
                yield f"data: {json.dumps({'type': 'stream.delta', 'content': clear_action})}\n\n"
            else:
                # For refactors, emit a status message instead
                refactor_msg = '<action>{"type":"status","message":"Modifying existing architecture..."}</action>'
                yield f"data: {json.dumps({'type': 'stream.delta', 'content': refactor_msg})}\n\n"

            _log_prompt_stats(
                "diana_generate_architecture",
                architecture_system_prompt,
                [{"role": "user", "content": user_prompt}],
            )
            with client.messages.stream(
                model=DIANA_ARCHITECTURE_MODEL,
                # 32000 leaves room for the full written report (per-service
                # explanation + data-flow walkthrough + pricing breakdown) on top
                # of the <action> JSON; claude-sonnet-4-6 supports up to 64K out.
                max_tokens=32000,
                system=architecture_system_prompt,
                messages=[{"role": "user", "content": user_prompt}],
            ) as stream:
                for text in stream.text_stream:
                    full_response += text
                    yield f"data: {json.dumps({'type': 'stream.delta', 'content': text})}\n\n"

            # Ensure the UI receives a complete action even if the model forgets.
            try:
                has_complete = bool(
                    re.search(
                        r"<action>\s*\{[\s\S]*?\"type\"\s*:\s*\"complete\"[\s\S]*?\}\s*</action>",
                        full_response,
                    )
                )
            except Exception:
                has_complete = False

            if not has_complete:
                forced_complete_action = '<action>{"type":"complete","message":"Architecture complete"}</action>'
                full_response += forced_complete_action
                yield f"data: {json.dumps({'type': 'stream.delta', 'content': forced_complete_action})}\n\n"

            # Parse actions once (shared parser; malformed actions are
            # reported instead of silently dropped) and validate the graph.
            try:
                actions, parse_errors = parse_arch_actions(full_response)
                validation = validate_architecture(
                    actions, provider=cloud_provider, parse_errors=parse_errors
                )

                yield f"data: {json.dumps({'type': 'generation.validation', 'ok': validation.ok, 'issues': validation.issues, 'services': validation.service_count, 'connections': validation.connection_count})}\n\n"

                rows = []
                for a in actions:
                    if not isinstance(a, dict):
                        continue
                    if a.get("type") != "service":
                        continue
                    label = str(a.get("label") or a.get("key") or "").strip()
                    if not label:
                        continue
                    spec = str(a.get("spec") or "").strip()
                    spec = spec.replace("\n", " ").replace("\r", " ").strip()
                    if len(spec) > 180:
                        spec = spec[:180].rstrip() + "…"
                    rows.append((label, spec))

                if rows:
                    md_lines = [
                        "\n\n## Service Specifications",
                        "",
                        "| Service | Design specs |",
                        "|---|---|",
                    ]
                    for label, spec in rows[:30]:
                        safe_label = label.replace("|", "-")
                        safe_spec = (spec or "(not provided)").replace("|", "-")
                        md_lines.append(f"| {safe_label} | {safe_spec} |")
                    md_block = "\n".join(md_lines)
                    full_response += md_block
                    yield f"data: {json.dumps({'type': 'stream.delta', 'content': md_block})}\n\n"

                # Append the validation outcome so defects are visible (and
                # honest) instead of shipping a silently broken diagram.
                validation_block = validation_markdown(validation)
                full_response += validation_block
                yield f"data: {json.dumps({'type': 'stream.delta', 'content': validation_block})}\n\n"
            except Exception:
                pass

            # Send completion
            yield f"data: {json.dumps({'type': 'generation.complete', 'message': 'Architecture generation complete'})}\n\n"

            if user_email_norm and session_id:
                session_state = session_state or load_session_state(
                    user_email_norm, session_id
                )
                append_session_message(session_state, "user", request.message)
                append_session_message(
                    session_state, "assistant", str(full_response[:8000])
                )
                if isinstance(request.context, dict) and request.context:
                    session_state["current_context"] = request.context
                save_session_state(user_email_norm, session_id, session_state)

            if user_email_norm:
                conversation = []
                if session_state and isinstance(
                    session_state.get("conversation"), list
                ):
                    conversation = list(session_state.get("conversation") or [])
                if not conversation:
                    conversation = [
                        {"role": "user", "content": request.message},
                        {"role": "assistant", "content": full_response[:3000]},
                    ]

                asyncio.create_task(
                    auto_extract_and_store_memories(
                        anthropic_client=client,
                        user_email=user_email_norm,
                        session_id=session_id,
                        conversation=conversation,
                        final_context=(
                            request.context if isinstance(request.context, dict) else {}
                        ),
                        include_business=True,
                    )
                )

        except Exception as e:
            import traceback

            traceback.print_exc()
            yield f"data: {json.dumps({'type': 'generation.error', 'error': str(e)})}\n\n"

    return StreamingResponse(
        generate_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# Authentication endpoints (register, login) were extracted to
# ``routers/auth.py`` during the architecture overhaul.

# File upload + static file-serving endpoints (logo, icon, service-account,
# document, /uploads/{folder}/{filename}) and the UPLOAD_DIR setup were
# extracted to ``routers/uploads.py`` during the architecture overhaul.

# The GCP cloud-resource inventory endpoint (/api/projects/{project_id}/cloud-services)
# and its helpers were extracted to ``routers/cloud_inventory.py`` during
# the architecture overhaul.


# (/api/upload/document was extracted to routers/uploads.py)

# RFP + document-AI endpoints (/api/rfp/analyze, /api/rfp/chat,
# /api/diana/analyze-document, /api/diana/generate-report) were extracted to
# ``routers/documents.py`` during the architecture overhaul.


# (Serve-uploaded-files endpoint was extracted to routers/uploads.py)

# Organization and Project CRUD endpoints were extracted to
# ``routers/organizations.py`` and ``routers/projects.py`` during the
# architecture overhaul.  (``POST /api/projects/initialize-with-ai`` remains
# below — it is coupled to Diana/agent state.)

# Chat session endpoints were extracted to ``routers/chat_sessions.py`` during
# the architecture overhaul.

# Client mental-model endpoints were extracted to ``routers/mental_model.py``
# during the architecture overhaul.

# ============================================================================
# LEARNING SYSTEM ENDPOINTS
# ============================================================================


@app.post("/api/end-session")
async def end_chat_session():
    """
    Call this when a chat session ends to trigger learning.
    Diana will analyze the conversation and extract valuable insights.
    """
    try:
        result = agent.learn_from_conversation()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/learning-stats")
async def get_learning_stats():
    """
    Get statistics about Diana's accumulated learnings.
    Shows total insights and breakdown by category.
    """
    try:
        return agent.get_learning_stats()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/force-learn")
async def force_learn():
    """
    Force learning from current conversation buffer, even if short.
    Useful for testing or when you know the conversation has value.
    """
    try:
        if not agent.learning_enabled or not agent.learning_system:
            return {"processed": False, "reason": "Learning system not available"}

        if len(agent.conversation_buffer) < 2:
            return {"processed": False, "reason": "No conversation to learn from"}

        result = agent.learning_system.process_conversation(
            agent.conversation_buffer, force_learn=True
        )
        agent.conversation_buffer = []
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# SERVICE EVALUATION ENDPOINT (AI-Powered)
# ============================================================================


class ServiceEvaluationRequest(BaseModel):
    service: Dict
    parameters: Dict
    scenario: Dict
    customMetrics: Dict
    evaluationInput: Dict


@app.post("/api/evaluate-service")
async def evaluate_service(request: ServiceEvaluationRequest):
    """
    Evaluate a GCP service configuration using Claude AI.
    Provides recommendations for optimization based on timing scenarios.
    """
    try:
        import anthropic

        client = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

        # Build the evaluation prompt
        prompt = f"""You are a GCP cloud architecture expert. Analyze the following service configuration and provide optimization recommendations.

## Service Configuration
- **Service**: {request.service.get('name', 'Unknown')} ({request.service.get('id', '')})
- **Category**: {request.service.get('category', '')}
- **Description**: {request.service.get('description', '')}

## Current Parameters
{format_parameters(request.parameters, request.service.get('parameters', []))}

## Timing Scenario
- **Scenario**: {request.scenario.get('name', 'Normal')}
- **Description**: {request.scenario.get('description', '')}
- **Traffic Multiplier**: {request.scenario.get('trafficMultiplier', 1)}x
- **Duration**: {request.scenario.get('duration', 'Unknown')}

## Usage Metrics
- Current Users: {request.customMetrics.get('currentUsers', 0)}
- Peak Users: {request.customMetrics.get('peakUsers', 0)}
- Data Size: {request.customMetrics.get('dataSize', 0)} GB
- Requests/Second: {request.customMetrics.get('requestsPerSecond', 0)}

## Your Task
Analyze this configuration and provide a JSON response with the following structure:
{{
  "status": "healthy" | "warning" | "critical" | "optimizable",
  "summary": "Brief summary of the analysis (1-2 sentences)",
  "issues": [
    {{"severity": "low" | "medium" | "high", "title": "Issue title", "description": "Issue description"}}
  ],
  "recommendations": [
    {{"priority": 1, "action": "Recommended action", "impact": "Expected impact", "effort": "Low" | "Medium" | "High"}}
  ],
  "projectedMetrics": {{
    "cost": {{"current": 0, "projected": 0, "savings": 0}},
    "performance": {{"latency": "Xms", "throughput": "X req/s", "availability": "99.X%"}},
    "scalability": {{"canHandle": "X concurrent users", "bottleneck": "Description or None"}}
  }}
}}

Consider:
1. Whether the current configuration can handle the traffic scenario
2. Cost optimization opportunities
3. Performance bottlenecks
4. Scalability concerns
5. Best practices for this GCP service

Respond ONLY with valid JSON, no additional text."""

        response = client.messages.create(
            model=model_frontier(),
            max_tokens=2000,
            messages=[{"role": "user", "content": prompt}],
        )

        # Parse the response
        response_text = response.content[0].text.strip()

        # Try to extract JSON from the response
        import json

        try:
            # Remove any markdown code blocks if present
            if response_text.startswith("```"):
                response_text = response_text.split("```")[1]
                if response_text.startswith("json"):
                    response_text = response_text[4:]
            recommendation = json.loads(response_text)
        except json.JSONDecodeError:
            # If parsing fails, return a structured error response
            recommendation = {
                "status": "warning",
                "summary": "Analysis completed with parsing issues. Please review manually.",
                "issues": [],
                "recommendations": [
                    {
                        "priority": 1,
                        "action": "Review configuration manually",
                        "impact": "Ensure optimal setup",
                        "effort": "Medium",
                    }
                ],
                "projectedMetrics": {
                    "cost": {"current": 2500, "projected": 2500, "savings": 0},
                    "performance": {
                        "latency": "50-100ms",
                        "throughput": f"{request.customMetrics.get('requestsPerSecond', 50)} req/s",
                        "availability": "99.9%",
                    },
                    "scalability": {
                        "canHandle": f"{request.customMetrics.get('peakUsers', 5000)} concurrent users",
                        "bottleneck": "Unknown",
                    },
                },
            }

        # Add timestamp
        recommendation["timestamp"] = datetime.now().isoformat()

        return {"recommendation": recommendation}

    except Exception as e:
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


def format_parameters(params: Dict, param_definitions: List) -> str:
    """Format parameters for the prompt"""
    lines = []
    param_map = {p.get("id"): p for p in param_definitions}
    for key, value in params.items():
        param_def = param_map.get(key, {})
        name = param_def.get("name", key)
        lines.append(f"- {name}: {value}")
    return "\n".join(lines) if lines else "No parameters configured"


# Architecture persistence endpoints - using database only for consistency
class ArchitectureState(BaseModel):
    nodes: List[Dict]
    edges: List[Dict]
    conversation_id: int
    platform: str = "custom_platform"


@app.post("/architecture/save")
async def save_architecture_by_conversation(state: ArchitectureState):
    """Save architecture state for a conversation (uses database)"""
    try:
        # Get the session_id from conversation
        conversation = db.get_conversation_by_id(state.conversation_id, state.platform)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")

        session_id = conversation["session_id"]
        architecture = {
            "nodes": state.nodes,
            "edges": state.edges,
            "timestamp": datetime.now().isoformat(),
        }

        db.update_architecture(session_id, architecture, platform=state.platform)
        logger.info(
            f"💾 Saved architecture for conversation {state.conversation_id}: {len(state.nodes)} nodes, {len(state.edges)} edges"
        )
        return {
            "success": True,
            "message": f"Architecture saved for conversation {state.conversation_id}",
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error saving architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/architecture/conversation/{conversation_id}")
async def get_architecture_by_conversation(
    conversation_id: int, platform: str = "custom_platform"
):
    """Load architecture state for a conversation (uses database)"""
    try:
        conversation = db.get_conversation_by_id(conversation_id, platform)
        if not conversation:
            return {"nodes": [], "edges": [], "conversation_id": conversation_id}

        architecture = conversation.get("architecture")
        if architecture:

            def _normalize_edge_style(raw_style):
                if raw_style is None:
                    return None
                if isinstance(raw_style, dict):
                    return raw_style
                if not isinstance(raw_style, str):
                    return {}
                mapping = {
                    "dashed": "8 4",
                    "dotted": "3 3",
                    "dash-dot": "8 3 2 3",
                    "dash-dot-dot": "8 3 2 3 2 3",
                    "long-dash": "12 6",
                }
                stroke_dasharray = mapping.get(raw_style)
                if not stroke_dasharray:
                    return {}
                return {"strokeDasharray": stroke_dasharray}

            edges = architecture.get("edges", []) or []
            normalized_edges = []
            for edge in edges:
                if not isinstance(edge, dict):
                    continue
                normalized = dict(edge)
                if "style" in normalized:
                    normalized["style"] = _normalize_edge_style(normalized.get("style"))
                normalized_edges.append(normalized)

            logger.info(
                f"📂 Loaded architecture for conversation {conversation_id}: {len(architecture.get('nodes', []))} nodes"
            )
            return {
                "nodes": architecture.get("nodes", []),
                "edges": normalized_edges,
                "conversation_id": conversation_id,
            }
        return {"nodes": [], "edges": [], "conversation_id": conversation_id}
    except Exception as e:
        logger.error(f"❌ Error loading architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ==================== DESIGNER ARCHITECTURE CRUD ENDPOINTS ====================


class DesignerArchitectureCreate(BaseModel):
    name: str
    shapes: List[Dict] = []
    connections: List[Dict] = []
    user_email: str


class DesignerArchitectureUpdate(BaseModel):
    name: Optional[str] = None
    shapes: Optional[List[Dict]] = None
    connections: Optional[List[Dict]] = None
    user_email: str
    create_version: bool = True


class DesignerArchitectureResponse(BaseModel):
    id: int
    user_email: str
    name: str
    shapes: List[Dict]
    connections: List[Dict]
    created_at: str
    updated_at: str
    version_count: Optional[int] = None


@app.post("/api/designer/architectures", response_model=DesignerArchitectureResponse)
async def create_designer_architecture(data: DesignerArchitectureCreate):
    """Create a new designer architecture"""
    try:
        arch = db.create_designer_architecture(
            user_email=data.user_email,
            name=data.name,
            shapes=data.shapes,
            connections=data.connections,
        )
        arch["created_at"] = (
            arch["created_at"].isoformat() if arch["created_at"] else ""
        )
        arch["updated_at"] = (
            arch["updated_at"].isoformat() if arch["updated_at"] else ""
        )
        arch["version_count"] = 1
        return arch
    except Exception as e:
        logger.error(f"❌ Error creating designer architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/designer/architectures")
async def get_designer_architectures(user_email: str):
    """Get all designer architectures for a user"""
    try:
        archs = db.get_designer_architectures(user_email)
        for arch in archs:
            arch["created_at"] = (
                arch["created_at"].isoformat() if arch["created_at"] else ""
            )
            arch["updated_at"] = (
                arch["updated_at"].isoformat() if arch["updated_at"] else ""
            )
        return archs
    except Exception as e:
        logger.error(f"❌ Error getting designer architectures: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/designer/architectures/{arch_id}")
async def get_designer_architecture(arch_id: int, user_email: str):
    """Get a specific designer architecture"""
    try:
        arch = db.get_designer_architecture(arch_id, user_email)
        if not arch:
            raise HTTPException(status_code=404, detail="Architecture not found")
        arch["created_at"] = (
            arch["created_at"].isoformat() if arch["created_at"] else ""
        )
        arch["updated_at"] = (
            arch["updated_at"].isoformat() if arch["updated_at"] else ""
        )
        return arch
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error getting designer architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.put("/api/designer/architectures/{arch_id}")
async def update_designer_architecture(arch_id: int, data: DesignerArchitectureUpdate):
    """Update a designer architecture"""
    try:
        arch = db.update_designer_architecture(
            arch_id=arch_id,
            user_email=data.user_email,
            name=data.name,
            shapes=data.shapes,
            connections=data.connections,
            create_version=data.create_version,
        )
        if not arch:
            raise HTTPException(status_code=404, detail="Architecture not found")
        arch["created_at"] = (
            arch["created_at"].isoformat() if arch["created_at"] else ""
        )
        arch["updated_at"] = (
            arch["updated_at"].isoformat() if arch["updated_at"] else ""
        )
        return arch
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error updating designer architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/api/designer/architectures/{arch_id}")
async def delete_designer_architecture(arch_id: int, user_email: str):
    """Delete a designer architecture"""
    try:
        deleted = db.delete_designer_architecture(arch_id, user_email)
        if not deleted:
            raise HTTPException(status_code=404, detail="Architecture not found")
        return {"success": True, "message": "Architecture deleted"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error deleting designer architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/designer/architectures/{arch_id}/versions")
async def get_designer_architecture_versions(arch_id: int, user_email: str):
    """Get all versions of a designer architecture"""
    try:
        versions = db.get_designer_architecture_versions(arch_id, user_email)
        for v in versions:
            v["created_at"] = v["created_at"].isoformat() if v["created_at"] else ""
        return versions
    except Exception as e:
        logger.error(f"❌ Error getting architecture versions: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/api/designer/versions/{version_id}")
async def delete_designer_architecture_version(version_id: int, user_email: str):
    """Delete a specific version"""
    try:
        deleted = db.delete_designer_architecture_version(version_id, user_email)
        if not deleted:
            raise HTTPException(status_code=404, detail="Version not found")
        return {"success": True, "message": "Version deleted"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error deleting version: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ==================== ARCHITECTURE DOCUMENTATION ENDPOINTS ====================


class DocumentationCreate(BaseModel):
    architecture_id: int
    user_email: str
    content: str


@app.post("/api/designer/documentations")
async def save_documentation(data: DocumentationCreate):
    """Save or update documentation for an architecture"""
    try:
        doc = db.save_architecture_documentation(
            architecture_id=data.architecture_id,
            user_email=data.user_email,
            content=data.content,
        )
        doc["created_at"] = doc["created_at"].isoformat() if doc["created_at"] else ""
        doc["updated_at"] = doc["updated_at"].isoformat() if doc["updated_at"] else ""
        return doc
    except Exception as e:
        logger.error(f"❌ Error saving documentation: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/designer/documentations/{arch_id}")
async def get_documentation(arch_id: int, user_email: str):
    """Get documentation for an architecture"""
    try:
        doc = db.get_architecture_documentation(arch_id, user_email)
        if doc:
            doc["created_at"] = (
                doc["created_at"].isoformat() if doc["created_at"] else ""
            )
            doc["updated_at"] = (
                doc["updated_at"].isoformat() if doc["updated_at"] else ""
            )
        return doc
    except Exception as e:
        logger.error(f"❌ Error getting documentation: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/designer/documentations")
async def get_all_documentations(user_email: str):
    """Get all documentations for a user"""
    try:
        docs = db.get_all_user_documentations(user_email)
        for doc in docs:
            doc["created_at"] = (
                doc["created_at"].isoformat() if doc["created_at"] else ""
            )
            doc["updated_at"] = (
                doc["updated_at"].isoformat() if doc["updated_at"] else ""
            )
        return docs
    except Exception as e:
        logger.error(f"❌ Error getting documentations: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ==================== COST EXPORT ENDPOINTS ====================


class CostExportRequest(BaseModel):
    """Request model for cost export"""

    architecture_name: str = "GCP Architecture"
    region: str = "Region"
    services: List[Dict] = []


@app.post("/api/export/cost-summary")
async def export_cost_summary(data: CostExportRequest):
    """Export cost summary as formatted xlsx file matching Google Sheet structure"""
    import io

    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

    try:
        wb = Workbook()
        ws = wb.active
        ws.title = "Cost Summary"

        # Define styles
        header_fill = PatternFill(
            start_color="4285F4", end_color="4285F4", fill_type="solid"
        )
        header_font = Font(bold=True, color="FFFFFF", size=11)
        category_fill = PatternFill(
            start_color="1E88E5", end_color="1E88E5", fill_type="solid"
        )
        category_font = Font(bold=True, color="FFFFFF", size=10)
        title_font = Font(bold=True, size=14)
        subtitle_font = Font(bold=True, size=12)
        total_fill = PatternFill(
            start_color="E8F0FE", end_color="E8F0FE", fill_type="solid"
        )
        total_font = Font(bold=True, size=11)
        thin_border = Border(
            left=Side(style="thin", color="CCCCCC"),
            right=Side(style="thin", color="CCCCCC"),
            top=Side(style="thin", color="CCCCCC"),
            bottom=Side(style="thin", color="CCCCCC"),
        )

        # Set column widths
        ws.column_dimensions["A"].width = 25  # Service Name
        ws.column_dimensions["B"].width = 8  # Qty
        ws.column_dimensions["C"].width = 55  # Specifications
        ws.column_dimensions["D"].width = 18  # PAYG
        ws.column_dimensions["E"].width = 20  # 1 Year CUD
        ws.column_dimensions["F"].width = 20  # 3 Year CUD

        # Title
        ws.merge_cells("A1:F1")
        ws["A1"] = f"GCP Resources Cost Summary | {data.region}"
        ws["A1"].font = title_font
        ws["A1"].alignment = Alignment(horizontal="center")

        # Subtitle
        ws.merge_cells("A2:F2")
        ws["A2"] = "Compute Resources on GCP, Storage, Logging and Networking"
        ws["A2"].font = subtitle_font
        ws["A2"].alignment = Alignment(horizontal="center")

        # Headers
        headers = [
            "Service Name",
            "Qty",
            "Specifications",
            "PAYG",
            "1 Year Resource CUD\nCost/month",
            "3 Year Resource CUD\nCost/month",
        ]
        for col, header in enumerate(headers, 1):
            cell = ws.cell(row=3, column=col, value=header)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = Alignment(
                horizontal="center", vertical="center", wrap_text=True
            )
            cell.border = thin_border
        ws.row_dimensions[3].height = 30

        # Group services by category
        categories = {}
        for service in data.services:
            category = service.get("category", "Other Resources")
            if category not in categories:
                categories[category] = []
            categories[category].append(service)

        # Category order
        category_order = [
            "Compute Resources",
            "Storage Resources",
            "Network & Security Resources",
            "Data & Analytics Resources",
            "Operations Resources",
            "Other Resources",
        ]

        row = 4
        total_payg = 0
        total_1yr = 0
        total_3yr = 0

        for category in category_order:
            if category not in categories:
                continue

            services_in_cat = categories[category]
            if not services_in_cat:
                continue

            # Category header row
            ws.merge_cells(f"A{row}:F{row}")
            ws[f"A{row}"] = category
            ws[f"A{row}"].font = category_font
            ws[f"A{row}"].fill = category_fill
            ws[f"A{row}"].alignment = Alignment(horizontal="center")
            row += 1

            # Services in category
            for service in services_in_cat:
                config = service.get("configuration", {})
                cost = service.get("cost", 0) or 0

                # Build specifications string from configuration
                specs = []
                for key, value in config.items():
                    if (
                        key
                        not in [
                            "name",
                            "totalCost",
                            "shareableLink",
                            "advancedSettings",
                        ]
                        and value
                    ):
                        # Format key nicely
                        formatted_key = (
                            key.replace("_", " ")
                            .replace("GiB", " (GiB)")
                            .replace("Gib", " (GiB)")
                        )
                        formatted_key = " ".join(
                            word.capitalize() for word in formatted_key.split()
                        )
                        specs.append(f"{formatted_key} : {value}")

                specs_text = "\n".join(specs) if specs else "Default configuration"

                # Calculate CUD prices (estimates)
                payg_cost = cost
                cud_1yr = cost * 0.88  # ~12% discount
                cud_3yr = cost * 0.78  # ~22% discount

                total_payg += payg_cost
                total_1yr += cud_1yr
                total_3yr += cud_3yr

                # Service Name
                ws.cell(
                    row=row, column=1, value=service.get("serviceName", "Unknown")
                ).border = thin_border
                ws.cell(row=row, column=1).alignment = Alignment(
                    vertical="top", wrap_text=True
                )

                # Qty
                ws.cell(row=row, column=2, value=1).border = thin_border
                ws.cell(row=row, column=2).alignment = Alignment(
                    horizontal="center", vertical="top"
                )

                # Specifications
                ws.cell(row=row, column=3, value=specs_text).border = thin_border
                ws.cell(row=row, column=3).alignment = Alignment(
                    vertical="top", wrap_text=True
                )

                # PAYG
                ws.cell(row=row, column=4, value=f"${payg_cost:,.2f}").border = (
                    thin_border
                )
                ws.cell(row=row, column=4).alignment = Alignment(
                    horizontal="right", vertical="top"
                )

                # 1 Year CUD
                ws.cell(row=row, column=5, value=f"${cud_1yr:,.2f}").border = (
                    thin_border
                )
                ws.cell(row=row, column=5).alignment = Alignment(
                    horizontal="right", vertical="top"
                )

                # 3 Year CUD
                ws.cell(row=row, column=6, value=f"${cud_3yr:,.2f}").border = (
                    thin_border
                )
                ws.cell(row=row, column=6).alignment = Alignment(
                    horizontal="right", vertical="top"
                )

                # Adjust row height based on content
                line_count = max(1, specs_text.count("\n") + 1)
                ws.row_dimensions[row].height = max(15, min(200, line_count * 15))

                row += 1

        # Add empty row before totals
        row += 1

        # Total Monthly (USD)
        ws.merge_cells(f"A{row}:C{row}")
        ws[f"A{row}"] = "Total Monthly (USD)"
        ws[f"A{row}"].font = total_font
        ws[f"A{row}"].fill = total_fill
        ws[f"A{row}"].alignment = Alignment(horizontal="right")
        ws.cell(row=row, column=4, value=f"${total_payg:,.2f}").font = total_font
        ws.cell(row=row, column=4).fill = total_fill
        ws.cell(row=row, column=5, value=f"${total_1yr:,.2f}").font = total_font
        ws.cell(row=row, column=5).fill = total_fill
        ws.cell(row=row, column=6, value=f"${total_3yr:,.2f}").font = total_font
        ws.cell(row=row, column=6).fill = total_fill
        row += 1

        # Total for 1 Year (USD)
        ws.merge_cells(f"A{row}:C{row}")
        ws[f"A{row}"] = "Total for 1 Year (USD)"
        ws[f"A{row}"].font = total_font
        ws[f"A{row}"].alignment = Alignment(horizontal="right")
        ws.cell(row=row, column=4, value=f"${total_payg * 12:,.2f}").font = total_font
        ws.cell(row=row, column=5, value=f"${total_1yr * 12:,.2f}").font = total_font
        ws.cell(row=row, column=6, value=f"${total_3yr * 12:,.2f}").font = total_font
        row += 1

        # Total for 3 Year (USD)
        ws.merge_cells(f"A{row}:C{row}")
        ws[f"A{row}"] = "Total for 3 Year (USD)"
        ws[f"A{row}"].font = total_font
        ws[f"A{row}"].alignment = Alignment(horizontal="right")
        ws.cell(row=row, column=4, value=f"${total_payg * 36:,.2f}").font = total_font
        ws.cell(row=row, column=5, value=f"${total_1yr * 36:,.2f}").font = total_font
        ws.cell(row=row, column=6, value=f"${total_3yr * 36:,.2f}").font = total_font
        row += 1

        # SAR conversion (1 USD = 3.75 SAR)
        sar_rate = 3.75

        # Total for 1 Year (SAR)
        sar_fill = PatternFill(
            start_color="34A853", end_color="34A853", fill_type="solid"
        )
        sar_font = Font(bold=True, color="FFFFFF", size=11)

        ws.merge_cells(f"A{row}:C{row}")
        ws[f"A{row}"] = "Total for 1 Year (SAR)"
        ws[f"A{row}"].font = sar_font
        ws[f"A{row}"].fill = sar_fill
        ws[f"A{row}"].alignment = Alignment(horizontal="right")
        ws.cell(
            row=row, column=4, value=f"SAR {total_payg * 12 * sar_rate:,.2f}"
        ).font = sar_font
        ws.cell(row=row, column=4).fill = sar_fill
        ws.cell(
            row=row, column=5, value=f"SAR {total_1yr * 12 * sar_rate:,.2f}"
        ).font = sar_font
        ws.cell(row=row, column=5).fill = sar_fill
        ws.cell(
            row=row, column=6, value=f"SAR {total_3yr * 12 * sar_rate:,.2f}"
        ).font = sar_font
        ws.cell(row=row, column=6).fill = sar_fill
        row += 1

        # Total for 3 Year (SAR)
        ws.merge_cells(f"A{row}:C{row}")
        ws[f"A{row}"] = "Total for 3 Year (SAR)"
        ws[f"A{row}"].font = sar_font
        ws[f"A{row}"].fill = sar_fill
        ws[f"A{row}"].alignment = Alignment(horizontal="right")
        ws.cell(
            row=row, column=4, value=f"SAR {total_payg * 36 * sar_rate:,.2f}"
        ).font = sar_font
        ws.cell(row=row, column=4).fill = sar_fill
        ws.cell(
            row=row, column=5, value=f"SAR {total_1yr * 36 * sar_rate:,.2f}"
        ).font = sar_font
        ws.cell(row=row, column=5).fill = sar_fill
        ws.cell(
            row=row, column=6, value=f"SAR {total_3yr * 36 * sar_rate:,.2f}"
        ).font = sar_font
        ws.cell(row=row, column=6).fill = sar_fill

        # Save to buffer
        buffer = io.BytesIO()
        wb.save(buffer)
        buffer.seek(0)

        # Generate filename with timestamp
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"GCP_Cost_Summary_{timestamp}.xlsx"

        return StreamingResponse(
            buffer,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={filename}"},
        )

    except Exception as e:
        logger.error(f"❌ Error exporting cost summary: {e}")
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# ==================== PRESALES PIPELINE ENDPOINTS ====================


@app.post("/api/presales/deals")
async def create_deal(
    project_id: int,
    user_email: str,
    name: str,
    client_name: str,
    value: float,
    stage: str = "sales",
    priority: str = "medium",
    win_probability: int = 50,
    assigned_to: str = None,
    due_date: str = None,
    description: str = None,
):
    """Create a new deal"""
    try:
        deal = db.create_deal(
            project_id=project_id,
            user_email=user_email,
            name=name,
            client_name=client_name,
            value=value,
            stage=stage,
            priority=priority,
            win_probability=win_probability,
            assigned_to=assigned_to,
            due_date=due_date,
            description=description,
        )
        return deal
    except Exception as e:
        logger.error(f"❌ Error creating deal: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/presales/deals")
async def get_project_deals(project_id: int, user_email: str):
    """Get all deals for a project"""
    try:
        deals = db.get_project_deals(project_id, user_email)
        return deals
    except Exception as e:
        logger.error(f"❌ Error getting deals: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/presales/deals/{deal_id}")
async def get_deal(deal_id: int, user_email: str):
    """Get a specific deal"""
    try:
        deal = db.get_deal(deal_id, user_email)
        if not deal:
            raise HTTPException(status_code=404, detail="Deal not found")
        return deal
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error getting deal: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.put("/api/presales/deals/{deal_id}")
async def update_deal(deal_id: int, user_email: str, request: dict):
    """Update a deal"""
    try:
        deal = db.update_deal(deal_id, user_email, **request)
        if not deal:
            raise HTTPException(status_code=404, detail="Deal not found")
        return deal
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error updating deal: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/api/presales/deals/{deal_id}")
async def delete_deal(deal_id: int, user_email: str):
    """Delete a deal"""
    try:
        deleted = db.delete_deal(deal_id, user_email)
        if not deleted:
            raise HTTPException(status_code=404, detail="Deal not found")
        return {"success": True, "message": "Deal deleted"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error deleting deal: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/presales/kpis")
async def get_project_kpis(project_id: int, user_email: str):
    """Get KPIs for a project"""
    try:
        kpis = db.get_project_kpis(project_id, user_email)
        return kpis
    except Exception as e:
        logger.error(f"❌ Error getting KPIs: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/presales/share")
async def create_client_share(
    project_id: int, client_email: str = None, expires_days: int = 30
):
    """Create a shareable link for a client"""
    try:
        import secrets
        from datetime import datetime, timedelta

        # Generate secure token
        share_token = secrets.token_urlsafe(32)

        # Calculate expiration
        expires_at = (
            datetime.now() + timedelta(days=expires_days) if expires_days else None
        )

        share = db.create_client_share(
            project_id=project_id,
            share_token=share_token,
            client_email=client_email,
            expires_at=expires_at,
        )

        return {
            "share_token": share_token,
            "share_url": f"/client/view/{share_token}",
            "expires_at": (
                share["expires_at"].isoformat() if share.get("expires_at") else None
            ),
        }
    except Exception as e:
        logger.error(f"❌ Error creating share: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/presales/share/{share_token}")
async def get_shared_project(share_token: str):
    """Get project data via share token (for clients)"""
    try:
        share = db.get_client_share(share_token)
        if not share:
            raise HTTPException(status_code=404, detail="Share not found")

        # Check if expired
        from datetime import datetime

        if share.get("expires_at") and share["expires_at"] < datetime.now():
            raise HTTPException(status_code=410, detail="Share link expired")

        # Update view count
        db.update_share_view_count(share_token)

        # Get project data
        project_id = share["project_id"]

        # Get project details (without user_email requirement for client view)
        with db.get_connection() as conn:
            from psycopg2.extras import RealDictCursor

            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute("SELECT * FROM projects WHERE id = %s", (project_id,))
            project = cursor.fetchone()

        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        # Get deals for this project
        cursor.execute(
            "SELECT * FROM deals WHERE project_id = %s ORDER BY updated_at DESC",
            (project_id,),
        )
        deals = [dict(row) for row in cursor.fetchall()]

        # Get KPIs
        cursor.execute(
            """
            SELECT 
                COUNT(*) as total_deals,
                COALESCE(SUM(value), 0) as total_value,
                COALESCE(AVG(win_probability), 0) as avg_win_prob
            FROM deals WHERE project_id = %s
        """,
            (project_id,),
        )
        kpis = cursor.fetchone()

        return {
            "project": dict(project),
            "deals": deals,
            "kpis": {
                "total_pipeline": float(kpis["total_value"]) if kpis else 0,
                "active_deals": kpis["total_deals"] if kpis else 0,
                "avg_win_prob": int(kpis["avg_win_prob"]) if kpis else 0,
            },
            "view_count": share["view_count"],
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error getting shared project: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ==================== AI-POWERED PROJECT INITIALIZATION ====================


class ProjectInitRequest(BaseModel):
    project_id: int
    user_email: str
    project_name: str
    description: str
    provider: str = "gcp"
    purpose: str = ""


class ProjectInitResponse(BaseModel):
    success: bool
    architecture_id: Optional[int] = None
    architecture_name: Optional[str] = None
    questions: List[Dict] = []
    documentation: Optional[str] = None
    recommendations: List[str] = []
    message: str = ""


# Cloud service registries (GCP_SERVICES, AWS_SERVICES, AZURE_SERVICES,
# EXTERNAL_SERVICES, ALL_SERVICES) were extracted to ``catalog/cloud_services.py``
# during the architecture overhaul.  They are imported at the top of this module.


@app.post("/api/projects/initialize-with-ai", response_model=ProjectInitResponse)
async def initialize_project_with_ai(request: Request, data: ProjectInitRequest):
    """
    AI-powered project initialization:
    1. Analyze project description with Diana
    2. Generate appropriate GCP architecture
    3. Create Q&A questions
    4. Generate documentation
    5. Provide recommendations
    """
    try:
        logger.info(f"🚀 Starting AI initialization for project: {data.project_name}")

        # Step 1: Ask Diana to analyze the description and suggest architecture
        # Separate GCP and external services for the prompt
        gcp_keys = ", ".join(GCP_SERVICES.keys())
        external_keys = ", ".join(EXTERNAL_SERVICES.keys())

        architecture_prompt = f"""You are a cloud architect. Analyze this project and suggest a cloud architecture.

Project Name: {data.project_name}
Purpose: {data.purpose}
Description: {data.description}
Cloud Provider: {data.provider.upper()}

Based on this information, suggest a cloud architecture. Return your response as a JSON object with this exact structure:
{{
    "services": [
        {{"key": "service_key", "name": "Service Name", "category": "Category", "reason": "Why this service"}}
    ],
    "connections": [
        {{"from": "service_key1", "to": "service_key2", "label": "connection description"}}
    ],
    "architecture_name": "Suggested Architecture Name",
    "summary": "Brief architecture summary"
}}

Available GCP service keys: {gcp_keys}

Available external/source system keys (use these for migrations, integrations, ETL sources/targets):
{external_keys}

IMPORTANT: For migration projects (e.g., "SAP to GCP", "Oracle to BigQuery"), include the source systems (sap, oracle, etc.) as nodes in the architecture connected to the target GCP services.

Choose 4-10 services that best fit the project requirements. Include both source systems and target GCP services for migration scenarios."""

        # Call Diana/Claude to analyze
        arch_response, _, _, _ = await agent.process_message(
            message=architecture_prompt, chat_history=[], force_web_search=False
        )

        # Parse the architecture response
        import re

        json_match = re.search(r"\{[\s\S]*\}", arch_response)

        architecture_data = None
        if json_match:
            try:
                architecture_data = json.loads(json_match.group())
            except json.JSONDecodeError:
                logger.info("Failed to parse architecture JSON, using defaults")

        # Default architecture if parsing fails
        if not architecture_data:
            architecture_data = {
                "services": [
                    {
                        "key": "load_balancer",
                        "name": "Cloud Load Balancing",
                        "category": "Networking",
                    },
                    {"key": "cloud_run", "name": "Cloud Run", "category": "Serverless"},
                    {"key": "cloud_sql", "name": "Cloud SQL", "category": "Databases"},
                    {
                        "key": "cloud_storage",
                        "name": "Cloud Storage",
                        "category": "Storage",
                    },
                ],
                "connections": [
                    {"from": "load_balancer", "to": "cloud_run"},
                    {"from": "cloud_run", "to": "cloud_sql"},
                    {"from": "cloud_run", "to": "cloud_storage"},
                ],
                "architecture_name": f"{data.project_name} Architecture",
                "summary": "Default cloud architecture",
            }

        # Step 2: Generate shapes for the canvas
        shapes = []
        service_positions = {}

        # Calculate positions in a grid layout
        cols = 3
        spacing_x = 200
        spacing_y = 180
        start_x = 150
        start_y = 150

        for idx, service in enumerate(architecture_data.get("services", [])):
            service_key = service.get("key", "")
            # Check both GCP and external services
            service_info = ALL_SERVICES.get(
                service_key,
                {
                    "name": service.get("name", "Unknown"),
                    "category": service.get("category", "General"),
                    "icon": "cloud_generic.svg",
                },
            )

            # Determine icon path based on whether it's external or GCP
            is_external = service_info.get("external", False)
            icon_file = service_info.get("icon", "cloud_generic.svg")
            if is_external:
                # External services use /logo-cloud/logos/ path (icon already includes "logos/")
                icon_path = f"/logo-cloud/{icon_file}"
            else:
                # GCP services use /logo-cloud/gcp_svg/ path
                icon_path = f"/logo-cloud/gcp_svg/{icon_file}"

            col = idx % cols
            row = idx // cols
            x = start_x + col * spacing_x
            y = start_y + row * spacing_y

            shape_id = f"ai-gen-{service_key}-{idx}"
            service_positions[service_key] = shape_id

            shapes.append(
                {
                    "id": shape_id,
                    "type": "cloud-icon",
                    "x": x,
                    "y": y,
                    "width": 140,
                    "height": 120,
                    "cloudIcon": {
                        "name": service_info["name"],
                        "category": service_info["category"],
                        "provider": "external" if is_external else "gcp",
                        "path": icon_path,
                    },
                    "text": service_info["name"],
                }
            )

        # Step 3: Generate connections
        connections = []
        for idx, conn in enumerate(architecture_data.get("connections", [])):
            from_id = service_positions.get(conn.get("from", ""))
            to_id = service_positions.get(conn.get("to", ""))
            if from_id and to_id:
                connections.append(
                    {
                        "id": f"conn-{idx}",
                        "from": from_id,
                        "to": to_id,
                        "type": "arrow",
                        "style": "solid",
                        "color": "#6366f1",
                        "label": conn.get("label", ""),
                    }
                )

        # Step 4: Save architecture to database
        arch_name = architecture_data.get(
            "architecture_name", f"{data.project_name} Architecture"
        )
        saved_arch = db.create_designer_architecture(
            user_email=data.user_email,
            name=arch_name,
            shapes=shapes,
            connections=connections,
        )
        architecture_id = saved_arch["id"]
        logger.info(f"✅ Created architecture: {arch_name} (ID: {architecture_id})")

        # Step 5: Generate Q&A questions
        qa_prompt = f"""Generate 5 important discovery questions for this cloud project:

Project: {data.project_name}
Purpose: {data.purpose}
Description: {data.description}
Architecture: {architecture_data.get('summary', '')}
Services: {', '.join([s.get('name', '') for s in architecture_data.get('services', [])])}

Return as JSON array:
[
    {{"question": "Question text?", "category": "Technical/Business/Security/Compliance", "priority": "High/Medium/Low"}}
]"""

        qa_response, _, _, _ = await agent.process_message(
            message=qa_prompt, chat_history=[], force_web_search=False
        )

        questions = []
        qa_match = re.search(r"\[[\s\S]*\]", qa_response)
        if qa_match:
            try:
                questions = json.loads(qa_match.group())
            except json.JSONDecodeError:
                pass

        # Default questions if parsing fails
        if not questions:
            questions = [
                {
                    "question": "What is the expected number of concurrent users?",
                    "category": "Technical",
                    "priority": "High",
                },
                {
                    "question": "What are the data retention requirements?",
                    "category": "Compliance",
                    "priority": "High",
                },
                {
                    "question": "What is the target availability SLA?",
                    "category": "Technical",
                    "priority": "Medium",
                },
                {
                    "question": "Are there any specific security certifications required?",
                    "category": "Security",
                    "priority": "High",
                },
                {
                    "question": "What is the expected data volume growth rate?",
                    "category": "Technical",
                    "priority": "Medium",
                },
            ]

        # Save questions to database (if table exists)
        try:
            for q in questions:
                db.create_qa_question(
                    project_id=data.project_id,
                    user_email=data.user_email,
                    question=q.get("question", ""),
                    category=q.get("category", "General"),
                    priority=q.get("priority", "Medium"),
                )
        except Exception as e:
            logger.info(f"Note: Could not save Q&A questions: {e}")

        # Step 6: Generate documentation
        doc_prompt = f"""Generate technical documentation for this cloud architecture:

Project: {data.project_name}
Purpose: {data.purpose}
Description: {data.description}

Architecture Components:
{chr(10).join([f"- {s.get('name', '')}: {s.get('reason', '')}" for s in architecture_data.get('services', [])])}

Generate comprehensive documentation in Markdown format including:
1. Executive Summary
2. Architecture Overview
3. Component Details
4. Security Considerations
5. Scalability Notes
6. Cost Considerations"""

        doc_response, _, _, _ = await agent.process_message(
            message=doc_prompt, chat_history=[], force_web_search=False
        )

        # Save documentation
        try:
            db.save_architecture_documentation(
                architecture_id=architecture_id,
                user_email=data.user_email,
                content=doc_response,
            )
            logger.info(f"✅ Saved documentation for architecture {architecture_id}")
        except Exception as e:
            logger.info(f"Note: Could not save documentation: {e}")

        # Step 7: Generate recommendations
        rec_prompt = f"""Provide 5 specific recommendations to improve this cloud architecture:

Project: {data.project_name}
Services: {', '.join([s.get('name', '') for s in architecture_data.get('services', [])])}

Return as JSON array of strings:
["Recommendation 1", "Recommendation 2", ...]"""

        rec_response, _, _, _ = await agent.process_message(
            message=rec_prompt, chat_history=[], force_web_search=False
        )

        recommendations = []
        rec_match = re.search(r"\[[\s\S]*\]", rec_response)
        if rec_match:
            try:
                recommendations = json.loads(rec_match.group())
            except json.JSONDecodeError:
                pass

        if not recommendations:
            recommendations = [
                "Consider implementing Cloud Armor for DDoS protection",
                "Enable Cloud Monitoring and set up alerting policies",
                "Implement proper IAM roles with least privilege principle",
                "Set up automated backups for databases",
                "Consider using Cloud CDN for static content delivery",
            ]

        # Save recommendations
        try:
            db.save_project_recommendations(
                project_id=data.project_id,
                user_email=data.user_email,
                recommendations=recommendations,
            )
        except Exception as e:
            logger.info(f"Note: Could not save recommendations: {e}")

        logger.info(f"🎉 AI initialization complete for project: {data.project_name}")

        return ProjectInitResponse(
            success=True,
            architecture_id=architecture_id,
            architecture_name=arch_name,
            questions=questions,
            documentation=doc_response,
            recommendations=recommendations,
            message=f"Successfully initialized project with {len(shapes)} services and {len(connections)} connections",
        )

    except Exception as e:
        logger.error(f"❌ Error in AI project initialization: {e}")
        import traceback

        traceback.print_exc()
        return ProjectInitResponse(
            success=False, message=f"AI initialization failed: {str(e)}"
        )


# ============================================================================
# ARCHITECTURE ANALYSIS ENDPOINTS (Diana-powered recommendations)
# ============================================================================


class AnalyzeArchitectureRequest(BaseModel):
    user_email: str
    architecture_id: str
    project_description: Optional[str] = None


class ArchitectureRecommendation(BaseModel):
    id: str
    category: str  # performance, security, cost, reliability
    severity: str  # high, medium, low
    title: str
    description: str
    action: str
    action_type: str = "add"  # add, remove, replace, update
    services_to_add: Optional[List[str]] = None
    services_to_remove: Optional[List[str]] = None
    services_to_replace: Optional[Dict[str, str]] = (
        None  # {"old_service": "new_service"}
    )
    connections_to_add: Optional[List[Dict]] = None
    connections_to_remove: Optional[List[Dict]] = None


class AnalyzeArchitectureResponse(BaseModel):
    success: bool
    needs_description: bool = False
    inferred_purpose: Optional[str] = None
    recommendations: List[ArchitectureRecommendation] = []
    message: str


@app.post("/api/architecture/analyze", response_model=AnalyzeArchitectureResponse)
async def analyze_architecture(data: AnalyzeArchitectureRequest):
    """
    Diana analyzes an architecture and provides intelligent recommendations.
    If project description is missing, Diana will ask for it.
    """
    try:
        # Convert architecture_id to int (database expects int)
        try:
            arch_id = int(data.architecture_id)
        except ValueError:
            return AnalyzeArchitectureResponse(
                success=False, message="Invalid architecture ID"
            )

        # Fetch the architecture from database
        architecture = db.get_designer_architecture(arch_id, data.user_email)

        if not architecture:
            return AnalyzeArchitectureResponse(
                success=False, message="Architecture not found"
            )

        shapes = architecture.get("shapes", [])
        connections = architecture.get("connections", [])

        # Extract service information
        services = []
        for shape in shapes:
            if shape.get("type") == "cloud-icon":
                cloud_icon = shape.get("cloudIcon", {})
                services.append(
                    {
                        "name": cloud_icon.get("name", shape.get("text", "Unknown")),
                        "category": cloud_icon.get("category", "General"),
                        "provider": cloud_icon.get("provider", "gcp"),
                    }
                )

        service_names = [s["name"] for s in services]
        service_categories = list(set([s["category"] for s in services]))

        # Always ask for description if not provided - helps Diana give better recommendations
        if not data.project_description:
            return AnalyzeArchitectureResponse(
                success=True,
                needs_description=True,
                message="Please provide a project description so Diana can better understand your architecture requirements and provide more accurate recommendations.",
            )

        # Build analysis prompt for Diana
        analysis_prompt = f"""Analyze this cloud architecture and provide specific, actionable recommendations.

ARCHITECTURE DETAILS:
- Services ({len(services)}): {', '.join(service_names)}
- Categories present: {', '.join(service_categories)}
- Connections: {len(connections)} service connections
- Project Description: {data.project_description}

TASK:
1. First, infer the PURPOSE of this architecture based on the services and description.

2. Provide 5-7 specific recommendations across these categories:
   - PERFORMANCE: Caching, CDN, load balancing, optimization
   - SECURITY: IAM, encryption, VPC, firewalls, compliance
   - COST: Right-sizing, committed use, storage tiers, removing unused services
   - RELIABILITY: Redundancy, backups, disaster recovery

RECOMMENDATION TYPES (action_type):
- "add": Add new services to the architecture
- "remove": Remove unnecessary or redundant services
- "replace": Replace one service with a better alternative
- "update": Update/configure existing services differently

For each recommendation, use exact GCP service keys like: cloud_cdn, cloud_armor, cloud_monitoring, secret_manager, cloud_logging, cloud_sql, memorystore, cloud_spanner, bigquery, pub_sub, etc.

Return as JSON:
{{
    "inferred_purpose": "Brief description of what this architecture is for",
    "recommendations": [
        {{
            "id": "rec-1",
            "category": "security",
            "severity": "high",
            "action_type": "add",
            "title": "Add Secret Manager for credentials",
            "description": "Your architecture uses Cloud SQL but lacks secure credential management.",
            "action": "Add Secret Manager and configure Cloud Functions to retrieve database credentials securely.",
            "services_to_add": ["secret_manager"],
            "connections_to_add": [{{"from": "cloud_functions", "to": "secret_manager"}}]
        }},
        {{
            "id": "rec-2",
            "category": "cost",
            "severity": "medium",
            "action_type": "remove",
            "title": "Remove redundant logging service",
            "description": "You have both Cloud Logging and a third-party logging service. Consolidate to reduce costs.",
            "action": "Remove the redundant logging service and use Cloud Logging exclusively.",
            "services_to_remove": ["third_party_logging"]
        }},
        {{
            "id": "rec-3",
            "category": "performance",
            "severity": "high",
            "action_type": "replace",
            "title": "Replace Cloud SQL with Cloud Spanner",
            "description": "For global scale and high availability, Cloud Spanner is better suited than Cloud SQL.",
            "action": "Migrate from Cloud SQL to Cloud Spanner for better global distribution.",
            "services_to_replace": {{"cloud_sql": "cloud_spanner"}}
        }}
    ]
}}

Be specific to THIS architecture. Mix different action types based on what would actually improve this architecture."""

        # Call Diana for analysis
        agent = CloudArchitectureAgent()
        response, _, _, _ = await agent.process_message(
            message=analysis_prompt, chat_history=[], force_web_search=False
        )

        # Parse Diana's response
        import re

        json_match = re.search(r"\{[\s\S]*\}", response)

        if json_match:
            try:
                analysis = json.loads(json_match.group())
                inferred_purpose = analysis.get(
                    "inferred_purpose", "Cloud architecture"
                )
                raw_recommendations = analysis.get("recommendations", [])

                # Convert to proper format
                recommendations = []
                for idx, rec in enumerate(raw_recommendations):
                    recommendations.append(
                        ArchitectureRecommendation(
                            id=rec.get("id", f"rec-{idx+1}"),
                            category=rec.get("category", "performance"),
                            severity=rec.get("severity", "medium"),
                            title=rec.get("title", "Recommendation"),
                            description=rec.get("description", ""),
                            action=rec.get("action", ""),
                            action_type=rec.get("action_type", "add"),
                            services_to_add=rec.get("services_to_add"),
                            services_to_remove=rec.get("services_to_remove"),
                            services_to_replace=rec.get("services_to_replace"),
                            connections_to_add=rec.get("connections_to_add"),
                            connections_to_remove=rec.get("connections_to_remove"),
                        )
                    )

                return AnalyzeArchitectureResponse(
                    success=True,
                    needs_description=False,
                    inferred_purpose=inferred_purpose,
                    recommendations=recommendations,
                    message=f"Diana analyzed your architecture and found {len(recommendations)} recommendations",
                )
            except json.JSONDecodeError:
                pass

        # Fallback if parsing fails
        return AnalyzeArchitectureResponse(
            success=True,
            needs_description=False,
            inferred_purpose="Cloud architecture",
            recommendations=[
                ArchitectureRecommendation(
                    id="rec-1",
                    category="security",
                    severity="high",
                    title="Add Cloud Monitoring",
                    description="Your architecture lacks observability. Add Cloud Monitoring for metrics and alerting.",
                    action="Add Cloud Monitoring service and connect it to your main services.",
                    services_to_add=["cloud_monitoring"],
                ),
                ArchitectureRecommendation(
                    id="rec-2",
                    category="security",
                    severity="high",
                    title="Add Secret Manager",
                    description="Securely manage API keys and credentials with Secret Manager.",
                    action="Add Secret Manager for credential management.",
                    services_to_add=["secret_manager"],
                ),
            ],
            message="Diana provided general recommendations. Add a project description for more specific advice.",
        )

    except Exception as e:
        logger.error(f"❌ Error analyzing architecture: {e}")
        import traceback

        traceback.print_exc()
        return AnalyzeArchitectureResponse(
            success=False, message=f"Analysis failed: {str(e)}"
        )


class ApplyRecommendationRequest(BaseModel):
    user_email: str
    architecture_id: str
    recommendation_id: str
    action_type: str = "add"  # add, remove, replace, update
    services_to_add: Optional[List[str]] = None
    services_to_remove: Optional[List[str]] = None
    services_to_replace: Optional[Dict[str, str]] = None
    connections_to_add: Optional[List[Dict]] = None
    connections_to_remove: Optional[List[Dict]] = None


class ApplyRecommendationResponse(BaseModel):
    success: bool
    updated_shapes: List[Dict] = []
    updated_connections: List[Dict] = []
    message: str


@app.post(
    "/api/architecture/apply-recommendation", response_model=ApplyRecommendationResponse
)
async def apply_recommendation(data: ApplyRecommendationRequest):
    """
    Apply a recommendation to an architecture - adds services and connections.
    Returns the updated architecture for live preview.
    """
    try:
        # Convert architecture_id to int
        try:
            arch_id = int(data.architecture_id)
        except ValueError:
            return ApplyRecommendationResponse(
                success=False, message="Invalid architecture ID"
            )

        # Fetch current architecture
        architecture = db.get_designer_architecture(arch_id, data.user_email)

        if not architecture:
            return ApplyRecommendationResponse(
                success=False, message="Architecture not found"
            )

        shapes = list(architecture.get("shapes", []))
        connections = list(architecture.get("connections", []))

        # Find rightmost and bottom positions for new services
        max_x = 150
        max_y = 150
        for shape in shapes:
            if shape.get("x", 0) > max_x:
                max_x = shape.get("x", 0)
            if shape.get("y", 0) > max_y:
                max_y = shape.get("y", 0)

        new_shapes = []
        new_connections = []
        removed_shape_ids = []

        # Handle REMOVE action - remove services
        if data.services_to_remove:
            for service_key in data.services_to_remove:
                service_key_lower = service_key.lower().replace("_", " ")
                for shape in shapes[:]:  # Iterate over copy
                    shape_name = shape.get("cloudIcon", {}).get("name", "").lower()
                    shape_text = shape.get("text", "").lower()
                    if (
                        service_key_lower in shape_name
                        or service_key_lower in shape_text
                        or shape_name in service_key_lower
                    ):
                        shape["isRemoved"] = True  # Mark for visual indication
                        removed_shape_ids.append(shape["id"])

        # Handle REPLACE action - replace one service with another
        if data.services_to_replace:
            for old_service, new_service in data.services_to_replace.items():
                old_service_lower = old_service.lower().replace("_", " ")
                for shape in shapes:
                    shape_name = shape.get("cloudIcon", {}).get("name", "").lower()
                    shape_text = shape.get("text", "").lower()
                    if (
                        old_service_lower in shape_name
                        or old_service_lower in shape_text
                    ):
                        # Get new service info
                        new_service_info = ALL_SERVICES.get(
                            new_service,
                            {
                                "name": new_service.replace("_", " ").title(),
                                "category": shape.get("cloudIcon", {}).get(
                                    "category", "General"
                                ),
                                "icon": "cloud_generic.svg",
                            },
                        )
                        is_external = new_service_info.get("external", False)
                        icon_file = new_service_info.get("icon", "cloud_generic.svg")
                        icon_path = (
                            f"/logo-cloud/{icon_file}"
                            if is_external
                            else f"/logo-cloud/gcp_svg/{icon_file}"
                        )

                        # Update the shape in place
                        shape["cloudIcon"] = {
                            "name": new_service_info["name"],
                            "category": new_service_info["category"],
                            "provider": "external" if is_external else "gcp",
                            "path": icon_path,
                        }
                        shape["text"] = new_service_info["name"]
                        shape["isReplaced"] = True  # Mark for visual indication
                        break

        # Handle ADD action - add new services
        if data.services_to_add:
            for idx, service_key in enumerate(data.services_to_add):
                # Get service info
                service_info = ALL_SERVICES.get(
                    service_key,
                    {
                        "name": service_key.replace("_", " ").title(),
                        "category": "General",
                        "icon": "cloud_generic.svg",
                    },
                )

                is_external = service_info.get("external", False)
                icon_file = service_info.get("icon", "cloud_generic.svg")
                if is_external:
                    icon_path = f"/logo-cloud/{icon_file}"
                else:
                    icon_path = f"/logo-cloud/gcp_svg/{icon_file}"

                # Position new service
                new_x = max_x + 200
                new_y = 150 + (idx * 180)

                shape_id = f"diana-rec-{service_key}-{uuid.uuid4().hex[:8]}"

                new_shape = {
                    "id": shape_id,
                    "type": "cloud-icon",
                    "x": new_x,
                    "y": new_y,
                    "width": 140,
                    "height": 120,
                    "cloudIcon": {
                        "name": service_info["name"],
                        "category": service_info["category"],
                        "provider": "external" if is_external else "gcp",
                        "path": icon_path,
                    },
                    "text": service_info["name"],
                    "isNew": True,  # Flag for animation
                }

                new_shapes.append(new_shape)

        # Add new connections
        if data.connections_to_add:
            for conn in data.connections_to_add:
                # Find source and target shape IDs
                from_key = conn.get("from", "")
                to_key = conn.get("to", "")

                from_id = None
                to_id = None

                # Search in existing and new shapes
                all_shapes = shapes + new_shapes
                for shape in all_shapes:
                    shape_key = (
                        shape.get("cloudIcon", {})
                        .get("name", "")
                        .lower()
                        .replace(" ", "_")
                    )
                    shape_text = shape.get("text", "").lower().replace(" ", "_")

                    if (
                        from_key.lower() in shape_key
                        or from_key.lower() in shape_text
                        or shape_key in from_key.lower()
                    ):
                        from_id = shape["id"]
                    if (
                        to_key.lower() in shape_key
                        or to_key.lower() in shape_text
                        or shape_key in to_key.lower()
                    ):
                        to_id = shape["id"]

                if from_id and to_id:
                    new_connections.append(
                        {
                            "id": f"conn-diana-{uuid.uuid4().hex[:8]}",
                            "from": from_id,
                            "to": to_id,
                            "type": "curved",
                            "style": "dashed",
                            "color": "#10b981",  # Green for new connections
                            "width": 2,
                            "startMarker": "none",
                            "endMarker": "arrow",
                            "animated": True,
                            "isNew": True,
                        }
                    )

        # Build message based on actions taken
        actions = []
        if new_shapes:
            actions.append(f"added {len(new_shapes)} service(s)")
        if removed_shape_ids:
            actions.append(f"marked {len(removed_shape_ids)} service(s) for removal")
        if data.services_to_replace:
            actions.append(f"replaced {len(data.services_to_replace)} service(s)")
        if new_connections:
            actions.append(f"added {len(new_connections)} connection(s)")

        message = "Applied: " + ", ".join(actions) if actions else "No changes made"

        # Return updated architecture (not saved yet - just for preview)
        return ApplyRecommendationResponse(
            success=True,
            updated_shapes=shapes + new_shapes,
            updated_connections=connections + new_connections,
            message=message,
        )

    except Exception as e:
        logger.error(f"❌ Error applying recommendation: {e}")
        return ApplyRecommendationResponse(
            success=False, message=f"Failed to apply recommendation: {str(e)}"
        )


class SaveArchitectureChangesRequest(BaseModel):
    user_email: str
    architecture_id: str
    shapes: List[Dict]
    connections: List[Dict]


@app.post("/api/architecture/save-changes")
async def save_architecture_changes(data: SaveArchitectureChangesRequest):
    """
    Save the updated architecture after user confirms recommendations.
    """
    try:
        # Convert architecture_id to int
        try:
            arch_id = int(data.architecture_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid architecture ID")

        # Get current architecture to preserve name
        architecture = db.get_designer_architecture(arch_id, data.user_email)

        if not architecture:
            raise HTTPException(status_code=404, detail="Architecture not found")

        # Update the architecture
        db.update_designer_architecture(
            architecture_id=arch_id,
            user_email=data.user_email,
            name=architecture.get("name", "Updated Architecture"),
            shapes=data.shapes,
            connections=data.connections,
        )

        return {"success": True, "message": "Architecture saved successfully"}

    except Exception as e:
        logger.error(f"❌ Error saving architecture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ============================================
# DESIGN CENTER / TERRAFORM GENERATION ENDPOINTS
# ============================================


class GenerateTerraformRequest(BaseModel):
    architecture: Dict
    name: str = "architecture"
    use_design_center: bool = False
    service_account_email: Optional[str] = None
    deployment_project: Optional[str] = None
    deployment_region: str = "us-central1"
    location: str = "us-central1"
    space: str = "default-space"


class TerraformFileUpdate(BaseModel):
    path: str
    content: str


class UpdateTerraformRequest(BaseModel):
    files: List[TerraformFileUpdate]


def _infer_service_account_email(service_account_json: Optional[str]) -> Optional[str]:
    if not service_account_json:
        return None
    try:
        with open(service_account_json, "r") as f:
            data = json.load(f)
        return data.get("client_email")
    except Exception:
        return None


def _infer_project_id(service_account_json: Optional[str]) -> Optional[str]:
    if not service_account_json:
        return None
    try:
        with open(service_account_json, "r") as f:
            data = json.load(f)
        return data.get("project_id")
    except Exception:
        return None


def _get_design_center_creds() -> tuple[Optional[str], Optional[str]]:
    service_account_json = os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or os.getenv(
        "GCS_SERVICE_ACCOUNT_PATH"
    )
    project = os.getenv("GCP_PROJECT_ID")
    if not project:
        project = _infer_project_id(service_account_json)
    return service_account_json, project


@app.post("/api/design-center/generate-terraform")
async def generate_terraform_endpoint(data: GenerateTerraformRequest):
    """
    Generate Terraform files from canvas architecture.

    If use_design_center is True, deploys to GCP App Design Center and retrieves
    auto-generated Terraform. Otherwise, generates mock Terraform locally.
    """
    try:
        if data.use_design_center:
            # Use real Design Center API
            service_account_json, project = _get_design_center_creds()

            if not service_account_json or not project:
                raise HTTPException(
                    status_code=400,
                    detail="Design Center requires GOOGLE_APPLICATION_CREDENTIALS and GCP_PROJECT_ID",
                )

            if not data.service_account_email:
                data.service_account_email = _infer_service_account_email(
                    service_account_json
                )
            if not data.service_account_email:
                raise HTTPException(
                    status_code=400,
                    detail="service_account_email is required for Design Center deployment",
                )

            client = DesignCenterClient(
                service_account_json=service_account_json,
                project=project,
            )

            result, terraform_project = await deploy_and_generate_terraform(
                client=client,
                architecture=data.architecture,
                template_name=data.name,
                service_account_email=data.service_account_email,
                deployment_project=data.deployment_project or project,
                deployment_region=data.deployment_region,
                location=data.location,
                space=data.space,
            )

            return {
                "success": True,
                "source": "design_center",
                "deployment": result,
                "terraform": terraform_project.to_dict(),
            }
        else:
            # Generate mock Terraform locally
            terraform_project = generate_mock_terraform(
                architecture=data.architecture,
                name=data.name,
            )

            return {
                "success": True,
                "source": "local_generator",
                "terraform": terraform_project.to_dict(),
            }

    except DesignCenterError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        logger.error(f"❌ Error generating Terraform: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/design-center/preview-config")
async def preview_adc_config(data: GenerateTerraformRequest):
    """
    Preview how the canvas architecture will be converted to ADC config.
    Does not deploy anything - just shows the mapping.
    """
    try:
        timestamp = int(datetime.now().timestamp())
        config = convert_canvas_to_adc(
            architecture=data.architecture,
            template_id=f"preview-{timestamp}",
            application_id=f"preview-app-{timestamp}",
            display_name=data.name,
            location=data.location,
            space=data.space,
        )

        return {
            "success": True,
            "config": config,
            "component_count": len(config.get("components", [])),
            "connection_count": len(config.get("connections", [])),
        }
    except Exception as e:
        logger.error(f"❌ Error previewing ADC config: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/design-center/shared-templates")
async def list_shared_templates():
    """
    List available GCP shared templates that can be used in architectures.
    """
    from design_center_integration import CANVAS_TO_ADC_TEMPLATES

    templates = []
    for key, uri in CANVAS_TO_ADC_TEMPLATES.items():
        templates.append(
            {
                "key": key,
                "display_name": key.replace("_", " ").title(),
                "uri": uri,
            }
        )

    return {
        "templates": templates,
        "count": len(templates),
    }


# In-memory store for generated terraform (for editing)
_terraform_sessions: Dict[str, Dict] = {}


@app.post("/api/design-center/terraform-session")
async def create_terraform_session(data: GenerateTerraformRequest):
    """
    Create a terraform editing session. Returns session ID for subsequent edits.
    """
    try:
        source = "local_generator"
        deployment = None

        if data.use_design_center:
            service_account_json, project = _get_design_center_creds()

            if not service_account_json or not project:
                raise HTTPException(
                    status_code=400,
                    detail="Design Center requires GOOGLE_APPLICATION_CREDENTIALS and GCP_PROJECT_ID",
                )

            if not data.service_account_email:
                data.service_account_email = _infer_service_account_email(
                    service_account_json
                )
            if not data.service_account_email:
                raise HTTPException(
                    status_code=400,
                    detail="service_account_email is required for Design Center deployment",
                )

            client = DesignCenterClient(
                service_account_json=service_account_json,
                project=project,
            )

            deployment, terraform_project = await deploy_and_generate_terraform(
                client=client,
                architecture=data.architecture,
                template_name=data.name,
                service_account_email=data.service_account_email,
                deployment_project=data.deployment_project or project,
                deployment_region=data.deployment_region,
                location=data.location,
                space=data.space,
            )
            source = "design_center"
        else:
            terraform_project = generate_mock_terraform(
                architecture=data.architecture,
                name=data.name,
            )

        session_id = str(uuid.uuid4())
        _terraform_sessions[session_id] = {
            "created_at": datetime.now().isoformat(),
            "name": data.name,
            "terraform": terraform_project.to_dict(),
            "files": {f.path: f.content for f in terraform_project.files},
        }

        return {
            "success": True,
            "session_id": session_id,
            "terraform": terraform_project.to_dict(),
            "source": source,
            "deployment": deployment,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/design-center/terraform-session/{session_id}")
async def get_terraform_session(session_id: str):
    """Get terraform session data."""
    if session_id not in _terraform_sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session = _terraform_sessions[session_id]
    return {
        "success": True,
        "session_id": session_id,
        "name": session["name"],
        "terraform": session["terraform"],
    }


@app.get("/api/design-center/terraform-session/{session_id}/file/{file_path:path}")
async def get_terraform_file(session_id: str, file_path: str):
    """Get a specific file from terraform session."""
    if session_id not in _terraform_sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session = _terraform_sessions[session_id]
    files = session.get("files", {})

    if file_path not in files:
        raise HTTPException(status_code=404, detail="File not found")

    return {
        "success": True,
        "path": file_path,
        "content": files[file_path],
    }


@app.put("/api/design-center/terraform-session/{session_id}/file/{file_path:path}")
async def update_terraform_file(
    session_id: str, file_path: str, content: str = Body(...)
):
    """Update a specific file in terraform session."""
    if session_id not in _terraform_sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session = _terraform_sessions[session_id]
    session["files"][file_path] = content
    session["updated_at"] = datetime.now().isoformat()

    # Update the terraform dict as well
    for f in session["terraform"]["files"]:
        if f["path"] == file_path:
            f["content"] = content
            break

    return {
        "success": True,
        "path": file_path,
        "message": "File updated",
    }


@app.delete("/api/design-center/terraform-session/{session_id}")
async def delete_terraform_session(session_id: str):
    """Delete a terraform session."""
    if session_id in _terraform_sessions:
        del _terraform_sessions[session_id]

    return {"success": True, "message": "Session deleted"}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
