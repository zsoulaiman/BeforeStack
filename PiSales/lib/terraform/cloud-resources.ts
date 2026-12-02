// Provider-aware Terraform resource resolution for the offline (local) preview.
//
// The rich GCP templates live in ./gcp-services. For AWS & Azure the local
// generator emits a correct provider block + a real resource *type* with a TODO
// body (Diana fills the full best-practice arguments on demand). These maps are
// a faithful port of the backend deterministic generator
// (claude_chatbot/services/terraform/generator.py) so the instant preview and
// the server-side fallback agree on resource types.

import type { TfCategory } from './types';

export type CloudProvider = 'gcp' | 'aws' | 'azure';

/** serviceKey -> Terraform resource type (flat map, all clouds). */
export const TERRAFORM_RESOURCE_MAP: Record<string, string> = {
  // --- GCP ---
  compute_engine: 'google_compute_instance',
  cloud_run: 'google_cloud_run_v2_service',
  gke: 'google_container_cluster',
  cloud_sql: 'google_sql_database_instance',
  cloud_storage: 'google_storage_bucket',
  bigquery: 'google_bigquery_dataset',
  pubsub: 'google_pubsub_topic',
  cloud_functions: 'google_cloudfunctions2_function',
  memorystore: 'google_redis_instance',
  cloud_cdn: 'google_compute_backend_service',
  cloud_load_balancing: 'google_compute_url_map',
  cloud_armor: 'google_compute_security_policy',
  firestore: 'google_firestore_database',
  secret_manager: 'google_secret_manager_secret',
  cloud_monitoring: 'google_monitoring_dashboard',
  cloud_dns: 'google_dns_managed_zone',
  cloud_spanner: 'google_spanner_instance',
  cloud_bigtable: 'google_bigtable_instance',
  cloud_composer: 'google_composer_environment',
  dataproc: 'google_dataproc_cluster',
  dataflow: 'google_dataflow_job',
  app_engine: 'google_app_engine_application',
  cloud_run_jobs: 'google_cloud_run_v2_job',
  alloydb: 'google_alloydb_cluster',
  cloud_tasks: 'google_cloud_tasks_queue',
  cloud_scheduler: 'google_cloud_scheduler_job',
  filestore: 'google_filestore_instance',
  persistent_disk: 'google_compute_disk',
  artifact_registry: 'google_artifact_registry_repository',
  cloud_build: 'google_cloudbuild_trigger',
  cloud_kms: 'google_kms_key_ring',
  cloud_logging: 'google_logging_project_sink',
  cloud_nat: 'google_compute_router_nat',
  cloud_vpn: 'google_compute_vpn_gateway',
  cloud_interconnect: 'google_compute_interconnect',
  apigee: 'google_apigee_organization',
  eventarc: 'google_eventarc_trigger',
  workflows: 'google_workflows_workflow',
  cloud_deploy: 'google_clouddeploy_delivery_pipeline',
  vertex_ai: 'google_vertex_ai_endpoint',
  pubsub_lite: 'google_pubsub_lite_topic',
  certificate_manager: 'google_certificate_manager_certificate',
  // --- AWS ---
  ec2: 'aws_instance',
  lambda: 'aws_lambda_function',
  ecs: 'aws_ecs_service',
  eks: 'aws_eks_cluster',
  rds: 'aws_db_instance',
  aurora: 'aws_rds_cluster',
  dynamodb: 'aws_dynamodb_table',
  s3: 'aws_s3_bucket',
  elasticache: 'aws_elasticache_cluster',
  sqs: 'aws_sqs_queue',
  sns: 'aws_sns_topic',
  cloudfront: 'aws_cloudfront_distribution',
  elb: 'aws_lb',
  fargate: 'aws_ecs_service',
  ecr: 'aws_ecr_repository',
  app_runner: 'aws_apprunner_service',
  step_functions: 'aws_sfn_state_machine',
  documentdb: 'aws_docdb_cluster',
  neptune: 'aws_neptune_cluster',
  redshift: 'aws_redshift_cluster',
  athena: 'aws_athena_workgroup',
  glue: 'aws_glue_job',
  emr: 'aws_emr_cluster',
  kinesis: 'aws_kinesis_stream',
  msk: 'aws_msk_cluster',
  eventbridge: 'aws_cloudwatch_event_rule',
  efs: 'aws_efs_file_system',
  ebs: 'aws_ebs_volume',
  fsx: 'aws_fsx_lustre_file_system',
  route53: 'aws_route53_zone',
  waf: 'aws_wafv2_web_acl',
  shield: 'aws_shield_protection',
  cognito: 'aws_cognito_user_pool',
  secrets_manager: 'aws_secretsmanager_secret',
  kms: 'aws_kms_key',
  sagemaker: 'aws_sagemaker_endpoint',
  cloudwatch: 'aws_cloudwatch_metric_alarm',
  cloudtrail: 'aws_cloudtrail',
  memorydb: 'aws_memorydb_cluster',
  transit_gateway: 'aws_ec2_transit_gateway',
  global_accelerator: 'aws_globalaccelerator_accelerator',
  // --- Azure ---
  azure_vm: 'azurerm_linux_virtual_machine',
  azure_functions: 'azurerm_linux_function_app',
  aks: 'azurerm_kubernetes_cluster',
  azure_sql: 'azurerm_mssql_database',
  cosmos_db: 'azurerm_cosmosdb_account',
  blob_storage: 'azurerm_storage_account',
  azure_cache: 'azurerm_redis_cache',
  azure_vmss: 'azurerm_linux_virtual_machine_scale_set',
  azure_container_apps: 'azurerm_container_app',
  azure_container_instances: 'azurerm_container_group',
  azure_app_service: 'azurerm_linux_web_app',
  azure_postgresql: 'azurerm_postgresql_flexible_server',
  azure_mysql: 'azurerm_mysql_flexible_server',
  azure_sql_managed_instance: 'azurerm_mssql_managed_instance',
  synapse: 'azurerm_synapse_workspace',
  azure_databricks: 'azurerm_databricks_workspace',
  azure_data_factory: 'azurerm_data_factory',
  event_hub: 'azurerm_eventhub',
  service_bus: 'azurerm_servicebus_namespace',
  azure_event_grid: 'azurerm_eventgrid_topic',
  azure_cdn: 'azurerm_cdn_profile',
  azure_front_door: 'azurerm_cdn_frontdoor_profile',
  azure_application_gateway: 'azurerm_application_gateway',
  azure_lb: 'azurerm_lb',
  azure_dns: 'azurerm_dns_zone',
  azure_api_management: 'azurerm_api_management',
  azure_virtual_network: 'azurerm_virtual_network',
  azure_firewall: 'azurerm_firewall',
  azure_waf: 'azurerm_web_application_firewall_policy',
  azure_key_vault: 'azurerm_key_vault',
  azure_files: 'azurerm_storage_share',
  azure_ml: 'azurerm_machine_learning_workspace',
  azure_openai: 'azurerm_cognitive_account',
  azure_monitor: 'azurerm_monitor_action_group',
  azure_log_analytics: 'azurerm_log_analytics_workspace',
  azure_container_registry: 'azurerm_container_registry',
};

/** Keys that exist across clouds resolve to a provider-specific type first. */
export const PROVIDER_OVERRIDES: Record<CloudProvider, Record<string, string>> = {
  gcp: {
    api_gateway: 'google_api_gateway_api',
    vpc: 'google_compute_network',
    batch: 'google_batch_job',
    backup: 'google_backup_dr_backup_plan',
    iam: 'google_project_iam_member',
    load_balancer: 'google_compute_url_map',
    dns: 'google_dns_managed_zone',
    cdn: 'google_compute_backend_service',
  },
  aws: {
    api_gateway: 'aws_apigatewayv2_api',
    vpc: 'aws_vpc',
    batch: 'aws_batch_job_definition',
    backup: 'aws_backup_vault',
    iam: 'aws_iam_role',
    load_balancer: 'aws_lb',
    dns: 'aws_route53_zone',
    cdn: 'aws_cloudfront_distribution',
  },
  azure: {
    api_gateway: 'azurerm_api_management',
    vpc: 'azurerm_virtual_network',
    batch: 'azurerm_batch_account',
    backup: 'azurerm_backup_policy_vm',
    iam: 'azurerm_role_assignment',
    load_balancer: 'azurerm_lb',
    dns: 'azurerm_dns_zone',
    cdn: 'azurerm_cdn_profile',
  },
};

const PROVIDER_ALIASES: Record<string, CloudProvider> = {
  gcp: 'gcp',
  google: 'gcp',
  'google-cloud': 'gcp',
  googlecloud: 'gcp',
  gce: 'gcp',
  aws: 'aws',
  amazon: 'aws',
  'amazon-web-services': 'aws',
  azure: 'azure',
  az: 'azure',
  microsoft: 'azure',
  azurerm: 'azure',
  'microsoft-azure': 'azure',
};

/** Normalize a free-form provider string to a canonical cloud, or '' if unknown. */
export function normalizeProvider(p?: string): CloudProvider | '' {
  return PROVIDER_ALIASES[(p || '').trim().toLowerCase()] || '';
}

/**
 * Map a service key to a Terraform resource type for the given provider.
 * Resolution order: provider override, flat map, then the same with trailing
 * ``_<suffix>`` segments stripped. Unresolved keys return the honest
 * ``terraform_data`` built-in (resolved=false) rather than a misleading type.
 */
export function resolveResourceType(
  serviceKey: string,
  provider: CloudProvider,
): { type: string; resolved: boolean } {
  const key = (serviceKey || '').toLowerCase();
  const overrides = PROVIDER_OVERRIDES[provider] || {};
  const lookup = (c: string): string | undefined => overrides[c] || TERRAFORM_RESOURCE_MAP[c];

  let hit = lookup(key);
  if (hit) return { type: hit, resolved: true };

  let parts = key.split('_');
  while (parts.length > 1) {
    parts = parts.slice(0, -1);
    hit = lookup(parts.join('_'));
    if (hit) return { type: hit, resolved: true };
  }
  return { type: 'terraform_data', resolved: false };
}

/** Best-effort category for a resolved resource type/key (for file grouping). */
export function inferCategory(typeOrKey: string): TfCategory {
  const t = (typeOrKey || '').toLowerCase();
  const has = (...xs: string[]) => xs.some((x) => t.includes(x));
  if (
    has('vpc', 'network', 'subnet', '_lb', 'lb_', 'load_bal', 'router', 'nat', 'vpn',
      'interconnect', 'transit_gateway', 'application_gateway', 'front_door', 'frontdoor')
  )
    return 'network';
  if (has('dns', 'route53')) return 'dns';
  if (has('kms', 'secret', 'vault', 'waf', 'shield', 'iam', 'role', 'cognito', 'armor', 'firewall'))
    return 'security';
  if (
    has('pubsub', 'sqs', 'sns', 'queue', 'eventhub', 'event_hub', 'servicebus', 'service_bus',
      'kinesis', 'msk', 'eventbridge', 'event_grid', 'eventgrid', 'topic')
  )
    return 'messaging';
  if (
    has('bigquery', 'dataproc', 'dataflow', 'composer', 'athena', 'glue', 'emr', 'redshift',
      'synapse', 'databricks', 'data_factory', 'sagemaker', 'vertex', 'machine_learning',
      'cognitive', 'openai')
  )
    return 'analytics';
  if (
    has('sql', 'dynamodb', 'firestore', 'spanner', 'bigtable', 'storage', 'bucket', 's3', 'rds',
      'aurora', 'documentdb', 'neptune', 'cosmos', 'redis', 'cache', 'memorydb', 'elasticache',
      'efs', 'ebs', 'fsx', 'filestore', 'disk', 'blob', 'database')
  )
    return 'data';
  if (has('monitor', 'logging', 'log_analytics', 'cloudwatch', 'cloudtrail', 'dashboard'))
    return 'monitoring';
  if (
    has('apigee', 'api_gateway', 'apigatewayv2', 'api_management', 'cdn', 'cloudfront', 'eventarc',
      'workflow', 'scheduler', 'tasks', 'deploy', 'build', 'artifact', 'registry', 'certificate')
  )
    return 'integration';
  if (
    has('compute', 'instance', 'vm', 'lambda', 'function', 'ecs', 'eks', 'gke', 'aks', 'run',
      'fargate', 'app_service', 'app_runner', 'apprunner', 'container', 'vmss', 'scale_set',
      'batch', 'app_engine', 'web_app')
  )
    return 'compute';
  return 'other';
}
