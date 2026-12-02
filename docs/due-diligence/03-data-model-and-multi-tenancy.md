# 03 — Data Models & Multi-Tenancy (ERD)

**Status: VERIFIED** against `postgres-init/*.sql` (10 files) and
`PiSales/migrations/*.sql` (3 files). **46 tables** across **2 databases**.

---

# PART A — Multi-Tenancy Assessment (the critical question)

> **Question asked:** *Can multiple clients/industries use the same instance with
> strict data isolation?*
>
> ## Verdict: **NO — not today.** Multi-tenancy is *partially* implemented.
>
> A tenant **identity** model exists. A tenant **isolation** model does not.

## A.1 What exists

| Capability | State |
| --- | --- |
| Tenant registry (`tenants`: id, name, slug, domain, subscription_tier, status) | **VERIFIED** |
| Tenant membership + roles (`tenant_users`: role, status, invited_by) | **VERIFIED** |
| Slug-based tenant addressing (`/api/tenants/by-slug/[slug]`) | **VERIFIED** |
| Tenant invite flow (`/api/tenants/[id]/invite`) | **VERIFIED** |
| Super-admin cross-tenant view | **VERIFIED** |
| Per-tenant billing (`subscriptions`, `payment_logs`) | **VERIFIED** |
| Per-tenant integrations (`integrations`, `integration_data`) | **VERIFIED** |

## A.2 What is missing — the isolation gap

**Only 6 of 46 tables carry `tenant_id`:**

```
integrations · integration_data · tenant_users · agent_runs
subscriptions · payment_logs
```

**All core delivery data is NOT tenant-scoped:**

```
projects        deals           architectures      architecture_versions
documents       chat_sessions   chat_messages      conversations
messages        recommendations qa_data            compliance_checks
activity_log    file_uploads    share_links        notifications
project_members project_metrics deal_documents     deal_activities
team_members    diana_conversations  diana_messages  architecture_session_state
```

These scope by `user_email`, `user_id`, or `organization_id` instead.

### Blocking findings

| ID | Finding | Impact |
| --- | --- | --- |
| **RISK-01** | **Identity is taken from an unauthenticated query parameter — in 53 of 131 routes (40%).** `getUserFromRequest()` falls back to `url.searchParams.get('user_email')` when the IAP header is absent. Any caller can impersonate any user with `?user_email=victim@corp.com`. This is a copy-pasted pattern, not a one-off. | **CRITICAL** — total authz bypass; defeats every isolation claim. `@/Users/user/Documents/presales platform/Presales-Platform/PiSales/app/api/tenants/route.ts:12-19` |
| **RISK-01b** | **The tenant boundary is asserted by the client — in 19 routes.** These read `url.searchParams.get('tenant_id')` and trust it. A caller can read/write another tenant's data by simply changing `?tenant_id=`. Affected areas include `knowledge-bank`, `compliance/rules`, `compliance/check`, `integrations`, `rfp`, `roles`, `permissions/my-permissions`, `team/permissions`, `presales-activities`. | **CRITICAL** — the few tables that *do* have `tenant_id` still provide no isolation, because the discriminator is attacker-controlled. `PiSales/app/api/compliance/rules/route.ts:24` |
| **RISK-02** | `roles`, `user_roles` are queried but **never created by any migration**. Verified: no `CREATE TABLE` for them in any `.sql`. | Role/permission code paths fail at runtime; "Super Admin" check cannot succeed. `PiSales/app/api/tenants/route.ts:93-104,154-160` |
| **RISK-03** | **No PostgreSQL Row-Level Security.** Zero `ROW LEVEL SECURITY` / `CREATE POLICY` statements exist. | Isolation depends entirely on every developer writing a correct `WHERE` clause in all 131 routes. One omission = cross-tenant leak. |
| **RISK-04** | **Two competing tenancy models.** `organizations`/`organization_members` (platform_db) and `tenants`/`tenant_users` (public db) both exist, unlinked — no FK between them. | Ambiguous source of truth; `projects.organization_id` is also **nullable**. |
| **RISK-05** | Tenant scoping via **denormalized `user_email` strings** (`projects`, `deals`, `conversations`, `organizations`). No FK to `users`. | Email change orphans data; no referential integrity; no tenant boundary. |
| **RISK-06** | `tenant_users.tenant_id` is `VARCHAR(255)` with **no foreign key** to `tenants(id)`. | Orphan memberships possible. |
| **RISK-07** | `share_links` grants external client access by token with optional password/expiry — but has **no tenant_id**. | Public-facing surface outside any tenant boundary. |

### A.3 Isolation model comparison

| Requirement for "strict isolation" | Status |
| --- | --- |
| Every tenant-owned row carries a tenant discriminator | **FAIL** (6/46) |
| Database-enforced isolation (RLS / separate schema / separate DB) | **FAIL** (none) |
| Trusted server-side tenant context from the session | **FAIL** (query-param identity) |
| Single, unambiguous tenancy model | **FAIL** (two models) |
| Referential integrity on tenant keys | **FAIL** (no FKs, VARCHAR keys) |
| Per-tenant storage isolation | **FAIL** (shared `pisales_uploads` volume) |
| Per-tenant vector isolation in RAG | **FAIL** (single Qdrant collection `chunk_embedding`) |
| Cross-tenant audit trail | **PARTIAL** (`activity_log` has `organization_id`, not `tenant_id`) |

**Multi-industry readiness:** `organizations.industry` exists as a free-text
column, but there is **no industry-specific configuration, data model, or
workflow branching** anywhere. Multi-industry support is a **GAP**.

### A.4 Remediation roadmap to true multi-tenancy

| Phase | Work | Why |
| --- | --- | --- |
| **P0** | Remove the `?user_email=` fallback; derive identity **only** from the verified JWT/IAP header | Without this, nothing else matters |
| **P0** | Create the missing `roles`, `user_roles`, `permissions` tables (or delete the dead code) | Fix runtime failures |
| **P1** | Pick **one** tenancy model (recommend `tenants`); migrate/retire `organizations` | Remove ambiguity |
| **P1** | Add `tenant_id NOT NULL` + FK to all 40 tenant-owned tables; backfill from existing ownership | Precondition for isolation |
| **P1** | Enable **RLS** on every tenant table with `USING (tenant_id = current_setting('app.tenant_id'))`; set `app.tenant_id` per request from the session | Database-enforced, not developer-dependent |
| **P2** | Namespace uploads per tenant (`uploads/<tenant_id>/…`) | Storage isolation |
| **P2** | Add `tenant_id` to Qdrant payloads + mandatory filter on retrieval | Prevent RAG cross-tenant leakage |
| **P2** | Add cross-tenant access tests to CI | Prevent regression |

---

# PART B — Entity Relationship Diagram

## B.1 Database split

| Database | Purpose | Init |
| --- | --- | --- |
| `platform_db` | Main application (users, projects, deals, architectures, AI) | `01-init-platform.sql` … `10-architecture-state.sql` |
| `enterprise_db` | Separate enterprise scope; created but sparsely used | `01-init-platform.sql:8-9` |

Both are served by the **same** Postgres 16 instance and the same `postgres`
superuser — separation is logical only.

## B.2 Core ERD — identity, tenancy, delivery

```
┌──────────────┐         ┌────────────────┐        ┌──────────────┐
│   tenants    │1───────*│  tenant_users  │*──────1│    users     │
│ id (VARCHAR) │         │ tenant_id (no  │        │ id VARCHAR36 │
│ slug UNIQUE  │         │   FK! RISK-06) │        │ email UNIQUE │
│ domain       │         │ role, status   │        │ password_hash│
│ subscription │         └────────────────┘        │ iap_user_id  │
│ _tier,status │                                   │ role         │
└──────────────┘                                   └──────┬───────┘
      ╎ (no FK — RISK-04)                                 │
      ╎                                                   │
┌──────────────┐        ┌─────────────────────┐            │
│organizations │1──────*│organization_members │*───────────┤
│ id SERIAL    │        │ role: OWNER/ADMIN/  │            │
│ industry     │        │  MEMBER/VIEWER      │            │
│ user_email   │        │ permissions JSONB   │            │
└──────┬───────┘        └─────────────────────┘            │
       │0..1                                              │
       ▼                                                  │
┌───────────────────────────────────────────┐              │
│                projects                   │              │
│ id SERIAL · organization_id (NULLABLE)    │              │
│ user_email (denormalized — RISK-05)       │              │
│ client_name · provider · status · budget  │              │
│ NO tenant_id  ◄── isolation gap           │              │
└──┬────┬────┬─────┬──────┬──────┬──────┬───┘              │
   │    │    │     │      │      │      │                  │
   │    │    │     │      │      │      └──*project_members*┘
   │    │    │     │      │      │
   │    │    │     │      │      └──► qa_data (1:1)
   │    │    │     │      └────────► project_metrics (per-day)
   │    │    │     └───────────────► share_links (token, expiry)
   │    │    └─────────────────────► documents ──► architecture_id
   │    └──────────────────────────► deals ──┬──► deal_documents
   │                                         └──► deal_activities
   ▼
┌────────────────────┐      ┌────────────────────────┐
│   architectures    │1────*│ architecture_versions  │
│ shapes JSONB       │      │ version_number UNIQUE  │
│ connections JSONB  │      │ change_note            │
│ is_template        │      └────────────────────────┘
│ compliance_status  │
│ review_status      │──► recommendations, compliance_checks
└────────────────────┘
```

## B.3 AI / agent subsystem

```
conversations ──* messages            (session_id, architecture JSONB)
chat_sessions ──* chat_messages       (mode: GENERAL|PROPOSAL|ARCHITECTURE|
                                       FINOPS|SALES; tokens_used, model)
diana_conversations ──* diana_messages
diana_usage_log · diana_user_requests

agent_runs (HAS tenant_id ✓)
   ├──* tool_invocations
   ├──* specialist_invocations
   └──* agent_feedback

architecture_session_state   (designer session persistence)
```

## B.4 Billing / credits

```
prompt_credit_accounts (PK user_email)
   free_credits=10 · purchased_credits · used_credits · is_exhausted
        │
        ├──* prompt_credit_transactions
        └──* prompt_credit_payments (provider, external_payment_id, currency)

subscriptions  (tenant_id ✓)  ──*  payment_logs (tenant_id ✓)
```

Credits are keyed on **`user_email`, not tenant** — per-user, not per-tenant
billing at the credit layer.

## B.5 Integrations & reference data

```
integrations (tenant_id ✓, UNIQUE(tenant_id, provider))
   ├──* integration_data (tenant_id ✓, data_type)
   └──* integration_sync_logs

cloud_armor_standard_pricing · cloud_armor_enterprise_pricing · cloud_armor_sync_log
   └── GCP Cloud Armor SKU pricing cache

file_uploads (upload_type: LOGO|ICON|SERVICE_ACCOUNT|DOCUMENT|ATTACHMENT, checksum)
notifications · activity_log · team_members
```

## B.6 Schema conventions

| Convention | Detail |
| --- | --- |
| PK style | **Inconsistent** — `users`/`tenants` use `VARCHAR` UUID; most others `SERIAL` int |
| Timestamps | `TIMESTAMP WITH TIME ZONE DEFAULT NOW()` — good (UTC-safe) |
| `updated_at` | Auto-maintained by a trigger applied to **every** table having the column (`01-init-platform.sql:517-539`) |
| Soft delete | **None** — all FKs are `ON DELETE CASCADE` or `SET NULL`; deletions are permanent |
| Enums | `VARCHAR` + `CHECK` constraints (not native enums) |
| Flexible fields | `JSONB` for `settings`, `metadata`, `shapes`, `connections`, `permissions` |
| Indexes | Present on all FKs and common filters — reasonable coverage |
| Money | `NUMERIC(15,2)` — correct choice (no floats) |

## B.7 Data-model risks beyond tenancy

| ID | Risk |
| --- | --- |
| **DM-1** | `users` has **duplicated columns**: `password` *and* `password_hash`; `email` *and* `user_email`; `profile_picture` *and* `image`. Ambiguous source of truth. |
| **DM-2** | No soft delete + `CASCADE` everywhere → deleting a project irreversibly destroys deals, documents, architectures, and audit rows. |
| **DM-3** | `architectures.shapes`/`connections` are unvalidated JSONB — no schema enforcement on the canvas payload. |
| **DM-4** | `activity_log` stores `ip_address` + `user_agent` (**personal data**) with **no retention policy** — GDPR-relevant (see [04](./04-localization-and-compliance.md)). |
| **DM-5** | Mixed PK types complicate joins and generic tooling. |
| **DM-6** | Two `users`-table definitions exist (`01-init-platform.sql` and `06-init-public-db.sql` with extra `failed_login_attempts`, `locked_until`, verification-token columns) across the two DBs — divergent user models. |
