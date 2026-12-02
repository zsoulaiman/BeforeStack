'use client';

import React, { ReactNode } from 'react';
import { usePermissions } from '@/hooks/usePermissions';
import { ResourceType, ActionType } from '@/lib/database/schemas/rbac';
import { Lock, AlertCircle } from 'lucide-react';

interface ProtectedComponentProps {
  children: ReactNode;
  permission?: string;
  resource?: ResourceType;
  action?: ActionType;
  permissions?: string[];
  requireAll?: boolean;
  fallback?: ReactNode;
  showLock?: boolean;
  showMessage?: boolean;
  message?: string;
}

/**
 * Component that conditionally renders children based on permissions
 */
export function ProtectedComponent({
  children,
  permission,
  resource,
  action,
  permissions,
  requireAll = false,
  fallback,
  showLock = false,
  showMessage = false,
  message = 'You do not have permission to view this content',
}: ProtectedComponentProps) {
  const { hasPermission, can, isLoading } = usePermissions();

  // Loading state
  if (isLoading) {
    return null; // Or a loading skeleton
  }

  // Check permissions
  let hasAccess = false;

  if (permission) {
    hasAccess = hasPermission(permission);
  } else if (resource && action) {
    hasAccess = can(resource, action);
  } else if (permissions && permissions.length > 0) {
    if (requireAll) {
      hasAccess = permissions.every(p => hasPermission(p));
    } else {
      hasAccess = permissions.some(p => hasPermission(p));
    }
  } else {
    // No permission specified, allow access
    hasAccess = true;
  }

  if (hasAccess) {
    return <>{children}</>;
  }

  // No access - show fallback or nothing
  if (fallback) {
    return <>{fallback}</>;
  }

  if (showLock || showMessage) {
    return (
      <div className="flex items-center gap-2 text-slate-400 text-sm p-2">
        {showLock && <Lock className="w-4 h-4" />}
        {showMessage && <span>{message}</span>}
      </div>
    );
  }

  return null;
}

/**
 * HOC to wrap components with permission checks
 */
export function withPermission<P extends object>(
  WrappedComponent: React.ComponentType<P>,
  options: {
    permission?: string;
    resource?: ResourceType;
    action?: ActionType;
    permissions?: string[];
    requireAll?: boolean;
    fallback?: ReactNode;
  }
) {
  return function WithPermissionComponent(props: P) {
    return (
      <ProtectedComponent {...options}>
        <WrappedComponent {...props} />
      </ProtectedComponent>
    );
  };
}

/**
 * Component that shows content only if user can view resource
 */
export function CanView({ 
  resource, 
  children, 
  fallback 
}: { 
  resource: ResourceType; 
  children: ReactNode; 
  fallback?: ReactNode;
}) {
  return (
    <ProtectedComponent resource={resource} action="view" fallback={fallback}>
      {children}
    </ProtectedComponent>
  );
}

/**
 * Component that shows content only if user can edit resource
 */
export function CanEdit({ 
  resource, 
  children, 
  fallback 
}: { 
  resource: ResourceType; 
  children: ReactNode; 
  fallback?: ReactNode;
}) {
  return (
    <ProtectedComponent resource={resource} action="edit" fallback={fallback}>
      {children}
    </ProtectedComponent>
  );
}

/**
 * Component that shows content only if user can delete resource
 */
export function CanDelete({ 
  resource, 
  children, 
  fallback 
}: { 
  resource: ResourceType; 
  children: ReactNode; 
  fallback?: ReactNode;
}) {
  return (
    <ProtectedComponent resource={resource} action="delete" fallback={fallback}>
      {children}
    </ProtectedComponent>
  );
}

/**
 * Component that shows content only if user can approve resource
 */
export function CanApprove({ 
  resource, 
  children, 
  fallback 
}: { 
  resource: ResourceType; 
  children: ReactNode; 
  fallback?: ReactNode;
}) {
  return (
    <ProtectedComponent resource={resource} action="approve" fallback={fallback}>
      {children}
    </ProtectedComponent>
  );
}

/**
 * Component that shows content only for admins
 */
export function AdminOnly({ 
  children, 
  fallback 
}: { 
  children: ReactNode; 
  fallback?: ReactNode;
}) {
  return (
    <ProtectedComponent permission="tenant.admin" fallback={fallback}>
      {children}
    </ProtectedComponent>
  );
}

/**
 * Component that shows a permission denied message
 */
export function PermissionDenied({ 
  message = 'You do not have permission to access this page',
  showBackButton = true,
}: { 
  message?: string;
  showBackButton?: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] text-center p-8">
      <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
        <AlertCircle className="w-8 h-8 text-red-500" />
      </div>
      <h2 className="text-xl font-semibold text-slate-900 mb-2">Access Denied</h2>
      <p className="text-slate-500 mb-6 max-w-md">{message}</p>
      {showBackButton && (
        <button
          onClick={() => window.history.back()}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 transition-colors"
        >
          Go Back
        </button>
      )}
    </div>
  );
}

/**
 * Hook-based permission gate for more complex scenarios
 */
export function usePermissionGate(options: {
  permission?: string;
  resource?: ResourceType;
  action?: ActionType;
  permissions?: string[];
  requireAll?: boolean;
}): { hasAccess: boolean; isLoading: boolean } {
  const { hasPermission, can, isLoading } = usePermissions();

  if (isLoading) {
    return { hasAccess: false, isLoading: true };
  }

  let hasAccess = false;

  if (options.permission) {
    hasAccess = hasPermission(options.permission);
  } else if (options.resource && options.action) {
    hasAccess = can(options.resource, options.action);
  } else if (options.permissions && options.permissions.length > 0) {
    if (options.requireAll) {
      hasAccess = options.permissions.every(p => hasPermission(p));
    } else {
      hasAccess = options.permissions.some(p => hasPermission(p));
    }
  } else {
    hasAccess = true;
  }

  return { hasAccess, isLoading: false };
}
