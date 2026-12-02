import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { Storage } from '@google-cloud/storage';
import { google } from 'googleapis';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { getAuthFromRequest } from '@/lib/auth/middleware';

// GET /api/projects/[id]/cloud-services - Fetch real GCP services using service account from GCS
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const projectId = params.id;
  const { searchParams } = new URL(request.url);
  const forceSync = searchParams.get('sync') === 'true';
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

  try {
    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get project with service account path from database
    const projectResult = await db.query(
      'SELECT id, name, service_account_path, service_account_loaded, gcp_project_id FROM projects WHERE id = $1',
      [projectId]
    );

    if (projectResult.rows.length === 0) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const project = projectResult.rows[0];

    try {
      const accessRes = await db.query(
        `SELECT 1
         FROM projects p
         WHERE p.id = $1
           AND (
             p.user_email = $2
             OR p.architects ILIKE '%' || $2 || '%'
             OR ($3::text IS NOT NULL AND p.tenant_id = $3)
           )
         LIMIT 1`,
        [projectId, auth.email, auth.tenantId]
      );
      if (accessRes.rows.length === 0) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!project.service_account_loaded || !project.service_account_path) {
      return NextResponse.json({ 
        error: 'Service account not configured. Please upload a service account JSON file.',
        services: [],
        totalMonthlyCost: 0,
        lastSynced: null
      }, { status: 400 });
    }

    // Check if we have cached results and don't need to sync
    if (!forceSync) {
      const cachedResult = await db.query(
        'SELECT services, total_monthly_cost, last_synced, gcp_project_id FROM project_cloud_services WHERE project_id = $1 ORDER BY last_synced DESC LIMIT 1',
        [projectId]
      );
      
      if (cachedResult.rows.length > 0) {
        const cached = cachedResult.rows[0];
        console.log(`Returning cached cloud services for project ${projectId}`);
        return NextResponse.json({
          services: cached.services || [],
          totalMonthlyCost: Number.parseFloat(cached.total_monthly_cost) || 0,
          lastSynced: cached.last_synced,
          provider: 'gcp',
          gcpProjectId: cached.gcp_project_id,
          cached: true
        });
      }

      return NextResponse.json({
        services: [],
        totalMonthlyCost: 0,
        lastSynced: null,
        provider: 'gcp',
        gcpProjectId: project.gcp_project_id,
        cached: false,
        needsSync: true
      });
    }

    // Download service account from GCS
    const gcsUrl = project.service_account_path;
    console.log(`Downloading service account from: ${gcsUrl}`);

    // Parse GCS URL: gs://bucket/path
    const gcsMatch = gcsUrl.match(/^gs:\/\/([^\/]+)\/(.+)$/);
    if (!gcsMatch) {
      return NextResponse.json({ error: 'Invalid service account path in database' }, { status: 500 });
    }

    const [, bucketName, gcsPath] = gcsMatch;

    // Use platform service account to access GCS
    const storage = new Storage({
      keyFilename: process.env.GCS_SERVICE_ACCOUNT_PATH || '/app/mistio-account.json'
    });

    const bucket = storage.bucket(bucketName);
    const gcsFile = bucket.file(gcsPath);

    // Download to temp file
    const tempDir = os.tmpdir();
    const tempFilePath = path.join(tempDir, `sa_${projectId}_${Date.now()}.json`);
    
    await gcsFile.download({ destination: tempFilePath });
    console.log(`Service account downloaded to: ${tempFilePath}`);

    // Read and parse the service account
    const saContent = fs.readFileSync(tempFilePath, 'utf8');
    const saJson = JSON.parse(saContent);
    const gcpProjectId = saJson.project_id;

    // Authenticate with the downloaded service account
    const googleAuth = new google.auth.GoogleAuth({
      keyFile: tempFilePath,
      scopes: ['https://www.googleapis.com/auth/cloud-platform']
    });

    const authClient = await googleAuth.getClient();
    
    // Fetch GCP resources
    const services: any[] = [];

    // Compute Engine instances with detailed metadata
    try {
      const compute = google.compute({ version: 'v1', auth: authClient as any });
      const zonesRes = await compute.zones.list({ project: gcpProjectId });
      
      // Get machine types for CPU/RAM info
      const machineTypeCache: Record<string, any> = {};
      
      for (const zone of zonesRes.data.items || []) {
        const instancesRes = await compute.instances.list({ 
          project: gcpProjectId, 
          zone: zone.name! 
        });
        
        for (const instance of instancesRes.data.items || []) {
          // Get machine type details for CPU and RAM
          const machineTypeName = instance.machineType?.split('/').pop() || '';
          let cpus = 0;
          let ramGb = 0;
          
          if (machineTypeName && !machineTypeCache[machineTypeName]) {
            try {
              const mtRes = await compute.machineTypes.get({
                project: gcpProjectId,
                zone: zone.name!,
                machineType: machineTypeName
              });
              machineTypeCache[machineTypeName] = mtRes.data;
            } catch {}
          }
          
          if (machineTypeCache[machineTypeName]) {
            cpus = machineTypeCache[machineTypeName].guestCpus || 0;
            ramGb = Math.round((machineTypeCache[machineTypeName].memoryMb || 0) / 1024);
          }
          
          // Calculate disk size from attached disks
          let totalDiskGb = 0;
          for (const disk of instance.disks || []) {
            if (disk.diskSizeGb) {
              totalDiskGb += Number.parseInt(disk.diskSizeGb);
            }
          }
          
          services.push({
            id: instance.id,
            name: instance.name,
            type: 'compute',
            serviceType: 'Compute Engine',
            region: zone.name?.toLowerCase() || 'unknown',
            status: instance.status?.toLowerCase() || 'unknown',
            monthlyCost: null,
            resources: {
              machineType: machineTypeName,
              cpus: cpus,
              ramGb: ramGb,
              diskGb: totalDiskGb,
              labels: instance.labels || {}
            }
          });
        }
      }
    } catch (e: any) {
      console.log('Compute Engine error:', e.message);
    }

    // Cloud Storage buckets
    try {
      const storageApi = google.storage({ version: 'v1', auth: authClient as any });
      const bucketsRes = await storageApi.buckets.list({ project: gcpProjectId });
      
      for (const bucket of bucketsRes.data.items || []) {
        services.push({
          id: bucket.id,
          name: bucket.name,
          type: 'storage',
          serviceType: 'Cloud Storage',
          region: bucket.location?.toLowerCase() || 'unknown',
          status: 'active',
          monthlyCost: null,
          resources: {
            storageClass: bucket.storageClass,
            labels: bucket.labels || {}
          }
        });
      }
    } catch (e: any) {
      console.log('Cloud Storage error:', e.message);
    }

    // Cloud SQL instances
    try {
      const sqladmin = google.sqladmin({ version: 'v1', auth: authClient as any });
      const sqlRes = await sqladmin.instances.list({ project: gcpProjectId });
      
      for (const instance of sqlRes.data.items || []) {
        services.push({
          id: instance.name,
          name: instance.name,
          type: 'database',
          serviceType: 'Cloud SQL',
          region: instance.region?.toLowerCase() || 'unknown',
          status: instance.state?.toLowerCase() || 'unknown',
          monthlyCost: null,
          resources: {
            databaseVersion: instance.databaseVersion,
            tier: instance.settings?.tier
          }
        });
      }
    } catch (e: any) {
      console.log('Cloud SQL error:', e.message);
    }

    // Clean up temp file
    try {
      fs.unlinkSync(tempFilePath);
    } catch {}

    console.log(`Found ${services.length} services`);

    const lastSynced = new Date().toISOString();

    // Save results to database for caching
    try {
      // Check if record exists
      const existingRecord = await db.query(
        'SELECT id FROM project_cloud_services WHERE project_id = $1',
        [projectId]
      );

      if (existingRecord.rows.length > 0) {
        // Update existing record
        await db.query(
          `UPDATE project_cloud_services 
           SET services = $2, total_monthly_cost = $3, last_synced = $4, gcp_project_id = $5, updated_at = NOW()
           WHERE project_id = $1`,
          [projectId, JSON.stringify(services), 0, lastSynced, gcpProjectId]
        );
      } else {
        // Insert new record
        await db.query(
          `INSERT INTO project_cloud_services (project_id, services, total_monthly_cost, last_synced, gcp_project_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [projectId, JSON.stringify(services), 0, lastSynced, gcpProjectId]
        );
      }
      console.log(`Saved cloud services to database for project ${projectId}`);
    } catch (dbError: any) {
      console.error('Error saving cloud services to database:', dbError.message);
    }

    return NextResponse.json({
      services,
      totalMonthlyCost: null,
      lastSynced,
      provider: 'gcp',
      gcpProjectId,
      cached: false
    });
  } catch (error: any) {
    console.error('Error fetching cloud services:', error);
    return NextResponse.json({ 
      error: error.message || 'Failed to fetch cloud services',
      services: [],
      totalMonthlyCost: null,
      lastSynced: null
    }, { status: 500 });
  }
}
