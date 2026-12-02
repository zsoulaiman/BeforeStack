/**
 * Enterprise Platform Database - /enterprise-platform
 * PostgreSQL connection and schema for the enterprise platform
 * Separate database with additional enterprise features
 */

import { Pool, PoolClient } from 'pg';
import { getAllFeatureSchemas } from './schemas';

// Enterprise Database Connection
const enterprisePool = new Pool({
  connectionString: process.env.ENTERPRISE_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/enterprise_db',
});

export { enterprisePool };

// Schema creation SQL
export const ENTERPRISE_SCHEMA = `
-- ==========================================
-- USERS & AUTHENTICATION (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  username VARCHAR(100) UNIQUE,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255),
  name VARCHAR(255),
  phone VARCHAR(50),
  company VARCHAR(255),
  role VARCHAR(50) DEFAULT 'user',
  bio TEXT,
  profile_picture TEXT,
  image TEXT,
  iap_user_id VARCHAR(255) UNIQUE,
  department VARCHAR(100),
  job_title VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_login TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_iap ON users(iap_user_id);

-- ==========================================
-- ORGANIZATIONS (Enterprise - Multi-tenant)
-- ==========================================

CREATE TABLE IF NOT EXISTS organizations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  logo_url TEXT,
  industry VARCHAR(100),
  size VARCHAR(50),
  billing_email VARCHAR(255),
  subscription_tier VARCHAR(50) DEFAULT 'ENTERPRISE',
  settings JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_members (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) DEFAULT 'MEMBER' CHECK (role IN ('OWNER', 'ADMIN', 'ARCHITECT', 'MEMBER', 'VIEWER')),
  permissions JSONB DEFAULT '[]'::jsonb,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id);

-- ==========================================
-- PROJECTS (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  client_name VARCHAR(255) NOT NULL,
  provider VARCHAR(10) DEFAULT 'GCP' CHECK (provider IN ('GCP', 'AWS', 'AZURE', 'MULTI')),
  purpose TEXT,
  description TEXT,
  icon_url TEXT,
  service_account_path TEXT,
  service_account_loaded BOOLEAN DEFAULT FALSE,
  architects TEXT,
  status VARCHAR(20) DEFAULT 'ONGOING' CHECK (status IN ('ONGOING', 'CLOSED', 'ARCHIVED', 'ON_HOLD')),
  priority VARCHAR(10) DEFAULT 'MEDIUM' CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  budget DECIMAL(15, 2),
  estimated_value DECIMAL(15, 2),
  start_date DATE,
  target_end_date DATE,
  closed_at TIMESTAMP WITH TIME ZONE,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_org ON projects(organization_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_priority ON projects(priority);

CREATE TABLE IF NOT EXISTS project_members (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) DEFAULT 'MEMBER' CHECK (role IN ('LEAD', 'ARCHITECT', 'ENGINEER', 'MEMBER', 'VIEWER')),
  responsibilities TEXT,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_project_members_project ON project_members(project_id);
CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members(user_id);

-- ==========================================
-- ARCHITECTURES (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS architectures (
  id SERIAL PRIMARY KEY,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  shapes JSONB DEFAULT '[]'::jsonb,
  connections JSONB DEFAULT '[]'::jsonb,
  thumbnail TEXT,
  is_template BOOLEAN DEFAULT FALSE,
  template_category VARCHAR(100),
  tags TEXT[],
  compliance_status VARCHAR(50),
  review_status VARCHAR(50) DEFAULT 'DRAFT' CHECK (review_status IN ('DRAFT', 'IN_REVIEW', 'APPROVED', 'REJECTED')),
  reviewed_by VARCHAR(36),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_architectures_project ON architectures(project_id);
CREATE INDEX IF NOT EXISTS idx_architectures_user ON architectures(user_id);
CREATE INDEX IF NOT EXISTS idx_architectures_template ON architectures(is_template);

CREATE TABLE IF NOT EXISTS architecture_versions (
  id SERIAL PRIMARY KEY,
  architecture_id INTEGER NOT NULL REFERENCES architectures(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  shapes JSONB DEFAULT '[]'::jsonb,
  connections JSONB DEFAULT '[]'::jsonb,
  change_note TEXT,
  created_by VARCHAR(36),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(architecture_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_arch_versions_arch ON architecture_versions(architecture_id);

-- ==========================================
-- Q&A DATA (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS qa_data (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE UNIQUE,
  sections JSONB DEFAULT '[]'::jsonb,
  completion_percentage INTEGER DEFAULT 0,
  last_updated_by VARCHAR(36),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qa_project ON qa_data(project_id);

-- ==========================================
-- PRESALES DEALS (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS deals (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  client_name VARCHAR(255),
  value DECIMAL(15, 2) DEFAULT 0,
  currency VARCHAR(3) DEFAULT 'USD',
  stage VARCHAR(20) DEFAULT 'SALES' CHECK (stage IN ('SALES', 'REQUIREMENTS', 'PROPOSAL', 'SUBMISSION', 'UPDATE', 'RENEWAL', 'WON', 'LOST')),
  priority VARCHAR(10) DEFAULT 'MEDIUM' CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  probability INTEGER DEFAULT 50 CHECK (probability >= 0 AND probability <= 100),
  due_date DATE,
  description TEXT,
  assigned_to VARCHAR(255),
  sales_rep VARCHAR(255),
  technical_lead VARCHAR(255),
  competitors TEXT[],
  win_reasons TEXT[],
  loss_reasons TEXT[],
  next_steps TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  closed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_deals_project ON deals(project_id);
CREATE INDEX IF NOT EXISTS idx_deals_stage ON deals(stage);
CREATE INDEX IF NOT EXISTS idx_deals_priority ON deals(priority);

CREATE TABLE IF NOT EXISTS deal_documents (
  id SERIAL PRIMARY KEY,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50),
  file_url TEXT NOT NULL,
  file_size INTEGER,
  analysis TEXT,
  analyzed_at TIMESTAMP WITH TIME ZONE,
  created_by VARCHAR(36),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deal_docs_deal ON deal_documents(deal_id);

CREATE TABLE IF NOT EXISTS deal_activities (
  id SERIAL PRIMARY KEY,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,
  description TEXT,
  metadata JSONB,
  created_by VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deal_activities_deal ON deal_activities(deal_id);

-- ==========================================
-- DOCUMENTS (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  architecture_id INTEGER REFERENCES architectures(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(20) DEFAULT 'GENERATED' CHECK (type IN ('GENERATED', 'UPLOADED', 'TEMPLATE', 'PROPOSAL', 'CONTRACT')),
  content TEXT,
  file_url TEXT,
  file_size INTEGER,
  mime_type VARCHAR(100),
  version INTEGER DEFAULT 1,
  status VARCHAR(20) DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED')),
  approved_by VARCHAR(36),
  approved_at TIMESTAMP WITH TIME ZONE,
  created_by VARCHAR(36),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project_id);
CREATE INDEX IF NOT EXISTS idx_documents_arch ON documents(architecture_id);
CREATE INDEX IF NOT EXISTS idx_documents_type ON documents(type);

-- ==========================================
-- CHAT SESSIONS (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS chat_sessions (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(255),
  mode VARCHAR(20) DEFAULT 'GENERAL' CHECK (mode IN ('GENERAL', 'PROPOSAL', 'ARCHITECTURE', 'FINOPS', 'SALES', 'COMPLIANCE')),
  context JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_project ON chat_sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user ON chat_sessions(user_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  session_id INTEGER NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('USER', 'ASSISTANT', 'SYSTEM')),
  content TEXT NOT NULL,
  metadata JSONB,
  tokens_used INTEGER,
  model VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id);

-- ==========================================
-- RECOMMENDATIONS (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS recommendations (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  architecture_id INTEGER REFERENCES architectures(id) ON DELETE SET NULL,
  category VARCHAR(20) NOT NULL CHECK (category IN ('PERFORMANCE', 'SECURITY', 'COST', 'RELIABILITY', 'COMPLIANCE')),
  severity VARCHAR(10) NOT NULL CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  action TEXT NOT NULL,
  estimated_impact TEXT,
  estimated_savings DECIMAL(15, 2),
  status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'RESOLVED', 'DISMISSED', 'DEFERRED')),
  assigned_to VARCHAR(36),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolved_by VARCHAR(36)
);

CREATE INDEX IF NOT EXISTS idx_recommendations_project ON recommendations(project_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_status ON recommendations(status);
CREATE INDEX IF NOT EXISTS idx_recommendations_category ON recommendations(category);

-- ==========================================
-- TEAM & COLLABORATION
-- ==========================================

CREATE TABLE IF NOT EXISTS team_members (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_name VARCHAR(100),
  specialization VARCHAR(100),
  availability VARCHAR(50) DEFAULT 'AVAILABLE',
  hourly_rate DECIMAL(10, 2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_members_org ON team_members(organization_id);

-- ==========================================
-- ANALYTICS & METRICS
-- ==========================================

CREATE TABLE IF NOT EXISTS project_metrics (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  metric_date DATE NOT NULL,
  deals_count INTEGER DEFAULT 0,
  deals_value DECIMAL(15, 2) DEFAULT 0,
  architectures_count INTEGER DEFAULT 0,
  documents_count INTEGER DEFAULT 0,
  chat_sessions_count INTEGER DEFAULT 0,
  recommendations_resolved INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(project_id, metric_date)
);

CREATE INDEX IF NOT EXISTS idx_project_metrics_project ON project_metrics(project_id);
CREATE INDEX IF NOT EXISTS idx_project_metrics_date ON project_metrics(metric_date);

-- ==========================================
-- ACTIVITY LOG (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS activity_log (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50),
  entity_id VARCHAR(50),
  old_value JSONB,
  new_value JSONB,
  metadata JSONB,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_org ON activity_log(organization_id);
CREATE INDEX IF NOT EXISTS idx_activity_project ON activity_log(project_id);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at);

-- ==========================================
-- SHARE LINKS (Enterprise)
-- ==========================================

CREATE TABLE IF NOT EXISTS share_links (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  token VARCHAR(64) UNIQUE NOT NULL,
  client_email VARCHAR(255),
  client_name VARCHAR(255),
  permissions JSONB DEFAULT '{"view_architecture": true, "view_documents": true, "view_qa": false, "comment": false}'::jsonb,
  password_hash VARCHAR(255),
  max_views INTEGER,
  view_count INTEGER DEFAULT 0,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_by VARCHAR(36),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_accessed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_share_links_token ON share_links(token);
CREATE INDEX IF NOT EXISTS idx_share_links_project ON share_links(project_id);

-- ==========================================
-- FILE UPLOADS TRACKING
-- ==========================================

CREATE TABLE IF NOT EXISTS file_uploads (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  original_name VARCHAR(255) NOT NULL,
  storage_path TEXT NOT NULL,
  storage_url TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  mime_type VARCHAR(100),
  upload_type VARCHAR(50) NOT NULL CHECK (upload_type IN ('LOGO', 'ICON', 'SERVICE_ACCOUNT', 'DOCUMENT', 'ATTACHMENT', 'PROPOSAL', 'CONTRACT')),
  checksum VARCHAR(64),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_file_uploads_user ON file_uploads(user_id);
CREATE INDEX IF NOT EXISTS idx_file_uploads_org ON file_uploads(organization_id);
CREATE INDEX IF NOT EXISTS idx_file_uploads_project ON file_uploads(project_id);

-- ==========================================
-- COMPLIANCE & AUDIT
-- ==========================================

CREATE TABLE IF NOT EXISTS compliance_checks (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  architecture_id INTEGER REFERENCES architectures(id) ON DELETE SET NULL,
  framework VARCHAR(50) NOT NULL,
  check_name VARCHAR(255) NOT NULL,
  status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PASSED', 'FAILED', 'WARNING', 'PENDING', 'NOT_APPLICABLE')),
  details TEXT,
  remediation TEXT,
  checked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  checked_by VARCHAR(36)
);

CREATE INDEX IF NOT EXISTS idx_compliance_project ON compliance_checks(project_id);
CREATE INDEX IF NOT EXISTS idx_compliance_framework ON compliance_checks(framework);

-- ==========================================
-- NOTIFICATIONS
-- ==========================================

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT,
  link TEXT,
  read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);

-- ==========================================
-- UPDATED_AT TRIGGER FUNCTION
-- ==========================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply triggers to tables with updated_at
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN 
    SELECT table_name FROM information_schema.columns 
    WHERE column_name = 'updated_at' 
    AND table_schema = 'public'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS update_%I_updated_at ON %I', t, t);
    EXECUTE format('CREATE TRIGGER update_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()', t, t);
  END LOOP;
END;
$$;
`;

// Initialize database schema
export async function initializeEnterpriseDatabase(includeFeatures: boolean = true): Promise<void> {
  const client = await enterprisePool.connect();
  try {
    // Initialize core enterprise schema
    await client.query(ENTERPRISE_SCHEMA);
    console.log('✅ Enterprise database core schema initialized');
    
    // Initialize feature schemas (enabled by default for enterprise)
    if (includeFeatures) {
      const featureSchemas = getAllFeatureSchemas();
      for (const schema of featureSchemas) {
        await client.query(schema);
      }
      console.log('✅ Enterprise database feature schemas initialized (Multi-Tenancy, RBAC, Knowledge Bank, RFP, Integrations, Compliance, Support Tiers)');
    }
  } catch (error) {
    console.error('❌ Failed to initialize enterprise database:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Initialize only feature schemas (for existing databases)
export async function initializeEnterpriseFeatures(): Promise<void> {
  const client = await enterprisePool.connect();
  try {
    const featureSchemas = getAllFeatureSchemas();
    for (const schema of featureSchemas) {
      await client.query(schema);
    }
    console.log('✅ Enterprise feature schemas initialized');
  } catch (error) {
    console.error('❌ Failed to initialize enterprise features:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Helper function to get a client from the pool
export async function getEnterpriseClient(): Promise<PoolClient> {
  return enterprisePool.connect();
}

// Transaction helper
export async function withEnterpriseTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await enterprisePool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
