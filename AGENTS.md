# Presales-Platform — agent notes

## Layout
- `PiSales/` — Next.js frontend.
- `claude_chatbot/` — FastAPI backend (Diana). Python 3.11, `uv`.
- `pricing_agent/` — separate service: prices GCP workloads on the official Google
  Cloud Pricing Calculator (Playwright + Claude), verified against the calculator's
  own CSV export. Diana calls it through the `estimate_pricing` tool.

## Backend (claude_chatbot)
- Sync the venv to the *pinned* requirements (same set the Docker image uses):
  `uv pip install --python .venv/bin/python -r requirements.txt -r requirements-dev.txt`
- Tests: `.venv/bin/python -m pytest -o addopts="" -q -p no:cacheprovider`
  (pyproject already adds `-q`; `-o addopts=""` keeps the summary line).
- Known pre-existing failures (not regressions): `tests/test_proposal_fill.py`
  comments-mode tests (2) and `tests/test_route_inventory.py` (2).
- Lint: `.venv/bin/ruff check <files>`. `agent.py` has a pre-existing I001.
- `agent._execute_tool` is synchronous; always call it via `asyncio.to_thread`
  from async code (tool registry, native loop, `process_message` all do).

## Pricing agent (pricing_agent)
- Setup: `uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -e ".[dev]"`
  then `.venv/bin/python -m playwright install chromium`.
- Secrets go in `pricing_agent/.env` (gitignored; see `.env.example`).
- Offline tests: `.venv/bin/pytest` · lint: `.venv/bin/ruff check src tests` ·
  format: `.venv/bin/black src tests`.
- Live run: `.venv/bin/pricing-agent estimate --bom examples/n4_windows_dammam.json`
  (golden case: must report USD 1,435.98 with SKUs 991C-5F7B-A037, 1A14-0BD9-E620,
  92D2-8A8F-DF54, C93A-0335-C70F).
- Service: `uvicorn pricing_agent.service:app --port 8100`; `PRICING_REDIS_URL=memory://`
  for local runs without Redis. Requires `PRICING_AGENT_TOKEN`.
- `playwright` is pinned exactly; the Dockerfile base image tag must match it.
- Calculator facts learned live: the CSV export lags the screen after the last
  change (re-export until totals agree); Material radios have hidden native
  inputs; renaming a group to the item id makes CSV rows attributable; a Series
  change re-renders the form client-side with no RPC (settle also waits for the
  page snapshot to stop changing); the export button stays disabled while big
  estimates compute; deleting a group leaves the CSV permanently stale (never
  delete — exclude failed groups' rows instead); option names may carry badges
  ("Low CO2 Belgium (europe-west1)") the combobox does not display.
- Validation against costing workbooks (needs `openpyxl`, in the `dev`/`validation` extras):
  `.venv/bin/pricing-agent validate-sheets --dir <Costing folder> --reproduce --out data/validation/report.json`
  (add `--resume` to continue an interrupted run), then
  `.venv/bin/pricing-agent validation-summary --report data/validation/report.json --dir <Costing folder>`.
  Reports contain customer pricing: keep them under `data/` (gitignored).
  The costing workbooks live in
  `~/Documents/Cloud Solutions Platform/cloud-solutions-platform/claude_chatbot/RAG/Costing/`.
- `pricing-agent reprice --url <calculator ?dl= link>` reprices an existing estimate today.
- Benchmark results: merge shards/retries and attach evidence with
  `.venv/bin/pricing-agent benchmark-summary --report data/validation/bench_s*.json
  --links data/validation/report.json --csv data/validation/benchmark.csv`
  (`--links` = a `validate-sheets` report: mismatches equal to the sheet's own
  link repriced today are stale sheets). Run several browsers with `--shard i/n`.
- Shard files: each workbook belongs to shard `(sorted index % n) + 1`; results
  carry `benchmarked_at` and the summary keeps the newest per workbook (stale
  seeded copies once beat retried results on ties).
- Units: GB/TB and GiB/TiB are separate calculator options. A value copied
  next to its own calculator label ("Amount of data: 500 GB") keeps GB;
  hand-written specs ("Storage: 100 GB SSD") mean GiB. GiB-only fields
  (boot disk): 1 TB = 1000 GiB, 1 TiB = 1024 GiB.
- More live facts: Filestore "Custom performance" defaults ON with an empty
  required IOPS (nothing priced); "Add Backup" adds its own Region box; Cloud
  SQL/CE show a derived fractional instance count below 730 h; a custom Cloud
  SQL shape equal to a predefined tier is shown as that tier; the in-use IP
  price has one free address per group; a region check fails only its item.
- Rule-operator invariants (keep them): never fall back to a default the spec
  did not ask for (unknown OS, missing SQL Server edition, cluster fee without
  nodes, backup-only Cloud SQL -> fail with a reason); an item with no export
  rows fails (never "$0"); a partial label match is accepted only when one
  label's words contain the other's.
- Per-service benchmark (every sheet line, spec only -> live calculator -> compare):
  `.venv/bin/pricing-agent benchmark-sheets --dir <Costing folder> --out data/validation/benchmark.json --resume`
  then `--retry-unmatched` to re-price only lines that did not match. Without
  `ANTHROPIC_API_KEY` it uses the deterministic rule operator (`rules.py` +
  `adapters.py`); with a key, the AI operator.
- More calculator facts (live): form labels repeat ("Unit" after every amount,
  two "Region" / "Amount of data" boxes) - address them by occurrence; changing
  "Service type" resets the group name (the session restores it); the cookie
  bar can appear late and intercept clicks (locator handler dismisses it);
  Escape does not always close a listbox; Data Transfer's unused section holds
  1 TiB, IP Address defaults to 20 unused + 50 in-use IPs, GKE to 1 zonal
  cluster + 5 nodes, Global LB to 100 GiB in/out - all must be set explicitly;
  Compute Engine has no additional-disk field (price it as a Persistent Disk
  group); the GKE cluster fee is not priced without node usage; Intra-Region
  hides the second location pair.
- Backend enables `estimate_pricing` only when both `PRICING_AGENT_URL` and
  `PRICING_AGENT_TOKEN` are set.

## Production (VM `psales-poc-vm`, `/opt/github/cloud-solutions-platform`)
- Not a git checkout; compose uses `docker-compose` v1. Host nginx proxies to
  `127.0.0.1:3000` / `127.0.0.1:8000`, so both must stay published on loopback.
- `main.py` and `RAG/*` are bind-mounted; recreating the backend restarts the long
  RAG ingestion — check its state first.
- Never start the `nginx` compose service there (collides with host nginx).
