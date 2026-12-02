import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';

// GET /api/organizations/[id] - Get single organization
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
      SELECT o.*, 
        (SELECT COUNT(*) FROM projects p WHERE p.organization_id = o.id) as project_count
      FROM organizations o
      WHERE o.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching organization:', error);
    return NextResponse.json({ error: 'Failed to fetch organization' }, { status: 500 });
  }
}

// PUT /api/organizations/[id] - Update organization
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const platform = searchParams.get('platform') || 'custom_platform';
    const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;
    const body = await request.json();
    const { name, description, logo_url } = body;

    if (!userEmail) {
      return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
    }

    const result = await db.query(`
      UPDATE organizations 
      SET name = COALESCE($1, name),
          description = COALESCE($2, description),
          logo_url = COALESCE($3, logo_url),
          updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `, [name, description, logo_url, id]);

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    // Get project count
    const countResult = await db.query(
      'SELECT COUNT(*) as project_count FROM projects WHERE organization_id = $1',
      [id]
    );

    return NextResponse.json({
      ...result.rows[0],
      project_count: Number.parseInt(countResult.rows[0].project_count)
    });
  } catch (error) {
    console.error('Error updating organization:', error);
    return NextResponse.json({ error: 'Failed to update organization' }, { status: 500 });
  }
}

// DELETE /api/organizations/[id] - Delete organization
export async function DELETE(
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

    // Delete organization (cascades to projects, members, etc.)
    const result = await db.query('DELETE FROM organizations WHERE id = $1 RETURNING id', [id]);

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Organization deleted' });
  } catch (error) {
    console.error('Error deleting organization:', error);
    return NextResponse.json({ error: 'Failed to delete organization' }, { status: 500 });
  }
}
