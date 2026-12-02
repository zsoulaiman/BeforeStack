"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Layout, 
  Server, 
  Zap, 
  Shield,
  BarChart3,
  Workflow,
  X
} from 'lucide-react';

// Architecture template definitions
export interface ArchitectureTemplate {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  category: 'web' | 'data' | 'ml' | 'serverless' | 'microservices' | 'security' | 'iot' | 'gaming' | 'media';
  provider: 'gcp' | 'aws' | 'azure';
  services: {
    key: string;
    label: string;
    x: number;
    y: number;
  }[];
  connections: {
    from: string;
    to: string;
    label?: string;
  }[];
  estimatedCost: string;
  complexity: 'simple' | 'medium' | 'complex';
}

export const ARCHITECTURE_TEMPLATES: ArchitectureTemplate[] = [
  // ============ GCP TEMPLATES ============
  {
    id: 'gcp-web-app-basic',
    name: 'GCP Basic Web App',
    description: 'Simple 3-tier web app with load balancer, compute, and database',
    icon: <Layout className="w-5 h-5" />,
    category: 'web',
    provider: 'gcp',
    complexity: 'simple',
    estimatedCost: '$50-150/mo',
    services: [
      { key: 'cloud_load_balancing', label: 'Load Balancer', x: 100, y: 200 },
      { key: 'cloud_run', label: 'Cloud Run', x: 300, y: 200 },
      { key: 'cloud_sql_postgres', label: 'Cloud SQL (PostgreSQL)', x: 500, y: 200 },
    ],
    connections: [
      { from: 'cloud_load_balancing', to: 'cloud_run' },
      { from: 'cloud_run', to: 'cloud_sql_postgres' },
    ],
  },
  {
    id: 'gcp-microservices',
    name: 'GCP Microservices',
    description: 'Scalable microservices with API Gateway and GKE',
    icon: <Server className="w-5 h-5" />,
    category: 'microservices',
    provider: 'gcp',
    complexity: 'complex',
    estimatedCost: '$300-800/mo',
    services: [
      { key: 'cloud_load_balancing', label: 'Load Balancer', x: 100, y: 200 },
      { key: 'apigee', label: 'API Gateway', x: 250, y: 200 },
      { key: 'gke', label: 'GKE Cluster', x: 450, y: 200 },
      { key: 'cloud_sql_postgres', label: 'Cloud SQL (PostgreSQL)', x: 650, y: 200 },
    ],
    connections: [
      { from: 'cloud_load_balancing', to: 'apigee' },
      { from: 'apigee', to: 'gke' },
      { from: 'gke', to: 'cloud_sql_postgres' },
    ],
  },
  {
    id: 'gcp-serverless',
    name: 'GCP Serverless',
    description: 'Event-driven with Cloud Functions and Pub/Sub',
    icon: <Zap className="w-5 h-5" />,
    category: 'serverless',
    provider: 'gcp',
    complexity: 'medium',
    estimatedCost: '$20-100/mo',
    services: [
      { key: 'pubsub', label: 'Pub/Sub', x: 100, y: 200 },
      { key: 'cloud_functions', label: 'Cloud Functions', x: 300, y: 200 },
      { key: 'firestore', label: 'Firestore', x: 500, y: 200 },
    ],
    connections: [
      { from: 'pubsub', to: 'cloud_functions' },
      { from: 'cloud_functions', to: 'firestore' },
    ],
  },
  {
    id: 'gcp-data-pipeline',
    name: 'GCP Data Pipeline',
    description: 'ETL pipeline with Dataflow and BigQuery',
    icon: <BarChart3 className="w-5 h-5" />,
    category: 'data',
    provider: 'gcp',
    complexity: 'complex',
    estimatedCost: '$200-500/mo',
    services: [
      { key: 'cloud_storage', label: 'Data Lake', x: 100, y: 200 },
      { key: 'dataflow', label: 'Dataflow', x: 300, y: 200 },
      { key: 'bigquery', label: 'BigQuery', x: 500, y: 200 },
    ],
    connections: [
      { from: 'cloud_storage', to: 'dataflow' },
      { from: 'dataflow', to: 'bigquery' },
    ],
  },
  {
    id: 'gcp-ml-platform',
    name: 'GCP ML Platform',
    description: 'ML pipeline with Vertex AI',
    icon: <Workflow className="w-5 h-5" />,
    category: 'ml',
    provider: 'gcp',
    complexity: 'complex',
    estimatedCost: '$400-1000/mo',
    services: [
      { key: 'cloud_storage', label: 'Training Data', x: 100, y: 200 },
      { key: 'vertex_ai', label: 'Vertex AI', x: 300, y: 200 },
      { key: 'cloud_run', label: 'Model Serving', x: 500, y: 200 },
    ],
    connections: [
      { from: 'cloud_storage', to: 'vertex_ai' },
      { from: 'vertex_ai', to: 'cloud_run' },
    ],
  },
  {
    id: 'gcp-secure-enterprise',
    name: 'GCP Secure Enterprise',
    description: 'Enterprise-grade with security controls',
    icon: <Shield className="w-5 h-5" />,
    category: 'security',
    provider: 'gcp',
    complexity: 'complex',
    estimatedCost: '$500-1500/mo',
    services: [
      { key: 'cloud_armor', label: 'Cloud Armor', x: 100, y: 200 },
      { key: 'cloud_load_balancing', label: 'Load Balancer', x: 300, y: 200 },
      { key: 'gke', label: 'GKE Private', x: 500, y: 200 },
    ],
    connections: [
      { from: 'cloud_armor', to: 'cloud_load_balancing' },
      { from: 'cloud_load_balancing', to: 'gke' },
    ],
  },
  {
    id: 'gcp-static-website',
    name: 'GCP Static Website',
    description: 'Static site with CDN and Cloud Storage',
    icon: <Layout className="w-5 h-5" />,
    category: 'web',
    provider: 'gcp',
    complexity: 'simple',
    estimatedCost: '$5-20/mo',
    services: [
      { key: 'cloud_cdn', label: 'Cloud CDN', x: 100, y: 200 },
      { key: 'cloud_storage', label: 'Cloud Storage', x: 300, y: 200 },
    ],
    connections: [
      { from: 'cloud_cdn', to: 'cloud_storage' },
    ],
  },
  {
    id: 'gcp-iot-platform',
    name: 'GCP IoT Platform',
    description: 'IoT data ingestion and processing',
    icon: <Workflow className="w-5 h-5" />,
    category: 'iot',
    provider: 'gcp',
    complexity: 'complex',
    estimatedCost: '$150-400/mo',
    services: [
      { key: 'iot_core', label: 'IoT Core', x: 100, y: 200 },
      { key: 'pubsub', label: 'Pub/Sub', x: 300, y: 200 },
      { key: 'dataflow', label: 'Dataflow', x: 500, y: 200 },
      { key: 'bigquery', label: 'BigQuery', x: 700, y: 200 },
    ],
    connections: [
      { from: 'iot_core', to: 'pubsub' },
      { from: 'pubsub', to: 'dataflow' },
      { from: 'dataflow', to: 'bigquery' },
    ],
  },
  {
    id: 'gcp-gaming-backend',
    name: 'GCP Gaming Backend',
    description: 'Real-time gaming with Agones and Spanner',
    icon: <Server className="w-5 h-5" />,
    category: 'gaming',
    provider: 'gcp',
    complexity: 'complex',
    estimatedCost: '$500-2000/mo',
    services: [
      { key: 'cloud_load_balancing', label: 'Load Balancer', x: 100, y: 200 },
      { key: 'gke', label: 'GKE + Agones', x: 300, y: 200 },
      { key: 'cloud_spanner', label: 'Spanner', x: 500, y: 200 },
      { key: 'memorystore', label: 'Redis', x: 500, y: 350 },
    ],
    connections: [
      { from: 'cloud_load_balancing', to: 'gke' },
      { from: 'gke', to: 'cloud_spanner' },
      { from: 'gke', to: 'memorystore' },
    ],
  },
  {
    id: 'gcp-media-streaming',
    name: 'GCP Media Streaming',
    description: 'Video streaming with Transcoder API',
    icon: <Workflow className="w-5 h-5" />,
    category: 'media',
    provider: 'gcp',
    complexity: 'medium',
    estimatedCost: '$100-500/mo',
    services: [
      { key: 'cloud_storage', label: 'Source Videos', x: 100, y: 200 },
      { key: 'transcoder_api', label: 'Transcoder', x: 300, y: 200 },
      { key: 'cloud_cdn', label: 'CDN', x: 500, y: 200 },
    ],
    connections: [
      { from: 'cloud_storage', to: 'transcoder_api' },
      { from: 'transcoder_api', to: 'cloud_cdn' },
    ],
  },
  {
    id: 'gcp-hybrid-cloud',
    name: 'GCP Hybrid Cloud',
    description: 'Hybrid setup with Anthos',
    icon: <Server className="w-5 h-5" />,
    category: 'microservices',
    provider: 'gcp',
    complexity: 'complex',
    estimatedCost: '$800-2500/mo',
    services: [
      { key: 'anthos', label: 'Anthos', x: 100, y: 200 },
      { key: 'gke', label: 'GKE', x: 300, y: 200 },
      { key: 'cloud_sql_postgres', label: 'Cloud SQL (PostgreSQL)', x: 500, y: 200 },
    ],
    connections: [
      { from: 'anthos', to: 'gke' },
      { from: 'gke', to: 'cloud_sql_postgres' },
    ],
  },
  {
    id: 'gcp-cicd-pipeline',
    name: 'GCP CI/CD Pipeline',
    description: 'DevOps pipeline with Cloud Build',
    icon: <Workflow className="w-5 h-5" />,
    category: 'microservices',
    provider: 'gcp',
    complexity: 'medium',
    estimatedCost: '$50-200/mo',
    services: [
      { key: 'cloud_source_repositories', label: 'Source Repo', x: 100, y: 200 },
      { key: 'cloud_build', label: 'Cloud Build', x: 300, y: 200 },
      { key: 'artifact_registry', label: 'Artifact Registry', x: 500, y: 200 },
      { key: 'cloud_run', label: 'Cloud Run', x: 700, y: 200 },
    ],
    connections: [
      { from: 'cloud_source_repositories', to: 'cloud_build' },
      { from: 'cloud_build', to: 'artifact_registry' },
      { from: 'artifact_registry', to: 'cloud_run' },
    ],
  },
  // ============ AWS TEMPLATES ============
  {
    id: 'aws-web-app-basic',
    name: 'AWS Basic Web App',
    description: 'Simple web app with ALB, EC2, and RDS',
    icon: <Layout className="w-5 h-5" />,
    category: 'web',
    provider: 'aws',
    complexity: 'simple',
    estimatedCost: '$50-150/mo',
    services: [
      { key: 'Elastic-Load-Balancing', label: 'ALB', x: 100, y: 200 },
      { key: 'EC2', label: 'EC2', x: 300, y: 200 },
      { key: 'RDS', label: 'RDS', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Elastic-Load-Balancing', to: 'EC2' },
      { from: 'EC2', to: 'RDS' },
    ],
  },
  {
    id: 'aws-serverless',
    name: 'AWS Serverless',
    description: 'Serverless with Lambda and API Gateway',
    icon: <Zap className="w-5 h-5" />,
    category: 'serverless',
    provider: 'aws',
    complexity: 'medium',
    estimatedCost: '$20-100/mo',
    services: [
      { key: 'API-Gateway', label: 'API Gateway', x: 100, y: 200 },
      { key: 'Lambda', label: 'Lambda', x: 300, y: 200 },
      { key: 'DynamoDB', label: 'DynamoDB', x: 500, y: 200 },
    ],
    connections: [
      { from: 'API-Gateway', to: 'Lambda' },
      { from: 'Lambda', to: 'DynamoDB' },
    ],
  },
  {
    id: 'aws-microservices',
    name: 'AWS Microservices',
    description: 'EKS-based microservices architecture',
    icon: <Server className="w-5 h-5" />,
    category: 'microservices',
    provider: 'aws',
    complexity: 'complex',
    estimatedCost: '$300-800/mo',
    services: [
      { key: 'Elastic-Load-Balancing', label: 'ALB', x: 100, y: 200 },
      { key: 'EKS', label: 'EKS', x: 300, y: 200 },
      { key: 'RDS', label: 'RDS', x: 500, y: 150 },
      { key: 'ElastiCache', label: 'ElastiCache', x: 500, y: 250 },
    ],
    connections: [
      { from: 'Elastic-Load-Balancing', to: 'EKS' },
      { from: 'EKS', to: 'RDS' },
      { from: 'EKS', to: 'ElastiCache' },
    ],
  },
  {
    id: 'aws-data-lake',
    name: 'AWS Data Lake',
    description: 'Data lake with S3, Glue, and Athena',
    icon: <BarChart3 className="w-5 h-5" />,
    category: 'data',
    provider: 'aws',
    complexity: 'complex',
    estimatedCost: '$200-600/mo',
    services: [
      { key: 'S3', label: 'S3 Data Lake', x: 100, y: 200 },
      { key: 'Glue', label: 'Glue ETL', x: 300, y: 200 },
      { key: 'Athena', label: 'Athena', x: 500, y: 200 },
      { key: 'QuickSight', label: 'QuickSight', x: 700, y: 200 },
    ],
    connections: [
      { from: 'S3', to: 'Glue' },
      { from: 'Glue', to: 'Athena' },
      { from: 'Athena', to: 'QuickSight' },
    ],
  },
  {
    id: 'aws-ml-sagemaker',
    name: 'AWS ML with SageMaker',
    description: 'ML pipeline with SageMaker',
    icon: <Workflow className="w-5 h-5" />,
    category: 'ml',
    provider: 'aws',
    complexity: 'complex',
    estimatedCost: '$400-1200/mo',
    services: [
      { key: 'S3', label: 'Training Data', x: 100, y: 200 },
      { key: 'SageMaker', label: 'SageMaker', x: 300, y: 200 },
      { key: 'Lambda', label: 'Inference', x: 500, y: 200 },
    ],
    connections: [
      { from: 'S3', to: 'SageMaker' },
      { from: 'SageMaker', to: 'Lambda' },
    ],
  },
  {
    id: 'aws-static-website',
    name: 'AWS Static Website',
    description: 'Static site with CloudFront and S3',
    icon: <Layout className="w-5 h-5" />,
    category: 'web',
    provider: 'aws',
    complexity: 'simple',
    estimatedCost: '$5-20/mo',
    services: [
      { key: 'CloudFront', label: 'CloudFront', x: 100, y: 200 },
      { key: 'S3', label: 'S3', x: 300, y: 200 },
    ],
    connections: [
      { from: 'CloudFront', to: 'S3' },
    ],
  },
  {
    id: 'aws-iot-core',
    name: 'AWS IoT Platform',
    description: 'IoT with AWS IoT Core and Kinesis',
    icon: <Workflow className="w-5 h-5" />,
    category: 'iot',
    provider: 'aws',
    complexity: 'complex',
    estimatedCost: '$150-500/mo',
    services: [
      { key: 'IoT-Core', label: 'IoT Core', x: 100, y: 200 },
      { key: 'Kinesis', label: 'Kinesis', x: 300, y: 200 },
      { key: 'Lambda', label: 'Lambda', x: 500, y: 200 },
      { key: 'DynamoDB', label: 'DynamoDB', x: 700, y: 200 },
    ],
    connections: [
      { from: 'IoT-Core', to: 'Kinesis' },
      { from: 'Kinesis', to: 'Lambda' },
      { from: 'Lambda', to: 'DynamoDB' },
    ],
  },
  {
    id: 'aws-secure-vpc',
    name: 'AWS Secure VPC',
    description: 'Secure VPC with WAF and Shield',
    icon: <Shield className="w-5 h-5" />,
    category: 'security',
    provider: 'aws',
    complexity: 'complex',
    estimatedCost: '$300-1000/mo',
    services: [
      { key: 'WAF', label: 'WAF', x: 100, y: 200 },
      { key: 'Elastic-Load-Balancing', label: 'ALB', x: 300, y: 200 },
      { key: 'EC2', label: 'EC2 Private', x: 500, y: 200 },
    ],
    connections: [
      { from: 'WAF', to: 'Elastic-Load-Balancing' },
      { from: 'Elastic-Load-Balancing', to: 'EC2' },
    ],
  },
  {
    id: 'aws-streaming',
    name: 'AWS Real-time Streaming',
    description: 'Real-time data with Kinesis',
    icon: <BarChart3 className="w-5 h-5" />,
    category: 'data',
    provider: 'aws',
    complexity: 'medium',
    estimatedCost: '$100-400/mo',
    services: [
      { key: 'Kinesis', label: 'Kinesis Streams', x: 100, y: 200 },
      { key: 'Lambda', label: 'Lambda', x: 300, y: 200 },
      { key: 'Redshift', label: 'Redshift', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Kinesis', to: 'Lambda' },
      { from: 'Lambda', to: 'Redshift' },
    ],
  },
  {
    id: 'aws-container-fargate',
    name: 'AWS Fargate Containers',
    description: 'Serverless containers with Fargate',
    icon: <Server className="w-5 h-5" />,
    category: 'serverless',
    provider: 'aws',
    complexity: 'medium',
    estimatedCost: '$100-300/mo',
    services: [
      { key: 'Elastic-Load-Balancing', label: 'ALB', x: 100, y: 200 },
      { key: 'Fargate', label: 'Fargate', x: 300, y: 200 },
      { key: 'RDS', label: 'RDS', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Elastic-Load-Balancing', to: 'Fargate' },
      { from: 'Fargate', to: 'RDS' },
    ],
  },
  {
    id: 'aws-cicd',
    name: 'AWS CI/CD Pipeline',
    description: 'DevOps with CodePipeline',
    icon: <Workflow className="w-5 h-5" />,
    category: 'microservices',
    provider: 'aws',
    complexity: 'medium',
    estimatedCost: '$50-150/mo',
    services: [
      { key: 'CodeCommit', label: 'CodeCommit', x: 100, y: 200 },
      { key: 'CodeBuild', label: 'CodeBuild', x: 300, y: 200 },
      { key: 'ECR', label: 'ECR', x: 500, y: 200 },
      { key: 'ECS', label: 'ECS', x: 700, y: 200 },
    ],
    connections: [
      { from: 'CodeCommit', to: 'CodeBuild' },
      { from: 'CodeBuild', to: 'ECR' },
      { from: 'ECR', to: 'ECS' },
    ],
  },
  {
    id: 'aws-media-services',
    name: 'AWS Media Services',
    description: 'Video processing with MediaConvert',
    icon: <Workflow className="w-5 h-5" />,
    category: 'media',
    provider: 'aws',
    complexity: 'medium',
    estimatedCost: '$100-500/mo',
    services: [
      { key: 'S3', label: 'Source Videos', x: 100, y: 200 },
      { key: 'MediaConvert', label: 'MediaConvert', x: 300, y: 200 },
      { key: 'CloudFront', label: 'CloudFront', x: 500, y: 200 },
    ],
    connections: [
      { from: 'S3', to: 'MediaConvert' },
      { from: 'MediaConvert', to: 'CloudFront' },
    ],
  },
  {
    id: 'aws-gaming',
    name: 'AWS Gaming Backend',
    description: 'Gaming with GameLift',
    icon: <Server className="w-5 h-5" />,
    category: 'gaming',
    provider: 'aws',
    complexity: 'complex',
    estimatedCost: '$500-2000/mo',
    services: [
      { key: 'GameLift', label: 'GameLift', x: 100, y: 200 },
      { key: 'DynamoDB', label: 'DynamoDB', x: 300, y: 200 },
      { key: 'ElastiCache', label: 'ElastiCache', x: 500, y: 200 },
    ],
    connections: [
      { from: 'GameLift', to: 'DynamoDB' },
      { from: 'GameLift', to: 'ElastiCache' },
    ],
  },
  {
    id: 'aws-event-driven',
    name: 'AWS Event-Driven',
    description: 'Event-driven with EventBridge',
    icon: <Zap className="w-5 h-5" />,
    category: 'serverless',
    provider: 'aws',
    complexity: 'medium',
    estimatedCost: '$30-100/mo',
    services: [
      { key: 'EventBridge', label: 'EventBridge', x: 100, y: 200 },
      { key: 'Lambda', label: 'Lambda', x: 300, y: 200 },
      { key: 'SQS', label: 'SQS', x: 500, y: 200 },
    ],
    connections: [
      { from: 'EventBridge', to: 'Lambda' },
      { from: 'Lambda', to: 'SQS' },
    ],
  },
  // ============ AZURE TEMPLATES ============
  {
    id: 'azure-web-app',
    name: 'Azure Web App',
    description: 'Web app with App Service and SQL',
    icon: <Layout className="w-5 h-5" />,
    category: 'web',
    provider: 'azure',
    complexity: 'simple',
    estimatedCost: '$50-150/mo',
    services: [
      { key: 'Application-Gateways', label: 'App Gateway', x: 100, y: 200 },
      { key: 'App-Services', label: 'App Service', x: 300, y: 200 },
      { key: 'SQL-Database', label: 'SQL Database', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Application-Gateways', to: 'App-Services' },
      { from: 'App-Services', to: 'SQL-Database' },
    ],
  },
  {
    id: 'azure-serverless',
    name: 'Azure Serverless',
    description: 'Serverless with Azure Functions',
    icon: <Zap className="w-5 h-5" />,
    category: 'serverless',
    provider: 'azure',
    complexity: 'medium',
    estimatedCost: '$20-100/mo',
    services: [
      { key: 'API-Management-Services', label: 'API Management', x: 100, y: 200 },
      { key: 'Function-Apps', label: 'Functions', x: 300, y: 200 },
      { key: 'Azure-Cosmos-DB', label: 'Cosmos DB', x: 500, y: 200 },
    ],
    connections: [
      { from: 'API-Management-Services', to: 'Function-Apps' },
      { from: 'Function-Apps', to: 'Azure-Cosmos-DB' },
    ],
  },
  {
    id: 'azure-aks',
    name: 'Azure AKS Microservices',
    description: 'Microservices with AKS',
    icon: <Server className="w-5 h-5" />,
    category: 'microservices',
    provider: 'azure',
    complexity: 'complex',
    estimatedCost: '$300-800/mo',
    services: [
      { key: 'Load-Balancers', label: 'Load Balancer', x: 100, y: 200 },
      { key: 'Kubernetes-Services', label: 'AKS', x: 300, y: 200 },
      { key: 'SQL-Database', label: 'SQL Database', x: 500, y: 150 },
      { key: 'Azure-Cache-Redis', label: 'Redis Cache', x: 500, y: 250 },
    ],
    connections: [
      { from: 'Load-Balancers', to: 'Kubernetes-Services' },
      { from: 'Kubernetes-Services', to: 'SQL-Database' },
      { from: 'Kubernetes-Services', to: 'Azure-Cache-Redis' },
    ],
  },
  {
    id: 'azure-data-factory',
    name: 'Azure Data Pipeline',
    description: 'ETL with Data Factory and Synapse',
    icon: <BarChart3 className="w-5 h-5" />,
    category: 'data',
    provider: 'azure',
    complexity: 'complex',
    estimatedCost: '$200-600/mo',
    services: [
      { key: 'Storage-Accounts', label: 'Blob Storage', x: 100, y: 200 },
      { key: 'Data-Factory', label: 'Data Factory', x: 300, y: 200 },
      { key: 'Azure-Synapse-Analytics', label: 'Synapse', x: 500, y: 200 },
      { key: 'Power-BI', label: 'Power BI', x: 700, y: 200 },
    ],
    connections: [
      { from: 'Storage-Accounts', to: 'Data-Factory' },
      { from: 'Data-Factory', to: 'Azure-Synapse-Analytics' },
      { from: 'Azure-Synapse-Analytics', to: 'Power-BI' },
    ],
  },
  {
    id: 'azure-ml',
    name: 'Azure ML Platform',
    description: 'ML with Azure Machine Learning',
    icon: <Workflow className="w-5 h-5" />,
    category: 'ml',
    provider: 'azure',
    complexity: 'complex',
    estimatedCost: '$400-1200/mo',
    services: [
      { key: 'Storage-Accounts', label: 'Training Data', x: 100, y: 200 },
      { key: 'Machine-Learning', label: 'Azure ML', x: 300, y: 200 },
      { key: 'Container-Instances', label: 'Container Instance', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Storage-Accounts', to: 'Machine-Learning' },
      { from: 'Machine-Learning', to: 'Container-Instances' },
    ],
  },
  {
    id: 'azure-static-web',
    name: 'Azure Static Web App',
    description: 'Static site with CDN',
    icon: <Layout className="w-5 h-5" />,
    category: 'web',
    provider: 'azure',
    complexity: 'simple',
    estimatedCost: '$5-20/mo',
    services: [
      { key: 'CDN-Profiles', label: 'Azure CDN', x: 100, y: 200 },
      { key: 'Storage-Accounts', label: 'Blob Storage', x: 300, y: 200 },
    ],
    connections: [
      { from: 'CDN-Profiles', to: 'Storage-Accounts' },
    ],
  },
  {
    id: 'azure-iot-hub',
    name: 'Azure IoT Hub',
    description: 'IoT with IoT Hub and Stream Analytics',
    icon: <Workflow className="w-5 h-5" />,
    category: 'iot',
    provider: 'azure',
    complexity: 'complex',
    estimatedCost: '$150-500/mo',
    services: [
      { key: 'IoT-Hub', label: 'IoT Hub', x: 100, y: 200 },
      { key: 'Stream-Analytics-Jobs', label: 'Stream Analytics', x: 300, y: 200 },
      { key: 'Azure-Cosmos-DB', label: 'Cosmos DB', x: 500, y: 200 },
    ],
    connections: [
      { from: 'IoT-Hub', to: 'Stream-Analytics-Jobs' },
      { from: 'Stream-Analytics-Jobs', to: 'Azure-Cosmos-DB' },
    ],
  },
  {
    id: 'azure-secure',
    name: 'Azure Secure Architecture',
    description: 'Secure setup with WAF and Key Vault',
    icon: <Shield className="w-5 h-5" />,
    category: 'security',
    provider: 'azure',
    complexity: 'complex',
    estimatedCost: '$300-1000/mo',
    services: [
      { key: 'Web-Application-Firewall-Policies', label: 'WAF', x: 100, y: 200 },
      { key: 'Application-Gateways', label: 'App Gateway', x: 300, y: 200 },
      { key: 'App-Services', label: 'App Service', x: 500, y: 200 },
      { key: 'Key-Vaults', label: 'Key Vault', x: 500, y: 350 },
    ],
    connections: [
      { from: 'Web-Application-Firewall-Policies', to: 'Application-Gateways' },
      { from: 'Application-Gateways', to: 'App-Services' },
      { from: 'App-Services', to: 'Key-Vaults' },
    ],
  },
  {
    id: 'azure-event-hub',
    name: 'Azure Event-Driven',
    description: 'Event-driven with Event Hub',
    icon: <Zap className="w-5 h-5" />,
    category: 'serverless',
    provider: 'azure',
    complexity: 'medium',
    estimatedCost: '$50-200/mo',
    services: [
      { key: 'Event-Hubs', label: 'Event Hub', x: 100, y: 200 },
      { key: 'Function-Apps', label: 'Functions', x: 300, y: 200 },
      { key: 'Service-Bus', label: 'Service Bus', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Event-Hubs', to: 'Function-Apps' },
      { from: 'Function-Apps', to: 'Service-Bus' },
    ],
  },
  {
    id: 'azure-devops',
    name: 'Azure DevOps Pipeline',
    description: 'CI/CD with Azure DevOps',
    icon: <Workflow className="w-5 h-5" />,
    category: 'microservices',
    provider: 'azure',
    complexity: 'medium',
    estimatedCost: '$50-150/mo',
    services: [
      { key: 'Azure-DevOps', label: 'Azure DevOps', x: 100, y: 200 },
      { key: 'Container-Registries', label: 'Container Registry', x: 300, y: 200 },
      { key: 'Kubernetes-Services', label: 'AKS', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Azure-DevOps', to: 'Container-Registries' },
      { from: 'Container-Registries', to: 'Kubernetes-Services' },
    ],
  },
  {
    id: 'azure-media',
    name: 'Azure Media Services',
    description: 'Video streaming with Media Services',
    icon: <Workflow className="w-5 h-5" />,
    category: 'media',
    provider: 'azure',
    complexity: 'medium',
    estimatedCost: '$100-500/mo',
    services: [
      { key: 'Storage-Accounts', label: 'Blob Storage', x: 100, y: 200 },
      { key: 'Media-Services', label: 'Media Services', x: 300, y: 200 },
      { key: 'CDN-Profiles', label: 'Azure CDN', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Storage-Accounts', to: 'Media-Services' },
      { from: 'Media-Services', to: 'CDN-Profiles' },
    ],
  },
  {
    id: 'azure-gaming',
    name: 'Azure Gaming Backend',
    description: 'Gaming with PlayFab',
    icon: <Server className="w-5 h-5" />,
    category: 'gaming',
    provider: 'azure',
    complexity: 'complex',
    estimatedCost: '$500-2000/mo',
    services: [
      { key: 'PlayFab', label: 'PlayFab', x: 100, y: 200 },
      { key: 'Azure-Cosmos-DB', label: 'Cosmos DB', x: 300, y: 200 },
      { key: 'Azure-Cache-Redis', label: 'Redis Cache', x: 500, y: 200 },
    ],
    connections: [
      { from: 'PlayFab', to: 'Azure-Cosmos-DB' },
      { from: 'PlayFab', to: 'Azure-Cache-Redis' },
    ],
  },
  {
    id: 'azure-cognitive',
    name: 'Azure Cognitive Services',
    description: 'AI with Cognitive Services',
    icon: <Workflow className="w-5 h-5" />,
    category: 'ml',
    provider: 'azure',
    complexity: 'medium',
    estimatedCost: '$100-400/mo',
    services: [
      { key: 'Cognitive-Services', label: 'Cognitive Services', x: 100, y: 200 },
      { key: 'Function-Apps', label: 'Functions', x: 300, y: 200 },
      { key: 'Azure-Cosmos-DB', label: 'Cosmos DB', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Cognitive-Services', to: 'Function-Apps' },
      { from: 'Function-Apps', to: 'Azure-Cosmos-DB' },
    ],
  },
  {
    id: 'azure-logic-apps',
    name: 'Azure Logic Apps Integration',
    description: 'Integration with Logic Apps',
    icon: <Workflow className="w-5 h-5" />,
    category: 'serverless',
    provider: 'azure',
    complexity: 'simple',
    estimatedCost: '$30-100/mo',
    services: [
      { key: 'Logic-Apps', label: 'Logic Apps', x: 100, y: 200 },
      { key: 'Service-Bus', label: 'Service Bus', x: 300, y: 200 },
      { key: 'Function-Apps', label: 'Functions', x: 500, y: 200 },
    ],
    connections: [
      { from: 'Logic-Apps', to: 'Service-Bus' },
      { from: 'Service-Bus', to: 'Function-Apps' },
    ],
  },
];

const CATEGORY_LABELS: Record<string, string> = {
  web: 'Web Apps',
  data: 'Data & Analytics',
  ml: 'AI / ML',
  serverless: 'Serverless',
  microservices: 'Microservices',
  security: 'Security',
  iot: 'IoT',
  gaming: 'Gaming',
  media: 'Media',
};

const COMPLEXITY_COLORS = {
  simple: 'bg-green-100 text-green-700',
  medium: 'bg-amber-100 text-amber-700',
  complex: 'bg-red-100 text-red-700',
};

interface SmartTemplatesProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTemplate: (template: ArchitectureTemplate) => void;
}

export default function SmartTemplates({ isOpen, onClose, onSelectTemplate }: SmartTemplatesProps) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<'gcp' | 'aws' | 'azure' | null>(null);

  const filteredTemplates = ARCHITECTURE_TEMPLATES.filter(t => {
    const matchesCategory = !selectedCategory || t.category === selectedCategory;
    const matchesProvider = !selectedProvider || t.provider === selectedProvider;
    return matchesCategory && matchesProvider;
  });

  const PROVIDER_COLORS = {
    gcp: { active: 'bg-blue-600 text-white', inactive: 'bg-white text-blue-600 border-blue-200 hover:bg-blue-50' },
    aws: { active: 'bg-orange-500 text-white', inactive: 'bg-white text-orange-600 border-orange-200 hover:bg-orange-50' },
    azure: { active: 'bg-sky-600 text-white', inactive: 'bg-white text-sky-600 border-sky-200 hover:bg-sky-50' },
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ x: -350, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="fixed top-16 bottom-4 left-4 z-40 flex w-80 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl"
        >
          {/* Header - Same style as other sidebars */}
          <div className="border-b border-slate-200 bg-gradient-to-r from-slate-600 to-slate-500 p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Smart Templates</h3>
              <button
                onClick={onClose}
                className="rounded-xl p-2 text-white transition-colors hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Provider Filter */}
          <div className="flex gap-1 px-3 py-2 border-b border-slate-100 bg-white">
            <button
              onClick={() => setSelectedProvider(null)}
              className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                !selectedProvider
                  ? 'bg-slate-600 text-white'
                  : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setSelectedProvider('gcp')}
              className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                selectedProvider === 'gcp' ? PROVIDER_COLORS.gcp.active : PROVIDER_COLORS.gcp.inactive
              }`}
            >
              GCP
            </button>
            <button
              onClick={() => setSelectedProvider('aws')}
              className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                selectedProvider === 'aws' ? PROVIDER_COLORS.aws.active : PROVIDER_COLORS.aws.inactive
              }`}
            >
              AWS
            </button>
            <button
              onClick={() => setSelectedProvider('azure')}
              className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                selectedProvider === 'azure' ? PROVIDER_COLORS.azure.active : PROVIDER_COLORS.azure.inactive
              }`}
            >
              Azure
            </button>
          </div>

          {/* Category Filter */}
          <div className="flex flex-wrap gap-1.5 px-3 py-2 border-b border-slate-100 bg-slate-50">
            <button
              onClick={() => setSelectedCategory(null)}
              className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors ${
                !selectedCategory
                  ? 'bg-slate-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              All
            </button>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setSelectedCategory(key)}
                className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors ${
                  selectedCategory === key
                    ? 'bg-slate-600 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Templates List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-slate-50">
            {filteredTemplates.map(template => (
              <motion.div
                key={template.id}
                className="p-3 rounded-xl border border-slate-200 bg-white cursor-pointer hover:border-blue-300 hover:shadow-md transition-all"
                onClick={() => onSelectTemplate(template)}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
              >
                <div className="flex items-start gap-2">
                  <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600 flex-shrink-0">
                    {template.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-sm text-slate-800 truncate">{template.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{template.description}</p>
                    
                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${COMPLEXITY_COLORS[template.complexity]}`}>
                        {template.complexity}
                      </span>
                      <span className="text-xs text-slate-500">{template.services.length} services</span>
                      <span className="text-xs font-medium text-green-600">{template.estimatedCost}</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
