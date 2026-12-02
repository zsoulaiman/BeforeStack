/**
 * Single Role API Routes
 * GET /api/roles/:id - Get role details
 * PUT /api/roles/:id - Update role
 * DELETE /api/roles/:id - Delete role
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

// GET - Get role details
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: roleId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const client = await platformPool.connect();
    
    try {
      const result = await client.query(
        `SELECT r.*, 
                (SELECT array_agg(p.name) FROM role_permissions rp 
                 INNER JOIN permissions p ON rp.permission_id = p.id 
                 WHERE rp.role_id = r.id) as permissions,
                (SELECT COUNT(*) FROM user_roles WHERE role_id = r.id) as user_count
         FROM roles r WHERE r.id = $1`,
        [roleId]
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Role not found' }, { status: 404 });
      }

      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error getting role:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT - Update role
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: roleId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name, description, permissions, priority } = body;
    const url = new URL(request.url);
    const tenantId = url.searchParams.get('tenant_id');

    if (!tenantId) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      // Check if role exists and is not a system role
      const roleCheck = await client.query(
        `SELECT * FROM roles WHERE id = $1`,
        [roleId]
      );

      if (roleCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Role not found' }, { status: 404 });
      }

      if (roleCheck.rows[0].is_system_role) {
        return NextResponse.json({ error: 'Cannot modify system roles' }, { status: 403 });
      }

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
        [userId, tenantId]
      );

      if (permCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
      }

      await client.query('BEGIN');

      // Update role
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (name !== undefined) {
        updates.push(`name = $${paramIndex++}`);
        values.push(name);
      }
      if (description !== undefined) {
        updates.push(`description = $${paramIndex++}`);
        values.push(description);
      }
      if (priority !== undefined) {
        updates.push(`priority = $${paramIndex++}`);
        values.push(priority);
      }

      if (updates.length > 0) {
        updates.push(`updated_at = NOW()`);
        values.push(roleId);
        
        await client.query(
          `UPDATE roles SET ${updates.join(', ')} WHERE id = $${paramIndex}`,
          values
        );
      }

      // Update permissions if provided
      if (permissions !== undefined) {
        // Remove existing permissions
        await client.query(
          `DELETE FROM role_permissions WHERE role_id = $1`,
          [roleId]
        );

        // Add new permissions
        for (const permName of permissions) {
          await client.query(
            `INSERT INTO role_permissions (role_id, permission_id)
             SELECT $1, id FROM permissions WHERE name = $2
             ON CONFLICT (role_id, permission_id) DO NOTHING`,
            [roleId, permName]
          );
        }
      }

      await client.query('COMMIT');

      // Fetch updated role
      const result = await client.query(
        `SELECT r.*, 
                (SELECT array_agg(p.name) FROM role_permissions rp 
                 INNER JOIN permissions p ON rp.permission_id = p.id 
                 WHERE rp.role_id = r.id) as permissions
         FROM roles r WHERE r.id = $1`,
        [roleId]
      );

      return NextResponse.json(result.rows[0]);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error updating role:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Delete role
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: roleId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const tenantId = url.searchParams.get('tenant_id');

    if (!tenantId) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      // Check if role exists and is not a system role
      const roleCheck = await client.query(
        `SELECT * FROM roles WHERE id = $1`,
        [roleId]
      );

      if (roleCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Role not found' }, { status: 404 });
      }

      if (roleCheck.rows[0].is_system_role) {
        return NextResponse.json({ error: 'Cannot delete system roles' }, { status: 403 });
      }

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
        [userId, tenantId]
      );

      if (permCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
      }

      // Check if role is in use
      const usageCheck = await client.query(
        `SELECT COUNT(*) as count FROM user_roles WHERE role_id = $1`,
        [roleId]
      );

      if (Number.parseInt(usageCheck.rows[0].count) > 0) {
        return NextResponse.json({ 
          error: 'Cannot delete role that is assigned to users. Remove assignments first.' 
        }, { status: 400 });
      }

      // Delete role (cascades to role_permissions)
      await client.query(`DELETE FROM roles WHERE id = $1`, [roleId]);

      return NextResponse.json({ success: true, message: 'Role deleted' });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error deleting role:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
