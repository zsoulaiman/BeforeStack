import { NextRequest, NextResponse } from 'next/server';
import { GoogleAuth } from 'google-auth-library';
import * as fs from 'fs';
import * as path from 'path';

// GCP Cloud Billing API endpoint for SKUs
const GCP_BILLING_API = 'https://cloudbilling.googleapis.com/v1/services';

interface GCPService {
  name: string;
  serviceId: string;
  displayName: string;
}

interface GCPSKU {
  name: string;
  skuId: string;
  description: string;
  category: {
    serviceDisplayName: string;
    resourceFamily: string;
    resourceGroup: string;
    usageType: string;
  };
  serviceRegions: string[];
  pricingInfo: {
    effectiveTime: string;
    summary: string;
    pricingExpression: {
      usageUnit: string;
      usageUnitDescription: string;
      displayQuantity: number;
      tieredRates: {
        startUsageAmount: number;
        unitPrice: {
          currencyCode: string;
          units: string;
          nanos: number;
        };
      }[];
    };
  }[];
  serviceProviderName: string;
  geoTaxonomy?: {
    type: string;
    regions: string[];
  };
}

// Get access token using service account
async function getAccessToken(): Promise<string | null> {
  try {
    // Try to read service account from file
    const saPath = path.join(process.cwd(), '..', 'SAccount-mistio.json');
    
    if (fs.existsSync(saPath)) {
      const saContent = JSON.parse(fs.readFileSync(saPath, 'utf8'));
      
      const auth = new GoogleAuth({
        credentials: saContent,
        scopes: ['https://www.googleapis.com/auth/cloud-billing.readonly'],
      });
      
      const client = await auth.getClient();
      const tokenResponse = await client.getAccessToken();
      return tokenResponse.token || null;
    }
    
    // Try alternate path
    const altPath = path.join(process.cwd(), 'SAccount-mistio.json');
    if (fs.existsSync(altPath)) {
      const saContent = JSON.parse(fs.readFileSync(altPath, 'utf8'));
      
      const auth = new GoogleAuth({
        credentials: saContent,
        scopes: ['https://www.googleapis.com/auth/cloud-billing.readonly'],
      });
      
      const client = await auth.getClient();
      const tokenResponse = await client.getAccessToken();
      return tokenResponse.token || null;
    }
    
    return null;
  } catch (error) {
    console.error('Failed to get access token:', error);
    return null;
  }
}

// Get GCP services list
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const serviceId = searchParams.get('service_id');
  const query = searchParams.get('query') || '';
  const category = searchParams.get('category') || '';
  const pageSize = searchParams.get('page_size') || '50';
  const pageToken = searchParams.get('page_token') || '';

  // Get access token from service account
  const accessToken = await getAccessToken();
  
  if (!accessToken) {
    // Return mock data if no service account configured
    return NextResponse.json({
      services: getMockGCPServices(),
      skus: serviceId ? getMockGCPSKUs(serviceId, query, category) : [],
      source: 'mock',
      message: 'Service account not found. Using sample data.'
    });
  }

  try {
    if (serviceId) {
      // Fetch ALL SKUs for the service by following pagination. GCP services
      // can expose hundreds–thousands of SKUs; previously only the first page
      // (pageSize=50) was ever returned, which is why "not all SKUs" showed.
      const FETCH_PAGE_SIZE = Math.min(Math.max(Number.parseInt(pageSize, 10) || 5000, 1), 5000);
      const MAX_PAGES = 15; // hard cap (~75k SKUs) to bound latency
      const explicitSinglePage = Boolean(pageToken);

      let allSkus: GCPSKU[] = [];
      let nextToken = pageToken;
      let pagesFetched = 0;

      do {
        let url = `${GCP_BILLING_API}/${serviceId}/skus?pageSize=${FETCH_PAGE_SIZE}`;
        if (nextToken) url += `&pageToken=${encodeURIComponent(nextToken)}`;

        const response = await fetch(url, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`GCP API error: ${response.status} - ${errorText}`);
        }

        const data = await response.json();
        allSkus = allSkus.concat((data.skus || []) as GCPSKU[]);
        nextToken = data.nextPageToken || '';
        pagesFetched += 1;

        // If the client explicitly asked for one page, don't loop.
        if (explicitSinglePage) break;
      } while (nextToken && pagesFetched < MAX_PAGES);

      let skus: GCPSKU[] = allSkus;

      // Apply filters across the FULL set (not just the first page).
      if (query) {
        const q = query.toLowerCase();
        skus = skus.filter(sku => 
          sku.description?.toLowerCase().includes(q) ||
          sku.skuId?.toLowerCase().includes(q) ||
          sku.category?.resourceFamily?.toLowerCase().includes(q) ||
          sku.category?.resourceGroup?.toLowerCase().includes(q)
        );
      }
      
      if (category) {
        const c = category.toLowerCase();
        skus = skus.filter(sku => {
          const fam = sku.category?.resourceFamily?.toLowerCase() || '';
          const grp = sku.category?.resourceGroup?.toLowerCase() || '';
          // Lenient match: GCP's resourceFamily strings don't always equal the
          // UI category labels, so accept partial matches on family or group.
          return fam === c || fam.includes(c) || c.includes(fam) || grp.includes(c);
        });
      }
      
      return NextResponse.json({
        skus: skus.map(sku => ({
          id: sku.skuId,
          name: sku.description,
          service: sku.category?.serviceDisplayName || '',
          serviceId: serviceId,
          category: sku.category?.resourceFamily || '',
          resourceGroup: sku.category?.resourceGroup || '',
          usageType: sku.category?.usageType || '',
          regions: sku.serviceRegions || [],
          effectiveDate: sku.pricingInfo?.[0]?.effectiveTime || null,
          pricingSummary: sku.pricingInfo?.[0]?.summary || null,
          pricing: sku.pricingInfo?.[0] ? {
            unit: sku.pricingInfo[0].pricingExpression?.usageUnit || '',
            unitDescription: sku.pricingInfo[0].pricingExpression?.usageUnitDescription || '',
            displayQuantity: sku.pricingInfo[0].pricingExpression?.displayQuantity || 1,
            rates: sku.pricingInfo[0].pricingExpression?.tieredRates?.map(rate => ({
              startAmount: rate.startUsageAmount,
              price: rate.unitPrice ? 
                Number.parseFloat(rate.unitPrice.units || '0') + (rate.unitPrice.nanos || 0) / 1e9 : 0,
              currency: rate.unitPrice?.currencyCode || 'USD'
            })) || []
          } : null
        })),
        nextPageToken: explicitSinglePage ? nextToken : '',
        source: 'live',
        totalCount: skus.length
      });
    } else {
      // Fetch services list
      const response = await fetch(GCP_BILLING_API, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`GCP API error: ${response.status} - ${errorText}`);
      }
      
      const data = await response.json();
      const services: GCPService[] = data.services || [];
      
      return NextResponse.json({
        services: services.map(svc => ({
          id: svc.serviceId,
          name: svc.displayName,
          fullName: svc.name
        })),
        source: 'live',
        totalCount: services.length
      });
    }
  } catch (error) {
    console.error('GCP Billing API error:', error);
    // Fallback to mock data on error
    return NextResponse.json({
      services: getMockGCPServices(),
      skus: serviceId ? getMockGCPSKUs(serviceId, query, category) : [],
      source: 'mock',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}

// Mock GCP services
function getMockGCPServices() {
  return [
    { id: '6F81-5844-456A', name: 'Compute Engine', fullName: 'services/6F81-5844-456A' },
    { id: '95FF-2EF5-5EA1', name: 'Cloud Storage', fullName: 'services/95FF-2EF5-5EA1' },
    { id: '9662-B51E-5089', name: 'Cloud SQL', fullName: 'services/9662-B51E-5089' },
    { id: '24E6-581D-38E5', name: 'BigQuery', fullName: 'services/24E6-581D-38E5' },
    { id: '152E-C115-5142', name: 'Cloud Run', fullName: 'services/152E-C115-5142' },
    { id: 'F17B-412E-CB64', name: 'Cloud Functions', fullName: 'services/F17B-412E-CB64' },
    { id: 'E505-1604-58F8', name: 'Kubernetes Engine', fullName: 'services/E505-1604-58F8' },
    { id: '29E7-DA93-CA13', name: 'Cloud Pub/Sub', fullName: 'services/29E7-DA93-CA13' },
    { id: 'A1E8-BE35-7EBC', name: 'Cloud Spanner', fullName: 'services/A1E8-BE35-7EBC' },
    { id: 'F3A6-D7B7-7C70', name: 'Cloud Dataflow', fullName: 'services/F3A6-D7B7-7C70' },
    { id: 'D97E-AB26-5D95', name: 'Vertex AI', fullName: 'services/D97E-AB26-5D95' },
    { id: '5490-F7B7-8DF6', name: 'Cloud CDN', fullName: 'services/5490-F7B7-8DF6' },
    { id: 'CC63-4B14-B48D', name: 'Cloud Load Balancing', fullName: 'services/CC63-4B14-B48D' },
    { id: '1A39-AF16-F6F5', name: 'Cloud Memorystore', fullName: 'services/1A39-AF16-F6F5' },
    { id: 'CA91-B1B8-A977', name: 'Cloud Filestore', fullName: 'services/CA91-B1B8-A977' },
  ];
}

// Mock GCP SKUs
function getMockGCPSKUs(serviceId: string, query: string, category: string) {
  const allSKUs: Record<string, any[]> = {
    '6F81-5844-456A': [ // Compute Engine
      { id: 'E2-STANDARD-2', name: 'E2 Standard 2 vCPU', service: 'Compute Engine', category: 'Compute', resourceGroup: 'CPU', usageType: 'OnDemand', regions: ['us-central1', 'us-east1', 'europe-west1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.067, currency: 'USD' }] } },
      { id: 'E2-STANDARD-4', name: 'E2 Standard 4 vCPU', service: 'Compute Engine', category: 'Compute', resourceGroup: 'CPU', usageType: 'OnDemand', regions: ['us-central1', 'us-east1', 'europe-west1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.134, currency: 'USD' }] } },
      { id: 'E2-STANDARD-8', name: 'E2 Standard 8 vCPU', service: 'Compute Engine', category: 'Compute', resourceGroup: 'CPU', usageType: 'OnDemand', regions: ['us-central1', 'us-east1', 'europe-west1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.268, currency: 'USD' }] } },
      { id: 'N2-STANDARD-2', name: 'N2 Standard 2 vCPU', service: 'Compute Engine', category: 'Compute', resourceGroup: 'CPU', usageType: 'OnDemand', regions: ['us-central1', 'us-east1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.0971, currency: 'USD' }] } },
      { id: 'N2-STANDARD-4', name: 'N2 Standard 4 vCPU', service: 'Compute Engine', category: 'Compute', resourceGroup: 'CPU', usageType: 'OnDemand', regions: ['us-central1', 'us-east1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.1942, currency: 'USD' }] } },
      { id: 'N2-HIGHMEM-2', name: 'N2 High Memory 2 vCPU', service: 'Compute Engine', category: 'Compute', resourceGroup: 'Memory', usageType: 'OnDemand', regions: ['us-central1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.131, currency: 'USD' }] } },
      { id: 'C2-STANDARD-4', name: 'C2 Compute Optimized 4 vCPU', service: 'Compute Engine', category: 'Compute', resourceGroup: 'CPU', usageType: 'OnDemand', regions: ['us-central1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.209, currency: 'USD' }] } },
      { id: 'A2-HIGHGPU-1G', name: 'A2 GPU Instance 1 GPU', service: 'Compute Engine', category: 'Compute', resourceGroup: 'GPU', usageType: 'OnDemand', regions: ['us-central1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 3.67, currency: 'USD' }] } },
      { id: 'PD-STANDARD', name: 'Standard Persistent Disk', service: 'Compute Engine', category: 'Storage', resourceGroup: 'PDStandard', usageType: 'OnDemand', regions: ['global'], pricing: { unit: 'GiB/month', rates: [{ startAmount: 0, price: 0.04, currency: 'USD' }] } },
      { id: 'PD-SSD', name: 'SSD Persistent Disk', service: 'Compute Engine', category: 'Storage', resourceGroup: 'PDSsd', usageType: 'OnDemand', regions: ['global'], pricing: { unit: 'GiB/month', rates: [{ startAmount: 0, price: 0.17, currency: 'USD' }] } },
    ],
    '95FF-2EF5-5EA1': [ // Cloud Storage
      { id: 'STANDARD-STORAGE', name: 'Standard Storage', service: 'Cloud Storage', category: 'Storage', resourceGroup: 'Standard', usageType: 'OnDemand', regions: ['us', 'eu', 'asia'], pricing: { unit: 'GiB/month', rates: [{ startAmount: 0, price: 0.020, currency: 'USD' }] } },
      { id: 'NEARLINE-STORAGE', name: 'Nearline Storage', service: 'Cloud Storage', category: 'Storage', resourceGroup: 'Nearline', usageType: 'OnDemand', regions: ['us', 'eu', 'asia'], pricing: { unit: 'GiB/month', rates: [{ startAmount: 0, price: 0.010, currency: 'USD' }] } },
      { id: 'COLDLINE-STORAGE', name: 'Coldline Storage', service: 'Cloud Storage', category: 'Storage', resourceGroup: 'Coldline', usageType: 'OnDemand', regions: ['us', 'eu', 'asia'], pricing: { unit: 'GiB/month', rates: [{ startAmount: 0, price: 0.004, currency: 'USD' }] } },
      { id: 'ARCHIVE-STORAGE', name: 'Archive Storage', service: 'Cloud Storage', category: 'Storage', resourceGroup: 'Archive', usageType: 'OnDemand', regions: ['us', 'eu', 'asia'], pricing: { unit: 'GiB/month', rates: [{ startAmount: 0, price: 0.0012, currency: 'USD' }] } },
      { id: 'CLASS-A-OPS', name: 'Class A Operations', service: 'Cloud Storage', category: 'Network', resourceGroup: 'Operations', usageType: 'OnDemand', regions: ['global'], pricing: { unit: '10,000 ops', rates: [{ startAmount: 0, price: 0.05, currency: 'USD' }] } },
      { id: 'CLASS-B-OPS', name: 'Class B Operations', service: 'Cloud Storage', category: 'Network', resourceGroup: 'Operations', usageType: 'OnDemand', regions: ['global'], pricing: { unit: '10,000 ops', rates: [{ startAmount: 0, price: 0.004, currency: 'USD' }] } },
    ],
    '9662-B51E-5089': [ // Cloud SQL
      { id: 'CLOUDSQL-POSTGRES-STANDARD', name: 'Cloud SQL PostgreSQL Standard', service: 'Cloud SQL', category: 'Database', resourceGroup: 'PostgreSQL', usageType: 'OnDemand', regions: ['us-central1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.0150, currency: 'USD' }] } },
      { id: 'CLOUDSQL-MYSQL-STANDARD', name: 'Cloud SQL MySQL Standard', service: 'Cloud SQL', category: 'Database', resourceGroup: 'MySQL', usageType: 'OnDemand', regions: ['us-central1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.0150, currency: 'USD' }] } },
      { id: 'CLOUDSQL-SQLSERVER-STANDARD', name: 'Cloud SQL SQL Server Standard', service: 'Cloud SQL', category: 'Database', resourceGroup: 'SQLServer', usageType: 'OnDemand', regions: ['us-central1'], pricing: { unit: 'hour', rates: [{ startAmount: 0, price: 0.0413, currency: 'USD' }] } },
      { id: 'CLOUDSQL-STORAGE-SSD', name: 'Cloud SQL SSD Storage', service: 'Cloud SQL', category: 'Storage', resourceGroup: 'SSD', usageType: 'OnDemand', regions: ['global'], pricing: { unit: 'GiB/month', rates: [{ startAmount: 0, price: 0.17, currency: 'USD' }] } },
      { id: 'CLOUDSQL-STORAGE-HDD', name: 'Cloud SQL HDD Storage', service: 'Cloud SQL', category: 'Storage', resourceGroup: 'HDD', usageType: 'OnDemand', regions: ['global'], pricing: { unit: 'GiB/month', rates: [{ startAmount: 0, price: 0.09, currency: 'USD' }] } },
    ],
    '24E6-581D-38E5': [ // BigQuery
      { id: 'BIGQUERY-ANALYSIS', name: 'BigQuery Analysis', service: 'BigQuery', category: 'Analytics', resourceGroup: 'Analysis', usageType: 'OnDemand', regions: ['us', 'eu'], pricing: { unit: 'TiB', rates: [{ startAmount: 0, price: 6.25, currency: 'USD' }] } },
      { id: 'BIGQUERY-STORAGE', name: 'BigQuery Active Storage', service: 'BigQuery', category: 'Storage', resourceGroup: 'ActiveStorage', usageType: 'OnDemand', regions: ['us', 'eu'], pricing: { unit: 'GiB/month', rates: [{ startAmount: 0, price: 0.02, currency: 'USD' }] } },
      { id: 'BIGQUERY-STREAMING', name: 'BigQuery Streaming Inserts', service: 'BigQuery', category: 'Analytics', resourceGroup: 'Streaming', usageType: 'OnDemand', regions: ['us', 'eu'], pricing: { unit: '100MiB', rates: [{ startAmount: 0, price: 0.012, currency: 'USD' }] } },
      { id: 'BIGQUERY-SLOTS', name: 'BigQuery Slots', service: 'BigQuery', category: 'Analytics', resourceGroup: 'Slots', usageType: 'Commitment', regions: ['us', 'eu'], pricing: { unit: '100 slots/month', rates: [{ startAmount: 0, price: 2000, currency: 'USD' }] } },
    ],
    '152E-C115-5142': [ // Cloud Run
      { id: 'CLOUDRUN-CPU', name: 'Cloud Run CPU Allocation', service: 'Cloud Run', category: 'Serverless', resourceGroup: 'CPU', usageType: 'OnDemand', regions: ['us-central1'], pricing: { unit: 'vCPU-second', rates: [{ startAmount: 0, price: 0.000024, currency: 'USD' }] } },
      { id: 'CLOUDRUN-MEMORY', name: 'Cloud Run Memory Allocation', service: 'Cloud Run', category: 'Serverless', resourceGroup: 'Memory', usageType: 'OnDemand', regions: ['us-central1'], pricing: { unit: 'GiB-second', rates: [{ startAmount: 0, price: 0.0000025, currency: 'USD' }] } },
      { id: 'CLOUDRUN-REQUESTS', name: 'Cloud Run Requests', service: 'Cloud Run', category: 'Serverless', resourceGroup: 'Requests', usageType: 'OnDemand', regions: ['us-central1'], pricing: { unit: 'million requests', rates: [{ startAmount: 0, price: 0.40, currency: 'USD' }] } },
    ],
  };

  let skus = allSKUs[serviceId] || [];
  
  if (query) {
    const q = query.toLowerCase();
    skus = skus.filter(sku => 
      sku.name?.toLowerCase().includes(q) ||
      sku.id?.toLowerCase().includes(q) ||
      sku.category?.toLowerCase().includes(q)
    );
  }
  
  if (category) {
    skus = skus.filter(sku => sku.category?.toLowerCase() === category.toLowerCase());
  }
  
  return skus;
}
