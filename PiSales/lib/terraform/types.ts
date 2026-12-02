// Architecture -> Terraform (GCP) generation: shared contracts.
//
// The architecture canvas is the source of truth. These types describe the
// minimal node/edge shape the generator needs (a subset of GCPNode/GCPEdge),
// the per-service template contract, and the generation result.

export interface TfArchNodeData {
  serviceKey: string;
  label?: string;
  cluster?: string;
  provider?: string;
  spec?: string;
  config?: Record<string, unknown>;
}

export interface TfArchNode {
  id: string;
  data: TfArchNodeData;
}

export interface TfArchEdge {
  id?: string;
  source: string;
  target: string;
  label?: string;
}

export type TfCategory =
  | 'network'
  | 'compute'
  | 'data'
  | 'analytics'
  | 'messaging'
  | 'security'
  | 'identity'
  | 'dns'
  | 'monitoring'
  | 'integration'
  | 'other';

export interface TerraformFile {
  /** filename (may include a path, e.g. ".github/workflows/terraform.yml") */
  name: string;
  content: string;
  language: 'hcl' | 'markdown' | 'yaml' | 'go';
}

export interface GenerateOptions {
  /** target cloud: 'auto' (detect per node), 'gcp', 'aws' or 'azure' */
  provider?: string;
  projectId?: string;
  region?: string;
  zone?: string;
  environment?: string;
  /** prefix applied to every resource name, e.g. "acme" */
  namePrefix?: string;
  /** primary DNS domain used by Cloud DNS / Managed AD, e.g. "example.com" */
  domain?: string;
  /** GCS bucket for remote state; when set a backend block is emitted */
  stateBucket?: string;
  /** Azure subscription id */
  subscriptionId?: string;
  /** Azure location, e.g. "eastus" (falls back to region when empty) */
  location?: string;
  /** Azure resource group name */
  resourceGroup?: string;
  /** IaC engine for CI + Terragrunt: 'terraform' (default) or 'opentofu' */
  engine?: 'terraform' | 'opentofu';
}

export type RequiredGenerateOptions = Required<GenerateOptions>;

/** A resolved service node, ready to emit. */
export interface ResolvedService {
  node: TfArchNode;
  /** normalized service key, e.g. "cloud_sql" */
  key: string;
  /** terraform-safe, design-unique local name, e.g. "cloud_sql_primary" */
  tfName: string;
  category: TfCategory;
  /** human-readable label */
  label: string;
  /** target cloud for this node */
  provider: 'gcp' | 'aws' | 'azure';
  /** resolved Terraform resource type for non-GCP nodes (GCP uses templates) */
  resourceType?: string;
}

/** Shared references computed once and made available to every template. */
export interface SharedRefs {
  /** self_link expression for the VPC network, or a var fallback */
  network: string;
  /** self_link expression for the subnetwork, or a var fallback */
  subnetwork: string;
  /** id expression for the KMS crypto key, or empty when none in the design */
  kmsKey: string;
  /** email expression for the workload service account, or empty when none */
  serviceAccount: string;
}

export interface ServiceTemplateContext {
  svc: ResolvedService;
  /** every resolved service in the design (for cross-references) */
  all: ResolvedService[];
  /** services with an edge pointing INTO this service */
  upstream: ResolvedService[];
  /** services this service has an edge pointing TO */
  downstream: ResolvedService[];
  opts: RequiredGenerateOptions;
  refs: SharedRefs;
  /** true when at least one service of the given normalized key exists */
  has: (key: string) => boolean;
  /** first resolved service of a normalized key, if present */
  first: (key: string) => ResolvedService | undefined;
}

export interface ServiceTemplate {
  /** normalized service keys this template handles */
  keys: string[];
  category: TfCategory;
  displayName: string;
  /** renders the HCL resource(s) for a single service instance */
  render: (ctx: ServiceTemplateContext) => string;
  /** extra input variables this service needs (name -> HCL `variable` block) */
  variables?: (ctx: ServiceTemplateContext) => Record<string, string>;
  /** outputs this service contributes (name -> HCL `output` block) */
  outputs?: (ctx: ServiceTemplateContext) => Record<string, string>;
  /** requires the google-beta provider */
  beta?: boolean;
}

export interface GenerateResult {
  files: TerraformFile[];
  warnings: string[];
  stats: {
    services: number;
    mapped: number;
    unmapped: number;
  };
}
