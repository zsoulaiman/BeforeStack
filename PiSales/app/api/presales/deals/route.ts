import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';

// GET /api/presales/deals - Get all deals for a project
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('project_id');
  const userEmail = searchParams.get('user_email');
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  if (!projectId) {
    return NextResponse.json({ error: 'project_id is required' }, { status: 400 });
  }

  try {
    const result = await db.query(
      `SELECT * FROM deals WHERE project_id = $1 ORDER BY created_at DESC`,
      [projectId]
    );

    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching deals:', error);
    return NextResponse.json({ error: 'Failed to fetch deals' }, { status: 500 });
  }
}

// POST /api/presales/deals - Create a new deal
export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('project_id');
  const userEmail = searchParams.get('user_email');
  const name = searchParams.get('name');
  const clientName = searchParams.get('client_name');
  const value = searchParams.get('value');
  const stage = searchParams.get('stage');
  const description = searchParams.get('description');
  const dueDate = searchParams.get('due_date');
  const priority = searchParams.get('priority');
  const assignedTo = searchParams.get('assigned_to');
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  if (!projectId) {
    return NextResponse.json({ error: 'project_id is required' }, { status: 400 });
  }

  if (!name) {
    return NextResponse.json({ error: 'name is required' }, { status: 400 });
  }

  try {
    // Get client_name from project
    const projectResult = await db.query(
      'SELECT client_name FROM projects WHERE id = $1',
      [projectId]
    );

    if (projectResult.rows.length === 0) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const projectClientName = projectResult.rows[0].client_name;

    // Map stage to uppercase if needed
    const stageUpper = stage ? stage.toUpperCase() : 'SALES';
    const priorityUpper = priority ? priority.toUpperCase() : undefined;

    const result = await db.query(
      `INSERT INTO deals (
        project_id, user_email, name, client_name, value, stage, description, due_date, priority, assigned_to
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9, 'MEDIUM'), $10)
      RETURNING *`,
      [
        projectId,
        userEmail,
        name,
        clientName || projectClientName || 'Client',
        value ? Number.parseFloat(value) : 0,
        stageUpper,
        description || '',
        dueDate || null,
        priorityUpper,
        assignedTo || null
      ]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error('Error creating deal:', error);
    return NextResponse.json({ error: 'Failed to create deal' }, { status: 500 });
  }
}
