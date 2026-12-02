import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool } from '@/lib/database/enterprise-db';

// GET - Fetch user's tab permissions
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const organizationId = searchParams.get('organization_id');
  const tenantId = searchParams.get('tenant_id');

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email required' }, { status: 400 });
  }

  try {
    const client = await enterprisePool.connect();
    try {
      // First, get the user ID
      const userResult = await client.query(
        'SELECT id FROM users WHERE email = $1',
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        // User not found, return default viewer permissions
        return NextResponse.json({
          role: 'VIEWER',
          tab_permissions: null, // Will use defaults on client
        });
      }

      const userId = userResult.rows[0].id;

      // Get organization membership and permissions
      if (organizationId) {
        const memberResult = await client.query(`
          SELECT role, permissions
          FROM organization_members
          WHERE organization_id = $1 AND user_id = $2
        `, [organizationId, userId]);

        if (memberResult.rows.length > 0) {
          const member = memberResult.rows[0];
          return NextResponse.json({
            role: member.role,
            tab_permissions: member.permissions || null,
          });
        }
      }

      // If no organization membership, check tenant-level roles
      if (tenantId) {
        const roleResult = await client.query(`
          SELECT r.name as role_name, r.priority
          FROM user_roles ur
          JOIN roles r ON ur.role_id = r.id
          WHERE ur.user_id = $1 AND ur.tenant_id = $2
          AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
          ORDER BY r.priority DESC
          LIMIT 1
        `, [userId, tenantId]);

        if (roleResult.rows.length > 0) {
          const roleName = roleResult.rows[0].role_name;
          // Map system role names to our role types
          const roleMapping: Record<string, string> = {
            'Super Admin': 'OWNER',
            'Admin': 'ADMIN',
            'Manager': 'ADMIN',
            'Editor': 'EDITOR',
            'Viewer': 'VIEWER',
            'Approver': 'EDITOR',
          };
          
          return NextResponse.json({
            role: roleMapping[roleName] || 'VIEWER',
            tab_permissions: null, // Will use role-based defaults
          });
        }
      }

      // Default response for users with no specific permissions
      return NextResponse.json({
        role: 'VIEWER',
        tab_permissions: null,
      });

    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error fetching user permissions:', error);
    // On database error, return permissive defaults for enterprise users
    return NextResponse.json({
      role: 'ADMIN',
      tab_permissions: null,
    });
  }
}

// PUT - Update user's tab permissions
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { user_id, organization_id, tab_permissions } = body;

    if (!user_id || !organization_id) {
      return NextResponse.json({ error: 'user_id and organization_id required' }, { status: 400 });
    }

    const client = await enterprisePool.connect();
    try {
      const result = await client.query(`
        UPDATE organization_members
        SET permissions = $1
        WHERE user_id = $2 AND organization_id = $3
        RETURNING *
      `, [JSON.stringify(tab_permissions), user_id, organization_id]);

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Member not found' }, { status: 404 });
      }

      return NextResponse.json({ success: true, member: result.rows[0] });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error updating user permissions:', error);
    return NextResponse.json({ error: 'Failed to update permissions' }, { status: 500 });
  }
}
