/**
 * User Roles API Routes
 * GET /api/users/:id/roles - Get user's roles
 * POST /api/users/:id/roles - Assign role to user
 * DELETE /api/users/:id/roles - Remove role from user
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

// GET - Get user's roles in tenant
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: targetUserId } = await params;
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
      const result = await client.query(
        `SELECT ur.*, r.name as role_name, r.description as role_description, 
                r.is_system_role, r.priority,
                assigner.email as assigned_by_email, assigner.name as assigned_by_name
         FROM user_roles ur
         INNER JOIN roles r ON ur.role_id = r.id
         LEFT JOIN users assigner ON ur.assigned_by = assigner.id
         WHERE ur.user_id = $1 AND ur.tenant_id = $2
         AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
         ORDER BY r.priority DESC`,
        [targetUserId, tenantId]
      );

      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error getting user roles:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Assign role to user
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: targetUserId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { role_id, tenant_id, expires_at } = body;

    if (!role_id || !tenant_id) {
      return NextResponse.json({ error: 'role_id and tenant_id are required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      // Get requesting user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const requestingUserId = userResult.rows[0].id;

      // Check if requesting user has permission to manage roles
      const permCheck = await client.query(
        `SELECT 1 FROM user_roles ur
         INNER JOIN role_permissions rp ON ur.role_id = rp.role_id
         INNER JOIN permissions p ON rp.permission_id = p.id
         WHERE ur.user_id = $1 AND ur.tenant_id = $2 
         AND p.name IN ('users.manage_roles', 'tenant.admin')
         LIMIT 1`,
        [requestingUserId, tenant_id]
      );

      if (permCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
      }

      // Check if role exists
      const roleCheck = await client.query(
        `SELECT * FROM roles WHERE id = $1 AND (tenant_id IS NULL OR tenant_id = $2)`,
        [role_id, tenant_id]
      );

      if (roleCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Role not found' }, { status: 404 });
      }

      // Assign role
      const result = await client.query(
        `INSERT INTO user_roles (user_id, role_id, tenant_id, assigned_by, expires_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, role_id, tenant_id) 
         DO UPDATE SET assigned_by = $4, assigned_at = NOW(), expires_at = $5
         RETURNING *`,
        [targetUserId, role_id, tenant_id, requestingUserId, expires_at || null]
      );

      return NextResponse.json(result.rows[0], { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error assigning role:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Remove role from user
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: targetUserId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const roleId = url.searchParams.get('role_id');
    const tenantId = url.searchParams.get('tenant_id');

    if (!roleId || !tenantId) {
      return NextResponse.json({ error: 'role_id and tenant_id are required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      // Get requesting user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const requestingUserId = userResult.rows[0].id;

      // Check if requesting user has permission to manage roles
      const permCheck = await client.query(
        `SELECT 1 FROM user_roles ur
         INNER JOIN role_permissions rp ON ur.role_id = rp.role_id
         INNER JOIN permissions p ON rp.permission_id = p.id
         WHERE ur.user_id = $1 AND ur.tenant_id = $2 
         AND p.name IN ('users.manage_roles', 'tenant.admin')
         LIMIT 1`,
        [requestingUserId, tenantId]
      );

      if (permCheck.rows.length === 0) {
        return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
      }

      // Remove role
      await client.query(
        `DELETE FROM user_roles WHERE user_id = $1 AND role_id = $2 AND tenant_id = $3`,
        [targetUserId, roleId, tenantId]
      );

      return NextResponse.json({ success: true, message: 'Role removed from user' });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error removing role:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
