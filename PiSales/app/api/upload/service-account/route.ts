import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { Storage } from '@google-cloud/storage';
import { getAuthFromRequest } from '@/lib/auth/middleware';

export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('project_id');
  const platform = searchParams.get('platform') || 'custom_platform';
  if (platform !== 'custom_platform' && platform !== 'enterprise_platform') {
    return NextResponse.json({ error: 'Invalid platform' }, { status: 400 });
  }

  const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!projectId) {
    return NextResponse.json({ error: 'project_id is required' }, { status: 400 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (typeof file.size === 'number' && file.size > 128 * 1024) {
      return NextResponse.json({ error: 'File too large' }, { status: 413 });
    }

    // Validate it's a JSON file
    if (!file.name.endsWith('.json')) {
      return NextResponse.json({ error: 'File must be a JSON file' }, { status: 400 });
    }

    // Read file content
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    
    // Validate JSON content
    let gcpProjectId = '';
    try {
      const content = JSON.parse(buffer.toString());
      // Basic validation for GCP service account structure
      if (!content.type || !content.project_id || !content.private_key) {
        return NextResponse.json({ error: 'Invalid service account JSON structure' }, { status: 400 });
      }
      gcpProjectId = content.project_id;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON file' }, { status: 400 });
    }

    // Get project info to determine the folder path
    const projectResult = await db.query(
      'SELECT id, name, organization_id FROM projects WHERE id = $1',
      [projectId]
    );
    
    if (projectResult.rows.length === 0) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const project = projectResult.rows[0];
    const orgId = project.organization_id;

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

    // Upload to GCS bucket in project folder
    const bucketName = (platform === 'enterprise_platform'
      ? (process.env.GCS_ENTERPRISE_BUCKET || 'enterprise_platform')
      : (process.env.GCS_PLATFORM_BUCKET || 'custom_platform'));
    const gcsPath = `organizations/${orgId}/projects/${projectId}/service-account.json`;
    
    const storage = new Storage({
      keyFilename: process.env.GCS_SERVICE_ACCOUNT_PATH || '/app/mistio-account.json'
    });
    
    const bucket = storage.bucket(bucketName);
    const gcsFile = bucket.file(gcsPath);
    
    await gcsFile.save(buffer, {
      contentType: 'application/json',
      metadata: {
        projectId: projectId,
        gcpProjectId: gcpProjectId,
        uploadedAt: new Date().toISOString()
      }
    });

    const gcsUrl = `gs://${bucketName}/${gcsPath}`;
    console.log(`Service account uploaded to GCS: ${gcsUrl}`);

    // Update project in database with GCS URL
    await db.query(
      `UPDATE projects 
       SET service_account_loaded = true, 
           service_account_path = $2,
           gcp_project_id = $3
       WHERE id = $1`,
      [projectId, gcsUrl, gcpProjectId]
    );

    // Auto-trigger sync in the background (fire and forget)
    const baseUrl = process.env.NEXTAUTH_URL || process.env.VERCEL_URL || 'http://localhost:3000';
    fetch(`${baseUrl}/api/projects/${projectId}/cloud-services?sync=true&platform=${encodeURIComponent(platform)}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    }).then(() => {
      console.log(`Auto-sync triggered for project ${projectId}`);
    }).catch((err) => {
      console.log(`Auto-sync failed for project ${projectId}:`, err.message);
    });

    return NextResponse.json({ 
      success: true, 
      message: 'Service account uploaded to GCS successfully. Sync started in background.',
      path: gcsUrl,
      gcpProjectId,
      syncTriggered: true
    });
  } catch (error) {
    console.error('Error uploading service account:', error);
    return NextResponse.json({ error: 'Failed to upload service account' }, { status: 500 });
  }
}
