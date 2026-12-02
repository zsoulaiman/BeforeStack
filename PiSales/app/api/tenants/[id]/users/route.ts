/**
 * Tenant Users API Routes
 * GET /api/tenants/:id/users - List tenant users
 * POST /api/tenants/:id/users - Add user to tenant
 * DELETE /api/tenants/:id/users - Remove user from tenant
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

// Check if user has access to tenant
async function checkTenantAccess(
  client: any,
  userId: string,
  tenantId: string,
  requiredRole?: string[]
): Promise<{ hasAccess: boolean; role?: string }> {
  const result = await client.query(
    `SELECT role FROM tenant_users 
     WHERE tenant_id = $1 AND user_id = $2 AND status = 'active'`,
    [tenantId, userId]
  );

  if (result.rows.length === 0) {
    return { hasAccess: false };
  }

  const userRole = result.rows[0].role;

  if (requiredRole && !requiredRole.includes(userRole)) {
    return { hasAccess: false, role: userRole };
  }

  return { hasAccess: true, role: userRole };
}

// GET - List tenant users
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tenantId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const client = await platformPool.connect();
    
    try {
      // Get user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const userId = userResult.rows[0].id;

      // Check access
      const access = await checkTenantAccess(client, userId, tenantId);
      if (!access.hasAccess) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }

      // Get tenant users with user details
      const result = await client.query(
        `SELECT tu.*, u.email, u.name, u.image,
                inviter.email as invited_by_email, inviter.name as invited_by_name
         FROM tenant_users tu
         INNER JOIN users u ON tu.user_id = u.id
         LEFT JOIN users inviter ON tu.invited_by = inviter.id
         WHERE tu.tenant_id = $1
         ORDER BY tu.role, tu.joined_at`,
        [tenantId]
      );

      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing tenant users:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Add user to tenant (direct add, not invitation)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tenantId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { user_id, email, role = 'member' } = body;

    if (!user_id && !email) {
      return NextResponse.json({ error: 'user_id or email is required' }, { status: 400 });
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

      // Check access - only owner and admin can add users
      const access = await checkTenantAccess(client, requestingUserId, tenantId, ['owner', 'admin']);
      if (!access.hasAccess) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }

      // Get target user ID
      let targetUserId = user_id;
      if (!targetUserId && email) {
        const targetUserResult = await client.query(
          `SELECT id FROM users WHERE email = $1`,
          [email]
        );
        if (targetUserResult.rows.length === 0) {
          return NextResponse.json({ error: 'Target user not found' }, { status: 404 });
        }
        targetUserId = targetUserResult.rows[0].id;
      }

      // Validate role
      const validRoles = ['admin', 'manager', 'member', 'viewer', 'guest'];
      if (!validRoles.includes(role)) {
        return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
      }

      // Cannot assign owner role
      if (role === 'owner') {
        return NextResponse.json({ error: 'Cannot assign owner role' }, { status: 400 });
      }

      // Add user to tenant
      const result = await client.query(
        `INSERT INTO tenant_users (tenant_id, user_id, role, invited_by, status)
         VALUES ($1, $2, $3, $4, 'active')
         ON CONFLICT (tenant_id, user_id) 
         DO UPDATE SET role = $3, status = 'active'
         RETURNING *`,
        [tenantId, targetUserId, role, requestingUserId]
      );

      // Assign default role permissions
      const roleResult = await client.query(
        `SELECT id FROM roles WHERE name = $1 AND (tenant_id = $2 OR (tenant_id IS NULL AND is_system_role = TRUE))
         ORDER BY tenant_id DESC NULLS LAST LIMIT 1`,
        [role.charAt(0).toUpperCase() + role.slice(1), tenantId]
      );

      if (roleResult.rows.length > 0) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_id, tenant_id, assigned_by)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, role_id, tenant_id) DO NOTHING`,
          [targetUserId, roleResult.rows[0].id, tenantId, requestingUserId]
        );
      }

      return NextResponse.json(result.rows[0], { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error adding user to tenant:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Remove user from tenant
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tenantId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const targetUserId = url.searchParams.get('user_id');

    if (!targetUserId) {
      return NextResponse.json({ error: 'user_id is required' }, { status: 400 });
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

      // Check access - only owner and admin can remove users
      const access = await checkTenantAccess(client, requestingUserId, tenantId, ['owner', 'admin']);
      if (!access.hasAccess) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }

      // Check target user's role
      const targetAccess = await checkTenantAccess(client, targetUserId, tenantId);
      if (targetAccess.role === 'owner') {
        return NextResponse.json({ error: 'Cannot remove tenant owner' }, { status: 400 });
      }

      // Remove user from tenant
      await client.query(
        `DELETE FROM tenant_users WHERE tenant_id = $1 AND user_id = $2`,
        [tenantId, targetUserId]
      );

      // Remove user roles for this tenant
      await client.query(
        `DELETE FROM user_roles WHERE tenant_id = $1 AND user_id = $2`,
        [tenantId, targetUserId]
      );

      return NextResponse.json({ success: true, message: 'User removed from tenant' });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error removing user from tenant:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
