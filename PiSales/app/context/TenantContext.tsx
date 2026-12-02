'use client';

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { Tenant, TenantSettings, TenantUser } from '@/lib/database/schemas/multi-tenancy';

interface TenantContextType {
  // Current tenant
  tenant: Tenant | null;
  tenantId: string | null;
  tenantSlug: string | null;
  
  // User's role in current tenant
  tenantRole: string | null;
  
  // All tenants user belongs to
  userTenants: TenantUser[];
  
  // Loading states
  isLoading: boolean;
  isInitialized: boolean;
  
  // Actions
  setCurrentTenant: (tenantId: string) => Promise<void>;
  switchTenant: (tenantId: string) => Promise<void>;
  refreshTenant: () => Promise<void>;
  
  // Tenant settings helpers
  getTenantSetting: <K extends keyof TenantSettings>(key: K) => TenantSettings[K] | undefined;
  hasFeature: (feature: keyof TenantSettings['features']) => boolean;
  
  // Error state
  error: string | null;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

// Helper to extract tenant from URL
function getTenantFromUrl(): { slug: string | null; id: string | null } {
  if (typeof window === 'undefined') return { slug: null, id: null };
  
  const hostname = window.location.hostname;
  const pathname = window.location.pathname;
  
  // Check for subdomain-based tenant (e.g., acme.pisales.com)
  const parts = hostname.split('.');
  if (parts.length >= 3 && parts[0] !== 'www' && parts[0] !== 'app') {
    return { slug: parts[0] ?? null, id: null };
  }
  
  // Check for path-based tenant (e.g., /t/acme/...)
  const pathMatch = pathname.match(/^\/t\/([^\/]+)/);
  if (pathMatch && pathMatch[1]) {
    return { slug: pathMatch[1], id: null };
  }
  
  return { slug: null, id: null };
}

export function TenantProvider({ children }: { children: ReactNode }) {
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [tenantRole, setTenantRole] = useState<string | null>(null);
  const [userTenants, setUserTenants] = useState<TenantUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch tenant by ID or slug
  const fetchTenant = useCallback(async (identifier: string, type: 'id' | 'slug' = 'id') => {
    try {
      const endpoint = type === 'slug' 
        ? `/api/tenants/by-slug/${identifier}`
        : `/api/tenants/${identifier}`;
      
      const res = await fetch(endpoint);
      if (!res.ok) {
        if (res.status === 404) {
          throw new Error('Tenant not found');
        }
        throw new Error('Failed to fetch tenant');
      }
      
      const data = await res.json();
      return data;
    } catch (err: any) {
      console.error('Error fetching tenant:', err);
      throw err;
    }
  }, []);

  // Fetch user's tenants
  const fetchUserTenants = useCallback(async () => {
    try {
      const res = await fetch('/api/tenants/my-tenants');
      if (!res.ok) {
        throw new Error('Failed to fetch user tenants');
      }
      
      const data = await res.json();
      return data;
    } catch (err: any) {
      console.error('Error fetching user tenants:', err);
      return [];
    }
  }, []);

  // Initialize tenant context
  useEffect(() => {
    const initializeTenant = async () => {
      setIsLoading(true);
      setError(null);
      
      try {
        // First, fetch user's tenants
        const tenants = await fetchUserTenants();
        setUserTenants(tenants);
        
        // Check URL for tenant
        const urlTenant = getTenantFromUrl();
        
        // Check localStorage for last used tenant
        const storedTenantId = localStorage.getItem('currentTenantId');
        
        let targetTenantId: string | null = null;
        
        if (urlTenant.slug) {
          // URL has tenant slug - fetch and use it
          const tenantData = await fetchTenant(urlTenant.slug, 'slug');
          setTenant(tenantData);
          targetTenantId = tenantData.id;
          localStorage.setItem('currentTenantId', tenantData.id);
        } else if (storedTenantId) {
          // Use stored tenant
          try {
            const tenantData = await fetchTenant(storedTenantId, 'id');
            setTenant(tenantData);
            targetTenantId = storedTenantId;
          } catch {
            // Stored tenant no longer valid, use first available
            if (tenants.length > 0) {
              const tenantData = await fetchTenant(tenants[0].tenant_id, 'id');
              setTenant(tenantData);
              targetTenantId = tenants[0].tenant_id;
              localStorage.setItem('currentTenantId', tenants[0].tenant_id);
            }
          }
        } else if (tenants.length > 0) {
          // Use first available tenant
          const tenantData = await fetchTenant(tenants[0].tenant_id, 'id');
          setTenant(tenantData);
          targetTenantId = tenants[0].tenant_id;
          localStorage.setItem('currentTenantId', tenants[0].tenant_id);
        }
        
        // Set user's role in current tenant
        if (targetTenantId) {
          const userTenant = tenants.find((t: TenantUser) => t.tenant_id === targetTenantId);
          setTenantRole(userTenant?.role || null);
        }
        
      } catch (err: any) {
        setError(err.message);
      } finally {
        setIsLoading(false);
        setIsInitialized(true);
      }
    };

    initializeTenant();
  }, [fetchTenant, fetchUserTenants]);

  // Set current tenant
  const setCurrentTenant = useCallback(async (tenantId: string) => {
    setIsLoading(true);
    setError(null);
    
    try {
      const tenantData = await fetchTenant(tenantId, 'id');
      setTenant(tenantData);
      localStorage.setItem('currentTenantId', tenantId);
      
      // Update role
      const userTenant = userTenants.find(t => t.tenant_id === tenantId);
      setTenantRole(userTenant?.role || null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [fetchTenant, userTenants]);

  // Switch tenant (with navigation)
  const switchTenant = useCallback(async (tenantId: string) => {
    await setCurrentTenant(tenantId);
    
    // Optionally redirect to tenant's dashboard
    // window.location.href = `/platform`;
  }, [setCurrentTenant]);

  // Refresh current tenant data
  const refreshTenant = useCallback(async () => {
    if (!tenant?.id) return;
    
    try {
      const tenantData = await fetchTenant(tenant.id, 'id');
      setTenant(tenantData);
    } catch (err: any) {
      setError(err.message);
    }
  }, [tenant?.id, fetchTenant]);

  // Get tenant setting
  const getTenantSetting = useCallback(<K extends keyof TenantSettings>(key: K): TenantSettings[K] | undefined => {
    return tenant?.settings?.[key];
  }, [tenant?.settings]);

  // Check if tenant has feature enabled
  const hasFeature = useCallback((feature: keyof TenantSettings['features']): boolean => {
    return tenant?.settings?.features?.[feature] ?? false;
  }, [tenant?.settings?.features]);

  return (
    <TenantContext.Provider value={{
      tenant,
      tenantId: tenant?.id || null,
      tenantSlug: tenant?.slug || null,
      tenantRole,
      userTenants,
      isLoading,
      isInitialized,
      setCurrentTenant,
      switchTenant,
      refreshTenant,
      getTenantSetting,
      hasFeature,
      error,
    }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const context = useContext(TenantContext);
  if (context === undefined) {
    throw new Error('useTenant must be used within a TenantProvider');
  }
  return context;
}

// Hook to require tenant
export function useRequireTenant() {
  const { tenant, isLoading, error } = useTenant();
  
  if (isLoading) {
    return { tenant: null, isLoading: true, error: null };
  }
  
  if (!tenant) {
    return { tenant: null, isLoading: false, error: error || 'No tenant selected' };
  }
  
  return { tenant, isLoading: false, error: null };
}

// HOC to wrap components that require tenant
export function withTenant<P extends object>(
  WrappedComponent: React.ComponentType<P & { tenant: Tenant }>
) {
  return function WithTenantComponent(props: P) {
    const { tenant, isLoading, error } = useRequireTenant();
    
    if (isLoading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-600"></div>
        </div>
      );
    }
    
    if (!tenant) {
      return (
        <div className="flex flex-col items-center justify-center h-64 text-center">
          <p className="text-red-500 mb-2">Tenant Required</p>
          <p className="text-slate-500 text-sm">{error || 'Please select a tenant to continue'}</p>
        </div>
      );
    }
    
    return <WrappedComponent {...props} tenant={tenant} />;
  };
}
