import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

// GET - List presales activities (tenant-scoped)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenant_id');
    const userEmail = searchParams.get('user_email');
    const projectId = searchParams.get('project_id');
    const memberEmail = searchParams.get('member_email'); // For manager filtering
    const activityType = searchParams.get('activity_type');
    const dateFrom = searchParams.get('date_from');
    const dateTo = searchParams.get('date_to');
    const limit = Number.parseInt(searchParams.get('limit') || '50', 10);
    const offset = Number.parseInt(searchParams.get('offset') || '0', 10);

    if (!tenantId || !userEmail) {
      return NextResponse.json({ error: 'tenant_id and user_email are required' }, { status: 400 });
    }

    // Verify user belongs to tenant
    const memberCheck = await pool.query(
      `SELECT tu.role FROM tenant_users tu 
       JOIN users u ON u.id::text = tu.user_id::text 
       WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
      [tenantId, userEmail]
    );
    if (memberCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const callerRole = memberCheck.rows[0].role;
    const isManagerOrAbove = ['owner', 'admin', 'manager'].includes(callerRole);

    // Build query with filters
    let query = `SELECT pa.*, p.name as project_name FROM presales_activities pa
                 LEFT JOIN projects p ON p.id = pa.project_id
                 WHERE pa.tenant_id = $1`;
    const params: any[] = [tenantId];
    let paramIdx = 2;

    // Non-managers can only see their own activities
    if (!isManagerOrAbove) {
      query += ` AND pa.user_email = $${paramIdx}`;
      params.push(userEmail);
      paramIdx++;
    } else if (memberEmail) {
      // Managers can filter by specific member
      query += ` AND pa.user_email = $${paramIdx}`;
      params.push(memberEmail);
      paramIdx++;
    }

    if (projectId) {
      query += ` AND pa.project_id = $${paramIdx}`;
      params.push(Number.parseInt(projectId, 10));
      paramIdx++;
    }
    if (activityType) {
      query += ` AND pa.activity_type = $${paramIdx}`;
      params.push(activityType);
      paramIdx++;
    }
    if (dateFrom) {
      query += ` AND pa.activity_date >= $${paramIdx}`;
      params.push(dateFrom);
      paramIdx++;
    }
    if (dateTo) {
      query += ` AND pa.activity_date <= $${paramIdx}`;
      params.push(dateTo);
      paramIdx++;
    }

    query += ` ORDER BY pa.activity_date DESC, pa.created_at DESC LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);

    // Get total count for pagination
    let countQuery = `SELECT COUNT(*) FROM presales_activities pa WHERE pa.tenant_id = $1`;
    const countParams: any[] = [tenantId];
    let countIdx = 2;
    if (!isManagerOrAbove) {
      countQuery += ` AND pa.user_email = $${countIdx}`;
      countParams.push(userEmail);
      countIdx++;
    } else if (memberEmail) {
      countQuery += ` AND pa.user_email = $${countIdx}`;
      countParams.push(memberEmail);
      countIdx++;
    }
    if (projectId) {
      countQuery += ` AND pa.project_id = $${countIdx}`;
      countParams.push(Number.parseInt(projectId, 10));
    }
    const countResult = await pool.query(countQuery, countParams);

    return NextResponse.json({
      activities: result.rows,
      total: Number.parseInt(countResult.rows[0].count, 10),
      limit,
      offset,
      caller_role: callerRole,
    });
  } catch (error: any) {
    console.error('Error fetching presales activities:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create a new presales activity
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { tenant_id, project_id, deal_id, user_email, user_name, activity_type, title, description, hours_spent, outcome, status, tags, activity_date } = body;

    if (!tenant_id || !user_email || !activity_type || !title) {
      return NextResponse.json({ error: 'tenant_id, user_email, activity_type, and title are required' }, { status: 400 });
    }

    // Verify user belongs to tenant
    const memberCheck = await pool.query(
      `SELECT tu.role FROM tenant_users tu 
       JOIN users u ON u.id::text = tu.user_id::text 
       WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
      [tenant_id, user_email]
    );
    if (memberCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const result = await pool.query(
      `INSERT INTO presales_activities (tenant_id, project_id, deal_id, user_email, user_name, activity_type, title, description, hours_spent, outcome, status, tags, activity_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        tenant_id,
        project_id || null,
        deal_id || null,
        user_email,
        user_name || null,
        activity_type,
        title,
        description || null,
        hours_spent || 0,
        outcome || null,
        status || 'completed',
        tags || [],
        activity_date || new Date().toISOString().split('T')[0],
      ]
    );

    // Update last_active_at for the user
    try {
      await pool.query(
        `UPDATE tenant_users SET last_active_at = NOW() WHERE tenant_id = $1 AND user_id = (SELECT id::text FROM users WHERE email = $2 LIMIT 1)`,
        [tenant_id, user_email]
      );
    } catch {}

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error: any) {
    console.error('Error creating presales activity:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PATCH - Update a presales activity
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, user_email, tenant_id, ...updates } = body;

    if (!id || !user_email || !tenant_id) {
      return NextResponse.json({ error: 'id, user_email, and tenant_id are required' }, { status: 400 });
    }

    // Verify ownership or manager role
    const memberCheck = await pool.query(
      `SELECT tu.role FROM tenant_users tu 
       JOIN users u ON u.id::text = tu.user_id::text 
       WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
      [tenant_id, user_email]
    );
    if (memberCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const callerRole = memberCheck.rows[0].role;
    const isManagerOrAbove = ['owner', 'admin', 'manager'].includes(callerRole);

    // Check if activity belongs to user or user is manager
    const activity = await pool.query(
      `SELECT user_email FROM presales_activities WHERE id = $1 AND tenant_id = $2`,
      [id, tenant_id]
    );
    if (activity.rows.length === 0) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
    }
    if (activity.rows[0].user_email !== user_email && !isManagerOrAbove) {
      return NextResponse.json({ error: 'Can only edit your own activities' }, { status: 403 });
    }

    const allowedFields = ['title', 'description', 'activity_type', 'hours_spent', 'outcome', 'status', 'tags', 'activity_date'];
    const setClauses: string[] = [];
    const values: any[] = [];
    let idx = 1;
    for (const [key, val] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        setClauses.push(`${key} = $${idx}`);
        values.push(val);
        idx++;
      }
    }
    if (setClauses.length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }
    setClauses.push(`updated_at = NOW()`);
    values.push(id, tenant_id);

    const result = await pool.query(
      `UPDATE presales_activities SET ${setClauses.join(', ')} WHERE id = $${idx} AND tenant_id = $${idx + 1} RETURNING *`,
      values
    );

    return NextResponse.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error updating presales activity:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Delete a presales activity
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const userEmail = searchParams.get('user_email');
    const tenantId = searchParams.get('tenant_id');

    if (!id || !userEmail || !tenantId) {
      return NextResponse.json({ error: 'id, user_email, and tenant_id are required' }, { status: 400 });
    }

    // Verify membership + role
    const memberCheck = await pool.query(
      `SELECT tu.role FROM tenant_users tu 
       JOIN users u ON u.id::text = tu.user_id::text 
       WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
      [tenantId, userEmail]
    );
    if (memberCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const callerRole = memberCheck.rows[0].role;
    const isManagerOrAbove = ['owner', 'admin', 'manager'].includes(callerRole);

    // Check ownership
    const activity = await pool.query(
      `SELECT user_email FROM presales_activities WHERE id = $1 AND tenant_id = $2`,
      [Number.parseInt(id, 10), tenantId]
    );
    if (activity.rows.length === 0) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
    }
    if (activity.rows[0].user_email !== userEmail && !isManagerOrAbove) {
      return NextResponse.json({ error: 'Can only delete your own activities' }, { status: 403 });
    }

    await pool.query(`DELETE FROM presales_activities WHERE id = $1 AND tenant_id = $2`, [Number.parseInt(id, 10), tenantId]);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting presales activity:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
