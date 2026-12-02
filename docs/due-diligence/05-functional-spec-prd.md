# 05 — Functional Specification / PRD

> **Status: PARTIAL — this is the one document that cannot be completed from code
> alone.**
>
> Personas, workflows, state machines and constraints below are **reverse-engineered
> from the schema and routes** and are marked **VERIFIED**. Business *intent* —
> why a rule exists, what the target market is, what the SLAs are — is knowledge
> only you hold, and is marked **NEEDS INPUT** with a specific question. Nothing
> has been invented to fill a blank.

---

## 1. Product identity

| Field | Value | Source |
| --- | --- | --- |
| Product name | PiSales (package: `cloud-solutions-platform`) | `PiSales/package.json:2` |
| Version | 2.0.0 | `package.json:3` |
| Stated description | *"A comprehensive cloud solutions platform showcasing AWS, Azure, and GCP services with modern Next.js architecture"* | `package.json:4` |
| Production domain | `psales.me` | `docker-compose.yml:21` |
| Backend identity | `cloud-architecture-assistant` 2.0.0 | `pyproject.toml` |

**Observed purpose (VERIFIED from features):** an AI-assisted **presales
engineering platform** that takes a solution architect from client discovery
through to a delivered proposal — capturing requirements, generating cloud
architecture diagrams, estimating cost, producing Terraform, and auto-filling
RFP-grounded proposal documents.

**NEEDS INPUT — Q1:** The `package.json` description ("showcasing cloud services")
describes a *demo/catalog* product, while the code implements a *presales
workflow* product. Which is the official positioning? The description should be
corrected either way.

**NEEDS INPUT — Q2:** Target market — geography, company size, and whether you
sell to cloud consultancies/SIs, to internal enterprise presales teams, or both?

**NEEDS INPUT — Q3:** Primary commercial model. Code supports **both** a
per-user prompt-credit model (`prompt_credit_accounts`, 10 free credits) **and**
per-tenant subscriptions (`subscriptions`, `subscription_tier`). Which is the real
plan, and how do they interact?

---

## 2. User personas

**VERIFIED** from role enumerations in the schema.

### 2.1 Platform-level roles

| Role | Source | Capability |
| --- | --- | --- |
| `user` (default) | `users.role DEFAULT 'user'` | Standard access |
| Super Admin | `roles.is_system_role` check | Cross-tenant visibility |
| Admin | Assigned to tenant creator | Tenant administration |

> **Note:** `roles`/`user_roles` tables **do not exist** (RISK-02), so these
> platform roles are **not currently enforceable**.

### 2.2 Tenant roles — `tenant_users.role`

Default `'owner'`; free-text `VARCHAR(50)` (**not** constrained).

### 2.3 Organisation roles — `organization_members.role` (CHECK-constrained)

| Role | Intended scope |
| --- | --- |
| `OWNER` | Full control |
| `ADMIN` | Administration |
| `MEMBER` | Standard contributor |
| `VIEWER` | Read-only |

### 2.4 Project roles — `project_members.role` (CHECK-constrained)

| Role | Intended scope |
| --- | --- |
| `OWNER` | Project owner |
| `ARCHITECT` | Technical design authority |
| `MEMBER` | Contributor |
| `VIEWER` | Read-only |

### 2.5 Functional personas (inferred from feature clusters)

| Persona | Evidence |
| --- | --- |
| **Solution Architect** (primary) | Architecture designer, Terraform, compliance checks, `ARCHITECT` role |
| **Sales Representative** | `deals.sales_rep`, pipeline stages, `SALES` chat mode |
| **Technical Lead** | `deals.technical_lead` |
| **Presales Manager** | `/presales/analytics`, `/team/performance`, `/dashboard/kpis` |
| **External Client** | `share_links` — token access, no account required |
| **Platform Admin** | `ADMIN_BOOTSTRAP_*`, tenant/user administration |

**NEEDS INPUT — Q4:** Which persona is the **buyer** vs the **daily user**? This
drives onboarding and pricing design.

**NEEDS INPUT — Q5:** Are the three parallel role systems (tenant / organisation /
project) intentional, or should they collapse into one RBAC model? See RISK-04.

---

## 3. Verified business rules

Rules **provably enforced** in schema or code.

### 3.1 Deal pipeline state machine — `deals.stage`

```
SALES → REQUIREMENTS → PROPOSAL → SUBMISSION → UPDATE → RENEWAL
                                                    ↘ WON
                                                    ↘ LOST
```

CHECK-constrained to exactly these 8 values.

**NEEDS INPUT — Q6:** Are transitions restricted (e.g. can a deal jump SALES →
WON)? The DB permits **any** transition; no state-machine guard exists in code.

### 3.2 Enumerated constraints (VERIFIED)

| Entity | Field | Allowed values |
| --- | --- | --- |
| `projects` | `status` | ACTIVE, CLOSED, ARCHIVED |
| `projects` / `deals` | `priority` | HIGH, MEDIUM, LOW |
| `chat_sessions` | `mode` | GENERAL, PROPOSAL, ARCHITECTURE, FINOPS, SALES |
| `chat_messages` | `role` | USER, ASSISTANT, SYSTEM |
| `recommendations` | `category` | PERFORMANCE, SECURITY, COST, RELIABILITY |
| `recommendations` | `severity` | HIGH, MEDIUM, LOW |
| `recommendations` | `status` | PENDING, IN_PROGRESS, RESOLVED, DISMISSED |
| `documents` | `type` | GENERATED, UPLOADED, TEMPLATE |
| `file_uploads` | `upload_type` | LOGO, ICON, SERVICE_ACCOUNT, DOCUMENT, ATTACHMENT |

### 3.3 Defaults & quotas (VERIFIED)

| Rule | Value |
| --- | --- |
| Free prompt credits per user | **10** (`prompt_credit_accounts.free_credits`) |
| Default deal probability | 50% |
| Default currency | USD |
| Default cloud provider | `gcp` |
| Default org subscription tier | `ENTERPRISE` (platform_db) / `free` (public db) — **inconsistent** |
| Max upload size | **60 MB** (nginx) |
| Diana max tokens | 8192 |
| Share link permissions (default) | enabled: `view_architecture`, `view_documents` — disabled: `view_qa`, `comment` |

**NEEDS INPUT — Q7:** Credit consumption rules — does every prompt cost 1 credit
regardless of model tier? An Opus call costs far more than Haiku; flat pricing may
be loss-making.

**NEEDS INPUT — Q8:** What does each `subscription_tier` actually grant (seats,
credits, features)? No entitlement mapping exists in code.

### 3.4 Integrity rules (VERIFIED)

- `UNIQUE(organization_id, user_id)`, `UNIQUE(project_id, user_id)`,
  `UNIQUE(tenant_id, user_id)` — no duplicate memberships.
- `UNIQUE(architecture_id, version_number)` — version integrity.
- `UNIQUE(project_id)` on `qa_data` — one Q&A set per project.
- `UNIQUE(tenant_id, provider)` on `integrations` — one connection per provider.
- `UNIQUE(project_id, metric_date)` — one metrics row per day.
- `updated_at` auto-maintained by trigger on all such tables.
- **All deletes cascade** — no soft delete (see DM-2).

**NEEDS INPUT — Q9:** Is permanent cascade deletion acceptable? Deleting a project
destroys its deals, documents, architectures **and audit rows**.

---

## 4. Core workflows (VERIFIED from routes)

### WF-1 Client discovery → proposal (primary value chain)

```
1. Create project (client, provider, budget)         /projects
2. Capture requirements via structured Q&A           /projects/[id]/qa
   └ optionally AI-extract from uploads              /ai/extract-qa
   └ optionally AI-suggest answers                   /ai/suggest-answers
3. Generate architecture with Diana                  /diana/*
4. Refine on canvas                                  /designer/architectures
5. Analyze + apply recommendations                    /architecture/analyze
6. Estimate cost                                      /skus/gcp, WebSocket calc
7. Generate Terraform                                 /architecture/terraform
8. Produce proposal                                   /proposal/generate
9. Share with client                                  share_links
```

### WF-2 RFP-driven response

```
Upload RFP → /rfp/analyze → extract questions → build SECTION INDEX
  → auto-fill placeholders with RFP citations (/proposal-fill/run/stream)
  → download .docx (/proposal-fill/download/[run_id])
```

### WF-3 Deal lifecycle

```
Create deal → advance stages → attach & analyze documents
  → log activities → record outcome + win/loss reasons → analytics
```

### WF-4 Meeting capture

```
Bot joins meeting (Recall.ai) → transcribe (Deepgram/Skribby)
  → webhook → meeting notes → Diana context
```

**NEEDS INPUT — Q10:** Which workflow is the "hero" journey for onboarding and
demos? WF-1 and WF-2 are both fully built.

**NEEDS INPUT — Q11:** Are there approval gates? `documents.approved_by` and
`architectures.review_status` exist but no workflow engine enforces them.

---

## 5. Non-functional requirements — NOT DEFINED

**No NFRs are documented or enforced anywhere in the repository.** All rows below
are **NEEDS INPUT**.

| NFR | Current state | Question |
| --- | --- | --- |
| Availability / SLA | No SLA; single host, no redundancy | Q12: target uptime? |
| Performance | No budgets; AI calls are synchronous | Q13: acceptable latency for architecture generation? |
| Concurrency | Untested; `worker_connections 1024` | Q14: expected concurrent users/tenants? |
| Data volume | Unknown | Q15: projects/architectures per tenant at scale? |
| RPO / RTO | **No DB backups exist** (INF-2) | Q16: acceptable data loss window? |
| Retention | No policy; `activity_log` grows forever | Q17: retention for audit logs, chats, uploads? |
| Accessibility | No WCAG work found | Q18: WCAG target? |
| Browser support | Not declared | Q19: supported browsers? |
| Localization | Not implemented ([04](./04-localization-and-compliance.md)) | Q20: launch languages/regions? |
| Security posture | Critical gaps (RISK-01/01b) | Q21: pen-test or certification target date? |

---

## 6. Explicitly out of scope / absent

Verified **not** present — useful for scoping conversations:

- Mobile app / responsive-first design system
- Offline mode
- Native reporting/BI beyond the KPI endpoints
- Time tracking or billing-by-hours (`team_members.hourly_rate` exists but unused)
- Contract/e-signature flow
- Customer-facing self-serve signup → paid conversion funnel (checkout exists;
  full funnel unverified)
- Any LLM provider other than Anthropic
- Live AWS/Azure operations by default (mocked — [09](./09-third-party-integrations.md))

---

## 7. How to complete this document

This PRD is deliberately unfinished rather than fabricated. To close it:

| Step | Action | Owner |
| --- | --- | --- |
| 1 | Answer Q1–Q21 above | Product owner |
| 2 | Confirm the three role systems collapse into one RBAC model | Product + Eng |
| 3 | Define entitlements per `subscription_tier` | Commercial |
| 4 | Define credit cost per model tier | Commercial + Eng |
| 5 | Set NFR targets (SLA, RPO/RTO, retention) | Product + Eng |
| 6 | Decide deal-stage transition rules | Sales |
| 7 | Confirm approval gates for documents/architectures | Delivery |
| 8 | Sign off personas and the hero journey | Product owner |

Once answered, this file becomes the authoritative FSD; the verified sections
(§2–§4) already form its factual backbone and need no rework.
