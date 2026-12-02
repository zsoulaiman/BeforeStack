-- ==========================================
-- DIANA FREE TIER - REQUEST TRACKING
-- Snowflake-style data modeling for user requests
-- ==========================================

-- User request tracking for free tier limits
CREATE TABLE IF NOT EXISTS diana_user_requests (
  id SERIAL PRIMARY KEY,
  user_email VARCHAR(255) NOT NULL,
  request_count INTEGER DEFAULT 0,
  period_start DATE DEFAULT CURRENT_DATE,
  period_end DATE DEFAULT (CURRENT_DATE + INTERVAL '1 month'),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_email, period_start)
);

CREATE INDEX IF NOT EXISTS idx_diana_requests_email ON diana_user_requests(user_email);
CREATE INDEX IF NOT EXISTS idx_diana_requests_period ON diana_user_requests(period_start, period_end);

-- Diana conversations (separate from platform conversations for free tier)
CREATE TABLE IF NOT EXISTS diana_conversations (
  id SERIAL PRIMARY KEY,
  user_email VARCHAR(255) NOT NULL,
  title VARCHAR(500),
  preview TEXT,
  session_id VARCHAR(255) UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_diana_conv_email ON diana_conversations(user_email);
CREATE INDEX IF NOT EXISTS idx_diana_conv_session ON diana_conversations(session_id);

-- Diana messages
CREATE TABLE IF NOT EXISTS diana_messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER REFERENCES diana_conversations(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_diana_msg_conv ON diana_messages(conversation_id);

-- Function to get or create current period request count
CREATE OR REPLACE FUNCTION get_diana_request_count(p_email VARCHAR)
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
  v_period_start DATE;
BEGIN
  v_period_start := DATE_TRUNC('month', CURRENT_DATE)::DATE;
  
  SELECT request_count INTO v_count
  FROM diana_user_requests
  WHERE user_email = p_email 
    AND period_start = v_period_start;
    
  IF v_count IS NULL THEN
    v_count := 0;
  END IF;
  
  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- Function to increment request count
CREATE OR REPLACE FUNCTION increment_diana_request(p_email VARCHAR)
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
  v_period_start DATE;
  v_period_end DATE;
BEGIN
  v_period_start := DATE_TRUNC('month', CURRENT_DATE)::DATE;
  v_period_end := (v_period_start + INTERVAL '1 month')::DATE;
  
  INSERT INTO diana_user_requests (user_email, request_count, period_start, period_end)
  VALUES (p_email, 1, v_period_start, v_period_end)
  ON CONFLICT (user_email, period_start) 
  DO UPDATE SET 
    request_count = diana_user_requests.request_count + 1,
    updated_at = NOW()
  RETURNING request_count INTO v_count;
  
  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger
DROP TRIGGER IF EXISTS update_diana_user_requests_updated_at ON diana_user_requests;
CREATE TRIGGER update_diana_user_requests_updated_at 
  BEFORE UPDATE ON diana_user_requests 
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_diana_conversations_updated_at ON diana_conversations;
CREATE TRIGGER update_diana_conversations_updated_at 
  BEFORE UPDATE ON diana_conversations 
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

SELECT 'Diana Free Tier schema initialized successfully!' as status;
