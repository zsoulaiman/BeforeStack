import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, JWTPayload } from './jwt';
import pool from '@/lib/db';

export interface AuthenticatedRequest extends NextRequest {
  user?: JWTPayload;
  tenantId?: string;
}

/**
 * Extract and verify JWT token from request
 */
export async function getAuthFromRequest(request: NextRequest): Promise<JWTPayload | null> {
  // Check Authorization header
  const authHeader = request.headers.get('Authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    return verifyToken(token);
  }

  // Check cookie
  const tokenCookie = request.cookies.get('pisales_token');
  if (tokenCookie?.value) {
    return verifyToken(tokenCookie.value);
  }

  return null;
}

/**
 * Middleware to require authentication
 */
export async function requireAuth(request: NextRequest): Promise<{ user: JWTPayload } | NextResponse> {
  const user = await getAuthFromRequest(request);
  
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return { user };
}

/**
 * Middleware to require authentication and tenant context
 */
export async function requireTenantAuth(request: NextRequest): Promise<{ user: JWTPayload; tenantId: string } | NextResponse> {
  const user = await getAuthFromRequest(request);
  
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!user.tenantId) {
    return NextResponse.json({ error: 'No tenant context' }, { status: 403 });
  }

  return { user, tenantId: user.tenantId };
}

/**
 * Set tenant context in database for RLS
 */
export async function setTenantContext(tenantId: string): Promise<void> {
  await pool.query("SELECT set_config('app.current_tenant_id', $1, false)", [tenantId]);
}

/**
 * Get user's tenants from database
 */
export async function getUserTenants(userId: string): Promise<Array<{
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  role: string;
  joined_at: Date;
}>> {
  const result = await pool.query(`
    SELECT t.id as tenant_id, t.name as tenant_name, t.slug as tenant_slug, 
           tu.role, tu.joined_at
    FROM tenants t
    INNER JOIN tenant_users tu ON t.id = tu.tenant_id
    WHERE tu.user_id = $1 AND tu.status = 'active' AND t.status = 'active'
    ORDER BY tu.joined_at DESC
  `, [userId]);
  
  return result.rows;
}

/**
 * Check if user belongs to tenant
 */
export async function userBelongsToTenant(userId: string, tenantId: string): Promise<boolean> {
  const result = await pool.query(`
    SELECT 1 FROM tenant_users 
    WHERE user_id = $1 AND tenant_id = $2 AND status = 'active'
  `, [userId, tenantId]);
  
  return result.rows.length > 0;
}

/**
 * Get user's role in tenant
 */
export async function getUserRoleInTenant(userId: string, tenantId: string): Promise<string | null> {
  const result = await pool.query(`
    SELECT role FROM tenant_users 
    WHERE user_id = $1 AND tenant_id = $2 AND status = 'active'
  `, [userId, tenantId]);
  
  return result.rows[0]?.role || null;
}
