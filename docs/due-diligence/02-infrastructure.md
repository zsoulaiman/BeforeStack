# 02 — Infrastructure Details

**Status: VERIFIED** against `docker-compose.yml`, `nginx/nginx.conf`,
`.github/workflows/ci.yml` and the running Docker daemon.

## 1. Hosting model

**Current reality: single-host Docker Compose.** There is no Kubernetes, no
Terraform for the platform's own infrastructure, and no cloud-managed services in
the runtime path.

| Property | Value |
| --- | --- |
| Orchestrator | Docker Compose (project `pisales`) |
| Host | Single machine (currently the developer Mac; `psales.me` in production intent) |
| Public ingress | nginx only, ports **8088** (HTTP) / **8444** (HTTPS) |
| Internal network | Single bridge network `app-network` |
| Restart policy | `unless-stopped` on all services |
| Persistence | 7 named Docker volumes |

**GAP:** No Infrastructure-as-Code for the platform's own hosting. (The product
*generates* Terraform for customers, but the platform itself is not IaC-managed.)

**RISK INF-1:** No horizontal scaling, no load balancer, no failover. A host
failure is a total outage.

### Named volumes

```
pisales_uploads     → /app/uploads         (user file uploads)
backend_states      → /app/architecture_states
backend_static      → /app/static
backend_versions    → /app/architecture_versions
postgres_data       → /var/lib/postgresql/data
redis_data          → /data
qdrant_data         → /qdrant/storage
```

**RISK INF-2:** No automated backup of `postgres_data` or `qdrant_data` is
defined anywhere in the repo. RAG source files have a `RAG/backups` path, but
databases do not.

## 2. Containerization

| Service | Build context | Base / image |
| --- | --- | --- |
| `pisales` | `./PiSales/Dockerfile` | Multi-stage Node → `next build` → standalone runtime |
| `backend` | `./claude_chatbot/Dockerfile` | Python 3.11 slim |
| `nginx` | — | `nginx:alpine` |
| `postgres` | — | `postgres:16-alpine` |
| `redis` | — | `redis:7-alpine` |
| `qdrant` | — | `qdrant/qdrant:v1.12.4` |

### Frontend image (multi-stage, verified from build logs)

```
deps    → apk add libc6-compat; npm ci (cached via --mount=type=cache)
builder → COPY . . ; npm run build  (cache mount on /app/.next/cache)
runner  → non-root user nextjs:nodejs (uid/gid 1001)
          COPY .next/standalone + .next/static + public + next.config.js
```

Good practices confirmed: **non-root runtime user**, standalone output (small
image), BuildKit cache mounts. Observed cold build ≈ 8–9 min, warm ≈ 1–2 min.

### Optional build flags (backend)

| Arg | Default | Effect |
| --- | --- | --- |
| `BUILD_EXTRAS=cognitive` | empty | Installs XGBoost + DoWhy; enables ML-backed Diana predictions (else heuristics) |
| `INSTALL_MULTICLOUD=1` | empty | Installs boto3 + Azure SDKs for live `aws.*`/`azure.*` ops (else mocks) |

Source: `@/Users/user/Documents/presales platform/Presales-Platform/docker-compose.yml:77-86`

**RISK INF-3:** The backend bind-mounts source files over the image:

```yaml
- ./claude_chatbot/main.py:/app/main.py
- ./claude_chatbot/architecture_enhancements.py:/app/architecture_enhancements.py
```

The running container is therefore **not reproducible from its image alone** —
host file state changes behaviour. Unsuitable for production promotion.

## 3. Network topology

All services sit on one private bridge network. **Only nginx publishes ports**
— except Qdrant, which is also exposed.

```
   Internet
      │
      ▼
 ┌─────────────────── host ports ────────────────────┐
 │  8088→80, 8444→443  nginx                         │
 │  6333, 6334         qdrant   ◄── RISK INF-4       │
 └───────────────────────────────────────────────────┘
                         │
        ── app-network (bridge, internal DNS) ──
                         │
   pisales:3000   backend:8000   postgres:5432   redis:6379   qdrant:6333
```

**RISK INF-4:** Qdrant publishes **6333/6334 to the host with authentication
deliberately disabled** (`docker-compose.yml:208-211` — keyless because an empty
`QDRANT__SERVICE__API_KEY` causes 401). Anyone who can reach the host on 6333 has
full read/write to the vector store. Must be bound to localhost or given a real
API key before any shared/production host.

### nginx routing map

Verified from `nginx/nginx.conf`:

| Path | Upstream | Notes |
| --- | --- | --- |
| `/` | `pisales_app` | Default — all UI + Next API |
| `/_next/static/`, `/(logo-cloud\|icons\|images\|favicon.ico)` | `pisales_app` | Cached 7 days / 200 MB cap, `X-Cache-Status` header |
| `/api/diana/credits` | `pisales_app` | **Deliberately overrides** the broader Diana rule so credit checks stay server-side |
| `/api/diana/` | `pisales_backend` | Diana agent |
| `/api/agent-ui/` | `pisales_backend` | Agent UI stream |
| `/api/graphrag/` | `pisales_backend` | RAG ingest/query |
| `/api/worldmodel/`, `/api/design-center/`, `/api/architecture/`, `/simulation/` | `pisales_backend` | Backend features |

Other settings: `worker_processes auto`, `worker_connections 1024`,
`client_max_body_size 60m` (upload ceiling), gzip level 6 for text/SVG.

**Note:** `server_name _;` and `listen 80` only — TLS is mapped on 8444 but the
config shown listens on 80. Confirm where TLS actually terminates in production
(likely an upstream proxy/tunnel). **NEEDS INPUT.**

## 4. CI/CD pipeline

Single workflow: `.github/workflows/ci.yml`. Triggers on push to `main`/`master`
and all PRs, with `cancel-in-progress` concurrency.

### Job: `frontend` (PiSales)

| Step | Command | Gate |
| --- | --- | --- |
| Setup | Node **20** | — |
| Install | `npm install --no-audit --no-fund` | required |
| Type check | `npm run type-check` | **non-blocking** (`continue-on-error`) |
| Lint | `npm run lint` | **non-blocking** |
| Build | `npm run build` | **required** |

**RISK INF-5:** Type-check and lint are advisory only. The workflow comment states
this covers *"the 477 type errors / lint problems"* pending Milestone 5. Type
safety is therefore **not enforced** on `main`.

**RISK INF-6:** `package-lock.json` is **gitignored**, so `npm ci` cannot be used
and builds are **not reproducible** — dependency resolution can drift between CI
and production. Documented in the workflow comment at lines 27-29.

### Job: `backend` (claude_chatbot)

| Step | Command | Gate |
| --- | --- | --- |
| Setup | `astral-sh/setup-uv@v4`, Python **3.11** | — |
| Install | `uv sync --extra dev` | required |
| Lint | `uv run ruff check .` | **required** |
| Format | `uv run black --check .` | **required** |
| Test | `uv run pytest -q` | **required** |

The backend pipeline is **materially stronger** than the frontend's: all gates are
blocking and green as of Milestone 1.

### What CI does *not* do

- **GAP:** No container image build/publish to a registry.
- **GAP:** No deployment stage — production deploy is a **manual local command**
  (`docker compose build && up -d && docker restart <nginx>`).
- **GAP:** No frontend tests of any kind (no Jest/Vitest/Playwright).
- **GAP:** No security scanning (SAST/DAST/dependency audit — `--no-audit` is
  explicitly set).
- **GAP:** No DB migration step; schema is applied only via
  `docker-entrypoint-initdb.d` on **first** Postgres start.

**RISK INF-7 (significant):** `postgres-init/*.sql` runs **only when the data
volume is empty**. There is no migration runner, so schema changes to an existing
environment must be applied by hand. `PiSales/migrations/*.sql` (3 files) are not
wired into any automation. `npm run db:migrate` merely re-runs
`scripts/init-databases.ts`.

## 5. Environments

| Env | Signal | Behaviour |
| --- | --- | --- |
| local | `ENV=local` (default) | Enables service-account-key file fallback |
| production | `ENV` overridden | Expects Workload Identity instead of key files |

Other flags: `IAP_ENABLED=false`, `COOKIE_SECURE=false`, `USE_LOCAL_STORAGE=true`.

**RISK INF-8:** `COOKIE_SECURE=false` in the committed compose file means session
cookies may be sent over plaintext HTTP. Must be `true` behind TLS in production.

## 6. Health & readiness

| Service | Check | Interval / start period |
| --- | --- | --- |
| `pisales` | Node HTTP GET `localhost:3000` == 200 | 30s / 120s grace, 5 retries |
| `backend` | Python `urllib` GET `localhost:8000/health` == 200 | 30s / 40s grace, 3 retries |
| `postgres` | `pg_isready -U postgres` | 10s, 5 retries |
| `redis` | `redis-cli ping` | 10s, 5 retries |
| `qdrant` | **none** | — |

Dependency ordering uses `condition: service_healthy` for postgres/redis, and
`service_started` for qdrant.

## 7. Prioritised infrastructure remediation

| Priority | Action |
| --- | --- |
| **P0** | Close Qdrant to the host / enable API key (INF-4) |
| **P0** | Set `COOKIE_SECURE=true` and confirm TLS termination (INF-8) |
| **P0** | Add automated Postgres + Qdrant backups (INF-2) |
| **P1** | Commit `package-lock.json`, switch CI to `npm ci` (INF-6) |
| **P1** | Introduce a real migration tool for schema evolution (INF-7) |
| **P1** | Remove source bind-mounts from the backend service (INF-3) |
| **P2** | Make type-check/lint blocking; add frontend tests (INF-5) |
| **P2** | Build/push images in CI and add a deploy stage |
| **P2** | Add APM/metrics; introduce IaC for the platform's own hosting |
