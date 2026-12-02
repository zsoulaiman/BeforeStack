/**
 * Permission Middleware for API Routes
 * Server-side permission checking for Next.js API routes
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import { enterprisePool } from '@/lib/database/enterprise-db';
import { ResourceType, ActionType, DEFAULT_ROLES } from '@/lib/database/schemas/rbac';

interface PermissionCheckResult {
  allowed: boolean;
  userId: string | null;
  tenantId: string | null;
  permissions: string[];
  roles: string[];
  error?: string;
}

/**
 * Get user ID from request (from auth header or session)
 */
function getUserIdFromRequest(request: NextRequest): string | null {
  // Check for IAP header (GCP Identity-Aware Proxy)
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    // Format: accounts.google.com:user@example.com
    return iapEmail.replace('accounts.google.com:', '');
  }

  // Check for Authorization header
  const authHeader = request.headers.get('Authorization');
  if (authHeader?.startsWith('Bearer ')) {
    // In a real implementation, decode JWT and extract user ID
    // For now, we'll use a query parameter as fallback
  }

  // Check query parameter (for development)
  const url = new URL(request.url);
  const userEmail = url.searchParams.get('user_email');
  if (userEmail) {
    return userEmail;
  }

  return null;
}

/**
 * Get tenant ID from request
 */
function getTenantIdFromRequest(request: NextRequest): string | null {
  // Check header
  const tenantHeader = request.headers.get('X-Tenant-ID');
  if (tenantHeader) {
    return tenantHeader;
  }

  // Check query parameter
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');
  if (tenantId) {
    return tenantId;
  }

  // Check subdomain
  const host = request.headers.get('host') || '';
  const parts = host.split('.');
  if (parts.length >= 3 && parts[0] !== 'www' && parts[0] !== 'app' && parts[0]) {
    // Return subdomain as tenant slug - would need to look up ID
    return parts[0];
  }

  return null;
}

/**
 * Check if user has permission in tenant
 */
export async function checkPermission(
  userId: string,
  tenantId: string,
  permission: string,
  isEnterprise: boolean = false
): Promise<boolean> {
  const pool = isEnterprise ? enterprisePool : platformPool;
  
  try {
    const result = await pool.query(
      `SELECT user_has_permission($1, $2, $3) as has_permission`,
      [userId, tenantId, permission]
    );
    
    return result.rows[0]?.has_permission || false;
  } catch (error) {
    console.error('Error checking permission:', error);
    return false;
  }
}

/**
 * Check if user can perform action on resource
 */
export async function checkResourceAction(
  userId: string,
  tenantId: string,
  resource: ResourceType,
  action: ActionType,
  isEnterprise: boolean = false
): Promise<boolean> {
  const permission = `${resource}.${action}`;
  return checkPermission(userId, tenantId, permission, isEnterprise);
}

/**
 * Get all permissions for user in tenant
 */
export async function getUserPermissions(
  userId: string,
  tenantId: string,
  isEnterprise: boolean = false
): Promise<{ permissions: string[]; roles: string[] }> {
  const pool = isEnterprise ? enterprisePool : platformPool;
  
  try {
    // Get permissions
    const permResult = await pool.query(
      `SELECT permission_name FROM get_user_permissions($1, $2)`,
      [userId, tenantId]
    );
    
    // Get roles
    const roleResult = await pool.query(
      `SELECT role_name FROM get_user_roles_in_tenant($1, $2)`,
      [userId, tenantId]
    );
    
    return {
      permissions: permResult.rows.map(r => r.permission_name),
      roles: roleResult.rows.map(r => r.role_name),
    };
  } catch (error) {
    console.error('Error getting user permissions:', error);
    return { permissions: [], roles: [] };
  }
}

/**
 * Middleware to check permission for API route
 */
export async function withPermissionCheck(
  request: NextRequest,
  options: {
    permission?: string;
    resource?: ResourceType;
    action?: ActionType;
    permissions?: string[];
    requireAll?: boolean;
    isEnterprise?: boolean;
  }
): Promise<PermissionCheckResult> {
  const userId = getUserIdFromRequest(request);
  const tenantId = getTenantIdFromRequest(request);

  if (!userId) {
    return {
      allowed: false,
      userId: null,
      tenantId,
      permissions: [],
      roles: [],
      error: 'User not authenticated',
    };
  }

  if (!tenantId) {
    return {
      allowed: false,
      userId,
      tenantId: null,
      permissions: [],
      roles: [],
      error: 'Tenant not specified',
    };
  }

  const { permissions, roles } = await getUserPermissions(
    userId,
    tenantId,
    options.isEnterprise
  );

  // Super admin bypasses all checks
  if (roles.includes(DEFAULT_ROLES.SUPER_ADMIN)) {
    return {
      allowed: true,
      userId,
      tenantId,
      permissions,
      roles,
    };
  }

  let allowed = false;

  if (options.permission) {
    allowed = permissions.includes(options.permission);
  } else if (options.resource && options.action) {
    const permName = `${options.resource}.${options.action}`;
    allowed = permissions.includes(permName);
  } else if (options.permissions && options.permissions.length > 0) {
    if (options.requireAll) {
      allowed = options.permissions.every(p => permissions.includes(p));
    } else {
      allowed = options.permissions.some(p => permissions.includes(p));
    }
  } else {
    // No permission specified, allow access
    allowed = true;
  }

  if (!allowed) {
    return {
      allowed: false,
      userId,
      tenantId,
      permissions,
      roles,
      error: 'Permission denied',
    };
  }

  return {
    allowed: true,
    userId,
    tenantId,
    permissions,
    roles,
  };
}

/**
 * Create a permission-protected API handler
 */
export function createProtectedHandler(
  handler: (
    request: NextRequest,
    context: { userId: string; tenantId: string; permissions: string[]; roles: string[] }
  ) => Promise<NextResponse>,
  options: {
    permission?: string;
    resource?: ResourceType;
    action?: ActionType;
    permissions?: string[];
    requireAll?: boolean;
    isEnterprise?: boolean;
  }
) {
  return async (request: NextRequest) => {
    const result = await withPermissionCheck(request, options);

    if (!result.allowed) {
      return NextResponse.json(
        { error: result.error || 'Permission denied' },
        { status: result.userId ? 403 : 401 }
      );
    }

    return handler(request, {
      userId: result.userId!,
      tenantId: result.tenantId!,
      permissions: result.permissions,
      roles: result.roles,
    });
  };
}

/**
 * Set tenant context for database queries (RLS)
 */
export async function setTenantContext(
  tenantId: string,
  isEnterprise: boolean = false
): Promise<void> {
  const pool = isEnterprise ? enterprisePool : platformPool;
  
  try {
    await pool.query(`SELECT set_current_tenant($1)`, [tenantId]);
  } catch (error) {
    console.error('Error setting tenant context:', error);
  }
}

/**
 * Validate user belongs to tenant
 */
export async function validateTenantMembership(
  userId: string,
  tenantId: string,
  isEnterprise: boolean = false
): Promise<boolean> {
  const pool = isEnterprise ? enterprisePool : platformPool;
  
  try {
    const result = await pool.query(
      `SELECT user_belongs_to_tenant($1, $2) as belongs`,
      [userId, tenantId]
    );
    
    return result.rows[0]?.belongs || false;
  } catch (error) {
    console.error('Error validating tenant membership:', error);
    return false;
  }
}
