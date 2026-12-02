# 04 — Localization & Compliance Readiness

> **This item was marked "added — yes".** Code inspection does not support that.
> Both localization and regulatory compliance are **largely GAPs**. Detail below,
> with the exact evidence, so the status can be corrected before it reaches a
> client or investor.

---

# PART A — Localization / Multi-Region Readiness

## A.1 Overall verdict

| Requirement | Status | Evidence |
| --- | --- | --- |
| Multi-language (i18n) | **NOT IMPLEMENTED** | No `next-intl`, `react-i18next`, `i18next`, `useTranslation`, `NextIntlProvider`, or `defaultLocale` anywhere in `PiSales/`. No locale/translation files exist. |
| Multi-currency | **STORAGE ONLY** | `currency` columns exist but there is no FX rate source, no conversion logic, no currency selector. |
| Time zones | **STORAGE ONLY (good foundation)** | All timestamps are `TIMESTAMP WITH TIME ZONE`; no per-user timezone preference or rendering strategy. |
| Multi-region deployment | **NOT IMPLEMENTED** | Single-host Docker Compose; no regional routing. See [02](./02-infrastructure.md). |
| Data residency controls | **NOT IMPLEMENTED** | No region field on tenant/org; single Postgres + single Qdrant collection. |
| RTL layout support | **NOT IMPLEMENTED** | No `dir="rtl"` handling or logical CSS properties for Arabic/Hebrew. |

## A.2 Language / i18n — GAP

**All UI copy is hard-coded English in JSX.** There is no translation layer,
message catalogue, or locale negotiation.

Additionally, locale is **hard-coded to `en-US`** in ~51 places across
`PiSales/app` and `PiSales/components` (`toLocaleString('en-US')` /
`toLocaleDateString('en-US')`), with 41 files performing locale-sensitive
formatting. Even if an i18n framework were added, these call sites would still
render US formats.

**Impact:** Deploying to a non-English market requires touching every component.
Cost: full UI string extraction + ~51 formatting call-site fixes.

### Recommended path

1. Adopt `next-intl` (native App Router support).
2. Extract strings to `messages/{locale}.json`.
3. Replace hard-coded `'en-US'` with the active locale from context.
4. Add `[locale]` segment routing + `Accept-Language` negotiation.
5. Add `dir` attribute handling for RTL markets.

## A.3 Currency — partial

Currency columns that exist:

| Table | Column | Default |
| --- | --- | --- |
| `deals` | `currency VARCHAR(3)` | `'USD'` |
| `prompt_credit_payments` | `currency VARCHAR(10)` | `'USD'` |
| `prompt_credit_accounts` | `last_payment_currency VARCHAR(10)` | — |
| `07-user-credits.sql` | `currency VARCHAR(3)` | `'USD'` |

**What is missing:** no FX rate provider, no conversion at read time, no
per-tenant default currency, no rounding/formatting rules, and **inconsistent
column widths** (`VARCHAR(3)` vs `VARCHAR(10)`).

Money columns themselves are correctly `NUMERIC(15,2)` — no float precision bug.

Cloud cost estimation and Cloud Armor pricing tables are **USD-only**.

## A.4 Time zones — good storage, no presentation strategy

**Strength:** every timestamp column uses `TIMESTAMP WITH TIME ZONE` and defaults
to `NOW()`, so instants are unambiguous. The `updated_at` trigger is applied
globally.

**Gaps:**

- No `timezone` preference on `users` or `tenants`.
- Date-only columns (`start_date`, `target_end_date`, `due_date`,
  `metric_date`) are `DATE` — inherently ambiguous across time zones (e.g. a
  deal "due today" differs by region).
- `project_metrics` aggregates per `metric_date` with **no defined timezone**, so
  daily rollups are server-timezone dependent.

## A.5 Multi-region / data residency — GAP

No mechanism exists to satisfy "EU customer data stays in the EU":

- Single Postgres instance, single Qdrant collection (`chunk_embedding`).
- Uploads on one shared Docker volume (`pisales_uploads`).
- No region attribute on `tenants` or `organizations`.
- `GCS_BUCKET_NAME=custom_platform` — one bucket, no regional variants.
- Anthropic Claude and Jina embeddings are **external API calls**; data leaves the
  host and its processing region is governed by those vendors' terms.

---

# PART B — Regulatory Compliance Readiness

## B.1 The critical distinction

The platform contains substantial compliance functionality — but it is a
**product feature that assesses the customer's cloud architecture**, *not*
evidence that the platform itself is compliant.

| | Compliance **as a feature** | Platform's **own** compliance |
| --- | --- | --- |
| Status | **IMPLEMENTED** | **NOT ESTABLISHED** |
| Evidence | `PiSales/app/api/compliance/{rules,check}`, `compliance_checks` table, `architectures.compliance_status` | No DSR endpoints, no consent, no retention, no DPA tooling |

Frameworks referenced by the assessment feature (verified string literals in
`PiSales/app/api/compliance/` and `PiSales/lib`):

```
GDPR · HIPAA · PCI-DSS · SOC2 · ISO 27001 · NIST · FedRAMP
```

`compliance_checks` stores `framework`, `check_name`, `status`, `details`,
`remediation`, `checked_at`, `checked_by` — a solid audit structure **for
customer architecture reviews**.

> **Do not present these framework names as platform certifications.** No audit,
> attestation, or certification artefact exists in this repository.

## B.2 GDPR readiness — the platform's own obligations

| GDPR requirement | Status | Notes |
| --- | --- | --- |
| Lawful basis / consent capture | **GAP** | No consent model or cookie-consent UI. |
| Right of access (Art. 15) | **GAP** | No data-export-per-subject endpoint. |
| Right to erasure (Art. 17) | **PARTIAL / RISKY** | `ON DELETE CASCADE` would remove data, but there is **no erasure endpoint**, and cascade also destroys `activity_log` audit rows — erasure and auditability conflict. |
| Right to rectification (Art. 16) | **PARTIAL** | Profile edit exists; duplicated `email`/`user_email` columns risk partial updates (see DM-1 in [03](./03-data-model-and-multi-tenancy.md)). |
| Data portability (Art. 20) | **GAP** | Export features are for deliverables (docx/xlsx/pdf), not subject data. |
| Records of processing (Art. 30) | **GAP** | No processing register. |
| Breach notification (Art. 33) | **GAP** | No incident detection/alerting pipeline. |
| Data-processing agreements | **NEEDS INPUT** | Sub-processors identified in [09](./09-third-party-integrations.md); DPAs are a commercial artefact. |
| Storage limitation (Art. 5) | **GAP — active risk** | `activity_log` stores `ip_address` + `user_agent` **indefinitely**; no retention or purge job. |
| Data minimisation | **RISK** | Uploaded RFPs/PDFs may contain client personal data; ingested into Qdrant with no PII scrubbing or deletion path. |
| Encryption in transit | **RISK** | `COOKIE_SECURE=false` in `docker-compose.yml:44`; Qdrant exposed unauthenticated (INF-4). |
| Encryption at rest | **GAP** | No disk/volume encryption configured; Postgres/Qdrant volumes are plain Docker volumes. |

### Personal data inventory (for a future ROPA)

| Location | Personal data |
| --- | --- |
| `users` | email, name, phone, company, job title, department, bio, profile picture, password hash |
| `activity_log` | **IP address, user agent**, user id, before/after values |
| `share_links` | client email, client name |
| `organizations` | billing email |
| `deals` | assigned_to, sales_rep, technical_lead (names/emails) |
| `conversations` / `chat_messages` | free-text prompts — may contain client confidential data |
| `RAG/data/` + Qdrant | ingested customer documents; **no deletion path from the vector store** |
| `file_uploads` | original filenames, storage paths, checksums |

## B.3 HIPAA readiness — NOT READY

If any customer processes PHI through this platform, the following are blocking:

- No BAA with Anthropic/Jina documented (**NEEDS INPUT**).
- No encryption at rest.
- No enforced audit-log immutability (audit rows cascade-delete).
- No session timeout / automatic logoff configuration found.
- Unauthenticated identity fallback (RISK-01) is disqualifying on its own.
- `share_links` allows tokenised access with **optional** password.

**Recommendation:** explicitly state HIPAA is out of scope until remediated.

## B.4 Security posture affecting all compliance claims

| Finding | Reference |
| --- | --- |
| 53/131 routes accept unauthenticated `?user_email=` identity | RISK-01, [03](./03-data-model-and-multi-tenancy.md) |
| 19 routes trust a client-supplied `tenant_id` | RISK-01b |
| No Row-Level Security | RISK-03 |
| Qdrant exposed on host without auth | INF-4, [02](./02-infrastructure.md) |
| `COOKIE_SECURE=false` | INF-8 |
| No dependency/security scanning in CI (`--no-audit`) | [02](./02-infrastructure.md) |
| Type-check non-blocking (477 known type errors) | INF-5 |

Positive controls that do exist: bcrypt password hashing, JWT with fail-fast
`JWT_SECRET`, rate limiting (`@upstash/ratelimit` + `slowapi`), `failed_login_attempts`
/ `locked_until` lockout columns, gitignored secrets, non-root container user, and
a structured `activity_log`.

## B.5 Prioritised compliance roadmap

| Priority | Action |
| --- | --- |
| **P0** | Fix RISK-01 / RISK-01b (authenticated identity + server-derived tenant) |
| **P0** | Secure Qdrant; set `COOKIE_SECURE=true`; confirm TLS |
| **P0** | Stop claiming GDPR/HIPAA/localization readiness externally until remediated |
| **P1** | Add retention + purge for `activity_log` (IP/user-agent) |
| **P1** | Build DSR endpoints: export + erasure, with audit-preserving anonymisation |
| **P1** | Add deletion path from Qdrant + `RAG/data` for withdrawn documents |
| **P1** | Enable encryption at rest for Postgres/Qdrant volumes |
| **P2** | Add consent management + cookie banner |
| **P2** | Add `region` to tenants and a residency-aware storage strategy |
| **P2** | Produce ROPA and sub-processor list; execute DPAs |
| **P3** | Adopt `next-intl`; extract strings; replace 51 hard-coded `en-US` call sites |
| **P3** | Add FX provider + per-tenant currency |
