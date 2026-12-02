import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool } from '@/lib/database/enterprise-db';

// GET - Fetch team members for a tenant/organization
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organization_id');
  const tenantId = searchParams.get('tenant_id');

  if (!organizationId && !tenantId) {
    return NextResponse.json({ error: 'organization_id or tenant_id required' }, { status: 400 });
  }

  try {
    const client = await enterprisePool.connect();
    try {
      let result;
      
      if (organizationId) {
        // Get members from organization_members table
        result = await client.query(`
          SELECT 
            om.id,
            om.user_id,
            om.role,
            om.permissions,
            om.joined_at,
            u.name,
            u.email,
            u.profile_picture,
            u.job_title,
            u.department
          FROM organization_members om
          JOIN users u ON om.user_id = u.id
          WHERE om.organization_id = $1
          ORDER BY 
            CASE om.role 
              WHEN 'OWNER' THEN 1 
              WHEN 'ADMIN' THEN 2 
              WHEN 'ARCHITECT' THEN 3 
              WHEN 'MEMBER' THEN 4 
              WHEN 'VIEWER' THEN 5 
            END,
            om.joined_at ASC
        `, [organizationId]);
      } else {
        // Get members using tenant_id from user_roles
        result = await client.query(`
          SELECT 
            ur.id,
            ur.user_id,
            r.name as role,
            ur.assigned_at as joined_at,
            u.name,
            u.email,
            u.profile_picture,
            u.job_title,
            u.department,
            COALESCE(
              (SELECT json_agg(p.name) 
               FROM role_permissions rp 
               JOIN permissions p ON rp.permission_id = p.id 
               WHERE rp.role_id = ur.role_id
              ), '[]'::json
            ) as permissions
          FROM user_roles ur
          JOIN users u ON ur.user_id = u.id
          JOIN roles r ON ur.role_id = r.id
          WHERE ur.tenant_id = $1
          ORDER BY r.priority DESC, ur.assigned_at ASC
        `, [tenantId]);
      }

      return NextResponse.json({ members: result.rows });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error fetching team members:', error);
    return NextResponse.json({ error: 'Failed to fetch team members' }, { status: 500 });
  }
}

// POST - Invite a new team member
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      email, 
      name,
      role, 
      organization_id, 
      tenant_id,
      invited_by,
      tab_permissions 
    } = body;

    if (!email || !organization_id) {
      return NextResponse.json({ error: 'email and organization_id required' }, { status: 400 });
    }

    const client = await enterprisePool.connect();
    try {
      await client.query('BEGIN');

      // Check if user exists or create new
      const userResult = await client.query(
        'SELECT id FROM users WHERE email = $1',
        [email]
      );

      let userId;
      if (userResult.rows.length === 0) {
        // Create new user with pending status
        const newUserResult = await client.query(`
          INSERT INTO users (email, name, role)
          VALUES ($1, $2, 'pending')
          RETURNING id
        `, [email, name || email.split('@')[0]]);
        userId = newUserResult.rows[0].id;
      } else {
        userId = userResult.rows[0].id;
      }

      // Check if already a member
      const existingMember = await client.query(
        'SELECT id FROM organization_members WHERE organization_id = $1 AND user_id = $2',
        [organization_id, userId]
      );

      if (existingMember.rows.length > 0) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'User is already a member' }, { status: 400 });
      }

      // Add to organization_members with permissions
      const memberResult = await client.query(`
        INSERT INTO organization_members (organization_id, user_id, role, permissions)
        VALUES ($1, $2, $3, $4)
        RETURNING id
      `, [organization_id, userId, role || 'VIEWER', JSON.stringify(tab_permissions || {})]);

      // If tenant_id provided, also add to user_roles for RBAC
      if (tenant_id) {
        // Get or create role
        const roleResult = await client.query(
          'SELECT id FROM roles WHERE name = $1 AND (tenant_id = $2 OR tenant_id IS NULL) ORDER BY tenant_id NULLS LAST LIMIT 1',
          [mapRoleToSystemRole(role), tenant_id]
        );

        if (roleResult.rows.length > 0) {
          await client.query(`
            INSERT INTO user_roles (user_id, role_id, tenant_id, assigned_by)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (user_id, role_id, tenant_id) DO NOTHING
          `, [userId, roleResult.rows[0].id, tenant_id, invited_by]);
        }
      }

      await client.query('COMMIT');

      return NextResponse.json({ 
        success: true, 
        member_id: memberResult.rows[0].id,
        user_id: userId 
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error inviting team member:', error);
    return NextResponse.json({ error: 'Failed to invite team member' }, { status: 500 });
  }
}

// PUT - Update team member role/permissions
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { member_id, user_id, organization_id, role, tab_permissions } = body;

    if (!member_id && !user_id) {
      return NextResponse.json({ error: 'member_id or user_id required' }, { status: 400 });
    }

    const client = await enterprisePool.connect();
    try {
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (role) {
        updates.push(`role = $${paramIndex++}`);
        values.push(role);
      }

      if (tab_permissions !== undefined) {
        updates.push(`permissions = $${paramIndex++}`);
        values.push(JSON.stringify(tab_permissions));
      }

      if (updates.length === 0) {
        return NextResponse.json({ error: 'No updates provided' }, { status: 400 });
      }

      let whereClause;
      if (member_id) {
        whereClause = `id = $${paramIndex}`;
        values.push(member_id);
      } else {
        whereClause = `user_id = $${paramIndex} AND organization_id = $${paramIndex + 1}`;
        values.push(user_id, organization_id);
      }

      const result = await client.query(`
        UPDATE organization_members 
        SET ${updates.join(', ')}
        WHERE ${whereClause}
        RETURNING *
      `, values);

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Member not found' }, { status: 404 });
      }

      return NextResponse.json({ success: true, member: result.rows[0] });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error updating team member:', error);
    return NextResponse.json({ error: 'Failed to update team member' }, { status: 500 });
  }
}

// DELETE - Remove team member
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const memberId = searchParams.get('member_id');
  const userId = searchParams.get('user_id');
  const organizationId = searchParams.get('organization_id');

  if (!memberId && !(userId && organizationId)) {
    return NextResponse.json({ error: 'member_id or (user_id and organization_id) required' }, { status: 400 });
  }

  try {
    const client = await enterprisePool.connect();
    try {
      let result;
      if (memberId) {
        result = await client.query(
          'DELETE FROM organization_members WHERE id = $1 RETURNING *',
          [memberId]
        );
      } else {
        result = await client.query(
          'DELETE FROM organization_members WHERE user_id = $1 AND organization_id = $2 RETURNING *',
          [userId, organizationId]
        );
      }

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Member not found' }, { status: 404 });
      }

      return NextResponse.json({ success: true });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error removing team member:', error);
    return NextResponse.json({ error: 'Failed to remove team member' }, { status: 500 });
  }
}

// Helper to map org roles to system roles
function mapRoleToSystemRole(orgRole: string): string {
  const mapping: Record<string, string> = {
    'OWNER': 'Admin',
    'ADMIN': 'Admin',
    'ARCHITECT': 'Editor',
    'MEMBER': 'Editor',
    'VIEWER': 'Viewer'
  };
  return mapping[orgRole] || 'Viewer';
}
