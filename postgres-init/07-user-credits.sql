-- ==========================================
-- USER CREDITS SYSTEM FOR DIANA PUBLIC
-- Users get 10 free tries, then need to pay
-- ==========================================

-- Add credits columns to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS diana_credits INTEGER DEFAULT 10;
ALTER TABLE users ADD COLUMN IF NOT EXISTS diana_credits_used INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(20) DEFAULT 'free';
ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMP WITH TIME ZONE;

-- Create credits usage log table
CREATE TABLE IF NOT EXISTS diana_usage_log (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action_type VARCHAR(50) NOT NULL, -- 'chat', 'design', 'proposal'
  credits_used INTEGER DEFAULT 1,
  session_id VARCHAR(255),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_diana_usage_user ON diana_usage_log(user_id);
CREATE INDEX IF NOT EXISTS idx_diana_usage_created ON diana_usage_log(created_at);

-- Create payments/subscriptions table
CREATE TABLE IF NOT EXISTS subscriptions (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan VARCHAR(50) NOT NULL, -- 'starter', 'pro', 'enterprise'
  status VARCHAR(20) DEFAULT 'active', -- 'active', 'cancelled', 'expired'
  credits_per_month INTEGER DEFAULT 100,
  price_cents INTEGER,
  currency VARCHAR(3) DEFAULT 'USD',
  stripe_subscription_id VARCHAR(255),
  stripe_customer_id VARCHAR(255),
  current_period_start TIMESTAMP WITH TIME ZONE,
  current_period_end TIMESTAMP WITH TIME ZONE,
  cancelled_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);

-- Function to check and decrement credits
CREATE OR REPLACE FUNCTION use_diana_credit(p_user_id VARCHAR(36), p_action_type VARCHAR(50) DEFAULT 'chat')
RETURNS TABLE(success BOOLEAN, remaining_credits INTEGER, message TEXT) AS $$
DECLARE
  v_credits INTEGER;
  v_subscription_status VARCHAR(20);
BEGIN
  -- Get current credits and subscription status
  SELECT diana_credits, subscription_status INTO v_credits, v_subscription_status
  FROM users WHERE id = p_user_id;
  
  -- If user not found
  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 0, 'User not found'::TEXT;
    RETURN;
  END IF;
  
  -- Check if user has unlimited (paid subscription)
  IF v_subscription_status = 'paid' OR v_subscription_status = 'enterprise' THEN
    -- Log usage but don't decrement
    INSERT INTO diana_usage_log (user_id, action_type, credits_used)
    VALUES (p_user_id, p_action_type, 0);
    
    RETURN QUERY SELECT TRUE, -1, 'Unlimited credits'::TEXT;
    RETURN;
  END IF;
  
  -- Check if user has credits
  IF v_credits <= 0 THEN
    RETURN QUERY SELECT FALSE, 0, 'No credits remaining. Please upgrade to continue.'::TEXT;
    RETURN;
  END IF;
  
  -- Decrement credits
  UPDATE users 
  SET diana_credits = diana_credits - 1,
      diana_credits_used = diana_credits_used + 1
  WHERE id = p_user_id;
  
  -- Log usage
  INSERT INTO diana_usage_log (user_id, action_type, credits_used)
  VALUES (p_user_id, p_action_type, 1);
  
  RETURN QUERY SELECT TRUE, v_credits - 1, 'Credit used successfully'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- Initialize existing users with 10 credits
UPDATE users SET diana_credits = 10 WHERE diana_credits IS NULL;
UPDATE users SET diana_credits_used = 0 WHERE diana_credits_used IS NULL;
UPDATE users SET subscription_status = 'free' WHERE subscription_status IS NULL;

SELECT 'User credits system initialized!' as status;
