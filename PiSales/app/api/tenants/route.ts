/**
 * Tenants API Routes
 * POST /api/tenants - Create new tenant
 * GET /api/tenants - List all tenants (admin only)
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import crypto from 'crypto';

// Helper to get user from request
function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

// Generate a URL-safe slug from name
function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 50);
}

// POST - Create new tenant
export async function POST(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name, slug, settings, logo_url, domain, subscription_tier } = body;

    if (!name) {
      return NextResponse.json({ error: 'Tenant name is required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      await client.query('BEGIN');

      // Generate slug if not provided
      const tenantSlug = slug || generateSlug(name);
      const tenantId = crypto.randomUUID();

      // Create tenant
      const tenantResult = await client.query(
        `INSERT INTO tenants (id, name, slug, settings, logo_url, domain, subscription_tier, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')
         RETURNING *`,
        [
          tenantId,
          name,
          tenantSlug,
          settings ? JSON.stringify(settings) : null,
          logo_url,
          domain,
          subscription_tier || 'standard',
        ]
      );

      const tenant = tenantResult.rows[0];

      // Get user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        throw new Error('User not found');
      }

      const userId = userResult.rows[0].id;

      // Add creator as owner
      await client.query(
        `INSERT INTO tenant_users (tenant_id, user_id, role, status)
         VALUES ($1, $2, 'owner', 'active')`,
        [tenantId, userId]
      );

      // Assign Admin role to owner
      const adminRoleResult = await client.query(
        `SELECT id FROM roles WHERE name = 'Admin' AND is_system_role = TRUE LIMIT 1`
      );

      if (adminRoleResult.rows.length > 0) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_id, tenant_id, assigned_by)
           VALUES ($1, $2, $3, $1)
           ON CONFLICT (user_id, role_id, tenant_id) DO NOTHING`,
          [userId, adminRoleResult.rows[0].id, tenantId]
        );
      }

      await client.query('COMMIT');

      return NextResponse.json(tenant, { status: 201 });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error creating tenant:', error);
    
    if (error.code === '23505') {
      return NextResponse.json({ error: 'Tenant slug already exists' }, { status: 409 });
    }
    
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// GET - List tenants (admin only - returns all, or user's tenants)
export async function GET(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const isAdmin = url.searchParams.get('admin') === 'true';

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

      // Check if user is super admin
      const superAdminCheck = await client.query(
        `SELECT 1 FROM user_roles ur
         INNER JOIN roles r ON ur.role_id = r.id
         WHERE ur.user_id = $1 AND r.name = 'Super Admin' AND r.is_system_role = TRUE
         LIMIT 1`,
        [userId]
      );

      const isSuperAdmin = superAdminCheck.rows.length > 0;

      let result;
      if (isAdmin && isSuperAdmin) {
        // Super admin can see all tenants
        result = await client.query(
          `SELECT t.*, 
                  (SELECT COUNT(*) FROM tenant_users WHERE tenant_id = t.id) as user_count
           FROM tenants t
           ORDER BY t.created_at DESC`
        );
      } else {
        // Regular users see only their tenants
        result = await client.query(
          `SELECT t.*, tu.role as user_role, tu.joined_at,
                  (SELECT COUNT(*) FROM tenant_users WHERE tenant_id = t.id) as user_count
           FROM tenants t
           INNER JOIN tenant_users tu ON t.id = tu.tenant_id
           WHERE tu.user_id = $1 AND tu.status = 'active' AND t.status = 'active'
           ORDER BY tu.joined_at DESC`,
          [userId]
        );
      }

      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing tenants:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
