// Architecture -> Terraform (GCP) orchestrator.
//
// The architecture canvas is the single source of truth. This module turns the
// live nodes/edges into a best-practice, multi-file Terraform module:
//   versions.tf providers.tf locals.tf variables.tf <category>.tf outputs.tf
//   terraform.tfvars.example README.md
//
// Conventions baked in: name_prefix + environment naming, common labels on
// every resource, private networking, CMEK-ready, prod deletion protection,
// remote GCS state (when a bucket is provided), and least-privilege IAM.

import { comment, tfIdent } from './hcl';
import { buildArtifacts } from './artifacts';
import { TEMPLATE_BY_KEY, normalizeServiceKey } from './gcp-services';
import {
  inferCategory,
  normalizeProvider,
  resolveResourceType,
  type CloudProvider,
} from './cloud-resources';
import type {
  GenerateOptions,
  GenerateResult,
  RequiredGenerateOptions,
  ResolvedService,
  ServiceTemplateContext,
  SharedRefs,
  TerraformFile,
  TfArchEdge,
  TfArchNode,
  TfCategory,
} from './types';

const CATEGORY_ORDER: TfCategory[] = [
  'network',
  'security',
  'identity',
  'dns',
  'compute',
  'data',
  'analytics',
  'messaging',
  'integration',
  'monitoring',
  'other',
];

const CATEGORY_TITLES: Record<TfCategory, string> = {
  network: 'Networking (VPC, subnets, NAT, firewall)',
  security: 'Security (KMS, Secret Manager, IAM)',
  identity: 'Identity (Managed Microsoft AD)',
  dns: 'DNS',
  compute: 'Compute',
  data: 'Databases & storage',
  analytics: 'Analytics & ML',
  messaging: 'Messaging',
  integration: 'Integration & edge',
  monitoring: 'Observability',
  other: 'External / unmanaged',
};

function withDefaults(opts?: GenerateOptions): RequiredGenerateOptions {
  return {
    provider: opts?.provider || 'auto',
    projectId: opts?.projectId || '',
    region: opts?.region || 'us-central1',
    zone: opts?.zone || 'us-central1-a',
    environment: opts?.environment || 'dev',
    namePrefix: (opts?.namePrefix || 'app').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '') || 'app',
    domain: opts?.domain || '',
    stateBucket: opts?.stateBucket || '',
    subscriptionId: opts?.subscriptionId || '',
    location: opts?.location || '',
    resourceGroup: opts?.resourceGroup || '',
    engine: opts?.engine === 'opentofu' ? 'opentofu' : 'terraform',
  };
}

/** Resolve raw nodes into unique, categorized, provider-aware services. */
function resolveServices(
  nodes: TfArchNode[],
  forcedProvider: CloudProvider | '',
): { services: ResolvedService[]; unmapped: string[] } {
  const used = new Set<string>();
  const services: ResolvedService[] = [];
  const unmapped: string[] = [];

  for (const node of nodes) {
    const raw = node?.data?.serviceKey || node?.id || '';
    const provider: CloudProvider =
      forcedProvider || normalizeProvider(node?.data?.provider) || 'gcp';

    // Unique, terraform-safe local name from the design-unique node id.
    let tfName = tfIdent(node.id || raw || 'resource');
    let n = 2;
    while (used.has(tfName)) tfName = `${tfIdent(node.id || raw || 'resource')}_${n++}`;
    used.add(tfName);

    const label = node?.data?.label || raw || provider;

    if (provider === 'gcp') {
      const key = normalizeServiceKey(raw);
      const template = TEMPLATE_BY_KEY[key];
      if (!template) unmapped.push(`${label} (${raw})`);
      services.push({ node, key, tfName, category: template?.category || 'other', label, provider });
    } else {
      const key = String(raw).toLowerCase();
      const { type, resolved } = resolveResourceType(key, provider);
      if (!resolved) unmapped.push(`${label} (${raw})`);
      services.push({
        node,
        key,
        tfName,
        category: inferCategory(type === 'terraform_data' ? key : type),
        label,
        provider,
        resourceType: type,
      });
    }
  }
  return { services, unmapped };
}

function computeRefs(services: ResolvedService[]): SharedRefs {
  const byKey = (k: string) => services.find((s) => s.key === k);
  const vpc = byKey('vpc');
  const kms = byKey('cloud_kms');
  const iam = byKey('iam');
  return {
    network: vpc ? `google_compute_network.${vpc.tfName}.id` : 'var.network',
    subnetwork: vpc ? `google_compute_subnetwork.${vpc.tfName}_subnet.id` : 'var.subnetwork',
    kmsKey: kms ? `google_kms_crypto_key.${kms.tfName}.id` : '',
    serviceAccount: iam ? `google_service_account.${iam.tfName}.email` : '',
  };
}

function buildAdjacency(services: ResolvedService[], edges: TfArchEdge[]) {
  const byNodeId = new Map<string, ResolvedService>();
  services.forEach((s) => byNodeId.set(s.node.id, s));
  const upstream = new Map<string, ResolvedService[]>();
  const downstream = new Map<string, ResolvedService[]>();
  services.forEach((s) => {
    upstream.set(s.tfName, []);
    downstream.set(s.tfName, []);
  });
  for (const e of edges || []) {
    const src = byNodeId.get(e.source);
    const dst = byNodeId.get(e.target);
    if (!src || !dst || src === dst) continue;
    downstream.get(src.tfName)!.push(dst);
    upstream.get(dst.tfName)!.push(src);
  }
  return { upstream, downstream };
}

function connectionComment(svc: ResolvedService, up: ResolvedService[], down: ResolvedService[]): string {
  const lines = [`${svc.label}  [${svc.key}]`];
  if (up.length) lines.push(`from: ${up.map((s) => s.label).join(', ')}`);
  if (down.length) lines.push(`to:   ${down.map((s) => s.label).join(', ')}`);
  return comment(lines);
}

export function generateTerraform(
  nodes: TfArchNode[],
  edges: TfArchEdge[] = [],
  options?: GenerateOptions,
): GenerateResult {
  const opts = withDefaults(options);
  const warnings: string[] = [];

  const forcedProvider = normalizeProvider(opts.provider);
  const { services, unmapped } = resolveServices(nodes || [], forcedProvider);
  const refs = computeRefs(services);
  const { upstream, downstream } = buildAdjacency(services, edges);

  const providers = new Set<CloudProvider>(services.map((s) => s.provider));
  if (providers.size === 0) providers.add('gcp');
  const isMultiCloud = providers.has('aws') || providers.has('azure');

  const has = (k: string) => services.some((s) => s.key === k);
  const first = (k: string) => services.find((s) => s.key === k);
  const usesNetworkVar =
    providers.has('gcp') && !has('vpc') && services.some((s) => s.provider === 'gcp');

  // Collect per-category resource bodies, plus variables/outputs/beta.
  const byCategory = new Map<TfCategory, string[]>();
  const variables: Record<string, string> = {};
  const outputs: Record<string, string> = {};
  let anyBeta = false;

  for (const svc of services) {
    const template = svc.provider === 'gcp' ? TEMPLATE_BY_KEY[svc.key] : undefined;
    const up = upstream.get(svc.tfName) || [];
    const down = downstream.get(svc.tfName) || [];
    const header = connectionComment(svc, up, down);

    let body: string;
    if (template) {
      const ctx: ServiceTemplateContext = {
        svc,
        all: services,
        upstream: up,
        downstream: down,
        opts,
        refs,
        has,
        first,
      };
      body = `${header}\n${template.render(ctx)}`;
      if (template.beta) anyBeta = true;
      if (template.variables) Object.assign(variables, template.variables(ctx));
      if (template.outputs) Object.assign(outputs, template.outputs(ctx));
    } else if (svc.provider !== 'gcp') {
      body = `${header}\n${renderCloudResource(svc)}`;
    } else {
      body = `${header}\n# TODO: unsupported service "${svc.key}" — add a Terraform resource manually.`;
    }

    const cat = svc.category;
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat)!.push(body);
  }

  if (unmapped.length) {
    warnings.push(
      isMultiCloud
        ? `${unmapped.length} service(s) had no known resource type and were scaffolded as terraform_data — use "Generate with Diana" for a complete module: ${unmapped.join('; ')}`
        : `${unmapped.length} service(s) had no GCP template and were scaffolded as TODO: ${unmapped.join('; ')}`,
    );
  }
  if (providers.has('gcp') && !opts.projectId) {
    warnings.push('No project_id set — fill it in terraform.tfvars before running plan/apply.');
  }

  const files: TerraformFile[] = [];

  // versions.tf
  files.push({
    name: 'versions.tf',
    language: 'hcl',
    content: isMultiCloud ? renderVersionsMulti(opts, providers, anyBeta) : renderVersions(opts, anyBeta),
  });

  // providers.tf
  files.push({
    name: 'providers.tf',
    language: 'hcl',
    content: isMultiCloud ? renderProvidersMulti(opts, providers, anyBeta) : renderProviders(anyBeta),
  });

  // locals.tf
  files.push({
    name: 'locals.tf',
    language: 'hcl',
    content: isMultiCloud
      ? renderLocalsMulti(providers)
      : `locals {
  name_prefix = "\${var.name_prefix}-\${var.environment}"

  common_labels = merge({
    "environment" = var.environment
    "managed-by"  = "terraform"
  }, var.labels)
}`,
  });

  // variables.tf
  files.push({
    name: 'variables.tf',
    language: 'hcl',
    content: isMultiCloud
      ? renderVariablesMulti(opts, variables, providers)
      : renderVariables(opts, variables, usesNetworkVar),
  });

  // category files
  for (const cat of CATEGORY_ORDER) {
    const blocks = byCategory.get(cat);
    if (!blocks || blocks.length === 0) continue;
    const head = comment([CATEGORY_TITLES[cat], 'Generated from the architecture design — edits here are overwritten on Regenerate.']);
    files.push({
      name: `${cat}.tf`,
      language: 'hcl',
      content: `${head}\n\n${blocks.join('\n\n')}\n`,
    });
  }

  // outputs.tf
  const outputValues = Object.values(outputs);
  if (outputValues.length) {
    files.push({
      name: 'outputs.tf',
      language: 'hcl',
      content: `${outputValues.join('\n\n')}\n`,
    });
  }

  // terraform.tfvars.example
  files.push({
    name: 'terraform.tfvars.example',
    language: 'hcl',
    content: isMultiCloud
      ? renderTfvarsExampleMulti(opts, variables, providers)
      : renderTfvarsExample(opts, variables),
  });

  // README.md
  files.push({
    name: 'README.md',
    language: 'markdown',
    content: isMultiCloud
      ? renderReadmeMulti(opts, services, unmapped, providers)
      : renderReadme(opts, services, unmapped),
  });

  // Production-repo companions (CI/CD, pre-commit, C4 docs, ADR, Well-Architected,
  // secrets scaffold). Non-HCL artifacts are appended to the file set; the
  // Well-Architected warn-level findings surface in the IDE warnings footer.
  const artifacts = buildArtifacts(services, edges, providers, opts);
  files.push(...artifacts.files);
  for (const finding of artifacts.findings) warnings.push(finding);

  return {
    files,
    warnings,
    stats: {
      services: services.length,
      mapped: services.length - unmapped.length,
      unmapped: unmapped.length,
    },
  };
}

function renderVersions(opts: RequiredGenerateOptions, anyBeta: boolean): string {
  const beta = anyBeta
    ? `\n    google-beta = {\n      source  = "hashicorp/google-beta"\n      version = "~> 5.40"\n    }`
    : '';
  const backend = opts.stateBucket
    ? `\n\n  backend "gcs" {\n    bucket = "${opts.stateBucket}"\n    prefix = "terraform/${opts.environment}"\n  }`
    : `\n\n  # Remote state (recommended): create a GCS bucket and uncomment.\n  # backend "gcs" {\n  #   bucket = "my-tfstate-bucket"\n  #   prefix = "terraform/${opts.environment}"\n  # }`;
  return `terraform {
  required_version = ">= 1.5.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.40"
    }${beta}
  }${backend}
}`;
}

function renderProviders(anyBeta: boolean): string {
  const beta = anyBeta
    ? `\n\nprovider "google-beta" {\n  project = var.project_id\n  region  = var.region\n  zone    = var.zone\n}`
    : '';
  return `provider "google" {
  project = var.project_id
  region  = var.region
  zone    = var.zone
}${beta}`;
}

function renderVariables(
  opts: RequiredGenerateOptions,
  serviceVars: Record<string, string>,
  usesNetworkVar: boolean,
): string {
  const core = `variable "project_id" {
  description = "Target GCP project id."
  type        = string${opts.projectId ? `\n  default     = "${opts.projectId}"` : ''}
}

variable "region" {
  description = "Default GCP region."
  type        = string
  default     = "${opts.region}"
}

variable "zone" {
  description = "Default GCP zone."
  type        = string
  default     = "${opts.zone}"
}

variable "environment" {
  description = "Deployment environment (drives naming, HA and protection)."
  type        = string
  default     = "${opts.environment}"

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of dev, staging, prod."
  }
}

variable "name_prefix" {
  description = "Lowercase prefix applied to every resource name."
  type        = string
  default     = "${opts.namePrefix}"
}

variable "labels" {
  description = "Extra labels merged onto every resource."
  type        = map(string)
  default     = {}
}`;

  const netVar = usesNetworkVar
    ? `\n\nvariable "network" {
  description = "Self link/id of an existing VPC network (no VPC node in the design)."
  type        = string
  default     = ""
}

variable "subnetwork" {
  description = "Self link/id of an existing subnetwork."
  type        = string
  default     = ""
}`
    : '';

  const extra = Object.keys(serviceVars)
    .sort()
    .map((k) => serviceVars[k])
    .join('\n\n');

  return `${core}${netVar}${extra ? `\n\n# ---- Service-specific variables ----\n\n${extra}` : ''}`;
}

function renderTfvarsExample(opts: RequiredGenerateOptions, serviceVars: Record<string, string>): string {
  const lines = [
    comment('Copy to terraform.tfvars and fill in. Never commit real secrets.'),
    '',
    `project_id  = "${opts.projectId || 'your-gcp-project-id'}"`,
    `region      = "${opts.region}"`,
    `zone        = "${opts.zone}"`,
    `environment = "${opts.environment}"`,
    `name_prefix = "${opts.namePrefix}"`,
    `labels      = { team = "platform", cost-center = "1234" }`,
  ];
  if ('lb_domain' in serviceVars || 'dns_domain' in serviceVars) {
    lines.push(`dns_domain  = "${opts.domain || 'example.com'}"`);
  }
  if ('ad_domain_name' in serviceVars) {
    lines.push(`ad_domain_name = "${opts.domain ? `corp.${opts.domain}` : 'corp.example.com'}"`);
  }
  if ('alert_email' in serviceVars) {
    lines.push(`alert_email = "ops@${opts.domain || 'example.com'}"`);
  }
  return lines.join('\n') + '\n';
}

function renderReadme(opts: RequiredGenerateOptions, services: ResolvedService[], unmapped: string[]): string {
  const list = services.map((s) => `- \`${s.tfName}\` — ${s.label} (${s.key})`).join('\n') || '- (no services yet)';
  const todo = unmapped.length
    ? `\n## Needs manual work\n\nThese nodes had no GCP template and were scaffolded as TODO comments:\n\n${unmapped.map((u) => `- ${u}`).join('\n')}\n`
    : '';
  return `# Terraform — generated from architecture

> Auto-generated by Diana from the architecture design. The **architecture canvas is the source of truth**; manual edits here are overwritten when you click **Regenerate**.

## Prerequisites

- Terraform >= 1.5, gcloud authenticated (\`gcloud auth application-default login\`)
- A GCP project with billing enabled and the relevant APIs turned on
- (Recommended) a GCS bucket for remote state — see \`versions.tf\`

## Usage

\`\`\`bash
cp terraform.tfvars.example terraform.tfvars   # then edit values
terraform init
terraform fmt
terraform validate
terraform plan
terraform apply
\`\`\`

## Conventions

- Names: \`${opts.namePrefix}-${opts.environment}-<service>\`
- Labels: \`environment\`, \`managed-by=terraform\`, plus \`var.labels\`
- Security: private IPs, Shielded VMs, private GKE + Workload Identity, uniform bucket access, CMEK-ready, prod deletion protection

## Services in this design

${list}
${todo}`;
}

// ===========================================================================
// Multi-cloud renderers (used when the design includes AWS and/or Azure).
// GCP-only designs keep using the renderers above (byte-identical output).
// ===========================================================================

/** A correct provider + resource *type* with a TODO body for AWS/Azure nodes. */
function renderCloudResource(svc: ResolvedService): string {
  const type = svc.resourceType || 'terraform_data';
  if (type === 'terraform_data') {
    return `resource "terraform_data" "${svc.tfName}" {
  # Unmapped service "${svc.key}" — no known ${svc.provider} Terraform resource type.
  # Use "Generate with Diana" for a complete, best-practice resource.
  input = "${svc.key}"
}`;
  }
  const azureHints =
    svc.provider === 'azure'
      ? '\n  # resource_group_name = var.resource_group_name\n  # location            = var.location'
      : '';
  return `resource "${type}" "${svc.tfName}" {
  # ${svc.label} — TODO: set the required arguments for ${type}.
  # "Generate with Diana" produces a complete, best-practice resource.${azureHints}

  tags = local.common_tags
}`;
}

function renderBackendMulti(opts: RequiredGenerateOptions, providers: Set<CloudProvider>): string {
  if (!opts.stateBucket) {
    return `\n\n  # Remote state (recommended): configure a backend for your primary cloud.\n  # backend "gcs" | "s3" | "azurerm" { ... }`;
  }
  if (providers.has('aws') && !providers.has('gcp')) {
    return `\n\n  backend "s3" {\n    bucket = "${opts.stateBucket}"\n    key    = "terraform/${opts.environment}/terraform.tfstate"\n    region = "${opts.region}"\n  }`;
  }
  if (providers.has('azure') && !providers.has('gcp')) {
    return `\n\n  backend "azurerm" {\n    resource_group_name  = "${opts.resourceGroup || 'tfstate-rg'}"\n    storage_account_name = "${opts.stateBucket}"\n    container_name       = "tfstate"\n    key                  = "${opts.environment}.terraform.tfstate"\n  }`;
  }
  return `\n\n  backend "gcs" {\n    bucket = "${opts.stateBucket}"\n    prefix = "terraform/${opts.environment}"\n  }`;
}

function renderVersionsMulti(
  opts: RequiredGenerateOptions,
  providers: Set<CloudProvider>,
  anyBeta: boolean,
): string {
  const blocks: string[] = [];
  if (providers.has('gcp')) {
    blocks.push(`    google = {\n      source  = "hashicorp/google"\n      version = "~> 5.40"\n    }`);
    if (anyBeta) {
      blocks.push(`    google-beta = {\n      source  = "hashicorp/google-beta"\n      version = "~> 5.40"\n    }`);
    }
  }
  if (providers.has('aws')) {
    blocks.push(`    aws = {\n      source  = "hashicorp/aws"\n      version = "~> 5.0"\n    }`);
  }
  if (providers.has('azure')) {
    blocks.push(`    azurerm = {\n      source  = "hashicorp/azurerm"\n      version = "~> 3.0"\n    }`);
  }
  return `terraform {
  required_version = ">= 1.5.0"

  required_providers {
${blocks.join('\n')}
  }${renderBackendMulti(opts, providers)}
}`;
}

function renderProvidersMulti(
  opts: RequiredGenerateOptions,
  providers: Set<CloudProvider>,
  anyBeta: boolean,
): string {
  const out: string[] = [];
  if (providers.has('gcp')) {
    out.push(`provider "google" {\n  project = var.project_id\n  region  = var.region\n  zone    = var.zone\n}`);
    if (anyBeta) {
      out.push(`provider "google-beta" {\n  project = var.project_id\n  region  = var.region\n  zone    = var.zone\n}`);
    }
  }
  if (providers.has('aws')) {
    out.push(`provider "aws" {\n  region = var.region\n}`);
  }
  if (providers.has('azure')) {
    const sub = opts.subscriptionId ? '\n  subscription_id = var.subscription_id' : '';
    out.push(`provider "azurerm" {\n  features {}${sub}\n}`);
  }
  return out.join('\n\n');
}

function renderLocalsMulti(providers: Set<CloudProvider>): string {
  const labels = providers.has('gcp')
    ? `\n\n  common_labels = merge({\n    "environment" = var.environment\n    "managed-by"  = "terraform"\n  }, var.labels)`
    : '';
  const tags =
    providers.has('aws') || providers.has('azure')
      ? `\n\n  common_tags = merge({\n    "environment" = var.environment\n    "managed-by"  = "terraform"\n  }, var.tags)`
      : '';
  return `locals {\n  name_prefix = "\${var.name_prefix}-\${var.environment}"${labels}${tags}\n}`;
}

function renderVariablesMulti(
  opts: RequiredGenerateOptions,
  serviceVars: Record<string, string>,
  providers: Set<CloudProvider>,
): string {
  const parts: string[] = [];
  parts.push(`variable "name_prefix" {
  description = "Lowercase prefix applied to every resource name."
  type        = string
  default     = "${opts.namePrefix}"
}

variable "environment" {
  description = "Deployment environment (drives naming and protection)."
  type        = string
  default     = "${opts.environment}"

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of dev, staging, prod."
  }
}`);

  if (providers.has('gcp')) {
    parts.push(`variable "project_id" {
  description = "Target GCP project id."
  type        = string${opts.projectId ? `\n  default     = "${opts.projectId}"` : ''}
}

variable "zone" {
  description = "Default GCP zone."
  type        = string
  default     = "${opts.zone}"
}`);
  }

  if (providers.has('gcp') || providers.has('aws')) {
    parts.push(`variable "region" {
  description = "Default cloud region."
  type        = string
  default     = "${opts.region}"
}`);
  }

  if (providers.has('azure')) {
    parts.push(`variable "location" {
  description = "Azure location."
  type        = string
  default     = "${opts.location || opts.region || 'eastus'}"
}

variable "resource_group_name" {
  description = "Existing Azure resource group name."
  type        = string${opts.resourceGroup ? `\n  default     = "${opts.resourceGroup}"` : ''}
}`);
    if (opts.subscriptionId) {
      parts.push(`variable "subscription_id" {
  description = "Azure subscription id."
  type        = string
  default     = "${opts.subscriptionId}"
}`);
    }
  }

  if (providers.has('gcp')) {
    parts.push(`variable "labels" {
  description = "Extra labels merged onto every GCP resource."
  type        = map(string)
  default     = {}
}`);
  }
  if (providers.has('aws') || providers.has('azure')) {
    parts.push(`variable "tags" {
  description = "Extra tags merged onto every AWS/Azure resource."
  type        = map(string)
  default     = {}
}`);
  }

  const extra = Object.keys(serviceVars)
    .sort()
    .map((k) => serviceVars[k])
    .join('\n\n');
  return parts.join('\n\n') + (extra ? `\n\n# ---- Service-specific variables ----\n\n${extra}` : '');
}

function renderTfvarsExampleMulti(
  opts: RequiredGenerateOptions,
  _serviceVars: Record<string, string>,
  providers: Set<CloudProvider>,
): string {
  const lines: string[] = [
    comment('Copy to terraform.tfvars and fill in. Never commit real secrets.'),
    '',
    `name_prefix = "${opts.namePrefix}"`,
    `environment = "${opts.environment}"`,
  ];
  if (providers.has('gcp')) {
    lines.push(`project_id  = "${opts.projectId || 'your-gcp-project-id'}"`);
    lines.push(`zone        = "${opts.zone}"`);
  }
  if (providers.has('gcp') || providers.has('aws')) {
    lines.push(`region      = "${opts.region}"`);
  }
  if (providers.has('azure')) {
    lines.push(`location            = "${opts.location || opts.region || 'eastus'}"`);
    lines.push(`resource_group_name = "${opts.resourceGroup || 'my-resource-group'}"`);
    if (opts.subscriptionId) lines.push(`subscription_id     = "${opts.subscriptionId}"`);
  }
  if (providers.has('gcp')) lines.push(`labels      = { team = "platform" }`);
  if (providers.has('aws') || providers.has('azure')) lines.push(`tags        = { team = "platform" }`);
  return lines.join('\n') + '\n';
}

function renderReadmeMulti(
  opts: RequiredGenerateOptions,
  services: ResolvedService[],
  unmapped: string[],
  providers: Set<CloudProvider>,
): string {
  const provList = Array.from(providers).map((p) => p.toUpperCase()).join(', ');
  const list =
    services
      .map((s) => `- \`${s.tfName}\` — ${s.label} (${s.provider}: ${s.resourceType || s.key})`)
      .join('\n') || '- (no services yet)';
  const todo = unmapped.length
    ? `\n## Needs manual work\n\nThese nodes had no known resource type and were scaffolded as \`terraform_data\` placeholders. Use **Generate with Diana** for complete resources:\n\n${unmapped.map((u) => `- ${u}`).join('\n')}\n`
    : '';
  return `# Terraform — generated from architecture (${provList})

> Auto-generated by Diana from the architecture design. The **architecture canvas is the source of truth**. This offline preview emits correct provider blocks and resource *types*; click **Generate with Diana** for complete, best-practice arguments across clouds.

## Usage

\`\`\`bash
cp terraform.tfvars.example terraform.tfvars   # then edit values
terraform init
terraform fmt
terraform validate
terraform plan
terraform apply
\`\`\`

## Conventions

- Names: \`${opts.namePrefix}-${opts.environment}-<service>\`
- GCP uses \`labels\`; AWS/Azure use \`tags\` — both include \`environment\` and \`managed-by=terraform\`

## Services in this design

${list}
${todo}`;
}
