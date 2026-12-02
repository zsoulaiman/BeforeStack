'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useTenant } from '@/app/context/TenantContext';
import { useAuth } from '@/app/context/AuthContext';
import { ResourceType, ActionType, Permission, DEFAULT_ROLES } from '@/lib/database/schemas/rbac';

interface UserPermissions {
  permissions: string[];
  roles: string[];
  isLoading: boolean;
  error: string | null;
}

interface PermissionCheck {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canExport: boolean;
  canManage: boolean;
  isAdmin: boolean;
}

/**
 * Hook to fetch and manage user permissions
 */
export function usePermissions(): UserPermissions & {
  hasPermission: (permission: string) => boolean;
  hasRole: (role: string) => boolean;
  can: (resource: ResourceType, action: ActionType) => boolean;
  checkResource: (resource: ResourceType) => PermissionCheck;
  refresh: () => Promise<void>;
} {
  const { user } = useAuth();
  const { tenantId } = useTenant();
  
  const [permissions, setPermissions] = useState<string[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch user permissions from API
  const fetchPermissions = useCallback(async () => {
    if (!user?.email || !tenantId) {
      setPermissions([]);
      setRoles([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/permissions/my-permissions?tenant_id=${tenantId}`);
      
      if (!res.ok) {
        throw new Error('Failed to fetch permissions');
      }

      const data = await res.json();
      setPermissions(data.permissions || []);
      setRoles(data.roles || []);
    } catch (err: any) {
      console.error('Error fetching permissions:', err);
      setError(err.message);
      setPermissions([]);
      setRoles([]);
    } finally {
      setIsLoading(false);
    }
  }, [user?.email, tenantId]);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  // Check if user has a specific permission
  const hasPermission = useCallback((permission: string): boolean => {
    // Super admin has all permissions
    if (roles.includes(DEFAULT_ROLES.SUPER_ADMIN)) return true;
    return permissions.includes(permission);
  }, [permissions, roles]);

  // Check if user has a specific role
  const hasRole = useCallback((role: string): boolean => {
    return roles.includes(role);
  }, [roles]);

  // Check if user can perform action on resource
  const can = useCallback((resource: ResourceType, action: ActionType): boolean => {
    const permissionName = `${resource}.${action}`;
    return hasPermission(permissionName);
  }, [hasPermission]);

  // Get all permission checks for a resource
  const checkResource = useCallback((resource: ResourceType): PermissionCheck => {
    return {
      canView: can(resource, 'view'),
      canCreate: can(resource, 'create'),
      canEdit: can(resource, 'edit'),
      canDelete: can(resource, 'delete'),
      canApprove: can(resource, 'approve'),
      canExport: can(resource, 'export'),
      canManage: can(resource, 'manage'),
      isAdmin: hasRole(DEFAULT_ROLES.ADMIN) || hasRole(DEFAULT_ROLES.SUPER_ADMIN),
    };
  }, [can, hasRole]);

  return {
    permissions,
    roles,
    isLoading,
    error,
    hasPermission,
    hasRole,
    can,
    checkResource,
    refresh: fetchPermissions,
  };
}

/**
 * Hook for checking a single permission
 */
export function useHasPermission(permission: string): boolean {
  const { hasPermission, isLoading } = usePermissions();
  return !isLoading && hasPermission(permission);
}

/**
 * Hook for checking if user can perform action on resource
 */
export function useCan(resource: ResourceType, action: ActionType): boolean {
  const { can, isLoading } = usePermissions();
  return !isLoading && can(resource, action);
}

/**
 * Hook for checking multiple permissions
 */
export function useHasAnyPermission(permissionList: string[]): boolean {
  const { hasPermission, isLoading } = usePermissions();
  
  if (isLoading) return false;
  return permissionList.some(p => hasPermission(p));
}

/**
 * Hook for checking all permissions
 */
export function useHasAllPermissions(permissionList: string[]): boolean {
  const { hasPermission, isLoading } = usePermissions();
  
  if (isLoading) return false;
  return permissionList.every(p => hasPermission(p));
}

/**
 * Hook for resource-level permission checks
 */
export function useResourcePermissions(resource: ResourceType): PermissionCheck & { isLoading: boolean } {
  const { checkResource, isLoading } = usePermissions();
  
  const checks = useMemo(() => checkResource(resource), [checkResource, resource]);
  
  return {
    ...checks,
    isLoading,
  };
}
