# 07 — Use Case Catalog

**Status: derived from verified artefacts** (131 API routes, 46 tables, 12 backend
routers, UI components).

## How to read the status column

| Status | Meaning |
| --- | --- |
| **SHIPPED** | API route + persistence + UI all verified present |
| **PARTIAL** | Exists but with a verified defect, disabled dependency, or missing piece |
| **SCAFFOLD** | Schema/route exists; end-to-end behaviour unverified — needs a functional test |
| **PENDING** | Not implemented |

> **Caveat:** presence of a route, table, and component proves the capability is
> *built*; it does not prove it is *correct*. Cells marked SCAFFOLD need
> functional QA. No end-to-end test suite exists to confirm behaviour
> ([06](./06-technology-stack.md) TS-3).

---

## 1. Identity & Access

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-01 | Register with email/password | **SHIPPED** | `/auth/register`, bcrypt, `users` |
| UC-02 | Log in / log out | **SHIPPED** | `/auth/login`, `/auth/logout`, JWT |
| UC-03 | Verify email address | **PARTIAL** | `/auth/verify-email` + token columns exist, but **SMTP creds blank** → emails cannot send |
| UC-04 | Reset forgotten password | **PARTIAL** | `/auth/forgot-password` — same SMTP blocker |
| UC-05 | Sign in with Google | **PARTIAL** | `/auth/google/*` implemented, but **`GOOGLE_CLIENT_ID/SECRET` blank** → non-functional |
| UC-06 | Enterprise SSO via GCP IAP | **PARTIAL** | Header handling exists; `IAP_ENABLED=false` |
| UC-07 | Account lockout after failed logins | **SCAFFOLD** | `failed_login_attempts`, `locked_until` columns; enforcement logic unverified |
| UC-08 | Manage own profile / avatar | **SHIPPED** | `/profile`, `/upload/profile-picture` |
| UC-09 | Bootstrap first admin | **PARTIAL** | `02-seed-ceo.sql` + `ADMIN_BOOTSTRAP_*` — **blank** in deployment |
| UC-10 | Assign roles / permissions | **BROKEN** | `/roles`, `/permissions`, `/users/[id]/roles` query **non-existent `roles`/`user_roles` tables** (RISK-02) |

## 2. Tenancy & Organisations

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-11 | Create a tenant | **SHIPPED** | `/tenants` POST, slug generation, owner assignment |
| UC-12 | List my tenants | **SHIPPED** | `/tenants/my-tenants` |
| UC-13 | Resolve tenant by slug | **SHIPPED** | `/tenants/by-slug/[slug]` |
| UC-14 | Invite user to tenant | **SCAFFOLD** | `/tenants/[id]/invite`; delivery depends on broken SMTP |
| UC-15 | Switch active tenant | **SHIPPED** | `/auth/switch-tenant` |
| UC-16 | Super-admin views all tenants | **BROKEN** | Depends on missing `roles` table (RISK-02) |
| UC-17 | **Strict cross-tenant data isolation** | **PENDING** | Only 6/46 tables have `tenant_id`; no RLS; client-supplied `tenant_id` (RISK-01b). See [03](./03-data-model-and-multi-tenancy.md) |
| UC-18 | Manage organisations + members | **SHIPPED** | `/organizations/*`, `organization_members` roles |
| UC-19 | Industry-specific configuration | **PENDING** | `organizations.industry` is free text; no branching logic |

## 3. Project & Engagement Management

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-20 | CRUD projects | **SHIPPED** | `/projects`, `/projects/[id]`, `projects` |
| UC-21 | Assign project team + responsibilities | **SHIPPED** | `project_members` (OWNER/ARCHITECT/MEMBER/VIEWER) |
| UC-22 | Track project status/priority/budget | **SHIPPED** | Status/priority CHECK constraints, `budget`, `estimated_value` |
| UC-23 | Structured discovery Q&A | **SHIPPED** | `/projects/[id]/qa`, `qa_data.sections`, completion % |
| UC-24 | AI-extract Q&A from documents | **SHIPPED** | `/ai/extract-qa` |
| UC-25 | AI-suggest Q&A answers | **SHIPPED** | `/ai/suggest-answers` |
| UC-26 | Per-project daily metrics | **SCAFFOLD** | `project_metrics` table; population job unverified |
| UC-27 | Upload project/org logos | **SHIPPED** | `/upload/project-logo`, `/upload/org-logo` |
| UC-28 | Store cloud service account | **SHIPPED** | `/upload/service-account`, `file_uploads` |

## 4. Architecture Design (core differentiator)

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-29 | AI-generate architecture from prompt | **SHIPPED** | Diana → `{nodes, edges}` |
| UC-30 | Visual drag-drop designer | **SHIPPED** | ReactFlow `@xyflow/react` 12.9.3, custom nodes/edges/handles |
| UC-31 | Auto-layout diagram | **SHIPPED** | `dagre` / `networkx` |
| UC-32 | Push AI proposal to editable canvas | **SHIPPED** | "Open in Canvas" → `?import=diana` |
| UC-33 | Version architectures | **SHIPPED** | `architecture_versions`, `UNIQUE(architecture_id, version_number)` |
| UC-34 | Persist designer session state | **SHIPPED** | `architecture_session_state` (`10-architecture-state.sql`) |
| UC-35 | Analyze architecture | **SHIPPED** | `/architecture/analyze` |
| UC-36 | Apply AI recommendation to diagram | **SHIPPED** | `/architecture/apply-recommendation`, `recommendations` |
| UC-37 | Generate Terraform (IaC) from diagram | **SHIPPED** | `/architecture/terraform`, Monaco viewer, multi-file output |
| UC-38 | Architecture templates library | **SCAFFOLD** | `is_template`, `template_category` columns |
| UC-39 | Review/approve architecture | **SCAFFOLD** | `review_status`, `reviewed_by`, `reviewed_at` |
| UC-40 | Multi-cloud service catalog (AWS/Azure/GCP) | **PARTIAL** | Icons/catalog present; **live AWS/Azure ops mocked** unless `INSTALL_MULTICLOUD=1` |
| UC-41 | Collaborative canvas comments/presence | **SCAFFOLD** | `/canvas/comments`, `/canvas/presence` — realtime backing unverified |
| UC-42 | Export diagram as image | **SHIPPED** | `html-to-image` / `dom-to-image` / `html2canvas` |

## 5. Cost & FinOps

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-43 | Per-service cost calculation | **SHIPPED** | Service config modal + WebSocket `quickUpdate` |
| UC-44 | GCP SKU lookup | **SHIPPED** | `/skus/gcp`, `google-cloud-billing` |
| UC-45 | AI SKU recommendation | **SHIPPED** | `/diana/recommend-skus` |
| UC-46 | Cloud Armor pricing | **SHIPPED** | `cloud_armor_standard_pricing`, `_enterprise_pricing`, `_sync_log` |
| UC-47 | Export cost summary | **SHIPPED** | `/export/cost-summary`, `exceljs` |
| UC-48 | Cloud inventory discovery | **SHIPPED** | `routers/cloud_inventory.py`, `google-cloud-asset` |
| UC-49 | Cost savings estimation | **SHIPPED** | `recommendations.estimated_savings` |
| UC-50 | Multi-currency cost display | **PENDING** | USD-only; no FX ([04](./04-localization-and-compliance.md)) |

## 6. Proposals & RFP

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-51 | Upload & analyze RFP | **SHIPPED** | `/rfp/analyze`, `/rfp/analyses`, PDF/DOCX parsers |
| UC-52 | Extract RFP questions | **SHIPPED** | `/rfp/[id]/questions` |
| UC-53 | Chat about an RFP | **SHIPPED** | `/rfp/chat` |
| UC-54 | RFP-grounded proposal auto-fill | **SHIPPED** | `proposal_fill/` + `rfp_index.py`; requirement citations (section/pages) |
| UC-55 | Stream fill progress to UI | **SHIPPED** | `/proposal-fill/prepare/stream`, `/run/stream` (SSE) |
| UC-56 | Generate proposal document | **SHIPPED** | `/proposal/generate`, `docxtemplater` |
| UC-57 | Preview proposal | **SHIPPED** | `/proposal/preview` |
| UC-58 | Download final .docx | **SHIPPED** | `/proposal-fill/download/[run_id]` |
| UC-59 | Manage proposal templates | **SHIPPED** | `/proposal/templates`, `/[id]` |
| UC-60 | Export to PDF/Excel | **SHIPPED** | `jspdf`, `exceljs`, `libreoffice-convert` (**needs LibreOffice binary**) |
| UC-61 | Document approval workflow | **SCAFFOLD** | `documents.status`, `approved_by`, `approved_at` |

## 7. Presales / Deal Management

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-62 | CRUD deals through pipeline | **SHIPPED** | `/presales/deals`; 8 stages SALES→WON/LOST |
| UC-63 | Record deal outcome + reasons | **SHIPPED** | `/presales/deals/[id]/outcome`, `win_reasons`, `loss_reasons` |
| UC-64 | Track competitors | **SHIPPED** | `deals.competitors TEXT[]` |
| UC-65 | Win probability | **SCAFFOLD** | `probability`, `win_probability` columns; scoring model unverified |
| UC-66 | Attach & analyze deal documents | **SHIPPED** | `/presales/deals/documents`, `deal_documents.analysis` |
| UC-67 | Deal activity timeline | **SHIPPED** | `deal_activities` |
| UC-68 | Presales analytics & KPIs | **SHIPPED** | `/presales/analytics`, `/presales/kpis`, `/dashboard/kpis` |
| UC-69 | Find similar past deals | **SHIPPED** | `/presales/similar` |
| UC-70 | Reference/case-study library | **SHIPPED** | `/presales/references` |
| UC-71 | Team performance tracking | **SHIPPED** | `/team/performance`, `team_members` |

## 8. Knowledge Bank & RAG

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-72 | Ingest documents into RAG | **PARTIAL** | `ingest_files.py` is **manual/batch only** — no auto-ingest on upload |
| UC-73 | Semantic search over corpus | **SHIPPED** | Qdrant + `retrieval.py` |
| UC-74 | Knowledge bank CRUD | **SHIPPED** | `/knowledge-bank`, `/[id]` |
| UC-75 | AI match knowledge to need | **SHIPPED** | `/knowledge-bank/ai-match` |
| UC-76 | Extract structured knowledge | **SHIPPED** | `/knowledge-bank/extract` |
| UC-77 | Solution pattern library | **SHIPPED** | `/knowledge-bank/solution-patterns`, `/patterns` |
| UC-78 | Knowledge analytics | **SHIPPED** | `/knowledge-bank/analytics` |
| UC-79 | PDF image understanding at ingest | **SHIPPED** | Claude Vision in ingestion |
| UC-80 | Delete document from vector store | **PENDING** | No deletion path — GDPR-relevant ([04](./04-localization-and-compliance.md)) |
| UC-81 | Per-tenant knowledge isolation | **PENDING** | Single Qdrant collection, no tenant filter |

## 9. AI Assistant (Diana)

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-82 | Multi-turn AI chat | **SHIPPED** | `/diana/conversations`, `/conversation/[id]` |
| UC-83 | Mode-specific chat | **SHIPPED** | `chat_sessions.mode`: GENERAL/PROPOSAL/ARCHITECTURE/FINOPS/SALES |
| UC-84 | Streaming agent responses | **SHIPPED** | `/agents/chat/stream` (SSE) |
| UC-85 | Tiered model routing (cost control) | **SHIPPED** | fast/work/frontier tiers, single source of truth |
| UC-86 | Agent run tracing | **SHIPPED** | `agent_runs`, `tool_invocations`, `specialist_invocations` |
| UC-87 | Agent feedback capture | **SHIPPED** | `agent_feedback` |
| UC-88 | Free-tier credit metering | **SHIPPED** | `prompt_credit_accounts` (10 free), server-enforced via nginx carve-out |
| UC-89 | Usage logging | **SHIPPED** | `diana_usage_log`, `chat_messages.tokens_used/model` |
| UC-90 | ML-backed predictions (XGBoost/DoWhy) | **PARTIAL** | **Heuristic fallback by default**; needs `BUILD_EXTRAS=cognitive` |
| UC-91 | Mental model / world model | **SCAFFOLD** | `routers/mental_model.py`, `/api/worldmodel/*` |
| UC-92 | Simulation | **SCAFFOLD** | `/simulation/*` |

## 10. Voice & Meetings

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-93 | Speech-to-text | **SHIPPED** | `/voice/transcribe`, Deepgram (**paid key required**) |
| UC-94 | Text-to-speech | **SHIPPED** | `/voice/speak`, `/voice/stream-speak` |
| UC-95 | Voice chat with Diana | **SHIPPED** | `/voice/chat`, `/voice/stream-chat`, `/voice/diana-context` |
| UC-96 | Bot joins/leaves meeting | **SHIPPED** | `/voice/{join,leave}-meeting`, `/voice/recall-join`, Recall.ai |
| UC-97 | Meeting transcript webhooks | **PARTIAL** | `/voice/recall-webhook`, `/voice/skribby-webhook` — **signature verification unverified** (API-4) |
| UC-98 | Meeting notes | **SHIPPED** | `/meeting-notes` |

## 11. Compliance & Governance (product feature)

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-99 | Define compliance rules | **SHIPPED** | `/compliance/rules` |
| UC-100 | Check architecture vs framework | **SHIPPED** | `/compliance/check`, `compliance_checks` |
| UC-101 | Multi-framework coverage | **SHIPPED** | GDPR, HIPAA, PCI-DSS, SOC2, ISO 27001, NIST, FedRAMP |
| UC-102 | Remediation guidance | **SHIPPED** | `compliance_checks.remediation` |
| UC-103 | Audit trail of user actions | **SHIPPED** | `activity_log` (IP, user agent, old/new) — **no retention policy** |
| UC-104 | **Platform's own** GDPR/HIPAA compliance | **PENDING** | See [04](./04-localization-and-compliance.md) — distinct from UC-99..102 |

## 12. Client-Facing & Collaboration

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-105 | Share portal link with client | **SHIPPED** | `share_links`: token, granular permissions, expiry, max views, optional password |
| UC-106 | Notifications | **SHIPPED** | `/notifications`, `notifications` |
| UC-107 | Alerts | **SHIPPED** | `/alerts` |
| UC-108 | Activity feed | **SHIPPED** | `/activities`, `/presales-activities` |
| UC-109 | Global search | **SHIPPED** | `/search` |
| UC-110 | Support tickets & tiers | **SHIPPED** | `/support/tickets`, `/support/tiers` |

## 13. Billing & Integrations

| ID | Use case | Status | Evidence / notes |
| --- | --- | --- | --- |
| UC-111 | Purchase credits (checkout) | **SHIPPED** | `/payments/checkout`, LemonSqueezy |
| UC-112 | Payment webhook fulfilment | **PARTIAL** | `/payments/webhook` — signature verification unverified |
| UC-113 | Subscription management | **SHIPPED** | `/payments/subscription`, `subscriptions`, `payment_logs` |
| UC-114 | Connect CRM/collab integration | **SCAFFOLD** | 8 providers named; per-provider OAuth/sync **unverified**; seed row commented out |
| UC-115 | Integration sync logging | **SCAFFOLD** | `integration_sync_logs` |
| UC-116 | Agent integration catalog | **SHIPPED** | `/agents/integrations/catalog` |

---

## 14. Coverage summary

| Domain | Shipped | Partial | Scaffold | Pending/Broken |
| --- | --- | --- | --- | --- |
| Identity & access | 3 | 5 | 1 | 1 |
| Tenancy & orgs | 5 | 0 | 1 | 3 |
| Projects | 7 | 0 | 1 | 0 |
| Architecture design | 10 | 1 | 3 | 0 |
| Cost & FinOps | 7 | 0 | 0 | 1 |
| Proposals & RFP | 10 | 0 | 1 | 0 |
| Presales & deals | 9 | 0 | 1 | 0 |
| Knowledge & RAG | 7 | 1 | 0 | 2 |
| Diana AI | 8 | 1 | 2 | 0 |
| Voice & meetings | 5 | 1 | 0 | 0 |
| Compliance | 5 | 0 | 0 | 1 |
| Client-facing | 6 | 0 | 0 | 0 |
| Billing & integrations | 3 | 1 | 2 | 0 |

**Interpretation:** the product's **core value chain is genuinely built** —
requirements capture → AI architecture generation → editable canvas → cost →
Terraform → RFP-grounded proposal. Strength is concentrated in architecture
design, proposals, and presales.

**The weak axis is not features — it is platform readiness:** tenancy isolation
(UC-17), role-based access (UC-10, UC-16), localization (UC-50), the platform's
own compliance (UC-104), and currently-missing credentials that disable auth and
email (UC-03/04/05/09).

## 15. Highest-value next work

| Priority | Item | Unblocks |
| --- | --- | --- |
| **P0** | Restore missing secrets (Google OAuth, SMTP, admin bootstrap) | UC-03, 04, 05, 09, 14 |
| **P0** | Create `roles`/`user_roles`; fix identity + tenant derivation | UC-10, 16, 17 |
| **P1** | Tenant-scope all tables + RLS | UC-17, 81 |
| **P1** | Auto-ingest on upload + vector deletion path | UC-72, 80 |
| **P2** | Verify webhook signatures | UC-97, 112 |
| **P2** | Functional QA on all SCAFFOLD rows | 12 use cases |
| **P3** | i18n + multi-currency | UC-50, 19 |
