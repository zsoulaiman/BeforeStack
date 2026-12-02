"use client";

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ExternalLink, DollarSign, Info, BookOpen, Zap } from 'lucide-react';

// Service metadata with documentation and cost info
export interface ServiceInfo {
  key: string;
  name: string;
  description: string;
  category: string;
  useCases: string[];
  pricing: {
    model: string;
    estimate: string;
    details: string;
  };
  documentation: string;
  bestPractices: string[];
  relatedServices: string[];
}

// GCP Service Information Database
export const GCP_SERVICE_INFO: Record<string, ServiceInfo> = {
  cloud_run: {
    key: 'cloud_run',
    name: 'Cloud Run',
    description: 'Fully managed serverless platform for containerized applications. Automatically scales from zero to thousands of instances.',
    category: 'Compute',
    useCases: [
      'Web applications and APIs',
      'Microservices',
      'Event-driven processing',
      'Background jobs',
    ],
    pricing: {
      model: 'Pay per use',
      estimate: '$0.00002400/vCPU-second + $0.00000250/GiB-second',
      details: 'Only charged when processing requests. Free tier: 2M requests/month',
    },
    documentation: 'https://cloud.google.com/run/docs',
    bestPractices: [
      'Use minimum instances for latency-sensitive apps',
      'Set appropriate memory and CPU limits',
      'Implement health checks',
    ],
    relatedServices: ['cloud_load_balancing', 'cloud_sql', 'secret_manager'],
  },
  cloud_functions: {
    key: 'cloud_functions',
    name: 'Cloud Functions',
    description: 'Lightweight, event-driven serverless compute. Execute code in response to events without managing servers.',
    category: 'Compute',
    useCases: [
      'Event processing',
      'Webhooks',
      'Lightweight APIs',
      'Data transformation',
    ],
    pricing: {
      model: 'Pay per invocation',
      estimate: '$0.40/million invocations + compute time',
      details: 'Free tier: 2M invocations/month',
    },
    documentation: 'https://cloud.google.com/functions/docs',
    bestPractices: [
      'Keep functions focused and small',
      'Use environment variables for config',
      'Implement proper error handling',
    ],
    relatedServices: ['pubsub', 'cloud_storage', 'firestore'],
  },
  gke: {
    key: 'gke',
    name: 'Google Kubernetes Engine',
    description: 'Managed Kubernetes service for deploying, managing, and scaling containerized applications.',
    category: 'Compute',
    useCases: [
      'Microservices architecture',
      'Stateful applications',
      'CI/CD pipelines',
      'Multi-tenant applications',
    ],
    pricing: {
      model: 'Cluster + Node pricing',
      estimate: '$0.10/hour/cluster + node costs',
      details: 'Autopilot mode: pay only for pods. Standard: pay for nodes.',
    },
    documentation: 'https://cloud.google.com/kubernetes-engine/docs',
    bestPractices: [
      'Use Autopilot for simpler management',
      'Implement pod disruption budgets',
      'Use workload identity for security',
    ],
    relatedServices: ['artifact_registry', 'cloud_monitoring', 'cloud_logging'],
  },
  cloud_sql: {
    key: 'cloud_sql',
    name: 'Cloud SQL',
    description: 'Fully managed relational database service for MySQL, PostgreSQL, and SQL Server.',
    category: 'Database',
    useCases: [
      'Web application backends',
      'Business applications',
      'E-commerce platforms',
      'Content management',
    ],
    pricing: {
      model: 'Instance + Storage',
      estimate: 'From $7/month (db-f1-micro)',
      details: 'Pricing varies by instance type, storage, and HA configuration.',
    },
    documentation: 'https://cloud.google.com/sql/docs',
    bestPractices: [
      'Enable automatic backups',
      'Use private IP for security',
      'Configure appropriate instance size',
    ],
    relatedServices: ['cloud_run', 'gke', 'secret_manager'],
  },
  bigquery: {
    key: 'bigquery',
    name: 'BigQuery',
    description: 'Serverless, highly scalable data warehouse with built-in ML capabilities.',
    category: 'Data Analytics',
    useCases: [
      'Data warehousing',
      'Business intelligence',
      'Log analytics',
      'Machine learning',
    ],
    pricing: {
      model: 'Storage + Query',
      estimate: '$0.02/GB storage + $5/TB queried',
      details: 'First 10GB storage and 1TB queries free/month.',
    },
    documentation: 'https://cloud.google.com/bigquery/docs',
    bestPractices: [
      'Partition tables by date',
      'Use clustering for frequent filters',
      'Avoid SELECT * queries',
    ],
    relatedServices: ['dataflow', 'looker', 'cloud_storage'],
  },
  cloud_storage: {
    key: 'cloud_storage',
    name: 'Cloud Storage',
    description: 'Object storage for companies of all sizes. Store any amount of data and retrieve it as often as needed.',
    category: 'Storage',
    useCases: [
      'Static website hosting',
      'Data lakes',
      'Backup and archive',
      'Media storage',
    ],
    pricing: {
      model: 'Storage + Operations',
      estimate: '$0.020/GB/month (Standard)',
      details: 'Nearline: $0.010, Coldline: $0.004, Archive: $0.0012',
    },
    documentation: 'https://cloud.google.com/storage/docs',
    bestPractices: [
      'Use lifecycle policies',
      'Enable versioning for critical data',
      'Choose appropriate storage class',
    ],
    relatedServices: ['cloud_cdn', 'dataflow', 'cloud_functions'],
  },
  pubsub: {
    key: 'pubsub',
    name: 'Pub/Sub',
    description: 'Messaging and ingestion for event-driven systems and streaming analytics.',
    category: 'Integration',
    useCases: [
      'Event-driven architecture',
      'Stream processing',
      'Async communication',
      'Log aggregation',
    ],
    pricing: {
      model: 'Data volume',
      estimate: '$40/TiB ingested',
      details: 'First 10GB free/month. Subscriptions charged separately.',
    },
    documentation: 'https://cloud.google.com/pubsub/docs',
    bestPractices: [
      'Use dead-letter topics',
      'Implement idempotent subscribers',
      'Monitor subscription backlog',
    ],
    relatedServices: ['cloud_functions', 'dataflow', 'cloud_run'],
  },
  vertex_ai: {
    key: 'vertex_ai',
    name: 'Vertex AI',
    description: 'Unified ML platform for building, deploying, and scaling ML models.',
    category: 'AI / ML',
    useCases: [
      'Custom model training',
      'AutoML',
      'Model deployment',
      'MLOps pipelines',
    ],
    pricing: {
      model: 'Training + Prediction',
      estimate: 'Varies by compute type',
      details: 'Training: $0.49/hour (n1-standard-4). Prediction: per node-hour.',
    },
    documentation: 'https://cloud.google.com/vertex-ai/docs',
    bestPractices: [
      'Use managed datasets',
      'Implement model monitoring',
      'Version your models',
    ],
    relatedServices: ['cloud_storage', 'bigquery', 'artifact_registry'],
  },
  cloud_load_balancing: {
    key: 'cloud_load_balancing',
    name: 'Cloud Load Balancing',
    description: 'High-performance, scalable load balancing with global reach.',
    category: 'Networking',
    useCases: [
      'Global traffic distribution',
      'SSL termination',
      'Health checking',
      'Auto-scaling integration',
    ],
    pricing: {
      model: 'Rules + Data processed',
      estimate: '$0.025/hour + $0.008/GB',
      details: 'First 5 rules included. Additional rules: $0.01/hour each.',
    },
    documentation: 'https://cloud.google.com/load-balancing/docs',
    bestPractices: [
      'Use Cloud CDN for static content',
      'Configure proper health checks',
      'Enable Cloud Armor for security',
    ],
    relatedServices: ['cloud_cdn', 'cloud_armor', 'cloud_run'],
  },
  firestore: {
    key: 'firestore',
    name: 'Firestore',
    description: 'NoSQL document database for mobile, web, and server development.',
    category: 'Database',
    useCases: [
      'Mobile app backends',
      'Real-time applications',
      'User profiles',
      'Game state',
    ],
    pricing: {
      model: 'Reads/Writes + Storage',
      estimate: '$0.18/100K reads, $0.18/100K writes',
      details: 'Free tier: 50K reads, 20K writes, 1GB storage/day.',
    },
    documentation: 'https://cloud.google.com/firestore/docs',
    bestPractices: [
      'Design for query patterns',
      'Use composite indexes',
      'Implement security rules',
    ],
    relatedServices: ['cloud_functions', 'firebase_auth', 'cloud_run'],
  },
  cloud_armor: {
    key: 'cloud_armor',
    name: 'Cloud Armor',
    description: 'DDoS protection and WAF for applications and services.',
    category: 'Security',
    useCases: [
      'DDoS protection',
      'Web application firewall',
      'Bot management',
      'Rate limiting',
    ],
    pricing: {
      model: 'Policy + Requests',
      estimate: '$5/policy/month + $0.75/million requests',
      details: 'Managed rules additional. Adaptive protection available.',
    },
    documentation: 'https://cloud.google.com/armor/docs',
    bestPractices: [
      'Enable adaptive protection',
      'Use preconfigured WAF rules',
      'Monitor security events',
    ],
    relatedServices: ['cloud_load_balancing', 'cloud_cdn', 'cloud_logging'],
  },
  secret_manager: {
    key: 'secret_manager',
    name: 'Secret Manager',
    description: 'Store and manage sensitive data like API keys, passwords, and certificates.',
    category: 'Security',
    useCases: [
      'API key management',
      'Database credentials',
      'TLS certificates',
      'OAuth tokens',
    ],
    pricing: {
      model: 'Versions + Access',
      estimate: '$0.06/version/month + $0.03/10K accesses',
      details: 'First 6 versions free. Rotation policies available.',
    },
    documentation: 'https://cloud.google.com/secret-manager/docs',
    bestPractices: [
      'Enable automatic rotation',
      'Use IAM for access control',
      'Audit secret access',
    ],
    relatedServices: ['cloud_kms', 'cloud_run', 'gke'],
  },
  cloud_monitoring: {
    key: 'cloud_monitoring',
    name: 'Cloud Monitoring',
    description: 'Full-stack monitoring for applications and infrastructure.',
    category: 'Operations',
    useCases: [
      'Infrastructure monitoring',
      'Application performance',
      'Alerting',
      'Dashboards',
    ],
    pricing: {
      model: 'Data ingested',
      estimate: 'First 150MB free, then $0.2580/MB',
      details: 'GCP metrics free. Custom metrics charged.',
    },
    documentation: 'https://cloud.google.com/monitoring/docs',
    bestPractices: [
      'Create SLO-based alerts',
      'Use uptime checks',
      'Build custom dashboards',
    ],
    relatedServices: ['cloud_logging', 'cloud_trace', 'cloud_run'],
  },
  dataflow: {
    key: 'dataflow',
    name: 'Dataflow',
    description: 'Unified stream and batch data processing service.',
    category: 'Data Analytics',
    useCases: [
      'ETL pipelines',
      'Real-time analytics',
      'Data enrichment',
      'Log processing',
    ],
    pricing: {
      model: 'Worker time',
      estimate: '$0.056/vCPU/hour + $0.003557/GB/hour',
      details: 'Streaming and batch pricing differ. Shuffle charged separately.',
    },
    documentation: 'https://cloud.google.com/dataflow/docs',
    bestPractices: [
      'Use Flex templates',
      'Implement windowing strategies',
      'Monitor pipeline metrics',
    ],
    relatedServices: ['pubsub', 'bigquery', 'cloud_storage'],
  },
};

// Default info for unknown services
const DEFAULT_SERVICE_INFO: ServiceInfo = {
  key: 'unknown',
  name: 'GCP Service',
  description: 'Google Cloud Platform service.',
  category: 'General',
  useCases: ['Various cloud workloads'],
  pricing: {
    model: 'Varies',
    estimate: 'See documentation',
    details: 'Pricing depends on usage.',
  },
  documentation: 'https://cloud.google.com/docs',
  bestPractices: ['Follow GCP best practices'],
  relatedServices: [],
};

interface ServiceInfoPanelProps {
  serviceKey: string | null;
  isOpen: boolean;
  onClose: () => void;
  position?: { x: number; y: number };
}

export default function ServiceInfoPanel({ serviceKey, isOpen, onClose, position }: ServiceInfoPanelProps) {
  const info = serviceKey ? (GCP_SERVICE_INFO[serviceKey] || { ...DEFAULT_SERVICE_INFO, key: serviceKey, name: serviceKey.replace(/_/g, ' ') }) : null;

  if (!info) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed z-50 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden"
          style={{
            top: position?.y ?? 100,
            left: position?.x ?? 100,
          }}
          initial={{ opacity: 0, scale: 0.9, y: -10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: -10 }}
          drag
          dragMomentum={false}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-blue-600 to-blue-500">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-white" />
              <h3 className="font-semibold text-white text-sm">{info.name}</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded text-white/80 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Content */}
          <div className="p-4 space-y-4 max-h-[400px] overflow-y-auto">
            {/* Description */}
            <p className="text-sm text-slate-600">{info.description}</p>

            {/* Category Badge */}
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 bg-slate-100 rounded text-xs font-medium text-slate-600">
                {info.category}
              </span>
            </div>

            {/* Pricing */}
            <div className="p-3 bg-green-50 rounded-lg border border-green-100">
              <div className="flex items-center gap-2 mb-2">
                <DollarSign className="w-4 h-4 text-green-600" />
                <span className="font-medium text-green-800 text-sm">Pricing</span>
              </div>
              <div className="text-sm text-green-700 font-medium">{info.pricing.estimate}</div>
              <div className="text-xs text-green-600 mt-1">{info.pricing.details}</div>
            </div>

            {/* Use Cases */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <span className="font-medium text-slate-700 text-sm">Use Cases</span>
              </div>
              <ul className="space-y-1">
                {info.useCases.map((useCase, i) => (
                  <li key={i} className="text-xs text-slate-600 flex items-center gap-2">
                    <span className="w-1 h-1 bg-slate-400 rounded-full" />
                    {useCase}
                  </li>
                ))}
              </ul>
            </div>

            {/* Best Practices */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <BookOpen className="w-4 h-4 text-blue-500" />
                <span className="font-medium text-slate-700 text-sm">Best Practices</span>
              </div>
              <ul className="space-y-1">
                {info.bestPractices.map((practice, i) => (
                  <li key={i} className="text-xs text-slate-600 flex items-center gap-2">
                    <span className="text-green-500">✓</span>
                    {practice}
                  </li>
                ))}
              </ul>
            </div>

            {/* Documentation Link */}
            <a
              href={info.documentation}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-3 py-2 bg-slate-100 rounded-lg text-sm text-slate-700 hover:bg-slate-200 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              View Documentation
            </a>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
