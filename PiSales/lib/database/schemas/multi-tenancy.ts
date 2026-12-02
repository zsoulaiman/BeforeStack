/**
 * Multi-Tenancy Schema
 * Foundation for tenant isolation across the platform
 * 
 * Tables:
 * - tenants: Core tenant information
 * - tenant_users: Junction table for user-tenant relationships
 * - tenant_invitations: Pending invitations to join tenants
 * 
 * All existing tables will have tenant_id added as a foreign key
 * Row Level Security (RLS) policies ensure data isolation
 */

// ==========================================
// MULTI-TENANCY SCHEMA
// ==========================================

export const MULTI_TENANCY_SCHEMA = `
-- ==========================================
-- TENANTS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS tenants (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  settings JSONB DEFAULT '{
    "branding": {
      "primaryColor": "#6A5ACD",
      "logo": null
    },
    "features": {
      "knowledgeBank": true,
      "rfpManager": true,
      "compliance": true,
      "integrations": true
    },
    "limits": {
      "maxUsers": 50,
      "maxProjects": 100,
      "maxStorageGB": 50
    }
  }'::jsonb,
  logo_url TEXT,
  domain VARCHAR(255),
  subscription_tier VARCHAR(50) DEFAULT 'standard' CHECK (subscription_tier IN ('free', 'standard', 'professional', 'enterprise')),
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'cancelled', 'trial')),
  trial_ends_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants(slug);
CREATE INDEX IF NOT EXISTS idx_tenants_domain ON tenants(domain);
CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);

-- ==========================================
-- TENANT USERS JUNCTION TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS tenant_users (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(50) DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'manager', 'member', 'viewer', 'guest')),
  invited_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_active_at TIMESTAMP WITH TIME ZONE,
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending')),
  UNIQUE(tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant ON tenant_users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_users_user ON tenant_users(user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_users_role ON tenant_users(role);

-- ==========================================
-- TENANT INVITATIONS
-- ==========================================

CREATE TABLE IF NOT EXISTS tenant_invitations (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  role VARCHAR(50) DEFAULT 'member' CHECK (role IN ('admin', 'manager', 'member', 'viewer', 'guest')),
  invited_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token VARCHAR(64) UNIQUE NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  accepted_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, email)
);

CREATE INDEX IF NOT EXISTS idx_tenant_invitations_token ON tenant_invitations(token);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_email ON tenant_invitations(email);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_tenant ON tenant_invitations(tenant_id);

-- ==========================================
-- ADD TENANT_ID TO EXISTING TABLES
-- ==========================================

-- Add tenant_id to organizations
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='organizations' AND column_name='tenant_id') THEN
    ALTER TABLE organizations ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_organizations_tenant ON organizations(tenant_id);
  END IF;
END $$;

-- Add tenant_id to projects
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='projects' AND column_name='tenant_id') THEN
    ALTER TABLE projects ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_projects_tenant ON projects(tenant_id);
  END IF;
END $$;

-- Add tenant_id to architectures
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='architectures' AND column_name='tenant_id') THEN
    ALTER TABLE architectures ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_architectures_tenant ON architectures(tenant_id);
  END IF;
END $$;

-- Add tenant_id to deals
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='deals' AND column_name='tenant_id') THEN
    ALTER TABLE deals ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_deals_tenant ON deals(tenant_id);
  END IF;
END $$;

-- Add tenant_id to documents
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='documents' AND column_name='tenant_id') THEN
    ALTER TABLE documents ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_documents_tenant ON documents(tenant_id);
  END IF;
END $$;

-- Add tenant_id to chat_sessions
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='chat_sessions' AND column_name='tenant_id') THEN
    ALTER TABLE chat_sessions ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_chat_sessions_tenant ON chat_sessions(tenant_id);
  END IF;
END $$;

-- Add tenant_id to recommendations
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='recommendations' AND column_name='tenant_id') THEN
    ALTER TABLE recommendations ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_recommendations_tenant ON recommendations(tenant_id);
  END IF;
END $$;

-- Add tenant_id to activity_log
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='activity_log' AND column_name='tenant_id') THEN
    ALTER TABLE activity_log ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_activity_log_tenant ON activity_log(tenant_id);
  END IF;
END $$;

-- Add tenant_id to file_uploads
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='file_uploads' AND column_name='tenant_id') THEN
    ALTER TABLE file_uploads ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_file_uploads_tenant ON file_uploads(tenant_id);
  END IF;
END $$;

-- Add tenant_id to share_links
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='share_links' AND column_name='tenant_id') THEN
    ALTER TABLE share_links ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_share_links_tenant ON share_links(tenant_id);
  END IF;
END $$;

-- Add tenant_id to qa_data
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name='qa_data' AND column_name='tenant_id') THEN
    ALTER TABLE qa_data ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_qa_data_tenant ON qa_data(tenant_id);
  END IF;
END $$;

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================
-- NOTE: RLS is DISABLED by default to allow normal operations.
-- Enable RLS only when full tenant context management is implemented.
-- To enable, uncomment the ALTER TABLE statements below.

-- IMPORTANT: RLS policies require setting app.current_tenant_id before queries:
-- SET app.current_tenant_id = 'tenant-uuid-here';
-- Or use: SELECT set_current_tenant('tenant-uuid-here');

-- For now, RLS is disabled to prevent blocking normal operations
-- Uncomment these lines when ready to enforce tenant isolation:

-- ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE tenant_users ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE architectures ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE deals ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE recommendations ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE file_uploads ENABLE ROW LEVEL SECURITY;

-- Create function to get current tenant from session
CREATE OR REPLACE FUNCTION get_current_tenant_id()
RETURNS VARCHAR(36) AS $$
BEGIN
  RETURN current_setting('app.current_tenant_id', true);
EXCEPTION
  WHEN OTHERS THEN
    RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to check if user belongs to tenant
CREATE OR REPLACE FUNCTION user_belongs_to_tenant(p_user_id VARCHAR(36), p_tenant_id VARCHAR(36))
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM tenant_users 
    WHERE user_id = p_user_id 
    AND tenant_id = p_tenant_id 
    AND status = 'active'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RLS Policy for organizations: Users can only see organizations in their tenant
DROP POLICY IF EXISTS tenant_isolation_organizations ON organizations;
CREATE POLICY tenant_isolation_organizations ON organizations
  FOR ALL
  USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

-- RLS Policy for projects: Users can only see projects in their tenant
DROP POLICY IF EXISTS tenant_isolation_projects ON projects;
CREATE POLICY tenant_isolation_projects ON projects
  FOR ALL
  USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

-- RLS Policy for architectures: Users can only see architectures in their tenant
DROP POLICY IF EXISTS tenant_isolation_architectures ON architectures;
CREATE POLICY tenant_isolation_architectures ON architectures
  FOR ALL
  USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

-- RLS Policy for deals: Users can only see deals in their tenant
DROP POLICY IF EXISTS tenant_isolation_deals ON deals;
CREATE POLICY tenant_isolation_deals ON deals
  FOR ALL
  USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

-- RLS Policy for documents: Users can only see documents in their tenant
DROP POLICY IF EXISTS tenant_isolation_documents ON documents;
CREATE POLICY tenant_isolation_documents ON documents
  FOR ALL
  USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

-- RLS Policy for chat_sessions: Users can only see chat sessions in their tenant
DROP POLICY IF EXISTS tenant_isolation_chat_sessions ON chat_sessions;
CREATE POLICY tenant_isolation_chat_sessions ON chat_sessions
  FOR ALL
  USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

-- RLS Policy for recommendations: Users can only see recommendations in their tenant
DROP POLICY IF EXISTS tenant_isolation_recommendations ON recommendations;
CREATE POLICY tenant_isolation_recommendations ON recommendations
  FOR ALL
  USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

-- RLS Policy for activity_log: Users can only see activity in their tenant
DROP POLICY IF EXISTS tenant_isolation_activity_log ON activity_log;
CREATE POLICY tenant_isolation_activity_log ON activity_log
  FOR ALL
  USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

-- RLS Policy for file_uploads: Users can only see uploads in their tenant
DROP POLICY IF EXISTS tenant_isolation_file_uploads ON file_uploads;
CREATE POLICY tenant_isolation_file_uploads ON file_uploads
  FOR ALL
  USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

-- ==========================================
-- HELPER FUNCTIONS
-- ==========================================

-- Function to set current tenant for session
CREATE OR REPLACE FUNCTION set_current_tenant(p_tenant_id VARCHAR(36))
RETURNS VOID AS $$
BEGIN
  PERFORM set_config('app.current_tenant_id', p_tenant_id, false);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get tenant by slug
CREATE OR REPLACE FUNCTION get_tenant_by_slug(p_slug VARCHAR(100))
RETURNS TABLE (
  id VARCHAR(36),
  name VARCHAR(255),
  slug VARCHAR(100),
  settings JSONB,
  logo_url TEXT,
  domain VARCHAR(255),
  subscription_tier VARCHAR(50),
  status VARCHAR(20)
) AS $$
BEGIN
  RETURN QUERY
  SELECT t.id, t.name, t.slug, t.settings, t.logo_url, t.domain, t.subscription_tier, t.status
  FROM tenants t
  WHERE t.slug = p_slug AND t.status = 'active';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get tenant by domain
CREATE OR REPLACE FUNCTION get_tenant_by_domain(p_domain VARCHAR(255))
RETURNS TABLE (
  id VARCHAR(36),
  name VARCHAR(255),
  slug VARCHAR(100),
  settings JSONB,
  logo_url TEXT,
  domain VARCHAR(255),
  subscription_tier VARCHAR(50),
  status VARCHAR(20)
) AS $$
BEGIN
  RETURN QUERY
  SELECT t.id, t.name, t.slug, t.settings, t.logo_url, t.domain, t.subscription_tier, t.status
  FROM tenants t
  WHERE t.domain = p_domain AND t.status = 'active';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user's tenants
CREATE OR REPLACE FUNCTION get_user_tenants(p_user_id VARCHAR(36))
RETURNS TABLE (
  tenant_id VARCHAR(36),
  tenant_name VARCHAR(255),
  tenant_slug VARCHAR(100),
  user_role VARCHAR(50),
  joined_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT t.id, t.name, t.slug, tu.role, tu.joined_at
  FROM tenants t
  INNER JOIN tenant_users tu ON t.id = tu.tenant_id
  WHERE tu.user_id = p_user_id AND tu.status = 'active' AND t.status = 'active'
  ORDER BY tu.joined_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
`;

// TypeScript interfaces for multi-tenancy
export interface Tenant {
  id: string;
  name: string;
  slug: string;
  settings: TenantSettings;
  logo_url?: string;
  domain?: string;
  subscription_tier: 'free' | 'standard' | 'professional' | 'enterprise';
  status: 'active' | 'suspended' | 'cancelled' | 'trial';
  trial_ends_at?: Date;
  created_at: Date;
  updated_at: Date;
}

export interface TenantSettings {
  branding: {
    primaryColor: string;
    logo?: string;
  };
  features: {
    knowledgeBank: boolean;
    rfpManager: boolean;
    compliance: boolean;
    integrations: boolean;
  };
  limits: {
    maxUsers: number;
    maxProjects: number;
    maxStorageGB: number;
  };
}

export interface TenantUser {
  id: number;
  tenant_id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'manager' | 'member' | 'viewer' | 'guest';
  invited_by?: string;
  joined_at: Date;
  last_active_at?: Date;
  status: 'active' | 'suspended' | 'pending';
}

export interface TenantInvitation {
  id: string;
  tenant_id: string;
  email: string;
  role: 'admin' | 'manager' | 'member' | 'viewer' | 'guest';
  invited_by: string;
  token: string;
  expires_at: Date;
  accepted_at?: Date;
  created_at: Date;
}

export interface CreateTenantInput {
  name: string;
  slug: string;
  settings?: Partial<TenantSettings>;
  logo_url?: string;
  domain?: string;
  subscription_tier?: 'free' | 'standard' | 'professional' | 'enterprise';
}

export interface UpdateTenantInput {
  name?: string;
  settings?: Partial<TenantSettings>;
  logo_url?: string;
  domain?: string;
  subscription_tier?: 'free' | 'standard' | 'professional' | 'enterprise';
  status?: 'active' | 'suspended' | 'cancelled' | 'trial';
}

export interface InviteUserInput {
  email: string;
  role: 'admin' | 'manager' | 'member' | 'viewer' | 'guest';
}
