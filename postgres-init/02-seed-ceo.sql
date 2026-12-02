-- ==========================================
-- DEFAULT TENANT SEEDING
-- Admin/CEO account seeding now happens at app startup from the
-- ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD environment variables
-- (see PiSales/lib/db.ts). No credentials live in this repository.
-- Runs after 01-init-platform.sql
-- ==========================================

\c platform_db

-- Create default tenant if not exists
INSERT INTO tenants (id, name, slug, status, subscription_tier, created_at, updated_at)
VALUES (
  'default-tenant',
  'Default Organization',
  'default',
  'active',
  'enterprise',
  NOW(),
  NOW()
)
ON CONFLICT (id) DO NOTHING;

SELECT 'Default tenant seeded in platform_db' as status;

\c public_db

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tenants') THEN
    INSERT INTO tenants (id, name, slug, status, subscription_tier, created_at, updated_at)
    VALUES (
      'default-tenant',
      'Default Organization',
      'default',
      'active',
      'enterprise',
      NOW(),
      NOW()
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

SELECT 'Default tenant seeded in public_db (if applicable)' as status;

\c enterprise_db

-- Create users table if not exists (minimal for enterprise_db)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  username VARCHAR(100) UNIQUE,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255),
  name VARCHAR(255),
  role VARCHAR(50) DEFAULT 'user',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

SELECT 'enterprise_db users table ensured' as final_status;
