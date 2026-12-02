-- Integrations table for managing cloud platform connections
CREATE TABLE IF NOT EXISTS integrations (
    id SERIAL PRIMARY KEY,
    tenant_id VARCHAR(255) NOT NULL,
    provider VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    config JSONB DEFAULT '{}',
    credentials JSONB DEFAULT '{}',
    last_sync_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(tenant_id, provider)
);

-- Indexes for integrations
CREATE INDEX IF NOT EXISTS idx_integrations_tenant ON integrations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_integrations_status ON integrations(status);
CREATE INDEX IF NOT EXISTS idx_integrations_provider ON integrations(provider);

-- Integration sync logs table
CREATE TABLE IF NOT EXISTS integration_sync_logs (
    id SERIAL PRIMARY KEY,
    integration_id INTEGER NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
    sync_type VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL,
    items_synced INTEGER DEFAULT 0,
    error_message TEXT,
    started_at TIMESTAMP NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_integration ON integration_sync_logs(integration_id);
CREATE INDEX IF NOT EXISTS idx_sync_logs_started ON integration_sync_logs(started_at DESC);

-- Integration data table for storing fetched content
CREATE TABLE IF NOT EXISTS integration_data (
    id SERIAL PRIMARY KEY,
    integration_id INTEGER NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
    data_type VARCHAR(100) NOT NULL,
    external_id VARCHAR(500),
    title TEXT,
    content TEXT,
    metadata JSONB DEFAULT '{}',
    synced_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integration_data_integration ON integration_data(integration_id);
CREATE INDEX IF NOT EXISTS idx_integration_data_type ON integration_data(data_type);
CREATE INDEX IF NOT EXISTS idx_integration_data_external ON integration_data(external_id);
CREATE INDEX IF NOT EXISTS idx_integration_data_synced ON integration_data(synced_at DESC);

-- Comments
COMMENT ON TABLE integrations IS 'Cloud platform integration configurations (Google Workspace, Azure, Salesforce, etc.)';
COMMENT ON TABLE integration_sync_logs IS 'Tracks sync operations and their status';
COMMENT ON TABLE integration_data IS 'Stores data fetched from integrated platforms (meeting notes, documents, emails)';

-- Insert sample/default data if needed (commented out)
-- INSERT INTO integrations (tenant_id, provider, name, status) VALUES ('default', 'google_workspace', 'Google Workspace', 'inactive');
