// Production-repo artifacts (review Bundle A).
//
// Turns a designed module into a real repo: a CI/CD pipeline, pre-commit hooks,
// a C4 (Mermaid) architecture doc, a seeded ADR, a deterministic
// Well-Architected review, and a provider-native secrets scaffold.
//
// These are NON-HCL companions to the generated `.tf` set. They are returned as
// their own `TerraformFile`s (language yaml/markdown/hcl) and never folded into
// any HCL validation/concat path.

import type {
  RequiredGenerateOptions,
  ResolvedService,
  TerraformFile,
  TfArchEdge,
} from './types';
import type { CloudProvider } from './cloud-resources';

// ---------------------------------------------------------------------------
// Well-Architected review (deterministic lint over the World Model)
// ---------------------------------------------------------------------------

export interface WafCheck {
  pillar: string;
  name: string;
  status: 'pass' | 'warn';
  detail: string;
}

const OBJECT_STORAGE = new Set(['cloud_storage', 's3', 'blob_storage']);
const SECRET_STORES = new Set(['secret_manager', 'secrets_manager', 'azure_key_vault']);
const KMS_KEYS = new Set(['cloud_kms', 'kms', 'azure_key_vault']);
const NETWORKS = new Set(['vpc', 'vnet', 'azure_vnet']);

function has(services: ResolvedService[], keys: Set<string>): boolean {
  return services.some((s) => keys.has(s.key));
}

function hasCategory(services: ResolvedService[], cat: string): boolean {
  return services.some((s) => s.category === cat);
}

/** Deterministic Well-Architected checks across the five core pillars. */
export function wellArchitected(
  services: ResolvedService[],
  opts: RequiredGenerateOptions,
): WafCheck[] {
  const checks: WafCheck[] = [];
  const isProd = /prod/i.test(opts.environment);
  const hasData = hasCategory(services, 'data');
  const hasCompute = hasCategory(services, 'compute');

  // Operational Excellence — remote state
  checks.push(
    opts.stateBucket
      ? { pillar: 'Operational Excellence', name: 'Remote state backend', status: 'pass', detail: `State stored remotely in "${opts.stateBucket}".` }
      : { pillar: 'Operational Excellence', name: 'Remote state backend', status: 'warn', detail: 'No remote state backend configured — local state risks drift and unsafe concurrent applies. Set a state bucket/account.' },
  );

  // Operational Excellence — observability
  checks.push(
    hasCategory(services, 'monitoring')
      ? { pillar: 'Operational Excellence', name: 'Observability', status: 'pass', detail: 'Monitoring/logging present in the design.' }
      : { pillar: 'Operational Excellence', name: 'Observability', status: 'warn', detail: 'No observability service in the design — add monitoring, logging and alerting.' },
  );

  // Security — secret management
  checks.push(
    has(services, SECRET_STORES)
      ? { pillar: 'Security', name: 'Secret management', status: 'pass', detail: 'A managed secret store is part of the design.' }
      : { pillar: 'Security', name: 'Secret management', status: 'warn', detail: 'No secret manager in the design — use one and reference secrets via data sources (never hardcode). See secrets.tf.' },
  );

  // Security — encryption at rest (CMEK)
  if (hasData) {
    checks.push(
      has(services, KMS_KEYS)
        ? { pillar: 'Security', name: 'Encryption (CMEK)', status: 'pass', detail: 'A key-management service is present for customer-managed encryption.' }
        : { pillar: 'Security', name: 'Encryption (CMEK)', status: 'warn', detail: 'Data services without a KMS key — consider customer-managed keys (CMEK) for sensitive data.' },
    );
  }

  // Security — object storage exposure
  if (has(services, OBJECT_STORAGE)) {
    checks.push({ pillar: 'Security', name: 'Object storage exposure', status: 'warn', detail: 'Object storage present — enforce uniform/private access and block public ACLs (verify in the resource config).' });
  }

  // Security — network isolation
  if (hasCompute) {
    checks.push(
      has(services, NETWORKS)
        ? { pillar: 'Security', name: 'Network isolation', status: 'pass', detail: 'Workloads sit inside a private network (VPC/VNet).' }
        : { pillar: 'Security', name: 'Network isolation', status: 'warn', detail: 'Compute without an explicit private network — place workloads in a VPC/VNet with least-privilege firewall rules.' },
    );
  }

  // Reliability — high availability (advisory in prod)
  if (isProd && (hasData || hasCompute)) {
    checks.push({ pillar: 'Reliability', name: 'High availability', status: 'warn', detail: 'Production environment — ensure multi-AZ/region redundancy, backups and deletion protection on stateful resources.' });
  } else {
    checks.push({ pillar: 'Reliability', name: 'High availability', status: 'pass', detail: 'Non-production environment — single-AZ is acceptable; revisit before promoting to prod.' });
  }

  // Cost Optimization — tagging/labels (the generator always applies common labels/tags)
  checks.push({ pillar: 'Cost Optimization', name: 'Cost allocation tags', status: 'pass', detail: 'Common environment/owner labels are applied to every resource for cost allocation.' });

  return checks;
}

function renderWellArchitectedMd(checks: WafCheck[], opts: RequiredGenerateOptions): string {
  const warns = checks.filter((c) => c.status === 'warn');
  const byPillar = new Map<string, WafCheck[]>();
  for (const c of checks) {
    if (!byPillar.has(c.pillar)) byPillar.set(c.pillar, []);
    byPillar.get(c.pillar)!.push(c);
  }
  const sections = [...byPillar.entries()]
    .map(([pillar, items]) => {
      const rows = items
        .map((c) => `| ${c.status === 'pass' ? '✅ Pass' : '⚠️ Review'} | **${c.name}** | ${c.detail} |`)
        .join('\n');
      return `### ${pillar}\n\n| Status | Check | Notes |\n|---|---|---|\n${rows}`;
    })
    .join('\n\n');

  return `# Well-Architected Review

_Deterministic review of the designed architecture (environment: \`${opts.environment}\`). This is a fast first-pass lint, not a substitute for a full Well-Architected Framework review._

**Summary:** ${checks.length - warns.length}/${checks.length} checks pass · ${warns.length} to review.

${sections}

---

> Generated from the architecture design. For a deeper, provider-specific review (AWS WAF / Azure WAF / Google Cloud Architecture Framework), use **Generate with Diana**.
`;
}

// ---------------------------------------------------------------------------
// C4 architecture document (Mermaid)
// ---------------------------------------------------------------------------

function mId(s: string): string {
  return s.replace(/[^a-zA-Z0-9_]/g, '_') || 'n';
}

function mLabel(s: string): string {
  return s.replace(/["[\]{}|<>]/g, ' ').replace(/\s+/g, ' ').trim() || 'service';
}

function renderArchitectureMd(
  services: ResolvedService[],
  edges: TfArchEdge[],
  opts: RequiredGenerateOptions,
): string {
  const idByNode = new Map<string, string>();
  for (const s of services) idByNode.set(s.node.id, mId(s.tfName));

  // Group services into Mermaid subgraphs by cluster (fallback to category).
  const byCluster = new Map<string, ResolvedService[]>();
  for (const s of services) {
    const cluster = (s.node.data.cluster || '').trim() || s.category;
    if (!byCluster.has(cluster)) byCluster.set(cluster, []);
    byCluster.get(cluster)!.push(s);
  }

  const subgraphs = [...byCluster.entries()]
    .map(([cluster, items], i) => {
      const body = items
        .map((s) => `    ${mId(s.tfName)}["${mLabel(s.label)}<br/><small>${mLabel(s.key)}</small>"]`)
        .join('\n');
      return `  subgraph cl_${i}["${mLabel(cluster)}"]\n${body}\n  end`;
    })
    .join('\n');

  // Entry points = services with no incoming edge (best-effort).
  const hasIncoming = new Set<string>();
  for (const e of edges) if (idByNode.has(e.target)) hasIncoming.add(e.target);
  const entries = services.filter((s) => !hasIncoming.has(s.node.id));
  const actorLinks = (entries.length ? entries : services.slice(0, 1))
    .map((s) => `  users --> ${mId(s.tfName)}`)
    .join('\n');

  const edgeLines = edges
    .filter((e) => idByNode.has(e.source) && idByNode.has(e.target))
    .map((e) => {
      const label = e.label ? `|${mLabel(e.label)}|` : '';
      return `  ${idByNode.get(e.source)} -->${label} ${idByNode.get(e.target)}`;
    })
    .join('\n');

  const providers = [...new Set(services.map((s) => s.provider))].join(', ') || 'gcp';

  return `# Architecture

C4-style view of the designed system (providers: **${providers}**, environment: \`${opts.environment}\`). The architecture canvas is the source of truth; this diagram and the Terraform are generated from it.

## Container view

\`\`\`mermaid
flowchart LR
  classDef actor fill:#1e293b,stroke:#64748b,color:#e2e8f0,stroke-width:1px;
  users(["👤 Users / Clients"]):::actor

${subgraphs || '  empty["(no services yet)"]'}

${actorLinks}
${edgeLines}
\`\`\`

## Notes

- **Context:** external users/clients interact with the entry-point services above.
- **Containers:** each box is a deployable service grouped by its logical cluster.
- **Deployment:** the Terraform in this repo provisions these containers on ${providers}.

> Regenerate this diagram whenever the design changes.
`;
}

// ---------------------------------------------------------------------------
// Architecture Decision Record (seeded)
// ---------------------------------------------------------------------------

function renderAdr(providers: Set<CloudProvider>, opts: RequiredGenerateOptions): string {
  const today = new Date().toISOString().slice(0, 10);
  const provList = [...providers].join(', ') || 'gcp';
  const backend = providers.has('aws')
    ? 'S3 + native lockfile'
    : providers.has('azure')
      ? 'Azure Blob Storage + blob lease'
      : 'Google Cloud Storage (GCS)';
  const secretStore = providers.has('aws')
    ? 'AWS Secrets Manager'
    : providers.has('azure')
      ? 'Azure Key Vault'
      : 'Google Secret Manager';

  return `# 1. Record architecture decisions

- **Status:** Accepted
- **Date:** ${today}

## Context

This module was generated from the architecture canvas for cloud provider(s) **${provList}** (environment \`${opts.environment}\`). We record the foundational decisions so future changes have context.

## Decisions

| # | Decision | Choice |
|---|---|---|
| 1 | Target cloud(s) | ${provList} |
| 2 | IaC engine | Terraform (OpenTofu-compatible) |
| 3 | Remote state backend | ${backend} |
| 4 | Secret management | ${secretStore} via \`data\` sources (no hardcoded secrets) — see \`secrets.tf\` |
| 5 | Security scanning | TFLint + Trivy + Checkov in CI; OPA optional |
| 6 | Cost visibility | Infracost in CI on pull requests |
| 7 | Environment separation | \`environment\` variable + per-env tfvars/backends |

## Consequences

- Decisions are enforced by the CI pipeline (\`.github/workflows/terraform.yml\`) and the pre-commit hooks.
- Changing any decision should be captured in a new ADR (\`docs/adr/000N-*.md\`).
`;
}

// ---------------------------------------------------------------------------
// CI/CD pipeline (GitHub Actions) + pre-commit
// ---------------------------------------------------------------------------

function providerAuthSteps(providers: Set<CloudProvider>): string {
  const steps: string[] = [];
  if (providers.has('gcp')) {
    steps.push(`      # GCP via Workload Identity Federation (no long-lived keys)
      - name: Authenticate to Google Cloud
        uses: google-github-actions/auth@v2
        with:
          workload_identity_provider: \${{ secrets.GCP_WIF_PROVIDER }}
          service_account: \${{ secrets.GCP_SERVICE_ACCOUNT }}`);
  }
  if (providers.has('aws')) {
    steps.push(`      # AWS via OIDC (no long-lived keys)
      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: \${{ secrets.AWS_ROLE_ARN }}
          aws-region: \${{ vars.AWS_REGION }}`);
  }
  if (providers.has('azure')) {
    steps.push(`      # Azure via OIDC (no long-lived secrets)
      - name: Azure login
        uses: azure/login@v2
        with:
          client-id: \${{ secrets.AZURE_CLIENT_ID }}
          tenant-id: \${{ secrets.AZURE_TENANT_ID }}
          subscription-id: \${{ secrets.AZURE_SUBSCRIPTION_ID }}`);
  }
  return steps.join('\n');
}

function renderCiWorkflow(
  providers: Set<CloudProvider>,
  engine: 'terraform' | 'opentofu',
): string {
  const auth = providerAuthSteps(providers);
  const authBlock = auth ? `\n${auth}\n` : '\n';
  const tofu = engine === 'opentofu';
  const bin = tofu ? 'tofu' : 'terraform';
  const setup = tofu ? 'opentofu/setup-opentofu@v1' : 'hashicorp/setup-terraform@v3';
  return `name: ${tofu ? 'OpenTofu' : 'Terraform'}

on:
  pull_request:
    paths: ['**.tf', '**.tofu', '**.tfvars', '.github/workflows/terraform.yml']
  push:
    branches: [main]
  workflow_dispatch:      # manual trigger (also runs the Terratest job)

permissions:
  contents: read
  id-token: write        # OIDC — avoid long-lived cloud credentials
  pull-requests: write

jobs:
  validate:
    name: Validate & scan
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: ${setup}
      - name: Format
        run: ${bin} fmt -check -recursive
      - name: Init (no backend)
        run: ${bin} init -backend=false
      - name: Validate
        run: ${bin} validate
      - name: TFLint
        uses: terraform-linters/setup-tflint@v4
      - run: tflint --recursive
      - name: Security scan (Checkov)
        uses: bridgecrewio/checkov-action@v12
        with:
          directory: .
          quiet: true
          soft_fail: true
      - name: IaC scan (Trivy)
        uses: aquasecurity/trivy-action@0.24.0
        with:
          scan-type: config
          scan-ref: .

  plan:
    name: Plan & cost
    needs: validate
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: ${setup}
${authBlock}      - name: Init
        run: ${bin} init
      - name: Plan
        run: ${bin} plan -no-color -input=false
      - name: Cost estimate (Infracost)
        if: \${{ secrets.INFRACOST_API_KEY != '' }}
        uses: infracost/actions/setup@v3
        with:
          api-key: \${{ secrets.INFRACOST_API_KEY }}

  apply:
    name: Apply (manual approval)
    needs: plan
    if: github.ref == 'refs/heads/main' && github.event_name == 'push'
    runs-on: ubuntu-latest
    environment: production   # protect with required reviewers in repo settings
    steps:
      - uses: actions/checkout@v4
      - uses: ${setup}
${authBlock}      - name: Init
        run: ${bin} init
      - name: Apply
        run: ${bin} apply -auto-approve -input=false

  terratest:
    name: Terratest (manual)
    if: github.event_name == 'workflow_dispatch'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: ${setup}
      - uses: actions/setup-go@v5
        with:
          go-version: '1.22'
      - name: Run Terratest (init + validate)
        working-directory: test
        run: go mod tidy && go test -v -timeout 30m ./...
`;
}

function renderPreCommit(): string {
  return `# Pre-commit hooks for Terraform. Install: pipx install pre-commit && pre-commit install
repos:
  - repo: https://github.com/antonbabenko/pre-commit-terraform
    rev: v1.96.1
    hooks:
      - id: terraform_fmt
      - id: terraform_validate
      - id: terraform_tflint
      - id: terraform_trivy
      - id: terraform_docs
      - id: terraform_checkov
        args:
          - --args=--quiet
          - --args=--soft-fail
  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v5.0.0
    hooks:
      - id: end-of-file-fixer
      - id: trailing-whitespace
      - id: check-merge-conflict
`;
}

// ---------------------------------------------------------------------------
// Secrets scaffold (provider-native data sources, commented to keep plan green)
// ---------------------------------------------------------------------------

function renderSecretsTf(providers: Set<CloudProvider>): string {
  const parts: string[] = [
    '# Secret management — reference secrets from a managed store via data sources.',
    '# NEVER hardcode secrets in HCL or commit them to state in plaintext.',
    '# Uncomment the block for your cloud and set the secret name, then reference',
    '# e.g. data.<source>.db.<attr> from your resources. Outputs are sensitive.',
    '',
  ];
  if (providers.has('gcp') || providers.size === 0) {
    parts.push(`# --- GCP: Secret Manager ---
# data "google_secret_manager_secret_version" "db_password" {
#   secret = "db-password"   # the secret id in Secret Manager
# }
# output "db_password" {
#   value     = data.google_secret_manager_secret_version.db_password.secret_data
#   sensitive = true
# }`);
  }
  if (providers.has('aws')) {
    parts.push(`# --- AWS: Secrets Manager ---
# data "aws_secretsmanager_secret_version" "db" {
#   secret_id = "prod/db/credentials"
# }
# output "db_password" {
#   value     = jsondecode(data.aws_secretsmanager_secret_version.db.secret_string)["password"]
#   sensitive = true
# }`);
  }
  if (providers.has('azure')) {
    parts.push(`# --- Azure: Key Vault ---
# data "azurerm_key_vault_secret" "db" {
#   name         = "database-password"
#   key_vault_id = var.key_vault_id
# }
# output "db_password" {
#   value     = data.azurerm_key_vault_secret.db.value
#   sensitive = true
# }`);
  }
  return parts.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Advanced IaC (review Bundle E): environment separation, Terragrunt,
// Terratest, a private-module-registry guide, and the OpenTofu engine toggle.
// ---------------------------------------------------------------------------

const ENVIRONMENTS = ['dev', 'staging', 'prod'] as const;

function primaryProvider(providers: Set<CloudProvider>): CloudProvider {
  if (providers.has('gcp')) return 'gcp';
  if (providers.has('aws')) return 'aws';
  if (providers.has('azure')) return 'azure';
  return 'gcp';
}

function backendType(p: CloudProvider): string {
  return p === 'aws' ? 's3' : p === 'azure' ? 'azurerm' : 'gcs';
}

/** Per-environment variable values (consumed via `-var-file` or Terragrunt inputs). */
function renderEnvTfvars(env: string, opts: RequiredGenerateOptions): string {
  const prod = env === 'prod';
  const project = opts.projectId
    ? `project_id  = "${opts.projectId}"`
    : `# project_id  = "your-${env}-project"`;
  return `# environments/${env}/terraform.tfvars
# Values for the "${env}" environment. Apply with:
#   terraform plan  -var-file=environments/${env}/terraform.tfvars
#   terraform apply -var-file=environments/${env}/terraform.tfvars

environment = "${env}"
region      = "${opts.region || 'us-central1'}"
name_prefix = "${opts.namePrefix}"
${project}
# Scale capacity/redundancy per environment (prod should be highly available).
# instance_count = ${prod ? 3 : 1}
`;
}

/** Per-environment partial backend config (`terraform init -backend-config=...`). */
function renderBackendConfig(
  env: string,
  providers: Set<CloudProvider>,
  opts: RequiredGenerateOptions,
): string {
  const p = primaryProvider(providers);
  const header = `# environments/${env}/backend.hcl\n# terraform init -backend-config=environments/${env}/backend.hcl\n`;
  if (p === 'aws') {
    return `${header}bucket  = "REPLACE-tfstate-bucket"
key     = "terraform/${env}/terraform.tfstate"
region  = "${opts.region || 'us-east-1'}"
encrypt = true
# use_lockfile = true   # S3-native state locking (no DynamoDB needed)
`;
  }
  if (p === 'azure') {
    return `${header}resource_group_name  = "REPLACE-rg-tfstate"
storage_account_name = "replacetfstate"
container_name       = "tfstate"
key                  = "${env}.terraform.tfstate"
`;
  }
  return `${header}bucket = "${opts.stateBucket || 'REPLACE-tfstate-bucket'}"
prefix = "terraform/${env}"
`;
}

/** Root Terragrunt config: DRY remote state + shared inputs across environments. */
function renderRootTerragrunt(
  providers: Set<CloudProvider>,
  opts: RequiredGenerateOptions,
): string {
  const p = primaryProvider(providers);
  const tofu = opts.engine === 'opentofu'
    ? '\n# Drive the module with the OpenTofu binary.\nterraform_binary = "tofu"\n'
    : '';
  const cfg =
    p === 'aws'
      ? `    bucket  = "REPLACE-tfstate-bucket"
    key     = "\${path_relative_to_include()}/terraform.tfstate"
    region  = "${opts.region || 'us-east-1'}"
    encrypt = true`
      : p === 'azure'
        ? `    resource_group_name  = "REPLACE-rg-tfstate"
    storage_account_name = "replacetfstate"
    container_name       = "tfstate"
    key                  = "\${path_relative_to_include()}/terraform.tfstate"`
        : `    bucket = "${opts.stateBucket || 'REPLACE-tfstate-bucket'}"
    prefix = "terraform/\${path_relative_to_include()}"`;
  return `# Root Terragrunt config — DRY remote state + provider generation.
# Run from any environments/<env>/ folder: terragrunt plan / terragrunt apply.
${tofu}
remote_state {
  backend = "${backendType(p)}"
  generate = {
    path      = "backend.tf"
    if_exists = "overwrite_terragrunt"
  }
  config = {
${cfg}
  }
}

# Inputs shared by every environment (override per-env below).
inputs = {
  name_prefix = "${opts.namePrefix}"
  region      = "${opts.region || 'us-central1'}"
}
`;
}

/** Per-environment Terragrunt unit that includes the root and targets the module. */
function renderEnvTerragrunt(env: string): string {
  return `# environments/${env}/terragrunt.hcl
include "root" {
  path = find_in_parent_folders()
}

# Point at the module at the repo root (or a versioned git/registry source).
terraform {
  source = "../..//."
}

inputs = {
  environment = "${env}"
}
`;
}

/** Terratest scaffold: init (no backend) + validate. Extend with apply/destroy. */
function renderTerratest(opts: RequiredGenerateOptions): string {
  const raw = (opts.namePrefix || 'module').replace(/[^a-zA-Z0-9]/g, '');
  const Fn = (raw.charAt(0).toUpperCase() + raw.slice(1)) || 'Module';
  return `package test

// Terratest scaffold — verifies the generated module initialises and passes
// \`validate\`. Run: (cd test && go mod tidy && go test -v -timeout 30m)
// A full apply/destroy test needs real cloud credentials; extend as needed.

import (
\t"testing"

\t"github.com/gruntwork-io/terratest/modules/terraform"
)

func Test${Fn}InitAndValidate(t *testing.T) {
\tt.Parallel()

\tterraformOptions := terraform.WithDefaultRetryableErrors(t, &terraform.Options{
\t\t// The module lives one directory up from ./test.
\t\tTerraformDir: "..",
\t\tNoColor:      true,
\t})

\t// init without a backend, then validate (fails on any HCL/type error).
\tterraform.RunTerraformCommand(t, terraformOptions, "init", "-backend=false")
\tterraform.Validate(t, terraformOptions)
}
`;
}

function renderGoMod(opts: RequiredGenerateOptions): string {
  const mod = (opts.namePrefix || 'app').toLowerCase().replace(/[^a-z0-9-]/g, '-') || 'app';
  return `module github.com/example/${mod}-infra-test

go 1.22

require github.com/gruntwork-io/terratest v0.47.0
`;
}

/** Guide: consume this repo as a reusable module (git or private registry). */
function renderModulesMd(providers: Set<CloudProvider>, opts: RequiredGenerateOptions): string {
  const p = primaryProvider(providers);
  return `# Using this repo as a reusable module

This repository is a self-contained Terraform **root module**: its inputs live in
\`variables.tf\` and its outputs in \`outputs.tf\`. Consume it directly or publish
it to a private module registry.

## Consume from Git

\`\`\`hcl
module "${opts.namePrefix}" {
  source = "git::https://github.com/your-org/${opts.namePrefix}-infra.git//?ref=v1.0.0"

  environment = "dev"
  name_prefix = "${opts.namePrefix}"
  region      = "${opts.region || 'us-central1'}"
}
\`\`\`

## Consume from a private registry

Publish under the \`<NAMESPACE>/<NAME>/${p}\` convention (Terraform Cloud / Enterprise,
or an Artifactory/Spacelift registry), then:

\`\`\`hcl
module "${opts.namePrefix}" {
  source  = "app.terraform.io/YOUR-ORG/${opts.namePrefix}/${p}"
  version = "~> 1.0"
  # inputs ...
}
\`\`\`

## Workflows in this repo

- **Plain Terraform/OpenTofu:** per-environment values in \`environments/<env>/terraform.tfvars\`
  and backend in \`environments/<env>/backend.hcl\`.
- **Terragrunt (DRY):** the root \`terragrunt.hcl\` + \`environments/<env>/terragrunt.hcl\`.
- **Tests:** a Terratest scaffold in \`test/\`.
- See \`examples/complete\` for a runnable example.
`;
}

/** A runnable example that consumes the module. */
function renderExampleUsage(opts: RequiredGenerateOptions): string {
  return `# examples/complete — a runnable example that consumes the module.
# (cd examples/complete && terraform init && terraform plan)

module "${opts.namePrefix}" {
  source = "../../"

  environment = "dev"
  name_prefix = "${opts.namePrefix}"
  region      = "${opts.region || 'us-central1'}"
  # Set any other required inputs from ../../variables.tf
}
`;
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Build the production-repo companion artifacts for a generated module.
 * Returns the extra files plus the Well-Architected findings (warn-level) for
 * surfacing in the IDE.
 */
export function buildArtifacts(
  services: ResolvedService[],
  edges: TfArchEdge[],
  providers: Set<CloudProvider>,
  opts: RequiredGenerateOptions,
): { files: TerraformFile[]; findings: string[] } {
  const checks = wellArchitected(services, opts);
  const findings = checks
    .filter((c) => c.status === 'warn')
    .map((c) => `[${c.pillar}] ${c.detail}`);

  const engine: 'terraform' | 'opentofu' = opts.engine === 'opentofu' ? 'opentofu' : 'terraform';
  const goTest = `${(opts.namePrefix || 'module').toLowerCase().replace(/[^a-z0-9]/g, '_') || 'module'}_basic_test.go`;

  const files: TerraformFile[] = [
    { name: '.github/workflows/terraform.yml', language: 'yaml', content: renderCiWorkflow(providers, engine) },
    { name: '.pre-commit-config.yaml', language: 'yaml', content: renderPreCommit() },
    { name: 'ARCHITECTURE.md', language: 'markdown', content: renderArchitectureMd(services, edges, opts) },
    { name: 'docs/adr/0001-record-architecture-decisions.md', language: 'markdown', content: renderAdr(providers, opts) },
    { name: 'WELL-ARCHITECTED.md', language: 'markdown', content: renderWellArchitectedMd(checks, opts) },
    { name: 'secrets.tf', language: 'hcl', content: renderSecretsTf(providers) },
    // --- Advanced IaC (Bundle E) ---
    { name: 'MODULES.md', language: 'markdown', content: renderModulesMd(providers, opts) },
    { name: 'examples/complete/main.tf', language: 'hcl', content: renderExampleUsage(opts) },
    { name: 'terragrunt.hcl', language: 'hcl', content: renderRootTerragrunt(providers, opts) },
    { name: `test/${goTest}`, language: 'go', content: renderTerratest(opts) },
    { name: 'test/go.mod', language: 'go', content: renderGoMod(opts) },
  ];

  // Per-environment separation: tfvars + partial backend + Terragrunt unit.
  for (const env of ENVIRONMENTS) {
    files.push({ name: `environments/${env}/terraform.tfvars`, language: 'hcl', content: renderEnvTfvars(env, opts) });
    files.push({ name: `environments/${env}/backend.hcl`, language: 'hcl', content: renderBackendConfig(env, providers, opts) });
    files.push({ name: `environments/${env}/terragrunt.hcl`, language: 'hcl', content: renderEnvTerragrunt(env) });
  }

  return { files, findings };
}
