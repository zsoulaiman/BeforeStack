'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/app/context/AuthContext';

// Tab permission types
export type TabPermission = 'view' | 'edit' | 'hidden';

// Tab ID to path mapping for the enterprise platform
export const TAB_PATH_MAPPING: Record<string, string> = {
  'dashboard': '/enterprise-platform/dashboard',
  'diana-ai': '/enterprise-platform/presales-bot',
  'meeting-notes': '/enterprise-platform/meeting-notes',
  'design-architecture': '/enterprise-platform/design-architecture',
  'presales-cycle': '/enterprise-platform/presales-cycle',
  'project-mapping': '/enterprise-platform/project-mapping',
  'project-qa': '/enterprise-platform/qa',
  'documentation': '/enterprise-platform/documentation',
  'document-creator': '/enterprise-platform/document-creator',
  'skus': '/enterprise-platform/skus',
  'rfp': '/enterprise-platform/rfp',
  'knowledge-bank': '/enterprise-platform/knowledge-bank',
  'storage': '/enterprise-platform/storage',
  'analytics': '/enterprise-platform/analytics',
  'team': '/enterprise-platform/team',
  'support': '/enterprise-platform/support',
};

// Reverse mapping (path to tab ID)
export const PATH_TO_TAB: Record<string, string> = Object.fromEntries(
  Object.entries(TAB_PATH_MAPPING).map(([k, v]) => [v, k])
);

// Default permissions by role
const DEFAULT_PERMISSIONS: Record<string, Record<string, TabPermission>> = {
  OWNER: Object.fromEntries(Object.keys(TAB_PATH_MAPPING).map(t => [t, 'edit' as TabPermission])),
  ADMIN: Object.fromEntries(Object.keys(TAB_PATH_MAPPING).map(t => [t, 'edit' as TabPermission])),
  EDITOR: Object.fromEntries(Object.keys(TAB_PATH_MAPPING).map(t => [t, ['analytics', 'team'].includes(t) ? 'view' as TabPermission : 'edit' as TabPermission])),
  VIEWER: Object.fromEntries(Object.keys(TAB_PATH_MAPPING).map(t => [t, ['analytics', 'team', 'support'].includes(t) ? 'hidden' as TabPermission : 'view' as TabPermission])),
};

interface UseTabPermissionsReturn {
  permissions: Record<string, TabPermission>;
  role: string;
  isLoading: boolean;
  canAccessTab: (tabId: string) => boolean;
  canEditTab: (tabId: string) => boolean;
  getTabPermission: (tabId: string) => TabPermission;
  getPermissionForPath: (path: string) => TabPermission;
  refresh: () => Promise<void>;
}

/**
 * Hook to fetch and manage user's tab-level permissions
 */
export function useTabPermissions(): UseTabPermissionsReturn {
  const { user } = useAuth();
  const [permissions, setPermissions] = useState<Record<string, TabPermission>>({});
  const [role, setRole] = useState<string>('VIEWER');
  const [isLoading, setIsLoading] = useState(true);

  const fetchPermissions = useCallback(async () => {
    if (!user?.email) {
      // Default to viewer permissions if not logged in
      setPermissions(DEFAULT_PERMISSIONS.VIEWER);
      setRole('VIEWER');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    try {
      // Get current tenant/organization
      const tenantId = localStorage.getItem('currentTenantId') || user.current_tenant_id;
      const orgId = localStorage.getItem('currentOrganizationId');

      if (!tenantId && !orgId) {
        // No tenant/org, use default owner permissions (for owners)
        setPermissions(DEFAULT_PERMISSIONS.OWNER);
        setRole('OWNER');
        setIsLoading(false);
        return;
      }

      // Fetch user's permissions from API
      const res = await fetch(`/api/team/permissions?user_email=${encodeURIComponent(user.email)}&tenant_id=${tenantId || ''}&organization_id=${orgId || ''}`);
      
      if (res.ok) {
        const data = await res.json();
        if (data.tab_permissions) {
          setPermissions(data.tab_permissions);
          setRole(data.role || 'VIEWER');
        } else {
          // Fallback to role-based defaults
          const userRole = data.role || 'VIEWER';
          setPermissions(DEFAULT_PERMISSIONS[userRole] || DEFAULT_PERMISSIONS.VIEWER);
          setRole(userRole);
        }
      } else {
        // API error, use default permissions based on subscription
        // For enterprise users, default to ADMIN
        setPermissions(DEFAULT_PERMISSIONS.ADMIN);
        setRole('ADMIN');
      }
    } catch (error) {
      console.error('Error fetching tab permissions:', error);
      // On error, default to owner permissions for enterprise
      setPermissions(DEFAULT_PERMISSIONS.OWNER);
      setRole('OWNER');
    } finally {
      setIsLoading(false);
    }
  }, [user?.email, user?.current_tenant_id]);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  // Check if user can access a tab (view or edit)
  const canAccessTab = useCallback((tabId: string): boolean => {
    const permission = permissions[tabId];
    return permission === 'view' || permission === 'edit';
  }, [permissions]);

  // Check if user can edit content in a tab
  const canEditTab = useCallback((tabId: string): boolean => {
    return permissions[tabId] === 'edit';
  }, [permissions]);

  // Get permission level for a tab
  const getTabPermission = useCallback((tabId: string): TabPermission => {
    return permissions[tabId] || 'hidden';
  }, [permissions]);

  // Get permission for a path
  const getPermissionForPath = useCallback((path: string): TabPermission => {
    // Find matching tab ID for the path
    const tabId = Object.entries(TAB_PATH_MAPPING).find(([_, p]) => path.startsWith(p))?.[0];
    if (tabId) {
      return permissions[tabId] || 'hidden';
    }
    // Default to view for unmatched paths
    return 'view';
  }, [permissions]);

  return {
    permissions,
    role,
    isLoading,
    canAccessTab,
    canEditTab,
    getTabPermission,
    getPermissionForPath,
    refresh: fetchPermissions,
  };
}

/**
 * Get default permissions for a role
 */
export function getDefaultPermissionsForRole(role: string): Record<string, TabPermission> {
  return DEFAULT_PERMISSIONS[role] || DEFAULT_PERMISSIONS.VIEWER;
}
