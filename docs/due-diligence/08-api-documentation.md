# 08 — API Documentation

**Status: inventory VERIFIED / formal spec is a GAP.**

> **There is no Swagger/OpenAPI spec and no Postman collection for the Next.js
> API.** The complete route inventory below was extracted from the filesystem. A
> machine-readable spec must be authored — see §6.
>
> The FastAPI backend **does** auto-generate OpenAPI (see §4).

## 1. API topology

Two API surfaces behind one nginx origin:

| Surface | Base | Count | Spec |
| --- | --- | --- | --- |
| **Next.js route handlers** (BFF) | `/api/*` | **131 routes** | **None — GAP** |
| **FastAPI backend** | proxied paths | 12 routers | **Auto-generated** at `/docs`, `/openapi.json` |

nginx decides which surface serves a path (see [02](./02-infrastructure.md) §3).
Backend-served prefixes: `/api/diana/`, `/api/agent-ui/`, `/api/graphrag/`,
`/api/worldmodel/`, `/api/design-center/`, `/api/architecture/`, `/simulation/`.

> **Overlap warning:** `/api/architecture/` is routed to the **backend** by nginx,
> yet Next.js also defines `/api/architecture/analyze`, `/apply-recommendation`,
> `/save-changes`, `/terraform`. Likewise `/api/diana/credits` is explicitly
> carved back to the frontend. **Verify which implementation actually serves each
> path** — this is a live source of confusion (**API-1**).

## 2. Authentication & authorization

| Mechanism | Implementation |
| --- | --- |
| Email/password | `/api/auth/login`, `/register`, bcrypt |
| Google OAuth 2.0 | `/api/auth/google` → `/api/auth/google/callback` |
| JWT | `jose` / `jsonwebtoken`; `JWT_SECRET` required |
| CSRF | `/api/auth/csrf` |
| Email verification | `/api/auth/verify-email`, `/forgot-password` |
| Tenant switching | `/api/auth/switch-tenant` |
| GCP IAP (optional) | `X-Goog-Authenticated-User-Email` header; `IAP_ENABLED=false` |
| Rate limiting | `@upstash/ratelimit` (FE), `slowapi` (BE) |

### CRITICAL — auth cannot be documented as sound

| ID | Finding |
| --- | --- |
| **API-SEC-1** | **53 of 131 routes (40%)** accept identity from an unauthenticated `?user_email=` query parameter. Any caller can act as any user. |
| **API-SEC-2** | **19 routes** accept `tenant_id` from the client query string and trust it, allowing cross-tenant reads/writes. |
| **API-SEC-3** | `roles` / `user_roles` tables are queried but never created → permission checks fail at runtime. |

Full detail: [03](./03-data-model-and-multi-tenancy.md) RISK-01/01b/02. **These
must be fixed before publishing any API documentation externally.**

## 3. Next.js route inventory (131)

### Auth (11)
```
/auth/callback          /auth/csrf              /auth/forgot-password
/auth/google            /auth/google/callback   /auth/login
/auth/logout            /auth/register          /auth/switch-tenant
/auth/token             /auth/verify-email
```

### Tenancy, org & access control (17)
```
/tenants                /tenants/[id]           /tenants/[id]/invite
/tenants/[id]/users     /tenants/by-slug/[slug] /tenants/my-tenants
/organizations          /organizations/[id]     /organizations/[id]/projects
/roles                  /roles/[id]             /permissions
/permissions/my-permissions                     /users/[id]/roles
/users/check            /team/permissions       /profile
```

### Projects & Q&A (5)
```
/projects   /projects/[id]   /projects/[id]/cloud-services
/projects/[id]/qa            /ai/extract-qa
```

### Architecture & design (12)
```
/architecture/analyze                /architecture/apply-recommendation
/architecture/save-changes           /architecture/terraform
/designer/architectures              /designer/architectures/[archId]
/designer/architectures/[archId]/versions
/designer/documentations             /designer/documentations/[archId]
/canvas/comments                     /canvas/presence
/cloud-icons
```

### Diana AI & agents (11)
```
/diana/conversation/[id]   /diana/conversations   /diana/credits
/diana/increment-request   /diana/recommend-skus  /diana/request-count
/agents                    /agents/chat/stream    /agents/runs/[id]
/agents/integrations/catalog                      /ai/suggest-answers
```

### Proposals & RFP (16)
```
/proposal/generate      /proposal/preview       /proposal/export
/proposal/templates     /proposal/templates/[id]
/proposal-fill/prepare  /proposal-fill/prepare/stream
/proposal-fill/run/stream                       /proposal-fill/download/[run_id]
/rfp                    /rfp/[id]/questions     /rfp/analyses
/rfp/analyze            /rfp/chat               /documents
/export/cost-summary
```

### Presales & deals (9)
```
/presales/deals         /presales/deals/[id]    /presales/deals/[id]/outcome
/presales/deals/documents                       /presales/analytics
/presales/kpis          /presales/references    /presales/similar
/presales-activities
```

### Knowledge bank (9)
```
/knowledge-bank                    /knowledge-bank/[id]
/knowledge-bank/ai-match           /knowledge-bank/analytics
/knowledge-bank/categories         /knowledge-bank/extract
/knowledge-bank/search             /knowledge-bank/solution-patterns
/knowledge-bank/solution-patterns/[id]
```

### Voice & meetings (12)
```
/voice/chat            /voice/stream-chat      /voice/speak
/voice/stream-speak    /voice/transcribe       /voice/diana-context
/voice/join-meeting    /voice/leave-meeting    /voice/recall-join
/voice/recall-webhook  /voice/skribby-webhook  /meeting-notes
```

### Billing & support (7)
```
/payments/checkout   /payments/subscription   /payments/webhook
/support/tickets     /support/tiers           /skus/gcp
/dashboard/kpis
```

### Integrations & compliance (5)
```
/integrations   /integrations/[id]   /integrations/connect
/compliance/check                    /compliance/rules
```

### Files & storage (7)
```
/storage/upload        /storage/serve          /upload/org-logo
/upload/profile-picture                        /upload/project-logo
/upload/service-account
```

### Team, chat & misc (10)
```
/team   /team/members   /team/performance
/chat/sessions          /chat/sessions/[sessionId]
/activities   /alerts   /notifications   /search   /patterns   /patterns/[category]
```

## 4. FastAPI backend

**Auto-generated interactive docs** (the only real API spec that exists today):

| Endpoint | Content |
| --- | --- |
| `/docs` | Swagger UI |
| `/redoc` | ReDoc |
| `/openapi.json` | **OpenAPI 3 spec — export this for a Postman collection** |
| `/health` | Liveness (used by the container healthcheck) |

### Routers (12)
```
architecture_enhancement   chat_sessions   cloud_inventory
conversations              discovery       documents
mental_model               organizations   projects
uploads                    proposal_fill/router
```

### Known backend endpoint families

| Family | Purpose |
| --- | --- |
| `/diana/{query,plan,improve}` | Diana agent — ML-backed when `BUILD_EXTRAS=cognitive`, else heuristics |
| `/api/graphrag/ingest/text` (+ approve) | RAG text ingestion |
| `/api/graphrag/*` | RAG query/retrieval |
| `/api/worldmodel/*`, `/api/design-center/*`, `/simulation/*` | Modelling & simulation |

## 5. Conventions & transport

| Aspect | Detail |
| --- | --- |
| Payloads | JSON; `multipart/form-data` for uploads |
| Upload ceiling | **60 MB** (`client_max_body_size 60m`) |
| Streaming | **SSE** for `agents/chat/stream`, `proposal-fill/*/stream`, `voice/stream-*` |
| WebSocket | `ws` ^8.18.0 — service cost calculator |
| Webhooks (inbound) | `/payments/webhook`, `/voice/recall-webhook`, `/voice/skribby-webhook` |
| Errors | `NextResponse.json({ error }, { status })`; 401/400/404/409/500 observed |
| Pagination | **No consistent convention found** (**API-2**) |
| Versioning | **None** — no `/v1/` prefix (**API-3**) |

**API-4 — webhook signature verification unverified.** The three inbound webhooks
are unauthenticated entry points; confirm each validates provider signatures
(LemonSqueezy, Recall, Skribby). If not, they are forgeable.

## 6. Gaps & required actions

| ID | Gap | Action |
| --- | --- | --- |
| **API-5** | No OpenAPI spec for the 131 Next.js routes | Generate one (e.g. `next-swagger-doc` + JSDoc, or Zod schemas → OpenAPI) |
| **API-6** | No Postman/Insomnia collection | Export `/openapi.json` for backend; author FE spec then export |
| **API-7** | No documented request/response schemas or examples | Adopt Zod validation at each handler; derive schemas |
| **API-8** | No API tests | Add contract tests, prioritising authz and tenant isolation |
| **API-9** | Frontend/backend path overlap (`/api/architecture/`) | Document the authoritative owner per path |
| **API-10** | No rate-limit/quota documentation per endpoint | Publish limits |

### Recommended delivery order

1. **Fix API-SEC-1/2/3** — do not document an API that can be trivially bypassed.
2. Export backend `/openapi.json` → Postman collection (**quick win, exists today**).
3. Introduce Zod request/response schemas on the highest-value routes
   (auth, tenants, projects, deals, proposal) and auto-generate OpenAPI.
4. Extend to all 131 routes; publish a combined spec behind the nginx origin.
