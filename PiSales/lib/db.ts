import { Pool } from 'pg';
import bcrypt from 'bcrypt';

// Platform Database (SMB) - used by /platform routes
export const platformPool = new Pool({
  connectionString: process.env.PLATFORM_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/platform_db',
});

// Enterprise Database - used by /enterprise-platform routes
export const enterprisePool = new Pool({
  connectionString: process.env.ENTERPRISE_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/enterprise_db',
});

// Default pool for backward compatibility (points to platform)
const pool = platformPool;

const DEFAULT_TENANT_ID = 'default-tenant';
const DEFAULT_TENANT_NAME = 'Default Organization';
const DEFAULT_TENANT_SLUG = 'default';
// Bootstrap admin is configured via environment - no credentials in source.
const ADMIN_EMAIL = process.env.ADMIN_BOOTSTRAP_EMAIL || '';
const ADMIN_PASSWORD = process.env.ADMIN_BOOTSTRAP_PASSWORD || '';
const ADMIN_NAME = process.env.ADMIN_BOOTSTRAP_NAME || 'Platform Admin';
const ADMIN_ROLE = 'CEO';

async function ensurePlatformBootstrap(): Promise<void> {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.warn('ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD not set - skipping admin bootstrap');
    return;
  }
  try {
    const usersTable = await pool.query(`SELECT to_regclass('public.users') as t;`);
    if (!usersTable.rows?.[0]?.t) return;

    const tenantsTable = await pool.query(`SELECT to_regclass('public.tenants') as t;`);
    const tenantUsersTable = await pool.query(`SELECT to_regclass('public.tenant_users') as t;`);
    if (!tenantsTable.rows?.[0]?.t || !tenantUsersTable.rows?.[0]?.t) return;

    const userRes = await pool.query(
      `SELECT id, email, role, password, password_hash FROM users WHERE email = $1 LIMIT 1`,
      [ADMIN_EMAIL]
    );

    const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);

    let userId: string | null = null;
    if (userRes.rows.length === 0) {
      const inserted = await pool.query(
        `INSERT INTO users (email, password, name, role, created_at, updated_at)
         VALUES ($1, $2, $3, $4, NOW(), NOW())
         RETURNING id`,
        [ADMIN_EMAIL, hashedPassword, ADMIN_NAME, ADMIN_ROLE]
      );
      userId = String(inserted.rows[0]?.id || '');
    } else {
      const u = userRes.rows[0];
      userId = String(u.id);
      const currentHash = String(u.password || u.password_hash || '');
      if (!currentHash) {
        await pool.query(
          `UPDATE users SET password = $1, role = $2, updated_at = NOW() WHERE email = $3`,
          [hashedPassword, ADMIN_ROLE, ADMIN_EMAIL]
        );
      } else {
        await pool.query(
          `UPDATE users SET role = $1, updated_at = NOW() WHERE email = $2`,
          [ADMIN_ROLE, ADMIN_EMAIL]
        );
      }
    }

    if (!userId) return;

    await pool.query(
      `INSERT INTO tenants (id, name, slug, status, subscription_tier, created_at, updated_at)
       VALUES ($1, $2, $3, 'active', 'free', NOW(), NOW())
       ON CONFLICT (id) DO NOTHING`,
      [DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME, DEFAULT_TENANT_SLUG]
    );

    await pool.query(
      `INSERT INTO tenant_users (tenant_id, user_id, role, status, joined_at)
       VALUES ($1, $2, 'owner', 'active', NOW())
       ON CONFLICT (tenant_id, user_id) DO NOTHING`,
      [DEFAULT_TENANT_ID, userId]
    );
  } catch (e: any) {
    console.error('Platform bootstrap error:', e?.message || e);
  }
}

// Run migrations on startup
async function runMigrations() {
  try {
    await pool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);

    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verification_token VARCHAR(255);`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verification_expires TIMESTAMP WITH TIME ZONE;`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS diana_credits INTEGER DEFAULT 10;`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS diana_credits_used INTEGER DEFAULT 0;`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(50) DEFAULT 'free';`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(100);`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50);`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS company VARCHAR(255);`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_picture TEXT;`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password VARCHAR(255);`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS name VARCHAR(255);`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'user';`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login TIMESTAMP WITH TIME ZONE;`); } catch (e: any) { if (e?.code !== '42P01') throw e; }
    try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();`); } catch (e: any) { if (e?.code !== '42P01') throw e; }

    // Create tenants table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tenants (
        id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(100) UNIQUE NOT NULL,
        logo_url TEXT,
        status VARCHAR(20) DEFAULT 'active',
        subscription_tier VARCHAR(50) DEFAULT 'free',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // Check if users.id is VARCHAR or INTEGER for foreign key
    const userIdType = await pool.query(`
      SELECT data_type FROM information_schema.columns 
      WHERE table_name = 'users' AND column_name = 'id'
    `);
    const isVarchar = userIdType.rows[0]?.data_type === 'character varying';

    // Create tenant_users table with correct user_id type
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tenant_users (
        id SERIAL PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id ${isVarchar ? 'VARCHAR(255)' : 'INTEGER'} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role VARCHAR(20) DEFAULT 'member',
        invited_by VARCHAR(255),
        status VARCHAR(20) DEFAULT 'active',
        joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(tenant_id, user_id)
      );
    `);

    // Create indexes
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant ON tenant_users(tenant_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_tenant_users_user ON tenant_users(user_id);`);

    // Add tenant_id to organizations if not exists
    await pool.query(`ALTER TABLE organizations ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES tenants(id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_organizations_tenant ON organizations(tenant_id);`);

    // Add tenant_id to projects if not exists
    await pool.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS tenant_id TEXT REFERENCES tenants(id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_projects_tenant ON projects(tenant_id);`);

    // Create deal_documents table for presales cycle
    await pool.query(`
      CREATE TABLE IF NOT EXISTS deal_documents (
        id SERIAL PRIMARY KEY,
        deal_id INTEGER NOT NULL,
        name VARCHAR(255) NOT NULL,
        type VARCHAR(50) DEFAULT 'file',
        url TEXT,
        analysis TEXT,
        status VARCHAR(50) DEFAULT 'uploaded',
        created_by VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_deal_documents_deal ON deal_documents(deal_id);`);

    // Create activities table for logging all actions
    await pool.query(`
      CREATE TABLE IF NOT EXISTS activities (
        id SERIAL PRIMARY KEY,
        project_id INTEGER,
        deal_id INTEGER,
        user_email VARCHAR(255) NOT NULL,
        user_name VARCHAR(255),
        action_type VARCHAR(50) NOT NULL,
        action_description TEXT NOT NULL,
        entity_type VARCHAR(50),
        entity_id VARCHAR(255),
        entity_name VARCHAR(255),
        metadata JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_activities_project ON activities(project_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_activities_deal ON activities(deal_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_activities_user ON activities(user_email);`);

    // Create alerts table for notifications
    await pool.query(`
      CREATE TABLE IF NOT EXISTS alerts (
        id SERIAL PRIMARY KEY,
        user_email VARCHAR(255) NOT NULL,
        from_user_email VARCHAR(255),
        from_user_name VARCHAR(255),
        project_id INTEGER,
        deal_id INTEGER,
        alert_type VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT,
        entity_type VARCHAR(50),
        entity_id VARCHAR(255),
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts(user_email);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_alerts_unread ON alerts(user_email, is_read);`);

    // Create knowledge_bank table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS knowledge_bank (
        id SERIAL PRIMARY KEY,
        tenant_id TEXT DEFAULT 'default',
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        category VARCHAR(100),
        tags TEXT[],
        source_document_id INTEGER,
        confidence_score DECIMAL(3,2) DEFAULT 0.8,
        usage_count INTEGER DEFAULT 0,
        last_used_at TIMESTAMP WITH TIME ZONE,
        created_by VARCHAR(255),
        approved BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_knowledge_bank_tenant ON knowledge_bank(tenant_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_knowledge_bank_category ON knowledge_bank(category);`);

    // Create designer_architectures table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS designer_architectures (
        id SERIAL PRIMARY KEY,
        user_email VARCHAR(255) NOT NULL,
        project_id INTEGER,
        tenant_id TEXT,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        shapes JSONB DEFAULT '[]'::jsonb,
        connections JSONB DEFAULT '[]'::jsonb,
        diagram_data JSONB,
        components JSONB,
        status VARCHAR(50) DEFAULT 'draft',
        version INTEGER DEFAULT 1,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_designer_architectures_user ON designer_architectures(user_email);`);
    
    // Add missing columns if table already exists (each in try-catch to handle if column exists)
    try { await pool.query(`ALTER TABLE designer_architectures ADD COLUMN IF NOT EXISTS project_id INTEGER;`); } catch {}
    try { await pool.query(`ALTER TABLE designer_architectures ADD COLUMN IF NOT EXISTS tenant_id TEXT;`); } catch {}
    try { await pool.query(`ALTER TABLE designer_architectures ADD COLUMN IF NOT EXISTS shapes JSONB DEFAULT '[]'::jsonb;`); } catch {}
    try { await pool.query(`ALTER TABLE designer_architectures ADD COLUMN IF NOT EXISTS connections JSONB DEFAULT '[]'::jsonb;`); } catch {}
    try { await pool.query(`CREATE INDEX IF NOT EXISTS idx_designer_architectures_project ON designer_architectures(project_id);`); } catch {}

    // Add service account columns to projects table
    try { await pool.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS service_account_path TEXT;`); } catch {}
    try { await pool.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS gcp_project_id TEXT;`); } catch {}
    try { await pool.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS tenant_id TEXT;`); } catch {}

    // Create project_cloud_services table to store synced cloud resources
    await pool.query(`
      CREATE TABLE IF NOT EXISTS project_cloud_services (
        id SERIAL PRIMARY KEY,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        services JSONB DEFAULT '[]'::jsonb,
        total_monthly_cost DECIMAL(10,2) DEFAULT 0,
        last_synced TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        gcp_project_id TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_project_cloud_services_project ON project_cloud_services(project_id);`);

    // Proposal preparation (tenant-scoped)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS proposal_templates (
        id SERIAL PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        file_url TEXT NOT NULL,
        file_path TEXT NOT NULL,
        mime_type VARCHAR(255),
        file_size INTEGER,
        created_by VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_proposal_templates_tenant ON proposal_templates(tenant_id);`);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS proposal_runs (
        id SERIAL PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
        architecture_id INTEGER,
        template_id INTEGER REFERENCES proposal_templates(id) ON DELETE SET NULL,
        template_snapshot JSONB,
        reference_doc_1 JSONB,
        reference_doc_2 JSONB,
        guidance TEXT,
        total_monthly_cost DECIMAL(10,2) DEFAULT 0,
        generated_json JSONB,
        generated_markdown TEXT,
        created_by VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_proposal_runs_tenant ON proposal_runs(tenant_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_proposal_runs_project ON proposal_runs(project_id);`);

    // Proposal References (reference library) — must live in platformPool so it
    // is co-located with the platform `deals` table that the presales-cycle
    // (custom_platform) uses. The deal-outcome route auto-creates references
    // here, and the references/similar API routes read from here for
    // custom_platform. project_id/deal_id are loose (no cross-table FK) to keep
    // inserts resilient regardless of how the platform deals/projects were
    // provisioned.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS proposal_references (
        id SERIAL PRIMARY KEY,
        project_id INTEGER,
        deal_id INTEGER,
        user_email VARCHAR(255) NOT NULL,
        title VARCHAR(255) NOT NULL,
        industry VARCHAR(255),
        use_case TEXT,
        customer_size VARCHAR(50),
        architecture_summary JSONB,
        cloud_provider VARCHAR(50) DEFAULT 'gcp',
        cloud_services TEXT[],
        monthly_cost NUMERIC(15,2),
        outcome VARCHAR(20),
        deal_value NUMERIC(15,2),
        win_factors TEXT[],
        loss_factors TEXT[],
        lessons_learned TEXT,
        architecture_pattern_type VARCHAR(100),
        compliance_requirements TEXT[],
        tags TEXT[],
        similarity_embedding JSONB,
        is_template BOOLEAN DEFAULT false,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_prop_refs_project ON proposal_references(project_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_prop_refs_industry ON proposal_references(industry);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_prop_refs_outcome ON proposal_references(outcome);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_prop_refs_user ON proposal_references(user_email);`);

    // Create designer_architecture_versions table for version history
    await pool.query(`
      CREATE TABLE IF NOT EXISTS designer_architecture_versions (
        id SERIAL PRIMARY KEY,
        architecture_id INTEGER NOT NULL REFERENCES designer_architectures(id) ON DELETE CASCADE,
        version_number INTEGER DEFAULT 1,
        shapes JSONB DEFAULT '[]'::jsonb,
        connections JSONB DEFAULT '[]'::jsonb,
        created_by VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_arch_versions_arch ON designer_architecture_versions(architecture_id);`);

    try { await pool.query(`ALTER TABLE designer_architecture_versions ADD COLUMN IF NOT EXISTS version_number INTEGER DEFAULT 1;`); } catch {}
    try { await pool.query(`ALTER TABLE designer_architecture_versions ADD COLUMN IF NOT EXISTS shapes JSONB DEFAULT '[]'::jsonb;`); } catch {}
    try { await pool.query(`ALTER TABLE designer_architecture_versions ADD COLUMN IF NOT EXISTS connections JSONB DEFAULT '[]'::jsonb;`); } catch {}
    try { await pool.query(`ALTER TABLE designer_architecture_versions ADD COLUMN IF NOT EXISTS created_by VARCHAR(255);`); } catch {}
    try { await pool.query(`ALTER TABLE designer_architecture_versions ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();`); } catch {}
    try { await pool.query(`CREATE INDEX IF NOT EXISTS idx_arch_versions_arch ON designer_architecture_versions(architecture_id);`); } catch {}

    // Create architecture_documentations table to persist generated docs
    await pool.query(`
      CREATE TABLE IF NOT EXISTS architecture_documentations (
        id SERIAL PRIMARY KEY,
        architecture_id INTEGER NOT NULL,
        user_email VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_arch_docs_arch ON architecture_documentations(architecture_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_arch_docs_user ON architecture_documentations(user_email);`);

    // Create rfp_analyses table to persist RFP analysis sessions
    await pool.query(`
      CREATE TABLE IF NOT EXISTS rfp_analyses (
        id SERIAL PRIMARY KEY,
        user_email VARCHAR(255) NOT NULL,
        project_id INTEGER,
        file_name VARCHAR(500) NOT NULL,
        file_size INTEGER DEFAULT 0,
        file_url TEXT,
        file_gcs_path TEXT,
        status VARCHAR(50) DEFAULT 'pending',
        analysis JSONB,
        proposal_outline TEXT,
        chat_messages JSONB DEFAULT '[]'::jsonb,
        starred BOOLEAN DEFAULT FALSE,
        error_message TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_rfp_analyses_user ON rfp_analyses(user_email);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_rfp_analyses_project ON rfp_analyses(project_id);`);

    // Create solution_patterns table for Knowledge Bank Solution Intelligence
    await pool.query(`
      CREATE TABLE IF NOT EXISTS solution_patterns (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        industry VARCHAR(100),
        company_size VARCHAR(50),
        maturity_level VARCHAR(50),
        typical_triggers TEXT[] DEFAULT '{}',
        architecture_diagram_id INTEGER,
        technology_stack TEXT[] DEFAULT '{}',
        integration_model VARCHAR(100),
        cloud_providers TEXT[] DEFAULT '{}',
        complexity_level VARCHAR(20) DEFAULT 'medium',
        risks JSONB DEFAULT '[]'::jsonb,
        when_to_use TEXT[] DEFAULT '{}',
        when_to_avoid TEXT[] DEFAULT '{}',
        deal_size_low DECIMAL(15,2),
        deal_size_high DECIMAL(15,2),
        currency VARCHAR(3) DEFAULT 'EUR',
        margin_target DECIMAL(5,2),
        cost_breakdown JSONB DEFAULT '{}'::jsonb,
        competitor_price_low DECIMAL(15,2),
        competitor_price_high DECIMAL(15,2),
        team_composition JSONB DEFAULT '[]'::jsonb,
        effort_estimation JSONB DEFAULT '{}'::jsonb,
        total_duration VARCHAR(100),
        required_skills TEXT[] DEFAULT '{}',
        win_rate DECIMAL(5,2),
        total_deals INTEGER DEFAULT 0,
        won_deals INTEGER DEFAULT 0,
        lost_deals INTEGER DEFAULT 0,
        avg_deal_value DECIMAL(15,2),
        experts JSONB DEFAULT '[]'::jsonb,
        tags TEXT[] DEFAULT '{}',
        status VARCHAR(20) DEFAULT 'draft',
        created_by VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_solution_patterns_industry ON solution_patterns(industry);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_solution_patterns_status ON solution_patterns(status);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_solution_patterns_tags ON solution_patterns USING GIN(tags);`);

    // Add tenant_id + job_title to activities and tenant_users
    try { await pool.query(`ALTER TABLE activities ADD COLUMN IF NOT EXISTS tenant_id TEXT;`); } catch {}
    try { await pool.query(`CREATE INDEX IF NOT EXISTS idx_activities_tenant ON activities(tenant_id);`); } catch {}
    try { await pool.query(`ALTER TABLE tenant_users ADD COLUMN IF NOT EXISTS job_title VARCHAR(255);`); } catch {}
    try { await pool.query(`ALTER TABLE tenant_users ADD COLUMN IF NOT EXISTS department VARCHAR(100);`); } catch {}
    try { await pool.query(`ALTER TABLE tenant_users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP WITH TIME ZONE;`); } catch {}
    try { await pool.query(`ALTER TABLE tenant_users ADD COLUMN IF NOT EXISTS invited_by VARCHAR(255);`); } catch {}

    // Presales activities - structured work logs by team members per project
    await pool.query(`
      CREATE TABLE IF NOT EXISTS presales_activities (
        id SERIAL PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        project_id INTEGER,
        deal_id INTEGER,
        user_email VARCHAR(255) NOT NULL,
        user_name VARCHAR(255),
        activity_type VARCHAR(50) NOT NULL,
        title VARCHAR(500) NOT NULL,
        description TEXT,
        hours_spent DECIMAL(5,2) DEFAULT 0,
        outcome VARCHAR(50),
        status VARCHAR(30) DEFAULT 'completed',
        tags TEXT[] DEFAULT '{}',
        attachments JSONB DEFAULT '[]'::jsonb,
        metadata JSONB DEFAULT '{}'::jsonb,
        activity_date DATE DEFAULT CURRENT_DATE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_presales_activities_tenant ON presales_activities(tenant_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_presales_activities_project ON presales_activities(project_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_presales_activities_user ON presales_activities(user_email);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_presales_activities_date ON presales_activities(activity_date);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_presales_activities_type ON presales_activities(activity_type);`);

    // Tenant invitations for team management
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tenant_invitations (
        id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        email VARCHAR(255) NOT NULL,
        role VARCHAR(50) DEFAULT 'member',
        invited_by VARCHAR(255) NOT NULL,
        token VARCHAR(64) UNIQUE NOT NULL,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        accepted_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(tenant_id, email)
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_tenant_invitations_token ON tenant_invitations(token);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_tenant_invitations_email ON tenant_invitations(email);`);

    // Canvas comments for design collaboration
    await pool.query(`
      CREATE TABLE IF NOT EXISTS canvas_comments (
        id SERIAL PRIMARY KEY,
        architecture_id TEXT NOT NULL,
        user_email VARCHAR(255) NOT NULL,
        user_name VARCHAR(255),
        content TEXT NOT NULL,
        x DOUBLE PRECISION NOT NULL DEFAULT 0,
        y DOUBLE PRECISION NOT NULL DEFAULT 0,
        node_id TEXT,
        resolved BOOLEAN DEFAULT FALSE,
        resolved_by VARCHAR(255),
        parent_id INTEGER REFERENCES canvas_comments(id) ON DELETE CASCADE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_canvas_comments_arch ON canvas_comments(architecture_id);`);

    // Canvas presence for showing who is currently on the canvas
    await pool.query(`
      CREATE TABLE IF NOT EXISTS canvas_presence (
        id SERIAL PRIMARY KEY,
        architecture_id TEXT NOT NULL,
        user_email VARCHAR(255) NOT NULL,
        user_name VARCHAR(255),
        cursor_x DOUBLE PRECISION DEFAULT 0,
        cursor_y DOUBLE PRECISION DEFAULT 0,
        color VARCHAR(20) DEFAULT '#3B82F6',
        last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(architecture_id, user_email)
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_canvas_presence_arch ON canvas_presence(architecture_id);`);

    console.log('✅ Multi-tenancy migrations completed');
  } catch (error: any) {
    // Ignore errors if tables already exist or users table doesn't exist yet
    if (error.code !== '42P07' && error.code !== '42P01') {
      console.error('Migration error:', error.message);
    }
  }
}

// Run migrations when module loads
runMigrations().then(ensurePlatformBootstrap).catch((e: any) => {
  console.error('Migration/bootstrap error:', e?.message || e);
});

async function runEnterpriseBootstrap() {
  try {
    await enterprisePool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
        username VARCHAR(100) UNIQUE,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255),
        password_hash VARCHAR(255),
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
        last_login TIMESTAMP WITH TIME ZONE,
        email_verified BOOLEAN DEFAULT FALSE,
        email_verification_token VARCHAR(255),
        email_verification_expires TIMESTAMP WITH TIME ZONE
      );
    `);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS organizations (
        id SERIAL PRIMARY KEY,
        user_email VARCHAR(255),
        name VARCHAR(255) NOT NULL,
        description TEXT,
        logo_url TEXT,
        industry VARCHAR(100),
        size VARCHAR(50),
        billing_email VARCHAR(255),
        subscription_tier VARCHAR(50) DEFAULT 'ENTERPRISE',
        settings JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        tenant_id TEXT
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_organizations_user_email ON organizations(user_email);`);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS tenants (
        id TEXT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(100),
        status VARCHAR(20) DEFAULT 'active',
        subscription_tier VARCHAR(50) DEFAULT 'free',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);`);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS tenant_users (
        id SERIAL PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        user_id VARCHAR(36) NOT NULL,
        role VARCHAR(20) DEFAULT 'member',
        invited_by VARCHAR(255),
        status VARCHAR(20) DEFAULT 'active',
        joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(tenant_id, user_id)
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant ON tenant_users(tenant_id);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_tenant_users_user ON tenant_users(user_id);`);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS organization_members (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        user_id VARCHAR(36) NOT NULL,
        role VARCHAR(20) DEFAULT 'MEMBER',
        permissions JSONB DEFAULT '[]'::jsonb,
        joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(organization_id, user_id)
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members(organization_id);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id);`);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
        user_email VARCHAR(255) NOT NULL,
        name VARCHAR(255) NOT NULL,
        client_name VARCHAR(255) NOT NULL,
        provider VARCHAR(50) DEFAULT 'gcp',
        purpose TEXT,
        description TEXT,
        icon_url TEXT,
        service_account_path TEXT,
        service_account_loaded BOOLEAN DEFAULT FALSE,
        architects TEXT,
        status VARCHAR(20) DEFAULT 'ACTIVE',
        priority VARCHAR(10) DEFAULT 'MEDIUM',
        budget NUMERIC(15, 2),
        estimated_value NUMERIC(15, 2),
        start_date DATE,
        target_end_date DATE,
        closed_at TIMESTAMP WITH TIME ZONE,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        tenant_id TEXT
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_projects_user_email ON projects(user_email);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_projects_org ON projects(organization_id);`);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS project_cloud_services (
        id SERIAL PRIMARY KEY,
        project_id INTEGER NOT NULL,
        services JSONB DEFAULT '[]'::jsonb,
        total_monthly_cost DECIMAL(10,2) DEFAULT 0,
        last_synced TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        gcp_project_id TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_project_cloud_services_project ON project_cloud_services(project_id);`);

    // Proposal preparation (tenant-scoped)
    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS proposal_templates (
        id SERIAL PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        file_url TEXT NOT NULL,
        file_path TEXT NOT NULL,
        mime_type VARCHAR(255),
        file_size INTEGER,
        created_by VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_proposal_templates_tenant ON proposal_templates(tenant_id);`);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS proposal_runs (
        id SERIAL PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
        architecture_id INTEGER,
        template_id INTEGER REFERENCES proposal_templates(id) ON DELETE SET NULL,
        template_snapshot JSONB,
        reference_doc_1 JSONB,
        reference_doc_2 JSONB,
        guidance TEXT,
        total_monthly_cost DECIMAL(10,2) DEFAULT 0,
        generated_json JSONB,
        generated_markdown TEXT,
        created_by VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_proposal_runs_tenant ON proposal_runs(tenant_id);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_proposal_runs_project ON proposal_runs(project_id);`);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS deals (
        id SERIAL PRIMARY KEY,
        project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_email VARCHAR(255) NOT NULL,
        name VARCHAR(255) NOT NULL,
        client_name VARCHAR(255),
        value NUMERIC(15, 2) DEFAULT 0,
        currency VARCHAR(3) DEFAULT 'USD',
        stage VARCHAR(20) DEFAULT 'SALES',
        priority VARCHAR(10) DEFAULT 'MEDIUM',
        probability INTEGER DEFAULT 50,
        win_probability INTEGER DEFAULT 50,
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
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_deals_project ON deals(project_id);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_deals_stage ON deals(stage);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_deals_user_email ON deals(user_email);`);

    await enterprisePool.query(`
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
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_deal_docs_deal ON deal_documents(deal_id);`);

    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS deal_activities (
        id SERIAL PRIMARY KEY,
        deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL,
        description TEXT,
        metadata JSONB,
        created_by VARCHAR(255),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_deal_activities_deal ON deal_activities(deal_id);`);

    // Presales Outcomes - extend deals with outcome fields
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS outcome VARCHAR(20);`); // won, lost, postponed, poc_requested
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS industry VARCHAR(255);`);
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS customer_size VARCHAR(50);`); // startup, smb, mid_market, enterprise
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS architecture_pattern JSONB;`);
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS cloud_services TEXT[];`);
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS estimated_monthly_cost NUMERIC(15,2);`);
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS lessons_learned TEXT;`);
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS technical_requirements TEXT;`);
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS business_problem TEXT;`);
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS risks_constraints TEXT;`);
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS proposed_architecture TEXT;`);
    await enterprisePool.query(`ALTER TABLE deals ADD COLUMN IF NOT EXISTS tags TEXT[];`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_deals_outcome ON deals(outcome);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_deals_industry ON deals(industry);`);

    // Proposal References - reusable proposal templates from past engagements
    await enterprisePool.query(`
      CREATE TABLE IF NOT EXISTS proposal_references (
        id SERIAL PRIMARY KEY,
        project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
        deal_id INTEGER REFERENCES deals(id) ON DELETE SET NULL,
        user_email VARCHAR(255) NOT NULL,
        title VARCHAR(255) NOT NULL,
        industry VARCHAR(255),
        use_case TEXT,
        customer_size VARCHAR(50),
        architecture_summary JSONB,
        cloud_provider VARCHAR(50) DEFAULT 'gcp',
        cloud_services TEXT[],
        monthly_cost NUMERIC(15,2),
        outcome VARCHAR(20),
        deal_value NUMERIC(15,2),
        win_factors TEXT[],
        loss_factors TEXT[],
        lessons_learned TEXT,
        architecture_pattern_type VARCHAR(100),
        compliance_requirements TEXT[],
        tags TEXT[],
        similarity_embedding JSONB,
        is_template BOOLEAN DEFAULT false,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_prop_refs_project ON proposal_references(project_id);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_prop_refs_industry ON proposal_references(industry);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_prop_refs_outcome ON proposal_references(outcome);`);
    await enterprisePool.query(`CREATE INDEX IF NOT EXISTS idx_prop_refs_user ON proposal_references(user_email);`);

    // `/platform` projects live in platformPool while proposal_references lives
    // in enterprisePool, so the cross-database project_id FK can never be
    // satisfied and blocks every manual "Create Reference". Drop it and keep
    // project_id as a loose reference. (deal_id stays — deals are co-located.)
    try {
      await enterprisePool.query(`ALTER TABLE proposal_references DROP CONSTRAINT IF EXISTS proposal_references_project_id_fkey;`);
    } catch {}
  } catch (error: any) {
    if (error?.code !== '42P07') {
      console.error('Enterprise bootstrap error:', error.message);
    }
  }
}

runEnterpriseBootstrap();

export default pool;
