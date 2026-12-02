# Ultimate Presales System — Production-Grade MVP Blueprint

**Working title:** AI-native Solution Engineering & Partner Delivery Platform  
**Document type:** CTO + Chief Product Officer + AI Engineering + Software Architecture + CIO + CEO + Investor blueprint  
**Scope:** Consolidation and evolution of the current `PreSales-platform` and `AIPartner` systems into one production-grade MVP for market introduction  
**Review date:** 2026-08-16  
**Status:** Proposed target architecture and execution plan based on the current repositories and their latest visible state

---

## 0. Executive Decision

The company should **not** launch two independent products.

The production MVP should be one platform centered on a single domain object:

> **Opportunity** — the complete representation of a customer problem from discovery through architecture, commercial proposal, partner selection, delivery handoff, and outcome.

The existing products become capabilities around that object:

- **PreSales-platform** becomes the **solution-engineering execution layer**: discovery, architecture, AI architecture agent, RFP intelligence, proposal generation, cost engineering, knowledge, meetings, documents, analytics and enterprise controls.
- **AIPartner** becomes the **partner intelligence and orchestration layer**: partner profiles, qualification, matching, sourcing, proposal collection, comparison, selection, reveal, meetings and partner lifecycle.
- **Diana** becomes the **AI operating layer across the whole Opportunity**, not merely a chatbot page.

The MVP should be deliberately narrow in workflow even though the underlying platform is broad:

```text
CUSTOMER PROBLEM
      ↓
DISCOVERY / REQUIREMENTS
      ↓
AI OPPORTUNITY MODEL
      ↓
ARCHITECTURE OPTIONS
      ↓
COST / RISK / TRADE-OFFS
      ↓
PARTNER / DELIVERY OPTION
      ↓
RFP / PROPOSAL
      ↓
CUSTOMER DECISION
      ↓
DELIVERY HANDOFF
      ↓
WIN / LOSS / OUTCOME
```

The primary market promise should be:

> **Turn a customer problem into a validated solution, commercial proposal and delivery path dramatically faster — while preserving enterprise governance and human control.**

The product is not an “AI chatbot for presales.” It is an **AI-native solution engineering system of record and execution system**.

---

# 1. Strategic Context

## 1.1 What exists today

The current `PreSales-platform` is already a substantial presales workspace with organizations, projects, architecture design, a Diana AI layer, presales cycle, project mapping, Q&A, documentation, proposal preparation, proposal fill, RFP analysis, document creation, meeting notes, SKUs, knowledge bank, storage, team functions, activity logging, integrations and enterprise functionality. The signed-in navigation confirms the breadth of the current product surface.  
Source: [`PreSales-platform` signed-in navigation](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/app/%28platform%29/layout.tsx)

The data model is correspondingly broad: organizations, projects, architectures, architecture versions, QA, deals, documents, chat sessions, recommendations, activity logs, share links and file storage are already represented.  
Source: [`DATABASE.md`](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/DATABASE.md)

The architecture experience is not a mock. The current visual designer is a very large implemented page and the platform maintains a cloud-service registry, including GCP service metadata used for architecture diagrams.  
Sources: [`designer/page.tsx`](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/app/%28platform%29/design-architecture/designer/page.tsx), [`gcp-services.ts`](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/lib/gcp-services.ts)

The AI layer is also substantially beyond simple chat. The current agent code includes Claude, GraphRAG/Qdrant/Jina retrieval, web search, architecture-state management, cloud service lookup, caching, prompt caching and controls around untrusted content.  
Source: [`claude_chatbot/agent.py`](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/claude_chatbot/agent.py)

The most recent `PreSales-platform` commit is explicitly focused on a more mature AI pipeline: model routing, tracing, grounding, modular prompts and hybrid search.  
Source: current commit `1844a27b5c992fb78ed3ade50d234d0d8a6c6412`.

The platform also contains an RFP-grounded Word proposal-fill capability that uses structured extraction, tracked changes, citations/requirements context, streaming preparation and prompt-injection protections.  
Source: commit `840c2afe053e15cb897214a22affabaf6ee49dfa` and associated proposal-fill implementation.

The current `AIPartner` system is a three-sided workflow product: customer, partner and admin. It turns a customer problem into a structured Project Brief, qualifies it, matches partners, collects proposals and manages selection.  
Source: [`AIPartner README`](https://github.com/soulaimane-jpg/AIPartner/blob/main/README.md)

The partner system also has materially stronger lifecycle controls than a typical marketplace prototype: state machines, timers, legal acceptance, audit logging, identity-firewall concepts, tenancy checks, role-based access, notifications and partner qualification.  
Sources: [`GAP_ANALYSIS.md`](https://github.com/soulaimane-jpg/AIPartner/blob/main/GAP_ANALYSIS.md), [`lead.ts`](https://github.com/soulaimane-jpg/AIPartner/blob/main/src/lib/state-machine/lead.ts), recent hardening commits.

The latest hardening work claims 508 tests total (489 CI + 19 opt-in database integration tests), cross-tenant attack tests, fail-closed submit gates, identity-firewall work, concurrency controls, state constraints, Sentry integration, prompt-injection fencing, export/erasure workers and timeouts. Four additive migrations were still pending at the time of that commit and therefore must be treated as a release gate until applied and verified.  
Source: AIPartner commit `eed1ca59aa528bfce0f27f303d4d65909ba7de2f`.

## 1.2 The strategic mistake to avoid

The current codebase has enough features that the company could easily spend months making the system bigger without making it more valuable.

The objective is therefore not:

> “finish every page.”

The objective is:

> **make one end-to-end commercial workflow so good that a design partner can run live presales work through it and quantify the outcome.**

---

# 2. Product Thesis

## 2.1 The fundamental product problem

Presales work is fragmented across:

- CRM
- email
- meetings
- spreadsheets
- architecture tools
- RFP documents
- cloud calculators
- internal wikis
- proposal templates
- partner portals
- chat assistants
- delivery handoff systems

The core problem is not “writing text.” It is **maintaining decision coherence across many artifacts and people**.

A customer requirement becomes an architecture decision.

That architecture decision becomes a bill of materials.

That bill of materials becomes a proposal.

The proposal depends on evidence.

A partner may introduce commercial or delivery constraints.

A late requirement change can invalidate architecture, cost, timeline, proposal wording and partner fit simultaneously.

The platform should solve this by making the Opportunity a **single governed decision graph**.

## 2.2 Product promise

For the first market-facing release:

> **From customer problem to decision-ready solution package.**

The output should be more than an answer. It should be a coherent package:

1. structured requirements
2. recommended architecture
3. alternatives and trade-offs
4. cost estimate / commercial assumptions
5. identified risks and unknowns
6. partner or delivery option where required
7. RFP coverage / evidence map
8. proposal package
9. executive summary
10. auditable source trail

---

# 3. Target Customer and Market Entry Strategy

## 3.1 Initial ICP

Do not begin with the entire global partner ecosystem.

The initial ICP should be:

### Primary

Cloud consulting / systems integrator / managed services teams with:

- 10–200 presales / solution engineering / architecture personnel
- frequent RFPs and proposals
- complex cloud/data/AI opportunities
- multiple architects or specialist teams
- recurring use of Google Cloud, AWS or Azure
- measurable presales effort and opportunity backlog
- existing knowledge that is poorly reused

### Secondary

Enterprise technology teams with:

- centralized architecture practices
- vendor selection workloads
- internal solution reviews
- sourcing / partner selection requirements

### Later

Cloud marketplaces, distributors, hyperscaler partner programs and external procurement workflows.

## 3.2 Why the SI is the first customer

The SI has the strongest immediate ROI because the platform directly attacks labor-intensive activities:

- discovery normalization
- architecture creation
- RFP analysis
- proposal drafting
- cost estimation
- specialist coordination
- partner sourcing
- proposal comparison
- knowledge reuse
- meeting summarization

The platform can therefore generate value without first solving the chicken-and-egg problem of a two-sided marketplace.

## 3.3 Partner network strategy

AIPartner should initially be a **capability inside the platform**, not the company's economic dependency.

The partner network can later become a marketplace/network effect layer once sufficient demand exists.

---

# 4. The New Canonical Domain Model

The most important architecture decision is to introduce the **Opportunity** as the primary aggregate.

## 4.1 Core objects

```text
Organization
  └── Opportunity
        ├── Stakeholders
        ├── Brief / Requirements
        ├── Conversations
        ├── Attachments
        ├── Knowledge Context
        ├── Architecture Runs
        │     ├── Architecture Version
        │     ├── Architecture Option
        │     ├── Service Components
        │     └── Decisions
        ├── Cost Models
        ├── Risk Assessments
        ├── RFPs
        │     ├── Requirements
        │     ├── Evidence
        │     └── Response Map
        ├── Partners
        │     ├── Matches
        │     ├── Engagements
        │     └── Proposals
        ├── Proposal Package
        ├── Meetings
        ├── Approvals
        ├── Decision
        └── Outcome
```

## 4.2 Opportunity must own the lifecycle

Avoid having independent systems each inventing their own notion of “project,” “deal,” “brief,” “lead,” and “engagement” without a stable relationship.

The canonical model should be:

```text
Opportunity
```

with adapters/mappings for legacy objects during migration.

### Recommended lifecycle

```text
DRAFT
→ DISCOVERY
→ QUALIFIED
→ SOLUTION_DESIGN
→ COMMERCIALIZATION
→ PARTNER_REVIEW (optional)
→ PROPOSAL_READY
→ CUSTOMER_REVIEW
→ DECISION
→ WON | LOST | STALLED | CANCELLED
→ DELIVERY_HANDOFF (optional)
```

A separate internal sub-state machine can exist for partner selection, proposal generation, RFP processing and architecture runs.

## 4.3 Do not use one giant state machine for everything

The AIPartner lead state machine is strong for partner workflow, but the consolidated product needs multiple bounded state machines:

- Opportunity lifecycle
- Architecture run lifecycle
- RFP lifecycle
- Partner engagement lifecycle
- Proposal lifecycle
- Approval lifecycle
- AI run lifecycle

Cross-domain transitions should be event-driven and audited.

---

# 5. Product Experience

## 5.1 Home screen = Opportunity Control Tower

The primary landing page should become:

# Opportunities

A user should immediately see:

- pipeline value
- active opportunities
- upcoming deadlines
- AI blockers
- stalled opportunities
- proposal readiness
- win/loss trend
- time saved

Example:

| Opportunity            | Stage           | Value | Solution confidence | Proposal readiness | Next action           |
| ---------------------- | --------------- | ----: | ------------------: | -----------------: | --------------------- |
| AI Fraud Platform      | Solution Design | $2.4M |                 86% |                61% | Validate data latency |
| SAP Modernization      | Proposal        | $1.2M |                 92% |                88% | Review pricing        |
| Customer Data Platform | Discovery       | $850K |                 54% |                21% | Ask 3 questions       |

## 5.2 Opportunity workspace

Every opportunity should have one workspace with a persistent stage rail:

```text
01 Discover
02 Understand
03 Design
04 Cost
05 Source / Partner
06 RFP
07 Proposal
08 Decide
09 Handoff
```

The user should not have to understand which internal module contains which capability.

## 5.3 Diana is always available

Diana should be context aware:

- opportunity context
- current stage
- recent changes
- architecture version
- active RFP
- current partner matches
- known risks
- approvals
- organization knowledge

Diana should answer both informational and operational questions.

### Example

> “What is missing before we can submit this proposal?”

Expected response:

```text
3 blockers:

1. The customer has not confirmed the 99.95% availability requirement.
2. Pricing is missing the managed support option.
3. Partner B has not approved the proposed timeline.

I can resolve #1 by opening the qualification questions.
```

The important product shift is from “chat” to **actionable intelligence**.

---

# 6. Functional MVP Scope

The MVP should ship only the capabilities required to execute the golden path end-to-end.

## 6.1 P0 — Opportunity and discovery

Required:

- create opportunity
- company/account
- stakeholders
- AI-assisted qualification
- manual editing
- document upload
- meeting/transcript input
- structured requirements extraction
- requirements completeness score
- assumptions / unknowns
- source provenance
- collaboration
- comments / clarification
- immutable activity trail

## 6.2 P0 — Architecture

Required:

- architecture canvas
- AI-generated architecture
- manual editing
- architecture versions
- architecture diff
- service catalog
- cloud-provider metadata
- logical relationships
- architecture rationale
- alternatives
- constraints
- architecture validation
- security / reliability / cost checks

Architecture output must be machine-readable, not merely an image.

## 6.3 P0 — Cost / commercial model

Required:

- service-level cost inputs
- assumptions
- scenario comparison
- monthly / annual views
- implementation effort
- partner cost
- markup / commercial assumptions
- sensitivity analysis
- export

Do not claim precision that the underlying pricing model does not support.

Every commercial figure needs provenance and an “estimate / assumption / confirmed” classification.

## 6.4 P0 — RFP intelligence

Required:

- upload RFP
- segmentation
- requirement extraction
- requirement classification
- requirement-to-evidence mapping
- requirement-to-architecture mapping
- requirement-to-response mapping
- response generation
- traceability
- unsupported-claim warnings
- document generation

The existing proposal-fill work should be retained and expanded into this workflow rather than kept as a separate utility page.

## 6.5 P0 — Proposal

Required:

- proposal structure
- reusable templates
- generated sections
- human editing
- approval workflow
- tracked changes where applicable
- citations / evidence
- assumptions
- pricing
- architecture diagrams
- executive summary
- export to PDF/DOCX
- versioning

## 6.6 P0 — Partner layer

Required:

- partner directory
- qualification
- capabilities
- certifications
- geography
- industry
- commercial fit
- capacity
- matching
- explainable score
- AI rationale
- anonymized comparison
- partner proposal
- selection
- controlled reveal

The current AIPartner deterministic scoring + LLM rationale pattern is the correct base and should be retained.  
Source: [`ai-sourcing.ts`](https://github.com/soulaimane-jpg/AIPartner/blob/main/src/lib/actions/ai-sourcing.ts)

## 6.7 P0 — Meetings and handoff

Required:

- meeting scheduling / integration
- transcript ingestion
- summary
- decisions
- action items
- changes to opportunity model
- proposal impact detection
- final handoff package

---

# 7. AI Architecture

This is where the platform can become truly differentiated.

## 7.1 Do not build “one giant agent”

Use an **AI orchestration architecture**:

```text
                 AI ORCHESTRATOR
                        │
       ┌────────────────┼────────────────┐
       │                │                │
  Requirement       Solution         Commercial
  Analyst            Architect         Analyst
       │                │                │
       └────────────────┼────────────────┘
                        │
                 Knowledge Layer
                        │
      ┌─────────────────┼──────────────────┐
      │                 │                  │
   Org KB            Cloud KB          Opportunity
                                      state/graph
```

## 7.2 Specialist agents

### Requirement Analyst

Responsibilities:

- extract requirements
- identify ambiguity
- distinguish stated vs inferred requirements
- classify functional/non-functional/commercial constraints
- identify missing inputs
- identify contradictions

### Solution Architect

Responsibilities:

- generate candidate architectures
- retrieve reference patterns
- use service catalog
- reason about constraints
- produce rationale
- produce machine-readable topology

### Cost Engineer

Responsibilities:

- estimate infrastructure cost
- model assumptions
- compare options
- detect cost hotspots
- expose uncertainty

### RFP Analyst

Responsibilities:

- segment requirements
- classify evaluation dimensions
- map architecture/evidence
- identify unsupported answers

### Partner Analyst

Responsibilities:

- shortlist partners deterministically
- evaluate commercial and capability constraints
- explain fit
- highlight caveats

### Proposal Agent

Responsibilities:

- synthesize approved outputs
- obey template constraints
- generate only supported claims
- preserve traceability

### Risk & Governance Agent

Responsibilities:

- detect security/compliance gaps
- identify unsupported decisions
- check policy constraints
- enforce release gates

The goal is not “multi-agent because multi-agent is cool.” The goal is **separation of responsibility, evaluation and auditability**.

---

# 8. AI Control Plane

## 8.1 Single model gateway

All model calls must go through one abstraction:

```text
AI Gateway
  ├── provider
  ├── model tier
  ├── prompt version
  ├── structured output schema
  ├── timeout
  ├── retry policy
  ├── token budget
  ├── cost accounting
  ├── trace/span
  ├── safety policy
  └── evaluation metadata
```

The current model-tier approach in `PreSales-platform` is a strong starting point: Fast / Work / Frontier.  
Source: [`lib/ai/models.ts`](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/lib/ai/models.ts)

## 8.2 Model routing policy

### Fast

Use for:

- classification
- extraction
- routing
- duplicate detection
- low-risk transformations

### Work

Use for:

- normal Diana interaction
- summarization
- reasoning with retrieval
- moderate generation

### Frontier

Use for:

- architecture synthesis
- complex proposal synthesis
- multi-document reasoning
- conflict resolution
- executive synthesis

Routing should be policy-driven, not hardcoded in feature pages.

## 8.3 AI run object

Every meaningful AI operation creates:

```text
AIRun
- id
- opportunityId
- taskType
- modelTier
- provider
- model
- promptVersion
- inputReferences[]
- outputReference
- tokenUsage
- cost
- latency
- traceId
- confidence
- validationStatus
- humanReviewStatus
- createdAt
```

This is essential for production operations and investor-grade visibility into gross margin.

---

# 9. Knowledge Architecture

## 9.1 Three knowledge scopes

### Global knowledge

Cloud provider documentation, generally applicable frameworks, public technical references.

### Organization knowledge

The company's:

- proposals
- architectures
- templates
- case studies
- pricing policies
- security policies
- approved language
- delivery methods

### Opportunity knowledge

Only what applies to the specific customer engagement:

- requirements
- emails
- documents
- meeting transcripts
- approved architecture
- current partner proposals

## 9.2 Retrieval must be scope-aware

The system should never retrieve “everything the organization knows.”

Use:

```text
Tenant scope
→ Organization scope
→ Opportunity scope
→ user permissions
→ document policy
→ relevance
→ recency
```

## 9.3 Hybrid retrieval

Use a hybrid strategy:

- lexical search
- vector search
- metadata filtering
- structured database queries
- semantic reranking
- graph/relationship traversal for high-value objects

Do not treat the vector database as the system of record.

Postgres / relational storage remains authoritative for business state.

---

# 10. Opportunity Graph

This is a key long-term technical moat.

Represent relationships such as:

```text
Requirement R12
   ↓ satisfied_by
Architecture Node N7
   ↓ implemented_by
Cloud Service S3
   ↓ priced_by
Cost Item C4
   ↓ supported_by
Evidence E17
   ↓ proposed_in
Proposal Section P9
```

And:

```text
Requirement R12
   ↓ constrained_by
Partner Capability PC4
```

This makes change impact computable.

Example:

> Customer changes R12 from 99.9% to 99.99%.

The platform should be able to identify:

- affected architecture components
- new redundancy requirement
- cost change
- proposal sections affected
- partner capability implications
- timeline risk

That is substantially more valuable than generating text from scratch.

---

# 11. Architecture Data Model

## 11.1 Core entities

Recommended canonical entities:

```text
Tenant
User
Membership
CustomerAccount
Opportunity
Stakeholder
Requirement
RequirementEvidence
Conversation
Attachment
Meeting
KnowledgeItem
Architecture
ArchitectureVersion
ArchitectureComponent
ArchitectureRelationship
ArchitectureDecision
ArchitectureValidation
CostModel
CostScenario
Risk
RFP
RFPRequirement
ResponseItem
EvidenceReference
Partner
PartnerCapability
PartnerQualification
PartnerMatch
PartnerEngagement
PartnerProposal
Proposal
ProposalSection
ProposalVersion
Approval
Decision
Outcome
AIRun
AIArtifact
Notification
AuditEvent
IntegrationConnection
```

## 11.2 Multi-tenancy

Tenant boundaries must be enforced at every layer:

```text
request
 ↓
identity
 ↓
tenant context
 ↓
permission
 ↓
object scope
 ↓
query
 ↓
serialization
```

Never trust a client-supplied child ID merely because a parent object was authorized.

The AIPartner hardening work found exactly this class of issue previously, including cross-tenant write paths, which confirms that tenancy must remain a first-class architectural constraint rather than a convention.  
Source: AIPartner hardening commit `eed1ca59aa528bfce0f27f303d4d65909ba7de2f`.

---

# 12. API and Application Architecture

## 12.1 Target architecture

```text
Browser / Web App
      │
      ▼
API / BFF
      │
      ├── Identity
      ├── RBAC / ABAC
      ├── Tenant Context
      ├── Rate Limit
      ├── Audit
      └── Validation
      │
      ├─────────────────────────────────┐
      │                                 │
 Domain Services                   AI Control Plane
      │                                 │
      ├── Opportunities                 ├── Router
      ├── Requirements                  ├── Agents
      ├── Architecture                  ├── Retrieval
      ├── Costs                         ├── Guardrails
      ├── RFP                           ├── Evaluation
      ├── Proposals                     └── Tracing
      ├── Partners
      └── Meetings
      │
      ▼
PostgreSQL / Object Storage / Search / Queue
```

## 12.2 Modular monolith first

Do **not** convert the entire application into microservices for MVP.

Use a modular monolith with explicit boundaries:

```text
modules/
  opportunities/
  requirements/
  architecture/
  rfp/
  commercial/
  partners/
  proposals/
  meetings/
  knowledge/
  ai/
  identity/
  billing/
  audit/
```

Extract services only when there is a concrete scaling or isolation need.

## 12.3 Asynchronous jobs

Use a durable queue for:

- ingestion
- OCR/parsing
- embedding
- RFP segmentation
- large AI runs
- proposal generation
- document conversion
- email
- notifications
- partner sourcing
- scheduled reminders
- analytics rollups

Never make large model pipelines dependent on a browser request staying alive.

---

# 13. Persistence Strategy

## 13.1 Source of truth

Use **PostgreSQL** as the business-system source of truth.

Use object storage for:

- uploaded documents
- generated documents
- diagrams
- transcripts
- large artifacts

Use search infrastructure for retrieval, not authoritative state.

## 13.2 Database convergence

The current PreSales architecture describes two separate PostgreSQL databases for standard and enterprise features. This is useful as an intermediate boundary but is not the ideal long-term domain model for the unified MVP.  
Source: [`DATABASE.md`](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/DATABASE.md)

The target should be one logical platform schema with tenant-aware modules, unless a true regulatory/customer isolation requirement demands physical database separation.

## 13.3 Migration rule

No destructive rewrite.

Use:

```text
legacy object
   ↓
canonical object
   ↓
backward-compatible read adapter
   ↓
new workflow
```

Migrate data gradually.

---

# 14. Frontend Architecture

## 14.1 Primary UX principles

1. Opportunity-first.
2. AI visible, but not intrusive.
3. Progressive disclosure.
4. Every AI output has a reason/source/assumption state.
5. Human approval for consequential decisions.
6. No duplicate concepts in different menu locations.

## 14.2 Main navigation

```text
Overview
Opportunities
Partners
Knowledge
Analytics
Administration
```

Everything else appears contextually inside the Opportunity.

The current navigation is far too feature-oriented for the market-facing MVP. The underlying capabilities should survive, but the information architecture must become lifecycle-oriented.

---

# 15. Security and Enterprise Architecture

Production grade means security is part of the product, not a checklist after launch.

## 15.1 Identity

Support:

- SSO
- OIDC/SAML where economically justified
- MFA
- passwordless / magic-link options for appropriate users
- session revocation
- device/session visibility

## 15.2 Authorization

Use layered authorization:

- tenant
- role
- resource ownership
- workspace membership
- capability/permission
- object state

For high-risk actions add step-up approval.

## 15.3 Identity firewall

Customer-facing data must not accidentally expose:

- unrevealed partner identities
- internal admin notes
- internal scoring details when policy disallows it
- sensitive company data
- private knowledge documents

The AIPartner identity-firewall approach should become a structural serialization layer across the unified system.

## 15.4 Data protection

Required:

- encryption in transit
- encryption at rest
- secure secret management
- short-lived signed artifact URLs
- malware/magic-byte validation for uploads
- document access logs
- deletion/retention policy
- export and erasure workflows
- tenant-scoped backups

## 15.5 AI security

Treat all external or user-supplied content as untrusted:

- documents
- partner profiles
- web results
- emails
- meeting transcripts
- RFPs

Use:

- prompt injection fencing
- tool authorization
- content boundaries
- tool allowlists
- output schema validation
- source trust labels
- retrieval ACL enforcement
- model timeout and budget limits

---

# 16. Governance and Human-in-the-Loop

The product must classify actions by risk.

## Low-risk, automatic

- summarize
- classify
- extract
- suggest questions
- organize documents

## Medium-risk, review recommended

- generate architecture
- generate estimated cost
- draft proposal
- rank partner options

## High-risk, approval required

- send external proposal
- publish commercial pricing
- select partner
- reveal partner identity
- approve contractual content
- change production architecture recommendation

This creates trust and reduces the fear of “AI taking over the process.”

---

# 17. AI Evaluation Framework

This must exist before serious market scale.

## 17.1 Evaluation datasets

Maintain curated datasets for:

- requirement extraction
- architecture generation
- architecture modification
- RFP segmentation
- proposal response
- partner matching
- risk identification
- grounding
- hallucination detection

## 17.2 Metrics

### Requirement extraction

- precision
- recall
- field accuracy
- contradiction detection accuracy

### Architecture

- topology correctness
- service validity
- requirement coverage
- constraint compliance
- unnecessary-component rate
- expert acceptance rate

### RFP

- requirement coverage
- evidence citation accuracy
- unsupported-claim rate
- formatting correctness

### Partner matching

- top-K precision
- expert preference agreement
- false-positive rate
- commercial-gate accuracy

### General AI quality

- groundedness
- citation validity
- latency
- token cost
- task success rate
- human edit distance

## 17.3 Golden evaluation set

Build an internal corpus of real historical opportunities.

Every model/prompt change should run against it.

No model upgrade should ship solely because it “looks better.”

---

# 18. Observability and Reliability

## 18.1 Technical observability

Every request and job should have:

- request ID
- tenant ID
- user ID where allowed
- trace ID
- operation ID
- AI run ID where applicable

Collect:

- latency
- throughput
- error rate
- queue depth
- DB latency
- model latency
- token usage
- AI cost
- retrieval latency
- job retries

## 18.2 Business observability

Track:

- opportunities created
- qualified opportunities
- opportunities reaching architecture
- architecture acceptance
- proposals generated
- proposals sent
- partner requests
- partner responses
- decision time
- win rate
- average opportunity value
- time-to-proposal
- time-to-architecture
- AI intervention rate
- human edit rate
- cost saved

## 18.3 SLO proposal

Initial target:

| Metric                                       |                       Target |
| -------------------------------------------- | ---------------------------: |
| Core application availability                |                        99.9% |
| Standard page/API p95                        |                     < 500 ms |
| Interactive AI first token / progress signal | < 3 s where provider permits |
| Standard AI task success                     |    > 98% technical execution |
| Background job completion                    |             > 99% within SLA |
| Duplicate notification rate                  |                       < 0.1% |
| Unauthorized cross-tenant access             |                            0 |
| Critical security incidents                  |                            0 |

AI quality metrics must be reported separately from infrastructure availability.

---

# 19. Reliability Engineering

## 19.1 Jobs must be idempotent

Every asynchronous task should support:

```text
jobId
idempotencyKey
attempt
lease
retryAfter
status
resultReference
errorClass
```

## 19.2 AI retries

Retry only transient errors.

Never blindly repeat:

- tool writes
- external sends
- partner selection
- proposal publishing

Use transactional or idempotent actions.

## 19.3 Concurrency

Critical state transitions require:

- transaction
- row lock or optimistic CAS
- state verification
- idempotency key
- audit event

AIPartner has already demonstrated the value of this pattern in its hardening work; it should become platform-wide policy.

---

# 20. Commercial Architecture

## 20.1 Do not price by raw AI tokens

The customer buys business outcomes, not tokens.

Suggested initial packaging:

### Team

For small presales teams.

### Professional

For larger solution-engineering organizations with knowledge, RFP and architecture capabilities.

### Enterprise

For:

- SSO
- advanced governance
- private deployment options where required
- audit
- role policies
- advanced analytics
- integrations
- dedicated support

Partner sourcing can eventually become:

- included at higher tiers
- transaction fee
- partner-sponsored marketplace economics

Do not lock the company into a transaction model before validating customer demand.

## 20.2 Gross-margin model

Track unit economics by Opportunity:

```text
Revenue per Opportunity
- AI inference cost
- retrieval cost
- storage
- compute
- third-party APIs
- support allocation
= contribution margin
```

This should be visible internally from the first production customer.

---

# 21. CEO / Investor Narrative

The investor narrative should not be:

> “We made an AI chatbot for presales.”

That is too easy to copy and does not create a compelling platform story.

The better narrative is:

> **Presales is an enterprise decision workflow fragmented across documents, tools, experts and partner ecosystems. We are building the AI-native operating system that turns a customer problem into a governed solution and commercial decision.**

The moat develops through:

1. workflow integration
2. structured opportunity data
3. organization-specific knowledge
4. architecture/requirement relationships
5. proposal and outcome feedback
6. partner intelligence
7. evaluation datasets
8. embedded user workflows

The long-term strategic asset is the **Opportunity Intelligence Graph**.

---

# 22. Competitive Defensibility

## 22.1 What competitors can copy quickly

- chatbot
- RAG
- basic architecture generation
- generic proposal drafting
- basic partner directory

## 22.2 What becomes harder to copy

- historical opportunity graph
- organization-approved knowledge
- validated architecture patterns
- successful proposal patterns
- partner performance data
- outcome-weighted matching
- change-impact graph
- deep integration into presales workflow
- evaluation harness
- customer-specific governance

## 22.3 Flywheel

```text
More Opportunities
      ↓
More structured requirements
      ↓
Better solution patterns
      ↓
Better proposals
      ↓
More wins
      ↓
More customer adoption
      ↓
More outcomes
      ↓
Better partner intelligence
      ↓
Better recommendations
      ↓
More Opportunities
```

The company should actively design for this flywheel.

---

# 23. Product Analytics

The MVP must answer five CEO questions every week.

### 1. Is the product being used?

- weekly active organizations
- weekly active users
- active opportunities

### 2. Is the product creating value?

- time to proposal
- time saved
- cycle time reduction
- AI-assisted artifact acceptance

### 3. Is it improving commercial performance?

- proposal throughput
- win rate
- average deal value
- opportunity progression

### 4. Do customers trust it?

- human override rate
- rejected AI suggestions
- AI correction rate
- source citation usage

### 5. Does it scale economically?

- AI cost / opportunity
- gross margin / customer
- compute per active user
- storage growth

---

# 24. Production Readiness Gate

The MVP is **not production-ready** merely because TypeScript/build/tests pass.

Production readiness requires all of the following.

## Security

- [ ] tenant isolation tests
- [ ] authorization matrix tests
- [ ] object-level authorization tests
- [ ] identity firewall tests
- [ ] secure upload validation
- [ ] secrets audit
- [ ] dependency vulnerability scan
- [ ] SSO/MFA plan
- [ ] audit logs

## Data

- [ ] PostgreSQL production schema finalized
- [ ] migrations applied
- [ ] rollback strategy
- [ ] backups
- [ ] point-in-time recovery
- [ ] retention policy
- [ ] export/erasure verified

## AI

- [ ] model gateway centralized
- [ ] structured outputs
- [ ] timeouts
- [ ] cost limits
- [ ] prompt versioning
- [ ] golden evaluation suite
- [ ] hallucination/grounding tests
- [ ] prompt-injection tests
- [ ] tool authorization

## Platform

- [ ] durable job queue
- [ ] idempotency
- [ ] observability
- [ ] alerting
- [ ] SLOs
- [ ] incident runbook
- [ ] disaster recovery

## Product

- [ ] canonical Opportunity workflow
- [ ] onboarding
- [ ] one golden path
- [ ] empty states
- [ ] permissions UX
- [ ] pricing
- [ ] product analytics
- [ ] customer feedback loop

---

# 25. Current Repo Findings That Must Affect the Plan

## 25.1 PreSales-platform

### Strengths

- broad feature foundation
- advanced architecture designer
- implemented Diana/Claude stack
- cloud service catalog
- GraphRAG infrastructure
- RFP-grounded proposal filling
- document manipulation
- enterprise platform boundaries
- current work on model routing/tracing/grounding/hybrid search

### Main risks

#### A. Feature sprawl

The current navigation exposes too many independent utilities. This is primarily a product architecture problem, not a technical problem.

#### B. Multiple notions of “project” and “deal”

The current data model needs to converge around Opportunity.

#### C. Mixed application patterns

There is evidence of both Next.js application patterns and separate Python AI services. This is workable, but the boundary needs to become explicit and boring:

```text
Next.js = product/API/orchestration
Python = AI heavy-lift only where justified
```

#### D. Two-database enterprise/platform split

Useful today; not ideal as the permanent unified domain model.

#### E. Legacy client-side API patterns

The current UI has client-side calls, localStorage-based project context and feature-navigation assumptions. These can remain temporarily but should not define the long-term security boundary.

#### F. Architecture output must become domain data

Do not keep architecture state as front-end shapes only. Architecture must be a first-class versioned domain artifact.

---

## 25.2 AIPartner

### Strengths

- stronger lifecycle discipline
- explicit role separation
- partner vetting
- deterministic + LLM ranking
- legal/acceptance controls
- timers
- audit
- state machines
- identity firewall concepts
- tenancy-focused hardening
- good security mindset

### Main risks

#### A. Product scope assumes a marketplace too early

Use the engine internally before betting the business on a two-sided network.

#### B. The documented implementation plan is not guaranteed to reflect the latest main branch

The `IMPLEMENTATION_PLAN.md` shows WS1 and WS2 completed with WS3 next, while subsequent hardening commits show substantial additional work and a later test/security state. Therefore the plan should be treated as a historical planning artifact, not current truth.  
Source: [`IMPLEMENTATION_PLAN.md`](https://github.com/soulaimane-jpg/AIPartner/blob/main/IMPLEMENTATION_PLAN.md)

#### C. Migration discipline

The latest hardening history explicitly identifies pending additive migrations and prior migration-transaction issues. These must be cleared before customer production.

#### D. Partner identity and anonymization remain high-risk areas

Keep the serializer/firewall model centralized and covered by blocking tests.

---

# 26. Unified Technical Target

```text
                           ┌────────────────────┐
                           │   Web / Mobile UI  │
                           └─────────┬──────────┘
                                     │
                           ┌─────────▼──────────┐
                           │ API / BFF Gateway   │
                           │ Auth • Tenant • RBAC│
                           │ Audit • Rate Limit  │
                           └─────────┬──────────┘
                                     │
         ┌───────────────────────────┼────────────────────────────┐
         │                           │                            │
┌────────▼────────┐        ┌─────────▼─────────┐        ┌────────▼────────┐
│ Opportunity Core │        │ AI Control Plane  │        │ Partner Engine  │
│ Requirements     │        │ Router            │        │ Matching        │
│ Lifecycle        │        │ Agents            │        │ Qualification  │
│ Collaboration    │        │ Retrieval         │        │ Proposals       │
└────────┬────────┘        │ Guardrails        │        └────────┬────────┘
         │                 │ Evaluation        │                 │
         │                 └─────────┬─────────┘                 │
         │                           │                           │
         └───────────────────────────┼───────────────────────────┘
                                     │
                         ┌───────────▼────────────┐
                         │ Opportunity Knowledge  │
                         │ Graph / Context Layer   │
                         └───────────┬────────────┘
                                     │
                ┌────────────────────┼─────────────────────┐
                │                    │                     │
       ┌────────▼────────┐  ┌────────▼────────┐  ┌─────────▼─────────┐
       │ PostgreSQL       │  │ Object Storage   │  │ Search / Vector   │
       │ Source of truth  │  │ Documents       │  │ Retrieval         │
       └─────────────────┘  └─────────────────┘  └───────────────────┘
                                     │
                              ┌──────▼──────┐
                              │ Durable Jobs│
                              │ / Scheduler │
                              └─────────────┘
```

---

# 27. Execution Plan

## Phase 0 — Architecture Freeze

**Duration:** 1–2 weeks

Deliverables:

- canonical Opportunity schema
- domain boundaries
- tenancy model
- event model
- AI gateway contract
- canonical artifact model
- migration mapping from existing Project/Deal/Brief objects
- production database decision
- target UX

Do not add major features in this phase.

### Exit criterion

A new engineer should be able to draw the entire system from one architecture diagram.

---

## Phase 1 — Golden Path MVP

**Duration:** 4–6 weeks

Implement only:

```text
Opportunity
→ Discovery
→ Architecture
→ Cost
→ Proposal
```

And optional:

```text
→ Partner
```

Deliver:

- opportunity workspace
- Diana contextual layer
- structured requirement model
- architecture versioning
- cost model
- proposal package
- knowledge retrieval
- audit
- role permissions
- production jobs

### Exit criterion

A real presales team can execute a real opportunity from start to proposal without leaving the platform for the core workflow.

---

## Phase 2 — Partner Intelligence

**Duration:** 3–5 weeks

Bring in AIPartner capability:

- partner profiles
- partner matching
- deterministic scoring
- AI rationale
- partner requests
- structured partner proposal
- anonymous comparison
- selection
- controlled reveal

### Exit criterion

A customer opportunity can identify and evaluate an external delivery option without breaking the Opportunity workflow.

---

## Phase 3 — RFP and Proposal Excellence

**Duration:** 3–5 weeks

Deepen:

- RFP ingestion
- requirement matrix
- evidence graph
- proposal generation
- tracked changes
- approval
- final package

### Exit criterion

The proposal package can be audited from every major statement back to a requirement/evidence source.

---

## Phase 4 — Production Hardening

**Duration:** 3–4 weeks

Focus exclusively on:

- security
- reliability
- observability
- migration verification
- load testing
- AI evaluation
- tenant isolation
- backup/restore
- billing
- operational runbooks

### Exit criterion

Three real production customers can operate the product without founder intervention for routine tasks.

---

# 28. Team Plan

An efficient initial team:

### CTO / technical product owner

- architecture
- technical roadmap
- AI strategy
- release quality

### Senior full-stack engineer #1

- Opportunity core
- backend/domain model
- permissions

### Senior frontend engineer #2

- Opportunity workspace
- architecture UX
- interaction model

### AI engineer

- agent orchestration
- retrieval
- evaluation
- cost / latency

### Platform/SRE engineer

- cloud
- CI/CD
- observability
- security
- infrastructure

### Product designer / product engineer

- information architecture
- workflows
- usability

### Product / customer success

At MVP stage, this can be founder-led.

---

# 29. Engineering Standards

## Mandatory

- TypeScript strict mode
- schema validation at boundaries
- typed domain services
- transactional writes for state changes
- idempotent jobs
- explicit permissions
- audit for consequential actions
- structured logging
- tracing
- error classification
- testable AI interfaces

## Pull-request rules

Every significant PR must answer:

1. What business workflow does this improve?
2. What domain object changes?
3. What authorization boundary is affected?
4. What AI behavior changes?
5. What evaluation/test proves it works?
6. What telemetry is added?
7. What is the rollback plan?

---

# 30. Testing Strategy

## Unit tests

- state transitions
- scoring
- serialization
- parsers
- schemas
- permission functions
- cost calculations

## Integration tests

- database authorization
- tenant isolation
- AI gateway
- retrieval ACL
- job queue
- document storage
- notifications

## E2E tests

Golden path:

```text
create tenant
→ create opportunity
→ upload requirements
→ AI extraction
→ approve requirements
→ generate architecture
→ review architecture
→ generate cost
→ generate proposal
→ approve
→ export
```

Partner path:

```text
opportunity
→ find partner
→ shortlist
→ invite
→ proposal
→ compare
→ select
→ reveal
```

## AI regression tests

Every release that touches prompts, models or retrieval must run the golden evaluation suite.

---

# 31. Release Strategy

## Internal alpha

Users:

- founders
- architects
- presales team
- trusted internal users

Goal:

- workflow discovery
- usability
- failures

## Design partner beta

Target:

3–5 organizations.

Do not optimize for account count.

Optimize for:

- completed opportunities
- measurable cycle-time reduction
- repeat usage
- real proposals produced

## Public MVP

Only after:

- reliability
- tenancy
- billing
- observability
- support process
- legal docs
- usage analytics

are proven.

---

# 32. Pricing Validation Plan

Do not decide price from competitors first.

Measure:

```text
Current presales hours / opportunity
× loaded labor cost
= current internal cost
```

Then determine how much of that cost the platform can reliably remove.

Example:

```text
Current opportunity cost: $18,000
Platform reduces effort by 35%
Value created: ~$6,300
```

A rational enterprise price can then be derived from captured value.

---

# 33. CIO Requirements

For enterprise buyers, the product must eventually answer:

### Data

- Where is data stored?
- Who can access it?
- How long is it retained?
- Can it be deleted?
- Is customer content used for model training?

### Security

- SSO?
- MFA?
- RBAC?
- audit?
- encryption?
- data residency?

### AI

- What model is used?
- Can the model change?
- How are prompts/versioning controlled?
- What is grounded vs inferred?
- Can AI actions be approved?
- How do you detect hallucination?

### Resilience

- backup?
- disaster recovery?
- RTO/RPO?
- monitoring?

### Integrations

- CRM
- cloud platforms
- identity providers
- collaboration
- document systems

---

# 34. CEO Weekly Dashboard

Every Monday the executive dashboard should contain:

## Growth

- new organizations
- activated organizations
- paid organizations
- expansion

## Usage

- active users
- opportunities created
- opportunities completed
- AI runs

## Value

- median time-to-proposal
- time saved
- proposals generated
- architecture acceptance rate

## Revenue

- ARR/MRR
- average contract value
- gross margin
- AI cost as % revenue

## Product quality

- AI failure rate
- critical incidents
- support tickets
- churn signals

## Strategic

- number of successful partner matches
- partner response rate
- repeat opportunity rate
- win/loss learning coverage

---

# 35. Investor Milestones

## Milestone 1 — Product truth

> 5 organizations complete real opportunities.

## Milestone 2 — ROI truth

> Customers demonstrate measurable reduction in presales cycle time.

## Milestone 3 — Retention truth

> Users return for multiple opportunities, not just one experiment.

## Milestone 4 — Economic truth

> AI cost per opportunity remains well below captured value.

## Milestone 5 — Moat truth

> Organization-specific knowledge and historical opportunities measurably improve outputs.

## Milestone 6 — Network truth

> Partner matching improves through outcomes and repeat engagement.

---

# 36. Non-Goals for MVP

Do not build now:

- a general-purpose CRM
- a full project management suite
- a generic chatbot platform
- a huge public marketplace
- a general cloud management platform
- autonomous production deployment
- unlimited custom workflow builders
- dozens of cloud providers
- arbitrary agent creation by customers

The MVP exists to prove **presales decision acceleration**, not to become an enterprise operating system on day one.

---

# 37. The One Golden Workflow the Team Must Protect

Every product decision should be judged against this:

```text
Customer Problem
       ↓
AI Discovery
       ↓
Structured Requirements
       ↓
Architecture Options
       ↓
Validated Recommendation
       ↓
Cost / Risks / Trade-offs
       ↓
Partner / Delivery Selection
       ↓
RFP / Proposal
       ↓
Human Approval
       ↓
Customer Decision
       ↓
Outcome Feedback
```

Any feature that does not improve one of these stages should face a very high bar.

---

# 38. Final Product Definition

The final system should be thought of as four layers.

## Layer 1 — System of Record

The Opportunity and all governed artifacts.

## Layer 2 — System of Intelligence

Diana + specialist AI + retrieval + evaluations.

## Layer 3 — System of Execution

Architecture, cost, RFP, proposal, partner and meeting workflows.

## Layer 4 — System of Learning

Outcomes, corrections, approvals, partner performance and evaluation data.

Together:

```text
                 ┌─────────────────────┐
                 │   SYSTEM OF LEARNING│
                 └──────────▲──────────┘
                            │
                 ┌──────────┴──────────┐
                 │ SYSTEM OF EXECUTION │
                 └──────────▲──────────┘
                            │
                 ┌──────────┴──────────┐
                 │ SYSTEM OF INTELLIGENCE│
                 └──────────▲──────────┘
                            │
                 ┌──────────┴──────────┐
                 │   SYSTEM OF RECORD  │
                 │     Opportunity     │
                 └─────────────────────┘
```

That is the architecture of the company, not just the architecture of an app.

---

# 39. Immediate Next Actions

## Week 1

- [ ] Freeze the product thesis.
- [ ] Define canonical Opportunity schema.
- [ ] Map `Project`, `Deal`, `ProjectBrief`, `Lead`, `Match`, `Proposal` and related legacy objects to the canonical model.
- [ ] Define one target customer journey.
- [ ] Define the final Opportunity workspace UX.
- [ ] Freeze new feature development except production blockers.

## Week 2

- [ ] Establish unified architecture repository boundaries.
- [ ] Create AI gateway contract.
- [ ] Create canonical artifact metadata model.
- [ ] Establish tenant/auth model.
- [ ] Establish event model and audit model.
- [ ] Build production deployment baseline.

## Weeks 3–6

- [ ] Build Opportunity workspace.
- [ ] Wire Discovery → Requirements → Architecture.
- [ ] Wire Architecture → Cost.
- [ ] Wire Cost → Proposal.
- [ ] Make Diana context-aware across these objects.
- [ ] Implement end-to-end audit and provenance.

## Weeks 7–10

- [ ] Integrate partner engine.
- [ ] Integrate deterministic partner matching.
- [ ] Integrate AI rationale.
- [ ] Implement proposal comparison and selection.
- [ ] Implement controlled reveal.

## Weeks 11–14

- [ ] Harden production.
- [ ] Run AI evaluations.
- [ ] Load test.
- [ ] Security test.
- [ ] Apply/verify all migrations.
- [ ] Complete observability.
- [ ] Onboard first design partners.

---

# 40. CTO Final Verdict

The existing codebase is **far more advanced than a normal MVP**, but it is also dangerously close to becoming a collection of powerful products instead of one coherent product.

The technical answer is **not** to rewrite everything.

The technical answer is to:

1. establish Opportunity as the canonical domain
2. make architecture, requirements, proposals and partner workflows first-class artifacts
3. put Diana above the workflow as an orchestrator
4. centralize AI routing, retrieval, evaluation and governance
5. enforce tenant/security boundaries structurally
6. keep PostgreSQL authoritative
7. use durable asynchronous jobs
8. make every important operation traceable
9. convert historical outcomes into a learning system
10. aggressively reduce UX and product fragmentation

The strongest current assets are already present:

- the architecture designer
- Diana / Claude agent infrastructure
- RAG and knowledge systems
- RFP grounded proposal automation
- structured partner data
- deterministic + AI partner matching
- state machines
- security hardening
- auditability

The central missing piece is **convergence**.

---

# 41. CEO Final Verdict

Do not sell “many AI features.”

Sell one measurable outcome:

> **Make complex presales dramatically faster, more consistent and more governable.**

The first customers should be able to tell their leadership:

> “We used to need days or weeks to turn an opportunity into a decision-ready solution package. Now we can do it in hours, with human review and a complete audit trail.”

That sentence is worth more than 50 feature bullets.

---

# 42. Investor Final Verdict

The investable thesis is not the current feature set by itself.

The investable thesis is the potential creation of a proprietary **Opportunity Intelligence Graph** produced by workflow execution.

Every completed opportunity adds structured information about:

- customer needs
- architecture decisions
- cost assumptions
- proposal language
- partner capability
- customer selection
- win/loss outcomes

Over time, the product can become better at answering the question:

> **“Given this customer problem, what solution is most likely to work technically, commercially and operationally?”**

That is a much larger and harder-to-replace product than a presales assistant.

---

# 43. North Star

The platform should ultimately make this possible:

> **Give the system a customer problem and the relevant evidence, and it produces a decision-ready solution package — architecture, economics, risks, delivery path, partners and proposal — with humans remaining in control of every consequential decision.**

That is the product worth taking to market.

---

## Appendix A — Current Repository Evidence Index

### PreSales-platform

- [Platform navigation](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/app/%28platform%29/layout.tsx)
- [Database architecture](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/DATABASE.md)
- [Diana agent](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/claude_chatbot/agent.py)
- [AI model router](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/lib/ai/models.ts)
- [Architecture designer](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/app/%28platform%29/design-architecture/designer/page.tsx)
- [GCP service registry](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/lib/gcp-services.ts)
- [Presales cycle](https://github.com/soulaimane-jpg/PreSales-platform/blob/main/PiSales/app/%28platform%29/platform/presales-cycle/page.tsx)
- Latest AI pipeline commit: `1844a27b5c992fb78ed3ade50d234d0d8a6c6412`
- Proposal-fill agent commit: `840c2afe053e15cb897214a22affabaf6ee49dfa`

### AIPartner

- [README](https://github.com/soulaimane-jpg/AIPartner/blob/main/README.md)
- [Gap analysis](https://github.com/soulaimane-jpg/AIPartner/blob/main/GAP_ANALYSIS.md)
- [Implementation plan](https://github.com/soulaimane-jpg/AIPartner/blob/main/IMPLEMENTATION_PLAN.md)
- [Lead state machine](https://github.com/soulaimane-jpg/AIPartner/blob/main/src/lib/state-machine/lead.ts)
- [Partner matching / AI rationale](https://github.com/soulaimane-jpg/AIPartner/blob/main/src/lib/actions/ai-sourcing.ts)
- [Project brief actions](https://github.com/soulaimane-jpg/AIPartner/blob/main/src/lib/actions/briefs.ts)
- [Proposal selection](https://github.com/soulaimane-jpg/AIPartner/blob/main/src/lib/actions/proposals.ts)
- Latest search/security-related commit: `be8b188aa36918922144a73dc634197b7e23d1f8`
- Latest major hardening commit reviewed: `eed1ca59aa528bfce0f27f303d4d65909ba7de2f`

---

# Final Principle

**Do not build a bigger pile of features. Build a coherent machine.**

The machine is:

```text
Problem
  → Context
  → Requirements
  → Architecture
  → Economics
  → Risk
  → Delivery Option
  → Proposal
  → Decision
  → Outcome
  → Learning
```

Everything in both repositories should ultimately serve that machine.
