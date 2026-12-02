import { NextRequest, NextResponse } from 'next/server';
import { platformPool, enterprisePool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

// GET /api/designer/architectures - Get architectures for a user, scoped by project
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const requestedEmail = searchParams.get('user_email');
  const projectId = searchParams.get('project_id');
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const userEmail = auth.email;

  try {
    let query: string;
    let params: any[];

    if (projectId) {
      // Project-scoped: only fetch architectures for this specific project
      query = `SELECT da.* FROM designer_architectures da
               LEFT JOIN projects p ON da.project_id = p.id
               WHERE da.project_id = $1 
               AND (da.user_email = $2 OR p.user_email = $2 OR p.architects ILIKE '%' || $2 || '%')
               ORDER BY da.updated_at DESC`;
      params = [projectId, userEmail];
    } else if (platform === 'public_diana') {
      // For public_diana, return all user's architectures without project scoping
      query = `SELECT * FROM designer_architectures 
               WHERE user_email = $1 AND project_id IS NULL
               ORDER BY updated_at DESC
               LIMIT 50`;
      params = [userEmail];
    } else {
      // No project selected - return empty (enforce project scoping)
      return NextResponse.json([]);
    }

    const result = await db.query(query, params);
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching architectures:', error);
    return NextResponse.json({ error: 'Failed to fetch architectures' }, { status: 500 });
  }
}

// POST /api/designer/architectures - Create a new architecture (requires project_id)
export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const requestedEmail = searchParams.get('user_email');
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const userEmail = auth.email;

  try {
    const body = await request.json();
    const { name, project_id, shapes, connections, tenant_id } = body;

    if (!name) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }

    // For public_diana platform, project_id is not required
    if (!project_id && platform !== 'public_diana') {
      return NextResponse.json({ error: 'project_id is required' }, { status: 400 });
    }

    if (tenant_id && auth.tenantId && tenant_id !== auth.tenantId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const effectiveTenantId = tenant_id || auth.tenantId || null;
    const effectiveProjectId = project_id || null;

    const result = await db.query(
      `INSERT INTO designer_architectures (
        user_email, project_id, tenant_id, name, shapes, connections
      ) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
      RETURNING *`,
      [
        userEmail,
        effectiveProjectId,
        effectiveTenantId,
        name,
        JSON.stringify(shapes || []),
        JSON.stringify(connections || [])
      ]
    );

    const arch = result.rows[0];

    // Log activity
    try {
      await db.query(
        `INSERT INTO activities (
          project_id, user_email, user_name, action_type, action_description, 
          entity_type, entity_id, entity_name
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          project_id,
          userEmail,
          userEmail.split('@')[0],
          'architecture_created',
          `Created architecture "${name}"`,
          'architecture',
          arch.id.toString(),
          name
        ]
      );
    } catch (activityErr) {
      console.error('Error logging activity:', activityErr);
    }

    return NextResponse.json(arch, { status: 201 });
  } catch (error) {
    console.error('Error creating architecture:', error);
    return NextResponse.json({ error: 'Failed to create architecture' }, { status: 500 });
  }
}
