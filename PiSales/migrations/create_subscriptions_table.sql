-- Migration: Create subscriptions and payment_logs tables for LemonSqueezy integration

-- Create subscriptions table
CREATE TABLE IF NOT EXISTS subscriptions (
    id VARCHAR(255) PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tenant_id VARCHAR(255),
    lemonsqueezy_subscription_id VARCHAR(255) UNIQUE,
    lemonsqueezy_customer_id VARCHAR(255),
    plan_type VARCHAR(50) NOT NULL DEFAULT 'custom', -- 'custom' or 'enterprise'
    status VARCHAR(50) NOT NULL DEFAULT 'active', -- 'active', 'cancelled', 'paused', 'past_due', 'expired'
    monthly_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    config JSONB, -- Stores the organization/project configuration
    trial_ends_at TIMESTAMP WITH TIME ZONE,
    renews_at TIMESTAMP WITH TIME ZONE,
    ends_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create payment_logs table
CREATE TABLE IF NOT EXISTS payment_logs (
    id VARCHAR(255) PRIMARY KEY,
    subscription_id VARCHAR(255) REFERENCES subscriptions(lemonsqueezy_subscription_id),
    event_type VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL,
    amount DECIMAL(10, 2),
    currency VARCHAR(10) DEFAULT 'USD',
    error_message TEXT,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add subscription columns to users table if not exists
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'users' AND column_name = 'subscription_status'
    ) THEN
        ALTER TABLE users ADD COLUMN subscription_status VARCHAR(50) DEFAULT 'free';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'users' AND column_name = 'subscription_plan'
    ) THEN
        ALTER TABLE users ADD COLUMN subscription_plan VARCHAR(50);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'users' AND column_name = 'lemonsqueezy_customer_id'
    ) THEN
        ALTER TABLE users ADD COLUMN lemonsqueezy_customer_id VARCHAR(255);
    END IF;
END $$;

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_tenant_id ON subscriptions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_lemonsqueezy_id ON subscriptions(lemonsqueezy_subscription_id);
CREATE INDEX IF NOT EXISTS idx_payment_logs_subscription_id ON payment_logs(subscription_id);
CREATE INDEX IF NOT EXISTS idx_payment_logs_created_at ON payment_logs(created_at);

-- Add comments
COMMENT ON TABLE subscriptions IS 'Stores LemonSqueezy subscription information';
COMMENT ON TABLE payment_logs IS 'Logs all payment-related events from LemonSqueezy webhooks';
COMMENT ON COLUMN subscriptions.config IS 'JSON configuration of organizations and projects for the subscription';
COMMENT ON COLUMN users.subscription_status IS 'Current subscription status: free, active, cancelled, paused, past_due';
