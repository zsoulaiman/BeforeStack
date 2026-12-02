# 06 — Technology Stack & Versioning

**Status: VERIFIED.** Versions below are the exact declarations in
`PiSales/package.json`, `claude_chatbot/pyproject.toml`, and `docker-compose.yml`.

> **Reproducibility warning:** `package-lock.json` is **gitignored**
> (`.github/workflows/ci.yml:27-29`), so the frontend uses `npm install`, not
> `npm ci`. The `^` ranges below mean **installed versions can drift** between
> CI, developer machines, and production. Treat the JS versions as *minimums*,
> not a lockfile. Committing the lockfile is a P1 action.

## 1. Summary

| Layer | Technology | Version |
| --- | --- | --- |
| Frontend framework | Next.js (App Router) | **15.1.6** (pinned) |
| UI library | React / React DOM | **19.0.0** (pinned) |
| Language (FE) | TypeScript | ^5.2.2 |
| Styling | Tailwind CSS | ^4.1.3 |
| Backend framework | FastAPI | >=0.122.0 |
| Language (BE) | Python | **>=3.11** (CI uses 3.11) |
| Database | PostgreSQL | **16-alpine** |
| Cache | Redis | **7-alpine** |
| Vector store | Qdrant | **v1.12.4** |
| Reverse proxy | nginx | alpine |
| LLM | Anthropic Claude | SDK >=0.75.0 |
| Node runtime | Node.js | >=18 declared; **20** in CI |

Package identities: `cloud-solutions-platform@2.0.0` (frontend),
`cloud-architecture-assistant@2.0.0` (backend).

## 2. Frontend — `PiSales/package.json`

### Core

| Package | Version | Purpose |
| --- | --- | --- |
| `next` | `15.1.6` | Framework (App Router, SSR, API routes) |
| `react` / `react-dom` | `19.0.0` | UI runtime |
| `typescript` | `^5.2.2` | Language |
| `tailwindcss` / `@tailwindcss/postcss` | `^4.1.3` | Styling (Tailwind v4) |
| `zustand` | `^5.0.9` | Client state |
| `framer-motion` | `^12.0.6` | Animation |
| `lucide-react` | `^0.544.0` | Icons |
| `clsx`, `tailwind-merge` | `^2.1.1`, `^3.4.0` | Class composition |
| `styled-jsx` | `^5.1.7` | Scoped CSS |
| `react-hot-toast` | `^2.4.1` | Notifications |
| `swiper` | `^9.3.2` | Carousels |
| `react-resizable-panels` | `^3.0.6` | Split panes |

### Diagramming & editor (core product surface)

| Package | Version | Purpose |
| --- | --- | --- |
| `@xyflow/react` | `^12.9.3` | ReactFlow canvas — architecture designer |
| `dagre` | `^0.8.5` | Auto-layout |
| `monaco-editor` + `@monaco-editor/react` | `^0.55.1`, `^4.7.0` | Terraform/code editor |
| `three` | `^0.180.0` | 3D visuals |
| `@popperjs/core` | `^2.11.8` | Popovers |

### Document generation & export

| Package | Version | Purpose |
| --- | --- | --- |
| `docxtemplater` + `pizzip` | `^3.67.6`, `^3.2.0` | Word proposal generation |
| `mammoth` | `^1.11.0` | .docx → HTML |
| `exceljs`, `xlsx` | `^4.4.0`, `^0.18.5` | Excel export (**two overlapping libs**) |
| `jspdf` | `^3.0.4` | PDF generation |
| `pdf-parse` | `^2.4.5` | PDF text extraction |
| `libreoffice-convert` | `^1.7.0` | Format conversion (**requires LibreOffice binary**) |
| `html-to-image`, `dom-to-image`, `html2canvas` | — | Canvas/DOM capture (**three overlapping libs**) |
| `papaparse` | `^5.5.3` | CSV |
| `react-markdown` + `remark-gfm` | `^10.1.0`, `^4.0.1` | Markdown rendering |

### Auth, data & infra clients

| Package | Version | Purpose |
| --- | --- | --- |
| `jose` | `^6.2.3` | JWT (modern) |
| `jsonwebtoken` | `^9.0.3` | JWT (**legacy — overlaps `jose`**) |
| `bcrypt` | `^6.0.0` | Password hashing |
| `googleapis` | `^168.0.0` | Google APIs / OAuth |
| `pg` | `^8.16.3` | PostgreSQL client |
| `redis` | `^4.6.12` | Redis client |
| `@upstash/redis`, `@upstash/ratelimit` | `^1.38.0`, `^2.0.8` | Rate limiting |
| `nodemailer` | `^7.0.10` | SMTP email |
| `axios` | `^1.13.2` | HTTP |
| `ws` | `^8.18.0` | WebSocket (cost calculator) |

### Optional dependencies

| Package | Version | Note |
| --- | --- | --- |
| `@google-cloud/storage` | `^7.7.0` | GCS — optional, so **builds succeed without it**; `USE_LOCAL_STORAGE=true` is the current default |
| `google-auth-library` | `^9.15.1` | Optional GCP auth |

### Dev tooling

`eslint ^9.24.0` + `eslint-config-next 15.1.6`, `prettier ^3.0.3` +
`prettier-plugin-tailwindcss ^0.6.11`, `postcss ^8.4.31`, `ts-node ^10.9.2`,
plus `@types/*`.

**Notably absent: no test framework.** No Jest, Vitest, Playwright, or Cypress.
Frontend test coverage is **0%**.

## 3. Backend — `claude_chatbot/pyproject.toml`

Python **>=3.11**. Build backend: `hatchling`.

### Runtime (slim default)

| Group | Packages |
| --- | --- |
| Web | `fastapi>=0.122.0`, `uvicorn[standard]>=0.38.0`, `pydantic>=2.12.0`, `pydantic-settings>=2.12.0`, `python-multipart>=0.0.20`, `slowapi>=0.1.9` |
| HTTP | `httpx>=0.28.0`, `requests>=2.32.0` |
| AI | `anthropic>=0.75.0` |
| Auth | `bcrypt>=5.0.0`, `pyjwt>=2.10.0`, `cryptography>=46.0.0`, `python-dotenv>=1.2.0` |
| Data | `psycopg2-binary>=2.9.9`, `redis>=5.0.0`, `neo4j>=5.28.0` |
| Files | `pypdf>=6.4.0`, `PyPDF2>=3.0.1`, `pymupdf>=1.24.0`, `docx2txt>=0.9`, `openpyxl>=3.1.2`, `pillow>=12.0.0` |
| Text split | `langchain-text-splitters>=1.0.0`, `langchain-core>=1.1.0` |
| Google Cloud | `google-cloud-storage>=2.18.0`, `google-cloud-billing>=1.14.0`, `google-cloud-asset>=3.20.0`, `google-api-python-client>=2.155.0`, `google-auth>=2.43.0` |
| Numerics | `numpy>=2.1.0`, `networkx>=3.4.0` |
| Misc | `pyyaml>=6.0.2` |

### Optional extras

| Extra | Packages | Effect |
| --- | --- | --- |
| `cognitive` | `xgboost>=2.1.0`, `dowhy>=0.11.0`, `pandas>=2.2,<2.3` | ML-backed Diana predictions; **off by default** → heuristic fallback |
| `dev` | `pre-commit>=4.0`, `ruff>=0.6`, `black>=24.0`, `pytest>=8.0`, `pytest-asyncio>=0.24`, `pytest-cov>=5.0`, `build>=1.2` | CI gates |
| *(multicloud)* | `requirements-multicloud.txt` → boto3 + Azure SDKs | Enables live `aws.*`/`azure.*` ops; **mocks otherwise** |

### Quality configuration (enforced in CI)

| Tool | Config |
| --- | --- |
| Ruff | `target-version=py311`, `line-length=88`, rules `E,F,I`, `E501` ignored (formatter owns it) |
| Black | `py311`, `line-length=88` |
| Pytest | `testpaths=["tests","agents/tests","evals/tests"]`, `asyncio_mode=auto` |

Backend dependency management uses **`uv`** (`astral-sh/setup-uv@v4`,
`uv sync --extra dev`) — consistent with the preferred toolchain.

## 4. AI model versions (business-critical)

Single source of truth, mirrored in `PiSales/lib/ai/models.ts` and
`claude_chatbot/config/models.py`:

| Tier | Env var | Default model | Use |
| --- | --- | --- | --- |
| Fast | `MODEL_TIER_FAST` | `claude-haiku-4-5-20251001` | Routing, classification |
| Work | `MODEL_TIER_WORK` | `claude-sonnet-4-6` | Default chat and work |
| Frontier | `MODEL_TIER_FRONTIER` | `claude-opus-4-5-20251101` | Hard reasoning, synthesis |

Other AI settings: `DIANA_AGENT_MAX_TOKENS=8192`, `DIANA_PROMPT_DEBUG=1`.

**Deprecation note carried in code:** `claude-sonnet-4-20250514` and
`claude-opus-4-20250514` **retire 2026-06-15** and must not be reintroduced as
defaults (`docker-compose.yml:48`, `PiSales/lib/ai/models.ts`).

**Governance strength:** models are resolved only via `modelFast()/modelWork()/
modelFrontier()` — no hard-coded `claude-*` literals elsewhere. This is a good
pattern worth preserving.

## 5. Version & dependency risks

| ID | Risk |
| --- | --- |
| **TS-1** | `package-lock.json` gitignored → **non-reproducible frontend builds**; `npm ci` unusable |
| **TS-2** | **477 known TypeScript errors**; `type-check` is `continue-on-error` in CI |
| **TS-3** | **Zero frontend tests** — no test framework installed at all |
| **TS-4** | `neo4j>=5.28.0` still declared although **Qdrant replaced Neo4j** — dead dependency (and stale description in `pyproject.toml:4`) |
| **TS-5** | Duplicate libraries increase bundle size and ambiguity: `jose` + `jsonwebtoken`; `exceljs` + `xlsx`; `html-to-image` + `dom-to-image` + `html2canvas`; `pypdf` + `PyPDF2` + `pymupdf` |
| **TS-6** | `libreoffice-convert` needs a **LibreOffice system binary** — an undeclared OS-level dependency that can fail silently in the container |
| **TS-7** | Node engine says `>=18` but CI builds on **20** — untested on 18 |
| **TS-8** | `@google-cloud/storage` is *optional*, so GCS code paths may be absent at runtime while env vars suggest GCS is in use |
| **TS-9** | React 19 + Next 15 + Tailwind 4 are all **recent majors**; third-party ecosystem compatibility should be re-validated on upgrades |
| **TS-10** | `--no-audit` in CI install → **no dependency vulnerability scanning** |

## 6. Recommended actions

| Priority | Action |
| --- | --- |
| **P1** | Commit `package-lock.json`; switch CI to `npm ci`; enable npm cache |
| **P1** | Add `npm audit` / Dependabot / SCA to CI |
| **P1** | Remove `neo4j` dependency; fix stale `pyproject.toml` description |
| **P2** | Introduce Vitest + Playwright; start with auth and tenancy tests |
| **P2** | Burn down the 477 type errors, then make `type-check` blocking |
| **P2** | Consolidate duplicate libraries (pick one JWT, one Excel, one DOM-capture, one PDF) |
| **P3** | Pin exact versions (drop `^`) for critical runtime packages |
