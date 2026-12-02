#!/usr/bin/env node
/**
 * Database Initialization Script
 */

const { Pool } = require('pg');

// Database configurations
const PLATFORM_DB_URL = process.env.PLATFORM_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/platform_db';
const ENTERPRISE_DB_URL = process.env.ENTERPRISE_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/enterprise_db';

// Platform Schema SQL
const PLATFORM_SCHEMA = `
-- USERS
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
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_login TIMESTAMP WITH TIME ZONE
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

-- ORGANIZATIONS
CREATE TABLE IF NOT EXISTS organizations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  logo_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ORGANIZATION MEMBERS
CREATE TABLE IF NOT EXISTS organization_members (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) DEFAULT 'MEMBER',
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(organization_id, user_id)
);

-- PROJECTS
CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  client_name VARCHAR(255) NOT NULL,
  provider VARCHAR(10) DEFAULT 'GCP',
  purpose TEXT,
  description TEXT,
  icon_url TEXT,
  service_account_path TEXT,
  service_account_loaded BOOLEAN DEFAULT FALSE,
  architects TEXT,
  status VARCHAR(20) DEFAULT 'ONGOING',
  closed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projects_org ON projects(organization_id);

-- PROJECT MEMBERS
CREATE TABLE IF NOT EXISTS project_members (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) DEFAULT 'MEMBER',
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(project_id, user_id)
);

-- ARCHITECTURES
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
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_architectures_user ON architectures(user_id);

-- ARCHITECTURE VERSIONS
CREATE TABLE IF NOT EXISTS architecture_versions (
  id SERIAL PRIMARY KEY,
  architecture_id INTEGER NOT NULL REFERENCES architectures(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  shapes JSONB DEFAULT '[]'::jsonb,
  connections JSONB DEFAULT '[]'::jsonb,
  change_note TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(architecture_id, version_number)
);

-- QA DATA
CREATE TABLE IF NOT EXISTS qa_data (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE UNIQUE,
  sections JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- DEALS
CREATE TABLE IF NOT EXISTS deals (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  client_name VARCHAR(255),
  value DECIMAL(15, 2) DEFAULT 0,
  stage VARCHAR(20) DEFAULT 'SALES',
  priority VARCHAR(10) DEFAULT 'MEDIUM',
  due_date DATE,
  description TEXT,
  assigned_to VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  closed_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX IF NOT EXISTS idx_deals_project ON deals(project_id);

-- DEAL DOCUMENTS
CREATE TABLE IF NOT EXISTS deal_documents (
  id SERIAL PRIMARY KEY,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50),
  file_url TEXT NOT NULL,
  file_size INTEGER,
  analysis TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- DEAL ACTIVITIES
CREATE TABLE IF NOT EXISTS deal_activities (
  id SERIAL PRIMARY KEY,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,
  description TEXT,
  metadata JSONB,
  created_by VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- DOCUMENTS
CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  architecture_id INTEGER REFERENCES architectures(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(20) DEFAULT 'GENERATED',
  content TEXT,
  file_url TEXT,
  file_size INTEGER,
  mime_type VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project_id);

-- CHAT SESSIONS
CREATE TABLE IF NOT EXISTS chat_sessions (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(255),
  mode VARCHAR(20) DEFAULT 'GENERAL',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_project ON chat_sessions(project_id);

-- CHAT MESSAGES
CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  session_id INTEGER NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RECOMMENDATIONS
CREATE TABLE IF NOT EXISTS recommendations (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  category VARCHAR(20) NOT NULL,
  severity VARCHAR(10) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  action TEXT NOT NULL,
  status VARCHAR(20) DEFAULT 'PENDING',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  resolved_at TIMESTAMP WITH TIME ZONE
);

-- ACTIVITY LOG
CREATE TABLE IF NOT EXISTS activity_log (
  id SERIAL PRIMARY KEY,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50),
  entity_id VARCHAR(50),
  metadata JSONB,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- SHARE LINKS
CREATE TABLE IF NOT EXISTS share_links (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  token VARCHAR(64) UNIQUE NOT NULL,
  client_email VARCHAR(255),
  permissions JSONB DEFAULT '{"view_architecture": true, "view_documents": true}'::jsonb,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_accessed_at TIMESTAMP WITH TIME ZONE
);

-- FILE UPLOADS
CREATE TABLE IF NOT EXISTS file_uploads (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  original_name VARCHAR(255) NOT NULL,
  storage_path TEXT NOT NULL,
  storage_url TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  mime_type VARCHAR(100),
  upload_type VARCHAR(50) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
`;

// Enterprise Schema SQL (same as platform + extras)
const ENTERPRISE_SCHEMA = PLATFORM_SCHEMA + `

-- TEAM MEMBERS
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

-- PROJECT METRICS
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

-- COMPLIANCE CHECKS
CREATE TABLE IF NOT EXISTS compliance_checks (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  architecture_id INTEGER REFERENCES architectures(id) ON DELETE SET NULL,
  framework VARCHAR(50) NOT NULL,
  check_name VARCHAR(255) NOT NULL,
  status VARCHAR(20) DEFAULT 'PENDING',
  details TEXT,
  remediation TEXT,
  checked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  checked_by VARCHAR(36)
);

-- NOTIFICATIONS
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
`;

async function initializePlatformSchema() {
  const pool = new Pool({ connectionString: PLATFORM_DB_URL });
  
  try {
    await pool.query(PLATFORM_SCHEMA);
    console.log('✅ Platform database schema initialized');
  } finally {
    await pool.end();
  }
}

async function initializeEnterpriseSchema() {
  const pool = new Pool({ connectionString: ENTERPRISE_DB_URL });
  
  try {
    await pool.query(ENTERPRISE_SCHEMA);
    console.log('✅ Enterprise database schema initialized');
  } finally {
    await pool.end();
  }
}

async function main() {
  console.log('🚀 Starting database initialization...\n');
  
  try {
    console.log('📋 Initializing schemas...');
    await initializePlatformSchema();
    await initializeEnterpriseSchema();
    console.log('');
    
    console.log('🎉 All databases initialized successfully!');
    console.log('');
    console.log('Database URLs:');
    console.log(`  Platform:   ${PLATFORM_DB_URL}`);
    console.log(`  Enterprise: ${ENTERPRISE_DB_URL}`);
    
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    process.exit(1);
  }
}

main();
