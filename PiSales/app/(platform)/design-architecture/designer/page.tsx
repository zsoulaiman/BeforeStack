"use client";

import Image from "next/image";
import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  Suspense,
} from "react";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import dynamic from "next/dynamic";
import toast from 'react-hot-toast';
import ReactFlowShapeLibrary from "@/components/Designer/ReactFlowShapeLibrary";
import {
  parseTerraformFile,
  formatConfig,
  type TerraformResource,
} from "@/utils/terraformParser";
import { useAuth } from "@/app/context/AuthContext";
import {
  useDesignerArchitectures,
  DesignerArchitecture,
  ArchitectureVersion,
} from "@/hooks/useDesignerArchitectures";
import DianaDesignerChat from "@/components/DianaDesignerChat";
import Link from "next/link";
import IntelligentStudio, {
  studioButton,
  formatStudioServiceName,
  type ContextTab,
  type StudioComponent,
  type StudioProject,
  type StudioView,
} from "@/components/Studio/IntelligentStudio";
import DianaCanvasWorkspace from "@/components/Diana/DianaCanvasWorkspace";
import ScenarioPanel from "@/components/Designer/ScenarioPanel";
import { DesignerToolbar, ArchitectureTemplate } from "@/components/Designer";
import { getAnyServiceMetadata } from "@/lib/serviceMetadata";
import { calculateHierarchicalLayout, assignEdgeAnchors } from '@/lib/diana/layout-utils';
import { layoutArchitecture } from '@/lib/architecture/layout';
import ServiceConfigPanel from "@/components/Designer/ServiceConfigPanel";
import type { DesignerNode, DesignerEdge } from "@/components/Designer/ReactFlowDesignerCanvas";
import type { Node, Edge } from '@xyflow/react';

// DesignerServiceNode exposes handles with ids "<side>-source" / "<side>-target".
// Some connections (e.g. older saved diagrams) carry bare side names ("right"),
// which do not match any handle so ReactFlow silently drops the edge. Normalize
// bare side names to the proper handle id; leave already-qualified ids untouched.
function normalizeEdgeHandle(h: any, kind: 'source' | 'target'): string | null {
  if (h === null || h === undefined || h === '') return null;
  const s = String(h);
  if (s === 'left' || s === 'right' || s === 'top' || s === 'bottom') return `${s}-${kind}`;
  return s;
}

// Phase header shapes (emitted by layoutTieredPhases) are rendered as bold,
// non-interactive uppercase labels above each tier column.
function phaseHeaderToNode(s: any) {
  return {
    id: s.id,
    type: 'textNode',
    position: { x: s.x, y: s.y },
    draggable: false,
    selectable: false,
    connectable: false,
    deletable: false,
    data: {
      text: s.text || '',
      label: s.text || '',
      isPhaseHeader: true,
      fontSize: 13,
      fontWeight: 700,
      color: '#94a3b8',
      textAlign: 'center' as const,
      fontFamily: 'Inter, sans-serif',
      width: s.width || 150,
      height: s.height || 34,
    },
    width: s.width || 150,
    height: s.height || 34,
  };
}

// Service config panel state interface
interface ServiceConfigState {
  isOpen: boolean;
  serviceId: string;
  serviceKey: string;
  serviceName: string;
  provider?: 'gcp' | 'aws' | 'azure' | 'external';
  iconPath?: string;
  config?: Record<string, any>;
}

// Dynamically import ReactFlow canvas to avoid SSR issues
const ReactFlowDesignerCanvas = dynamic(
  () => import("@/components/Designer/ReactFlowDesignerCanvas"),
  { ssr: false, loading: () => <div className="w-full h-full flex items-center justify-center bg-[#fafafa]"><div className="text-gray-500">Loading ReactFlow canvas...</div></div> }
);

interface Connection {
  id: string;
  from: string;
  to: string;
  fromPoint?: "top" | "right" | "bottom" | "left";
  toPoint?: "top" | "right" | "bottom" | "left";
  fromPointIndex?: number; // Index of the specific purple dot (0-11)
  toPointIndex?: number; // Index of the specific purple dot (0-11)
  label?: string;
  type: "line" | "arrow" | "elbow" | "curved" | "curve";
  style:
    | "solid"
    | "dashed"
    | "dotted"
    | "dash-dot"
    | "dash-dot-dot"
    | "long-dash"
    | Record<string, any>;
  color: string;
  width?: number;
  elbowOffset?: number; // Percentage offset for elbow bend point (0-1)
  curveControlPoint?: { x: number; y: number }; // Absolute position of curve control point
  startMarker?: "none" | "arrow" | "circle" | "square" | "diamond" | "line";
  endMarker?:
    | "none"
    | "arrow"
    | "circle"
    | "square"
    | "diamond"
    | "line"
    | "open-arrow";
  animated?: boolean; // Enable dash animation
  source?: string;
  target?: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  markerEnd?: any;
  markerStart?: any;
  data?: any;
  rfType?: string;
}

interface Shape {
  id: string;
  type:
    | "rectangle"
    | "circle"
    | "text"
    | "sticky"
    | "arrow"
    | "line"
    | "pen"
    | "cloud-icon";
  specificShapeId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: "normal" | "bold";
  fontStyle?: "normal" | "italic";
  textDecoration?: "none" | "underline";
  textAlign?: "left" | "center" | "right";
  points?: { x: number; y: number }[];
  borderColor?: string;
  borderWidth?: number;
  fillOpacity?: number;
  cloudIcon?: {
    provider: "aws" | "azure" | "gcp" | "external";
    name: string;
    path: string;
    category?: string;
    metadata?: any;
    compliance?: string[];
    costTier?: string;
  };
  position?: DesignerNode["position"];
  data?: DesignerNode["data"];
  nodeData?: any; // Original node data from Casper
}

// Professional Miro-style SVG Icons
const TOOL_ICONS = {
  select: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z" />
    </svg>
  ),
  pen: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M12 19l7-7 3 3-7 7-3-3z" />
      <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
      <path d="M2 2l7.586 7.586" />
      <circle cx="11" cy="11" r="2" />
    </svg>
  ),
  text: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <polyline points="4,7 4,4 20,4 20,7" />
      <line x1="9" y1="20" x2="15" y2="20" />
      <line x1="12" y1="4" x2="12" y2="20" />
    </svg>
  ),
  sticky: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8l-5-5z" />
      <polyline points="16,3 16,8 21,8" />
    </svg>
  ),
  rectangle: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    </svg>
  ),
  circle: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="12" cy="12" r="9" />
    </svg>
  ),
  arrow: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <line x1="7" y1="17" x2="17" y2="7" />
      <polyline points="7,7 17,7 17,17" />
    </svg>
  ),
};

const TOOLS = [
  { id: "select", label: "Select", hotkey: "V" },
  { id: "pen", label: "Pen", hotkey: "P" },
  { id: "text", label: "Text", hotkey: "T" },
  { id: "sticky", label: "Sticky", hotkey: "S" },
  { id: "rectangle", label: "Rectangle", hotkey: "R" },
  { id: "circle", label: "Circle", hotkey: "O" },
  { id: "arrow", label: "Arrow", hotkey: "A" },
];

const COLORS = [
  "#3B82F6",
  "#EF4444",
  "#10B981",
  "#F59E0B",
  "#8B5CF6",
  "#EC4899",
  "#06B6D4",
  "#84CC16",
  "#6B7280",
  "#000000",
  "transparent",
];

const FONT_FAMILIES = [
  "Inter",
  "Arial",
  "Helvetica",
  "Times New Roman",
  "Georgia",
  "Courier New",
  "Verdana",
  "Trebuchet MS",
  "Comic Sans MS",
];

const FONT_SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64];

// Map backend serviceKeys to actual SVG filenames for GCP
// This handles cases where Diana backend sends different keys than the SVG filenames
const GCP_SERVICE_KEY_MAP: Record<string, string> = {
  cloud: "cloud_generic",
  cloud_generic: "cloud_generic",
  generic: "cloud_generic",
  cloud_iam: "identity_and_access_management",
  iam: "identity_and_access_management",
  cloud_kms: "key_management_service",
  kms: "key_management_service",
  secret_manager: "secret_manager",
  gke: "google_kubernetes_engine",
  gke_primary: "google_kubernetes_engine",
  gke_secondary: "google_kubernetes_engine",
  gke_cluster: "google_kubernetes_engine",
  gcs: "cloud_storage",
  cloud_storage_assets: "cloud_storage",
  cloud_storage_backup: "cloud_storage",
  cloud_storage_static: "cloud_storage",
  cloud_sql_mysql: "cloud_sql",
  cloud_sql_postgres: "cloud_sql",
  cloud_sql_sqlserver: "cloud_sql",
  cloud_sql_transactions: "cloud_sql",
  cloud_sql_primary: "cloud_sql",
  cloud_sql_replica: "cloud_sql",
  cloud_spanner_users: "cloud_spanner",
  cloud_spanner_transactions: "cloud_spanner",
  cloud_spanner_primary: "cloud_spanner",
  bq: "bigquery",
  bigquery_analytics: "bigquery",
  bigquery_warehouse: "bigquery",
  pubsub: "pubsub",
  pub_sub: "pubsub",
  pubsub_events: "pubsub",
  pubsub_notifications: "pubsub",
  compute: "compute_engine",
  compute_engine: "compute_engine",
  functions: "cloud_functions",
  cloud_functions: "cloud_functions",
  run: "cloud_run",
  cloud_run: "cloud_run",
  cloud_run_apis: "cloud_run",
  cloud_run_services: "cloud_run",
  cloud_run_web: "cloud_run",
  cloud_run_api: "cloud_run",
  cloud_run_orders: "cloud_run",
  cloud_run_recommendations: "cloud_run",
  cloud_run_backend: "cloud_run",
  cloud_run_frontend: "cloud_run",
  vertex: "vertexai",
  vertex_ai: "vertexai",
  vertexai: "vertexai",
  memorystore: "memorystore",
  memorystore_redis: "memorystore",
  memorystore_cache: "memorystore",
  redis: "memorystore",
  load_balancer: "cloud_load_balancing",
  lb: "cloud_load_balancing",
  cloud_load_balancing: "cloud_load_balancing",
  dataflow: "dataflow",
  dataflow_realtime: "dataflow",
  dataflow_batch: "dataflow",
  dataflow_streaming: "dataflow",
  cloud_monitoring: "cloud_monitoring",
  monitoring: "cloud_monitoring",
  cloud_logging: "cloud_logging",
  logging: "cloud_logging",
  api_gateway: "cloud_api_gateway",
  apigee: "apigee",
  cloud_cdn: "cloud_cdn",
  cloud_armor: "cloud_armor",
  firestore: "firestore",
  alloydb: "alloydb",
};

// Extract base service key from Diana's instance-specific keys
// e.g., "gke_primary" -> "gke", "cloud_spanner_users" -> "cloud_spanner"
function extractBaseServiceKey(key: string): string {
  if (!key) return "cloud_generic";
  
  // First check if we have a direct mapping
  if (GCP_SERVICE_KEY_MAP[key]) return GCP_SERVICE_KEY_MAP[key];
  
  // Common suffixes to strip
  const suffixes = ['_primary', '_secondary', '_replica', '_master', '_slave', 
                    '_users', '_transactions', '_analytics', '_warehouse',
                    '_events', '_notifications', '_realtime', '_batch', '_streaming',
                    '_assets', '_backup', '_static', '_apis', '_services', '_cluster'];
  
  let baseKey = key;
  for (const suffix of suffixes) {
    if (baseKey.endsWith(suffix)) {
      baseKey = baseKey.slice(0, -suffix.length);
      break;
    }
  }
  
  // Check if the base key has a mapping
  if (GCP_SERVICE_KEY_MAP[baseKey]) return GCP_SERVICE_KEY_MAP[baseKey];
  
  // Return the base key as-is (might match SVG filename directly)
  return baseKey;
}

// Map GCP categories to their category icon filenames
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
};

// Helper function to get category icon path
const getCategoryIconPath = (category?: string): string => {
  if (!category) return "/logo-cloud/gcp_svg/cloud_generic.svg";
  const categoryIcon = GCP_CATEGORY_ICON_MAP[category];
  return categoryIcon
    ? `/logo-cloud/gcp_svg/${categoryIcon}.svg`
    : "/logo-cloud/gcp_svg/cloud_generic.svg";
};

// Category color helpers for Diana-style badges
const CATEGORY_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  'Networking': { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' },
  'Database': { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' },
  'Databases': { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' },
  'Compute': { bg: '#F5F3FF', text: '#6D28D9', border: '#DDD6FE' },
  'Storage': { bg: '#F0FDFA', text: '#0F766E', border: '#99F6E4' },
  'Security': { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA' },
  'Monitoring': { bg: '#FFF7ED', text: '#C2410C', border: '#FED7AA' },
  'Operations': { bg: '#FFF7ED', text: '#C2410C', border: '#FED7AA' },
  'Serverless': { bg: '#EEF2FF', text: '#4338CA', border: '#C7D2FE' },
  'AI/ML': { bg: '#FDF2F8', text: '#BE185D', border: '#FBCFE8' },
  'Analytics': { bg: '#ECFEFF', text: '#0891B2', border: '#A5F3FC' },
  'DevOps': { bg: '#FFFBEB', text: '#B45309', border: '#FDE68A' },
  'Messaging': { bg: '#F0FDF4', text: '#15803D', border: '#BBF7D0' },
  'API': { bg: '#FEF3C7', text: '#92400E', border: '#FDE68A' },
  'Migration': { bg: '#E0E7FF', text: '#3730A3', border: '#C7D2FE' },
  'Data Ingestion': { bg: '#DBEAFE', text: '#1E40AF', border: '#93C5FD' },
  'Data Processing': { bg: '#FEF3C7', text: '#92400E', border: '#FDE68A' },
  'Processing': { bg: '#FEF3C7', text: '#92400E', border: '#FDE68A' },
  'Data Storage': { bg: '#FCE7F3', text: '#9D174D', border: '#FBCFE8' },
  'Frontend & CDN': { bg: '#E0E7FF', text: '#3730A3', border: '#C7D2FE' },
  'Database Layer': { bg: '#D1FAE5', text: '#065F46', border: '#A7F3D0' },
  'Application Layer': { bg: '#DBEAFE', text: '#1E40AF', border: '#93C5FD' },
  'Microservices': { bg: '#F5F3FF', text: '#6D28D9', border: '#DDD6FE' },
  'General': { bg: '#F3F4F6', text: '#374151', border: '#D1D5DB' },
};

const getCategoryBgColor = (category?: string): string => {
  return CATEGORY_STYLES[category || 'General']?.bg || '#F3F4F6';
};

const getCategoryTextColor = (category?: string): string => {
  return CATEGORY_STYLES[category || 'General']?.text || '#374151';
};

const getCategoryBorderColor = (category?: string): string => {
  return CATEGORY_STYLES[category || 'General']?.border || '#D1D5DB';
};

// AWS service key → actual SVG filename mapping
const AWS_SIDEBAR_ICON_MAP: Record<string, string> = {
  'EC2': 'EC2', 'Lambda': 'Lambda', 'ECS': 'Elastic-Container-Service', 'EKS': 'Elastic-Kubernetes-Service',
  'Fargate': 'Fargate', 'Batch': 'Batch', 'Lightsail': 'Lightsail',
  'S3': 'Simple-Storage-Service', 'EBS': 'Elastic-Block-Store', 'EFS': 'EFS', 'FSx': 'FSx', 'Storage-Gateway': 'Storage-Gateway',
  'RDS': 'RDS', 'DynamoDB': 'DynamoDB', 'Aurora': 'Aurora', 'ElastiCache': 'ElastiCache', 'Neptune': 'Neptune', 'Redshift': 'Redshift',
  'VPC': 'Virtual-Private-Cloud', 'CloudFront': 'CloudFront', 'Route-53': 'Route-53', 'API-Gateway': 'API-Gateway', 'Direct-Connect': 'Direct-Connect',
  'Athena': 'Athena', 'EMR': 'EMR', 'Kinesis': 'Kinesis', 'QuickSight': 'QuickSight', 'Glue': 'Glue',
  'SageMaker': 'SageMaker', 'Rekognition': 'Rekognition', 'Comprehend': 'Comprehend', 'Polly': 'Polly', 'Lex': 'Lex',
  'SNS': 'Simple-Notification-Service', 'SQS': 'Simple-Queue-Service', 'Step-Functions': 'Step-Functions',
  'EventBridge': 'EventBridge', 'CodePipeline': 'CodePipeline', 'CodeBuild': 'CodeBuild',
  'CloudWatch': 'CloudWatch', 'CloudTrail': 'CloudTrail', 'CloudFormation': 'CloudFormation',
  'IAM': 'Identity-and-Access-Management', 'KMS': 'Key-Management-Service', 'WAF': 'WAF', 'Shield': 'Shield',
  'GuardDuty': 'GuardDuty', 'Inspector': 'Inspector', 'Macie': 'Macie', 'Cognito': 'Cognito',
  'App-Runner': 'App-Runner', 'Elastic-Beanstalk': 'Elastic-Beanstalk', 'ECR': 'Elastic-Container-Registry',
  'Transit-Gateway': 'Transit-Gateway', 'Global-Accelerator': 'Global-Accelerator',
  'Elastic-Load-Balancing': 'Elastic-Load-Balancing', 'ELB': 'Elastic-Load-Balancing',
  'MSK': 'Managed-Streaming-for-Apache-Kafka', 'MQ': 'MQ', 'AppSync': 'AppSync', 'Amplify': 'Amplify',
  'DocumentDB': 'DocumentDB', 'MemoryDB': 'MemoryDB-for-Redis', 'Timestream': 'Timestream', 'Keyspaces': 'Keyspaces',
  'OpenSearch': 'OpenSearch-Service', 'Data-Pipeline': 'Data-Pipeline', 'Lake-Formation': 'Lake-Formation',
  'Secrets-Manager': 'Secrets-Manager', 'Certificate-Manager': 'Certificate-Manager', 'Security-Hub': 'Security-Hub',
  'Config': 'Config', 'Systems-Manager': 'Systems-Manager', 'Organizations': 'Organizations',
  'Textract': 'Textract', 'Transcribe': 'Transcribe', 'Translate': 'Translate', 'Forecast': 'Forecast',
  'Personalize': 'Personalize', 'Kendra': 'Kendra',
};

// Azure service key → actual SVG filename mapping (90+ services)
const AZURE_SIDEBAR_ICON_MAP: Record<string, string> = {
  // Compute
  'Virtual-Machine': '10021-icon-service-Virtual-Machine',
  'App-Services': '10035-icon-service-App-Services',
  'App-Service-Plans': '00046-icon-service-App-Service-Plans',
  'Container-Instances': '10104-icon-service-Container-Instances',
  'Container-Registries': '10105-icon-service-Container-Registries',
  'Kubernetes-Services': '10023-icon-service-Kubernetes-Services',
  'Function-Apps': '10029-icon-service-Function-Apps',
  'Azure-Spring-Apps': '10370-icon-service-Azure-Spring-Apps',
  'Azure-Virtual-Desktop': '00327-icon-service-Azure-Virtual-Desktop',
  'Batch-AI': '00028-icon-service-Batch-AI',
  'Static-Apps': '01007-icon-service-Static-Apps',
  // Storage
  'Storage-Accounts': '10086-icon-service-Storage-Accounts',
  'Blob-Block': '10780-icon-service-Blob-Block',
  'Azure-Files': '10838-icon-service-Storage-Azure-Files',
  'Azure-Fileshares': '10400-icon-service-Azure-Fileshares',
  'Disks': '10032-icon-service-Disks',
  'Storage-Queue': '10840-icon-service-Storage-Queue',
  'Storage-Container': '10839-icon-service-Storage-Container',
  'Azure-NetApp-Files': '10096-icon-service-Azure-NetApp-Files',
  'Data-Lake-Storage-Gen1': '10090-icon-service-Data-Lake-Storage-Gen1',
  'Azure-Databox-Gateway': '00691-icon-service-Azure-Databox-Gateway',
  // Database
  'SQL-Database': '10130-icon-service-SQL-Database',
  'Azure-Cosmos-DB': '10121-icon-service-Azure-Cosmos-DB',
  'SQL-Managed-Instance': '10136-icon-service-SQL-Managed-Instance',
  'SQL-Server': '10132-icon-service-SQL-Server',
  'Database-MySQL-Server': '10122-icon-service-Azure-Database-MySQL-Server',
  'Database-PostgreSQL-Server': '10131-icon-service-Azure-Database-PostgreSQL-Server',
  'Database-MariaDB-Server': '10123-icon-service-Azure-Database-MariaDB-Server',
  'Cache-Redis': '10137-icon-service-Cache-Redis',
  'Managed-Database': '10135-icon-service-Managed-Database',
  'Azure-Data-Explorer-Clusters': '10145-icon-service-Azure-Data-Explorer-Clusters',
  'Instance-Pools': '10139-icon-service-Instance-Pools',
  // Networking
  'Virtual-Networks': '10061-icon-service-Virtual-Networks',
  'Load-Balancers': '10062-icon-service-Load-Balancers',
  'Application-Gateways': '10076-icon-service-Application-Gateways',
  'CDN-Profiles': '00056-icon-service-CDN-Profiles',
  'Front-Door-and-CDN-Profiles': '10073-icon-service-Front-Door-and-CDN-Profiles',
  'ExpressRoute-Circuits': '10079-icon-service-ExpressRoute-Circuits',
  'DNS-Zones': '10064-icon-service-DNS-Zones',
  'Traffic-Manager-Profiles': '10065-icon-service-Traffic-Manager-Profiles',
  'Virtual-Network-Gateways': '10063-icon-service-Virtual-Network-Gateways',
  'Virtual-WANs': '10353-icon-service-Virtual-WANs',
  'Azure-Firewall-Manager': '00271-icon-service-Azure-Firewall-Manager',
  'Firewalls': '10084-icon-service-Firewalls',
  'NAT': '10310-icon-service-NAT',
  'Private-Link': '00427-icon-service-Private-Link',
  'Private-Link-Service': '01105-icon-service-Private-Link-Service',
  // Security & Identity
  'Key-Vaults': '10245-icon-service-Key-Vaults',
  'Entra-Domain-Services': '10222-icon-service-Entra-Domain-Services',
  'Microsoft-Defender-for-Cloud': '10241-icon-service-Microsoft-Defender-for-Cloud',
  'Azure-Sentinel': '10248-icon-service-Azure-Sentinel',
  'WAF-Policies': '10362-icon-service-Web-Application-Firewall-Policies(WAF)',
  'Conditional-Access': '10233-icon-service-Conditional-Access',
  'Azure-Policy': '10316-icon-service-Policy',
  'Managed-Identities': '10227-icon-service-Entra-Managed-Identities',
  'Azure-Information-Protection': '10229-icon-service-Azure-Information-Protection',
  'Application-Security-Groups': '10244-icon-service-Application-Security-Groups',
  // AI + ML
  'Cognitive-Services': '10162-icon-service-Cognitive-Services',
  'Bot-Services': '10165-icon-service-Bot-Services',
  'Machine-Learning': '10166-icon-service-Machine-Learning',
  'ML-Studio-Workspaces': '10167-icon-service-Machine-Learning-Studio-Workspaces',
  'Computer-Vision': '00792-icon-service-Computer-Vision',
  'Speech-Services': '00797-icon-service-Speech-Services',
  'Translator-Text': '00800-icon-service-Translator-Text',
  'Form-Recognizers': '00819-icon-service-Form-Recognizers',
  'Anomaly-Detector': '00814-icon-service-Anomaly-Detector',
  'Content-Moderators': '00795-icon-service-Content-Moderators',
  'Personalizers': '00796-icon-service-Personalizers',
  'Azure-Databricks': '10787-icon-service-Azure-Databricks',
  // Analytics
  'Azure-Synapse-Analytics': '00606-icon-service-Azure-Synapse-Analytics',
  'HD-Insight-Clusters': '10142-icon-service-HD-Insight-Clusters',
  'Stream-Analytics-Jobs': '00042-icon-service-Stream-Analytics-Jobs',
  'Data-Lake-Analytics': '10143-icon-service-Data-Lake-Analytics',
  'Analysis-Services': '10148-icon-service-Analysis-Services',
  'Azure-Data-Catalog': '10216-icon-service-Azure-Data-Catalog',
  'Data-Factories': '10126-icon-service-Data-Factories',
  // Integration & Messaging
  'Event-Hubs': '00039-icon-service-Event-Hubs',
  'Event-Grid-Topics': '10206-icon-service-Event-Grid-Topics',
  'Event-Grid-Domains': '10215-icon-service-Event-Grid-Domains',
  'Azure-Service-Bus': '10836-icon-service-Azure-Service-Bus',
  'Logic-Apps': '10363-icon-service-Logic-Apps-Custom-Connector',
  'API-Management-Services': '10042-icon-service-API-Management-Services',
  'Relays': '10209-icon-service-Relays',
  'App-Configuration': '10219-icon-service-App-Configuration',
  // IoT
  'IoT-Hub': '10182-icon-service-IoT-Hub',
  'IoT-Central-Applications': '10184-icon-service-IoT-Central-Applications',
  'IoT-Edge': '10186-icon-service-IoT-Edge',
  'Azure-Sphere': '10190-icon-service-Azure-Sphere',
  'Azure-Maps-Accounts': '10185-icon-service-Azure-Maps-Accounts',
  'Digital-Twins': '01030-icon-service-Digital-Twins',
  'Device-Provisioning-Services': '10369-icon-service-Device-Provisioning-Services',
  // DevOps & Management
  'Azure-DevOps': '10261-icon-service-Azure-DevOps',
  'DevTest-Labs': '10264-icon-service-DevTest-Labs',
  'Lab-Services': '10265-icon-service-Lab-Services',
  'Monitor': '00001-icon-service-Monitor',
  'Application-Insights': '00012-icon-service-Application-Insights',
  'Log-Analytics-Workspaces': '00009-icon-service-Log-Analytics-Workspaces',
  'Automation-Accounts': '00022-icon-service-Automation-Accounts',
  'Advisor': '00003-icon-service-Advisor',
  'Cost-Management': '00004-icon-service-Cost-Management-and-Billing',
  'Alerts': '00002-icon-service-Alerts',
  'Blueprints': '00006-icon-service-Blueprints',
  // Backup & Migration
  'Recovery-Services-Vaults': '00017-icon-service-Recovery-Services-Vaults',
  'Azure-Migrate': '10281-icon-service-Azure-Migrate',
  // Misc
  'Azure-Arc': '00756-icon-service-Azure-Arc',
  'Azure-Lighthouse': '00471-icon-service-Azure-Lighthouse',
  'Azure-Cloud-Shell': '00559-icon-service-Azure-Cloud-Shell',
  'Azure-Communication-Services': '00968-icon-service-Azure-Communication-Services',
  'Azure-VMware-Solution': '01219-icon-service-Azure-VMware-Solution',
  'Azure-Media-Service': '10309-icon-service-Azure-Media-Service',
  'Azure-Video-Indexer': '01800-icon-service-Azure-Video-Indexer',
  'Intune': '10329-icon-service-Intune',
};

// Get the correct icon path based on cloud provider
const getCloudServiceIconPath = (provider: string, service: string): string => {
  if (provider === 'aws') {
    const mapped = AWS_SIDEBAR_ICON_MAP[service];
    if (mapped) return `/logo-cloud/aws/${mapped}.svg`;
    return `/logo-cloud/aws/${service}.svg`;
  }
  if (provider === 'azure') {
    const mapped = AZURE_SIDEBAR_ICON_MAP[service];
    if (mapped) return `/logo-cloud/azure/${mapped}.svg`;
    return `/logo-cloud/azure/${service}.svg`;
  }
  // GCP
  const gcpMapped = GCP_SERVICE_KEY_MAP[service] || service;
  return `/logo-cloud/gcp_svg/${gcpMapped}.svg`;
};

// Cloud Icons Data - Popular services from each provider
const CLOUD_ICONS = {
  aws: [
    {
      category: "Compute",
      services: [
        "EC2",
        "Lambda",
        "ECS",
        "EKS",
        "Fargate",
        "Batch",
        "Lightsail",
      ],
    },
    {
      category: "Storage",
      services: ["S3", "EBS", "EFS", "FSx", "Storage-Gateway"],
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
      ],
    },
    {
      category: "Networking",
      services: [
        "VPC",
        "CloudFront",
        "Route-53",
        "API-Gateway",
        "Direct-Connect",
      ],
    },
    {
      category: "Analytics",
      services: ["Athena", "EMR", "Kinesis", "QuickSight", "Glue", "Redshift"],
    },
    {
      category: "Machine Learning",
      services: ["SageMaker", "Rekognition", "Comprehend", "Polly", "Lex"],
    },
  ],
  azure: [
    {
      category: "Compute",
      services: [
        "Virtual-Machine",
        "App-Services",
        "App-Service-Plans",
        "Container-Instances",
        "Container-Registries",
        "Kubernetes-Services",
        "Function-Apps",
        "Azure-Spring-Apps",
        "Azure-Virtual-Desktop",
        "Batch-AI",
        "Static-Apps",
      ],
    },
    {
      category: "Storage",
      services: [
        "Storage-Accounts",
        "Blob-Block",
        "Azure-Files",
        "Azure-Fileshares",
        "Disks",
        "Storage-Queue",
        "Storage-Container",
        "Azure-NetApp-Files",
        "Data-Lake-Storage-Gen1",
        "Azure-Databox-Gateway",
      ],
    },
    {
      category: "Database",
      services: [
        "SQL-Database",
        "Azure-Cosmos-DB",
        "SQL-Managed-Instance",
        "SQL-Server",
        "Database-MySQL-Server",
        "Database-PostgreSQL-Server",
        "Database-MariaDB-Server",
        "Cache-Redis",
        "Managed-Database",
        "Azure-Data-Explorer-Clusters",
        "Instance-Pools",
      ],
    },
    {
      category: "Networking",
      services: [
        "Virtual-Networks",
        "Load-Balancers",
        "Application-Gateways",
        "CDN-Profiles",
        "Front-Door-and-CDN-Profiles",
        "ExpressRoute-Circuits",
        "DNS-Zones",
        "Traffic-Manager-Profiles",
        "Virtual-Network-Gateways",
        "Virtual-WANs",
        "Azure-Firewall-Manager",
        "Firewalls",
        "NAT",
        "Private-Link",
        "Private-Link-Service",
      ],
    },
    {
      category: "Security & Identity",
      services: [
        "Key-Vaults",
        "Entra-Domain-Services",
        "Microsoft-Defender-for-Cloud",
        "Azure-Sentinel",
        "WAF-Policies",
        "Conditional-Access",
        "Azure-Policy",
        "Managed-Identities",
        "Azure-Information-Protection",
        "Application-Security-Groups",
      ],
    },
    {
      category: "AI + ML",
      services: [
        "Cognitive-Services",
        "Bot-Services",
        "Machine-Learning",
        "ML-Studio-Workspaces",
        "Computer-Vision",
        "Speech-Services",
        "Translator-Text",
        "Form-Recognizers",
        "Anomaly-Detector",
        "Content-Moderators",
        "Personalizers",
        "Azure-Databricks",
      ],
    },
    {
      category: "Analytics",
      services: [
        "Azure-Synapse-Analytics",
        "HD-Insight-Clusters",
        "Stream-Analytics-Jobs",
        "Data-Lake-Analytics",
        "Analysis-Services",
        "Azure-Data-Catalog",
        "Data-Factories",
      ],
    },
    {
      category: "Integration & Messaging",
      services: [
        "Event-Hubs",
        "Event-Grid-Topics",
        "Event-Grid-Domains",
        "Azure-Service-Bus",
        "Logic-Apps",
        "API-Management-Services",
        "Relays",
        "App-Configuration",
      ],
    },
    {
      category: "IoT",
      services: [
        "IoT-Hub",
        "IoT-Central-Applications",
        "IoT-Edge",
        "Azure-Sphere",
        "Azure-Maps-Accounts",
        "Digital-Twins",
        "Device-Provisioning-Services",
      ],
    },
    {
      category: "DevOps & Management",
      services: [
        "Azure-DevOps",
        "DevTest-Labs",
        "Lab-Services",
        "Monitor",
        "Application-Insights",
        "Log-Analytics-Workspaces",
        "Automation-Accounts",
        "Advisor",
        "Cost-Management",
        "Alerts",
        "Blueprints",
      ],
    },
    {
      category: "Backup & Migration",
      services: [
        "Recovery-Services-Vaults",
        "Azure-Migrate",
      ],
    },
    {
      category: "Misc",
      services: [
        "Azure-Arc",
        "Azure-Lighthouse",
        "Azure-Cloud-Shell",
        "Azure-Communication-Services",
        "Azure-VMware-Solution",
        "Azure-Media-Service",
        "Azure-Video-Indexer",
        "Intune",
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

// Text formatting icons
const FORMAT_ICONS = {
  bold: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
      <path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
    </svg>
  ),
  italic: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <line x1="19" y1="4" x2="10" y2="4" />
      <line x1="14" y1="20" x2="5" y2="20" />
      <line x1="15" y1="4" x2="9" y2="20" />
    </svg>
  ),
  underline: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M6 3v7a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3" />
      <line x1="4" y1="21" x2="20" y2="21" />
    </svg>
  ),
  alignLeft: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <line x1="17" y1="10" x2="3" y2="10" />
      <line x1="21" y1="6" x2="3" y2="6" />
      <line x1="21" y1="14" x2="3" y2="14" />
      <line x1="17" y1="18" x2="3" y2="18" />
    </svg>
  ),
  alignCenter: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <line x1="18" y1="10" x2="6" y2="10" />
      <line x1="21" y1="6" x2="3" y2="6" />
      <line x1="21" y1="14" x2="3" y2="14" />
      <line x1="18" y1="18" x2="6" y2="18" />
    </svg>
  ),
  alignRight: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <line x1="21" y1="10" x2="7" y2="10" />
      <line x1="21" y1="6" x2="3" y2="6" />
      <line x1="21" y1="14" x2="3" y2="14" />
      <line x1="21" y1="18" x2="7" y2="18" />
    </svg>
  ),
};

// Get color names for tooltips
const getColorName = (color: string): string => {
  const colorNames = {
    "#3B82F6": "Blue",
    "#EF4444": "Red",
    "#10B981": "Green",
    "#F59E0B": "Orange",
    "#8B5CF6": "Purple",
    "#EC4899": "Pink",
    "#06B6D4": "Cyan",
    "#84CC16": "Lime",
    "#6B7280": "Gray",
    "#000000": "Black",
    transparent: "Transparent",
  };
  return colorNames[color as keyof typeof colorNames] || "Color";
};

// Architecture JSON to Canvas conversion
// Use relative URL when running through nginx, direct URL in dev mode
const CHATBOT_API_URL =
  typeof window !== "undefined" && window.location.port === "3000"
    ? "http://localhost:8000"
    : "";

interface ArchitectureService {
  id: string;
  name: string;
  type: string;
  category: string;
  icon: string;
  icon_url: string;
}

interface ArchitectureConnection {
  from: string;
  from_name: string;
  to: string;
  to_name: string;
  type: string;
  description: string;
}

interface ArchitectureCluster {
  id: string;
  name: string;
  services: string[];
  color: string;
}

interface ArchitectureJSON {
  metadata: {
    generated_at: string;
    description: string;
    cloud_provider: string;
    version: string;
    total_services: number;
    total_connections: number;
  };
  clusters?: ArchitectureCluster[];
  services: (ArchitectureService & { cluster?: string })[];
  connections: ArchitectureConnection[];
  diagram_url: string;
}

function MiroStyleWhiteboardContent({ studioProject }: { studioProject?: StudioProject }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  
  // Detect platform from URL path
  const platform = pathname?.includes('/enterprise-platform') ? 'enterprise_platform' : 'custom_platform';

  // Auth and API hooks
  const { user, isAuthenticated, subscription } = useAuth();
  const userEmail = user?.email || null;

  // Get current project context from localStorage - MUST be before useDesignerArchitectures
  const [currentProjectId, setCurrentProjectId] = useState<number | null>(() => {
    if (typeof window !== 'undefined') {
      const projectIdStr = localStorage.getItem('selectedProjectId');
      return projectIdStr ? Number.parseInt(projectIdStr, 10) : null;
    }
    return null;
  });
  useEffect(() => {
    const updateProjectId = () => {
      const projectIdStr = localStorage.getItem('selectedProjectId');
      setCurrentProjectId(projectIdStr ? Number.parseInt(projectIdStr, 10) : null);
    };
    
    // Initial load
    updateProjectId();
    
    // Listen for project selection events (same tab)
    window.addEventListener('projectSelected', updateProjectId);
    // Listen for storage changes (cross-tab)
    window.addEventListener('storage', (e) => {
      if (e.key === 'selectedProjectId') updateProjectId();
    });
    
    return () => {
      window.removeEventListener('projectSelected', updateProjectId);
      window.removeEventListener('storage', updateProjectId);
    };
  }, []);

  const [tenantSubscriptionTier, setTenantSubscriptionTier] = useState<string | null>(null);
  useEffect(() => {
    const fetchTenantTier = async () => {
      if (!user?.email) {
        setTenantSubscriptionTier(null);
        return;
      }
      const tenantId = localStorage.getItem('currentTenantId') || user.current_tenant_id || '';
      if (!tenantId) {
        setTenantSubscriptionTier(null);
        return;
      }
      try {
        const res = await fetch(`/api/tenants/${tenantId}?user_email=${encodeURIComponent(user.email)}`);
        if (!res.ok) return;
        const data = await res.json();
        setTenantSubscriptionTier(data?.subscription_tier || null);
      } catch {}
    };
    fetchTenantTier();
  }, [user?.email]);

  const hasActiveSubscription = subscription?.status === 'active' || (!!tenantSubscriptionTier && tenantSubscriptionTier !== 'free');
  const {
    architectures: dbArchitectures,
    loading: archLoading,
    fetchArchitectures,
    createArchitecture,
    updateArchitecture,
    deleteArchitecture,
    getVersions,
    deleteVersion,
  } = useDesignerArchitectures(userEmail, currentProjectId, platform);

  const [selectedTool, setSelectedTool] = useState("select");
  const [selectedColor, setSelectedColor] = useState("#3B82F6");
  const [selectedBorderColor, setSelectedBorderColor] = useState("#000000");
  const [fillOpacity, setFillOpacity] = useState(1);
  const [borderWidth, setBorderWidth] = useState(2);

  // Cloud Icons Sidebar States - Unified Panel
  const [activePanel, setActivePanel] = useState<"shapes" | "cloud" | null>(
    null
  );
  const [selectedProvider, setSelectedProvider] = useState<
    "aws" | "azure" | "gcp"
  >("aws");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<string[]>([
    "basic",
    "flowchart",
  ]);

  // Connection States
  const [connections, setConnections] = useState<Connection[]>([]);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionStart, setConnectionStart] = useState<string | null>(null);
  const [connectionStartPoint, setConnectionStartPoint] = useState<
    "top" | "right" | "bottom" | "left" | null
  >(null);
  const [tempConnectionEnd, setTempConnectionEnd] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [resizeHandle, setResizeHandle] = useState<string | null>(null);
  const [selectedConnection, setSelectedConnection] = useState<string | null>(
    null
  );
  // Edge style state for ReactFlow
  const [reactFlowEdgeStyle, setReactFlowEdgeStyle] = useState<{
    color?: string | undefined;
    strokeWidth?: number | undefined;
    animated?: boolean | undefined;
    type?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier' | undefined;
    markerEnd?: 'arrow' | 'arrowclosed' | 'none' | undefined;
    markerStart?: 'arrow' | 'arrowclosed' | 'none' | undefined;
    strokeDasharray?: string | undefined;
  } | undefined>(undefined);
  // Shape style state for ReactFlow
  const [reactFlowShapeStyle, setReactFlowShapeStyle] = useState<{
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    fillOpacity?: number;
  } | undefined>(undefined);
  const [hoveredShape, setHoveredShape] = useState<string | null>(null);
  const [showConnectionMenu, setShowConnectionMenu] = useState(false);
  const [connectionMenuPos, setConnectionMenuPos] = useState({ x: 0, y: 0 });
  const [draggingElbowPoint, setDraggingElbowPoint] = useState<string | null>(
    null
  );
  const [draggingCurvePoint, setDraggingCurvePoint] = useState<string | null>(
    null
  );

  // File upload reference
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Ref to store current ReactFlow nodes/edges for saving
  const reactFlowDataRef = useRef<{ nodes: any[]; edges: any[] }>({ nodes: [], edges: [] });

  const [shapes, setShapes] = useState<Shape[]>([]);
  const [previewNodes, setPreviewNodes] = useState<any[] | null>(null);
  const [previewEdges, setPreviewEdges] = useState<any[] | null>(null);
  const [selectedShapes, setSelectedShapes] = useState<string[]>([]);

  // ---- Version history (undo / redo) -------------------------------------
  // Snapshots the canvas at structural commit points (Diana edits, manual
  // add/delete) so the user can step Back to the previous version and Forward
  // to the newer one. Position-only changes are ignored.
  const historyRef = useRef<{ shapes: Shape[]; connections: Connection[] }[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const isRestoringHistoryRef = useRef<boolean>(false);
  const [historyVersion, setHistoryVersion] = useState(0);

  const structuralSig = useCallback((s: Shape[], c: Connection[]) => {
    const ns = (s || []).map((x: any) => String(x?.id)).sort((a, b) => a.localeCompare(b)).join(',');
    const ne = (c || []).map((x: any) => String(x?.id)).sort((a, b) => a.localeCompare(b)).join(',');
    return `${ns}|${ne}`;
  }, []);

  const recordHistory = useCallback((s: Shape[], c: Connection[]) => {
    const snap = JSON.parse(JSON.stringify({ shapes: s || [], connections: c || [] }));
    const kept = historyRef.current.slice(0, historyIndexRef.current + 1);
    kept.push(snap);
    while (kept.length > 50) kept.shift();
    historyRef.current = kept;
    historyIndexRef.current = kept.length - 1;
    setHistoryVersion((v) => v + 1);
  }, []);

  const applyHistorySnapshot = useCallback((snap: { shapes: Shape[]; connections: Connection[] }) => {
    isRestoringHistoryRef.current = true;
    setShapes(JSON.parse(JSON.stringify(snap.shapes || [])));
    setConnections(JSON.parse(JSON.stringify(snap.connections || [])));
    setPreviewNodes(null);
    setPreviewEdges(null);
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

  useEffect(() => {
    const syncHistory = () => {
      const current = historyRef.current[historyIndexRef.current];
      const signature = structuralSig(shapes, connections);
      const currentSignature = current ? structuralSig(current.shapes, current.connections) : null;
      if (signature === currentSignature || isRestoringHistoryRef.current) {
        isRestoringHistoryRef.current = false;
        return;
      }
      recordHistory(shapes, connections);
    };

    if (studioProject) {
      syncHistory();
      return;
    }
    const timer = setTimeout(syncHistory, 350);
    return () => clearTimeout(timer);
  }, [shapes, connections, studioProject, structuralSig, recordHistory]);

  // Service config panel state (70%/30% split)
  const [serviceConfigPanel, setServiceConfigPanel] = useState<ServiceConfigState>({
    isOpen: false,
    serviceId: '',
    serviceKey: '',
    serviceName: '',
  });
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<{ x: number; y: number }[]>(
    []
  );
  const [isCreatingShape, setIsCreatingShape] = useState(false);
  const [shapeStart, setShapeStart] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  // Multi-select box states
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectionStart, setSelectionStart] = useState({ x: 0, y: 0 });
  const [selectionEnd, setSelectionEnd] = useState({ x: 0, y: 0 });

  // Live preview states for animated shape creation
  const [previewShape, setPreviewShape] = useState<Shape | null>(null);
  const [isCreatingLive, setIsCreatingLive] = useState(false);
  const [createStartPos, setCreateStartPos] = useState<{
    x: number;
    y: number;
  } | null>(null);

  // Text editing states
  const [editingText, setEditingText] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const textInputRef = useRef<HTMLTextAreaElement>(null);

  // Text formatting states
  const [currentFont, setCurrentFont] = useState("Inter");
  const [currentFontSize, setCurrentFontSize] = useState(16);
  const [currentFontWeight, setCurrentFontWeight] = useState<"normal" | "bold">(
    "normal"
  );
  const [currentFontStyle, setCurrentFontStyle] = useState<"normal" | "italic">(
    "normal"
  );
  const [currentTextDecoration, setCurrentTextDecoration] = useState<
    "none" | "underline"
  >("none");

  // Terraform config modal states
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [selectedResourceConfig, setSelectedResourceConfig] =
    useState<TerraformResource | null>(null);
  const [isEditingConfig, setIsEditingConfig] = useState(false);
  const [editedConfig, setEditedConfig] = useState<Record<string, any>>({});
  const terraformFileInputRef = useRef<HTMLInputElement>(null);
  const [currentTextAlign, setCurrentTextAlign] = useState<
    "left" | "center" | "right"
  >("left");

  // Service account and deployment states
  const [serviceAccountFile, setServiceAccountFile] = useState<File | null>(
    null
  );
  const [projectId, setProjectId] = useState<string>("");
  const [isDeploying, setIsDeploying] = useState(false);
  const [deploymentStatus, setDeploymentStatus] = useState<Record<string, any>>(
    {}
  );
  const [deploymentLogs, setDeploymentLogs] = useState<string[]>([]);
  const [deploymentAborted, setDeploymentAborted] = useState(false);
  const serviceAccountInputRef = useRef<HTMLInputElement>(null);
  const deploymentLogsRef = useRef<HTMLDivElement>(null);

  // Export states
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showImportMenu, setShowImportMenu] = useState(false);
  const importMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [showExportSelection, setShowExportSelection] = useState(false);
  const [exportSelectionFormat, setExportSelectionFormat] = useState<
    "png" | "jpg" | "svg" | "pdf"
  >("png");
  const [exportSelectionRect, setExportSelectionRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [exportSelectionStart, setExportSelectionStart] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [isExportSelecting, setIsExportSelecting] = useState(false);
  const [isExportingSelection, setIsExportingSelection] = useState(false);

  // Diana analyze request state
  const [dianaAnalyzeRequest, setDianaAnalyzeRequest] = useState<'validate' | 'suggestions' | 'score' | null>(null);
  const [isDianaPanelOpen, setIsDianaPanelOpen] = useState(false);
  const [studioView, setStudioView] = useState<StudioView>(() => {
    const view = searchParams.get('view');
    return view === 'conversation' || view === 'canvas' ? view : 'split';
  });
  const [studioContextTab, setStudioContextTab] = useState<ContextTab>('inspector');
  const [studioPrompt, setStudioPrompt] = useState<{ text: string | undefined } | null>(null);
  const [studioReview, setStudioReview] = useState(0);
  const [studioFit, setStudioFit] = useState(0);
  const [studioSavedSnapshot, setStudioSavedSnapshot] = useState('');
  const studioProjectHref = platform === 'enterprise_platform' ? '/enterprise-platform/dashboard' : '/platform/dashboard';
  const askStudioCasper = (text?: string) => {
    if (studioView === 'canvas') setStudioView('split');
    setStudioPrompt({ text });
  };
  const [isScenarioPanelOpen, setIsScenarioPanelOpen] = useState(false);

  // Library shape selection for click-to-draw
  const [selectedLibraryShape, setSelectedLibraryShape] = useState<
    string | null
  >(null);

  // Prevent hydration mismatch
  const [mounted, setMounted] = useState(false);

  // Context menu states for layer ordering
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    shapeId: string;
  } | null>(null);

  // Clipboard state for copy/paste
  const [copiedShape, setCopiedShape] = useState<Shape | null>(null);

  // Saved architectures modal state
  const [showSavedArchitectures, setShowSavedArchitectures] = useState(false);
  const [loadedVersions, setLoadedVersions] = useState<
    Record<number, ArchitectureVersion[]>
  >({});

  // Current session architecture ID - tracks which architecture we're editing (now number for DB)
  const [currentArchitectureId, setCurrentArchitectureId] = useState<
    number | null
  >(null);
  const [currentArchitectureName, setCurrentArchitectureName] =
    useState<string>("Untitled Architecture");

  // Custom modal states for Save and Clear All
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [canvasResetKey, setCanvasResetKey] = useState(0);

  // Delete/Rename confirmation modals
  const [showDeleteArchModal, setShowDeleteArchModal] = useState(false);
  const [showRenameArchModal, setShowRenameArchModal] = useState(false);
  const [showDeleteVersionModal, setShowDeleteVersionModal] = useState(false);
  const [showLoadConfirmModal, setShowLoadConfirmModal] = useState(false);
  const [selectedArchForAction, setSelectedArchForAction] = useState<any>(null);
  const [selectedVersionForAction, setSelectedVersionForAction] =
    useState<any>(null);
  const [renameInput, setRenameInput] = useState("");

  // Performance tuning parameters - adjust these for better performance
  const PERFORMANCE_CONFIG = {
    // Minimum pixel movement before updating drag position (higher = less smooth but better performance)
    // Try values: 0.5 (smooth), 1.0 (balanced), 2.0 (performance)
    DRAG_THRESHOLD: 0,
    // Throttle interval for RAF operations (lower = smoother but more CPU intensive)
    RAF_THROTTLE_MS: 16, // ~60fps
    // Maximum shapes before enabling performance mode
    MAX_SHAPES_BEFORE_PERF_MODE: 50,
    // Reduce animation quality when many shapes
    ENABLE_PERFORMANCE_MODE: false,
  };

  // Performance adjustment functions - call these to tune performance
  const adjustPerformance = {
    // For slower devices or many shapes
    enablePerformanceMode: () => {
      PERFORMANCE_CONFIG.DRAG_THRESHOLD = 2.0;
      PERFORMANCE_CONFIG.ENABLE_PERFORMANCE_MODE = true;
      console.log(
        "Performance mode enabled - less smooth but better performance"
      );
    },
    // For smooth interactions on fast devices
    enableSmoothMode: () => {
      PERFORMANCE_CONFIG.DRAG_THRESHOLD = 0.25;
      PERFORMANCE_CONFIG.ENABLE_PERFORMANCE_MODE = false;
      console.log("Smooth mode enabled - smoother but more CPU intensive");
    },
    // Balanced mode (default)
    enableBalancedMode: () => {
      PERFORMANCE_CONFIG.DRAG_THRESHOLD = 0.5;
      PERFORMANCE_CONFIG.ENABLE_PERFORMANCE_MODE = false;
      console.log(
        "Balanced mode enabled - good balance of smoothness and performance"
      );
    },
  };

  // Refs for global event listeners and throttling
  const handleMouseMoveRef = useRef<(e: React.MouseEvent) => void>(() => {});
  const handleMouseUpRef = useRef<(e: React.MouseEvent) => void>(() => {});
  const rafRef = useRef<number | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const lastMousePos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Cleanup RAF references on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
      if (dragRafRef.current) {
        cancelAnimationFrame(dragRafRef.current);
      }
    };
  }, []);

  // Handle hydration and performance mode
  useEffect(() => {
    setMounted(true);
    // Enable performance mode if too many shapes
    if (shapes.length > PERFORMANCE_CONFIG.MAX_SHAPES_BEFORE_PERF_MODE) {
      PERFORMANCE_CONFIG.ENABLE_PERFORMANCE_MODE = true;
    }

    // Expose performance controls to global scope for easy access
    (window as any).whiteboardPerformance = adjustPerformance;
  }, [shapes.length]);

  // Service config panel handlers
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
    // Update the node with the new configuration and cost
    setShapes(prev => prev.map(shape => {
      if (shape.id === serviceId) {
        return {
          ...shape,
          nodeData: {
            ...((shape as any).nodeData || {}),
            configuration: config,
            cost: cost ? Number.parseFloat(cost.totalCost.replace(/[^0-9.-]/g, '')) : undefined,
            costStatus: cost ? 'calculated' : 'not_calculated',
            costLastCalculated: cost ? new Date().toISOString() : undefined,
            shareableLink: cost?.shareableLink,
          },
        };
      }
      return shape;
    }));
    
    // Also update ReactFlow nodes via ref if needed
    if (reactFlowDataRef.current.nodes.length > 0) {
      reactFlowDataRef.current.nodes = reactFlowDataRef.current.nodes.map(node => {
        if (node.id === serviceId) {
          return {
            ...node,
            data: {
              ...node.data,
              configuration: config,
              cost: cost ? Number.parseFloat(cost.totalCost.replace(/[^0-9.-]/g, '')) : undefined,
              costStatus: cost ? 'calculated' : 'not_calculated',
              costLastCalculated: cost ? new Date().toISOString() : undefined,
            },
          };
        }
        return node;
      });
    }
    
    handleCloseServiceConfig();
  }, [handleCloseServiceConfig]);

  // Load architecture from chatbot when URL has 'conversation_id' or 'session_id' parameter
  useEffect(() => {
    const conversationId = searchParams.get("conversation_id");
    const sessionId = searchParams.get("session_id");
    if (conversationId) {
      loadArchitectureFromChatbot(conversationId);
    } else if (sessionId) {
      // session_id can also be used to load architecture
      loadArchitectureFromChatbot(sessionId);
    }
  }, [searchParams]);

  // Function to load architecture JSON and convert to canvas shapes
  const loadArchitectureFromChatbot = async (conversationId: string) => {
    try {
      console.log(`[DESIGNER] Loading architecture for id=${conversationId}`);
      // Numeric ids resolve via the conversation endpoint; session ids (e.g.
      // "session_123.456") must use the generic /architecture/{identifier}
      // endpoint which accepts both — the conversation endpoint 422s on them.
      const isNumericId = /^\d+$/.test(String(conversationId));
      const response = await fetch(
        isNumericId
          ? `${CHATBOT_API_URL}/architecture/conversation/${conversationId}?platform=${platform}`
          : `${CHATBOT_API_URL}/architecture/${conversationId}?platform=${platform}`
      );
      if (!response.ok) {
        console.error("[DESIGNER] ❌ Failed to load architecture JSON, status:", response.status);
        return;
      }

      const rawData = await response.json();
      // /architecture/{identifier} wraps the payload in { architecture: ... }
      const data = rawData?.architecture && rawData.architecture.nodes ? rawData.architecture : rawData;
      console.log("[DESIGNER] ✅ Loaded architecture:", data);
      console.log(`[DESIGNER] Data has ${data.nodes?.length || 0} nodes, ${data.edges?.length || 0} edges`);

      // Handle both formats: direct architecture object or wrapped in "architecture" key
      // The backend /architecture/{conversation_id} returns { nodes: [], edges: [], conversation_id: ... }
      // But we need to convert this node/edge format to the canvas shapes format

      // If the data has nodes/edges directly (from save_architecture endpoint)
      if (data.nodes && data.edges) {
        // Convert React Flow nodes/edges to Canvas shapes
        // This requires mapping the node types and positions

        // AWS icon mapping for Move to Canva
        const AWS_ICON_MAP: Record<string, string> = {
          'ec2': 'EC2', 'lambda': 'Lambda', 's3': 'Simple-Storage-Service', 's3_assets': 'Simple-Storage-Service',
          's3_backup': 'Simple-Storage-Service', 's3_static': 'Simple-Storage-Service', 'rds': 'RDS', 'rds_mysql': 'RDS',
          'dynamodb': 'DynamoDB', 'cloudfront': 'CloudFront', 'cloudfront_cdn': 'CloudFront',
          'elb': 'Elastic-Load-Balancing', 'alb': 'Elastic-Load-Balancing', 'application_load_balancer': 'Elastic-Load-Balancing',
          'elasticache': 'ElastiCache', 'elasticache_redis': 'ElastiCache', 'redis': 'ElastiCache',
          'waf': 'WAF', 'aws_waf': 'WAF', 'sagemaker': 'SageMaker', 'api_gateway': 'API-Gateway',
          'eks': 'EKS', 'ecs': 'ECS', 'fargate': 'Fargate', 'app_runner': 'App-Runner', 'aurora': 'Aurora',
          'sns': 'SNS', 'sqs': 'SQS', 'kinesis': 'Kinesis', 'eventbridge': 'EventBridge',
          'cloudwatch': 'CloudWatch', 'cloudtrail': 'CloudTrail', 'secrets_manager': 'Secrets-Manager',
          'kms': 'KMS', 'cognito': 'Cognito', 'route53': 'Route-53', 'vpc': 'VPC',
          'ebs': 'Elastic-Block-Store', 'ebs_primary': 'Elastic-Block-Store', 'ebs_standby': 'Elastic-Block-Store',
          'ebs_storage': 'Elastic-Block-Store', 'efs': 'EFS', 'backup': 'Backup', 'aws_backup': 'Backup',
          'sql_server': 'RDS', 'sql_server_primary': 'RDS', 'sql_server_standby': 'RDS',
          'redshift': 'Redshift', 'athena': 'Athena', 'glue': 'Glue', 'amplify': 'Amplify',
        };
        // Azure icon mapping for Move to Canva
        const AZURE_ICON_MAP: Record<string, string> = {
          'azure_monitor': '00001-icon-service-Monitor', 'azure_log_analytics': '00009-icon-service-Log-Analytics-Workspaces',
          'azure_app_insights': '00012-icon-service-Application-Insights', 'application_insights': '00012-icon-service-Application-Insights',
          'azure_cdn': '00056-icon-service-CDN-Profiles', 'azure_front_door': '00056-icon-service-CDN-Profiles',
          'azure_app_service': '00046-icon-service-App-Service-Plans', 'app_service': '00046-icon-service-App-Service-Plans',
          'azure_container_apps': '00046-icon-service-App-Service-Plans', 'container_apps': '00046-icon-service-App-Service-Plans',
          'azure_functions': '10363-icon-service-Logic-Apps-Custom-Connector', 'functions': '10363-icon-service-Logic-Apps-Custom-Connector',
          'azure_vm': '00327-icon-service-Azure-Virtual-Desktop', 'virtual_machines': '00327-icon-service-Azure-Virtual-Desktop',
          'azure_sql': '10130-icon-service-SQL-Database', 'sql_database': '10130-icon-service-SQL-Database',
          'azure_synapse': '00036-icon-service-SQL-Data-Warehouses', 'synapse_analytics': '00036-icon-service-SQL-Data-Warehouses',
          'azure_event_hub': '00039-icon-service-Event-Hubs', 'event_hubs': '00039-icon-service-Event-Hubs',
          'azure_service_bus': '10836-icon-service-Azure-Service-Bus', 'service_bus': '10836-icon-service-Azure-Service-Bus',
          'azure_ml': '10166-icon-service-Machine-Learning', 'azure_databricks': '10787-icon-service-Azure-Databricks',
          'azure_key_vault': '10245-icon-service-Key-Vaults', 'key_vault': '10245-icon-service-Key-Vaults',
          'azure_ad': '10222-icon-service-Entra-Domain-Services', 'entra_id': '10222-icon-service-Entra-Domain-Services',
          'blob_storage': '10780-icon-service-Blob-Block', 'azure_blob': '10780-icon-service-Blob-Block',
          'azure_files': '10838-icon-service-Storage-Azure-Files', 'azure_storage': '10839-icon-service-Storage-Container',
          'azure_cache': '10137-icon-service-Cache-Redis', 'azure_redis': '10137-icon-service-Cache-Redis',
          'cosmos_db': '10121-icon-service-Azure-Cosmos-DB', 'azure_cosmos_db': '10121-icon-service-Azure-Cosmos-DB',
          'azure_mysql': '10122-icon-service-Azure-Database-MySQL-Server', 'azure_postgresql': '10131-icon-service-Azure-Database-PostgreSQL-Server',
          'aks': '00329-icon-service-Application-Group', 'azure_kubernetes': '00329-icon-service-Application-Group',
          'azure_api_management': '00025-icon-service-Service-Providers', 'api_management': '00025-icon-service-Service-Providers',
          'azure_data_factory': '10126-icon-service-Data-Factories', 'azure_devops': '10261-icon-service-Azure-DevOps',
        };

        // ========== USE DIANA'S EXACT LAYOUT FUNCTIONS ==========
        // Step 1: Convert backend nodes to ReactFlow Node format for Diana's layout
        const reactFlowNodes: Node[] = data.nodes.map((node: any, index: number) => {
          const serviceKey = node.data?.key || node.data?.serviceKey || node.id || `service_${index}`;
          const provider = node.data?.provider || "gcp";
          const isExternal = node.data?.isExternal || provider === "external";
          const lowerKey = (serviceKey || '').toLowerCase().replace(/-/g, '_');
          
          // Determine icon path using extractBaseServiceKey for proper mapping
          let iconPath: string;
          if (isExternal) {
            iconPath = `/logo-cloud/logos/${serviceKey}.svg`;
          } else if (provider === "aws") {
            const awsIcon = AWS_ICON_MAP[lowerKey] || AWS_ICON_MAP[serviceKey] || 'EC2';
            iconPath = `/logo-cloud/aws/${awsIcon}.svg`;
          } else if (provider === "azure") {
            const azureIcon = AZURE_ICON_MAP[lowerKey] || AZURE_ICON_MAP[serviceKey] || '00046-icon-service-App-Service-Plans';
            iconPath = `/logo-cloud/azure/${azureIcon}.svg`;
          } else {
            // GCP - use extractBaseServiceKey for proper icon resolution
            const mappedKey = extractBaseServiceKey(serviceKey);
            iconPath = `/logo-cloud/gcp_svg/${mappedKey}.svg`;
          }
          
          const metadata = getAnyServiceMetadata(serviceKey, provider);
          const category = node.data?.cluster || node.data?.category || metadata?.category || "General";
          
          return {
            id: node.id || `node_${index}`,
            type: 'designerService', // Casper's node type
            position: node.position || { x: 0, y: 0 },
            data: {
              ...node.data,
              key: serviceKey,
              label: node.data?.label || serviceKey,
              provider: isExternal ? "external" : provider,
              iconPath: iconPath,
              category: category,
              metadata: metadata || null,
              compliance: node.data?.compliance || metadata?.compliance || [],
              costTier: node.data?.costTier || (metadata as any)?.costTier || null,
            },
          };
        });

        // Step 2: Convert backend edges to ReactFlow Edge format
        const reactFlowEdges: Edge[] = (data.edges || []).map((edge: any, idx: number) => ({
          id: edge.id || `edge_${idx}`,
          source: String(edge.source || edge.from || ''),
          target: String(edge.target || edge.to || ''),
          label: edge.label || edge.data?.label || '',
          type: 'smoothstep',
          animated: false,
          style: { strokeWidth: 2, stroke: '#4A90D9', strokeDasharray: '6 4' },
        })).filter((e: Edge) => e.source && e.target);

        // Step 3: Apply Diana's EXACT hierarchical layout algorithm
        const { nodes: layoutedNodes, edges: layoutedEdges } = calculateHierarchicalLayout(
          reactFlowNodes,
          reactFlowEdges
        );

        // Step 4: Apply Diana's EXACT edge anchor assignment
        const anchoredEdges = assignEdgeAnchors(layoutedNodes, layoutedEdges);

        console.log('[DESIGNER] Diana layout applied:', layoutedNodes.length, 'nodes,', anchoredEdges.length, 'edges');

        // Step 5: Convert layouted ReactFlow nodes back to Shape format for canvas
        const newShapes: Shape[] = layoutedNodes.map((node: Node) => {
          const nodeData = node.data as any;
          return {
            id: node.id,
            type: "cloud-icon" as const,
            x: node.position.x,
            y: node.position.y,
            width: (node as any).width || 80,
            height: (node as any).height || 80,
            color: "#ffffff",
            cloudIcon: {
              provider: nodeData?.provider || "gcp",
              name: nodeData?.label || nodeData?.key || node.id,
              path: nodeData?.iconPath || `/logo-cloud/gcp_svg/cloud_generic.svg`,
              category: nodeData?.category || "General",
              metadata: nodeData?.metadata || null,
              compliance: nodeData?.compliance || [],
              costTier: nodeData?.costTier || null,
            },
            text: nodeData?.label || nodeData?.key || node.id,
            nodeData: nodeData,
          };
        }).filter((shape: Shape) => shape && shape.id);

        // Step 6: Convert layouted edges back to Connection format (preserve ReactFlow handles)
        const newConnections: Connection[] = anchoredEdges
          .map((edge: Edge) => {
            const rfType = String((edge as any).type || 'smoothstep');
            const edgeStyle = (edge as any).style || { strokeWidth: 2, stroke: '#4A90D9', strokeDasharray: '6 4' };
            const fromPoint = (edge.sourceHandle?.includes('right') ? 'right' :
              edge.sourceHandle?.includes('left') ? 'left' :
              edge.sourceHandle?.includes('top') ? 'top' :
              edge.sourceHandle?.includes('bottom') ? 'bottom' : 'right') as "top" | "right" | "bottom" | "left";
            const toPoint = (edge.targetHandle?.includes('left') ? 'left' :
              edge.targetHandle?.includes('right') ? 'right' :
              edge.targetHandle?.includes('top') ? 'top' :
              edge.targetHandle?.includes('bottom') ? 'bottom' : 'left') as "top" | "right" | "bottom" | "left";

            return {
              id: String(edge.id),
              from: String(edge.source),
              to: String(edge.target),
              source: String(edge.source),
              target: String(edge.target),
              sourceHandle: (edge as any).sourceHandle ?? null,
              targetHandle: (edge as any).targetHandle ?? null,
              rfType,
              label: String((edge as any).label || ''),
              type: "elbow" as const,
              style: edgeStyle,
              color: "#4A90D9",
              width: 2,
              startMarker: "none" as const,
              endMarker: "arrow" as const,
              animated: false,
              markerEnd: (edge as any).markerEnd,
              markerStart: (edge as any).markerStart,
              data: (edge as any).data || { label: String((edge as any).label || '') },
              fromPoint,
              toPoint,
            };
          })
          .filter((conn: Connection) => conn.from && conn.to);

        setShapes(newShapes);
        setConnections(newConnections);

        // Center the view on the layout
        if (newShapes.length > 0) {
          const minX = Math.min(...newShapes.map(s => s.x));
          const minY = Math.min(...newShapes.map(s => s.y));
          setPan({ x: -minX + 100, y: -minY + 100 });
          setZoom(0.8);
        }

        return;
      }

      // Fallback for legacy format (if any)
      const architecture: ArchitectureJSON = data.architecture || data;

      // Convert architecture to canvas shapes
      const newShapes: Shape[] = [];
      const newConnections: Connection[] = [];
      const serviceIdMap: Record<string, string> = {};

      // Build dependency graph to determine levels
      const services = architecture.services;
      const connections = architecture.connections;

      // Calculate incoming connections for each service
      const incomingCount: Record<string, number> = {};
      const outgoingTo: Record<string, string[]> = {};

      services.forEach(s => {
        incomingCount[s.id] = 0;
        outgoingTo[s.id] = [];
      });

      connections.forEach(conn => {
        if (incomingCount[conn.to] !== undefined) {
          incomingCount[conn.to]++;
        }
        if (outgoingTo[conn.from]) {
          outgoingTo[conn.from].push(conn.to);
        }
      });

      // Assign levels using topological sort (BFS)
      const levels: Record<string, number> = {};
      const queue: string[] = [];

      // Start with nodes that have no incoming connections
      services.forEach(s => {
        if (incomingCount[s.id] === 0) {
          queue.push(s.id);
          levels[s.id] = 0;
        }
      });

      // BFS to assign levels
      while (queue.length > 0) {
        const current = queue.shift()!;
        const currentLevel = levels[current];

        outgoingTo[current]?.forEach(target => {
          if (
            levels[target] === undefined ||
            levels[target] < currentLevel + 1
          ) {
            levels[target] = currentLevel + 1;
          }
          incomingCount[target]--;
          if (incomingCount[target] === 0) {
            queue.push(target);
          }
        });
      }

      // Handle any remaining nodes (cycles or disconnected)
      services.forEach(s => {
        if (levels[s.id] === undefined) {
          levels[s.id] = 0;
        }
      });

      // Group services by level
      const levelGroups: Record<number, typeof services> = {};
      services.forEach(s => {
        const level = levels[s.id];
        if (!levelGroups[level]) {
          levelGroups[level] = [];
        }
        levelGroups[level].push(s);
      });

      // Layout parameters - flow-based like chatbot diagram
      const startX = 120;
      const startY = 100;
      const spacingX = 180; // Horizontal spacing between levels
      const spacingY = 140; // Vertical spacing within level
      const iconSize = 70;

      // Position services based on their level (left to right flow)
      const sortedLevels = Object.keys(levelGroups)
        .map(Number)
        .sort((a, b) => a - b);

      sortedLevels.forEach(level => {
        const servicesInLevel = levelGroups[level];
        const levelX = startX + level * spacingX;

        // Center services vertically within their level
        const totalHeight = (servicesInLevel.length - 1) * spacingY;
        const startYForLevel = startY + (400 - totalHeight) / 2; // Center in ~400px height

        servicesInLevel.forEach((service, indexInLevel) => {
          const shapeId = `arch_${service.id}_${Date.now()}_${Math.random()
            .toString(36)
            .substr(2, 9)}`;
          serviceIdMap[service.id] = shapeId;

          const shape: Shape = {
            id: shapeId,
            type: "cloud-icon" as const,
            x: levelX,
            y: startYForLevel + indexInLevel * spacingY,
            width: iconSize,
            height: iconSize,
            color: "transparent",
            text: "", // No duplicate text - icon already has label
            fontSize: 11,
            fontFamily: "Inter",
            cloudIcon: {
              provider: "gcp",
              name: service.icon
                ? service.icon.replace(".png", "")
                : service.name.toLowerCase().replace(/\s+/g, "-"),
              path: service.icon
                ? `/logo-cloud/gcp/${service.icon}`
                : `/logo-cloud/gcp/${service.name
                    .toLowerCase()
                    .replace(/\s+/g, "-")}.png`,
              category: service.category || "compute",
            },
          };

          newShapes.push(shape);
        });
      });

      // Create connections with smart routing
      connections.forEach((conn, index) => {
        const fromShapeId = serviceIdMap[conn.from];
        const toShapeId = serviceIdMap[conn.to];

        if (fromShapeId && toShapeId) {
          const fromShape = newShapes.find(s => s.id === fromShapeId);
          const toShape = newShapes.find(s => s.id === toShapeId);

          // Determine connection points based on relative positions
          let fromPoint: "top" | "right" | "bottom" | "left" = "right";
          let toPoint: "top" | "right" | "bottom" | "left" = "left";

          if (fromShape && toShape) {
            const dx = toShape.x - fromShape.x;
            const dy = toShape.y - fromShape.y;

            if (Math.abs(dx) > Math.abs(dy)) {
              // Horizontal connection
              fromPoint = dx > 0 ? "right" : "left";
              toPoint = dx > 0 ? "left" : "right";
            } else {
              // Vertical connection
              fromPoint = dy > 0 ? "bottom" : "top";
              toPoint = dy > 0 ? "top" : "bottom";
            }
          }

          // Use elbow arrows with smart routing
          // For connections going down-right or up-right, adjust connection points
          if (fromShape && toShape) {
            const dx = toShape.x - fromShape.x;
            const dy = toShape.y - fromShape.y;

            // Smart elbow routing: go right first, then up/down
            if (dx > 0) {
              fromPoint = "right";
              toPoint = dy > 30 ? "top" : dy < -30 ? "bottom" : "left";
            } else if (dx < 0) {
              fromPoint = "left";
              toPoint = dy > 30 ? "top" : dy < -30 ? "bottom" : "right";
            }
          }

          // Calculate unique elbow offset based on connection index to spread lines
          const baseOffset = 0.5;
          const offsetVariation = ((index % 5) - 2) * 0.08; // -0.16 to +0.16
          const elbowOffset = baseOffset + offsetVariation;

          const connection: Connection = {
            id: `conn_${index}_${Date.now()}`,
            from: fromShapeId,
            to: toShapeId,
            fromPoint,
            toPoint,
            type: "elbow", // Use elbow arrows
            style: "solid",
            color: "#4285F4", // Google Blue
            width: 2,
            startMarker: "none",
            endMarker: "open-arrow", // Open arrow head like chatbot
            elbowOffset,
          };

          newConnections.push(connection);
        }
      });

      // Create cluster boxes if clusters exist in architecture
      if (architecture.clusters && architecture.clusters.length > 0) {
        const clusterShapes: Shape[] = [];

        // Group shapes by cluster
        const shapesByCluster: Record<string, Shape[]> = {};
        newShapes.forEach(shape => {
          const service = services.find(s => shape.id.includes(s.id));
          if (service && service.cluster) {
            if (!shapesByCluster[service.cluster]) {
              shapesByCluster[service.cluster] = [];
            }
            shapesByCluster[service.cluster].push(shape);
          }
        });

        // Create cluster background boxes
        architecture.clusters.forEach(
          (cluster: {
            id: string;
            name: string;
            services: string[];
            color: string;
          }) => {
            const clusterServices = shapesByCluster[cluster.name] || [];
            if (clusterServices.length === 0) return;

            // Calculate bounding box for cluster
            const padding = 30;
            const labelHeight = 25;
            const minX = Math.min(...clusterServices.map(s => s.x)) - padding;
            const minY =
              Math.min(...clusterServices.map(s => s.y)) -
              padding -
              labelHeight;
            const maxX =
              Math.max(...clusterServices.map(s => s.x + s.width)) + padding;
            const maxY =
              Math.max(...clusterServices.map(s => s.y + s.height)) +
              padding +
              20;

            const clusterShape: Shape = {
              id: `cluster_${cluster.id}_${Date.now()}`,
              type: "rectangle",
              x: minX,
              y: minY,
              width: maxX - minX,
              height: maxY - minY,
              color: cluster.color || "#FEF3C7",
              borderColor:
                cluster.color === "#FCE7F3"
                  ? "#EC4899"
                  : cluster.color === "#DBEAFE"
                  ? "#3B82F6"
                  : cluster.color === "#D1FAE5"
                  ? "#10B981"
                  : "#F59E0B",
              borderWidth: 2,
              text: cluster.name,
              fontSize: 11,
              fontFamily: "Inter",
              fillOpacity: 0.3,
            };

            clusterShapes.push(clusterShape);
          }
        );

        // Add clusters first (so they're behind), then services
        setShapes([...clusterShapes, ...newShapes]);
      } else {
        setShapes(newShapes);
      }
      
      setConnections(newConnections);
      setSelectedTool("select");
    } catch (error) {
      console.error("[DESIGNER] ❌ Error loading architecture from chatbot:", error);
    }
  };

  const openExportSelection = useCallback(
    (format: "png" | "jpg" | "svg" | "pdf") => {
      setShowExportMenu(false);
      setExportSelectionFormat(format);
      setShowExportSelection(true);
      setExportSelectionRect(null);
      setExportSelectionStart(null);
      setIsExportSelecting(false);
    },
    []
  );

  const closeExportSelection = useCallback(() => {
    setShowExportSelection(false);
    setExportSelectionRect(null);
    setExportSelectionStart(null);
    setIsExportSelecting(false);
  }, []);

  const onExportSelectionMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      setIsExportSelecting(true);
      setExportSelectionStart({ x: e.clientX, y: e.clientY });
      setExportSelectionRect({ left: e.clientX, top: e.clientY, width: 0, height: 0 });
    },
    []
  );

  const onExportSelectionMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!isExportSelecting || !exportSelectionStart) return;
      const left = Math.min(exportSelectionStart.x, e.clientX);
      const top = Math.min(exportSelectionStart.y, e.clientY);
      const width = Math.abs(e.clientX - exportSelectionStart.x);
      const height = Math.abs(e.clientY - exportSelectionStart.y);
      setExportSelectionRect({ left, top, width, height });
    },
    [isExportSelecting, exportSelectionStart]
  );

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
          alert("Canvas not found. Please try again.");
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

        // 1x1 transparent pixel as fallback for broken images
        const TRANSPARENT_PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

        // Build a map of image src -> dataURL before cloning
        const imageDataUrlMap = new Map<string, string>();
        const images = exportNode.querySelectorAll('img');
        await Promise.all(Array.from(images).map((img) => {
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
        }));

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
            // Replace image srcs in cloned DOM with pre-loaded data URLs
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
          link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
        };

        const downloadDataUrl = async (dataUrl: string, filename: string) => {
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          downloadBlob(blob, filename);
        };

        const cropRaster = async (dataUrl: string, mime: "image/png" | "image/jpeg", cropArea: typeof crop) => {
          if (!cropArea) return dataUrl;
          const img = document.createElement('img');
          img.src = dataUrl;
          await new Promise<void>((resolve) => {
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

          return canvas.toDataURL(mime, mime === "image/jpeg" ? 0.95 : 1);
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

        if (format === "svg") {
          const svgUrl = await htmlToImage.toSvg(exportNode, { backgroundColor: '#F3F4F6', ...htmlToImageOptions });
          const outSvgUrl = cropSvg(svgUrl, crop);
          await downloadDataUrl(outSvgUrl, `architecture-${Date.now()}.svg`);
          return;
        }

        if (format === "pdf") {
          // Use toCanvas for more reliable export
          const canvas = await htmlToImage.toCanvas(exportNode, { backgroundColor: '#ffffff', pixelRatio, ...htmlToImageOptions });
          const pngUrl = canvas.toDataURL('image/png', 1);
          const croppedPngUrl = await cropRaster(pngUrl, "image/png", crop);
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

        if (format === "jpg") {
          // Use toCanvas for more reliable export, then convert to jpeg
          const canvas = await htmlToImage.toCanvas(exportNode, { backgroundColor: '#ffffff', pixelRatio, ...htmlToImageOptions });
          const jpgUrl = canvas.toDataURL('image/jpeg', 0.95);
          const out = await cropRaster(jpgUrl, "image/jpeg", crop);
          await downloadDataUrl(out, `architecture-${Date.now()}.jpg`);
          return;
        }

        // Use toCanvas for more reliable export, then convert to png
        const canvas = await htmlToImage.toCanvas(exportNode, { backgroundColor: '#F3F4F6', pixelRatio, ...htmlToImageOptions });
        const pngUrl = canvas.toDataURL('image/png', 1);
        const out = await cropRaster(pngUrl, "image/png", crop);
        await downloadDataUrl(out, `architecture-${Date.now()}.png`);
      } catch (error) {
        console.error('Export failed:', error);
        // Handle Event objects from image onerror
        let msg = 'Unknown error';
        if (error instanceof Error) {
          msg = error.message;
        } else if (error instanceof Event) {
          msg = 'Failed to load images. Try again or use a smaller selection.';
        } else {
          msg = String(error);
        }
        alert(`Export failed. ${msg}`);
      }
    },
    []
  );

  const canvasRef = useRef<HTMLDivElement>(null);

  // Focus text input when editing starts
  useEffect(() => {
    if (editingText && textInputRef.current) {
      // Use immediate focus with requestAnimationFrame for better timing
      requestAnimationFrame(() => {
        if (textInputRef.current) {
          textInputRef.current.focus();
          textInputRef.current.select();
        }
      });
    }
  }, [editingText]);

  // Delete selected shapes
  const deleteSelected = useCallback(() => {
    if (selectedShapes.length > 0) {
      setShapes(prev => prev.filter(s => !selectedShapes.includes(s.id)));
      setSelectedShapes([]);
    }
  }, [selectedShapes]);

  // Smooth keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;

      const tool = TOOLS.find(
        t => t.hotkey.toLowerCase() === e.key.toLowerCase()
      );
      if (tool) {
        e.preventDefault();
        setSelectedTool(tool.id);
      }

      if (e.key === "Delete" && selectedShapes.length > 0) {
        deleteSelected();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedShapes, deleteSelected]);

  const getMousePosition = useCallback((e: React.MouseEvent) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    // Simplified calculation - elements can be positioned anywhere without grid constraints
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }, []);

  // Memoize getMousePosition to prevent unnecessary recalculations
  const getMousePositionMemo = useCallback(getMousePosition, []);

  // Double click handler for text editing
  const handleDoubleClick = useCallback(
    (shapeId: string) => {
      const shape = shapes.find(s => s.id === shapeId);
      if (shape && (shape.type === "text" || shape.type === "sticky")) {
        setEditingText(shapeId);
        setEditingValue(shape.text || "");

        // Load current formatting from shape
        setCurrentFont(shape.fontFamily || "Inter");
        setCurrentFontSize(shape.fontSize || 16);
        setCurrentFontWeight(shape.fontWeight || "normal");
        setCurrentFontStyle(shape.fontStyle || "normal");
        setCurrentTextDecoration(shape.textDecoration || "none");
        setCurrentTextAlign(shape.textAlign || "left");
      }
    },
    [shapes]
  );

  // Apply text formatting to current shape
  const applyTextFormatting = useCallback(
    (updates: Partial<Shape>) => {
      if (editingText) {
        setShapes(prev =>
          prev.map(shape =>
            shape.id === editingText ? { ...shape, ...updates } : shape
          )
        );
      }
    },
    [editingText]
  );

  // Apply color to selected shapes
  const applyColorToSelected = useCallback(
    (color: string) => {
      if (selectedShapes.length > 0) {
        setShapes(prev =>
          prev.map(shape =>
            selectedShapes.includes(shape.id)
              ? {
                  ...shape,
                  color,
                  fillOpacity:
                    color === "transparent" ? 0 : shape.fillOpacity ?? 1,
                }
              : shape
          )
        );
      }
    },
    [selectedShapes]
  );

  // Apply border color to selected shapes
  const applyBorderColorToSelected = useCallback(
    (borderColor: string) => {
      if (selectedShapes.length > 0) {
        setShapes(prev =>
          prev.map(shape =>
            selectedShapes.includes(shape.id)
              ? { ...shape, borderColor, borderWidth: borderWidth || 2 }
              : shape
          )
        );
      }
    },
    [selectedShapes, borderWidth]
  );

  // Layer ordering functions
  const bringToFront = useCallback((shapeId: string) => {
    setShapes(prev => {
      const shapeIndex = prev.findIndex(s => s.id === shapeId);
      if (shapeIndex === -1 || shapeIndex === prev.length - 1) return prev;

      const newShapes = [...prev];
      const shape = newShapes[shapeIndex];
      if (!shape) return prev;

      newShapes.splice(shapeIndex, 1);
      newShapes.push(shape);
      return newShapes;
    });
  }, []);

  const sendToBack = useCallback((shapeId: string) => {
    setShapes(prev => {
      const shapeIndex = prev.findIndex(s => s.id === shapeId);
      if (shapeIndex === -1) return prev;
      if (shapeIndex === 0) return prev; // Already at back

      const newShapes = [...prev];
      const shape = newShapes[shapeIndex];
      if (!shape) return prev;

      newShapes.splice(shapeIndex, 1);
      newShapes.unshift(shape);
      return newShapes;
    });
  }, []);

  const bringForward = useCallback((shapeId: string) => {
    setShapes(prev => {
      const shapeIndex = prev.findIndex(s => s.id === shapeId);
      if (shapeIndex === -1) return prev;
      if (shapeIndex === prev.length - 1) return prev; // Already at front

      const newShapes = [...prev];
      const shape = newShapes[shapeIndex];
      if (!shape) return prev;

      newShapes.splice(shapeIndex, 1);
      newShapes.splice(shapeIndex + 1, 0, shape);
      return newShapes;
    });
  }, []);

  const sendBackward = useCallback((shapeId: string) => {
    setShapes(prev => {
      const shapeIndex = prev.findIndex(s => s.id === shapeId);
      if (shapeIndex === -1) return prev;
      if (shapeIndex === 0) return prev; // Already at back

      const newShapes = [...prev];
      const shape = newShapes[shapeIndex];
      if (!shape) return prev;

      newShapes.splice(shapeIndex, 1);
      newShapes.splice(shapeIndex - 1, 0, shape);
      return newShapes;
    });
  }, []);

  // Save text edit
  const saveTextEdit = useCallback(() => {
    if (editingText) {
      setShapes(prev =>
        prev.map(shape =>
          shape.id === editingText
            ? {
                ...shape,
                text: editingValue || "Empty text",
                fontFamily: currentFont,
                fontSize: currentFontSize,
                fontWeight: currentFontWeight,
                fontStyle: currentFontStyle,
                textDecoration: currentTextDecoration,
                textAlign: currentTextAlign,
              }
            : shape
        )
      );
      setEditingText(null);
      setEditingValue("");

      // Switch back to select tool after saving text
      setSelectedTool("select");
    }
  }, [
    editingText,
    editingValue,
    currentFont,
    currentFontSize,
    currentFontWeight,
    currentFontStyle,
    currentTextDecoration,
    currentTextAlign,
    selectedTool,
  ]);

  // Align selected shapes
  const alignSelectedShapes = useCallback(
    (alignment: "left" | "center" | "right" | "top" | "middle" | "bottom") => {
      if (selectedShapes.length < 2) return;

      const selectedShapeObjs = shapes.filter(s =>
        selectedShapes.includes(s.id)
      );
      if (selectedShapeObjs.length === 0) return;

      // Calculate bounds
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      selectedShapeObjs.forEach(s => {
        minX = Math.min(minX, s.x);
        maxX = Math.max(maxX, s.x + s.width);
        minY = Math.min(minY, s.y);
        maxY = Math.max(maxY, s.y + s.height);
      });

      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;

      const newShapes = shapes.map(s => {
        if (!selectedShapes.includes(s.id)) return s;

        let newX = s.x;
        let newY = s.y;

        switch (alignment) {
          case "left":
            newX = minX;
            break;
          case "center":
            newX = centerX - s.width / 2;
            break;
          case "right":
            newX = maxX - s.width;
            break;
          case "top":
            newY = minY;
            break;
          case "middle":
            newY = centerY - s.height / 2;
            break;
          case "bottom":
            newY = maxY - s.height;
            break;
        }

        return { ...s, x: newX, y: newY };
      });

      setShapes(newShapes);
    },
    [selectedShapes, shapes]
  );

  // Handle Enter key to save text
  const handleTextKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        saveTextEdit();
      } else if (e.key === "Escape") {
        setEditingText(null);
        setEditingValue("");
      }
    },
    [saveTextEdit]
  );

  // Cancel connection
  const cancelConnection = useCallback(() => {
    setIsConnecting(false);
    setConnectionStart(null);
    setTempConnectionEnd(null);
  }, []);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      // Cancel connection if clicking on canvas while connecting
      if (isConnecting) {
        cancelConnection();
        return;
      }

      // Deselect connection when clicking on canvas
      if (selectedConnection) {
        setSelectedConnection(null);
      }

      // Don't handle mouse events while editing text, unless clicking on the textarea itself or using text tool
      if (
        editingText &&
        e.target instanceof Element &&
        !e.target.closest("textarea") &&
        selectedTool !== "text"
      ) {
        return;
      }

      const pos = getMousePositionMemo(e);

      // Check if a library shape is selected for drawing
      if (selectedLibraryShape) {
        const libraryShape = SHAPE_LIBRARY.find(
          s => s.id === selectedLibraryShape
        );
        if (libraryShape) {
          // Start live preview creation for library shape
          setIsCreatingLive(true);
          setCreateStartPos(pos);
          setIsCreatingShape(true);
          setShapeStart(pos);

          // Create initial preview shape
          const previewShapeData: Shape = {
            id: "preview",
            type: libraryShape.type as Shape["type"],
            specificShapeId: libraryShape.id,
            x: pos.x,
            y: pos.y,
            width: 0,
            height: 0,
            color: selectedColor,
            borderColor: selectedBorderColor,
            borderWidth: borderWidth,
            fillOpacity: fillOpacity,
          };
          setPreviewShape(previewShapeData);
          return;
        }
      }

      // Check if clicking on a shape for selection/dragging
      const clickedShape = shapes.find(
        shape =>
          pos.x >= shape.x &&
          pos.x <= shape.x + shape.width &&
          pos.y >= shape.y &&
          pos.y <= shape.y + shape.height
      );

      // Only allow dragging when select tool is active, not resizing, and not connecting
      if (
        selectedTool === "select" &&
        clickedShape &&
        !isResizing &&
        !isConnecting
      ) {
        // If clicking on an already selected shape, keep the multi-selection for group drag
        // Otherwise, select only the clicked shape
        if (!selectedShapes.includes(clickedShape.id)) {
          setSelectedShapes([clickedShape.id]);
        }
        setIsDragging(true);
        setDragStart(pos);
        setDragOffset({ x: 0, y: 0 }); // Reset drag offset for clean start
        return;
      }

      if (selectedTool === "pen") {
        setIsDrawing(true);
        setCurrentPath([pos]);
      } else if (selectedTool === "text") {
        // Check if clicking on existing text shape for editing
        const clickedTextShape = shapes.find(
          s =>
            s.type === "text" &&
            pos.x >= s.x &&
            pos.x <= s.x + s.width &&
            pos.y >= s.y &&
            pos.y <= s.y + s.height
        );

        if (clickedTextShape) {
          // Double-click on existing text to edit
          if (editingText === clickedTextShape.id) {
            // Already editing, do nothing
            return;
          }
          // Start editing existing text
          setEditingText(clickedTextShape.id);
          setEditingValue(clickedTextShape.text || "");
          setSelectedShapes([clickedTextShape.id]);
        } else {
          // Create new text on click
          if (editingText) {
            saveTextEdit();
          }

          const newTextShape: Shape = {
            id: `text-${Date.now()}`,
            type: "text",
            x: pos.x,
            y: pos.y,
            width: 200,
            height: 40,
            color: selectedColor,
            text: "",
            fontSize: currentFontSize,
            fontFamily: currentFont,
            fontWeight: currentFontWeight,
            fontStyle: currentFontStyle,
            textDecoration: currentTextDecoration,
            textAlign: currentTextAlign,
            borderColor: selectedBorderColor,
            borderWidth: borderWidth,
            fillOpacity: fillOpacity,
          };
          setShapes(prev => [...prev, newTextShape]);
          setSelectedShapes([newTextShape.id]);

          // Start editing immediately
          setEditingText(newTextShape.id);
          setEditingValue("");

          // Deactivate text tool after editing starts (longer delay for focus)
          setTimeout(() => {
            setSelectedTool("select");
          }, 300);
        }
      } else if (
        ["rectangle", "circle", "sticky", "arrow"].includes(selectedTool)
      ) {
        // Start live preview creation
        setIsCreatingLive(true);
        setCreateStartPos(pos);
        setIsCreatingShape(true);
        setShapeStart(pos);

        // Create initial preview shape
        const previewShapeData: Shape = {
          id: "preview",
          type: selectedTool as Shape["type"],
          x: pos.x,
          y: pos.y,
          width: 0,
          height: 0,
          color: selectedColor,
          text:
            selectedTool === "text"
              ? "Text"
              : selectedTool === "sticky"
              ? "Sticky Note"
              : "",
          fontSize: 16,
        };
        setPreviewShape(previewShapeData);
      } else if (selectedTool === "select") {
        // Start selection box for multi-select
        setIsSelecting(true);
        setSelectionStart(pos);
        setSelectionEnd(pos);
        setSelectedShapes([]);
      }
    },
    [
      selectedTool,
      selectedLibraryShape,
      getMousePositionMemo,
      shapes,
      selectedColor,
      editingText,
      saveTextEdit,
      currentFontSize,
      currentFont,
      currentFontWeight,
      currentFontStyle,
      currentTextDecoration,
      currentTextAlign,
      selectedBorderColor,
      borderWidth,
      fillOpacity,
      showConnectionMenu,
    ]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      // Store current mouse position for throttled operations
      const pos = getMousePositionMemo(e);
      lastMousePos.current = pos;

      // Handle dragging elbow control point
      if (draggingElbowPoint) {
        const connection = connections.find(c => c.id === draggingElbowPoint);
        if (connection) {
          const borderPoints = getBorderPoint(
            connection.from,
            connection.to,
            connection.fromPoint,
            connection.toPoint,
            connection.fromPointIndex,
            connection.toPointIndex
          );
          const { from, to } = borderPoints;

          // Calculate new offset based on mouse X position
          const totalWidth = to.x - from.x;
          if (totalWidth !== 0) {
            const newOffset = Math.max(
              0,
              Math.min(1, (pos.x - from.x) / totalWidth)
            );
            updateConnection(draggingElbowPoint, { elbowOffset: newOffset });
          }
        }
        return;
      }

      // Handle dragging curve control point
      if (draggingCurvePoint) {
        // Simply update the control point to the mouse position
        updateConnection(draggingCurvePoint, {
          curveControlPoint: { x: pos.x, y: pos.y },
        });
        return;
      }

      // Direct resize operations - update shape sizes in real-time (no throttling)
      if (isResizing && selectedShapes.length > 0 && resizeHandle) {
        const resizePos = pos; // Use current mouse position directly
        const shapeId = selectedShapes[0];

        // Immediate update without any throttling or RAF
        setShapes(prev =>
          prev.map(shape => {
            if (shape.id !== shapeId) return shape;

            const newShape = { ...shape };

            switch (resizeHandle) {
              case "se": // bottom-right
                newShape.width = Math.max(40, resizePos.x - shape.x);
                newShape.height = Math.max(40, resizePos.y - shape.y);
                break;
            }

            return newShape;
          })
        );
        return;
      }

      // Direct drag operations - update shape positions in real-time
      if (isDragging && selectedShapes.length > 0) {
        if (dragRafRef.current) return;
        dragRafRef.current = requestAnimationFrame(() => {
          const currentPos = lastMousePos.current;
          const deltaX = currentPos.x - dragStart.x;
          const deltaY = currentPos.y - dragStart.y;

          // Only update if there's a meaningful change (reduces unnecessary renders)
          const threshold = PERFORMANCE_CONFIG.DRAG_THRESHOLD;
          if (
            Math.abs(deltaX - dragOffset.x) > threshold ||
            Math.abs(deltaY - dragOffset.y) > threshold
          ) {
            // Update shape positions directly instead of using transform offset
            setShapes(prev =>
              prev.map(shape => {
                if (selectedShapes.includes(shape.id)) {
                  return {
                    ...shape,
                    x: shape.x + (deltaX - dragOffset.x),
                    y: shape.y + (deltaY - dragOffset.y),
                  };
                }
                return shape;
              })
            );
            setDragOffset({ x: deltaX, y: deltaY });
          }
          dragRafRef.current = null;
        });
        return;
      }

      // Non-throttled operations for immediate feedback
      if (isSelecting) {
        setSelectionEnd(pos);
      } else if (isConnecting && connectionStart) {
        setTempConnectionEnd(pos);
      } else if (isDrawing && selectedTool === "pen") {
        setCurrentPath(prev => [...prev, pos]);
      } else if (isCreatingLive && createStartPos && previewShape) {
        // Live preview update during shape creation
        const width = Math.abs(pos.x - createStartPos.x);
        const height = Math.abs(pos.y - createStartPos.y);
        const x = Math.min(pos.x, createStartPos.x);
        const y = Math.min(pos.y, createStartPos.y);

        // For circles, make it a perfect circle based on the larger dimension
        const adjustedDimensions =
          selectedTool === "circle"
            ? {
                width: Math.max(width, height),
                height: Math.max(width, height),
              }
            : { width, height };

        setPreviewShape({
          ...previewShape,
          x,
          y,
          width: adjustedDimensions.width,
          height: adjustedDimensions.height,
        });
      }
    },
    [
      isDragging,
      selectedShapes,
      dragStart,
      dragOffset.x,
      dragOffset.y,
      isDrawing,
      selectedTool,
      getMousePositionMemo,
      isCreatingLive,
      createStartPos,
      previewShape,
      isResizing,
      connectionStart,
      resizeHandle,
      isSelecting,
      draggingElbowPoint,
      draggingCurvePoint,
    ]
  );

  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      getMousePositionMemo(e);

      // Stop dragging elbow control point
      if (draggingElbowPoint) {
        setDraggingElbowPoint(null);
        return;
      }

      // Stop dragging curve control point
      if (draggingCurvePoint) {
        setDraggingCurvePoint(null);
        return;
      }

      if (isSelecting) {
        // Select all shapes within the selection box
        const minX = Math.min(selectionStart.x, selectionEnd.x);
        const maxX = Math.max(selectionStart.x, selectionEnd.x);
        const minY = Math.min(selectionStart.y, selectionEnd.y);
        const maxY = Math.max(selectionStart.y, selectionEnd.y);

        const selectedIds = shapes
          .filter(shape => {
            // Check if shape intersects with selection box
            return (
              shape.x < maxX &&
              shape.x + shape.width > minX &&
              shape.y < maxY &&
              shape.y + shape.height > minY
            );
          })
          .map(shape => shape.id);

        setSelectedShapes(selectedIds);
        setIsSelecting(false);
        return;
      }

      if (isResizing) {
        setIsResizing(false);
        setResizeHandle(null);
        return;
      }

      if (isDragging) {
        // No need to apply final offset since positions are updated in real-time
        setIsDragging(false);
        setDragOffset({ x: 0, y: 0 });
        setDragStart({ x: 0, y: 0 });
        return;
      }

      if (isDrawing && currentPath.length > 1) {
        const newShape: Shape = {
          id: `pen-${Date.now()}`,
          type: "pen",
          x: Math.min(...currentPath.map(p => p.x)),
          y: Math.min(...currentPath.map(p => p.y)),
          width:
            Math.max(...currentPath.map(p => p.x)) -
            Math.min(...currentPath.map(p => p.x)),
          height:
            Math.max(...currentPath.map(p => p.y)) -
            Math.min(...currentPath.map(p => p.y)),
          color: selectedColor,
          points: currentPath,
        };
        setShapes(prev => [...prev, newShape]);
        setCurrentPath([]);
        setIsDrawing(false);
      } else if (isCreatingShape && isCreatingLive && previewShape) {
        // Finalize the live preview shape
        if (previewShape.width > 20 && previewShape.height > 20) {
          const finalShape: Shape = {
            ...previewShape,
            id: `${previewShape.specificShapeId || selectedTool}-${Date.now()}`,
            color: selectedTool === "sticky" ? "#FEF3C7" : selectedColor,
            text:
              selectedTool === "text" || selectedTool === "sticky"
                ? "Double click to edit"
                : "",
            borderColor: selectedBorderColor,
            borderWidth: borderWidth,
            fillOpacity: fillOpacity,
          };
          setShapes(prev => [...prev, finalShape]);

          setSelectedShapes([finalShape.id]);

          // Auto-start text editing for text shapes
          if (selectedTool === "text" || selectedTool === "sticky") {
            setTimeout(() => {
              setEditingText(finalShape.id);
              setEditingValue("");
            }, 100);
          }
        }

        // Reset live preview states
        setIsCreatingShape(false);
        setIsCreatingLive(false);
        setPreviewShape(null);
        setCreateStartPos(null);

        // Clear library shape selection after creating
        if (selectedLibraryShape) {
          setSelectedLibraryShape(null);
        }
      }
    },
    [
      isDragging,
      isDrawing,
      isCreatingShape,
      currentPath,
      shapeStart,
      selectedColor,
      selectedTool,
      getMousePositionMemo,
      isCreatingLive,
      previewShape,
      isResizing,
      dragOffset,
      selectedShapes,
      selectedBorderColor,
      borderWidth,
      fillOpacity,
      selectedLibraryShape,
      isSelecting,
      selectionStart,
      selectionEnd,
      shapes,
      draggingElbowPoint,
      draggingCurvePoint,
    ]
  );

  // Update refs for global listeners
  useEffect(() => {
    handleMouseMoveRef.current = handleMouseMove;
    handleMouseUpRef.current = handleMouseUp;
  }, [handleMouseMove, handleMouseUp]);

  // Global event listeners for drag/resize/draw
  useEffect(() => {
    if (
      isDragging ||
      isResizing ||
      isDrawing ||
      isCreatingLive ||
      isConnecting ||
      isSelecting
    ) {
      const onMove = (e: MouseEvent) =>
        handleMouseMoveRef.current(e as unknown as React.MouseEvent);
      const onUp = (e: MouseEvent) =>
        handleMouseUpRef.current(e as unknown as React.MouseEvent);

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      return () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }
  }, [
    isDragging,
    isResizing,
    isDrawing,
    isCreatingLive,
    isConnecting,
    isSelecting,
  ]);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();

    if (e.ctrlKey || e.metaKey) {
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      setZoom(prev => Math.max(0.1, Math.min(5, prev * delta)));
    } else {
      setPan(prev => ({
        x: prev.x - e.deltaX * 0.5,
        y: prev.y - e.deltaY * 0.5,
      }));
    }
  }, []);

  // Handle cloud icon drag start
  const handleCloudIconDragStart = useCallback(
    (
      e: React.DragEvent,
      provider: "aws" | "azure" | "gcp",
      serviceName: string,
      category: string
    ) => {
      const iconData = {
        provider,
        serviceName,
        category,
      };
      e.dataTransfer.setData("cloudIcon", JSON.stringify(iconData));
      e.dataTransfer.effectAllowed = "copy";
    },
    []
  );

  // Handle drop of cloud icon onto canvas
  const handleCanvasDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const cloudIconData = e.dataTransfer.getData("cloudIcon");

    if (cloudIconData) {
      const { provider, serviceName, category } = JSON.parse(cloudIconData);
      // Get drop position relative to the target element
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const iconPath = getCloudServiceIconPath(provider, serviceName);

      const newIcon: Shape = {
        id: `cloud-icon-${Date.now()}`,
        type: "cloud-icon",
        x: x - 60, // Center the icon (120/2)
        y: y - 60,
        width: 120,
        height: 120,
        color: "#FFFFFF",
        cloudIcon: {
          provider,
          name: serviceName,
          path: iconPath,
          category,
        },
        borderWidth: 0,
        fillOpacity: 0,
      };

      setShapes(prev => [...prev, newIcon]);
      setSelectedShapes([newIcon.id]);
    }
  }, []);

  const handleCanvasDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  const toggleCategory = (category: string) => {
    setExpandedCategories(prev =>
      prev.includes(category)
        ? prev.filter(c => c !== category)
        : [...prev, category]
    );
  };

  // Start connection from a shape
  const startConnection = useCallback(
    (
      shapeId: string,
      point: "top" | "right" | "bottom" | "left",
      pointIndex?: number
    ) => {
      setIsConnecting(true);
      setConnectionStart(shapeId);
      setConnectionStartPoint(point);
      // Store point index in a ref for later use
      (window as any).__connectionStartIndex = pointIndex;
      setSelectedTool("select"); // Switch to select tool for connecting
    },
    []
  );

  // Complete connection to another shape
  const completeConnection = useCallback(
    (
      targetShapeId: string,
      targetPoint: "top" | "right" | "bottom" | "left",
      targetPointIndex?: number
    ) => {
      if (
        isConnecting &&
        connectionStart &&
        connectionStart !== targetShapeId
      ) {
        const fromPointIndex = (window as any).__connectionStartIndex;
        const newConnection: Connection = {
          id: `connection-${Date.now()}`,
          from: connectionStart,
          to: targetShapeId,
          fromPoint: connectionStartPoint || "right",
          toPoint: targetPoint,
          ...(typeof fromPointIndex === 'number' ? { fromPointIndex } : {}),
          ...(typeof targetPointIndex === 'number' ? { toPointIndex: targetPointIndex } : {}),
          type: "elbow",
          style: "solid",
          color: "#4285F4",
          label: "",
          width: 2,
          endMarker: "open-arrow",
        };
        setConnections(prev => [...prev, newConnection]);
        delete (window as any).__connectionStartIndex;
      }
      setIsConnecting(false);
      setConnectionStart(null);
      setConnectionStartPoint(null);
      setTempConnectionEnd(null);
    },
    [isConnecting, connectionStart, connectionStartPoint]
  );

  // Update connection properties
  const updateConnection = useCallback(
    (connectionId: string, updates: Partial<Connection>) => {
      setConnections(prev =>
        prev.map(conn =>
          conn.id === connectionId ? { ...conn, ...updates } : conn
        )
      );
    },
    []
  );

  // Delete connection
  const deleteConnection = useCallback((connectionId: string) => {
    setConnections(prev => prev.filter(conn => conn.id !== connectionId));
    setSelectedConnection(null);
    setShowConnectionMenu(false);
  }, []);

  // Get center point of a shape for connections
  const getShapeCenter = useCallback(
    (shapeId: string) => {
      const shape = shapes.find(s => s.id === shapeId);
      if (!shape) return { x: 0, y: 0 };
      return {
        x: shape.x + shape.width / 2,
        y: shape.y + shape.height / 2,
      };
    },
    [shapes]
  );

  // Get connection point position on a shape - supports specific point indices
  const getConnectionPoint = (
    shape: Shape,
    point: "top" | "right" | "bottom" | "left",
    pointIndex?: number
  ) => {
    // If pointIndex is provided, calculate exact position based on purple dot location
    if (pointIndex !== undefined) {
      const positions = [0.15, 0.5, 0.85]; // 15%, 50%, 85%
      const posIdx = pointIndex % 3; // 0, 1, or 2
      const pos = positions[posIdx];

      switch (point) {
        case "top":
          return { x: shape.x + shape.width * pos, y: shape.y };
        case "right":
          return { x: shape.x + shape.width, y: shape.y + shape.height * pos };
        case "bottom":
          return { x: shape.x + shape.width * pos, y: shape.y + shape.height };
        case "left":
          return { x: shape.x, y: shape.y + shape.height * pos };
      }
    }

    // Default: center of each side
    switch (point) {
      case "top":
        return { x: shape.x + shape.width / 2, y: shape.y };
      case "right":
        return { x: shape.x + shape.width, y: shape.y + shape.height / 2 };
      case "bottom":
        return { x: shape.x + shape.width / 2, y: shape.y + shape.height };
      case "left":
        return { x: shape.x, y: shape.y + shape.height / 2 };
    }
  };

  // Get border intersection point between two shapes
  const getBorderPoint = useCallback(
    (
      fromShapeId: string,
      toShapeId: string,
      fromPoint?: "top" | "right" | "bottom" | "left",
      toPoint?: "top" | "right" | "bottom" | "left",
      fromPointIndex?: number,
      toPointIndex?: number
    ) => {
      const fromShape = shapes.find(s => s.id === fromShapeId);
      const toShape = shapes.find(s => s.id === toShapeId);
      if (!fromShape || !toShape)
        return { from: { x: 0, y: 0 }, to: { x: 0, y: 0 } };

      // If specific points are provided, use them with point indices for exact positioning
      if (fromPoint && toPoint) {
        return {
          from: getConnectionPoint(fromShape, fromPoint, fromPointIndex),
          to: getConnectionPoint(toShape, toPoint, toPointIndex),
        };
      }

      // Otherwise, calculate based on centers (fallback for old connections)
      const fromCenter = {
        x: fromShape.x + fromShape.width / 2,
        y: fromShape.y + fromShape.height / 2,
      };
      const toCenter = {
        x: toShape.x + toShape.width / 2,
        y: toShape.y + toShape.height / 2,
      };

      // Calculate angle between centers
      const angle = Math.atan2(
        toCenter.y - fromCenter.y,
        toCenter.x - fromCenter.x
      );

      // Calculate border intersection points
      const fromRadius = Math.min(fromShape.width, fromShape.height) / 2;
      const toRadius = Math.min(toShape.width, toShape.height) / 2;

      return {
        from: {
          x: fromCenter.x + Math.cos(angle) * fromRadius,
          y: fromCenter.y + Math.sin(angle) * fromRadius,
        },
        to: {
          x: toCenter.x - Math.cos(angle) * toRadius,
          y: toCenter.y - Math.sin(angle) * toRadius,
        },
      };
    },
    [shapes]
  );

  // Handle resize
  const handleResizeStart = useCallback(
    (shapeId: string, handle: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setIsResizing(true);
      setResizeHandle(handle);
      setSelectedShapes([shapeId]);
    },
    []
  );

  // Prevent hydration mismatch by only rendering on client
  useEffect(() => {
    setMounted(true);
    // Don't clear dianaArchitecture here - let the load effect handle it
  }, []);

  // Auto-save architecture on tab close/refresh - saves to current session
  useEffect(() => {
    if (!mounted) return;

    const handleBeforeUnload = () => {
      // Only save if there are shapes on the canvas AND we have a session
      if (shapes.length > 0 && currentArchitectureId) {
        const architectureData = {
          id: currentArchitectureId,
          name: currentArchitectureName,
          timestamp: Date.now(),
          shapes,
          connections,
        };

        const savedList = JSON.parse(
          localStorage.getItem("savedArchitectures") || "[]"
        );
        const existingIndex = savedList.findIndex(
          (a: any) => a.id === currentArchitectureId
        );

        if (existingIndex >= 0) {
          savedList[existingIndex] = architectureData;
        } else {
          savedList.unshift(architectureData);
        }

        if (savedList.length > 20) savedList.pop();
        localStorage.setItem("savedArchitectures", JSON.stringify(savedList));
        console.log("💾 Auto-saved architecture before leaving");
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [
    mounted,
    shapes,
    connections,
    currentArchitectureId,
    currentArchitectureName,
  ]);

  // Load Diana architecture when coming from presales-bot with ?import=diana.
  // NOTE: ?load=diana is intercepted by DesignArchitectureRouteGate (which renders
  // the DianaCanvasWorkspace), so the freeform whiteboard uses ?import=diana to stage
  // the architecture here from localStorage for full editing.
  useEffect(() => {
    if (!mounted) return;

    const importParam = searchParams.get("import");
    if (importParam !== "diana") return;

    const loadDianaArchitecture = () => {
      try {
        const savedArchitecture = localStorage.getItem("dianaArchitecture");
        if (!savedArchitecture) {
          console.warn("⚠️ No Diana architecture found in localStorage");
          return;
        }

        const architectureData = JSON.parse(savedArchitecture);
        console.log("📥 Loading Diana architecture:", architectureData);

        // Convert Diana's ReactFlow nodes to canvas shapes
        const rawDianaNodes = architectureData.nodes || [];
        const dianaEdges = architectureData.edges || [];

        if (rawDianaNodes.length === 0) {
          console.warn("⚠️ Diana architecture has no nodes");
          return;
        }

        // Reproduce the EXACT lane layout Diana's preview canvas uses
        // (lib/architecture/layout.ts -> Connectivity / Network Topology /
        // Resource Hierarchy / Automation & IaC columns + a Governance &
        // Security band) so "Open in Canvas" is identical to what the user sees
        // in the chat, instead of replaying the raw streamed positions.
        const edgesForLayout = (dianaEdges as any[]).map((e: any) => ({
          ...e,
          source: e.source || e.from,
          target: e.target || e.to,
        }));
        const {
          nodes: dianaNodes,
          edges: laidOutEdges,
          bands,
        } = layoutArchitecture(rawDianaNodes as any[], edgesForLayout as any[]);

        // Map Diana nodes to canvas shapes with proper cloud-icon structure
        const newShapes: Shape[] = dianaNodes.map((node: any, index: number) => {
          const serviceKey = node.data?.serviceKey || node.data?.key || "cloud_generic";
          const label = node.data?.label || node.data?.name || serviceKey.replace(/_/g, ' ');
          const category = node.data?.cluster || node.data?.category || "General";
          const provider = node.data?.provider || "gcp";
          const isExternal = node.data?.isExternal || provider === "external" || ['sap', 'oracle', 'salesforce', 'mysql', 'postgresql', 'mongodb', 'kafka', 'on_premise', 'legacy_system'].includes(serviceKey);
          const lowerKey = (serviceKey || '').toLowerCase().replace(/-/g, '_');
          
          // Build icon path based on provider
          let iconPath: string;
          const displayName: string = label;
          
          if (node.data?.iconPath) {
            // Preserve the exact icon Diana rendered
            iconPath = node.data.iconPath;
          } else if (isExternal) {
            iconPath = `/logo-cloud/logos/${serviceKey}.svg`;
          } else if (provider === "aws") {
            const awsIcon = AWS_ICON_MAP[lowerKey] || AWS_ICON_MAP[serviceKey] || 'EC2';
            iconPath = `/logo-cloud/aws/${awsIcon}.svg`;
          } else if (provider === "azure") {
            const azureIcon = AZURE_ICON_MAP[lowerKey] || AZURE_ICON_MAP[serviceKey] || '00046-icon-service-App-Service-Plans';
            iconPath = `/logo-cloud/azure/${azureIcon}.svg`;
          } else {
            // GCP - use the key map for compatibility
            const mappedKey = GCP_SERVICE_KEY_MAP[serviceKey] || GCP_SERVICE_KEY_MAP[lowerKey] || serviceKey;
            iconPath = `/logo-cloud/gcp_svg/${mappedKey || "cloud_generic"}.svg`;
          }
          
          return {
            id: node.id || `diana-${index}`,
            type: "cloud-icon" as const,
            // Centre the 120x120 icon inside the layout's 160x140 lane cell so
            // nodes sit centred in their band columns (matches the good canvas).
            x: (node.position?.x ?? 0) + 20,
            y: (node.position?.y ?? 0) + 10,
            width: 120,
            height: 120,
            color: "#ffffff",
            text: label,
            cloudIcon: {
              provider: isExternal ? "external" as const : provider as "gcp" | "aws" | "azure",
              name: displayName,
              path: iconPath,
              category: category,
            },
            nodeData: node.data,
          };
        });

        // Edges come from layoutArchitecture (cross-cutting/governance edges are
        // intentionally dropped there, matching the good canvas). Render them as
        // elbow (orthogonal) connectors with the same smart routing the rest of
        // the whiteboard uses — this reproduces Diana's preview links (which use
        // ReactFlow getSmoothStepPath) instead of long sweeping curves.
        const shapeById = new Map(newShapes.map((s) => [s.id, s]));
        const newConnections: Connection[] = (laidOutEdges as any[])
          .map((edge: any, index: number) => {
            const from = edge.source || edge.from;
            const to = edge.target || edge.to;
            const fromShape = shapeById.get(from);
            const toShape = shapeById.get(to);

            // Smart elbow routing: derive entry/exit sides from relative position.
            let fromPoint: "top" | "right" | "bottom" | "left" = "right";
            let toPoint: "top" | "right" | "bottom" | "left" = "left";
            if (fromShape && toShape) {
              const dx = toShape.x - fromShape.x;
              const dy = toShape.y - fromShape.y;
              if (Math.abs(dx) > Math.abs(dy)) {
                fromPoint = dx > 0 ? "right" : "left";
                toPoint = dx > 0 ? "left" : "right";
              } else {
                fromPoint = dy > 0 ? "bottom" : "top";
                toPoint = dy > 0 ? "top" : "bottom";
              }
              if (dx > 0) {
                fromPoint = "right";
                toPoint = dy > 30 ? "top" : dy < -30 ? "bottom" : "left";
              } else if (dx < 0) {
                fromPoint = "left";
                toPoint = dy > 30 ? "top" : dy < -30 ? "bottom" : "right";
              }
            }

            // Spread overlapping bends so parallel lines don't stack.
            const elbowOffset = 0.5 + ((index % 5) - 2) * 0.08;

            const label = edge.label || edge.data?.label || "";
            return {
              id: edge.id || `diana-conn-${index}`,
              from,
              to,
              // The visible canvas is ReactFlowDesignerCanvas, whose registered
              // edge types are custom/smoothstep/bezier/straight/step/orthogonal
              // — there is NO "elbow". Diana's preview renders edges with
              // getSmoothStepPath, which maps to the designer's "smoothstep"
              // edge, so use that (via rfType) to get identical orthogonal links.
              // (An unregistered type made ReactFlow drop every edge.)
              source: from,
              target: to,
              rfType: "smoothstep",
              // Anchor each edge to the lane-appropriate side handle so routing
              // matches the preview instead of always exiting the default side.
              sourceHandle: `${fromPoint}-source`,
              targetHandle: `${toPoint}-target`,
              fromPoint,
              toPoint,
              label,
              type: "elbow" as const,
              style: "solid" as const,
              color: "#4285F4",
              width: 2,
              startMarker: "none" as const,
              endMarker: "open-arrow" as const,
              elbowOffset,
              data: { label },
            };
          })
          .filter((c: any) => c.from && c.to && shapeById.has(c.from) && shapeById.has(c.to));

        // Render the lane band backgrounds as labelled rectangles (drawn behind
        // the nodes), reproducing the Connectivity / Network Topology / Resource
        // Hierarchy / Automation & IaC columns + Governance & Security band.
        const bandShapes: Shape[] = (bands as any[]).map((b: any) => {
          const isGov = b.band === "crosscut";
          return {
            id: `band_${b.id}`,
            type: "rectangle" as const,
            x: b.x,
            y: b.y,
            width: b.width,
            height: b.height,
            color: isGov ? "#FEF3C7" : "#F1F5F9",
            borderColor: isGov ? "#F59E0B" : "#CBD5E1",
            borderWidth: 1,
            text: String(b.label || "").toUpperCase(),
            fontSize: 11,
            fontFamily: "Inter",
            fontWeight: "bold" as const,
            textAlign: "left" as const,
            fillOpacity: isGov ? 0.4 : 0.5,
          };
        });

        // Update state — bands first so they sit behind the service icons.
        setShapes([...bandShapes, ...newShapes]);
        setConnections(newConnections);

        // Clear after loading so it doesn't reload on next visit
        localStorage.removeItem("dianaArchitecture");

        console.log("✅ Diana architecture loaded successfully!", {
          shapes: newShapes.length,
          connections: newConnections.length,
        });
      } catch (error) {
        console.error("❌ Failed to load Diana architecture:", error);
      }
    };

    // Small delay to ensure component is ready
    setTimeout(loadDianaArchitecture, 100);
  }, [mounted, searchParams]);

  // Load saved architecture by ID from URL parameter
  useEffect(() => {
    if (!mounted || !userEmail) return;

    const loadParam = searchParams.get("load");
    // Skip if it's "diana" (handled by useEffect above) or not a number
    if (!loadParam || loadParam === "diana" || isNaN(Number(loadParam))) return;

    const archId = Number(loadParam);
    
    const loadSavedArchitecture = async () => {
      try {
        console.log("📥 Loading saved architecture ID:", archId);
        
        // Fetch the specific architecture directly by ID (use relative URL - nginx proxies)
        const res = await fetch(`/api/designer/architectures/${archId}?user_email=${encodeURIComponent(userEmail)}&platform=${platform}`);
        
        if (!res.ok) {
          if (res.status === 404) {
            console.warn("⚠️ Architecture not found:", archId);
            return;
          }
          if (res.status === 403) {
            console.warn("⚠️ Access denied to architecture:", archId);
            return;
          }
          throw new Error('Failed to fetch architecture');
        }
        
        const arch = await res.json();
        
        if (arch && (!studioProject || Number(arch.project_id) === studioProject.id)) {
          console.log("✅ Found architecture:", arch.name);
          
          // Ensure unique IDs for shapes (fix for duplicate key errors)
          const seenShapeIds = new Set<string>();
          const shapesWithUniqueIds = (arch.shapes || []).map((shape: any) => {
            if (seenShapeIds.has(shape.id)) {
              const newId = `${shape.id}_${Math.random().toString(36).substr(2, 9)}`;
              console.log(`🔧 Fixed duplicate shape ID: ${shape.id} -> ${newId}`);
              return { ...shape, id: newId };
            }
            seenShapeIds.add(shape.id);
            return shape;
          });
          
          // Ensure unique IDs for connections
          const seenConnIds = new Set<string>();
          const connectionsWithUniqueIds = (arch.connections || []).map((conn: any) => {
            if (seenConnIds.has(conn.id)) {
              const newId = `${conn.id}_${Math.random().toString(36).substr(2, 9)}`;
              console.log(`🔧 Fixed duplicate connection ID: ${conn.id} -> ${newId}`);
              return { ...conn, id: newId };
            }
            seenConnIds.add(conn.id);
            return conn;
          });
          
          setCanvasResetKey(k => k + 1);
          reactFlowDataRef.current = { nodes: [], edges: [] };
          setShapes(shapesWithUniqueIds);
          setConnections(connectionsWithUniqueIds);
          setCurrentArchitectureId(arch.id);
          setCurrentArchitectureName(arch.name);
          if (studioProject) {
            historyRef.current = [];
            historyIndexRef.current = -1;
            isRestoringHistoryRef.current = false;
            setStudioSavedSnapshot(JSON.stringify([shapesWithUniqueIds, connectionsWithUniqueIds]));
          }
        } else {
          console.warn("⚠️ Architecture not found:", archId);
        }
      } catch (error) {
        console.error("❌ Error loading saved architecture:", error);
      }
    };

    loadSavedArchitecture();
  }, [mounted, searchParams, userEmail, platform, studioProject]);

  useEffect(() => {
    if (!mounted) return;
    const loadParam = searchParams.get('load');
    const conversationId = searchParams.get('conversation_id');
    const newParam = searchParams.get('new');
    if (loadParam || conversationId) return;
    if (!newParam) return;

    setCanvasResetKey(k => k + 1);
    reactFlowDataRef.current = { nodes: [], edges: [] };
    setCurrentArchitectureId(null);
    setCurrentArchitectureName('Untitled Architecture');
    setShapes([]);
    setConnections([]);
    setSelectedShapes([]);

    router.replace(pathname);
  }, [mounted, searchParams, router, pathname]);

  // Close dropdowns and context menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        importMenuRef.current &&
        !importMenuRef.current.contains(event.target as Node)
      ) {
        setShowImportMenu(false);
      }
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setShowExportMenu(false);
      }
      // calculateMenu removed
      // Close context menu
      setContextMenu(null);
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isConnecting) {
          cancelConnection();
        } else if (selectedConnection) {
          // Deselect connection
          setSelectedConnection(null);
        }
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        !editingText
      ) {
        // Delete selected connection if any
        if (selectedConnection) {
          deleteConnection(selectedConnection);
        } else {
          // Otherwise delete selected shapes
          deleteSelected();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isConnecting,
    cancelConnection,
    editingText,
    deleteSelected,
    selectedConnection,
    deleteConnection,
  ]);

  // JSON Upload Handler
  const handleJSONUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = e => {
      try {
        const jsonData = JSON.parse(e.target?.result as string);

        // Expected JSON format:
        // {
        //   "services": [
        //     { "id": "service1", "name": "EC2", "provider": "aws", "category": "Compute", "x": 100, "y": 100 },
        //     { "id": "service2", "name": "S3", "provider": "aws", "category": "Storage", "x": 300, "y": 100 }
        //   ],
        //   "connections": [
        //     { "from": "service1", "to": "service2", "label": "stores data", "type": "solid" }
        //   ]
        // }

        if (!jsonData.services || !Array.isArray(jsonData.services)) {
          alert(
            'Invalid JSON format. Please ensure it has a "services" array.'
          );
          return;
        }

        const newShapes: Shape[] = [];
        const newConnections: Connection[] = [];

        // Process services
        jsonData.services.forEach((service: any, index: number) => {
          const provider = (service.provider || "aws").toLowerCase() as
            | "aws"
            | "azure"
            | "gcp";
          const serviceName = service.name || `Service ${index + 1}`;
          const category = service.category || "Compute";

          // Find the icon path
          let iconPath = "";
          if (provider === "aws") {
            iconPath = `/logo-cloud/aws/${category}/${serviceName}.png`;
          } else if (provider === "azure") {
            iconPath = `/logo-cloud/azure/${serviceName}.svg`;
          } else if (provider === "gcp") {
            iconPath = `/logo-cloud/gcp_svg/${serviceName}.svg`;
          }

          const shape: Shape = {
            id: service.id || `shape-${Date.now()}-${index}`,
            type: "cloud-icon" as const,
            x: service.x || 200 + (index % 5) * 200,
            y: service.y || 200 + Math.floor(index / 5) * 150,
            width: 120,
            height: 120,
            color: "#3B82F6",
            text: service.label || serviceName,
            cloudIcon: {
              provider,
              name: serviceName,
              path: iconPath,
              category,
            },
          };
          newShapes.push(shape);
        });

        // Process connections
        if (jsonData.connections && Array.isArray(jsonData.connections)) {
          jsonData.connections.forEach((conn: any, index: number) => {
            const connection: Connection = {
              id: `conn-${Date.now()}-${index}`,
              from: conn.from,
              to: conn.to,
              label: conn.label || "",
              type: conn.type || "arrow",
              style: conn.style || "solid",
              color: conn.color || "#6B7280",
              width: conn.width || 2,
            };
            newConnections.push(connection);
          });
        }

        // Update state with new shapes and connections
        setShapes(newShapes);
        setConnections(newConnections);
        setSelectedShapes([]);

        alert(
          `Successfully loaded ${newShapes.length} services and ${newConnections.length} connections!`
        );
      } catch (error) {
        console.error("Error parsing JSON:", error);
        alert(
          "Error parsing JSON file. Please check the format and try again."
        );
      }
    };

    reader.readAsText(file);

    // Reset input
    if (event.target) {
      event.target.value = "";
    }
  };

  // Terraform Upload Handler
  const handleTerraformUpload = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = e => {
      try {
        const terraformContent = e.target?.result as string;

        // Parse Terraform file
        const { resources, connections: tfConnections } =
          parseTerraformFile(terraformContent);

        if (resources.length === 0) {
          alert(
            "No resources found in Terraform file. Please check the file format."
          );
          return;
        }

        const newShapes: Shape[] = [];
        const newConnections: Connection[] = [];

        // Store resource configs for later access
        const resourceConfigMap = new Map<string, TerraformResource>();

        // Convert Terraform resources to shapes
        resources.forEach(resource => {
          const provider = resource.provider;
          const iconName = resource.icon;

          // Build icon path
          let iconPath = "";
          if (provider === "aws") {
            iconPath = `/logo-cloud/aws/${resource.category}/${iconName}.png`;
          } else if (provider === "azure") {
            iconPath = `/logo-cloud/azure/${iconName}.svg`;
          } else if (provider === "gcp") {
            iconPath = `/logo-cloud/gcp_svg/${iconName}.svg`;
          }

          const shape: Shape = {
            id: resource.id,
            type: "cloud-icon" as const,
            x: resource.x || 200,
            y: resource.y || 200,
            width: 120,
            height: 120,
            color: "#3B82F6",
            text: resource.displayName,
            cloudIcon: {
              provider,
              name: iconName,
              path: iconPath,
              category: resource.category,
            },
          };

          newShapes.push(shape);
          resourceConfigMap.set(resource.id, resource);
        });

        // Convert Terraform connections to canvas connections
        tfConnections.forEach((conn, index) => {
          const connection: Connection = {
            id: `conn-tf-${Date.now()}-${index}`,
            from: conn.from,
            to: conn.to,
            label: conn.label || "",
            type: "arrow",
            style: conn.type,
            color: "#6B7280",
            width: 2,
          };
          newConnections.push(connection);
        });

        // Store resource configs in shape metadata for config button access
        newShapes.forEach(shape => {
          const resource = resourceConfigMap.get(shape.id);
          if (resource) {
            (shape as any).terraformConfig = resource;
          }
        });

        // Update state
        setShapes(newShapes);
        setConnections(newConnections);
        setSelectedShapes([]);

        alert(
          `Successfully loaded ${resources.length} Terraform resources and ${tfConnections.length} connections!`
        );
      } catch (error) {
        console.error("Error parsing Terraform file:", error);
        alert(
          "Error parsing Terraform file. Please check the format and try again."
        );
      }
    };

    reader.readAsText(file);

    // Reset input
    if (event.target) {
      event.target.value = "";
    }
  };

  // Open config modal for a shape
  const openConfigModal = (shape: Shape) => {
    // Check if it's a Terraform resource
    const terraformResource = (shape as any)
      .terraformConfig as TerraformResource;
    if (terraformResource) {
      setSelectedResourceConfig(terraformResource);
      setEditedConfig({ ...terraformResource.config });
      setIsEditingConfig(false);
      setConfigModalOpen(true);
      return;
    }

    // For regular cloud icons, create a generic config
    if (shape.cloudIcon) {
      // Create config based on service type
      let config: Record<string, any> = {};

      // Check if it's Compute Engine (GCP) - check both name and category
      const isComputeEngine =
        shape.cloudIcon.provider === "gcp" &&
        (shape.cloudIcon.name?.toLowerCase().includes("compute") ||
          shape.cloudIcon.category?.toLowerCase().includes("compute"));

      if (isComputeEngine) {
        config = {
          region: "us-central1",
          machine_type: "n1-standard-1",
          image: "Debian GNU/Linux 12 (bookworm)",
          network: "default",
          subnetwork: "default",
        };
      } else {
        // Default config for other services
        config = {
          name: shape.text || shape.cloudIcon.name,
          region:
            shape.cloudIcon.provider === "gcp"
              ? "us-central1"
              : shape.cloudIcon.provider === "aws"
              ? "us-east-1"
              : "eastus",
          instance_type: "Standard",
          auto_scaling: true,
          backup_enabled: true,
          monitoring_enabled: true,
          tags: ["production", "web-app"],
        };
      }

      const genericConfig: TerraformResource = {
        id: shape.id,
        type: shape.cloudIcon.name || "cloud-service",
        name: shape.cloudIcon.name || "service",
        displayName: (shape.cloudIcon.name || "Cloud Service").replace(
          /-/g,
          " "
        ),
        provider: shape.cloudIcon.provider as any,
        category: shape.cloudIcon.category || "General",
        icon: shape.cloudIcon.name || "service",
        config: config,
        dependencies: [],
      };
      setSelectedResourceConfig(genericConfig);
      setEditedConfig({ ...genericConfig.config });
      setIsEditingConfig(false);
      setConfigModalOpen(true);
    }
  };

  // Save config changes
  const saveConfigChanges = () => {
    if (selectedResourceConfig) {
      // Update the resource config
      selectedResourceConfig.config = { ...editedConfig };

      // Find and update the shape
      const shapeIndex = shapes.findIndex(
        s => s.id === selectedResourceConfig.id
      );
      if (shapeIndex !== -1) {
        const updatedShapes = [...shapes];

        // Update or create terraformConfig on the shape
        if ((updatedShapes[shapeIndex] as any).terraformConfig) {
          // Update existing terraformConfig
          (updatedShapes[shapeIndex] as any).terraformConfig.config = {
            ...editedConfig,
          };
        } else {
          // Create new terraformConfig for cloud icons
          (updatedShapes[shapeIndex] as any).terraformConfig = {
            ...selectedResourceConfig,
            config: { ...editedConfig },
          };
        }

        setShapes(updatedShapes);
      }

      setIsEditingConfig(false);
      alert("Configuration saved successfully!");
    }
  };

  // Handle service account file upload
  const handleServiceAccountUpload = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (file && file.type === "application/json") {
      setServiceAccountFile(file);
      alert(`Service account loaded: ${file.name}`);
    } else {
      alert("Please upload a valid JSON file");
    }
  };

  // Handle cancel deployment
  const handleCancelDeployment = () => {
    setDeploymentAborted(true);
    setIsDeploying(false);
    setDeploymentLogs([]);
    setDeploymentStatus({});
  };

  // Add log entry
  const addLog = (
    message: string,
    type: "info" | "success" | "error" = "info"
  ) => {
    const timestamp = new Date().toLocaleTimeString();
    const prefix = type === "success" ? "✓" : type === "error" ? "✗" : "→";
    setDeploymentLogs(prev => [...prev, `[${timestamp}] ${prefix} ${message}`]);

    // Auto-scroll to bottom
    setTimeout(() => {
      if (deploymentLogsRef.current) {
        deploymentLogsRef.current.scrollTop =
          deploymentLogsRef.current.scrollHeight;
      }
    }, 100);
  };

  // Handle deploy architecture
  const handleDeployArchitecture = async () => {
    if (!projectId.trim()) {
      alert("Please enter a GCP Project ID");
      return;
    }

    if (!serviceAccountFile) {
      alert("Please load a service account JSON file first");
      return;
    }

    // Count GCP resources
    const gcpResources = shapes.filter(
      shape =>
        shape.type === "cloud-icon" && shape.cloudIcon?.provider === "gcp"
    );

    if (gcpResources.length === 0) {
      alert("No GCP resources found in your architecture");
      return;
    }

    setIsDeploying(true);
    setDeploymentStatus({});
    setDeploymentLogs([]);
    setDeploymentAborted(false);

    addLog(`Starting deployment to project: ${projectId}`, "info");
    addLog(`Found ${gcpResources.length} GCP resource(s) to deploy`, "info");

    try {
      // Read service account file
      addLog("Reading service account credentials...", "info");
      const fileContent = await serviceAccountFile.text();
      const serviceAccount = JSON.parse(fileContent);
      addLog("Service account loaded successfully", "success");

      // Prepare deployment data
      addLog("Preparing deployment configuration...", "info");
      const deploymentData = {
        projectId,
        serviceAccount,
        resources: gcpResources,
      };

      // Call deployment API
      addLog("Generating Terraform configuration...", "info");
      addLog("Initializing Terraform...", "info");
      const response = await fetch("/api/deploy-gcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(deploymentData),
      });

      addLog("Executing deployment...", "info");
      const result = await response.json();

      // Log full response for debugging
      console.log("Deployment API Response:", result);

      if (result.success) {
        addLog("Terraform init completed", "success");
        addLog("Terraform plan completed", "success");
        addLog("Terraform apply completed", "success");
        addLog(
          `Successfully deployed ${gcpResources.length} resource(s)!`,
          "success"
        );

        // Update deployment status for each resource
        const newStatus: Record<string, any> = {};
        gcpResources.forEach(resource => {
          newStatus[resource.id] = {
            status: "deployed",
            message: "Successfully deployed",
            outputs: result.result.outputs || {},
          };
        });
        setDeploymentStatus(newStatus);

        // Show outputs if available
        if (result.result.outputs) {
          addLog("Deployment outputs:", "success");
          Object.entries(result.result.outputs).forEach(
            ([key, value]: [string, any]) => {
              addLog(`  ${key}: ${value.value || value}`, "info");
            }
          );
        }

        addLog(`Deployment ID: ${result.deploymentId}`, "info");
      } else {
        // Mark resources as failed
        const newStatus: Record<string, any> = {};
        gcpResources.forEach(resource => {
          newStatus[resource.id] = {
            status: "failed",
            message: result.error || "Deployment failed",
            details: result.details || result.result?.stages || {},
          };
        });
        setDeploymentStatus(newStatus);

        addLog("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━", "error");
        addLog("❌ DEPLOYMENT FAILED", "error");
        addLog("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━", "error");

        // Determine the failure reason
        let failureReason = "Unknown error";
        let failureStage = "Unknown";

        if (result.result?.stages) {
          if (result.result.stages.init && !result.result.stages.init.success) {
            failureStage = "Terraform Initialization";
            failureReason =
              result.result.stages.init.error || "Terraform init failed";

            // Check for common init errors
            if (
              failureReason.includes("terraform") &&
              failureReason.includes("not found")
            ) {
              addLog("", "error");
              addLog("🔧 ISSUE: Terraform is not installed", "error");
              addLog("", "error");
              addLog("SOLUTION:", "info");
              addLog(
                "  1. Install Terraform: brew install hashicorp/tap/terraform",
                "info"
              );
              addLog("  2. Verify: terraform version", "info");
              addLog("  3. Try deploying again", "info");
            } else if (
              failureReason.includes("credentials") ||
              failureReason.includes("authentication")
            ) {
              addLog("", "error");
              addLog(
                "🔑 ISSUE: Service Account Authentication Failed",
                "error"
              );
              addLog("", "error");
              addLog("POSSIBLE CAUSES:", "info");
              addLog("  • Invalid service account JSON file", "info");
              addLog("  • Service account lacks permissions", "info");
              addLog("  • Wrong project ID", "info");
              addLog("", "error");
              addLog("SOLUTION:", "info");
              addLog(
                "  1. Verify service account has Compute Admin role",
                "info"
              );
              addLog("  2. Check project ID matches GCP Console", "info");
              addLog("  3. Re-download service account key if needed", "info");
            }
          } else if (
            result.result.stages.plan &&
            !result.result.stages.plan.success
          ) {
            failureStage = "Terraform Planning";
            failureReason =
              result.result.stages.plan.error || "Terraform plan failed";

            if (
              failureReason.includes("already exists") ||
              failureReason.includes("AlreadyExists")
            ) {
              addLog("", "error");
              addLog("⚠️  ISSUE: Resource Already Exists in GCP", "error");
              addLog("", "error");
              addLog("SOLUTION:", "info");
              addLog(
                "  1. Change the resource name in the configuration",
                "info"
              );
              addLog(
                "  2. OR delete the existing resource in GCP Console",
                "info"
              );
              addLog("  3. Try deploying again", "info");
            } else if (
              failureReason.includes("quota") ||
              failureReason.includes("Quota")
            ) {
              addLog("", "error");
              addLog("📊 ISSUE: GCP Quota Exceeded", "error");
              addLog("", "error");
              addLog("SOLUTION:", "info");
              addLog("  1. Check your GCP quotas in Console", "info");
              addLog("  2. Request quota increase if needed", "info");
              addLog("  3. OR use a different region/machine type", "info");
            } else if (
              failureReason.includes("permission") ||
              failureReason.includes("Permission")
            ) {
              addLog("", "error");
              addLog("🔒 ISSUE: Insufficient Permissions", "error");
              addLog("", "error");
              addLog("SOLUTION:", "info");
              addLog(
                "  1. Grant Compute Admin role to service account",
                "info"
              );
              addLog("  2. Ensure Compute Engine API is enabled", "info");
              addLog("  3. Check IAM permissions in GCP Console", "info");
            }
          } else if (
            result.result.stages.apply &&
            !result.result.stages.apply.success
          ) {
            failureStage = "Terraform Apply";
            failureReason =
              result.result.stages.apply.error || "Terraform apply failed";

            if (
              failureReason.includes("network") ||
              failureReason.includes("subnet")
            ) {
              addLog("", "error");
              addLog("🌐 ISSUE: Network/Subnet Configuration Error", "error");
              addLog("", "error");
              addLog("POSSIBLE CAUSES:", "info");
              addLog("  • Network or subnet does not exist", "info");
              addLog("  • Network is in wrong region", "info");
              addLog("", "error");
              addLog("SOLUTION:", "info");
              addLog('  1. Use "default" for network and subnetwork', "info");
              addLog("  2. OR create the network in GCP Console first", "info");
              addLog("  3. Verify network exists in the same region", "info");
            } else if (
              failureReason.includes("zone") ||
              failureReason.includes("region")
            ) {
              addLog("", "error");
              addLog("🗺️  ISSUE: Invalid Zone/Region", "error");
              addLog("", "error");
              addLog("SOLUTION:", "info");
              addLog(
                "  1. Check zone matches region (e.g., us-central1-a)",
                "info"
              );
              addLog("  2. Verify region is valid for your project", "info");
            }
          }
        }

        addLog("", "error");
        addLog(`Failed at: ${failureStage}`, "error");
        addLog(`Reason: ${failureReason}`, "error");
        addLog("", "error");

        // Show raw error for advanced debugging
        if (result.stderr && result.stderr.trim()) {
          addLog("━━━ Raw Error Output ━━━", "error");
          result.stderr
            .split("\n")
            .slice(0, 15)
            .forEach((line: string) => {
              if (line.trim()) addLog(line, "error");
            });
        }

        addLog("", "error");
        addLog(
          "💡 TIP: Check browser console (F12) for full error details",
          "info"
        );
        addLog("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━", "error");
      }
    } catch (error: any) {
      addLog("Deployment error occurred", "error");
      addLog(`Error: ${error.message}`, "error");

      // Mark all resources as failed
      const newStatus: Record<string, any> = {};
      gcpResources.forEach(resource => {
        newStatus[resource.id] = {
          status: "failed",
          message: error.message,
        };
      });
      setDeploymentStatus(newStatus);
    } finally {
      setIsDeploying(false);
    }
  };

  // Export architecture as image using html-to-image for ReactFlow canvas
  const exportAsImage = async (format: "png" | "jpg" | "svg" | "pdf") => {
    setShowExportMenu(false);

    try {
      // Get the ReactFlow viewport element
      const viewport = document.querySelector('.react-flow__viewport') as HTMLElement;
      if (!viewport) {
        alert("Canvas not found. Please try again.");
        return;
      }

      // Dynamic import of html-to-image
      const htmlToImage = await import('html-to-image');

      if (format === "svg") {
        const dataUrl = await htmlToImage.toSvg(viewport, { backgroundColor: '#F3F4F6' });
        const link = document.createElement("a");
        link.download = `architecture-${Date.now()}.svg`;
        link.href = dataUrl;
        link.click();
        return;
      }

      if (format === "png") {
        const dataUrl = await htmlToImage.toPng(viewport, { 
          backgroundColor: '#F3F4F6',
          quality: 1,
        });
        const link = document.createElement("a");
        link.download = `architecture-${Date.now()}.png`;
        link.href = dataUrl;
        link.click();
        return;
      }

      if (format === "jpg") {
        const dataUrl = await htmlToImage.toJpeg(viewport, { 
          backgroundColor: '#ffffff',
          quality: 0.95,
        });
        const link = document.createElement("a");
        link.download = `architecture-${Date.now()}.jpg`;
        link.href = dataUrl;
        link.click();
        return;
      }

      if (format === "pdf") {
        // For PDF, first create a PNG then convert
        const dataUrl = await htmlToImage.toPng(viewport, { 
          backgroundColor: '#ffffff',
          quality: 1,
        });
        // Create a simple PDF with the image
        const img = new Image();
        img.src = dataUrl;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
            const pngDataUrl = canvas.toDataURL('image/png');
            const link = document.createElement("a");
            link.download = `architecture-${Date.now()}.png`; // PDF requires jspdf library, fallback to PNG
            link.href = pngDataUrl;
            link.click();
          }
        };
        return;
      }

      // For PNG, JPG, PDF - calculate bounds and draw
      const element = canvasRef.current;

      // Calculate bounds of all shapes
      if (shapes.length === 0) {
        alert("No shapes to export!");
        return;
      }

      const minX = Math.min(...shapes.map(s => s.x)) - 50;
      const minY = Math.min(...shapes.map(s => s.y)) - 50;
      const maxX = Math.max(...shapes.map(s => s.x + s.width)) + 50;
      const maxY = Math.max(...shapes.map(s => s.y + s.height)) + 100;

      const contentWidth = maxX - minX;
      const contentHeight = maxY - minY;

      // Create a canvas element
      const canvas = document.createElement("canvas");
      const scale = 2; // High quality
      canvas.width = contentWidth * scale;
      canvas.height = contentHeight * scale;
      const ctx = canvas.getContext("2d", { alpha: true });

      if (!ctx) throw new Error("Could not get canvas context");

      // Clear canvas to ensure transparency for PNG
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Fill background only for JPG (PNG should be transparent)
      if (format === "jpg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.scale(scale, scale);

      // Translate to account for offset
      ctx.translate(-minX, -minY);

      // Load all images first, then draw
      const loadImage = (src: string): Promise<HTMLImageElement | null> => {
        return new Promise(resolve => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => resolve(img);
          img.onerror = () => {
            console.error("Failed to load image:", src);
            resolve(null);
          };
          img.src = src;
        });
      };

      // Load all cloud icon images
      const imageMap = new Map<string, HTMLImageElement | null>();
      for (const shape of shapes) {
        if (shape.type === "cloud-icon" && shape.cloudIcon) {
          const iconPath =
            shape.cloudIcon.path ||
            `/logo-cloud/${
              shape.cloudIcon.provider === "gcp"
                ? "gcp_svg"
                : shape.cloudIcon.provider
            }/${shape.cloudIcon.name}.${
              shape.cloudIcon.provider === "azure" ||
              shape.cloudIcon.provider === "gcp"
                ? "svg"
                : "png"
            }`;
          const img = await loadImage(iconPath);
          imageMap.set(shape.id, img);
        }
      }

      // Now draw everything
      shapes.forEach(shape => {
        if (shape.type === "cloud-icon" && shape.cloudIcon) {
          // Draw cloud icon background
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = "#d1d5db";
          ctx.lineWidth = 2;
          const radius = 12;
          ctx.beginPath();
          ctx.roundRect(shape.x, shape.y, shape.width, shape.height, radius);
          ctx.fill();
          ctx.stroke();

          // Draw the loaded icon image
          const img = imageMap.get(shape.id);
          if (img) {
            const padding = 15;
            const imgSize = Math.min(shape.width, shape.height) - padding * 2;
            const imgX = shape.x + (shape.width - imgSize) / 2;
            const imgY = shape.y + (shape.height - imgSize) / 2;
            ctx.drawImage(img, imgX, imgY, imgSize, imgSize);
          }

          // Draw text
          if (shape.text) {
            ctx.fillStyle = "#1f2937";
            ctx.font = "bold 14px Arial";
            ctx.textAlign = "center";
            ctx.fillText(
              shape.text,
              shape.x + shape.width / 2,
              shape.y + shape.height + 25
            );
          }
        } else if (shape.type === "text") {
          // Draw text shape
          if (shape.text) {
            ctx.fillStyle = shape.color || "#000000";
            ctx.font = `${shape.fontStyle || "normal"} ${
              shape.fontWeight || "normal"
            } ${shape.fontSize || 16}px ${shape.fontFamily || "Arial"}`;
            ctx.textAlign = (shape.textAlign || "left") as CanvasTextAlign;
            ctx.textBaseline = "top";

            // Apply text decoration
            if (shape.textDecoration === "underline") {
              const textWidth = ctx.measureText(shape.text).width;
              ctx.beginPath();
              ctx.moveTo(shape.x, shape.y + (shape.fontSize || 16) + 2);
              ctx.lineTo(
                shape.x + textWidth,
                shape.y + (shape.fontSize || 16) + 2
              );
              ctx.strokeStyle = shape.color || "#000000";
              ctx.lineWidth = 1;
              ctx.stroke();
            }

            // Draw the text
            let textX = shape.x;
            if (shape.textAlign === "center") {
              textX = shape.x + shape.width / 2;
            } else if (shape.textAlign === "right") {
              textX = shape.x + shape.width;
            }

            ctx.fillText(shape.text, textX, shape.y);
          }
        } else if (
          shape.type === "rectangle" ||
          shape.type === "circle" ||
          shape.type === "sticky"
        ) {
          // Draw shape with fill color and opacity
          const fillColor = shape.color || "#3B82F6";
          const opacity =
            shape.fillOpacity !== undefined ? shape.fillOpacity : 1;

          // Set global alpha for fill
          ctx.globalAlpha = opacity;
          ctx.fillStyle = fillColor;

          if (shape.type === "circle") {
            const centerX = shape.x + shape.width / 2;
            const centerY = shape.y + shape.height / 2;
            const radius = Math.min(shape.width, shape.height) / 2;
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
            ctx.fill();

            // Reset alpha for border
            ctx.globalAlpha = 1;
            ctx.strokeStyle = shape.borderColor || "#000000";
            ctx.lineWidth = shape.borderWidth || 2;
            ctx.stroke();
          } else {
            // Fill the rectangle
            ctx.fillRect(shape.x, shape.y, shape.width, shape.height);

            // Reset alpha for border
            ctx.globalAlpha = 1;
            ctx.strokeStyle = shape.borderColor || "#000000";
            ctx.lineWidth = shape.borderWidth || 2;
            ctx.strokeRect(shape.x, shape.y, shape.width, shape.height);
          }

          // Reset global alpha
          ctx.globalAlpha = 1;
        }
      });

      // Helper function to draw arrowhead
      const drawArrowhead = (
        ctx: CanvasRenderingContext2D,
        fromX: number,
        fromY: number,
        toX: number,
        toY: number
      ) => {
        const headLength = 20;
        const angle = Math.atan2(toY - fromY, toX - fromX);

        ctx.fillStyle = "#8b5cf6";
        ctx.beginPath();
        ctx.moveTo(toX, toY);
        ctx.lineTo(
          toX - headLength * Math.cos(angle - Math.PI / 7),
          toY - headLength * Math.sin(angle - Math.PI / 7)
        );
        ctx.lineTo(
          toX - headLength * Math.cos(angle + Math.PI / 7),
          toY - headLength * Math.sin(angle + Math.PI / 7)
        );
        ctx.closePath();
        ctx.fill();
      };

      // Draw connections AFTER shapes (on top)
      console.log("Drawing connections:", connections.length);
      connections.forEach(conn => {
        const fromShape = shapes.find(s => s.id === conn.from);
        const toShape = shapes.find(s => s.id === conn.to);

        if (fromShape && toShape) {
          const fromX = fromShape.x + fromShape.width / 2;
          const fromY = fromShape.y + fromShape.height / 2;
          const toX = toShape.x + toShape.width / 2;
          const toY = toShape.y + toShape.height / 2;

          console.log("Drawing arrow from", fromX, fromY, "to", toX, toY);

          ctx.strokeStyle = "#8b5cf6";
          ctx.lineWidth = 3;
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.moveTo(fromX, fromY);
          ctx.lineTo(toX, toY);
          ctx.stroke();

          console.log("Drawing arrowhead");
          drawArrowhead(ctx, fromX, fromY, toX, toY);
        }
      });

      // Export based on format
      if (format === "pdf") {
        const { jsPDF } = await import("jspdf");
        const imgData = canvas.toDataURL("image/png");
        const pdf = new jsPDF({
          orientation: canvas.width > canvas.height ? "landscape" : "portrait",
          unit: "px",
          format: [canvas.width, canvas.height],
        });
        pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
        pdf.save(`architecture-${Date.now()}.pdf`);
      } else {
        const mimeType = format === "jpg" ? "image/jpeg" : "image/png";
        canvas.toBlob(
          blob => {
            if (blob) {
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.download = `architecture-${Date.now()}.${format}`;
              link.href = url;
              link.click();
              URL.revokeObjectURL(url);
            }
          },
          mimeType,
          0.95
        );
      }
    } catch (error) {
      console.error("Export error:", error);
      alert(
        "Export failed. Please try again or use browser screenshot (Cmd/Ctrl + Shift + S)."
      );
    }
  };

  // Helper function to create SVG from shapes
  const createSVGFromShapes = () => {
    const width = Math.max(...shapes.map(s => s.x + s.width), 1000);
    const height = Math.max(...shapes.map(s => s.y + s.height), 800);

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`;

    // Define arrowhead marker
    svg += `<defs>
      <marker id="arrowhead" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth">
        <path d="M0,0 L0,6 L9,3 z" fill="#8b5cf6" />
      </marker>
    </defs>`;

    svg += `<rect width="100%" height="100%" fill="none"/>`;

    // Draw connections with arrowheads
    connections.forEach(conn => {
      const fromShape = shapes.find(s => s.id === conn.from);
      const toShape = shapes.find(s => s.id === conn.to);
      if (fromShape && toShape) {
        svg += `<line x1="${fromShape.x + fromShape.width / 2}" y1="${
          fromShape.y + fromShape.height / 2
        }" x2="${toShape.x + toShape.width / 2}" y2="${
          toShape.y + toShape.height / 2
        }" stroke="#8b5cf6" stroke-width="3" marker-end="url(#arrowhead)"/>`;
      }
    });

    // Draw shapes
    shapes.forEach(shape => {
      if (shape.type === "rectangle") {
        svg += `<rect x="${shape.x}" y="${shape.y}" width="${
          shape.width
        }" height="${shape.height}" fill="${
          shape.color || "#3B82F6"
        }" stroke="${shape.borderColor || "#000"}" stroke-width="${
          shape.borderWidth || 2
        }"/>`;
      } else if (shape.type === "circle") {
        const centerX = shape.x + shape.width / 2;
        const centerY = shape.y + shape.height / 2;
        const radius = Math.min(shape.width, shape.height) / 2;
        svg += `<circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="${
          shape.color || "#3B82F6"
        }" stroke="${shape.borderColor || "#000"}" stroke-width="${
          shape.borderWidth || 2
        }"/>`;
      } else if (shape.type === "cloud-icon") {
        svg += `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" fill="#f3f4f6" stroke="#d1d5db" stroke-width="1" rx="8"/>`;
        if (shape.text) {
          svg += `<text x="${shape.x + shape.width / 2}" y="${
            shape.y + shape.height + 20
          }" text-anchor="middle" font-family="Arial" font-size="14">${
            shape.text
          }</text>`;
        }
      } else if (shape.type === "text" && shape.text) {
        // Add text shape to SVG
        const textAnchor =
          shape.textAlign === "center"
            ? "middle"
            : shape.textAlign === "right"
            ? "end"
            : "start";
        let textX = shape.x;
        if (shape.textAlign === "center") {
          textX = shape.x + shape.width / 2;
        } else if (shape.textAlign === "right") {
          textX = shape.x + shape.width;
        }

        const fontWeight = shape.fontWeight === "bold" ? "bold" : "normal";
        const fontStyle = shape.fontStyle === "italic" ? "italic" : "normal";
        const textDecoration =
          shape.textDecoration === "underline" ? "underline" : "none";

        svg += `<text x="${textX}" y="${
          shape.y
        }" text-anchor="${textAnchor}" font-family="${
          shape.fontFamily || "Arial"
        }" font-size="${
          shape.fontSize || 16
        }" font-weight="${fontWeight}" font-style="${fontStyle}" text-decoration="${textDecoration}" fill="${
          shape.color || "#000000"
        }">${shape.text}</text>`;
      }
    });

    svg += "</svg>";
    return svg;
  };

  if (!mounted) {
    return null;
  }

  const getCanvasDataForSave = () => {
    if (studioProject) return { shapes, connections };
    const { nodes: canvasNodes, edges: canvasEdges } = reactFlowDataRef.current;
    const rendered = new Set(canvasNodes.map(node => node.id));
    return {
      shapes: [...canvasNodes, ...shapes.filter(shape => !rendered.has(shape.id))],
      connections: canvasEdges.length ? canvasEdges : connections,
    };
  };

  const createNamedArchitecture = async () => {
    const name = saveNameInput.trim();
    if (!name || !userEmail || isSaving) return;
    setIsSaving(true);
    try {
      const data = getCanvasDataForSave();
      const saved = await createArchitecture(name, data.shapes, data.connections);
      setCurrentArchitectureId(saved.id);
      setCurrentArchitectureName(name);
      if (studioProject) setStudioSavedSnapshot(JSON.stringify([shapes, connections]));
      window.dispatchEvent(new Event('architectures-updated'));
      setShowSaveModal(false);
      setSaveNameInput("");
    } catch (error) {
      console.error("Failed to save architecture:", error);
      alert("Failed to save architecture");
    } finally {
      setIsSaving(false);
    }
  };

  const saveDesignerArchitecture = async () => {
    if (isSaving) return;
    if (!userEmail) {
      alert("Please log in to save architectures");
      return;
    }
    if (!currentArchitectureId) {
      setSaveNameInput(`Architecture ${new Date().toLocaleDateString()}`);
      setShowSaveModal(true);
      return;
    }

    setIsSaving(true);
    setSaveSuccess(false);
    try {
      await updateArchitecture(currentArchitectureId, getCanvasDataForSave(), true);
      if (studioProject) setStudioSavedSnapshot(JSON.stringify([shapes, connections]));
      window.dispatchEvent(new Event('architectures-updated'));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
      try {
        const versions = await getVersions(currentArchitectureId);
        setLoadedVersions(previous => ({ ...previous, [currentArchitectureId]: versions }));
      } catch (error) {
        console.warn("Failed to refresh architecture versions:", error);
      }
    } catch (error) {
      console.error("Failed to save architecture:", error);
      alert("Failed to save architecture");
    } finally {
      setIsSaving(false);
    }
  };

  const studioComponents = studioProject ? shapes.map(toStudioComponent).filter(component => Boolean(component.name)) : [];
  const studioSelected = studioComponents.find(component => component.id === selectedShapes[0]);
  const syncStudioCanvas = (nodes: DesignerNode[], edges: DesignerEdge[]) => {
    const ids = new Set(nodes.map(node => node.id));
    const renderedTypes = ['cloud-icon', 'designerService', 'shape', 'shapeNode', 'textNode', 'phase-header'];
    setShapes(previous => [
      ...previous.filter(shape => !ids.has(shape.id) && !renderedTypes.includes(shape.type) && !shape.position),
      ...nodes.map(node => ({ ...node, selected: false }) as unknown as Shape),
    ]);
    setConnections(edges.map(edge => ({
      ...edge,
      from: edge.source,
      to: edge.target,
      rfType: edge.type,
    }) as unknown as Connection));
    setSelectedShapes(previous => previous.filter(id => ids.has(id)));
  };

  const designerCanvas = (
        <ReactFlowDesignerCanvas
          key={canvasResetKey}
          studio={Boolean(studioProject)}
          fitRequest={studioFit}
          onStudioEdit={studioProject ? syncStudioCanvas : undefined}
          initialNodes={[
            ...shapes
              .filter(s => s.type === 'cloud-icon' && s.cloudIcon)
              .map(s => ({
                id: s.id,
                type: 'designerService',
                position: { x: s.x, y: s.y },
                data: {
                  label: studioProject ? toStudioComponent(s).name : s.cloudIcon?.name?.replace(/_/g, ' ') || s.text || 'Service',
                  serviceKey: s.cloudIcon?.name || 'cloud_generic',
                  ...(studioProject ? s.nodeData : undefined),
                  category: s.cloudIcon?.category || 'General',
                  provider: s.cloudIcon?.provider || 'gcp',
                  iconPath: s.cloudIcon?.path || '/logo-cloud/gcp_svg/cloud_generic.svg',
                },
              })),
            ...(shapes as any[])
              .filter(s => s.type === 'phase-header' || s.isPhaseHeader)
              .map(phaseHeaderToNode),
          ] as any}
          initialEdges={connections.map((c: any) => {
            if (c && (c.source || c.target)) {
              return {
                id: c.id,
                source: c.source,
                target: c.target,
                sourceHandle: normalizeEdgeHandle(c.sourceHandle, 'source'),
                targetHandle: normalizeEdgeHandle(c.targetHandle, 'target'),
                type: c.rfType || c.type || 'custom',
                style: typeof c.style === 'object' ? c.style : undefined,
                markerEnd: c.markerEnd || undefined,
                markerStart: c.markerStart || undefined,
                animated: c.animated || false,
                data: c.data || { label: c.label || '' },
              };
            }
            return {
              id: c.id,
              source: c.from,
              target: c.to,
              sourceHandle: normalizeEdgeHandle(c.sourceHandle, 'source'),
              targetHandle: normalizeEdgeHandle(c.targetHandle, 'target'),
              type: 'custom',
              data: { label: c.label || '' },
            };
          }) as any}
          onNodesChange={(newNodes: any) => {
            // Sync ReactFlow nodes back to shapes - both update existing AND add new
            setShapes(prev => {
              const prevIds = new Set(prev.map(s => s.id));
              const nodeMap = new Map(newNodes.map((n: any) => [n.id, n]));

              // Update existing shapes
              const updated = prev.map(shape => {
                const node = nodeMap.get(shape.id) as any;
                if (node && shape.type === 'cloud-icon') {
                  return {
                    ...shape,
                    x: node.position?.x ?? shape.x,
                    y: node.position?.y ?? shape.y,
                  };
                }
                return shape;
              });

              // Add new nodes that don't exist in shapes yet (from ReactFlow drag-drop)
              const newShapes: Shape[] = [];
              for (const node of newNodes) {
                if (!prevIds.has(node.id) && node.type === 'designerService' && node.data) {
                  const newShape: Shape = {
                    id: node.id,
                    type: 'cloud-icon',
                    x: node.position?.x ?? 100,
                    y: node.position?.y ?? 100,
                    width: node.width || 120,
                    height: node.height || 120,
                    color: '#FFFFFF',
                    cloudIcon: {
                      provider: node.data.provider || 'gcp',
                      name: node.data.serviceKey || node.data.label || 'Service',
                      path: node.data.iconPath || `/logo-cloud/gcp_svg/${node.data.serviceKey || 'cloud_generic'}.svg`,
                      category: node.data.category,
                    },
                    nodeData: node.data,
                    borderWidth: 0,
                    fillOpacity: 0,
                  };
                  newShapes.push(newShape);
                }
              }

              return [...updated, ...newShapes];
            });
          }}
          onEdgesChange={(newEdges: any) => {
            // Sync ReactFlow edges back to connections
            setConnections(
              newEdges.map((e: any) => ({
                id: String(e.id),
                from: String(e.source || ''),
                to: String(e.target || ''),
                source: String(e.source || ''),
                target: String(e.target || ''),
                sourceHandle: e.sourceHandle ?? null,
                targetHandle: e.targetHandle ?? null,
                rfType: String(e.type || 'custom'),
                type: 'elbow' as const,
                style: (e.style && typeof e.style === 'object') ? e.style : (e.style || 'solid'),
                color: (e.style && typeof e.style === 'object' && e.style.stroke) ? e.style.stroke : '#3B82F6',
                label: e.data?.label || '',
                markerEnd: e.markerEnd || undefined,
                markerStart: e.markerStart || undefined,
                animated: e.animated || false,
                data: e.data || { label: e.data?.label || '' },
              }))
            );
          }}
          onSave={(nodes: any, edges: any) => {
            // Store current ReactFlow data in ref for saving
            reactFlowDataRef.current = { nodes, edges };
          }}
          onEdgeSelect={(edgeId: string | null) => {
            setSelectedConnection(edgeId);
          }}
          onNodeSelect={(nodeId: string | null) => {
            if (nodeId) {
              setSelectedShapes([nodeId]);
              if (studioProject) setStudioContextTab('inspector');
            } else {
              setSelectedShapes([]);
            }
          }}
          externalNodes={[
            // Handle ReactFlow nodes loaded from DB (already in correct format)
            ...(shapes as any[])
              .filter(s => s.type === 'designerService' || s.type === 'shape' || s.type === 'shapeNode' || s.type === 'textNode' || s.type === 'text')
              .filter(s => s.position && s.data) // Must have ReactFlow structure
              .map(s => s), // Pass through as-is
            // Cloud service icons (old format)
            ...shapes
              .filter(s => s.type === 'cloud-icon' && s.cloudIcon && !s.position)
              .map(s => ({
                id: s.id,
                type: 'designerService',
                position: { x: s.x, y: s.y },
                data: {
                  label: studioProject ? toStudioComponent(s).name : s.cloudIcon?.name?.replace(/_/g, ' ') || s.text || 'Service',
                  serviceKey: s.cloudIcon?.name || 'cloud_generic',
                  ...(studioProject ? s.nodeData : undefined),
                  category: s.cloudIcon?.category || 'General',
                  provider: s.cloudIcon?.provider || 'gcp',
                  iconPath: s.cloudIcon?.path || '/logo-cloud/gcp_svg/cloud_generic.svg',
                  backgroundColor: s.color,
                  borderColor: s.borderColor,
                  borderWidth: s.borderWidth,
                  fillOpacity: s.fillOpacity,
                  width: s.width,
                  height: s.height,
                },
              })),
            // Regular shapes (old format - rectangle, circle, triangle, diamond, etc.)
            ...(shapes as any[])
              .filter(s => s.type !== 'cloud-icon' && s.type !== 'text' && s.type !== 'pen' && s.type !== 'sticky' && s.type !== 'designerService' && s.type !== 'shape' && s.type !== 'shapeNode' && s.type !== 'phase-header' && !s.isPhaseHeader && !s.position)
              .map(s => ({
                id: s.id,
                type: 'shape',
                position: { x: s.x, y: s.y },
                data: {
                  label: s.text || '',
                  shapeType: s.specificShapeId || s.type,
                  fill: s.color,
                  stroke: s.borderColor || '#3B82F6',
                  strokeWidth: s.borderWidth || 2,
                  fillOpacity: s.fillOpacity !== undefined ? s.fillOpacity : 1,
                  width: s.width,
                  height: s.height,
                },
              })),
            // Phase header labels (tiered-phase layout)
            ...(shapes as any[])
              .filter(s => s.type === 'phase-header' || s.isPhaseHeader)
              .map(phaseHeaderToNode),
          ] as any}
          externalEdges={connections.map((c: any) => {
            const normalizeEdgeStyle = (raw: any): Record<string, any> => {
              if (!raw) return {};
              if (typeof raw === 'object') return raw;
              if (typeof raw !== 'string') return {};
              const s = raw;
              if (s === 'dashed') return { strokeDasharray: '8 4' };
              if (s === 'dotted') return { strokeDasharray: '3 3' };
              if (s === 'dash-dot') return { strokeDasharray: '8 3 2 3' };
              if (s === 'dash-dot-dot') return { strokeDasharray: '8 3 2 3 2 3' };
              if (s === 'long-dash') return { strokeDasharray: '12 6' };
              return {};
            };

            if (c && (c.source || c.target)) {
              return {
                ...c,
                type: c.rfType || c.type || 'step',
                sourceHandle: normalizeEdgeHandle(c.sourceHandle, 'source'),
                targetHandle: normalizeEdgeHandle(c.targetHandle, 'target'),
                style: normalizeEdgeStyle(c.style),
                markerEnd: c.markerEnd || undefined,
                animated: c.animated || false,
                data: c.data || { label: c.label || '' },
              };
            }
            return {
              id: c.id,
              source: c.from,
              target: c.to,
              sourceHandle: normalizeEdgeHandle(c.sourceHandle, 'source'),
              targetHandle: normalizeEdgeHandle(c.targetHandle, 'target'),
              type: c.rfType || c.type || 'step',
              style: normalizeEdgeStyle(c.style),
              markerEnd: c.markerEnd || undefined,
              animated: c.animated || false,
              data: c.data || {
                label: c.label || '',
                strokeColor: typeof c.style === 'object' ? c.style?.stroke : undefined,
                strokeWidth: typeof c.style === 'object' ? c.style?.strokeWidth : undefined,
                strokeStyle: typeof c.style === 'object' && c.style?.strokeDasharray === '8 4' ? 'dashed' : typeof c.style === 'object' && c.style?.strokeDasharray === '3 3' ? 'dotted' : 'solid',
              },
            };
          }) as any}
          previewNodes={previewNodes as any}
          previewEdges={previewEdges as any}
          selectedEdgeStyle={reactFlowEdgeStyle}
          selectedShapeStyle={reactFlowShapeStyle}
          selectedTool={selectedTool}
          onToolChange={(tool) => setSelectedTool(tool ?? 'select')}
          onOpenServiceConfig={studioProject ? (info) => {
            setSelectedShapes([info.serviceId]);
            setStudioContextTab('inspector');
          } : handleOpenServiceConfig}
          architectureId={currentArchitectureId ? String(currentArchitectureId) : `session-${typeof window !== 'undefined' ? (window as any).__pisalesSessionId || ((window as any).__pisalesSessionId = Date.now()) : 'default'}`}
        />
  );
  const designerChat = (
      <DianaDesignerChat
        studio={studioProject ? {
          project: studioProject,
          email: userEmail,
          selected: studioSelected,
          prompt: studioPrompt,
          review: studioReview,
          historyHref: platform === 'enterprise_platform' ? '/enterprise-platform/presales-bot' : '/platform/presales-bot',
          onShowPreview: () => {
            if (studioView === 'conversation') setStudioView('split');
            setStudioFit(previous => previous + 1);
          },
        } : undefined}
        currentArchitecture={{
          shapes: studioProject ? shapes.map(toCasperShape) : shapes,
          connections: studioProject ? connections.map(connection => ({
            ...connection, from: connection.from || connection.source, to: connection.to || connection.target,
          })) : connections,
        }}
        onArchitectureUpdate={(newShapes, newConnections) => {
          setShapes(newShapes);
          setConnections(newConnections);
          setPreviewNodes(null);
          setPreviewEdges(null);
        }}
        onPreviewUpdate={(pShapes, pConnections) => {
          // Convert shapes/connections from Diana shadow layout into ReactFlow preview nodes/edges
          if (!pShapes || !pConnections) {
            setPreviewNodes(null);
            setPreviewEdges(null);
            return;
          }
          const nodes = [
            ...(pShapes as any[])
              .filter(s => s.type === 'cloud-icon' && s.cloudIcon)
              .map(s => ({
                id: s.id,
                type: 'designerService',
                position: { x: s.x, y: s.y },
                data: {
                  label: studioProject ? toStudioComponent(s).name : s.cloudIcon?.name?.replace(/_/g, ' ') || s.text || 'Service',
                  serviceKey: s.cloudIcon?.name || 'cloud_generic',
                  category: s.cloudIcon?.category || 'General',
                  provider: s.cloudIcon?.provider || 'gcp',
                  iconPath: s.cloudIcon?.path || '/logo-cloud/gcp_svg/cloud_generic.svg',
                  width: s.width,
                  height: s.height,
                  _changeType: s._changeType || 'added',
                },
                width: s.width,
                height: s.height,
              })),
            ...(pShapes as any[])
              .filter(s => s.type === 'phase-header' || s.isPhaseHeader)
              .map(phaseHeaderToNode),
          ];

          // Preserve Diana's rich per-connection styling (color, width, dash,
          // animation, routing handles) so the preview looks like the real diagram.
          const edges = (pConnections as any[]).map(c => {
            const dash = c.style?.strokeDasharray;
            const strokeStyle = (dash && String(dash) !== '0' && String(dash) !== 'none')
              ? (String(dash).startsWith('2') || String(dash).startsWith('3') ? 'dotted' : 'dashed')
              : 'solid';
            return {
              id: c.id,
              source: c.from,
              target: c.to,
              sourceHandle: c.sourceHandle,
              targetHandle: c.targetHandle,
              type: c.type || 'custom',
              animated: c.animated || false,
              label: c.label || '',
              style: c.style || {},
              data: {
                label: c.label || '',
                strokeColor: c.style?.stroke,
                strokeWidth: c.style?.strokeWidth,
                strokeStyle,
                animated: c.animated || false,
              },
            };
          });

          setPreviewNodes(nodes as any);
          setPreviewEdges(edges as any);
        }}
        analyzeRequest={dianaAnalyzeRequest}
        onAnalyzeComplete={() => setDianaAnalyzeRequest(null)}
        isOpen={Boolean(studioProject) || isDianaPanelOpen}
        onClose={() => setIsDianaPanelOpen(false)}
      />
  );
  const architectureDialogs = (
    <>
      {/* Saved Architectures Modal */}
      <AnimatePresence>
        {showSavedArchitectures && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
            onClick={() => setShowSavedArchitectures(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-gray-200 p-6">
                <h2 className="text-xl font-bold text-gray-800">
                  My Architectures
                </h2>
                <button
                  onClick={() => setShowSavedArchitectures(false)}
                  className="rounded-lg p-2 transition-colors hover:bg-gray-100"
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
              <div className="max-h-[60vh] overflow-y-auto p-6">
                {!userEmail ? (
                  <div className="py-12 text-center text-gray-500">
                    <svg
                      className="mx-auto mb-4 h-16 w-16 text-gray-300"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                      />
                    </svg>
                    <p className="text-lg font-medium">Please log in</p>
                    <p className="mt-2 text-sm">
                      Log in to save and view your architectures
                    </p>
                  </div>
                ) : archLoading ? (
                  <div className="py-12 text-center text-gray-500">
                    <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent"></div>
                    <p>Loading architectures...</p>
                  </div>
                ) : dbArchitectures.length === 0 ? (
                  <div className="py-12 text-center text-gray-500">
                    <svg
                      className="mx-auto mb-4 h-16 w-16 text-gray-300"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                      />
                    </svg>
                    <p className="text-lg font-medium">
                      No saved architectures yet
                    </p>
                    <p className="mt-2 text-sm">
                      Create an architecture and click Save to store it here
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {dbArchitectures.map((arch: any) => (
                      <details
                        key={arch.id}
                        className="group"
                        onToggle={async e => {
                          // Load versions when expanding
                          if ((e.currentTarget as HTMLDetailsElement).open && !loadedVersions[arch.id]) {
                            const versions = await getVersions(arch.id);
                            setLoadedVersions(prev => ({
                              ...prev,
                              [arch.id]: versions,
                            }));
                          }
                        }}
                      >
                        <summary className="cursor-pointer list-none rounded-lg border border-gray-200 p-4 transition-all hover:border-blue-300 hover:bg-blue-50/50">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <svg
                                className="h-4 w-4 text-gray-400 transition-transform group-open:rotate-90"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M9 5l7 7-7 7"
                                />
                              </svg>
                              <div>
                                <h3 className="font-semibold text-gray-800">
                                  {arch.name}
                                </h3>
                                <p className="text-sm text-gray-500">
                                  {new Date(arch.updated_at).toLocaleString()} •{" "}
                                  {arch.shapes?.length || 0} components •{" "}
                                  {arch.version_count || 1} version(s)
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              {/* Rename button */}
                              <button
                                onClick={e => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  setSelectedArchForAction(arch);
                                  setRenameInput(arch.name);
                                  setShowRenameArchModal(true);
                                }}
                                className="rounded-lg p-2 text-blue-500 transition-colors hover:bg-blue-100"
                                title="Rename architecture"
                              >
                                <svg
                                  className="h-4 w-4"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                                  />
                                </svg>
                              </button>
                              {/* Delete button */}
                              <button
                                onClick={e => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  setSelectedArchForAction(arch);
                                  setShowDeleteArchModal(true);
                                }}
                                className="rounded-lg p-2 text-red-500 transition-colors hover:bg-red-100"
                                title="Delete architecture"
                              >
                                <svg
                                  className="h-4 w-4"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                        </summary>
                        <div className="mt-2 ml-7 space-y-2 pb-2">
                          {/* Latest version (current state) */}
                          <div
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                            className="cursor-pointer rounded-lg border border-blue-200 bg-blue-50 p-3 transition-colors hover:bg-blue-100"
                            onClick={() => {
                              setSelectedArchForAction(arch);
                              setSelectedVersionForAction({
                                shapes: arch.shapes,
                                connections: arch.connections,
                                isLatest: true,
                              });
                              setShowLoadConfirmModal(true);
                            }}
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-sm font-medium text-blue-700">
                                  Latest
                                </span>
                                <p className="text-xs text-blue-600">
                                  {new Date(arch.timestamp).toLocaleString()}
                                </p>
                              </div>
                              <span className="rounded bg-blue-200 px-2 py-1 text-xs text-blue-800">
                                Current
                              </span>
                            </div>
                          </div>
                          {/* Previous versions */}
                          {loadedVersions[arch.id]?.length > 0 ? (
                            loadedVersions[arch.id].map((version: any, idx: number) => (
                              <div
                                key={version.id || idx}
                                className="rounded-lg border border-gray-200 bg-gray-50 p-3 transition-colors hover:bg-gray-100"
                              >
                                <div className="flex items-center justify-between">
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                                    className="flex-1 cursor-pointer"
                                    onClick={() => {
                                      setSelectedArchForAction(arch);
                                      setSelectedVersionForAction({
                                        ...version,
                                        isLatest: false,
                                      });
                                      setShowLoadConfirmModal(true);
                                    }}
                                  >
                                    <span className="text-sm font-medium text-gray-700">
                                      Version {loadedVersions[arch.id].length - idx}
                                    </span>
                                    <p className="text-xs text-gray-500">
                                      {new Date(
                                        version.created_at
                                      ).toLocaleString()}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <span className="mr-2 text-xs text-gray-500">
                                      {version.shapes?.length || 0} components
                                    </span>
                                    {/* Delete version button */}
                                    <button
                                      onClick={e => {
                                        e.stopPropagation();
                                        setSelectedArchForAction(arch);
                                        setSelectedVersionForAction({
                                          ...version,
                                          idx: idx,
                                        });
                                        setShowDeleteVersionModal(true);
                                      }}
                                      className="rounded p-1 text-red-400 transition-colors hover:bg-red-50 hover:text-red-600"
                                      title="Delete this version"
                                    >
                                      <svg
                                        className="h-3 w-3"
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
                              </div>
                            ))
                          ) : (
                            <p className="text-xs text-gray-400 italic">Click to load version history...</p>
                          )}
                        </div>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Save Architecture Modal */}
      <AnimatePresence>
        {showSaveModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
            onClick={() => setShowSaveModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <h2 className="mb-4 text-xl font-bold text-gray-800">
                Save Architecture
              </h2>
              <p className="mb-4 text-gray-600">
                Enter a name for your architecture:
              </p>
              <input
                type="text"
                value={saveNameInput}
                onChange={e => setSaveNameInput(e.target.value)}
                className="mb-6 w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                placeholder="Architecture name..."
                autoFocus
                aria-label="Architecture name"
                onKeyDown={event => {
                  if (event.key === "Enter") void createNamedArchitecture();
                }}
              />
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => {
                    setShowSaveModal(false);
                    setSaveNameInput("");
                  }}
                  className="rounded-lg px-4 py-2 text-gray-600 transition-colors hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={createNamedArchitecture}
                  disabled={isSaving || !saveNameInput.trim()}
                  className="rounded-lg bg-blue-600 px-6 py-2 font-medium text-white transition-colors hover:bg-blue-700"
                >
                  Save
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Architecture Modal */}
      <AnimatePresence>
        {showDeleteArchModal && selectedArchForAction && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
            onClick={() => setShowDeleteArchModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
                  <svg
                    className="h-6 w-6 text-red-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-800">
                    Delete Architecture
                  </h2>
                  <p className="text-sm text-gray-500">This cannot be undone</p>
                </div>
              </div>
              <p className="mb-6 text-gray-600">
                Are you sure you want to delete{" "}
                <strong>"{selectedArchForAction.name}"</strong> and all its
                versions?
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowDeleteArchModal(false)}
                  className="rounded-lg px-4 py-2 text-gray-600 transition-colors hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    try {
                      await deleteArchitecture(selectedArchForAction.id);
                      setShowDeleteArchModal(false);
                      await fetchArchitectures();
                    } catch (err) {
                      console.error("Failed to delete:", err);
                      alert("Failed to delete architecture");
                    }
                  }}
                  className="rounded-lg bg-red-600 px-6 py-2 font-medium text-white transition-colors hover:bg-red-700"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rename Architecture Modal */}
      <AnimatePresence>
        {showRenameArchModal && selectedArchForAction && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
            onClick={() => setShowRenameArchModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <h2 className="mb-4 text-xl font-bold text-gray-800">
                Rename Architecture
              </h2>
              <input
                type="text"
                value={renameInput}
                onChange={e => setRenameInput(e.target.value)}
                className="mb-6 w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                autoFocus
                onKeyDown={async e => {
                  if (e.key === "Enter" && renameInput.trim()) {
                    try {
                      await updateArchitecture(
                        selectedArchForAction.id,
                        { name: renameInput.trim() },
                        false
                      );
                      setShowRenameArchModal(false);
                      await fetchArchitectures();
                    } catch (err) {
                      console.error("Failed to rename:", err);
                    }
                  }
                }}
              />
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowRenameArchModal(false)}
                  className="rounded-lg px-4 py-2 text-gray-600 transition-colors hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    if (!renameInput.trim()) return;
                    try {
                      await updateArchitecture(
                        selectedArchForAction.id,
                        { name: renameInput.trim() },
                        false
                      );
                      setShowRenameArchModal(false);
                      await fetchArchitectures();
                    } catch (err) {
                      console.error("Failed to rename:", err);
                    }
                  }}
                  disabled={isSaving || !saveNameInput.trim()}
                  className="rounded-lg bg-blue-600 px-6 py-2 font-medium text-white transition-colors hover:bg-blue-700"
                >
                  Rename
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Version Modal */}
      <AnimatePresence>
        {showDeleteVersionModal &&
          selectedArchForAction &&
          selectedVersionForAction && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
              onClick={() => setShowDeleteVersionModal(false)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
                onClick={e => e.stopPropagation()}
              >
                <h2 className="mb-2 text-xl font-bold text-gray-800">
                  Delete Version
                </h2>
                <p className="mb-6 text-gray-600">
                  Delete this version from "{selectedArchForAction.name}"?
                </p>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setShowDeleteVersionModal(false)}
                    className="rounded-lg px-4 py-2 text-gray-600 transition-colors hover:bg-gray-100"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await deleteVersion(selectedVersionForAction.id);
                        setShowDeleteVersionModal(false);
                        // Refresh versions
                        const versions = await getVersions(
                          selectedArchForAction.id
                        );
                        setLoadedVersions(prev => ({
                          ...prev,
                          [selectedArchForAction.id]: versions,
                        }));
                      } catch (err) {
                        console.error("Failed to delete version:", err);
                        alert("Failed to delete version");
                      }
                    }}
                    className="rounded-lg bg-red-600 px-6 py-2 font-medium text-white transition-colors hover:bg-red-700"
                  >
                    Delete
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
      </AnimatePresence>

      {/* Load Confirmation Modal */}
      <AnimatePresence>
        {showLoadConfirmModal &&
          selectedArchForAction &&
          selectedVersionForAction && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
              onClick={() => setShowLoadConfirmModal(false)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
                onClick={e => e.stopPropagation()}
              >
                <h2 className="mb-2 text-xl font-bold text-gray-800">
                  Load Architecture
                </h2>
                <p className="mb-6 text-gray-600">
                  Load "{selectedArchForAction.name}"? This will replace your
                  current canvas.
                </p>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setShowLoadConfirmModal(false)}
                    className="rounded-lg px-4 py-2 text-gray-600 transition-colors hover:bg-gray-100"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      setCanvasResetKey(k => k + 1);
                      reactFlowDataRef.current = { nodes: [], edges: [] };
                      setSelectedShapes([]);
                      setSelectedConnection(null);
                      setShapes(selectedVersionForAction.shapes || []);
                      setConnections(selectedVersionForAction.connections || []);
                      setCurrentArchitectureId(selectedArchForAction.id);
                      setCurrentArchitectureName(selectedArchForAction.name);
                      if (studioProject) {
                        historyRef.current = [];
                        historyIndexRef.current = -1;
                        isRestoringHistoryRef.current = false;
                        setStudioSavedSnapshot(JSON.stringify([selectedVersionForAction.shapes || [], selectedVersionForAction.connections || []]));
                      }
                      setShowLoadConfirmModal(false);
                      setShowSavedArchitectures(false);
                    }}
                    className="rounded-lg bg-blue-600 px-6 py-2 font-medium text-white transition-colors hover:bg-blue-700"
                  >
                    Load
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
      </AnimatePresence>
    </>
  );

  if (studioProject) {
    return (
      <>
        <IntelligentStudio
          project={studioProject}
          projectHref={studioProjectHref}
          architectureName={currentArchitectureName}
          view={studioView}
          onViewChange={setStudioView}
          contextTab={studioContextTab}
          onContextChange={setStudioContextTab}
          assistant={designerChat}
          canvas={designerCanvas}
          catalog={CLOUD_ICONS}
          components={studioComponents}
          selected={studioSelected}
          connectionCount={connections.length}
          hasPreview={Boolean(previewNodes)}
          onAdd={(provider, service, category) => {
            const id = 'studio-service-' + crypto.randomUUID();
            const previous = shapes[shapes.length - 1];
            const position = previous?.position ?? { x: previous?.x ?? 0, y: previous?.y ?? -128 };
            setShapes(current => [...current, {
              id,
              type: 'cloud-icon',
              x: position.x,
              y: position.y + 128,
              width: 176,
              height: 72,
              color: '#ffffff',
              cloudIcon: { provider, name: service, category, path: getCloudServiceIconPath(provider, service) },
            } as Shape]);
            setSelectedShapes([id]);
            setStudioContextTab('inspector');
          }}
          onConfigure={(id, configuration) => {
            setShapes(previous => previous.map(shape => {
              if (shape.id !== id) return shape;
              if (shape.position && shape.data) {
                return { ...shape, data: { ...shape.data, configuration } };
              }
              return { ...shape, nodeData: { ...shape.nodeData, configuration } };
            }));
          }}
          onAsk={askStudioCasper}
          onReview={() => {
            if (studioView === 'canvas') setStudioView('split');
            setStudioReview(previous => previous + 1);
          }}
          onUndo={handleUndo}
          canUndo={canUndo}
          onFit={() => setStudioFit(previous => previous + 1)}
          onOpen={() => { void fetchArchitectures(); setShowSavedArchitectures(true); }}
          onSave={saveDesignerArchitecture}
          saveStatus={currentArchitectureId && studioSavedSnapshot === JSON.stringify([shapes, connections]) ? 'Saved' : 'Draft'}
          saving={isSaving}
        />
        {architectureDialogs}
      </>
    );
  }

  return (
    <div
      className="flex h-screen overflow-hidden bg-gradient-to-br from-slate-50 via-white to-purple-50/30"
      suppressHydrationWarning
    >
      {/* Cloud Icons Sidebar - Now Below Buttons on Left */}
      <AnimatePresence>
        {activePanel === "cloud" && (
          <motion.div
            className="fixed top-16 bottom-4 left-4 z-40 flex w-64 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl"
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
                  <svg
                    className="absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                </div>
              </div>

              {CLOUD_ICONS[selectedProvider].map(({ category, services }) => {
                const filteredServices = services.filter(service =>
                  service.toLowerCase().includes(searchQuery.toLowerCase())
                );

                if (filteredServices.length === 0 && searchQuery) return null;

                const isExpanded =
                  expandedCategories.includes(category) ||
                  searchQuery.length > 0;

                return (
                  <div key={category} className="mb-2">
                    <button
                      onClick={() => toggleCategory(category)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2">
                        <svg
                          className={`h-3 w-3 text-slate-400 transition-transform ${
                            isExpanded ? "rotate-90" : "rotate-0"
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
                        {category}
                      </span>
                      <span className="text-xs font-semibold text-slate-400">
                        {filteredServices.length}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="space-y-1 px-2 py-1">
                        {filteredServices.map(service => (
                          <div
                            key={service}
                            draggable
                            onDragStart={e =>
                              handleCloudIconDragStart(
                                e,
                                selectedProvider,
                                service,
                                category
                              )
                            }
                            className="group flex cursor-move items-center gap-2 rounded-lg border border-slate-100 bg-white px-2 py-1.5 transition-all hover:bg-slate-50"
                            title={`Drag ${service} to canvas`}
                          >
                            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded bg-blue-50 group-hover:bg-blue-100">
                              <Image
                                src={getCloudServiceIconPath(selectedProvider, service)}
                                alt={service}
                                width={24}
                                height={24}
                                unoptimized
                                className="h-6 w-6 object-contain"
                                onError={e => {
                                  const target = e.currentTarget;
                                  // Try provider-specific fallbacks then generic
                                  if (!target.dataset.fallback) {
                                    target.dataset.fallback = '1';
                                    const categoryIcon = getCategoryIconPath(category);
                                    target.src = categoryIcon;
                                  } else if (target.dataset.fallback === '1') {
                                    target.dataset.fallback = '2';
                                    target.src = "/logo-cloud/gcp_svg/cloud_generic.svg";
                                  }
                                }}
                              />
                            </div>
                            <span className="flex-1 text-xs font-medium text-slate-700 group-hover:text-slate-900">
                              {service.replace(/-/g, " ").replace(/_/g, " ")}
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

      {/* Unified Toggle Buttons - Top Left */}
      {mounted && (
        <div className="fixed top-4 left-4 z-50 flex gap-2">
          <button
            onClick={() => {
              setActivePanel(activePanel === "shapes" ? null : "shapes");
              if (activePanel !== "shapes") {
                setIsDianaPanelOpen(false);
                setIsScenarioPanelOpen(false);
              }
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition-all duration-200 ${
              activePanel === "shapes"
                ? "bg-gradient-to-r from-slate-600 to-slate-500 text-white"
                : "border border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <rect x="3" y="3" width="7" height="7" strokeWidth="2" />
              <circle cx="17.5" cy="6.5" r="3.5" strokeWidth="2" />
              <path
                d="M14 14l6 6M14 20l6-6"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            Shapes
          </button>
          <button
            onClick={() => {
              setActivePanel(activePanel === "cloud" ? null : "cloud");
              if (activePanel !== "cloud") {
                setIsDianaPanelOpen(false);
                setIsScenarioPanelOpen(false);
              }
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition-all duration-200 ${
              activePanel === "cloud"
                ? "bg-gradient-to-r from-slate-600 to-slate-500 text-white"
                : "border border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.4 4.4 0 003 15z"
              />
            </svg>
            Cloud
          </button>
          <button
            onClick={() => {
              setIsDianaPanelOpen(!isDianaPanelOpen);
              if (!isDianaPanelOpen) {
                setActivePanel(null);
                setIsScenarioPanelOpen(false);
              }
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition-all duration-200 ${
              isDianaPanelOpen
                ? "bg-gradient-to-r from-slate-600 to-slate-500 text-white"
                : "border border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Image
              src="/Diana.png"
              alt="Casper"
              width={20}
              height={20}
              className="w-5 h-5 rounded-full object-cover"
            />
            Casper
          </button>
          <button
            onClick={() => {
              setIsScenarioPanelOpen(!isScenarioPanelOpen);
              if (!isScenarioPanelOpen) {
                setActivePanel(null);
                setIsDianaPanelOpen(false);
              }
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition-all duration-200 ${
              isScenarioPanelOpen
                ? "bg-gradient-to-r from-slate-600 to-slate-500 text-white"
                : "border border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
            </svg>
            Scenarios
          </button>
        </div>
      )}

      {/* Integrated Shape Library + Format Panel */}
      {mounted && (
        <AnimatePresence>
          {activePanel === "shapes" && (
            <motion.div
              className="fixed top-16 bottom-4 left-4 z-40 flex w-64 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl"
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
                <div className="mt-2 mb-2 border-t border-indigo-200/50 pt-2">
                  <button
                    onClick={() => {
                      setExpandedCategories(prev =>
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
                          expandedCategories.includes("format")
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
                  {expandedCategories.includes("format") && (
                    <div className="space-y-3 p-3">
                      {/* Arrange */}
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold tracking-wider text-slate-700 uppercase">
                          Arrange
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            onClick={() => alignSelectedShapes("left")}
                            className="flex items-center justify-center rounded-md border border-indigo-200 p-1.5 transition-colors hover:bg-slate-50"
                            title="Align Left"
                          >
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path d="M4 22V2" />
                              <path d="M4 6h16" />
                              <path d="M4 12h10" />
                              <path d="M4 18h14" />
                            </svg>
                          </button>
                          <button
                            onClick={() => alignSelectedShapes("center")}
                            className="flex items-center justify-center rounded-md border border-indigo-200 p-1.5 transition-colors hover:bg-slate-50"
                            title="Align Center"
                          >
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path d="M12 2v20" />
                              <path d="M4 6h16" />
                              <path d="M8 12h8" />
                              <path d="M6 18h12" />
                            </svg>
                          </button>
                          <button
                            onClick={() => alignSelectedShapes("right")}
                            className="flex items-center justify-center rounded-md border border-indigo-200 p-1.5 transition-colors hover:bg-slate-50"
                            title="Align Right"
                          >
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path d="M20 22V2" />
                              <path d="M4 6h16" />
                              <path d="M10 12h10" />
                              <path d="M6 18h14" />
                            </svg>
                          </button>
                        </div>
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
                                // Apply to selected shapes immediately
                                if (selectedShapes.length > 0) {
                                  setShapes(prev =>
                                    prev.map(shape =>
                                      selectedShapes.includes(shape.id)
                                        ? { ...shape, fillOpacity: newOpacity }
                                        : shape
                                    )
                                  );
                                }
                              }}
                              className="h-1 w-full cursor-pointer appearance-none rounded-lg bg-indigo-200 accent-indigo-500"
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
                                // Apply to selected shapes immediately
                                if (selectedShapes.length > 0) {
                                  setShapes(prev =>
                                    prev.map(shape =>
                                      selectedShapes.includes(shape.id)
                                        ? { ...shape, borderWidth: newWidth }
                                        : shape
                                    )
                                  );
                                }
                              }}
                              className="h-1 w-full cursor-pointer appearance-none rounded-lg bg-indigo-200 accent-indigo-500"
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
              <div className="border-t border-indigo-200/50 bg-gradient-to-r from-indigo-50/30 to-purple-50/30 p-4">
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
                          // Update ReactFlow shape fill color - use timestamp to force re-render
                          if (selectedShapes.length > 0) {
                            setReactFlowShapeStyle(prev => ({
                              ...prev,
                              fill: newColor,
                              _ts: Date.now() // Force update
                            } as any));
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
                          // Update ReactFlow shape border color - use timestamp to force re-render
                          if (selectedShapes.length > 0) {
                            setReactFlowShapeStyle(prev => ({
                              ...prev,
                              stroke: newColor,
                              _ts: Date.now() // Force update
                            } as any));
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
      )}

      {/* Enhanced Zoom Controls - Bottom Center */}
      <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 transform">
        <div className="flex items-center space-x-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-2xl backdrop-blur-md">
          <button
            onClick={() => setZoom(prev => Math.min(5, prev * 1.2))}
            className="group flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 transition-colors duration-200 hover:border-slate-300 hover:bg-slate-100"
            title="Zoom In - Make objects larger (Ctrl/Cmd + Plus)"
          >
            <svg
              className="h-4 w-4 text-slate-600 group-hover:text-slate-700"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M12 1v6m0 6v6m11-7h-6m-6 0H1" />
            </svg>
          </button>
          <div className="min-w-[60px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs font-bold text-slate-700">
            {Math.round(zoom * 100)}%
          </div>
          <button
            onClick={() => setZoom(prev => Math.max(0.1, prev * 0.8))}
            className="group flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 transition-colors duration-200 hover:border-slate-300 hover:bg-slate-100"
            title="Zoom Out - Make objects smaller (Ctrl/Cmd + Minus)"
          >
            <svg
              className="h-4 w-4 text-slate-600 group-hover:text-slate-700"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M12 9v6m9-5H3" />
            </svg>
          </button>
        </div>
      </div>

      {showExportSelection &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] cursor-crosshair"
            onMouseDown={onExportSelectionMouseDown}
            onMouseMove={onExportSelectionMouseMove}
            onMouseUp={onExportSelectionMouseUp}
            onMouseLeave={onExportSelectionMouseUp}
          >
            {exportSelectionRect && exportSelectionRect.width > 0 && exportSelectionRect.height > 0 && (
              <>
                {/* Selection border only - fully transparent inside */}
                <div
                  className="fixed pointer-events-none"
                  style={{
                    left: exportSelectionRect.left,
                    top: exportSelectionRect.top,
                    width: exportSelectionRect.width,
                    height: exportSelectionRect.height,
                    border: '3px solid #3B82F6',
                    borderRadius: '4px',
                    boxShadow: '0 0 0 2px rgba(59, 130, 246, 0.3), inset 0 0 0 1px rgba(59, 130, 246, 0.2)',
                  }}
                />
              </>
            )}

            <div className="fixed top-6 left-1/2 -translate-x-1/2 bg-black/80 text-white px-5 py-3 rounded-xl text-sm shadow-xl">
              Click and drag to select an area to export as{' '}
              <strong>{exportSelectionFormat.toUpperCase()}</strong>
            </div>

            <div
              className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-white rounded-2xl shadow-2xl p-4 flex items-center gap-4 cursor-default"
              onMouseDown={(e) => e.stopPropagation()}
              onMouseMove={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
            >
              <div className="text-sm text-gray-600">
                <span className="font-semibold text-gray-900">Export as {exportSelectionFormat.toUpperCase()}</span>
                {exportSelectionRect && exportSelectionRect.width > 10 ? (
                  <span className="ml-2 text-blue-600 font-medium">
                    ({Math.round(exportSelectionRect.width)} × {Math.round(exportSelectionRect.height)}px selected)
                  </span>
                ) : (
                  <span className="ml-2 text-gray-400">(No selection)</span>
                )}
              </div>

              <div className="flex items-center gap-2">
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
                  className={`px-4 py-2 rounded-xl transition-colors text-sm font-medium ${
                    isExportingSelection
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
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
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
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
          </div>,
          document.body
        )}

      {/* Export and Action Buttons - Top Center */}
      <div className="fixed top-4 left-1/2 z-40 -translate-x-1/2 transform">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-xl backdrop-blur-md">
          {/* Export Button with Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2 text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-400 hover:bg-slate-50 hover:shadow-md"
              title="Export architecture"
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
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                />
              </svg>
              Export
            </button>

            {/* Export Dropdown Menu */}
            {showExportMenu && (
              <div className="absolute top-full right-0 z-50 mt-2 min-w-[200px] rounded-lg border border-gray-200 bg-white py-2 shadow-xl">
                {/* Export as Files Section */}
                <div className="px-3 py-1 text-xs font-semibold text-gray-500 uppercase">
                  Export as File
                </div>
                <button
                  onClick={() => {
                    const dataStr = JSON.stringify(
                      { services: shapes, connections },
                      null,
                      2
                    );
                    const dataBlob = new Blob([dataStr], {
                      type: "application/json",
                    });
                    const url = URL.createObjectURL(dataBlob);
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = `architecture-${Date.now()}.json`;
                    link.click();
                    URL.revokeObjectURL(url);
                    setShowExportMenu(false);
                  }}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-purple-50"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  JSON
                </button>
                <button
                  onClick={() => {
                    alert("Terraform export coming soon!");
                    setShowExportMenu(false);
                  }}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-purple-50"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
                    />
                  </svg>
                  Terraform
                </button>

                <div className="my-2 border-t border-gray-200"></div>

                {/* Export as Image Section */}
                <div className="px-3 py-1 text-xs font-semibold text-gray-500 uppercase">
                  Export as Image
                </div>
                <button
                  onClick={() => openExportSelection("png")}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-purple-50"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                  PNG
                </button>
                <button
                  onClick={() => openExportSelection("jpg")}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-purple-50"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                  JPG
                </button>
                <button
                  onClick={() => openExportSelection("svg")}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-purple-50"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                    />
                  </svg>
                  SVG
                </button>
                <button
                  onClick={() => openExportSelection("pdf")}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-gray-700 transition-colors hover:bg-purple-50"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                    />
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
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a5 5 0 015 5v2M3 10l5-5M3 10l5 5" />
              </svg>
              Back
            </button>
            <button
              onClick={handleRedo}
              disabled={!canRedo}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-400 hover:bg-slate-50 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40"
              title="Forward to next version"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 10H11a5 5 0 00-5 5v2M21 10l-5-5M21 10l-5 5" />
              </svg>
              Forward
            </button>
          </div>

          {/* Clear All Button */}
          <button
            onClick={() => setShowClearModal(true)}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2 text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-400 hover:bg-slate-50 hover:shadow-md"
            title="Clear all components from canvas"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
              />
            </svg>
            Clear All
          </button>

          {/* Save Button - Creates new version in current architecture's history */}
          <button
            onClick={saveDesignerArchitecture}
            disabled={isSaving}
            className={`flex items-center gap-2 rounded-lg px-5 py-2 text-white shadow-sm transition-all duration-200 hover:shadow-md ${
              saveSuccess
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : isSaving
                  ? 'bg-slate-600 cursor-wait'
                  : 'bg-slate-800 hover:bg-slate-900'
            }`}
            title="Save your cloud architecture design"
          >
            {isSaving ? (
              <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            ) : saveSuccess ? (
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"
                />
              </svg>
            )}
            {isSaving ? 'Saving...' : saveSuccess ? 'Saved!' : 'Save'}
          </button>

          {/* New Architecture Button - Creates a new save and clears canvas */}
          <button
            onClick={async () => {
              // If there's current work, save it first
              if (shapes.length > 0 && currentArchitectureId && userEmail) {
                try {
                  const reactFlowNodes = reactFlowDataRef.current.nodes || [];
                  const reactFlowNodeIds = new Set(reactFlowNodes.map((n: any) => n.id));
                  const nonReactFlowShapes = shapes.filter(s => !reactFlowNodeIds.has(s.id));
                  const allShapesToSave = [...reactFlowNodes, ...nonReactFlowShapes];
                  const edgesToSave = reactFlowDataRef.current.edges?.length > 0
                    ? reactFlowDataRef.current.edges
                    : connections;

                  await updateArchitecture(currentArchitectureId, { shapes: allShapesToSave, connections: edgesToSave }, true);
                  window.dispatchEvent(new Event('architectures-updated'));
                } catch (err) {
                  console.error("Failed to auto-save:", err);
                }
              }

              // Reset to new architecture
              setCurrentArchitectureId(null);
              setCurrentArchitectureName("Untitled Architecture");
              setCanvasResetKey(k => k + 1);
              reactFlowDataRef.current = { nodes: [], edges: [] };
              setShapes([]);
              setConnections([]);
              setSelectedShapes([]);
            }}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-white shadow-sm transition-all duration-200 hover:bg-emerald-700 hover:shadow-md"
            title="Start a new architecture"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            New
          </button>

          {/* My Architectures Button */}
          <button
            onClick={async () => {
              if (userEmail) {
                await fetchArchitectures();
              }
              setShowSavedArchitectures(true);
            }}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-white shadow-sm transition-all duration-200 hover:bg-blue-700 hover:shadow-md"
            title="View your saved architectures"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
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

      {/* Text Formatting Toolbar */}
      {editingText && (
        <motion.div
          className="fixed top-16 left-1/2 z-50 -translate-x-1/2 transform"
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -20, opacity: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
        >
          <div
            className="flex items-center space-x-1 rounded-xl border border-gray-200 bg-white p-3 shadow-2xl"
            data-text-toolbar
          >
            {/* Font Family Dropdown */}
            <select
              value={currentFont}
              onChange={e => {
                setCurrentFont(e.target.value);
                applyTextFormatting({ fontFamily: e.target.value });
              }}
              className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
              title="Change Font Family - Choose the typeface for your text"
            >
              {FONT_FAMILIES.map(font => (
                <option key={font} value={font} style={{ fontFamily: font }}>
                  {font}
                </option>
              ))}
            </select>

            {/* Font Size Dropdown */}
            <select
              value={currentFontSize}
              onChange={e => {
                const size = Number.parseInt(e.target.value);
                setCurrentFontSize(size);
                applyTextFormatting({ fontSize: size });
              }}
              className="w-16 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
              title="Change Font Size - Adjust text size in pixels"
            >
              {FONT_SIZES.map(size => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>

            <div className="mx-1 h-6 w-px bg-gray-300"></div>

            {/* Bold Button */}
            <button
              onClick={() => {
                const newWeight =
                  currentFontWeight === "bold" ? "normal" : "bold";
                setCurrentFontWeight(newWeight);
                applyTextFormatting({ fontWeight: newWeight });
              }}
              className={`rounded-lg p-2 transition-all duration-200 ${
                currentFontWeight === "bold"
                  ? "bg-purple-100 text-purple-600"
                  : "bg-gray-50 text-gray-700 hover:bg-gray-100"
              }`}
              title="Bold Text - Make text bold and strong (Ctrl/Cmd + B)"
            >
              {FORMAT_ICONS.bold}
            </button>

            {/* Italic Button */}
            <button
              onClick={() => {
                const newStyle =
                  currentFontStyle === "italic" ? "normal" : "italic";
                setCurrentFontStyle(newStyle);
                applyTextFormatting({ fontStyle: newStyle });
              }}
              className={`rounded-lg p-2 transition-all duration-200 ${
                currentFontStyle === "italic"
                  ? "bg-purple-100 text-purple-600"
                  : "bg-gray-50 text-gray-700 hover:bg-gray-100"
              }`}
              title="Italic Text - Make text slanted and emphasized (Ctrl/Cmd + I)"
            >
              {FORMAT_ICONS.italic}
            </button>

            {/* Underline Button */}
            <button
              onClick={() => {
                const newDecoration =
                  currentTextDecoration === "underline" ? "none" : "underline";
                setCurrentTextDecoration(newDecoration);
                applyTextFormatting({ textDecoration: newDecoration });
              }}
              className={`rounded-lg p-2 transition-all duration-200 ${
                currentTextDecoration === "underline"
                  ? "bg-purple-100 text-purple-600"
                  : "bg-gray-50 text-gray-700 hover:bg-gray-100"
              }`}
              title="Underline Text - Add underline decoration (Ctrl/Cmd + U)"
            >
              {FORMAT_ICONS.underline}
            </button>

            <div className="mx-1 h-6 w-px bg-gray-300"></div>

            {/* Text Color Picker */}
            <div className="relative">
              <button
                onClick={() => applyTextFormatting({ color: selectedColor })}
                className="flex items-center rounded-lg bg-gray-50 p-2 text-gray-700 transition-all duration-200 hover:bg-gray-100"
                title={`Change Text Color - Currently ${getColorName(
                  selectedColor
                )}`}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M4 20h16" />
                  <path d="M6 16l6-12 6 12" />
                  <path d="M8 12h8" />
                </svg>
                <div
                  className="ml-1 h-1 w-3 rounded-sm"
                  style={{ backgroundColor: selectedColor }}
                ></div>
              </button>
            </div>

            <div className="mx-1 h-6 w-px bg-gray-300"></div>

            {/* Text Alignment */}
            <button
              onClick={() => {
                setCurrentTextAlign("left");
                applyTextFormatting({ textAlign: "left" });
              }}
              className={`rounded-lg p-2 transition-all duration-200 ${
                currentTextAlign === "left"
                  ? "bg-purple-100 text-purple-600"
                  : "bg-gray-50 text-gray-700 hover:bg-gray-100"
              }`}
              title="Align Text Left - Align text to the left side"
            >
              {FORMAT_ICONS.alignLeft}
            </button>

            <button
              onClick={() => {
                setCurrentTextAlign("center");
                applyTextFormatting({ textAlign: "center" });
              }}
              className={`rounded-lg p-2 transition-all duration-200 ${
                currentTextAlign === "center"
                  ? "bg-purple-100 text-purple-600"
                  : "bg-gray-50 text-gray-700 hover:bg-gray-100"
              }`}
              title="Align Text Center - Center text horizontally"
            >
              {FORMAT_ICONS.alignCenter}
            </button>

            <button
              onClick={() => {
                setCurrentTextAlign("right");
                applyTextFormatting({ textAlign: "right" });
              }}
              className={`rounded-lg p-2 transition-all duration-200 ${
                currentTextAlign === "right"
                  ? "bg-purple-100 text-purple-600"
                  : "bg-gray-50 text-gray-700 hover:bg-gray-100"
              }`}
              title="Align Text Right - Align text to the right side"
            >
              {FORMAT_ICONS.alignRight}
            </button>
          </div>
        </motion.div>
      )}

      {/* Main Canvas - ReactFlow (shrinks to 70% when config panel is open) */}
      <div
        className="relative overflow-hidden transition-all duration-300 ease-in-out"
        style={{
          flex: serviceConfigPanel.isOpen ? '0 0 70%' : '1 1 auto',
          backgroundColor: "#fafafa",
          backgroundImage: "radial-gradient(circle at 1px 1px, rgba(0,0,0,0.08) 1px, transparent 0)",
          backgroundSize: "20px 20px",
        }}
      >
      {designerCanvas}

      </div>

      {/* Service Configuration Side Panel (30% width when open) */}
      {serviceConfigPanel.isOpen && (
        <div
          className="h-full transition-all duration-300 ease-in-out"
          style={{ width: '30%', minWidth: '400px', maxWidth: '500px' }}
        >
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

      {/* LEGACY SVG CANVAS CODE REMOVED - Now using ReactFlow above */}
      {/* The following code block is preserved but disabled for reference */}
      {false && (
        <div className="relative flex-1 overflow-hidden">
        <div
          ref={canvasRef}
          className={`relative h-full w-full ${
            selectedLibraryShape
              ? "cursor-crosshair"
              : selectedTool === "select"
              ? "cursor-default"
              : selectedTool === "pen"
              ? "cursor-crosshair"
              : selectedTool === "text"
              ? "cursor-text"
              : "cursor-crosshair"
          }`}
          style={{
            backgroundColor: "#fafafa",
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(0,0,0,0.08) 1px, transparent 0)",
            backgroundSize: "20px 20px",
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onWheel={handleWheel}
          onDrop={handleCanvasDrop}
          onDragOver={handleCanvasDragOver}
          onClick={(e: any) => {
            if (
              editingText &&
              e.target instanceof Element &&
              !e.target.closest("textarea") &&
              !e.target.closest("[data-text-toolbar]")
            ) {
              saveTextEdit();
            }
            if (e.target === e.currentTarget) {
              setSelectedConnection(null);
            }
          }}
          onKeyDown={(e) => { if (e.key === "Escape") setSelectedConnection(null); }}
        >
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: "0 0",
            }}
          >
            {connections.map(connection => {
              const fromShape = shapes.find(s => s.id === connection.from);
              const toShape = shapes.find(s => s.id === connection.to);

              if (!fromShape || !toShape) return null;

              // No need for drag offset since positions are updated directly
              const fromX = fromShape.x;
              const fromY = fromShape.y;
              const toX = toShape.x;
              const toY = toShape.y;

              // Calculate connection points with exact purple dot positioning
              const getPoint = (
                x: number,
                y: number,
                width: number,
                height: number,
                point?: "top" | "right" | "bottom" | "left",
                pointIndex?: number
              ) => {
                if (!point) return { x: x + width / 2, y: y + height / 2 };

                // If pointIndex is provided, calculate exact position based on purple dot location
                if (pointIndex !== undefined) {
                  const positions = [0.15, 0.5, 0.85]; // 15%, 50%, 85%
                  const posIdx = pointIndex % 3; // 0, 1, or 2
                  const pos = positions[posIdx];

                  switch (point) {
                    case "top":
                      return { x: x + width * pos, y };
                    case "right":
                      return { x: x + width, y: y + height * pos };
                    case "bottom":
                      return { x: x + width * pos, y: y + height };
                    case "left":
                      return { x, y: y + height * pos };
                  }
                }

                // Default: center of each side
                switch (point) {
                  case "top":
                    return { x: x + width / 2, y };
                  case "right":
                    return { x: x + width, y: y + height / 2 };
                  case "bottom":
                    return { x: x + width / 2, y: y + height };
                  case "left":
                    return { x, y: y + height / 2 };
                }
              };

              const borderPoints = {
                from: getPoint(
                  fromX,
                  fromY,
                  fromShape.width,
                  fromShape.height,
                  connection.fromPoint,
                  connection.fromPointIndex
                ),
                to: getPoint(
                  toX,
                  toY,
                  toShape.width,
                  toShape.height,
                  connection.toPoint,
                  connection.toPointIndex
                ),
              };
              const isSelected = selectedConnection === connection.id;
              const lineWidth = connection.width || 2;

              // Calculate offsets - use stored values or defaults
              const elbowOffset =
                connection.elbowOffset !== undefined
                  ? connection.elbowOffset
                  : 0.5;

              // Generate path based on connection type
              const getConnectionPath = () => {
                const { from, to } = borderPoints;

                if (connection.type === "elbow") {
                  // Elbow connector with rounded corners
                  const midX = from.x + (to.x - from.x) * elbowOffset;
                  const radius = 15; // Corner radius for smooth curves

                  // Determine direction
                  const goingRight = to.x > from.x;
                  const goingDown = to.y > from.y;

                  // Calculate corner points with radius
                  const corner1X = midX;
                  const corner1Y = from.y;
                  const corner2X = midX;
                  const corner2Y = to.y;

                  // Adjust for radius
                  const r = Math.min(
                    radius,
                    Math.abs(to.x - from.x) / 4,
                    Math.abs(to.y - from.y) / 4
                  );

                  if (Math.abs(to.y - from.y) < 5) {
                    // Nearly horizontal - straight line
                    return `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
                  }

                  // Build path with rounded corners
                  // Add a small segment at the end to ensure arrow points in correct direction
                  const arrowOffset = 0.1; // Small offset to establish direction
                  const beforeToX = corner2X + (goingRight ? r : -r);
                  const beforeToY = corner2Y;

                  // If target is top/bottom, add vertical approach
                  let finalSegment = "";
                  if (
                    connection.toPoint === "top" ||
                    connection.toPoint === "bottom"
                  ) {
                    // Approach from above/below - ensure vertical final segment
                    // If connecting to top, approach from above (arrow points down)
                    // If connecting to bottom, approach from below (arrow points up)
                    const approachY =
                      connection.toPoint === "top"
                        ? to.y - arrowOffset
                        : to.y + arrowOffset;
                    finalSegment = `L ${to.x} ${approachY} L ${to.x} ${to.y}`;
                  } else if (
                    connection.toPoint === "left" ||
                    connection.toPoint === "right"
                  ) {
                    // Approach from left/right - ensure horizontal final segment
                    // If connecting to left, approach from left (arrow points right)
                    // If connecting to right, approach from right (arrow points left)
                    const approachX =
                      connection.toPoint === "left"
                        ? to.x - arrowOffset
                        : to.x + arrowOffset;
                    finalSegment = `L ${approachX} ${to.y} L ${to.x} ${to.y}`;
                  } else {
                    // Fallback
                    finalSegment = `L ${to.x} ${to.y}`;
                  }

                  return `M ${from.x} ${from.y}
                          L ${corner1X - (goingRight ? r : -r)} ${corner1Y}
                          Q ${corner1X} ${corner1Y}, ${corner1X} ${
                            corner1Y + (goingDown ? r : -r)
                          }
                          L ${corner2X} ${corner2Y - (goingDown ? r : -r)}
                          Q ${corner2X} ${corner2Y}, ${beforeToX} ${beforeToY}
                          ${finalSegment}`;
                } else if (connection.type === "curved") {
                  // Curved connector - smooth bezier curve with draggable control point
                  // Use stored control point or default to middle
                  const cx =
                    connection.curveControlPoint?.x ?? (from.x + to.x) / 2;
                  const cy =
                    connection.curveControlPoint?.y ?? (from.y + to.y) / 2;

                  return `M ${from.x} ${from.y} Q ${cx} ${cy}, ${to.x} ${to.y}`;
                } else {
                  // Straight line (arrow or line)
                  return `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
                }
              };

              const pathData = getConnectionPath();

              // Calculate elbow control point position
              const getElbowControlPoint = () => {
                if (connection.type !== "elbow") return null;
                const { from, to } = borderPoints;
                const midX = from.x + (to.x - from.x) * elbowOffset;
                const midY = (from.y + to.y) / 2;
                return { x: midX, y: midY };
              };

              // Calculate curve control point position
              const getCurveControlPoint = () => {
                if (connection.type !== "curved") return null;
                const { from, to } = borderPoints;

                // Use stored control point or default to middle of line
                if (connection.curveControlPoint) {
                  return connection.curveControlPoint;
                }

                return {
                  x: (from.x + to.x) / 2,
                  y: (from.y + to.y) / 2,
                };
              };

              const elbowControlPoint = getElbowControlPoint();
              const curveControlPoint = getCurveControlPoint();

              return (
                <g key={connection.id}>
                  {/* Invisible hit area for easier clicking */}
                  <path
                    d={pathData}
                    stroke="transparent"
                    strokeWidth={Math.max(lineWidth + 8, 12)}
                    fill="none"
                    className="pointer-events-auto cursor-pointer"
                    onClick={e => {
                      e.stopPropagation();
                      setSelectedConnection(connection.id);
                    }}
                  />

                  {/* Selection glow effect - shown when selected */}
                  {isSelected && (
                    <>
                      {/* Outer glow - solid, no dash pattern */}
                      <motion.path
                        d={pathData}
                        stroke="#3B82F6"
                        strokeWidth={lineWidth + 8}
                        strokeOpacity={0.3}
                        fill="none"
                        className="pointer-events-none"
                        initial={{ strokeOpacity: 0 }}
                        animate={{ strokeOpacity: 0.3 }}
                        transition={{ duration: 0.2 }}
                      />
                      {/* Middle glow - solid, no dash pattern */}
                      <motion.path
                        d={pathData}
                        stroke="#60A5FA"
                        strokeWidth={lineWidth + 4}
                        strokeOpacity={0.5}
                        fill="none"
                        className="pointer-events-none"
                        initial={{ strokeOpacity: 0 }}
                        animate={{ strokeOpacity: 0.5 }}
                        transition={{ duration: 0.2 }}
                      />
                    </>
                  )}

                  {/* Connection line */}
                  <path
                    d={pathData}
                    stroke={connection.color}
                    strokeWidth={lineWidth}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={
                      connection.style === "dashed"
                        ? "10,5"
                        : connection.style === "dotted"
                        ? "2,2"
                        : connection.style === "dash-dot"
                        ? "10,5,2,5"
                        : connection.style === "dash-dot-dot"
                        ? "10,5,2,5,2,5"
                        : connection.style === "long-dash"
                        ? "20,5"
                        : undefined
                    }
                    markerStart={
                      connection.startMarker &&
                      connection.startMarker !== "none"
                        ? `url(#start-${connection.startMarker}-${connection.id})`
                        : undefined
                    }
                    markerEnd={
                      connection.endMarker && connection.endMarker !== "none"
                        ? `url(#end-${connection.endMarker}-${connection.id})`
                        : connection.type !== "line" && !connection.endMarker
                        ? `url(#end-arrow-${connection.id})`
                        : undefined
                    }
                    className={`pointer-events-none ${connection.animated ? 'animate-dash-flow' : ''}`}
                    style={connection.animated ? {
                      animation: 'dashFlow 1s linear infinite',
                    } : undefined}
                  />
                  {/* Connection label */}
                  {connection.label && (
                    <text
                      x={(borderPoints.from.x + borderPoints.to.x) / 2}
                      y={(borderPoints.from.y + borderPoints.to.y) / 2}
                      fill="#374151"
                      fontSize="12"
                      fontWeight="500"
                      textAnchor="middle"
                      className="pointer-events-none"
                    >
                      <tspan
                        x={(borderPoints.from.x + borderPoints.to.x) / 2}
                        dy="-5"
                      >
                        {connection.label}
                      </tspan>
                    </text>
                  )}

                  {/* Elbow control point - yellow diamond */}
                  {isSelected &&
                    connection.type === "elbow" &&
                    elbowControlPoint && (
                      <g
                        className="pointer-events-auto cursor-move"
                        onMouseDown={e => {
                          e.stopPropagation();
                          setDraggingElbowPoint(connection.id);
                        }}
                      >
                        {/* Diamond shape */}
                        <rect
                          x={elbowControlPoint.x - 6}
                          y={elbowControlPoint.y - 6}
                          width={12}
                          height={12}
                          fill="#FCD34D"
                          stroke="#F59E0B"
                          strokeWidth={2}
                          transform={`rotate(45 ${elbowControlPoint.x} ${elbowControlPoint.y})`}
                          className="transition-colors hover:fill-yellow-300"
                        />
                      </g>
                    )}

                  {/* Curve control point - green circle */}
                  {isSelected &&
                    connection.type === "curved" &&
                    curveControlPoint && (
                      <g
                        className="pointer-events-auto cursor-move"
                        onMouseDown={e => {
                          e.stopPropagation();
                          setDraggingCurvePoint(connection.id);
                        }}
                      >
                        {/* Circle shape */}
                        <circle
                          cx={curveControlPoint.x}
                          cy={curveControlPoint.y}
                          r={8}
                          fill="#10B981"
                          stroke="#059669"
                          strokeWidth={2}
                          className="transition-colors hover:fill-green-400"
                        />
                      </g>
                    )}
                </g>
              );
            })}

            {/* Temporary connection line while connecting */}
            {isConnecting && connectionStart && tempConnectionEnd && (
              <motion.line
                x1={getShapeCenter(connectionStart).x}
                y1={getShapeCenter(connectionStart).y}
                x2={tempConnectionEnd.x}
                y2={tempConnectionEnd.y}
                stroke="#3B82F6"
                strokeWidth={3}
                strokeDasharray="5,5"
                opacity={0.6}
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.6 }}
              />
            )}

            {/* Arrow marker definitions - one per connection for dynamic colors */}
            <defs>
              {connections.map(connection => {
                const startMarker = connection.startMarker || "none";
                const endMarker =
                  connection.endMarker ||
                  (connection.type !== "line" ? "arrow" : "none");

                return (
                  <React.Fragment key={`markers-${connection.id}`}>
                    {/* Start marker */}
                    {startMarker === "arrow" && (
                      <marker
                        id={`start-arrow-${connection.id}`}
                        markerWidth="10"
                        markerHeight="10"
                        refX="1"
                        refY="3"
                        orient="auto"
                      >
                        <polygon
                          points="10 0, 0 3, 10 6"
                          fill={connection.color}
                        />
                      </marker>
                    )}
                    {startMarker === "circle" && (
                      <marker
                        id={`start-circle-${connection.id}`}
                        markerWidth="8"
                        markerHeight="8"
                        refX="4"
                        refY="4"
                        orient="auto"
                      >
                        <circle cx="4" cy="4" r="3" fill={connection.color} />
                      </marker>
                    )}
                    {startMarker === "square" && (
                      <marker
                        id={`start-square-${connection.id}`}
                        markerWidth="8"
                        markerHeight="8"
                        refX="4"
                        refY="4"
                        orient="auto"
                      >
                        <rect
                          x="1"
                          y="1"
                          width="6"
                          height="6"
                          fill={connection.color}
                        />
                      </marker>
                    )}
                    {startMarker === "diamond" && (
                      <marker
                        id={`start-diamond-${connection.id}`}
                        markerWidth="10"
                        markerHeight="10"
                        refX="5"
                        refY="5"
                        orient="auto"
                      >
                        <polygon
                          points="5 0, 10 5, 5 10, 0 5"
                          fill={connection.color}
                        />
                      </marker>
                    )}
                    {startMarker === "line" && (
                      <marker
                        id={`start-line-${connection.id}`}
                        markerWidth="4"
                        markerHeight="10"
                        refX="2"
                        refY="5"
                        orient="auto"
                      >
                        <line
                          x1="2"
                          y1="0"
                          x2="2"
                          y2="10"
                          stroke={connection.color}
                          strokeWidth="2"
                        />
                      </marker>
                    )}

                    {/* End marker */}
                    {endMarker === "arrow" && (
                      <marker
                        id={`end-arrow-${connection.id}`}
                        markerWidth="10"
                        markerHeight="10"
                        refX="9"
                        refY="3"
                        orient="auto"
                      >
                        <polygon
                          points="0 0, 10 3, 0 6"
                          fill={connection.color}
                        />
                      </marker>
                    )}
                    {endMarker === "open-arrow" && (
                      <marker
                        id={`end-open-arrow-${connection.id}`}
                        markerWidth="10"
                        markerHeight="10"
                        refX="9"
                        refY="3"
                        orient="auto"
                      >
                        <path
                          d="M 0 0 L 10 3 L 0 6"
                          fill="none"
                          stroke={connection.color}
                          strokeWidth="2"
                        />
                      </marker>
                    )}
                    {endMarker === "circle" && (
                      <marker
                        id={`end-circle-${connection.id}`}
                        markerWidth="8"
                        markerHeight="8"
                        refX="4"
                        refY="4"
                        orient="auto"
                      >
                        <circle cx="4" cy="4" r="3" fill={connection.color} />
                      </marker>
                    )}
                    {endMarker === "square" && (
                      <marker
                        id={`end-square-${connection.id}`}
                        markerWidth="8"
                        markerHeight="8"
                        refX="4"
                        refY="4"
                        orient="auto"
                      >
                        <rect
                          x="1"
                          y="1"
                          width="6"
                          height="6"
                          fill={connection.color}
                        />
                      </marker>
                    )}
                    {endMarker === "diamond" && (
                      <marker
                        id={`end-diamond-${connection.id}`}
                        markerWidth="10"
                        markerHeight="10"
                        refX="5"
                        refY="5"
                        orient="auto"
                      >
                        <polygon
                          points="5 0, 10 5, 5 10, 0 5"
                          fill={connection.color}
                        />
                      </marker>
                    )}
                    {endMarker === "line" && (
                      <marker
                        id={`end-line-${connection.id}`}
                        markerWidth="4"
                        markerHeight="10"
                        refX="2"
                        refY="5"
                        orient="auto"
                      >
                        <line
                          x1="2"
                          y1="0"
                          x2="2"
                          y2="10"
                          stroke={connection.color}
                          strokeWidth="2"
                        />
                      </marker>
                    )}
                  </React.Fragment>
                );
              })}
            </defs>
            {/* Existing pen drawings */}
            {shapes
              .filter(s => s.type === "pen")
              .map(shape => (
                <path
                  key={shape.id}
                  d={
                    shape.points
                      ? `M ${shape.points
                          .map(p => `${p.x} ${p.y}`)
                          .join(" L ")}`
                      : ""
                  }
                  stroke={shape.color}
                  strokeWidth={3}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

            {/* Current drawing */}
            {isDrawing && currentPath.length > 0 && (
              <path
                d={`M ${currentPath.map(p => `${p.x} ${p.y}`).join(" L ")}`}
                stroke={selectedColor}
                strokeWidth={3}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.8}
              />
            )}
          </svg>

          {/* Shapes Layer */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: "0 0",
            }}
          >
            {shapes
              .filter(s => s.type !== "pen")
              .map(shape => {
                // Get the actual index from the full shapes array for correct z-index
                const actualIndex = shapes.findIndex(s => s.id === shape.id);
                return (
                  <motion.div
                    key={shape.id}
                    data-shape-id={shape.id}
                    className={`pointer-events-auto absolute cursor-pointer ${
                      (isDragging && selectedShapes.includes(shape.id)) ||
                      (isResizing && selectedShapes.includes(shape.id))
                        ? ""
                        : "transition-all duration-200"
                    } ${
                      selectedShapes.includes(shape.id)
                        ? shape.type === "text" || shape.type === "cloud-icon"
                          ? "ring-2 ring-blue-400 ring-offset-1"
                          : "ring-2 ring-blue-500"
                        : "hover:ring-2 hover:ring-gray-300"
                    }`}
                    style={{
                      left: shape.x,
                      top: shape.y,
                      width: shape.width,
                      height: shape.height,
                      zIndex: actualIndex, // Explicit z-index based on actual array position
                      // No transform needed - positions are updated directly
                      willChange: "auto",
                      backgroundColor:
                        shape.type === "text" ||
                        shape.type === "cloud-icon" ||
                        shape.specificShapeId
                          ? "transparent"
                          : shape.color === "transparent" ||
                            shape.fillOpacity === 0
                          ? "transparent"
                          : `${shape.color}${Math.round(
                              (shape.fillOpacity || 1) * 255
                            )
                              .toString(16)
                              .padStart(2, "0")}`,
                      borderRadius:
                        shape.type === "circle"
                          ? "50%"
                          : shape.type === "sticky"
                          ? "8px"
                          : "4px",
                      border:
                        shape.type === "text" ||
                        shape.type === "cloud-icon" ||
                        shape.specificShapeId
                          ? "none"
                          : `${shape.borderWidth || 2}px solid ${
                              shape.borderColor || "#000000"
                            }`,
                    }}
                    onMouseEnter={() => setHoveredShape(shape.id)}
                    onMouseLeave={() => setHoveredShape(null)}
                    onMouseDown={e => {
                      if (
                        !isConnecting &&
                        !isResizing &&
                        selectedTool === "select"
                      ) {
                        e.stopPropagation();
                        const rect = canvasRef.current?.getBoundingClientRect();
                        if (rect) {
                          const pos = {
                            x: (e.clientX - rect.left - pan.x) / zoom,
                            y: (e.clientY - rect.top - pan.y) / zoom,
                          };
                          // If clicking on an already selected shape, keep the multi-selection for group drag
                          if (!selectedShapes.includes(shape.id)) {
                            setSelectedShapes([shape.id]);
                          }
                          setIsDragging(true);
                          setDragStart(pos);
                        }
                      }
                    }}
                    onContextMenu={e => {
                      e.preventDefault();
                      e.stopPropagation();
                      setContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        shapeId: shape.id,
                      });
                      setSelectedShapes([shape.id]);
                    }}
                    onDoubleClick={() => handleDoubleClick(shape.id)}
                    transition={{ type: "tween", duration: 0 }}
                  >
                    {/* Render Specific Shape from Library - LEGACY DISABLED */}
                    {shape.specificShapeId && (
                      <div className="pointer-events-none h-full w-full">
                        <svg
                          width="100%"
                          height="100%"
                          viewBox={`0 0 ${shape.width} ${shape.height}`}
                          style={{ overflow: "visible" }}
                        >
                          {/* Legacy shape rendering removed - using ReactFlow shapes now */}
                        </svg>
                      </div>
                    )}

                    {/* Render Cloud Icon - EXACT Diana Style */}
                    {shape.type === "cloud-icon" && shape.cloudIcon && (
                      <>
                        <div className="relative flex h-full w-full flex-col items-center justify-center rounded-xl border-2 bg-white p-4 shadow-lg"
                          style={{
                            borderColor: getCategoryBorderColor(shape.cloudIcon.category),
                          }}
                        >
                          {/* Category Badge at TOP - Diana style */}
                          {shape.cloudIcon.category && (
                            <span
                              className="absolute -top-3 left-1/2 -translate-x-1/2 text-[10px] px-2 py-0.5 rounded-full border whitespace-nowrap font-medium"
                              style={{
                                backgroundColor: getCategoryBgColor(String(shape.cloudIcon.category || 'General')),
                                color: getCategoryTextColor(String(shape.cloudIcon.category || 'General')),
                                borderColor: getCategoryBorderColor(String(shape.cloudIcon.category || 'General')),
                              }}
                            >
                              {String(shape.cloudIcon.category || 'General')}
                            </span>
                          )}
                          {/* GCP Icon with colored background - Diana uses 48x48 (w-12 h-12) */}
                          <div
                            className="mb-2 flex h-12 w-12 items-center justify-center rounded-lg"
                            style={{
                              backgroundColor:
                                shape.cloudIcon.category === "Data Ingestion"
                                  ? "#DBEAFE"
                                  : shape.cloudIcon.category ===
                                      "Data Processing" ||
                                    shape.cloudIcon.category === "Processing"
                                  ? "#FEF3C7"
                                  : shape.cloudIcon.category ===
                                      "Data Storage" ||
                                    shape.cloudIcon.category === "Storage" ||
                                    shape.cloudIcon.category ===
                                      "Storage & Security"
                                  ? "#FCE7F3"
                                  : shape.cloudIcon.category === "AI & ML"
                                  ? "#D1FAE5"
                                  : shape.cloudIcon.category === "Analytics"
                                  ? "#F3E8FF"
                                  : shape.cloudIcon.category === "Networking" ||
                                    shape.cloudIcon.category ===
                                      "Frontend & CDN"
                                  ? "#E0E7FF"
                                  : shape.cloudIcon.category === "Database" ||
                                    shape.cloudIcon.category ===
                                      "Database Layer"
                                  ? "#D1FAE5"
                                  : shape.cloudIcon.category ===
                                    "Application Layer"
                                  ? "#DBEAFE"
                                  : "#F3F4F6",
                            }}
                          >
                            <Image
                              src={shape.cloudIcon.path || '/logo-cloud/gcp_svg/cloud_generic.svg'}
                              alt={String(shape.cloudIcon.name || 'Service')}
                              width={32}
                              height={32}
                              unoptimized
                              className="pointer-events-none object-contain"
                              onError={e => {
                                const target = e.currentTarget;
                                // First try category icon, then fallback to generic
                                if (!target.src.includes("cloud_generic")) {
                                  const categoryIcon = getCategoryIconPath(
                                    shape.cloudIcon?.category
                                  );
                                  if (target.src !== categoryIcon) {
                                    target.src = categoryIcon;
                                  } else {
                                    target.src =
                                      "/logo-cloud/gcp_svg/cloud_generic.svg";
                                  }
                                }
                              }}
                            />
                          </div>
                          {/* Service Label */}
                          <div className="text-center text-xs leading-tight font-semibold text-gray-800">
                            {typeof shape.text === 'string' && shape.text ? shape.text :
                              (String(shape.cloudIcon?.name || 'Service') ===
                              "google_kubernetes_engine"
                                ? "Kubernetes Engine"
                                : String(shape.cloudIcon?.name || 'Service')
                                    .replace(/-/g, " ")
                                    .replace(/_/g, " "))}
                          </div>

                          {/* Compliance Badges - Diana style */}
                          {shape.cloudIcon.compliance && shape.cloudIcon.compliance.length > 0 && (
                            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex gap-0.5">
                              {shape.cloudIcon.compliance.slice(0, 2).map((badge: string) => {
                                const badgeColors: Record<string, { bg: string; label: string }> = {
                                  hipaa: { bg: '#EF4444', label: 'HIPAA' },
                                  soc2: { bg: '#3B82F6', label: 'SOC2' },
                                  pci_dss: { bg: '#8B5CF6', label: 'PCI' },
                                  gdpr: { bg: '#10B981', label: 'GDPR' },
                                  iso27001: { bg: '#F59E0B', label: 'ISO' },
                                  fedramp: { bg: '#6366F1', label: 'FedRAMP' },
                                };
                                const badgeInfo = badgeColors[badge] || { bg: '#6B7280', label: badge.toUpperCase() };
                                return (
                                  <span
                                    key={badge}
                                    className="px-1 py-0.5 rounded text-[8px] font-medium text-white shadow-sm"
                                    style={{ backgroundColor: badgeInfo.bg }}
                                  >
                                    {badgeInfo.label}
                                  </span>
                                );
                              })}
                              {shape.cloudIcon.compliance.length > 2 && (
                                <span className="px-1 py-0.5 rounded text-[8px] font-medium bg-gray-500 text-white">
                                  +{shape.cloudIcon.compliance.length - 2}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Cost Tier Indicator - Diana style */}
                          {shape.cloudIcon.costTier && (
                            <div
                              className="absolute -top-2 -right-2 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shadow-sm text-white"
                              style={{
                                backgroundColor:
                                  shape.cloudIcon.costTier === 'high' ? '#EF4444' :
                                  shape.cloudIcon.costTier === 'medium' ? '#F59E0B' :
                                  shape.cloudIcon.costTier === 'low' ? '#10B981' : '#6B7280'
                              }}
                              title={`Cost: ${shape.cloudIcon.costTier}`}
                            >
                              $
                            </div>
                          )}

                          {/* Deployment Status Indicator */}
                          {deploymentStatus[shape.id] && (
                            <div
                              className={`absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full shadow-lg ${
                                deploymentStatus[shape.id].status === "deployed"
                                  ? "bg-green-500"
                                  : "bg-red-500"
                              }`}
                              title={deploymentStatus[shape.id].message}
                            >
                              {deploymentStatus[shape.id].status ===
                              "deployed" ? (
                                <svg
                                  className="h-4 w-4 text-white"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M5 13l4 4L19 7"
                                  />
                                </svg>
                              ) : (
                                <svg
                                  className="h-4 w-4 text-white"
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
                              )}
                            </div>
                          )}

                          {/* Info Button - Diana style */}
                          <div
                            className="absolute bottom-2 right-2 w-5 h-5 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 hover:text-blue-500 cursor-pointer transition-colors"
                            title={shape.cloudIcon.metadata?.description || `${shape.cloudIcon.name} - ${shape.cloudIcon.category}`}
                          >
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </div>
                        </div>

                        {/* Config button below icon - Show when selected */}
                        {selectedShapes.includes(shape.id) && (
                          <motion.button
                            className="absolute left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-md transition-all hover:bg-gray-50 hover:shadow-lg"
                            style={{ top: shape.height + 8 }}
                            onClick={e => {
                              e.stopPropagation();
                              openConfigModal(shape);
                            }}
                            initial={{ scale: 0, opacity: 0, y: -10 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0, opacity: 0, y: -10 }}
                            transition={{ duration: 0.2 }}
                            title="Configure Service"
                          >
                            <svg
                              className="h-3.5 w-3.5 text-purple-600"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                              />
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                              />
                            </svg>
                            Settings
                          </motion.button>
                        )}
                      </>
                    )}
                    {/* Text label - but NOT for cloud-icon (it has its own label inside the card) */}
                    {shape.text &&
                      editingText !== shape.id &&
                      shape.type !== "cloud-icon" && (
                        <div
                          className="flex h-full w-full cursor-text items-center justify-center p-2 font-medium text-gray-800"
                          style={{
                            fontSize: shape.fontSize,
                            fontFamily: shape.fontFamily || "Inter",
                            fontWeight: shape.fontWeight || "normal",
                            fontStyle: shape.fontStyle || "normal",
                            textDecoration: shape.textDecoration || "none",
                            textAlign: shape.textAlign || "center",
                            color:
                              shape.type === "text" ? shape.color : "#1F2937",
                          }}
                        >
                          {shape.text}
                        </div>
                      )}

                    {/* Text Input for Editing */}
                    {editingText === shape.id && (
                      <textarea
                        ref={textInputRef}
                        value={editingValue}
                        onChange={e => setEditingValue(e.target.value)}
                        onBlur={e => {
                          // Only save if not clicking on toolbar
                          if (
                            !e.relatedTarget?.closest("[data-text-toolbar]")
                          ) {
                            saveTextEdit();
                          }
                        }}
                        onKeyDown={handleTextKeyDown}
                        className="pointer-events-auto h-full w-full resize-none border-none bg-transparent p-2 text-center font-medium text-gray-800 outline-none"
                        style={{
                          fontSize: shape.fontSize,
                          fontFamily: shape.fontFamily || "Inter",
                          fontWeight: shape.fontWeight || "normal",
                          fontStyle: shape.fontStyle || "normal",
                          textDecoration: shape.textDecoration || "none",
                          textAlign: shape.textAlign || "center",
                          color:
                            shape.type === "text" ? shape.color : "#1F2937",
                        }}
                        autoFocus
                        placeholder="Type your text..."
                      />
                    )}

                    {/* Connection Points - 12 small Purple dots - Show on HOVER or when connecting */}
                    {(hoveredShape === shape.id || isConnecting) &&
                      shape.type !== "pen" && (
                        <>
                          {[
                            // Top row (3 points)
                            { x: "15%", y: 0, pos: "top", idx: 0 },
                            { x: "50%", y: 0, pos: "top", idx: 1 },
                            { x: "85%", y: 0, pos: "top", idx: 2 },
                            // Left side (3 points)
                            { x: 0, y: "15%", pos: "left", idx: 3 },
                            { x: 0, y: "50%", pos: "left", idx: 4 },
                            { x: 0, y: "85%", pos: "left", idx: 5 },
                            // Right side (3 points)
                            { x: "100%", y: "15%", pos: "right", idx: 6 },
                            { x: "100%", y: "50%", pos: "right", idx: 7 },
                            { x: "100%", y: "85%", pos: "right", idx: 8 },
                            // Bottom row (3 points)
                            { x: "15%", y: "100%", pos: "bottom", idx: 9 },
                            { x: "50%", y: "100%", pos: "bottom", idx: 10 },
                            { x: "85%", y: "100%", pos: "bottom", idx: 11 },
                          ].map(point => (
                            <div
                              key={`conn-${point.idx}`}
                              className="absolute z-50 h-2 w-2 cursor-crosshair rounded-full border border-white bg-purple-500 shadow-sm transition-all hover:scale-150 hover:bg-purple-600"
                              style={{
                                left: point.x,
                                top: point.y,
                                transform: "translate(-50%, -50%)",
                              }}
                              onMouseDown={e => {
                                e.stopPropagation();
                                e.preventDefault();
                                // Store the exact point index for precise connection positioning
                                if (isConnecting) {
                                  completeConnection(
                                    shape.id,
                                    point.pos as
                                      | "top"
                                      | "right"
                                      | "bottom"
                                      | "left",
                                    point.idx
                                  );
                                } else {
                                  startConnection(
                                    shape.id,
                                    point.pos as
                                      | "top"
                                      | "right"
                                      | "bottom"
                                      | "left",
                                    point.idx
                                  );
                                }
                              }}
                            />
                          ))}
                        </>
                      )}

                    {/* Selection Handles - Show only when selected */}
                    {selectedShapes.includes(shape.id) &&
                      !isConnecting &&
                      shape.type !== "pen" && (
                        <>
                          {/* Single Resize Handle - Small Green dot in bottom-right corner */}
                          <motion.div
                            className="absolute z-40 h-2.5 w-2.5 cursor-se-resize rounded-full bg-green-500"
                            style={{
                              left: "calc(100% + 8px)",
                              top: "calc(100% + 8px)",
                              transform: "translate(-50%, -50%)",
                            }}
                            onMouseDown={e =>
                              handleResizeStart(shape.id, "se", e)
                            }
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            whileHover={{ scale: 1.3 }}
                          />

                          {/* Rotation Handle - Small Blue dot at top center */}
                          <motion.div
                            className="absolute z-40 h-2.5 w-2.5 cursor-grab rounded-full bg-blue-500"
                            style={{
                              left: "50%",
                              top: -12,
                              transform: "translateX(-50%)",
                            }}
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            whileHover={{ scale: 1.3 }}
                            title="Rotate"
                          />
                        </>
                      )}
                  </motion.div>
                );
              })}

            {/* Multi-Select Box */}
            {isSelecting && (
              <motion.div
                className="pointer-events-none absolute border-2 border-blue-500 bg-blue-500/10"
                style={{
                  left: Math.min(selectionStart.x, selectionEnd.x),
                  top: Math.min(selectionStart.y, selectionEnd.y),
                  width: Math.abs(selectionEnd.x - selectionStart.x),
                  height: Math.abs(selectionEnd.y - selectionStart.y),
                }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              />
            )}

            {/* Live Preview Shape */}
            {previewShape && isCreatingLive && (
              <motion.div
                className="pointer-events-none absolute border-2 border-dashed border-purple-500 opacity-70"
                style={{
                  left: previewShape.x,
                  top: previewShape.y,
                  width: previewShape.width,
                  height: previewShape.height,
                  backgroundColor:
                    previewShape.type === "text"
                      ? "transparent"
                      : previewShape.color + "40",
                  borderRadius:
                    previewShape.type === "circle"
                      ? "50%"
                      : previewShape.type === "sticky"
                      ? "8px"
                      : "4px",
                }}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 0.7, scale: 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 25 }}
              >
                {previewShape.text && (
                  <div
                    className="pointer-events-none flex h-full w-full items-center justify-center p-2 font-medium text-gray-600"
                    style={{
                      fontSize: previewShape.fontSize,
                      opacity: 0.8,
                    }}
                  >
                    {previewShape.text}
                  </div>
                )}

                {/* Size indicator */}
                <div className="pointer-events-none absolute -bottom-8 left-0 rounded-md bg-purple-600 px-2 py-1 text-xs font-medium text-white">
                  {Math.round(previewShape.width)} ×{" "}
                  {Math.round(previewShape.height)}
                </div>
              </motion.div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* Terraform Configuration Modal */}
      <AnimatePresence>
        {configModalOpen && selectedResourceConfig && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setConfigModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="max-h-[625px] w-full max-w-2xl overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
              onClick={e => e.stopPropagation()}
            >
              {/* Header */}
              <div className="relative border-b border-gray-200 bg-gradient-to-br from-purple-50 via-white to-blue-50 dark:border-gray-700 dark:from-gray-800 dark:via-gray-900 dark:to-gray-800">
                <button
                  onClick={() => setConfigModalOpen(false)}
                  className="absolute top-6 right-6 z-10 rounded-xl p-2 transition-colors hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <svg
                    className="h-5 w-5 text-gray-600 dark:text-gray-400"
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
                <div className="p-6 pr-14">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 shadow-lg">
                      <svg
                        className="h-6 w-6 text-white"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                      </svg>
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                        {selectedResourceConfig.displayName}
                      </h2>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-700 dark:bg-purple-900/30 dark:text-purple-300">
                          {selectedResourceConfig.provider.toUpperCase()}
                        </span>
                        <span className="text-sm text-gray-500 dark:text-gray-400">
                          •
                        </span>
                        <span className="text-sm font-medium text-gray-600 dark:text-gray-400">
                          {selectedResourceConfig.category}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Content */}
              <div
                className="max-h-[505px] overflow-y-scroll p-6"
                style={{ scrollbarWidth: "thin" }}
              >
                {/* Resource Info Card */}
                <div className="mb-5">
                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-gray-50 to-gray-100/50 p-4 dark:border-gray-700 dark:from-gray-800 dark:to-gray-800/50">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-900">
                        <div className="mb-1.5 text-xs font-semibold tracking-wider text-gray-500 uppercase dark:text-gray-400">
                          Resource ID
                        </div>
                        <div className="font-mono text-sm break-all text-gray-900 dark:text-white">
                          {selectedResourceConfig.id}
                        </div>
                      </div>
                      <div className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-900">
                        <div className="mb-1.5 text-xs font-semibold tracking-wider text-gray-500 uppercase dark:text-gray-400">
                          Type
                        </div>
                        <div className="font-mono text-sm text-gray-900 dark:text-white">
                          {selectedResourceConfig.type}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Configuration Card */}
                <div className="mb-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                      Configuration
                    </h3>
                    {!isEditingConfig ? (
                      <button
                        onClick={() => setIsEditingConfig(true)}
                        className="flex items-center gap-1.5 rounded-lg bg-purple-500 px-3 py-1.5 text-sm text-white transition-colors hover:bg-purple-600"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                          />
                        </svg>
                        Edit Config
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          onClick={saveConfigChanges}
                          className="flex items-center gap-1.5 rounded-lg bg-green-500 px-3 py-1.5 text-sm text-white transition-colors hover:bg-green-600"
                        >
                          <svg
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                          Save
                        </button>
                        <button
                          onClick={() => {
                            setIsEditingConfig(false);
                            setEditedConfig({
                              ...selectedResourceConfig.config,
                            });
                          }}
                          className="rounded-lg bg-gray-500 px-3 py-1.5 text-sm text-white transition-colors hover:bg-gray-600"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-white to-gray-50 p-4 dark:border-gray-700 dark:from-gray-800 dark:to-gray-800/50">
                    {Object.keys(selectedResourceConfig.config).length > 0 ? (
                      <div className="space-y-3">
                        {Object.entries(
                          isEditingConfig
                            ? editedConfig
                            : selectedResourceConfig.config
                        )
                          .filter(([key]) => key !== "project_id")
                          .map(([key, value]) => (
                            <div
                              key={key}
                              className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-900"
                            >
                              <div className="mb-2 text-xs font-bold tracking-wider text-purple-600 uppercase dark:text-purple-400">
                                {key}
                              </div>
                              {isEditingConfig ? (
                                <div>
                                  {typeof value === "boolean" ? (
                                    <label className="flex cursor-pointer items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={editedConfig[key] as boolean}
                                        onChange={e =>
                                          setEditedConfig({
                                            ...editedConfig,
                                            [key]: e.target.checked,
                                          })
                                        }
                                        className="h-4 w-4 rounded text-purple-600 focus:ring-purple-500"
                                      />
                                      <span className="text-sm text-gray-700 dark:text-gray-300">
                                        {editedConfig[key]
                                          ? "Enabled"
                                          : "Disabled"}
                                      </span>
                                    </label>
                                  ) : Array.isArray(value) ? (
                                    <input
                                      type="text"
                                      value={(
                                        editedConfig[key] as string[]
                                      ).join(", ")}
                                      onChange={e =>
                                        setEditedConfig({
                                          ...editedConfig,
                                          [key]: e.target.value
                                            .split(",")
                                            .map(s => s.trim()),
                                        })
                                      }
                                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-sm focus:border-transparent focus:ring-2 focus:ring-purple-500 dark:border-gray-600 dark:bg-gray-800"
                                      placeholder="Comma-separated values"
                                    />
                                  ) : key === "region" &&
                                    selectedResourceConfig.provider ===
                                      "gcp" ? (
                                    <select
                                      value={String(editedConfig[key])}
                                      onChange={e =>
                                        setEditedConfig({
                                          ...editedConfig,
                                          [key]: e.target.value,
                                        })
                                      }
                                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-purple-500 dark:border-gray-600 dark:bg-gray-800"
                                    >
                                      <optgroup label="Americas">
                                        <option value="us-central1">
                                          us-central1 (Iowa)
                                        </option>
                                        <option value="us-east1">
                                          us-east1 (South Carolina)
                                        </option>
                                        <option value="us-east4">
                                          us-east4 (Northern Virginia)
                                        </option>
                                        <option value="us-west1">
                                          us-west1 (Oregon)
                                        </option>
                                        <option value="us-west2">
                                          us-west2 (Los Angeles)
                                        </option>
                                      </optgroup>
                                      <optgroup label="Europe">
                                        <option value="europe-west1">
                                          europe-west1 (Belgium)
                                        </option>
                                        <option value="europe-west2">
                                          europe-west2 (London)
                                        </option>
                                        <option value="europe-west3">
                                          europe-west3 (Frankfurt)
                                        </option>
                                        <option value="europe-west4">
                                          europe-west4 (Netherlands)
                                        </option>
                                      </optgroup>
                                      <optgroup label="Asia Pacific">
                                        <option value="asia-east1">
                                          asia-east1 (Taiwan)
                                        </option>
                                        <option value="asia-northeast1">
                                          asia-northeast1 (Tokyo)
                                        </option>
                                        <option value="asia-southeast1">
                                          asia-southeast1 (Singapore)
                                        </option>
                                      </optgroup>
                                    </select>
                                  ) : key === "machine_type" &&
                                    selectedResourceConfig.provider ===
                                      "gcp" ? (
                                    <select
                                      value={String(editedConfig[key])}
                                      onChange={e =>
                                        setEditedConfig({
                                          ...editedConfig,
                                          [key]: e.target.value,
                                        })
                                      }
                                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-purple-500 dark:border-gray-600 dark:bg-gray-800"
                                    >
                                      <optgroup label="N1 - General Purpose">
                                        <option value="n1-standard-1">
                                          n1-standard-1 (1 vCPU, 3.75 GB)
                                        </option>
                                        <option value="n1-standard-2">
                                          n1-standard-2 (2 vCPUs, 7.5 GB)
                                        </option>
                                        <option value="n1-standard-4">
                                          n1-standard-4 (4 vCPUs, 15 GB)
                                        </option>
                                        <option value="n1-standard-8">
                                          n1-standard-8 (8 vCPUs, 30 GB)
                                        </option>
                                      </optgroup>
                                      <optgroup label="N2 - Balanced">
                                        <option value="n2-standard-2">
                                          n2-standard-2 (2 vCPUs, 8 GB)
                                        </option>
                                        <option value="n2-standard-4">
                                          n2-standard-4 (4 vCPUs, 16 GB)
                                        </option>
                                        <option value="n2-standard-8">
                                          n2-standard-8 (8 vCPUs, 32 GB)
                                        </option>
                                      </optgroup>
                                      <optgroup label="E2 - Cost Optimized">
                                        <option value="e2-micro">
                                          e2-micro (0.25 vCPU, 1 GB)
                                        </option>
                                        <option value="e2-small">
                                          e2-small (0.5 vCPU, 2 GB)
                                        </option>
                                        <option value="e2-medium">
                                          e2-medium (1 vCPU, 4 GB)
                                        </option>
                                        <option value="e2-standard-2">
                                          e2-standard-2 (2 vCPUs, 8 GB)
                                        </option>
                                      </optgroup>
                                    </select>
                                  ) : key === "image" &&
                                    selectedResourceConfig.provider ===
                                      "gcp" ? (
                                    <select
                                      value={String(editedConfig[key])}
                                      onChange={e =>
                                        setEditedConfig({
                                          ...editedConfig,
                                          [key]: e.target.value,
                                        })
                                      }
                                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-purple-500 dark:border-gray-600 dark:bg-gray-800"
                                    >
                                      <optgroup label="Debian">
                                        <option value="Debian GNU/Linux 12 (bookworm)">
                                          Debian GNU/Linux 12 (bookworm)
                                        </option>
                                        <option value="Debian GNU/Linux 11 (bullseye)">
                                          Debian GNU/Linux 11 (bullseye)
                                        </option>
                                      </optgroup>
                                      <optgroup label="Ubuntu">
                                        <option value="Ubuntu 24.04 LTS">
                                          Ubuntu 24.04 LTS
                                        </option>
                                        <option value="Ubuntu 22.04 LTS">
                                          Ubuntu 22.04 LTS
                                        </option>
                                        <option value="Ubuntu 20.04 LTS">
                                          Ubuntu 20.04 LTS
                                        </option>
                                      </optgroup>
                                      <optgroup label="CentOS / Rocky">
                                        <option value="CentOS Stream 9">
                                          CentOS Stream 9
                                        </option>
                                        <option value="Rocky Linux 9">
                                          Rocky Linux 9
                                        </option>
                                        <option value="Rocky Linux 8">
                                          Rocky Linux 8
                                        </option>
                                      </optgroup>
                                      <optgroup label="Red Hat">
                                        <option value="Red Hat Enterprise Linux 9">
                                          Red Hat Enterprise Linux 9
                                        </option>
                                        <option value="Red Hat Enterprise Linux 8">
                                          Red Hat Enterprise Linux 8
                                        </option>
                                      </optgroup>
                                      <optgroup label="Windows">
                                        <option value="Windows Server 2022 Datacenter">
                                          Windows Server 2022 Datacenter
                                        </option>
                                        <option value="Windows Server 2019 Datacenter">
                                          Windows Server 2019 Datacenter
                                        </option>
                                      </optgroup>
                                    </select>
                                  ) : (
                                    <input
                                      type="text"
                                      value={String(editedConfig[key])}
                                      onChange={e =>
                                        setEditedConfig({
                                          ...editedConfig,
                                          [key]: e.target.value,
                                        })
                                      }
                                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-sm focus:border-transparent focus:ring-2 focus:ring-purple-500 dark:border-gray-600 dark:bg-gray-800"
                                    />
                                  )}
                                </div>
                              ) : (
                                <div className="rounded-lg bg-white p-3 font-mono text-sm text-gray-900 dark:bg-gray-800 dark:text-white">
                                  {Array.isArray(value) ? (
                                    <div className="space-y-1">
                                      {value.map((item, idx) => (
                                        <div key={idx}>• {String(item)}</div>
                                      ))}
                                    </div>
                                  ) : typeof value === "object" ? (
                                    JSON.stringify(value, null, 2)
                                  ) : typeof value === "boolean" ? (
                                    <span
                                      className={
                                        value
                                          ? "text-green-600"
                                          : "text-red-600"
                                      }
                                    >
                                      {value ? "✓ Enabled" : "✗ Disabled"}
                                    </span>
                                  ) : (
                                    String(value)
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                      </div>
                    ) : (
                      <p className="py-4 text-center text-gray-500 dark:text-gray-400">
                        No configuration parameters found
                      </p>
                    )}
                  </div>
                </div>

                {/* Sub-Resources (Related Components) */}
                {(selectedResourceConfig as any).subResources &&
                  (selectedResourceConfig as any).subResources.length > 0 && (
                    <div className="mb-6">
                      <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white">
                        <svg
                          className="h-5 w-5 text-purple-500"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                          />
                        </svg>
                        Related Components
                      </h3>
                      <div className="space-y-3 rounded-xl bg-gray-50 p-5 dark:bg-gray-700">
                        {(selectedResourceConfig as any).subResources.map(
                          (subRes: TerraformResource, idx: number) => (
                            <div
                              key={idx}
                              className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-600 dark:bg-gray-800"
                            >
                              <div className="mb-2 flex items-center justify-between">
                                <span className="font-semibold text-gray-900 dark:text-white">
                                  {subRes.displayName}
                                </span>
                                <span className="rounded bg-purple-100 px-2 py-1 text-xs text-purple-700 dark:bg-purple-900 dark:text-purple-300">
                                  {subRes.category}
                                </span>
                              </div>
                              <div className="font-mono text-xs text-gray-600 dark:text-gray-400">
                                {subRes.id}
                              </div>
                              {Object.keys(subRes.config).length > 0 && (
                                <div className="mt-2 border-t border-gray-200 pt-2 dark:border-gray-600">
                                  <div className="space-y-1 text-xs">
                                    {Object.entries(subRes.config)
                                      .slice(0, 3)
                                      .map(([key, value]) => (
                                        <div
                                          key={key}
                                          className="flex justify-between"
                                        >
                                          <span className="text-gray-600 dark:text-gray-400">
                                            {key}:
                                          </span>
                                          <span className="font-mono text-gray-900 dark:text-white">
                                            {String(value).substring(0, 30)}
                                          </span>
                                        </div>
                                      ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}

                {/* Dependencies */}
                {selectedResourceConfig.dependencies.length > 0 && (
                  <div>
                    <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white">
                      <svg
                        className="h-5 w-5 text-purple-500"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                        />
                      </svg>
                      Direct Dependencies
                    </h3>
                    <div className="rounded-xl bg-gray-50 p-5 dark:bg-gray-700">
                      <ul className="space-y-2">
                        {selectedResourceConfig.dependencies.map((dep, idx) => (
                          <li
                            key={idx}
                            className="flex items-center gap-2 text-gray-900 dark:text-white"
                          >
                            <svg
                              className="h-4 w-4 text-purple-500"
                              fill="currentColor"
                              viewBox="0 0 20 20"
                            >
                              <path
                                fillRule="evenodd"
                                d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                                clipRule="evenodd"
                              />
                            </svg>
                            <span className="font-mono text-sm">{dep}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="border-t border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
                <button
                  onClick={() => setConfigModalOpen(false)}
                  className="w-full rounded-lg bg-purple-500 px-4 py-2 font-medium text-white transition-colors hover:bg-purple-600"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Context Menu */}
      <AnimatePresence>
        {contextMenu && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.1 }}
            className="fixed z-[9999] min-w-[200px] rounded-lg border border-gray-200 bg-white py-2 shadow-2xl"
            style={{
              left: contextMenu.x,
              top: contextMenu.y,
            }}
            onMouseDown={e => e.stopPropagation()}
          >
            {/* Cut */}
            <button
              className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
              onClick={() => {
                const shape = shapes.find(s => s.id === contextMenu.shapeId);
                if (shape) {
                  navigator.clipboard.writeText(JSON.stringify(shape));
                  setShapes(prev =>
                    prev.filter(s => s.id !== contextMenu.shapeId)
                  );
                }
                setContextMenu(null);
              }}
            >
              <span>Cut</span>
              <span className="text-xs text-gray-400">⌘ X</span>
            </button>
            {/* Copy */}
            <button
              className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
              onClick={() => {
                const shape = shapes.find(s => s.id === contextMenu.shapeId);
                if (shape) {
                  setCopiedShape(shape);
                  // Also try to write to system clipboard
                  try {
                    navigator.clipboard.writeText(JSON.stringify(shape));
                  } catch (e) {
                    /* ignore */
                  }
                }
                setContextMenu(null);
              }}
            >
              <span>Copy</span>
              <span className="text-xs text-gray-400">⌘ C</span>
            </button>
            {/* Paste */}
            <button
              className={`flex w-full items-center justify-between px-4 py-2 text-left text-sm transition-colors ${
                copiedShape
                  ? "text-gray-700 hover:bg-gray-100"
                  : "cursor-not-allowed text-gray-400"
              }`}
              disabled={!copiedShape}
              onClick={() => {
                if (copiedShape) {
                  const newShape = {
                    ...copiedShape,
                    id: `${copiedShape.type}_${Date.now()}`,
                    x: copiedShape.x + 30,
                    y: copiedShape.y + 30,
                  };
                  setShapes(prev => [...prev, newShape]);
                }
                setContextMenu(null);
              }}
            >
              <span>Paste</span>
              <span className="text-xs text-gray-400">⌘ V</span>
            </button>
            {/* Duplicate */}
            <button
              className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
              onClick={() => {
                const shape = shapes.find(s => s.id === contextMenu.shapeId);
                if (shape) {
                  const newShape = {
                    ...shape,
                    id: `${shape.type}_${Date.now()}`,
                    x: shape.x + 30,
                    y: shape.y + 30,
                  };
                  setShapes(prev => [...prev, newShape]);
                }
                setContextMenu(null);
              }}
            >
              <span>Duplicate</span>
              <span className="text-xs text-gray-400">⌘ D</span>
            </button>
            {/* Select All */}
            <button
              className="flex w-full items-center justify-between bg-gray-50 px-4 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
              onClick={() => {
                setSelectedShapes(shapes.map(s => s.id));
                setContextMenu(null);
              }}
            >
              <span>Select all</span>
              <span className="text-xs text-gray-400">⌘ A</span>
            </button>

            <div className="my-2 border-t border-gray-200"></div>

            {/* Copy/Paste As submenu */}
            <button
              className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
              onClick={() => setContextMenu(null)}
            >
              <span>Copy/Paste As</span>
              <span className="text-gray-400">›</span>
            </button>
            {/* Export selection */}
            <button
              className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
              onClick={() => {
                const shape = shapes.find(s => s.id === contextMenu.shapeId);
                if (shape) {
                  const dataStr = JSON.stringify(shape, null, 2);
                  const blob = new Blob([dataStr], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${shape.id}.json`;
                  a.click();
                }
                setContextMenu(null);
              }}
            >
              <span>Export selection</span>
            </button>

            <div className="my-2 border-t border-gray-200"></div>

            {/* Add comment */}
            <button
              className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
              onClick={() => setContextMenu(null)}
            >
              <span>Add comment</span>
              <span className="text-xs text-gray-400">⌘ ⇧ M</span>
            </button>
            {/* Align submenu */}
            <button
              className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
              onClick={() => setContextMenu(null)}
            >
              <span>Align</span>
              <span className="text-gray-400">›</span>
            </button>

            <div className="my-2 border-t border-gray-200"></div>

            {/* Delete */}
            <button
              className="flex w-full items-center justify-between px-4 py-2 text-left text-sm text-red-500 transition-colors hover:bg-red-50"
              onClick={() => {
                setShapes(prev =>
                  prev.filter(s => s.id !== contextMenu.shapeId)
                );
                setContextMenu(null);
              }}
            >
              <span>Delete</span>
              <span className="text-xs text-red-400">⌫</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {architectureDialogs}

      {/* Clear All Confirmation Modal */}
      <AnimatePresence>
        {showClearModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
            onClick={() => setShowClearModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
                  <svg
                    className="h-6 w-6 text-red-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-800">
                    Clear Canvas
                  </h2>
                  <p className="text-sm text-gray-500">
                    This action cannot be undone
                  </p>
                </div>
              </div>
              <p className="mb-6 text-gray-600">
                Are you sure you want to clear all components from the canvas?
                This will remove everything.
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowClearModal(false)}
                  className="rounded-lg px-4 py-2 text-gray-600 transition-colors hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    setShapes([]);
                    setConnections([]);
                    setSelectedShapes([]);
                    setCanvasResetKey(k => k + 1);
                    reactFlowDataRef.current = { nodes: [], edges: [] };
                    setShowClearModal(false);
                  }}
                  className="rounded-lg bg-red-600 px-6 py-2 font-medium text-white transition-colors hover:bg-red-700"
                >
                  Clear All
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Diana AI Assistant */}
      {designerChat}


      {/* Scenario-Driven Architecture Panel */}
      <AnimatePresence>
        {isScenarioPanelOpen && (
          <ScenarioPanel
            isOpen={isScenarioPanelOpen}
            onClose={() => setIsScenarioPanelOpen(false)}
            existingShapes={shapes}
            userEmail={user?.email}
            onArchitectureGenerate={(newShapes, newConnections) => {
              setShapes(prev => [...prev, ...newShapes]);
              setConnections(prev => [...prev, ...newConnections]);
              setIsScenarioPanelOpen(false);
              toast.success(`Architecture generated: ${newShapes.length} services, ${newConnections.length} connections`);
            }}
          />
        )}
      </AnimatePresence>

      {/* Designer Toolbar - Smart Features */}
      <DesignerToolbar
        services={shapes
          .filter(s => s.type === 'cloud-icon' && s.cloudIcon)
          .map(s => s.cloudIcon?.name || '')}
        connections={connections.map(c => ({ from: c.from, to: c.to }))}
        onDianaAnalyze={(type) => {
          setDianaAnalyzeRequest(type);
          setIsDianaPanelOpen(true);
        }}
        onSelectTemplate={(template: ArchitectureTemplate) => {
          // Convert template to shapes
          const newShapes: Shape[] = template.services.map((service, index) => ({
            id: `template-${service.key}-${Date.now()}-${index}`,
            type: 'cloud-icon' as const,
            x: service.x + 100,
            y: service.y + 100,
            width: 120,
            height: 100,
            color: '#FFFFFF',
            borderColor: '#E5E7EB',
            borderWidth: 1,
            text: service.label,
            fontSize: 12,
            textAlign: 'center' as const,
            cloudIcon: {
              provider: 'gcp' as const,
              name: service.key,
              path: `/logo-cloud/gcp_svg/${service.key}.svg`,
              category: template.category,
            },
          }));
          
          const newConnections: Connection[] = template.connections.map((conn, index) => {
            const fromShape = newShapes.find(s => s.cloudIcon?.name === conn.from);
            const toShape = newShapes.find(s => s.cloudIcon?.name === conn.to);
            return {
              id: `template-conn-${Date.now()}-${index}`,
              from: fromShape?.id || '',
              to: toShape?.id || '',
              type: 'elbow' as const,
              style: 'dashed' as const,
              color: '#4285F4',
              width: 2,
              endMarker: 'arrow' as const,
            };
          }).filter(c => c.from && c.to);
          
          setShapes(prev => [...prev, ...newShapes]);
          setConnections(prev => [...prev, ...newConnections]);
        }}
        onAutoLayout={() => {
          // Simple auto-layout: arrange shapes in a grid
          const cloudShapes = shapes.filter(s => s.type === 'cloud-icon');
          const otherShapes = shapes.filter(s => s.type !== 'cloud-icon');
          
          const cols = Math.ceil(Math.sqrt(cloudShapes.length));
          const spacing = { x: 180, y: 150 };
          const startPos = { x: 150, y: 150 };
          
          const layoutedShapes = cloudShapes.map((shape, index) => ({
            ...shape,
            x: startPos.x + (index % cols) * spacing.x,
            y: startPos.y + Math.floor(index / cols) * spacing.y,
          }));
          
          setShapes([...layoutedShapes, ...otherShapes]);
        }}
      />
    </div>
  );
}

// When an architecture is handed over from the presales bot (?load=diana),
// render the real presales canvas + Diana chat so it matches the presales view
// exactly. Otherwise fall through to the freeform whiteboard (unchanged).
function StudioProjectGate() {
  const pathname = usePathname();
  const { user } = useAuth();
  const email = user?.email;
  const enterprise = pathname.startsWith('/enterprise-platform');
  const platform = enterprise ? 'enterprise_platform' : 'custom_platform';
  const [project, setProject] = useState<StudioProject | null | undefined>(undefined);

  useEffect(() => {
    if (!email) return;
    let controller: AbortController | undefined;
    const loadProject = async () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const projectId = Number(localStorage.getItem('selectedProjectId'));
      if (!Number.isSafeInteger(projectId) || projectId <= 0) {
        setProject(null);
        return;
      }
      setProject(undefined);
      const query = new URLSearchParams({ user_email: email, platform });
      try {
        const response = await fetch(`/api/projects/${projectId}?${query}`, { signal });
        const result: StudioProject | null = response.ok ? await response.json() : null;
        if (!signal.aborted) setProject(result);
      } catch {
        if (!signal.aborted) setProject(null);
      }
    };
    const syncProject = (event: StorageEvent) => {
      if (event.key === 'selectedProjectId') void loadProject();
    };
    void loadProject();
    window.addEventListener('projectSelected', loadProject);
    window.addEventListener('storage', syncProject);
    return () => {
      controller?.abort();
      window.removeEventListener('projectSelected', loadProject);
      window.removeEventListener('storage', syncProject);
    };
  }, [email, platform]);

  if (project) return <MiroStyleWhiteboardContent key={`${platform}:${email}:${project.id}`} studioProject={project} />;
  return (
    <main className="grid min-h-dvh place-items-center bg-[#f7f8fa] p-5 text-[#20252d]">
      {project === undefined ? (
        <p role="status" className="text-sm text-slate-600">Opening Intelligent Studio…</p>
      ) : (
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-semibold">Select a project to open Intelligent Studio</h1>
          <p className="mt-2 mb-4 text-sm text-slate-600">Choose a project to give Casper and the architecture canvas the same context.</p>
          <Link className={studioButton} href={enterprise ? '/enterprise-platform' : '/platform'}>Go to organizations</Link>
        </div>
      )}
    </main>
  );
}

function toStudioComponent(shape: Shape): StudioComponent {
  const data = shape.position ? shape.data : shape.nodeData;
  const serviceKey = data?.serviceKey || shape.cloudIcon?.name;
  return {
    id: shape.id,
    name: data?.label ? (serviceKey ? formatStudioServiceName(String(data.label)) : String(data.label)) : shape.text || formatStudioServiceName(String(serviceKey || '')),
    serviceKey,
    provider: data?.provider || shape.cloudIcon?.provider,
    category: data?.category || shape.cloudIcon?.category,
    configuration: data?.configuration || data?.config,
  };
}

function toCasperShape(shape: Shape): Shape {
  const { position, data } = shape;
  if (!position || !data?.serviceKey) return shape;
  const provider = data.provider || 'gcp';
  return {
    id: shape.id,
    type: 'cloud-icon',
    text: data.label,
    x: position.x,
    y: position.y,
    width: data.width || shape.width || 120,
    height: data.height || shape.height || 120,
    color: data.backgroundColor || '#ffffff',
    cloudIcon: {
      provider,
      name: data.serviceKey,
      path: data.iconPath || getCloudServiceIconPath(provider, data.serviceKey),
      ...(data.category ? { category: data.category } : {}),
    },
    nodeData: data,
  };
}

function DesignArchitectureRouteGate() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  if (pathname.endsWith('/intelligent-studio')) return <StudioProjectGate />;
  const dianaMode =
    searchParams.get("load") === "diana" || searchParams.get("diana") === "1";
  if (dianaMode) {
    return (
      <DianaCanvasWorkspace
        platform="custom_platform"
        sessionStorageKey="diana_custom_session_id"
        convStorageKey="diana_custom_conversation_id"
        backHref="/presales-bot"
      />
    );
  }
  return <MiroStyleWhiteboardContent />;
}

// Wrap with Suspense for useSearchParams
export default function MiroStyleWhiteboard() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          Loading...
        </div>
      }
    >
      <DesignArchitectureRouteGate />
    </Suspense>
  );
}
