-- ==========================================
-- PUBLIC DIANA DATABASE INITIALIZATION
-- This script initializes the public_db used by platform='public_diana'
-- ==========================================

\c public_db

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Minimal auth schema for Next.js /api/auth/* routes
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
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_login TIMESTAMP WITH TIME ZONE,
  email_verified BOOLEAN DEFAULT FALSE,
  email_verification_token VARCHAR(255),
  email_verification_expires TIMESTAMP WITH TIME ZONE,
  password_changed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  failed_login_attempts INTEGER DEFAULT 0,
  locked_until TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email_verification_token
ON users(email_verification_token)
WHERE email_verification_token IS NOT NULL;

-- Multi-tenancy tables used by auth routes
CREATE TABLE IF NOT EXISTS tenants (
  id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  logo_url TEXT,
  status VARCHAR(20) DEFAULT 'active',
  subscription_tier VARCHAR(50) DEFAULT 'free',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_users (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(255) NOT NULL,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL DEFAULT 'owner',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  invited_by VARCHAR(36) REFERENCES users(id),
  UNIQUE(tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant ON tenant_users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_users_user ON tenant_users(user_id);

-- Credits/billing tables (enforced server-side for public_diana)
CREATE TABLE IF NOT EXISTS prompt_credit_accounts (
  user_email VARCHAR(255) PRIMARY KEY,
  free_credits INTEGER NOT NULL DEFAULT 10,
  purchased_credits INTEGER NOT NULL DEFAULT 0,
  used_credits INTEGER NOT NULL DEFAULT 0,
  is_exhausted BOOLEAN NOT NULL DEFAULT FALSE,
  last_payment_amount NUMERIC(12, 2),
  last_payment_currency VARCHAR(10),
  last_payment_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prompt_credit_accounts_exhausted
ON prompt_credit_accounts(is_exhausted);

CREATE TABLE IF NOT EXISTS prompt_credit_payments (
  id SERIAL PRIMARY KEY,
  user_email VARCHAR(255) NOT NULL,
  provider VARCHAR(50) DEFAULT 'manual',
  external_payment_id VARCHAR(255),
  status VARCHAR(30) NOT NULL DEFAULT 'succeeded',
  amount NUMERIC(12, 2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  credits_granted INTEGER NOT NULL,
  paid_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prompt_credit_payments_user_email
ON prompt_credit_payments(user_email);

CREATE TABLE IF NOT EXISTS prompt_credit_transactions (
  id SERIAL PRIMARY KEY,
  user_email VARCHAR(255) NOT NULL,
  type VARCHAR(30) NOT NULL CHECK (type IN ('free_grant', 'purchase_grant', 'recharge_grant', 'consume')),
  delta INTEGER NOT NULL,
  reason VARCHAR(500),
  payment_id INTEGER REFERENCES prompt_credit_payments(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prompt_credit_transactions_user_email
ON prompt_credit_transactions(user_email);

-- updated_at trigger function (shared)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

DO $$
BEGIN
  DROP TRIGGER IF EXISTS update_prompt_credit_accounts_updated_at ON prompt_credit_accounts;
  CREATE TRIGGER update_prompt_credit_accounts_updated_at
    BEFORE UPDATE ON prompt_credit_accounts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

  DROP TRIGGER IF EXISTS update_users_updated_at ON users;
  CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

  DROP TRIGGER IF EXISTS update_tenants_updated_at ON tenants;
  CREATE TRIGGER update_tenants_updated_at
    BEFORE UPDATE ON tenants
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
END;
$$;

SELECT 'Public Diana DB schema initialized successfully!' as status;
