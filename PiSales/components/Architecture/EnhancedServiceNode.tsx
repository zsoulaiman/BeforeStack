"use client";

import React, { useState, useRef, useEffect } from 'react';
import { Handle, Position } from '@xyflow/react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import { 
  getServiceMetadata,
  getExternalServiceMetadata,
  getCloudServiceMetadata,
  SERVICE_CATEGORIES, 
  COST_TIERS, 
  COMPLIANCE_BADGES,
  BUILD_PHASES
} from '@/lib/serviceMetadata';
import { findLogo } from '@/lib/logoRegistry';
import { Info, DollarSign, Shield, Lightbulb, ExternalLink } from 'lucide-react';

const cloudIconPathCache = new Map<string, string>();

// Known service base keys for extracting base key from suffixed keys
const KNOWN_SERVICE_KEYS = [
  // GCP
  'cloud_cdn', 'cloud_load_balancing', 'compute_engine', 'cloud_run', 'gke',
  'cloud_sql', 'cloud_spanner', 'alloydb', 'bigquery', 'cloud_storage',
  'memorystore', 'pubsub', 'cloud_functions', 'cloud_armor', 'persistent_disk',
  'cloud_monitoring', 'cloud_logging', 'cloud_trace', 'secret_manager',
  'cloud_kms', 'vertex_ai', 'dataflow', 'dataproc', 'cloud_composer',
  'firestore', 'bigtable', 'api_gateway', 'apigee', 'cloud_build',
  'artifact_registry', 'cloud_nat', 'cloud_vpn', 'cloud_interconnect',
  'cloud_scheduler', 'cloud_tasks', 'eventarc', 'workflows',
  // AWS
  'cloudfront', 'elb', 'alb', 'nlb', 'ec2', 'lambda', 'ecs', 'fargate', 'eks',
  'app_runner', 'rds', 'aurora', 'dynamodb', 's3', 'elasticache', 'redis',
  'sqs', 'sns', 'kinesis', 'eventbridge', 'waf', 'shield', 'app_mesh',
  'cloudwatch', 'cloudtrail', 'secrets_manager', 'kms', 'cognito', 'iam',
  'route53', 'sagemaker', 'glue', 'athena', 'redshift', 'step_functions',
  'amplify', 'appsync', 'xray', 'x_ray', 'vpc', 'neptune', 'documentdb', 'mq',
  'ecs_fargate', 'application_load_balancer', 'aws_waf', 'aws_kms',
  'inspector', 'guardduty', 'security_hub', 'config', 'systems_manager',
  'ebs', 'efs', 'ecr', 'batch', 'auto_scaling',
  // Azure
  'azure_cdn', 'azure_front_door', 'azure_lb', 'azure_app_gateway',
  'azure_vm', 'azure_functions', 'azure_app_service', 'azure_container_apps',
  'aks', 'azure_sql', 'cosmos_db', 'azure_mysql', 'azure_postgresql',
  'blob_storage', 'azure_files', 'azure_cache', 'azure_service_bus',
  'azure_event_hub', 'azure_event_grid', 'azure_api_management',
  'azure_waf', 'azure_firewall', 'azure_monitor', 'azure_log_analytics',
  'azure_key_vault', 'azure_ad', 'azure_ml', 'azure_synapse',
  'azure_databricks', 'azure_data_factory',
];

function extractBaseServiceKey(uniqueKey: string): string {
  const lowerKey = uniqueKey.toLowerCase();
  const sortedKeys = [...KNOWN_SERVICE_KEYS].sort((a, b) => b.length - a.length);
  for (const baseKey of sortedKeys) {
    if (lowerKey === baseKey || lowerKey.startsWith(`${baseKey}_`)) {
      return baseKey;
    }
  }
  return uniqueKey;
}

// Service key to SVG filename mapping for GCP services
const SERVICE_ICON_MAP: Record<string, string> = {
  'persistent_disk': 'persistent_disk',
  'cloud_iam': 'identity_and_access_management',
  'iam': 'identity_and_access_management',
  'identity_and_access_management': 'identity_and_access_management',
  'cloud_storage': 'cloud_storage',
  'gke': 'google_kubernetes_engine',
  'kubernetes': 'google_kubernetes_engine',
  'cloud_sql': 'cloud_sql',
  'bigquery': 'bigquery',
  'pubsub': 'pubsub',
  'pub_sub': 'pubsub',
  'cloud_pubsub': 'pubsub',
  'dataflow': 'dataflow',
  'cloud_run': 'cloud_run',
  'cloud_functions': 'cloud_functions',
  'compute_engine': 'compute_engine',
  'vertex_ai': 'ai_platform_unified',
  'vertexai': 'ai_platform_unified',
  'cloud_armor': 'cloud_armor',
  'cloud_cdn': 'cloud_cdn',
  'cloud_dns': 'cloud_dns',
  'cloud_load_balancing': 'cloud_load_balancing',
  'cloud_nat': 'cloud_nat',
  'cloud_vpn': 'cloud_vpn',
  'cloud_interconnect': 'cloud_interconnect',
  'bare_metal': 'bare_metal_solutions',
  'secret_manager': 'secret_manager',
  'kms': 'key_management_service',
  'cloud_kms': 'key_management_service',
  'cloud_monitoring': 'cloud_monitoring',
  'cloud_logging': 'cloud_logging',
  'cloud_trace': 'cloud_trace',
  'cloud_build': 'cloud_build',
  'artifact_registry': 'artifact_registry',
  'firestore': 'firestore',
  'cloud_spanner': 'cloud_spanner',
  'bigtable': 'bigtable',
  'memorystore': 'memorystore',
  'alloydb': 'AlloyDB',
  'cloud_composer': 'cloud_composer',
  'dataproc': 'dataproc',
  'dataplex': 'dataplex',
  'looker': 'Looker',
  'apigee': 'Apigee',
  'dialogflow': 'dialogflow',
  'document_ai': 'document_ai',
  'cloud_scheduler': 'cloud_scheduler',
  'cloud_tasks': 'cloud_tasks',
  'eventarc': 'eventarc',
  'workflows': 'workflows',
  // App Engine
  'app_engine': 'app_engine',
  'cloud_router': 'cloud_router',
  // Container & Kubernetes
  'container_registry': 'container_registry',
  'cloud_deploy': 'cloud_deploy',
  // Data & Analytics
  'datastream': 'datastream',
  'data_catalog': 'data_catalog',
  'data_studio': 'data_studio',
  'data_fusion': 'cloud_data_fusion',
  'cloud_data_fusion': 'cloud_data_fusion',
  // AI/ML
  'automl': 'automl',
  'dialogflow_cx': 'dialogflow_cx',
  'speech_to_text': 'speech-to-text',
  'text_to_speech': 'text-to-speech',
  'vision_ai': 'cloud_vision_api',
  'natural_language': 'cloud_natural_language_api',
  'translation': 'cloud_translation_api',
  // Security
  'security_command_center': 'security_command_center',
  'binary_authorization': 'binary_authorization',
  'identity_platform': 'identity_platform',
  'iap': 'identity-aware_proxy',
  'identity_aware_proxy': 'identity-aware_proxy',
  'web_security_scanner': 'web_security_scanner',
  // Operations
  'error_reporting': 'error_reporting',
  'cloud_profiler': 'profiler',
  'debugger': 'debugger',
  // Migration services
  'database_migration': 'database_migration_service',
  'storage_transfer': 'transfer',
  // Networking
  'load_balancer': 'cloud_load_balancing',
  'load_balancing': 'cloud_load_balancing',
  'cloud_load_balancer': 'cloud_load_balancing',
  'traffic_director': 'traffic_director',
  'network_connectivity_center': 'network_connectivity_center',
  // IoT
  'iot_core': 'iot_core',
  // VMware
  'vmware_engine': 'vmware_engine',
  // Additional GCP variants Diana may generate
  'kubernetes_services': 'google_kubernetes_engine',
  'google_kubernetes_engine': 'google_kubernetes_engine',
  'kubernetes_engine': 'google_kubernetes_engine',
  'gke_cluster': 'google_kubernetes_engine',
  'cloud_tpu': 'cloud_tpu',
  'cloud_gpu': 'gpu',
  'cloud_filestore': 'filestore',
  'filestore': 'filestore',
  'cloud_memorystore': 'memorystore',
  'cloud_bigtable': 'bigtable',
  'cloud_dataproc': 'dataproc',
  'cloud_dataflow': 'dataflow',
  'cloud_endpoints': 'cloud_endpoints',
  'container_optimized_os': 'container_optimized_os',
  'anthos': 'anthos',
  'gke_on_prem': 'gke_on-prem',
  'cloud_generic': 'cloud',
};

// AWS service keys that have icons in /logo-cloud/aws/
const AWS_ICON_MAP: Record<string, string> = {
  'ec2': 'EC2',
  'lambda': 'Lambda',
  's3': 'Simple-Storage-Service',
  's3_assets': 'Simple-Storage-Service',
  's3_backup': 'Simple-Storage-Service',
  's3_storage': 'Simple-Storage-Service',
  's3_static': 'Simple-Storage-Service',
  'rds': 'RDS',
  'rds_mysql': 'RDS',
  'rds_postgres': 'RDS',
  'rds_sql': 'RDS',
  'dynamodb': 'DynamoDB',
  'cloudfront': 'CloudFront',
  'cloudfront_cdn': 'CloudFront',
  'elb': 'Elastic-Load-Balancing',
  'alb': 'Elastic-Load-Balancing',
  'nlb': 'Elastic-Load-Balancing',
  'application_load_balancer': 'Elastic-Load-Balancing',
  'elasticache': 'ElastiCache',
  'elasticache_redis': 'ElastiCache',
  'redis': 'ElastiCache',
  'waf': 'WAF',
  'aws_waf': 'WAF',
  'shield': 'Shield',
  'sagemaker': 'SageMaker',
  'api_gateway': 'API-Gateway',
  'api-gateway': 'API-Gateway',
  'eks': 'Elastic-Kubernetes-Service',
  'eks_cluster': 'Elastic-Kubernetes-Service',
  'elastic_kubernetes_service': 'Elastic-Kubernetes-Service',
  'ecs': 'Elastic-Container-Service',
  'ecs_service': 'Elastic-Container-Service',
  'ecs_fargate': 'Elastic-Container-Service',
  'fargate': 'Fargate',
  'app_runner': 'App-Runner',
  'app-runner': 'App-Runner',
  'aurora': 'Aurora',
  'sns': 'Simple-Notification-Service',
  'sqs': 'Simple-Queue-Service',
  'kinesis': 'Kinesis',
  'eventbridge': 'EventBridge',
  'emr': 'EMR',
  'redshift': 'Redshift',
  'cloudwatch': 'CloudWatch',
  'cloudtrail': 'CloudTrail',
  'secrets_manager': 'Secrets-Manager',
  'kms': 'Key-Management-Service',
  'aws_kms': 'Key-Management-Service',
  'cognito': 'Cognito',
  'iam': 'Identity-and-Access-Management',
  'aws_iam': 'Identity-and-Access-Management',
  'xray': 'X-Ray',
  'x_ray': 'X-Ray',
  'aws_xray': 'X-Ray',
  'batch': 'Batch',
  'auto_scaling': 'Auto-Scaling',
  'auto-scaling': 'Auto-Scaling',
  'route53': 'Route-53',
  'vpc': 'VPC',
  'amplify': 'Amplify',
  'appsync': 'AppSync',
  'athena': 'Athena',
  'glue': 'Glue',
  'step_functions': 'Step-Functions',
  'step-functions': 'Step-Functions',
  // Storage
  'ebs': 'Elastic-Block-Store',
  'ebs_primary': 'Elastic-Block-Store',
  'ebs_standby': 'Elastic-Block-Store',
  'ebs_storage': 'Elastic-Block-Store',
  'elastic_block_store': 'Elastic-Block-Store',
  'efs': 'EFS',
  's3_glacier': 'Simple-Storage-Service-Glacier',
  'backup': 'Backup',
  'aws_backup': 'Backup',
  // Database variants
  'sql_server': 'RDS',
  'sql_server_primary': 'RDS',
  'sql_server_standby': 'RDS',
  'mysql': 'RDS',
  'postgresql': 'RDS',
  'postgres': 'RDS',
  // ECR
  'ecr': 'Elastic-Container-Registry',
  // Beanstalk
  'elastic_beanstalk': 'Elastic-Beanstalk',
  'beanstalk': 'Elastic-Beanstalk',
  // Compute services (ECS/Fargate microservices)
  'user_service': 'Elastic-Container-Service',
  'auth_service': 'Elastic-Container-Service',
  'content_service': 'Elastic-Container-Service',
  'notification_service': 'Elastic-Container-Service',
  'analytics_service': 'Elastic-Container-Service',
  'admin_service': 'Elastic-Container-Service',
  'web_service': 'Elastic-Container-Service',
  'backend_service': 'Elastic-Container-Service',
  'payment_service': 'Elastic-Container-Service',
  'order_service': 'Elastic-Container-Service',
  'search_service': 'Elastic-Container-Service',
  'media_service': 'Elastic-Container-Service',
  'email_service': 'Simple-Email-Service',
  'ses': 'Simple-Email-Service',
  'inspector': 'Inspector',
  'guardduty': 'GuardDuty',
  'config': 'Config',
  'systems_manager': 'Systems-Manager',
  'ssm': 'Systems-Manager',
  'security_hub': 'Security-Hub',
  // Networking & API
  'app_mesh': 'App-Mesh',
  'aws_app_mesh': 'App-Mesh',
  'direct_connect': 'Direct-Connect',
  'transit_gateway': 'Transit-Gateway',
  'privatelink': 'PrivateLink',
  'global_accelerator': 'Global-Accelerator',
  'network_firewall': 'Network-Firewall',
  // Database
  'neptune': 'Neptune',
  'documentdb': 'DocumentDB',
  'keyspaces': 'Keyspaces',
  'timestream': 'Timestream',
  'quantum_ledger': 'Quantum-Ledger-Database',
  'qldb': 'Quantum-Ledger-Database',
  // Messaging & Integration
  'mq': 'MQ',
  'amazon_mq': 'MQ',
  'kafka': 'Managed-Streaming-for-Apache-Kafka',
  'msk': 'Managed-Streaming-for-Apache-Kafka',
  // AI/ML
  'comprehend': 'Comprehend',
  'rekognition': 'Rekognition',
  'textract': 'Textract',
  'polly': 'Polly',
  'transcribe': 'Transcribe',
  'translate': 'Translate',
  'lex': 'Lex',
  'kendra': 'Kendra',
  'personalize': 'Personalize',
  'forecast': 'Forecast',
  // DevOps
  'codepipeline': 'CodePipeline',
  'codebuild': 'CodeBuild',
  'codedeploy': 'CodeDeploy',
  'codecommit': 'CodeCommit',
  // Management
  'cloudformation': 'CloudFormation',
  'organizations': 'Organizations',
  'control_tower': 'Control-Tower',
  'service_catalog': 'Service-Catalog',
  'trusted_advisor': 'Trusted-Advisor',
  // Variants Diana may generate
  'sqs_queue': 'Simple-Queue-Service',
  'sqs_queues': 'Simple-Queue-Service',
  'sns_topic': 'Simple-Notification-Service',
  'sns_topics': 'Simple-Notification-Service',
  'ecs_cluster': 'Elastic-Container-Service',
  'ecs_fargate_cluster': 'Elastic-Container-Service',
  'fargate_cluster': 'Fargate',
  'rds_postgresql': 'RDS',
  'rds_instance': 'RDS',
  's3_bucket': 'Simple-Storage-Service',
  'elasticache_cluster': 'ElastiCache',
  'cloudwatch_logs': 'CloudWatch',
  'cloudwatch_alarms': 'CloudWatch',
  'route_53': 'Route-53',
  'certificate_manager': 'Certificate-Manager',
  'acm': 'Certificate-Manager',
  'lambda_function': 'Lambda',
  'api_gw': 'API-Gateway',
  'apigw': 'API-Gateway',
};

// Azure service keys that have icons in /logo-cloud/azure/
const AZURE_ICON_MAP: Record<string, string> = {
  // Monitoring & Management
  'azure_monitor': '00001-icon-service-Monitor',
  'azure_log_analytics': '00009-icon-service-Log-Analytics-Workspaces',
  'azure_app_insights': '00012-icon-service-Application-Insights',
  'application_insights': '00012-icon-service-Application-Insights',
  'azure_alerts': '00002-icon-service-Alerts',
  'azure_advisor': '00003-icon-service-Advisor',
  'azure_cost': '00004-icon-service-Cost-Management-and-Billing',
  'azure_automation': '00022-icon-service-Automation-Accounts',
  'azure_metrics': '00020-icon-service-Metrics',
  'azure_compliance': '00011-icon-service-Compliance',
  // Networking & CDN  
  'azure_cdn': '00056-icon-service-CDN-Profiles',
  'cdn': '00056-icon-service-CDN-Profiles',
  'azure_front_door': '10073-icon-service-Front-Door-and-CDN-Profiles',
  'front_door': '10073-icon-service-Front-Door-and-CDN-Profiles',
  'front_door_and_cdn_profiles': '10073-icon-service-Front-Door-and-CDN-Profiles',
  // Compute & App Services
  'azure_app_service': '10035-icon-service-App-Services',
  'app_service': '10035-icon-service-App-Services',
  'app_services': '10035-icon-service-App-Services',
  'web_app': '10035-icon-service-App-Services',
  'web_apps': '10035-icon-service-App-Services',
  'frontend_web_app': '10035-icon-service-App-Services',
  'api_web_app': '10035-icon-service-App-Services',
  'webapp': '10035-icon-service-App-Services',
  'azure_container_apps': '10035-icon-service-App-Services',
  'container_apps': '10035-icon-service-App-Services',
  'azure_functions': '10029-icon-service-Function-Apps',
  'functions': '10029-icon-service-Function-Apps',
  'function_apps': '10029-icon-service-Function-Apps',
  'azure_vm': '10021-icon-service-Virtual-Machine',
  'virtual_machines': '10021-icon-service-Virtual-Machine',
  'virtual_machine': '10021-icon-service-Virtual-Machine',
  'vm': '10021-icon-service-Virtual-Machine',
  'azure_virtual_desktop': '00327-icon-service-Azure-Virtual-Desktop',
  // Data & Analytics
  'azure_sql': '10130-icon-service-SQL-Database',
  'sql_database': '10130-icon-service-SQL-Database',
  'azure_synapse': '00036-icon-service-SQL-Data-Warehouses',
  'synapse_analytics': '00036-icon-service-SQL-Data-Warehouses',
  'azure_event_hub': '00039-icon-service-Event-Hubs',
  'event_hubs': '00039-icon-service-Event-Hubs',
  'azure_event_grid': '10206-icon-service-Event-Grid-Topics',
  'event_grid': '10206-icon-service-Event-Grid-Topics',
  'azure_service_bus': '10836-icon-service-Azure-Service-Bus',
  'service_bus': '10836-icon-service-Azure-Service-Bus',
  'azure_stream_analytics': '00042-icon-service-Stream-Analytics-Jobs',
  // AI & ML
  'azure_ml': '10166-icon-service-Machine-Learning',
  'machine_learning': '10166-icon-service-Machine-Learning',
  'azure_databricks': '10787-icon-service-Azure-Databricks',
  'databricks': '10787-icon-service-Azure-Databricks',
  'azure_cognitive': '10162-icon-service-Cognitive-Services',
  'cognitive_services': '10162-icon-service-Cognitive-Services',
  // Security
  'azure_firewall': '10362-icon-service-Web-Application-Firewall-Policies(WAF)',
  'azure_waf': '10362-icon-service-Web-Application-Firewall-Policies(WAF)',
  'waf_policy': '10362-icon-service-Web-Application-Firewall-Policies(WAF)',
  'azure_key_vault': '10245-icon-service-Key-Vaults',
  'key_vault': '10245-icon-service-Key-Vaults',
  'azure_ad': '10222-icon-service-Entra-Domain-Services',
  'azure_active_directory': '10222-icon-service-Entra-Domain-Services',
  'entra_id': '10222-icon-service-Entra-Domain-Services',
  'azure_security': '10241-icon-service-Microsoft-Defender-for-Cloud',
  'defender': '10241-icon-service-Microsoft-Defender-for-Cloud',
  // Storage & Backup
  'azure_recovery': '00017-icon-service-Recovery-Services-Vaults',
  'azure_backup': '00017-icon-service-Recovery-Services-Vaults',
  'blob_storage': '10780-icon-service-Blob-Block',
  'azure_blob': '10780-icon-service-Blob-Block',
  'azure_files': '10838-icon-service-Storage-Azure-Files',
  'azure_storage': '10839-icon-service-Storage-Container',
  'storage_account': '10839-icon-service-Storage-Container',
  // Caching
  'azure_cache': '10137-icon-service-Cache-Redis',
  'azure_redis': '10137-icon-service-Cache-Redis',
  'cache_for_redis': '10137-icon-service-Cache-Redis',
  'azure_cache_for_redis': '10137-icon-service-Cache-Redis',
  'cache_redis': '10137-icon-service-Cache-Redis',
  'redis': '10137-icon-service-Cache-Redis',
  'redis_cache': '10137-icon-service-Cache-Redis',
  // Database
  'cosmos_db': '10121-icon-service-Azure-Cosmos-DB',
  'azure_cosmos_db': '10121-icon-service-Azure-Cosmos-DB',
  'azure_mysql': '10122-icon-service-Azure-Database-MySQL-Server',
  'mysql_server': '10122-icon-service-Azure-Database-MySQL-Server',
  'azure_postgresql': '10131-icon-service-Azure-Database-PostgreSQL-Server',
  'postgresql_server': '10131-icon-service-Azure-Database-PostgreSQL-Server',
  'sql_server': '10132-icon-service-SQL-Server',
  // Load Balancing
  'azure_lb': '10062-icon-service-Load-Balancers',
  'load_balancer': '10062-icon-service-Load-Balancers',
  'load_balancers': '10062-icon-service-Load-Balancers',
  'azure_load_balancer': '10062-icon-service-Load-Balancers',
  'azure_app_gateway': '10076-icon-service-Application-Gateways',
  'application_gateway': '10076-icon-service-Application-Gateways',
  'application_gateways': '10076-icon-service-Application-Gateways',
  'app_gateway': '10076-icon-service-Application-Gateways',
  // Virtual Network
  'virtual_network': '10061-icon-service-Virtual-Networks',
  'vnet': '10061-icon-service-Virtual-Networks',
  'azure_vnet': '10061-icon-service-Virtual-Networks',
  'virtual_networks': '10061-icon-service-Virtual-Networks',
  'virtual_network_gateway': '10063-icon-service-Virtual-Network-Gateways',
  'traffic_manager': '10065-icon-service-Traffic-Manager-Profiles',
  // API Management
  'azure_api_management': '10042-icon-service-API-Management-Services',
  'api_management': '10042-icon-service-API-Management-Services',
  // AKS / Kubernetes
  'aks': '10023-icon-service-Kubernetes-Services',
  'azure_kubernetes': '10023-icon-service-Kubernetes-Services',
  'azure_aks': '10023-icon-service-Kubernetes-Services',
  'kubernetes_services': '10023-icon-service-Kubernetes-Services',
  // Container
  'container_instances': '10104-icon-service-Container-Instances',
  'azure_container_instances': '10104-icon-service-Container-Instances',
  'container_registries': '10105-icon-service-Container-Registries',
  'azure_container_registry': '10105-icon-service-Container-Registries',
  // Storage
  'storage_accounts': '10086-icon-service-Storage-Accounts',
  'azure_storage_account': '10086-icon-service-Storage-Accounts',
  'files': '10801-icon-service-Files',
  'azure_file_shares': '10400-icon-service-Azure-Fileshares',
  'fileshares': '10400-icon-service-Azure-Fileshares',
  'managed_disks': '10032-icon-service-Disks',
  'disks': '10032-icon-service-Disks',
  'azure_disks': '10032-icon-service-Disks',
  // Data Lake
  'data_lake_storage': '10090-icon-service-Data-Lake-Storage-Gen1',
  'data_lake_storage_gen1': '10090-icon-service-Data-Lake-Storage-Gen1',
  'data_lake': '10090-icon-service-Data-Lake-Storage-Gen1',
  'azure_data_lake': '10090-icon-service-Data-Lake-Storage-Gen1',
  'data_lake_analytics': '10143-icon-service-Data-Lake-Analytics',
  // Firewall
  'azure_firewall_instance': '10084-icon-service-Firewalls',
  'firewalls': '10084-icon-service-Firewalls',
  'network_security_group': '10084-icon-service-Firewalls',
  'nsg': '10084-icon-service-Firewalls',
  // Data Factory
  'azure_data_factory': '10126-icon-service-Data-Factories',
  'data_factory': '10126-icon-service-Data-Factories',
  // IoT
  'azure_iot_hub': '10182-icon-service-IoT-Hub',
  'iot_hub': '10182-icon-service-IoT-Hub',
  // DevOps
  'azure_devops': '10261-icon-service-Azure-DevOps',
  'devops': '10261-icon-service-Azure-DevOps',
};

const getServiceIconPath = (serviceKey: string, provider?: string): string => {
  // Extract base service key from suffixed keys like "compute_engine_primary" -> "compute_engine"
  const baseKey = extractBaseServiceKey(serviceKey);
  const lowerKey = baseKey.toLowerCase().replace(/-/g, '_');
  const providerLower = (provider || '').toLowerCase();

  // Per-provider resolvers (return null when the key is not in that provider's map).
  const gcpIcon = (): string | null => {
    const k = SERVICE_ICON_MAP[lowerKey];
    return k ? `/logo-cloud/gcp_svg/${k}.svg` : null;
  };
  const awsIcon = (): string | null => {
    const k = AWS_ICON_MAP[lowerKey] || AWS_ICON_MAP[baseKey.toLowerCase()] || AWS_ICON_MAP[baseKey];
    return k ? `/logo-cloud/aws/${k}.svg` : null;
  };
  const azureIcon = (): string | null => {
    const k = AZURE_ICON_MAP[lowerKey];
    return k ? `/logo-cloud/azure/${k}.svg` : null;
  };

  // 1. Provider is AUTHORITATIVE when explicitly set. A node tagged provider="gcp"
  //    must never resolve to an AWS/Azure icon just because its service key collides
  //    with an AWS/Azure map entry (iam, kms, redis, vpc, api_gateway, postgres…).
  if (providerLower === 'gcp' || providerLower === 'google') {
    return gcpIcon() || findLogo(serviceKey) || `/logo-cloud/gcp_svg/${serviceKey}.svg`;
  }
  if (providerLower === 'aws') {
    return awsIcon() || findLogo(serviceKey) || `/logo-cloud/aws/${serviceKey}.svg`;
  }
  if (providerLower === 'azure') {
    return azureIcon() || findLogo(baseKey) || `/logo-cloud/azure/00001-icon-service-Monitor.svg`;
  }

  // 2. Provider unknown — this is the GCP-first presales/Diana canvas, so prefer a
  //    GCP icon when the key is a known GCP service, then fall back to Azure/AWS for
  //    provider-specific keys (ec2, lambda, cosmos_db…). This keeps multi-cloud
  //    designs working while never mislabeling a known GCP service as AWS/Azure.
  const gcp = gcpIcon();
  if (gcp) return gcp;
  if (lowerKey.startsWith('azure_')) {
    return azureIcon() || `/logo-cloud/azure/00001-icon-service-Monitor.svg`;
  }
  const azure = azureIcon();
  if (azure) return azure;
  const aws = awsIcon();
  if (aws) return aws;

  // 3. General logo registry (SAP, Oracle, etc.), then GCP fallback path.
  return findLogo(serviceKey) || `/logo-cloud/gcp_svg/${serviceKey}.svg`;
};

// Category colors for the node background
type CategoryColorType = { bg: string; border: string; ring: string };
const DEFAULT_CATEGORY_COLOR: CategoryColorType = { bg: '#F3F4F6', border: '#9CA3AF', ring: 'ring-gray-200' };

const CATEGORY_COLORS: Record<string, CategoryColorType> = {
  compute: { bg: '#DBEAFE', border: '#3B82F6', ring: 'ring-blue-200' },
  storage: { bg: '#D1FAE5', border: '#10B981', ring: 'ring-green-200' },
  database: { bg: '#EDE9FE', border: '#8B5CF6', ring: 'ring-purple-200' },
  networking: { bg: '#E0E7FF', border: '#6366F1', ring: 'ring-indigo-200' },
  security: { bg: '#FEE2E2', border: '#EF4444', ring: 'ring-red-200' },
  analytics: { bg: '#FEF3C7', border: '#F59E0B', ring: 'ring-yellow-200' },
  ai_ml: { bg: '#FCE7F3', border: '#EC4899', ring: 'ring-pink-200' },
  devops: { bg: '#CCFBF1', border: '#14B8A6', ring: 'ring-teal-200' },
  monitoring: { bg: '#FFEDD5', border: '#F97316', ring: 'ring-orange-200' },
  messaging: { bg: '#CFFAFE', border: '#06B6D4', ring: 'ring-cyan-200' },
  erp: { bg: '#FEF9C3', border: '#CA8A04', ring: 'ring-yellow-200' },
  crm: { bg: '#E0F2FE', border: '#0284C7', ring: 'ring-sky-200' },
  cloud_provider: { bg: '#F0FDF4', border: '#16A34A', ring: 'ring-green-200' },
  default: DEFAULT_CATEGORY_COLOR,
};

interface EnhancedServiceNodeProps {
  data: {
    serviceKey: string;
    label: string;
    cluster?: string;
    isNew?: boolean; // For animation
    showTooltip?: boolean;
    iconPath?: string;
    cloudIcon?: { path?: string; provider?: string } | null;
    provider?: string;
    spec?: string;
  };
}

export default function EnhancedServiceNode({ data }: EnhancedServiceNodeProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const nodeRef = useRef<HTMLDivElement>(null);
  const [isAnimating, setIsAnimating] = useState(data.isNew ?? true);
  const [resolvedIconPath, setResolvedIconPath] = useState<string | null>(null);

  useEffect(() => {
    const provider = (data.provider || data.cloudIcon?.provider || '').toString().toLowerCase();
    if (data.iconPath || data.cloudIcon?.path) return;
    if (provider !== 'aws' && provider !== 'azure') return;

    const key = data.serviceKey || '';
    if (!key) return;

    const cacheKey = `${provider}:${key}`;
    const cached = cloudIconPathCache.get(cacheKey);
    if (cached) {
      setResolvedIconPath(cached);
      return;
    }

    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/cloud-icons?provider=${provider}&name=${encodeURIComponent(key)}&name_ci=1&limit=1&offset=0`
        );
        if (!res.ok) return;
        const json = await res.json();
        const iconPath = (json?.services?.[0]?.iconPath as string | undefined) || null;
        if (!iconPath) return;
        cloudIconPathCache.set(cacheKey, iconPath);
        if (!cancelled) setResolvedIconPath(iconPath);
      } catch {
        // ignore
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [data.provider, data.cloudIcon?.provider, data.cloudIcon?.path, data.iconPath, data.serviceKey]);
  
  // Check GCP, AWS, Azure, and External services for metadata
  const provider = (data.provider || data.cloudIcon?.provider || '').toString().toLowerCase();
  const gcpMetadata = getServiceMetadata(data.serviceKey);
  const cloudMetadata = getCloudServiceMetadata(data.serviceKey, provider); // AWS/Azure/GCP
  const externalMetadata = getExternalServiceMetadata(data.serviceKey);
  const metadata = cloudMetadata || gcpMetadata || externalMetadata;
  
  // For cloud services, use their category; for external, map to closest category
  const category = metadata ? (SERVICE_CATEGORIES as Record<string, (typeof SERVICE_CATEGORIES)[keyof typeof SERVICE_CATEGORIES]>)[metadata.category] : null;
  const costTier = metadata && 'costTier' in metadata ? COST_TIERS[(metadata as any).costTier as keyof typeof COST_TIERS] : null;
  
  // Get category colors with fallback - always returns a valid color object
  const categoryColors: CategoryColorType = (metadata && CATEGORY_COLORS[metadata.category]) ?? DEFAULT_CATEGORY_COLOR;
  
  // Animation effect for new nodes
  useEffect(() => {
    if (isAnimating) {
      const timer = setTimeout(() => setIsAnimating(false), 1000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isAnimating]);
  
  // Update tooltip position
  const handleMouseEnter = () => {
    if (nodeRef.current && !isDragging) {
      const rect = nodeRef.current.getBoundingClientRect();
      setTooltipPosition({
        x: rect.left + rect.width / 2,
        y: rect.top
      });
      setShowTooltip(true);
    }
  };
  
  // Hide tooltip when dragging starts
  const handleMouseDown = () => {
    setIsDragging(true);
    setShowTooltip(false);
  };
  
  // Reset dragging state when mouse is released
  const handleMouseUp = () => {
    setIsDragging(false);
  };
  
  return (
    <>
      <div
        ref={nodeRef}
        className={`
          relative flex flex-col items-center justify-center p-4 rounded-xl 
          shadow-lg border-2 bg-white transition-all duration-500
          hover:shadow-xl hover:scale-105 cursor-pointer
          ${isAnimating ? 'animate-in zoom-in-50 duration-500' : ''}
          ${categoryColors.ring}
        `}
        style={{
          width: '140px',
          height: '120px',
          borderColor: categoryColors.border,
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => { setShowTooltip(false); setIsDragging(false); }}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
      >
        {/* Connection Handles */}
        <Handle 
          type="target" 
          position={Position.Left} 
          className="!bg-blue-500 !w-3 !h-3 !border-2 !border-white"
        />
        <Handle 
          type="source" 
          position={Position.Right} 
          className="!bg-blue-500 !w-3 !h-3 !border-2 !border-white"
        />
        
        {/* Category indicator */}
        {category && (
          <div 
            className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[9px] font-medium text-white shadow-sm"
            style={{ backgroundColor: categoryColors.border }}
          >
            {category.name}
          </div>
        )}
        
        {/* Cost indicator */}
        {costTier && (
          <div 
            className="absolute -top-2 -right-2 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shadow-sm"
            style={{ backgroundColor: costTier.color, color: 'white' }}
            title={`Cost: ${costTier.label}`}
          >
            {costTier.icon}
          </div>
        )}
        
        {/* Compliance badges */}
        {metadata && metadata.compliance.length > 0 && (
          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex gap-0.5">
            {metadata.compliance.slice(0, 2).map((badge) => {
              const compliance = COMPLIANCE_BADGES[badge];
              return (
                <span
                  key={badge}
                  className="px-1 py-0.5 rounded text-[8px] font-medium text-white shadow-sm"
                  style={{ backgroundColor: compliance.color }}
                  title={compliance.description}
                >
                  {compliance.label}
                </span>
              );
            })}
            {metadata.compliance.length > 2 && (
              <span className="px-1 py-0.5 rounded text-[8px] font-medium bg-gray-500 text-white">
                +{metadata.compliance.length - 2}
              </span>
            )}
          </div>
        )}
        
        {/* GCP Icon */}
        <div 
          className="w-12 h-12 mb-2 rounded-lg flex items-center justify-center transition-transform duration-300 hover:scale-110"
          style={{ backgroundColor: categoryColors.bg }}
        >
          <Image
            src={resolvedIconPath || data.iconPath || data.cloudIcon?.path || getServiceIconPath(data.serviceKey, data.provider || data.cloudIcon?.provider)}
            alt={data.label}
            width={32}
            height={32}
            className="object-contain"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              const prov = (data.provider || data.cloudIcon?.provider || '').toLowerCase();
              target.src = prov === 'aws' 
                ? '/logo-cloud/aws/Cloud-WAN.svg'
                : prov === 'azure'
                ? '/logo-cloud/azure/00001-icon-service-Monitor.svg'
                : '/logo-cloud/gcp_svg/cloud.svg';
            }}
          />
        </div>
        
        {/* Service Label */}
        <div className="text-xs font-semibold text-gray-800 text-center leading-tight">
          {data.label}
        </div>
        
        {/* Info icon */}
        <div className="absolute bottom-2 right-2 text-gray-400 hover:text-blue-500 transition-colors">
          <Info className="w-3 h-3" />
        </div>
      </div>
      
      {/* Tooltip Portal - Cloud Services (GCP/AWS/Azure) */}
      {showTooltip && cloudMetadata && typeof window !== 'undefined' && createPortal(
        <GCPServiceTooltip 
          metadata={cloudMetadata} 
          position={tooltipPosition}
          categoryColors={categoryColors}
          {...(data.spec ? { customSpec: data.spec } : {})}
        />,
        document.body
      )}
      
      {/* Tooltip Portal - External Services (only if no cloud metadata) */}
      {showTooltip && !cloudMetadata && externalMetadata && typeof window !== 'undefined' && createPortal(
        <ExternalServiceTooltip 
          metadata={externalMetadata} 
          position={tooltipPosition}
          categoryColors={categoryColors}
          {...(data.spec ? { customSpec: data.spec } : {})}
        />,
        document.body
      )}
    </>
  );
}

// GCP Service Tooltip
function GCPServiceTooltip({ 
  metadata, 
  position,
  categoryColors,
  customSpec
}: { 
  metadata: NonNullable<ReturnType<typeof getServiceMetadata>>;
  position: { x: number; y: number };
  categoryColors: { bg: string; border: string; ring: string };
  customSpec?: string;
}) {
  const category = SERVICE_CATEGORIES[metadata.category];
  const costTier = COST_TIERS[metadata.costTier];
  const buildPhase = BUILD_PHASES[metadata.buildPhase];
  
  return (
    <div 
      className="fixed z-[9999] w-80 bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200 pointer-events-none"
      style={{
        left: position.x,
        top: position.y,
        transform: 'translate(-50%, -100%) translateY(-15px)',
      }}
    >
      {/* Header */}
      <div 
        className="px-4 py-3 border-b"
        style={{ backgroundColor: categoryColors.bg }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg">{category.icon}</span>
            <div>
              <h3 className="font-semibold text-gray-900">{metadata.name}</h3>
              <p className="text-xs text-gray-600">{category.name}</p>
            </div>
          </div>
          <div 
            className="px-2 py-1 rounded-full text-xs font-medium"
            style={{ backgroundColor: costTier.color + '20', color: costTier.color }}
          >
            <DollarSign className="w-3 h-3 inline mr-0.5" />
            {costTier.label}
          </div>
        </div>
      </div>
      
      {/* Description */}
      <div className="px-4 py-2 border-b border-gray-100">
        <p className="text-sm text-gray-700">{metadata.description}</p>
      </div>

      {customSpec && (
        <div className="px-4 py-2 border-b border-gray-100 bg-indigo-50/50">
          <div className="text-xs font-medium text-indigo-800 mb-1">Design specs</div>
          <div className="text-xs text-indigo-700 leading-relaxed">{customSpec}</div>
        </div>
      )}
      
      {/* Why Use This */}
      <div className="px-4 py-2 border-b border-gray-100 bg-blue-50/50">
        <div className="flex items-start gap-2">
          <Lightbulb className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-xs font-medium text-blue-800 mb-0.5">Why Diana chose this:</p>
            <p className="text-xs text-blue-700">{metadata.whyUse}</p>
          </div>
        </div>
      </div>
      
      {/* Build Phase */}
      <div className="px-4 py-2 border-b border-gray-100 flex items-center gap-2">
        <span className="text-sm">{buildPhase.icon}</span>
        <span className="text-xs text-gray-600">Phase:</span>
        <span 
          className="text-xs font-medium px-2 py-0.5 rounded-full"
          style={{ backgroundColor: buildPhase.color + '20', color: buildPhase.color }}
        >
          {buildPhase.name}
        </span>
      </div>
      
      {/* Compliance */}
      {metadata.compliance.length > 0 && (
        <div className="px-4 py-2 border-b border-gray-100 flex items-center gap-1 flex-wrap">
          <Shield className="w-3 h-3 text-gray-500 mr-1" />
          {metadata.compliance.map((badge) => {
            const compliance = COMPLIANCE_BADGES[badge];
            return (
              <span
                key={badge}
                className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                style={{ backgroundColor: compliance.color + '15', color: compliance.color }}
              >
                {compliance.label}
              </span>
            );
          })}
        </div>
      )}
      
      {/* Best Practice */}
      <div className="px-4 py-2 bg-gray-50">
        <div className="flex items-start gap-1.5">
          <span className="text-green-500 mt-0.5">✓</span>
          <p className="text-xs text-gray-600">{metadata.bestPractices[0]}</p>
        </div>
      </div>
      
      {/* Learn More */}
      {metadata.learnMoreUrl && (
        <div className="px-4 py-2 text-xs text-blue-600 flex items-center gap-1 bg-blue-50/50">
          <ExternalLink className="w-3 h-3" />
          Click to learn more
        </div>
      )}
    </div>
  );
}

// External Service Tooltip (SAP, Oracle, Salesforce, etc.)
function ExternalServiceTooltip({ 
  metadata, 
  position,
  categoryColors,
  customSpec
}: { 
  metadata: NonNullable<ReturnType<typeof getExternalServiceMetadata>>;
  position: { x: number; y: number };
  categoryColors: { bg: string; border: string; ring: string };
  customSpec?: string;
}) {
  const categoryIcons: Record<string, string> = {
    erp: '🏢',
    crm: '👥',
    database: '🗄️',
    messaging: '📨',
    analytics: '📊',
    cloud_provider: '☁️',
    devops: '🔧',
  };
  
  return (
    <div 
      className="fixed z-[9999] w-80 bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200 pointer-events-none"
      style={{
        left: position.x,
        top: position.y,
        transform: 'translate(-50%, -100%) translateY(-15px)',
      }}
    >
      {/* Header */}
      <div 
        className="px-4 py-3 border-b"
        style={{ backgroundColor: categoryColors.bg }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg">{categoryIcons[metadata.category] || '📦'}</span>
            <div>
              <h3 className="font-semibold text-gray-900">{metadata.name}</h3>
              <p className="text-xs text-gray-600">{metadata.vendor}</p>
            </div>
          </div>
          <span className="px-2 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-700">
            External
          </span>
        </div>
      </div>
      
      {/* Description */}
      <div className="px-4 py-2 border-b border-gray-100">
        <p className="text-sm text-gray-700">{metadata.description}</p>
      </div>

      {customSpec && (
        <div className="px-4 py-2 border-b border-gray-100 bg-indigo-50/50">
          <div className="text-xs font-medium text-indigo-800 mb-1">Design specs</div>
          <div className="text-xs text-indigo-700 leading-relaxed">{customSpec}</div>
        </div>
      )}
      
      {/* Use Cases */}
      <div className="px-4 py-2 border-b border-gray-100 bg-blue-50/50">
        <div className="flex items-start gap-2">
          <Lightbulb className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-xs font-medium text-blue-800 mb-1">Common Use Cases:</p>
            <ul className="text-xs text-blue-700 space-y-0.5">
              {metadata.useCases.slice(0, 3).map((useCase, i) => (
                <li key={i}>• {useCase}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      
      {/* Compliance */}
      {metadata.compliance.length > 0 && (
        <div className="px-4 py-2 border-b border-gray-100 flex items-center gap-1 flex-wrap">
          <Shield className="w-3 h-3 text-gray-500 mr-1" />
          {metadata.compliance.map((badge) => {
            const compliance = COMPLIANCE_BADGES[badge];
            return (
              <span
                key={badge}
                className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                style={{ backgroundColor: compliance.color + '15', color: compliance.color }}
              >
                {compliance.label}
              </span>
            );
          })}
        </div>
      )}
      
      {/* Best Practice */}
      <div className="px-4 py-2 bg-gray-50">
        <div className="flex items-start gap-1.5">
          <span className="text-green-500 mt-0.5">✓</span>
          <p className="text-xs text-gray-600">{metadata.bestPractices[0]}</p>
        </div>
      </div>
      
      {/* Learn More */}
      {metadata.learnMoreUrl && (
        <div className="px-4 py-2 text-xs text-blue-600 flex items-center gap-1 bg-blue-50/50">
          <ExternalLink className="w-3 h-3" />
          Click to learn more
        </div>
      )}
    </div>
  );
}
