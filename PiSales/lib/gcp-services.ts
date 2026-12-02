// GCP Services Registry
// Maps service keys to their metadata for architecture diagrams

export interface GCPServiceMetadata {
  label: string;
  icon: string;
  category: string;
  color: string;
  description?: string;
}

export const GCP_SERVICES: Record<string, GCPServiceMetadata> = {
  // Analytics & Data Processing
  pubsub: {
    label: "Pub/Sub",
    icon: "/logo-cloud/gcp_svg/DataAnalytics-512-color.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Real-time messaging service"
  },
  bigquery: {
    label: "BigQuery",
    icon: "/logo-cloud/gcp_svg/BigQuery-512-color.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Serverless data warehouse"
  },
  dataflow: {
    label: "Dataflow",
    icon: "/logo-cloud/gcp_svg/DataAnalytics-512-color.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Stream and batch data processing"
  },
  dataproc: {
    label: "Dataproc",
    icon: "/logo-cloud/gcp_svg/dataproc.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Managed Spark and Hadoop"
  },
  cloud_composer: {
    label: "Cloud Composer",
    icon: "/logo-cloud/gcp_svg/cloud_composer.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Managed Apache Airflow"
  },
  data_fusion: {
    label: "Cloud Data Fusion",
    icon: "/logo-cloud/gcp_svg/cloud_data_fusion.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Data integration service"
  },
  dataplex: {
    label: "Dataplex",
    icon: "/logo-cloud/gcp_svg/dataplex.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Unified data management"
  },
  data_catalog: {
    label: "Data Catalog",
    icon: "/logo-cloud/gcp_svg/data_catalog.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Metadata management"
  },
  datastream: {
    label: "Datastream",
    icon: "/logo-cloud/gcp_svg/datastream.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Change data capture and replication"
  },
  looker: {
    label: "Looker",
    icon: "/logo-cloud/gcp_svg/Looker-512-color.svg",
    category: "Analytics",
    color: "#4285F4",
    description: "Business intelligence platform"
  },

  // Compute
  compute_engine: {
    label: "Compute Engine",
    icon: "/logo-cloud/gcp_svg/ComputeEngine-512-color-rgb.svg",
    category: "Compute",
    color: "#4285F4",
    description: "Virtual machines"
  },
  cloud_run: {
    label: "Cloud Run",
    icon: "/logo-cloud/gcp_svg/CloudRun-512-color-rgb.svg",
    category: "Compute",
    color: "#4285F4",
    description: "Serverless containers"
  },
  cloud_functions: {
    label: "Cloud Functions",
    icon: "/logo-cloud/gcp_svg/cloud_functions.svg",
    category: "Compute",
    color: "#4285F4",
    description: "Event-driven serverless functions"
  },
  gke: {
    label: "GKE",
    icon: "/logo-cloud/gcp_svg/GKE-512-color.svg",
    category: "Compute",
    color: "#4285F4",
    description: "Managed Kubernetes"
  },
  app_engine: {
    label: "App Engine",
    icon: "/logo-cloud/gcp_svg/app_engine.svg",
    category: "Compute",
    color: "#4285F4",
    description: "Fully managed platform"
  },
  batch: {
    label: "Batch",
    icon: "/logo-cloud/gcp_svg/batch.svg",
    category: "Compute",
    color: "#4285F4",
    description: "Fully managed batch service"
  },
  cloud_tpu: {
    label: "Cloud TPU",
    icon: "/logo-cloud/gcp_svg/cloud_tpu.svg",
    category: "Compute",
    color: "#4285F4",
    description: "ML accelerators"
  },
  vmware_engine: {
    label: "VMware Engine",
    icon: "/logo-cloud/gcp_svg/vmware_engine.svg",
    category: "Compute",
    color: "#4285F4",
    description: "VMware workloads on GCP"
  },
  bare_metal_solutions: {
    label: "Bare Metal Solutions",
    icon: "/logo-cloud/gcp_svg/bare_metal_solutions.svg",
    category: "Compute",
    color: "#4285F4",
    description: "Dedicated hardware"
  },

  // Storage
  cloud_storage: {
    label: "Cloud Storage",
    icon: "/logo-cloud/gcp_svg/Cloud_Storage-512-color.svg",
    category: "Storage",
    color: "#FBBC04",
    description: "Object storage"
  },
  filestore: {
    label: "Filestore",
    icon: "/logo-cloud/gcp_svg/filestore.svg",
    category: "Storage",
    color: "#FBBC04",
    description: "Managed file storage"
  },
  persistent_disk: {
    label: "Persistent Disk",
    icon: "/logo-cloud/gcp_svg/persistent_disk.svg",
    category: "Storage",
    color: "#FBBC04",
    description: "Block storage for VMs"
  },

  // Databases
  cloud_sql: {
    label: "Cloud SQL",
    icon: "/logo-cloud/gcp_svg/CloudSQL-512-color.svg",
    category: "Database",
    color: "#EA4335",
    description: "Managed relational databases"
  },
  cloud_sql_mysql: {
    label: "Cloud SQL (MySQL)",
    icon: "/logo-cloud/gcp_svg/CloudSQL-512-color.svg",
    category: "Database",
    color: "#EA4335",
    description: "Managed MySQL"
  },
  cloud_sql_postgres: {
    label: "Cloud SQL (PostgreSQL)",
    icon: "/logo-cloud/gcp_svg/CloudSQL-512-color.svg",
    category: "Database",
    color: "#EA4335",
    description: "Managed PostgreSQL"
  },
  cloud_sql_sqlserver: {
    label: "Cloud SQL (SQL Server)",
    icon: "/logo-cloud/gcp_svg/CloudSQL-512-color.svg",
    category: "Database",
    color: "#EA4335",
    description: "Managed SQL Server"
  },
  firestore: {
    label: "Firestore",
    icon: "/logo-cloud/gcp_svg/Databases-512-color.svg",
    category: "Database",
    color: "#EA4335",
    description: "NoSQL document database"
  },
  cloud_spanner: {
    label: "Cloud Spanner",
    icon: "/logo-cloud/gcp_svg/cloud_spanner.svg",
    category: "Database",
    color: "#EA4335",
    description: "Globally distributed database"
  },
  datastore: {
    label: "Datastore",
    icon: "/logo-cloud/gcp_svg/datastore.svg",
    category: "Database",
    color: "#EA4335",
    description: "NoSQL document database"
  },
  bigtable: {
    label: "Bigtable",
    icon: "/logo-cloud/gcp_svg/bigtable.svg",
    category: "Database",
    color: "#EA4335",
    description: "NoSQL wide-column database"
  },
  memorystore: {
    label: "Memorystore",
    icon: "/logo-cloud/gcp_svg/memorystore.svg",
    category: "Database",
    color: "#EA4335",
    description: "Managed Redis and Memcached"
  },
  alloydb: {
    label: "AlloyDB",
    icon: "/logo-cloud/gcp_svg/AlloyDB.svg",
    category: "Database",
    color: "#EA4335",
    description: "PostgreSQL-compatible database"
  },
  database_migration_service: {
    label: "Database Migration Service",
    icon: "/logo-cloud/gcp_svg/database_migration_service.svg",
    category: "Database",
    color: "#EA4335",
    description: "Migrate databases to Cloud SQL"
  },

  // AI & Machine Learning
  vertex_ai: {
    label: "Vertex AI",
    icon: "/logo-cloud/gcp_svg/VertexAI-512-color.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Unified ML platform"
  },
  automl: {
    label: "AutoML",
    icon: "/logo-cloud/gcp_svg/automl.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Custom ML models"
  },
  ai_platform: {
    label: "AI Platform",
    icon: "/logo-cloud/gcp_svg/ai_platform.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "ML model training and deployment"
  },
  vertexai: {
    label: "Vertex AI",
    icon: "/logo-cloud/gcp_svg/vertexai.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Unified ML platform"
  },
  dialogflow: {
    label: "Dialogflow",
    icon: "/logo-cloud/gcp_svg/dialogflow.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Conversational AI"
  },
  document_ai: {
    label: "Document AI",
    icon: "/logo-cloud/gcp_svg/document_ai.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Document processing and understanding"
  },
  cloud_vision_api: {
    label: "Cloud Vision API",
    icon: "/logo-cloud/gcp_svg/cloud_vision_api.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Image analysis and recognition"
  },
  cloud_natural_language_api: {
    label: "Cloud Natural Language API",
    icon: "/logo-cloud/gcp_svg/cloud_natural_language_api.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Text analysis and NLP"
  },
  speech_to_text: {
    label: "Speech-to-Text",
    icon: "/logo-cloud/gcp_svg/speech-to-text.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Speech recognition"
  },
  text_to_speech: {
    label: "Text-to-Speech",
    icon: "/logo-cloud/gcp_svg/text-to-speech.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Speech synthesis"
  },
  video_intelligence_api: {
    label: "Video Intelligence API",
    icon: "/logo-cloud/gcp_svg/video_intelligence_api.svg",
    category: "AI & ML",
    color: "#34A853",
    description: "Video analysis"
  },

  // Networking
  cloud_load_balancing: {
    label: "Cloud Load Balancing",
    icon: "/logo-cloud/gcp_svg/cloud_load_balancing.svg",
    category: "Networking",
    color: "#4285F4",
    description: "Global load balancing"
  },
  cloud_cdn: {
    label: "Cloud CDN",
    icon: "/logo-cloud/gcp_svg/cloud_cdn.svg",
    category: "Networking",
    color: "#4285F4",
    description: "Content delivery network"
  },
  cloud_dns: {
    label: "Cloud DNS",
    icon: "/logo-cloud/gcp_svg/cloud_dns.svg",
    category: "Networking",
    color: "#4285F4",
    description: "Managed DNS service"
  },
  cloud_vpn: {
    label: "Cloud VPN",
    icon: "/logo-cloud/gcp_svg/cloud_vpn.svg",
    category: "Networking",
    color: "#4285F4",
    description: "Virtual private network"
  },
  cloud_armor: {
    label: "Cloud Armor",
    icon: "/logo-cloud/gcp_svg/cloud_armor.svg",
    category: "Networking",
    color: "#4285F4",
    description: "DDoS protection and WAF"
  },
  virtual_private_cloud: {
    label: "Virtual Private Cloud",
    icon: "/logo-cloud/gcp_svg/virtual_private_cloud.svg",
    category: "Networking",
    color: "#4285F4",
    description: "Isolated network environment"
  },
  cloud_router: {
    label: "Cloud Router",
    icon: "/logo-cloud/gcp_svg/cloud_router.svg",
    category: "Networking",
    color: "#4285F4",
    description: "Dynamic BGP routing"
  },
  cloud_nat: {
    label: "Cloud NAT",
    icon: "/logo-cloud/gcp_svg/cloud_nat.svg",
    category: "Networking",
    color: "#4285F4",
    description: "Network address translation"
  },
  cloud_interconnect: {
    label: "Cloud Interconnect",
    icon: "/logo-cloud/gcp_svg/cloud_interconnect.svg",
    category: "Networking",
    color: "#4285F4",
    description: "Dedicated network connections"
  },
  apigee: {
    label: "Apigee",
    icon: "/logo-cloud/gcp_svg/apigee.svg",
    category: "Networking",
    color: "#4285F4",
    description: "API management platform"
  },

  // Security & Identity
  iam: {
    label: "IAM",
    icon: "/logo-cloud/gcp_svg/iam.svg",
    category: "Security",
    color: "#EA4335",
    description: "Identity and access management"
  },
  kms: {
    label: "Cloud KMS",
    icon: "/logo-cloud/gcp_svg/kms.svg",
    category: "Security",
    color: "#EA4335",
    description: "Key management service"
  },
  secret_manager: {
    label: "Secret Manager",
    icon: "/logo-cloud/gcp_svg/secret_manager.svg",
    category: "Security",
    color: "#EA4335",
    description: "Secrets storage and management"
  },
  security_command_center: {
    label: "Security Command Center",
    icon: "/logo-cloud/gcp_svg/security_command_center.svg",
    category: "Security",
    color: "#EA4335",
    description: "Security and risk management"
  },

  // Operations & Monitoring
  cloud_monitoring: {
    label: "Cloud Monitoring",
    icon: "/logo-cloud/gcp_svg/cloud_monitoring.svg",
    category: "Operations",
    color: "#FBBC04",
    description: "Infrastructure and application monitoring"
  },
  cloud_logging: {
    label: "Cloud Logging",
    icon: "/logo-cloud/gcp_svg/cloud_logging.svg",
    category: "Operations",
    color: "#FBBC04",
    description: "Log management"
  },
  cloud_trace: {
    label: "Cloud Trace",
    icon: "/logo-cloud/gcp_svg/cloud_trace.svg",
    category: "Operations",
    color: "#FBBC04",
    description: "Distributed tracing"
  },
  cloud_profiler: {
    label: "Cloud Profiler",
    icon: "/logo-cloud/gcp_svg/cloud_profiler.svg",
    category: "Operations",
    color: "#FBBC04",
    description: "Continuous profiling"
  },

  // Developer Tools
  cloud_build: {
    label: "Cloud Build",
    icon: "/logo-cloud/gcp_svg/cloud_build.svg",
    category: "Developer Tools",
    color: "#4285F4",
    description: "CI/CD platform"
  },
  artifact_registry: {
    label: "Artifact Registry",
    icon: "/logo-cloud/gcp_svg/artifact_registry.svg",
    category: "Developer Tools",
    color: "#4285F4",
    description: "Container and package registry"
  },
  cloud_source_repositories: {
    label: "Cloud Source Repositories",
    icon: "/logo-cloud/gcp_svg/cloud_source_repositories.svg",
    category: "Developer Tools",
    color: "#4285F4",
    description: "Private Git repositories"
  },
  cloud_deploy: {
    label: "Cloud Deploy",
    icon: "/logo-cloud/gcp_svg/cloud_deploy.svg",
    category: "Developer Tools",
    color: "#4285F4",
    description: "Continuous delivery to GKE"
  },
  cloud_code: {
    label: "Cloud Code",
    icon: "/logo-cloud/gcp_svg/cloud_code.svg",
    category: "Developer Tools",
    color: "#4285F4",
    description: "IDE extensions for cloud development"
  },

  // Integration
  cloud_tasks: {
    label: "Cloud Tasks",
    icon: "/logo-cloud/gcp_svg/cloud_tasks.svg",
    category: "Integration",
    color: "#4285F4",
    description: "Asynchronous task execution"
  },
  cloud_scheduler: {
    label: "Cloud Scheduler",
    icon: "/logo-cloud/gcp_svg/cloud_scheduler.svg",
    category: "Integration",
    color: "#4285F4",
    description: "Cron job service"
  },
  eventarc: {
    label: "Eventarc",
    icon: "/logo-cloud/gcp_svg/eventarc.svg",
    category: "Integration",
    color: "#4285F4",
    description: "Event-driven architecture"
  },
  workflows: {
    label: "Workflows",
    icon: "/logo-cloud/gcp_svg/workflows.svg",
    category: "Integration",
    color: "#4285F4",
    description: "Orchestrate services"
  },
};

// Cluster color mapping for architecture diagrams
export const CLUSTER_COLORS: Record<string, string> = {
  "Data Ingestion": "#E3F2FD",      // Light Blue
  "Data Processing": "#FFF3E0",     // Light Orange
  "Data Storage": "#E8F5E9",        // Light Green
  "AI & ML": "#FCE4EC",             // Light Pink
  "AI & Machine Learning": "#FCE4EC", // Alias
  "Analytics": "#F3E5F5",           // Light Purple
  "Security": "#FFEBEE",            // Light Red
  "Networking": "#ECEFF1",          // Light Gray
  "Monitoring": "#FFF9C4",          // Light Yellow
  "Operations": "#FFF9C4",          // Alias
  "Compute": "#E1F5FE",             // Light Cyan
  "Storage": "#E8F5E9",             // Light Green
  "Database": "#FCE4EC",            // Light Pink
  "Integration": "#F3E5F5",         // Light Purple
  "Developer Tools": "#E0F2F1",     // Light Teal
  "default": "#F5F5F5",             // Light Gray
};

// Helper function to get service metadata
export function getServiceMetadata(serviceKey: string): GCPServiceMetadata | undefined {
  return GCP_SERVICES[serviceKey];
}

// Helper function to get all services by category
export function getServicesByCategory(category: string): Record<string, GCPServiceMetadata> {
  return Object.entries(GCP_SERVICES)
    .filter(([_, metadata]) => metadata.category === category)
    .reduce((acc, [key, metadata]) => {
      acc[key] = metadata;
      return acc;
    }, {} as Record<string, GCPServiceMetadata>);
}

// Get all unique categories
export function getCategories(): string[] {
  const categories = new Set<string>();
  Object.values(GCP_SERVICES).forEach(service => {
    categories.add(service.category);
  });
  return Array.from(categories).sort((a, b) => a.localeCompare(b));
}

// Validate if a service key exists
export function isValidServiceKey(key: string): boolean {
  return key in GCP_SERVICES;
}
