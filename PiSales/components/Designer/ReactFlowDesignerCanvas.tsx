"use client";

import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Node,
  Edge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  ConnectionMode,
  ConnectionLineType,
  MarkerType,
  EdgeProps,
  useReactFlow,
  Panel,
  Handle,
  Position,
  Connection,
  addEdge,
  NodeResizer,
} from '@xyflow/react';
import { createPortal } from 'react-dom';
import '@xyflow/react/dist/style.css';
import Image from 'next/image';
import CanvasCollaboration from './CanvasCollaboration';
import { 
  Trash2, 
  Copy, 
  Link2, 
  Zap, 
  ArrowRight,
  Database,
  Server,
  HardDrive,
  X,
  Save,
  Undo,
  Redo,
  ZoomIn,
  ZoomOut,
  Maximize,
  Download,
  FileImage,
  Settings,
  Plus,
  Minus,
  ChevronDown,
} from 'lucide-react';
import { 
  getServiceMetadata, 
  getExternalServiceMetadata,
  getCloudServiceMetadata,
  COST_TIERS,
  COMPLIANCE_BADGES,
} from '@/lib/serviceMetadata';
import { findLogo } from '@/lib/logoRegistry';
import { edgeTypes } from './edgeTypes';

// ============================================
// SERVICE CONFIG CONTEXT
// ============================================

interface ServiceConfigContextType {
  studio?: boolean | undefined;
  onOpenServiceConfig?: ((info: {
    serviceId: string;
    serviceKey: string;
    serviceName: string;
    provider?: 'gcp' | 'aws' | 'azure' | 'external';
    iconPath?: string;
    config?: Record<string, any>;
  }) => void) | undefined;
}

const ServiceConfigContext = React.createContext<ServiceConfigContextType>({});

// ============================================
// TYPES
// ============================================

interface DesignerNodeData extends Record<string, unknown> {
  label: string;
  serviceKey?: string;
  cluster?: string;
  provider?: 'gcp' | 'aws' | 'azure' | 'external';
  category?: string;
  iconPath?: string;
  // Shape-specific properties
  shapeId?: string;
  shapeType?: string;
  width?: number;
  height?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  // Style properties from sidebar
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  fillOpacity?: number;
  // Cost tracking properties
  cost?: number | null;
  costStatus?: 'calculated' | 'not_calculated' | 'calculating' | 'error';
  costLastCalculated?: string;
  costErrorMessage?: string;
  config?: Record<string, unknown>;
  configuration?: Record<string, unknown>;
}

type DesignerNode = Node<DesignerNodeData>;

interface DesignerEdge extends Edge {
  type: string;
  data?: {
    label?: string;
    message?: string;
    connectionStyle?: string;
    showTooltip?: boolean;
  };
}

const syncEdgeMarkerColors = (edge: DesignerEdge): DesignerEdge => {
  const styleStroke = (edge.style as any)?.stroke as string | undefined;
  const dataStroke = (edge.data as any)?.strokeColor as string | undefined;
  const effectiveStroke = styleStroke || dataStroke || '#3B82F6';

  const syncMarker = (m: any) => {
    if (!m || typeof m === 'string') return m;
    return { ...m, color: effectiveStroke };
  };

  return {
    ...edge,
    markerEnd: syncMarker(edge.markerEnd),
    markerStart: syncMarker(edge.markerStart),
  };
};

// ============================================
// SERVICE ICON MAPPING
// ============================================

// Known service base keys for extracting base key from suffixed keys
const KNOWN_SERVICE_KEYS = [
  'cloud_cdn', 'cloud_load_balancing', 'compute_engine', 'cloud_run', 'gke',
  'cloud_sql', 'cloud_spanner', 'alloydb', 'bigquery', 'cloud_storage',
  'memorystore', 'pubsub', 'cloud_functions', 'cloud_armor', 'persistent_disk',
  'cloud_monitoring', 'cloud_logging', 'cloud_trace', 'secret_manager',
  'cloud_kms', 'vertex_ai', 'dataflow', 'dataproc', 'cloud_composer',
  'firestore', 'bigtable', 'api_gateway', 'apigee', 'cloud_build',
  'artifact_registry', 'cloud_nat', 'cloud_vpn', 'cloud_interconnect',
  'cloud_scheduler', 'cloud_tasks', 'eventarc', 'workflows',
  'cloudfront', 'elb', 'alb', 'nlb', 'ec2', 'lambda', 'ecs', 'fargate', 'eks',
  'app_runner', 'rds', 'aurora', 'dynamodb', 's3', 'elasticache', 'redis',
  'sqs', 'sns', 'kinesis', 'eventbridge', 'waf', 'shield',
  'cloudwatch', 'cloudtrail', 'secrets_manager', 'kms', 'cognito',
  'route53', 'sagemaker', 'glue', 'athena', 'redshift', 'step_functions',
  'amplify', 'appsync', 'api_gateway',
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

const SERVICE_ICON_MAP: Record<string, string> = {
  'persistent_disk': 'persistent_disk',
  'cloud_iam': 'identity_and_access_management',
  'iam': 'identity_and_access_management',
  'cloud_storage': 'cloud_storage',
  'gke': 'google_kubernetes_engine',
  'kubernetes': 'google_kubernetes_engine',
  'cloud_sql': 'cloud_sql',
  'bigquery': 'bigquery',
  'pubsub': 'DataAnalytics-512-color',
  'dataflow': 'dataflow',
  'cloud_run': 'cloud_run',
  'cloud_functions': 'cloud_functions',
  'compute_engine': 'compute_engine',
  'vertex_ai': 'ai_platform_unified',
  'cloud_armor': 'cloud_armor',
  'cloud_cdn': 'cloud_cdn',
  'cloud_dns': 'cloud_dns',
  'cloud_load_balancing': 'cloud_load_balancing',
  'cloud_nat': 'cloud_nat',
  'cloud_vpn': 'cloud_vpn',
  'secret_manager': 'secret_manager',
  'cloud_monitoring': 'cloud_monitoring',
  'cloud_logging': 'cloud_logging',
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
  'load_balancer': 'cloud_load_balancing',
  'load_balancing': 'cloud_load_balancing',
  'cloud_load_balancer': 'cloud_load_balancing',
  'cloud_interconnect': 'cloud_interconnect',
  'bare_metal': 'bare_metal_solutions',
  'bare_metal_solutions': 'bare_metal_solutions',
  'cloud_trace': 'cloud_trace',
  'pub_sub': 'pubsub',
  'cloud_pubsub': 'pubsub',
  'vertexai': 'ai_platform_unified',
  'kms': 'key_management_service',
  'cloud_kms': 'key_management_service',
  'identity_and_access_management': 'identity_and_access_management',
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
  'devtest_labs': '10264-icon-service-DevTest-Labs',
  'lab_services': '10265-icon-service-Lab-Services',
  'app_configuration': '10219-icon-service-App-Configuration',
  // Sentinel & Security extras
  'azure_sentinel': '10248-icon-service-Azure-Sentinel',
  'sentinel': '10248-icon-service-Azure-Sentinel',
  'conditional_access': '10233-icon-service-Conditional-Access',
  'azure_policy': '10316-icon-service-Policy',
  'managed_identities': '10227-icon-service-Entra-Managed-Identities',
  'azure_info_protection': '10229-icon-service-Azure-Information-Protection',
  // AI extras
  'bot_services': '10165-icon-service-Bot-Services',
  'ml_studio': '10167-icon-service-Machine-Learning-Studio-Workspaces',
  'cognitive_search': '10044-icon-service-Cognitive-Search',
  // Analytics extras
  'hdinsight': '10142-icon-service-HD-Insight-Clusters',
  'analysis_services': '10148-icon-service-Analysis-Services',
  'azure_data_catalog': '10216-icon-service-Azure-Data-Catalog',
  'stream_analytics': '00042-icon-service-Stream-Analytics-Jobs',
  'synapse_analytics': '00606-icon-service-Azure-Synapse-Analytics',
  // Database extras
  'sql_managed_instance': '10136-icon-service-SQL-Managed-Instance',
  'managed_database': '10135-icon-service-Managed-Database',
  'azure_data_explorer': '10145-icon-service-Azure-Data-Explorer-Clusters',
  // Compute extras
  'azure_spring_apps': '10370-icon-service-Azure-Spring-Apps',
  'spring_apps': '10370-icon-service-Azure-Spring-Apps',
  'app_service_plans': '00046-icon-service-App-Service-Plans',
  // Networking extras
  'azure_dns': '10064-icon-service-DNS-Zones',
  'dns_zones': '10064-icon-service-DNS-Zones',
  'virtual_wan': '10353-icon-service-Virtual-WANs',
  'firewall_manager': '00271-icon-service-Azure-Firewall-Manager',
  // IoT extras
  'iot_central': '10184-icon-service-IoT-Central-Applications',
  'iot_edge': '10186-icon-service-IoT-Edge',
  'azure_sphere': '10190-icon-service-Azure-Sphere',
  'azure_maps': '10185-icon-service-Azure-Maps-Accounts',
  // Messaging extras
  'event_grid_domains': '10215-icon-service-Event-Grid-Domains',
  'logic_apps': '10363-icon-service-Logic-Apps-Custom-Connector',
  'relay': '10209-icon-service-Relays',
  // Storage extras
  'azure_fileshares': '10400-icon-service-Azure-Fileshares',
  'storage_queue': '10840-icon-service-Storage-Queue',
  'azure_netapp_files': '10096-icon-service-Azure-NetApp-Files',
  'recovery_vault': '00017-icon-service-Recovery-Services-Vaults',
  // Migrate
  'azure_migrate': '10281-icon-service-Azure-Migrate',
  'blueprints': '00006-icon-service-Blueprints',
  // ── Sidebar-style dash keys (aliases for drag-drop from Cloud Services panel) ──
  'blob_block': '10780-icon-service-Blob-Block',
  'database_mysql_server': '10122-icon-service-Azure-Database-MySQL-Server',
  'database_postgresql_server': '10131-icon-service-Azure-Database-PostgreSQL-Server',
  'cdn_profiles': '00056-icon-service-CDN-Profiles',
  'expressroute_circuits': '10079-icon-service-ExpressRoute-Circuits',
  'api_management_services': '10042-icon-service-API-Management-Services',
  'event_grid_topics': '10206-icon-service-Event-Grid-Topics',
  'data_factories': '10126-icon-service-Data-Factories',
  'key_vaults': '10245-icon-service-Key-Vaults',
  'entra_domain_services': '10222-icon-service-Entra-Domain-Services',
  'microsoft_defender_for_cloud': '10241-icon-service-Microsoft-Defender-for-Cloud',
  'recovery_services_vaults': '00017-icon-service-Recovery-Services-Vaults',
  'hdinsight_clusters': '10142-icon-service-HD-Insight-Clusters',
  'stream_analytics_jobs': '00042-icon-service-Stream-Analytics-Jobs',
  'azure_data_explorer_clusters': '10145-icon-service-Azure-Data-Explorer-Clusters',
  'traffic_manager_profiles': '10065-icon-service-Traffic-Manager-Profiles',
  'virtual_network_gateways': '10063-icon-service-Virtual-Network-Gateways',
  'automation_accounts': '00022-icon-service-Automation-Accounts',
  'web_application_firewall_policies': '10362-icon-service-Web-Application-Firewall-Policies(WAF)',
  'azure_maps_accounts': '10185-icon-service-Azure-Maps-Accounts',
  'iot_central_applications': '10184-icon-service-IoT-Central-Applications',
  'notification_hubs': '10045-icon-service-Notification-Hubs',
  'azure_signalr': '10337-icon-service-SignalR',
  'batch_accounts': '10023-icon-service-Kubernetes-Services',
};

const getServiceIconPath = (serviceKey: string, provider?: string): string => {
  // Extract base service key from suffixed keys like "compute_engine_primary" -> "compute_engine"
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
    const generalLogo = findLogo(baseKey);
    if (generalLogo) return generalLogo;
    return `/logo-cloud/azure/00001-icon-service-Monitor.svg`;
  }
  
  // 2. Check if this is an AWS service
  const isAwsService = providerLower === 'aws' || 
    AWS_ICON_MAP[lowerKey] !== undefined ||
    AWS_ICON_MAP[baseKey.toLowerCase()] !== undefined;
  
  if (isAwsService) {
    const awsIcon = AWS_ICON_MAP[lowerKey] || AWS_ICON_MAP[baseKey.toLowerCase()] || AWS_ICON_MAP[baseKey];
    if (awsIcon) {
      return `/logo-cloud/aws/${awsIcon}.svg`;
    }
    return `/logo-cloud/aws/${baseKey}.svg`;
  }
  
  // 3. Check GCP service icon map
  if (providerLower === 'gcp' || !providerLower) {
    const gcpMappedKey = SERVICE_ICON_MAP[lowerKey];
    if (gcpMappedKey) {
      return `/logo-cloud/gcp_svg/${gcpMappedKey}.svg`;
    }
  }
  
  // 4. Try general logo registry
  const generalLogo = findLogo(serviceKey);
  if (generalLogo) {
    return generalLogo;
  }
  
  // 5. Fallback to GCP SVG path
  return `/logo-cloud/gcp_svg/${serviceKey}.svg`;
};

// ============================================
// CATEGORY COLORS
// ============================================

const CATEGORY_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  // Compute - Blue
  compute: { bg: '#DBEAFE', border: '#3B82F6', text: '#1E40AF' },
  backend: { bg: '#DBEAFE', border: '#3B82F6', text: '#1E40AF' },
  application: { bg: '#DBEAFE', border: '#3B82F6', text: '#1E40AF' },
  // Storage - Green  
  storage: { bg: '#D1FAE5', border: '#10B981', text: '#065F46' },
  // Database/Data - Purple
  database: { bg: '#EDE9FE', border: '#8B5CF6', text: '#5B21B6' },
  data: { bg: '#EDE9FE', border: '#8B5CF6', text: '#5B21B6' },
  // Networking/Frontend - Indigo
  networking: { bg: '#E0E7FF', border: '#6366F1', text: '#3730A3' },
  frontend: { bg: '#E0E7FF', border: '#6366F1', text: '#3730A3' },
  ingress: { bg: '#E0E7FF', border: '#6366F1', text: '#3730A3' },
  // Security - Red
  security: { bg: '#FEE2E2', border: '#EF4444', text: '#991B1B' },
  // Analytics - Amber
  analytics: { bg: '#FEF3C7', border: '#F59E0B', text: '#92400E' },
  // AI/ML - Pink
  ai_ml: { bg: '#FCE7F3', border: '#EC4899', text: '#9D174D' },
  ai: { bg: '#FCE7F3', border: '#EC4899', text: '#9D174D' },
  ml: { bg: '#FCE7F3', border: '#EC4899', text: '#9D174D' },
  // DevOps - Teal
  devops: { bg: '#CCFBF1', border: '#14B8A6', text: '#0F766E' },
  cicd: { bg: '#CCFBF1', border: '#14B8A6', text: '#0F766E' },
  // Monitoring/Observability/Operations - Orange
  monitoring: { bg: '#FFEDD5', border: '#F97316', text: '#C2410C' },
  observability: { bg: '#FFEDD5', border: '#F97316', text: '#C2410C' },
  operations: { bg: '#FFEDD5', border: '#F97316', text: '#C2410C' },
  logging: { bg: '#FFEDD5', border: '#F97316', text: '#C2410C' },
  // Default - Gray
  default: { bg: '#F3F4F6', border: '#9CA3AF', text: '#374151' },
};

// Normalize cluster/category names to match CATEGORY_COLORS keys
const normalizeClusterName = (cluster?: string): string => {
  if (!cluster) return 'default';
  const lower = cluster.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
  // Direct match
  if (CATEGORY_COLORS[lower]) return lower;
  // Alias mappings
  const aliases: Record<string, string> = {
    'front_end': 'frontend',
    'back_end': 'backend',
    'data_layer': 'data',
    'database_layer': 'database',
    'security_layer': 'security',
    'monitoring_layer': 'monitoring',
    'obs': 'observability',
    'ops': 'operations',
  };
  return aliases[lower] || lower;
};

const getCategoryColor = (category?: string) => {
  if (!category) return CATEGORY_COLORS.default;
  const normalized = normalizeClusterName(category);
  return CATEGORY_COLORS[normalized] || CATEGORY_COLORS.default;
};

// ============================================
// ORTHOGONAL PATH CALCULATION
// ============================================

function calculateOrthogonalPath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number
): string {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  
  if (Math.abs(dy) < 50) {
    return `M ${sourceX},${sourceY} L ${targetX},${targetY}`;
  }
  
  if (Math.abs(dx) < 50) {
    return `M ${sourceX},${sourceY} L ${targetX},${targetY}`;
  }
  
  if (dy > 0 && Math.abs(dx) > 50) {
    const midY = sourceY + Math.abs(dy) / 2;
    return `M ${sourceX},${sourceY} L ${sourceX},${midY} L ${targetX},${midY} L ${targetX},${targetY}`;
  }
  
  if (dy < 0 && Math.abs(dx) > 50) {
    const midY = sourceY - Math.abs(dy) / 2;
    return `M ${sourceX},${sourceY} L ${sourceX},${midY} L ${targetX},${midY} L ${targetX},${targetY}`;
  }
  
  const horizontalFirst = Math.abs(dx) > Math.abs(dy);
  
  if (horizontalFirst) {
    const midX = sourceX + dx / 2;
    return `M ${sourceX},${sourceY} L ${midX},${sourceY} L ${midX},${targetY} L ${targetX},${targetY}`;
  } else {
    const midY = sourceY + dy / 2;
    return `M ${sourceX},${sourceY} L ${sourceX},${midY} L ${targetX},${midY} L ${targetX},${targetY}`;
  }
}

function calculateLabelPosition(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number
): { x: number; y: number } {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  
  if (Math.abs(dy) < 50) {
    return { x: (sourceX + targetX) / 2, y: sourceY };
  }
  
  if (Math.abs(dx) < 50) {
    return { x: sourceX, y: (sourceY + targetY) / 2 };
  }
  
  const midY = sourceY + dy / 2;
  return { x: (sourceX + targetX) / 2, y: midY };
}

// ============================================
// CUSTOM EDGE COMPONENT
// ============================================

const CustomDesignerEdge = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  markerEnd,
  markerStart,
  selected,
  style,
  type,
}: EdgeProps) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const { getViewport } = useReactFlow();
  const [containerRect, setContainerRect] = useState<DOMRect | null>(null);
  
  // Calculate edge path based on type - default to straight line
  const calculateEdgePath = () => {
    const edgeType = type || 'straight';
    
    switch (edgeType) {
      case 'smoothstep':
        return calculateOrthogonalPath(sourceX, sourceY, targetX, targetY);
      case 'bezier':
        const controlX1 = sourceX;
        const controlY1 = sourceY + (targetY - sourceY) / 2;
        const controlX2 = targetX;
        const controlY2 = sourceY + (targetY - sourceY) / 2;
        return `M ${sourceX},${sourceY} C ${controlX1},${controlY1} ${controlX2},${controlY2} ${targetX},${targetY}`;
      case 'step':
        const midY = (sourceY + targetY) / 2;
        return `M ${sourceX},${sourceY} L ${sourceX},${midY} L ${targetX},${midY} L ${targetX},${targetY}`;
      case 'straight':
      default:
        return `M ${sourceX},${sourceY} L ${targetX},${targetY}`;
    }
  };
  
  const edgePath = calculateEdgePath();
  const labelPos = calculateLabelPosition(sourceX, sourceY, targetX, targetY);
  const labelX = labelPos.x;
  const labelY = labelPos.y;

  const edgeData = data as { label?: string; message?: string; showTooltip?: boolean } | undefined;
  const message = edgeData?.message || edgeData?.label || 'Connection';
  const label = edgeData?.label;
  const tooltipEnabled = edgeData?.showTooltip !== false; // Default to true if not set
  
  // Get stroke style from props - green when selected for visibility
  const strokeColor = (style as any)?.stroke || (selected ? '#10B981' : '#3B82F6');
  const strokeWidth = (style as any)?.strokeWidth || (selected ? 3 : 2.5);
  // Convert '0', 'none', or empty string to undefined for solid lines
  const rawDasharray = (style as any)?.strokeDasharray;
  const strokeDasharray = (rawDasharray === '0' || rawDasharray === 'none' || rawDasharray === '') ? undefined : rawDasharray;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const reactFlowContainer = document.querySelector('.react-flow') as HTMLElement;
      if (reactFlowContainer) {
        setContainerRect(reactFlowContainer.getBoundingClientRect());
      }
    }
  }, [showTooltip]);

  const viewport = getViewport();
  const iconScreenX = containerRect ? (labelX * viewport.zoom) + viewport.x + containerRect.left : 0;
  const iconScreenY = containerRect ? (labelY * viewport.zoom) + viewport.y + containerRect.top : 0;

  // Determine the actual stroke color - green when selected
  const actualStrokeColor = selected ? '#10B981' : strokeColor;
  const actualStrokeWidth = selected ? strokeWidth + 1 : strokeWidth;

  return (
    <>
      {/* Selection highlight - thick green glow when selected */}
      {selected && (
        <path
          d={edgePath}
          fill="none"
          stroke="#10B981"
          strokeWidth={actualStrokeWidth + 8}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={0.4}
          style={{ pointerEvents: 'none' }}
        />
      )}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        style={{ cursor: 'pointer' }}
      />
      <path
        id={id}
        d={edgePath}
        fill="none"
        stroke={actualStrokeColor}
        strokeWidth={actualStrokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={strokeDasharray}
        markerEnd={markerEnd as string}
        markerStart={markerStart as string}
        style={{ 
          filter: selected ? 'drop-shadow(0 0 6px #10B981)' : 'drop-shadow(0 1px 2px rgba(0,0,0,0.1))'
        }}
      />
      {label && (
        <foreignObject
          x={labelX - 50}
          y={labelY - 12}
          width={100}
          height={24}
          style={{ overflow: 'visible' }}
        >
          <div
            className="bg-white/95 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-medium text-gray-700 border border-gray-200 shadow-sm text-center truncate"
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
          >
            {String(label)}
          </div>
        </foreignObject>
      )}
      {tooltipEnabled && (
        <foreignObject
          x={labelX - 10}
          y={labelY + (label ? 14 : -10)}
          width={20}
          height={20}
          style={{ overflow: 'visible' }}
        >
          <div
            className={`w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-colors shadow-md ${
              selected ? 'bg-purple-500 hover:bg-purple-600' : 'bg-blue-500 hover:bg-blue-600'
            }`}
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
          >
            <span className="text-white text-[10px] font-bold">i</span>
          </div>
        </foreignObject>
      )}
      {tooltipEnabled && showTooltip && typeof window !== 'undefined' && createPortal(
        <div
          className="fixed bg-gray-900 text-white text-xs p-3 rounded-lg shadow-2xl max-w-[240px] z-[9999] pointer-events-none"
          style={{
            left: `${iconScreenX - 120}px`,
            top: `${iconScreenY - 78}px`,
          }}
        >
          <div className="font-semibold mb-1 text-blue-300">💡 Data Flow</div>
          <div className="text-gray-200 leading-relaxed">{String(message)}</div>
        </div>,
        document.body
      )}
    </>
  );
};

// ============================================
// SERVICE CONFIGURATION POPUP
// ============================================

interface ServiceConfig {
  name?: string;
  serviceTier?: string;
  pricingModel?: string;
  totalCost?: string;
  shareableLink?: string;
  [key: string]: string | number | undefined;
}

interface ServiceConfigurationPopupProps {
  serviceKey: string;
  serviceName: string;
  onClose: () => void;
  onSave: (config: ServiceConfig) => void;
  initialConfig?: ServiceConfig;
}

const ServiceConfigurationPopup = ({ 
  serviceKey, 
  serviceName, 
  onClose, 
  onSave,
  initialConfig = {}
}: ServiceConfigurationPopupProps) => {
  const [config, setConfig] = useState<ServiceConfig>(() => {
    const baseConfig: ServiceConfig = {
      name: initialConfig.name || serviceName,
      ...initialConfig
    };
    
    // Set defaults for cloud_armor
    if (serviceKey === 'cloud_armor') {
      if (!baseConfig.serviceTier) baseConfig.serviceTier = 'Standard';
      if (!baseConfig.pricingModel) baseConfig.pricingModel = 'Pay-as-you-go';
      // Standard tier defaults
      if (baseConfig.requestsGloballyScoped === undefined) baseConfig.requestsGloballyScoped = 10;
      if (baseConfig.requestsRegionallyScoped === undefined) baseConfig.requestsRegionallyScoped = 0;
      if (baseConfig.securityPolicies === undefined) baseConfig.securityPolicies = 5;
      if (baseConfig.rules === undefined) baseConfig.rules = 10;
      // Enterprise tier defaults
      if (baseConfig.protectedResources === undefined) baseConfig.protectedResources = 2;
      if (baseConfig.cloudLoadBalancing === undefined) baseConfig.cloudLoadBalancing = 0;
      if (baseConfig.cloudCDN === undefined) baseConfig.cloudCDN = 0;
      if (baseConfig.networkLoadBalancer === undefined) baseConfig.networkLoadBalancer = 0;
    }
    
    // Set defaults for cloud_storage
    if (serviceKey === 'cloud_storage') {
      if (!baseConfig.locationType) baseConfig.locationType = 'Region';
      if (!baseConfig.location) baseConfig.location = 'Iowa (us-central1)';
      if (!baseConfig.location1) baseConfig.location1 = 'Iowa (us-central1)';
      if (!baseConfig.location2) baseConfig.location2 = 'Northern Virginia (us-east4)';
      if (!baseConfig.storageClass) baseConfig.storageClass = 'Standard Storage';
      if (baseConfig.totalStorage === undefined) baseConfig.totalStorage = 5000;
      if (!baseConfig.totalStorageUnit) baseConfig.totalStorageUnit = 'GiB';
      if (baseConfig.monthlyDataWritten === undefined) baseConfig.monthlyDataWritten = 0;
      if (!baseConfig.monthlyDataWrittenUnit) baseConfig.monthlyDataWrittenUnit = 'GiB';
      if (baseConfig.monthlyDataRead === undefined) baseConfig.monthlyDataRead = 0;
      if (!baseConfig.monthlyDataReadUnit) baseConfig.monthlyDataReadUnit = 'GiB';
      if (baseConfig.dataRetrievalAmount === undefined) baseConfig.dataRetrievalAmount = 0;
      if (!baseConfig.dataRetrievalAmountUnit) baseConfig.dataRetrievalAmountUnit = 'GiB';
      if (baseConfig.classAOperations === undefined) baseConfig.classAOperations = 0;
      if (baseConfig.classBOperations === undefined) baseConfig.classBOperations = 0;
      if (!baseConfig.replicationType) baseConfig.replicationType = 'Default replication';
      if (baseConfig.dataTransfer === undefined) baseConfig.dataTransfer = 0;
      if (!baseConfig.dataTransferUnit) baseConfig.dataTransferUnit = 'GiB';
      if (!baseConfig.sourceRegion) baseConfig.sourceRegion = 'North America';
      if (!baseConfig.destinationRegion) baseConfig.destinationRegion = 'North America';
      baseConfig.advancedSettings = 1; // Always ON for Cloud Storage
    }
    
    // Set defaults for pubsub
    if (serviceKey === 'pubsub') {
      if (baseConfig.publishedData === undefined) baseConfig.publishedData = 1;
      if (!baseConfig.messageDeliveryType) baseConfig.messageDeliveryType = 'Basic';
      if (baseConfig.topicRetentionDays === undefined) baseConfig.topicRetentionDays = 0;
      if (baseConfig.subscriptions === undefined) baseConfig.subscriptions = 0;
      if (baseConfig.retainedSubscriptions === undefined) baseConfig.retainedSubscriptions = 0;
      if (baseConfig.retentionWindowDays === undefined) baseConfig.retentionWindowDays = 0;
      if (baseConfig.snapshots === undefined) baseConfig.snapshots = 0;
      if (baseConfig.snapshotRetentionDays === undefined) baseConfig.snapshotRetentionDays = 0;
    }
    
    // Set defaults for cloud_vpn
    if (serviceKey === 'cloud_vpn') {
      if (!baseConfig.region) baseConfig.region = 'Iowa (us-central1)';
      if (baseConfig.tunnels === undefined) baseConfig.tunnels = 2;
    }
    
    // Set defaults for document_ai
    if (serviceKey === 'document_ai') {
      // Service type dropdown
      if (!baseConfig.serviceType) baseConfig.serviceType = 'Document AI Workbench';
      // Document AI Workbench
      if (baseConfig.customExtractor === undefined) baseConfig.customExtractor = 10;
      if (baseConfig.customSplitter === undefined) baseConfig.customSplitter = 0;
      if (baseConfig.customClassifier === undefined) baseConfig.customClassifier = 0;
      if (baseConfig.summarizer === undefined) baseConfig.summarizer = 0;
      if (baseConfig.customProcessors === undefined) baseConfig.customProcessors = 1;
      // General Processors
      if (baseConfig.documentOCR === undefined) baseConfig.documentOCR = 0;
      if (baseConfig.formParser === undefined) baseConfig.formParser = 10;
      if (baseConfig.intelligentDocQuality === undefined) baseConfig.intelligentDocQuality = 0;
      // Identity Processors
      if (baseConfig.franceLicense === undefined) baseConfig.franceLicense = 0;
      if (baseConfig.franceNationalID === undefined) baseConfig.franceNationalID = 0;
      if (baseConfig.francePassport === undefined) baseConfig.francePassport = 0;
      if (baseConfig.usLicense === undefined) baseConfig.usLicense = 0;
      if (baseConfig.usPassport === undefined) baseConfig.usPassport = 1;
      // Lending Processors
      if (baseConfig.parser1040 === undefined) baseConfig.parser1040 = 0;
      if (baseConfig.parser1120 === undefined) baseConfig.parser1120 = 0;
      if (baseConfig.parser1120S === undefined) baseConfig.parser1120S = 0;
      if (baseConfig.bankStatement === undefined) baseConfig.bankStatement = 1;
      if (baseConfig.mortgageStatement === undefined) baseConfig.mortgageStatement = 0;
      if (baseConfig.paySlip === undefined) baseConfig.paySlip = 0;
      if (baseConfig.ssa1099 === undefined) baseConfig.ssa1099 = 0;
      if (baseConfig.w2Parser === undefined) baseConfig.w2Parser = 0;
      if (baseConfig.w9Parser === undefined) baseConfig.w9Parser = 0;
      if (baseConfig.lendingSplitter === undefined) baseConfig.lendingSplitter = 0;
      // Procurement Processors
      if (baseConfig.invoiceParser === undefined) baseConfig.invoiceParser = 100;
      if (baseConfig.expenseParser === undefined) baseConfig.expenseParser = 0;
      if (baseConfig.utilityParser === undefined) baseConfig.utilityParser = 0;
      if (baseConfig.procurementSplitter === undefined) baseConfig.procurementSplitter = 0;
      // Warehouse
      if (baseConfig.documentsIndexed === undefined) baseConfig.documentsIndexed = 50;
      if (baseConfig.apiCalls === undefined) baseConfig.apiCalls = 200;
    }

    if (serviceKey === 'compute_engine') {
      if (!baseConfig.serviceType) baseConfig.serviceType = 'Instances';
      if (!baseConfig.region) baseConfig.region = 'Iowa (us-central1)';
      if (!baseConfig.operatingSystemSoftware) baseConfig.operatingSystemSoftware = 'Free: Debian, CentOS, CoreOS, Ubuntu or BYOL (Bring Your Own License)';
      if (!baseConfig.provisioningModel) baseConfig.provisioningModel = 'Regular';
      if (!baseConfig.machineTypeFamily) baseConfig.machineTypeFamily = 'General Purpose';
      if (!baseConfig.series) baseConfig.series = 'N4';
      if (!baseConfig.machineType) baseConfig.machineType = 'n4-standard-2';
      if (!baseConfig.threadsPerCore) baseConfig.threadsPerCore = '2 threads per core';
      if (!baseConfig.bootDiskType) baseConfig.bootDiskType = 'Hyperdisk Balanced';
      if (!baseConfig.committedUseDiscount) baseConfig.committedUseDiscount = 'None';

      if (baseConfig.numberOfInstances === undefined) baseConfig.numberOfInstances = 1;
      if (baseConfig.totalInstanceUsageTime === undefined) baseConfig.totalInstanceUsageTime = 730;
      if (!baseConfig.totalInstanceUsageTimeUnit) baseConfig.totalInstanceUsageTimeUnit = 'hours';
      if (!baseConfig.totalInstanceUsageTimePeriod) baseConfig.totalInstanceUsageTimePeriod = 'per month';
      if (baseConfig.specifyUsageTimeForEachInstance === undefined) baseConfig.specifyUsageTimeForEachInstance = 0;
      if (baseConfig.instancesEphemeralPublicIp === undefined) baseConfig.instancesEphemeralPublicIp = 0;
      if (baseConfig.instancesStaticPublicIp === undefined) baseConfig.instancesStaticPublicIp = 0;
      if (baseConfig.bootDiskSizeGib === undefined) baseConfig.bootDiskSizeGib = 10;

      baseConfig.advancedSettings = 1;
    }

    if (serviceKey === 'cloud_sql_mysql' || serviceKey === 'cloud_sql_postgres' || serviceKey === 'cloud_sql_sqlserver') {
      if (!baseConfig.region) baseConfig.region = 'Iowa (us-central1)';
      if (!baseConfig.cloudSqlMachine) baseConfig.cloudSqlMachine = 'General purpose';
      if (!baseConfig.sqlInstanceType) baseConfig.sqlInstanceType = serviceKey === 'cloud_sql_postgres' ? 'db-standard-2' : 'db-standard-4';
      if (baseConfig.instanceCount === undefined) baseConfig.instanceCount = 1;
      if (baseConfig.usageTime === undefined) baseConfig.usageTime = 730;
      if (!baseConfig.timeUnit) baseConfig.timeUnit = 'hours';
      if (!baseConfig.timePeriod) baseConfig.timePeriod = 'per month';
      if (!baseConfig.committedUseDiscount) baseConfig.committedUseDiscount = 'None';
      if (baseConfig.highAvailability === undefined) baseConfig.highAvailability = 0;
      if (baseConfig.specifyUsageTimeForEachInstance === undefined) baseConfig.specifyUsageTimeForEachInstance = 0;
      if (!baseConfig.storageType) baseConfig.storageType = 'SSD';
      if (baseConfig.vcpu === undefined) baseConfig.vcpu = 1;
      if (baseConfig.memoryGiB === undefined) baseConfig.memoryGiB = 4;
      if (!baseConfig.hyperdiskStorageType) baseConfig.hyperdiskStorageType = 'Hyperdisk Balanced';
      if (baseConfig.hyperdiskCapacityGiB === undefined) baseConfig.hyperdiskCapacityGiB = 100;
      if (baseConfig.hyperdiskIops === undefined) baseConfig.hyperdiskIops = 3000;
      if (baseConfig.hyperdiskThroughputMiBs === undefined) baseConfig.hyperdiskThroughputMiBs = 140;
      if (baseConfig.storageGiB === undefined) baseConfig.storageGiB = 100;
      if (baseConfig.backupGiB === undefined) baseConfig.backupGiB = 0;
      if (serviceKey === 'cloud_sql_sqlserver') {
        if (!baseConfig.databaseVersion) baseConfig.databaseVersion = 'SQL Server 2017 / 2019 / 2022 Standard';
        if (!baseConfig.threadsPerCore) baseConfig.threadsPerCore = '2 threads per core';
      }
      baseConfig.advancedSettings = 1;
    }

    if (serviceKey === 'cloud_load_balancing') {
      if (!baseConfig.loadBalancerScope) baseConfig.loadBalancerScope = 'Regional';
      if (!baseConfig.region) baseConfig.region = 'Iowa (us-central1)';
      if (baseConfig.forwardingRules === undefined) baseConfig.forwardingRules = 5;
      if (baseConfig.inboundData === undefined) baseConfig.inboundData = 100;
      if (!baseConfig.inboundDataUnit) baseConfig.inboundDataUnit = 'GiB';
      if (baseConfig.outboundData === undefined) baseConfig.outboundData = 100;
      if (!baseConfig.outboundDataUnit) baseConfig.outboundDataUnit = 'GiB';

      if (!baseConfig.internalAlbRegion) baseConfig.internalAlbRegion = 'Iowa (us-central1)';
      if (baseConfig.proxyInstances === undefined) baseConfig.proxyInstances = 0;
      if (baseConfig.dataProcessed === undefined) baseConfig.dataProcessed = 0;
      if (!baseConfig.dataProcessedUnit) baseConfig.dataProcessedUnit = 'GiB';
    }

    // Set defaults for bigquery
    if (serviceKey === 'bigquery') {
      if (!baseConfig.serviceType) baseConfig.serviceType = 'Editions';
      if (!baseConfig.locationType) baseConfig.locationType = 'Region';
      if (!baseConfig.location) baseConfig.location = 'Iowa (us-central1)';

      // Editions
      if (!baseConfig.edition) baseConfig.edition = 'Enterprise';
      if (!baseConfig.maximumSlots) baseConfig.maximumSlots = 'Medium (200 slots)';
      if (baseConfig.baselineSlots === undefined) baseConfig.baselineSlots = 100;
      if (!baseConfig.commitment) baseConfig.commitment = 'None';
      if (baseConfig.slotCommitments === undefined) baseConfig.slotCommitments = 100;
      if (baseConfig.autoscaleUtilization === undefined) baseConfig.autoscaleUtilization = 50;

      // On-Demand
      if (baseConfig.amountDataQueried === undefined) baseConfig.amountDataQueried = 10;
      if (!baseConfig.amountDataQueriedUnit) baseConfig.amountDataQueriedUnit = 'TiB';

      // BigQuery ML
      if (!baseConfig.modelType) baseConfig.modelType = 'Logistic Regression';
      if (baseConfig.amountProcessed === undefined) baseConfig.amountProcessed = 5;
      if (baseConfig.prediction === undefined) baseConfig.prediction = 0;
      if (baseConfig.inspection === undefined) baseConfig.inspection = 0;
      if (baseConfig.evaluation === undefined) baseConfig.evaluation = 5;
      if (!baseConfig.amountProcessedUnit) baseConfig.amountProcessedUnit = 'TiB';
      if (!baseConfig.predictionUnit) baseConfig.predictionUnit = 'TiB';
      if (!baseConfig.inspectionUnit) baseConfig.inspectionUnit = 'TiB';
      if (!baseConfig.evaluationUnit) baseConfig.evaluationUnit = 'TiB';

      // BI Engine
      if (baseConfig.memoryCapacity === undefined) baseConfig.memoryCapacity = 100;
      if (!baseConfig.memoryCapacityUnit) baseConfig.memoryCapacityUnit = 'GiB';

      // Storage pricing
      if (baseConfig.activeLogicalStorage === undefined) baseConfig.activeLogicalStorage = 20;
      if (baseConfig.longTermLogicalStorage === undefined) baseConfig.longTermLogicalStorage = 0;
      if (baseConfig.activePhysicalStorage === undefined) baseConfig.activePhysicalStorage = 0;
      if (baseConfig.longTermPhysicalStorage === undefined) baseConfig.longTermPhysicalStorage = 0;
      if (baseConfig.streamingInserts === undefined) baseConfig.streamingInserts = 0;
      if (baseConfig.streamingReads === undefined) baseConfig.streamingReads = 0;
      if (baseConfig.storageWriteApi === undefined) baseConfig.storageWriteApi = 0;

      if (!baseConfig.activeLogicalStorageUnit) baseConfig.activeLogicalStorageUnit = 'TiB';
      if (!baseConfig.longTermLogicalStorageUnit) baseConfig.longTermLogicalStorageUnit = 'GiB';
      if (!baseConfig.activePhysicalStorageUnit) baseConfig.activePhysicalStorageUnit = 'GiB';
      if (!baseConfig.longTermPhysicalStorageUnit) baseConfig.longTermPhysicalStorageUnit = 'GiB';
      if (!baseConfig.streamingInsertsUnit) baseConfig.streamingInsertsUnit = 'GiB';
      if (!baseConfig.streamingReadsUnit) baseConfig.streamingReadsUnit = 'GiB';
      if (!baseConfig.storageWriteApiUnit) baseConfig.storageWriteApiUnit = 'GiB';

      baseConfig.advancedSettings = 1;
    }
    
    return baseConfig;
  });

  const [isCalculating, setIsCalculating] = useState(false);
  const [wsConnectionStatus, setWsConnectionStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [wsConnectionError, setWsConnectionError] = useState<string | null>(null);
  const [costResult, setCostResult] = useState<{
    totalCost: string;
    shareableLink: string;
  } | null>(initialConfig.totalCost ? {
    totalCost: initialConfig.totalCost as string,
    shareableLink: initialConfig.shareableLink as string || ''
  } : null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsPortRef = useRef<string | null>(null);
  const isConnecting = useRef(false);
  const hasSyncedRef = useRef(false);
  const wsReadyRef = useRef(false);
  const wsConnectPromiseRef = useRef<Promise<WebSocket> | null>(null);
  const calcTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Helper to get WebSocket endpoint for unified calculator service
  const getWsEndpoint = useCallback(() => {
    return null;
    const pathMap: Record<string, string> = {
      'cloud_armor': '/ws/cloud-armor',
      'cloud_storage': '/ws/cloud-storage',
      'pubsub': '/ws/pub-sub',
      'cloud_vpn': '/ws/cloud-vpn',
      'document_ai': '/ws/document-ai',
      'bigquery': '/ws/bigquery',
      'compute_engine': '/ws/compute-engine',
      'cloud_load_balancing': '/ws/cloud-load-balancing',
      'cloud_sql_mysql': '/ws/cloud-sql',
      'cloud_sql_postgres': '/ws/cloud-sql',
      'cloud_sql_sqlserver': '/ws/cloud-sql',
    };
    const path = pathMap[serviceKey];
    return path ? { port: 3001, path } : null;
  }, [serviceKey]);

  // Create WebSocket connection and return promise that resolves when ready
  const ensureWebSocket = useCallback((): Promise<WebSocket> => {
    const endpoint = getWsEndpoint();
    if (!endpoint) {
      return Promise.reject(new Error('Service does not support calculator'));
    }
    const { port: wsPort, path: wsPath } = endpoint;

    // IMPORTANT: If already connected and ready, return existing WebSocket immediately
    if (
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN &&
      wsReadyRef.current
    ) {
      console.log('✅ Reusing existing WebSocket connection');
      return Promise.resolve(wsRef.current);
    }

    // If connection is in progress, return that promise
    if (wsConnectPromiseRef.current) {
      console.log('⏳ Connection in progress, waiting...');
      return wsConnectPromiseRef.current;
    }

    const connectPromise = new Promise<WebSocket>((resolve, reject) => {
      let settled = false;
      const safeResolve = (ws: WebSocket) => {
        if (settled) return;
        settled = true;
        resolve(ws);
      };
      const safeReject = (err: Error) => {
        if (settled) return;
        settled = true;
        wsConnectPromiseRef.current = null;
        reject(err);
      };

      // Close existing connection if any
      if (wsRef.current) {
        try { wsRef.current.close(); } catch {}
        wsRef.current = null;
        wsPortRef.current = null;
        wsReadyRef.current = false;
      }

      console.log(`🔗 Opening NEW WebSocket for ${serviceKey} on port ${wsPort}${wsPath}...`);
      setWsConnectionStatus('connecting');
      setWsConnectionError(null);

      const isLocalDev = typeof window !== 'undefined' && window.location.port === '3000';
      const wsUrl = isLocalDev
        ? `ws://localhost:${wsPort}${wsPath}`
        : `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}${wsPath}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      wsPortRef.current = String(wsPort);
      wsReadyRef.current = false;

      const readyTimeout = setTimeout(() => {
        if (wsRef.current === ws && !wsReadyRef.current) {
          try { ws.close(); } catch {}
          setWsConnectionStatus('error');
          setWsConnectionError('Calculator did not become ready in time. Please retry.');
        }
        safeReject(new Error('Calculator ready timeout'));
      }, 60000);

      ws.onopen = () => {
        console.log('WebSocket connected');
        hasSyncedRef.current = false;
        setWsConnectionStatus('connected');
        setWsConnectionError(null);
        // Do not resolve here — wait for backend { type: 'ready' }
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('📨 WebSocket message received:', data.type, data);
        
        if (data.type === 'result') {
          console.log('✅ RESULT RECEIVED! Setting cost result:', data.totalCost, data.shareableLink);
          setCostResult({
            totalCost: data.totalCost || 'Calculating...',
            shareableLink: data.shareableLink || ''
          });
          setIsCalculating(false);
          if (calcTimeoutRef.current) {
            clearTimeout(calcTimeoutRef.current);
            calcTimeoutRef.current = null;
          }
        } else if (data.type === 'status') {
          console.log('ℹ️ Status:', data.message);
        } else if (data.type === 'ready') {
          console.log('✅ Calculator ready for:', data.calculatorType);
          wsReadyRef.current = true;
          setWsConnectionStatus('connected');
          clearTimeout(readyTimeout);
          safeResolve(ws);
        } else if (data.type === 'error') {
          console.warn('❌ Calculator error:', data.message);
          setIsCalculating(false);
          setWsConnectionStatus('error');
          setWsConnectionError(String(data.message || 'Unknown calculator error'));
          if (calcTimeoutRef.current) {
            clearTimeout(calcTimeoutRef.current);
            calcTimeoutRef.current = null;
          }
          clearTimeout(readyTimeout);
          safeReject(new Error(String(data.message || 'Calculator error')));
        }
      };

      ws.onerror = () => {
        console.warn('WebSocket error');
        setWsConnectionStatus('error');
        setWsConnectionError(`Calculator not reachable on port ${wsPort}. Make sure the service is running.`);
        if (calcTimeoutRef.current) {
          clearTimeout(calcTimeoutRef.current);
          calcTimeoutRef.current = null;
        }
        clearTimeout(readyTimeout);
        safeReject(new Error('WebSocket connection failed'));
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        if (wsRef.current === ws) {
          wsRef.current = null;
          wsPortRef.current = null;
          wsReadyRef.current = false;
          setWsConnectionStatus('idle');
        }
        // If a calculation is in-flight, stop spinner and surface error
        if (calcTimeoutRef.current) {
          setIsCalculating(false);
          setWsConnectionStatus('error');
          setWsConnectionError('Calculator connection closed. Please retry.');
          clearTimeout(calcTimeoutRef.current);
          calcTimeoutRef.current = null;
        }
        clearTimeout(readyTimeout);
        safeReject(new Error('WebSocket closed'));
      };
    });

    wsConnectPromiseRef.current = connectPromise;
    return connectPromise;
  }, [serviceKey, getWsEndpoint]);

  // Open WebSocket ONCE when popup mounts, close when it unmounts
  // This opens the Chrome browser when Settings popup opens and closes it when popup closes
  useEffect(() => {
    let isMounted = true;
    
    const endpoint = getWsEndpoint();
    if (!endpoint) return;

    console.log('🚀 Settings popup MOUNTED - opening calculator browser...');
    
    // Open WebSocket connection immediately (this opens the Chrome browser)
    const openConnection = async () => {
      try {
        await ensureWebSocket();
        if (isMounted) {
          console.log('✅ Calculator browser opened and ready');
        }
      } catch (err) {
        if (isMounted) {
          console.warn('❌ Failed to open calculator:', err);
        }
      }
    };
    
    openConnection();

    // Cleanup: close WebSocket when popup unmounts (this closes the Chrome browser)
    return () => {
      isMounted = false;
      console.log('🔒 Settings popup UNMOUNTING - closing calculator browser...');
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
        wsRef.current = null;
        wsPortRef.current = null;
        wsReadyRef.current = false;
      }
      if (calcTimeoutRef.current) {
        clearTimeout(calcTimeoutRef.current);
        calcTimeoutRef.current = null;
      }
      wsConnectPromiseRef.current = null;
      setWsConnectionStatus('idle');
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceKey]);

  // Calculate cost - sends quickUpdate via WebSocket
  const handleCalculateCost = async () => {
    console.log('🔵 Calculate Cost clicked');
    console.log('🔵 serviceKey:', serviceKey);
    
    const endpoint = getWsEndpoint();
    if (!endpoint) {
      console.log('❌ Service does not support calculator');
      return;
    }
    
    setIsCalculating(true);
    setCostResult(null);
    
    let ws: WebSocket;
    try {
      ws = await ensureWebSocket();
      console.log('✅ WebSocket ready, preparing fields...');
    } catch (err) {
      console.warn('❌ Failed to connect:', err);
      setIsCalculating(false);
      return;
    }
    
    const isCloudArmor = serviceKey === 'cloud_armor';
    const isCloudStorage = serviceKey === 'cloud_storage';
    const isPubSub = serviceKey === 'pubsub';
    const isCloudVPN = serviceKey === 'cloud_vpn';
    const isDocumentAI = serviceKey === 'document_ai';
    const isBigQuery = serviceKey === 'bigquery';
    const isComputeEngine = serviceKey === 'compute_engine';
    const isCloudLoadBalancing = serviceKey === 'cloud_load_balancing';
    const isCloudSqlMySql = serviceKey === 'cloud_sql_mysql';
    const isCloudSqlPostgres = serviceKey === 'cloud_sql_postgres';
    const isCloudSqlSqlServer = serviceKey === 'cloud_sql_sqlserver';
    
    const fields: Record<string, string | number> = {};
    
    if (isCloudArmor) {
      const isEnterprise = config.serviceTier === 'Cloud Armor Enterprise';
      fields.serviceTier = config.serviceTier as string;
      
      if (isEnterprise) {
        fields.pricingModel = (config.pricingModel as string) || 'Pay-as-you-go';
        fields.protectedResources = (config.protectedResources as number) || 0;
        fields.cloudLoadBalancing = (config.cloudLoadBalancing as number) || 0;
        fields.cloudCDN = (config.cloudCDN as number) || 0;
        fields.networkLoadBalancer = (config.networkLoadBalancer as number) || 0;
      } else {
        fields.globalRequests = (config.requestsGloballyScoped as number) || 0;
        fields.regionalRequests = (config.requestsRegionallyScoped as number) || 0;
        fields.securityPolicies = (config.securityPolicies as number) || 0;
        fields.rules = (config.rules as number) || 0;
      }
    } else if (isCloudStorage) {
      const locationType = (config.locationType as string) || 'Region';
      fields.locationType = locationType;
      fields.storageClass = (config.storageClass as string) || 'Standard Storage';
      fields.totalStorage = (config.totalStorage as number) || 5000;
      fields.totalStorageUnit = (config.totalStorageUnit as string) || 'GiB';
      
      // Location fields based on location type
      if (locationType === 'Dual-region (configurable)') {
        fields.location1 = (config.location1 as string) || 'Iowa (us-central1)';
        fields.location2 = (config.location2 as string) || 'Northern Virginia (us-east4)';
      } else {
        fields.location = (config.location as string) || 'Iowa (us-central1)';
      }
      
      // Monthly data written - for Multi-region and Dual-region
      if (locationType === 'Multi-region' || locationType.startsWith('Dual-region')) {
        fields.monthlyDataWritten = (config.monthlyDataWritten as number) || 0;
        fields.monthlyDataWrittenUnit = (config.monthlyDataWrittenUnit as string) || 'GiB';
      }
      
      // Monthly data read - for Multi-region only
      if (locationType === 'Multi-region') {
        fields.monthlyDataRead = (config.monthlyDataRead as number) || 0;
        fields.monthlyDataReadUnit = (config.monthlyDataReadUnit as string) || 'GiB';
      }

      // Data retrieval amount - appears for non-Standard storage classes
      if (((config.storageClass as string) || 'Standard Storage') !== 'Standard Storage') {
        fields.dataRetrievalAmount = (config.dataRetrievalAmount as number) || 0;
        fields.dataRetrievalAmountUnit = (config.dataRetrievalAmountUnit as string) || 'GiB';
      }
      
      // Replication type - for Dual-region only
      if (locationType.startsWith('Dual-region')) {
        fields.replicationType = (config.replicationType as string) || 'Default replication';
      }
      
      // Advanced settings fields
      if (config.advancedSettings) {
        fields.classAOperations = (config.classAOperations as number) || 0;
        fields.classBOperations = (config.classBOperations as number) || 0;
      }
      
      fields.dataTransfer = (config.dataTransfer as number) || 0;
      fields.dataTransferUnit = (config.dataTransferUnit as string) || 'GiB';
      fields.sourceRegion = (config.sourceRegion as string) || 'North America';
      fields.destinationRegion = (config.destinationRegion as string) || 'North America';
    } else if (isPubSub) {
      fields.publishedData = (config.publishedData as number) || 1;
      fields.messageDeliveryType = (config.messageDeliveryType as string) || 'Basic';
      fields.topicRetentionDays = (config.topicRetentionDays as number) || 0;
      fields.subscriptions = (config.subscriptions as number) || 0;
      fields.retainedSubscriptions = (config.retainedSubscriptions as number) || 0;
      fields.retentionWindowDays = (config.retentionWindowDays as number) || 0;
      fields.snapshots = (config.snapshots as number) || 0;
      fields.snapshotRetentionDays = (config.snapshotRetentionDays as number) || 0;
    } else if (isCloudVPN) {
      fields.region = (config.region as string) || 'Iowa (us-central1)';
      fields.tunnels = (config.tunnels as number) || 2;
    } else if (isDocumentAI) {
      const serviceType = (config.serviceType as string) || 'Document AI Workbench';
      fields.serviceType = serviceType;
      if (serviceType === 'Document AI Workbench') {
        fields.customExtractor = (config.customExtractor as number) || 0;
        fields.customSplitter = (config.customSplitter as number) || 0;
        fields.customClassifier = (config.customClassifier as number) || 0;
        fields.summarizer = (config.summarizer as number) || 0;
        fields.customProcessors = (config.customProcessors as number) || 0;
      } else if (serviceType === 'General Processors') {
        fields.documentOCR = (config.documentOCR as number) || 0;
        fields.formParser = (config.formParser as number) || 0;
        fields.intelligentDocQuality = (config.intelligentDocQuality as number) || 0;
      } else if (serviceType === 'Identity Processors') {
        fields.franceLicense = (config.franceLicense as number) || 0;
        fields.franceNationalID = (config.franceNationalID as number) || 0;
        fields.francePassport = (config.francePassport as number) || 0;
        fields.usLicense = (config.usLicense as number) || 0;
        fields.usPassport = (config.usPassport as number) || 0;
      } else if (serviceType === 'Lending Processors') {
        fields.parser1040 = (config.parser1040 as number) || 0;
        fields.parser1120 = (config.parser1120 as number) || 0;
        fields.parser1120S = (config.parser1120S as number) || 0;
        fields.bankStatement = (config.bankStatement as number) || 0;
        fields.mortgageStatement = (config.mortgageStatement as number) || 0;
        fields.paySlip = (config.paySlip as number) || 0;
        fields.ssa1099 = (config.ssa1099 as number) || 0;
        fields.w2Parser = (config.w2Parser as number) || 0;
        fields.w9Parser = (config.w9Parser as number) || 0;
        fields.lendingSplitter = (config.lendingSplitter as number) || 0;
      } else if (serviceType === 'Procurement Processors') {
        fields.invoiceParser = (config.invoiceParser as number) || 0;
        fields.expenseParser = (config.expenseParser as number) || 0;
        fields.utilityParser = (config.utilityParser as number) || 0;
        fields.procurementSplitter = (config.procurementSplitter as number) || 0;
      } else if (serviceType === 'Warehouse') {
        fields.documentsIndexed = (config.documentsIndexed as number) || 0;
        fields.apiCalls = (config.apiCalls as number) || 0;
      }
    } else if (isBigQuery) {
      const serviceType = (config.serviceType as string) || 'Editions';
      fields.serviceType = serviceType;
      fields.locationType = (config.locationType as string) || 'Region';
      fields.location = (config.location as string) || 'Iowa (us-central1)';

      if (serviceType === 'Editions') {
        const edition = (config.edition as string) || 'Enterprise';
        fields.edition = edition;
        fields.maximumSlots = (config.maximumSlots as string) || 'Medium (200 slots)';
        if (edition !== 'Standard') {
          const baselineSlotsValue = Number(config.baselineSlots);
          fields.baselineSlots = Number.isFinite(baselineSlotsValue) ? baselineSlotsValue : 100;
          fields.commitment = (config.commitment as string) || 'None';
          const slotCommitmentsValue = Number(config.slotCommitments);
          const normalizedSlotCommitments = Number.isFinite(slotCommitmentsValue) ? slotCommitmentsValue : 100;
          fields.slotCommitments = Math.max(100, normalizedSlotCommitments);
        }
        const autoscaleUtilizationValue = Number(config.autoscaleUtilization);
        fields.autoscaleUtilization = Number.isFinite(autoscaleUtilizationValue) ? autoscaleUtilizationValue : 50;
      } else if (serviceType === 'On-Demand') {
        fields.amountDataQueried = (config.amountDataQueried as number) || 0;
        fields.amountDataQueriedUnit = (config.amountDataQueriedUnit as string) || 'TiB';
      } else if (serviceType === 'BigQuery ML') {
        fields.modelType = (config.modelType as string) || 'Logistic Regression';
        fields.amountProcessed = (config.amountProcessed as number) || 0;
        fields.prediction = (config.prediction as number) || 0;
        fields.inspection = (config.inspection as number) || 0;
        fields.evaluation = (config.evaluation as number) || 0;
        fields.amountProcessedUnit = (config.amountProcessedUnit as string) || 'TiB';
        fields.predictionUnit = (config.predictionUnit as string) || 'TiB';
        fields.inspectionUnit = (config.inspectionUnit as string) || 'TiB';
        fields.evaluationUnit = (config.evaluationUnit as string) || 'TiB';
      } else if (serviceType === 'BI Engine') {
        fields.memoryCapacity = (config.memoryCapacity as number) || 0;
        fields.memoryCapacityUnit = (config.memoryCapacityUnit as string) || 'GiB';
      }

      fields.activeLogicalStorage = (config.activeLogicalStorage as number) || 0;
      fields.longTermLogicalStorage = (config.longTermLogicalStorage as number) || 0;
      fields.activePhysicalStorage = (config.activePhysicalStorage as number) || 0;
      fields.longTermPhysicalStorage = (config.longTermPhysicalStorage as number) || 0;
      fields.streamingInserts = (config.streamingInserts as number) || 0;
      fields.streamingReads = (config.streamingReads as number) || 0;
      fields.storageWriteApi = (config.storageWriteApi as number) || 0;

      fields.activeLogicalStorageUnit = (config.activeLogicalStorageUnit as string) || 'TiB';
      fields.longTermLogicalStorageUnit = (config.longTermLogicalStorageUnit as string) || 'GiB';
      fields.activePhysicalStorageUnit = (config.activePhysicalStorageUnit as string) || 'GiB';
      fields.longTermPhysicalStorageUnit = (config.longTermPhysicalStorageUnit as string) || 'GiB';
      fields.streamingInsertsUnit = (config.streamingInsertsUnit as string) || 'GiB';
      fields.streamingReadsUnit = (config.streamingReadsUnit as string) || 'GiB';
      fields.storageWriteApiUnit = (config.storageWriteApiUnit as string) || 'GiB';
    } else if (isComputeEngine) {
      fields.serviceType = (config.serviceType as string) || 'Instances';
      fields.advancedSettings = typeof config.advancedSettings === 'number' ? (config.advancedSettings as number) : 0;
      fields.specifyUsageTimeForEachInstance = typeof config.specifyUsageTimeForEachInstance === 'number' ? (config.specifyUsageTimeForEachInstance as number) : 0;
      fields.region = (config.region as string) || 'Iowa (us-central1)';
      fields.operatingSystemSoftware = (config.operatingSystemSoftware as string) || 'Free: Debian, CentOS, CoreOS, Ubuntu or BYOL (Bring Your Own License)';
      fields.provisioningModel = (config.provisioningModel as string) || 'Regular';
      fields.machineTypeFamily = (config.machineTypeFamily as string) || 'General Purpose';
      fields.series = (config.series as string) || 'N4';
      fields.machineType = (config.machineType as string) || 'n4-standard-2';
      fields.threadsPerCore = (config.threadsPerCore as string) || '2 threads per core';
      fields.bootDiskType = (config.bootDiskType as string) || 'Hyperdisk Balanced';
      fields.committedUseDiscount = (config.committedUseDiscount as string) || 'None';

      fields.numberOfInstances = (config.numberOfInstances as number) || 1;
      fields.totalInstanceUsageTime = (config.totalInstanceUsageTime as number) || 730;
      fields.totalInstanceUsageTimeUnit = (config.totalInstanceUsageTimeUnit as string) || 'hours';
      fields.totalInstanceUsageTimePeriod = (config.totalInstanceUsageTimePeriod as string) || 'per month';
      fields.instancesEphemeralPublicIp = (config.instancesEphemeralPublicIp as number) || 0;
      fields.instancesStaticPublicIp = (config.instancesStaticPublicIp as number) || 0;
      fields.bootDiskSizeGib = (config.bootDiskSizeGib as number) || 10;
    } else if (isCloudSqlMySql || isCloudSqlPostgres || isCloudSqlSqlServer) {
      fields.advancedSettings = 1;
      fields.region = (config.region as string) || 'Iowa (us-central1)';
      fields.timeUnit = (config.timeUnit as string) || 'hours';
      fields.timePeriod = (config.timePeriod as string) || 'per month';
      fields.instanceCount = (config.instanceCount as number) || 1;
      fields.usageTime = (config.usageTime as number) || 730;
      fields.cloudSqlMachine = (config.cloudSqlMachine as string) || 'General purpose';
      fields.sqlInstanceType = (config.sqlInstanceType as string) || (isCloudSqlPostgres ? 'db-standard-2' : 'db-standard-4');
      fields.committedUseDiscount = (config.committedUseDiscount as string) || 'None';
      fields.storageType = (config.storageType as string) || 'SSD';
      fields.vcpu = (config.vcpu as number) || 1;
      fields.memoryGiB = (config.memoryGiB as number) || 4;
      fields.storageGiB = (config.storageGiB as number) || 100;
      fields.backupGiB = (config.backupGiB as number) || 0;
      fields.specifyUsageTimeForEachInstance = typeof config.specifyUsageTimeForEachInstance === 'number' ? (config.specifyUsageTimeForEachInstance as number) : 0;
      fields.highAvailability = typeof config.highAvailability === 'number' ? (config.highAvailability as number) : 0;
      if (isCloudSqlSqlServer) {
        fields.databaseVersion = (config.databaseVersion as string) || 'SQL Server 2017 / 2019 / 2022 Standard';
        fields.threadsPerCore = (config.threadsPerCore as string) || '2 threads per core';
        if ((fields.cloudSqlMachine as string) === 'N4') {
          delete (fields as any).storageType;
          delete (fields as any).storageGiB;
          delete (fields as any).backupGiB;
          fields.hyperdiskStorageType = (config.hyperdiskStorageType as string) || 'Hyperdisk Balanced';
          fields.hyperdiskCapacityGiB = (config.hyperdiskCapacityGiB as number) || 100;
          fields.hyperdiskIops = (config.hyperdiskIops as number) || 3000;
          fields.hyperdiskThroughputMiBs = (config.hyperdiskThroughputMiBs as number) || 140;
        }
      }
    } else if (isCloudLoadBalancing) {
      fields.loadBalancerScope = (config.loadBalancerScope as string) || 'Regional';
      fields.region = (config.region as string) || 'Iowa (us-central1)';
      fields.forwardingRules = (config.forwardingRules as number) || 0;
      fields.inboundData = (config.inboundData as number) || 0;
      fields.inboundDataUnit = (config.inboundDataUnit as string) || 'GiB';
      fields.outboundData = (config.outboundData as number) || 0;
      fields.outboundDataUnit = (config.outboundDataUnit as string) || 'GiB';

      fields.internalAlbRegion = (config.internalAlbRegion as string) || 'Iowa (us-central1)';
      fields.proxyInstances = (config.proxyInstances as number) || 0;
      fields.dataProcessed = (config.dataProcessed as number) || 0;
      fields.dataProcessedUnit = (config.dataProcessedUnit as string) || 'GiB';
    }
    
    // Always use quickUpdate to get the price result back
    const action = 'quickUpdate';
    console.log(`📤 Sending ${action}:`, fields);
    ws.send(JSON.stringify({ action, fields }));
    hasSyncedRef.current = true;
    console.log('📤 Message sent!');

    if (calcTimeoutRef.current) {
      clearTimeout(calcTimeoutRef.current);
    }
    calcTimeoutRef.current = setTimeout(() => {
      setIsCalculating(false);
      setWsConnectionStatus('error');
      setWsConnectionError('Calculation timed out. The calculator may be stuck — please retry.');
    }, 90000);
  };

  const handleSave = () => {
    const configToSave: ServiceConfig = {
      ...config,
    };
    if (costResult) {
      configToSave.totalCost = costResult.totalCost;
      configToSave.shareableLink = costResult.shareableLink;
    }
    
    // Don't close WebSocket - keep calculator tab open
    
    onSave(configToSave);
    onClose();
  };
  
  const handleCancel = () => {
    // Don't close WebSocket - keep calculator tab open
    onClose();
  };

  const updateField = (key: string, value: string | number) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  const incrementNumber = (key: string) => {
    const currentValue = Number(config[key]) || 0;
    updateField(key, currentValue + 1);
  };

  const decrementNumber = (key: string) => {
    const currentValue = Number(config[key]) || 0;
    if (currentValue > 0) {
      updateField(key, currentValue - 1);
    }
  };

  // Render Cloud Armor specific form
  if (serviceKey === 'cloud_armor') {
    const isEnterprise = config.serviceTier === 'Cloud Armor Enterprise';
    
    return createPortal(
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
        <div 
          className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2 className="text-xl font-semibold text-gray-900">Cloud Armor configuration</h2>
            <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            {/* Service Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service name<span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={config.name as string || ''}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            {/* Service Tier */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service tier<span className="text-red-500">*</span>
              </label>
              <select
                value={config.serviceTier as string}
                onChange={(e) => updateField('serviceTier', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="Standard">Standard</option>
                <option value="Cloud Armor Enterprise">Cloud Armor Enterprise</option>
              </select>
            </div>

            {/* Enterprise: Pricing Model */}
            {isEnterprise && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Pricing model<span className="text-red-500">*</span>
                </label>
                <select
                  value={config.pricingModel as string}
                  onChange={(e) => updateField('pricingModel', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="Pay-as-you-go">Pay-as-you-go</option>
                  <option value="Annual">Annual</option>
                </select>
              </div>
            )}

            {/* Standard Tier Fields */}
            {!isEnterprise && (
              <>
                {/* Global Requests */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Number of requests (globally-scoped)
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('requestsGloballyScoped')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.requestsGloballyScoped as number}
                      onChange={(e) => updateField('requestsGloballyScoped', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('requestsGloballyScoped')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                    <span className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[80px] text-center">Million</span>
                  </div>
                </div>

                {/* Regional Requests */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Number of requests (regionally-scoped)
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('requestsRegionallyScoped')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.requestsRegionallyScoped as number}
                      onChange={(e) => updateField('requestsRegionallyScoped', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('requestsRegionallyScoped')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                    <span className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[80px] text-center">Million</span>
                  </div>
                </div>

                {/* Security Policies */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Number of security policies
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('securityPolicies')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.securityPolicies as number}
                      onChange={(e) => updateField('securityPolicies', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('securityPolicies')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                {/* Rules */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Number of rules
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('rules')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.rules as number}
                      onChange={(e) => updateField('rules', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('rules')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Enterprise Tier Fields */}
            {isEnterprise && (
              <>
                {/* Protected Resources */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Number of protected resources
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('protectedResources')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.protectedResources as number}
                      onChange={(e) => updateField('protectedResources', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('protectedResources')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                {/* Cloud Load Balancing */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Cloud Load Balancing
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('cloudLoadBalancing')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.cloudLoadBalancing as number}
                      onChange={(e) => updateField('cloudLoadBalancing', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('cloudLoadBalancing')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                    <span className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[60px] text-center">GiB</span>
                  </div>
                </div>

                {/* Cloud CDN */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Cloud CDN & Media CDN
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('cloudCDN')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.cloudCDN as number}
                      onChange={(e) => updateField('cloudCDN', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('cloudCDN')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                    <span className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[60px] text-center">GiB</span>
                  </div>
                </div>

                {/* Network Load Balancer */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Network Load Balancer/Instance
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('networkLoadBalancer')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.networkLoadBalancer as number}
                      onChange={(e) => updateField('networkLoadBalancer', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('networkLoadBalancer')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                    <span className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[60px] text-center">GiB</span>
                  </div>
                </div>
              </>
            )}

            {/* Cost Display */}
            {costResult && (
              <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">Estimated Monthly Cost</span>
                  {isCalculating && (
                    <span className="text-xs text-blue-600 animate-pulse">Calculating...</span>
                  )}
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {costResult.totalCost}
                  <span className="text-sm font-normal text-gray-500 ml-1">/ month</span>
                </div>
                
                {/* Shareable Link */}
                {costResult.shareableLink && (
                  <div className="mt-4 pt-4 border-t border-blue-200">
                    <a
                      href={costResult.shareableLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View on Google Calculator
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-between items-center">
            <button 
              onClick={handleCalculateCost}
              disabled={isCalculating}
              className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isCalculating ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Calculating...</span>
                </>
              ) : (
                <span>Calculate Cost</span>
              )}
            </button>
            <div className="flex space-x-3">
              <button onClick={handleCancel} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
                Cancel
              </button>
              <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
                Save Configuration
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  if (serviceKey === 'cloud_load_balancing') {
    const scopeOptions = ['Global', 'Cross-region', 'Regional'];
    const regionLocations = [
      'Iowa (us-central1)',
      'Tokyo (asia-northeast1)',
      'Mumbai (asia-south1)',
      'Singapore (asia-southeast1)',
      'Belgium (europe-west1)',
      'London (europe-west2)',
      'Frankfurt (europe-west3)',
      'Netherlands (europe-west4)',
      'Zurich (europe-west6)',
      'Milan (europe-west8)',
      'Paris (europe-west9)',
      'Berlin (europe-west10)',
      'Toronto (northamerica-northeast2)',
      'Osaka (asia-northeast2)',
      'Seoul (asia-northeast3)',
      'Sydney (australia-southeast1)',
      'Melbourne (australia-southeast2)',
      'Virginia (us-east4)',
      'South Carolina (us-east1)',
      'Oregon (us-west1)',
      'Los Angeles (us-west2)',
      'Las Vegas (us-west4)',
    ];

    const internalAlbRegionLocations = [
      'Iowa (us-central1)',
      'Oklahoma (us-central2)',
      'South Carolina (us-east1)',
      'Northern Virginia (us-east4)',
      'Columbus (us-east5)',
      'Dallas (us-south1)',
      'Oregon (us-west1)',
      'Los Angeles (us-west2)',
      'Salt Lake City (us-west3)',
      'Las Vegas (us-west4)',
      'Phoenix (us-west8)',
      'Taiwan (asia-east1)',
      'Hong Kong (asia-east2)',
      'Tokyo (asia-northeast1)',
      'Osaka (asia-northeast2)',
      'Seoul (asia-northeast3)',
      'Mumbai (asia-south1)',
      'Delhi (asia-south2)',
      'Singapore (asia-southeast1)',
      'Jakarta (asia-southeast2)',
      'Sydney (australia-southeast1)',
      'Melbourne (australia-southeast2)',
      'Warsaw (europe-central2)',
      'Finland (europe-north1)',
      'Stockholm (europe-north2)',
      'Madrid (europe-southwest1)',
      'Belgium (europe-west1)',
      'Frankfurt (europe-west3)',
      'Netherlands (europe-west4)',
      'Zurich (europe-west6)',
      'Milan (europe-west8)',
      'Paris (europe-west9)',
      'Berlin (europe-west10)',
      'Turin (europe-west12)',
      'Doha (me-central1)',
      'Dammam (me-central2)',
      'Tel Aviv (me-west1)',
      'Montreal (northamerica-northeast1)',
      'Toronto (northamerica-northeast2)',
      'Mexico (northamerica-south1)',
      'Sao Paulo (southamerica-east1)',
      'Santiago (southamerica-west1)',
    ];

    const dataUnitOptions = ['GiB', 'TiB'];

    return createPortal(
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
        <div
          className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2 className="text-xl font-semibold text-gray-900">Cloud Load Balancing configuration</h2>
            <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service name<span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={(config.name as string) || ''}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Load balancer scope</label>
                <select
                  value={(config.loadBalancerScope as string) || 'Regional'}
                  onChange={(e) => updateField('loadBalancerScope', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {scopeOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Region</label>
                <select
                  value={(config.region as string) || 'Iowa (us-central1)'}
                  onChange={(e) => updateField('region', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {regionLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Number of forwarding rules</label>
              <div className="flex items-center space-x-2">
                <button onClick={() => decrementNumber('forwardingRules')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Minus className="w-4 h-4 text-blue-600" />
                </button>
                <input
                  type="number"
                  value={Number(config.forwardingRules) || 0}
                  onChange={(e) => updateField('forwardingRules', Number.parseInt(e.target.value) || 0)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                  min="0"
                />
                <button onClick={() => incrementNumber('forwardingRules')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Plus className="w-4 h-4 text-blue-600" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Amount of inbound data</label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('inboundData')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={Number(config.inboundData) || 0}
                    onChange={(e) => updateField('inboundData', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('inboundData')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                  <select
                    value={(config.inboundDataUnit as string) || 'GiB'}
                    onChange={(e) => updateField('inboundDataUnit', e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {dataUnitOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Amount of outbound data</label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('outboundData')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={Number(config.outboundData) || 0}
                    onChange={(e) => updateField('outboundData', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('outboundData')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                  <select
                    value={(config.outboundDataUnit as string) || 'GiB'}
                    onChange={(e) => updateField('outboundDataUnit', e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {dataUnitOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-gray-200 space-y-4">
              <h3 className="text-lg font-semibold text-gray-800">Internal Application Load Balancer</h3>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Region</label>
                  <select
                    value={(config.internalAlbRegion as string) || 'Iowa (us-central1)'}
                    onChange={(e) => updateField('internalAlbRegion', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {internalAlbRegionLocations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Number of proxy instances</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('proxyInstances')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={Number(config.proxyInstances) || 0}
                      onChange={(e) => updateField('proxyInstances', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('proxyInstances')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Amount of data processed</label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('dataProcessed')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={Number(config.dataProcessed) || 0}
                    onChange={(e) => updateField('dataProcessed', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('dataProcessed')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                  <select
                    value={(config.dataProcessedUnit as string) || 'GiB'}
                    onChange={(e) => updateField('dataProcessedUnit', e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {dataUnitOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {costResult && (
              <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">Estimated Monthly Cost</span>
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {costResult.totalCost}
                  <span className="text-sm font-normal text-gray-500 ml-1">/ month</span>
                </div>

                {costResult.shareableLink && (
                  <div className="mt-4 pt-4 border-t border-blue-200">
                    <a
                      href={costResult.shareableLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View on Google Calculator
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end space-x-3">
            <button onClick={onClose} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
              Cancel
            </button>
            <button
              onClick={handleCalculateCost}
              disabled={isCalculating}
              className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isCalculating ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Calculating...</span>
                </>
              ) : (
                <span>Calculate Cost</span>
              )}
            </button>
            <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
              Save Configuration
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Render Cloud Storage specific form
  if (serviceKey === 'cloud_storage') {
    const showAdvanced = config.advancedSettings === 1;
    const currentLocationType = config.locationType as string || 'Region';
    const isMultiRegion = currentLocationType === 'Multi-region';
    const isDualRegionPredefined = currentLocationType === 'Dual-region (predefined)';
    const isDualRegionConfigurable = currentLocationType === 'Dual-region (configurable)';
    const isDualRegion = isDualRegionPredefined || isDualRegionConfigurable;
    const isStandardStorage = ((config.storageClass as string) || 'Standard Storage') === 'Standard Storage';
    
    // Location options based on location type
    const locationTypes = ['Region', 'Multi-region', 'Dual-region (predefined)', 'Dual-region (configurable)'];
    const storageClasses = ['Standard Storage', 'Nearline Storage', 'Coldline Storage', 'Archive Storage'];
    const regions = ['North America', 'Europe', 'Asia', 'Indonesia', 'Oceania', 'Middle East', 'Latin America'];
    const unitOptions = ['GiB', 'TiB', 'PiB', 'GB', 'TB', 'PB'];
    
    // Region locations
    const regionLocations = [
      'Iowa (us-central1)', 'South Carolina (us-east1)', 'Northern Virginia (us-east4)', 'Columbus (us-east5)',
      'Dallas (us-south1)', 'Oregon (us-west1)', 'Los Angeles (us-west2)', 'Salt Lake City (us-west3)',
      'Las Vegas (us-west4)', 'Johannesburg (africa-south1)', 'Taiwan (asia-east1)', 'Hong Kong (asia-east2)',
      'Tokyo (asia-northeast1)', 'Osaka (asia-northeast2)', 'Seoul (asia-northeast3)', 'Mumbai (asia-south1)',
      'Delhi (asia-south2)', 'Singapore (asia-southeast1)', 'Jakarta (asia-southeast2)', 'Bangkok (asia-southeast3)',
      'Sydney (australia-southeast1)', 'Melbourne (australia-southeast2)', 'Warsaw (europe-central2)',
      'Finland (europe-north1)', 'Stockholm (europe-north2)', 'Madrid (europe-southwest1)', 'Belgium (europe-west1)',
      'London (europe-west2)', 'Frankfurt (europe-west3)', 'Netherlands (europe-west4)', 'Zurich (europe-west6)',
      'Milan (europe-west8)', 'Paris (europe-west9)', 'Turin (europe-west12)', 'Doha (me-central1)',
      'Dammam (me-central2)', 'Tel Aviv (me-west1)', 'Montreal (northamerica-northeast1)', 'Toronto (northamerica-northeast2)',
      'Mexico (northamerica-south1)', 'Sao Paulo (southamerica-east1)', 'Santiago (southamerica-west1)'
    ];
    
    // Multi-region locations
    const multiRegionLocations = ['United States (us)', 'European Union (eu)', 'Asia (asia)'];
    
    // Dual-region (predefined) locations
    const dualRegionPredefinedLocations = [
      'Tokyo and Osaka (asia1)', 'Iowa and South Carolina (nam4)', 'Finland and Netherlands (eur4)',
      'Belgium + London (eur5)', 'London + Frankfurt (eur7)', 'Frankfurt + Zürich (eur8)'
    ];
    
    // Dual-region (configurable) locations - same as region locations
    const dualRegionConfigurableLocations = regionLocations;
    
    // Get locations based on current location type
    const getLocations = () => {
      switch (currentLocationType) {
        case 'Multi-region': return multiRegionLocations;
        case 'Dual-region (predefined)': return dualRegionPredefinedLocations;
        case 'Dual-region (configurable)': return dualRegionConfigurableLocations;
        default: return regionLocations;
      }
    };
    const locations = getLocations();
    
    return createPortal(
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
        <div 
          className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2 className="text-xl font-semibold text-gray-900">Cloud Storage configuration</h2>
            <div className="flex items-center space-x-4">
              <label className="flex items-center space-x-2 cursor-pointer">
                <span className="text-sm text-gray-600">Advanced settings</span>
                <button
                  onClick={() => updateField('advancedSettings', showAdvanced ? 0 : 1)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${showAdvanced ? 'bg-blue-600' : 'bg-gray-200'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${showAdvanced ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </label>
              <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* Location Type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Location type<span className="text-red-500">*</span>
              </label>
              <select
                value={config.locationType as string}
                onChange={(e) => updateField('locationType', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {locationTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>

            {/* Location - for Region, Multi-region, Dual-region (predefined) */}
            {!isDualRegionConfigurable && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Location<span className="text-red-500">*</span>
                </label>
                <select
                  value={config.location as string}
                  onChange={(e) => updateField('location', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {locations.map(loc => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Location 1 and Location 2 - for Dual-region (configurable) */}
            {isDualRegionConfigurable && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Location 1<span className="text-red-500">*</span>
                  </label>
                  <select
                    value={config.location1 as string || 'Iowa (us-central1)'}
                    onChange={(e) => updateField('location1', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {locations.map(loc => (
                      <option key={loc} value={loc}>{loc}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Location 2<span className="text-red-500">*</span>
                  </label>
                  <select
                    value={config.location2 as string || 'Northern Virginia (us-east4)'}
                    onChange={(e) => updateField('location2', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {locations.map(loc => (
                      <option key={loc} value={loc}>{loc}</option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {/* Storage Class */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Storage class<span className="text-red-500">*</span>
              </label>
              <select
                value={config.storageClass as string}
                onChange={(e) => updateField('storageClass', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {storageClasses.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>

            {/* Total Storage */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Total amount of storage<span className="text-red-500">*</span>
              </label>
              <div className="flex items-center space-x-2">
                <button onClick={() => decrementNumber('totalStorage')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Minus className="w-4 h-4 text-blue-600" />
                </button>
                <input
                  type="number"
                  value={config.totalStorage as number}
                  onChange={(e) => updateField('totalStorage', Number.parseInt(e.target.value) || 0)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                  min="0"
                />
                <button onClick={() => incrementNumber('totalStorage')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Plus className="w-4 h-4 text-blue-600" />
                </button>
                <select
                  value={(config.totalStorageUnit as string) || 'GiB'}
                  onChange={(e) => updateField('totalStorageUnit', e.target.value)}
                  className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[90px] text-center"
                >
                  {unitOptions.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Data retrieval amount - for non-Standard storage classes */}
            {!isStandardStorage && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Data retrieval amount
                </label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('dataRetrievalAmount')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.dataRetrievalAmount as number}
                    onChange={(e) => updateField('dataRetrievalAmount', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('dataRetrievalAmount')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                  <select
                    value={(config.dataRetrievalAmountUnit as string) || 'GiB'}
                    onChange={(e) => updateField('dataRetrievalAmountUnit', e.target.value)}
                    className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[90px] text-center"
                  >
                    {unitOptions.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Monthly data written - for Multi-region and Dual-region */}
            {(isMultiRegion || isDualRegion) && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Monthly data written
                </label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('monthlyDataWritten')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.monthlyDataWritten as number || 0}
                    onChange={(e) => updateField('monthlyDataWritten', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('monthlyDataWritten')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                  <select
                    value={(config.monthlyDataWrittenUnit as string) || 'GiB'}
                    onChange={(e) => updateField('monthlyDataWrittenUnit', e.target.value)}
                    className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[90px] text-center"
                  >
                    {unitOptions.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Monthly data read within Google Cloud - for Multi-region only */}
            {isMultiRegion && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Monthly data read within Google Cloud
                </label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('monthlyDataRead')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.monthlyDataRead as number || 0}
                    onChange={(e) => updateField('monthlyDataRead', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('monthlyDataRead')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                  <select
                    value={(config.monthlyDataReadUnit as string) || 'GiB'}
                    onChange={(e) => updateField('monthlyDataReadUnit', e.target.value)}
                    className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[90px] text-center"
                  >
                    {unitOptions.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Advanced Settings Fields */}
            {showAdvanced && (
              <>
                {/* Class A Operations */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    &quot;Class A&quot; operations per month (million)
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('classAOperations')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.classAOperations as number}
                      onChange={(e) => updateField('classAOperations', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('classAOperations')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                {/* Class B Operations */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    &quot;Class B&quot; operations per month (million)
                  </label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('classBOperations')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.classBOperations as number}
                      onChange={(e) => updateField('classBOperations', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('classBOperations')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Replication type - for Dual-region only */}
            {isDualRegion && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Replication type
                </label>
                <div className="flex space-x-3">
                  <button
                    onClick={() => updateField('replicationType', 'Default replication')}
                    className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                      (config.replicationType as string || 'Default replication') === 'Default replication'
                        ? 'bg-blue-50 border-blue-500 text-blue-700'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    Default replication
                  </button>
                  <button
                    onClick={() => updateField('replicationType', 'Turbo replication')}
                    className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                      (config.replicationType as string) === 'Turbo replication'
                        ? 'bg-blue-50 border-blue-500 text-blue-700'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    Turbo replication
                  </button>
                </div>
              </div>
            )}

            {/* Data Transfer */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Data Transfer within Google Cloud
              </label>
              <div className="flex items-center space-x-2">
                <button onClick={() => decrementNumber('dataTransfer')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Minus className="w-4 h-4 text-blue-600" />
                </button>
                <input
                  type="number"
                  value={config.dataTransfer as number}
                  onChange={(e) => updateField('dataTransfer', Number.parseInt(e.target.value) || 0)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                  min="0"
                />
                <button onClick={() => incrementNumber('dataTransfer')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Plus className="w-4 h-4 text-blue-600" />
                </button>
                <select
                  value={(config.dataTransferUnit as string) || 'GiB'}
                  onChange={(e) => updateField('dataTransferUnit', e.target.value)}
                  className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[90px] text-center"
                >
                  {unitOptions.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Source Region */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Source region
              </label>
              <select
                value={config.sourceRegion as string}
                onChange={(e) => updateField('sourceRegion', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {regions.map(region => (
                  <option key={region} value={region}>{region}</option>
                ))}
              </select>
            </div>

            {/* Destination Region */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Destination region
              </label>
              <select
                value={config.destinationRegion as string}
                onChange={(e) => updateField('destinationRegion', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {regions.map(region => (
                  <option key={region} value={region}>{region}</option>
                ))}
              </select>
            </div>

            {/* Cost Display */}
            {costResult && (
              <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">Estimated Monthly Cost</span>
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {costResult.totalCost}
                  <span className="text-sm font-normal text-gray-500 ml-1">/ month</span>
                </div>
                
                {costResult.shareableLink && (
                  <div className="mt-4 pt-4 border-t border-blue-200">
                    <a
                      href={costResult.shareableLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View on Google Calculator
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-between items-center">
            <button 
              onClick={handleCalculateCost}
              disabled={isCalculating}
              className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isCalculating ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Calculating...</span>
                </>
              ) : (
                <span>Calculate Cost</span>
              )}
            </button>
            <div className="flex space-x-3">
              <button onClick={handleCancel} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
                Cancel
              </button>
              <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
                Save Configuration
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Render Pub/Sub specific form
  if (serviceKey === 'pubsub') {
    return createPortal(
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
        <div 
          className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2 className="text-xl font-semibold text-gray-900">Pub/Sub configuration</h2>
            <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* Form Content */}
          <div className="p-6 space-y-6">
            {/* Amount of published data daily */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Amount of published data daily
              </label>
              <div className="flex items-center space-x-2">
                <button onClick={() => decrementNumber('publishedData')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Minus className="w-4 h-4 text-blue-600" />
                </button>
                <input
                  type="number"
                  value={config.publishedData as number}
                  onChange={(e) => updateField('publishedData', Number.parseInt(e.target.value) || 0)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                  min="0"
                />
                <button onClick={() => incrementNumber('publishedData')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Plus className="w-4 h-4 text-blue-600" />
                </button>
                <span className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[60px] text-center">GiB</span>
              </div>
            </div>

            {/* Message delivery type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Message delivery type
              </label>
              <div className="flex space-x-3">
                <button
                  onClick={() => updateField('messageDeliveryType', 'Basic')}
                  className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                    (config.messageDeliveryType as string || 'Basic') === 'Basic'
                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                      : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Basic
                </button>
                <button
                  onClick={() => updateField('messageDeliveryType', 'BigQuery')}
                  className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                    (config.messageDeliveryType as string) === 'BigQuery'
                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                      : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  BigQuery
                </button>
              </div>
            </div>

            {/* Topic Storage */}
            <div className="pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Topic Storage</h3>
              
              {/* Topic retention days */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Topic retention days
                </label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('topicRetentionDays')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.topicRetentionDays as number}
                    onChange={(e) => updateField('topicRetentionDays', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('topicRetentionDays')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                </div>
              </div>

              {/* Number of subscriptions */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Number of subscriptions
                </label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('subscriptions')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.subscriptions as number}
                    onChange={(e) => updateField('subscriptions', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('subscriptions')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                </div>
              </div>
            </div>

            {/* Retention storage */}
            <div className="pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Retention storage</h3>
              
              {/* Number of subscriptions with retained acknowledged messages */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Number of subscriptions with retained acknowledged messages
                </label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('retainedSubscriptions')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.retainedSubscriptions as number}
                    onChange={(e) => updateField('retainedSubscriptions', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('retainedSubscriptions')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                </div>
              </div>

              {/* Average retention window days */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Average retention window days
                </label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('retentionWindowDays')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.retentionWindowDays as number}
                    onChange={(e) => updateField('retentionWindowDays', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('retentionWindowDays')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                </div>
              </div>
            </div>

            {/* Snapshot storage */}
            <div className="pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Snapshot storage</h3>
              
              {/* Number of snapshots used per month */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Number of snapshots used per month
                </label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('snapshots')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.snapshots as number}
                    onChange={(e) => updateField('snapshots', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('snapshots')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                </div>
              </div>

              {/* Average retention window days for snapshots */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Average retention window days
                </label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('snapshotRetentionDays')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.snapshotRetentionDays as number}
                    onChange={(e) => updateField('snapshotRetentionDays', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('snapshotRetentionDays')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                </div>
              </div>
            </div>

            {/* Cost Display */}
            {costResult && (
              <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">Estimated Monthly Cost</span>
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {costResult.totalCost}
                  <span className="text-sm font-normal text-gray-500 ml-1">/ month</span>
                </div>
                
                {costResult.shareableLink && (
                  <div className="mt-4 pt-4 border-t border-blue-200">
                    <a
                      href={costResult.shareableLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View on Google Calculator
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-between items-center">
            <button 
              onClick={handleCalculateCost}
              disabled={isCalculating}
              className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isCalculating ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Calculating...</span>
                </>
              ) : (
                <span>Calculate Cost</span>
              )}
            </button>
            <div className="flex space-x-3">
              <button onClick={handleCancel} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
                Cancel
              </button>
              <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
                Save Configuration
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  if (serviceKey === 'compute_engine') {
    const ceServiceType = (config.serviceType as string) || 'Instances';

    const regionLocations = [
      'Iowa (us-central1)', 'South Carolina (us-east1)', 'Northern Virginia (us-east4)', 'Columbus (us-east5)',
      'Dallas (us-south1)', 'Oregon (us-west1)', 'Los Angeles (us-west2)', 'Salt Lake City (us-west3)',
      'Las Vegas (us-west4)', 'Johannesburg (africa-south1)', 'Taiwan (asia-east1)', 'Hong Kong (asia-east2)',
      'Tokyo (asia-northeast1)', 'Osaka (asia-northeast2)', 'Seoul (asia-northeast3)', 'Mumbai (asia-south1)',
      'Delhi (asia-south2)', 'Singapore (asia-southeast1)', 'Jakarta (asia-southeast2)', 'Bangkok (asia-southeast3)',
      'Sydney (australia-southeast1)', 'Melbourne (australia-southeast2)', 'Warsaw (europe-central2)',
      'Finland (europe-north1)', 'Stockholm (europe-north2)', 'Madrid (europe-southwest1)', 'Belgium (europe-west1)',
      'London (europe-west2)', 'Frankfurt (europe-west3)', 'Netherlands (europe-west4)', 'Zurich (europe-west6)',
      'Milan (europe-west8)', 'Paris (europe-west9)', 'Turin (europe-west12)', 'Doha (me-central1)',
      'Dammam (me-central2)', 'Tel Aviv (me-west1)', 'Montreal (northamerica-northeast1)', 'Toronto (northamerica-northeast2)',
      'Mexico (northamerica-south1)', 'Sao Paulo (southamerica-east1)', 'Santiago (southamerica-west1)'
    ];

    const osOptions = [
      'Free: Debian, CentOS, CoreOS, Ubuntu or BYOL (Bring Your Own License)',
      'Paid: Ubuntu Pro',
      'Paid: Windows Server 2012 R2, Windows Server 2016, Windows Server 2019, Windows Server',
      'Paid: Windows Server Web (2012, 2014, 2016, 2017, 2019)',
      'Paid: Windows Server Enterprise (2012, 2014, 2016, 2017, 2019)',
      'Paid: Red Hat Enterprise Linux',
      'Paid: Red Hat Enterprise Linux 7 with Extended Life Cycle Support Add-On',
      'Paid: Red Hat Enterprise Linux for SAP with HA and Update Services',
      'Paid: SLES'
    ];

    const machineFamilyOptions = [
      'General Purpose',
      'Compute-optimized',
      'Memory-optimized',
      'Accelerator-optimized',
      'Storage-optimized'
    ];

    const familyToSeries: Record<string, string[]> = {
      'General Purpose': ['N4', 'N2', 'E2', 'T2D', 'N1', 'C4D'],
      'Compute-optimized': ['C2', 'C2D', 'C4D', 'H3'],
      'Memory-optimized': ['M1', 'M2', 'M3'],
      'Accelerator-optimized': ['A2', 'A3', 'G2'],
      'Storage-optimized': ['Z3'],
    };

    const seriesToTypes: Record<string, string[]> = {
      N4: ['n4-standard-2', 'n4-standard-4', 'n4-standard-8', 'n4-highmem-2', 'n4-highmem-4'],
      N2: ['n2-standard-2', 'n2-standard-4', 'n2-standard-8'],
      E2: ['e2-medium', 'e2-standard-2', 'e2-standard-4'],
      T2D: ['t2d-standard-2', 't2d-standard-4'],
      N1: ['n1-standard-1', 'n1-standard-2', 'n1-standard-4'],
      C2: ['c2-standard-4', 'c2-standard-8'],
      C2D: ['c2d-standard-2', 'c2d-standard-4'],
      C4D: ['c4d-standard-2', 'c4d-standard-4'],
      H3: ['h3-standard-88'],
      M1: ['m1-megamem-96'],
      M2: ['m2-ultramem-208'],
      M3: ['m3-megamem-128'],
      A2: ['a2-highgpu-1g'],
      A3: ['a3-highgpu-8g'],
      G2: ['g2-standard-4'],
      Z3: ['z3-highmem-8-highgsd'],
    };

    const diskTypeOptions = [
      'Hyperdisk Balanced',
      'Hyperdisk Extreme',
      'Hyperdisk Throughput',
      'SSD persistent disk',
      'Balanced persistent disk',
      'Standard persistent disk'
    ];

    const selectedFamily = (config.machineTypeFamily as string) || 'General Purpose';
    const seriesOptions = familyToSeries[selectedFamily] || ['N4'];
    const selectedSeries = (config.series as string) || seriesOptions[0];
    const machineTypeOptions = seriesToTypes[selectedSeries] || ['n4-standard-2'];

    const usageTimeUnitOptions = ['hours'];
    const usageTimePeriodOptions = ['per month'];

    const renderCeNumberField = (fieldKey: string, label: string, step?: number, min?: number) => (
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">{label}</label>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              const stepValue = step ?? 1;
              const minValue = min ?? 0;
              const currentValue = Number(config[fieldKey]) || 0;
              updateField(fieldKey, Math.max(minValue, currentValue - stepValue));
            }}
            className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            <Minus className="w-4 h-4 text-blue-600" />
          </button>
          <input
            type="number"
            value={config[fieldKey] as number}
            onChange={(e) => {
              const stepValue = step ?? 1;
              const minValue = min ?? 0;
              const raw = Number.parseInt(e.target.value);
              const parsed = Number.isFinite(raw) ? raw : 0;
              const normalized = stepValue === 1 ? parsed : Math.round(parsed / stepValue) * stepValue;
              updateField(fieldKey, Math.max(minValue, normalized));
            }}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
            min={min ?? 0}
            step={step ?? 1}
          />
          <button
            onClick={() => {
              const stepValue = step ?? 1;
              const minValue = min ?? 0;
              const currentValue = Number(config[fieldKey]) || 0;
              updateField(fieldKey, Math.max(minValue, currentValue + stepValue));
            }}
            className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4 text-blue-600" />
          </button>
        </div>
      </div>
    );

    return createPortal(
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
        <div
          className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2 className="text-xl font-semibold text-gray-900">compute engine configuration</h2>
            <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service name<span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={(config.name as string) || 'compute engine'}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service type<span className="text-red-500">*</span>
              </label>
              <select
                value={ceServiceType}
                onChange={(e) => updateField('serviceType', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="Instances">Instances</option>
              </select>
            </div>

            {ceServiceType === 'Instances' && (
              <div className="pt-4 border-t border-gray-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-gray-800">Instances configuration</h3>
                  <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={Boolean(config.advancedSettings)}
                      onChange={(e) => updateField('advancedSettings', e.target.checked ? 1 : 0)}
                      className="h-4 w-4"
                    />
                    Advanced settings
                  </label>
                </div>

                <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={false}
                    disabled
                    className="h-4 w-4"
                  />
                  Specify usage time for each instance
                </label>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Region</label>
                    <select
                      value={(config.region as string) || 'Iowa (us-central1)'}
                      onChange={(e) => updateField('region', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {regionLocations.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Operating System/Software</label>
                    <select
                      value={(config.operatingSystemSoftware as string) || osOptions[0]}
                      onChange={(e) => updateField('operatingSystemSoftware', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {osOptions.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Provisioning Model</label>
                  <div className="flex gap-3">
                    {['Regular', 'Spot (Preemptible VM)'].map((t) => (
                      <button
                        key={t}
                        onClick={() => updateField('provisioningModel', t)}
                        className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                          (config.provisioningModel as string) === t
                            ? 'bg-blue-50 border-blue-500 text-blue-700'
                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Machine family</label>
                    <select
                      value={selectedFamily}
                      onChange={(e) => {
                        const family = e.target.value;
                        const nextSeries = (familyToSeries[family] || ['N4'])[0];
                        const nextType = (seriesToTypes[nextSeries] || ['n4-standard-2'])[0];
                        updateField('machineTypeFamily', family);
                        updateField('series', nextSeries);
                        updateField('machineType', nextType);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {machineFamilyOptions.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Series</label>
                    <select
                      value={selectedSeries}
                      onChange={(e) => {
                        const s = e.target.value;
                        const nextType = (seriesToTypes[s] || ['n4-standard-2'])[0];
                        updateField('series', s);
                        updateField('machineType', nextType);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {seriesOptions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Machine type</label>
                    <select
                      value={(config.machineType as string) || machineTypeOptions[0]}
                      onChange={(e) => updateField('machineType', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {machineTypeOptions.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Threads per core</label>
                  <div className="flex gap-3">
                    {['2 threads per core', '1 thread per core'].map((t) => (
                      <button
                        key={t}
                        onClick={() => updateField('threadsPerCore', t)}
                        className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                          (config.threadsPerCore as string) === t
                            ? 'bg-blue-50 border-blue-500 text-blue-700'
                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Boot disk type</label>
                    <select
                      value={(config.bootDiskType as string) || 'Hyperdisk Balanced'}
                      onChange={(e) => updateField('bootDiskType', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {diskTypeOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  {renderCeNumberField('bootDiskSizeGib', 'Boot disk size (GiB)', 1, 1)}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Committed use discount options</label>
                  <select
                    value={(config.committedUseDiscount as string) || 'None'}
                    onChange={(e) => updateField('committedUseDiscount', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {['None', 'Resource-based CUD - 1 year', 'Resource-based CUD - 3 years', 'Compute Flexible CUD - 1 year', 'Compute Flexible CUD - 3 year'].map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="grid grid-cols-2 gap-4">
                    {renderCeNumberField('numberOfInstances', 'Number of instances', 1, 1)}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Total instance usage time</label>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => {
                            const currentValue = Number(config.totalInstanceUsageTime) || 0;
                            updateField('totalInstanceUsageTime', Math.max(0, currentValue - 1));
                          }}
                          className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                        >
                          <Minus className="w-4 h-4 text-blue-600" />
                        </button>
                        <input
                          type="number"
                          value={config.totalInstanceUsageTime as number}
                          onChange={(e) => updateField('totalInstanceUsageTime', Number.parseInt(e.target.value) || 0)}
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                          min={0}
                        />
                        <button
                          onClick={() => {
                            const currentValue = Number(config.totalInstanceUsageTime) || 0;
                            updateField('totalInstanceUsageTime', currentValue + 1);
                          }}
                          className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                        >
                          <Plus className="w-4 h-4 text-blue-600" />
                        </button>
                        <select
                          value={(config.totalInstanceUsageTimeUnit as string) || 'hours'}
                          onChange={(e) => updateField('totalInstanceUsageTimeUnit', e.target.value)}
                          className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-gray-700"
                        >
                          {usageTimeUnitOptions.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                        <select
                          value={(config.totalInstanceUsageTimePeriod as string) || 'per month'}
                          onChange={(e) => updateField('totalInstanceUsageTimePeriod', e.target.value)}
                          className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-gray-700"
                        >
                          {usageTimePeriodOptions.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Instances using ephemeral public IP</label>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => {
                          const currentValue = Number(config.instancesEphemeralPublicIp) || 0;
                          updateField('instancesEphemeralPublicIp', Math.max(0, currentValue - 1));
                        }}
                        className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        <Minus className="w-4 h-4 text-blue-600" />
                      </button>
                      <input
                        type="number"
                        value={config.instancesEphemeralPublicIp as number}
                        onChange={(e) => {
                          const raw = Number.parseInt(e.target.value) || 0;
                          const max = Number(config.numberOfInstances) || 0;
                          updateField('instancesEphemeralPublicIp', Math.max(0, Math.min(max, raw)));
                        }}
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                        min={0}
                        max={Number(config.numberOfInstances) || 0}
                      />
                      <button
                        onClick={() => {
                          const currentValue = Number(config.instancesEphemeralPublicIp) || 0;
                          const max = Number(config.numberOfInstances) || 0;
                          updateField('instancesEphemeralPublicIp', Math.min(max, currentValue + 1));
                        }}
                        className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        <Plus className="w-4 h-4 text-blue-600" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Instances using static public IP</label>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => {
                          const currentValue = Number(config.instancesStaticPublicIp) || 0;
                          updateField('instancesStaticPublicIp', Math.max(0, currentValue - 1));
                        }}
                        className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        <Minus className="w-4 h-4 text-blue-600" />
                      </button>
                      <input
                        type="number"
                        value={config.instancesStaticPublicIp as number}
                        onChange={(e) => {
                          const raw = Number.parseInt(e.target.value) || 0;
                          const max = Number(config.numberOfInstances) || 0;
                          updateField('instancesStaticPublicIp', Math.max(0, Math.min(max, raw)));
                        }}
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                        min={0}
                        max={Number(config.numberOfInstances) || 0}
                      />
                      <button
                        onClick={() => {
                          const currentValue = Number(config.instancesStaticPublicIp) || 0;
                          const max = Number(config.numberOfInstances) || 0;
                          updateField('instancesStaticPublicIp', Math.min(max, currentValue + 1));
                        }}
                        className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        <Plus className="w-4 h-4 text-blue-600" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {costResult && (
              <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">Estimated Monthly Cost</span>
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {costResult.totalCost}
                  <span className="text-sm font-normal text-gray-500 ml-1">/ month</span>
                </div>

                {costResult.shareableLink && (
                  <div className="mt-4 pt-4 border-t border-blue-200">
                    <a
                      href={costResult.shareableLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View on Google Calculator
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end space-x-3">
            <button onClick={onClose} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
              Cancel
            </button>
            <button
              onClick={handleCalculateCost}
              disabled={isCalculating || wsConnectionStatus !== 'connected'}
              className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isCalculating ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Calculating...</span>
                </>
              ) : (
                <span>Calculate Cost</span>
              )}
            </button>
            <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
              Save Configuration
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  if (serviceKey === 'cloud_sql_mysql' || serviceKey === 'cloud_sql_postgres' || serviceKey === 'cloud_sql_sqlserver') {
    const regionLocations = [
      'Iowa (us-central1)', 'South Carolina (us-east1)', 'Northern Virginia (us-east4)', 'Columbus (us-east5)',
      'Dallas (us-south1)', 'Oregon (us-west1)', 'Los Angeles (us-west2)', 'Salt Lake City (us-west3)',
      'Las Vegas (us-west4)', 'Johannesburg (africa-south1)', 'Taiwan (asia-east1)', 'Hong Kong (asia-east2)',
      'Tokyo (asia-northeast1)', 'Osaka (asia-northeast2)', 'Seoul (asia-northeast3)', 'Mumbai (asia-south1)',
      'Delhi (asia-south2)', 'Singapore (asia-southeast1)', 'Jakarta (asia-southeast2)', 'Bangkok (asia-southeast3)',
      'Sydney (australia-southeast1)', 'Melbourne (australia-southeast2)', 'Warsaw (europe-central2)',
      'Finland (europe-north1)', 'Stockholm (europe-north2)', 'Madrid (europe-southwest1)', 'Belgium (europe-west1)',
      'London (europe-west2)', 'Frankfurt (europe-west3)', 'Netherlands (europe-west4)', 'Zurich (europe-west6)',
      'Milan (europe-west8)', 'Paris (europe-west9)', 'Turin (europe-west12)', 'Doha (me-central1)',
      'Dammam (me-central2)', 'Tel Aviv (me-west1)', 'Montreal (northamerica-northeast1)', 'Toronto (northamerica-northeast2)',
      'Mexico (northamerica-south1)', 'Sao Paulo (southamerica-east1)', 'Santiago (southamerica-west1)'
    ];

    const isSqlServer = serviceKey === 'cloud_sql_sqlserver';
    const cloudSqlPort = serviceKey === 'cloud_sql_mysql' ? 3009 : serviceKey === 'cloud_sql_postgres' ? 3010 : 3011;
    const instanceTypeOptions = ['Custom machine type', 'db-standard-2', 'db-standard-4', 'db-standard-8', 'db-f1-micro', 'db-g1-small'];
    const committedUseDiscountOptions = ['None', 'Cloud SQL CUD - 1 Year', 'Cloud SQL CUD - 3 Year'];
    const timeUnitOptions = ['hours'];
    const timePeriodOptions = ['per month', 'per day', 'per week'];
    const cloudSqlMachineOptions = ['General purpose', 'N4'];
    const databaseVersionOptions = [
      'SQL Server 2017 / 2019 / 2022 Standard',
      'SQL Server 2017 / 2019 / 2022 Enterprise',
      'SQL Server 2017 / 2019 / 2022 Web',
      'SQL Server 2017 / 2019 / 2022 Express',
    ];

    const renderSqlNumberField = (fieldKey: string, label: string, min?: number, step?: number, max?: number) => (
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">{label}</label>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              const currentValue = Number(config[fieldKey]) || 0;
              const minValue = min ?? 0;
              const stepValue = step ?? 1;
              updateField(fieldKey, Math.max(minValue, currentValue - stepValue));
            }}
            className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            <Minus className="w-4 h-4 text-blue-600" />
          </button>
          <input
            type="number"
            value={Number(config[fieldKey]) || 0}
            onChange={(e) => {
              const raw = step && step < 1 ? Number.parseFloat(e.target.value) : Number.parseInt(e.target.value);
              const parsed = Number.isFinite(raw) ? raw : 0;
              const minValue = min ?? 0;
              const clampedMin = Math.max(minValue, parsed);
              const clamped = typeof max === 'number' ? Math.min(max, clampedMin) : clampedMin;
              updateField(fieldKey, clamped);
            }}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
            min={min ?? 0}
            step={step ?? 1}
          />
          <button
            onClick={() => {
              const currentValue = Number(config[fieldKey]) || 0;
              const minValue = min ?? 0;
              const stepValue = step ?? 1;
              const next = Math.max(minValue, currentValue + stepValue);
              updateField(fieldKey, typeof max === 'number' ? Math.min(max, next) : next);
            }}
            className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4 text-blue-600" />
          </button>
        </div>
      </div>
    );

    const selectedCloudSqlMachine = (config.cloudSqlMachine as string) || 'General purpose';
    const selectedSqlInstanceType = (config.sqlInstanceType as string) || (serviceKey === 'cloud_sql_postgres' ? 'db-standard-2' : 'db-standard-4');
    const isCustomMachine = selectedSqlInstanceType === 'Custom machine type';
    const isN4 = selectedCloudSqlMachine === 'N4';

    return createPortal(
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
        <div
          className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2 className="text-xl font-semibold text-gray-900">Cloud SQL configuration</h2>
            <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div className={`p-3 rounded-lg border text-sm ${
              wsConnectionStatus === 'connected'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}>
              {wsConnectionStatus === 'connected'
                ? `Connected to calculator backend on port ${cloudSqlPort}.`
                : wsConnectionStatus === 'connecting'
                  ? `Connecting to calculator backend on port ${cloudSqlPort}...`
                  : wsConnectionError || `Not connected to calculator backend on port ${cloudSqlPort}. Start the Cloud SQL backend and retry.`}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service name<span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={(config.name as string) || serviceName}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Region</label>
                <select
                  value={(config.region as string) || 'Iowa (us-central1)'}
                  onChange={(e) => updateField('region', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {regionLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Committed use discount options</label>
                <select
                  value={(config.committedUseDiscount as string) || 'None'}
                  onChange={(e) => updateField('committedUseDiscount', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {committedUseDiscountOptions.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {renderSqlNumberField('instanceCount', 'Number of instances', 1)}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Total instance usage time</label>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => {
                      const currentValue = Number(config.usageTime) || 0;
                      updateField('usageTime', Math.max(0, currentValue - 1));
                    }}
                    className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                  >
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.usageTime as number}
                    onChange={(e) => updateField('usageTime', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min={0}
                  />
                  <button
                    onClick={() => {
                      const currentValue = Number(config.usageTime) || 0;
                      updateField('usageTime', currentValue + 1);
                    }}
                    className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                  >
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                  <select
                    value={(config.timeUnit as string) || 'hours'}
                    onChange={(e) => updateField('timeUnit', e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-gray-700"
                  >
                    {timeUnitOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <select
                    value={(config.timePeriod as string) || 'per month'}
                    onChange={(e) => updateField('timePeriod', e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-gray-700"
                  >
                    {timePeriodOptions.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Cloud SQL machine</label>
                <select
                  value={selectedCloudSqlMachine}
                  onChange={(e) => updateField('cloudSqlMachine', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {cloudSqlMachineOptions.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">SQL instance type</label>
                <select
                  value={selectedSqlInstanceType}
                  onChange={(e) => updateField('sqlInstanceType', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {instanceTypeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isCustomMachine && (
              <div className="grid grid-cols-2 gap-4">
                {isN4
                  ? renderSqlNumberField('vcpu', 'Number of vCPUs', 2, 2, 80)
                  : renderSqlNumberField('vcpu', 'Number of vCPUs', 1, 1)}
                {isN4 ? (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Amount of RAM (GiB)</label>
                    <input
                      type="number"
                      value={(Number(config.vcpu) || 2) * 16}
                      disabled
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-700"
                    />
                  </div>
                ) : (
                  renderSqlNumberField(
                    'memoryGiB',
                    'Amount of RAM (GiB)',
                    3.75,
                    0.25,
                    (Number(config.vcpu) || 1) * 6.5
                  )
                )}
              </div>
            )}

            {isSqlServer && isN4 ? (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Storage Type</label>
                  <div className="flex gap-3">
                    {['Hyperdisk Balanced'].map((t) => (
                      <button
                        key={t}
                        onClick={() => updateField('hyperdiskStorageType', t)}
                        className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                          ((config.hyperdiskStorageType as string) || 'Hyperdisk Balanced') === t
                            ? 'bg-blue-50 border-blue-500 text-blue-700'
                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {renderSqlNumberField('hyperdiskCapacityGiB', 'Capacity (GiB)', 20, 1, 65536)}
                  {renderSqlNumberField('hyperdiskIops', 'IOPS', 3000, 1)}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {renderSqlNumberField('hyperdiskThroughputMiBs', 'Throughput (MiB/s)', 140, 1)}
                  <div />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Storage type</label>
                  <div className="flex gap-3">
                    {['SSD', 'HDD'].map((t) => (
                      <button
                        key={t}
                        onClick={() => updateField('storageType', t)}
                        className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                          ((config.storageType as string) || 'SSD') === t
                            ? 'bg-blue-50 border-blue-500 text-blue-700'
                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {renderSqlNumberField('storageGiB', 'Storage (GiB)', 0)}
                  {renderSqlNumberField('backupGiB', 'Backup (GiB)', 0)}
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-4">
              <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={Boolean(config.specifyUsageTimeForEachInstance)}
                  onChange={(e) => updateField('specifyUsageTimeForEachInstance', e.target.checked ? 1 : 0)}
                  className="h-4 w-4"
                />
                Specify usage time for each instance
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={Boolean(config.highAvailability)}
                  onChange={(e) => updateField('highAvailability', e.target.checked ? 1 : 0)}
                  className="h-4 w-4"
                />
                Enable High Availability configuration
              </label>
            </div>

            {isSqlServer && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Database version</label>
                  <select
                    value={(config.databaseVersion as string) || 'SQL Server 2017 / 2019 / 2022 Standard'}
                    onChange={(e) => updateField('databaseVersion', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {databaseVersionOptions.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Threads per core</label>
                  <div className="flex gap-3">
                    {['2 threads per core', '1 thread per core'].map((t) => (
                      <button
                        key={t}
                        onClick={() => updateField('threadsPerCore', t)}
                        className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                          (config.threadsPerCore as string) === t
                            ? 'bg-blue-50 border-blue-500 text-blue-700'
                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {costResult && (
              <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">Estimated Monthly Cost</span>
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {costResult.totalCost}
                  <span className="text-sm font-normal text-gray-500 ml-1">/ month</span>
                </div>
                {costResult.shareableLink && (
                  <div className="mt-4 pt-4 border-t border-blue-200">
                    <a
                      href={costResult.shareableLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View on Google Calculator
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end space-x-3">
            <button onClick={onClose} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
              Cancel
            </button>
            <button
              onClick={handleCalculateCost}
              disabled={isCalculating}
              className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isCalculating ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Calculating...</span>
                </>
              ) : (
                <span>Calculate Cost</span>
              )}
            </button>
            <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
              Save Configuration
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  if (serviceKey === 'bigquery') {
    const bqServiceType = (config.serviceType as string) || 'Editions';
    const bqEdition = (config.edition as string) || 'Enterprise';
    const locationTypeOptions = bqServiceType === 'BI Engine' || bqServiceType === 'BigQuery ML'
      ? ['Region', 'Multi-region']
      : ['Region', 'Multi-region', 'Multi-cloud'];
    const regionLocations = [
      'Iowa (us-central1)', 'South Carolina (us-east1)', 'Northern Virginia (us-east4)', 'Columbus (us-east5)',
      'Dallas (us-south1)', 'Oregon (us-west1)', 'Los Angeles (us-west2)', 'Salt Lake City (us-west3)',
      'Las Vegas (us-west4)', 'Johannesburg (africa-south1)', 'Taiwan (asia-east1)', 'Hong Kong (asia-east2)',
      'Tokyo (asia-northeast1)', 'Osaka (asia-northeast2)', 'Seoul (asia-northeast3)', 'Mumbai (asia-south1)',
      'Delhi (asia-south2)', 'Singapore (asia-southeast1)', 'Jakarta (asia-southeast2)', 'Bangkok (asia-southeast3)',
      'Sydney (australia-southeast1)', 'Melbourne (australia-southeast2)', 'Warsaw (europe-central2)',
      'Finland (europe-north1)', 'Stockholm (europe-north2)', 'Madrid (europe-southwest1)', 'Belgium (europe-west1)',
      'London (europe-west2)', 'Frankfurt (europe-west3)', 'Netherlands (europe-west4)', 'Zurich (europe-west6)',
      'Milan (europe-west8)', 'Paris (europe-west9)', 'Turin (europe-west12)', 'Doha (me-central1)',
      'Dammam (me-central2)', 'Tel Aviv (me-west1)', 'Montreal (northamerica-northeast1)', 'Toronto (northamerica-northeast2)',
      'Mexico (northamerica-south1)', 'Sao Paulo (southamerica-east1)', 'Santiago (southamerica-west1)'
    ];
    const multiRegionLocations = ['United States (multi-region)', 'European Union (multi-region)'];
    const locationType = (config.locationType as string) || 'Region';
    const locations = locationType === 'Multi-region' ? multiRegionLocations : regionLocations;

    const unitOptions = ['GiB', 'TiB', 'PiB', 'GB', 'TB', 'PB'];

    const renderBqNumberField = (fieldKey: string, label: string, unit: string, unitKey?: string, step?: number, min?: number) => (
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">{label}</label>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              const stepValue = step ?? 1;
              const minValue = min ?? 0;
              const currentValue = Number(config[fieldKey]) || 0;
              updateField(fieldKey, Math.max(minValue, currentValue - stepValue));
            }}
            className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            <Minus className="w-4 h-4 text-blue-600" />
          </button>
          <input
            type="number"
            value={config[fieldKey] as number}
            onChange={(e) => {
              const stepValue = step ?? 1;
              const minValue = min ?? 0;
              const raw = Number.parseInt(e.target.value);
              const parsed = Number.isFinite(raw) ? raw : 0;
              const normalized = stepValue === 1 ? parsed : Math.round(parsed / stepValue) * stepValue;
              updateField(fieldKey, Math.max(minValue, normalized));
            }}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
            min={min ?? 0}
            step={step ?? 1}
          />
          <button
            onClick={() => {
              const stepValue = step ?? 1;
              const minValue = min ?? 0;
              const currentValue = Number(config[fieldKey]) || 0;
              updateField(fieldKey, Math.max(minValue, currentValue + stepValue));
            }}
            className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4 text-blue-600" />
          </button>
          {unitKey ? (
            <select
              value={(config[unitKey] as string) || unit}
              onChange={(e) => updateField(unitKey, e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm text-gray-700"
            >
              {unitOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          ) : (
            <span className="px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600 min-w-[60px] text-center">{unit}</span>
          )}
        </div>
      </div>
    );

    return createPortal(
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
        <div
          className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2 className="text-xl font-semibold text-gray-900">bigquery configuration</h2>
            <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service name<span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={(config.name as string) || 'bigquery'}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service type<span className="text-red-500">*</span>
              </label>
              <select
                value={bqServiceType}
                onChange={(e) => updateField('serviceType', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="Editions">Editions</option>
                <option value="On-Demand">On-Demand</option>
                <option value="BigQuery ML">BigQuery ML</option>
                <option value="BI Engine">BI Engine</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Location type</label>
                <select
                  value={locationType}
                  onChange={(e) => updateField('locationType', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {locationTypeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Location</label>
                <select
                  value={config.location as string}
                  onChange={(e) => updateField('location', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {locations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {bqServiceType === 'Editions' && (
              <div className="pt-4 border-t border-gray-200 space-y-4">
                <h3 className="text-lg font-semibold text-gray-800">Editions configuration</h3>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Edition</label>
                  <div className="flex gap-3">
                    {['Standard', 'Enterprise', 'Enterprise Plus'].map((t) => (
                      <button
                        key={t}
                        onClick={() => updateField('edition', t)}
                        className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                          (config.edition as string) === t
                            ? 'bg-blue-50 border-blue-500 text-blue-700'
                            : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Maximum slots</label>
                  <select
                    value={config.maximumSlots as string}
                    onChange={(e) => updateField('maximumSlots', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {[
                      'Small (100 slots)',
                      'Medium (200 slots)',
                      'Large (400 slots)',
                      'XL (800 slots)',
                      '2XL (1600 slots)',
                      '3XL (3200 slots)',
                      '4XL (6400 slots)',
                      'Specify a custom amount'
                    ].map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>

                {bqEdition !== 'Standard' && (
                  <>
                    {renderBqNumberField('baselineSlots', 'Baseline slots', 'slots', undefined, 100, 0)}

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Commitment</label>
                      <div className="flex gap-3">
                        {['None', '1 Year', '3 Years'].map((t) => (
                          <button
                            key={t}
                            onClick={() => updateField('commitment', t)}
                            className={`flex-1 px-4 py-2 rounded-lg border transition-colors ${
                              (config.commitment as string) === t
                                ? 'bg-blue-50 border-blue-500 text-blue-700'
                                : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>

                    {renderBqNumberField('slotCommitments', 'Slot commitments', 'slots', undefined, 100, 100)}
                  </>
                )}
                {renderBqNumberField('autoscaleUtilization', 'Average utilization of autoscale slots', '%')}
              </div>
            )}

            {bqServiceType === 'On-Demand' && (
              <div className="pt-4 border-t border-gray-200 space-y-4">
                <h3 className="text-lg font-semibold text-gray-800">On-Demand configuration</h3>
                {renderBqNumberField('amountDataQueried', 'Amount of data queried', 'TiB', 'amountDataQueriedUnit')}
              </div>
            )}

            {bqServiceType === 'BigQuery ML' && (
              <div className="pt-4 border-t border-gray-200 space-y-4">
                <h3 className="text-lg font-semibold text-gray-800">BigQuery ML configuration</h3>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Model type</label>
                  <select
                    value={config.modelType as string}
                    onChange={(e) => updateField('modelType', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    {[
                      'Logistic Regression',
                      'K-means Clustering',
                      'PCA Model',
                      'Time Series',
                      'AutoML Tables',
                      'DNN',
                      'Wide-and-Deep',
                      'Boosted Tree',
                      'Random Forest',
                      'Autoencoder',
                      'Linear Regression'
                    ].map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                {renderBqNumberField('amountProcessed', 'Amount processed', 'TiB', 'amountProcessedUnit')}
                {renderBqNumberField('prediction', 'Prediction', 'TiB', 'predictionUnit')}
                {renderBqNumberField('inspection', 'Inspection', 'TiB', 'inspectionUnit')}
                {renderBqNumberField('evaluation', 'Evaluation', 'TiB', 'evaluationUnit')}
              </div>
            )}

            {bqServiceType === 'BI Engine' && (
              <div className="pt-4 border-t border-gray-200 space-y-4">
                <h3 className="text-lg font-semibold text-gray-800">BI Engine configuration</h3>
                {renderBqNumberField('memoryCapacity', 'Memory capacity', 'GiB', 'memoryCapacityUnit')}
              </div>
            )}

            <div className="pt-4 border-t border-gray-200 space-y-4">
              <h3 className="text-lg font-semibold text-gray-800">Storage pricing</h3>
              <div className="grid grid-cols-2 gap-4">
                {renderBqNumberField('activeLogicalStorage', 'Active logical storage', 'TiB', 'activeLogicalStorageUnit')}
                {renderBqNumberField('longTermLogicalStorage', 'Long-term logical storage', 'GiB', 'longTermLogicalStorageUnit')}
                {renderBqNumberField('activePhysicalStorage', 'Active physical storage', 'GiB', 'activePhysicalStorageUnit')}
                {renderBqNumberField('longTermPhysicalStorage', 'Long-term physical storage', 'GiB', 'longTermPhysicalStorageUnit')}
                {renderBqNumberField('streamingInserts', 'Streaming inserts', 'GiB', 'streamingInsertsUnit')}
                {renderBqNumberField('streamingReads', 'Streaming reads', 'GiB', 'streamingReadsUnit')}
                {renderBqNumberField('storageWriteApi', 'Storage write API', 'GiB', 'storageWriteApiUnit')}
              </div>
            </div>

            {costResult && (
              <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">Estimated Monthly Cost</span>
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {costResult.totalCost}
                  <span className="text-sm font-normal text-gray-500 ml-1">/ month</span>
                </div>

                {costResult.shareableLink && (
                  <div className="mt-4 pt-4 border-t border-blue-200">
                    <a
                      href={costResult.shareableLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View on Google Calculator
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end space-x-3">
            <button onClick={onClose} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
              Cancel
            </button>
            <button
              onClick={handleCalculateCost}
              disabled={isCalculating}
              className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isCalculating ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Calculating...</span>
                </>
              ) : (
                <span>Calculate Cost</span>
              )}
            </button>
            <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
              Save Configuration
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Render Document AI specific form
  if (serviceKey === 'document_ai') {
    const docAiServiceType = (config.serviceType as string) || 'Document AI Workbench';
    const renderDocAiNumberField = (fieldKey: string, label: string) => (
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">{label}</label>
        <div className="flex items-center space-x-2">
          <button onClick={() => decrementNumber(fieldKey)} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
            <Minus className="w-4 h-4 text-blue-600" />
          </button>
          <input
            type="number"
            value={config[fieldKey] as number}
            onChange={(e) => updateField(fieldKey, Number.parseInt(e.target.value) || 0)}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
            min="0"
          />
          <button onClick={() => incrementNumber(fieldKey)} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
            <Plus className="w-4 h-4 text-blue-600" />
          </button>
        </div>
      </div>
    );

    return createPortal(
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
        <div 
          className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2 className="text-xl font-semibold text-gray-900">document ai configuration</h2>
            <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* Form Content */}
          <div className="p-6 space-y-6">
            {/* Service name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service name<span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={config.name as string || 'document ai'}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            {/* Service type dropdown */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Service type<span className="text-red-500">*</span>
              </label>
              <select
                value={config.serviceType as string || 'Document AI Workbench'}
                onChange={(e) => updateField('serviceType', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="Document AI Workbench">Document AI Workbench</option>
                <option value="General Processors">General Processors</option>
                <option value="Identity Processors">Identity Processors</option>
                <option value="Lending Processors">Lending Processors</option>
                <option value="Procurement Processors">Procurement Processors</option>
                <option value="Warehouse">Warehouse</option>
              </select>
            </div>

            {/* Document AI Workbench */}
            {docAiServiceType === 'Document AI Workbench' && (
            <div className="pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Document AI Workbench</h3>
              
              <div className="grid grid-cols-2 gap-4">
                {/* Custom Extractor */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Custom Extractor</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('customExtractor')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.customExtractor as number}
                      onChange={(e) => updateField('customExtractor', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('customExtractor')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                {/* Custom Splitter */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Custom Splitter</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('customSplitter')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.customSplitter as number}
                      onChange={(e) => updateField('customSplitter', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('customSplitter')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                {/* Custom Classifier */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Custom Classifier</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('customClassifier')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.customClassifier as number}
                      onChange={(e) => updateField('customClassifier', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('customClassifier')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                {/* Summarizer */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Summarizer</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('summarizer')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.summarizer as number}
                      onChange={(e) => updateField('summarizer', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('summarizer')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Number of custom processors */}
              <div className="mt-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Number of custom processors</label>
                <div className="flex items-center space-x-2">
                  <button onClick={() => decrementNumber('customProcessors')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Minus className="w-4 h-4 text-blue-600" />
                  </button>
                  <input
                    type="number"
                    value={config.customProcessors as number}
                    onChange={(e) => updateField('customProcessors', Number.parseInt(e.target.value) || 0)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                    min="0"
                  />
                  <button onClick={() => incrementNumber('customProcessors')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                    <Plus className="w-4 h-4 text-blue-600" />
                  </button>
                </div>
              </div>
            </div>
            )}

            {/* General Processors */}
            {docAiServiceType === 'General Processors' && (
            <div className="pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">General Processors</h3>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Document OCR Processor</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('documentOCR')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.documentOCR as number}
                      onChange={(e) => updateField('documentOCR', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('documentOCR')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Form Parser</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('formParser')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.formParser as number}
                      onChange={(e) => updateField('formParser', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('formParser')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Intelligent Doc Quality</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('intelligentDocQuality')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.intelligentDocQuality as number}
                      onChange={(e) => updateField('intelligentDocQuality', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('intelligentDocQuality')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
            )}

            {docAiServiceType === 'Identity Processors' && (
            <div className="pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Identity Processors</h3>
              <div className="grid grid-cols-2 gap-4">
                {renderDocAiNumberField('franceLicense', 'France Driver License Parser')}
                {renderDocAiNumberField('franceNationalID', 'France National ID Parser')}
                {renderDocAiNumberField('francePassport', 'France Passport Parser')}
                {renderDocAiNumberField('usLicense', 'US Driver License Parser')}
                {renderDocAiNumberField('usPassport', 'US Passport Parser')}
              </div>
            </div>
            )}

            {docAiServiceType === 'Lending Processors' && (
            <div className="pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Lending Processors</h3>
              <div className="grid grid-cols-2 gap-4">
                {renderDocAiNumberField('parser1040', '1040 parser')}
                {renderDocAiNumberField('parser1120', '1120 parser')}
                {renderDocAiNumberField('parser1120S', '1120S parser')}
                {renderDocAiNumberField('bankStatement', 'Bank statement parser')}
                {renderDocAiNumberField('mortgageStatement', 'Mortgage statement parser')}
                {renderDocAiNumberField('paySlip', 'Pay slip parser')}
                {renderDocAiNumberField('ssa1099', 'SSA-1099 parser')}
                {renderDocAiNumberField('w2Parser', 'W2 parser')}
                {renderDocAiNumberField('w9Parser', 'W9 parser')}
                {renderDocAiNumberField('lendingSplitter', 'Lending document splitter & classifier')}
              </div>
            </div>
            )}

            {/* Procurement Processors */}
            {docAiServiceType === 'Procurement Processors' && (
            <div className="pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Procurement Processors</h3>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Invoice Parser</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('invoiceParser')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.invoiceParser as number}
                      onChange={(e) => updateField('invoiceParser', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('invoiceParser')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Expense Parser</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('expenseParser')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.expenseParser as number}
                      onChange={(e) => updateField('expenseParser', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('expenseParser')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                {renderDocAiNumberField('utilityParser', 'Utility Parser')}
                {renderDocAiNumberField('procurementSplitter', 'Procurement document splitter & classifier')}
              </div>
            </div>
            )}

            {/* Warehouse */}
            {docAiServiceType === 'Warehouse' && (
            <div className="pt-4 border-t border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Warehouse</h3>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Documents Indexed</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('documentsIndexed')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.documentsIndexed as number}
                      onChange={(e) => updateField('documentsIndexed', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('documentsIndexed')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">API Calls Made</label>
                  <div className="flex items-center space-x-2">
                    <button onClick={() => decrementNumber('apiCalls')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Minus className="w-4 h-4 text-blue-600" />
                    </button>
                    <input
                      type="number"
                      value={config.apiCalls as number}
                      onChange={(e) => updateField('apiCalls', Number.parseInt(e.target.value) || 0)}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                      min="0"
                    />
                    <button onClick={() => incrementNumber('apiCalls')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <Plus className="w-4 h-4 text-blue-600" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            )}

            {/* Cost Display */}
            {costResult && (
              <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">Estimated Monthly Cost</span>
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {costResult.totalCost}
                  <span className="text-sm font-normal text-gray-500 ml-1">/ month</span>
                </div>
                
                {costResult.shareableLink && (
                  <div className="mt-4 pt-4 border-t border-blue-200">
                    <a
                      href={costResult.shareableLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View on Google Calculator
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end space-x-3">
            <button onClick={onClose} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
              Cancel
            </button>
            <button 
              onClick={handleCalculateCost}
              disabled={isCalculating}
              className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isCalculating ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Calculating...</span>
                </>
              ) : (
                <span>Calculate Cost</span>
              )}
            </button>
            <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
              Save Configuration
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Render Cloud VPN specific form
  if (serviceKey === 'cloud_vpn') {
    return createPortal(
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
        <div 
          className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2 className="text-xl font-semibold text-gray-900">Cloud VPN configuration</h2>
            <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* Form Content */}
          <div className="p-6 space-y-6">
            {/* Region */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Region
              </label>
              <select
                value={config.region as string}
                onChange={(e) => updateField('region', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="Iowa (us-central1)">Iowa (us-central1)</option>
                <option value="South Carolina (us-east1)">South Carolina (us-east1)</option>
                <option value="Northern Virginia (us-east4)">Northern Virginia (us-east4)</option>
                <option value="Columbus (us-east5)">Columbus (us-east5)</option>
                <option value="Dallas (us-south1)">Dallas (us-south1)</option>
                <option value="Oregon (us-west1)">Oregon (us-west1)</option>
                <option value="Los Angeles (us-west2)">Los Angeles (us-west2)</option>
                <option value="Salt Lake City (us-west3)">Salt Lake City (us-west3)</option>
                <option value="Las Vegas (us-west4)">Las Vegas (us-west4)</option>
                <option value="Montreal (northamerica-northeast1)">Montreal (northamerica-northeast1)</option>
                <option value="Toronto (northamerica-northeast2)">Toronto (northamerica-northeast2)</option>
                <option value="Sao Paulo (southamerica-east1)">Sao Paulo (southamerica-east1)</option>
                <option value="Santiago (southamerica-west1)">Santiago (southamerica-west1)</option>
                <option value="London (europe-west2)">London (europe-west2)</option>
                <option value="Frankfurt (europe-west3)">Frankfurt (europe-west3)</option>
                <option value="Netherlands (europe-west4)">Netherlands (europe-west4)</option>
                <option value="Zurich (europe-west6)">Zurich (europe-west6)</option>
                <option value="Milan (europe-west8)">Milan (europe-west8)</option>
                <option value="Paris (europe-west9)">Paris (europe-west9)</option>
                <option value="Berlin (europe-west10)">Berlin (europe-west10)</option>
                <option value="Finland (europe-north1)">Finland (europe-north1)</option>
                <option value="Belgium (europe-west1)">Belgium (europe-west1)</option>
                <option value="Warsaw (europe-central2)">Warsaw (europe-central2)</option>
                <option value="Madrid (europe-southwest1)">Madrid (europe-southwest1)</option>
                <option value="Tokyo (asia-northeast1)">Tokyo (asia-northeast1)</option>
                <option value="Osaka (asia-northeast2)">Osaka (asia-northeast2)</option>
                <option value="Seoul (asia-northeast3)">Seoul (asia-northeast3)</option>
                <option value="Mumbai (asia-south1)">Mumbai (asia-south1)</option>
                <option value="Delhi (asia-south2)">Delhi (asia-south2)</option>
                <option value="Singapore (asia-southeast1)">Singapore (asia-southeast1)</option>
                <option value="Jakarta (asia-southeast2)">Jakarta (asia-southeast2)</option>
                <option value="Hong Kong (asia-east2)">Hong Kong (asia-east2)</option>
                <option value="Taiwan (asia-east1)">Taiwan (asia-east1)</option>
                <option value="Sydney (australia-southeast1)">Sydney (australia-southeast1)</option>
                <option value="Melbourne (australia-southeast2)">Melbourne (australia-southeast2)</option>
                <option value="Bangkok (asia-southeast3)">Bangkok (asia-southeast3)</option>
                <option value="Doha (me-central1)">Doha (me-central1)</option>
                <option value="Tel Aviv (me-west1)">Tel Aviv (me-west1)</option>
                <option value="Dammam (me-central2)">Dammam (me-central2)</option>
                <option value="Mexico (northamerica-south1)">Mexico (northamerica-south1)</option>
              </select>
            </div>

            {/* Number of tunnels */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Number of tunnels
              </label>
              <div className="flex items-center space-x-2">
                <button onClick={() => decrementNumber('tunnels')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Minus className="w-4 h-4 text-blue-600" />
                </button>
                <input
                  type="number"
                  value={config.tunnels as number}
                  onChange={(e) => updateField('tunnels', Number.parseInt(e.target.value) || 0)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-center"
                  min="0"
                />
                <button onClick={() => incrementNumber('tunnels')} className="p-2 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                  <Plus className="w-4 h-4 text-blue-600" />
                </button>
              </div>
            </div>

            {/* Cost Display */}
            {costResult && (
              <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-600">Estimated Monthly Cost</span>
                </div>
                <div className="text-3xl font-bold text-blue-600">
                  {costResult.totalCost}
                  <span className="text-sm font-normal text-gray-500 ml-1">/ month</span>
                </div>
                
                {costResult.shareableLink && (
                  <div className="mt-4 pt-4 border-t border-blue-200">
                    <a
                      href={costResult.shareableLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View on Google Calculator
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end space-x-3">
            <button onClick={onClose} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
              Cancel
            </button>
            <button 
              onClick={handleCalculateCost}
              disabled={isCalculating}
              className="px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isCalculating ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Calculating...</span>
                </>
              ) : (
                <span>Calculate Cost</span>
              )}
            </button>
            <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
              Save Configuration
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Generic service configuration (for non-cloud-armor services)
  return createPortal(
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}>
      <div 
        className="bg-white rounded-xl shadow-2xl w-full max-w-md max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">{serviceName} configuration</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Service name<span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={config.name as string || ''}
              onChange={(e) => updateField('name', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end space-x-3">
          <button onClick={handleCancel} className="px-4 py-2 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors">
            Cancel
          </button>
          <button onClick={handleSave} className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors">
            Save Configuration
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ============================================
// CUSTOM NODE COMPONENT
// ============================================

interface DesignerServiceNodeProps {
  data: {
    label: string;
    serviceKey: string;
    cluster?: string;
    provider?: 'gcp' | 'aws' | 'azure' | 'external';
    category?: string;
    iconPath?: string;
    width?: number;
    height?: number;
    backgroundColor?: string;
    borderColor?: string;
    borderWidth?: number;
    fillOpacity?: number;
    config?: ServiceConfig;
    cost?: number | null;
    costStatus?: string;
  };
  id: string;
  selected?: boolean;
}

const DesignerServiceNode = ({ data, id, selected }: DesignerServiceNodeProps) => {
  const [hoveredPort, setHoveredPort] = useState<string | null>(null);
  const [showConfigPopup, setShowConfigPopup] = useState(false);
  const { setNodes } = useReactFlow();
  const { onOpenServiceConfig, studio } = React.useContext(ServiceConfigContext);
  
  // Get rich metadata for cost and compliance badges
  const cloudMetadata = getCloudServiceMetadata(data.serviceKey, data.provider || 'gcp');
  const gcpMetadata = getServiceMetadata(data.serviceKey);
  const externalMetadata = getExternalServiceMetadata(data.serviceKey);
  const metadata = cloudMetadata || gcpMetadata || externalMetadata;
  const categoryColor = getCategoryColor(data.category || metadata?.category) || CATEGORY_COLORS.default;
  const iconPath = data.iconPath || getServiceIconPath(data.serviceKey, data.provider);
  
  // Get cost tier info
  const costTierKey = metadata && 'costTier' in metadata ? (metadata as { costTier: keyof typeof COST_TIERS }).costTier : null;
  const costTier = costTierKey ? COST_TIERS[costTierKey] : null;
  
  // Provider-specific accent colors
  const providerAccent = {
    aws: { border: '#FF9900', bg: 'linear-gradient(135deg, #FFF8F0 0%, #FFFFFF 100%)', badge: '#FF9900', text: '#fff' },
    azure: { border: '#0078D4', bg: 'linear-gradient(135deg, #F0F7FF 0%, #FFFFFF 100%)', badge: '#0078D4', text: '#fff' },
    gcp: { border: '#4285F4', bg: 'linear-gradient(135deg, #F0F4FF 0%, #FFFFFF 100%)', badge: '#4285F4', text: '#fff' },
  };
  const prov = (data.provider || 'gcp').toLowerCase() as 'aws' | 'azure' | 'gcp';
  const accent = providerAccent[prov] || providerAccent.gcp;
  
  // Use custom styles if provided, otherwise use provider accent
  const bgColor = data.backgroundColor || '#ffffff';
  const borderColorValue = data.borderColor || accent.border;
  const borderWidthValue = data.borderWidth || 1.5;
  const opacityValue = data.fillOpacity !== undefined ? data.fillOpacity : 1;
  
  // Calculate icon size based on node dimensions (responsive)
  // Default size - increased for better text readability
  const nodeWidth = data.width || 120;
  const nodeHeight = data.height || 120;
  const iconContainerSize = studio ? Math.min(28, nodeHeight * 0.45) : Math.min(nodeWidth, nodeHeight) * 0.5;
  const iconSize = iconContainerSize;
  
  // Handle resize - update node dimensions in real-time for live preview
  const onResize = useCallback((_event: unknown, params: { width: number; height: number }) => {
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === id) {
          return {
            ...node,
            width: params.width,
            height: params.height,
            data: {
              ...node.data,
              width: params.width,
              height: params.height,
            },
          };
        }
        return node;
      })
    );
  }, [id, setNodes]);

  const handleSaveConfig = useCallback((config: ServiceConfig) => {
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === id) {
          const hasCost = config.totalCost !== undefined && config.totalCost !== null;
          let costValue: number | null = null;
          if (hasCost && typeof config.totalCost === 'string') {
            const parsed = Number.parseFloat(config.totalCost.replace(/[^0-9.-]/g, ''));
            costValue = isNaN(parsed) ? null : parsed;
          } else if (hasCost && typeof config.totalCost === 'number') {
            costValue = config.totalCost;
          }
          return {
            ...node,
            data: {
              ...node.data,
              label: config.name || node.data.label,
              configuration: config,
              cost: costValue !== null ? costValue : node.data.cost,
              costStatus: costValue !== null ? 'calculated' : (node.data.costStatus || 'not_calculated'),
              costLastCalculated: costValue !== null ? new Date().toISOString() : node.data.costLastCalculated,
            },
          };
        }
        return node;
      })
    );
  }, [id, setNodes]);
  
  const ports = [
    { side: 'top', slot: 0 as const, left: 25, top: 0, handlePos: Position.Top },
    { side: 'top', slot: 1 as const, left: 50, top: 0, handlePos: Position.Top },
    { side: 'top', slot: 2 as const, left: 75, top: 0, handlePos: Position.Top },
    { side: 'right', slot: 0 as const, left: 100, top: 25, handlePos: Position.Right },
    { side: 'right', slot: 1 as const, left: 100, top: 50, handlePos: Position.Right },
    { side: 'right', slot: 2 as const, left: 100, top: 75, handlePos: Position.Right },
    { side: 'bottom', slot: 0 as const, left: 25, top: 100, handlePos: Position.Bottom },
    { side: 'bottom', slot: 1 as const, left: 50, top: 100, handlePos: Position.Bottom },
    { side: 'bottom', slot: 2 as const, left: 75, top: 100, handlePos: Position.Bottom },
    { side: 'left', slot: 0 as const, left: 0, top: 25, handlePos: Position.Left },
    { side: 'left', slot: 1 as const, left: 0, top: 50, handlePos: Position.Left },
    { side: 'left', slot: 2 as const, left: 0, top: 75, handlePos: Position.Left },
  ];

  return (
    <div
      data-id={id}
      className={`
        relative flex flex-col items-center justify-center p-2 rounded-2xl 
        cursor-pointer group backdrop-blur-sm transition-all duration-200 ease-out
        ${studio ? '!rounded-lg shadow-sm' : selected
          ? 'shadow-[0_0_0_2.5px_rgba(59,130,246,0.6),0_10px_25px_rgba(59,130,246,0.18)] scale-105 z-10' 
          : 'shadow-[0_2px_8px_rgba(0,0,0,0.06)] hover:shadow-[0_6px_20px_rgba(0,0,0,0.1)] hover:scale-105'
        }
      `}
      style={{
        width: nodeWidth,
        height: nodeHeight,
        minWidth: 60,
        minHeight: 60,
        borderColor: studio ? (selected ? '#c74717' : '#c9d0d9') : (selected ? '#3B82F6' : borderColorValue),
        borderWidth: selected ? 2.5 : borderWidthValue,
        borderStyle: 'solid',
        opacity: opacityValue,
        background: studio ? (selected ? '#fdf7f3' : '#ffffff') : (data.backgroundColor ? bgColor : accent.bg),
      }}
    >
      {/* Provider accent bar at top */}
      {!studio && <div className="absolute top-0 left-0 right-0 h-[3px] rounded-t-2xl" style={{ background: accent.border }} />}
      {/* Resize handles - only show when selected */}
      <NodeResizer
        isVisible={selected === true}
        minWidth={60}
        minHeight={60}
        lineClassName="!border-blue-400 !opacity-0"
        handleClassName="!w-2 !h-2 !bg-blue-500 !border-white !border-2 !rounded-full opacity-50 hover:opacity-100"
        onResize={onResize}
      />
      {/* Connection Ports - Hidden by default, visible on hover */}
      {ports.map((port) => {
        const baseKey = `${port.side}-${port.slot}`;
        const sourceId = port.slot === 1 ? `${port.side}-source` : `${port.side}-source-${port.slot}`;
        const targetId = port.slot === 1 ? `${port.side}-target` : `${port.side}-target-${port.slot}`;
        // Center every port exactly on its anchor point on all four sides so
        // the dots are perfectly symmetric on the node border (no inside/outside
        // drift between sides).
        const transform = 'translate(-50%, -50%)';

        return (
          <React.Fragment key={baseKey}>
            <Handle
              type="source"
              position={port.handlePos}
              id={sourceId}
              isConnectable={true}
              style={{ left: `${port.left}%`, top: `${port.top}%`, transform }}
              className={
                `
                !absolute !border-2 !border-white transition-all duration-200 !cursor-crosshair !rounded-full
                ${hoveredPort === baseKey
                  ? '!bg-blue-500 !w-3.5 !h-3.5 !z-50 !shadow-lg'
                  : `!w-2.5 !h-2.5 !opacity-0 group-hover:!opacity-70 hover:!opacity-100 hover:!w-3 hover:!h-3 !z-40 ${prov === 'azure' ? '!bg-sky-500' : prov === 'aws' ? '!bg-orange-500' : '!bg-blue-500'}`
                }
              `
              }
              onMouseEnter={() => setHoveredPort(baseKey)}
              onMouseLeave={() => setHoveredPort(null)}
            />
            <Handle
              type="target"
              position={port.handlePos}
              id={targetId}
              isConnectable={true}
              style={{ left: `${port.left}%`, top: `${port.top}%`, transform }}
              className="!absolute !opacity-0 !w-2.5 !h-2.5 !border-0 group-hover:!opacity-30"
            />
          </React.Fragment>
        );
      })}
      
      {/* Category and Cost badges removed for cleaner visual */}
      
      {/* Service Icon */}
      <div 
        className="flex items-center justify-center transition-transform duration-200"
        style={{ 
          width: iconContainerSize,
          height: iconContainerSize,
        }}
      >
        <Image
          src={iconPath}
          alt={data.label}
          width={Math.round(iconSize)}
          height={Math.round(iconSize)}
          unoptimized
          className="object-contain drop-shadow-sm"
          style={{ width: iconSize, height: iconSize }}
          draggable={false}
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            const p = (data.provider || '').toLowerCase();
            if (!target.dataset.retried) {
              // First fallback: try computing icon path from serviceKey
              target.dataset.retried = '1';
              const computed = getServiceIconPath(data.serviceKey, data.provider);
              if (computed !== target.src && !computed.includes('cloud_generic')) {
                target.src = computed;
                return;
              }
            }
            if (target.dataset.retried === '1') {
              // Second fallback: provider generic icon
              target.dataset.retried = '2';
              target.src = p === 'aws'
                ? '/logo-cloud/aws/Cloud-WAN.svg'
                : p === 'azure'
                ? '/logo-cloud/azure/10086-icon-service-Storage-Accounts.svg'
                : '/logo-cloud/gcp_svg/cloud.svg';
            }
          }}
        />
      </div>
      
      {/* Service Label */}
      <div className="mt-1.5 text-[11px] font-semibold text-center leading-tight px-1 text-gray-800 line-clamp-2 max-w-full">
        {data.label}
      </div>
      {/* Cost badge - shown when cost is calculated */}
      {typeof data.cost === 'number' && data.cost > 0 && data.costStatus === 'calculated' && (
        <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-green-500 text-white shadow-sm whitespace-nowrap z-10 flex items-center gap-0.5">
          <span>$</span>
          {data.cost < 1 ? data.cost.toFixed(2) : data.cost < 1000 ? Math.round(data.cost).toLocaleString() : `${(data.cost / 1000).toFixed(1)}k`}
          <span className="font-normal text-green-100">/mo</span>
        </div>
      )}
      {/* Provider micro-badge */}
      {!studio && <div
        className="absolute bottom-1 right-1.5 px-1 py-0.5 rounded text-[7px] font-bold uppercase tracking-wider opacity-60 group-hover:opacity-100 transition-opacity"
        style={{ background: accent.badge, color: accent.text }}
      >
        {prov}
      </div>}

      {/* Settings Button - Only visible when selected */}
      {selected && !studio && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenServiceConfig) {
              onOpenServiceConfig({
                serviceId: id,
                serviceKey: data.serviceKey,
                serviceName: data.label,
                provider: data.provider,
                iconPath: iconPath,
                config: (data as any)?.configuration ?? (data as any)?.config ?? {},
              });
            } else {
              setShowConfigPopup(true);
            }
          }}
          className="absolute -top-2 -right-2 w-6 h-6 bg-white border border-gray-200 hover:border-blue-400 text-gray-600 hover:text-blue-500 rounded-full flex items-center justify-center shadow-md transition-all duration-200 hover:scale-110 z-20"
          title="Configure service"
        >
          <Settings className="w-3 h-3" />
        </button>
      )}

      {/* Configuration Popup */}
      {showConfigPopup && !onOpenServiceConfig && (
        <ServiceConfigurationPopup
          serviceKey={data.serviceKey}
          serviceName={data.label}
          onClose={() => setShowConfigPopup(false)}
          onSave={handleSaveConfig}
          initialConfig={(((data as any)?.configuration ?? (data as any)?.config ?? {}) as any)}
        />
      )}
    </div>
  );
};

// ============================================
// SMART CONNECTION PANEL
// ============================================

interface ConnectionSuggestion {
  from: string;
  to: string;
  toLabel: string;
  reason: string;
  confidence: number;
  icon: React.ElementType;
}

function SmartConnectionPanelInner({ selectedNodeId }: { selectedNodeId: string | null }) {
  const [suggestions, setSuggestions] = useState<ConnectionSuggestion[]>([]);
  const [isVisible, setIsVisible] = useState(true);
  const { getNodes, getEdges, addEdges } = useReactFlow();

  useEffect(() => {
    if (!selectedNodeId) {
      setSuggestions([]);
      return;
    }

    const nodes = getNodes();
    const edges = getEdges();
    const selectedNode = nodes.find(n => n.id === selectedNodeId);
    
    if (!selectedNode) return;

    const newSuggestions = generateSuggestions(selectedNode as DesignerNode, nodes as DesignerNode[], edges);
    setSuggestions(newSuggestions);
    setIsVisible(true);
  }, [selectedNodeId, getNodes, getEdges]);

  const handleApplySuggestion = (suggestion: ConnectionSuggestion) => {
    const newEdge = {
      id: `${suggestion.from}-${suggestion.to}-${Date.now()}`,
      source: suggestion.from,
      target: suggestion.to,
      type: 'custom',
      data: { label: suggestion.reason },
      animated: false,
      style: { stroke: '#3B82F6', strokeWidth: 2.5 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 20,
        height: 20,
        color: '#3B82F6',
      },
      sourceHandle: null,
      targetHandle: null,
    };
    
    addEdges([newEdge]);
    setSuggestions(prev => prev.filter(s => s.to !== suggestion.to));
  };

  if (!selectedNodeId || suggestions.length === 0 || !isVisible) return null;

  return (
    <div className="absolute top-4 right-4 bg-white rounded-xl shadow-2xl border border-gray-200 p-4 w-80 z-50 animate-in slide-in-from-right duration-300">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-lg flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900 text-sm">Smart Connections</h3>
            <p className="text-xs text-gray-500">AI-powered suggestions</p>
          </div>
        </div>
        <button 
          onClick={() => setIsVisible(false)}
          className="text-gray-400 hover:text-gray-600 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      
      <div className="space-y-2">
        {suggestions.map((suggestion, idx) => (
          <button
            key={idx}
            onClick={() => handleApplySuggestion(suggestion)}
            className="w-full flex items-center justify-between p-3 bg-gradient-to-r from-blue-50 to-indigo-50 hover:from-blue-100 hover:to-indigo-100 rounded-lg transition-all group border border-blue-100 hover:border-blue-300 hover:shadow-md"
          >
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                <suggestion.icon className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-left">
                <div className="text-sm font-medium text-gray-900">{suggestion.toLabel}</div>
                <div className="text-xs text-gray-600">{suggestion.reason}</div>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold text-blue-600">{suggestion.confidence}%</span>
              <ArrowRight className="w-4 h-4 text-blue-600 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function generateSuggestions(selectedNode: DesignerNode, allNodes: DesignerNode[], existingEdges: Edge[]): ConnectionSuggestion[] {
  const suggestions: ConnectionSuggestion[] = [];
  const serviceKey = selectedNode.data?.serviceKey?.toLowerCase() || '';
  
  const connectedNodeIds = new Set(
    existingEdges
      .filter(e => e.source === selectedNode.id || e.target === selectedNode.id)
      .map(e => e.source === selectedNode.id ? e.target : e.source)
  );

  allNodes.forEach(node => {
    if (node.id === selectedNode.id || connectedNodeIds.has(node.id)) return;
    
    const targetKey = node.data?.serviceKey?.toLowerCase() || '';
    const targetLabel = node.data?.label || 'Service';
    
    if (serviceKey.includes('compute') || serviceKey.includes('gce') || serviceKey.includes('gke')) {
      if (targetKey.includes('sql') || targetKey.includes('database') || targetKey.includes('spanner')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Store application data',
          confidence: 95,
          icon: Database,
        });
      }
      if (targetKey.includes('storage') || targetKey.includes('gcs')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Store files and media',
          confidence: 90,
          icon: HardDrive,
        });
      }
    }
    
    if (serviceKey.includes('load_balancing') || serviceKey.includes('cdn')) {
      if (targetKey.includes('compute') || targetKey.includes('gke') || targetKey.includes('run')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Distribute traffic',
          confidence: 95,
          icon: Server,
        });
      }
    }
    
    if (serviceKey.includes('bigquery')) {
      if (targetKey.includes('storage') || targetKey.includes('gcs')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Load data from storage',
          confidence: 90,
          icon: HardDrive,
        });
      }
    }
  });

  return suggestions.sort((a, b) => b.confidence - a.confidence).slice(0, 4);
}

// ============================================
// FLOATING TOOLBAR
// ============================================

function FloatingToolbarInner({ 
  selectedNodeId, 
  onStartConnection 
}: { 
  selectedNodeId: string | null;
  onStartConnection: (nodeId: string) => void;
}) {
  // Disabled - returning null to hide copy/delete circles
  return null;
  
  const [isExpanded, setIsExpanded] = useState(false);
  const { getNode, deleteElements, addNodes } = useReactFlow();

  if (!selectedNodeId) return null;

  const selectedNode = getNode(selectedNodeId);
  if (!selectedNode) return null;

  const handleDelete = () => {
    deleteElements({ nodes: [{ id: selectedNodeId }] });
  };

  const handleDuplicate = () => {
    const newNode = {
      ...selectedNode,
      id: `${selectedNode.id}-copy-${Date.now()}`,
      position: {
        x: (selectedNode.position?.x || 0) + 50,
        y: (selectedNode.position?.y || 0) + 50,
      },
      selected: false,
    };
    addNodes([newNode]);
  };

  return (
    <div
      className="absolute z-50 flex items-center space-x-2 animate-in fade-in zoom-in duration-200"
      style={{
        left: `${(selectedNode.position?.x || 0) + 170}px`,
        top: `${(selectedNode.position?.y || 0) + 60}px`,
      }}
    >
      <button 
        onClick={handleDuplicate}
        onMouseEnter={() => setIsExpanded(true)}
        className="w-9 h-9 bg-white hover:bg-gray-50 border-2 border-gray-200 hover:border-gray-400 rounded-full shadow flex items-center justify-center transition-all hover:scale-110"
        title="Duplicate"
      >
        <Copy className="w-4 h-4 text-gray-600" />
      </button>

      {isExpanded && (
        <div 
          className="flex items-center space-x-2 animate-in slide-in-from-left duration-200"
          onMouseLeave={() => setIsExpanded(false)}
        >
          <button 
            onClick={handleDelete}
            className="w-9 h-9 bg-white hover:bg-red-50 border-2 border-red-200 hover:border-red-400 rounded-full shadow flex items-center justify-center transition-all hover:scale-110"
            title="Delete"
          >
            <Trash2 className="w-4 h-4 text-red-600" />
          </button>
        </div>
      )}
    </div>
  );
}

// ============================================
// CONNECTION STYLE PICKER (Enhanced)
// ============================================

const connectionTypes = [
  { id: 'straight', name: 'Straight', preview: 'M 5,25 L 55,25' },
  { id: 'elbow', name: 'Elbow', preview: 'M 5,10 L 5,25 L 55,25 L 55,40' },
  { id: 'curved', name: 'Curved', preview: 'M 5,25 Q 30,5 55,25' },
  { id: 'step', name: 'Step', preview: 'M 5,10 L 30,10 L 30,40 L 55,40' },
];

const lineStyles = [
  { id: 'solid', name: 'Solid', dasharray: '0' },
  { id: 'dashed', name: 'Dashed', dasharray: '8 4' },
  { id: 'dotted', name: 'Dotted', dasharray: '2 4' },
];

const edgeColors = [
  { id: 'blue', name: 'Blue', value: '#3B82F6' },
  { id: 'green', name: 'Green', value: '#10B981' },
  { id: 'red', name: 'Red', value: '#EF4444' },
  { id: 'orange', name: 'Orange', value: '#F59E0B' },
  { id: 'purple', name: 'Purple', value: '#8B5CF6' },
  { id: 'gray', name: 'Gray', value: '#6B7280' },
];

const arrowStyles = [
  { id: 'none', name: 'None' },
  { id: 'end', name: 'End →' },
  { id: 'start', name: '← Start' },
  { id: 'both', name: '← Both →' },
];

function EdgeStylePanel({ selectedEdgeId, edges }: { selectedEdgeId: string | null; edges: DesignerEdge[] }) {
  const { setEdges } = useReactFlow();
  const selectedEdge = edges.find(e => e.id === selectedEdgeId);
  
  const [lineType, setLineType] = useState(selectedEdge?.data?.connectionStyle || 'straight');
  const [lineStyle, setLineStyle] = useState<string>('solid');
  const [arrowDirection, setArrowDirection] = useState('end');
  const [lineWidth, setLineWidth] = useState(2);
  const [lineColor, setLineColor] = useState((selectedEdge?.style as any)?.stroke || '#3B82F6');
  const [showTooltip, setShowTooltip] = useState(selectedEdge?.data?.showTooltip !== false);
  const [tooltipText, setTooltipText] = useState(selectedEdge?.data?.message || 'Connection');

  if (!selectedEdgeId) return null;

  const updateEdge = (updates: Partial<DesignerEdge>) => {
    setEdges(eds => eds.map(edge => {
      if (edge.id === selectedEdgeId) {
        return { ...edge, ...updates };
      }
      return edge;
    }));
  };

  const handleTypeChange = (type: string) => {
    setLineType(type);
    const typeMap: Record<string, 'default' | 'straight' | 'step' | 'smoothstep'> = {
      'straight': 'straight',
      'elbow': 'smoothstep',
      'curved': 'default',
      'step': 'step',
    };
    updateEdge({ 
      type: typeMap[type] || 'straight',
      data: { ...selectedEdge?.data, connectionStyle: type }
    });
  };

  const handleStyleChange = (style: string) => {
    setLineStyle(style);
    const lineStyleDef = lineStyles.find(s => s.id === style);
    // For solid, use '0' to explicitly clear any dash pattern
    const dasharray = style === 'solid' ? '0' : (lineStyleDef?.dasharray || undefined);
    updateEdge({
      style: { 
        ...selectedEdge?.style, 
        strokeDasharray: dasharray
      },
      data: { ...selectedEdge?.data, strokeStyle: style as any }
    });
  };

  const handleColorChange = (color: string) => {
    setLineColor(color);

    const syncMarker = (m: any) => {
      if (!m || typeof m === 'string') return m;
      return { ...m, color };
    };

    updateEdge({
      style: { 
        ...selectedEdge?.style, 
        stroke: color 
      },
      markerEnd: syncMarker(selectedEdge?.markerEnd),
      markerStart: syncMarker(selectedEdge?.markerStart)
    });
  };

  const handleArrowDirectionChange = (direction: string) => {
    setArrowDirection(direction);
    const arrowMarker = {
      type: MarkerType.ArrowClosed,
      width: 20,
      height: 20,
      color: lineColor,
    };
    
    if (direction === 'none') {
      updateEdge({ markerEnd: undefined as any, markerStart: undefined as any });
    } else if (direction === 'end') {
      updateEdge({ markerEnd: arrowMarker, markerStart: undefined as any });
    } else if (direction === 'start') {
      updateEdge({ markerEnd: undefined as any, markerStart: arrowMarker });
    } else if (direction === 'both') {
      updateEdge({ markerEnd: arrowMarker, markerStart: arrowMarker });
    }
  };

  const handleWidthChange = (width: number) => {
    setLineWidth(width);
    updateEdge({
      style: { ...selectedEdge?.style, strokeWidth: width }
    });
  };

  const handleTooltipToggle = (enabled: boolean) => {
    setShowTooltip(enabled);
    updateEdge({
      data: { ...selectedEdge?.data, showTooltip: enabled }
    });
  };

  const handleTooltipTextChange = (text: string) => {
    setTooltipText(text);
    updateEdge({
      data: { ...selectedEdge?.data, message: text }
    });
  };

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-white rounded-xl shadow-xl border border-gray-200 p-3 z-50 min-w-[420px]">
      <div className="flex gap-4">
        {/* Line Type */}
        <div className="flex-1">
          <div className="text-[10px] font-semibold text-gray-500 mb-2 uppercase">Line Type</div>
          <div className="flex gap-1">
            {connectionTypes.map(type => (
              <button
                key={type.id}
                onClick={() => handleTypeChange(type.id)}
                className={`p-2 rounded-lg transition-all ${
                  lineType === type.id
                    ? 'bg-blue-100 border border-blue-400'
                    : 'bg-gray-50 border border-transparent hover:bg-gray-100'
                }`}
                title={type.name}
              >
                <svg width="40" height="30" viewBox="0 0 60 50">
                  <path
                    d={type.preview}
                    fill="none"
                    stroke={lineType === type.id ? '#3B82F6' : '#6B7280'}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            ))}
          </div>
        </div>

        {/* Line Style */}
        <div>
          <div className="text-[10px] font-semibold text-gray-500 mb-2 uppercase">Style</div>
          <div className="flex gap-1">
            {lineStyles.map(style => (
              <button
                key={style.id}
                onClick={() => handleStyleChange(style.id)}
                className={`px-3 py-2 rounded-lg transition-all ${
                  lineStyle === style.id
                    ? 'bg-blue-100 border border-blue-400'
                    : 'bg-gray-50 border border-transparent hover:bg-gray-100'
                }`}
                title={style.name}
              >
                <svg width="30" height="16" viewBox="0 0 30 16">
                  <line
                    x1="2" y1="8" x2="28" y2="8"
                    stroke={lineStyle === style.id ? '#3B82F6' : '#6B7280'}
                    strokeWidth="3"
                    strokeDasharray={style.dasharray}
                  />
                </svg>
              </button>
            ))}
          </div>
        </div>

        {/* Arrows */}
        <div>
          <div className="text-[10px] font-semibold text-gray-500 mb-2 uppercase">Arrows</div>
          <div className="flex gap-1">
            {arrowStyles.map(arrow => (
              <button
                key={arrow.id}
                onClick={() => handleArrowDirectionChange(arrow.id)}
                className={`px-2 py-2 rounded-lg transition-all ${
                  arrowDirection === arrow.id
                    ? 'bg-blue-100 border border-blue-400'
                    : 'bg-gray-50 border border-transparent hover:bg-gray-100'
                }`}
                title={arrow.name}
              >
                <svg width="32" height="16" viewBox="0 0 32 16">
                  {/* Line */}
                  <line x1="6" y1="8" x2="26" y2="8" stroke={arrowDirection === arrow.id ? '#3B82F6' : '#6B7280'} strokeWidth="2" />
                  {/* Start arrow (left) */}
                  {(arrow.id === 'start' || arrow.id === 'both') && (
                    <path d="M 10,8 L 4,4 L 4,12 Z" fill={arrowDirection === arrow.id ? '#3B82F6' : '#6B7280'} />
                  )}
                  {/* End arrow (right) */}
                  {(arrow.id === 'end' || arrow.id === 'both') && (
                    <path d="M 22,8 L 28,4 L 28,12 Z" fill={arrowDirection === arrow.id ? '#3B82F6' : '#6B7280'} />
                  )}
                </svg>
              </button>
            ))}
          </div>
        </div>

        {/* Line Width */}
        <div>
          <div className="text-[10px] font-semibold text-gray-500 mb-2 uppercase">Width</div>
          <input
            type="range"
            min="1"
            max="6"
            value={lineWidth}
            onChange={(e) => handleWidthChange(Number.parseInt(e.target.value))}
            className="w-16 h-6 accent-blue-500"
          />
          <div className="text-[10px] text-center text-gray-500">{lineWidth}px</div>
        </div>

        {/* Color */}
        <div>
          <div className="text-[10px] font-semibold text-gray-500 mb-2 uppercase">Color</div>
          <div className="flex gap-1">
            {edgeColors.map(color => (
              <button
                key={color.id}
                onClick={() => handleColorChange(color.value)}
                className={`w-6 h-6 rounded-full transition-all ${
                  lineColor === color.value
                    ? 'ring-2 ring-offset-1 ring-blue-400 scale-110'
                    : 'hover:scale-105'
                }`}
                style={{ backgroundColor: color.value }}
                title={color.name}
              />
            ))}
          </div>
        </div>

        {/* Tooltip Toggle */}
        <div>
          <div className="text-[10px] font-semibold text-gray-500 mb-2 uppercase">Info Popup</div>
          <button
            onClick={() => handleTooltipToggle(!showTooltip)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              showTooltip
                ? 'bg-blue-500 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {showTooltip ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Tooltip Text Input - Second Row */}
      {showTooltip && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <div className="text-[10px] font-semibold text-gray-500 mb-2 uppercase">Popup Text</div>
          <input
            type="text"
            value={tooltipText}
            onChange={(e) => handleTooltipTextChange(e.target.value)}
            placeholder="Enter tooltip text..."
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
          />
        </div>
      )}
    </div>
  );
}

// ============================================
// SHAPE NODE COMPONENT
// ============================================

function ShapeNode({ data, selected, id }: { data: DesignerNodeData; selected?: boolean; id: string }) {
  const { setNodes } = useReactFlow();
  const width = data.width || 100;
  const height = data.height || 80;
  const fill = data.fill || '#ffffff';
  const stroke = data.stroke || '#3B82F6';
  const strokeWidth = data.strokeWidth || 2;
  const shapeType = data.shapeType || 'rectangle';
  const fillOpacity = data.fillOpacity !== undefined ? data.fillOpacity : 1;

  // Handle resize - update node dimensions in real-time for live preview
  // Also update the node's width/height properties so ReactFlow recalculates edge positions
  const onResize = useCallback((_event: unknown, params: { width: number; height: number }) => {
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === id) {
          return {
            ...node,
            width: params.width,
            height: params.height,
            data: {
              ...node.data,
              width: params.width,
              height: params.height,
            },
          };
        }
        return node;
      })
    );
  }, [id, setNodes]);

  const renderShape = () => {
    const sw = strokeWidth;
    const w = width;
    const h = height;
    
    switch (shapeType) {
      case 'circle':
        return (
          <ellipse
            cx={w / 2}
            cy={h / 2}
            rx={(w - sw * 2) / 2}
            ry={(h - sw * 2) / 2}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'triangle':
        return (
          <path
            d={`M${w / 2} ${sw} L${w - sw} ${h - sw} L${sw} ${h - sw} Z`}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'diamond':
        return (
          <path
            d={`M${w / 2} ${sw} L${w - sw} ${h / 2} L${w / 2} ${h - sw} L${sw} ${h / 2} Z`}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'hexagon':
        const hw = w - sw * 2;
        const hh = h - sw * 2;
        const hx = sw;
        const hy = sw;
        return (
          <path
            d={`M${hx + hw * 0.25} ${hy} L${hx + hw * 0.75} ${hy} L${hx + hw} ${hy + hh * 0.5} L${hx + hw * 0.75} ${hy + hh} L${hx + hw * 0.25} ${hy + hh} L${hx} ${hy + hh * 0.5} Z`}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'parallelogram':
        return (
          <path
            d={`M${w * 0.2} ${sw} L${w - sw} ${sw} L${w * 0.8} ${h - sw} L${sw} ${h - sw} Z`}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'cylinder':
        const ry = h * 0.15;
        const rx = w / 2 - sw;
        return (
          <g>
            <path
              d={`M${sw} ${ry + sw} L${sw} ${h - ry - sw} A${rx} ${ry} 0 0 0 ${w - sw} ${h - ry - sw} L${w - sw} ${ry + sw}`}
              fill={fill}
              fillOpacity={fillOpacity}
              stroke={stroke}
              strokeWidth={sw}
            />
            <ellipse cx={w / 2} cy={ry + sw} rx={rx} ry={ry} fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={sw} />
          </g>
        );
      case 'cloud':
        return (
          <path
            d={`M${w * 0.15} ${h * 0.6} C${w * 0.05} ${h * 0.6} ${w * 0.02} ${h * 0.45} ${w * 0.1} ${h * 0.35} C${w * 0.05} ${h * 0.2} ${w * 0.2} ${h * 0.1} ${w * 0.35} ${h * 0.15} C${w * 0.4} ${h * 0.05} ${w * 0.55} ${h * 0.02} ${w * 0.65} ${h * 0.12} C${w * 0.8} ${h * 0.05} ${w * 0.95} ${h * 0.2} ${w * 0.9} ${h * 0.4} C${w * 0.98} ${h * 0.5} ${w * 0.95} ${h * 0.7} ${w * 0.8} ${h * 0.75} L${w * 0.2} ${h * 0.75} C${w * 0.08} ${h * 0.75} ${w * 0.02} ${h * 0.65} ${w * 0.15} ${h * 0.6} Z`}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'capsule':
      case 'terminator':
        return (
          <rect
            x={sw}
            y={sw}
            width={w - sw * 2}
            height={h - sw * 2}
            rx={h / 2}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'document':
        return (
          <path
            d={`M${sw} ${sw} L${w - sw} ${sw} L${w - sw} ${h * 0.75} Q${w / 2} ${h + sw * 2} ${sw} ${h * 0.75} Z`}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'arrow_right':
        return (
          <path
            d={`M${sw} ${h * 0.35} L${w * 0.6} ${h * 0.35} L${w * 0.6} ${sw} L${w - sw} ${h / 2} L${w * 0.6} ${h - sw} L${w * 0.6} ${h * 0.65} L${sw} ${h * 0.65} Z`}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'arrow_left':
        return (
          <path
            d={`M${w - sw} ${h * 0.35} L${w * 0.4} ${h * 0.35} L${w * 0.4} ${sw} L${sw} ${h / 2} L${w * 0.4} ${h - sw} L${w * 0.4} ${h * 0.65} L${w - sw} ${h * 0.65} Z`}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'server':
        return (
          <g>
            <rect x={sw} y={sw} width={w - sw * 2} height={h - sw * 2} rx={4} fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={sw} />
            <line x1={sw + 8} y1={h * 0.25} x2={w - sw - 8} y2={h * 0.25} stroke={stroke} strokeWidth={sw} />
            <line x1={sw + 8} y1={h * 0.75} x2={w - sw - 8} y2={h * 0.75} stroke={stroke} strokeWidth={sw} />
            <circle cx={w / 2} cy={h / 2} r={4} fill={stroke} />
          </g>
        );
      case 'router':
        return (
          <g>
            <circle cx={w / 2} cy={h / 2} r={(Math.min(w, h) - sw * 2) / 2} fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={sw} />
            <line x1={w * 0.25} y1={h / 2} x2={w * 0.75} y2={h / 2} stroke={stroke} strokeWidth={sw} />
            <line x1={w / 2} y1={h * 0.25} x2={w / 2} y2={h * 0.75} stroke={stroke} strokeWidth={sw} />
          </g>
        );
      case 'container':
        return (
          <rect
            x={sw}
            y={sw}
            width={w - sw * 2}
            height={h - sw * 2}
            rx={4}
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
            strokeDasharray="8 4"
          />
        );
      case 'browser':
        return (
          <g>
            <rect x={sw} y={sw} width={w - sw * 2} height={h - sw * 2} rx={4} fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={sw} />
            <line x1={sw} y1={h * 0.2} x2={w - sw} y2={h * 0.2} stroke={stroke} strokeWidth={sw} />
            <circle cx={w * 0.1} cy={h * 0.1} r={3} fill="#FF5F57" />
            <circle cx={w * 0.2} cy={h * 0.1} r={3} fill="#FFBD2E" />
            <circle cx={w * 0.3} cy={h * 0.1} r={3} fill="#28C840" />
          </g>
        );
      case 'rounded_rectangle':
        return (
          <rect
            x={sw}
            y={sw}
            width={w - sw * 2}
            height={h - sw * 2}
            rx={12}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
      case 'rectangle':
      default:
        return (
          <rect
            x={sw}
            y={sw}
            width={w - sw * 2}
            height={h - sw * 2}
            rx={0}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
          />
        );
    }
  };

  return (
    <div
      className="relative group"
      style={{ 
        width, 
        height, 
        minWidth: 50, 
        minHeight: 50,
        outline: selected ? '2px solid #22C55E' : 'none',
        outlineOffset: '2px',
      }}
    >
      {/* Resize handles for shapes - green when selected */}
      <NodeResizer
        isVisible={selected === true}
        minWidth={50}
        minHeight={50}
        lineClassName="!border-green-500"
        handleClassName="!w-3 !h-3 !bg-green-500 !border-white !border-2 !rounded-sm"
        onResize={onResize}
      />
      <Handle type="source" position={Position.Top} id="top" className="!bg-green-500 !w-3 !h-3 !opacity-0 group-hover:!opacity-100 transition-opacity" />
      <Handle type="source" position={Position.Left} id="left" className="!bg-green-500 !w-3 !h-3 !opacity-0 group-hover:!opacity-100 transition-opacity" />
      <svg width={width} height={height} className="overflow-visible">
        {renderShape()}
      </svg>
      <Handle type="source" position={Position.Bottom} id="bottom" className="!bg-green-500 !w-3 !h-3 !opacity-0 group-hover:!opacity-100 transition-opacity" />
      <Handle type="source" position={Position.Right} id="right" className="!bg-green-500 !w-3 !h-3 !opacity-0 group-hover:!opacity-100 transition-opacity" />
    </div>
  );
}

// ============================================
// TEXT NODE COMPONENT
// ============================================

function TextNode({ id, data, selected }: { id: string; data: any; selected?: boolean }) {
  const { setNodes } = useReactFlow();
  // Auto-edit mode when node is first created (data.autoEdit flag)
  const [isEditing, setIsEditing] = useState(data.autoEdit === true);
  const [text, setText] = useState(data.text || '');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const initializedRef = useRef(false);

  // Auto-focus when editing starts or on first render with autoEdit
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [isEditing]);

  // Outside-click detection: close textarea when clicking elsewhere on canvas
  useEffect(() => {
    if (!isEditing) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (textareaRef.current && !textareaRef.current.contains(e.target as Node)) {
        setIsEditing(false);
        // Save text when clicking outside
        setNodes(nds => nds.map(n => {
          if (n.id === id) {
            return { ...n, data: { ...n.data, text } };
          }
          return n;
        }));
      }
    };
    // Use capture phase to catch clicks before ReactFlow handles them
    document.addEventListener('mousedown', handleClickOutside, true);
    return () => document.removeEventListener('mousedown', handleClickOutside, true);
  }, [isEditing, text, id, setNodes]);

  // If autoEdit arrives via a later data update, enter edit mode reliably
  useEffect(() => {
    if (data.autoEdit === true && !isEditing) {
      setIsEditing(true);
    }
  }, [data.autoEdit, isEditing]);

  // Clear autoEdit flag after first render
  useEffect(() => {
    if (data.autoEdit && !initializedRef.current) {
      initializedRef.current = true;
      // Remove autoEdit flag from node data
      setTimeout(() => {
        setNodes(nds => nds.map(n => {
          if (n.id === id && n.data.autoEdit) {
            return { ...n, data: { ...n.data, autoEdit: false } };
          }
          return n;
        }));
      }, 100);
    }
  }, [data.autoEdit, id, setNodes]);

  const handleDoubleClick = () => {
    setIsEditing(true);
  };

  const handleClick = (e: React.MouseEvent) => {
    // First click selects (handled by ReactFlow). Second click (while selected) enters edit mode.
    if (selected && !isEditing) {
      e.stopPropagation();
      setIsEditing(true);
    }
  };

  const handleBlur = () => {
    setIsEditing(false);
    setNodes(nds => nds.map(n => {
      if (n.id === id) {
        return { ...n, data: { ...n.data, text } };
      }
      return n;
    }));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setIsEditing(false);
    }
  };

  return (
    <div
      className={`relative group min-w-[100px] min-h-[40px] p-2 ${selected ? 'ring-2 ring-blue-500' : ''}`}
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
    >
      <NodeResizer
        isVisible={selected === true}
        minWidth={100}
        minHeight={40}
        lineClassName="!border-blue-500"
        handleClassName="!w-3 !h-3 !bg-blue-500 !border-white !border-2 !rounded-sm"
      />
      <Handle type="source" position={Position.Top} id="top" className="!bg-green-500 !w-3 !h-3 !opacity-0 group-hover:!opacity-100 transition-opacity" />
      <Handle type="source" position={Position.Left} id="left" className="!bg-green-500 !w-3 !h-3 !opacity-0 group-hover:!opacity-100 transition-opacity" />
      
      {isEditing ? (
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className="nodrag w-full h-full min-h-[60px] p-2 border-none outline-none resize-none bg-transparent"
          style={{
            fontSize: data.fontSize || 14,
            fontFamily: data.fontFamily || 'Inter, sans-serif',
            color: data.color || '#1F2937',
            fontWeight: data.fontWeight || 'normal',
            textAlign: data.textAlign || 'left',
          }}
        />
      ) : (
        <div
          className="nodrag whitespace-pre-wrap break-words cursor-text"
          style={{
            fontSize: data.fontSize || 14,
            fontFamily: data.fontFamily || 'Inter, sans-serif',
            color: data.color || '#1F2937',
            fontWeight: data.fontWeight || 'normal',
            fontStyle: data.fontStyle || 'normal',
            textAlign: data.textAlign || 'left',
            minHeight: '20px',
          }}
        >
          {text || <span className="text-gray-400 italic">Click to edit</span>}
        </div>
      )}
      
      <Handle type="source" position={Position.Bottom} id="bottom" className="!bg-green-500 !w-3 !h-3 !opacity-0 group-hover:!opacity-100 transition-opacity" />
      <Handle type="source" position={Position.Right} id="right" className="!bg-green-500 !w-3 !h-3 !opacity-0 group-hover:!opacity-100 transition-opacity" />
    </div>
  );
}

// ============================================
// NODE TYPES & EDGE TYPES
// ============================================

const nodeTypes = {
  designerService: DesignerServiceNode,
  shapeNode: ShapeNode,
  shape: ShapeNode, // Alias for drag-drop compatibility
  textNode: TextNode,
};


// ============================================
// MAIN CANVAS COMPONENT
// ============================================

export interface EdgeStyleUpdate {
  color?: string | undefined;
  strokeWidth?: number | undefined;
  animated?: boolean | undefined;
  type?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier' | undefined;
  markerEnd?: 'arrow' | 'arrowclosed' | 'none' | undefined;
  markerStart?: 'arrow' | 'arrowclosed' | 'none' | undefined;
  strokeDasharray?: string | undefined;
}

export interface ShapeStyleUpdate {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fillOpacity?: number;
}

interface ServiceConfigInfo {
  serviceId: string;
  serviceKey: string;
  serviceName: string;
  provider?: 'gcp' | 'aws' | 'azure' | 'external';
  iconPath?: string;
  config?: Record<string, any>;
}

interface ReactFlowDesignerCanvasProps {
  initialNodes?: DesignerNode[];
  initialEdges?: DesignerEdge[];
  onNodesChange?: (nodes: DesignerNode[]) => void;
  onEdgesChange?: (edges: DesignerEdge[]) => void;
  onSave?: (nodes: DesignerNode[], edges: DesignerEdge[]) => void;
  onEdgeSelect?: (edgeId: string | null) => void;
  onNodeSelect?: (nodeId: string | null) => void;
  externalNodes?: DesignerNode[];
  externalEdges?: DesignerEdge[];
  previewNodes?: DesignerNode[] | null;
  previewEdges?: DesignerEdge[] | null;
  onPreviewConfirm?: () => void;
  onPreviewReject?: () => void;
  onPreviewModify?: (feedback: string) => void;
  selectedEdgeStyle?: EdgeStyleUpdate | undefined;
  selectedTool?: string;
  onToolChange?: (tool: string | null) => void;
  selectedShapeStyle?: ShapeStyleUpdate | undefined;
  onOpenServiceConfig?: (info: ServiceConfigInfo) => void;
  snapToGrid?: boolean;
  architectureId?: string | null;
  studio?: boolean | undefined;
  fitRequest?: number;
  onStudioEdit?: ((nodes: DesignerNode[], edges: DesignerEdge[]) => void) | undefined;
}

function ReactFlowDesignerCanvasInner({
  initialNodes = [],
  initialEdges = [],
  onNodesChange: _onNodesChange,
  onEdgesChange: _onEdgesChange,
  onSave,
  onEdgeSelect,
  onNodeSelect,
  externalNodes,
  externalEdges,
  previewNodes,
  previewEdges,
  selectedEdgeStyle,
  selectedShapeStyle,
  selectedTool,
  onToolChange,
  onOpenServiceConfig,
  snapToGrid = false,
  architectureId,
  studio,
  fitRequest = 0,
  onStudioEdit,
}: ReactFlowDesignerCanvasProps) {
  // Internal fallback for selectedTool when parent doesn't manage it
  const [internalSelectedTool, setInternalSelectedTool] = useState<string | null>(null);
  const activeSelectedTool = selectedTool !== undefined ? selectedTool : internalSelectedTool;
  const handleToolChange = (tool: string | null) => {
    setInternalSelectedTool(tool);
    onToolChange?.(tool);
  };

  const [nodes, setNodes, handleNodesChange] = useNodesState<DesignerNode>([]);
  const [edges, setEdges, handleEdgesChange] = useEdgesState<DesignerEdge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; type: 'node' | 'edge' | 'pane'; id?: string } | null>(null);
  const [clipboard, setClipboard] = useState<{ nodes: DesignerNode[]; edges: DesignerEdge[] } | null>(null);
  const reactFlowInstance = useReactFlow();
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const committedEdit = useRef(false);
  const markStudioEdit = () => { if (studio) committedEdit.current = true; };
  useEffect(() => {
    if (!committedEdit.current) return;
    committedEdit.current = false;
    onStudioEdit?.(nodes, edges);
  }, [nodes, edges, onStudioEdit]);

  const lastFitRequest = useRef(0);
  useEffect(() => {
    if (!fitRequest || lastFitRequest.current === fitRequest) return;
    const frame = requestAnimationFrame(() => {
      lastFitRequest.current = fitRequest;
      if (previewNodes?.length) {
        const bounds = reactFlowInstance.getNodesBounds(previewNodes);
        if (bounds.width && bounds.height) {
          void reactFlowInstance.fitBounds(bounds, { padding: 0.3, duration: 180 });
          return;
        }
      }
      void reactFlowInstance.fitView({ padding: 0.25, maxZoom: 1.15, duration: 180 });
    });
    return () => cancelAnimationFrame(frame);
  }, [fitRequest, previewNodes, reactFlowInstance]);
  useEffect(() => {
    const wrapper = reactFlowWrapper.current;
    if (!studio || !wrapper) return;

    let previousWidth = 0;
    let previousHeight = 0;
    let frame = 0;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (!width || !height) {
        previousWidth = 0;
        previousHeight = 0;
        return;
      }
      if (Math.abs(width - previousWidth) < 64 && Math.abs(height - previousHeight) < 64) return;
      previousWidth = width;
      previousHeight = height;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { void reactFlowInstance.fitView({ padding: 0.25, maxZoom: 1.15 }); });
    });
    observer.observe(wrapper);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [studio, reactFlowInstance]);

  const [viewportState, setViewportState] = useState<{ x: number; y: number; zoom: number }>({ x: 0, y: 0, zoom: 1 });

  // Export Selection State
  const [showExportSelection, setShowExportSelection] = useState(false);
  const [exportFormat, setExportFormat] = useState<'png' | 'svg' | 'pdf' | 'jpg'>('png');
  const [selectionArea, setSelectionArea] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectionStart, setSelectionStart] = useState<{ x: number; y: number } | null>(null);
  const selectionOverlayRef = useRef<HTMLDivElement>(null);

  // Keep parent informed of current nodes/edges for saving (uses ref, no state loop)
  useEffect(() => {
    if (onSave && (studio || nodes.length > 0 || edges.length > 0)) {
      onSave(nodes as DesignerNode[], edges as DesignerEdge[]);
    }
  }, [nodes, edges, onSave, studio]);

  // Load initial data only once on mount
  useEffect(() => {
    if (!initializedRef.current) {
      if (initialNodes.length > 0) {
        setNodes(initialNodes);
      }
      if (initialEdges.length > 0) {
        setEdges(
          initialEdges.map((e) => syncEdgeMarkerColors({
            ...e,
            type: e.type || 'custom',
          }))
        );
      }
      initializedRef.current = true;
      try {
        setViewportState(reactFlowInstance.getViewport());
      } catch {
        // noop
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewNodeIndex = React.useMemo(() => {
    const list = Array.isArray(previewNodes) ? previewNodes : [];
    return new Map(list.map(n => [n.id, n]));
  }, [previewNodes]);

  const previewEdgeLines = React.useMemo(() => {
    const edgesList = Array.isArray(previewEdges) ? previewEdges : [];
    const nodesList = Array.isArray(previewNodes) ? previewNodes : [];
    const byId = new Map(nodesList.map(n => [n.id, n]));

    const anchorPoint = (x: number, y: number, w: number, h: number, handle?: string): [number, number] => {
      const cx = x + w / 2, cy = y + h / 2;
      switch (handle) {
        case 'right': return [x + w, cy];
        case 'left': return [x, cy];
        case 'top': return [cx, y];
        case 'bottom': return [cx, y + h];
        default: return [cx, cy];
      }
    };

    return edgesList
      .map(e => {
        const source = byId.get((e as any).source);
        const target = byId.get((e as any).target);
        if (!source || !target) return null;
        const sw = (source as any).width ?? (source as any).data?.width ?? 160;
        const sh = (source as any).height ?? (source as any).data?.height ?? 120;
        const tw = (target as any).width ?? (target as any).data?.width ?? 160;
        const th = (target as any).height ?? (target as any).data?.height ?? 120;
        const sx = (source as any).position?.x ?? 0;
        const sy = (source as any).position?.y ?? 0;
        const tx = (target as any).position?.x ?? 0;
        const ty = (target as any).position?.y ?? 0;

        // Resolve routing handles (auto-pick when missing, LR-biased).
        let sHandle = (e as any).sourceHandle as string | undefined;
        let tHandle = (e as any).targetHandle as string | undefined;
        if (!sHandle || !tHandle) {
          const dx = (tx + tw / 2) - (sx + sw / 2);
          const dy = (ty + th / 2) - (sy + sh / 2);
          if (Math.abs(dx) >= Math.abs(dy)) {
            sHandle = dx >= 0 ? 'right' : 'left';
            tHandle = dx >= 0 ? 'left' : 'right';
          } else {
            sHandle = dy >= 0 ? 'bottom' : 'top';
            tHandle = dy >= 0 ? 'top' : 'bottom';
          }
        }

        const [x1, y1] = anchorPoint(sx, sy, sw, sh, sHandle);
        const [x2, y2] = anchorPoint(tx, ty, tw, th, tHandle);

        // Per-edge styling carried from Diana's proposal.
        const st = (e as any).style || {};
        const d = (e as any).data || {};
        const stroke = st.stroke || d.strokeColor || '#3B82F6';
        const strokeWidth = Number(st.strokeWidth || d.strokeWidth || 2.5);
        const rawDash = st.strokeDasharray;
        let dash = (rawDash && String(rawDash) !== '0' && String(rawDash) !== 'none')
          ? String(rawDash)
          : (d.strokeStyle === 'dashed' ? '8 5' : d.strokeStyle === 'dotted' ? '2 4' : undefined);
        const animated = Boolean((e as any).animated ?? d.animated ?? false);
        if (animated && !dash) dash = '7 6';
        const label = (e as any).label ?? d.label ?? '';

        // Orientation-aware smooth bezier for clean routing.
        const horizontal = sHandle === 'left' || sHandle === 'right';
        const c = Math.max(40, (horizontal ? Math.abs(x2 - x1) : Math.abs(y2 - y1)) / 2);
        const c1x = horizontal ? x1 + (sHandle === 'right' ? c : -c) : x1;
        const c1y = horizontal ? y1 : y1 + (sHandle === 'bottom' ? c : -c);
        const c2x = horizontal ? x2 + (tHandle === 'right' ? c : -c) : x2;
        const c2y = horizontal ? y2 : y2 + (tHandle === 'bottom' ? c : -c);
        const path = `M${x1},${y1} C${c1x},${c1y} ${c2x},${c2y} ${x2},${y2}`;

        return {
          id: e.id, path, x1, y1, x2, y2,
          midX: (x1 + x2) / 2, midY: (y1 + y2) / 2,
          stroke, strokeWidth, dash, animated, label,
        };
      })
      .filter(Boolean) as Array<{
        id: string; path: string; x1: number; y1: number; x2: number; y2: number;
        midX: number; midY: number; stroke: string; strokeWidth: number; dash?: string; animated: boolean; label: string;
      }>;
  }, [previewEdges, previewNodes]);

  // Sync external nodes/edges when they change (e.g., from Diana AI or shape updates)
  // Use JSON stringify to detect actual content changes, not just array reference changes
  const externalNodesKey = JSON.stringify(externalNodes?.map(n => ({ id: n.id, data: n.data, position: n.position })) || []);
  const externalEdgesKey = JSON.stringify(externalEdges?.map(e => ({ id: e.id, source: e.source, target: e.target, data: e.data })) || []);
  const prevNodesCountRef = useRef(0);
  
  useEffect(() => {
    // Only react when the parent explicitly passes a controlled array.
    // (undefined means "not controlled" — leave canvas alone.)
    if (!Array.isArray(externalNodes)) return;

    const prevCount = prevNodesCountRef.current;
    const newCount = externalNodes.length;

    if (newCount === 0) {
      // Parent cleared the architecture (Clear All / New). Drop everything
      // so internal canvas state matches the external source of truth —
      // previously this branch was skipped which caused stale nodes to remain.
      setNodes(() => []);
      prevNodesCountRef.current = 0;
      return;
    }

    setNodes((current) => {
      const extIds = new Set(externalNodes.map((n) => n.id));
      const byId = new Map(current.map((n) => [n.id, n]));
      let next = [...current];

      for (const ext of externalNodes) {
        const existing = byId.get(ext.id);
        if (existing) {
          const merged: DesignerNode = {
            ...existing,
            ...ext,
            data: { ...(existing.data || {}), ...(ext.data || {}) },
            position: ext.position ?? existing.position,
          } as DesignerNode;

          const idx = next.findIndex((n) => n.id === ext.id);
          if (idx >= 0) next[idx] = merged;
          else next.push(merged);
        } else {
          next.push(ext);
        }
      }

      // Reconcile removals: when the parent (the source of truth for the
      // architecture) drops a service — e.g. Diana applies "remove cloud armor"
      // — delete it from the canvas too. Restricted to 'designerService' nodes
      // (and Diana's phase-header labels) so freehand/text/shape nodes that the
      // parent does not track are kept.
      next = next.filter((n) => {
        if (n.type === 'designerService') return extIds.has(n.id);
        if (typeof n.id === 'string' && n.id.startsWith('phase-header-')) return extIds.has(n.id);
        return true;
      });

      return next;
    });

    // Auto-focus: When Diana adds new services, fit view ONCE to show all nodes
    // Do NOT center on newest node afterward - that causes the canvas to jump away
    if (newCount > prevCount && (prevCount > 0 || studio)) {
      setTimeout(() => {
        reactFlowInstance.fitView({
          padding: 0.3,
          duration: 400,
          maxZoom: 1.2
        });
      }, 150);
    }

    prevNodesCountRef.current = newCount;
  }, [externalNodesKey, setNodes, reactFlowInstance]);

  useEffect(() => {
    console.log('🔗 externalEdges useEffect triggered:', {
      hasEdges: !!externalEdges,
      length: externalEdges?.length || 0,
      key: externalEdgesKey.substring(0, 100),
    });
    if (!Array.isArray(externalEdges)) return;

    if (externalEdges.length === 0) {
      // Parent cleared edges — clear internal state too. Without this the
      // canvas kept old edges visible after Clear All / New.
      setEdges(() => []);
      return;
    }

    console.log('🔗 Syncing external edges:', externalEdges.length, 'edges');
    setEdges(() => {
      // When loading a new architecture, replace all edges instead of merging
      // This ensures stale edges from previous architectures are cleared
      const next: DesignerEdge[] = [];

      for (const ext of externalEdges) {
        const normalized = syncEdgeMarkerColors({
          ...ext,
          type: ext.type || 'custom',
        });
        console.log('  ➕ Adding edge:', normalized.id, 'from', ext.source, 'to', ext.target);
        next.push(normalized as DesignerEdge);
      }

      console.log('🔗 Final edges count:', next.length);
      return next;
    });
  }, [externalEdgesKey, setEdges]);

  // Apply edge style updates when selectedEdgeStyle changes
  useEffect(() => {
    if (selectedEdgeId && selectedEdgeStyle) {
      setEdges((eds) =>
        eds.map((edge): DesignerEdge => {
          if (edge.id === selectedEdgeId) {
            const currentStyle = edge.style as React.CSSProperties || {};
            
            // Build new style by only updating properties that are explicitly set
            const newStyle: React.CSSProperties = { ...currentStyle };
            
            if (selectedEdgeStyle.color !== undefined) {
              newStyle.stroke = selectedEdgeStyle.color;
            }
            if (selectedEdgeStyle.strokeWidth !== undefined) {
              newStyle.strokeWidth = selectedEdgeStyle.strokeWidth;
            }
            if (selectedEdgeStyle.strokeDasharray !== undefined) {
              // Only update if explicitly set, even if empty string (for solid)
              newStyle.strokeDasharray = selectedEdgeStyle.strokeDasharray;
            }

            const effectiveStrokeColor =
              (newStyle.stroke as string) || (currentStyle as any)?.stroke || (edge.data as any)?.strokeColor || '#3B82F6';

            let markerEnd = edge.markerEnd;
            if (selectedEdgeStyle.markerEnd !== undefined) {
              if (selectedEdgeStyle.markerEnd === 'none') {
                markerEnd = undefined;
              } else {
                markerEnd = {
                  type: selectedEdgeStyle.markerEnd === 'arrowclosed' ? MarkerType.ArrowClosed : MarkerType.Arrow,
                  width: 20,
                  height: 20,
                  color: selectedEdgeStyle.color || effectiveStrokeColor,
                };
              }
            }

            let markerStart = edge.markerStart;
            if (selectedEdgeStyle.markerStart !== undefined) {
              if (selectedEdgeStyle.markerStart === 'none') {
                markerStart = undefined;
              } else {
                markerStart = {
                  type: selectedEdgeStyle.markerStart === 'arrowclosed' ? MarkerType.ArrowClosed : MarkerType.Arrow,
                  width: 20,
                  height: 20,
                  color: selectedEdgeStyle.color || effectiveStrokeColor,
                };
              }
            }

            if (selectedEdgeStyle.color !== undefined) {
              const syncMarker = (m: any) => {
                if (!m || typeof m === 'string') return m;
                return { ...m, color: effectiveStrokeColor };
              };
              markerEnd = syncMarker(markerEnd);
              markerStart = syncMarker(markerStart);
            }

            return {
              ...edge,
              style: newStyle,
              animated: selectedEdgeStyle.animated !== undefined ? selectedEdgeStyle.animated : (edge.animated || false),
              type: selectedEdgeStyle.type !== undefined ? selectedEdgeStyle.type : (edge.type || 'custom'),
              markerEnd,
              markerStart,
            } as DesignerEdge;
          }
          return edge;
        })
      );
    }
  }, [selectedEdgeId, selectedEdgeStyle, setEdges]);

  // Apply shape style updates when selectedShapeStyle changes
  useEffect(() => {
    if (selectedNodeId && selectedShapeStyle) {
      setNodes((nds) =>
        nds.map((node): DesignerNode => {
          if (node.id === selectedNodeId && (node.type === 'shape' || node.type === 'shapeNode')) {
            return {
              ...node,
              data: {
                ...node.data,
                fill: selectedShapeStyle.fill ?? node.data.fill,
                stroke: selectedShapeStyle.stroke ?? node.data.stroke,
                strokeWidth: selectedShapeStyle.strokeWidth ?? node.data.strokeWidth,
                fillOpacity: selectedShapeStyle.fillOpacity ?? node.data.fillOpacity,
              },
            } as DesignerNode;
          }
          return node;
        })
      );
    }
  }, [selectedNodeId, selectedShapeStyle, setNodes]);

  // Handle drag over for ReactFlow
  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
  }, []);

  // FIX 5: Handle drop with proper ReactFlow position calculation
  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      event.stopPropagation();

      if (!reactFlowWrapper.current) return;

      // Get the position in flow coordinates
      const reactFlowBounds = reactFlowWrapper.current.getBoundingClientRect();
      const position = reactFlowInstance.screenToFlowPosition({
        x: event.clientX - reactFlowBounds.left,
        y: event.clientY - reactFlowBounds.top,
      });

      // Check for cloud icon data
      const cloudIconData = event.dataTransfer.getData('cloudIcon');
      if (cloudIconData) {
        const { provider, serviceName, category, iconPath: payloadIconPath } = JSON.parse(cloudIconData);

        // Prefer the resolved iconPath coming from the UI (supports updated AWS/Azure SVG sets)
        // Fallbacks are best-effort for older payloads.
        const iconPath =
          typeof payloadIconPath === 'string' && payloadIconPath.length > 0
            ? payloadIconPath
            : provider === 'gcp'
              ? `/logo-cloud/gcp_svg/${serviceName}.svg`
              : provider === 'aws'
                ? `/logo-cloud/aws/${serviceName}.svg`
                : `/logo-cloud/azure/${serviceName}.svg`;

        const newNode: DesignerNode = {
          id: `node-${Date.now()}`,
          type: 'designerService',
          position,
          data: {
            label: serviceName.replace(/_/g, ' ').replace(/-/g, ' '),
            serviceKey: serviceName,
            category: category,
            provider: provider,
            iconPath: iconPath,
            width: 120,
            height: 120,
          },
          width: 120,
          height: 120,
        };

        setNodes((nds) => [...nds, newNode]);
        return;
      }

      // Check for ReactFlow shape library data (new format) - try multiple data types
      let reactFlowData = event.dataTransfer.getData('application/reactflow');
      if (!reactFlowData) {
        // Fallback to text/plain
        const textData = event.dataTransfer.getData('text/plain');
        if (textData) {
          try {
            const parsed = JSON.parse(textData);
            if (parsed.type === 'shape') {
              reactFlowData = textData;
            }
          } catch (e) {
            // Not valid JSON, ignore
          }
        }
      }
      
      if (reactFlowData) {
        const shapeData = JSON.parse(reactFlowData);
        
        const newNode: DesignerNode = {
          id: `shape-${Date.now()}`,
          type: 'shape',
          position,
          data: {
            label: shapeData.name || '',
            shapeType: shapeData.shapeType || shapeData.shapeId,
            width: shapeData.defaultWidth || 100,
            height: shapeData.defaultHeight || 80,
            fill: '#ffffff',
            stroke: '#3B82F6',
            strokeWidth: 2,
            fillOpacity: 1,
          },
        };

        setNodes((nds) => [...nds, newNode]);
        return;
      }

      // Check for legacy library shape data (backward compatibility)
      const libraryShapeData = event.dataTransfer.getData('libraryShape');
      if (libraryShapeData) {
        const shapeData = JSON.parse(libraryShapeData);
        
        const newNode: DesignerNode = {
          id: `shape-${Date.now()}`,
          type: 'shape',
          position,
          data: {
            label: shapeData.name || '',
            shapeType: shapeData.id || shapeData.type,
            width: shapeData.defaultWidth || 100,
            height: shapeData.defaultHeight || 80,
            fill: '#ffffff',
            stroke: '#3B82F6',
            strokeWidth: 2,
            fillOpacity: 1,
          },
        };

        setNodes((nds) => [...nds, newNode]);
        return;
      }
    },
    [reactFlowInstance, setNodes]
  );

  // Handle new connections
  const onConnect = useCallback(
    (params: Connection) => {
      const newEdge: DesignerEdge = {
        ...params,
        sourceHandle: params.sourceHandle ?? null,
        targetHandle: params.targetHandle ?? null,
        id: `${params.source}-${params.target}-${Date.now()}`,
        type: 'custom',
        animated: false,
        style: { stroke: studio ? '#8794a6' : '#3B82F6', strokeWidth: studio ? 1.5 : 2.5 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 20,
          height: 20,
          color: studio ? '#8794a6' : '#3B82F6',
        },
      };
      setEdges((eds) => addEdge(newEdge, eds));
      if (studio) committedEdit.current = true;
    },
    [setEdges, studio]
  );

  // Context menu handlers
  const handleCopy = useCallback(() => {
    if (selectedNodeId) {
      const nodeToCopy = nodes.find(n => n.id === selectedNodeId);
      if (nodeToCopy) {
        setClipboard({ nodes: [nodeToCopy], edges: [] });
      }
    } else if (selectedEdgeId) {
      const edgeToCopy = edges.find(e => e.id === selectedEdgeId);
      if (edgeToCopy) {
        setClipboard({ nodes: [], edges: [edgeToCopy] });
      }
    }
    setContextMenu(null);
  }, [selectedNodeId, selectedEdgeId, nodes, edges]);

  const handlePaste = useCallback(() => {
    if (clipboard && clipboard.nodes.length > 0) {
      if (studio) committedEdit.current = true;
      const newNodes = clipboard.nodes.map(node => ({
        ...node,
        id: `${node.id}-copy-${Date.now()}`,
        position: {
          x: node.position.x + 50,
          y: node.position.y + 50,
        },
      }));
      setNodes(nds => [...nds, ...newNodes]);
    }
    setContextMenu(null);
  }, [clipboard, setNodes, studio]);

  const handleDelete = useCallback(() => {
    if (selectedNodeId) {
      if (studio) committedEdit.current = true;
      setNodes(nds => nds.filter(n => n.id !== selectedNodeId));
      setEdges(eds => eds.filter(e => e.source !== selectedNodeId && e.target !== selectedNodeId));
      setSelectedNodeId(null);
    } else if (selectedEdgeId) {
      if (studio) committedEdit.current = true;
      setEdges(eds => eds.filter(e => e.id !== selectedEdgeId));
      setSelectedEdgeId(null);
    }
    setContextMenu(null);
  }, [selectedNodeId, selectedEdgeId, setNodes, setEdges, studio]);

  const handleBringToFront = useCallback(() => {
    if (selectedNodeId) {
      setNodes(nds => {
        // Find highest zIndex
        const maxZ = Math.max(...nds.map(n => (n.style?.zIndex as number) || 0), 0);
        return nds.map(n => 
          n.id === selectedNodeId 
            ? { ...n, style: { ...n.style, zIndex: maxZ + 1 } }
            : n
        ) as DesignerNode[];
      });
    } else if (selectedEdgeId) {
      setEdges(eds => {
        // Find highest zIndex for edges
        const maxZ = Math.max(...eds.map(e => (e.style?.zIndex as number) || 0), 0);
        return eds.map(e => 
          e.id === selectedEdgeId 
            ? { ...e, style: { ...e.style, zIndex: maxZ + 1 } }
            : e
        );
      });
    }
    setContextMenu(null);
  }, [selectedNodeId, selectedEdgeId, setNodes, setEdges]);

  const handleSendToBack = useCallback(() => {
    if (selectedNodeId) {
      setNodes(nds => {
        // Find lowest zIndex
        const minZ = Math.min(...nds.map(n => (n.style?.zIndex as number) || 0), 0);
        return nds.map(n => 
          n.id === selectedNodeId 
            ? { ...n, style: { ...n.style, zIndex: minZ - 1 } }
            : n
        ) as DesignerNode[];
      });
    } else if (selectedEdgeId) {
      setEdges(eds => {
        // Find lowest zIndex for edges
        const minZ = Math.min(...eds.map(e => (e.style?.zIndex as number) || 0), 0);
        return eds.map(e => 
          e.id === selectedEdgeId 
            ? { ...e, style: { ...e.style, zIndex: minZ - 1 } }
            : e
        );
      });
    }
    setContextMenu(null);
  }, [selectedNodeId, selectedEdgeId, setNodes, setEdges]);

  // Export Selection Handlers
  const handleOpenExportSelection = useCallback((format: 'png' | 'svg' | 'pdf' | 'jpg') => {
    setExportFormat(format);
    setShowExportSelection(true);
    setSelectionArea(null);
    setIsSelecting(false);
    setSelectionStart(null);
  }, []);

  const handleSelectionMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!selectionOverlayRef.current) return;
    const rect = selectionOverlayRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setSelectionStart({ x, y });
    setIsSelecting(true);
    setSelectionArea({ x, y, width: 0, height: 0 });
  }, []);

  const handleSelectionMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!isSelecting || !selectionStart || !selectionOverlayRef.current) return;
    const rect = selectionOverlayRef.current.getBoundingClientRect();
    const currentX = e.clientX - rect.left;
    const currentY = e.clientY - rect.top;
    
    const x = Math.min(selectionStart.x, currentX);
    const y = Math.min(selectionStart.y, currentY);
    const width = Math.abs(currentX - selectionStart.x);
    const height = Math.abs(currentY - selectionStart.y);
    
    setSelectionArea({ x, y, width, height });
  }, [isSelecting, selectionStart]);

  const handleSelectionMouseUp = useCallback(() => {
    setIsSelecting(false);
    setSelectionStart(null);
  }, []);

  const handleExportWithSelection = useCallback(async (exportFullCanvas: boolean = false) => {
    const viewport = document.querySelector('.react-flow__viewport') as HTMLElement;
    if (!viewport) return;

    try {
      const { toPng, toSvg } = await import('html-to-image');
      
      let dataUrl: string;
      const options: any = { 
        backgroundColor: '#F3F4F6',
        quality: 1,
      };

      // If selection area exists and not exporting full canvas, apply crop
      if (selectionArea && selectionArea.width > 10 && selectionArea.height > 10 && !exportFullCanvas) {
        // Get the overlay dimensions to calculate scale
        const overlayRect = selectionOverlayRef.current?.getBoundingClientRect();
        const viewportRect = viewport.getBoundingClientRect();
        
        if (overlayRect) {
          // Calculate the scale factor between overlay and viewport
          const scaleX = viewportRect.width / overlayRect.width;
          const scaleY = viewportRect.height / overlayRect.height;
          
          // Apply filter to crop the image
          options.filter = (node: HTMLElement) => {
            // Include all nodes but we'll crop after
            return true;
          };
        }
      }

      if (exportFormat === 'png' || exportFormat === 'jpg') {
        dataUrl = await toPng(viewport, options);
      } else {
        dataUrl = await toSvg(viewport, options);
      }

      // If we have a selection, crop the image
      if (selectionArea && selectionArea.width > 10 && selectionArea.height > 10 && !exportFullCanvas) {
        const overlayRect = selectionOverlayRef.current?.getBoundingClientRect();
        if (overlayRect) {
          // Create a canvas to crop the image
          const img = document.createElement('img');
          img.src = dataUrl;
          await new Promise<void>(resolve => { img.onload = () => resolve(); });
          
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (ctx) {
            // Calculate scale factor
            const scaleX = img.width / overlayRect.width;
            const scaleY = img.height / overlayRect.height;
            
            // Set canvas size to selection size
            canvas.width = selectionArea.width * scaleX;
            canvas.height = selectionArea.height * scaleY;
            
            // Draw cropped portion
            ctx.drawImage(
              img,
              selectionArea.x * scaleX,
              selectionArea.y * scaleY,
              selectionArea.width * scaleX,
              selectionArea.height * scaleY,
              0,
              0,
              canvas.width,
              canvas.height
            );
            
            dataUrl = canvas.toDataURL(exportFormat === 'jpg' ? 'image/jpeg' : 'image/png', 1);
          }
        }
      }

      // Download the file
      const link = document.createElement('a');
      link.download = `architecture-${Date.now()}.${exportFormat}`;
      link.href = dataUrl;
      link.click();
      
      // Close selection mode
      setShowExportSelection(false);
      setSelectionArea(null);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Export failed. Please try again.');
    }
  }, [exportFormat, selectionArea]);

  const handleDuplicate = useCallback(() => {
    if (selectedNodeId) {
      const nodeToDuplicate = nodes.find(n => n.id === selectedNodeId);
      if (nodeToDuplicate) {
        const newNode = {
          ...nodeToDuplicate,
          id: `${nodeToDuplicate.id}-dup-${Date.now()}`,
          position: {
            x: nodeToDuplicate.position.x + 50,
            y: nodeToDuplicate.position.y + 50,
          },
        };
        setNodes(nds => [...nds, newNode]);
      }
    }
    setContextMenu(null);
  }, [selectedNodeId, nodes, setNodes]);

  // Close context menu on click outside
  useEffect(() => {
    const handleClickOutside = () => setContextMenu(null);
    if (contextMenu) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
    return undefined;
  }, [contextMenu]);

  return (
    <ServiceConfigContext.Provider value={{ onOpenServiceConfig, studio }}>
    <div ref={reactFlowWrapper} className="w-full h-full relative bg-gray-50">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={(changes) => {
          if (changes.some(change => change.type === 'remove' || (change.type === 'position' && change.dragging === false) || (change.type === 'dimensions' && change.resizing === false))) markStudioEdit();
          handleNodesChange(changes);
        }}
        onEdgesChange={(changes) => {
          if (changes.some(change => change.type === 'remove')) markStudioEdit();
          handleEdgesChange(changes);
        }}
        onMove={(_, vp) => setViewportState(vp)}
        onConnect={onConnect}
        onDrop={studio ? undefined : onDrop}
        nodesDraggable={!studio || !previewNodes}
        nodesConnectable={!studio || !previewNodes}
        onDragOver={onDragOver}
        onNodeClick={(_, node) => {
          setSelectedNodeId(node.id);
          setSelectedEdgeId(null);
          onNodeSelect?.(node.id);
          onEdgeSelect?.(null);
        }}
        onEdgeClick={(_, edge) => {
          setSelectedEdgeId(edge.id);
          setSelectedNodeId(null);
          onEdgeSelect?.(edge.id);
          onNodeSelect?.(null);
        }}
        onPaneClick={(event) => {
          // If text tool is selected, add a text node at click position
          if (activeSelectedTool === 'text' && reactFlowWrapper.current) {
            const reactFlowBounds = reactFlowWrapper.current.getBoundingClientRect();
            const position = reactFlowInstance.screenToFlowPosition({
              x: event.clientX - reactFlowBounds.left,
              y: event.clientY - reactFlowBounds.top,
            });
            const newTextNode: DesignerNode = {
              id: `text-${Date.now()}`,
              type: 'textNode',
              position,
              selected: true, // Auto-select the new text node
              data: {
                label: 'Text',
                text: '', // Empty so user starts typing immediately
                fontSize: 14,
                fontFamily: 'Inter, sans-serif',
                color: '#1F2937',
                fontWeight: 'normal',
                textAlign: 'left',
                autoEdit: true, // Start in edit mode
              },
            };
            setNodes(nds => [...nds, newTextNode]);
            setSelectedNodeId(newTextNode.id); // Select the new node
            // Auto-deselect text tool after single use
            handleToolChange(null);
            return;
          }
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          onNodeSelect?.(null);
          onEdgeSelect?.(null);
          setContextMenu(null);
        }}
        onNodeContextMenu={(event, node) => {
          event.preventDefault();
          setSelectedNodeId(node.id);
          setContextMenu({ x: event.clientX, y: event.clientY, type: 'node', id: node.id });
        }}
        onEdgeContextMenu={(event, edge) => {
          event.preventDefault();
          setSelectedEdgeId(edge.id);
          setContextMenu({ x: event.clientX, y: event.clientY, type: 'edge', id: edge.id });
        }}
        onPaneContextMenu={(event) => {
          event.preventDefault();
          setContextMenu({ x: event.clientX, y: event.clientY, type: 'pane' });
        }}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        connectOnClick={true}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.1}
        maxZoom={2}
        defaultEdgeOptions={{
          type: 'custom',
          animated: true,
          style: { stroke: '#6366F1', strokeWidth: 2, strokeLinecap: 'round' },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 20,
            height: 20,
            color: '#3B82F6',
          },
        }}
        connectionLineStyle={{
          stroke: '#3B82F6',
          strokeWidth: 2.5,
        }}
        connectionLineType={ConnectionLineType.Straight}
        snapToGrid={snapToGrid}
        snapGrid={[24, 24]}
        proOptions={{ hideAttribution: true }}
      >
        <Background 
          variant={BackgroundVariant.Dots}
          color={studio ? "#c9d0da" : "#D1D5DB"}
          gap={studio ? 18 : 24}
          size={studio ? 1 : 2}
          style={{ backgroundColor: studio ? '#f7f8fa' : '#F3F4F6' }}
        />
        <Controls className="bg-white border border-gray-200 rounded-lg shadow-sm" />
        {!studio && <MiniMap
          className="bg-white border border-gray-200 rounded-lg shadow-sm"
          nodeColor={(node) => {
            const n = node as DesignerNode;
            return getCategoryColor(n.data?.category)?.border || '#9CA3AF';
          }}
        />}
        
        
        {/* Top Toolbar */}
        {false && (
          <Panel position="top-center" className="mt-4 bg-white/90 backdrop-blur-md rounded-full shadow-xl border border-white/20 px-6 py-3 flex items-center gap-4 transition-all hover:shadow-2xl hover:scale-[1.01]">
            <button 
              onClick={() => onSave?.(nodes as DesignerNode[], edges as DesignerEdge[])}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-full hover:from-blue-700 hover:to-indigo-700 text-sm font-semibold shadow-md hover:shadow-lg transition-all active:scale-95"
            >
              <Save className="w-4 h-4" />
              <span>Save</span>
            </button>
            
            <div className="w-px h-8 bg-slate-200" />
            
            <div className="flex items-center gap-1">
              <button className="p-2.5 hover:bg-slate-100 text-slate-600 rounded-full transition-colors active:bg-slate-200" title="Undo">
                <Undo className="w-4 h-4" />
              </button>
              <button className="p-2.5 hover:bg-slate-100 text-slate-600 rounded-full transition-colors active:bg-slate-200" title="Redo">
                <Redo className="w-4 h-4" />
              </button>
            </div>

            <div className="w-px h-8 bg-slate-200" />
            
            <div className="flex items-center gap-1">
              <button 
                onClick={() => reactFlowInstance.zoomIn()}
                className="p-2.5 hover:bg-slate-100 text-slate-600 rounded-full transition-colors active:bg-slate-200" 
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button 
                onClick={() => reactFlowInstance.zoomOut()}
                className="p-2.5 hover:bg-slate-100 text-slate-600 rounded-full transition-colors active:bg-slate-200" 
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button 
                onClick={() => reactFlowInstance.fitView({ padding: 0.2 })}
                className="p-2.5 hover:bg-slate-100 text-slate-600 rounded-full transition-colors active:bg-slate-200" 
                title="Fit View"
              >
                <Maximize className="w-4 h-4" />
              </button>
            </div>

            <div className="w-px h-8 bg-slate-200" />
            
            <div className="flex items-center gap-1">
              <button 
                onClick={() => handleOpenExportSelection('png')}
                className="p-2.5 hover:bg-slate-100 text-slate-600 rounded-full transition-colors active:bg-slate-200" 
                title="Export as PNG"
              >
                <FileImage className="w-4 h-4" />
              </button>
              <button 
                onClick={() => handleOpenExportSelection('svg')}
                className="p-2.5 hover:bg-slate-100 text-slate-600 rounded-full transition-colors active:bg-slate-200" 
                title="Export as SVG"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>

          </Panel>
        )}
      </ReactFlow>

      {/* Preview Overlay - Shows proposed changes with clear visual feedback */}
      {Array.isArray(previewNodes) && previewNodes.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-40">
          {/* Semi-transparent backdrop to dim existing architecture */}
          <div className="absolute inset-0 bg-slate-900/10" />
          
          <div
            className="absolute inset-0"
            style={{
              transform: `translate(${viewportState.x}px, ${viewportState.y}px) scale(${viewportState.zoom})`,
              transformOrigin: '0 0',
            }}
          >
            {/* Preview edges — color-coded, curved, arrow-headed, with labels */}
            {(() => {
              const palette = Array.from(new Set(previewEdgeLines.map(l => l.stroke)));
              return (
                <svg className="absolute inset-0 overflow-visible" style={{ width: '100%', height: '100%' }}>
                  <defs>
                    {palette.map((color, i) => (
                      <marker
                        key={`pm-${i}`}
                        id={`preview-arrow-${i}`}
                        markerWidth="14"
                        markerHeight="14"
                        refX="10"
                        refY="5"
                        orient="auto"
                        markerUnits="userSpaceOnUse"
                      >
                        <path d="M0,0 L10,5 L0,10 z" fill={color} />
                      </marker>
                    ))}
                  </defs>
                  {previewEdgeLines.map((l) => {
                    const ci = palette.indexOf(l.stroke);
                    return (
                      <g key={l.id}>
                        {/* soft halo for depth */}
                        <path d={l.path} fill="none" stroke={l.stroke} strokeWidth={l.strokeWidth + 5} strokeOpacity={0.12} strokeLinecap="round" />
                        <path
                          d={l.path}
                          fill="none"
                          stroke={l.stroke}
                          strokeWidth={l.strokeWidth}
                          strokeDasharray={l.dash}
                          strokeLinecap="round"
                          markerEnd={`url(#preview-arrow-${ci})`}
                          className={l.animated ? 'animate-dash-flow' : ''}
                        />
                        {l.label ? (
                          <foreignObject x={l.midX - 70} y={l.midY - 13} width={140} height={26} style={{ overflow: 'visible' }}>
                            <div className="flex justify-center">
                              <span
                                className="px-2 py-0.5 bg-white/95 rounded-full text-[10px] font-medium shadow-sm whitespace-nowrap"
                                style={{ color: l.stroke, border: `1px solid ${l.stroke}33` }}
                              >
                                {l.label}
                              </span>
                            </div>
                          </foreignObject>
                        ) : null}
                      </g>
                    );
                  })}
                </svg>
              );
            })()}

            {/* Preview nodes with change type indicators */}
            {previewNodes.map((n) => {
              const node = previewNodeIndex.get(n.id) || n;
              const x = (node as any).position?.x ?? 0;
              const y = (node as any).position?.y ?? 0;
              const w = (node as any).width ?? (node as any).data?.width ?? 160;
              const h = (node as any).height ?? (node as any).data?.height ?? 110;
              const label = (node as any).data?.label ?? (node as any).data?.text ?? '';
              const iconPath = (node as any).data?.iconPath as string | undefined;
              const changeType = (node as any).data?._changeType || 'unchanged';
              
              // Color coding based on change type
              const borderColor = changeType === 'added' ? 'border-green-500' : 
                                  changeType === 'removed' ? 'border-red-400' : 
                                  changeType === 'modified' ? 'border-blue-500' : 'border-slate-200';
              const bgColor = changeType === 'added' ? 'bg-green-50' : 
                              changeType === 'removed' ? 'bg-red-50' : 
                              changeType === 'modified' ? 'bg-blue-50' : 'bg-white';
              const labelBg = changeType === 'added' ? 'bg-green-500' : 
                              changeType === 'removed' ? 'bg-red-500' : 'bg-blue-500';
              const labelText = changeType === 'added' ? 'NEW' : 
                                changeType === 'removed' ? 'REMOVE' : 'UPDATE';
              const showBadge = changeType === 'added' || changeType === 'removed' || changeType === 'modified';

              return (
                <div
                  key={node.id}
                  className={`absolute rounded-xl border-2 ${borderColor} ${bgColor} ${changeType === 'unchanged' ? 'shadow-sm opacity-80' : 'shadow-lg'} ${changeType === 'removed' ? 'opacity-60' : ''} transition-all`}
                  style={{
                    left: x,
                    top: y,
                    width: w,
                    height: h,
                  }}
                >
                  {/* Change type badge */}
                  {showBadge ? (
                    <div className={`absolute -top-2 -right-2 px-2 py-0.5 ${labelBg} text-white text-[10px] font-bold rounded-full shadow-sm`}>
                      {labelText}
                    </div>
                  ) : null}
                  
                  <div className="flex h-full w-full items-center justify-center gap-2 px-2">
                    {iconPath ? (
                      <Image src={iconPath} alt="" width={32} height={32} style={changeType === 'removed' ? { filter: 'grayscale(1)' } : undefined} />
                    ) : null}
                    <div className={`text-xs font-semibold text-center leading-tight ${changeType === 'removed' ? 'text-red-500 line-through' : 'text-slate-800'}`}>
                      {String(label)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          
          {/* Preview action banner at top */}
          <div className="pointer-events-auto absolute top-4 left-1/2 -translate-x-1/2 bg-white rounded-xl shadow-xl border border-blue-200 px-4 py-3 flex items-center gap-4 z-50">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
              <span className="text-sm font-semibold text-slate-700">Preview Mode</span>
            </div>
            <div className="text-xs text-slate-500">
              Review proposed changes before applying
            </div>
            <div className="flex gap-2">
              <span className="flex items-center gap-1 text-[10px] text-green-600">
                <span className="w-2 h-2 bg-green-500 rounded-full" /> Added
              </span>
              <span className="flex items-center gap-1 text-[10px] text-blue-600">
                <span className="w-2 h-2 bg-blue-500 rounded-full" /> Modified
              </span>
              <span className="flex items-center gap-1 text-[10px] text-red-500">
                <span className="w-2 h-2 bg-red-500 rounded-full" /> Removed
              </span>
            </div>
          </div>
        </div>
      )}

      <FloatingToolbarInner
        selectedNodeId={selectedNodeId}
        onStartConnection={(nodeId) => {
          setSelectedNodeId(nodeId);
          setSelectedEdgeId(null);
          onNodeSelect?.(nodeId);
          onEdgeSelect?.(null);
        }}
      />
      
      {/* Smart Connection Panel */}
      <SmartConnectionPanelInner selectedNodeId={selectedNodeId} />
      
      {/* Edge Style Panel - shows when edge is selected */}
      <EdgeStylePanel selectedEdgeId={selectedEdgeId} edges={edges} />
      
      {/* Text Formatting Panel - shows when text node is selected */}
      {selectedNodeId && nodes.find(n => n.id === selectedNodeId)?.type === 'textNode' && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-white rounded-xl shadow-lg border border-gray-200 px-4 py-3 flex items-center gap-3 z-50">
          <span className="text-xs font-semibold text-gray-500 uppercase">Text</span>
          <div className="w-px h-6 bg-gray-200" />
          
          {/* Font Size */}
          <select
            value={String(nodes.find(n => n.id === selectedNodeId)?.data?.fontSize || 14)}
            onChange={(e) => {
              setNodes(nds => nds.map(n => {
                if (n.id === selectedNodeId) {
                  return { ...n, data: { ...n.data, fontSize: Number.parseInt(e.target.value) } };
                }
                return n;
              }));
            }}
            className="px-2 py-1 text-sm border border-gray-200 rounded-lg"
          >
            <option value={10}>10px</option>
            <option value={12}>12px</option>
            <option value={14}>14px</option>
            <option value={16}>16px</option>
            <option value={18}>18px</option>
            <option value={20}>20px</option>
            <option value={24}>24px</option>
            <option value={32}>32px</option>
            <option value={48}>48px</option>
          </select>
          
          {/* Bold */}
          <button
            onClick={() => {
              setNodes(nds => nds.map(n => {
                if (n.id === selectedNodeId) {
                  const currentWeight = n.data?.fontWeight || 'normal';
                  return { ...n, data: { ...n.data, fontWeight: currentWeight === 'bold' ? 'normal' : 'bold' } };
                }
                return n;
              }));
            }}
            className={`p-2 rounded-lg transition-colors ${
              nodes.find(n => n.id === selectedNodeId)?.data?.fontWeight === 'bold'
                ? 'bg-blue-100 text-blue-600'
                : 'hover:bg-gray-100 text-gray-600'
            }`}
            title="Bold"
          >
            <span className="font-bold text-sm">B</span>
          </button>
          
          {/* Italic */}
          <button
            onClick={() => {
              setNodes(nds => nds.map(n => {
                if (n.id === selectedNodeId) {
                  const currentStyle = n.data?.fontStyle || 'normal';
                  return { ...n, data: { ...n.data, fontStyle: currentStyle === 'italic' ? 'normal' : 'italic' } };
                }
                return n;
              }));
            }}
            className={`p-2 rounded-lg transition-colors ${
              nodes.find(n => n.id === selectedNodeId)?.data?.fontStyle === 'italic'
                ? 'bg-blue-100 text-blue-600'
                : 'hover:bg-gray-100 text-gray-600'
            }`}
            title="Italic"
          >
            <span className="italic text-sm">I</span>
          </button>
          
          <div className="w-px h-6 bg-gray-200" />
          
          {/* Text Color */}
          <div className="relative">
            <input
              type="color"
              value={String(nodes.find(n => n.id === selectedNodeId)?.data?.color || '#1F2937')}
              onChange={(e) => {
                setNodes(nds => nds.map(n => {
                  if (n.id === selectedNodeId) {
                    return { ...n, data: { ...n.data, color: e.target.value } };
                  }
                  return n;
                }));
              }}
              className="w-8 h-8 rounded cursor-pointer border border-gray-200"
              title="Text Color"
            />
          </div>
          
          <div className="w-px h-6 bg-gray-200" />
          
          {/* Text Align */}
          <div className="flex gap-1">
            <button
              onClick={() => {
                setNodes(nds => nds.map(n => {
                  if (n.id === selectedNodeId) {
                    return { ...n, data: { ...n.data, textAlign: 'left' } };
                  }
                  return n;
                }));
              }}
              className={`p-2 rounded-lg transition-colors ${
                (nodes.find(n => n.id === selectedNodeId)?.data?.textAlign || 'left') === 'left'
                  ? 'bg-blue-100 text-blue-600'
                  : 'hover:bg-gray-100 text-gray-600'
              }`}
              title="Align Left"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h10M4 18h14" />
              </svg>
            </button>
            <button
              onClick={() => {
                setNodes(nds => nds.map(n => {
                  if (n.id === selectedNodeId) {
                    return { ...n, data: { ...n.data, textAlign: 'center' } };
                  }
                  return n;
                }));
              }}
              className={`p-2 rounded-lg transition-colors ${
                nodes.find(n => n.id === selectedNodeId)?.data?.textAlign === 'center'
                  ? 'bg-blue-100 text-blue-600'
                  : 'hover:bg-gray-100 text-gray-600'
              }`}
              title="Align Center"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M7 12h10M5 18h14" />
              </svg>
            </button>
            <button
              onClick={() => {
                setNodes(nds => nds.map(n => {
                  if (n.id === selectedNodeId) {
                    return { ...n, data: { ...n.data, textAlign: 'right' } };
                  }
                  return n;
                }));
              }}
              className={`p-2 rounded-lg transition-colors ${
                nodes.find(n => n.id === selectedNodeId)?.data?.textAlign === 'right'
                  ? 'bg-blue-100 text-blue-600'
                  : 'hover:bg-gray-100 text-gray-600'
              }`}
              title="Align Right"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M10 12h10M6 18h14" />
              </svg>
            </button>
          </div>
        </div>
      )}
      
      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-[9999] min-w-[180px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {contextMenu.type === 'node' && (
            <>
              <button
                onClick={handleCopy}
                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-3"
              >
                <Copy className="w-4 h-4" />
                Copy
                <span className="ml-auto text-xs text-gray-400">Ctrl+C</span>
              </button>
              <button
                onClick={handleDuplicate}
                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-3"
              >
                <Copy className="w-4 h-4" />
                Duplicate
                <span className="ml-auto text-xs text-gray-400">Ctrl+D</span>
              </button>
              <div className="h-px bg-gray-200 my-1" />
              <button
                onClick={handleBringToFront}
                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-3"
              >
                <ArrowRight className="w-4 h-4 rotate-[-90deg]" />
                Bring to Front
              </button>
              <button
                onClick={handleSendToBack}
                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-3"
              >
                <ArrowRight className="w-4 h-4 rotate-90" />
                Send to Back
              </button>
              <div className="h-px bg-gray-200 my-1" />
              <button
                onClick={handleDelete}
                className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-3"
              >
                <Trash2 className="w-4 h-4" />
                Delete
                <span className="ml-auto text-xs text-red-400">Del</span>
              </button>
            </>
          )}
          {contextMenu.type === 'edge' && (
            <>
              <button
                onClick={handleCopy}
                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-3"
              >
                <Copy className="w-4 h-4" />
                Copy
                <span className="ml-auto text-xs text-gray-400">Ctrl+C</span>
              </button>
              <button
                onClick={() => {
                  // Open edge style panel by selecting edge
                  if (selectedEdgeId) {
                    onEdgeSelect?.(selectedEdgeId);
                  }
                  setContextMenu(null);
                }}
                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-3"
              >
                <Link2 className="w-4 h-4" />
                Edit Style
              </button>
              <div className="h-px bg-gray-200 my-1" />
              <button
                onClick={handleBringToFront}
                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-3"
              >
                <ArrowRight className="w-4 h-4 rotate-[-90deg]" />
                Bring to Front
              </button>
              <button
                onClick={handleSendToBack}
                className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-3"
              >
                <ArrowRight className="w-4 h-4 rotate-90" />
                Send to Back
              </button>
              <div className="h-px bg-gray-200 my-1" />
              <button
                onClick={handleDelete}
                className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-3"
              >
                <Trash2 className="w-4 h-4" />
                Delete Connection
                <span className="ml-auto text-xs text-red-400">Del</span>
              </button>
            </>
          )}
          {contextMenu.type === 'pane' && (
            <>
              <button
                onClick={handlePaste}
                disabled={!clipboard || clipboard.nodes.length === 0}
                className={`w-full px-4 py-2 text-left text-sm flex items-center gap-3 ${
                  clipboard && clipboard.nodes.length > 0
                    ? 'text-gray-700 hover:bg-gray-100'
                    : 'text-gray-400 cursor-not-allowed'
                }`}
              >
                <Copy className="w-4 h-4" />
                Paste
                <span className="ml-auto text-xs text-gray-400">Ctrl+V</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Export Selection Overlay */}
      {showExportSelection &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[10000] bg-black/70">
            {/* Selection Canvas Area */}
            <div
              ref={selectionOverlayRef}
              className="absolute inset-4 bg-transparent rounded-2xl cursor-crosshair overflow-hidden border-2 border-dashed border-white/30"
              onMouseDown={handleSelectionMouseDown}
              onMouseMove={handleSelectionMouseMove}
              onMouseUp={handleSelectionMouseUp}
              onMouseLeave={handleSelectionMouseUp}
            >
              {/* Grid pattern */}
              <div
                className="absolute inset-0 opacity-10 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
                  backgroundSize: '50px 50px',
                }}
              />
 
              {/* Selection Rectangle */}
              {selectionArea && selectionArea.width > 0 && selectionArea.height > 0 && (
                <div
                  className="absolute border-2 border-blue-500 bg-blue-500/20 pointer-events-none"
                  style={{
                    left: selectionArea.x,
                    top: selectionArea.y,
                    width: selectionArea.width,
                    height: selectionArea.height,
                  }}
                >
                  {/* Corner handles */}
                  <div className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-blue-500 rounded-full border-2 border-white" />
                  <div className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-blue-500 rounded-full border-2 border-white" />
                  <div className="absolute -bottom-1.5 -left-1.5 w-3 h-3 bg-blue-500 rounded-full border-2 border-white" />
                  <div className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-blue-500 rounded-full border-2 border-white" />
 
                  {/* Size indicator */}
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-xs px-2 py-1 rounded-md whitespace-nowrap font-medium">
                    {Math.round(selectionArea.width)} × {Math.round(selectionArea.height)}px
                  </div>
                </div>
              )}
 
              {/* Instructions */}
              <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-black/80 text-white px-5 py-3 rounded-xl text-sm flex items-center gap-3 shadow-xl">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
                <span>
                  Click and drag to select the area you want to export as{' '}
                  <strong>{exportFormat.toUpperCase()}</strong>
                </span>
              </div>
            </div>
 
            {/* Selection Mode Controls */}
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-white rounded-2xl shadow-2xl p-4 flex items-center gap-4">
              <div className="text-sm text-gray-600">
                <span className="font-semibold text-gray-900">Export as {exportFormat.toUpperCase()}</span>
                {selectionArea && selectionArea.width > 10 ? (
                  <span className="ml-2 text-blue-600 font-medium">
                    ({Math.round(selectionArea.width)} × {Math.round(selectionArea.height)}px selected)
                  </span>
                ) : (
                  <span className="ml-2 text-gray-400">(Full canvas or drag to select)</span>
                )}
              </div>
 
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleExportWithSelection(true)}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors text-sm font-medium flex items-center gap-2"
                >
                  <Maximize className="w-4 h-4" />
                  Export Full Canvas
                </button>
 
                <button
                  onClick={() => handleExportWithSelection(false)}
                  disabled={!selectionArea || selectionArea.width < 10}
                  className={`px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 transition-colors ${
                    selectionArea && selectionArea.width >= 10
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
                      : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  }`}
                >
                  <Download className="w-4 h-4" />
                  Export Selection
                </button>
 
                <button
                  onClick={() => {
                    setShowExportSelection(false);
                    setSelectionArea(null);
                  }}
                  className="px-4 py-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-100 transition-colors text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      {/* Canvas Collaboration - Comments & Presence */}
      {!studio && <CanvasCollaboration architectureId={architectureId || null} />}
    </div>
    </ServiceConfigContext.Provider>
  );
}

// ============================================
// EXPORTED COMPONENT WITH PROVIDER
// ============================================

export default function ReactFlowDesignerCanvas(props: ReactFlowDesignerCanvasProps) {
  return (
    <ReactFlowProvider>
      <ReactFlowDesignerCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

export type { DesignerNode, DesignerEdge };
