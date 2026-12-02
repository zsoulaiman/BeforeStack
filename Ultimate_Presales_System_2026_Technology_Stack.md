# Ultimate Presales System — Technology Stack Recommendation

## Production-Grade MVP / 2026 Technology Review

**Status:** CTO/CPO/AI Engineering/Software Architecture recommendation  
**Review date:** 2026-08-16  
**Scope:** New unified product built from the strongest capabilities discovered in `PreSales-platform` and `AIPartner`.

---

## 0. Executive Decision

The new system should **not** be a direct continuation of either existing repository.

It should be a new product architecture that preserves the proven domain capabilities of both systems while removing accumulated architectural coupling.

### Final recommendation

**Frontend**

- Next.js **16.2.x**
- React **19.2**
- TypeScript
- Tailwind CSS 4.x
- shadcn/ui with **Base UI as the default primitive**
- React Aria selectively where its accessibility/composite behavior is materially better
- Motion for React
- React Flow
- Tiptap
- TanStack Query
- Zustand
- TanStack Table
- Apache ECharts
- Lucide

**Application backend**

- TypeScript / Node.js
- Next.js application runtime for the modular product backend
- Domain-driven modular monolith
- Zod schemas at every trust boundary
- PostgreSQL as the system of record

**AI runtime**

- TypeScript-first agent layer using **Vercel AI SDK 7**
- Python remains available for specialized AI/data processing where it gives a material advantage
- Internal AI Gateway / Model Router
- Claude + Gemini + OpenAI behind a provider abstraction
- MCP 2026-07-28 as the primary tool/interoperability protocol
- A2A as an optional future protocol for agent-to-agent interoperability, not a P0 dependency

**Data**

- PostgreSQL **18.4+**
- pgvector **0.8.6**
- PostgreSQL full-text search
- hybrid retrieval inside Postgres first
- Redis for cache / rate limiting / ephemeral state
- GCS for files and artifacts

**Durable workflows**

- Temporal for long-running, approval-heavy and failure-sensitive workflows
- Pub/Sub for decoupled events/integration fan-out
- PostgreSQL outbox for transactional event publication

**Infrastructure**

- GCP
- Cloud Run
- Cloud SQL PostgreSQL
- Cloud Storage
- Secret Manager
- Cloud Armor
- Cloud Load Balancing
- Artifact Registry
- GitHub Actions
- Terraform

**Observability**

- OpenTelemetry
- Sentry
- PostHog
- AI-specific traces, token/cost telemetry, retrieval provenance and evaluation datasets

### The key architectural principle

Build a:

> **highly composable React product + modular TypeScript business platform + durable workflow engine + provider-neutral AI runtime**

rather than:

- a giant CRUD monolith with an AI sidebar,
- a microservice zoo,
- a Python-only AI backend,
- or a platform tied to one LLM vendor.

---

# 1. Why the recommendation changed after the 2026 review

The earlier recommendation was already directionally correct, but current 2026 developments change several decisions.

### 1.1 Next.js has matured materially

Next.js 16 is the current major line, with 16.2 available. The 16.2 release added major Turbopack improvements, faster development/startup, faster rendering, improved debugging, and explicit AI/agent-development improvements. Next.js 16 also introduced stable architectural changes including Cache Components and the replacement of `middleware.ts` with `proxy.ts` to clarify the network boundary. citehttps://nextjs.org/blog/next-16 citehttps://nextjs.org/blog/next-16-2

Next.js 16.2 also introduced a stable Adapter API, with work across OpenNext, Netlify, Cloudflare, AWS Amplify and Google Cloud. This significantly reduces the architectural risk of choosing Next.js while still wanting deployment flexibility. citehttps://nextjs.org/blog/nextjs-across-platforms

**Decision:** Next.js 16.2.x is the correct default frontend/application framework.

---

# 2. React decision

React's current stable line is **19.2**. React 19.2 includes Activity, `useEffectEvent`, `cacheSignal`, performance tracks and Partial Pre-rendering. citehttps://react.dev/versions citehttps://react.dev/blog/2025/10/01/react-19-2

### Why React 19.2 matters for this product

The new product will have many simultaneously interactive regions:

- AI conversation
- architecture canvas
- document editor
- streaming results
- side panels
- live activity
- background operations
- partial loading states
- command palette
- nested workspaces

React's newer primitives are useful for coordinating these experiences without forcing everything to be client-rendered.

**Decision:** React 19.2.

---

# 3. UI stack: optimize for visual freedom

This is where I am most opinionated.

## Recommended stack

```text
Tailwind CSS 4
        +
shadcn/ui
        +
Base UI
        +
React Aria (selectively)
        +
Motion
```

### Why shadcn/ui

The current shadcn ecosystem is materially more flexible than a conventional component library.

As of July 2026:

- Base UI is the default primitive for new shadcn projects.
- Radix remains fully supported.
- React Aria is now a first-class alternative.
- shadcn supports presets and registry-driven design systems.
- the CLI has explicit monorepo support.
- the project can be ejected/owned rather than treated as a black-box component dependency. citehttps://ui.shadcn.com/docs/changelog/2026-07-base-ui-default citehttps://ui.shadcn.com/docs/changelog/2026-07-react-aria citehttps://ui.shadcn.com/docs/changelog/2026-03-cli-v4

This matches the product requirement exactly:

> We want an enterprise visual product, not an off-the-shelf SaaS theme.

### Base UI vs React Aria

Use **Base UI by default**.

Use **React Aria** when a complex interaction specifically benefits from its accessibility/focus/keyboard behavior.

Do not introduce three primitive systems everywhere.

**Policy:**

- Base UI = default
- React Aria = exception
- Radix = legacy only / specific justified component

This prevents design-system fragmentation.

---

# 4. Tailwind CSS

Tailwind 4.x remains an excellent match for a product where the team needs to continuously evolve the visual system.

Tailwind 4.1 added additional utilities and improved browser compatibility while preserving the utility-first model. citehttps://tailwindcss.com/blog/tailwindcss-v4-1

### Decision

Use Tailwind as the implementation layer, but do **not** allow arbitrary utility styling to become the product's design system.

Create a semantic design layer:

```text
packages/design-system/
  tokens/
  primitives/
  components/
  patterns/
  layouts/
```

Example semantic tokens:

```text
--surface-app
--surface-panel
--surface-elevated
--text-primary
--text-secondary
--border-subtle
--brand-primary
--success
--warning
--danger
--ai-accent
--risk-high
```

The visual system should be defined by tokens, not scattered Tailwind decisions.

---

# 5. Motion / animation

Use **Motion for React**.

The product needs:

- panel transitions
- layout animations
- command palette transitions
- architecture changes
- AI activity states
- document changes
- comparison reveals
- workflow transitions

The goal is not "more animation."

The goal is:

> make state changes understandable.

Animation should communicate:

- what changed,
- what is processing,
- what became available,
- what requires attention,
- what the AI did.

---

# 6. Architecture canvas

## React Flow remains the best fit

The current PreSales-platform already treats architecture design as a major product surface.

The new architecture should preserve React Flow as the interaction engine, but **not** make React Flow's node/edge representation your domain model.

Use:

```text
Architecture
ArchitectureVersion
ArchitectureNode
ArchitectureEdge
ArchitectureGroup
ArchitectureDecision
ArchitectureConstraint
ArchitectureAlternative
ArchitectureValidation
ArchitectureCostEstimate
```

React Flow is the presentation/interaction layer.

Your database/domain remains authoritative.

### Required capability

Every AI modification should become a first-class event:

```text
Architecture Version 8
        ↓
AI proposes change
        ↓
User reviews
        ↓
User accepts
        ↓
Architecture Version 9
```

This creates:

- undo/redo
- comparison
- explanation
- audit
- reproducibility
- model evaluation

The architecture editor therefore becomes a **decision system**, not a diagramming tool.

---

# 7. Rich document/editor architecture

Use **Tiptap 3.x** as the canonical document model.

Tiptap's 2026 direction is strongly aligned with this system: its stated goal is to make documents first-class objects around the database, with structured, queryable, versioned, permissioned content and AI collaboration. Its 2026 AI Toolkit is explicitly designed to let agents edit documents in-browser or asynchronously on the server. citehttps://tiptap.dev/blog/release-notes/our-roadmap-for-2026 citehttps://tiptap.dev/blog

### This is strategically important for PiSales

The current platform has serious DOCX functionality.

Keep it.

But make DOCX an **artifact/export/interop format**, not the canonical application representation.

Preferred model:

```text
Structured Tiptap Document
           │
   ┌───────┼────────┐
   │       │        │
  Web     PDF      DOCX
```

AI edits:

```text
AI proposal
    ↓
Structured document transaction
    ↓
Validation
    ↓
Tracked change / suggestion
    ↓
User approval
```

This will be much easier to scale than making WordprocessingML the center of the product.

---

# 8. Data fetching and client state

## Server state: TanStack Query

Use TanStack Query for:

- opportunities
- requirements
- partners
- proposals
- documents
- notifications
- analytics
- AI runs

Why:

- caching
- invalidation
- background refetch
- optimistic updates
- mutation lifecycle
- synchronization

## UI state: Zustand

Use Zustand for ephemeral interaction state:

- selected architecture node
- open/closed side panels
- workspace layout
- active artifact
- filters
- command palette
- AI UI state
- temporary drafts

### Do not use Redux

The product does not need a giant global event container.

---

# 9. Tables

Use **TanStack Table**.

The admin and enterprise experiences will need:

- large partner lists
- proposals
- opportunities
- audit logs
- usage
- team members
- pipeline
- AI runs

A headless table engine gives you more control than a visual table library.

---

# 10. Analytics and visualizations

Use **Apache ECharts** for advanced analytics.

The system will eventually need:

- pipeline funnel
- win/loss
- stage duration
- partner performance
- proposal comparisons
- AI usage
- cost
- risk
- delivery confidence

Do not lock the data model to a particular chart library.

Create chart view models in the domain/UI layer.

---

# 11. Backend architecture

## Do NOT start with microservices

Build:

> **Modular Monolith + dedicated AI runtime + durable workflows**

This is the optimal complexity point for the MVP.

Conceptually:

```text
Next.js
   │
   ├── Web/UI
   ├── Server Functions / API
   │
   └── Product Domain
        ├── Opportunity
        ├── Requirements
        ├── Architecture
        ├── RFP
        ├── Partners
        ├── Proposals
        ├── Documents
        ├── Identity
        ├── Notifications
        └── Billing
```

Then separately:

```text
AI Runtime
   ├── Diana
   ├── Specialist agents
   ├── Retrieval
   ├── Model routing
   └── Tools
```

This avoids:

- network overhead everywhere
- duplicated types
- distributed transaction problems
- premature operational complexity

---

# 12. TypeScript should be the primary application language

Use TypeScript across:

- frontend
- product backend
- API contracts
- domain commands
- agent contracts
- AI UI
- tool schemas

This gives the system one language across the majority of the product.

### Python remains important

Do not remove Python.

Use Python for:

- heavy document processing
- data science
- model evaluation pipelines
- specialized parsing
- ML workloads
- research-heavy agent components when Python tooling is materially superior

But Python should not own the core business domain.

---

# 13. AI architecture — major 2026 update

## Vercel AI SDK 7 deserves to be the primary TypeScript AI application layer

This is a significant change from a generic "custom model abstraction only" recommendation.

AI SDK 7, released June 2026, moved substantially beyond model calls into production agent infrastructure:

- agents
- tool approvals
- durable `WorkflowAgent`
- timeouts
- sandbox support
- MCP
- telemetry
- performance statistics
- realtime voice
- provider-agnostic integrations. citehttps://vercel.com/changelog/ai-sdk-7 citehttps://vercel.com/blog/ai-sdk-7

### Therefore

Use:

```text
AI SDK 7
   ↓
Internal AI Gateway / Model Router
   ↓
Claude / Gemini / OpenAI
```

This gives you a strong combination:

- mature agent primitives
- excellent React/Next.js integration
- streaming
- tool calls
- approvals
- MCP
- agent observability

### Important

Do not expose AI SDK as the product's domain layer.

It is an execution/framework layer.

Your own domain commands remain authoritative.

---

# 14. Agent architecture

The product should have:

```text
Diana Orchestrator
       │
       ├── Discovery Agent
       ├── Architecture Agent
       ├── RFP Agent
       ├── Cost Agent
       ├── Risk Agent
       ├── Partner Agent
       ├── Proposal Agent
       ├── Research Agent
       └── Review Agent
```

Diana coordinates.

Specialists execute bounded tasks.

Each specialist receives:

- scoped context
- explicit tools
- explicit permissions
- explicit token/budget limits
- explicit success criteria

This is safer than one giant autonomous prompt.

---

# 15. MCP — include it now

MCP's **2026-07-28 specification** is a meaningful change.

The current specification adds:

- stateless protocol core
- multi-round-trip requests
- header-based routing
- cacheable list results
- stronger authorization
- formal extensions
- Tasks
- enterprise authorization work
- improved SDKs. citehttps://blog.modelcontextprotocol.io/posts/2026-07-28/

### This is highly relevant to your product

Every major capability can eventually be exposed as a controlled tool:

```text
search_opportunities
get_opportunity
get_requirements
search_knowledge
get_architecture
propose_architecture_change
search_partners
compare_partners
generate_proposal
update_document
get_cost_estimate
```

But these should be **authorization-aware MCP tools**, not uncontrolled backend endpoints.

### MCP policy

MCP is:

- P0 for tool integration architecture
- P1 for external/customer extensibility
- not a reason to rewrite everything around MCP

---

# 16. A2A

A2A is maturing toward a 1.0 protocol and currently has SDKs across Python, Go, JS, Java, .NET and Rust. citehttps://a2a-protocol.org/latest/roadmap/

### Decision

Do not make A2A a core MVP dependency.

Design the agent boundaries so that A2A could be introduced later for:

- external partner agents
- customer agents
- internal specialized agent services
- third-party solution providers

MCP = agent-to-tool/context.

A2A = agent-to-agent.

That distinction should be preserved.

---

# 17. AI model strategy

Never hardcode:

```text
claude-sonnet-...
```

throughout the product.

Use:

```text
MODEL_ROUTER
   │
   ├── FAST
   ├── WORK
   ├── REASONING
   └── EMBEDDING
```

Examples:

```text
FAST
- classification
- extraction
- routing

WORK
- normal Diana interaction
- requirement synthesis
- editing

REASONING
- architecture alternatives
- proposal synthesis
- complex trade-off analysis

EMBEDDING
- retrieval
```

Your current PreSales-platform already has a good three-tier model-routing pattern. Preserve the idea, but move it into a formal AI Gateway.

---

# 18. AI provider strategy

Preferred initial providers:

### Anthropic

For:

- long-context reasoning
- architecture reasoning
- proposal synthesis
- high-value agentic work

### Google Gemini

For:

- multimodal workloads
- document understanding
- Google ecosystem integrations
- possible cost/performance alternatives

### OpenAI

For:

- fallback/provider diversity
- certain reasoning/tool workloads
- ecosystem integrations

### Rule

Every model interaction should record:

```text
provider
model
model_version
prompt_version
tool_version
input_tokens
output_tokens
latency
cost
quality/evaluation ID
```

This becomes essential for both economics and compliance.

---

# 19. Retrieval

## Start with Postgres + pgvector

The current pgvector stable line reached **0.8.6** in July 2026. The release includes fixes and performance improvements affecting HNSW/IVFFlat and Postgres 18 behavior. citehttps://github.com/pgvector/pgvector/blob/master/CHANGELOG.md

### Therefore

Use:

```text
PostgreSQL 18.4+
+
pgvector 0.8.6+
+
Postgres full-text search
```

before introducing a separate vector database.

This provides:

- transactional metadata
- tenant filtering
- permissions
- vectors
- lexical retrieval
- a single operational system

---

# 20. Hybrid retrieval architecture

Never:

```text
embedding → top K → LLM
```

Instead:

```text
Query
  │
  ├── lexical retrieval
  │
  └── vector retrieval
          ↓
       fusion/ranking
          ↓
     ACL filtering
          ↓
       reranking
          ↓
    provenance-aware context
```

Every retrieved object must carry:

- tenant
- document ID
- version
- source
- page/section
- permissions
- timestamp
- provenance

The AI should always be able to explain where a critical fact came from.

---

# 21. PostgreSQL

Use **PostgreSQL 18.4+** for production.

PostgreSQL 18 introduced asynchronous I/O, `uuidv7()`, improved planner/indexing behavior, OAuth authentication support and other improvements. PostgreSQL 18.4 is the current 18.x documentation target and includes security/robustness fixes. PostgreSQL 19 is still a beta development version in July 2026, so it should not be the production baseline for this MVP. citehttps://www.postgresql.org/docs/current/release-18.html citehttps://www.postgresql.org/docs/current/release-18.4.html citehttps://www.postgresql.org/docs/release/

### Database design

Use one logical database architecture with:

```text
tenant_id
organization_id
workspace_id
```

and strict authorization.

Do not recreate the old split between a separate "platform database" and "enterprise database".

Enterprise is a **capability tier**, not a separate universe.

---

# 22. IDs

Use **UUIDv7** for primary domain identifiers.

PostgreSQL 18 includes native `uuidv7()` support. citehttps://www.postgresql.org/docs/current/release-18.html

Benefits:

- sortable by creation time
- good index locality compared with random UUIDs
- globally safe identifiers
- easier distributed workflows

---

# 23. Cache

Use Redis for:

- rate limits
- ephemeral sessions
- short-lived AI results
- job coordination where appropriate
- distributed locks where necessary
- hot search results
- temporary UI collaboration state

Do not use Redis as the primary system of record.

---

# 24. Object storage

Use GCS for:

- uploaded RFPs
- proposal files
- DOCX
- PDFs
- architecture exports
- generated artifacts
- recordings/transcripts
- customer assets

Use immutable-ish versioning semantics:

```text
document
document_version
object_uri
checksum
mime_type
size
created_by
created_at
```

---

# 25. Background work and durable workflows

The new system has workflows that can live for:

- minutes
- hours
- days
- weeks

Examples:

```text
RFP ingestion
Partner sourcing
Proposal deadlines
Review approvals
AI evaluation
Document generation
Meeting workflows
Notification reminders
Contract/selection workflows
```

## Recommendation

Use **Temporal** for truly durable workflows.

Use regular background jobs for lightweight operations.

Use Pub/Sub for event fan-out.

Do not create a homemade distributed workflow engine.

---

# 26. Cloud Run is now an even stronger fit

Current 2026 Cloud Run has expanded significantly.

Recent capabilities include:

- Node.js 26 preview
- budget spend caps preview
- Cloud Run Sandboxes for untrusted/AI-generated code
- multi-region health/failover GA
- worker pools GA
- GPU support
- remote MCP server GA
- Compose deployment GA. citehttps://docs.cloud.google.com/run/docs/release-notes

Google also explicitly positions Cloud Run for full-stack apps and AI agents. citehttps://cloud.google.com/blog/products/serverless/whats-new-for-cloud-run-at-next26

### Decision

Use Cloud Run as the default compute layer.

Deploy:

- Next.js application
- AI service
- workers
- document-processing services
- MCP servers
- scheduled jobs where appropriate

### Important

Do not use Kubernetes for the MVP.

Move to GKE only when there is a real technical/economic reason.

---

# 27. AI code execution / sandboxing

This is one place where current 2026 infrastructure makes the new platform more powerful.

Agents may eventually need:

- Python execution
- architecture calculations
- file transformation
- parsing
- spreadsheet inspection
- generated code checks

Cloud Run Sandbox is now specifically positioned for isolated execution of untrusted/generated code. citehttps://docs.cloud.google.com/run/docs/release-notes

### Decision

Design an execution abstraction now:

```text
ToolExecution
   ├── API tool
   ├── Database tool
   ├── Search tool
   ├── Browser/tool
   └── Sandbox tool
```

Never let the model receive direct host-level execution privileges.

---

# 28. Observability

Use:

```text
OpenTelemetry
+
Sentry
```

OpenTelemetry's current semantic-conventions work is important because it gives common naming and attributes across databases, cloud providers and other telemetry. Its JavaScript implementation currently has stable traces and metrics, while browser instrumentation remains less mature. citehttps://opentelemetry.io/docs/languages/js/ citehttps://opentelemetry.io/docs/specs/semconv/

### AI traces must include

```text
AI run
 ├── model
 ├── prompt version
 ├── context size
 ├── retrieval
 ├── tools
 ├── tool latency
 ├── retries
 ├── tokens
 ├── cost
 └── outcome
```

This should be treated as operational infrastructure, not debugging polish.

---

# 29. Product analytics

Use PostHog.

Track outcomes, not vanity metrics.

Core product events:

```text
opportunity.created
requirements.completed
architecture.generated
architecture.accepted
architecture.rejected
risk.detected
rfp.uploaded
rfp.analyzed
partner.search
partner.shortlist
proposal.generated
proposal.edited
proposal.submitted
opportunity.won
opportunity.lost
```

Then derive:

```text
time_to_architecture
time_to_proposal
AI_acceptance_rate
AI_edit_rate
win_rate
cycle_time
hours_saved
```

---

# 30. Enterprise identity

Initial:

- email/password
- Google
- Microsoft/OIDC
- MFA

Architecture-ready for:

- SAML
- SCIM
- enterprise OIDC
- domain verification
- session policies
- step-up authentication
- audit logging

Do not hardcode roles into routes.

Use:

```text
Actor
Tenant
Workspace
Role
Permission
Resource
Policy
```

---

# 31. Authorization model

Every mutation follows:

```text
authenticate
   ↓
identify tenant
   ↓
authorize actor
   ↓
scope resource
   ↓
validate command
   ↓
execute transaction
   ↓
audit
   ↓
emit event
```

This is especially important because AIPartner's development history showed why this matters.

The existing repository had real second-pass findings around:

- cross-tenant child writes
- proposal selection
- match mutation
- identity leaks
- state bypasses
- concurrency
- notification integrity

Those issues were later hardened with parent-child scoping, transactions, `FOR UPDATE`, compare-and-swap, state machines, audit controls and extensive tests.

**The new system should encode these protections structurally rather than rediscover them feature by feature.**

---

# 32. Frontend architecture

Recommended monorepo:

```text
presales/
├── apps/
│   ├── web/
│   ├── admin/
│   └── ai-runtime/
│
├── packages/
│   ├── ui/
│   ├── design-system/
│   ├── schemas/
│   ├── domain/
│   ├── db/
│   ├── auth/
│   ├── search/
│   ├── ai/
│   ├── architecture/
│   ├── documents/
│   ├── analytics/
│   └── config/
│
├── services/
│   ├── document-worker/
│   ├── ingestion-worker/
│   └── evaluation-worker/
│
├── infrastructure/
│   └── terraform/
│
└── docs/
    ├── product/
    ├── architecture/
    ├── adr/
    └── ai-evals/
```

Use:

- **pnpm**
- **Turborepo**

The key is shared packages for:

- schemas
- domain types
- UI
- tool contracts
- AI interfaces

---

# 33. Domain model

The central domain object should be:

# Opportunity

Not:

- Chat
- Architecture
- RFP
- Partner
- Proposal

Those are capabilities around the opportunity.

Core model:

```text
Opportunity
├── Organization
├── People
├── Requirements
├── Constraints
├── Architecture Versions
├── Risks
├── Cost Estimates
├── RFP Documents
├── Knowledge Sources
├── Partner Matches
├── Partner Proposals
├── Customer Proposals
├── Decisions
├── Meetings
├── Artifacts
├── AI Runs
└── Outcome
```

This is the single most important product-architecture decision.

---

# 34. AI must use domain commands

Human and AI should execute the same domain operations.

Example:

```text
Human:
click "Add Vertex AI"

AI:
"Add Vertex AI"
```

Both call:

```text
addArchitectureNode(command)
```

Never create a completely separate hidden AI mutation system.

Pattern:

```text
LLM
 ↓
structured command
 ↓
schema validation
 ↓
authorization
 ↓
domain validation
 ↓
transaction
 ↓
audit
 ↓
event
```

This dramatically improves safety and consistency.

---

# 35. AI-generated documents

The model must never simply "write a proposal."

Instead:

```text
Requirement
   ↓
Evidence
   ↓
Architecture decision
   ↓
Commercial assumption
   ↓
Proposal section
   ↓
Source citation
   ↓
Human review
```

Every generated claim should have provenance where practical.

---

# 36. AI evaluation architecture

Build this into the product from the beginning.

Create:

```text
AI Evaluation
├── dataset
├── test_case
├── prompt_version
├── model_version
├── retrieval_version
├── expected_output
├── actual_output
├── score
├── human_rating
└── regression_result
```

Test at least:

### Requirement extraction

### Architecture recommendation

### RFP grounding

### Partner ranking/rationale

### Proposal generation

### Risk detection

### Document editing

No model/prompt/retrieval change should be considered "done" until benchmark results are known.

---

# 37. MCP tool architecture

Define an internal tool registry:

```text
Tool
├── id
├── name
├── description
├── input_schema
├── output_schema
├── permission
├── tenant_scope
├── side_effect_class
├── timeout
├── audit_category
└── version
```

Side-effect classes:

```text
READ
PROPOSE
WRITE
IRREVERSIBLE
```

AI approval policy:

```text
READ       → automatic
PROPOSE    → automatic
WRITE      → policy-controlled
IRREVERSIBLE → explicit human confirmation
```

This is how you safely operationalize an agent.

---

# 38. Provider-neutral AI Gateway

The AI Gateway should handle:

```text
model routing
budgets
timeouts
retries
structured outputs
prompt registry
tool registry
safety
tracing
cost accounting
evaluation hooks
provider fallback
caching
```

This becomes one of the company's most valuable infrastructure modules.

---

# 39. Cost controls

Every AI run must have:

- max tokens
- max tool calls
- max duration
- estimated cost
- hard budget
- tenant quota
- user quota

Example policy:

```text
Discovery
$0.10/run max

Architecture
$1/run max

Proposal synthesis
$5/run max

Deep architecture review
$10/run max
```

Actual values should be product-configurable.

---

# 40. Security architecture

Minimum production baseline:

```text
Cloud Armor
HTTPS
secure cookies
CSRF controls
strict CORS
CSP
rate limiting
MFA
RBAC
tenant isolation
encryption
Secret Manager
audit logs
signed object URLs
magic-byte file validation
virus/malware scanning
prompt-injection defense
AI output validation
PII governance
data retention controls
```

AI-specific:

```text
untrusted retrieval fencing
tool permission boundaries
prompt injection detection
output schema validation
data exfiltration controls
model timeout limits
sandboxed execution
```

---

# 41. File-processing security

RFPs and uploaded documents are untrusted.

Pipeline:

```text
Upload
 ↓
magic-byte validation
 ↓
size limit
 ↓
malware scan
 ↓
object isolation
 ↓
text extraction
 ↓
content classification
 ↓
prompt-injection scan/fencing
 ↓
indexing
```

Never send raw uploaded content into a privileged tool context without boundaries.

---

# 42. Deployment

### Environment strategy

```text
dev
staging
production
```

Each has:

- separate DB
- separate buckets
- separate secrets
- separate AI keys where possible
- separate telemetry project

### Production path

```text
GitHub
 ↓
GitHub Actions
 ↓
tests
 ↓
typecheck
 ↓
lint
 ↓
security scanning
 ↓
build
 ↓
container
 ↓
Artifact Registry
 ↓
Terraform / deployment
 ↓
Cloud Run
```

---

# 43. Testing stack

### Frontend

- Vitest
- React Testing Library
- Playwright

### Backend

- Vitest
- integration tests against a real PostgreSQL instance

### AI

- Pytest where Python is involved
- AI evaluation suite
- fixture-based tool tests

### Mandatory test categories

```text
authorization
tenant isolation
state machines
concurrency
document integrity
AI schema validity
tool permission boundaries
prompt injection
retrieval ACLs
workflow restartability
notifications
audit consistency
```

---

# 44. Repository strategy

Do NOT merge the existing repositories by copying folders together.

Create a new repository:

```text
presales-platform-v2
```

Then migrate capabilities deliberately.

### Existing repository mapping

```text
PreSales-platform
    → architecture engine
    → Diana
    → RFP
    → proposal tooling
    → document tooling
    → knowledge/RAG
    → presales workspace

AIPartner
    → opportunity model
    → partner ecosystem
    → matching
    → proposal comparison
    → selection workflow
    → identity / tenancy patterns
    → lifecycle state machine
    → compliance patterns
```

---

# 45. What NOT to migrate blindly

Do not copy:

- duplicated API conventions
- duplicated auth systems
- client-side tenant logic
- process-local rate limits
- ad-hoc stage writes
- direct DB mutations from UI code
- giant component files
- hardcoded navigation assumptions
- model IDs scattered through code
- multiple competing domain names for the same concept

These are precisely the kinds of accumulated product/engineering debt that become expensive once customers arrive.

---

# 46. What I would keep from AIPartner's engineering hardening

AIPartner's later commits demonstrated valuable production lessons:

- parent-scoped child authorization
- server-side submit gates
- fail-closed risk gating
- identity firewall
- transactions
- row locking
- compare-and-swap
- idempotent notifications
- database CHECK constraints
- timestamp normalization
- prompt-injection fencing
- magic-byte upload validation
- Sentry
- GDPR export/erasure workers
- extensive test suites

These should become **platform-level infrastructure**, not individual feature fixes.

---

# 47. MVP scope

The MVP should not ship every existing feature.

The first marketable system should focus on:

```text
01 Opportunity
02 Discovery
03 AI Requirements
04 Architecture
05 Cost / Risk
06 RFP
07 Partner Search
08 Proposal
09 Review / Decision
10 Outcome
```

### Everything else is supporting infrastructure.

---

# 48. The killer user experience

The primary experience should look like this:

```text
Opportunity: Global Data Platform
────────────────────────────────────────────────────

[Discovery] [Architecture] [RFP] [Partners] [Proposal]

AI Status
────────────────────────────────────────────────────
✓ Requirements understood
✓ Architecture drafted
⚠ 2 risks need review
✓ Cost estimate ready
● Proposal in progress

                 MAIN WORKSPACE

             architecture / document /
             comparison / requirement

                 RIGHT PANEL

Diana
────────────────────────────────────────────────────
"I found three architecture options.

Option B is the best balance because..."

[Compare options]

[Apply recommendation]
```

The user should feel that they are operating a **solution-engineering cockpit**.

Not browsing SaaS pages.

---

# 49. Why this stack is flexible

This architecture protects you from vendor lock-in at several levels.

### Cloud

GCP-first, but portable containers.

### LLM

Claude + Gemini + OpenAI.

### UI

Owned components via shadcn.

### Documents

Structured model rather than DOCX-only.

### Search

Postgres first, external search later.

### Agents

AI SDK + MCP rather than one vendor-specific runtime.

### Deployment

Next.js 16.2 Adapter API improves portability across platforms. citehttps://nextjs.org/blog/nextjs-across-platforms

### AI communication

MCP now has a stateless core and stronger routing/authorization, making it a good interoperability layer without forcing an entire architecture redesign. citehttps://blog.modelcontextprotocol.io/posts/2026-07-28/

---

# 50. CEO / investor perspective

The technology stack should support the company's strategic position.

The product moat should eventually become:

```text
Opportunity data
        +
Architecture intelligence
        +
Proposal intelligence
        +
Partner intelligence
        +
Outcome data
        +
AI execution history
```

That produces an accumulated **solution-engineering intelligence graph**.

The value is not "we use Claude."

The value is:

> the system learns how successful solutions are discovered, designed, priced, proposed and delivered.

That is much harder to copy.

---

# 51. Final technology matrix

| Area                   | Final choice                 |              Priority |
| ---------------------- | ---------------------------- | --------------------: |
| Frontend framework     | Next.js 16.2.x               |                    P0 |
| UI                     | shadcn/ui                    |                    P0 |
| Primitive base         | Base UI                      |                    P0 |
| Accessibility          | React Aria selectively       |                    P1 |
| CSS                    | Tailwind 4.x                 |                    P0 |
| Animation              | Motion                       |                    P1 |
| Architecture canvas    | React Flow                   |                    P0 |
| Documents              | Tiptap                       |                    P0 |
| Server state           | TanStack Query               |                    P0 |
| Client state           | Zustand                      |                    P0 |
| Tables                 | TanStack Table               |                    P1 |
| Charts                 | ECharts                      |                    P1 |
| App backend            | TypeScript/Node              |                    P0 |
| DB                     | PostgreSQL 18.4+             |                    P0 |
| Vectors                | pgvector 0.8.6+              |                    P0 |
| Cache                  | Redis                        |                    P0 |
| Object storage         | GCS                          |                    P0 |
| Agent layer            | Vercel AI SDK 7              |                    P0 |
| Agent orchestration    | Internal Diana + specialists |                    P0 |
| Tool protocol          | MCP 2026-07-28               |                 P0/P1 |
| Agent-to-agent         | A2A                          |                    P2 |
| Durable workflows      | Temporal                     | P0 for long workflows |
| Events                 | Pub/Sub + outbox             |                    P1 |
| AI specialized runtime | Python where justified       |                    P1 |
| Observability          | OpenTelemetry                |                    P0 |
| Errors                 | Sentry                       |                    P0 |
| Product analytics      | PostHog                      |                    P0 |
| Infrastructure         | GCP                          |                    P0 |
| Runtime                | Cloud Run                    |                    P0 |
| DB hosting             | Cloud SQL                    |                    P0 |
| Secrets                | Secret Manager               |                    P0 |
| Edge/security          | Cloud Armor                  |                    P0 |
| IaC                    | Terraform                    |                    P0 |
| CI/CD                  | GitHub Actions               |                    P0 |
| Monorepo               | pnpm + Turborepo             |                    P0 |
| Python tooling         | uv                           |                    P1 |
| E2E testing            | Playwright                   |                    P0 |

---

# 52. Final recommendation

If the question is:

> "What stack should I commit to for the next production-grade generation of this company?"

My answer is:

```text
                    PRODUCT
                       │
            Next.js 16.2 + React 19.2
                       │
        Tailwind 4 + shadcn/Base UI
                       │
       React Flow + Tiptap + Motion
                       │
        TanStack Query + Zustand
                       │
              TypeScript Domain
                       │
                 PostgreSQL 18
                   + pgvector
                       │
                 Redis / GCS
                       │
            Temporal + Pub/Sub
                       │
             ┌─────────┴─────────┐
             │                   │
       AI SDK 7 / MCP       Python workers
             │
       Internal AI Gateway
             │
      Claude / Gemini / OpenAI
             │
       OpenTelemetry/Sentry
```

### The most important decisions are not individual libraries.

They are these:

1. **Next.js + React for the product experience.**
2. **shadcn + Base UI for maximum UX ownership.**
3. **Postgres as the single source of truth.**
4. **AI SDK 7 + internal AI Gateway for agent execution.**
5. **MCP as the tool interoperability layer.**
6. **Temporal for durable AI/business workflows.**
7. **React Flow + Tiptap as first-class product primitives.**
8. **Modular monolith first; microservices later only when justified.**
9. **Opportunity as the canonical business object.**
10. **Human and AI use the same domain commands.**

That combination gives you the best balance I see today between **visual freedom, AI-native behavior, enterprise reliability, portability, development velocity and long-term architecture**.
