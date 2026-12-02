# Technical Due-Diligence Pack — PiSales / Cloud Solutions Platform

Evidence-based technical documentation for the PiSales presales platform
(`cloud-solutions-platform` v2.0.0).

## How to read this pack

Every claim in these documents is **grounded in a cited file path in this
repository**. Where something could not be verified in code, it is explicitly
marked rather than assumed:

| Marker | Meaning |
| --- | --- |
| **VERIFIED** | Confirmed by reading the referenced source file. |
| **GAP** | Feature/artefact does not exist in the codebase. Needs building. |
| **RISK** | Verified to exist but with a defect or security/scale concern. |
| **NEEDS INPUT** | Business knowledge only the product owner can supply. |

> No business rule, SLA, customer name, or compliance certification is asserted
> anywhere in this pack unless it was found in the code. Sections that require
> product-owner knowledge are left as structured questionnaires.

## Documents

| # | Document | Requested status | Actual state |
| --- | --- | --- | --- |
| 01 | [High-Level Architecture (HLA)](./01-high-level-architecture.md) | In process | **Complete** — diagrams generated from `docker-compose.yml` + code |
| 02 | [Infrastructure Details](./02-infrastructure.md) | In process | **Complete** — hosting, CI/CD, containers, network topology |
| 03 | [Data Models & Multi-Tenancy (ERD)](./03-data-model-and-multi-tenancy.md) | Added / in process | **Complete** — 46 tables mapped; multi-tenancy verdict included |
| 04 | [Localization & Compliance Readiness](./04-localization-and-compliance.md) | "added yes" | **Corrected** — see warning below |
| 05 | [Functional Spec / PRD](./05-functional-spec-prd.md) | Not started | **Skeleton** — needs product-owner input |
| 06 | [Technology Stack & Versioning](./06-technology-stack.md) | Not started | **Complete** — exact pinned versions |
| 07 | [Use Case Catalog](./07-use-case-catalog.md) | Not started | **Complete** — derived from routes + schema |
| 08 | [API Documentation](./08-api-documentation.md) | Not started | **Complete inventory** — OpenAPI spec is a GAP |
| 09 | [Third-Party Integrations & Subscriptions](./09-third-party-integrations.md) | Not started | **Complete** — incl. required paid tiers |

## Executive summary of findings

The platform is a **substantial, working two-tier application** (Next.js 15 +
FastAPI) with 131 frontend API routes, 46 database tables, an agentic AI layer,
and a Qdrant-backed RAG pipeline. It is deployed and healthy.

However, three of the areas you listed as "added / done" are **not actually
satisfied by the codebase**. Correcting these expectations is the single most
important output of this pack:

### 1. Multi-tenancy is PARTIAL, not complete

`tenants` and `tenant_users` tables exist, but **`tenant_id` appears in only 6
of 46 tables** (`integrations`, `integration_data`, `tenant_users`, `agent_runs`,
`subscriptions`, `payment_logs`). Core delivery data — `projects`, `deals`, `architectures`,
`documents`, `chat_sessions`, `conversations`, `recommendations`, `qa_data` — is
**not tenant-scoped**. There is **no PostgreSQL Row-Level Security anywhere**.
Two competing tenancy models coexist (`organizations` vs `tenants`).

**Strict data isolation between clients cannot currently be claimed.** Full
detail and remediation plan: [03](./03-data-model-and-multi-tenancy.md).

### 2. Localization is NOT implemented — this contradicts the "added yes" status

There is **no i18n framework** in the codebase (no `next-intl`, no
`react-i18next`, no locale files, no `defaultLocale`). There is no multi-language
support, no timezone strategy beyond storing `TIMESTAMPTZ`, and only incidental
currency fields. See [04](./04-localization-and-compliance.md).

### 3. Regulatory compliance is a PRODUCT FEATURE, not a platform posture

The platform can **assess a customer's cloud architecture** against GDPR, HIPAA,
PCI-DSS, SOC 2, ISO 27001, NIST and FedRAMP (`PiSales/app/api/compliance/`).
That is **not the same as the platform itself being compliant**. No DSR/erasure
endpoint, consent management, data-residency control, audit-log retention policy,
or DPA tooling exists. See [04](./04-localization-and-compliance.md).

### Critical security finding (unblocked, affects tenancy claims)

`PiSales/app/api/tenants/route.ts` derives caller identity from an
**unauthenticated `?user_email=` query parameter** as a fallback. Any caller can
impersonate any user. This is documented as **RISK-01** in
[03](./03-data-model-and-multi-tenancy.md) and must be fixed before any
multi-tenant or compliance claim is made externally.

Additionally, `PiSales/app/api/tenants/route.ts` queries `roles`, `user_roles`
tables that are **never created by any migration** — those code paths fail at
runtime (**RISK-02**).

## Provenance

- Repository: `isolutions-sa/cloud-solutions-platform` (branch `main`)
- Frontend package: `PiSales/package.json` → `cloud-solutions-platform@2.0.0`
- Backend package: `claude_chatbot/pyproject.toml` → `cloud-architecture-assistant@2.0.0`
- Orchestration: `docker-compose.yml` (6 services)
- Schema: `postgres-init/*.sql` (10 files) + `PiSales/migrations/*.sql` (3 files)
