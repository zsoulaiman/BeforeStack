/**
 * Tenant Middleware
 * Provides multi-tenancy support for both platform and enterprise routes
 * Ensures proper tenant isolation and context propagation
 */

import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';
import { platformPool } from '@/lib/database/platform-db';
import { enterprisePool } from '@/lib/database/enterprise-db';

export interface TenantContext {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  platform: 'custom' | 'enterprise';
  pool: Pool;
  subscriptionTier: string;
  permissions: string[];
  userId?: string;
  userEmail?: string;
}

export interface TenantValidationResult {
  valid: boolean;
  context?: TenantContext;
  error?: string;
}

/**
 * Extract tenant ID from request
 * Priority: Header > Cookie > Query param > Default
 */
export function extractTenantId(req: NextRequest): string {
  // 1. Check X-Tenant-ID header
  const headerTenantId = req.headers.get('X-Tenant-ID');
  if (headerTenantId) return headerTenantId;

  // 2. Check cookie
  const cookieTenantId = req.cookies.get('tenant_id')?.value;
  if (cookieTenantId) return cookieTenantId;

  // 3. Check query parameter
  const urlTenantId = req.nextUrl.searchParams.get('tenant_id');
  if (urlTenantId) return urlTenantId;

  // 4. Default tenant
  return 'default';
}

/**
 * Determine platform from URL path
 */
export function getPlatformFromPath(pathname: string): 'custom' | 'enterprise' {
  if (pathname.includes('/enterprise-platform') || pathname.includes('/api/enterprise')) {
    return 'enterprise';
  }
  return 'custom';
}

/**
 * Get the appropriate database pool for the platform
 */
export function getPoolForPlatform(platform: 'custom' | 'enterprise'): Pool {
  return platform === 'enterprise' ? enterprisePool : platformPool;
}

/**
 * Validate tenant and build context
 */
export async function validateTenant(
  tenantId: string,
  platform: 'custom' | 'enterprise'
): Promise<TenantValidationResult> {
  const pool = getPoolForPlatform(platform);

  try {
    // Query tenant information
    const { rows } = await pool.query(
      `SELECT id, name, slug, status, subscription_tier 
       FROM tenants 
       WHERE id = $1 OR slug = $1`,
      [tenantId]
    );

    if (rows.length === 0) {
      // For default tenant or if tenant doesn't exist, create minimal context
      if (tenantId === 'default') {
        return {
          valid: true,
          context: {
            tenantId: 'default',
            tenantName: 'Default',
            tenantSlug: 'default',
            platform,
            pool,
            subscriptionTier: 'free',
            permissions: ['read', 'write']
          }
        };
      }
      return { valid: false, error: 'Tenant not found' };
    }

    const tenant = rows[0];

    if (tenant.status !== 'active') {
      return { valid: false, error: 'Tenant is not active' };
    }

    return {
      valid: true,
      context: {
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        platform,
        pool,
        subscriptionTier: tenant.subscription_tier || 'free',
        permissions: await getTenantPermissions(tenant.id, pool)
      }
    };
  } catch (error) {
    console.error('Tenant validation error:', error);
    return { valid: false, error: 'Failed to validate tenant' };
  }
}

/**
 * Get permissions for a tenant
 */
async function getTenantPermissions(tenantId: string, pool: Pool): Promise<string[]> {
  try {
    const { rows } = await pool.query(
      `SELECT DISTINCT p.name 
       FROM permissions p
       JOIN role_permissions rp ON p.id = rp.permission_id
       JOIN roles r ON rp.role_id = r.id
       WHERE r.tenant_id = $1 OR r.is_system_role = true`,
      [tenantId]
    );
    return rows.map(r => r.name);
  } catch {
    // Return default permissions if query fails
    return ['read', 'write'];
  }
}

/**
 * Middleware wrapper for tenant-aware API routes
 */
export async function withTenant<T>(
  req: NextRequest,
  handler: (ctx: TenantContext) => Promise<NextResponse<T>>
): Promise<NextResponse<T | { error: string }>> {
  const tenantId = extractTenantId(req);
  const platform = getPlatformFromPath(req.nextUrl.pathname);

  const validation = await validateTenant(tenantId, platform);

  if (!validation.valid || !validation.context) {
    return NextResponse.json(
      { error: validation.error || 'Invalid tenant' },
      { status: 403 }
    ) as NextResponse<{ error: string }>;
  }

  // Add user info from headers if available (e.g., from IAP)
  const userEmail = req.headers.get('X-Goog-Authenticated-User-Email')?.replace('accounts.google.com:', '');
  const userId = req.headers.get('X-Goog-Authenticated-User-ID');

  if (userEmail) validation.context.userEmail = userEmail;
  if (userId) validation.context.userId = userId;

  return handler(validation.context);
}

/**
 * Helper to add tenant filter to SQL queries
 */
export function addTenantFilter(
  baseQuery: string,
  tenantId: string,
  paramIndex: number = 1
): { query: string; params: string[] } {
  // Check if query already has WHERE clause
  const hasWhere = baseQuery.toLowerCase().includes('where');
  const connector = hasWhere ? ' AND' : ' WHERE';
  
  return {
    query: `${baseQuery}${connector} tenant_id = $${paramIndex}`,
    params: [tenantId]
  };
}

/**
 * Ensure tenant_id is set on insert/update operations
 */
export function ensureTenantId<T extends Record<string, unknown>>(
  data: T,
  tenantId: string
): T & { tenant_id: string } {
  return {
    ...data,
    tenant_id: tenantId
  };
}

export default {
  extractTenantId,
  getPlatformFromPath,
  getPoolForPlatform,
  validateTenant,
  withTenant,
  addTenantFilter,
  ensureTenantId
};
