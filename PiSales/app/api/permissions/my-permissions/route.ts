/**
 * My Permissions API Route
 * GET /api/permissions/my-permissions - Get current user's permissions in tenant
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
      // Get user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ permissions: [], roles: [] });
      }

      const userId = userResult.rows[0].id;

      // Check if user belongs to tenant
      const membershipResult = await client.query(
        `SELECT role FROM tenant_users 
         WHERE tenant_id = $1 AND user_id = $2 AND status = 'active'`,
        [tenantId, userId]
      );

      if (membershipResult.rows.length === 0) {
        return NextResponse.json({ permissions: [], roles: [] });
      }

      // Get user's roles in this tenant
      const rolesResult = await client.query(
        `SELECT r.name, r.is_system_role
         FROM user_roles ur
         INNER JOIN roles r ON ur.role_id = r.id
         WHERE ur.user_id = $1 AND ur.tenant_id = $2
         AND (ur.expires_at IS NULL OR ur.expires_at > NOW())`,
        [userId, tenantId]
      );

      const roles = rolesResult.rows.map(r => r.name);

      // Get user's permissions in this tenant
      const permissionsResult = await client.query(
        `SELECT DISTINCT p.name
         FROM user_roles ur
         INNER JOIN role_permissions rp ON ur.role_id = rp.role_id
         INNER JOIN permissions p ON rp.permission_id = p.id
         WHERE ur.user_id = $1 AND ur.tenant_id = $2
         AND (ur.expires_at IS NULL OR ur.expires_at > NOW())`,
        [userId, tenantId]
      );

      const permissions = permissionsResult.rows.map(p => p.name);

      return NextResponse.json({
        permissions,
        roles,
        tenant_role: membershipResult.rows[0].role,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error getting user permissions:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
