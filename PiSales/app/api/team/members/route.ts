import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

// GET - List team members for the platform tenant
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenant_id');
    const userEmail = searchParams.get('user_email');

    if (!tenantId || !userEmail) {
      return NextResponse.json({ error: 'tenant_id and user_email are required' }, { status: 400 });
    }

    // Verify caller belongs to tenant
    const callerCheck = await pool.query(
      `SELECT tu.role FROM tenant_users tu
       JOIN users u ON u.id::text = tu.user_id::text
       WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
      [tenantId, userEmail]
    );
    if (callerCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Fetch all members of this tenant with user details
    const result = await pool.query(`
      SELECT 
        tu.id as membership_id,
        tu.user_id,
        tu.role,
        tu.status,
        tu.joined_at,
        tu.last_active_at,
        tu.job_title,
        tu.department,
        u.name,
        u.email,
        u.profile_picture,
        u.phone,
        u.company,
        (SELECT COUNT(*) FROM presales_activities pa WHERE pa.user_email = u.email AND pa.tenant_id = $1) as activity_count,
        (SELECT COALESCE(SUM(pa.hours_spent), 0) FROM presales_activities pa WHERE pa.user_email = u.email AND pa.tenant_id = $1) as total_hours
      FROM tenant_users tu
      JOIN users u ON u.id::text = tu.user_id::text
      WHERE tu.tenant_id = $1 AND tu.status = 'active'
      ORDER BY 
        CASE tu.role
          WHEN 'owner' THEN 1
          WHEN 'admin' THEN 2
          WHEN 'manager' THEN 3
          WHEN 'member' THEN 4
          WHEN 'viewer' THEN 5
          WHEN 'guest' THEN 6
        END,
        tu.joined_at ASC
    `, [tenantId]);

    return NextResponse.json({
      members: result.rows,
      caller_role: callerCheck.rows[0].role,
    });
  } catch (error: any) {
    console.error('Error fetching team members:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Invite a new team member to the tenant
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { tenant_id, email, name, role, invited_by, job_title, department } = body;

    if (!tenant_id || !email || !invited_by) {
      return NextResponse.json({ error: 'tenant_id, email, and invited_by are required' }, { status: 400 });
    }

    // Verify caller is manager or above
    const callerCheck = await pool.query(
      `SELECT tu.role FROM tenant_users tu
       JOIN users u ON u.id::text = tu.user_id::text
       WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
      [tenant_id, invited_by]
    );
    if (callerCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }
    const callerRole = callerCheck.rows[0].role;
    if (!['owner', 'admin', 'manager'].includes(callerRole)) {
      return NextResponse.json({ error: 'Only managers and above can invite members' }, { status: 403 });
    }

    // Check if user exists, create if not
    const userResult = await pool.query('SELECT id, name FROM users WHERE email = $1', [email]);
    let userId: string;

    if (userResult.rows.length === 0) {
      // Create placeholder user
      const newUser = await pool.query(
        `INSERT INTO users (email, name, role, created_at, updated_at)
         VALUES ($1, $2, 'user', NOW(), NOW()) RETURNING id`,
        [email, name || email.split('@')[0]]
      );
      userId = newUser.rows[0].id.toString();
    } else {
      userId = userResult.rows[0].id.toString();
    }

    // Check if already a member
    const existing = await pool.query(
      'SELECT id FROM tenant_users WHERE tenant_id = $1 AND user_id = $2',
      [tenant_id, userId]
    );
    if (existing.rows.length > 0) {
      return NextResponse.json({ error: 'User is already a team member' }, { status: 400 });
    }

    // Add to tenant_users
    const memberResult = await pool.query(
      `INSERT INTO tenant_users (tenant_id, user_id, role, status, joined_at, job_title, department, invited_by)
       VALUES ($1, $2, $3, 'active', NOW(), $4, $5, $6)
       RETURNING *`,
      [tenant_id, userId, role || 'member', job_title || null, department || null, invited_by]
    );

    return NextResponse.json({ success: true, member: memberResult.rows[0] }, { status: 201 });
  } catch (error: any) {
    console.error('Error inviting team member:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT - Update team member role/details
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { tenant_id, membership_id, user_email, role, job_title, department, status } = body;

    if (!tenant_id || !membership_id || !user_email) {
      return NextResponse.json({ error: 'tenant_id, membership_id, and user_email are required' }, { status: 400 });
    }

    // Verify caller is manager or above
    const callerCheck = await pool.query(
      `SELECT tu.role FROM tenant_users tu
       JOIN users u ON u.id::text = tu.user_id::text
       WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
      [tenant_id, user_email]
    );
    if (callerCheck.rows.length === 0 || !['owner', 'admin', 'manager'].includes(callerCheck.rows[0].role)) {
      return NextResponse.json({ error: 'Only managers and above can update members' }, { status: 403 });
    }

    const setClauses: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (role) { setClauses.push(`role = $${idx++}`); values.push(role); }
    if (job_title !== undefined) { setClauses.push(`job_title = $${idx++}`); values.push(job_title); }
    if (department !== undefined) { setClauses.push(`department = $${idx++}`); values.push(department); }
    if (status) { setClauses.push(`status = $${idx++}`); values.push(status); }

    if (setClauses.length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    values.push(membership_id, tenant_id);
    const result = await pool.query(
      `UPDATE tenant_users SET ${setClauses.join(', ')} WHERE id = $${idx} AND tenant_id = $${idx + 1} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, member: result.rows[0] });
  } catch (error: any) {
    console.error('Error updating team member:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Remove team member from tenant
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenant_id');
    const membershipId = searchParams.get('membership_id');
    const userEmail = searchParams.get('user_email');

    if (!tenantId || !membershipId || !userEmail) {
      return NextResponse.json({ error: 'tenant_id, membership_id, and user_email are required' }, { status: 400 });
    }

    // Verify caller is manager or above
    const callerCheck = await pool.query(
      `SELECT tu.role FROM tenant_users tu
       JOIN users u ON u.id::text = tu.user_id::text
       WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
      [tenantId, userEmail]
    );
    if (callerCheck.rows.length === 0 || !['owner', 'admin', 'manager'].includes(callerCheck.rows[0].role)) {
      return NextResponse.json({ error: 'Only managers and above can remove members' }, { status: 403 });
    }

    // Don't allow removing the owner
    const target = await pool.query('SELECT role FROM tenant_users WHERE id = $1 AND tenant_id = $2', [membershipId, tenantId]);
    if (target.rows.length > 0 && target.rows[0].role === 'owner') {
      return NextResponse.json({ error: 'Cannot remove the owner' }, { status: 400 });
    }

    await pool.query('DELETE FROM tenant_users WHERE id = $1 AND tenant_id = $2', [membershipId, tenantId]);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error removing team member:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
