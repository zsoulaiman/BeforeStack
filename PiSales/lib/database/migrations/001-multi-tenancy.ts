/**
 * Multi-Tenancy Migration
 * Run this migration to set up the multi-tenancy schema
 * 
 * Usage: npx ts-node lib/database/migrations/001-multi-tenancy.ts
 */

import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.PLATFORM_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5433/platform_db',
});

async function migrate() {
  const client = await pool.connect();
  
  try {
    console.log('🚀 Starting multi-tenancy migration...');
    
    await client.query('BEGIN');

    // 1. Create tenants table
    console.log('Creating tenants table...');
    await client.query(`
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
    `);

    // 2. Create tenant_users junction table (user_id is VARCHAR(36) to match users.id UUID)
    console.log('Creating tenant_users table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS tenant_users (
        id SERIAL PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id VARCHAR(36) NOT NULL,
        role VARCHAR(50) DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'manager', 'member', 'viewer', 'guest')),
        invited_by VARCHAR(36),
        joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        last_active_at TIMESTAMP WITH TIME ZONE,
        status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending')),
        UNIQUE(tenant_id, user_id)
      );

      CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant ON tenant_users(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_tenant_users_user ON tenant_users(user_id);
      CREATE INDEX IF NOT EXISTS idx_tenant_users_role ON tenant_users(role);
    `);

    // 3. Create tenant_invitations table
    console.log('Creating tenant_invitations table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS tenant_invitations (
        id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
        tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        email VARCHAR(255) NOT NULL,
        role VARCHAR(50) DEFAULT 'member' CHECK (role IN ('admin', 'manager', 'member', 'viewer', 'guest')),
        invited_by VARCHAR(36) NOT NULL,
        token VARCHAR(64) UNIQUE NOT NULL,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        accepted_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(tenant_id, email)
      );

      CREATE INDEX IF NOT EXISTS idx_tenant_invitations_token ON tenant_invitations(token);
      CREATE INDEX IF NOT EXISTS idx_tenant_invitations_email ON tenant_invitations(email);
      CREATE INDEX IF NOT EXISTS idx_tenant_invitations_tenant ON tenant_invitations(tenant_id);
    `);

    // 4. Add tenant_id to existing tables
    console.log('Adding tenant_id to organizations...');
    await client.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                       WHERE table_name='organizations' AND column_name='tenant_id') THEN
          ALTER TABLE organizations ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
          CREATE INDEX IF NOT EXISTS idx_organizations_tenant ON organizations(tenant_id);
        END IF;
      END $$;
    `);

    console.log('Adding tenant_id to projects...');
    await client.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                       WHERE table_name='projects' AND column_name='tenant_id') THEN
          ALTER TABLE projects ADD COLUMN tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE;
          CREATE INDEX IF NOT EXISTS idx_projects_tenant ON projects(tenant_id);
        END IF;
      END $$;
    `);

    // 5. Create helper functions
    console.log('Creating helper functions...');
    await client.query(`
      -- Function to get current tenant from session
      CREATE OR REPLACE FUNCTION get_current_tenant_id()
      RETURNS VARCHAR(36) AS $$
      BEGIN
        RETURN current_setting('app.current_tenant_id', true);
      EXCEPTION
        WHEN OTHERS THEN
          RETURN NULL;
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;

      -- Function to set current tenant for session
      CREATE OR REPLACE FUNCTION set_current_tenant(p_tenant_id VARCHAR(36))
      RETURNS VOID AS $$
      BEGIN
        PERFORM set_config('app.current_tenant_id', p_tenant_id, false);
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;

      -- Function to check if user belongs to tenant
      CREATE OR REPLACE FUNCTION user_belongs_to_tenant(p_user_id INTEGER, p_tenant_id VARCHAR(36))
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
    `);

    // 6. Create RLS policies (but don't enable yet)
    console.log('Creating RLS policies...');
    await client.query(`
      -- RLS Policy for organizations
      DROP POLICY IF EXISTS tenant_isolation_organizations ON organizations;
      CREATE POLICY tenant_isolation_organizations ON organizations
        FOR ALL
        USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);

      -- RLS Policy for projects
      DROP POLICY IF EXISTS tenant_isolation_projects ON projects;
      CREATE POLICY tenant_isolation_projects ON projects
        FOR ALL
        USING (tenant_id = get_current_tenant_id() OR tenant_id IS NULL);
    `);

    // 7. Migrate existing data - create default tenant for each user
    console.log('Migrating existing data...');
    
    // Get all unique user emails from organizations
    const usersResult = await client.query(`
      SELECT DISTINCT user_email FROM organizations WHERE user_email IS NOT NULL
    `);

    for (const row of usersResult.rows) {
      const userEmail = row.user_email;
      if (!userEmail) continue;

      // Check if user exists
      const userResult = await client.query(
        'SELECT id, name FROM users WHERE email = $1',
        [userEmail]
      );

      if (userResult.rows.length === 0) continue;

      const user = userResult.rows[0];
      const tenantSlug = userEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '-');
      const tenantName = user.name ? `${user.name}'s Workspace` : `${tenantSlug}'s Workspace`;

      // Create tenant for this user
      const tenantResult = await client.query(`
        INSERT INTO tenants (name, slug, subscription_tier, status)
        VALUES ($1, $2, 'standard', 'active')
        ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
        RETURNING id
      `, [tenantName, tenantSlug]);

      const tenantId = tenantResult.rows[0].id;

      // Add user as owner of tenant
      await client.query(`
        INSERT INTO tenant_users (tenant_id, user_id, role, status)
        VALUES ($1, $2, 'owner', 'active')
        ON CONFLICT (tenant_id, user_id) DO NOTHING
      `, [tenantId, user.id]);

      // Update organizations for this user
      await client.query(`
        UPDATE organizations SET tenant_id = $1 WHERE user_email = $2 AND tenant_id IS NULL
      `, [tenantId, userEmail]);

      // Update projects for this user
      await client.query(`
        UPDATE projects SET tenant_id = $1 WHERE user_email = $2 AND tenant_id IS NULL
      `, [tenantId, userEmail]);

      console.log(`  ✅ Migrated user ${userEmail} -> tenant ${tenantSlug}`);
    }

    await client.query('COMMIT');
    console.log('✅ Multi-tenancy migration completed successfully!');
    console.log('');
    console.log('⚠️  NOTE: RLS is NOT enabled yet. To enable tenant isolation:');
    console.log('    ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;');
    console.log('    ALTER TABLE projects ENABLE ROW LEVEL SECURITY;');

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Migration failed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

// Run migration
migrate().catch(console.error);
