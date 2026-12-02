# 01 — High-Level Architecture (HLA)

**Status: VERIFIED.** All components below are declared in `docker-compose.yml`
and confirmed present in the codebase.

## 1. System context

The platform is a **presales engineering assistant**: it helps solution
architects capture requirements, generate cloud architecture diagrams, estimate
costs, run compliance checks, and produce client-facing proposals and Terraform.

```
                    ┌──────────────────────────────────┐
                    │   Solution Architect / Presales  │
                    │   Sales Rep / Admin / Client     │
                    └────────────────┬─────────────────┘
                                     │ HTTPS
                                     ▼
                         ┌───────────────────────┐
                         │  nginx (reverse proxy)│  :8088 / :8444
                         └───────┬───────────┬───┘
                                 │           │
                 /api/* (Next)   │           │  /backend/* (FastAPI)
                                 ▼           ▼
            ┌────────────────────────┐   ┌──────────────────────────┐
            │  PiSales (Next.js 15)  │   │ claude_chatbot (FastAPI) │
            │  React 19 · SSR + API  │◄─►│ Diana agent · RAG        │
            │  131 API routes        │   │ 12 routers               │
            └───┬────────┬───────┬───┘   └──┬────────┬─────────┬────┘
                │        │       │          │        │         │
                ▼        ▼       ▼          ▼        ▼         ▼
         ┌──────────┐ ┌───────┐ ┌────────────────┐ ┌────────┐ ┌─────────┐
         │PostgreSQL│ │ Redis │ │ Local uploads /│ │ Qdrant │ │Anthropic│
         │    16    │ │   7   │ │      GCS       │ │ v1.12.4│ │ Claude  │
         │ 2 DBs    │ │2 DBs  │ │ (volume/bucket)│ │ vectors│ │  API    │
         └──────────┘ └───────┘ └────────────────┘ └────────┘ └─────────┘
```

## 2. Component inventory

| Component | Image / Runtime | Container | Role |
| --- | --- | --- | --- |
| **nginx** | `nginx:alpine` | `pisales-backup-nginx` | Reverse proxy, TLS termination, only public ingress |
| **PiSales** | Next.js `15.1.6`, React `19.0.0` | `pisales-backup-platform` | UI + BFF API layer (131 routes) |
| **claude_chatbot** | FastAPI, Python `>=3.11` | `pisales-backup-backend` | Diana AI agent, RAG, doc generation |
| **PostgreSQL** | `postgres:16-alpine` | `pisales-backup-postgres` | `platform_db` + `enterprise_db` |
| **Redis** | `redis:7-alpine` | `pisales-backup-redis` | Cache / sessions / rate limiting |
| **Qdrant** | `qdrant/qdrant:v1.12.4` | `pisales-qdrant` | Vector store for RAG retrieval |

Source: `@/Users/user/Documents/presales platform/Presales-Platform/docker-compose.yml:1-232`

## 3. Frontend architecture (PiSales)

Next.js **App Router** with route groups. Backend-for-frontend pattern: the
browser never talks to FastAPI directly — it calls Next.js API routes, which
proxy to the Python backend.

**40 API route groups** (`PiSales/app/api/`):

```
activities   agents      ai          alerts       architecture
auth         canvas      chat        cloud-icons  compliance
dashboard    designer    diana       documents    export
integrations knowledge-bank meeting-notes notifications organizations
patterns     payments    permissions presales     presales-activities
profile      projects    proposal    proposal-fill rfp
roles        search      skus        storage      support
team         tenants     upload      users        voice
```

Key UI subsystems:

- **Architecture designer** — `@xyflow/react` 12.9.3 (ReactFlow) canvas with
  custom nodes/edges, `dagre` auto-layout, Monaco editor for Terraform.
- **State** — `zustand` 5.0.9 for client state; React Context for Diana session.
- **Exports** — `docxtemplater`, `exceljs`, `jspdf`, `html-to-image`,
  `libreoffice-convert` for client deliverables.

## 4. Backend architecture (claude_chatbot)

FastAPI app (`claude_chatbot/main.py`) with **12 routers**:

```
architecture_enhancement   chat_sessions   cloud_inventory
conversations              discovery       documents
mental_model               organizations   projects
uploads                    proposal_fill/router
```

### Diana — the agentic AI layer

- **Model tiering** is centralised in exactly two mirrored files:
  `PiSales/lib/ai/models.ts` and `claude_chatbot/config/models.py`.

  | Tier | Purpose | Default model |
  | --- | --- | --- |
  | `MODEL_TIER_FAST` | routing / classification | `claude-haiku-4-5-20251001` |
  | `MODEL_TIER_WORK` | default chat + work | `claude-sonnet-4-6` |
  | `MODEL_TIER_FRONTIER` | hard reasoning / synthesis | `claude-opus-4-5-20251101` |

  Source: `@/Users/user/Documents/presales platform/Presales-Platform/PiSales/lib/ai/models.ts:28-33`

- **Anthropic Claude is the only LLM provider.** No OpenAI, no Vertex AI LLM
  usage — confirmed by `docker-compose.yml:45` comment *"Claude API key (only AI
  provider used)"* and the absence of other provider SDKs.

- **Agent tracing** is persisted: `agent_runs`, `tool_invocations`,
  `specialist_invocations`, `agent_feedback` (`postgres-init/08-agents.sql`,
  `09-agent-tracing.sql`).

### RAG pipeline

```
RAG/data/*.{pdf,md,txt,docx}
        │  ingest_files.py  (hash-tracked, skip-if-processed)
        ▼
   chunking.py  ──►  embeddings_jina.py (Jina API)
                            │
                            ▼
                    Qdrant `chunk_embedding`
                            │
                     retrieval.py  ──►  Diana agent context
```

- Ingestion is **batch/manual** (`python -m graphrag.ingest_files`), not
  event-driven. **GAP:** no automatic ingestion on upload.
- PDF images are described via Claude Vision during ingestion.
- Qdrant **replaced Neo4j** as the vector store (`docker-compose.yml:125`), but
  the `neo4j>=5.28.0` dependency is still declared in `pyproject.toml:33` —
  **RISK: dead dependency.**

## 5. Request flows

### 5a. Architecture generation (core happy path)

```
User prompt
  → Next.js /api/diana/*            (auth, credit check)
  → FastAPI Diana agent
      → Qdrant retrieval (RAG grounding)
      → Claude (tiered model)
      → architecture JSON {nodes, edges}
  → persisted: architectures / architecture_versions / architecture_session_state
  → rendered: EnhancedArchitectureCanvas → "Open in Canvas" → designer
```

### 5b. Proposal fill (RFP-grounded)

```
Upload RFP (.docx/.pdf)
  → proposal_fill/rfp_index.py   builds SECTION INDEX
  → agent fills each placeholder, citing RFP section/pages
  → docxtemplater renders client-ready .docx
```

## 6. Cross-cutting concerns

| Concern | Implementation | Verdict |
| --- | --- | --- |
| **AuthN** | JWT (`jose`, `jsonwebtoken`), bcrypt, Google OAuth, optional GCP IAP | VERIFIED — but see RISK-01 |
| **AuthZ** | `organization_members.role`, `tenant_users.role`, `roles`/`user_roles` | **RISK-02** — `roles` tables never created |
| **Rate limiting** | `@upstash/ratelimit` (frontend), `slowapi` (backend) | VERIFIED |
| **Secrets** | gitignored `.env`; `JWT_SECRET` is fail-fast required | VERIFIED |
| **Audit** | `activity_log` with `ip_address`, `user_agent`, old/new JSONB | VERIFIED — no retention policy |
| **Observability** | container healthchecks; `DIANA_PROMPT_DEBUG` | **GAP** — no APM, metrics, or tracing export |

## 7. Architectural risks

| ID | Risk | Evidence |
| --- | --- | --- |
| **HLA-1** | No tenant isolation at data layer | Only 6/46 tables have `tenant_id`; no RLS |
| **HLA-2** | Single-node, single-host deployment | `docker-compose.yml` — no replicas, no orchestrator |
| **HLA-3** | Source files bind-mounted into backend container | `docker-compose.yml:132-137` mounts `main.py` — image is not immutable |
| **HLA-4** | `USE_LOCAL_STORAGE=true` in production compose | `docker-compose.yml:41` — uploads on a container volume, not GCS |
| **HLA-5** | No message queue for long AI jobs | Generation is synchronous over HTTP/SSE |
| **HLA-6** | Frontend type-check and lint are non-blocking in CI | `.github/workflows/ci.yml:37,41` `continue-on-error: true` |
