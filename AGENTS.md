# Agent Notes — Ultimate Presales System (New Sales-system)

## Repository

- **Root:** `/Users/user/Documents/presales platform/New Sales-system`
- **Package manager:** pnpm 10.34.5
- **Node:** >= 22.0.0
- **Monorepo:** pnpm workspaces + Turborepo

## Verified Commands (all green as of latest run)

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm test
pnpm test:integration
pnpm format:check
```

## Local Development Quick Start

1. Install dependencies: `pnpm install`
2. Copy `.env.example` to `.env` and fill in `AUTH_ENCRYPTION_KEY` (`openssl rand -hex 32`)
3. Start local infrastructure: `pnpm infra:up`
4. Generate migrations: `pnpm db:generate` (first time only)
5. Apply migrations: `pnpm db:migrate`
6. Seed sample data: `pnpm db:seed`
7. Run dev: `pnpm dev`

### Notes from the first run

- The Postgres container is mapped to host port `5433` to avoid conflicts with a local `postgres@15` service that was already on `5432`. Update `DATABASE_URL` in `.env` if your port differs.
- `AUTH_ENCRYPTION_KEY` is required at runtime. If you run with `pnpm dev`, set it in `.env` or in the shell environment.
- Diana/requirement extraction needs `ANTHROPIC_API_KEY` (or Google/OpenAI) set in `.env`. Without it, AI endpoints return a clear configuration error rather than fabricating output.
- `turbo.json` includes `globalPassThroughEnv` so environment variables needed by `@presales/db`, `@presales/auth`, etc. reach the dev server.

## Architecture Notes

- Opportunity is the canonical aggregate.
- Every tenant-owned entity has a non-null `tenantId`.
- Domain services use `ActorContext` for authorization and audit.
- All meaningful AI calls go through `packages/ai` and create an `AIRun`.
- AI-extracted requirements are persisted as `PROPOSED` and require human review.
- Diana is scoped to a single Opportunity and cannot approve requirements or change stage.
- Background jobs use the PostgreSQL outbox pattern.

## Current Increment (Completed)

- pnpm/Turborepo monorepo scaffold
- Canonical Opportunity, Requirement, and supporting schemas
- Tenancy, RBAC, audit, and session-based auth
- AI gateway, model tiers, `AIRun` accounting
- Diana orchestration and requirement extraction
- Next.js auth, app layout, Opportunities Control Tower, workspace, and Discovery UI
- Transactional outbox + durable job worker
- Local Docker Compose infrastructure
- ESLint flat config, Prettier, and root/prettier setup

## Known Remaining Work

- Architecture design experience and versioning
- Cost engineering
- Partner intelligence, matching, and orchestration
- RFP analysis and proposal generation
- Delivery handoff and outcome tracking
- Knowledge ingestion and hybrid retrieval
- Opportunity Intelligence Graph
- Comprehensive AI evaluation harness
- Enterprise ABAC/policy controls
- Full observability wiring
- Production deployment configuration
- Real unit/integration tests (current `vitest run` passes with no tests)
- Playwright golden-path smoke test
- CI workflow
- Remaining ADRs and domain documentation
