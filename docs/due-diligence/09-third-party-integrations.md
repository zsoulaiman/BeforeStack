# 09 — Third-Party Integrations, AI Tools & Required Subscriptions

**Status: VERIFIED.** Every entry has a confirmed call site or env declaration.

---

# PART A — External Dependencies (runtime)

## A.1 Blocking dependencies — product does not work without these

| Service | Env var | Used by | Consequence if absent |
| --- | --- | --- | --- |
| **Anthropic Claude** | `ANTHROPIC_API_KEY` | `claude_chatbot/agent.py`, all Diana endpoints, PiSales AI routes | **Total loss of core value.** Every AI feature (architecture generation, chat, proposal fill, recommendations) fails. Only LLM provider. |
| **Jina AI Embeddings** | `JINA_API_KEY` | `claude_chatbot/graphrag/embeddings_jina.py`, `ingest_files.py`, `retrieval.py` | **RAG silently degrades.** No ingestion, no retrieval grounding — Diana loses its knowledge base. |
| **PostgreSQL 16** | `DATABASE_URL` | Everything | Total outage (self-hosted container). |
| **Qdrant v1.12.4** | `QDRANT_URL` | RAG retrieval/ingest | RAG unavailable (self-hosted container). |
| **Redis 7** | `REDIS_URL` | Cache, sessions, rate limiting | Degraded; self-hosted container. |
| **JWT secret** | `JWT_SECRET` | Auth | **Fail-fast** — compose refuses to start (`:?` operator). |

> **Single-vendor AI concentration risk:** Anthropic is the sole LLM provider and
> Jina the sole embedding provider. There is no fallback provider or abstraction
> layer for either. An outage or pricing change at Anthropic halts the product.

## A.2 Feature-level dependencies — specific features break

| Service | Env var | Used by | Feature lost |
| --- | --- | --- | --- |
| **Google OAuth** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | `googleapis` ^168.0.0, `/api/auth/google/callback` | "Sign in with Google". **Currently blank in the running container — this feature is non-functional today.** |
| **SMTP (Hostinger)** | `SMTP_HOST/PORT/SECURE/USER/PASSWORD/FROM` | `nodemailer` ^7.0.10 | Email verification, invites, notifications. **`SMTP_USER`/`SMTP_PASSWORD` blank in the running container — email is non-functional today.** |
| **LemonSqueezy** | (keys in `PiSales/lib/lemonsqueezy.ts`) | `/api/payments/checkout`, `/api/payments/webhook` | **Payment gateway** — credit purchase and subscription checkout. |
| **Deepgram** | `DEEPGRAM_API_KEY` | `PiSales/lib/voice/deepgram-stt.ts`, `/api/voice/transcribe` | Speech-to-text transcription. |
| **Skribby** | `SKRIBBY_API_KEY` | `PiSales/lib/voice/skribby-bot.ts` | Meeting-bot transcription. |
| **Recall.ai** | `RECALL_API_KEY`, `RECALL_WEBHOOK_URL` | `/api/voice/recall-join`, `/api/voice/recall-webhook`, `/api/voice/{join,leave}-meeting` | Meeting bot join/leave + recording webhooks. |
| **Google Cloud Storage** | `GCS_BUCKET_NAME`, `GCS_PLATFORM_BUCKET`, `GCS_ENTERPRISE_BUCKET`, `GCS_SERVICE_ACCOUNT_PATH` | `@google-cloud/storage` (**optional dep**), `google-cloud-storage` (py) | Cloud file storage. **Currently bypassed:** `USE_LOCAL_STORAGE=true`. |
| **Google Cloud Billing API** | service account | `google-cloud-billing>=1.14.0` | Cloud cost/SKU pricing lookups. |
| **Google Cloud Asset API** | service account | `google-cloud-asset>=3.20.0` | Cloud inventory discovery (`routers/cloud_inventory.py`). |
| **Upstash Redis** | Upstash URL/token | `@upstash/ratelimit`, `@upstash/redis` | Managed rate limiting (may fall back to local Redis). |
| **GCP IAP** | `IAP_ENABLED=false` | `X-Goog-Authenticated-User-Email` header | Enterprise SSO — **disabled**. |

## A.3 Optional / conditional SDKs

| Dependency | Gate | Default behaviour |
| --- | --- | --- |
| **AWS (boto3)** | `INSTALL_MULTICLOUD=1` build arg | **Mocked** — `aws.*` ops tools return mock data |
| **Azure SDKs** | `INSTALL_MULTICLOUD=1` | **Mocked** — `azure.*` ops tools return mock data |
| **XGBoost / DoWhy** | `BUILD_EXTRAS=cognitive` | **Heuristic fallback** — Diana cognitive predictions are not ML-backed |
| **LibreOffice binary** | implicit OS dep of `libreoffice-convert` | Undeclared; document conversion may fail silently |
| **Neo4j** | declared but unused | **Dead dependency** — replaced by Qdrant |

> **Important for demos/claims:** multi-cloud (AWS/Azure) live operations and
> ML-backed predictions are **OFF by default**. Only GCP has real API
> integrations (Billing, Asset, Storage). Claiming "full multi-cloud support"
> would be inaccurate without setting `INSTALL_MULTICLOUD=1` and validating.

---

# PART B — CRM / Collaboration Integration Framework

A generic, per-tenant integration framework exists
(`postgres-init/04-integrations.sql`, `PiSales/migrations/create_integrations_table.sql`).

**Schema:** `integrations` (`tenant_id`, `provider`, `name`, `status`,
`UNIQUE(tenant_id, provider)`) → `integration_data` (`tenant_id`, `data_type`) →
`integration_sync_logs` (`sync_type`).

**API:** `/api/integrations`, `/api/integrations/connect`, `/api/integrations/[id]`.

**Provider identifiers present in code:**

```
google_workspace · slack · teams · jira
salesforce · hubspot · github · gitlab
```

| Category | Providers |
| --- | --- |
| CRM | `salesforce`, `hubspot` |
| Collaboration | `slack`, `teams`, `google_workspace` |
| Issue tracking | `jira` |
| Source control | `github`, `gitlab` |

**RISK INT-1 — maturity unverified.** The table, API, and provider identifiers
exist, but the seed row is **commented out**
(`04-integrations.sql`: `-- INSERT INTO integrations ... 'google_workspace' ... 'inactive'`).
Whether each provider has a working OAuth flow and sync implementation is
**NEEDS INPUT / requires per-provider code audit**. Do not present all eight as
production-ready without that audit.

**RISK INT-2 —** `/api/integrations` is one of the **19 routes that trust a
client-supplied `tenant_id`** (see RISK-01b in [03](./03-data-model-and-multi-tenancy.md)).
A caller could read another tenant's integration records, which may include
credentials.

---

# PART C — AI / ML Tooling

## C.1 Models in use

| Provider | Purpose | Notes |
| --- | --- | --- |
| **Anthropic Claude** | All generation, reasoning, tool use, vision (PDF image description during RAG ingest) | The **only** LLM provider |
| **Jina AI** | Text embeddings for RAG | The **only** embedding provider |

Tiering (single source of truth — `PiSales/lib/ai/models.ts` +
`claude_chatbot/config/models.py`):

| Tier | Default model | Use |
| --- | --- | --- |
| `MODEL_TIER_FAST` | `claude-haiku-4-5-20251001` | Routing, classification, cheap calls |
| `MODEL_TIER_WORK` | `claude-sonnet-4-6` | Default chat and work |
| `MODEL_TIER_FRONTIER` | `claude-opus-4-5-20251101` | Hard reasoning, synthesis |

`DIANA_AGENT_MAX_TOKENS=8192`.

**Deprecation:** `claude-sonnet-4-20250514` / `claude-opus-4-20250514` **retire
2026-06-15** — must not be reintroduced as defaults.

**Explicitly NOT used:** OpenAI, Vertex AI (as an LLM), Bedrock, Azure OpenAI,
Cohere. Confirmed by `docker-compose.yml:45` (*"Claude API key (only AI provider
used)"*) and absence of those SDKs.

## C.2 Algorithms & non-LLM computation

| Component | Library | Purpose |
| --- | --- | --- |
| Graph layout | `dagre` (JS), `networkx` (Py) | Architecture diagram auto-layout |
| Chunking | `langchain-text-splitters` | RAG document splitting |
| Vector search | Qdrant | Similarity retrieval (`chunk_embedding`) |
| Numerics | `numpy` | Calculations |
| **Gradient boosting** | `xgboost` (optional) | Diana predictions — **heuristic fallback by default** |
| **Causal inference** | `dowhy` (optional) | Diana causal analysis — **heuristic fallback by default** |
| Cost calculation | Custom + GCP Billing API + `cloud_armor_*_pricing` tables | SKU pricing |

## C.3 AI governance observations

**Strengths:** centralised model tiering; full agent tracing (`agent_runs`,
`tool_invocations`, `specialist_invocations`, `agent_feedback`); token/model
recorded per message (`chat_messages.tokens_used`, `.model`); usage metering
(`diana_usage_log`); credit enforcement server-side.

**Gaps:** no prompt-injection defence documented; no PII redaction before sending
customer documents to Anthropic/Jina; no model-output evaluation gate in CI
(an `evals/` suite exists in `testpaths` but is not a release gate); no
cost-ceiling / budget alarm on Anthropic spend.

---

# PART D — Required Subscriptions & Licences

## D.1 To run the product (production)

| # | Subscription | Tier | Necessity | Notes |
| --- | --- | --- | --- | --- |
| 1 | **Anthropic API** | Paid, usage-based | **MANDATORY** | Dominant variable cost. Opus (frontier tier) is the most expensive — audit tier routing to control spend. |
| 2 | **Jina AI Embeddings** | Free tier exists; paid for volume | **MANDATORY** | 745 MB / 409 PDFs already ingested implies meaningful embedding volume. |
| 3 | **Hosting** (VM/host for Docker) | Paid | **MANDATORY** | Currently a single host. |
| 4 | **Domain + TLS** (`psales.me`) | Paid | **MANDATORY** | — |
| 5 | **Hostinger email / SMTP** | Paid | **MANDATORY** for verification & invites | `info@psales.me`. |
| 6 | **LemonSqueezy** | Revenue-share | **MANDATORY** to monetise | Merchant of record; handles tax. |
| 7 | **Google Cloud project** | Pay-as-you-go | **REQUIRED** for GCS + Billing/Asset APIs, OAuth | OAuth client currently unconfigured. |
| 8 | **Google OAuth client** | Free | Required for Google sign-in | — |

## D.2 Per-feature subscriptions

| Feature | Subscription | Without it |
| --- | --- | --- |
| Voice transcription | **Deepgram** (paid, usage) | `/api/voice/transcribe` fails |
| Meeting bot transcription | **Skribby** (paid) | Skribby bot unavailable |
| Meeting join/record | **Recall.ai** (paid, per-hour) | `/api/voice/*-meeting` fails |
| Managed rate limiting | **Upstash Redis** (free tier available) | Falls back to self-hosted Redis |
| Live AWS operations | **AWS account** + `INSTALL_MULTICLOUD=1` | Mocked responses |
| Live Azure operations | **Azure subscription** + `INSTALL_MULTICLOUD=1` | Mocked responses |
| CRM sync | **Salesforce / HubSpot** licences (customer-side) | Integration inactive |
| Collaboration sync | **Slack / Teams / Jira / Google Workspace** (customer-side) | Integration inactive |

## D.3 To develop & test locally

| Requirement | Notes |
| --- | --- |
| Docker Desktop | 6 containers; ~2 GB+ images |
| Node.js 20 | CI baseline (`engines` says >=18, untested) |
| Python 3.11 + **uv** | Backend toolchain |
| **Anthropic API key** | **No mock/offline mode** — AI features untestable without a paid key |
| **Jina API key** | Required to test RAG ingestion/retrieval |
| GCP service-account JSON | `PiSales/mistio-account.json` bind-mounted read-only |
| LibreOffice | Undeclared OS dep for `libreoffice-convert` |
| Disk | ≥ 5 GB (RAG corpus alone is 745 MB; nested clone 1.7 GB) |

**RISK SUB-1 — no offline/mock AI mode.** Every developer and CI run that
exercises AI features consumes **paid** Anthropic and Jina quota. There is no
recorded-fixture or stub layer. This makes automated AI testing costly and is a
likely reason frontend tests are absent.

**RISK SUB-2 — secrets currently missing.** `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `SMTP_USER`, `SMTP_PASSWORD`, `ADMIN_BOOTSTRAP_EMAIL`,
`ADMIN_BOOTSTRAP_PASSWORD` are **blank in the running container**, so Google
sign-in, outbound email, and admin bootstrap are **non-functional in the current
deployment**. The `.env` was lost; these must be re-obtained.

**RISK SUB-3 — no cost controls.** No budget alarms, per-tenant quotas beyond the
prompt-credit system, or spend dashboards for Anthropic/Deepgram/Recall usage.

## D.4 Licensing

| Item | Licence |
| --- | --- |
| This project | **MIT** (`PiSales/package.json:7`) — verify this is intended for a commercial product |
| Monaco Editor | MIT |
| ReactFlow (`@xyflow/react`) | MIT (commercial Pro tier exists for advanced features) |
| Next.js / React / Tailwind | MIT |
| PostgreSQL / Redis / nginx | PostgreSQL / BSD-3 / BSD-2 |
| Qdrant | Apache 2.0 |
| **`xlsx` (SheetJS)** | Apache 2.0 for the community build — **confirm the source/registry**, as SheetJS moved distribution off npm |
| `libreoffice-convert` → LibreOffice | **MPL 2.0 / LGPL** — copyleft; review before redistribution |

**ACTION:** the `MIT` licence on a proprietary commercial platform is likely
unintended. Confirm and change to `UNLICENSED`/proprietary if so.

---

# PART E — Consolidated vendor list (for DPA / sub-processor register)

Vendors that **receive customer data** — required for the GDPR sub-processor
register referenced in [04](./04-localization-and-compliance.md):

| Vendor | Data transferred | Sensitivity |
| --- | --- | --- |
| **Anthropic** | Prompts, RFP/document content, architecture data | **HIGH** — may contain client confidential data |
| **Jina AI** | Document chunks for embedding | **HIGH** — full corpus text |
| **Google Cloud** | Uploaded files (GCS), OAuth identity | **MEDIUM** |
| **Deepgram** | Meeting audio | **HIGH** — voice, possibly PII |
| **Skribby** | Meeting audio/transcripts | **HIGH** |
| **Recall.ai** | Meeting recordings | **HIGH** |
| **LemonSqueezy** | Billing identity, payment metadata | **MEDIUM** — PCI handled by vendor |
| **Hostinger** | Email addresses, message content | **MEDIUM** |
| **Upstash** | Rate-limit keys (identifiers) | **LOW** |

**NEEDS INPUT:** confirm whether DPAs are executed with each, and whether
Anthropic zero-retention / no-training terms are in place for customer content.
