import { NextRequest, NextResponse } from 'next/server';
import { platformPool, enterprisePool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

function getDb(platform: string) {
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

// GET /api/designer/architectures/[archId]/versions - Get all versions for an architecture
export async function GET(
  request: NextRequest,
  { params }: { params: { archId: string } }
) {
  const { searchParams } = new URL(request.url);
  const archId = params.archId;
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = getDb(platform);

  const requestedEmail = searchParams.get('user_email');

  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const userEmail = auth.email;

  try {
    // First check if user has access to this architecture
    const archCheck = await db.query(
      `SELECT da.* FROM designer_architectures da
       LEFT JOIN projects p ON da.project_id = p.id
       WHERE da.id = $1 AND (da.user_email = $2 OR p.user_email = $2 OR p.architects LIKE $3)`,
      [archId, userEmail, `%${userEmail}%`]
    );

    if (archCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Architecture not found or access denied' }, { status: 404 });
    }

    // Fetch all versions for this architecture
    const versionsResult = await db.query(
      `SELECT * FROM designer_architecture_versions 
       WHERE architecture_id = $1 
       ORDER BY created_at DESC`,
      [archId]
    );

    return NextResponse.json(versionsResult.rows);
  } catch (error) {
    console.error('Error fetching architecture versions:', error);
    return NextResponse.json({ error: 'Failed to fetch versions' }, { status: 500 });
  }
}

// POST /api/designer/architectures/[archId]/versions - Create a new version (snapshot)
export async function POST(
  request: NextRequest,
  { params }: { params: { archId: string } }
) {
  const { searchParams } = new URL(request.url);
  const archId = params.archId;
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = getDb(platform);

  const requestedEmail = searchParams.get('user_email');

  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const userEmail = auth.email;

  try {
    // Check if user has access to this architecture
    const archCheck = await db.query(
      `SELECT da.* FROM designer_architectures da
       LEFT JOIN projects p ON da.project_id = p.id
       WHERE da.id = $1 AND (da.user_email = $2 OR p.user_email = $2 OR p.architects LIKE $3)`,
      [archId, userEmail, `%${userEmail}%`]
    );

    if (archCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Architecture not found or access denied' }, { status: 404 });
    }

    const arch = archCheck.rows[0];

    // Get the current max version number
    const maxVersionResult = await db.query(
      `SELECT COALESCE(MAX(version_number), 0) as max_version 
       FROM designer_architecture_versions 
       WHERE architecture_id = $1`,
      [archId]
    );
    const nextVersion = (maxVersionResult.rows[0]?.max_version || 0) + 1;

    // Create a new version snapshot
    const result = await db.query(
      `INSERT INTO designer_architecture_versions (
        architecture_id, version_number, shapes, connections, created_by
      ) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)
      RETURNING *`,
      [
        archId,
        nextVersion,
        JSON.stringify(arch.shapes || []),
        JSON.stringify(arch.connections || []),
        userEmail
      ]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error('Error creating architecture version:', error);
    return NextResponse.json({ error: 'Failed to create version' }, { status: 500 });
  }
}
