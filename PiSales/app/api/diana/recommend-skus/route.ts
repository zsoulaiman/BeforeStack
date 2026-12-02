import { NextRequest, NextResponse } from 'next/server';

interface SKURecommendation {
  id: string;
  service: string;
  sku: string;
  skuDetails: {
    id: string;
    name: string;
    description: string;
    category?: string;
  };
  inputs: Record<string, any>;
  reasoning: string;
  confidence: number;
  alternatives?: SKURecommendation[];
}

interface RecommendSKUsRequest {
  service: string;
  requirements?: Record<string, any>;
  conversationContext?: Array<{ role: string; content: string }>;
}

// Helper function to parse capacity to GB
function parseCapacityToGB(value: number, unit?: string): number {
  if (!unit) return value;
  const unitLower = unit.toLowerCase();
  const multipliers: Record<string, number> = {
    'mb': 0.001,
    'gb': 1,
    'tb': 1000,
    'pb': 1000000
  };
  return value * (multipliers[unitLower] || 1);
}

// Mock SKU database - in production, this would query Qdrant or a real database
const SKU_DATABASE: Record<string, SKURecommendation[]> = {
  'cloud-storage': [
    {
      id: 'storage-standard-1',
      service: 'cloud-storage',
      sku: 'CP-BIGSTORE-STANDARD',
      skuDetails: {
        id: 'CP-BIGSTORE-STANDARD',
        name: 'Cloud Storage - Standard',
        description: 'Standard storage class with 99.99% availability SLA, ideal for frequently accessed data',
        category: 'Storage'
      },
      inputs: { storage_class: 'Standard', capacity_gb: 100, region: 'us-central1', egress_gb: 10, operations_per_month: 100000 },
      reasoning: 'Standard storage is cost-effective for frequently accessed data with high availability guarantees. Pricing: ~$0.020/GB/month for storage, $0.12/GB for egress.',
      confidence: 95,
      alternatives: []
    },
    {
      id: 'storage-nearline-1',
      service: 'cloud-storage',
      sku: 'CP-BIGSTORE-NEARLINE',
      skuDetails: {
        id: 'CP-BIGSTORE-NEARLINE',
        name: 'Cloud Storage - Nearline',
        description: 'Nearline storage for data accessed less than once a month',
        category: 'storage'
      },
      inputs: { storage_class: 'Nearline', capacity_gb: 100, region: 'us-central1', egress_gb: 10 },
      reasoning: 'Nearline offers 50% cost savings for infrequently accessed data (< once/month)',
      confidence: 75
    },
    {
      id: 'storage-coldline-1',
      service: 'cloud-storage',
      sku: 'CP-BIGSTORE-COLDLINE',
      skuDetails: {
        id: 'CP-BIGSTORE-COLDLINE',
        name: 'Cloud Storage - Coldline',
        description: 'Coldline storage for data accessed less than once a quarter',
        category: 'storage'
      },
      inputs: { storage_class: 'Coldline', capacity_gb: 100, region: 'us-central1', egress_gb: 10 },
      reasoning: 'Coldline is ideal for backup/archive data accessed quarterly or less',
      confidence: 60
    }
  ],
  'compute-engine': [
    {
      id: 'compute-e2-medium-1',
      service: 'compute-engine',
      sku: 'CP-COMPUTEENGINE-E2-MEDIUM',
      skuDetails: {
        id: 'CP-COMPUTEENGINE-E2-MEDIUM',
        name: 'Compute Engine - E2 Medium',
        description: 'Cost-optimized VM with 2 vCPUs and 4GB RAM',
        category: 'compute'
      },
      inputs: { machine_type: 'e2-medium', instances: 1, region: 'us-central1', hours_per_month: 730, disk_gb: 100 },
      reasoning: 'E2 instances offer the best price-performance for general workloads',
      confidence: 90,
      alternatives: []
    },
    {
      id: 'compute-n2-standard-2',
      service: 'compute-engine',
      sku: 'CP-COMPUTEENGINE-N2-STANDARD-2',
      skuDetails: {
        id: 'CP-COMPUTEENGINE-N2-STANDARD-2',
        name: 'Compute Engine - N2 Standard 2',
        description: 'Balanced VM with 2 vCPUs and 8GB RAM for production workloads',
        category: 'compute'
      },
      inputs: { machine_type: 'n2-standard-2', instances: 1, region: 'us-central1', hours_per_month: 730, disk_gb: 100 },
      reasoning: 'N2 instances provide better performance for production workloads',
      confidence: 80
    }
  ],
  'bigquery': [
    {
      id: 'bigquery-ondemand-1',
      service: 'bigquery',
      sku: 'CP-BIGQUERY-ANALYSIS',
      skuDetails: {
        id: 'CP-BIGQUERY-ANALYSIS',
        name: 'BigQuery - On-Demand',
        description: 'Pay per query pricing, $5 per TB scanned',
        category: 'analytics'
      },
      inputs: { storage_gb: 100, queries_tb: 1, region: 'us' },
      reasoning: 'On-demand pricing is ideal for variable or unpredictable query patterns',
      confidence: 85,
      alternatives: []
    },
    {
      id: 'bigquery-flatrate-1',
      service: 'bigquery',
      sku: 'CP-BIGQUERY-FLATRATE',
      skuDetails: {
        id: 'CP-BIGQUERY-FLATRATE',
        name: 'BigQuery - Flat Rate',
        description: 'Reserved slots for predictable pricing',
        category: 'analytics'
      },
      inputs: { storage_gb: 100, slots: 100, region: 'us' },
      reasoning: 'Flat rate is cost-effective for heavy, predictable query workloads (>5TB/month)',
      confidence: 70
    }
  ],
  'cloud-sql': [
    {
      id: 'cloudsql-postgres-1',
      service: 'cloud-sql',
      sku: 'CP-CLOUDSQL-POSTGRES',
      skuDetails: {
        id: 'CP-CLOUDSQL-POSTGRES',
        name: 'Cloud SQL - PostgreSQL',
        description: 'Fully managed PostgreSQL database',
        category: 'database'
      },
      inputs: { database_type: 'PostgreSQL', tier: 'db-n1-standard-1', storage_gb: 100, region: 'us-central1', ha: false },
      reasoning: 'PostgreSQL is recommended for most applications with strong SQL compliance',
      confidence: 90,
      alternatives: []
    },
    {
      id: 'cloudsql-mysql-1',
      service: 'cloud-sql',
      sku: 'CP-CLOUDSQL-MYSQL',
      skuDetails: {
        id: 'CP-CLOUDSQL-MYSQL',
        name: 'Cloud SQL - MySQL',
        description: 'Fully managed MySQL database',
        category: 'database'
      },
      inputs: { database_type: 'MySQL', tier: 'db-n1-standard-1', storage_gb: 100, region: 'us-central1', ha: false },
      reasoning: 'MySQL is ideal for web applications and WordPress-style workloads',
      confidence: 85
    }
  ],
  'gke': [
    {
      id: 'gke-standard-1',
      service: 'gke',
      sku: 'CP-GKE-STANDARD',
      skuDetails: {
        id: 'CP-GKE-STANDARD',
        name: 'GKE Standard Cluster',
        description: 'Standard Kubernetes cluster with full control over nodes',
        category: 'containers'
      },
      inputs: { node_count: 3, machine_type: 'e2-standard-2', region: 'us-central1', autopilot: false },
      reasoning: 'Standard mode gives full control over node configuration and scaling',
      confidence: 85,
      alternatives: []
    },
    {
      id: 'gke-autopilot-1',
      service: 'gke',
      sku: 'CP-GKE-AUTOPILOT',
      skuDetails: {
        id: 'CP-GKE-AUTOPILOT',
        name: 'GKE Autopilot',
        description: 'Fully managed Kubernetes with per-pod billing',
        category: 'containers'
      },
      inputs: { region: 'us-central1', autopilot: true },
      reasoning: 'Autopilot reduces operational overhead with per-pod pricing',
      confidence: 80
    }
  ],
  'cloud-run': [
    {
      id: 'cloudrun-1',
      service: 'cloud-run',
      sku: 'CP-CLOUDRUN',
      skuDetails: {
        id: 'CP-CLOUDRUN',
        name: 'Cloud Run',
        description: 'Serverless container platform with per-request billing',
        category: 'serverless'
      },
      inputs: { requests_per_month: 1000000, cpu_seconds: 0.5, memory_gb: 0.5, region: 'us-central1' },
      reasoning: 'Cloud Run is ideal for stateless HTTP services with variable traffic',
      confidence: 90,
      alternatives: []
    }
  ]
};

export async function POST(request: NextRequest) {
  try {
    const body: RecommendSKUsRequest = await request.json();
    const { service, requirements } = body;

    if (!service) {
      return NextResponse.json(
        { error: 'Service type is required' },
        { status: 400 }
      );
    }

    // Get SKUs for the requested service
    const skus = SKU_DATABASE[service];
    
    if (!skus || skus.length === 0) {
      // Return a generic recommendation if service not found
      return NextResponse.json({
        recommendations: [{
          id: 'generic-1',
          service: service,
          sku: 'GENERIC-SKU',
          skuDetails: {
            id: 'GENERIC-SKU',
            name: service.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase()),
            description: 'Generic service configuration',
            category: 'general'
          },
          inputs: { quantity: 1, region: 'us-central1' },
          reasoning: 'Default configuration for this service type',
          confidence: 50,
          alternatives: []
        }]
      });
    }

    // Get primary recommendation and alternatives
    const primary = { ...skus[0] };
    
    // Ensure inputs exists
    if (!primary.inputs) {
      primary.inputs = {};
    }
    
    // Apply any requirements from the user's message
    if (requirements) {
      // Handle capacity - could be in different units
      if (requirements.capacity_gb) {
        const capacityGB = requirements.capacity_unit 
          ? parseCapacityToGB(requirements.capacity_gb, requirements.capacity_unit)
          : requirements.capacity_gb;
        primary.inputs.capacity_gb = capacityGB;
        primary.inputs.storage_gb = capacityGB;
      }
      if (requirements.capacity) {
        const capacityGB = requirements.unit 
          ? parseCapacityToGB(requirements.capacity, requirements.unit)
          : requirements.capacity;
        primary.inputs.capacity_gb = capacityGB;
        primary.inputs.storage_gb = capacityGB;
      }
      if (requirements.region) {
        primary.inputs.region = requirements.region;
      }
      if (requirements.instances) {
        primary.inputs.instances = requirements.instances;
        primary.inputs.node_count = requirements.instances;
      }
      // Storage class preference
      if (requirements.storage_class) {
        primary.inputs.storage_class = requirements.storage_class;
      }
    }

    // Add alternatives
    primary.alternatives = skus.slice(1).map(alt => ({
      ...alt,
      inputs: { ...alt.inputs, ...(requirements || {}) }
    }));

    return NextResponse.json({
      recommendations: [primary]
    });

  } catch (error) {
    console.error('Recommend SKUs error:', error);
    return NextResponse.json(
      { error: 'Failed to get recommendations' },
      { status: 500 }
    );
  }
}
