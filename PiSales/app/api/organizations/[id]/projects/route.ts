import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { createProjectFolders, PlatformType } from '@/lib/gcs-storage';

// GET /api/organizations/[id]/projects - List projects for an organization
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const platform = searchParams.get('platform') || 'custom_platform';
    const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

    if (!userEmail) {
      return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
    }

    const result = await db.query(`
      SELECT p.* 
      FROM projects p
      WHERE p.organization_id = $1
      ORDER BY p.created_at DESC
    `, [id]);

    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching projects:', error);
    return NextResponse.json({ error: 'Failed to fetch projects' }, { status: 500 });
  }
}

// POST /api/organizations/[id]/projects - Create a new project
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orgId } = await params;
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const platformParam = searchParams.get('platform');
    const body = await request.json();
    const { 
      name, 
      client_name, 
      provider = 'gcp', 
      purpose, 
      description, 
      icon_url,
      architects,
      platform = 'custom_platform'
    } = body;

    const effectivePlatform = platformParam || platform || 'custom_platform';
    const db = effectivePlatform === 'enterprise_platform' ? enterprisePool : platformPool;

    if (!userEmail) {
      return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
    }

    if (!name) {
      return NextResponse.json({ error: 'Project name is required' }, { status: 400 });
    }

    if (!client_name) {
      return NextResponse.json({ error: 'Client name is required' }, { status: 400 });
    }

    // Verify organization exists and get its name
    const orgResult = await db.query('SELECT name FROM organizations WHERE id = $1', [orgId]);
    if (orgResult.rows.length === 0) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }
    const orgName = orgResult.rows[0].name;

    // Create project
    const result = await db.query(`
      INSERT INTO projects (
        organization_id, user_email, name, client_name, provider, 
        purpose, description, icon_url, architects
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [orgId, userEmail, name, client_name, provider, purpose, description, icon_url, architects]);

    const project = result.rows[0];

    // Create project folders in GCS (files/ and images/)
    const platformType = (effectivePlatform === 'enterprise_platform' ? 'enterprise_platform' : 'custom_platform') as PlatformType;
    
    console.log('=== Calling createProjectFolders ===');
    console.log('userEmail:', userEmail);
    console.log('orgName:', orgName);
    console.log('projectName:', name);
    console.log('platform:', platformType);
    
    const storageResult = await createProjectFolders(userEmail, orgName, name, platformType);
    
    console.log('=== Storage Result ===');
    console.log('success:', storageResult.success);
    console.log('filesPath:', storageResult.filesPath);
    console.log('imagesPath:', storageResult.imagesPath);
    if (storageResult.error) {
      console.log('error:', storageResult.error);
    }
    
    if (!storageResult.success) {
      console.error(`❌ Failed to create GCS folders for project ${name}: ${storageResult.error}`);
    }

    return NextResponse.json({
      ...project,
      filesPath: storageResult.filesPath,
      imagesPath: storageResult.imagesPath,
      storageError: storageResult.error || null
    }, { status: 201 });
  } catch (error) {
    console.error('Error creating project:', error);
    return NextResponse.json({ error: 'Failed to create project' }, { status: 500 });
  }
}
