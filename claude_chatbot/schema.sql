-- PostgreSQL Database Schema for Cloud Architecture Assistant
-- Database: postgres
-- User: postgres

-- Conversations table - stores conversation metadata
CREATE TABLE IF NOT EXISTS conversations (
    id SERIAL PRIMARY KEY,
    user_email VARCHAR(255) NOT NULL,
    title VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    session_id VARCHAR(255) UNIQUE NOT NULL
);

-- Messages table - stores all chat messages
CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    conversation_id INTEGER REFERENCES conversations(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL,
    content TEXT NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    used_web_search BOOLEAN DEFAULT FALSE,
    steps JSONB
);

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_conversations_user_email ON conversations(user_email);
CREATE INDEX IF NOT EXISTS idx_conversations_session_id ON conversations(session_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);

-- Comments
COMMENT ON TABLE conversations IS 'Stores conversation metadata for each user';
COMMENT ON TABLE messages IS 'Stores all messages in conversations with role (user/assistant)';
COMMENT ON COLUMN messages.steps IS 'JSONB field storing processing steps for transparency';
COMMENT ON COLUMN messages.used_web_search IS 'Flag indicating if Perplexity web search was used';
