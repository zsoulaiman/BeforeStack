/**
 * Document Integrations Schema
 * Google Drive, OneDrive, and CMDB integrations
 * 
 * Tables:
 * - integrations: Connected external services
 * - external_documents: Synced document metadata
 * - integration_sync_logs: Sync history and status
 */

export const INTEGRATIONS_SCHEMA = `
-- ==========================================
-- INTEGRATIONS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS integrations (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider VARCHAR(50) NOT NULL CHECK (provider IN ('google_drive', 'onedrive', 'sharepoint', 'dropbox', 'cmdb', 'servicenow', 'jira', 'confluence', 'slack', 'teams')),
  name VARCHAR(255) NOT NULL,
  credentials JSONB NOT NULL DEFAULT '{}'::jsonb,
  settings JSONB DEFAULT '{
    "autoSync": false,
    "syncInterval": 3600,
    "syncFolders": [],
    "importOnSync": false,
    "notifyOnChange": true
  }'::jsonb,
  status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'connected', 'error', 'expired', 'disconnected')),
  last_sync_at TIMESTAMP WITH TIME ZONE,
  last_error TEXT,
  connected_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  connected_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integrations_tenant ON integrations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_integrations_provider ON integrations(provider);
CREATE INDEX IF NOT EXISTS idx_integrations_status ON integrations(status);

-- ==========================================
-- EXTERNAL DOCUMENTS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS external_documents (
  id SERIAL PRIMARY KEY,
  integration_id INTEGER NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  external_id VARCHAR(500) NOT NULL,
  name VARCHAR(500) NOT NULL,
  path TEXT,
  mime_type VARCHAR(100),
  size INTEGER,
  external_url TEXT,
  thumbnail_url TEXT,
  parent_folder_id VARCHAR(500),
  is_folder BOOLEAN DEFAULT FALSE,
  last_modified_external TIMESTAMP WITH TIME ZONE,
  last_synced TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  imported BOOLEAN DEFAULT FALSE,
  imported_document_id INTEGER,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(integration_id, external_id)
);

CREATE INDEX IF NOT EXISTS idx_external_docs_integration ON external_documents(integration_id);
CREATE INDEX IF NOT EXISTS idx_external_docs_tenant ON external_documents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_external_docs_external_id ON external_documents(external_id);
CREATE INDEX IF NOT EXISTS idx_external_docs_parent ON external_documents(parent_folder_id);
CREATE INDEX IF NOT EXISTS idx_external_docs_imported ON external_documents(imported);

-- ==========================================
-- INTEGRATION SYNC LOGS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS integration_sync_logs (
  id SERIAL PRIMARY KEY,
  integration_id INTEGER NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  sync_type VARCHAR(50) DEFAULT 'full' CHECK (sync_type IN ('full', 'incremental', 'manual', 'webhook')),
  status VARCHAR(50) DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed', 'cancelled')),
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  documents_found INTEGER DEFAULT 0,
  documents_added INTEGER DEFAULT 0,
  documents_updated INTEGER DEFAULT 0,
  documents_removed INTEGER DEFAULT 0,
  errors JSONB DEFAULT '[]'::jsonb,
  triggered_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_integration ON integration_sync_logs(integration_id);
CREATE INDEX IF NOT EXISTS idx_sync_logs_status ON integration_sync_logs(status);
CREATE INDEX IF NOT EXISTS idx_sync_logs_started ON integration_sync_logs(started_at);

-- ==========================================
-- INTEGRATION WEBHOOKS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS integration_webhooks (
  id SERIAL PRIMARY KEY,
  integration_id INTEGER NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
  webhook_id VARCHAR(255),
  resource_id VARCHAR(255),
  channel_id VARCHAR(255),
  expiration TIMESTAMP WITH TIME ZONE,
  status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'expired', 'error')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhooks_integration ON integration_webhooks(integration_id);
CREATE INDEX IF NOT EXISTS idx_webhooks_status ON integration_webhooks(status);

-- ==========================================
-- CMDB CONFIGURATIONS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS cmdb_configurations (
  id SERIAL PRIMARY KEY,
  integration_id INTEGER NOT NULL REFERENCES integrations(id) ON DELETE CASCADE UNIQUE,
  connection_type VARCHAR(50) NOT NULL CHECK (connection_type IN ('rest_api', 'sql', 'graphql', 'soap')),
  base_url TEXT,
  database_config JSONB,
  auth_type VARCHAR(50) CHECK (auth_type IN ('basic', 'oauth2', 'api_key', 'certificate')),
  query_templates JSONB DEFAULT '{}'::jsonb,
  field_mappings JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cmdb_config_integration ON cmdb_configurations(integration_id);

-- ==========================================
-- RLS POLICIES
-- ==========================================

ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_sync_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE cmdb_configurations ENABLE ROW LEVEL SECURITY;

-- Integrations RLS
DROP POLICY IF EXISTS tenant_isolation_integrations ON integrations;
CREATE POLICY tenant_isolation_integrations ON integrations
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- External Documents RLS
DROP POLICY IF EXISTS tenant_isolation_external_docs ON external_documents;
CREATE POLICY tenant_isolation_external_docs ON external_documents
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- Sync Logs RLS (through integration)
DROP POLICY IF EXISTS tenant_isolation_sync_logs ON integration_sync_logs;
CREATE POLICY tenant_isolation_sync_logs ON integration_sync_logs
  FOR ALL USING (
    integration_id IN (
      SELECT id FROM integrations WHERE tenant_id = get_current_tenant_id()
    )
  );

-- Webhooks RLS (through integration)
DROP POLICY IF EXISTS tenant_isolation_webhooks ON integration_webhooks;
CREATE POLICY tenant_isolation_webhooks ON integration_webhooks
  FOR ALL USING (
    integration_id IN (
      SELECT id FROM integrations WHERE tenant_id = get_current_tenant_id()
    )
  );

-- CMDB Configurations RLS (through integration)
DROP POLICY IF EXISTS tenant_isolation_cmdb_config ON cmdb_configurations;
CREATE POLICY tenant_isolation_cmdb_config ON cmdb_configurations
  FOR ALL USING (
    integration_id IN (
      SELECT id FROM integrations WHERE tenant_id = get_current_tenant_id()
    )
  );

-- ==========================================
-- HELPER FUNCTIONS
-- ==========================================

-- Function to get integration status summary
CREATE OR REPLACE FUNCTION get_integration_summary(p_tenant_id VARCHAR(36))
RETURNS TABLE (
  provider VARCHAR(50),
  total_count INTEGER,
  connected_count INTEGER,
  error_count INTEGER,
  last_sync TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.provider,
    COUNT(*)::INTEGER as total_count,
    COUNT(*) FILTER (WHERE i.status = 'connected')::INTEGER as connected_count,
    COUNT(*) FILTER (WHERE i.status = 'error')::INTEGER as error_count,
    MAX(i.last_sync_at) as last_sync
  FROM integrations i
  WHERE i.tenant_id = p_tenant_id
  GROUP BY i.provider;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if integration needs refresh
CREATE OR REPLACE FUNCTION integration_needs_refresh(p_integration_id INTEGER)
RETURNS BOOLEAN AS $$
DECLARE
  needs_refresh BOOLEAN;
BEGIN
  SELECT 
    CASE 
      WHEN status = 'expired' THEN TRUE
      WHEN expires_at IS NOT NULL AND expires_at < NOW() + INTERVAL '1 hour' THEN TRUE
      ELSE FALSE
    END INTO needs_refresh
  FROM integrations
  WHERE id = p_integration_id;
  
  RETURN COALESCE(needs_refresh, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get documents pending import
CREATE OR REPLACE FUNCTION get_pending_imports(p_integration_id INTEGER, p_limit INTEGER DEFAULT 100)
RETURNS TABLE (
  id INTEGER,
  external_id VARCHAR(500),
  name VARCHAR(500),
  path TEXT,
  mime_type VARCHAR(100),
  size INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ed.id,
    ed.external_id,
    ed.name,
    ed.path,
    ed.mime_type,
    ed.size
  FROM external_documents ed
  WHERE ed.integration_id = p_integration_id
  AND ed.imported = FALSE
  AND ed.is_folder = FALSE
  ORDER BY ed.last_modified_external DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
`;

// TypeScript interfaces
export interface Integration {
  id: number;
  tenant_id: string;
  provider: IntegrationProvider;
  name: string;
  credentials: IntegrationCredentials;
  settings: IntegrationSettings;
  status: 'pending' | 'connected' | 'error' | 'expired' | 'disconnected';
  last_sync_at?: Date;
  last_error?: string;
  connected_by: string;
  connected_at: Date;
  expires_at?: Date;
  created_at: Date;
  updated_at: Date;
}

export type IntegrationProvider = 
  | 'google_drive'
  | 'onedrive'
  | 'sharepoint'
  | 'dropbox'
  | 'cmdb'
  | 'servicenow'
  | 'jira'
  | 'confluence'
  | 'slack'
  | 'teams';

export interface IntegrationCredentials {
  access_token?: string;
  refresh_token?: string;
  token_type?: string;
  scope?: string;
  api_key?: string;
  client_id?: string;
  client_secret?: string;
  // Encrypted in database
}

export interface IntegrationSettings {
  autoSync: boolean;
  syncInterval: number; // seconds
  syncFolders: string[];
  importOnSync: boolean;
  notifyOnChange: boolean;
}

export interface ExternalDocument {
  id: number;
  integration_id: number;
  tenant_id: string;
  external_id: string;
  name: string;
  path?: string;
  mime_type?: string;
  size?: number;
  external_url?: string;
  thumbnail_url?: string;
  parent_folder_id?: string;
  is_folder: boolean;
  last_modified_external?: Date;
  last_synced: Date;
  imported: boolean;
  imported_document_id?: number;
  metadata: Record<string, any>;
  created_at: Date;
  updated_at: Date;
}

export interface IntegrationSyncLog {
  id: number;
  integration_id: number;
  sync_type: 'full' | 'incremental' | 'manual' | 'webhook';
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  started_at: Date;
  completed_at?: Date;
  documents_found: number;
  documents_added: number;
  documents_updated: number;
  documents_removed: number;
  errors: any[];
  triggered_by?: string;
  created_at: Date;
}

export interface IntegrationWebhook {
  id: number;
  integration_id: number;
  webhook_id?: string;
  resource_id?: string;
  channel_id?: string;
  expiration?: Date;
  status: 'active' | 'expired' | 'error';
  created_at: Date;
  updated_at: Date;
}

export interface CMDBConfiguration {
  id: number;
  integration_id: number;
  connection_type: 'rest_api' | 'sql' | 'graphql' | 'soap';
  base_url?: string;
  database_config?: {
    host: string;
    port: number;
    database: string;
    username: string;
    password: string; // Encrypted
    ssl: boolean;
  };
  auth_type: 'basic' | 'oauth2' | 'api_key' | 'certificate';
  query_templates: Record<string, string>;
  field_mappings: Record<string, string>;
  created_at: Date;
  updated_at: Date;
}

// Input types
export interface ConnectIntegrationInput {
  provider: IntegrationProvider;
  name: string;
  credentials: IntegrationCredentials;
  settings?: Partial<IntegrationSettings>;
}

export interface UpdateIntegrationInput {
  name?: string;
  settings?: Partial<IntegrationSettings>;
}

export interface ImportDocumentInput {
  external_document_id: number;
  target_project_id?: number;
  target_folder?: string;
}

// OAuth state for integrations
export interface OAuthState {
  tenant_id: string;
  user_id: string;
  provider: IntegrationProvider;
  redirect_url: string;
  timestamp: number;
}

// Provider-specific types
export interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  webViewLink?: string;
  thumbnailLink?: string;
  parents?: string[];
  modifiedTime?: string;
}

export interface OneDriveItem {
  id: string;
  name: string;
  file?: {
    mimeType: string;
  };
  folder?: {
    childCount: number;
  };
  size?: number;
  webUrl?: string;
  parentReference?: {
    id: string;
    path: string;
  };
  lastModifiedDateTime?: string;
}
