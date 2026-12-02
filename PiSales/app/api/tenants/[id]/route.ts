/**
 * Single Tenant API Routes
 * GET /api/tenants/:id - Get tenant details
 * PUT /api/tenants/:id - Update tenant
 * DELETE /api/tenants/:id - Delete tenant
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

// GET - Get tenant details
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

      // Get tenant with stats
      const result = await client.query(
        `SELECT t.*,
                (SELECT COUNT(*) FROM tenant_users WHERE tenant_id = t.id AND status = 'active') as user_count,
                (SELECT COUNT(*) FROM organizations WHERE tenant_id = t.id) as org_count,
                (SELECT COUNT(*) FROM projects WHERE tenant_id = t.id) as project_count
         FROM tenants t
         WHERE t.id = $1`,
        [tenantId]
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
      }

      const tenant = result.rows[0];
      tenant.user_role = access.role;

      return NextResponse.json(tenant);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error getting tenant:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT - Update tenant
export async function PUT(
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
    const { name, settings, logo_url, domain, subscription_tier, status } = body;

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

      // Check access - only owner and admin can update
      const access = await checkTenantAccess(client, userId, tenantId, ['owner', 'admin']);
      if (!access.hasAccess) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }

      // Build update query
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (name !== undefined) {
        updates.push(`name = $${paramIndex++}`);
        values.push(name);
      }
      if (settings !== undefined) {
        updates.push(`settings = $${paramIndex++}`);
        values.push(JSON.stringify(settings));
      }
      if (logo_url !== undefined) {
        updates.push(`logo_url = $${paramIndex++}`);
        values.push(logo_url);
      }
      if (domain !== undefined) {
        updates.push(`domain = $${paramIndex++}`);
        values.push(domain);
      }
      if (subscription_tier !== undefined) {
        updates.push(`subscription_tier = $${paramIndex++}`);
        values.push(subscription_tier);
      }
      if (status !== undefined && access.role === 'owner') {
        updates.push(`status = $${paramIndex++}`);
        values.push(status);
      }

      if (updates.length === 0) {
        return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
      }

      updates.push(`updated_at = NOW()`);
      values.push(tenantId);

      const result = await client.query(
        `UPDATE tenants SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
        values
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
      }

      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error updating tenant:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Delete tenant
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

      // Check access - only owner can delete
      const access = await checkTenantAccess(client, userId, tenantId, ['owner']);
      if (!access.hasAccess) {
        return NextResponse.json({ error: 'Only tenant owner can delete' }, { status: 403 });
      }

      // Soft delete - set status to cancelled
      const result = await client.query(
        `UPDATE tenants SET status = 'cancelled', updated_at = NOW() WHERE id = $1 RETURNING id`,
        [tenantId]
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
      }

      return NextResponse.json({ success: true, message: 'Tenant deleted' });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error deleting tenant:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
