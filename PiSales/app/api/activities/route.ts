import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

// GET /api/activities - Get activities for a project or deal
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('project_id');
  const dealId = searchParams.get('deal_id');
  const tenantId = searchParams.get('tenant_id');
  const limit = Number.parseInt(searchParams.get('limit') || '20');

  try {
    let query = '';
    let params: any[] = [];

    if (dealId) {
      query = tenantId
        ? `SELECT * FROM activities WHERE deal_id = $1 AND tenant_id = $2 ORDER BY created_at DESC LIMIT $3`
        : `SELECT * FROM activities WHERE deal_id = $1 ORDER BY created_at DESC LIMIT $2`;
      params = tenantId ? [dealId, tenantId, limit] : [dealId, limit];
    } else if (projectId) {
      query = tenantId
        ? `SELECT * FROM activities WHERE project_id = $1 AND tenant_id = $2 ORDER BY created_at DESC LIMIT $3`
        : `SELECT * FROM activities WHERE project_id = $1 ORDER BY created_at DESC LIMIT $2`;
      params = tenantId ? [projectId, tenantId, limit] : [projectId, limit];
    } else {
      return NextResponse.json({ error: 'project_id or deal_id is required' }, { status: 400 });
    }

    const result = await platformPool.query(query, params);
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching activities:', error);
    return NextResponse.json({ error: 'Failed to fetch activities' }, { status: 500 });
  }
}

// POST /api/activities - Log a new activity
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      project_id,
      deal_id,
      user_email,
      user_name,
      action_type,
      action_description,
      entity_type,
      entity_id,
      entity_name,
      metadata
    } = body;

    if (!user_email || !action_type || !action_description) {
      return NextResponse.json({ error: 'user_email, action_type, and action_description are required' }, { status: 400 });
    }

    const result = await platformPool.query(
      `INSERT INTO activities (project_id, deal_id, user_email, user_name, action_type, action_description, entity_type, entity_id, entity_name, metadata, tenant_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [project_id || null, deal_id || null, user_email, user_name || null, action_type, action_description, entity_type || null, entity_id || null, entity_name || null, metadata ? JSON.stringify(metadata) : null, body.tenant_id || null]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error('Error creating activity:', error);
    return NextResponse.json({ error: 'Failed to create activity' }, { status: 500 });
  }
}
