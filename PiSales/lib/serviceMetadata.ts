/**
 * Service Metadata for Enhanced Architecture Visualization
 * Contains service info, cost tiers, compliance, and best practices
 */

// Service Categories with colors
export const SERVICE_CATEGORIES = {
  compute: { name: 'Compute', color: '#3B82F6', bgColor: '#DBEAFE', icon: '⚡' },
  storage: { name: 'Storage', color: '#10B981', bgColor: '#D1FAE5', icon: '💾' },
  database: { name: 'Database', color: '#8B5CF6', bgColor: '#EDE9FE', icon: '🗄️' },
  networking: { name: 'Networking', color: '#6366F1', bgColor: '#E0E7FF', icon: '🌐' },
  security: { name: 'Security', color: '#EF4444', bgColor: '#FEE2E2', icon: '🔒' },
  analytics: { name: 'Analytics', color: '#F59E0B', bgColor: '#FEF3C7', icon: '📊' },
  ai_ml: { name: 'AI & ML', color: '#EC4899', bgColor: '#FCE7F3', icon: '🤖' },
  devops: { name: 'DevOps', color: '#14B8A6', bgColor: '#CCFBF1', icon: '🔧' },
  monitoring: { name: 'Monitoring', color: '#F97316', bgColor: '#FFEDD5', icon: '📈' },
  messaging: { name: 'Messaging', color: '#06B6D4', bgColor: '#CFFAFE', icon: '📨' },
  erp: { name: 'ERP', color: '#CA8A04', bgColor: '#FEF9C3', icon: '🏢' },
  crm: { name: 'CRM', color: '#0284C7', bgColor: '#E0F2FE', icon: '🤝' },
  cloud_provider: { name: 'Cloud Provider', color: '#16A34A', bgColor: '#F0FDF4', icon: '☁️' },
} as const;

// Cost tiers
export type CostTier = 'free' | 'low' | 'medium' | 'high' | 'variable';

export const COST_TIERS = {
  free: { label: 'Free Tier', color: '#10B981', icon: '✓' },
  low: { label: '$', color: '#3B82F6', icon: '$' },
  medium: { label: '$$', color: '#F59E0B', icon: '$$' },
  high: { label: '$$$', color: '#EF4444', icon: '$$$' },
  variable: { label: 'Usage-based', color: '#8B5CF6', icon: '~' },
} as const;

// Compliance certifications
export type ComplianceBadge = 'hipaa' | 'soc2' | 'pci_dss' | 'gdpr' | 'iso27001' | 'fedramp';

export const COMPLIANCE_BADGES = {
  hipaa: { label: 'HIPAA', color: '#EF4444', description: 'Healthcare data compliant' },
  soc2: { label: 'SOC2', color: '#3B82F6', description: 'Security & availability certified' },
  pci_dss: { label: 'PCI-DSS', color: '#F59E0B', description: 'Payment card data secure' },
  gdpr: { label: 'GDPR', color: '#10B981', description: 'EU data protection compliant' },
  iso27001: { label: 'ISO 27001', color: '#8B5CF6', description: 'Information security certified' },
  fedramp: { label: 'FedRAMP', color: '#6366F1', description: 'US government approved' },
} as const;

// Architecture build phases
export type BuildPhase = 'foundation' | 'core' | 'security' | 'monitoring' | 'optimization';

export const BUILD_PHASES = {
  foundation: {
    name: 'Foundation',
    description: 'Network, IAM, and base infrastructure',
    icon: '🏗️',
    color: '#6366F1',
    order: 1,
  },
  core: {
    name: 'Core Services',
    description: 'Compute, storage, and databases',
    icon: '⚙️',
    color: '#3B82F6',
    order: 2,
  },
  security: {
    name: 'Security',
    description: 'Encryption, access control, and compliance',
    icon: '🔒',
    color: '#EF4444',
    order: 3,
  },
  monitoring: {
    name: 'Monitoring',
    description: 'Logging, metrics, and alerting',
    icon: '📊',
    color: '#F59E0B',
    order: 4,
  },
  optimization: {
    name: 'Optimization',
    description: 'CDN, caching, and performance tuning',
    icon: '🚀',
    color: '#10B981',
    order: 5,
  },
} as const;

// Architecture patterns
export type ArchitecturePattern = 
  | 'microservices' 
  | 'event_driven' 
  | 'serverless' 
  | 'data_pipeline' 
  | 'ml_platform'
  | 'web_app'
  | 'api_gateway'
  | 'hybrid_cloud';

export const ARCHITECTURE_PATTERNS = {
  microservices: {
    name: 'Microservices',
    description: 'Distributed services with independent scaling',
    icon: '🔷',
    indicators: ['gke', 'cloud_run', 'pubsub', 'cloud_sql'],
  },
  event_driven: {
    name: 'Event-Driven',
    description: 'Asynchronous message-based architecture',
    icon: '⚡',
    indicators: ['pubsub', 'eventarc', 'cloud_functions', 'workflows'],
  },
  serverless: {
    name: 'Serverless',
    description: 'Fully managed, auto-scaling compute',
    icon: '☁️',
    indicators: ['cloud_functions', 'cloud_run', 'firestore', 'bigquery'],
  },
  data_pipeline: {
    name: 'Data Pipeline',
    description: 'ETL and data processing workflow',
    icon: '🔄',
    indicators: ['dataflow', 'bigquery', 'pubsub', 'cloud_composer'],
  },
  ml_platform: {
    name: 'ML Platform',
    description: 'Machine learning training and serving',
    icon: '🤖',
    indicators: ['vertex_ai', 'bigquery', 'cloud_storage', 'gke'],
  },
  web_app: {
    name: 'Web Application',
    description: 'Traditional web application architecture',
    icon: '🌐',
    indicators: ['cloud_load_balancing', 'gke', 'cloud_sql', 'memorystore'],
  },
  api_gateway: {
    name: 'API Gateway',
    description: 'API management and gateway pattern',
    icon: '🚪',
    indicators: ['apigee', 'cloud_endpoints', 'cloud_run', 'cloud_armor'],
  },
  hybrid_cloud: {
    name: 'Hybrid Cloud',
    description: 'On-premise and cloud integration',
    icon: '🔗',
    indicators: ['cloud_vpn', 'cloud_interconnect', 'anthos', 'gke'],
  },
} as const;

// Service metadata interface
export interface ServiceMetadata {
  key: string;
  name: string;
  description: string;
  category: keyof typeof SERVICE_CATEGORIES;
  costTier: CostTier;
  compliance: ComplianceBadge[];
  buildPhase: BuildPhase;
  whyUse: string;
  bestPractices: string[];
  alternatives?: string[];
  learnMoreUrl?: string;
}

// GCP Service metadata
export const GCP_SERVICES: Record<string, ServiceMetadata> = {
  // Compute
  compute_engine: {
    key: 'compute_engine',
    name: 'Compute Engine',
    description: 'Virtual machines running in Google\'s data centers',
    category: 'compute',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Full control over VM configuration, ideal for lift-and-shift migrations',
    bestPractices: [
      'Use preemptible VMs for fault-tolerant workloads to save up to 80%',
      'Enable auto-scaling for variable workloads',
      'Use custom machine types to optimize cost/performance',
    ],
    alternatives: ['Cloud Run', 'GKE', 'App Engine'],
    learnMoreUrl: 'https://cloud.google.com/compute',
  },
  gke: {
    key: 'gke',
    name: 'Google Kubernetes Engine',
    description: 'Managed Kubernetes for containerized applications',
    category: 'compute',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Industry-standard container orchestration with auto-scaling and self-healing',
    bestPractices: [
      'Use Autopilot mode for hands-off cluster management',
      'Enable Workload Identity for secure service account access',
      'Use node auto-provisioning to optimize resource allocation',
    ],
    alternatives: ['Cloud Run', 'Compute Engine'],
    learnMoreUrl: 'https://cloud.google.com/kubernetes-engine',
  },
  cloud_run: {
    key: 'cloud_run',
    name: 'Cloud Run',
    description: 'Fully managed serverless container platform',
    category: 'compute',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Zero infrastructure management, pay only for actual usage, scales to zero',
    bestPractices: [
      'Set minimum instances to 1 for latency-sensitive apps',
      'Use Cloud Run jobs for batch processing',
      'Configure CPU allocation for request-based or always-on',
    ],
    alternatives: ['GKE', 'Cloud Functions', 'App Engine'],
    learnMoreUrl: 'https://cloud.google.com/run',
  },
  cloud_functions: {
    key: 'cloud_functions',
    name: 'Cloud Functions',
    description: 'Event-driven serverless functions',
    category: 'compute',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr'],
    buildPhase: 'core',
    whyUse: 'Perfect for event-driven workloads and glue code between services',
    bestPractices: [
      'Use 2nd gen functions for better performance and VPC support',
      'Keep functions focused on single responsibility',
      'Set appropriate timeout and memory limits',
    ],
    alternatives: ['Cloud Run', 'Workflows'],
    learnMoreUrl: 'https://cloud.google.com/functions',
  },

  // Storage
  cloud_storage: {
    key: 'cloud_storage',
    name: 'Cloud Storage',
    description: 'Object storage for any amount of data',
    category: 'storage',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'foundation',
    whyUse: 'Highly durable (99.999999999%) and available object storage',
    bestPractices: [
      'Use lifecycle policies to automatically move data to cheaper storage classes',
      'Enable versioning for critical data',
      'Use signed URLs for secure temporary access',
    ],
    alternatives: ['Filestore', 'Persistent Disk'],
    learnMoreUrl: 'https://cloud.google.com/storage',
  },

  // Database
  cloud_sql: {
    key: 'cloud_sql',
    name: 'Cloud SQL',
    description: 'Managed MySQL, PostgreSQL, and SQL Server',
    category: 'database',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Fully managed relational database with automatic backups and replication',
    bestPractices: [
      'Enable high availability for production workloads',
      'Use read replicas for read-heavy workloads',
      'Configure private IP for secure VPC access',
    ],
    alternatives: ['AlloyDB', 'Cloud Spanner', 'Firestore'],
    learnMoreUrl: 'https://cloud.google.com/sql',
  },
  bigquery: {
    key: 'bigquery',
    name: 'BigQuery',
    description: 'Serverless data warehouse for analytics',
    category: 'analytics',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'core',
    whyUse: 'Petabyte-scale analytics with SQL, no infrastructure to manage',
    bestPractices: [
      'Use partitioned tables to reduce query costs',
      'Enable clustering for frequently filtered columns',
      'Use materialized views for common aggregations',
    ],
    alternatives: ['Cloud Spanner', 'Dataproc'],
    learnMoreUrl: 'https://cloud.google.com/bigquery',
  },
  firestore: {
    key: 'firestore',
    name: 'Firestore',
    description: 'NoSQL document database for web and mobile',
    category: 'database',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Real-time sync, offline support, and automatic scaling',
    bestPractices: [
      'Design data model around query patterns',
      'Use composite indexes for complex queries',
      'Implement security rules for client-side access',
    ],
    alternatives: ['Cloud SQL', 'Bigtable'],
    learnMoreUrl: 'https://cloud.google.com/firestore',
  },
  cloud_spanner: {
    key: 'cloud_spanner',
    name: 'Cloud Spanner',
    description: 'Globally distributed relational database',
    category: 'database',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'core',
    whyUse: 'Unlimited scale with strong consistency and 99.999% availability',
    bestPractices: [
      'Use interleaved tables for parent-child relationships',
      'Design primary keys to avoid hotspots',
      'Use read-only transactions for analytics queries',
    ],
    alternatives: ['Cloud SQL', 'AlloyDB'],
    learnMoreUrl: 'https://cloud.google.com/spanner',
  },
  memorystore: {
    key: 'memorystore',
    name: 'Memorystore',
    description: 'Managed Redis and Memcached',
    category: 'database',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'gdpr', 'iso27001'],
    buildPhase: 'optimization',
    whyUse: 'Sub-millisecond latency for caching and session storage',
    bestPractices: [
      'Use Redis for complex data structures and persistence',
      'Use Memcached for simple key-value caching',
      'Configure appropriate eviction policies',
    ],
    alternatives: ['Firestore', 'Bigtable'],
    learnMoreUrl: 'https://cloud.google.com/memorystore',
  },

  // Networking
  cloud_load_balancing: {
    key: 'cloud_load_balancing',
    name: 'Cloud Load Balancing',
    description: 'Global load balancing for high availability',
    category: 'networking',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'Single anycast IP for global reach with automatic failover',
    bestPractices: [
      'Use HTTPS load balancer for web traffic',
      'Enable Cloud CDN for static content',
      'Configure health checks for backend services',
    ],
    alternatives: ['Cloud DNS', 'Traffic Director'],
    learnMoreUrl: 'https://cloud.google.com/load-balancing',
  },
  cloud_cdn: {
    key: 'cloud_cdn',
    name: 'Cloud CDN',
    description: 'Content delivery network for low latency',
    category: 'networking',
    costTier: 'variable',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    buildPhase: 'optimization',
    whyUse: 'Cache content at edge locations for faster delivery worldwide',
    bestPractices: [
      'Set appropriate cache TTLs for different content types',
      'Use cache invalidation sparingly',
      'Enable negative caching for 404 responses',
    ],
    alternatives: ['Cloud Storage', 'Firebase Hosting'],
    learnMoreUrl: 'https://cloud.google.com/cdn',
  },
  cloud_armor: {
    key: 'cloud_armor',
    name: 'Cloud Armor',
    description: 'DDoS protection and WAF',
    category: 'security',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'security',
    whyUse: 'Protect applications from DDoS attacks and web vulnerabilities',
    bestPractices: [
      'Enable adaptive protection for automatic threat detection',
      'Use preconfigured WAF rules for OWASP Top 10',
      'Configure rate limiting for API endpoints',
    ],
    alternatives: ['Cloud IAP', 'VPC Service Controls'],
    learnMoreUrl: 'https://cloud.google.com/armor',
  },
  cloud_dns: {
    key: 'cloud_dns',
    name: 'Cloud DNS',
    description: 'Scalable DNS service',
    category: 'networking',
    costTier: 'low',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: '100% SLA with global anycast DNS resolution',
    bestPractices: [
      'Use private zones for internal services',
      'Enable DNSSEC for security',
      'Use DNS policies for split-horizon DNS',
    ],
    alternatives: ['External DNS providers'],
    learnMoreUrl: 'https://cloud.google.com/dns',
  },
  cloud_nat: {
    key: 'cloud_nat',
    name: 'Cloud NAT',
    description: 'Network address translation for private instances',
    category: 'networking',
    costTier: 'low',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'Allow private instances to access internet without public IPs',
    bestPractices: [
      'Use static IP addresses for consistent egress',
      'Configure appropriate port allocation',
      'Enable logging for troubleshooting',
    ],
    alternatives: ['Cloud VPN', 'Cloud Interconnect'],
    learnMoreUrl: 'https://cloud.google.com/nat',
  },

  // Security
  cloud_iam: {
    key: 'cloud_iam',
    name: 'Cloud IAM',
    description: 'Identity and access management',
    category: 'security',
    costTier: 'free',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'foundation',
    whyUse: 'Fine-grained access control for all GCP resources',
    bestPractices: [
      'Follow principle of least privilege',
      'Use service accounts for workload identity',
      'Enable organization policies for guardrails',
    ],
    alternatives: [],
    learnMoreUrl: 'https://cloud.google.com/iam',
  },
  secret_manager: {
    key: 'secret_manager',
    name: 'Secret Manager',
    description: 'Secure storage for API keys and passwords',
    category: 'security',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'security',
    whyUse: 'Centralized secret management with automatic rotation',
    bestPractices: [
      'Enable automatic secret rotation',
      'Use IAM conditions for fine-grained access',
      'Audit secret access with Cloud Audit Logs',
    ],
    alternatives: ['Cloud KMS', 'HashiCorp Vault'],
    learnMoreUrl: 'https://cloud.google.com/secret-manager',
  },
  kms: {
    key: 'kms',
    name: 'Cloud KMS',
    description: 'Key management service for encryption',
    category: 'security',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'security',
    whyUse: 'Manage encryption keys with HSM-backed security',
    bestPractices: [
      'Use customer-managed encryption keys (CMEK) for sensitive data',
      'Enable automatic key rotation',
      'Use separate keys for different data classifications',
    ],
    alternatives: ['Secret Manager'],
    learnMoreUrl: 'https://cloud.google.com/kms',
  },

  // Monitoring
  cloud_monitoring: {
    key: 'cloud_monitoring',
    name: 'Cloud Monitoring',
    description: 'Infrastructure and application monitoring',
    category: 'monitoring',
    costTier: 'variable',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    buildPhase: 'monitoring',
    whyUse: 'Unified monitoring for GCP, AWS, and on-premise resources',
    bestPractices: [
      'Create custom dashboards for key metrics',
      'Set up alerting policies with appropriate thresholds',
      'Use uptime checks for external monitoring',
    ],
    alternatives: ['Datadog', 'Prometheus'],
    learnMoreUrl: 'https://cloud.google.com/monitoring',
  },
  cloud_logging: {
    key: 'cloud_logging',
    name: 'Cloud Logging',
    description: 'Centralized log management',
    category: 'monitoring',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'monitoring',
    whyUse: 'Real-time log analysis with powerful query language',
    bestPractices: [
      'Use log-based metrics for custom monitoring',
      'Configure log sinks for long-term retention',
      'Enable audit logs for compliance',
    ],
    alternatives: ['Elasticsearch', 'Splunk'],
    learnMoreUrl: 'https://cloud.google.com/logging',
  },
  cloud_trace: {
    key: 'cloud_trace',
    name: 'Cloud Trace',
    description: 'Distributed tracing for latency analysis',
    category: 'monitoring',
    costTier: 'variable',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    buildPhase: 'monitoring',
    whyUse: 'Identify performance bottlenecks across microservices',
    bestPractices: [
      'Instrument all services with OpenTelemetry',
      'Set appropriate sampling rates',
      'Correlate traces with logs and metrics',
    ],
    alternatives: ['Jaeger', 'Zipkin'],
    learnMoreUrl: 'https://cloud.google.com/trace',
  },

  // Messaging
  pubsub: {
    key: 'pubsub',
    name: 'Pub/Sub',
    description: 'Messaging and event streaming',
    category: 'messaging',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Decouple services with reliable async messaging at any scale',
    bestPractices: [
      'Use dead-letter topics for failed messages',
      'Enable message ordering when needed',
      'Configure appropriate acknowledgment deadlines',
    ],
    alternatives: ['Kafka', 'Cloud Tasks'],
    learnMoreUrl: 'https://cloud.google.com/pubsub',
  },
  eventarc: {
    key: 'eventarc',
    name: 'Eventarc',
    description: 'Event-driven architecture for Cloud Run',
    category: 'messaging',
    costTier: 'low',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Route events from GCP services to Cloud Run with filtering',
    bestPractices: [
      'Use event filters to reduce unnecessary invocations',
      'Configure retry policies for reliability',
      'Use Workflows for complex event processing',
    ],
    alternatives: ['Pub/Sub', 'Cloud Functions'],
    learnMoreUrl: 'https://cloud.google.com/eventarc',
  },

  // AI/ML
  vertex_ai: {
    key: 'vertex_ai',
    name: 'Vertex AI',
    description: 'Unified ML platform for training and serving',
    category: 'ai_ml',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'End-to-end ML workflow from data prep to model deployment',
    bestPractices: [
      'Use AutoML for quick prototyping',
      'Implement ML pipelines for reproducibility',
      'Monitor model performance with Vertex AI Model Monitoring',
    ],
    alternatives: ['AI Platform', 'Custom GKE deployment'],
    learnMoreUrl: 'https://cloud.google.com/vertex-ai',
  },

  // DevOps
  cloud_build: {
    key: 'cloud_build',
    name: 'Cloud Build',
    description: 'CI/CD platform for building and deploying',
    category: 'devops',
    costTier: 'low',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Serverless CI/CD with deep GCP integration',
    bestPractices: [
      'Use build triggers for automated deployments',
      'Cache dependencies to speed up builds',
      'Use private pools for VPC access',
    ],
    alternatives: ['GitHub Actions', 'Jenkins'],
    learnMoreUrl: 'https://cloud.google.com/build',
  },
  artifact_registry: {
    key: 'artifact_registry',
    name: 'Artifact Registry',
    description: 'Universal package repository',
    category: 'devops',
    costTier: 'low',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Secure storage for containers, packages, and dependencies',
    bestPractices: [
      'Enable vulnerability scanning for containers',
      'Use cleanup policies to manage storage',
      'Configure remote repositories for caching',
    ],
    alternatives: ['Container Registry', 'Docker Hub'],
    learnMoreUrl: 'https://cloud.google.com/artifact-registry',
  },

  // Data Processing
  dataflow: {
    key: 'dataflow',
    name: 'Dataflow',
    description: 'Unified stream and batch data processing',
    category: 'analytics',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Apache Beam-based processing with automatic scaling',
    bestPractices: [
      'Use Dataflow templates for common patterns',
      'Enable autoscaling for variable workloads',
      'Use Flex templates for custom containers',
    ],
    alternatives: ['Dataproc', 'Cloud Composer'],
    learnMoreUrl: 'https://cloud.google.com/dataflow',
  },
  cloud_composer: {
    key: 'cloud_composer',
    name: 'Cloud Composer',
    description: 'Managed Apache Airflow for workflow orchestration',
    category: 'analytics',
    costTier: 'high',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Orchestrate complex data pipelines with DAGs',
    bestPractices: [
      'Use Composer 2 for better performance and cost',
      'Implement idempotent tasks',
      'Use XComs sparingly for data passing',
    ],
    alternatives: ['Workflows', 'Dataflow'],
    learnMoreUrl: 'https://cloud.google.com/composer',
  },

  // API Management
  apigee: {
    key: 'apigee',
    name: 'Apigee',
    description: 'Full-lifecycle API management',
    category: 'networking',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Enterprise API management with analytics and monetization',
    bestPractices: [
      'Use API proxies for abstraction',
      'Implement rate limiting and quotas',
      'Enable API analytics for insights',
    ],
    alternatives: ['Cloud Endpoints', 'Kong'],
    learnMoreUrl: 'https://cloud.google.com/apigee',
  },

  // Hybrid & Multi-Cloud Networking
  cloud_vpn: {
    key: 'cloud_vpn',
    name: 'Cloud VPN',
    description: 'Secure VPN connection between on-premise and GCP',
    category: 'networking',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'Encrypted tunnel for hybrid connectivity with up to 3 Gbps per tunnel',
    bestPractices: [
      'Use HA VPN for 99.99% availability SLA',
      'Configure BGP for dynamic routing',
      'Use multiple tunnels for redundancy',
    ],
    alternatives: ['Cloud Interconnect', 'Cloud NAT'],
    learnMoreUrl: 'https://cloud.google.com/vpn',
  },
  cloud_interconnect: {
    key: 'cloud_interconnect',
    name: 'Cloud Interconnect',
    description: 'Dedicated high-bandwidth connection to GCP',
    category: 'networking',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'foundation',
    whyUse: 'Low-latency, high-bandwidth private connection up to 200 Gbps',
    bestPractices: [
      'Use Dedicated Interconnect for 10+ Gbps needs',
      'Use Partner Interconnect for smaller bandwidth',
      'Configure redundant connections for high availability',
    ],
    alternatives: ['Cloud VPN', 'Carrier Peering'],
    learnMoreUrl: 'https://cloud.google.com/interconnect',
  },
  bare_metal: {
    key: 'bare_metal',
    name: 'Bare Metal Solution',
    description: 'Dedicated bare metal servers for specialized workloads',
    category: 'compute',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Run Oracle, SAP HANA, and other workloads requiring bare metal',
    bestPractices: [
      'Use for Oracle Database and SAP HANA workloads',
      'Connect via Cloud Interconnect for low latency',
      'Leverage existing licenses with BYOL',
    ],
    alternatives: ['Compute Engine', 'GKE'],
    learnMoreUrl: 'https://cloud.google.com/bare-metal',
  },
  cloud_kms: {
    key: 'cloud_kms',
    name: 'Cloud KMS',
    description: 'Cloud key management service for encryption',
    category: 'security',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'security',
    whyUse: 'Manage encryption keys with HSM-backed security',
    bestPractices: [
      'Use customer-managed encryption keys (CMEK) for sensitive data',
      'Enable automatic key rotation',
      'Use separate keys for different data classifications',
    ],
    alternatives: ['Secret Manager'],
    learnMoreUrl: 'https://cloud.google.com/kms',
  },

  // Analytics & BI
  looker: {
    key: 'looker',
    name: 'Looker',
    description: 'Enterprise business intelligence and analytics platform',
    category: 'analytics',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'gdpr', 'iso27001'],
    buildPhase: 'optimization',
    whyUse: 'Unified BI platform with semantic modeling and embedded analytics',
    bestPractices: [
      'Use LookML for consistent data modeling',
      'Implement row-level security for multi-tenant access',
      'Leverage Looker Blocks for pre-built analytics',
    ],
    alternatives: ['BigQuery BI Engine', 'Data Studio'],
    learnMoreUrl: 'https://cloud.google.com/looker',
  },

  // Migration Services
  database_migration: {
    key: 'database_migration',
    name: 'Database Migration Service',
    description: 'Serverless database migration to Cloud SQL and AlloyDB',
    category: 'database',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Minimal downtime migrations from MySQL, PostgreSQL, SQL Server, and Oracle',
    bestPractices: [
      'Use continuous replication for minimal downtime',
      'Test migrations in non-production first',
      'Validate data integrity post-migration',
    ],
    alternatives: ['Dataflow', 'Datastream'],
    learnMoreUrl: 'https://cloud.google.com/database-migration',
  },
  storage_transfer: {
    key: 'storage_transfer',
    name: 'Storage Transfer Service',
    description: 'Data transfer service for cloud and on-premise storage',
    category: 'storage',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Transfer data from AWS S3, Azure, HTTP sources, or on-premise to Cloud Storage',
    bestPractices: [
      'Schedule transfers during off-peak hours',
      'Use bandwidth limits to avoid network saturation',
      'Enable integrity checking for critical data',
    ],
    alternatives: ['gsutil', 'Transfer Appliance'],
    learnMoreUrl: 'https://cloud.google.com/storage-transfer-service',
  },
  alloydb: {
    key: 'alloydb',
    name: 'AlloyDB',
    description: 'Fully managed PostgreSQL-compatible database for demanding workloads',
    category: 'database',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: '4x faster than standard PostgreSQL, 100% PostgreSQL compatible',
    bestPractices: [
      'Use for high-performance transactional workloads',
      'Leverage columnar engine for analytics queries',
      'Enable automated backups and point-in-time recovery',
    ],
    alternatives: ['Cloud SQL for PostgreSQL', 'Cloud Spanner'],
    learnMoreUrl: 'https://cloud.google.com/alloydb',
  },

};

// ==========================================
// EXTERNAL SERVICES (Cloud-Agnostic)
// ==========================================
// These are NOT cloud-specific services. They can be used as:
// - Source systems (migrations)
// - Destination systems (ETL targets)
// - Middleware/Integration layers
// - Works with GCP, AWS, Azure, or on-premise

export interface ExternalServiceMetadata {
  key: string;
  name: string;
  description: string;
  category: 'erp' | 'crm' | 'database' | 'messaging' | 'analytics' | 'cloud_provider' | 'devops';
  vendor: string;
  compliance: ComplianceBadge[];
  useCases: string[];
  bestPractices: string[];
  learnMoreUrl?: string;
}

export const EXTERNAL_SERVICES: Record<string, ExternalServiceMetadata> = {
  // ERP Systems
  sap: {
    key: 'sap',
    name: 'SAP',
    description: 'Enterprise resource planning and business applications',
    category: 'erp',
    vendor: 'SAP SE',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'ERP system integration',
      'Data migration source/target',
      'Real-time data replication',
      'Analytics and reporting',
    ],
    bestPractices: [
      'Use certified connectors for data extraction',
      'Implement CDC for real-time sync',
      'Plan for data transformation requirements',
    ],
    learnMoreUrl: 'https://www.sap.com',
  },
  sap_hana: {
    key: 'sap_hana',
    name: 'SAP HANA',
    description: 'In-memory database platform for SAP applications',
    category: 'database',
    vendor: 'SAP SE',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'High-performance analytics',
      'Real-time data processing',
      'SAP application backend',
      'Data warehousing',
    ],
    bestPractices: [
      'Size memory appropriately for workload',
      'Implement proper backup strategies',
      'Use smart data integration for ETL',
    ],
    learnMoreUrl: 'https://www.sap.com/products/hana.html',
  },
  oracle: {
    key: 'oracle',
    name: 'Oracle Database',
    description: 'Enterprise relational database management system',
    category: 'database',
    vendor: 'Oracle Corporation',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'Enterprise data management',
      'OLTP workloads',
      'Data migration source',
      'Legacy system integration',
    ],
    bestPractices: [
      'Use Oracle GoldenGate for replication',
      'Plan licensing for cloud migrations',
      'Consider modernization to cloud-native DBs',
    ],
    learnMoreUrl: 'https://www.oracle.com/database/',
  },
  oracle_ebs: {
    key: 'oracle_ebs',
    name: 'Oracle E-Business Suite',
    description: 'Comprehensive suite of enterprise business applications',
    category: 'erp',
    vendor: 'Oracle Corporation',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'Financial management',
      'Supply chain management',
      'HR management',
      'CRM integration',
    ],
    bestPractices: [
      'Use certified integration methods',
      'Plan for customization migration',
      'Implement proper testing strategy',
    ],
    learnMoreUrl: 'https://www.oracle.com/applications/ebusiness/',
  },

  // CRM Systems
  salesforce: {
    key: 'salesforce',
    name: 'Salesforce',
    description: 'Cloud-based CRM and business platform',
    category: 'crm',
    vendor: 'Salesforce Inc.',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'CRM data integration',
      'Sales analytics',
      'Marketing automation',
      'Customer 360 views',
    ],
    bestPractices: [
      'Use Salesforce APIs for integration',
      'Implement CDC for real-time sync',
      'Consider data volume limits',
    ],
    learnMoreUrl: 'https://www.salesforce.com',
  },
  hubspot: {
    key: 'hubspot',
    name: 'HubSpot',
    description: 'Inbound marketing, sales, and CRM platform',
    category: 'crm',
    vendor: 'HubSpot Inc.',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    useCases: [
      'Marketing automation',
      'Lead management',
      'Sales pipeline',
      'Customer analytics',
    ],
    bestPractices: [
      'Use HubSpot APIs for data sync',
      'Implement webhook integrations',
      'Plan for API rate limits',
    ],
    learnMoreUrl: 'https://www.hubspot.com',
  },

  // Databases
  postgresql: {
    key: 'postgresql',
    name: 'PostgreSQL',
    description: 'Open-source relational database',
    category: 'database',
    vendor: 'PostgreSQL Global Development Group',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'Application database',
      'Data warehousing',
      'Geospatial data',
      'JSON document storage',
    ],
    bestPractices: [
      'Use connection pooling for scalability',
      'Implement proper indexing strategy',
      'Configure replication for HA',
    ],
    learnMoreUrl: 'https://www.postgresql.org',
  },
  mysql: {
    key: 'mysql',
    name: 'MySQL',
    description: 'Popular open-source relational database',
    category: 'database',
    vendor: 'Oracle Corporation',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'Web applications',
      'E-commerce platforms',
      'Content management',
      'Data migration source',
    ],
    bestPractices: [
      'Use InnoDB storage engine',
      'Implement read replicas for scaling',
      'Configure proper character sets',
    ],
    learnMoreUrl: 'https://www.mysql.com',
  },
  mongodb: {
    key: 'mongodb',
    name: 'MongoDB',
    description: 'NoSQL document database',
    category: 'database',
    vendor: 'MongoDB Inc.',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'Document storage',
      'Real-time analytics',
      'Content management',
      'IoT data storage',
    ],
    bestPractices: [
      'Design schema for query patterns',
      'Use appropriate indexes',
      'Implement sharding for scale',
    ],
    learnMoreUrl: 'https://www.mongodb.com',
  },
  redis: {
    key: 'redis',
    name: 'Redis',
    description: 'In-memory data store and cache',
    category: 'database',
    vendor: 'Redis Ltd.',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    useCases: [
      'Caching layer',
      'Session storage',
      'Real-time analytics',
      'Message broker',
    ],
    bestPractices: [
      'Configure appropriate eviction policies',
      'Use Redis Cluster for HA',
      'Monitor memory usage',
    ],
    learnMoreUrl: 'https://redis.io',
  },

  // Analytics & Data Warehouses
  snowflake: {
    key: 'snowflake',
    name: 'Snowflake',
    description: 'Cloud data warehouse platform',
    category: 'analytics',
    vendor: 'Snowflake Inc.',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'Data warehousing',
      'Data lake analytics',
      'Data sharing',
      'ML feature store',
    ],
    bestPractices: [
      'Use virtual warehouses appropriately',
      'Implement data sharing for collaboration',
      'Optimize with clustering keys',
    ],
    learnMoreUrl: 'https://www.snowflake.com',
  },
  databricks: {
    key: 'databricks',
    name: 'Databricks',
    description: 'Unified analytics platform for data engineering and ML',
    category: 'analytics',
    vendor: 'Databricks Inc.',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    useCases: [
      'Data engineering',
      'Machine learning',
      'Data lakehouse',
      'Real-time analytics',
    ],
    bestPractices: [
      'Use Delta Lake for reliable data lakes',
      'Implement MLflow for ML lifecycle',
      'Optimize cluster configurations',
    ],
    learnMoreUrl: 'https://www.databricks.com',
  },

  // Messaging & Streaming
  kafka: {
    key: 'kafka',
    name: 'Apache Kafka',
    description: 'Distributed event streaming platform',
    category: 'messaging',
    vendor: 'Apache Software Foundation',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    useCases: [
      'Event streaming',
      'Log aggregation',
      'Stream processing',
      'Data integration',
    ],
    bestPractices: [
      'Design proper partitioning strategy',
      'Configure appropriate retention',
      'Use Schema Registry for data governance',
    ],
    learnMoreUrl: 'https://kafka.apache.org',
  },
  rabbitmq: {
    key: 'rabbitmq',
    name: 'RabbitMQ',
    description: 'Open-source message broker',
    category: 'messaging',
    vendor: 'VMware',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    useCases: [
      'Message queuing',
      'Task distribution',
      'Pub/sub messaging',
      'Request/reply patterns',
    ],
    bestPractices: [
      'Use appropriate exchange types',
      'Implement dead letter queues',
      'Configure HA with clustering',
    ],
    learnMoreUrl: 'https://www.rabbitmq.com',
  },

  // Cloud Providers
  aws: {
    key: 'aws',
    name: 'Amazon Web Services',
    description: 'Cloud computing platform by Amazon',
    category: 'cloud_provider',
    vendor: 'Amazon',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    useCases: [
      'Cloud infrastructure',
      'Multi-cloud architectures',
      'Hybrid cloud',
      'Data migration source/target',
    ],
    bestPractices: [
      'Use VPC peering or Direct Connect',
      'Implement proper IAM policies',
      'Consider multi-cloud management tools',
    ],
    learnMoreUrl: 'https://aws.amazon.com',
  },
  azure: {
    key: 'azure',
    name: 'Microsoft Azure',
    description: 'Cloud computing platform by Microsoft',
    category: 'cloud_provider',
    vendor: 'Microsoft',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    useCases: [
      'Cloud infrastructure',
      'Multi-cloud architectures',
      'Hybrid cloud',
      'Enterprise integration',
    ],
    bestPractices: [
      'Use ExpressRoute for connectivity',
      'Implement Azure AD integration',
      'Consider Azure Arc for hybrid',
    ],
    learnMoreUrl: 'https://azure.microsoft.com',
  },
  gcp: {
    key: 'gcp',
    name: 'Google Cloud Platform',
    description: 'Cloud computing platform by Google',
    category: 'cloud_provider',
    vendor: 'Google',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    useCases: [
      'Cloud infrastructure',
      'Multi-cloud architectures',
      'Data analytics',
      'Machine learning',
    ],
    bestPractices: [
      'Use Cloud Interconnect for connectivity',
      'Implement Workload Identity',
      'Leverage BigQuery for analytics',
    ],
    learnMoreUrl: 'https://cloud.google.com',
  },

  // DevOps Tools
  jenkins: {
    key: 'jenkins',
    name: 'Jenkins',
    description: 'Open-source automation server for CI/CD',
    category: 'devops',
    vendor: 'Jenkins Community',
    compliance: ['soc2'],
    useCases: [
      'CI/CD pipelines',
      'Build automation',
      'Deployment automation',
      'Testing automation',
    ],
    bestPractices: [
      'Use Pipeline as Code',
      'Implement proper security',
      'Use agents for scalability',
    ],
    learnMoreUrl: 'https://www.jenkins.io',
  },
  terraform: {
    key: 'terraform',
    name: 'Terraform',
    description: 'Infrastructure as Code tool',
    category: 'devops',
    vendor: 'HashiCorp',
    compliance: ['soc2'],
    useCases: [
      'Infrastructure provisioning',
      'Multi-cloud management',
      'GitOps workflows',
      'Environment management',
    ],
    bestPractices: [
      'Use remote state storage',
      'Implement module reuse',
      'Use workspaces for environments',
    ],
    learnMoreUrl: 'https://www.terraform.io',
  },
  kubernetes: {
    key: 'kubernetes',
    name: 'Kubernetes',
    description: 'Container orchestration platform',
    category: 'devops',
    vendor: 'CNCF',
    compliance: ['soc2', 'gdpr', 'iso27001'],
    useCases: [
      'Container orchestration',
      'Microservices deployment',
      'Auto-scaling workloads',
      'Multi-cloud portability',
    ],
    bestPractices: [
      'Use namespaces for isolation',
      'Implement RBAC properly',
      'Use Helm for package management',
    ],
    learnMoreUrl: 'https://kubernetes.io',
  },
  docker: {
    key: 'docker',
    name: 'Docker',
    description: 'Container platform for application packaging',
    category: 'devops',
    vendor: 'Docker Inc.',
    compliance: ['soc2'],
    useCases: [
      'Application containerization',
      'Development environments',
      'CI/CD pipelines',
      'Microservices',
    ],
    bestPractices: [
      'Use multi-stage builds',
      'Minimize image size',
      'Scan for vulnerabilities',
    ],
    learnMoreUrl: 'https://www.docker.com',
  },
};

// AWS Service metadata
export const AWS_SERVICES: Record<string, ServiceMetadata> = {
  // CDN & Edge
  cloudfront: {
    key: 'cloudfront',
    name: 'CloudFront',
    description: 'Global content delivery network (CDN)',
    category: 'networking',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'optimization',
    whyUse: 'Fast global content delivery with edge caching and DDoS protection',
    bestPractices: ['Use Origin Shield for cache efficiency', 'Enable compression', 'Configure proper TTLs'],
    learnMoreUrl: 'https://aws.amazon.com/cloudfront',
  },
  // Load Balancing
  elb: {
    key: 'elb',
    name: 'Elastic Load Balancing',
    description: 'Distribute traffic across targets',
    category: 'networking',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'High availability and automatic scaling for applications',
    bestPractices: ['Use ALB for HTTP/HTTPS', 'Enable access logs', 'Configure health checks'],
    learnMoreUrl: 'https://aws.amazon.com/elasticloadbalancing',
  },
  alb: {
    key: 'alb',
    name: 'Application Load Balancer',
    description: 'Layer 7 load balancer for HTTP/HTTPS traffic',
    category: 'networking',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'Advanced routing, WebSocket support, and container integration',
    bestPractices: ['Use path-based routing', 'Enable WAF integration', 'Configure sticky sessions'],
    learnMoreUrl: 'https://aws.amazon.com/elasticloadbalancing/application-load-balancer',
  },
  nlb: {
    key: 'nlb',
    name: 'Network Load Balancer',
    description: 'Layer 4 load balancer for TCP/UDP traffic',
    category: 'networking',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'Ultra-low latency and millions of requests per second',
    bestPractices: ['Use for TCP/UDP workloads', 'Enable cross-zone load balancing'],
    learnMoreUrl: 'https://aws.amazon.com/elasticloadbalancing/network-load-balancer',
  },
  // Compute
  ec2: {
    key: 'ec2',
    name: 'EC2',
    description: 'Virtual servers in the cloud',
    category: 'compute',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'core',
    whyUse: 'Full control over compute resources with wide instance selection',
    bestPractices: ['Use Auto Scaling', 'Choose right instance type', 'Use Spot for cost savings'],
    learnMoreUrl: 'https://aws.amazon.com/ec2',
  },
  lambda: {
    key: 'lambda',
    name: 'Lambda',
    description: 'Serverless compute service',
    category: 'compute',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Run code without provisioning servers, pay per execution',
    bestPractices: ['Keep functions small', 'Use layers for dependencies', 'Configure proper memory'],
    learnMoreUrl: 'https://aws.amazon.com/lambda',
  },
  ecs: {
    key: 'ecs',
    name: 'ECS',
    description: 'Container orchestration service',
    category: 'compute',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Run containers at scale with deep AWS integration',
    bestPractices: ['Use Fargate for serverless containers', 'Enable container insights'],
    learnMoreUrl: 'https://aws.amazon.com/ecs',
  },
  fargate: {
    key: 'fargate',
    name: 'Fargate',
    description: 'Serverless compute for containers',
    category: 'compute',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Run containers without managing servers',
    bestPractices: ['Right-size CPU and memory', 'Use Spot for cost savings'],
    learnMoreUrl: 'https://aws.amazon.com/fargate',
  },
  eks: {
    key: 'eks',
    name: 'EKS',
    description: 'Managed Kubernetes service',
    category: 'compute',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Run Kubernetes with AWS integration and managed control plane',
    bestPractices: ['Use managed node groups', 'Enable cluster autoscaler', 'Use IRSA for IAM'],
    learnMoreUrl: 'https://aws.amazon.com/eks',
  },
  // Database
  rds: {
    key: 'rds',
    name: 'RDS',
    description: 'Managed relational database service',
    category: 'database',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Managed databases with automated backups and patching',
    bestPractices: ['Enable Multi-AZ', 'Use read replicas', 'Configure proper instance size'],
    learnMoreUrl: 'https://aws.amazon.com/rds',
  },
  aurora: {
    key: 'aurora',
    name: 'Aurora',
    description: 'High-performance managed database',
    category: 'database',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: '5x faster than MySQL, 3x faster than PostgreSQL with HA built-in',
    bestPractices: ['Use Aurora Serverless for variable workloads', 'Enable global database'],
    learnMoreUrl: 'https://aws.amazon.com/rds/aurora',
  },
  dynamodb: {
    key: 'dynamodb',
    name: 'DynamoDB',
    description: 'Serverless NoSQL database',
    category: 'database',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Single-digit millisecond latency at any scale',
    bestPractices: ['Design for access patterns', 'Use on-demand for variable traffic'],
    learnMoreUrl: 'https://aws.amazon.com/dynamodb',
  },
  // Storage
  s3: {
    key: 's3',
    name: 'S3',
    description: 'Object storage service',
    category: 'storage',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'foundation',
    whyUse: '99.999999999% durability for any amount of data',
    bestPractices: ['Use lifecycle policies', 'Enable versioning', 'Use Intelligent-Tiering'],
    learnMoreUrl: 'https://aws.amazon.com/s3',
  },
  // Caching
  elasticache: {
    key: 'elasticache',
    name: 'ElastiCache',
    description: 'Managed Redis and Memcached',
    category: 'database',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'optimization',
    whyUse: 'Sub-millisecond latency for caching and session storage',
    bestPractices: ['Use Redis for persistence', 'Enable cluster mode for scaling'],
    learnMoreUrl: 'https://aws.amazon.com/elasticache',
  },
  // Messaging
  sqs: {
    key: 'sqs',
    name: 'SQS',
    description: 'Managed message queuing service',
    category: 'messaging',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Decouple and scale microservices with reliable messaging',
    bestPractices: ['Use FIFO for ordering', 'Configure dead-letter queues'],
    learnMoreUrl: 'https://aws.amazon.com/sqs',
  },
  sns: {
    key: 'sns',
    name: 'SNS',
    description: 'Pub/sub messaging service',
    category: 'messaging',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Fan-out messages to multiple subscribers',
    bestPractices: ['Use message filtering', 'Enable encryption'],
    learnMoreUrl: 'https://aws.amazon.com/sns',
  },
  // Security
  waf: {
    key: 'waf',
    name: 'WAF',
    description: 'Web Application Firewall',
    category: 'security',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'security',
    whyUse: 'Protect web applications from common exploits',
    bestPractices: ['Use managed rule groups', 'Enable logging', 'Configure rate limiting'],
    learnMoreUrl: 'https://aws.amazon.com/waf',
  },
  secrets_manager: {
    key: 'secrets_manager',
    name: 'Secrets Manager',
    description: 'Manage secrets and credentials',
    category: 'security',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'security',
    whyUse: 'Rotate, manage, and retrieve secrets securely',
    bestPractices: ['Enable automatic rotation', 'Use IAM policies'],
    learnMoreUrl: 'https://aws.amazon.com/secrets-manager',
  },
  kms: {
    key: 'kms',
    name: 'KMS',
    description: 'Key Management Service',
    category: 'security',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'security',
    whyUse: 'Create and control encryption keys',
    bestPractices: ['Use CMKs for sensitive data', 'Enable key rotation'],
    learnMoreUrl: 'https://aws.amazon.com/kms',
  },
  cognito: {
    key: 'cognito',
    name: 'Cognito',
    description: 'User authentication and authorization',
    category: 'security',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'security',
    whyUse: 'Add user sign-up, sign-in, and access control',
    bestPractices: ['Use MFA', 'Configure password policies'],
    learnMoreUrl: 'https://aws.amazon.com/cognito',
  },
  // Monitoring
  cloudwatch: {
    key: 'cloudwatch',
    name: 'CloudWatch',
    description: 'Monitoring and observability service',
    category: 'monitoring',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'monitoring',
    whyUse: 'Monitor resources and applications with metrics and logs',
    bestPractices: ['Create custom dashboards', 'Set up alarms', 'Use Container Insights'],
    learnMoreUrl: 'https://aws.amazon.com/cloudwatch',
  },
  cloudtrail: {
    key: 'cloudtrail',
    name: 'CloudTrail',
    description: 'Track user activity and API usage',
    category: 'monitoring',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'monitoring',
    whyUse: 'Audit and compliance with API activity logging',
    bestPractices: ['Enable in all regions', 'Store logs in S3 with encryption'],
    learnMoreUrl: 'https://aws.amazon.com/cloudtrail',
  },
  // AI/ML
  sagemaker: {
    key: 'sagemaker',
    name: 'SageMaker',
    description: 'Build, train, and deploy ML models',
    category: 'ai_ml',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'End-to-end machine learning platform',
    bestPractices: ['Use Autopilot for AutoML', 'Enable model monitoring'],
    learnMoreUrl: 'https://aws.amazon.com/sagemaker',
  },
  // Analytics
  redshift: {
    key: 'redshift',
    name: 'Redshift',
    description: 'Data warehouse service',
    category: 'analytics',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Petabyte-scale data warehousing with fast analytics',
    bestPractices: ['Use Redshift Spectrum', 'Enable concurrency scaling'],
    learnMoreUrl: 'https://aws.amazon.com/redshift',
  },
  athena: {
    key: 'athena',
    name: 'Athena',
    description: 'Serverless SQL query service',
    category: 'analytics',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Query S3 data directly with standard SQL',
    bestPractices: ['Use partitions', 'Compress data', 'Use columnar formats'],
    learnMoreUrl: 'https://aws.amazon.com/athena',
  },
  route53: {
    key: 'route53',
    name: 'Route 53',
    description: 'Scalable DNS and domain registration',
    category: 'networking',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'Highly available DNS with health checking and routing',
    bestPractices: ['Use alias records', 'Configure health checks', 'Enable DNSSEC'],
    learnMoreUrl: 'https://aws.amazon.com/route53',
  },
  // Storage - Additional
  ebs: {
    key: 'ebs',
    name: 'Elastic Block Store',
    description: 'Block storage for EC2 instances',
    category: 'storage',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'core',
    whyUse: 'High-performance block storage with encryption and snapshots',
    bestPractices: ['Use gp3 for balanced performance', 'Enable encryption', 'Automate snapshots'],
    learnMoreUrl: 'https://aws.amazon.com/ebs',
  },
  efs: {
    key: 'efs',
    name: 'Elastic File System',
    description: 'Managed NFS file storage',
    category: 'storage',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Scalable, elastic file storage for Linux workloads',
    bestPractices: ['Use lifecycle management', 'Enable encryption', 'Use throughput modes wisely'],
    learnMoreUrl: 'https://aws.amazon.com/efs',
  },
  // Backup & DR
  backup: {
    key: 'backup',
    name: 'AWS Backup',
    description: 'Centralized backup service',
    category: 'storage',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'security',
    whyUse: 'Automated backup across AWS services with compliance',
    bestPractices: ['Use backup plans', 'Configure retention policies', 'Enable cross-region backup'],
    learnMoreUrl: 'https://aws.amazon.com/backup',
  },
  // Security - Additional
  iam: {
    key: 'iam',
    name: 'IAM',
    description: 'Identity and Access Management',
    category: 'security',
    costTier: 'free',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'foundation',
    whyUse: 'Fine-grained access control for AWS resources',
    bestPractices: ['Use least privilege', 'Enable MFA', 'Use roles instead of users'],
    learnMoreUrl: 'https://aws.amazon.com/iam',
  },
  shield: {
    key: 'shield',
    name: 'AWS Shield',
    description: 'DDoS protection service',
    category: 'security',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'security',
    whyUse: 'Managed DDoS protection for applications',
    bestPractices: ['Use Shield Advanced for 24/7 support', 'Configure health-based detection'],
    learnMoreUrl: 'https://aws.amazon.com/shield',
  },
  // Integration & Orchestration
  step_functions: {
    key: 'step_functions',
    name: 'Step Functions',
    description: 'Serverless workflow orchestration',
    category: 'compute',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Visual workflows for coordinating distributed applications',
    bestPractices: ['Use Express for high-volume', 'Enable X-Ray tracing', 'Handle errors gracefully'],
    learnMoreUrl: 'https://aws.amazon.com/step-functions',
  },
  api_gateway: {
    key: 'api_gateway',
    name: 'API Gateway',
    description: 'Managed API service',
    category: 'networking',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Create, publish, and manage APIs at any scale',
    bestPractices: ['Use caching', 'Enable throttling', 'Configure usage plans'],
    learnMoreUrl: 'https://aws.amazon.com/api-gateway',
  },
  app_runner: {
    key: 'app_runner',
    name: 'App Runner',
    description: 'Containerized web apps and APIs',
    category: 'compute',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Fully managed container service without infrastructure management',
    bestPractices: ['Use auto-scaling', 'Configure health checks', 'Enable VPC connector'],
    learnMoreUrl: 'https://aws.amazon.com/apprunner',
  },
  // Analytics - Additional
  glue: {
    key: 'glue',
    name: 'AWS Glue',
    description: 'Serverless data integration service',
    category: 'analytics',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'ETL and data catalog for analytics',
    bestPractices: ['Use crawlers for schema discovery', 'Enable job bookmarks', 'Use Glue Studio'],
    learnMoreUrl: 'https://aws.amazon.com/glue',
  },
  kinesis: {
    key: 'kinesis',
    name: 'Kinesis',
    description: 'Real-time data streaming',
    category: 'analytics',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Collect, process, and analyze real-time streaming data',
    bestPractices: ['Use enhanced fan-out', 'Configure shard count carefully', 'Enable encryption'],
    learnMoreUrl: 'https://aws.amazon.com/kinesis',
  },
  eventbridge: {
    key: 'eventbridge',
    name: 'EventBridge',
    description: 'Serverless event bus',
    category: 'messaging',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Event-driven architecture with rules and targets',
    bestPractices: ['Use schema registry', 'Configure dead-letter queues', 'Use archive and replay'],
    learnMoreUrl: 'https://aws.amazon.com/eventbridge',
  },
  // DevOps
  amplify: {
    key: 'amplify',
    name: 'AWS Amplify',
    description: 'Full-stack web and mobile app platform',
    category: 'devops',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Build and deploy full-stack apps with CI/CD',
    bestPractices: ['Use Amplify Hosting', 'Configure environment branches', 'Enable preview builds'],
    learnMoreUrl: 'https://aws.amazon.com/amplify',
  },
  // VPC & Networking
  vpc: {
    key: 'vpc',
    name: 'VPC',
    description: 'Virtual Private Cloud',
    category: 'networking',
    costTier: 'free',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'foundation',
    whyUse: 'Isolated network environment for AWS resources',
    bestPractices: ['Use multiple AZs', 'Configure NACLs and security groups', 'Use VPC endpoints'],
    learnMoreUrl: 'https://aws.amazon.com/vpc',
  },
};

// Azure Service metadata
export const AZURE_SERVICES: Record<string, ServiceMetadata> = {
  // CDN & Edge
  azure_cdn: {
    key: 'azure_cdn',
    name: 'Azure CDN',
    description: 'Global content delivery network',
    category: 'networking',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'optimization',
    whyUse: 'Fast content delivery with global edge network',
    bestPractices: ['Use Verizon Premium for advanced features', 'Configure caching rules'],
    learnMoreUrl: 'https://azure.microsoft.com/services/cdn',
  },
  azure_front_door: {
    key: 'azure_front_door',
    name: 'Azure Front Door',
    description: 'Global load balancer and CDN',
    category: 'networking',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'Global HTTP load balancing with WAF and SSL termination',
    bestPractices: ['Enable WAF', 'Use health probes', 'Configure routing rules'],
    learnMoreUrl: 'https://azure.microsoft.com/services/frontdoor',
  },
  // Load Balancing
  azure_lb: {
    key: 'azure_lb',
    name: 'Azure Load Balancer',
    description: 'Layer 4 load balancer',
    category: 'networking',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'High-performance, low-latency Layer 4 load balancing',
    bestPractices: ['Use Standard SKU', 'Configure health probes', 'Use availability zones'],
    learnMoreUrl: 'https://azure.microsoft.com/services/load-balancer',
  },
  azure_app_gateway: {
    key: 'azure_app_gateway',
    name: 'Application Gateway',
    description: 'Layer 7 load balancer with WAF',
    category: 'networking',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'Web traffic load balancer with SSL termination and WAF',
    bestPractices: ['Enable WAF v2', 'Use autoscaling', 'Configure URL-based routing'],
    learnMoreUrl: 'https://azure.microsoft.com/services/application-gateway',
  },
  // Compute
  azure_vm: {
    key: 'azure_vm',
    name: 'Virtual Machines',
    description: 'IaaS virtual machines',
    category: 'compute',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'core',
    whyUse: 'Full control over VMs with wide variety of sizes',
    bestPractices: ['Use availability sets or zones', 'Enable Azure Backup', 'Use managed disks'],
    learnMoreUrl: 'https://azure.microsoft.com/services/virtual-machines',
  },
  azure_functions: {
    key: 'azure_functions',
    name: 'Azure Functions',
    description: 'Serverless compute service',
    category: 'compute',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Event-driven serverless compute with multiple triggers',
    bestPractices: ['Use Durable Functions for workflows', 'Configure scaling limits'],
    learnMoreUrl: 'https://azure.microsoft.com/services/functions',
  },
  azure_app_service: {
    key: 'azure_app_service',
    name: 'App Service',
    description: 'Managed web app hosting',
    category: 'compute',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Fully managed platform for web apps with auto-scaling',
    bestPractices: ['Use deployment slots', 'Enable auto-scaling', 'Configure health checks'],
    learnMoreUrl: 'https://azure.microsoft.com/services/app-service',
  },
  azure_container_apps: {
    key: 'azure_container_apps',
    name: 'Container Apps',
    description: 'Serverless containers',
    category: 'compute',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Run containers without managing infrastructure',
    bestPractices: ['Use Dapr for microservices', 'Configure KEDA scaling'],
    learnMoreUrl: 'https://azure.microsoft.com/services/container-apps',
  },
  aks: {
    key: 'aks',
    name: 'AKS',
    description: 'Managed Kubernetes service',
    category: 'compute',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Enterprise-grade Kubernetes with Azure integration',
    bestPractices: ['Use managed identity', 'Enable cluster autoscaler', 'Use Azure CNI'],
    learnMoreUrl: 'https://azure.microsoft.com/services/kubernetes-service',
  },
  // Database
  azure_sql: {
    key: 'azure_sql',
    name: 'Azure SQL Database',
    description: 'Managed SQL Server database',
    category: 'database',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Intelligent, scalable cloud database with AI-powered features',
    bestPractices: ['Use elastic pools', 'Enable auto-tuning', 'Configure geo-replication'],
    learnMoreUrl: 'https://azure.microsoft.com/services/sql-database',
  },
  cosmos_db: {
    key: 'cosmos_db',
    name: 'Cosmos DB',
    description: 'Globally distributed NoSQL database',
    category: 'database',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Multi-model database with global distribution and single-digit latency',
    bestPractices: ['Choose right consistency level', 'Use partition keys wisely'],
    learnMoreUrl: 'https://azure.microsoft.com/services/cosmos-db',
  },
  azure_mysql: {
    key: 'azure_mysql',
    name: 'Azure Database for MySQL',
    description: 'Managed MySQL database',
    category: 'database',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Fully managed MySQL with high availability',
    bestPractices: ['Use Flexible Server', 'Enable read replicas'],
    learnMoreUrl: 'https://azure.microsoft.com/services/mysql',
  },
  azure_postgresql: {
    key: 'azure_postgresql',
    name: 'Azure Database for PostgreSQL',
    description: 'Managed PostgreSQL database',
    category: 'database',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Fully managed PostgreSQL with intelligent performance',
    bestPractices: ['Use Flexible Server', 'Enable pgBouncer'],
    learnMoreUrl: 'https://azure.microsoft.com/services/postgresql',
  },
  // Storage
  blob_storage: {
    key: 'blob_storage',
    name: 'Blob Storage',
    description: 'Object storage for unstructured data',
    category: 'storage',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'foundation',
    whyUse: 'Massively scalable object storage with tiering',
    bestPractices: ['Use lifecycle management', 'Enable versioning', 'Use access tiers'],
    learnMoreUrl: 'https://azure.microsoft.com/services/storage/blobs',
  },
  azure_files: {
    key: 'azure_files',
    name: 'Azure Files',
    description: 'Managed file shares',
    category: 'storage',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'foundation',
    whyUse: 'SMB and NFS file shares in the cloud',
    bestPractices: ['Use Premium for performance', 'Enable Azure File Sync'],
    learnMoreUrl: 'https://azure.microsoft.com/services/storage/files',
  },
  // Caching
  azure_cache: {
    key: 'azure_cache',
    name: 'Azure Cache for Redis',
    description: 'Managed Redis cache',
    category: 'database',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'optimization',
    whyUse: 'High-throughput, low-latency caching',
    bestPractices: ['Use Premium for clustering', 'Enable data persistence'],
    learnMoreUrl: 'https://azure.microsoft.com/services/cache',
  },
  // Messaging
  azure_service_bus: {
    key: 'azure_service_bus',
    name: 'Service Bus',
    description: 'Enterprise messaging service',
    category: 'messaging',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Reliable cloud messaging with queues and topics',
    bestPractices: ['Use Premium for isolation', 'Enable dead-lettering'],
    learnMoreUrl: 'https://azure.microsoft.com/services/service-bus',
  },
  azure_event_hub: {
    key: 'azure_event_hub',
    name: 'Event Hubs',
    description: 'Big data streaming platform',
    category: 'messaging',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Millions of events per second with low latency',
    bestPractices: ['Use partitions for scale', 'Enable capture to storage'],
    learnMoreUrl: 'https://azure.microsoft.com/services/event-hubs',
  },
  azure_event_grid: {
    key: 'azure_event_grid',
    name: 'Event Grid',
    description: 'Event routing service',
    category: 'messaging',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Serverless event routing with reliable delivery',
    bestPractices: ['Use dead-lettering', 'Configure retry policies'],
    learnMoreUrl: 'https://azure.microsoft.com/services/event-grid',
  },
  // Security
  azure_waf: {
    key: 'azure_waf',
    name: 'Web Application Firewall',
    description: 'Protect web apps from exploits',
    category: 'security',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'security',
    whyUse: 'Centralized protection against common web vulnerabilities',
    bestPractices: ['Use managed rule sets', 'Enable logging', 'Configure exclusions'],
    learnMoreUrl: 'https://azure.microsoft.com/services/web-application-firewall',
  },
  azure_firewall: {
    key: 'azure_firewall',
    name: 'Azure Firewall',
    description: 'Cloud-native network firewall',
    category: 'security',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'security',
    whyUse: 'Stateful firewall with built-in high availability',
    bestPractices: ['Use Premium for IDS/IPS', 'Enable threat intelligence'],
    learnMoreUrl: 'https://azure.microsoft.com/services/azure-firewall',
  },
  azure_key_vault: {
    key: 'azure_key_vault',
    name: 'Key Vault',
    description: 'Secrets and key management',
    category: 'security',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'security',
    whyUse: 'Centralized secrets management with HSM backing',
    bestPractices: ['Use managed identity', 'Enable soft delete', 'Configure access policies'],
    learnMoreUrl: 'https://azure.microsoft.com/services/key-vault',
  },
  azure_ad: {
    key: 'azure_ad',
    name: 'Azure Active Directory',
    description: 'Identity and access management',
    category: 'security',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'foundation',
    whyUse: 'Enterprise identity with SSO and MFA',
    bestPractices: ['Enable MFA', 'Use Conditional Access', 'Configure PIM'],
    learnMoreUrl: 'https://azure.microsoft.com/services/active-directory',
  },
  // Monitoring
  azure_monitor: {
    key: 'azure_monitor',
    name: 'Azure Monitor',
    description: 'Full-stack monitoring service',
    category: 'monitoring',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'monitoring',
    whyUse: 'Comprehensive monitoring for applications and infrastructure',
    bestPractices: ['Use Application Insights', 'Configure alerts', 'Create dashboards'],
    learnMoreUrl: 'https://azure.microsoft.com/services/monitor',
  },
  azure_log_analytics: {
    key: 'azure_log_analytics',
    name: 'Log Analytics',
    description: 'Log data collection and analysis',
    category: 'monitoring',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'monitoring',
    whyUse: 'Centralized log management with KQL queries',
    bestPractices: ['Configure data retention', 'Use workbooks', 'Set up alerts'],
    learnMoreUrl: 'https://azure.microsoft.com/services/monitor',
  },
  // AI/ML
  azure_ml: {
    key: 'azure_ml',
    name: 'Azure Machine Learning',
    description: 'End-to-end ML platform',
    category: 'ai_ml',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Build, train, and deploy ML models at scale',
    bestPractices: ['Use MLflow for tracking', 'Enable model monitoring'],
    learnMoreUrl: 'https://azure.microsoft.com/services/machine-learning',
  },
  // Analytics
  azure_synapse: {
    key: 'azure_synapse',
    name: 'Azure Synapse Analytics',
    description: 'Unified analytics platform',
    category: 'analytics',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Data warehousing and big data analytics in one service',
    bestPractices: ['Use serverless SQL pools', 'Enable result set caching'],
    learnMoreUrl: 'https://azure.microsoft.com/services/synapse-analytics',
  },
  azure_databricks: {
    key: 'azure_databricks',
    name: 'Azure Databricks',
    description: 'Apache Spark analytics platform',
    category: 'analytics',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Unified analytics for data engineering and science',
    bestPractices: ['Use Delta Lake', 'Configure autoscaling clusters'],
    learnMoreUrl: 'https://azure.microsoft.com/services/databricks',
  },
  azure_data_factory: {
    key: 'azure_data_factory',
    name: 'Data Factory',
    description: 'Data integration service',
    category: 'analytics',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'ETL and data integration at scale',
    bestPractices: ['Use data flows for transformations', 'Enable monitoring'],
    learnMoreUrl: 'https://azure.microsoft.com/services/data-factory',
  },
  // DevOps
  azure_devops: {
    key: 'azure_devops',
    name: 'Azure DevOps',
    description: 'CI/CD and project management',
    category: 'devops',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'End-to-end DevOps with repos, pipelines, and boards',
    bestPractices: ['Use YAML pipelines', 'Enable branch policies', 'Configure artifacts'],
    learnMoreUrl: 'https://azure.microsoft.com/services/devops',
  },
  // API Management
  azure_api_management: {
    key: 'azure_api_management',
    name: 'API Management',
    description: 'Managed API gateway',
    category: 'networking',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Publish, secure, and analyze APIs',
    bestPractices: ['Use policies for transformation', 'Enable rate limiting', 'Configure caching'],
    learnMoreUrl: 'https://azure.microsoft.com/services/api-management',
  },
  // Backup
  azure_backup: {
    key: 'azure_backup',
    name: 'Azure Backup',
    description: 'Cloud backup service',
    category: 'storage',
    costTier: 'low',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'security',
    whyUse: 'Simple and reliable cloud backup',
    bestPractices: ['Configure retention policies', 'Enable soft delete', 'Use backup center'],
    learnMoreUrl: 'https://azure.microsoft.com/services/backup',
  },
  // Application Insights
  azure_app_insights: {
    key: 'azure_app_insights',
    name: 'Application Insights',
    description: 'Application performance management',
    category: 'monitoring',
    costTier: 'variable',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'monitoring',
    whyUse: 'Detect, triage, and diagnose application issues',
    bestPractices: ['Enable live metrics', 'Configure availability tests', 'Use smart detection'],
    learnMoreUrl: 'https://azure.microsoft.com/services/application-insights',
  },
  // SQL Server (Azure)
  sql_server: {
    key: 'sql_server',
    name: 'SQL Server',
    description: 'Managed SQL Server instance',
    category: 'database',
    costTier: 'high',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001'],
    buildPhase: 'core',
    whyUse: 'Enterprise SQL Server with high availability',
    bestPractices: ['Enable Always On', 'Configure auto-failover', 'Use managed identity'],
    learnMoreUrl: 'https://azure.microsoft.com/services/sql-database',
  },
  // Disk Storage
  disk_storage: {
    key: 'disk_storage',
    name: 'Managed Disks',
    description: 'Block storage for Azure VMs',
    category: 'storage',
    costTier: 'medium',
    compliance: ['hipaa', 'soc2', 'pci_dss', 'gdpr', 'iso27001', 'fedramp'],
    buildPhase: 'core',
    whyUse: 'High-performance block storage with encryption',
    bestPractices: ['Use Premium SSD for production', 'Enable encryption', 'Use snapshots'],
    learnMoreUrl: 'https://azure.microsoft.com/services/managed-disks',
  },
};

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
  'amplify', 'appsync', 'ebs', 'efs', 'backup', 'iam', 'vpc', 'api_gateway',
  // Azure
  'azure_cdn', 'azure_front_door', 'azure_lb', 'azure_app_gateway',
  'azure_vm', 'azure_functions', 'azure_app_service', 'azure_container_apps',
  'aks', 'azure_sql', 'cosmos_db', 'azure_mysql', 'azure_postgresql',
  'blob_storage', 'azure_files', 'azure_cache', 'azure_service_bus',
  'azure_event_hub', 'azure_event_grid', 'azure_api_management',
  'azure_waf', 'azure_firewall', 'azure_monitor', 'azure_log_analytics',
  'azure_key_vault', 'azure_ad', 'azure_ml', 'azure_synapse',
  'azure_databricks', 'azure_data_factory', 'azure_devops', 'azure_backup',
  'azure_app_insights', 'sql_server', 'disk_storage',
  // Common aliases
  'sql', 'mysql', 'postgresql', 'postgres',
];

// Extract base service key from a unique key (e.g., "compute_engine_primary" -> "compute_engine")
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

// Helper function to get GCP service metadata
export function getServiceMetadata(serviceKey: string): ServiceMetadata | undefined {
  const normalizedKey = serviceKey.toLowerCase().replace(/-/g, '_');
  
  // First try exact match
  if (GCP_SERVICES[normalizedKey]) {
    return GCP_SERVICES[normalizedKey];
  }
  
  // Extract base key and try again (e.g., "sql_server_ha" -> "sql_server" -> "cloud_sql")
  const baseKey = extractBaseServiceKey(normalizedKey);
  if (GCP_SERVICES[baseKey]) {
    return GCP_SERVICES[baseKey];
  }
  
  // Map common aliases to GCP services
  const aliasMap: Record<string, string> = {
    'sql_server': 'cloud_sql',
    'sql': 'cloud_sql',
    'mysql': 'cloud_sql',
    'postgresql': 'cloud_sql',
    'postgres': 'cloud_sql',
    'persistent_disk': 'cloud_storage',
    'redis': 'memorystore',
  };
  
  const aliasBaseKey = extractBaseServiceKey(normalizedKey);
  const mappedKey = aliasMap[aliasBaseKey];
  if (mappedKey && GCP_SERVICES[mappedKey]) {
    return GCP_SERVICES[mappedKey];
  }
  
  return undefined;
}

// Helper function to get AWS service metadata
export function getAWSServiceMetadata(serviceKey: string): ServiceMetadata | undefined {
  const normalizedKey = serviceKey.toLowerCase().replace(/-/g, '_');
  
  // First try exact match
  if (AWS_SERVICES[normalizedKey]) {
    return AWS_SERVICES[normalizedKey];
  }
  
  // Extract base key and try again
  const baseKey = extractBaseServiceKey(normalizedKey);
  if (AWS_SERVICES[baseKey]) {
    return AWS_SERVICES[baseKey];
  }
  
  return undefined;
}

// Helper function to get Azure service metadata
export function getAzureServiceMetadata(serviceKey: string): ServiceMetadata | undefined {
  const normalizedKey = serviceKey.toLowerCase().replace(/-/g, '_');
  
  // First try exact match
  if (AZURE_SERVICES[normalizedKey]) {
    return AZURE_SERVICES[normalizedKey];
  }
  
  // Extract base key and try again
  const baseKey = extractBaseServiceKey(normalizedKey);
  if (AZURE_SERVICES[baseKey]) {
    return AZURE_SERVICES[baseKey];
  }
  
  return undefined;
}

// Helper function to get metadata for any cloud provider
export function getCloudServiceMetadata(serviceKey: string, provider?: string): ServiceMetadata | undefined {
  const normalizedKey = serviceKey.toLowerCase().replace(/-/g, '_');
  const normalizedProvider = provider?.toLowerCase();
  
  // If provider is specified, check that provider first
  if (normalizedProvider === 'aws') {
    const awsMetadata = getAWSServiceMetadata(normalizedKey);
    if (awsMetadata) return awsMetadata;
  } else if (normalizedProvider === 'azure') {
    const azureMetadata = getAzureServiceMetadata(normalizedKey);
    if (azureMetadata) return azureMetadata;
  } else if (normalizedProvider === 'gcp') {
    const gcpMetadata = getServiceMetadata(normalizedKey);
    if (gcpMetadata) return gcpMetadata;
  }
  
  // Try all providers
  const gcpMetadata = getServiceMetadata(normalizedKey);
  if (gcpMetadata) return gcpMetadata;
  
  const awsMetadata = getAWSServiceMetadata(normalizedKey);
  if (awsMetadata) return awsMetadata;
  
  const azureMetadata = getAzureServiceMetadata(normalizedKey);
  if (azureMetadata) return azureMetadata;
  
  return undefined;
}

// Helper function to get external service metadata
export function getExternalServiceMetadata(serviceKey: string): ExternalServiceMetadata | undefined {
  const normalizedKey = serviceKey.toLowerCase().replace(/-/g, '_');
  return EXTERNAL_SERVICES[normalizedKey];
}

// Helper function to get any service metadata (GCP, AWS, Azure, or External)
export function getAnyServiceMetadata(serviceKey: string, provider?: string): ServiceMetadata | ExternalServiceMetadata | undefined {
  // Try cloud services first based on provider hint
  const cloudMetadata = getCloudServiceMetadata(serviceKey, provider);
  if (cloudMetadata) return cloudMetadata;
  
  // Then try external services
  const normalizedKey = serviceKey.toLowerCase().replace(/-/g, '_');
  const baseKey = extractBaseServiceKey(normalizedKey);
  return EXTERNAL_SERVICES[normalizedKey] || EXTERNAL_SERVICES[baseKey];
}

// Helper to check if a service is external (non-cloud-specific)
export function isExternalService(serviceKey: string): boolean {
  const normalizedKey = serviceKey.toLowerCase().replace(/-/g, '_');
  return normalizedKey in EXTERNAL_SERVICES;
}

// Helper function to detect architecture patterns
export function detectArchitecturePatterns(serviceKeys: string[]): ArchitecturePattern[] {
  const patterns: ArchitecturePattern[] = [];
  const normalizedKeys = serviceKeys.map(k => k.toLowerCase().replace(/-/g, '_'));
  
  for (const [patternKey, pattern] of Object.entries(ARCHITECTURE_PATTERNS)) {
    const matchCount = pattern.indicators.filter(indicator => 
      normalizedKeys.includes(indicator)
    ).length;
    
    // If at least 2 indicators match, consider it a pattern
    if (matchCount >= 2) {
      patterns.push(patternKey as ArchitecturePattern);
    }
  }
  
  return patterns;
}

// Helper function to get services by build phase
export function getServicesByPhase(serviceKeys: string[]): Record<BuildPhase, ServiceMetadata[]> {
  const result: Record<BuildPhase, ServiceMetadata[]> = {
    foundation: [],
    core: [],
    security: [],
    monitoring: [],
    optimization: [],
  };
  
  for (const key of serviceKeys) {
    const metadata = getServiceMetadata(key);
    if (metadata) {
      result[metadata.buildPhase].push(metadata);
    }
  }
  
  return result;
}
