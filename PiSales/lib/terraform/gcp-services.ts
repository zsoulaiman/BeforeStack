// GCP service -> Terraform templates.
//
// Each template renders best-practice HCL for one service instance. The
// architecture canvas is the source of truth; names derive from the node's
// design-unique tfName, and every resource carries local.common_labels.
//
// Security defaults baked in: private IPs / no public exposure, Shielded VM,
// private GKE + Workload Identity, uniform bucket access, CMEK-ready, and
// prod deletion protection.

import { dashName } from './hcl';
import type { ResolvedService, ServiceTemplate, ServiceTemplateContext } from './types';

// ---------------------------------------------------------------------------
// Key normalization
// ---------------------------------------------------------------------------

// Ordered [pattern, canonicalKey]; first substring match wins (longest first).
const SYNONYMS: Array<[RegExp, string]> = [
  [/active_directory|managed_microsoft_ad|domain_controller|managed_ad/, 'managed_ad'],
  [/database_migration|(^|_)dms($|_)/, 'dms'],
  [/global_load_balanc|load_balanc|(^|_)glb($|_)|(^|_)lb($|_)/, 'cloud_load_balancing'],
  [/cloud_interconnect|interconnect/, 'cloud_interconnect'],
  [/cloud_cdn|(^|_)cdn($|_)/, 'cloud_cdn'],
  [/cloud_armor|(^|_)armor|(^|_)waf($|_)/, 'cloud_armor'],
  [/cloud_dns|cloud_domains|(^|_)dns($|_)/, 'cloud_dns'],
  [/cloud_iam|(^|_)iam($|_)|identity/, 'iam'],
  [/secret_manager|secrets?_manager/, 'secret_manager'],
  [/cloud_kms|(^|_)kms($|_)/, 'cloud_kms'],
  [/cloud_monitoring|monitoring|operations_suite/, 'cloud_monitoring'],
  [/cloud_logging|logging/, 'cloud_logging'],
  [/cloud_composer|composer/, 'cloud_composer'],
  [/vertex_ai|vertex|ai_platform/, 'vertex_ai'],
  [/memorystore|(^|_)redis($|_)/, 'memorystore'],
  [/cloud_spanner|spanner/, 'cloud_spanner'],
  [/cloud_sql|(^|_)sql($|_)/, 'cloud_sql'],
  [/alloydb/, 'alloydb'],
  [/bigquery/, 'bigquery'],
  [/bigtable/, 'bigtable'],
  [/firestore/, 'firestore'],
  [/dataflow/, 'dataflow'],
  [/dataproc/, 'dataproc'],
  [/looker/, 'looker'],
  [/pub_?sub/, 'pubsub'],
  [/apigee/, 'apigee'],
  [/api_gateway/, 'api_gateway'],
  [/cloud_run/, 'cloud_run'],
  [/cloud_functions|(^|_)functions($|_)/, 'cloud_functions'],
  [/app_engine/, 'app_engine'],
  [/(^|_)gke($|_)|kubernetes|container_cluster/, 'gke'],
  [/compute_engine|(^|_)gce($|_)|(^|_)vm($|_)|virtual_machine/, 'compute_engine'],
  [/cloud_storage|(^|_)gcs($|_)|storage_bucket|(^|_)bucket/, 'cloud_storage'],
  [/virtual_private_cloud|cloud_vpc|(^|_)vpc($|_)|(^|_)network($|_)|subnet/, 'vpc'],
  [/cloud_nat|(^|_)nat($|_)/, 'vpc'],
  [/oracle|on_?prem|on_premises|sap|mainframe|external/, 'external'],
];

/** Normalize an arbitrary serviceKey to a canonical template key. */
export function normalizeServiceKey(raw: string): string {
  const s = (raw || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!s) return 'external';
  for (const [re, key] of SYNONYMS) {
    if (re.test(s)) return key;
  }
  return s;
}

/** Detect the Cloud SQL engine + version from a raw key/label. */
export function detectSqlEngine(raw: string): { version: string; tier: string } {
  const s = (raw || '').toLowerCase();
  if (/postgre|alloy|cloud_sql_for_postgres/.test(s)) return { version: 'POSTGRES_15', tier: 'db-custom-2-7680' };
  if (/mysql/.test(s)) return { version: 'MYSQL_8_0', tier: 'db-custom-2-7680' };
  if (/sql_?server|mssql/.test(s)) return { version: 'SQLSERVER_2019_STANDARD', tier: 'db-custom-2-7680' };
  if (/oracle/.test(s)) return { version: 'POSTGRES_15', tier: 'db-custom-2-7680' }; // Oracle has no native Cloud SQL engine
  return { version: 'POSTGRES_15', tier: 'db-custom-2-7680' };
}

// ---------------------------------------------------------------------------
// Render helpers (kept tiny; templates use \${...} for literal HCL interpolation)
// ---------------------------------------------------------------------------

/** HCL string literal `"${local.name_prefix}-<dash>"` for a resource name. */
function nm(svc: ResolvedService): string {
  return `"\${local.name_prefix}-${dashName(svc.tfName)}"`;
}

// ---------------------------------------------------------------------------
// Networking
// ---------------------------------------------------------------------------

const NETWORK_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['vpc'],
    category: 'network',
    displayName: 'VPC Network',
    render: ({ svc }: ServiceTemplateContext) => {
      const n = svc.tfName;
      return `resource "google_compute_network" "${n}" {
  name                            = ${nm(svc)}
  auto_create_subnetworks         = false
  routing_mode                    = "REGIONAL"
  delete_default_routes_on_create = false
  project                         = var.project_id
}

resource "google_compute_subnetwork" "${n}_subnet" {
  name                     = "\${local.name_prefix}-${dashName(n)}-subnet"
  ip_cidr_range            = var.subnet_cidr
  region                   = var.region
  network                  = google_compute_network.${n}.id
  private_ip_google_access = true
  project                  = var.project_id

  secondary_ip_range {
    range_name    = "pods"
    ip_cidr_range = var.pods_cidr
  }
  secondary_ip_range {
    range_name    = "services"
    ip_cidr_range = var.services_cidr
  }

  log_config {
    aggregation_interval = "INTERVAL_5_SEC"
    flow_sampling        = 0.5
    metadata             = "INCLUDE_ALL_METADATA"
  }
}

resource "google_compute_router" "${n}_router" {
  name    = "\${local.name_prefix}-${dashName(n)}-router"
  region  = var.region
  network = google_compute_network.${n}.id
  project = var.project_id
}

resource "google_compute_router_nat" "${n}_nat" {
  name                               = "\${local.name_prefix}-${dashName(n)}-nat"
  router                             = google_compute_router.${n}_router.name
  region                             = var.region
  nat_ip_allocate_option             = "AUTO_ONLY"
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"
  project                            = var.project_id

  log_config {
    enable = true
    filter = "ERRORS_ONLY"
  }
}

# Default-deny ingress; allow only internal + IAP ranges. Tighten per workload.
resource "google_compute_firewall" "${n}_allow_internal" {
  name      = "\${local.name_prefix}-${dashName(n)}-allow-internal"
  network   = google_compute_network.${n}.id
  direction = "INGRESS"
  project   = var.project_id
  source_ranges = [var.subnet_cidr]
  allow {
    protocol = "tcp"
    ports    = ["0-65535"]
  }
  allow {
    protocol = "udp"
    ports    = ["0-65535"]
  }
  allow { protocol = "icmp" }
}

resource "google_compute_firewall" "${n}_allow_iap" {
  name          = "\${local.name_prefix}-${dashName(n)}-allow-iap"
  network       = google_compute_network.${n}.id
  direction     = "INGRESS"
  project       = var.project_id
  source_ranges = ["35.235.240.0/20"] # Google IAP range for SSH/RDP via IAP
  allow {
    protocol = "tcp"
    ports    = ["22", "3389"]
  }
}`;
    },
    variables: () => ({
      subnet_cidr: `variable "subnet_cidr" {
  description = "Primary subnet CIDR range."
  type        = string
  default     = "10.10.0.0/20"
}`,
      pods_cidr: `variable "pods_cidr" {
  description = "Secondary range for GKE pods."
  type        = string
  default     = "10.20.0.0/16"
}`,
      services_cidr: `variable "services_cidr" {
  description = "Secondary range for GKE services."
  type        = string
  default     = "10.30.0.0/20"
}`,
    }),
    outputs: ({ svc }) => ({
      [`${svc.tfName}_network`]: `output "${svc.tfName}_network" {
  description = "Self link of the VPC network."
  value       = google_compute_network.${svc.tfName}.self_link
}`,
    }),
  },
  {
    keys: ['cloud_interconnect'],
    category: 'network',
    displayName: 'Cloud Interconnect',
    render: ({ svc, refs }) => `# Cloud Interconnect / Cloud VPN to on-prem.
# Dedicated/Partner Interconnect requires a physical order + LOA-CFA, so the
# generator scaffolds an HA VPN tunnel as the codifiable starting point.
resource "google_compute_ha_vpn_gateway" "${svc.tfName}" {
  name    = ${nm(svc)}
  region  = var.region
  network = ${refs.network}
  project = var.project_id
}

# TODO: add google_compute_external_vpn_gateway + google_compute_vpn_tunnel
# referencing the on-prem peer IP and shared secret (store in Secret Manager).`,
  },
];

// ---------------------------------------------------------------------------
// Compute
// ---------------------------------------------------------------------------

const COMPUTE_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['compute_engine'],
    category: 'compute',
    displayName: 'Compute Engine',
    render: ({ svc, refs }) => `resource "google_compute_instance" "${svc.tfName}" {
  name         = ${nm(svc)}
  machine_type = var.${svc.tfName}_machine_type
  zone         = var.zone
  project      = var.project_id
  labels       = local.common_labels

  boot_disk {
    initialize_params {
      image = "debian-cloud/debian-12"
      type  = "pd-balanced"
    }
  }

  network_interface {
    network    = ${refs.network}
    subnetwork = ${refs.subnetwork}
    # No access_config block => no public IP (egress via Cloud NAT).
  }

  shielded_instance_config {
    enable_secure_boot          = true
    enable_vtpm                 = true
    enable_integrity_monitoring = true
  }

  service_account {
    email  = ${refs.serviceAccount || 'null'}
    scopes = ["cloud-platform"]
  }

  metadata = {
    enable-oslogin = "TRUE"
  }
}`,
    variables: ({ svc }) => ({
      [`${svc.tfName}_machine_type`]: `variable "${svc.tfName}_machine_type" {
  description = "Machine type for ${svc.label}."
  type        = string
  default     = "e2-standard-2"
}`,
    }),
  },
  {
    keys: ['gke'],
    category: 'compute',
    displayName: 'GKE Cluster',
    render: ({ svc, refs }) => `resource "google_container_cluster" "${svc.tfName}" {
  name                     = ${nm(svc)}
  location                 = var.region
  project                  = var.project_id
  network                  = ${refs.network}
  subnetwork               = ${refs.subnetwork}
  remove_default_node_pool = true
  initial_node_count       = 1
  deletion_protection      = var.environment == "prod"
  release_channel { channel = "REGULAR" }

  workload_identity_config {
    workload_pool = "\${var.project_id}.svc.id.goog"
  }

  private_cluster_config {
    enable_private_nodes    = true
    enable_private_endpoint = false
    master_ipv4_cidr_block  = var.${svc.tfName}_master_cidr
  }

  ip_allocation_policy {
    cluster_secondary_range_name  = "pods"
    services_secondary_range_name = "services"
  }

  resource_labels = local.common_labels
}

resource "google_container_node_pool" "${svc.tfName}_nodes" {
  name       = "\${local.name_prefix}-${dashName(svc.tfName)}-np"
  location   = var.region
  cluster    = google_container_cluster.${svc.tfName}.name
  node_count = var.${svc.tfName}_node_count
  project    = var.project_id

  node_config {
    machine_type    = "e2-standard-4"
    service_account = ${refs.serviceAccount || 'null'}
    oauth_scopes    = ["https://www.googleapis.com/auth/cloud-platform"]
    shielded_instance_config {
      enable_secure_boot          = true
      enable_integrity_monitoring = true
    }
    workload_metadata_config { mode = "GKE_METADATA" }
    labels = local.common_labels
  }

  management {
    auto_repair  = true
    auto_upgrade = true
  }
}`,
    variables: ({ svc }) => ({
      [`${svc.tfName}_master_cidr`]: `variable "${svc.tfName}_master_cidr" {
  description = "Control-plane CIDR for ${svc.label} (private cluster)."
  type        = string
  default     = "172.16.0.0/28"
}`,
      [`${svc.tfName}_node_count`]: `variable "${svc.tfName}_node_count" {
  description = "Nodes per zone for ${svc.label}."
  type        = number
  default     = 2
}`,
    }),
  },
  {
    keys: ['cloud_run'],
    category: 'compute',
    displayName: 'Cloud Run',
    render: ({ svc, refs }) => `resource "google_cloud_run_v2_service" "${svc.tfName}" {
  name     = ${nm(svc)}
  location = var.region
  project  = var.project_id
  ingress  = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  template {
    service_account = ${refs.serviceAccount || 'null'}
    scaling {
      min_instance_count = 0
      max_instance_count = 10
    }
    containers {
      image = var.${svc.tfName}_image
      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }
    }
    labels = local.common_labels
  }
}`,
    variables: ({ svc }) => ({
      [`${svc.tfName}_image`]: `variable "${svc.tfName}_image" {
  description = "Container image for ${svc.label}."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}`,
    }),
  },
  {
    keys: ['cloud_functions'],
    category: 'compute',
    displayName: 'Cloud Functions (2nd gen)',
    render: ({ svc, refs }) => `resource "google_cloudfunctions2_function" "${svc.tfName}" {
  name     = ${nm(svc)}
  location = var.region
  project  = var.project_id

  build_config {
    runtime     = "nodejs20"
    entry_point = "handler"
    # TODO: point source at a Cloud Storage object containing your function code.
    source {
      storage_source {
        bucket = var.${svc.tfName}_source_bucket
        object = var.${svc.tfName}_source_object
      }
    }
  }

  service_config {
    max_instance_count    = 10
    available_memory      = "256M"
    timeout_seconds       = 60
    service_account_email = ${refs.serviceAccount || 'null'}
  }
}`,
    variables: ({ svc }) => ({
      [`${svc.tfName}_source_bucket`]: `variable "${svc.tfName}_source_bucket" {
  description = "GCS bucket holding the function source zip."
  type        = string
  default     = ""
}`,
      [`${svc.tfName}_source_object`]: `variable "${svc.tfName}_source_object" {
  description = "GCS object (zip) with the function source."
  type        = string
  default     = "source.zip"
}`,
    }),
  },
  {
    keys: ['app_engine'],
    category: 'compute',
    displayName: 'App Engine',
    render: ({ svc }) => `resource "google_app_engine_application" "${svc.tfName}" {
  project     = var.project_id
  location_id = var.region
  database_type = "CLOUD_FIRESTORE"
}`,
  },
];

// ---------------------------------------------------------------------------
// Data / databases
// ---------------------------------------------------------------------------

const DATA_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['cloud_sql'],
    category: 'data',
    displayName: 'Cloud SQL',
    render: ({ svc, refs }) => {
      const oracle = /oracle/i.test(svc.label) || /oracle/i.test(svc.key);
      const oracleNote = oracle
        ? `\n# NOTE: GCP has no native Cloud SQL engine for Oracle. This emits a\n# PostgreSQL instance as the migration target (pair with Database Migration\n# Service). For lift-and-shift Oracle, use Bare Metal Solution instead.`
        : '';
      return `${oracleNote}
resource "google_sql_database_instance" "${svc.tfName}" {
  name                = ${nm(svc)}
  region              = var.region
  database_version    = var.${svc.tfName}_version
  project             = var.project_id
  deletion_protection = var.environment == "prod"

  settings {
    tier              = var.${svc.tfName}_tier
    availability_type = var.environment == "prod" ? "REGIONAL" : "ZONAL"
    disk_autoresize   = true
    user_labels       = local.common_labels

    backup_configuration {
      enabled                        = true
      point_in_time_recovery_enabled = true
      transaction_log_retention_days = 7
    }

    ip_configuration {
      ipv4_enabled    = false
      private_network = ${refs.network}
      ssl_mode        = "ENCRYPTED_ONLY"
    }
  }
}

resource "google_sql_database" "${svc.tfName}_db" {
  name     = var.${svc.tfName}_db_name
  instance = google_sql_database_instance.${svc.tfName}.name
  project  = var.project_id
}

# Credentials are NOT hard-coded. Provision the password out-of-band and store
# it in Secret Manager; reference it from your app at runtime.`;
    },
    variables: ({ svc }) => {
      const eng = detectSqlEngine(`${svc.key} ${svc.label}`);
      return {
        [`${svc.tfName}_version`]: `variable "${svc.tfName}_version" {
  description = "Database engine + version for ${svc.label}."
  type        = string
  default     = "${eng.version}"
}`,
        [`${svc.tfName}_tier`]: `variable "${svc.tfName}_tier" {
  description = "Machine tier for ${svc.label}."
  type        = string
  default     = "${eng.tier}"
}`,
        [`${svc.tfName}_db_name`]: `variable "${svc.tfName}_db_name" {
  description = "Initial database name."
  type        = string
  default     = "appdb"
}`,
      };
    },
    outputs: ({ svc }) => ({
      [`${svc.tfName}_connection_name`]: `output "${svc.tfName}_connection_name" {
  description = "Cloud SQL connection name for ${svc.label}."
  value       = google_sql_database_instance.${svc.tfName}.connection_name
}`,
    }),
  },
  {
    keys: ['alloydb'],
    category: 'data',
    displayName: 'AlloyDB',
    beta: true,
    render: ({ svc, refs }) => `resource "google_alloydb_cluster" "${svc.tfName}" {
  cluster_id = ${nm(svc)}
  location   = var.region
  project    = var.project_id
  network_config { network = ${refs.network} }
  labels     = local.common_labels
}

resource "google_alloydb_instance" "${svc.tfName}_primary" {
  cluster       = google_alloydb_cluster.${svc.tfName}.name
  instance_id   = "\${local.name_prefix}-${dashName(svc.tfName)}-primary"
  instance_type = "PRIMARY"
  machine_config { cpu_count = 2 }
}`,
  },
  {
    keys: ['cloud_spanner'],
    category: 'data',
    displayName: 'Cloud Spanner',
    render: ({ svc }) => `resource "google_spanner_instance" "${svc.tfName}" {
  name             = ${nm(svc)}
  config           = "regional-\${var.region}"
  display_name     = "${svc.label}"
  processing_units = 100
  project          = var.project_id
  labels           = local.common_labels
}

resource "google_spanner_database" "${svc.tfName}_db" {
  instance            = google_spanner_instance.${svc.tfName}.name
  name                = "appdb"
  project             = var.project_id
  deletion_protection = var.environment == "prod"
}`,
  },
  {
    keys: ['firestore'],
    category: 'data',
    displayName: 'Firestore',
    render: ({ svc }) => `resource "google_firestore_database" "${svc.tfName}" {
  name        = "(default)"
  location_id = var.region
  type        = "FIRESTORE_NATIVE"
  project     = var.project_id

  app_engine_integration_mode      = "DISABLED"
  point_in_time_recovery_enablement = "POINT_IN_TIME_RECOVERY_ENABLED"
  delete_protection_state           = var.environment == "prod" ? "DELETE_PROTECTION_ENABLED" : "DELETE_PROTECTION_DISABLED"
}`,
  },
  {
    keys: ['bigtable'],
    category: 'data',
    displayName: 'Cloud Bigtable',
    render: ({ svc }) => `resource "google_bigtable_instance" "${svc.tfName}" {
  name          = ${nm(svc)}
  project       = var.project_id
  deletion_protection = var.environment == "prod"
  labels        = local.common_labels

  cluster {
    cluster_id   = "\${local.name_prefix}-${dashName(svc.tfName)}-c1"
    zone         = var.zone
    storage_type = "SSD"
    autoscaling_config {
      min_nodes      = 1
      max_nodes      = 5
      cpu_target     = 60
    }
  }
}`,
  },
  {
    keys: ['memorystore'],
    category: 'data',
    displayName: 'Memorystore for Redis',
    render: ({ svc, refs }) => `resource "google_redis_instance" "${svc.tfName}" {
  name               = ${nm(svc)}
  tier               = var.environment == "prod" ? "STANDARD_HA" : "BASIC"
  memory_size_gb     = 1
  region             = var.region
  project            = var.project_id
  authorized_network = ${refs.network}
  connect_mode       = "PRIVATE_SERVICE_ACCESS"
  auth_enabled       = true
  transit_encryption_mode = "SERVER_AUTHENTICATION"
  redis_version      = "REDIS_7_0"
  labels             = local.common_labels
}`,
  },
  {
    keys: ['cloud_storage'],
    category: 'data',
    displayName: 'Cloud Storage',
    render: ({ svc }) => `resource "google_storage_bucket" "${svc.tfName}" {
  name                        = "\${var.project_id}-\${local.name_prefix}-${dashName(svc.tfName)}"
  location                    = var.region
  project                     = var.project_id
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = var.environment != "prod"
  labels                      = local.common_labels

  versioning { enabled = true }

  lifecycle_rule {
    condition { age = 365 }
    action {
      type          = "SetStorageClass"
      storage_class = "NEARLINE"
    }
  }
}`,
    outputs: ({ svc }) => ({
      [`${svc.tfName}_bucket`]: `output "${svc.tfName}_bucket" {
  description = "Bucket name for ${svc.label}."
  value       = google_storage_bucket.${svc.tfName}.name
}`,
    }),
  },
];

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

const ANALYTICS_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['bigquery'],
    category: 'analytics',
    displayName: 'BigQuery',
    render: ({ svc, refs }) => {
      const enc = refs.kmsKey
        ? `\n  default_encryption_configuration {\n    kms_key_name = ${refs.kmsKey}\n  }`
        : '';
      return `resource "google_bigquery_dataset" "${svc.tfName}" {
  dataset_id                 = replace("\${local.name_prefix}_${svc.tfName}", "-", "_")
  friendly_name              = "${svc.label}"
  location                   = var.region
  project                    = var.project_id
  delete_contents_on_destroy = var.environment != "prod"
  labels                     = local.common_labels${enc}
}`;
    },
  },
  {
    keys: ['dataflow'],
    category: 'analytics',
    displayName: 'Dataflow',
    render: ({ svc }) => `# Dataflow runs a job from a template. Point the vars at your template + a
# temp bucket, then \`terraform apply\`. For Flex Templates use
# google_dataflow_flex_template_job instead.
resource "google_dataflow_job" "${svc.tfName}" {
  name              = ${nm(svc)}
  template_gcs_path = var.${svc.tfName}_template_path
  temp_gcs_location = var.${svc.tfName}_temp_location
  region            = var.region
  project           = var.project_id
  on_delete         = "cancel"
  labels            = local.common_labels
}`,
    variables: ({ svc }) => ({
      [`${svc.tfName}_template_path`]: `variable "${svc.tfName}_template_path" {
  description = "GCS path to the Dataflow template."
  type        = string
  default     = "gs://dataflow-templates/latest/Word_Count"
}`,
      [`${svc.tfName}_temp_location`]: `variable "${svc.tfName}_temp_location" {
  description = "GCS temp location for Dataflow."
  type        = string
  default     = ""
}`,
    }),
  },
  {
    keys: ['dataproc'],
    category: 'analytics',
    displayName: 'Dataproc',
    render: ({ svc, refs }) => `resource "google_dataproc_cluster" "${svc.tfName}" {
  name    = ${nm(svc)}
  region  = var.region
  project = var.project_id
  labels  = local.common_labels

  cluster_config {
    gce_cluster_config {
      subnetwork       = ${refs.subnetwork}
      internal_ip_only = true
      service_account  = ${refs.serviceAccount || 'null'}
    }
    master_config {
      num_instances = 1
      machine_type  = "n2-standard-4"
    }
    worker_config {
      num_instances = 2
      machine_type  = "n2-standard-4"
    }
  }
}`,
  },
  {
    keys: ['cloud_composer'],
    category: 'analytics',
    displayName: 'Cloud Composer',
    render: ({ svc, refs }) => `resource "google_composer_environment" "${svc.tfName}" {
  name    = ${nm(svc)}
  region  = var.region
  project = var.project_id
  labels  = local.common_labels

  config {
    software_config { image_version = "composer-2-airflow-2" }
    node_config {
      network         = ${refs.network}
      subnetwork      = ${refs.subnetwork}
      service_account = ${refs.serviceAccount || 'null'}
    }
    private_environment_config { enable_private_endpoint = true }
  }
}`,
  },
  {
    keys: ['vertex_ai'],
    category: 'analytics',
    displayName: 'Vertex AI',
    render: ({ svc }) => `resource "google_vertex_ai_endpoint" "${svc.tfName}" {
  name         = "${dashName(svc.tfName)}"
  display_name = "${svc.label}"
  location     = var.region
  project      = var.project_id
  labels       = local.common_labels
}

# TODO: deploy a model to this endpoint (google_vertex_ai_model + deployment),
# or use a google_vertex_ai_featurestore / pipeline as your design requires.`,
  },
  {
    keys: ['looker'],
    category: 'analytics',
    displayName: 'Looker (Google Cloud core)',
    beta: true,
    render: ({ svc }) => `# Looker requires an OAuth client + reserved range. Fill the vars then apply.
resource "google_looker_instance" "${svc.tfName}" {
  name              = ${nm(svc)}
  platform_edition  = "LOOKER_CORE_STANDARD"
  region            = var.region
  project           = var.project_id
  oauth_config {
    client_id     = var.${svc.tfName}_oauth_client_id
    client_secret = var.${svc.tfName}_oauth_client_secret
  }
}`,
    variables: ({ svc }) => ({
      [`${svc.tfName}_oauth_client_id`]: `variable "${svc.tfName}_oauth_client_id" {
  description = "OAuth client id for Looker SSO."
  type        = string
  default     = ""
}`,
      [`${svc.tfName}_oauth_client_secret`]: `variable "${svc.tfName}_oauth_client_secret" {
  description = "OAuth client secret for Looker SSO."
  type        = string
  sensitive   = true
  default     = ""
}`,
    }),
  },
];

// ---------------------------------------------------------------------------
// Messaging
// ---------------------------------------------------------------------------

const MESSAGING_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['pubsub'],
    category: 'messaging',
    displayName: 'Pub/Sub',
    render: ({ svc, refs }) => {
      const kms = refs.kmsKey ? `\n  kms_key_name = ${refs.kmsKey}` : '';
      return `resource "google_pubsub_topic" "${svc.tfName}" {
  name    = ${nm(svc)}
  project = var.project_id
  labels  = local.common_labels${kms}
}

resource "google_pubsub_topic" "${svc.tfName}_dlq" {
  name    = "\${local.name_prefix}-${dashName(svc.tfName)}-dlq"
  project = var.project_id
  labels  = local.common_labels
}

resource "google_pubsub_subscription" "${svc.tfName}_sub" {
  name                       = "\${local.name_prefix}-${dashName(svc.tfName)}-sub"
  topic                      = google_pubsub_topic.${svc.tfName}.id
  project                    = var.project_id
  ack_deadline_seconds       = 20
  message_retention_duration = "604800s"
  labels                     = local.common_labels

  retry_policy {
    minimum_backoff = "10s"
    maximum_backoff = "600s"
  }
  dead_letter_policy {
    dead_letter_topic     = google_pubsub_topic.${svc.tfName}_dlq.id
    max_delivery_attempts = 5
  }
}`;
    },
  },
];

// ---------------------------------------------------------------------------
// Integration / edge (API management, load balancing, migration)
// ---------------------------------------------------------------------------

const INTEGRATION_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['cloud_armor'],
    category: 'integration',
    displayName: 'Cloud Armor',
    render: ({ svc }) => `resource "google_compute_security_policy" "${svc.tfName}" {
  name    = ${nm(svc)}
  project = var.project_id

  # Default rule (lowest priority) allows traffic not matched above.
  rule {
    action   = "allow"
    priority = 2147483647
    match {
      versioned_expr = "SRC_IPS_V1"
      config { src_ip_ranges = ["*"] }
    }
    description = "default allow"
  }

  # Rate-limit abusive clients.
  rule {
    action   = "rate_based_ban"
    priority = 1000
    match {
      versioned_expr = "SRC_IPS_V1"
      config { src_ip_ranges = ["*"] }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      rate_limit_threshold {
        count        = 100
        interval_sec = 60
      }
    }
    description = "per-IP rate limit"
  }
}`,
  },
  {
    keys: ['cloud_cdn'],
    category: 'integration',
    displayName: 'Cloud CDN',
    render: () => `# Cloud CDN is enabled on the load balancer backend service
# (enable_cdn = true). If you have a Cloud Load Balancing node in the design it
# is wired automatically; otherwise attach CDN to your backend service.`,
  },
  {
    keys: ['cloud_load_balancing'],
    category: 'integration',
    displayName: 'External HTTPS Load Balancer',
    render: ({ svc, refs, first, has }) => {
      void refs;
      const run = first('cloud_run');
      const armor = first('cloud_armor');
      const cdn = has('cloud_cdn');
      const neg = run
        ? `resource "google_compute_region_network_endpoint_group" "${svc.tfName}_neg" {
  name                  = "\${local.name_prefix}-${dashName(svc.tfName)}-neg"
  region                = var.region
  network_endpoint_type = "SERVERLESS"
  project               = var.project_id
  cloud_run { service = google_cloud_run_v2_service.${run.tfName}.name }
}\n\n`
        : '';
      const backendBody = run
        ? `  backend { group = google_compute_region_network_endpoint_group.${svc.tfName}_neg.id }`
        : `  protocol    = "HTTPS"
  port_name   = "https"
  timeout_sec = 30
  health_checks = [google_compute_health_check.${svc.tfName}_hc.id]
  backend { group = var.${svc.tfName}_backend_group }`;
      const hc = run
        ? ''
        : `resource "google_compute_health_check" "${svc.tfName}_hc" {
  name    = "\${local.name_prefix}-${dashName(svc.tfName)}-hc"
  project = var.project_id
  https_health_check { port = 443 }
}\n\n`;
      const cdnLine = cdn ? `\n  enable_cdn = true` : '';
      const armorLine = armor ? `\n  security_policy = google_compute_security_policy.${armor.tfName}.id` : '';
      return `${neg}${hc}resource "google_compute_global_address" "${svc.tfName}_ip" {
  name    = "\${local.name_prefix}-${dashName(svc.tfName)}-ip"
  project = var.project_id
}

resource "google_compute_managed_ssl_certificate" "${svc.tfName}_cert" {
  name    = "\${local.name_prefix}-${dashName(svc.tfName)}-cert"
  project = var.project_id
  managed { domains = [var.lb_domain] }
}

resource "google_compute_backend_service" "${svc.tfName}" {
  name                  = "\${local.name_prefix}-${dashName(svc.tfName)}-backend"
  project               = var.project_id
  load_balancing_scheme = "EXTERNAL_MANAGED"${cdnLine}${armorLine}
${backendBody}
  log_config {
    enable      = true
    sample_rate = 1.0
  }
}

resource "google_compute_url_map" "${svc.tfName}" {
  name            = "\${local.name_prefix}-${dashName(svc.tfName)}-urlmap"
  project         = var.project_id
  default_service = google_compute_backend_service.${svc.tfName}.id
}

resource "google_compute_target_https_proxy" "${svc.tfName}" {
  name             = "\${local.name_prefix}-${dashName(svc.tfName)}-proxy"
  project          = var.project_id
  url_map          = google_compute_url_map.${svc.tfName}.id
  ssl_certificates = [google_compute_managed_ssl_certificate.${svc.tfName}_cert.id]
}

resource "google_compute_global_forwarding_rule" "${svc.tfName}" {
  name                  = "\${local.name_prefix}-${dashName(svc.tfName)}-fr"
  project               = var.project_id
  load_balancing_scheme = "EXTERNAL_MANAGED"
  port_range            = "443"
  target                = google_compute_target_https_proxy.${svc.tfName}.id
  ip_address            = google_compute_global_address.${svc.tfName}_ip.id
}`;
    },
    variables: ({ svc, first }) => {
      const vars: Record<string, string> = {
        lb_domain: `variable "lb_domain" {
  description = "Domain for the managed SSL certificate (must resolve to the LB IP)."
  type        = string
  default     = ""
}`,
      };
      if (!first('cloud_run')) {
        vars[`${svc.tfName}_backend_group`] = `variable "${svc.tfName}_backend_group" {
  description = "Self link of the instance group / NEG backing the load balancer."
  type        = string
  default     = ""
}`;
      }
      return vars;
    },
    outputs: ({ svc }) => ({
      [`${svc.tfName}_ip`]: `output "${svc.tfName}_ip" {
  description = "Global IP of the load balancer."
  value       = google_compute_global_address.${svc.tfName}_ip.address
}`,
    }),
  },
  {
    keys: ['apigee'],
    category: 'integration',
    displayName: 'Apigee',
    beta: true,
    render: ({ svc, refs }) => `# Apigee requires billing + VPC peering and can take ~1h to provision.
# This is the codifiable core; review before applying.
resource "google_apigee_organization" "${svc.tfName}" {
  analytics_region   = var.region
  project_id         = var.project_id
  authorized_network = ${refs.network}
  runtime_type       = "CLOUD"
}

resource "google_apigee_environment" "${svc.tfName}_env" {
  name      = "\${var.environment}"
  org_id    = google_apigee_organization.${svc.tfName}.id
  api_proxy_type = "PROGRAMMABLE"
}`,
  },
  {
    keys: ['api_gateway'],
    category: 'integration',
    displayName: 'API Gateway',
    beta: true,
    render: ({ svc }) => `resource "google_api_gateway_api" "${svc.tfName}" {
  provider = google-beta
  api_id   = "\${local.name_prefix}-${dashName(svc.tfName)}"
  project  = var.project_id
  labels   = local.common_labels
}

# TODO: add google_api_gateway_api_config (your OpenAPI spec) +
# google_api_gateway_gateway referencing this api.`,
  },
  {
    keys: ['dms'],
    category: 'integration',
    displayName: 'Database Migration Service',
    render: ({ svc }) => `# Source connection profile for a DMS migration. Add a destination profile
# (your Cloud SQL/AlloyDB instance) + a google_database_migration_service_migration_job.
resource "google_database_migration_service_connection_profile" "${svc.tfName}_source" {
  location              = var.region
  connection_profile_id = "\${local.name_prefix}-${dashName(svc.tfName)}-src"
  project               = var.project_id
  labels                = local.common_labels
  # TODO: set the source engine block (mysql/postgresql/oracle) + host/credentials.
}`,
  },
];

// ---------------------------------------------------------------------------
// Security (KMS, Secret Manager, IAM)
// ---------------------------------------------------------------------------

const SECURITY_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['cloud_kms'],
    category: 'security',
    displayName: 'Cloud KMS',
    render: ({ svc }) => `resource "google_kms_key_ring" "${svc.tfName}" {
  name     = ${nm(svc)}
  location = var.region
  project  = var.project_id
}

resource "google_kms_crypto_key" "${svc.tfName}" {
  name            = "${dashName(svc.tfName)}-key"
  key_ring        = google_kms_key_ring.${svc.tfName}.id
  purpose         = "ENCRYPT_DECRYPT"
  rotation_period = "7776000s" # rotate every 90 days
  labels          = local.common_labels

  lifecycle {
    prevent_destroy = true
  }
}`,
  },
  {
    keys: ['secret_manager'],
    category: 'security',
    displayName: 'Secret Manager',
    render: ({ svc }) => `resource "google_secret_manager_secret" "${svc.tfName}" {
  secret_id = ${nm(svc)}
  project   = var.project_id
  labels    = local.common_labels

  replication {
    auto {}
  }
}

# Never store plaintext secrets in Terraform state. Add versions out-of-band:
#   gcloud secrets versions add <secret_id> --data-file=./value.txt`,
  },
  {
    keys: ['iam'],
    category: 'security',
    displayName: 'IAM Service Account',
    render: ({ svc }) => {
      const acct = (`sa-${dashName(svc.tfName)}`).slice(0, 30).replace(/-+$/, '');
      return `resource "google_service_account" "${svc.tfName}" {
  account_id   = "${acct}"
  display_name = "${svc.label}"
  project      = var.project_id
}

# Least-privilege: grant only the roles each workload truly needs.
resource "google_project_iam_member" "${svc.tfName}_roles" {
  for_each = toset(var.${svc.tfName}_roles)
  project  = var.project_id
  role     = each.value
  member   = "serviceAccount:\${google_service_account.${svc.tfName}.email}"
}`;
    },
    variables: ({ svc }) => ({
      [`${svc.tfName}_roles`]: `variable "${svc.tfName}_roles" {
  description = "IAM roles to grant the ${svc.label} service account (least privilege)."
  type        = list(string)
  default     = []
}`,
    }),
    outputs: ({ svc }) => ({
      [`${svc.tfName}_email`]: `output "${svc.tfName}_email" {
  description = "Email of the ${svc.label} service account."
  value       = google_service_account.${svc.tfName}.email
}`,
    }),
  },
];

// ---------------------------------------------------------------------------
// Identity (Managed Microsoft AD / domain controller)
// ---------------------------------------------------------------------------

const IDENTITY_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['managed_ad'],
    category: 'identity',
    displayName: 'Managed Microsoft AD',
    render: ({ svc, refs }) => `# Managed Service for Microsoft Active Directory (the domain controller).
# Highly available, Google-managed AD; join GCE VMs / RDS to this domain.
resource "google_active_directory_domain" "${svc.tfName}" {
  domain_name         = var.ad_domain_name
  locations           = [var.region]
  reserved_ip_range   = var.ad_reserved_ip_range
  authorized_networks = [${refs.network}]
  labels              = local.common_labels
  project             = var.project_id
}`,
    variables: ({ opts }) => ({
      ad_domain_name: `variable "ad_domain_name" {
  description = "Fully-qualified AD domain name (e.g. corp.example.com)."
  type        = string
  default     = "${opts.domain ? `corp.${opts.domain}` : 'corp.example.com'}"
}`,
      ad_reserved_ip_range: `variable "ad_reserved_ip_range" {
  description = "A /24 CIDR reserved for the Managed AD domain controllers."
  type        = string
  default     = "10.40.0.0/24"
}`,
    }),
    outputs: ({ svc }) => ({
      [`${svc.tfName}_fqdn`]: `output "${svc.tfName}_fqdn" {
  description = "FQDN of the managed AD domain."
  value       = google_active_directory_domain.${svc.tfName}.fqdn
}`,
    }),
  },
];

// ---------------------------------------------------------------------------
// DNS / Cloud Domains
// ---------------------------------------------------------------------------

const DNS_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['cloud_dns'],
    category: 'dns',
    displayName: 'Cloud DNS',
    render: ({ svc }) => `resource "google_dns_managed_zone" "${svc.tfName}" {
  name        = ${nm(svc)}
  dns_name    = "\${var.dns_domain}."
  description = "Public zone managed by Terraform"
  project     = var.project_id
  labels      = local.common_labels

  dnssec_config {
    state = "on"
  }
}`,
    variables: ({ opts }) => ({
      dns_domain: `variable "dns_domain" {
  description = "Root DNS domain for the managed zone (no trailing dot)."
  type        = string
  default     = "${opts.domain || 'example.com'}"
}`,
    }),
    outputs: ({ svc }) => ({
      [`${svc.tfName}_name_servers`]: `output "${svc.tfName}_name_servers" {
  description = "Delegate these name servers at your registrar."
  value       = google_dns_managed_zone.${svc.tfName}.name_servers
}`,
    }),
  },
];

// ---------------------------------------------------------------------------
// Monitoring / Logging
// ---------------------------------------------------------------------------

const MONITORING_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['cloud_monitoring'],
    category: 'monitoring',
    displayName: 'Cloud Monitoring',
    render: ({ svc }) => `resource "google_monitoring_notification_channel" "${svc.tfName}_email" {
  display_name = "${svc.label} - email"
  type         = "email"
  project      = var.project_id
  labels = {
    email_address = var.alert_email
  }
}

resource "google_monitoring_alert_policy" "${svc.tfName}_high_cpu" {
  display_name          = "${svc.label} - high instance CPU"
  combiner              = "OR"
  project               = var.project_id
  notification_channels = [google_monitoring_notification_channel.${svc.tfName}_email.id]

  conditions {
    display_name = "VM CPU > 80%"
    condition_threshold {
      filter          = "metric.type=\\"compute.googleapis.com/instance/cpu/utilization\\" AND resource.type=\\"gce_instance\\""
      comparison      = "COMPARISON_GT"
      threshold_value = 0.8
      duration        = "300s"
      aggregations {
        alignment_period   = "60s"
        per_series_aligner = "ALIGN_MEAN"
      }
    }
  }
}`,
    variables: () => ({
      alert_email: `variable "alert_email" {
  description = "Email address for monitoring alert notifications."
  type        = string
  default     = ""
}`,
    }),
  },
  {
    keys: ['cloud_logging'],
    category: 'monitoring',
    displayName: 'Cloud Logging',
    render: ({ svc }) => `resource "google_logging_project_sink" "${svc.tfName}" {
  name                   = ${nm(svc)}
  destination            = "storage.googleapis.com/\${var.${svc.tfName}_log_bucket}"
  filter                 = "severity >= WARNING"
  unique_writer_identity = true
  project                = var.project_id
}

# Grant the sink writer identity roles/storage.objectCreator on the bucket:
#   google_storage_bucket_iam_member with member = google_logging_project_sink.${svc.tfName}.writer_identity`,
    variables: ({ svc }) => ({
      [`${svc.tfName}_log_bucket`]: `variable "${svc.tfName}_log_bucket" {
  description = "GCS bucket name to export logs to."
  type        = string
  default     = ""
}`,
    }),
  },
];

// ---------------------------------------------------------------------------
// External / on-prem (documented, not managed here)
// ---------------------------------------------------------------------------

const OTHER_TEMPLATES: ServiceTemplate[] = [
  {
    keys: ['external'],
    category: 'other',
    displayName: 'External / On-prem System',
    render: ({ svc }) => `# External / on-prem system: "${svc.label}".
# This lives outside GCP and is not managed by this Terraform. Connect to it via
# Cloud Interconnect / Cloud VPN and reference its endpoints through variables
# (host, port, credentials in Secret Manager) from the services that consume it.`,
  },
];

export const SERVICE_TEMPLATES: ServiceTemplate[] = [
  ...NETWORK_TEMPLATES,
  ...COMPUTE_TEMPLATES,
  ...DATA_TEMPLATES,
  ...ANALYTICS_TEMPLATES,
  ...MESSAGING_TEMPLATES,
  ...INTEGRATION_TEMPLATES,
  ...SECURITY_TEMPLATES,
  ...IDENTITY_TEMPLATES,
  ...DNS_TEMPLATES,
  ...MONITORING_TEMPLATES,
  ...OTHER_TEMPLATES,
];

/** Lookup map: normalized key -> template. */
export const TEMPLATE_BY_KEY: Record<string, ServiceTemplate> = (() => {
  const map: Record<string, ServiceTemplate> = {};
  for (const t of SERVICE_TEMPLATES) {
    for (const k of t.keys) map[k] = t;
  }
  return map;
})();
