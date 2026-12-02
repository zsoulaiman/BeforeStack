"use client";

import Image from "next/image";
import React, { Suspense, useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Node,
  Edge,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  ConnectionMode,
  Panel,
  MarkerType,
} from '@xyflow/react';
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useSearchParams } from "next/navigation";
import dagre from "dagre";
import { useAuth } from "@/app/context/AuthContext";
import { Loader2, X, Undo2, Redo2 } from "lucide-react";
import ReactFlowShapeLibrary from "@/components/Designer/ReactFlowShapeLibrary";
import DianaDesignerChat from "@/components/DianaDesignerChat";
import DianaCanvasWorkspace from "@/components/Diana/DianaCanvasWorkspace";
import { calculateHierarchicalLayout, assignEdgeAnchors } from '@/lib/diana/layout-utils';
import { AI_ICON_MAP } from '@/lib/diana/constants';
import type { DesignerNode, DesignerEdge, ShapeStyleUpdate } from "@/components/Designer/ReactFlowDesignerCanvas";
import ServiceConfigPanel from "@/components/Designer/ServiceConfigPanel";

type ApiErrorResponse = { error?: string };

const ReactFlowDesignerCanvas = dynamic(
  () => import("@/components/Designer/ReactFlowDesignerCanvas"),
  { ssr: false, loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#fafafa]">
      <div className="text-gray-500">Loading canva...</div>
    </div>
  )}
);

const GCP_SERVICE_KEY_MAP: Record<string, string> = {
  cloud: "cloud_generic",
  cloud_generic: "cloud_generic",
  generic: "cloud_generic",
  cloud_iam: "identity_and_access_management",
  iam: "identity_and_access_management",
  cloud_kms: "key_management_service",
  kms: "key_management_service",
  gke: "google_kubernetes_engine",
  gcs: "cloud_storage",
  cloud_sql_mysql: "cloud_sql",
  cloud_sql_postgres: "cloud_sql",
  cloud_sql_sqlserver: "cloud_sql",
  bq: "bigquery",
  pubsub: "pubsub",
  pub_sub: "pubsub",
  compute: "compute_engine",
  functions: "cloud_functions",
  run: "cloud_run",
  vertex: "vertex_ai",
  memorystore: "memorystore_redis",
  redis: "memorystore_redis",
  load_balancer: "cloud_load_balancing",
  lb: "cloud_load_balancing",
};

const GCP_CATEGORY_ICON_MAP: Record<string, string> = {
  Compute: "Containers-512-color",
  Storage: "Storage-512-color",
  Database: "Databases-512-color",
  Networking: "Networking-512-color-rgb",
  Security: "SecurityIdentity-512-color",
  "AI / ML": "Agents-512-color",
  "Data Analytics": "DataAnalytics-512-color",
  "Developer Tools": "Developer_Tools-512-color",
  Operations: "Operations-512-color",
  Integration: "IntegrationServices-512-color",
  "API Management": "IntegrationServices-512-color",
  Migration: "Migration-512-color",
  IoT: "ManagementTools-512-color",
  Media: "MediaServices-512-color",
  Healthcare: "ManagementTools-512-color",
  Gaming: "ManagementTools-512-color",
  "Hybrid & Multicloud": "HybridMulticloud-512-color",
  Serverless: "ServerlessComputing-512-color",
  Containers: "Containers-512-color",
  Other: "cloud_generic",
};

const getCategoryIconPath = (category?: string): string => {
  if (!category) return "/logo-cloud/gcp_svg/cloud_generic.svg";
  const categoryIcon = GCP_CATEGORY_ICON_MAP[category];
  return categoryIcon
    ? `/logo-cloud/gcp_svg/${categoryIcon}.svg`
    : "/logo-cloud/gcp_svg/cloud_generic.svg";
};

const GCP_ICON_MAP: Record<string, string> = {
  'cloud': 'cloud_generic',
  'cloud_generic': 'cloud_generic',
  'generic': 'cloud_generic',
  'cloud_iam': 'identity_and_access_management',
  'iam': 'identity_and_access_management',
  'cloud_cdn': 'cloud_cdn',
  'cloud_load_balancing': 'cloud_load_balancing',
  'compute_engine': 'compute_engine',
  'compute': 'compute_engine',
  'cloud_run': 'cloud_run',
  'run': 'cloud_run',
  'gke': 'google_kubernetes_engine',
  'cloud_sql': 'cloud_sql',
  'cloud_sql_mysql': 'cloud_sql',
  'cloud_sql_postgres': 'cloud_sql',
  'cloud_sql_sqlserver': 'cloud_sql',
  'cloud_spanner': 'cloud_spanner',
  'alloydb': 'AlloyDB',
  'bigquery': 'bigquery',
  'bq': 'bigquery',
  'cloud_storage': 'cloud_storage',
  'gcs': 'cloud_storage',
  'memorystore': 'memorystore_redis',
  'redis': 'memorystore_redis',
  'pubsub': 'pubsub',
  'pub_sub': 'pubsub',
  'cloud_functions': 'cloud_functions',
  'functions': 'cloud_functions',
  'cloud_armor': 'cloud_armor',
  'persistent_disk': 'persistent_disk',
  'cloud_monitoring': 'cloud_monitoring',
  'cloud_logging': 'cloud_logging',
  'secret_manager': 'secret_manager',
  'cloud_kms': 'key_management_service',
  'kms': 'key_management_service',
  'vertex_ai': 'vertex_ai',
  'vertex': 'vertex_ai',
  'dataflow': 'dataflow',
  'dataproc': 'dataproc',
  'cloud_composer': 'cloud_composer',
  'firestore': 'firestore',
  'bigtable': 'bigtable',
  'api_gateway': 'api_gateway',
  'cloud_build': 'cloud_build',
  'artifact_registry': 'artifact_registry',
  'cloud_nat': 'cloud_nat',
  'cloud_vpn': 'cloud_vpn',
  'cloud_dns': 'cloud_dns',
  'filestore': 'filestore',
  'app_engine': 'app_engine',
  'virtual_private_cloud': 'virtual_private_cloud',
  'dialogflow': 'dialogflow',
  'automl': 'automl',
  'document_ai': 'document_ai',
  'cloud_vision_api': 'cloud_vision_api',
  'load_balancer': 'cloud_load_balancing',
  'lb': 'cloud_load_balancing',
};

// AWS icon mapping
const AWS_ICON_MAP: Record<string, string> = {
  'ec2': 'EC2', 'lambda': 'Lambda', 's3': 'Simple-Storage-Service', 's3_assets': 'Simple-Storage-Service',
  's3_backup': 'Simple-Storage-Service', 's3_static': 'Simple-Storage-Service', 'rds': 'RDS', 'rds_mysql': 'RDS',
  'dynamodb': 'DynamoDB', 'cloudfront': 'CloudFront', 'cloudfront_cdn': 'CloudFront',
  'route53': 'Route-53', 'api_gateway': 'API-Gateway', 'api-gateway': 'API-Gateway',
  'sns': 'Simple-Notification-Service', 'sqs': 'Simple-Queue-Service', 'kinesis': 'Kinesis',
  'elasticache': 'ElastiCache', 'elasticache_redis': 'ElastiCache', 'ecs': 'ECS', 'eks': 'EKS',
  'cognito': 'Cognito', 'iam': 'IAM', 'secrets_manager': 'Secrets-Manager', 'kms': 'KMS',
  'cloudwatch': 'CloudWatch', 'step_functions': 'Step-Functions', 'eventbridge': 'EventBridge',
  'elb': 'Elastic-Load-Balancing', 'alb': 'Elastic-Load-Balancing', 'nlb': 'Elastic-Load-Balancing',
  'waf': 'WAF', 'aurora': 'Aurora', 'neptune': 'Neptune', 'redshift': 'Redshift',
  'athena': 'Athena', 'glue': 'Glue', 'amplify': 'Amplify', 'sagemaker': 'SageMaker',
  'fargate': 'Fargate', 'batch': 'Batch', 'lightsail': 'Lightsail', 'ebs': 'EBS',
  'efs': 'EFS', 'glacier': 'Glacier', 'vpc': 'VPC', 'direct_connect': 'Direct-Connect',
  'emr': 'EMR', 'quicksight': 'QuickSight', 'rekognition': 'Rekognition', 'comprehend': 'Comprehend',
  'polly': 'Polly', 'lex': 'Lex', 'documentdb': 'DocumentDB',
};

// Azure icon mapping
const AZURE_ICON_MAP: Record<string, string> = {
  // Monitoring & Operations
  'azure_monitor': '00001-icon-service-Monitor', 'monitor': '00001-icon-service-Monitor',
  'azure_log_analytics': '00009-icon-service-Log-Analytics-Workspaces', 'log_analytics': '00009-icon-service-Log-Analytics-Workspaces',
  'azure_app_insights': '00012-icon-service-Application-Insights', 'application_insights': '00012-icon-service-Application-Insights',
  
  // CDN & Front Door
  'azure_cdn': '00056-icon-service-CDN-Profiles', 'cdn': '00056-icon-service-CDN-Profiles', 'cdn_profiles': '00056-icon-service-CDN-Profiles',
  'azure_front_door': '10073-icon-service-Front-Door-and-CDN-Profiles', 'front_door': '10073-icon-service-Front-Door-and-CDN-Profiles',
  'front_door_and_cdn_profiles': '10073-icon-service-Front-Door-and-CDN-Profiles',
  
  // Storage
  'azure_blob': '10086-icon-service-Storage-Accounts', 'blob_storage': '10086-icon-service-Storage-Accounts',
  'azure_storage': '10086-icon-service-Storage-Accounts', 'storage_accounts': '10086-icon-service-Storage-Accounts',
  'storage': '10086-icon-service-Storage-Accounts', 'blob': '10780-icon-service-Blob-Block',
  'blob_block': '10780-icon-service-Blob-Block', 'blob_page': '10781-icon-service-Blob-Page',
  'files': 'Files', 'disks': 'Disks', 'data_lake_storage': 'Data-Lake-Storage-Gen1',
  
  // Database
  'azure_sql': '10130-icon-service-SQL-Database', 'sql_database': '10130-icon-service-SQL-Database',
  'azure_sql_database': '10130-icon-service-SQL-Database', 'sql': '10130-icon-service-SQL-Database',
  'azure_cosmos_db': '10121-icon-service-Azure-Cosmos-DB', 'cosmos_db': '10121-icon-service-Azure-Cosmos-DB',
  'sql_managed_instance': 'SQL-Managed-Instance', 'database_mysql': 'Database-MySQL-Server',
  'database_postgresql': 'Database-PostgreSQL-Server',
  
  // Cache
  'azure_cache_for_redis': '10137-icon-service-Cache-Redis', 'cache_redis': '10137-icon-service-Cache-Redis',
  'azure_redis': '10137-icon-service-Cache-Redis', 'redis': '10137-icon-service-Cache-Redis',
  'redis_cache': '10137-icon-service-Cache-Redis', 'cache': '10786-icon-service-Cache',
  
  // Compute
  'azure_vm': '10021-icon-service-Virtual-Machine', 'virtual_machine': '10021-icon-service-Virtual-Machine',
  'virtual_machines': '10021-icon-service-Virtual-Machine', 'vm': '10021-icon-service-Virtual-Machine',
  'azure_functions': '10029-icon-service-Function-Apps', 'function_apps': '10029-icon-service-Function-Apps',
  'functions': '10029-icon-service-Function-Apps', 'function': '10029-icon-service-Function-Apps',
  'azure_aks': '10023-icon-service-Kubernetes-Services', 'kubernetes_services': '10023-icon-service-Kubernetes-Services',
  'aks': '10023-icon-service-Kubernetes-Services', 'kubernetes': '10023-icon-service-Kubernetes-Services',
  'container_instances': 'Container-Instances',
  
  // App Services / Web Apps
  'azure_app_service': '10035-icon-service-App-Services', 'app_service': '10035-icon-service-App-Services',
  'app_services': '10035-icon-service-App-Services', 'web_app': '10035-icon-service-App-Services',
  'web_apps': '10035-icon-service-App-Services', 'frontend_web_app': '10035-icon-service-App-Services',
  'api_web_app': '10035-icon-service-App-Services', 'webapp': '10035-icon-service-App-Services',
  'app_service_plans': '00046-icon-service-App-Service-Plans',
  'web_app_database': '02515-icon-service-Web-App-+-Database',
  
  // Networking
  'azure_vnet': '10061-icon-service-Virtual-Networks', 'virtual_networks': '10061-icon-service-Virtual-Networks',
  'vnet': '10061-icon-service-Virtual-Networks', 'virtual_network': '10061-icon-service-Virtual-Networks',
  'azure_load_balancer': '10062-icon-service-Load-Balancers', 'load_balancers': '10062-icon-service-Load-Balancers',
  'load_balancer': '10062-icon-service-Load-Balancers', 'lb': '10062-icon-service-Load-Balancers',
  'azure_app_gateway': '10076-icon-service-Application-Gateways', 'application_gateways': '10076-icon-service-Application-Gateways',
  'app_gateway': '10076-icon-service-Application-Gateways', 'application_gateway': '10076-icon-service-Application-Gateways',
  'expressroute': 'ExpressRoute-Circuits',
  
  // Security
  'azure_key_vault': '10245-icon-service-Key-Vaults', 'key_vault': '10245-icon-service-Key-Vaults',
  'key_vaults': '10245-icon-service-Key-Vaults', 'keyvault': '10245-icon-service-Key-Vaults',
  
  // AI & ML
  'azure_cognitive': '00024-icon-service-Cognitive-Services', 'cognitive_services': '00024-icon-service-Cognitive-Services',
  'azure_ml': '00025-icon-service-Machine-Learning', 'machine_learning': '00025-icon-service-Machine-Learning',
  'azure_bot': '10166-icon-service-Bot-Services', 'bot_services': '10166-icon-service-Bot-Services',
};

// Sidebar Azure service map — keyed by the exact dash-cased service name
// shown in the sidebar (matches the asset filename's "<Service-Name>" tail).
// Without this, the dash-cased keys never matched the snake_case AZURE_ICON_MAP
// and every service silently fell back to App-Service-Plans, making the whole
// sidebar look like a single icon repeated.
const AZURE_SIDEBAR_ICON_MAP: Record<string, string> = {
  // Compute
  'Virtual-Machine': '10021-icon-service-Virtual-Machine',
  'App-Services': '10035-icon-service-App-Services',
  'Container-Instances': '10104-icon-service-Container-Instances',
  'Kubernetes-Services': '10023-icon-service-Kubernetes-Services',
  'Function-Apps': '10029-icon-service-Function-Apps',
  'Batch-Accounts': '10031-icon-service-Batch-Accounts',
  'Service-Fabric-Clusters': '10036-icon-service-Service-Fabric-Clusters',
  'VM-Scale-Sets': '10034-icon-service-VM-Scale-Sets',
  'Azure-Spring-Apps': '10370-icon-service-Azure-Spring-Apps',
  'Container-Registries': '10105-icon-service-Container-Registries',
  'Azure-Red-Hat-OpenShift': '03331-icon-service-Azure-Red-Hat-OpenShift',
  // Storage
  'Storage-Accounts': '10086-icon-service-Storage-Accounts',
  'Blob-Block': '10780-icon-service-Blob-Block',
  'Azure-Fileshares': '10400-icon-service-Azure-Fileshares',
  'Disks': '10032-icon-service-Disks',
  'Data-Lake-Storage-Gen1': '10090-icon-service-Data-Lake-Storage-Gen1',
  'Azure-NetApp-Files': '10096-icon-service-Azure-NetApp-Files',
  'StorSimple-Device-Managers': '10089-icon-service-StorSimple-Device-Managers',
  'Data-Box': '10094-icon-service-Data-Box',
  'Azure-Stack-Edge': '10095-icon-service-Azure-Stack-Edge',
  'Import-Export-Jobs': '10100-icon-service-Import-Export-Jobs',
  // Database
  'SQL-Database': '10130-icon-service-SQL-Database',
  'Azure-Cosmos-DB': '10121-icon-service-Azure-Cosmos-DB',
  'SQL-Managed-Instance': '10136-icon-service-SQL-Managed-Instance',
  'Azure-Database-MySQL-Server': '10122-icon-service-Azure-Database-MySQL-Server',
  'Azure-Database-PostgreSQL-Server': '10131-icon-service-Azure-Database-PostgreSQL-Server',
  'Cache-Redis': '10137-icon-service-Cache-Redis',
  'Azure-SQL-VM': '10124-icon-service-Azure-SQL-VM',
  'SQL-Elastic-Pools': '10134-icon-service-SQL-Elastic-Pools',
  'Azure-Database-MariaDB-Server': '10123-icon-service-Azure-Database-MariaDB-Server',
  'Azure-Database-Migration-Services': '10133-icon-service-Azure-Database-Migration-Services',
  // Networking
  'Virtual-Networks': '10061-icon-service-Virtual-Networks',
  'Load-Balancers': '10062-icon-service-Load-Balancers',
  'Application-Gateways': '10076-icon-service-Application-Gateways',
  'CDN-Profiles': '00056-icon-service-CDN-Profiles',
  'ExpressRoute-Circuits': '10079-icon-service-ExpressRoute-Circuits',
  'DNS-Zones': '10064-icon-service-DNS-Zones',
  'Traffic-Manager-Profiles': '10065-icon-service-Traffic-Manager-Profiles',
  'Virtual-Network-Gateways': '10063-icon-service-Virtual-Network-Gateways',
  'Firewalls': '10084-icon-service-Firewalls',
  'Front-Door-and-CDN-Profiles': '10073-icon-service-Front-Door-and-CDN-Profiles',
  'Private-Link': '00427-icon-service-Private-Link',
  'Bastions': '02422-icon-service-Bastions',
  'NAT': '10310-icon-service-NAT',
  'DDoS-Protection-Plans': '10072-icon-service-DDoS-Protection-Plans',
  'Network-Watcher': '10066-icon-service-Network-Watcher',
  // AI + ML
  'Cognitive-Services': '10162-icon-service-Cognitive-Services',
  'Bot-Services': '10165-icon-service-Bot-Services',
  'Machine-Learning': '10166-icon-service-Machine-Learning',
  'Azure-OpenAI': '03438-icon-service-Azure-OpenAI',
  'Computer-Vision': '00792-icon-service-Computer-Vision',
  'Speech-Services': '00797-icon-service-Speech-Services',
  'Language-Understanding': '00801-icon-service-Language-Understanding',
  'Form-Recognizers': '00819-icon-service-Form-Recognizers',
  'Anomaly-Detector': '00814-icon-service-Anomaly-Detector',
  'Content-Moderators': '00795-icon-service-Content-Moderators',
  'Personalizers': '00796-icon-service-Personalizers',
  'Translator-Text': '00800-icon-service-Translator-Text',
  'AI-Studio': '03513-icon-service-AI-Studio',
  // Security
  'Key-Vaults': '10245-icon-service-Key-Vaults',
  'Microsoft-Defender-for-Cloud': '10241-icon-service-Microsoft-Defender-for-Cloud',
  'Azure-Sentinel': '10248-icon-service-Azure-Sentinel',
  'Entra-ID-Protection': '10231-icon-service-Entra-ID-Protection',
  'Conditional-Access': '10233-icon-service-Conditional-Access',
  'Entra-Domain-Services': '10222-icon-service-Entra-Domain-Services',
  'Application-Security-Groups': '10244-icon-service-Application-Security-Groups',
  'Dedicated-HSM': '02322-icon-service-Dedicated-HSM',
  // DevOps
  'Azure-DevOps': '10261-icon-service-Azure-DevOps',
  'DevTest-Labs': '10264-icon-service-DevTest-Labs',
  'Lab-Services': '10265-icon-service-Lab-Services',
  'App-Configuration': '10219-icon-service-App-Configuration',
  'Azure-Pipelines': '10261-icon-service-Azure-DevOps', // closest semantic match
  'Microsoft-Dev-Box': '03250-icon-service-Microsoft-Dev-Box',
  'Azure-Deployment-Environments': '03251-icon-service-Azure-Deployment-Environments',
  // Analytics
  'Azure-Synapse-Analytics': '00606-icon-service-Azure-Synapse-Analytics',
  'HD-Insight-Clusters': '10142-icon-service-HD-Insight-Clusters',
  'Data-Factories': '10126-icon-service-Data-Factories',
  'Azure-Data-Explorer-Clusters': '10145-icon-service-Azure-Data-Explorer-Clusters',
  'Stream-Analytics-Jobs': '00042-icon-service-Stream-Analytics-Jobs',
  'Data-Lake-Analytics': '10143-icon-service-Data-Lake-Analytics',
  'Event-Hubs': '00039-icon-service-Event-Hubs',
  'Azure-Databricks': '10787-icon-service-Azure-Databricks',
  'Analysis-Services': '10148-icon-service-Analysis-Services',
  'Power-BI-Embedded': '03332-icon-service-Power-BI-Embedded',
  // Integration
  'Logic-Apps': '02631-icon-service-Logic-Apps',
  'Azure-Service-Bus': '10836-icon-service-Azure-Service-Bus',
  'Event-Grid-Topics': '10206-icon-service-Event-Grid-Topics',
  'API-Management-Services': '10042-icon-service-API-Management-Services',
  'Integration-Accounts': '10218-icon-service-Integration-Accounts',
  'SignalR': '10052-icon-service-SignalR',
  'Relays': '10209-icon-service-Relays',
  // IoT
  'IoT-Hub': '10182-icon-service-IoT-Hub',
  'IoT-Central-Applications': '10184-icon-service-IoT-Central-Applications',
  'Digital-Twins': '01030-icon-service-Digital-Twins',
  'Azure-Sphere': '10190-icon-service-Azure-Sphere',
  'Time-Series-Insights-Environments': '10181-icon-service-Time-Series-Insights-Environments',
  'Azure-Maps-Accounts': '10185-icon-service-Azure-Maps-Accounts',
  'Device-Provisioning-Services': '10369-icon-service-Device-Provisioning-Services',
  // Management
  'Monitor': '00001-icon-service-Monitor',
  'Advisor': '00003-icon-service-Advisor',
  'Policy': '10316-icon-service-Policy',
  'Cost-Management-and-Billing': '00004-icon-service-Cost-Management-and-Billing',
  'Automation-Accounts': '00022-icon-service-Automation-Accounts',
  'Azure-Arc': '00756-icon-service-Azure-Arc',
  'Log-Analytics-Workspaces': '00009-icon-service-Log-Analytics-Workspaces',
  'Recovery-Services-Vaults': '00017-icon-service-Recovery-Services-Vaults',
  'Azure-Migrate': '10281-icon-service-Azure-Migrate',
  'Blueprints': '00006-icon-service-Blueprints',
};

const CLOUD_ICONS = {
  aws: [
    {
      category: "Compute",
      services: [
        "EC2",
        "Lambda",
        "Elastic-Container-Service",
        "Elastic-Kubernetes-Service",
        "Fargate",
        "Batch",
        "Lightsail",
        "Elastic-Beanstalk",
        "App-Runner",
        "Outposts-family",
      ],
    },
    {
      category: "Storage",
      services: [
        "Simple-Storage-Service",
        "Elastic-Block-Store",
        "EFS",
        "FSx",
        "Storage-Gateway",
        "Backup",
        "Simple-Storage-Service-Glacier",
        "Snowball",
        "DataSync",
      ],
    },
    {
      category: "Database",
      services: [
        "RDS",
        "DynamoDB",
        "Aurora",
        "ElastiCache",
        "Neptune",
        "Redshift",
        "DocumentDB",
        "Keyspaces",
        "Timestream",
        "MemoryDB-for-Redis",
        "Quantum-Ledger-Database",
      ],
    },
    {
      category: "Networking",
      services: [
        "Virtual-Private-Cloud",
        "CloudFront",
        "Route-53",
        "API-Gateway",
        "Direct-Connect",
        "Elastic-Load-Balancing",
        "Transit-Gateway",
        "PrivateLink",
        "Global-Accelerator",
        "App-Mesh",
        "Cloud-WAN",
      ],
    },
    {
      category: "Analytics",
      services: [
        "Athena",
        "EMR",
        "Kinesis",
        "QuickSight",
        "Glue",
        "Lake-Formation",
        "Data-Pipeline",
        "OpenSearch-Service",
        "Managed-Streaming-for-Apache-Kafka",
      ],
    },
    {
      category: "Machine Learning",
      services: [
        "SageMaker",
        "Rekognition",
        "Comprehend",
        "Polly",
        "Lex",
        "Textract",
        "Transcribe",
        "Translate",
        "Forecast",
        "Personalize",
        "Kendra",
        "Bedrock",
      ],
    },
    {
      category: "Security",
      services: [
        "Identity-and-Access-Management",
        "Cognito",
        "GuardDuty",
        "Inspector",
        "Macie",
        "Key-Management-Service",
        "Secrets-Manager",
        "Certificate-Manager",
        "WAF",
        "Shield",
        "Security-Hub",
        "Detective",
      ],
    },
    {
      category: "Developer Tools",
      services: [
        "CodeCommit",
        "CodeBuild",
        "CodeDeploy",
        "CodePipeline",
        "Cloud9",
        "X-Ray",
        "CodeArtifact",
        "CodeGuru",
      ],
    },
    {
      category: "Management",
      services: [
        "CloudWatch",
        "CloudFormation",
        "CloudTrail",
        "Config",
        "Systems-Manager",
        "Organizations",
        "Control-Tower",
        "Trusted-Advisor",
        "Well-Architected-Tool",
      ],
    },
    {
      category: "Integration",
      services: [
        "Simple-Queue-Service",
        "Simple-Notification-Service",
        "Step-Functions",
        "EventBridge",
        "AppSync",
        "MQ",
      ],
    },
  ],
  azure: [
    {
      category: "Compute",
      services: [
        "Virtual-Machine",
        "App-Services",
        "Container-Instances",
        "Kubernetes-Services",
        "Function-Apps",
        "Batch-Accounts",
        "Service-Fabric-Clusters",
        "VM-Scale-Sets",
        "Azure-Spring-Apps",
        "Container-Registries",
        "Azure-Red-Hat-OpenShift",
      ],
    },
    {
      category: "Storage",
      services: [
        "Storage-Accounts",
        "Blob-Block",
        "Azure-Fileshares",
        "Disks",
        "Data-Lake-Storage-Gen1",
        "Azure-NetApp-Files",
        "StorSimple-Device-Managers",
        "Data-Box",
        "Azure-Stack-Edge",
        "Import-Export-Jobs",
      ],
    },
    {
      category: "Database",
      services: [
        "SQL-Database",
        "Azure-Cosmos-DB",
        "SQL-Managed-Instance",
        "Azure-Database-MySQL-Server",
        "Azure-Database-PostgreSQL-Server",
        "Cache-Redis",
        "Azure-SQL-VM",
        "SQL-Elastic-Pools",
        "Azure-Database-MariaDB-Server",
        "Azure-Database-Migration-Services",
      ],
    },
    {
      category: "Networking",
      services: [
        "Virtual-Networks",
        "Load-Balancers",
        "Application-Gateways",
        "CDN-Profiles",
        "ExpressRoute-Circuits",
        "DNS-Zones",
        "Traffic-Manager-Profiles",
        "Virtual-Network-Gateways",
        "Firewalls",
        "Front-Door-and-CDN-Profiles",
        "Private-Link",
        "Bastions",
        "NAT",
        "DDoS-Protection-Plans",
        "Network-Watcher",
      ],
    },
    {
      category: "AI + ML",
      services: [
        "Cognitive-Services",
        "Bot-Services",
        "Machine-Learning",
        "Azure-OpenAI",
        "Computer-Vision",
        "Speech-Services",
        "Language-Understanding",
        "Form-Recognizers",
        "Anomaly-Detector",
        "Content-Moderators",
        "Personalizers",
        "Translator-Text",
        "AI-Studio",
      ],
    },
    {
      category: "Security",
      services: [
        "Key-Vaults",
        "Microsoft-Defender-for-Cloud",
        "Azure-Sentinel",
        "Entra-ID-Protection",
        "Conditional-Access",
        "Entra-Domain-Services",
        "Application-Security-Groups",
        "Dedicated-HSM",
      ],
    },
    {
      category: "DevOps",
      services: [
        "Azure-DevOps",
        "DevTest-Labs",
        "Lab-Services",
        "App-Configuration",
        "Azure-Pipelines",
        "Microsoft-Dev-Box",
        "Azure-Deployment-Environments",
      ],
    },
    {
      category: "Analytics",
      services: [
        "Azure-Synapse-Analytics",
        "HD-Insight-Clusters",
        "Data-Factories",
        "Azure-Data-Explorer-Clusters",
        "Stream-Analytics-Jobs",
        "Data-Lake-Analytics",
        "Event-Hubs",
        "Azure-Databricks",
        "Analysis-Services",
        "Power-BI-Embedded",
      ],
    },
    {
      category: "Integration",
      services: [
        "Logic-Apps",
        "Azure-Service-Bus",
        "Event-Grid-Topics",
        "API-Management-Services",
        "Integration-Accounts",
        "SignalR",
        "Relays",
      ],
    },
    {
      category: "IoT",
      services: [
        "IoT-Hub",
        "IoT-Central-Applications",
        "Digital-Twins",
        "Azure-Sphere",
        "Time-Series-Insights-Environments",
        "Azure-Maps-Accounts",
        "Device-Provisioning-Services",
      ],
    },
    {
      category: "Management",
      services: [
        "Monitor",
        "Advisor",
        "Policy",
        "Cost-Management-and-Billing",
        "Automation-Accounts",
        "Azure-Arc",
        "Log-Analytics-Workspaces",
        "Recovery-Services-Vaults",
        "Azure-Migrate",
        "Blueprints",
      ],
    },
  ],
  gcp: [
    {
      category: "Compute",
      services: [
        "compute_engine",
        "app_engine",
        "gke",
        "google_kubernetes_engine",
        "cloud_functions",
        "cloud_run",
        "batch",
        "cloud_tpu",
        "vmware_engine",
        "bare_metal_solutions",
        "container_optimized_os",
        "kuberun",
        "anthos",
        "gke_on-prem",
      ],
    },
    {
      category: "Storage",
      services: [
        "cloud_storage",
        "persistent_disk",
        "filestore",
        "local_ssd",
        "transfer",
        "transfer_appliance",
      ],
    },
    {
      category: "Database",
      services: [
        "cloud_sql_mysql",
        "cloud_sql_postgres",
        "cloud_sql_sqlserver",
        "cloud_spanner",
        "bigtable",
        "firestore",
        "datastore",
        "memorystore",
        "alloydb",
        "database_migration_service",
        "dataproc_metastore",
      ],
    },
    {
      category: "Networking",
      services: [
        "virtual_private_cloud",
        "cloud_load_balancing",
        "cloud_cdn",
        "cloud_dns",
        "cloud_vpn",
        "cloud_armor",
        "cloud_router",
        "cloud_nat",
        "cloud_interconnect",
        "apigee",
        "apigee_api_platform",
        "apigee_sense",
        "traffic_director",
        "network_connectivity_center",
        "network_intelligence_center",
        "network_security",
        "network_tiers",
        "network_topology",
        "cloud_network",
        "cloud_routes",
        "cloud_firewall_rules",
        "cloud_external_ip_addresses",
        "partner_interconnect",
        "private_connectivity",
        "private_service_connect",
        "connectivity_test",
        "premium_network_tier",
        "standard_network_tier",
      ],
    },
    {
      category: "Data Analytics",
      services: [
        "bigquery",
        "dataflow",
        "dataproc",
        "pubsub",
        "cloud_composer",
        "data_fusion",
        "cloud_data_fusion",
        "dataplex",
        "data_catalog",
        "datastream",
        "looker",
        "datalab",
        "data_studio",
        "data_transfer",
        "dataprep",
        "datashare",
        "data_qna",
        "analytics_hub",
        "data_layers",
      ],
    },
    {
      category: "AI / ML",
      services: [
        "vertex_ai",
        "vertexai",
        "ai_platform",
        "ai_platform_unified",
        "automl",
        "dialogflow",
        "dialogflow_cx",
        "dialogflow_insights",
        "document_ai",
        "cloud_vision_api",
        "cloud_natural_language_api",
        "speech-to-text",
        "text-to-speech",
        "video_intelligence_api",
        "cloud_translation_api",
        "cloud_inference_api",
        "recommendations_ai",
        "contact_center_ai",
        "agent_assist",
        "ai_hub",
        "cloud_optimization_ai",
        "cloud_optimization_ai_-_fleet_routing_api",
        "healthcare_nlp_api",
        "media_translation_api",
        "retail_ai",
        "visual_inspection",
        "tensorflow_enterprise",
        "quantum_engine",
        "advanced_agent_modeling",
      ],
    },
    {
      category: "Developer Tools",
      services: [
        "cloud_build",
        "artifact_registry",
        "cloud_source_repositories",
        "cloud_deploy",
        "cloud_code",
        "container_registry",
        "cloud_shell",
        "cloud_test_lab",
        "debugger",
        "error_reporting",
        "profiler",
        "trace",
        "cloud_deployment_manager",
        "configuration_management",
        "developer_portal",
        "tools_for_powershell",
      ],
    },
    {
      category: "Operations",
      services: [
        "cloud_monitoring",
        "cloud_logging",
        "cloud_trace",
        "cloud_profiler",
        "cloud_ops",
        "stackdriver",
        "cloud_audit_logs",
        "performance_dashboard",
      ],
    },
    {
      category: "Security",
      services: [
        "identity_and_access_management",
        "kms",
        "key_management_service",
        "secret_manager",
        "security_command_center",
        "cloud_armor",
        "cloud_hsm",
        "cloud_ekm",
        "binary_authorization",
        "cloud_security_scanner",
        "web_security_scanner",
        "web_risk",
        "phishing_protection",
        "cloud_ids",
        "security",
        "security_health_advisor",
        "security_key_enforcement",
        "assured_workloads",
        "certificate_authority_service",
        "certificate_manager",
        "identity-aware_proxy",
        "identity_platform",
        "managed_service_for_microsoft_active_directory",
        "access_context_manager",
        "key_access_justifications",
        "policy_analyzer",
        "risk_manager",
        "data_loss_prevention_api",
        "datapol",
        "SecOps",
      ],
    },
    {
      category: "Integration",
      services: [
        "cloud_tasks",
        "cloud_scheduler",
        "eventarc",
        "workflows",
        "cloud_jobs_api",
        "connectors",
      ],
    },
    {
      category: "API Management",
      services: [
        "api",
        "cloud_api_gateway",
        "cloud_apis",
        "cloud_endpoints",
        "api_analytics",
        "api_monetization",
      ],
    },
    {
      category: "Migration",
      services: ["migrate_for_compute_engine", "migrate_for_anthos"],
    },
    { category: "IoT", services: ["iot_core", "iot_edge"] },
    { category: "Media", services: ["cloud_media_edge", "stream_suite"] },
    {
      category: "Healthcare",
      services: ["cloud_healthcare_api", "cloud_healthcare_marketplace"],
    },
    { category: "Gaming", services: ["game_servers"] },
    {
      category: "Hybrid & Multicloud",
      services: ["anthos", "anthos_config_management"],
    },
    { category: "Serverless", services: ["cloud_run", "cloud_functions"] },
    {
      category: "Containers",
      services: ["gke", "google_kubernetes_engine", "cloud_run_for_anthos"],
    },
    {
      category: "Other",
      services: [
        "Mandiant",
        "Web3",
        "WebMobile",
        "administration",
        "advanced_solutions_lab",
        "asset_inventory",
        "beyondcorp",
        "billing",
        "catalog",
        "cloud_asset_inventory",
        "cloud_domains",
        "cloud_for_marketing",
        "cloud_generic",
        "cloud_gpu",
        "data_labeling",
        "early_access_center",
        "financial_services_marketplace",
        "fleet_engine",
        "free_trial",
        "gce_systems_management",
        "genomics",
        "google_cloud_marketplace",
        "google_maps_platform",
        "home",
        "launcher",
        "my_cloud",
        "onboarding",
        "os_configuration_management",
        "os_inventory_management",
        "os_patch_management",
        "partner_portal",
        "permissions",
        "producer_portal",
        "project",
        "quotas",
        "real-world_insights",
        "release_notes",
        "runtime_config",
        "service_discovery",
        "support",
        "user_preferences",
        "workload_identity_pool",
      ],
    },
  ],
};

// AI/Agent icon mapping - maps agent service keys to /icons/ai/ SVGs
// Each agent type has its own unique icon - NO DUPLICATES
// AI_ICON_MAP is now imported from @/lib/diana/constants

// Helper to get icon path for a service based on provider
function getIconPathForService(serviceKey: string, provider: string = 'gcp'): string {
  const baseKey = serviceKey.replace(/[_-]\d+$/, '');
  const lowerKey = baseKey.toLowerCase();
  // For dash-cased sidebar names, also try the underscore form so the
  // existing snake_case AZURE_ICON_MAP / GCP_ICON_MAP / AWS_ICON_MAP work.
  const lowerKeyUnderscored = lowerKey.replace(/-/g, '_');

  // Check AI/Agent icons first (provider-agnostic)
  const aiIcon = AI_ICON_MAP[lowerKey] || AI_ICON_MAP[lowerKeyUnderscored] || AI_ICON_MAP[serviceKey.toLowerCase()];
  if (aiIcon) {
    return `/icons/ai/${aiIcon}.svg`;
  }

  if (provider === 'aws') {
    const awsIcon = AWS_ICON_MAP[lowerKey] || AWS_ICON_MAP[lowerKeyUnderscored] || AWS_ICON_MAP[serviceKey] || serviceKey;
    return `/logo-cloud/aws/${awsIcon}.svg`;
  } else if (provider === 'azure') {
    // 1. Try dedicated dash-cased sidebar map first (covers every Azure
    //    service displayed in the sidebar).
    // 2. Fall back to the snake_case AZURE_ICON_MAP for Diana's chat-style keys.
    // 3. Final fallback is App-Service-Plans (kept for backward compatibility,
    //    but every sidebar service should hit step 1).
    const azureIcon =
      AZURE_SIDEBAR_ICON_MAP[baseKey] ||
      AZURE_SIDEBAR_ICON_MAP[serviceKey] ||
      AZURE_ICON_MAP[lowerKeyUnderscored] ||
      AZURE_ICON_MAP[lowerKey] ||
      AZURE_ICON_MAP[serviceKey] ||
      '00046-icon-service-App-Service-Plans';
    return `/logo-cloud/azure/${azureIcon}.svg`;
  } else {
    // GCP - use the key map for compatibility
    const gcpIcon = GCP_ICON_MAP[lowerKey] || GCP_ICON_MAP[lowerKeyUnderscored] || GCP_ICON_MAP[serviceKey] || lowerKey;
    return `/logo-cloud/gcp_svg/${gcpIcon}.svg`;
  }
}


interface SavedArchitecture {
  id: number;
  name: string;
  shapes?: RFNode[];
  connections?: RFEdge[];
  version_count?: number;
  created_at: string;
  updated_at: string;
}

interface ArchitectureVersion {
  id: number;
  architecture_id: number;
  version_number?: number;
  shapes: RFNode[];
  connections: RFEdge[];
  created_at: string;
}

type ShapeStyleUpdateWithTs = ShapeStyleUpdate & { _ts?: number };

type RFNode = DesignerNode;
type RFEdge = DesignerEdge;

function DianaDesignerPageInner() {
  const { user, isAuthenticated, token } = useAuth();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();
  const archIdParam = useMemo(() => new URLSearchParams(searchParamsString).get('archId'), [searchParamsString]);
  const layoutParam = useMemo(() => new URLSearchParams(searchParamsString).get('layout'), [searchParamsString]);
  const archId = useMemo(() => {
    const parsed = archIdParam ? Number(archIdParam) : null;
    return parsed && Number.isFinite(parsed) ? parsed : null;
  }, [archIdParam]);
  const wantsLayout = useMemo(() => layoutParam === '1' || layoutParam === 'true', [layoutParam]);
  const dianaChatRef = useRef<DianaDesignerChatHandle | null>(null);
  const [shapes, setShapes] = useState<RFNode[]>([]);
  const [connections, setConnections] = useState<RFEdge[]>([]);
  const [serviceConfigPanel, setServiceConfigPanel] = useState<{
    isOpen: boolean;
    serviceId: string;
    serviceKey: string;
    serviceName: string;
    provider?: 'gcp' | 'aws' | 'azure' | 'external';
    iconPath?: string;
    config?: Record<string, any>;
  }>({ isOpen: false, serviceId: '', serviceKey: '', serviceName: '' });
  const [previewNodes, setPreviewNodes] = useState<RFNode[] | null>(null);
  const [previewEdges, setPreviewEdges] = useState<RFEdge[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  
  // Panel states
  const [activePanel, setActivePanel] = useState<"shapes" | "cloud" | null>(null);
  const [isDianaPanelOpen, setIsDianaPanelOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<"aws" | "azure" | "gcp">("aws");
  const [expandedCloudCategories, setExpandedCloudCategories] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  // Shapes panel state (match platform designer)
  const [selectedTool, setSelectedTool] = useState<string>("select");
  const [expandedShapeCategories, setExpandedShapeCategories] = useState<string[]>([]);
  const [selectedShapes, setSelectedShapes] = useState<string[]>([]);
  const [fillOpacity, setFillOpacity] = useState(1);
  const [borderWidth, setBorderWidth] = useState(2);
  const [selectedColor, setSelectedColor] = useState<string>("#FDBA74");
  const [selectedBorderColor, setSelectedBorderColor] = useState<string>("#6B7280");
  const [reactFlowShapeStyle, setReactFlowShapeStyle] = useState<ShapeStyleUpdateWithTs | undefined>(undefined);
  
  // Architecture management
  const [savedArchitectures, setSavedArchitectures] = useState<SavedArchitecture[]>([]);
  const [showArchitecturesModal, setShowArchitecturesModal] = useState(false);
  const [currentArchitectureId, setCurrentArchitectureId] = useState<number | null>(null);
  const [currentArchitectureName, setCurrentArchitectureName] = useState("Untitled Architecture");
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);

  const [loadedVersions, setLoadedVersions] = useState<Record<number, ArchitectureVersion[]>>({});

  // Export menu
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const [showExportSelection, setShowExportSelection] = useState(false);
  const [exportSelectionFormat, setExportSelectionFormat] = useState<"png" | "jpg" | "svg" | "pdf">("png");
  const [exportSelectionRect, setExportSelectionRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [exportSelectionStart, setExportSelectionStart] = useState<{ x: number; y: number } | null>(null);
  const [isExportSelecting, setIsExportSelecting] = useState(false);
  const [isExportingSelection, setIsExportingSelection] = useState(false);
  
  // ReactFlow data ref
  const reactFlowDataRef = useRef<{ nodes: RFNode[]; edges: RFEdge[] }>({ nodes: [], edges: [] });
  const lastForwardedNodesPositionsKeyRef = useRef<string>('');

  // ---- Version history (undo / redo) -------------------------------------
  // Captures the canvas at meaningful structural commit points (Diana edits,
  // manual add/delete) so the user can step Back to the previous version and
  // Forward to the newer one. Position-only changes are ignored to avoid
  // flooding the stack while dragging.
  const historyRef = useRef<{ nodes: RFNode[]; edges: RFEdge[] }[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const isRestoringHistoryRef = useRef<boolean>(false);
  const [historyVersion, setHistoryVersion] = useState(0);

  const structuralSig = useCallback((nodes: RFNode[], edges: RFEdge[]) => {
    const n = (nodes || []).map((x: any) => String(x?.id)).sort((a, b) => a.localeCompare(b)).join(',');
    const e = (edges || []).map((x: any) => String(x?.id)).sort((a, b) => a.localeCompare(b)).join(',');
    return `${n}|${e}`;
  }, []);

  const recordHistory = useCallback((nodes: RFNode[], edges: RFEdge[]) => {
    const snap = JSON.parse(JSON.stringify({ nodes: nodes || [], edges: edges || [] }));
    const kept = historyRef.current.slice(0, historyIndexRef.current + 1);
    kept.push(snap);
    while (kept.length > 50) kept.shift();
    historyRef.current = kept;
    historyIndexRef.current = kept.length - 1;
    setHistoryVersion((v) => v + 1);
  }, []);

  const applyHistorySnapshot = useCallback((snap: { nodes: RFNode[]; edges: RFEdge[] }) => {
    isRestoringHistoryRef.current = true;
    const nodes = JSON.parse(JSON.stringify(snap.nodes || []));
    const edges = JSON.parse(JSON.stringify(snap.edges || []));
    setShapes(nodes);
    setConnections(edges);
    setPreviewNodes(null);
    setPreviewEdges(null);
    reactFlowDataRef.current = { nodes, edges };
    lastForwardedNodesPositionsKeyRef.current = '';
    // Cleared by the history effect once state settles.
  }, []);

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    const snap = historyRef.current[historyIndexRef.current - 1];
    if (!snap) return;
    historyIndexRef.current -= 1;
    applyHistorySnapshot(snap);
    setHistoryVersion((v) => v + 1);
  }, [applyHistorySnapshot]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    const snap = historyRef.current[historyIndexRef.current + 1];
    if (!snap) return;
    historyIndexRef.current += 1;
    applyHistorySnapshot(snap);
    setHistoryVersion((v) => v + 1);
  }, [applyHistorySnapshot]);

  const canUndo = historyIndexRef.current > 0;
  const canRedo = historyIndexRef.current < historyRef.current.length - 1;

  // Debounced structural snapshotting. Records the first load and any later
  // structural change. Skips recording when the current state already matches
  // the active history snapshot (i.e. right after an undo/redo restore).
  useEffect(() => {
    const t = setTimeout(() => {
      const sig = structuralSig(shapes, connections);
      const current = historyRef.current[historyIndexRef.current];
      const currentSig = current ? structuralSig(current.nodes, current.edges) : null;
      if (sig === currentSig) {
        isRestoringHistoryRef.current = false;
        return;
      }
      if (isRestoringHistoryRef.current) {
        isRestoringHistoryRef.current = false;
        return;
      }
      recordHistory(shapes, connections);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapes, connections]);

  const lastLoadedArchIdRef = useRef<number | null>(null);
  const appliedAutoLayoutForArchIdRef = useRef<number | null>(null);
  const appliedSmartAutoLayoutForArchIdRef = useRef<number | null>(null);

  const getManualLayoutOverrideStorageKey = useCallback((archId: number) => {
    return `pisales:designer:public_diana:manual_layout_override:${archId}`;
  }, []);

  const hasManualLayoutOverride = useCallback(
    (archId: number) => {
      try {
        if (typeof window === 'undefined') return false;
        return localStorage.getItem(getManualLayoutOverrideStorageKey(archId)) === '1';
      } catch {
        return false;
      }
    },
    [getManualLayoutOverrideStorageKey]
  );

  const markManualLayoutOverride = useCallback(
    (archId: number) => {
      try {
        if (typeof window === 'undefined') return;
        localStorage.setItem(getManualLayoutOverrideStorageKey(archId), '1');
      } catch {
      }
    },
    [getManualLayoutOverrideStorageKey]
  );

  const shouldSmartAutoLayoutOnLoad = useCallback((nodes: RFNode[]) => {
    const pts = (nodes || [])
      .map((n) => {
        const x = Number((n as unknown as { position?: { x?: unknown } })?.position?.x ?? 0);
        const y = Number((n as unknown as { position?: { y?: unknown } })?.position?.y ?? 0);
        return { x, y };
      })
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

    if (pts.length < 2) return false;

    const zeroCount = pts.filter((p) => p.x === 0 && p.y === 0).length;
    const uniqueCount = new Set(pts.map((p) => `${Math.round(p.x / 10)}:${Math.round(p.y / 10)}`)).size;

    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const rangeX = maxX - minX;
    const rangeY = maxY - minY;

    const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
    let cov = 0;
    let varX = 0;
    let varY = 0;
    for (let i = 0; i < xs.length; i += 1) {
      const xi = xs[i];
      const yi = ys[i];
      if (typeof xi !== 'number' || typeof yi !== 'number') continue;
      const dx = xi - meanX;
      const dy = yi - meanY;
      cov += dx * dy;
      varX += dx * dx;
      varY += dy * dy;
    }
    const corr = varX > 0 && varY > 0 ? cov / Math.sqrt(varX * varY) : 0;

    const placeholderLike =
      zeroCount / pts.length >= 0.4 ||
      uniqueCount / pts.length < 0.6 ||
      (rangeX < 60 && rangeY < 60);

    const diagonalLike = pts.length >= 4 && Math.abs(corr) > 0.97 && rangeX > 300 && rangeY > 300;

    return placeholderLike || diagonalLike;
  }, []);

  const applySmartAutoLayoutOnFirstLoadIfNeeded = useCallback(
    (archId: number, nodes: RFNode[], edges: RFEdge[]) => {
      const safeNodes = Array.isArray(nodes) ? nodes : [];
      const safeEdges = Array.isArray(edges) ? edges : [];
      if (appliedSmartAutoLayoutForArchIdRef.current === archId) return { nodes: safeNodes, edges: safeEdges };
      if (hasManualLayoutOverride(archId)) return { nodes: safeNodes, edges: safeEdges };
      if (!shouldSmartAutoLayoutOnLoad(safeNodes)) return { nodes: safeNodes, edges: safeEdges };

      const { nodes: layoutedNodes, edges: layoutedEdges } = calculateHierarchicalLayout(safeNodes, safeEdges);
      const anchoredEdges = assignEdgeAnchors(layoutedNodes as any, layoutedEdges as any);

      appliedSmartAutoLayoutForArchIdRef.current = archId;
      return { nodes: layoutedNodes as RFNode[], edges: anchoredEdges as RFEdge[] };
    },
    [shouldSmartAutoLayoutOnLoad, hasManualLayoutOverride]
  );

  const applyAutoLayoutIfRequested = useCallback(
    (archId: number, nodes: RFNode[], edges: RFEdge[]) => {
      const safeNodes = Array.isArray(nodes) ? nodes : [];
      const safeEdges = Array.isArray(edges) ? edges : [];
      if (!wantsLayout) return { nodes: safeNodes, edges: safeEdges };
      if (appliedAutoLayoutForArchIdRef.current === archId) return { nodes: safeNodes, edges: safeEdges };

      const { nodes: layoutedNodes, edges: layoutedEdges } = calculateHierarchicalLayout(safeNodes, safeEdges);
      const anchoredEdges = assignEdgeAnchors(layoutedNodes as any, layoutedEdges as any);

      appliedAutoLayoutForArchIdRef.current = archId;
      return { nodes: layoutedNodes as RFNode[], edges: anchoredEdges as RFEdge[] };
    },
    [wantsLayout]
  );

  const normalizeStoredArchitecture = useCallback(
    (rawNodes: unknown, rawEdges: unknown) => {
      const incomingNodes = Array.isArray(rawNodes) ? rawNodes : [];
      const incomingEdges = Array.isArray(rawEdges) ? rawEdges : [];

      const nodes: RFNode[] = incomingNodes
        .map((n) => n as Record<string, unknown>)
        .filter((n) => typeof n.id === 'string' && n.id.length > 0)
        .map((n) => {
          const type = String(n.type || '');
          const data = (n.data || {}) as Record<string, unknown>;
          const position = (n.position as { x?: number; y?: number } | undefined) || {};

          if (type === 'designerService' || type === 'shape' || type === 'shapeNode' || type === 'textNode' || type === 'aiAgent' || type === 'aiCluster') {
            return n as unknown as RFNode;
          }

          const rawServiceKey = String(data.serviceKey || 'cloud_generic');
          const normalizedKey = rawServiceKey.toLowerCase().replace(/-/g, '_');

          // Check AI/Agent icons first (provider-agnostic) - prioritize AI icons
          const aiIcon = AI_ICON_MAP[normalizedKey] || AI_ICON_MAP[rawServiceKey.toLowerCase()];
          
          // If this is an AI service, force provider to 'ai' for consistent handling
          const providerRaw = String(data.provider || 'gcp');
          const provider = aiIcon ? 'ai' : providerRaw.toLowerCase();

          const mappedGcpKey = (() => {
            if (aiIcon) return normalizedKey; // Keep original key for AI services
            const direct = GCP_ICON_MAP[normalizedKey];
            if (direct) return direct;
            const keys = Object.keys(GCP_ICON_MAP).sort((a, b) => b.length - a.length);
            for (const k of keys) {
              if (normalizedKey === k || normalizedKey.startsWith(`${k}_`)) {
                return GCP_ICON_MAP[k] || k;
              }
            }
            return normalizedKey || 'cloud_generic';
          })();

          const widthRaw = (n.width as unknown) ?? (data.width as unknown);
          const heightRaw = (n.height as unknown) ?? (data.height as unknown);
          const width = typeof widthRaw === 'number' ? widthRaw : 160;
          const height = typeof heightRaw === 'number' ? heightRaw : 140;

          // Generate icon path - AI icons take priority
          const iconPath =
            typeof data.iconPath === 'string' && data.iconPath.length > 0 && !data.iconPath.includes('undefined')
              ? data.iconPath
              : aiIcon
                ? `/icons/ai/${aiIcon}.svg`
                : provider === 'aws'
                  ? `/logo-cloud/aws/${AWS_ICON_MAP[normalizedKey] || rawServiceKey}.svg`
                  : provider === 'azure'
                    ? `/logo-cloud/azure/${AZURE_ICON_MAP[normalizedKey] || rawServiceKey}.svg`
                    : `/logo-cloud/gcp_svg/${mappedGcpKey}.svg`;

          return {
            id: String(n.id),
            type: provider === 'ai' ? 'aiAgent' : 'designerService',
            position: {
              x: Number(position.x ?? 0),
              y: Number(position.y ?? 0),
            },
            data: {
              label:
                typeof data.label === 'string' && data.label.length > 0
                  ? data.label
                  : rawServiceKey.replace(/_/g, ' '),
              serviceKey: provider === 'gcp' ? mappedGcpKey : rawServiceKey,
              category: typeof data.cluster === 'string' && data.cluster.length > 0 ? data.cluster : 'General',
              provider,
              iconPath,
              width,
              height,
            },
            width,
            height,
          } as unknown as RFNode;
        });

      // Professional edge color (same as Diana layout-utils)
      const EDGE_COLOR = '#4A90D9';
      
      // Convert saved handle IDs to handle IDs that actually exist on
      // DesignerServiceNode. That node renders handles as `${side}-${kind}` for
      // the middle slot (1) and `${side}-${kind}-${slot}` for slots 0 and 2
      // (see ReactFlowDesignerCanvas DesignerServiceNode ports). Returning a bare
      // side name (e.g. "right") does NOT match any handle, so ReactFlow silently
      // drops the edge — which is why connections disappeared on the canvas.
      // Port format from assignEdgeAnchors: {nodeId}-{direction}{slot}
      //   where e=right, w=left, n=top, s=bottom and slot is 0|1|2.
      const DIR_TO_SIDE: Record<string, 'top' | 'right' | 'bottom' | 'left'> = {
        e: 'right', w: 'left', n: 'top', s: 'bottom',
      };
      const buildHandleId = (side: 'top' | 'right' | 'bottom' | 'left', kind: 'source' | 'target', slot?: string) => {
        // Slot 1 (or unknown) maps to the un-suffixed middle handle.
        return slot && slot !== '1' ? `${side}-${kind}-${slot}` : `${side}-${kind}`;
      };
      const convertPortHandle = (handle: unknown, kind: 'source' | 'target'): string | undefined => {
        if (typeof handle !== 'string' || !handle) return undefined;

        // Already a fully-qualified handle id (e.g. "right-source", "top-target-2") — keep it.
        if (/^(top|right|bottom|left)-(source|target)(-\d)?$/.test(handle)) return handle;

        // Bare side name (e.g. "right") -> qualify with kind so it matches a real handle.
        if (['top', 'right', 'bottom', 'left'].includes(handle)) {
          return buildHandleId(handle as 'top' | 'right' | 'bottom' | 'left', kind);
        }

        // Port-based format: extract direction + slot from the suffix (e.g. "nodeId-e1").
        const portMatch = handle.match(/-([ewns])(\d)?$/);
        if (portMatch) {
          const side = DIR_TO_SIDE[portMatch[1]];
          if (side) return buildHandleId(side, kind, portMatch[2]);
        }

        return undefined; // Let ReactFlow auto-determine
      };
      
      console.log('📊 normalizeStoredArchitecture - rawEdges type:', typeof rawEdges, 'isArray:', Array.isArray(rawEdges));
      console.log('📊 normalizeStoredArchitecture - incoming edges:', incomingEdges.length);
      if (incomingEdges.length > 0) {
        console.log('  First edge sample:', JSON.stringify(incomingEdges[0], null, 2));
      } else {
        console.log('  ⚠️ NO EDGES - rawEdges was:', rawEdges);
      }
      
      const edges: RFEdge[] = incomingEdges
        .map((e) => e as Record<string, unknown>)
        .map((e) => {
          const source = String(e.source || e.from || '');
          const target = String(e.target || e.to || '');
          console.log(`  Edge: source=${source}, target=${target}, from=${e.from}, to=${e.to}`);
          const id = typeof e.id === 'string' && e.id.length > 0 ? e.id : `e-${source}-${target}-${Date.now()}`;
          const edgeData = (e.data || {}) as Record<string, unknown>;
          const label =
            typeof edgeData.label === 'string'
              ? edgeData.label
              : typeof e.label === 'string'
                ? e.label
                : '';

          // Preserve edge styling from Diana or apply defaults matching Diana's layout
          const existingStyle = (e.style || {}) as Record<string, unknown>;
          const hasExistingStyle = Object.keys(existingStyle).length > 0;
          
          // Convert port-based handles to handle IDs that exist on DesignerServiceNode
          const sourceHandle = convertPortHandle(e.sourceHandle, 'source');
          const targetHandle = convertPortHandle(e.targetHandle, 'target');
          
          return {
            id,
            source,
            target,
            type: typeof e.type === 'string' ? e.type : 'smoothstep',
            animated: typeof e.animated === 'boolean' ? e.animated : false,
            // Use converted handle IDs for proper edge routing
            ...(sourceHandle ? { sourceHandle } : {}),
            ...(targetHandle ? { targetHandle } : {}),
            // Apply Diana-style edge appearance
            style: hasExistingStyle ? existingStyle : {
              strokeWidth: 2,
              stroke: EDGE_COLOR,
              strokeDasharray: '6 4',
            },
            markerEnd: e.markerEnd || {
              type: 'arrowclosed',
              color: EDGE_COLOR,
              width: 80,
              height: 80,
            },
            data: { 
              label,
              ...(edgeData.message ? { message: edgeData.message } : {}),
              ...(edgeData.connectionStyle ? { connectionStyle: edgeData.connectionStyle } : {}),
            },
          } as unknown as RFEdge;
        })
        .filter((e) => Boolean((e as unknown as { source?: string }).source) && Boolean((e as unknown as { target?: string }).target));

      console.log('📊 normalizeStoredArchitecture - final edges after filter:', edges.length);
      return { nodes, edges };
    },
    []
  );

  const toDianaArchitecture = useCallback(
    (nodes: RFNode[], edges: RFEdge[]) => {
      const dianaShapes = (nodes || []).map((n) => {
        const data = (n.data || {}) as Record<string, unknown>;
        const type = String((n as unknown as { type?: unknown })?.type || '');
        const width = Number((n as unknown as { width?: unknown })?.width || (data.width as unknown) || 80);
        const height = Number((n as unknown as { height?: unknown })?.height || (data.height as unknown) || 80);
        const x = Number((n as unknown as { position?: { x?: unknown } })?.position?.x || 0);
        const y = Number((n as unknown as { position?: { y?: unknown } })?.position?.y || 0);

        if (type === 'designerService' || type === 'aiAgent') {
          const provider = String(data.provider || 'gcp');
          const serviceKey = String(data.serviceKey || 'cloud_generic');
          const category = String(data.category || 'General');
          const iconPath =
            typeof data.iconPath === 'string' && data.iconPath.length > 0
              ? data.iconPath
              : getIconPathForService(serviceKey, provider);

          return {
            id: n.id,
            type: 'cloud-icon',
            x,
            y,
            width,
            height,
            text: String(data.label || serviceKey),
            cloudIcon: {
              provider,
              name: serviceKey,
              path: iconPath,
              category,
            },
          };
        }
        
        if (type === 'aiCluster') {
           // Map clusters if needed, or skip/handle as group shape
           return {
             id: n.id,
             type: 'shape',
             x,
             y,
             width,
             height,
             shapeType: 'rectangle', // Fallback for backend
             text: String(data.label || 'Cluster'),
             // We can encode cluster metadata here if needed
           };
        }

        if (type === 'textNode') {
          return {
            id: n.id,
            type: 'text',
            x,
            y,
            width,
            height,
            text: String(data.text || ''),
          };
        }

        if (type === 'shape' || type === 'shapeNode') {
          return {
            id: n.id,
            type: 'shape',
            x,
            y,
            width,
            height,
            shapeType: data.shapeType,
            fill: data.fill,
            stroke: data.stroke,
            strokeWidth: data.strokeWidth,
            fillOpacity: data.fillOpacity,
          };
        }

        return {
          id: n.id,
          type: 'unknown',
          x,
          y,
          width,
          height,
        };
      });

      const dianaConnections = (edges || []).map((e) => {
        const data = (e.data || {}) as Record<string, unknown>;
        return {
          id: e.id,
          from: String((e as unknown as { source?: unknown }).source || ''),
          to: String((e as unknown as { target?: unknown }).target || ''),
          label: typeof data.label === 'string' ? data.label : '',
        };
      });

      return { shapes: dianaShapes, connections: dianaConnections };
    },
    []
  );

  const fromDianaArchitecture = useCallback(
    (dShapes: unknown[], dConnections: unknown[]) => {
      const rawShapes = Array.isArray(dShapes) ? dShapes : [];
      const rawConnections = Array.isArray(dConnections) ? dConnections : [];

      const nodes: RFNode[] = rawShapes
        .map((s) => s as Record<string, unknown>)
        .filter((s) => typeof s.id === 'string' && s.id.length > 0)
        .map((s) => {
          const type = String(s.type || '');
          const x = Number(s.x || 0);
          const y = Number(s.y || 0);
          const width = Number(s.width || 80);
          const height = Number(s.height || 80);

          if (type === 'cloud-icon' && s.cloudIcon && typeof s.cloudIcon === 'object') {
            const cloudIcon = s.cloudIcon as Record<string, unknown>;
            const name = String(cloudIcon.name || 'cloud_generic');
            const normalizedName = name.toLowerCase().replace(/-/g, '_');
            const category = String(cloudIcon.category || 'General');
            
            // Check if this is an AI service - prioritize AI icons
            const aiIcon = AI_ICON_MAP[normalizedName] || AI_ICON_MAP[name.toLowerCase()];
            const providerRaw = String(cloudIcon.provider || 'gcp');
            const provider = aiIcon ? 'ai' : providerRaw.toLowerCase();
            
            const iconPath =
              typeof cloudIcon.path === 'string' && cloudIcon.path.length > 0 && !cloudIcon.path.includes('undefined')
                ? cloudIcon.path
                : aiIcon
                  ? `/icons/ai/${aiIcon}.svg`
                  : getIconPathForService(name, providerRaw);
            
            const label =
              typeof cloudIcon.name === 'string' && cloudIcon.name.length > 0
                ? cloudIcon.name.replace(/_/g, ' ')
                : String(s.text || 'Service');

            return {
              id: String(s.id),
              type: provider === 'ai' ? 'aiAgent' : 'designerService',
              position: { x, y },
              data: {
                label,
                serviceKey: name,
                category,
                provider,
                iconPath,
                width,
                height,
                // Preserve change type for preview visual feedback
                _changeType: s._changeType || undefined,
              },
              width,
              height,
            } as unknown as RFNode;
          }

          if (type === 'text' || type === 'textNode') {
            return {
              id: String(s.id),
              type: 'textNode',
              position: { x, y },
              data: {
                label: 'Text',
                text: String(s.text || ''),
                autoEdit: false,
              },
            } as unknown as RFNode;
          }

          if (type === 'shape' || type === 'shapeNode') {
            return {
              id: String(s.id),
              type: 'shape',
              position: { x, y },
              data: {
                label: '',
                shapeType: s.shapeType || s.shapeId,
                width,
                height,
                fill: s.fill || '#ffffff',
                stroke: s.stroke || '#3B82F6',
                strokeWidth: s.strokeWidth || 2,
                fillOpacity: s.fillOpacity ?? 1,
              },
              width,
              height,
            } as unknown as RFNode;
          }

          return {
            id: String(s.id),
            type: 'designerService',
            position: { x, y },
            data: {
              label: 'Service',
              serviceKey: 'cloud_generic',
              category: 'General',
              provider: 'gcp',
              iconPath: '/logo-cloud/gcp_svg/cloud_generic.svg',
              width,
              height,
              // Preserve change type for preview visual feedback
              _changeType: s._changeType || undefined,
            },
            width,
            height,
          } as unknown as RFNode;
        });

      const edges: RFEdge[] = rawConnections
        .map((c) => c as Record<string, unknown>)
        .map((c) => {
          const from = String(c.from || c.source || '');
          const to = String(c.to || c.target || '');
          const id = typeof c.id === 'string' && c.id.length > 0 ? c.id : `e-${from}-${to}-${Date.now()}`;
          return {
            id,
            source: from,
            target: to,
            type: 'custom',
            data: { label: typeof c.label === 'string' ? c.label : '' },
          } as unknown as RFEdge;
        })
        .filter((e) => Boolean((e as unknown as { source?: string }).source) && Boolean((e as unknown as { target?: string }).target));

      return { nodes, edges };
    },
    []
  );

  const dianaCurrentArchitecture = useMemo(() => {
    return toDianaArchitecture(reactFlowDataRef.current.nodes, reactFlowDataRef.current.edges);
  }, [shapes, connections, toDianaArchitecture]);

  const loadArchitectureSnapshot = useCallback((name: string, archId: number, nodes: RFNode[], edges: RFEdge[]) => {
    console.log('📥 loadArchitectureSnapshot:', name, 'nodes:', nodes?.length, 'edges:', edges?.length);
    if (edges?.length > 0) {
      console.log('  First edge:', JSON.stringify(edges[0], null, 2));
    }
    setCurrentArchitectureId(archId);
    setCurrentArchitectureName(name);
    const safeNodes = Array.isArray(nodes) ? nodes : [];
    const safeEdges = Array.isArray(edges) ? edges : [];
    setShapes(safeNodes);
    setConnections(safeEdges);
    reactFlowDataRef.current = { nodes: safeNodes, edges: safeEdges };
    lastForwardedNodesPositionsKeyRef.current = '';
  }, []);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!archId) {
      setLoading((prev) => (prev ? false : prev));
      return;
    }

    if (!token || !user?.email) {
      setLoading((prev) => (prev ? false : prev));
      return;
    }

    if (lastLoadedArchIdRef.current === archId) {
      setLoading((prev) => (prev ? false : prev));
      return;
    }

    lastLoadedArchIdRef.current = archId;

    (async () => {
      try {
        setLoading(true);
        const res = await fetch(
          `/api/designer/architectures/${archId}?user_email=${encodeURIComponent(user.email)}&platform=public_diana`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as ApiErrorResponse;
          throw new Error(err?.error || 'Failed to load architecture');
        }

        const data = (await res.json()) as { id?: number; name?: string; shapes?: unknown; connections?: unknown };
        console.log('🔄 API returned architecture:', {
          id: data.id,
          name: data.name,
          shapesCount: Array.isArray(data.shapes) ? data.shapes.length : 0,
          connectionsCount: Array.isArray(data.connections) ? data.connections.length : 0,
          rawConnections: data.connections,
        });
        const normalized = normalizeStoredArchitecture(data.shapes, data.connections);
        console.log('🔄 After normalization:', {
          nodesCount: normalized.nodes.length,
          edgesCount: normalized.edges.length,
          edges: normalized.edges,
        });
        const smartLayouted = applySmartAutoLayoutOnFirstLoadIfNeeded(
          Number(data.id || archId),
          normalized.nodes,
          normalized.edges
        );
        const layouted = applyAutoLayoutIfRequested(
          Number(data.id || archId),
          smartLayouted.nodes,
          smartLayouted.edges
        );
        console.log('🔄 After layout:', {
          nodesCount: layouted.nodes.length,
          edgesCount: layouted.edges.length,
          nodeIds: layouted.nodes.map(n => n.id),
          edgeSources: layouted.edges.map(e => `${(e as any).source}->${(e as any).target}`),
        });
        loadArchitectureSnapshot(
          String(data.name || 'Untitled Architecture'),
          Number(data.id || archId),
          layouted.nodes,
          layouted.edges
        );
      } catch (err) {
        console.error('Failed to load architecture from DB:', err);
      } finally {
        setLoading(false);
      }
    })();
  }, [
    archId,
    token,
    user?.email,
    normalizeStoredArchitecture,
    loadArchitectureSnapshot,
    applyAutoLayoutIfRequested,
    applySmartAutoLayoutOnFirstLoadIfNeeded,
  ]);

  // Close export menu on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as globalThis.Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch saved architectures
  const fetchArchitectures = useCallback(async () => {
    if (!user?.email || !token) return;
    try {
      const res = await fetch(`/api/designer/architectures?user_email=${encodeURIComponent(user.email)}&platform=public_diana`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSavedArchitectures(data);
      }
    } catch (err) {
      console.error("Failed to fetch architectures:", err);
    }
  }, [user?.email, token]);

  const fetchVersions = useCallback(async (archId: number) => {
    if (!user?.email || !token) return [] as ArchitectureVersion[];
    const res = await fetch(
      `/api/designer/architectures/${archId}/versions?user_email=${encodeURIComponent(user.email)}&platform=public_diana`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return [] as ArchitectureVersion[];
    const data = (await res.json()) as ArchitectureVersion[];
    setLoadedVersions((prev) => ({ ...prev, [archId]: data }));
    return data;
  }, [user?.email, token]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchArchitectures();
    }
  }, [isAuthenticated, fetchArchitectures]);

  const handleExport = async (format: "json" | "png" | "jpg" | "svg" | "pdf") => {
    if (format === "json") {
      const dataStr = JSON.stringify(
        {
          services: reactFlowDataRef.current.nodes,
          connections: reactFlowDataRef.current.edges,
        },
        null,
        2
      );
      const dataBlob = new Blob([dataStr], { type: "application/json" });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `architecture-${Date.now()}.json`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }

    openExportSelection(format);
  };

  const openExportSelection = useCallback((format: "png" | "jpg" | "svg" | "pdf") => {
    setShowExportMenu(false);
    setExportSelectionFormat(format);
    setShowExportSelection(true);
    setExportSelectionRect(null);
    setExportSelectionStart(null);
    setIsExportSelecting(false);
  }, []);

  const closeExportSelection = useCallback(() => {
    setShowExportSelection(false);
    setExportSelectionRect(null);
    setExportSelectionStart(null);
    setIsExportSelecting(false);
  }, []);

  const onExportSelectionMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    setIsExportSelecting(true);
    setExportSelectionStart({ x: e.clientX, y: e.clientY });
    setExportSelectionRect({ left: e.clientX, top: e.clientY, width: 0, height: 0 });
  }, []);

  const onExportSelectionMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!isExportSelecting || !exportSelectionStart) return;
    const left = Math.min(exportSelectionStart.x, e.clientX);
    const top = Math.min(exportSelectionStart.y, e.clientY);
    const width = Math.abs(e.clientX - exportSelectionStart.x);
    const height = Math.abs(e.clientY - exportSelectionStart.y);
    setExportSelectionRect({ left, top, width, height });
  }, [isExportSelecting, exportSelectionStart]);

  const onExportSelectionMouseUp = useCallback(() => {
    setIsExportSelecting(false);
    setExportSelectionStart(null);
  }, []);

  useEffect(() => {
    if (!showExportSelection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeExportSelection();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showExportSelection, closeExportSelection]);

  const exportAsImageWithSelection = useCallback(
    async (
      format: "png" | "jpg" | "svg" | "pdf",
      selection: { left: number; top: number; width: number; height: number } | null
    ) => {
      try {
        const exportNode = document.querySelector('.react-flow') as HTMLElement;
        if (!exportNode) {
          alert("Canva not found. Please try again.");
          return;
        }

        const exportRect = exportNode.getBoundingClientRect();

        let crop: { x: number; y: number; width: number; height: number } | null = null;
        if (selection && selection.width > 10 && selection.height > 10) {
          const selLeft = Math.max(selection.left, exportRect.left);
          const selTop = Math.max(selection.top, exportRect.top);
          const selRight = Math.min(selection.left + selection.width, exportRect.right);
          const selBottom = Math.min(selection.top + selection.height, exportRect.bottom);
          const w = selRight - selLeft;
          const h = selBottom - selTop;
          if (w > 10 && h > 10) {
            crop = {
              x: selLeft - exportRect.left,
              y: selTop - exportRect.top,
              width: w,
              height: h,
            };
          }
        }

        const TARGET_LONG_SIDE_PX = 7680;
        const MAX_TOTAL_PIXELS = 40_000_000;
        const baseW = crop ? crop.width : exportRect.width;
        const baseH = crop ? crop.height : exportRect.height;
        const baseLong = Math.max(1, Math.max(baseW, baseH));
        let pixelRatio = TARGET_LONG_SIDE_PX / baseLong;
        if (!Number.isFinite(pixelRatio) || pixelRatio < 1) pixelRatio = 1;
        if (baseW > 0 && baseH > 0) {
          const projectedPixels = baseW * baseH * pixelRatio * pixelRatio;
          if (projectedPixels > MAX_TOTAL_PIXELS) {
            pixelRatio = Math.sqrt(MAX_TOTAL_PIXELS / (baseW * baseH));
          }
        }
        pixelRatio = Math.max(1, Math.min(pixelRatio, 16));

        const htmlToImage = await import('html-to-image');

        const TRANSPARENT_PIXEL =
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

        const imageDataUrlMap = new Map<string, string>();
        const images = exportNode.querySelectorAll('img');
        await Promise.all(
          Array.from(images).map((img) => {
            return new Promise<void>((resolve) => {
              if (!img.src || img.src.startsWith('data:')) {
                resolve();
                return;
              }
              const originalSrc = img.src;
              if (imageDataUrlMap.has(originalSrc)) {
                resolve();
                return;
              }
              const canvas = document.createElement('canvas');
              const ctx = canvas.getContext('2d');
              const tempImg = new Image();
              tempImg.crossOrigin = 'anonymous';
              tempImg.onload = () => {
                try {
                  canvas.width = tempImg.naturalWidth || 64;
                  canvas.height = tempImg.naturalHeight || 64;
                  ctx?.drawImage(tempImg, 0, 0);
                  imageDataUrlMap.set(originalSrc, canvas.toDataURL('image/png'));
                } catch {
                  imageDataUrlMap.set(originalSrc, TRANSPARENT_PIXEL);
                }
                resolve();
              };
              tempImg.onerror = () => {
                imageDataUrlMap.set(originalSrc, TRANSPARENT_PIXEL);
                resolve();
              };
              tempImg.src = originalSrc;
            });
          })
        );

        const htmlToImageOptions = {
          cacheBust: false,
          useCORS: false,
          skipFonts: true,
          imagePlaceholder: TRANSPARENT_PIXEL,
          filter: (node: HTMLElement) => {
            if (node.tagName === 'NOSCRIPT') return false;
            if (node.tagName === 'SCRIPT') return false;
            if (node.tagName === 'IFRAME') return false;
            return true;
          },
          onclone: (_doc: Document, clonedNode: HTMLElement) => {
            const clonedImages = clonedNode.querySelectorAll('img');
            clonedImages.forEach((img) => {
              const dataUrl = imageDataUrlMap.get(img.src);
              if (dataUrl) {
                img.src = dataUrl;
              } else if (img.src && !img.src.startsWith('data:')) {
                img.src = TRANSPARENT_PIXEL;
              }
            });
          },
        };

        const downloadBlob = (blob: Blob, filename: string) => {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          link.style.display = 'none';
          document.body.appendChild(link);
          link.dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
          );
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
        };

        const downloadDataUrl = async (dataUrl: string, filename: string) => {
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          downloadBlob(blob, filename);
        };

        const cropRaster = async (
          dataUrl: string,
          mime: "image/png" | "image/jpeg",
          cropArea: typeof crop
        ) => {
          if (!cropArea) return dataUrl;
          const img = document.createElement('img');
          img.src = dataUrl;
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('Failed to load image for cropping'));
          });

          const scaleX = img.width / exportRect.width;
          const scaleY = img.height / exportRect.height;

          const canvas = document.createElement('canvas');
          canvas.width = Math.round(cropArea.width * scaleX);
          canvas.height = Math.round(cropArea.height * scaleY);

          const ctx = canvas.getContext('2d');
          if (!ctx) return dataUrl;

          ctx.drawImage(
            img,
            cropArea.x * scaleX,
            cropArea.y * scaleY,
            cropArea.width * scaleX,
            cropArea.height * scaleY,
            0,
            0,
            canvas.width,
            canvas.height
          );

          return canvas.toDataURL(mime, mime === 'image/jpeg' ? 0.95 : 1);
        };

        const cropSvg = (svgDataUrl: string, cropArea: typeof crop) => {
          if (!cropArea) return svgDataUrl;
          const commaIdx = svgDataUrl.indexOf(',');
          const raw = commaIdx >= 0 ? svgDataUrl.slice(commaIdx + 1) : svgDataUrl;
          const svgText = decodeURIComponent(raw);
          const parser = new DOMParser();
          const doc = parser.parseFromString(svgText, 'image/svg+xml');
          const svg = doc.documentElement;

          const widthAttr = svg.getAttribute('width');
          const heightAttr = svg.getAttribute('height');
          const svgWidth = widthAttr ? Number.parseFloat(widthAttr) : exportRect.width;
          const svgHeight = heightAttr ? Number.parseFloat(heightAttr) : exportRect.height;
          const scaleX = svgWidth / exportRect.width;
          const scaleY = svgHeight / exportRect.height;

          const vbX = cropArea.x * scaleX;
          const vbY = cropArea.y * scaleY;
          const vbW = cropArea.width * scaleX;
          const vbH = cropArea.height * scaleY;

          svg.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);
          svg.setAttribute('width', String(vbW));
          svg.setAttribute('height', String(vbH));

          const serializer = new XMLSerializer();
          const out = serializer.serializeToString(svg);
          return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(out)}`;
        };

        if (format === 'svg') {
          const svgUrl = await htmlToImage.toSvg(exportNode, {
            backgroundColor: '#F3F4F6',
            ...htmlToImageOptions,
          });
          const outSvgUrl = cropSvg(svgUrl, crop);
          await downloadDataUrl(outSvgUrl, `architecture-${Date.now()}.svg`);
          return;
        }

        if (format === 'pdf') {
          const canvas = await htmlToImage.toCanvas(exportNode, {
            backgroundColor: '#ffffff',
            pixelRatio,
            ...htmlToImageOptions,
          });
          const pngUrl = canvas.toDataURL('image/png', 1);
          const croppedPngUrl = await cropRaster(pngUrl, 'image/png', crop);
          try {
            const { jsPDF } = await import('jspdf');
            const img = document.createElement('img');
            img.src = croppedPngUrl;
            await new Promise<void>((resolve) => {
              img.onload = () => resolve();
            });
            const pdf = new jsPDF({
              orientation: img.width > img.height ? 'landscape' : 'portrait',
              unit: 'px',
              format: [img.width, img.height],
            });
            pdf.addImage(croppedPngUrl, 'PNG', 0, 0, img.width, img.height);
            pdf.save(`architecture-${Date.now()}.pdf`);
          } catch {
            await downloadDataUrl(croppedPngUrl, `architecture-${Date.now()}.png`);
          }
          return;
        }

        if (format === 'jpg') {
          const canvas = await htmlToImage.toCanvas(exportNode, {
            backgroundColor: '#ffffff',
            pixelRatio,
            ...htmlToImageOptions,
          });
          const jpgUrl = canvas.toDataURL('image/jpeg', 0.95);
          const out = await cropRaster(jpgUrl, 'image/jpeg', crop);
          await downloadDataUrl(out, `architecture-${Date.now()}.jpg`);
          return;
        }

        const canvas = await htmlToImage.toCanvas(exportNode, {
          backgroundColor: '#F3F4F6',
          pixelRatio,
          ...htmlToImageOptions,
        });
        const pngUrl = canvas.toDataURL('image/png', 1);
        const out = await cropRaster(pngUrl, 'image/png', crop);
        await downloadDataUrl(out, `architecture-${Date.now()}.png`);
      } catch (error) {
        console.error('Export failed:', error);
        let msg = 'Unknown error';
        if (error instanceof Error) msg = error.message;
        else if (error instanceof Event) msg = 'Failed to load images. Try again or use a smaller selection.';
        else msg = String(error);
        alert(`Export failed. ${msg}`);
      }
    },
    []
  );

  const handleSave = async () => {
    if (!user?.email || !token) {
      alert("Please sign in to save architectures");
      return;
    }
    
    setIsSaving(true);
    try {
      const name = (saveNameInput || currentArchitectureName).trim() || 'Untitled Architecture';

      if (!currentArchitectureId) {
        const res = await fetch(
          `/api/designer/architectures?user_email=${encodeURIComponent(user.email)}&platform=public_diana`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              name,
              shapes: reactFlowDataRef.current.nodes,
              connections: reactFlowDataRef.current.edges,
            }),
          }
        );

        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as ApiErrorResponse;
          throw new Error(err?.error || 'Failed to create architecture');
        }

        const created = await res.json();
        setCurrentArchitectureId(created.id);
        setCurrentArchitectureName(created.name || name);

        try {
          await fetchVersions(Number(created.id));
        } catch {
        }
      } else {
        const res = await fetch(
          `/api/designer/architectures/${currentArchitectureId}?user_email=${encodeURIComponent(user.email)}&platform=public_diana`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              name,
              shapes: reactFlowDataRef.current.nodes,
              connections: reactFlowDataRef.current.edges,
              create_version: true,
            }),
          }
        );

        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as ApiErrorResponse;
          throw new Error(err?.error || 'Failed to update architecture');
        }

        const updated = await res.json();
        setCurrentArchitectureName(updated.name || name);

        try {
          await fetchVersions(Number(currentArchitectureId));
        } catch {
        }
      }

      setShowSaveModal(false);
      setSaveNameInput('');
      fetchArchitectures();
    } catch (err) {
      console.error("Save failed:", err);
      const msg = err instanceof Error ? err.message : 'Failed to save architecture';
      alert(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadArchitecture = async (arch: SavedArchitecture) => {
    if (!user?.email || !token) return;
    
    try {
      const res = await fetch(`/api/designer/architectures/${arch.id}?user_email=${encodeURIComponent(user.email)}&platform=public_diana`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (res.ok) {
        const data = await res.json();
        const normalized = normalizeStoredArchitecture(data.shapes, data.connections);
        const smartLayouted = applySmartAutoLayoutOnFirstLoadIfNeeded(
          Number(data.id || arch.id),
          normalized.nodes,
          normalized.edges
        );
        loadArchitectureSnapshot(
          String(data.name || arch.name || 'Untitled Architecture'),
          Number(data.id || arch.id),
          smartLayouted.nodes,
          smartLayouted.edges
        );
        setShowArchitecturesModal(false);
      }
    } catch (err) {
      console.error("Failed to load architecture:", err);
    }
  };

  const handleClearCanvas = () => {
    setCurrentArchitectureName("Untitled Architecture");
    setCurrentArchitectureId(null);
    setShapes([]);
    setConnections([]);
    reactFlowDataRef.current = { nodes: [], edges: [] };
    lastForwardedNodesPositionsKeyRef.current = '';
    setShowClearModal(false);
  };

  const handleNewArchitecture = () => {
    setCurrentArchitectureId(null);
    setCurrentArchitectureName('Untitled Architecture');
    setShapes([]);
    setConnections([]);
    reactFlowDataRef.current = { nodes: [], edges: [] };
    lastForwardedNodesPositionsKeyRef.current = '';
  };

  const handleCanvasNodesChange = useCallback((nodes: RFNode[]) => {
    const archId = currentArchitectureId;
    if (archId) {
      const positionsKey = (nodes || [])
        .map((n) => {
          const x = Number((n as unknown as { position?: { x?: unknown } })?.position?.x ?? 0);
          const y = Number((n as unknown as { position?: { y?: unknown } })?.position?.y ?? 0);
          return `${n.id}:${Math.round(x)}:${Math.round(y)}`;
        })
        .sort((a, b) => a.localeCompare(b))
        .join('|');

      if (lastForwardedNodesPositionsKeyRef.current && positionsKey !== lastForwardedNodesPositionsKeyRef.current) {
        markManualLayoutOverride(archId);
      }
      lastForwardedNodesPositionsKeyRef.current = positionsKey;
    }

    setShapes(nodes);
    setPreviewNodes(null);
    setPreviewEdges(null);
    reactFlowDataRef.current.nodes = nodes;
  }, [currentArchitectureId, markManualLayoutOverride]);

  const handleCanvasEdgesChange = useCallback((edges: RFEdge[]) => {
    setConnections(edges);
    setPreviewNodes(null);
    setPreviewEdges(null);
    reactFlowDataRef.current.edges = edges;
  }, []);

  const handleCanvasSave = useCallback((nodes: RFNode[], edges: RFEdge[]) => {
    reactFlowDataRef.current = { nodes, edges };
  }, []);

  // Service config panel handlers (opens the slim ServiceConfigPanel instead of
  // the legacy in-node ServiceConfigurationPopup).
  const handleOpenServiceConfig = useCallback((info: {
    serviceId: string;
    serviceKey: string;
    serviceName: string;
    provider?: 'gcp' | 'aws' | 'azure' | 'external';
    iconPath?: string;
    config?: Record<string, any>;
  }) => {
    setServiceConfigPanel({
      isOpen: true,
      serviceId: info.serviceId,
      serviceKey: info.serviceKey,
      serviceName: info.serviceName,
      provider: info.provider,
      iconPath: info.iconPath,
      config: info.config,
    });
  }, []);

  const handleCloseServiceConfig = useCallback(() => {
    setServiceConfigPanel(prev => ({ ...prev, isOpen: false }));
  }, []);

  const handleSaveServiceConfig = useCallback((
    serviceId: string,
    config: Record<string, any>,
    cost?: { totalCost: string; shareableLink: string }
  ) => {
    const applyToNode = (node: RFNode): RFNode => {
      if (node.id !== serviceId) return node;
      return {
        ...node,
        data: {
          ...((node as any).data || {}),
          configuration: config,
          cost: cost ? Number.parseFloat(cost.totalCost.replace(/[^0-9.-]/g, '')) : undefined,
          costStatus: cost ? 'calculated' : 'not_calculated',
          costLastCalculated: cost ? new Date().toISOString() : undefined,
          shareableLink: cost?.shareableLink,
        },
      } as RFNode;
    };
    setShapes(prev => prev.map(applyToNode));
    reactFlowDataRef.current = {
      ...reactFlowDataRef.current,
      nodes: reactFlowDataRef.current.nodes.map(applyToNode),
    };
    handleCloseServiceConfig();
  }, [handleCloseServiceConfig]);

  const handleCanvasNodeSelect = useCallback((nodeId: string | null) => {
    if (nodeId) {
      setSelectedShapes([nodeId]);
    } else {
      setSelectedShapes([]);
    }
  }, []);

  const handleToolChange = useCallback((tool: string | null | undefined) => {
    setSelectedTool(tool ?? 'select');
  }, []);

  const handleDianaArchitectureUpdate = useCallback(
    (newShapes: any[], newConnections: any[]) => {
      const converted = fromDianaArchitecture(newShapes, newConnections);
      setShapes(converted.nodes);
      setConnections(converted.edges);
      setPreviewNodes(null);
      setPreviewEdges(null);
      reactFlowDataRef.current = { nodes: converted.nodes, edges: converted.edges };
    },
    [fromDianaArchitecture]
  );

  const handleDianaPreviewUpdate = useCallback(
    (pShapes: any[] | null, pConnections: any[] | null) => {
      if (!pShapes || !pConnections) {
        setPreviewNodes(null);
        setPreviewEdges(null);
        return;
      }
      const converted = fromDianaArchitecture(pShapes, pConnections);
      setPreviewNodes(converted.nodes);
      setPreviewEdges(converted.edges);
    },
    [fromDianaArchitecture]
  );

  const handlePreviewConfirm = useCallback(() => {
    dianaChatRef.current?.approveDraft();
  }, []);

  const handlePreviewReject = useCallback(() => {
    dianaChatRef.current?.rejectDraft();
  }, []);

  const handlePreviewModify = useCallback(() => {
    setIsDianaPanelOpen(true);
  }, []);

  const providerServices = CLOUD_ICONS[selectedProvider as keyof typeof CLOUD_ICONS] ?? [];

  // Align selected nodes (ReactFlow) - used by Format->Arrange
  const alignSelectedShapes = useCallback(
    (alignment: "left" | "center" | "right" | "top" | "middle" | "bottom") => {
      if (selectedShapes.length < 2) return;
      const selectedNodes = shapes
        .filter((n) => {
          const maybe = n as unknown as { position?: unknown };
          return n && n.id && selectedShapes.includes(n.id) && Boolean(maybe.position);
        });

      if (selectedNodes.length < 2) return;

      const getNodeSize = (n: RFNode) => {
        const maybe = n as unknown as {
          width?: unknown;
          height?: unknown;
          data?: { width?: unknown; height?: unknown };
          style?: { width?: unknown; height?: unknown };
        };
        const w = maybe.width ?? maybe.data?.width ?? maybe.style?.width ?? 0;
        const h = maybe.height ?? maybe.data?.height ?? maybe.style?.height ?? 0;
        return { w: typeof w === 'number' ? w : 0, h: typeof h === 'number' ? h : 0 };
      };

      const boxes = selectedNodes.map((n) => {
        const { w, h } = getNodeSize(n);
        const x = n.position.x ?? 0;
        const y = n.position.y ?? 0;
        return { id: n.id, x, y, w, h, right: x + w, bottom: y + h };
      });

      const minX = Math.min(...boxes.map((b) => b.x));
      const maxRight = Math.max(...boxes.map((b) => b.right));
      const minY = Math.min(...boxes.map((b) => b.y));
      const maxBottom = Math.max(...boxes.map((b) => b.bottom));
      const centerX = (minX + maxRight) / 2;
      const centerY = (minY + maxBottom) / 2;

      setShapes((prev) =>
        prev.map((n) => {
          const maybe = n as unknown as { position?: { x?: number; y?: number } };
          if (!n?.id || !selectedShapes.includes(n.id) || !maybe.position) return n;
          const { w, h } = getNodeSize(n);
          let newX = maybe.position.x ?? 0;
          let newY = maybe.position.y ?? 0;

          if (alignment === 'left') newX = minX;
          if (alignment === 'center') newX = centerX - w / 2;
          if (alignment === 'right') newX = maxRight - w;
          if (alignment === 'top') newY = minY;
          if (alignment === 'middle') newY = centerY - h / 2;
          if (alignment === 'bottom') newY = maxBottom - h;

          return { ...(n as unknown as Record<string, unknown>), position: { ...maybe.position, x: newX, y: newY } } as unknown as RFNode;
        })
      );
    },
    [selectedShapes]
  );

  const handleBeautifyLayout = useCallback(() => {
    const rawNodes = reactFlowDataRef.current.nodes;
    const rawEdges = reactFlowDataRef.current.edges;
    const safeNodes = Array.isArray(rawNodes) ? rawNodes : [];
    const safeEdges = Array.isArray(rawEdges) ? rawEdges : [];
    if (safeNodes.length < 2) return;

    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({
      rankdir: 'LR',
      nodesep: 120,
      ranksep: 200,
      marginx: 60,
      marginy: 60,
    });

    safeNodes.forEach((n) => {
      const data = (n.data || {}) as Record<string, unknown>;
      const nodeWithSize = n as unknown as { width?: unknown; height?: unknown };
      const w = Number(nodeWithSize.width ?? data.width ?? 80);
      const h = Number(nodeWithSize.height ?? data.height ?? 80);
      g.setNode(n.id, { width: w, height: h });
    });

    safeEdges.forEach((e) => {
      if (e.source && e.target) {
        g.setEdge(e.source, e.target);
      }
    });

    dagre.layout(g);

    const layoutedNodes = safeNodes.map((n) => {
      const pos = g.node(n.id) as { x?: number; y?: number } | undefined;
      const data = (n.data || {}) as Record<string, unknown>;
      const nodeWithSize = n as unknown as { width?: unknown; height?: unknown };
      const w = Number(nodeWithSize.width ?? data.width ?? 80);
      const h = Number(nodeWithSize.height ?? data.height ?? 80);
      if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') return n;
      return {
        ...n,
        position: {
          x: pos.x - w / 2,
          y: pos.y - h / 2,
        },
      } as RFNode;
    });

    if (currentArchitectureId) {
      markManualLayoutOverride(currentArchitectureId);
    }
    lastForwardedNodesPositionsKeyRef.current = '';

    setShapes(layoutedNodes);
    setPreviewNodes(null);
    setPreviewEdges(null);
    reactFlowDataRef.current = { nodes: layoutedNodes, edges: safeEdges };
  }, [currentArchitectureId, markManualLayoutOverride]);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#fafafa]">
        <Loader2 className="w-8 h-8 text-slate-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#fafafa] overflow-hidden">
      {/* Main Content */}
      <div className="flex-1 relative overflow-hidden">
        {showExportSelection &&
          typeof document !== 'undefined' &&
          createPortal(
            <>
              {/* Selection overlay - captures mouse events for drawing selection */}
              <div
                className="fixed inset-0 z-[10000] cursor-crosshair"
                style={{ backgroundColor: 'rgba(0,0,0,0.1)' }}
                onMouseDown={onExportSelectionMouseDown}
                onMouseMove={onExportSelectionMouseMove}
                onMouseUp={onExportSelectionMouseUp}
                onMouseLeave={onExportSelectionMouseUp}
              />
              
              {/* Selection rectangle visualization */}
              {exportSelectionRect && exportSelectionRect.width > 0 && exportSelectionRect.height > 0 && (
                <div
                  className="fixed pointer-events-none z-[10001]"
                  style={{
                    left: exportSelectionRect.left,
                    top: exportSelectionRect.top,
                    width: exportSelectionRect.width,
                    height: exportSelectionRect.height,
                    border: '3px solid #3B82F6',
                    borderRadius: '4px',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    boxShadow:
                      '0 0 0 2px rgba(59, 130, 246, 0.3), inset 0 0 0 1px rgba(59, 130, 246, 0.2)',
                  }}
                />
              )}

              {/* Button bar - separate from overlay to receive clicks properly */}
              <div className="fixed bottom-4 left-1/2 z-[10002] -translate-x-1/2 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xl">
                <div className="text-sm text-gray-600">
                  <span className="font-semibold text-gray-900">
                    Export as {exportSelectionFormat.toUpperCase()}
                  </span>
                  {exportSelectionRect && exportSelectionRect.width > 10 ? (
                    <span className="ml-2 text-orange-600 font-medium">
                      ({Math.round(exportSelectionRect.width)} × {Math.round(exportSelectionRect.height)}px selected)
                    </span>
                  ) : (
                    <span className="ml-2 text-gray-400">(No selection)</span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-center gap-3">
                  <button
                    onClick={async () => {
                      if (isExportingSelection) return;
                      setIsExportingSelection(true);
                      try {
                        await exportAsImageWithSelection(exportSelectionFormat, null);
                        closeExportSelection();
                      } finally {
                        setIsExportingSelection(false);
                      }
                    }}
                    disabled={isExportingSelection}
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                      isExportingSelection
                        ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {isExportingSelection ? 'Exporting…' : 'Export Full'}
                  </button>

                  <button
                    onClick={async () => {
                      if (isExportingSelection) return;
                      setIsExportingSelection(true);
                      try {
                        await exportAsImageWithSelection(exportSelectionFormat, exportSelectionRect);
                        closeExportSelection();
                      } finally {
                        setIsExportingSelection(false);
                      }
                    }}
                    disabled={
                      isExportingSelection ||
                      !exportSelectionRect ||
                      exportSelectionRect.width < 10 ||
                      exportSelectionRect.height < 10
                    }
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                      !isExportingSelection &&
                      exportSelectionRect &&
                      exportSelectionRect.width >= 10 &&
                      exportSelectionRect.height >= 10
                        ? 'bg-orange-600 text-white hover:bg-orange-700'
                        : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                    }`}
                  >
                    {isExportingSelection ? 'Exporting…' : 'Export Selection'}
                  </button>

                  <button
                    onClick={closeExportSelection}
                    disabled={isExportingSelection}
                    className={`px-4 py-2 rounded-xl transition-colors text-sm font-medium ${
                      isExportingSelection
                        ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                        : 'bg-red-50 text-red-600 hover:bg-red-100'
                    }`}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </>,
            document.body
          )}

        {/* Tab Buttons - Top Left */}
        {mounted && (
          <div className="fixed top-4 left-4 z-50 flex gap-2">
            <button
              onClick={() => {
                setActivePanel(activePanel === "shapes" ? null : "shapes");
                if (activePanel !== "shapes") {
                  setIsDianaPanelOpen(false);
                }
              }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition-all duration-200 ${
                activePanel === "shapes"
                  ? "bg-gradient-to-r from-slate-600 to-slate-500 text-white"
                  : "border border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <rect x="3" y="3" width="7" height="7" strokeWidth="2" />
                <circle cx="17.5" cy="6.5" r="3.5" strokeWidth="2" />
                <path d="M14 14l6 6M14 20l6-6" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Shapes
            </button>
            <button
              onClick={() => {
                setActivePanel(activePanel === "cloud" ? null : "cloud");
                if (activePanel !== "cloud") {
                  setIsDianaPanelOpen(false);
                }
              }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition-all duration-200 ${
                activePanel === "cloud"
                  ? "bg-gradient-to-r from-slate-600 to-slate-500 text-white"
                  : "border border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.4 4.4 0 003 15z" />
              </svg>
              Cloud
            </button>
            <button
              onClick={() => {
                setIsDianaPanelOpen(!isDianaPanelOpen);
                if (!isDianaPanelOpen) {
                  setActivePanel(null);
                }
              }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition-all duration-200 ${
                isDianaPanelOpen
                  ? "bg-gradient-to-r from-slate-600 to-slate-500 text-white"
                  : "border border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Image src="/Diana.png" alt="Diana" width={20} height={20} className="w-5 h-5 rounded-full object-cover" />
              Diana
            </button>
          </div>
        )}

        {/* Export and Action Buttons - Top Center (platform-like) */}
        {mounted && (
          <div className="fixed top-4 left-1/2 z-40 -translate-x-1/2 transform">
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-xl backdrop-blur-md">
              {/* Export Button with Dropdown */}
              <div className="relative" ref={exportMenuRef}>
                <button
                  onClick={() => setShowExportMenu(!showExportMenu)}
                  className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2 text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-400 hover:bg-slate-50 hover:shadow-md"
                  title="Export architecture"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                    />
                  </svg>
                  Export
                </button>

                {showExportMenu && (
                  <div className="absolute top-full right-0 z-50 mt-2 min-w-[200px] rounded-lg border border-gray-200 bg-white py-2 shadow-xl">
                    <div className="px-3 py-1 text-xs font-semibold text-gray-500 uppercase">Export as Image</div>
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        void handleExport('png');
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-orange-50"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      PNG
                    </button>
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        void handleExport('jpg');
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-orange-50"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      JPG
                    </button>
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        void handleExport('svg');
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-orange-50"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                      </svg>
                      SVG
                    </button>
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        void handleExport('pdf');
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-orange-50"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                      </svg>
                      PDF
                    </button>
                  </div>
                )}
              </div>

              {/* Undo / Redo (version history) */}
              <div className="flex items-center gap-1" data-history-version={historyVersion}>
                <button
                  onClick={handleUndo}
                  disabled={!canUndo}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-400 hover:bg-slate-50 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40"
                  title="Back to previous version"
                >
                  <Undo2 className="h-4 w-4" />
                  Back
                </button>
                <button
                  onClick={handleRedo}
                  disabled={!canRedo}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-400 hover:bg-slate-50 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40"
                  title="Forward to next version"
                >
                  <Redo2 className="h-4 w-4" />
                  Forward
                </button>
              </div>

              {/* Clear All */}
              <button
                onClick={() => setShowClearModal(true)}
                className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2 text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-400 hover:bg-slate-50 hover:shadow-md"
                title="Clear all components from canva"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                  />
                </svg>
                Clear All
              </button>

              {/* Save */}
              <button
                onClick={() => {
                  if (!currentArchitectureId) {
                    setSaveNameInput(`Architecture ${new Date().toLocaleDateString()}`);
                    setShowSaveModal(true);
                  } else {
                    void handleSave();
                  }
                }}
                disabled={isSaving}
                className="flex items-center gap-2 rounded-lg bg-slate-800 px-5 py-2 text-white shadow-sm transition-all duration-200 hover:bg-slate-900 hover:shadow-md disabled:opacity-50"
                title="Save architecture (creates a new version)"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"
                  />
                </svg>
                {isSaving ? 'Saving…' : 'Save'}
              </button>

              {/* New */}
              <button
                onClick={handleNewArchitecture}
                className="flex items-center gap-2 rounded-lg bg-orange-600 px-5 py-2 text-white shadow-sm transition-all duration-200 hover:bg-orange-700 hover:shadow-md"
                title="Start a new architecture"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                New
              </button>

              {/* My Architectures */}
              <button
                onClick={async () => {
                  await fetchArchitectures();
                  setShowArchitecturesModal(true);
                }}
                className="flex items-center gap-2 rounded-lg bg-slate-700 px-5 py-2 text-white shadow-sm transition-all duration-200 hover:bg-slate-800 hover:shadow-md"
                title="View your saved architectures"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                  />
                </svg>
                My Architectures
              </button>
            </div>
          </div>
        )}

        {/* Shapes Panel */}
        <AnimatePresence>
          {activePanel === "shapes" && (
            <motion.div
              className="fixed top-16 bottom-4 left-4 z-40 flex w-80 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ x: -350, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              {/* Header - Soft Gray Theme */}
              <div className="border-b border-slate-200 bg-gradient-to-r from-slate-600 to-slate-500 p-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">
                    Shape Library
                  </h3>
                  <button
                    onClick={() => setActivePanel(null)}
                    className="rounded-xl p-2 text-white transition-colors hover:bg-white/20"
                  >
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto px-3 py-4">
                {/* Text Tool Section */}
                <div className="mb-4">
                  <div className="mb-2 px-2 text-xs font-semibold tracking-wider text-slate-600 uppercase">
                    Tools
                  </div>
                  <button
                    onClick={() => setSelectedTool("text")}
                    className={`flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 py-6 transition-all ${
                      selectedTool === "text"
                        ? "border-slate-400 bg-slate-50 shadow-lg"
                        : "border-gray-200 bg-white hover:border-slate-300 hover:bg-gray-50"
                    }`}
                    title="Text Tool (T)"
                  >
                    <div className="text-5xl font-bold text-slate-400">T</div>
                    <span className="text-base font-semibold text-gray-700">
                      Text
                    </span>
                    <span className="text-xs text-gray-500">
                      Press T or click to add text
                    </span>
                  </button>
                </div>

                {/* Shape Categories - ReactFlow Compatible */}
                <ReactFlowShapeLibrary defaultExpanded={['basic', 'flowchart']} />

                {/* Format Section */}
                <div className="mt-2 mb-2 border-t border-orange-200/50 pt-2">
                  <button
                    onClick={() => {
                      setExpandedShapeCategories(prev =>
                        prev.includes("format")
                          ? prev.filter(c => c !== "format")
                          : [...prev, "format"]
                      );
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2">
                      <svg
                        className={`h-3 w-3 text-slate-400 transition-transform ${
                          expandedShapeCategories.includes("format")
                            ? "rotate-90"
                            : "rotate-0"
                        }`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={3}
                          d="M9 5l7 7-7 7"
                        />
                      </svg>
                      <svg
                        className="h-4 w-4 text-slate-600"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      Format
                    </span>
                  </button>
                  {expandedShapeCategories.includes("format") && (
                    <div className="space-y-3 p-3">
                      {/* Arrange */}
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold tracking-wider text-slate-700 uppercase">
                          Arrange
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            onClick={() => alignSelectedShapes("left")}
                            className="flex items-center justify-center rounded-md border border-orange-200 p-1.5 transition-colors hover:bg-slate-50"
                            title="Align Left"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M4 22V2" />
                              <path d="M4 6h16" />
                              <path d="M4 12h10" />
                              <path d="M4 18h14" />
                            </svg>
                          </button>
                          <button
                            onClick={() => alignSelectedShapes("center")}
                            className="flex items-center justify-center rounded-md border border-orange-200 p-1.5 transition-colors hover:bg-slate-50"
                            title="Align Center"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M12 2v20" />
                              <path d="M4 6h16" />
                              <path d="M8 12h8" />
                              <path d="M6 18h12" />
                            </svg>
                          </button>
                          <button
                            onClick={() => alignSelectedShapes("right")}
                            className="flex items-center justify-center rounded-md border border-orange-200 p-1.5 transition-colors hover:bg-slate-50"
                            title="Align Right"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M20 22V2" />
                              <path d="M4 6h16" />
                              <path d="M10 12h10" />
                              <path d="M6 18h14" />
                            </svg>
                          </button>
                        </div>
                        <button
                          onClick={handleBeautifyLayout}
                          className="mt-2 w-full rounded-md border border-orange-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                          title="Beautify Layout"
                        >
                          Beautify Layout
                        </button>
                      </div>

                      {/* Style */}
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold tracking-wider text-slate-700 uppercase">
                          Style
                        </label>
                        <div className="space-y-2">
                          <div>
                            <div className="mb-1 text-xs text-slate-600">
                              Opacity
                            </div>
                            <input
                              type="range"
                              min="0"
                              max="1"
                              step="0.1"
                              value={fillOpacity}
                              onChange={e => {
                                const newOpacity = Number.parseFloat(e.target.value);
                                setFillOpacity(newOpacity);
                                if (selectedShapes.length > 0) {
                                  setReactFlowShapeStyle(prev => ({
                                    ...(prev || {}),
                                    fillOpacity: newOpacity,
                                    _ts: Date.now(),
                                  }));
                                }
                              }}
                              className="h-1 w-full cursor-pointer appearance-none rounded-lg bg-orange-200 accent-orange-500"
                            />
                            <div className="text-right text-xs font-medium text-slate-500">
                              {Math.round(fillOpacity * 100)}%
                            </div>
                          </div>
                          <div>
                            <div className="mb-1 text-xs text-slate-600">
                              Border
                            </div>
                            <input
                              type="range"
                              min="1"
                              max="10"
                              value={borderWidth}
                              onChange={e => {
                                const newWidth = Number.parseInt(e.target.value);
                                setBorderWidth(newWidth);
                                if (selectedShapes.length > 0) {
                                  setReactFlowShapeStyle(prev => ({
                                    ...(prev || {}),
                                    strokeWidth: newWidth,
                                    _ts: Date.now(),
                                  }));
                                }
                              }}
                              className="h-1 w-full cursor-pointer appearance-none rounded-lg bg-orange-200 accent-orange-500"
                            />
                            <div className="text-right text-xs font-medium text-slate-500">
                              {borderWidth}px
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* ReactFlow Shape Color Picker Footer */}
              <div className="border-t border-orange-200/50 bg-gradient-to-r from-orange-50/30 to-red-50/30 p-4">
                <div className="mb-2 text-center text-xs font-semibold text-slate-500">
                  {selectedShapes.length > 0 ? 'Shape Selected - Change Colors' : 'Select a shape to change colors'}
                </div>
                {/* Horizontal Color Pickers */}
                <div className="flex items-center justify-center gap-8">
                  {/* Fill Color */}
                  <div className="flex flex-col items-center gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Fill Color
                    </label>
                    <div className="relative">
                      <input
                        type="color"
                        value={selectedColor === "transparent" ? "#ffffff" : selectedColor}
                        onChange={e => {
                          const newColor = e.target.value;
                          setSelectedColor(newColor);
                          if (selectedShapes.length > 0) {
                            setReactFlowShapeStyle(prev => ({
                              ...(prev || {}),
                              fill: newColor,
                              _ts: Date.now(),
                            }));
                          }
                        }}
                        className="absolute inset-0 h-16 w-16 cursor-pointer opacity-0"
                        title="Pick fill color"
                        disabled={selectedShapes.length === 0}
                      />
                      <div
                        className={`pointer-events-none h-16 w-16 rounded-full border-4 border-white shadow-lg transition-all ${
                          selectedShapes.length === 0 ? 'opacity-50' : 'hover:scale-105'
                        }`}
                        style={{
                          backgroundColor: selectedColor === "transparent" ? "#ffffff" : selectedColor,
                        }}
                      />
                    </div>
                  </div>

                  {/* Border Color */}
                  <div className="flex flex-col items-center gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Border Color
                    </label>
                    <div className="relative">
                      <input
                        type="color"
                        value={selectedBorderColor}
                        onChange={e => {
                          const newColor = e.target.value;
                          setSelectedBorderColor(newColor);
                          if (selectedShapes.length > 0) {
                            setReactFlowShapeStyle(prev => ({
                              ...(prev || {}),
                              stroke: newColor,
                              _ts: Date.now(),
                            }));
                          }
                        }}
                        className="absolute inset-0 h-16 w-16 cursor-pointer opacity-0"
                        title="Pick border color"
                        disabled={selectedShapes.length === 0}
                      />
                      <div
                        className={`pointer-events-none h-16 w-16 rounded-full border-4 border-white shadow-lg transition-all ${
                          selectedShapes.length === 0 ? 'opacity-50' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: selectedBorderColor }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Cloud Panel */}
        <AnimatePresence>
          {activePanel === "cloud" && (
            <motion.div
              className="fixed top-16 bottom-4 left-4 z-40 flex w-80 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              {/* Header - Soft Gray Theme */}
              <div className="border-b border-slate-200 bg-gradient-to-r from-slate-600 to-slate-500 p-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Cloud Services</h3>
                  <button
                    onClick={() => setActivePanel(null)}
                    className="rounded-xl p-2 text-white transition-colors hover:bg-white/20"
                  >
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto bg-slate-50 px-2 py-3">
                {/* Provider Tabs */}
                <div className="mb-3 px-1">
                  <div className="flex gap-1.5">
                    {(["aws", "azure", "gcp"] as const).map(provider => (
                      <button
                        key={provider}
                        onClick={() => setSelectedProvider(provider)}
                        className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-all duration-200 ${
                          selectedProvider === provider
                            ? "bg-slate-600 text-white shadow-md"
                            : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {provider.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search */}
                <div className="mb-3 px-1">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 pl-8 text-xs transition-all focus:ring-2 focus:ring-slate-400 focus:outline-none"
                    />
                    <svg className="absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                </div>

                {providerServices.map(({ category, services }) => {
                  const filtered = services.filter(s => s.toLowerCase().includes(searchQuery.toLowerCase()));
                  if (filtered.length === 0 && searchQuery) return null;
                  const isExpanded = expandedCloudCategories.includes(category) || searchQuery.length > 0;
                  return (
                    <div key={category} className="mb-2">
                      <button
                        onClick={() => setExpandedCloudCategories(prev => (
                          prev.includes(category) ? prev.filter(c => c !== category) : [...prev, category]
                        ))}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        <span className="flex items-center gap-2">
                          <svg className={`h-3 w-3 text-slate-400 transition-transform ${isExpanded ? "rotate-90" : "rotate-0"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M9 5l7 7-7 7" />
                          </svg>
                          {category}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">{filtered.length}</span>
                      </button>

                      {isExpanded && (
                        <div className="space-y-1 px-2 py-1">
                          {filtered.map(service => (
                            <div
                              key={service}
                              draggable
                              onDragStart={(e) => {
                                const iconData = {
                                  provider: selectedProvider,
                                  serviceName: service,
                                  category: category,
                                };
                                e.dataTransfer.setData('cloudIcon', JSON.stringify(iconData));
                                e.dataTransfer.effectAllowed = 'copy';
                              }}
                              className="group flex cursor-move items-center gap-2 rounded-lg border border-slate-100 bg-white px-2 py-1.5 transition-all hover:bg-slate-50"
                              title={`Drag ${service} to canva`}
                            >
                              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded bg-orange-50 group-hover:bg-orange-100">
                                <Image
                                  src={getIconPathForService(GCP_SERVICE_KEY_MAP[service] || service, selectedProvider)}
                                  alt={service}
                                  width={24}
                                  height={24}
                                  unoptimized
                                  className="h-6 w-6 object-contain"
                                  onError={e => {
                                    const target = e.currentTarget;
                                    if (!target.src.includes("cloud_generic")) {
                                      const categoryIcon = getCategoryIconPath(category);
                                      if (target.src !== categoryIcon) {
                                        target.src = categoryIcon;
                                      } else {
                                        target.src = "/logo-cloud/gcp_svg/cloud_generic.svg";
                                      }
                                    }
                                  }}
                                />
                              </div>
                              <span className="flex-1 text-xs font-medium text-slate-700 group-hover:text-slate-900">
                                {service.replace(/-/g, ' ').replace(/_/g, ' ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Diana Panel */}
        <DianaDesignerChat
          ref={dianaChatRef}
          currentArchitecture={dianaCurrentArchitecture}
          onArchitectureUpdate={handleDianaArchitectureUpdate}
          onPreviewUpdate={handleDianaPreviewUpdate}
          isOpen={isDianaPanelOpen}
          onClose={() => setIsDianaPanelOpen(false)}
        />

        {/* Canva with Grid Background */}
        <div className="w-full h-full" style={{ 
          backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(0,0,0,0.08) 1px, transparent 0)',
          backgroundSize: '20px 20px',
          backgroundColor: '#fafafa',
        }}>
          <ReactFlowDesignerCanvas
            key="public-designer"
            initialNodes={[]}
            initialEdges={[]}
            externalNodes={shapes}
            externalEdges={connections}
            previewNodes={previewNodes}
            previewEdges={previewEdges}
            onPreviewConfirm={handlePreviewConfirm}
            onPreviewReject={handlePreviewReject}
            onPreviewModify={handlePreviewModify}
            onNodesChange={handleCanvasNodesChange}
            onEdgesChange={handleCanvasEdgesChange}
            onSave={handleCanvasSave}
            onEdgeSelect={() => { /* Edge selection handled internally by EdgeStylePanel */ }}
            onNodeSelect={handleCanvasNodeSelect}
            selectedTool={selectedTool}
            onToolChange={handleToolChange}
            selectedShapeStyle={reactFlowShapeStyle}
            onOpenServiceConfig={handleOpenServiceConfig}
          />
        </div>

      </div>

      {/* Service Configuration Panel (right-side drawer) */}
      {serviceConfigPanel.isOpen && (
        <div className="fixed top-0 right-0 h-full w-[400px] z-50 shadow-2xl">
          <ServiceConfigPanel
            isOpen={serviceConfigPanel.isOpen}
            serviceId={serviceConfigPanel.serviceId}
            serviceKey={serviceConfigPanel.serviceKey}
            serviceName={serviceConfigPanel.serviceName}
            provider={serviceConfigPanel.provider || 'gcp'}
            iconPath={serviceConfigPanel.iconPath || ''}
            initialConfig={serviceConfigPanel.config ?? {}}
            onClose={handleCloseServiceConfig}
            onSave={handleSaveServiceConfig}
          />
        </div>
      )}

      {/* Save Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <h3 className="text-lg font-semibold text-slate-800 mb-4">Save Architecture</h3>
            <input
              type="text"
              value={saveNameInput}
              onChange={(e) => setSaveNameInput(e.target.value)}
              placeholder="Architecture name"
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400 mb-4"
            />
            <div className="flex justify-end gap-3">
              <button onClick={() => setShowSaveModal(false)} className="px-4 py-2 text-slate-600 hover:text-slate-800">Cancel</button>
              <button onClick={handleSave} disabled={isSaving} className="px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-900 disabled:opacity-50">
                {isSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showClearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <h3 className="text-lg font-semibold text-slate-800 mb-3">Clear canva</h3>
            <p className="text-sm text-slate-600 mb-5">This will remove all components and connections from the canva.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setShowClearModal(false)} className="px-4 py-2 text-slate-600 hover:text-slate-800">Cancel</button>
              <button onClick={handleClearCanvas} className="px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-900">Clear</button>
            </div>
          </div>
        </div>
      )}

 {/* My Architectures Modal */}
      {showArchitecturesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-2xl max-h-[80vh] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-800">My Architectures</h3>
              <button onClick={() => setShowArchitecturesModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto max-h-[65vh] pr-1">
              {savedArchitectures.length === 0 ? (
                <p className="text-center text-slate-500 py-8">No saved architectures yet</p>
              ) : (
                <div className="space-y-3">
                  {savedArchitectures.map((arch) => {
                    const versions = loadedVersions[arch.id] ?? [];
                    return (
                      <details
                        key={arch.id}
                        className="group"
                        onToggle={async (e) => {
                          if (!(e.currentTarget as HTMLDetailsElement).open) return;
                          if (!loadedVersions[arch.id]) {
                            await fetchVersions(arch.id);
                          }
                        }}
                      >
                      <summary className="cursor-pointer list-none rounded-lg border border-slate-200 p-4 transition-all hover:border-orange-300 hover:bg-orange-50/50">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-semibold text-slate-800">{arch.name}</div>
                            <div className="text-xs text-slate-500 mt-1">
                              Updated: {new Date(arch.updated_at).toLocaleString()}
                            </div>
                          </div>
                          <div className="text-xs text-slate-500">
                            {(arch.version_count || 1)} version(s)
                          </div>
                        </div>
                      </summary>

                      <div className="mt-2 ml-4 space-y-2 pb-2">
                        {/* Latest */}
                        <button
                          className="w-full text-left cursor-pointer rounded-lg border border-orange-200 bg-orange-50 p-3 transition-colors hover:bg-orange-100"
                          onClick={async () => {
                            // Prefer direct load (ensures latest state)
                            await handleLoadArchitecture(arch);
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-sm font-medium text-orange-700">Latest</div>
                              <div className="text-xs text-orange-600">{new Date(arch.updated_at).toLocaleString()}</div>
                            </div>
                            <span className="rounded bg-orange-200 px-2 py-1 text-xs text-orange-800">Current</span>
                          </div>
                        </button>

                        {/* Previous versions */}
                        {versions.length > 0 ? (
                          versions.map((version, idx) => (
                            <button
                              key={version.id || idx}
                              className="w-full text-left rounded-lg border border-slate-200 bg-slate-50 p-3 transition-colors hover:bg-slate-100"
                              onClick={() => {
                                const normalized = normalizeStoredArchitecture(version.shapes, version.connections);
                                const smartLayouted = applySmartAutoLayoutOnFirstLoadIfNeeded(
                                  arch.id,
                                  normalized.nodes,
                                  normalized.edges
                                );
                                loadArchitectureSnapshot(
                                  arch.name,
                                  arch.id,
                                  smartLayouted.nodes,
                                  smartLayouted.edges
                                );
                                setShowArchitecturesModal(false);
                              }}
                            >
                              <div className="flex items-center justify-between">
                                <div>
                                  <div className="text-sm font-medium text-slate-700">
                                    Version {versions.length - idx}
                                  </div>
                                  <div className="text-xs text-slate-500">{new Date(version.created_at).toLocaleString()}</div>
                                </div>
                                <div className="text-xs text-slate-400">{version.shapes?.length || 0} components</div>
                              </div>
                            </button>
                          ))
                        ) : (
                          <div className="text-xs text-slate-400 italic">No version history yet</div>
                        )}
                      </div>
                    </details>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// When an architecture is handed over from the presales canvas (?load=diana),
// render the real presales canvas + Diana chat so it matches the presales view
// exactly. Otherwise fall through to the freeform designer (unchanged).
function DianaDesignerRouteGate() {
  const searchParams = useSearchParams();
  const dianaMode =
    searchParams.get("load") === "diana" || searchParams.get("diana") === "1";
  if (dianaMode) {
    return <DianaCanvasWorkspace platform="public_diana" backHref="/diana" />;
  }
  return <DianaDesignerPageInner />;
}

export default function DianaDesignerPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen flex items-center justify-center bg-[#fafafa]">
          <Loader2 className="w-8 h-8 text-slate-400 animate-spin" />
        </div>
      }
    >
      <DianaDesignerRouteGate />
    </Suspense>
  );
}
