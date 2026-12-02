/**
 * Customer Support Tiers Schema
 * Tiered support system with SLA tracking
 * 
 * Tables:
 * - support_tiers: Tier definitions
 * - customer_support_assignments: Customer tier assignments
 * - support_tickets: Support ticket tracking
 * - sla_tracking: SLA compliance tracking
 */

export const SUPPORT_TIERS_SCHEMA = `
-- ==========================================
-- SUPPORT TIERS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS support_tiers (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  priority_level INTEGER NOT NULL DEFAULT 0,
  response_time_hours INTEGER NOT NULL DEFAULT 48,
  resolution_time_hours INTEGER DEFAULT 168,
  features JSONB DEFAULT '{
    "email_support": true,
    "chat_support": false,
    "phone_support": false,
    "dedicated_manager": false,
    "priority_queue": false,
    "24_7_support": false,
    "custom_integrations": false,
    "training_sessions": 0,
    "monthly_reviews": false
  }'::jsonb,
  price DECIMAL(10, 2) DEFAULT 0,
  currency VARCHAR(3) DEFAULT 'USD',
  billing_period VARCHAR(20) DEFAULT 'monthly' CHECK (billing_period IN ('monthly', 'quarterly', 'yearly')),
  is_default BOOLEAN DEFAULT FALSE,
  is_system BOOLEAN DEFAULT FALSE,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_tiers_tenant ON support_tiers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_support_tiers_priority ON support_tiers(priority_level);
CREATE INDEX IF NOT EXISTS idx_support_tiers_active ON support_tiers(active);

-- ==========================================
-- CUSTOMER SUPPORT ASSIGNMENTS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS customer_support_assignments (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  support_tier_id INTEGER NOT NULL REFERENCES support_tiers(id) ON DELETE RESTRICT,
  assigned_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  valid_from TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  valid_until TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, organization_id)
);

CREATE INDEX IF NOT EXISTS idx_support_assignments_tenant ON customer_support_assignments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_support_assignments_org ON customer_support_assignments(organization_id);
CREATE INDEX IF NOT EXISTS idx_support_assignments_tier ON customer_support_assignments(support_tier_id);
CREATE INDEX IF NOT EXISTS idx_support_assignments_valid ON customer_support_assignments(valid_from, valid_until);

-- ==========================================
-- SUPPORT TICKETS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS support_tickets (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL,
  tier_id INTEGER REFERENCES support_tiers(id) ON DELETE SET NULL,
  ticket_number VARCHAR(20) UNIQUE NOT NULL,
  subject VARCHAR(500) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(100),
  status VARCHAR(50) DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'waiting_internal', 'resolved', 'closed', 'cancelled')),
  priority VARCHAR(20) DEFAULT 'medium' CHECK (priority IN ('critical', 'high', 'medium', 'low')),
  source VARCHAR(50) DEFAULT 'web' CHECK (source IN ('web', 'email', 'phone', 'chat', 'api')),
  assigned_to VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  created_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_response_at TIMESTAMP WITH TIME ZONE,
  resolved_at TIMESTAMP WITH TIME ZONE,
  closed_at TIMESTAMP WITH TIME ZONE,
  satisfaction_rating INTEGER CHECK (satisfaction_rating >= 1 AND satisfaction_rating <= 5),
  satisfaction_feedback TEXT,
  tags TEXT[] DEFAULT '{}',
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tickets_tenant ON support_tickets(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tickets_org ON support_tickets(organization_id);
CREATE INDEX IF NOT EXISTS idx_tickets_tier ON support_tickets(tier_id);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_priority ON support_tickets(priority);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned ON support_tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_tickets_created ON support_tickets(created_at);
CREATE INDEX IF NOT EXISTS idx_tickets_number ON support_tickets(ticket_number);

-- ==========================================
-- TICKET COMMENTS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS ticket_comments (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  is_internal BOOLEAN DEFAULT FALSE,
  attachments JSONB DEFAULT '[]'::jsonb,
  created_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ticket_comments_ticket ON ticket_comments(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_comments_internal ON ticket_comments(is_internal);

-- ==========================================
-- SLA TRACKING TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS sla_tracking (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sla_type VARCHAR(50) NOT NULL CHECK (sla_type IN ('first_response', 'resolution', 'update')),
  target_time TIMESTAMP WITH TIME ZONE NOT NULL,
  actual_time TIMESTAMP WITH TIME ZONE,
  met BOOLEAN,
  breached_at TIMESTAMP WITH TIME ZONE,
  paused_at TIMESTAMP WITH TIME ZONE,
  paused_duration_minutes INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sla_tracking_ticket ON sla_tracking(ticket_id);
CREATE INDEX IF NOT EXISTS idx_sla_tracking_type ON sla_tracking(sla_type);
CREATE INDEX IF NOT EXISTS idx_sla_tracking_met ON sla_tracking(met);
CREATE INDEX IF NOT EXISTS idx_sla_tracking_target ON sla_tracking(target_time);

-- ==========================================
-- SUPPORT ESCALATIONS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS support_escalations (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  escalation_level INTEGER NOT NULL DEFAULT 1,
  reason TEXT NOT NULL,
  escalated_to VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  escalated_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resolved BOOLEAN DEFAULT FALSE,
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolution_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_escalations_ticket ON support_escalations(ticket_id);
CREATE INDEX IF NOT EXISTS idx_escalations_level ON support_escalations(escalation_level);
CREATE INDEX IF NOT EXISTS idx_escalations_resolved ON support_escalations(resolved);

-- ==========================================
-- SEED DEFAULT SUPPORT TIERS
-- ==========================================

INSERT INTO support_tiers (tenant_id, name, description, priority_level, response_time_hours, resolution_time_hours, features, price, is_default, is_system) VALUES
(
  NULL,
  'Basic',
  'Standard support with email-only communication during business hours',
  1,
  48,
  168,
  '{
    "email_support": true,
    "chat_support": false,
    "phone_support": false,
    "dedicated_manager": false,
    "priority_queue": false,
    "24_7_support": false,
    "custom_integrations": false,
    "training_sessions": 0,
    "monthly_reviews": false
  }'::jsonb,
  0,
  TRUE,
  TRUE
),
(
  NULL,
  'Professional',
  'Enhanced support with email and chat, extended business hours',
  2,
  24,
  72,
  '{
    "email_support": true,
    "chat_support": true,
    "phone_support": false,
    "dedicated_manager": false,
    "priority_queue": true,
    "24_7_support": false,
    "custom_integrations": false,
    "training_sessions": 2,
    "monthly_reviews": false
  }'::jsonb,
  99.00,
  FALSE,
  TRUE
),
(
  NULL,
  'Enterprise',
  'Premium support with all channels, 24/7 availability, and dedicated account manager',
  3,
  4,
  24,
  '{
    "email_support": true,
    "chat_support": true,
    "phone_support": true,
    "dedicated_manager": true,
    "priority_queue": true,
    "24_7_support": true,
    "custom_integrations": true,
    "training_sessions": 12,
    "monthly_reviews": true
  }'::jsonb,
  499.00,
  FALSE,
  TRUE
)
ON CONFLICT DO NOTHING;

-- ==========================================
-- RLS POLICIES
-- ==========================================

ALTER TABLE support_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_support_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE sla_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_escalations ENABLE ROW LEVEL SECURITY;

-- Support Tiers RLS (system tiers visible to all, tenant tiers to tenant only)
DROP POLICY IF EXISTS tenant_isolation_support_tiers ON support_tiers;
CREATE POLICY tenant_isolation_support_tiers ON support_tiers
  FOR ALL USING (tenant_id IS NULL OR tenant_id = get_current_tenant_id());

-- Customer Support Assignments RLS
DROP POLICY IF EXISTS tenant_isolation_support_assignments ON customer_support_assignments;
CREATE POLICY tenant_isolation_support_assignments ON customer_support_assignments
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- Support Tickets RLS
DROP POLICY IF EXISTS tenant_isolation_tickets ON support_tickets;
CREATE POLICY tenant_isolation_tickets ON support_tickets
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- Ticket Comments RLS (through ticket)
DROP POLICY IF EXISTS tenant_isolation_ticket_comments ON ticket_comments;
CREATE POLICY tenant_isolation_ticket_comments ON ticket_comments
  FOR ALL USING (
    ticket_id IN (
      SELECT id FROM support_tickets WHERE tenant_id = get_current_tenant_id()
    )
  );

-- SLA Tracking RLS (through ticket)
DROP POLICY IF EXISTS tenant_isolation_sla_tracking ON sla_tracking;
CREATE POLICY tenant_isolation_sla_tracking ON sla_tracking
  FOR ALL USING (
    ticket_id IN (
      SELECT id FROM support_tickets WHERE tenant_id = get_current_tenant_id()
    )
  );

-- Escalations RLS (through ticket)
DROP POLICY IF EXISTS tenant_isolation_escalations ON support_escalations;
CREATE POLICY tenant_isolation_escalations ON support_escalations
  FOR ALL USING (
    ticket_id IN (
      SELECT id FROM support_tickets WHERE tenant_id = get_current_tenant_id()
    )
  );

-- ==========================================
-- HELPER FUNCTIONS
-- ==========================================

-- Function to generate ticket number
CREATE OR REPLACE FUNCTION generate_ticket_number()
RETURNS VARCHAR(20) AS $$
DECLARE
  new_number VARCHAR(20);
  counter INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(ticket_number FROM 5) AS INTEGER)), 0) + 1
  INTO counter
  FROM support_tickets
  WHERE ticket_number LIKE 'TKT-%';
  
  new_number := 'TKT-' || LPAD(counter::TEXT, 8, '0');
  RETURN new_number;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-generate ticket number
CREATE OR REPLACE FUNCTION set_ticket_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.ticket_number IS NULL OR NEW.ticket_number = '' THEN
    NEW.ticket_number := generate_ticket_number();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_set_ticket_number ON support_tickets;
CREATE TRIGGER trg_set_ticket_number
  BEFORE INSERT ON support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION set_ticket_number();

-- Function to create SLA tracking entries when ticket is created
CREATE OR REPLACE FUNCTION create_sla_entries()
RETURNS TRIGGER AS $$
DECLARE
  tier_response_hours INTEGER;
  tier_resolution_hours INTEGER;
BEGIN
  -- Get tier SLA times
  SELECT response_time_hours, resolution_time_hours
  INTO tier_response_hours, tier_resolution_hours
  FROM support_tiers
  WHERE id = NEW.tier_id;
  
  -- Default to 48h response, 168h resolution if no tier
  tier_response_hours := COALESCE(tier_response_hours, 48);
  tier_resolution_hours := COALESCE(tier_resolution_hours, 168);
  
  -- Create first response SLA
  INSERT INTO sla_tracking (ticket_id, sla_type, target_time)
  VALUES (NEW.id, 'first_response', NEW.created_at + (tier_response_hours || ' hours')::INTERVAL);
  
  -- Create resolution SLA
  INSERT INTO sla_tracking (ticket_id, sla_type, target_time)
  VALUES (NEW.id, 'resolution', NEW.created_at + (tier_resolution_hours || ' hours')::INTERVAL);
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_create_sla_entries ON support_tickets;
CREATE TRIGGER trg_create_sla_entries
  AFTER INSERT ON support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION create_sla_entries();

-- Function to update SLA when ticket is responded to
CREATE OR REPLACE FUNCTION update_first_response_sla()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.first_response_at IS NOT NULL AND OLD.first_response_at IS NULL THEN
    UPDATE sla_tracking
    SET actual_time = NEW.first_response_at,
        met = NEW.first_response_at <= target_time,
        updated_at = NOW()
    WHERE ticket_id = NEW.id AND sla_type = 'first_response';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_first_response_sla ON support_tickets;
CREATE TRIGGER trg_update_first_response_sla
  AFTER UPDATE ON support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION update_first_response_sla();

-- Function to update SLA when ticket is resolved
CREATE OR REPLACE FUNCTION update_resolution_sla()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.resolved_at IS NOT NULL AND OLD.resolved_at IS NULL THEN
    UPDATE sla_tracking
    SET actual_time = NEW.resolved_at,
        met = NEW.resolved_at <= target_time,
        updated_at = NOW()
    WHERE ticket_id = NEW.id AND sla_type = 'resolution';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_resolution_sla ON support_tickets;
CREATE TRIGGER trg_update_resolution_sla
  AFTER UPDATE ON support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION update_resolution_sla();

-- Function to get SLA compliance report
CREATE OR REPLACE FUNCTION get_sla_compliance_report(
  p_tenant_id VARCHAR(36),
  p_start_date TIMESTAMP WITH TIME ZONE DEFAULT NOW() - INTERVAL '30 days',
  p_end_date TIMESTAMP WITH TIME ZONE DEFAULT NOW()
)
RETURNS TABLE (
  tier_name VARCHAR(100),
  sla_type VARCHAR(50),
  total_tickets INTEGER,
  met_count INTEGER,
  breached_count INTEGER,
  compliance_rate DECIMAL,
  avg_response_hours DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    st.name as tier_name,
    sl.sla_type,
    COUNT(*)::INTEGER as total_tickets,
    COUNT(*) FILTER (WHERE sl.met = TRUE)::INTEGER as met_count,
    COUNT(*) FILTER (WHERE sl.met = FALSE)::INTEGER as breached_count,
    CASE 
      WHEN COUNT(*) = 0 THEN 100.00
      ELSE ROUND((COUNT(*) FILTER (WHERE sl.met = TRUE)::DECIMAL / COUNT(*)) * 100, 2)
    END as compliance_rate,
    ROUND(AVG(EXTRACT(EPOCH FROM (sl.actual_time - t.created_at)) / 3600)::DECIMAL, 2) as avg_response_hours
  FROM sla_tracking sl
  INNER JOIN support_tickets t ON sl.ticket_id = t.id
  LEFT JOIN support_tiers st ON t.tier_id = st.id
  WHERE t.tenant_id = p_tenant_id
  AND t.created_at BETWEEN p_start_date AND p_end_date
  AND sl.actual_time IS NOT NULL
  GROUP BY st.name, sl.sla_type
  ORDER BY st.name, sl.sla_type;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get tickets at risk of SLA breach
CREATE OR REPLACE FUNCTION get_tickets_at_risk(
  p_tenant_id VARCHAR(36),
  p_hours_before_breach INTEGER DEFAULT 4
)
RETURNS TABLE (
  ticket_id INTEGER,
  ticket_number VARCHAR(20),
  subject VARCHAR(500),
  sla_type VARCHAR(50),
  target_time TIMESTAMP WITH TIME ZONE,
  time_remaining INTERVAL,
  priority VARCHAR(20),
  assigned_to VARCHAR(36)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.id,
    t.ticket_number,
    t.subject,
    sl.sla_type,
    sl.target_time,
    sl.target_time - NOW() as time_remaining,
    t.priority,
    t.assigned_to
  FROM sla_tracking sl
  INNER JOIN support_tickets t ON sl.ticket_id = t.id
  WHERE t.tenant_id = p_tenant_id
  AND sl.actual_time IS NULL
  AND sl.target_time <= NOW() + (p_hours_before_breach || ' hours')::INTERVAL
  AND t.status NOT IN ('resolved', 'closed', 'cancelled')
  ORDER BY sl.target_time ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
`;

// TypeScript interfaces
export interface SupportTier {
  id: number;
  tenant_id?: string;
  name: string;
  description?: string;
  priority_level: number;
  response_time_hours: number;
  resolution_time_hours?: number;
  features: SupportTierFeatures;
  price: number;
  currency: string;
  billing_period: 'monthly' | 'quarterly' | 'yearly';
  is_default: boolean;
  is_system: boolean;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface SupportTierFeatures {
  email_support: boolean;
  chat_support: boolean;
  phone_support: boolean;
  dedicated_manager: boolean;
  priority_queue: boolean;
  '24_7_support': boolean;
  custom_integrations: boolean;
  training_sessions: number;
  monthly_reviews: boolean;
}

export interface CustomerSupportAssignment {
  id: number;
  tenant_id: string;
  organization_id: number;
  support_tier_id: number;
  assigned_by: string;
  valid_from: Date;
  valid_until?: Date;
  notes?: string;
  created_at: Date;
  updated_at: Date;
}

export interface SupportTicket {
  id: number;
  tenant_id: string;
  organization_id?: number;
  tier_id?: number;
  ticket_number: string;
  subject: string;
  description: string;
  category?: string;
  status: 'open' | 'in_progress' | 'waiting_customer' | 'waiting_internal' | 'resolved' | 'closed' | 'cancelled';
  priority: 'critical' | 'high' | 'medium' | 'low';
  source: 'web' | 'email' | 'phone' | 'chat' | 'api';
  assigned_to?: string;
  created_by: string;
  first_response_at?: Date;
  resolved_at?: Date;
  closed_at?: Date;
  satisfaction_rating?: number;
  satisfaction_feedback?: string;
  tags: string[];
  metadata: Record<string, any>;
  created_at: Date;
  updated_at: Date;
}

export interface TicketComment {
  id: number;
  ticket_id: number;
  content: string;
  is_internal: boolean;
  attachments: TicketAttachment[];
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface TicketAttachment {
  name: string;
  url: string;
  size: number;
  mime_type: string;
}

export interface SLATracking {
  id: number;
  ticket_id: number;
  sla_type: 'first_response' | 'resolution' | 'update';
  target_time: Date;
  actual_time?: Date;
  met?: boolean;
  breached_at?: Date;
  paused_at?: Date;
  paused_duration_minutes: number;
  created_at: Date;
  updated_at: Date;
}

export interface SupportEscalation {
  id: number;
  ticket_id: number;
  escalation_level: number;
  reason: string;
  escalated_to?: string;
  escalated_by: string;
  resolved: boolean;
  resolved_at?: Date;
  resolution_notes?: string;
  created_at: Date;
}

// Input types
export interface CreateSupportTierInput {
  name: string;
  description?: string;
  priority_level: number;
  response_time_hours: number;
  resolution_time_hours?: number;
  features?: Partial<SupportTierFeatures>;
  price?: number;
  currency?: string;
  billing_period?: 'monthly' | 'quarterly' | 'yearly';
}

export interface UpdateSupportTierInput {
  name?: string;
  description?: string;
  priority_level?: number;
  response_time_hours?: number;
  resolution_time_hours?: number;
  features?: Partial<SupportTierFeatures>;
  price?: number;
  active?: boolean;
}

export interface CreateTicketInput {
  organization_id?: number;
  subject: string;
  description: string;
  category?: string;
  priority?: 'critical' | 'high' | 'medium' | 'low';
  source?: 'web' | 'email' | 'phone' | 'chat' | 'api';
  tags?: string[];
}

export interface UpdateTicketInput {
  status?: 'open' | 'in_progress' | 'waiting_customer' | 'waiting_internal' | 'resolved' | 'closed' | 'cancelled';
  priority?: 'critical' | 'high' | 'medium' | 'low';
  assigned_to?: string;
  category?: string;
  tags?: string[];
}

export interface AddCommentInput {
  content: string;
  is_internal?: boolean;
  attachments?: TicketAttachment[];
}

export interface AssignTierInput {
  organization_id: number;
  support_tier_id: number;
  valid_until?: Date;
  notes?: string;
}

export interface SLAComplianceReport {
  tier_name: string;
  sla_type: string;
  total_tickets: number;
  met_count: number;
  breached_count: number;
  compliance_rate: number;
  avg_response_hours: number;
}

export interface TicketAtRisk {
  ticket_id: number;
  ticket_number: string;
  subject: string;
  sla_type: string;
  target_time: Date;
  time_remaining: string;
  priority: string;
  assigned_to?: string;
}
