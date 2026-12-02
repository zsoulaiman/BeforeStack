/**
 * Roles API Routes
 * GET /api/roles - List roles (system + tenant custom)
 * POST /api/roles - Create custom role
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';

// Helper to get user from request
function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

// GET - List roles
export async function GET(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  if (!tenantId) {
    return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
  }

  try {
    const client = await platformPool.connect();
    
    try {
      // Get system roles and tenant custom roles
      const result = await client.query(
        `SELECT r.*, 
                (SELECT COUNT(*) FROM user_roles WHERE role_id = r.id AND tenant_id = $1) as user_count,
                (SELECT array_agg(p.name) FROM role_permissions rp 
                 INNER JOIN permissions p ON rp.permission_id = p.id 
                 WHERE rp.role_id = r.id) as permissions
         FROM roles r
         WHERE r.tenant_id IS NULL OR r.tenant_id = $1
         ORDER BY r.is_system_role DESC, r.priority DESC, r.name`,
        [tenantId]
      );

      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing roles:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create custom role
export async function POST(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { tenant_id, name, description, permissions = [], priority = 50 } = body;

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!name) {
      return NextResponse.json({ error: 'Role name is required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      await client.query('BEGIN');

      // Get user ID and check permissions
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const userId = userResult.rows[0].id;

      // Check if user has permission to manage roles
      const permCheck = await client.query(
        `SELECT 1 FROM user_roles ur
         INNER JOIN role_permissions rp ON ur.role_id = rp.role_id
         INNER JOIN permissions p ON rp.permission_id = p.id
         WHERE ur.user_id = $1 AND ur.tenant_id = $2 
         AND p.name IN ('users.manage_roles', 'tenant.admin')
         LIMIT 1`,
        [userId, tenant_id]
      );

      if (permCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
      }

      // Create role
      const roleResult = await client.query(
        `INSERT INTO roles (tenant_id, name, description, is_system_role, priority)
         VALUES ($1, $2, $3, FALSE, $4)
         RETURNING *`,
        [tenant_id, name, description, priority]
      );

      const role = roleResult.rows[0];

      // Assign permissions to role
      if (permissions.length > 0) {
        for (const permName of permissions) {
          await client.query(
            `INSERT INTO role_permissions (role_id, permission_id)
             SELECT $1, id FROM permissions WHERE name = $2
             ON CONFLICT (role_id, permission_id) DO NOTHING`,
            [role.id, permName]
          );
        }
      }

      await client.query('COMMIT');

      // Fetch role with permissions
      const finalResult = await client.query(
        `SELECT r.*, 
                (SELECT array_agg(p.name) FROM role_permissions rp 
                 INNER JOIN permissions p ON rp.permission_id = p.id 
                 WHERE rp.role_id = r.id) as permissions
         FROM roles r WHERE r.id = $1`,
        [role.id]
      );

      return NextResponse.json(finalResult.rows[0], { status: 201 });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error creating role:', error);
    
    if (error.code === '23505') {
      return NextResponse.json({ error: 'Role with this name already exists' }, { status: 409 });
    }
    
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
