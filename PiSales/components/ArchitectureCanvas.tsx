"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ReactFlow,
  Node,
  Edge,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  ConnectionMode,
  Panel,
  Handle,
  Position,
  MarkerType,
  EdgeProps,
  getSmoothStepPath,
  useReactFlow,
} from '@xyflow/react';
import { createPortal } from 'react-dom';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { findLogo } from '@/lib/logoRegistry';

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
  'sqs', 'sns', 'kinesis', 'eventbridge', 'waf', 'shield',
  'cloudwatch', 'cloudtrail', 'secrets_manager', 'kms', 'cognito',
  'route53', 'sagemaker', 'glue', 'athena', 'redshift', 'step_functions',
  'amplify', 'appsync', 'api_gateway',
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

// Extract base service key from a unique key (e.g., "compute_engine_primary" -> "compute_engine")
function extractBaseServiceKey(uniqueKey: string): string {
  const lowerKey = uniqueKey.toLowerCase();
  
  // Sort by length descending to match longer keys first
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
  'persistent_disk_ssd': 'persistent_disk',
  'cloud_iam': 'identity_and_access_management',
  'iam': 'identity_and_access_management',
  'identity_and_access_management': 'identity_and_access_management',
  'cloud_storage': 'cloud_storage',
  'gke': 'google_kubernetes_engine',
  'kubernetes': 'google_kubernetes_engine',
  'cloud_sql': 'cloud_sql',
  'bigquery': 'bigquery',
  'pubsub': 'DataAnalytics-512-color',
  'pub_sub': 'DataAnalytics-512-color',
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
  'bare_metal': 'bare_metal_solution',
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
  // Migration services
  'database_migration': 'database_migration_service',
  'storage_transfer': 'storage_transfer_service',
  // Networking
  'load_balancer': 'cloud_load_balancing',
  'load_balancing': 'cloud_load_balancing',
  'cloud_load_balancer': 'cloud_load_balancing',
  // Additional GCP variants Diana may generate
  'kubernetes_services': 'google_kubernetes_engine',
  'google_kubernetes_engine': 'google_kubernetes_engine',
  'kubernetes_engine': 'google_kubernetes_engine',
  'gke_cluster': 'google_kubernetes_engine',
  'app_engine': 'app_engine',
  'cloud_tpu': 'cloud_tpu',
  'cloud_filestore': 'filestore',
  'filestore': 'filestore',
  'cloud_memorystore': 'memorystore',
  'cloud_bigtable': 'bigtable',
  'cloud_dataproc': 'dataproc',
  'cloud_dataflow': 'dataflow',
  'cloud_endpoints': 'cloud_endpoints',
  'anthos': 'anthos',
  'gke_on_prem': 'gke_on-prem',
  'cloud_generic': 'cloud',
  'container_optimized_os': 'container_optimized_os',
  'cloud_router': 'cloud_router',
  'container_registry': 'container_registry',
  'cloud_deploy': 'cloud_deploy',
  'batch': 'batch',
  'cloud_pubsub': 'pubsub',
  'bare_metal_solutions': 'bare_metal_solutions',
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
  'vpc': 'Virtual-Private-Cloud',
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
  'ecs_service': 'Elastic-Container-Service',
  'ecs_fargate': 'Elastic-Container-Service',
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

// Helper function to get the correct SVG filename for a service key
const getServiceIconPath = (serviceKey: string, provider?: string): string => {
  // First, extract the base service key from suffixed keys like "compute_engine_primary" -> "compute_engine"
  const baseKey = extractBaseServiceKey(serviceKey);
  const lowerKey = baseKey.toLowerCase().replace(/-/g, '_');
  const providerLower = (provider || '').toLowerCase();
  
  // 1. Check if this is an Azure service
  const isAzureService = providerLower === 'azure' || 
    lowerKey.startsWith('azure_') ||
    AZURE_ICON_MAP[lowerKey] !== undefined;
  
  if (isAzureService) {
    const azureIcon = AZURE_ICON_MAP[lowerKey];
    if (azureIcon) {
      return `/logo-cloud/azure/${azureIcon}.svg`;
    }
    // Try general logo registry for Azure
    const generalLogo = findLogo(serviceKey);
    if (generalLogo) return generalLogo;
    return `/logo-cloud/azure/00001-icon-service-Monitor.svg`; // Fallback
  }
  
  // 2. Check if this is an AWS service
  const isAwsService = providerLower === 'aws' || 
    AWS_ICON_MAP[lowerKey] !== undefined ||
    AWS_ICON_MAP[serviceKey.toLowerCase()] !== undefined;
  
  if (isAwsService) {
    const awsIcon = AWS_ICON_MAP[lowerKey] || AWS_ICON_MAP[serviceKey.toLowerCase()] || AWS_ICON_MAP[serviceKey];
    if (awsIcon) {
      return `/logo-cloud/aws/${awsIcon}.svg`;
    }
    return `/logo-cloud/aws/${serviceKey}.svg`;
  }
  
  // 3. Check GCP service icon map
  const gcpMappedKey = SERVICE_ICON_MAP[lowerKey];
  if (gcpMappedKey) {
    return `/logo-cloud/gcp_svg/${gcpMappedKey}.svg`;
  }
  
  // 4. Try the general logo registry (SAP, Oracle, etc.)
  const generalLogo = findLogo(serviceKey);
  if (generalLogo) {
    return generalLogo;
  }
  
  // 5. Fallback to GCP SVG path with original key
  return `/logo-cloud/gcp_svg/${serviceKey}.svg`;
};

// GCP Node interface
export interface GCPNode extends Node {
  id: string;
  type: 'gcpService';
  data: {
    serviceKey: string;
    label: string;
    cluster?: string;
    provider?: 'gcp' | 'aws' | 'azure' | 'external' | string;
    iconPath?: string;
    spec?: string;
  };
  position: { x: number; y: number };
}

// GCP Edge interface
export interface GCPEdge extends Edge {
  id: string;
  source: string;
  target: string;
  label?: string;
  animated?: boolean;
  data?: {
    label?: string;
    message?: string;
  };
}

// Custom Edge with Tooltip
const CustomEdgeWithTooltip = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
  style,
}: EdgeProps) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const { getViewport } = useReactFlow();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [containerRect, setContainerRect] = useState<DOMRect | null>(null);
  
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const edgeData = data as { label?: string; message?: string } | undefined;
  const message = edgeData?.message || edgeData?.label || 'Connection';
  const label = edgeData?.label;

  // Get ReactFlow container position for accurate screen coordinates
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const reactFlowContainer = document.querySelector('.react-flow') as HTMLElement;
      if (reactFlowContainer) {
        const rect = reactFlowContainer.getBoundingClientRect();
        setContainerRect(rect);
      }
    }
  }, [showTooltip, isPinned]);

  // Calculate 'i' icon position in SVG coordinates
  // foreignObject: x = labelX - 10, y = labelY + (label ? 10 : -10), width = 20, height = 20
  const iconCenterX = labelX;
  const iconTopY = labelY + (label ? 10 : -10);

  // Convert SVG coordinates to screen coordinates
  const viewport = getViewport();
  
  // First convert icon position to screen coordinates
  const iconScreenX = containerRect ? (iconCenterX * viewport.zoom) + viewport.x + containerRect.left : 0;
  const iconScreenY = containerRect ? (iconTopY * viewport.zoom) + viewport.y + containerRect.top : 0;
  
  // Then position tooltip directly above icon (8px gap, tooltip is ~70px tall)
  const screenX = iconScreenX;
  const screenY = iconScreenY - 78; // 70px tooltip height + 8px gap

  const handleMouseEnter = () => {
    if (!isPinned) {
      setShowTooltip(true);
    }
  };

  const handleMouseLeave = () => {
    if (!isPinned) {
      setShowTooltip(false);
    }
  };

  const handleIconClick = () => {
    setIsPinned(!isPinned);
    setShowTooltip(!isPinned);
  };

  return (
    <>
      {/* Invisible wider path for easier hover */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{ cursor: 'pointer' }}
      />
      {/* Visible edge path */}
      <path
        id={id}
        d={edgePath}
        fill="none"
        stroke={(style?.stroke as string) || '#4285F4'}
        strokeWidth={(style?.strokeWidth as number) || 2}
        markerEnd={markerEnd as string}
        className="animated"
        style={{ 
          strokeDasharray: 5,
          animation: 'dashdraw 0.5s linear infinite',
        }}
      />
      {/* Label badge on edge */}
      {label && (
        <foreignObject
          x={labelX - 40}
          y={labelY - 12}
          width={80}
          height={24}
          style={{ overflow: 'visible' }}
        >
          <div
            className="bg-white/90 backdrop-blur-sm px-2 py-1 rounded-full text-[10px] font-medium text-gray-600 border border-gray-200 shadow-sm text-center truncate cursor-pointer"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            {String(label)}
          </div>
        </foreignObject>
      )}
      {/* Click indicator */}
      <foreignObject
        x={labelX - 10}
        y={labelY + (label ? 10 : -10)}
        width={20}
        height={20}
        style={{ overflow: 'visible' }}
      >
        <div
          className="w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center cursor-pointer hover:bg-blue-600 transition-colors shadow-md"
          role="button"
          tabIndex={0}
          aria-label="Service information"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onClick={handleIconClick}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
        >
          <span className="text-white text-[10px] font-bold">i</span>
        </div>
      </foreignObject>
      {/* Tooltip - rendered outside SVG using portal for proper z-index */}
      {showTooltip && typeof window !== 'undefined' && createPortal(
        <div
          ref={tooltipRef}
          className="fixed bg-gray-900 text-white text-xs p-3 rounded-lg shadow-2xl max-w-[240px] z-[9999] pointer-events-none"
          style={{
            left: `${screenX - 120}px`, // Center tooltip horizontally on icon (240px / 2 = 120px)
            top: `${screenY}px`, // Position tooltip directly above icon
          }}
        >
          <div className="font-semibold mb-1 text-blue-300">💡 Connection Note</div>
          <div className="text-gray-200 leading-relaxed">{String(message)}</div>
        </div>,
        document.body
      )}
    </>
  );
};

// Props for ArchitectureCanvas
interface ArchitectureCanvasProps {
  nodes: GCPNode[];
  edges: GCPEdge[];
  onNodesChange?: (nodes: GCPNode[]) => void;
  onEdgesChange?: (edges: GCPEdge[]) => void;
  sessionId?: string | null;
}

// Cluster color mapping
const CLUSTER_COLORS: Record<string, string> = {
  'Data Ingestion': '#DBEAFE',      // Blue
  'Data Processing': '#FEF3C7',     // Yellow
  'Data Storage': '#FCE7F3',        // Pink
  'AI & ML': '#D1FAE5',             // Green
  'Analytics': '#F3E8FF',           // Purple
  'Networking': '#E0E7FF',          // Indigo
  'Security': '#FEE2E2',            // Red
  'Monitoring': '#FFEDD5',          // Orange
  'Client Access': '#DBEAFE',       // Blue
  'API Layer': '#E0E7FF',           // Indigo
  'Database': '#D1FAE5',            // Green
  'Database Layer': '#D1FAE5',      // Green
  'Load Balancing': '#DBEAFE',      // Blue
  'default': '#F3F4F6',             // Gray
};

// Custom GCP Service Node Component
const GCPServiceNode = ({ data }: { data: GCPNode['data'] }) => {
  const clusterColor = CLUSTER_COLORS[data.cluster || 'default'] || CLUSTER_COLORS.default;
  
  return (
    <div
      className="flex flex-col items-center justify-center p-4 rounded-xl shadow-lg border border-gray-200 bg-white relative"
      style={{
        width: '120px',
        height: '100px',
      }}
    >
      {/* Connection Handles - invisible but functional */}
      <Handle 
        type="target" 
        position={Position.Left} 
        className="!bg-blue-500 !w-2 !h-2 !border-2 !border-white"
      />
      <Handle 
        type="source" 
        position={Position.Right} 
        className="!bg-blue-500 !w-2 !h-2 !border-2 !border-white"
      />
      
      {/* GCP Icon */}
      <div 
        className="w-12 h-12 mb-2 rounded-lg flex items-center justify-center"
        style={{ backgroundColor: clusterColor }}
      >
        <Image
          src={data.iconPath || getServiceIconPath(data.serviceKey, data.provider)}
          alt={data.label}
          width={32}
          height={32}
          className="object-contain"
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            const prov = (data.provider || '').toLowerCase();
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
      
      {/* Cluster Badge */}
      {data.cluster && (
        <div className="mt-1 text-[9px] text-gray-500">
          {data.cluster}
        </div>
      )}
    </div>
  );
};

// Node types mapping
const nodeTypes = {
  gcpService: GCPServiceNode,
};

// Edge types mapping
const edgeTypes = {
  custom: CustomEdgeWithTooltip,
};

// Dagre layout function
const getLayoutedElements = (nodes: GCPNode[], edges: GCPEdge[], direction = 'LR') => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  
  const nodeWidth = 140;
  const nodeHeight = 100;
  
  dagreGraph.setGraph({ 
    rankdir: direction,
    nodesep: 80,
    ranksep: 120,
    marginx: 50,
    marginy: 50,
  });

  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    if (!nodeWithPosition) {
      return node; // Return original node if position not found
    }
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: nodeWithPosition.y - nodeHeight / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
};

// Main ArchitectureCanvas Component
export default function ArchitectureCanvas({
  nodes: initialNodes,
  edges: initialEdges,
  onNodesChange,
  onEdgesChange,
  sessionId: _sessionId,
}: ArchitectureCanvasProps) {
  
  const router = useRouter();
  
  // Track previous values to avoid unnecessary re-renders
  const prevNodesRef = useRef<string>('');
  const prevEdgesRef = useRef<string>('');
  const layoutTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const [displayNodes, setNodes, handleNodesChange] = useNodesState<GCPNode>([]);
  const [displayEdges, setEdges, handleEdgesChange] = useEdgesState([]);
  
  // Only update when nodes/edges actually change (by content, not reference)
  // Debounced to prevent flickering during rapid updates
  useEffect(() => {
    const nodesKey = JSON.stringify(initialNodes.map(n => n.id).sort((a, b) => String(a).localeCompare(String(b))));
    const edgesKey = JSON.stringify(initialEdges.map(e => `${e.source}-${e.target}`).sort((a, b) => a.localeCompare(b)));
    
    if (nodesKey === prevNodesRef.current && edgesKey === prevEdgesRef.current) {
      return; // No actual change
    }
    
    // Only clear if truly empty and was not empty before
    if (initialNodes.length === 0 && prevNodesRef.current !== '[]') {
      prevNodesRef.current = '[]';
      prevEdgesRef.current = '[]';
      setNodes([]);
      setEdges([]);
      return;
    }
    
    // Skip if empty (don't flicker)
    if (initialNodes.length === 0) {
      return;
    }
    
    // Clear previous timeout to debounce
    if (layoutTimeoutRef.current) {
      clearTimeout(layoutTimeoutRef.current);
    }
    
    // Debounce layout updates to prevent flickering
    layoutTimeoutRef.current = setTimeout(() => {
      prevNodesRef.current = nodesKey;
      prevEdgesRef.current = edgesKey;
      
      const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(initialNodes, initialEdges);
      
      // Style edges with custom type for tooltip support
      const styledEdges = layoutedEdges.map(edge => ({
        ...edge,
        type: 'custom',
        animated: true,
        style: { stroke: '#4285F4', strokeWidth: 2 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#4285F4',
          width: 20,
          height: 20,
        },
      }));
      
      setNodes(layoutedNodes);
      setEdges(styledEdges as any);
    }, 50); // 50ms debounce - fast enough to see real-time building
    
    return () => {
      if (layoutTimeoutRef.current) {
        clearTimeout(layoutTimeoutRef.current);
      }
    };
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  // Update nodes when they change
  const onNodesChangeHandler = useCallback(
    (changes: any) => {
      handleNodesChange(changes);
      if (onNodesChange) {
        onNodesChange(displayNodes as GCPNode[]);
      }
    },
    [handleNodesChange, displayNodes, onNodesChange]
  );

  // Update edges when they change
  const onEdgesChangeHandler = useCallback(
    (changes: any) => {
      handleEdgesChange(changes);
      if (onEdgesChange) {
        onEdgesChange(displayEdges as GCPEdge[]);
      }
    },
    [handleEdgesChange, displayEdges, onEdgesChange]
  );

  // Re-layout button handler
  const onLayout = useCallback(() => {
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      displayNodes as GCPNode[],
      displayEdges as GCPEdge[]
    );
    setNodes(layoutedNodes);
    setEdges(layoutedEdges.map(edge => ({
      ...edge,
      type: 'custom',
      animated: true,
      style: { stroke: '#4285F4', strokeWidth: 2 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: '#4285F4',
        width: 20,
        height: 20,
      },
    })) as any);
  }, [displayNodes, displayEdges, setNodes, setEdges]);

  // Move to Canvas handler - saves architecture and navigates to designer
  const handleMoveToCanvas = useCallback(() => {
    if (displayNodes.length === 0) {
      alert('No architecture to move. Please create some services first.');
      return;
    }

    // Prepare architecture data
    const architectureData = {
      nodes: displayNodes.map(node => ({
        id: node.id,
        type: node.type,
        data: node.data,
        position: node.position,
      })),
      edges: displayEdges.map((edge: any) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: edge.label,
        data: edge.data,
      })),
      timestamp: new Date().toISOString(),
    };

    // Save to localStorage
    localStorage.setItem('dianaArchitecture', JSON.stringify(architectureData));

    // Navigate to designer with load=diana query param
    router.push('/design-architecture/designer?load=diana');
  }, [displayNodes, displayEdges, router]);

  return (
    <div className="w-full h-full bg-[#FAFAFA]">
      <ReactFlow
        nodes={displayNodes}
        edges={displayEdges}
        onNodesChange={onNodesChangeHandler}
        onEdgesChange={onEdgesChangeHandler}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        fitView
        fitViewOptions={{
          padding: 0.2,
          minZoom: 0.5,
          maxZoom: 1.5,
        }}
        minZoom={0.1}
        maxZoom={2}
        defaultEdgeOptions={{
          type: 'custom',
          animated: true,
          style: { stroke: '#4285F4', strokeWidth: 2 },
        }}
        proOptions={{ hideAttribution: true }}
      >
        {/* Background with subtle dots pattern */}
        <Background 
          color="#E5E7EB" 
          gap={20} 
          size={0.5}
        />
        
        {/* Controls for zoom and fit view */}
        <Controls 
          showInteractive={false}
          className="bg-white border border-gray-300 rounded-lg shadow-md"
        />
        
        {/* Top panel with info */}
        <Panel position="top-left" className="bg-white/90 backdrop-blur-sm px-4 py-2 rounded-lg shadow-md border border-gray-200">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-sm font-semibold text-gray-700">
                {displayNodes.length} Services
              </span>
            </div>
            <div className="w-px h-4 bg-gray-300"></div>
            <div className="text-sm text-gray-600">
              {displayEdges.length} Connections
            </div>
            <button
              onClick={onLayout}
              className="ml-4 px-3 py-1 text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
            >
              Re-layout
            </button>
            {displayNodes.length > 0 && (
              <>
                <div className="w-px h-4 bg-gray-300"></div>
                <button
                  onClick={handleMoveToCanvas}
                  className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-sm"
                >
                  Move to Canvas
                  <ArrowRight className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
}
