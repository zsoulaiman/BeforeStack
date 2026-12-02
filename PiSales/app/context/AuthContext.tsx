'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface User {
  id: number;
  username?: string;
  email: string;
  name: string;
  phone?: string;
  role?: string;
  profile_picture_url?: string | null;
  created_at: string;
  last_login?: string;
  current_tenant_id?: string | null;
  current_tenant_name?: string | null;
  current_role?: string | null;
}

interface TenantMembership {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  role: string;
  joined_at: string;
}

interface Subscription {
  plan: 'solution_product' | 'enterprise' | null;
  status: 'active' | 'inactive' | 'cancelled';
  startDate?: string;
  endDate?: string;
}

// Owner account email - has full access to all features.
// Configured at build time; falls back to the historical CEO address.
const CEO_EMAIL = process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'so.zarria@gmail.com';
const CEO_ROLE = 'CEO';

interface AuthContextType {
  user: User | null;
  tenants: TenantMembership[];
  currentTenantId: string | null;
  currentRole: string | null;
  subscription: Subscription | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  switchTenant: (tenantId: string) => Promise<void>;
  updateSubscription: (subscriptionData: Subscription) => void;
  updateUser: (userData: Partial<User>) => void;
  refreshUser: () => void;
  hasFeature: (featureId: string) => boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasActiveSubscription: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  isManager: boolean;
  isMember: boolean;
  isManagerOrAbove: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [tenants, setTenants] = useState<TenantMembership[]>([]);
  const [currentTenantId, setCurrentTenantId] = useState<string | null>(null);
  const [currentRole, setCurrentRole] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check if user is logged in on mount
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      const userData = JSON.parse(storedUser);
      setUser(userData);
      setCurrentTenantId(userData.current_tenant_id || null);
      setCurrentRole(userData.current_role || null);
    }

    // Load tenants
    const storedTenants = localStorage.getItem('tenants');
    if (storedTenants) {
      setTenants(JSON.parse(storedTenants));
    }

    // The JWT lives only in the httpOnly cookie. Hydrate an in-memory copy
    // (used for Bearer headers to the Python backend) from the session.
    // Clean up tokens persisted by older versions of the app.
    localStorage.removeItem('token');
    localStorage.removeItem('purchasedFeatures');
    localStorage.removeItem('purchasedFeatureIds');
    if (storedUser) {
      fetch('/api/auth/token')
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (data?.token) setToken(data.token);
        })
        .catch(() => {});
    }

    // Check if user has a subscription
    const storedSubscription = localStorage.getItem('subscription');
    if (storedSubscription) {
      setSubscription(JSON.parse(storedSubscription));
    }

    // Done loading from localStorage
    setIsLoading(false);
  }, []);

  const login = async (email: string, password: string): Promise<void> => {
    const res = await fetch(`/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Invalid credentials');
    }

    const data = await res.json();
    const userData: User = {
      id: data.user.id,
      email: data.user.email,
      name: data.user.name,
      created_at: data.user.created_at || new Date().toISOString(),
      current_tenant_id: data.user.current_tenant_id,
      current_tenant_name: data.user.current_tenant_name,
      current_role: data.user.current_role,
    };
    
    setUser(userData);
    setTenants(data.tenants || []);
    setCurrentTenantId(data.user.current_tenant_id || null);
    setCurrentRole(data.user.current_role || null);
    // Token is kept in memory only; the httpOnly cookie is the session source.
    setToken(data.token);

    localStorage.setItem('user', JSON.stringify(userData));
    localStorage.setItem('tenants', JSON.stringify(data.tenants || []));
  };

  const switchTenant = async (tenantId: string): Promise<void> => {
    const res = await fetch(`/api/auth/switch-tenant`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ tenant_id: tenantId }),
    });

    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Failed to switch tenant');
    }

    const data = await res.json();
    
    // Update user with new tenant context
    const updatedUser = {
      ...user!,
      current_tenant_id: data.tenant.id,
      current_tenant_name: data.tenant.name,
      current_role: data.role,
    };
    
    setUser(updatedUser);
    setCurrentTenantId(data.tenant.id);
    setCurrentRole(data.role);
    setToken(data.token);

    localStorage.setItem('user', JSON.stringify(updatedUser));
  };

  const logout = () => {
    setUser(null);
    setTenants([]);
    setCurrentTenantId(null);
    setCurrentRole(null);
    setSubscription(null);
    setToken(null);
    localStorage.removeItem('user');
    localStorage.removeItem('tenants');
    localStorage.removeItem('token');
    localStorage.removeItem('subscription');
    
    // Clear cookie by calling logout endpoint
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
  };

  const updateSubscription = (subscriptionData: Subscription) => {
    setSubscription(subscriptionData);
    localStorage.setItem('subscription', JSON.stringify(subscriptionData));
  };

  const updateUser = (userData: Partial<User>) => {
    if (user) {
      const updatedUser = { ...user, ...userData };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
    }
  };

  const refreshUser = () => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
  };

  // All features unlocked for all users — no purchase gating
  const hasFeature = (_featureId: string): boolean => {
    return true;
  };

  const hasActiveSubscription = subscription?.status === 'active';
  // Check if user is CEO (has full access to all features)
  const isOwner = user?.email?.toLowerCase() === CEO_EMAIL.toLowerCase() || user?.role === CEO_ROLE;
  // RBAC helpers based on tenant role
  const isAdmin = currentRole === 'admin' || currentRole === 'owner' || isOwner;
  const isManager = currentRole === 'manager' || isAdmin;
  const isManagerOrAbove = isManager;
  const isMember = currentRole === 'member' || isManager;

  return (
    <AuthContext.Provider value={{ 
      user, 
      tenants,
      currentTenantId,
      currentRole,
      subscription,
      token,
      login, 
      logout,
      switchTenant,
      updateSubscription,
      updateUser,
      refreshUser,
      hasFeature,
      isAuthenticated: !!user,
      isLoading,
      hasActiveSubscription,
      isOwner,
      isAdmin,
      isManager,
      isMember,
      isManagerOrAbove,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
