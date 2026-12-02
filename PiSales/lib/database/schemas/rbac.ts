/**
 * Role-Based Access Control (RBAC) Schema
 * Granular permission system for the platform
 * 
 * Tables:
 * - roles: Role definitions with tenant scope
 * - permissions: Available permissions in the system
 * - role_permissions: Junction table for role-permission mapping
 * - user_roles: Junction table for user-role assignments
 */

// ==========================================
// RBAC SCHEMA
// ==========================================

export const RBAC_SCHEMA = `
-- ==========================================
-- PERMISSIONS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS permissions (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) UNIQUE NOT NULL,
  resource VARCHAR(100) NOT NULL,
  action VARCHAR(50) NOT NULL CHECK (action IN ('view', 'create', 'edit', 'delete', 'approve', 'export', 'manage', 'admin')),
  description TEXT,
  category VARCHAR(50) DEFAULT 'general',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_permissions_resource ON permissions(resource);
CREATE INDEX IF NOT EXISTS idx_permissions_action ON permissions(action);
CREATE INDEX IF NOT EXISTS idx_permissions_category ON permissions(category);

-- ==========================================
-- ROLES TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS roles (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  is_system_role BOOLEAN DEFAULT FALSE,
  priority INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, name)
);

CREATE INDEX IF NOT EXISTS idx_roles_tenant ON roles(tenant_id);
CREATE INDEX IF NOT EXISTS idx_roles_system ON roles(is_system_role);

-- ==========================================
-- ROLE PERMISSIONS JUNCTION TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS role_permissions (
  id SERIAL PRIMARY KEY,
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  granted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON role_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_permission ON role_permissions(permission_id);

-- ==========================================
-- USER ROLES JUNCTION TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS user_roles (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  assigned_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  UNIQUE(user_id, role_id, tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_tenant ON user_roles(tenant_id);

-- ==========================================
-- SEED DEFAULT PERMISSIONS
-- ==========================================

INSERT INTO permissions (name, resource, action, description, category) VALUES
  -- Organization permissions
  ('organizations.view', 'organizations', 'view', 'View organizations', 'organizations'),
  ('organizations.create', 'organizations', 'create', 'Create organizations', 'organizations'),
  ('organizations.edit', 'organizations', 'edit', 'Edit organizations', 'organizations'),
  ('organizations.delete', 'organizations', 'delete', 'Delete organizations', 'organizations'),
  ('organizations.manage', 'organizations', 'manage', 'Manage organization settings', 'organizations'),
  
  -- Project permissions
  ('projects.view', 'projects', 'view', 'View projects', 'projects'),
  ('projects.create', 'projects', 'create', 'Create projects', 'projects'),
  ('projects.edit', 'projects', 'edit', 'Edit projects', 'projects'),
  ('projects.delete', 'projects', 'delete', 'Delete projects', 'projects'),
  ('projects.export', 'projects', 'export', 'Export project data', 'projects'),
  
  -- Architecture permissions
  ('architectures.view', 'architectures', 'view', 'View architectures', 'architectures'),
  ('architectures.create', 'architectures', 'create', 'Create architectures', 'architectures'),
  ('architectures.edit', 'architectures', 'edit', 'Edit architectures', 'architectures'),
  ('architectures.delete', 'architectures', 'delete', 'Delete architectures', 'architectures'),
  ('architectures.approve', 'architectures', 'approve', 'Approve architectures', 'architectures'),
  ('architectures.export', 'architectures', 'export', 'Export architectures', 'architectures'),
  
  -- Deal permissions
  ('deals.view', 'deals', 'view', 'View deals', 'deals'),
  ('deals.create', 'deals', 'create', 'Create deals', 'deals'),
  ('deals.edit', 'deals', 'edit', 'Edit deals', 'deals'),
  ('deals.delete', 'deals', 'delete', 'Delete deals', 'deals'),
  ('deals.approve', 'deals', 'approve', 'Approve deals', 'deals'),
  
  -- Document permissions
  ('documents.view', 'documents', 'view', 'View documents', 'documents'),
  ('documents.create', 'documents', 'create', 'Create/upload documents', 'documents'),
  ('documents.edit', 'documents', 'edit', 'Edit documents', 'documents'),
  ('documents.delete', 'documents', 'delete', 'Delete documents', 'documents'),
  ('documents.approve', 'documents', 'approve', 'Approve documents', 'documents'),
  ('documents.export', 'documents', 'export', 'Export documents', 'documents'),
  
  -- Knowledge Bank permissions
  ('knowledge_bank.view', 'knowledge_bank', 'view', 'View knowledge bank entries', 'knowledge_bank'),
  ('knowledge_bank.create', 'knowledge_bank', 'create', 'Create knowledge bank entries', 'knowledge_bank'),
  ('knowledge_bank.edit', 'knowledge_bank', 'edit', 'Edit knowledge bank entries', 'knowledge_bank'),
  ('knowledge_bank.delete', 'knowledge_bank', 'delete', 'Delete knowledge bank entries', 'knowledge_bank'),
  ('knowledge_bank.approve', 'knowledge_bank', 'approve', 'Approve knowledge bank entries', 'knowledge_bank'),
  ('knowledge_bank.export', 'knowledge_bank', 'export', 'Export knowledge bank', 'knowledge_bank'),
  
  -- RFP permissions
  ('rfp.view', 'rfp', 'view', 'View RFPs', 'rfp'),
  ('rfp.create', 'rfp', 'create', 'Create RFPs', 'rfp'),
  ('rfp.edit', 'rfp', 'edit', 'Edit RFPs', 'rfp'),
  ('rfp.delete', 'rfp', 'delete', 'Delete RFPs', 'rfp'),
  ('rfp.approve', 'rfp', 'approve', 'Approve RFP submissions', 'rfp'),
  ('rfp.export', 'rfp', 'export', 'Export RFPs', 'rfp'),
  
  -- Compliance permissions
  ('compliance.view', 'compliance', 'view', 'View compliance rules and checks', 'compliance'),
  ('compliance.create', 'compliance', 'create', 'Create compliance rules', 'compliance'),
  ('compliance.edit', 'compliance', 'edit', 'Edit compliance rules', 'compliance'),
  ('compliance.delete', 'compliance', 'delete', 'Delete compliance rules', 'compliance'),
  ('compliance.override', 'compliance', 'approve', 'Override compliance warnings', 'compliance'),
  
  -- Integration permissions
  ('integrations.view', 'integrations', 'view', 'View integrations', 'integrations'),
  ('integrations.create', 'integrations', 'create', 'Connect integrations', 'integrations'),
  ('integrations.edit', 'integrations', 'edit', 'Edit integration settings', 'integrations'),
  ('integrations.delete', 'integrations', 'delete', 'Disconnect integrations', 'integrations'),
  
  -- Team/User permissions
  ('users.view', 'users', 'view', 'View team members', 'users'),
  ('users.invite', 'users', 'create', 'Invite users', 'users'),
  ('users.edit', 'users', 'edit', 'Edit user profiles', 'users'),
  ('users.delete', 'users', 'delete', 'Remove users', 'users'),
  ('users.manage_roles', 'users', 'manage', 'Manage user roles', 'users'),
  
  -- Settings permissions
  ('settings.view', 'settings', 'view', 'View settings', 'settings'),
  ('settings.edit', 'settings', 'edit', 'Edit settings', 'settings'),
  ('settings.billing', 'settings', 'manage', 'Manage billing', 'settings'),
  
  -- Support permissions
  ('support.view', 'support', 'view', 'View support tickets', 'support'),
  ('support.create', 'support', 'create', 'Create support tickets', 'support'),
  ('support.manage', 'support', 'manage', 'Manage support tiers', 'support'),
  
  -- Analytics permissions
  ('analytics.view', 'analytics', 'view', 'View analytics', 'analytics'),
  ('analytics.export', 'analytics', 'export', 'Export analytics data', 'analytics'),
  
  -- Admin permissions
  ('tenant.admin', 'tenant', 'admin', 'Full tenant administration', 'admin'),
  ('system.admin', 'system', 'admin', 'System administration (super admin)', 'admin')
ON CONFLICT (name) DO NOTHING;

-- ==========================================
-- SEED DEFAULT SYSTEM ROLES
-- ==========================================

-- Create system roles (tenant_id = NULL means global system roles)
INSERT INTO roles (tenant_id, name, description, is_system_role, priority) VALUES
  (NULL, 'Super Admin', 'Full system access - can manage all tenants', TRUE, 100),
  (NULL, 'Admin', 'Full access to tenant resources and settings', TRUE, 90),
  (NULL, 'Manager', 'Can view, edit, and approve but not delete or manage users', TRUE, 70),
  (NULL, 'Editor', 'Can view and edit documents, RFPs, and knowledge bank', TRUE, 50),
  (NULL, 'Viewer', 'Read-only access to all resources', TRUE, 30),
  (NULL, 'Approver', 'Can approve submissions but not edit', TRUE, 60)
ON CONFLICT (tenant_id, name) DO NOTHING;

-- ==========================================
-- ASSIGN PERMISSIONS TO DEFAULT ROLES
-- ==========================================

-- Super Admin gets all permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'Super Admin' AND r.is_system_role = TRUE
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Admin gets all permissions except system.admin
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'Admin' AND r.is_system_role = TRUE AND p.name != 'system.admin'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Manager permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'Manager' AND r.is_system_role = TRUE 
AND p.action IN ('view', 'create', 'edit', 'approve', 'export')
AND p.name NOT IN ('users.manage_roles', 'settings.billing', 'tenant.admin', 'system.admin')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Editor permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'Editor' AND r.is_system_role = TRUE 
AND p.action IN ('view', 'create', 'edit')
AND p.category IN ('documents', 'knowledge_bank', 'rfp', 'architectures', 'projects', 'organizations')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Viewer permissions (view only)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'Viewer' AND r.is_system_role = TRUE 
AND p.action = 'view'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Approver permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'Approver' AND r.is_system_role = TRUE 
AND (p.action IN ('view', 'approve') OR p.name IN ('documents.export', 'rfp.export'))
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- ==========================================
-- RLS POLICIES FOR RBAC TABLES
-- ==========================================

ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

-- Roles: Users can see system roles and their tenant's custom roles
DROP POLICY IF EXISTS tenant_isolation_roles ON roles;
CREATE POLICY tenant_isolation_roles ON roles
  FOR ALL
  USING (tenant_id IS NULL OR tenant_id = get_current_tenant_id());

-- Role permissions: Visible based on role visibility
DROP POLICY IF EXISTS tenant_isolation_role_permissions ON role_permissions;
CREATE POLICY tenant_isolation_role_permissions ON role_permissions
  FOR ALL
  USING (
    role_id IN (
      SELECT id FROM roles 
      WHERE tenant_id IS NULL OR tenant_id = get_current_tenant_id()
    )
  );

-- User roles: Users can see role assignments in their tenant
DROP POLICY IF EXISTS tenant_isolation_user_roles ON user_roles;
CREATE POLICY tenant_isolation_user_roles ON user_roles
  FOR ALL
  USING (tenant_id = get_current_tenant_id());

-- ==========================================
-- HELPER FUNCTIONS FOR RBAC
-- ==========================================

-- Function to check if user has a specific permission
CREATE OR REPLACE FUNCTION user_has_permission(
  p_user_id VARCHAR(36),
  p_tenant_id VARCHAR(36),
  p_permission_name VARCHAR(100)
)
RETURNS BOOLEAN AS $$
DECLARE
  has_perm BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM user_roles ur
    INNER JOIN role_permissions rp ON ur.role_id = rp.role_id
    INNER JOIN permissions p ON rp.permission_id = p.id
    WHERE ur.user_id = p_user_id
    AND ur.tenant_id = p_tenant_id
    AND p.name = p_permission_name
    AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
  ) INTO has_perm;
  
  RETURN has_perm;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if user can perform action on resource
CREATE OR REPLACE FUNCTION user_can_perform(
  p_user_id VARCHAR(36),
  p_tenant_id VARCHAR(36),
  p_resource VARCHAR(100),
  p_action VARCHAR(50)
)
RETURNS BOOLEAN AS $$
DECLARE
  can_perform BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM user_roles ur
    INNER JOIN role_permissions rp ON ur.role_id = rp.role_id
    INNER JOIN permissions p ON rp.permission_id = p.id
    WHERE ur.user_id = p_user_id
    AND ur.tenant_id = p_tenant_id
    AND p.resource = p_resource
    AND p.action = p_action
    AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
  ) INTO can_perform;
  
  RETURN can_perform;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get all permissions for a user in a tenant
CREATE OR REPLACE FUNCTION get_user_permissions(
  p_user_id VARCHAR(36),
  p_tenant_id VARCHAR(36)
)
RETURNS TABLE (
  permission_name VARCHAR(100),
  resource VARCHAR(100),
  action VARCHAR(50)
) AS $$
BEGIN
  RETURN QUERY
  SELECT DISTINCT p.name, p.resource, p.action
  FROM user_roles ur
  INNER JOIN role_permissions rp ON ur.role_id = rp.role_id
  INNER JOIN permissions p ON rp.permission_id = p.id
  WHERE ur.user_id = p_user_id
  AND ur.tenant_id = p_tenant_id
  AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
  ORDER BY p.resource, p.action;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user's roles in a tenant
CREATE OR REPLACE FUNCTION get_user_roles_in_tenant(
  p_user_id VARCHAR(36),
  p_tenant_id VARCHAR(36)
)
RETURNS TABLE (
  role_id INTEGER,
  role_name VARCHAR(100),
  is_system_role BOOLEAN,
  assigned_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT r.id, r.name, r.is_system_role, ur.assigned_at
  FROM user_roles ur
  INNER JOIN roles r ON ur.role_id = r.id
  WHERE ur.user_id = p_user_id
  AND ur.tenant_id = p_tenant_id
  AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
  ORDER BY r.priority DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get highest priority role for user
CREATE OR REPLACE FUNCTION get_user_primary_role(
  p_user_id VARCHAR(36),
  p_tenant_id VARCHAR(36)
)
RETURNS VARCHAR(100) AS $$
DECLARE
  primary_role VARCHAR(100);
BEGIN
  SELECT r.name INTO primary_role
  FROM user_roles ur
  INNER JOIN roles r ON ur.role_id = r.id
  WHERE ur.user_id = p_user_id
  AND ur.tenant_id = p_tenant_id
  AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
  ORDER BY r.priority DESC
  LIMIT 1;
  
  RETURN COALESCE(primary_role, 'Viewer');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
`;

// TypeScript interfaces for RBAC
export interface Permission {
  id: number;
  name: string;
  resource: string;
  action: 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'manage' | 'admin';
  description?: string;
  category: string;
  created_at: Date;
}

export interface Role {
  id: number;
  tenant_id?: string;
  name: string;
  description?: string;
  is_system_role: boolean;
  priority: number;
  created_at: Date;
  updated_at: Date;
}

export interface RolePermission {
  id: number;
  role_id: number;
  permission_id: number;
  granted_at: Date;
}

export interface UserRole {
  id: number;
  user_id: string;
  role_id: number;
  tenant_id: string;
  assigned_by?: string;
  assigned_at: Date;
  expires_at?: Date;
}

export interface CreateRoleInput {
  name: string;
  description?: string;
  permissions: string[]; // Array of permission names
}

export interface UpdateRoleInput {
  name?: string;
  description?: string;
  permissions?: string[];
}

export interface AssignRoleInput {
  user_id: string;
  role_id: number;
  expires_at?: Date;
}

// Permission check types
export type ResourceType = 
  | 'organizations'
  | 'projects'
  | 'architectures'
  | 'deals'
  | 'documents'
  | 'knowledge_bank'
  | 'rfp'
  | 'compliance'
  | 'integrations'
  | 'users'
  | 'settings'
  | 'support'
  | 'analytics'
  | 'tenant'
  | 'system';

export type ActionType = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'manage' | 'admin';

// Default role names
export const DEFAULT_ROLES = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  EDITOR: 'Editor',
  VIEWER: 'Viewer',
  APPROVER: 'Approver',
} as const;

// Permission name builder
export function buildPermissionName(resource: ResourceType, action: ActionType): string {
  return `${resource}.${action}`;
}
