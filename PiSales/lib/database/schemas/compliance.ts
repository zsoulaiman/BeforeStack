/**
 * Compliance & Governance Schema
 * Automated compliance checking system
 * 
 * Tables:
 * - compliance_rules: Rule definitions
 * - compliance_checks: Check results
 * - compliance_templates: Pre-built compliance frameworks
 * - compliance_overrides: Approved overrides for warnings
 */

export const COMPLIANCE_SCHEMA = `
-- ==========================================
-- COMPLIANCE RULES TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS compliance_rules (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  rule_type VARCHAR(50) NOT NULL CHECK (rule_type IN ('keyword', 'regex', 'length', 'required', 'ai', 'custom')),
  rule_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  severity VARCHAR(20) NOT NULL DEFAULT 'warning' CHECK (severity IN ('info', 'warning', 'error', 'block')),
  category VARCHAR(100),
  applies_to TEXT[] DEFAULT '{}'::text[],
  active BOOLEAN DEFAULT TRUE,
  order_index INTEGER DEFAULT 0,
  created_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_compliance_rules_tenant ON compliance_rules(tenant_id);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_type ON compliance_rules(rule_type);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_severity ON compliance_rules(severity);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_category ON compliance_rules(category);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_active ON compliance_rules(active);

-- ==========================================
-- COMPLIANCE CHECKS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS compliance_check_results (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  rule_id INTEGER NOT NULL REFERENCES compliance_rules(id) ON DELETE CASCADE,
  entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('document', 'rfp_answer', 'knowledge_bank', 'architecture', 'deal', 'project')),
  entity_id INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('pass', 'fail', 'warning', 'skipped')),
  details TEXT,
  matched_content TEXT,
  position_start INTEGER,
  position_end INTEGER,
  checked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  checked_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_compliance_checks_tenant ON compliance_check_results(tenant_id);
CREATE INDEX IF NOT EXISTS idx_compliance_checks_rule ON compliance_check_results(rule_id);
CREATE INDEX IF NOT EXISTS idx_compliance_checks_entity ON compliance_check_results(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_compliance_checks_status ON compliance_check_results(status);
CREATE INDEX IF NOT EXISTS idx_compliance_checks_date ON compliance_check_results(checked_at);

-- ==========================================
-- COMPLIANCE TEMPLATES TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS compliance_templates (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  industry VARCHAR(100),
  framework VARCHAR(100),
  rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_system BOOLEAN DEFAULT FALSE,
  is_public BOOLEAN DEFAULT TRUE,
  version VARCHAR(20) DEFAULT '1.0',
  created_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_compliance_templates_industry ON compliance_templates(industry);
CREATE INDEX IF NOT EXISTS idx_compliance_templates_framework ON compliance_templates(framework);
CREATE INDEX IF NOT EXISTS idx_compliance_templates_system ON compliance_templates(is_system);

-- ==========================================
-- COMPLIANCE OVERRIDES TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS compliance_overrides (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  check_result_id INTEGER NOT NULL REFERENCES compliance_check_results(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  approved_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  approved_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_compliance_overrides_tenant ON compliance_overrides(tenant_id);
CREATE INDEX IF NOT EXISTS idx_compliance_overrides_check ON compliance_overrides(check_result_id);
CREATE INDEX IF NOT EXISTS idx_compliance_overrides_approved_by ON compliance_overrides(approved_by);

-- ==========================================
-- COMPLIANCE AUDIT LOG TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS compliance_audit_log (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50),
  entity_id INTEGER,
  rule_id INTEGER REFERENCES compliance_rules(id) ON DELETE SET NULL,
  old_value JSONB,
  new_value JSONB,
  performed_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  performed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ip_address VARCHAR(45),
  user_agent TEXT
);

CREATE INDEX IF NOT EXISTS idx_compliance_audit_tenant ON compliance_audit_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_compliance_audit_action ON compliance_audit_log(action);
CREATE INDEX IF NOT EXISTS idx_compliance_audit_date ON compliance_audit_log(performed_at);

-- ==========================================
-- SEED SYSTEM COMPLIANCE TEMPLATES
-- ==========================================

INSERT INTO compliance_templates (name, description, industry, framework, rules, is_system, is_public, version) VALUES
(
  'GDPR Compliance',
  'General Data Protection Regulation compliance rules for handling personal data',
  'general',
  'GDPR',
  '[
    {"name": "PII Detection", "type": "regex", "config": {"patterns": ["\\\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\\\.[A-Z|a-z]{2,}\\\\b", "\\\\b\\\\d{3}-\\\\d{2}-\\\\d{4}\\\\b"]}, "severity": "warning", "description": "Detects potential PII like emails and SSNs"},
    {"name": "Data Retention Notice", "type": "keyword", "config": {"keywords": ["data retention", "storage period", "deletion policy"], "require_any": true}, "severity": "info", "description": "Checks for data retention policy mentions"},
    {"name": "Consent Language", "type": "keyword", "config": {"keywords": ["consent", "opt-in", "permission"], "require_any": true}, "severity": "warning", "description": "Checks for consent-related language"}
  ]'::jsonb,
  TRUE,
  TRUE,
  '1.0'
),
(
  'HIPAA Compliance',
  'Health Insurance Portability and Accountability Act compliance rules',
  'healthcare',
  'HIPAA',
  '[
    {"name": "PHI Detection", "type": "regex", "config": {"patterns": ["\\\\b(patient|medical record|diagnosis|treatment|prescription)\\\\b"]}, "severity": "error", "description": "Detects potential Protected Health Information"},
    {"name": "Healthcare Identifiers", "type": "regex", "config": {"patterns": ["\\\\b[A-Z]{2}\\\\d{9}\\\\b", "\\\\b\\\\d{3}-\\\\d{2}-\\\\d{4}\\\\b"]}, "severity": "block", "description": "Detects healthcare identifiers and SSNs"},
    {"name": "Encryption Requirement", "type": "keyword", "config": {"keywords": ["encrypted", "encryption", "secure transmission"], "require_any": true}, "severity": "warning", "description": "Checks for encryption mentions"}
  ]'::jsonb,
  TRUE,
  TRUE,
  '1.0'
),
(
  'SOC 2 Compliance',
  'Service Organization Control 2 compliance rules',
  'technology',
  'SOC2',
  '[
    {"name": "Security Controls", "type": "keyword", "config": {"keywords": ["access control", "authentication", "authorization", "encryption"]}, "severity": "info", "description": "Checks for security control mentions"},
    {"name": "Availability Commitment", "type": "keyword", "config": {"keywords": ["uptime", "SLA", "availability", "disaster recovery"]}, "severity": "info", "description": "Checks for availability commitments"},
    {"name": "Confidentiality Measures", "type": "keyword", "config": {"keywords": ["confidential", "NDA", "non-disclosure", "proprietary"]}, "severity": "info", "description": "Checks for confidentiality measures"}
  ]'::jsonb,
  TRUE,
  TRUE,
  '1.0'
),
(
  'PCI-DSS Compliance',
  'Payment Card Industry Data Security Standard compliance rules',
  'finance',
  'PCI-DSS',
  '[
    {"name": "Credit Card Detection", "type": "regex", "config": {"patterns": ["\\\\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|6(?:011|5[0-9]{2})[0-9]{12})\\\\b"]}, "severity": "block", "description": "Detects credit card numbers"},
    {"name": "CVV Detection", "type": "regex", "config": {"patterns": ["\\\\bCVV\\\\s*:?\\\\s*\\\\d{3,4}\\\\b", "\\\\bCVC\\\\s*:?\\\\s*\\\\d{3,4}\\\\b"]}, "severity": "block", "description": "Detects CVV/CVC codes"},
    {"name": "Cardholder Data", "type": "keyword", "config": {"keywords": ["cardholder", "card number", "expiration date", "security code"], "block_if_found": true}, "severity": "error", "description": "Checks for cardholder data references"}
  ]'::jsonb,
  TRUE,
  TRUE,
  '1.0'
),
(
  'General Content Quality',
  'General content quality and professionalism rules',
  'general',
  'QUALITY',
  '[
    {"name": "Minimum Length", "type": "length", "config": {"min_length": 50}, "severity": "warning", "description": "Ensures minimum content length"},
    {"name": "Maximum Length", "type": "length", "config": {"max_length": 5000}, "severity": "info", "description": "Warns about excessive content length"},
    {"name": "Profanity Filter", "type": "keyword", "config": {"keywords": [], "block_if_found": true}, "severity": "block", "description": "Blocks profane content"},
    {"name": "Placeholder Detection", "type": "regex", "config": {"patterns": ["\\\\[.*?\\\\]", "\\\\{\\\\{.*?\\\\}\\\\}", "TODO", "FIXME", "TBD"]}, "severity": "error", "description": "Detects unfilled placeholders"}
  ]'::jsonb,
  TRUE,
  TRUE,
  '1.0'
)
ON CONFLICT DO NOTHING;

-- ==========================================
-- RLS POLICIES
-- ==========================================

ALTER TABLE compliance_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_check_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_audit_log ENABLE ROW LEVEL SECURITY;

-- Compliance Rules RLS
DROP POLICY IF EXISTS tenant_isolation_compliance_rules ON compliance_rules;
CREATE POLICY tenant_isolation_compliance_rules ON compliance_rules
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- Compliance Check Results RLS
DROP POLICY IF EXISTS tenant_isolation_compliance_checks ON compliance_check_results;
CREATE POLICY tenant_isolation_compliance_checks ON compliance_check_results
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- Compliance Overrides RLS
DROP POLICY IF EXISTS tenant_isolation_compliance_overrides ON compliance_overrides;
CREATE POLICY tenant_isolation_compliance_overrides ON compliance_overrides
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- Compliance Audit Log RLS
DROP POLICY IF EXISTS tenant_isolation_compliance_audit ON compliance_audit_log;
CREATE POLICY tenant_isolation_compliance_audit ON compliance_audit_log
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- ==========================================
-- HELPER FUNCTIONS
-- ==========================================

-- Function to get compliance summary for an entity
CREATE OR REPLACE FUNCTION get_compliance_summary(
  p_tenant_id VARCHAR(36),
  p_entity_type VARCHAR(50),
  p_entity_id INTEGER
)
RETURNS TABLE (
  total_checks INTEGER,
  passed INTEGER,
  failed INTEGER,
  warnings INTEGER,
  blocked INTEGER,
  score DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*)::INTEGER as total_checks,
    COUNT(*) FILTER (WHERE status = 'pass')::INTEGER as passed,
    COUNT(*) FILTER (WHERE status = 'fail')::INTEGER as failed,
    COUNT(*) FILTER (WHERE status = 'warning')::INTEGER as warnings,
    COUNT(*) FILTER (WHERE cr.severity = 'block' AND ccr.status = 'fail')::INTEGER as blocked,
    CASE 
      WHEN COUNT(*) = 0 THEN 100.00
      ELSE ROUND((COUNT(*) FILTER (WHERE status = 'pass')::DECIMAL / COUNT(*)) * 100, 2)
    END as score
  FROM compliance_check_results ccr
  INNER JOIN compliance_rules cr ON ccr.rule_id = cr.id
  WHERE ccr.tenant_id = p_tenant_id
  AND ccr.entity_type = p_entity_type
  AND ccr.entity_id = p_entity_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if entity can be submitted (no blocking issues)
CREATE OR REPLACE FUNCTION can_submit_entity(
  p_tenant_id VARCHAR(36),
  p_entity_type VARCHAR(50),
  p_entity_id INTEGER
)
RETURNS BOOLEAN AS $$
DECLARE
  has_blocking_issues BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM compliance_check_results ccr
    INNER JOIN compliance_rules cr ON ccr.rule_id = cr.id
    LEFT JOIN compliance_overrides co ON ccr.id = co.check_result_id
    WHERE ccr.tenant_id = p_tenant_id
    AND ccr.entity_type = p_entity_type
    AND ccr.entity_id = p_entity_id
    AND ccr.status = 'fail'
    AND cr.severity = 'block'
    AND co.id IS NULL
  ) INTO has_blocking_issues;
  
  RETURN NOT has_blocking_issues;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get active rules for a tenant
CREATE OR REPLACE FUNCTION get_active_compliance_rules(
  p_tenant_id VARCHAR(36),
  p_entity_type VARCHAR(50) DEFAULT NULL
)
RETURNS TABLE (
  id INTEGER,
  name VARCHAR(255),
  rule_type VARCHAR(50),
  rule_config JSONB,
  severity VARCHAR(20),
  category VARCHAR(100)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cr.id,
    cr.name,
    cr.rule_type,
    cr.rule_config,
    cr.severity,
    cr.category
  FROM compliance_rules cr
  WHERE cr.tenant_id = p_tenant_id
  AND cr.active = TRUE
  AND (p_entity_type IS NULL OR p_entity_type = ANY(cr.applies_to) OR cr.applies_to = '{}')
  ORDER BY cr.order_index, cr.severity DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to log compliance action
CREATE OR REPLACE FUNCTION log_compliance_action(
  p_tenant_id VARCHAR(36),
  p_action VARCHAR(100),
  p_entity_type VARCHAR(50),
  p_entity_id INTEGER,
  p_rule_id INTEGER,
  p_old_value JSONB,
  p_new_value JSONB,
  p_user_id VARCHAR(36),
  p_ip_address VARCHAR(45) DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
  INSERT INTO compliance_audit_log (
    tenant_id, action, entity_type, entity_id, rule_id,
    old_value, new_value, performed_by, ip_address, user_agent
  ) VALUES (
    p_tenant_id, p_action, p_entity_type, p_entity_id, p_rule_id,
    p_old_value, p_new_value, p_user_id, p_ip_address, p_user_agent
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
`;

// TypeScript interfaces
export interface ComplianceRule {
  id: number;
  tenant_id: string;
  name: string;
  description?: string;
  rule_type: 'keyword' | 'regex' | 'length' | 'required' | 'ai' | 'custom';
  rule_config: RuleConfig;
  severity: 'info' | 'warning' | 'error' | 'block';
  category?: string;
  applies_to: string[];
  active: boolean;
  order_index: number;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface RuleConfig {
  // Keyword rule
  keywords?: string[];
  require_any?: boolean;
  require_all?: boolean;
  block_if_found?: boolean;
  
  // Regex rule
  patterns?: string[];
  
  // Length rule
  min_length?: number;
  max_length?: number;
  
  // Required rule
  required_fields?: string[];
  
  // AI rule
  ai_prompt?: string;
  ai_model?: string;
  threshold?: number;
  
  // Custom rule
  custom_function?: string;
}

export interface ComplianceCheckResult {
  id: number;
  tenant_id: string;
  rule_id: number;
  entity_type: 'document' | 'rfp_answer' | 'knowledge_bank' | 'architecture' | 'deal' | 'project';
  entity_id: number;
  status: 'pass' | 'fail' | 'warning' | 'skipped';
  details?: string;
  matched_content?: string;
  position_start?: number;
  position_end?: number;
  checked_at: Date;
  checked_by?: string;
}

export interface ComplianceTemplate {
  id: number;
  name: string;
  description?: string;
  industry?: string;
  framework?: string;
  rules: TemplateRule[];
  is_system: boolean;
  is_public: boolean;
  version: string;
  created_by?: string;
  created_at: Date;
  updated_at: Date;
}

export interface TemplateRule {
  name: string;
  type: 'keyword' | 'regex' | 'length' | 'required' | 'ai' | 'custom';
  config: RuleConfig;
  severity: 'info' | 'warning' | 'error' | 'block';
  description?: string;
}

export interface ComplianceOverride {
  id: number;
  tenant_id: string;
  check_result_id: number;
  reason: string;
  approved_by: string;
  approved_at: Date;
  expires_at?: Date;
  created_at: Date;
}

export interface ComplianceAuditLog {
  id: number;
  tenant_id: string;
  action: string;
  entity_type?: string;
  entity_id?: number;
  rule_id?: number;
  old_value?: any;
  new_value?: any;
  performed_by: string;
  performed_at: Date;
  ip_address?: string;
  user_agent?: string;
}

// Input types
export interface CreateComplianceRuleInput {
  name: string;
  description?: string;
  rule_type: 'keyword' | 'regex' | 'length' | 'required' | 'ai' | 'custom';
  rule_config: RuleConfig;
  severity: 'info' | 'warning' | 'error' | 'block';
  category?: string;
  applies_to?: string[];
}

export interface UpdateComplianceRuleInput {
  name?: string;
  description?: string;
  rule_config?: RuleConfig;
  severity?: 'info' | 'warning' | 'error' | 'block';
  category?: string;
  applies_to?: string[];
  active?: boolean;
}

export interface ComplianceCheckInput {
  entity_type: 'document' | 'rfp_answer' | 'knowledge_bank' | 'architecture' | 'deal' | 'project';
  entity_id: number;
  content: string;
  rule_ids?: number[]; // If not provided, run all active rules
}

export interface ComplianceReport {
  entity_type: string;
  entity_id: number;
  checked_at: Date;
  total_checks: number;
  passed: number;
  failed: number;
  warnings: number;
  blocked: number;
  score: number;
  can_submit: boolean;
  issues: ComplianceIssue[];
}

export interface ComplianceIssue {
  rule_id: number;
  rule_name: string;
  severity: 'info' | 'warning' | 'error' | 'block';
  status: 'pass' | 'fail' | 'warning';
  details?: string;
  matched_content?: string;
  has_override: boolean;
}

export interface CreateOverrideInput {
  check_result_id: number;
  reason: string;
  expires_at?: Date;
}

// Compliance frameworks
export const COMPLIANCE_FRAMEWORKS = {
  GDPR: 'GDPR',
  HIPAA: 'HIPAA',
  SOC2: 'SOC2',
  PCI_DSS: 'PCI-DSS',
  ISO_27001: 'ISO-27001',
  NIST: 'NIST',
  QUALITY: 'QUALITY',
} as const;

export type ComplianceFramework = typeof COMPLIANCE_FRAMEWORKS[keyof typeof COMPLIANCE_FRAMEWORKS];
