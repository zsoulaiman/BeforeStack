/**
 * Enhanced Knowledge Bank Schema
 * Adds: hierarchical categories, variations, tags, pricing links, analytics, collaboration
 */

export const KNOWLEDGE_BANK_ENHANCED_SCHEMA = `

-- ==========================================
-- HIERARCHICAL CATEGORIES
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_categories (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) NOT NULL,
  description TEXT,
  icon VARCHAR(50) DEFAULT 'folder',
  color VARCHAR(7) DEFAULT '#6B7280',
  parent_id INTEGER REFERENCES knowledge_categories(id) ON DELETE CASCADE,
  sort_order INTEGER DEFAULT 0,
  entry_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, slug),
  UNIQUE(tenant_id, parent_id, name)
);

CREATE INDEX IF NOT EXISTS idx_kb_categories_tenant ON knowledge_categories(tenant_id);
CREATE INDEX IF NOT EXISTS idx_kb_categories_parent ON knowledge_categories(parent_id);

-- ==========================================
-- ENTRY VARIATIONS (Industry/Region specific)
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_variations (
  id SERIAL PRIMARY KEY,
  knowledge_bank_id INTEGER NOT NULL REFERENCES knowledge_bank(id) ON DELETE CASCADE,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  variation_name VARCHAR(100) NOT NULL,
  variation_type VARCHAR(50) DEFAULT 'industry' CHECK (variation_type IN ('industry', 'region', 'client_size', 'compliance', 'custom')),
  answer_override TEXT NOT NULL,
  short_answer_override TEXT,
  is_shared BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_by VARCHAR(36) NOT NULL REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(knowledge_bank_id, variation_name)
);

CREATE INDEX IF NOT EXISTS idx_kb_variations_entry ON knowledge_variations(knowledge_bank_id);
CREATE INDEX IF NOT EXISTS idx_kb_variations_shared ON knowledge_variations(is_shared) WHERE is_shared = TRUE;

-- ==========================================
-- TAGS WITH METADATA
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_tags (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  slug VARCHAR(50) NOT NULL,
  color VARCHAR(7) DEFAULT '#6B7280',
  tag_type VARCHAR(50) DEFAULT 'general' CHECK (tag_type IN ('general', 'cloud', 'industry', 'compliance', 'product', 'region')),
  usage_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, slug)
);

CREATE TABLE IF NOT EXISTS knowledge_entry_tags (
  entry_id INTEGER NOT NULL REFERENCES knowledge_bank(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES knowledge_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, tag_id)
);

-- ==========================================
-- PRICING TEMPLATE LINKS (Reference only)
-- ==========================================

CREATE TABLE IF NOT EXISTS pricing_templates (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  cloud_provider VARCHAR(50) CHECK (cloud_provider IN ('gcp', 'aws', 'azure', 'multi-cloud')),
  category VARCHAR(100),
  estimated_cost_low DECIMAL(12, 2),
  estimated_cost_high DECIMAL(12, 2),
  currency VARCHAR(3) DEFAULT 'USD',
  billing_period VARCHAR(20) DEFAULT 'monthly',
  is_active BOOLEAN DEFAULT TRUE,
  usage_count INTEGER DEFAULT 0,
  created_by VARCHAR(36) REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS knowledge_pricing_links (
  id SERIAL PRIMARY KEY,
  knowledge_bank_id INTEGER NOT NULL REFERENCES knowledge_bank(id) ON DELETE CASCADE,
  pricing_template_id INTEGER NOT NULL REFERENCES pricing_templates(id) ON DELETE CASCADE,
  description TEXT,
  is_primary BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(knowledge_bank_id, pricing_template_id)
);

-- ==========================================
-- USAGE ANALYTICS
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_usage_events (
  id SERIAL PRIMARY KEY,
  knowledge_bank_id INTEGER NOT NULL REFERENCES knowledge_bank(id) ON DELETE CASCADE,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL CHECK (event_type IN (
    'view', 'copy', 'use_in_rfp', 'export', 'ai_suggested', 'ai_matched', 'search_result'
  )),
  rfp_document_id INTEGER REFERENCES rfp_documents(id) ON DELETE SET NULL,
  rfp_outcome VARCHAR(50) CHECK (rfp_outcome IN ('won', 'lost', 'pending')),
  user_id VARCHAR(36) REFERENCES users(id),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kb_usage_entry ON knowledge_usage_events(knowledge_bank_id);
CREATE INDEX IF NOT EXISTS idx_kb_usage_date ON knowledge_usage_events(created_at);

-- ==========================================
-- REAL-TIME COLLABORATION LOCKS
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_entry_locks (
  id SERIAL PRIMARY KEY,
  knowledge_bank_id INTEGER NOT NULL REFERENCES knowledge_bank(id) ON DELETE CASCADE,
  locked_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  locked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '5 minutes'),
  UNIQUE(knowledge_bank_id)
);

-- ==========================================
-- MODIFY EXISTING knowledge_bank TABLE
-- ==========================================

ALTER TABLE knowledge_bank ADD COLUMN IF NOT EXISTS short_answer TEXT;
ALTER TABLE knowledge_bank ADD COLUMN IF NOT EXISTS win_rate DECIMAL(5,2);
ALTER TABLE knowledge_bank ADD COLUMN IF NOT EXISTS win_count INTEGER DEFAULT 0;
ALTER TABLE knowledge_bank ADD COLUMN IF NOT EXISTS loss_count INTEGER DEFAULT 0;
ALTER TABLE knowledge_bank ADD COLUMN IF NOT EXISTS category_id INTEGER REFERENCES knowledge_categories(id) ON DELETE SET NULL;
ALTER TABLE knowledge_bank ADD COLUMN IF NOT EXISTS content_format VARCHAR(20) DEFAULT 'html';

CREATE INDEX IF NOT EXISTS idx_kb_category_id ON knowledge_bank(category_id);

-- ==========================================
-- HELPER FUNCTION: Get category tree
-- ==========================================

CREATE OR REPLACE FUNCTION get_category_tree(p_tenant_id VARCHAR)
RETURNS TABLE (
  id INTEGER,
  name VARCHAR,
  slug VARCHAR,
  icon VARCHAR,
  color VARCHAR,
  parent_id INTEGER,
  depth INTEGER,
  path TEXT,
  entry_count INTEGER
) AS $$
BEGIN
  RETURN QUERY
  WITH RECURSIVE category_tree AS (
    SELECT 
      c.id, c.name, c.slug, c.icon, c.color, c.parent_id,
      0 as depth,
      c.name::TEXT as path,
      c.entry_count
    FROM knowledge_categories c
    WHERE c.tenant_id = p_tenant_id AND c.parent_id IS NULL
    
    UNION ALL
    
    SELECT 
      c.id, c.name, c.slug, c.icon, c.color, c.parent_id,
      ct.depth + 1,
      ct.path || ' > ' || c.name,
      c.entry_count
    FROM knowledge_categories c
    INNER JOIN category_tree ct ON c.parent_id = ct.id
  )
  SELECT * FROM category_tree ORDER BY path;
END;
$$ LANGUAGE plpgsql;

-- ==========================================
-- HELPER FUNCTION: Get knowledge bank stats
-- ==========================================

CREATE OR REPLACE FUNCTION get_knowledge_bank_stats(p_tenant_id VARCHAR(36))
RETURNS TABLE (
  total_entries INTEGER,
  approved_entries INTEGER,
  draft_entries INTEGER,
  stale_entries INTEGER,
  new_this_week INTEGER,
  avg_win_rate DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*)::INTEGER as total_entries,
    COUNT(*) FILTER (WHERE approved = TRUE)::INTEGER as approved_entries,
    COUNT(*) FILTER (WHERE approved = FALSE)::INTEGER as draft_entries,
    COUNT(*) FILTER (WHERE updated_at < NOW() - INTERVAL '6 months')::INTEGER as stale_entries,
    COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::INTEGER as new_this_week,
    COALESCE(AVG(win_rate) FILTER (WHERE win_rate IS NOT NULL), 0)::DECIMAL as avg_win_rate
  FROM knowledge_bank
  WHERE tenant_id = p_tenant_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- HELPER FUNCTION: Track usage event
-- ==========================================

CREATE OR REPLACE FUNCTION track_knowledge_usage(
  p_knowledge_id INTEGER,
  p_tenant_id VARCHAR(36),
  p_event_type VARCHAR(50),
  p_user_id VARCHAR(36) DEFAULT NULL,
  p_rfp_id INTEGER DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID AS $$
BEGIN
  INSERT INTO knowledge_usage_events (knowledge_bank_id, tenant_id, event_type, user_id, rfp_document_id, metadata)
  VALUES (p_knowledge_id, p_tenant_id, p_event_type, p_user_id, p_rfp_id, p_metadata);
  
  -- Also increment usage count
  UPDATE knowledge_bank
  SET usage_count = usage_count + 1,
      last_used_at = NOW()
  WHERE id = p_knowledge_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- RLS POLICIES
-- ==========================================

ALTER TABLE knowledge_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_variations ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_entry_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_pricing_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_entry_locks ENABLE ROW LEVEL SECURITY;

`;

// TypeScript interfaces for the enhanced schema
export interface KnowledgeCategory {
  id: number;
  tenant_id: string;
  name: string;
  slug: string;
  description?: string;
  icon: string;
  color: string;
  parent_id?: number;
  sort_order: number;
  entry_count: number;
  created_at: string;
  updated_at: string;
  children?: KnowledgeCategory[];
}

export interface KnowledgeVariation {
  id: number;
  knowledge_bank_id: number;
  tenant_id: string;
  variation_name: string;
  variation_type: 'industry' | 'region' | 'client_size' | 'compliance' | 'custom';
  answer_override: string;
  short_answer_override?: string;
  is_shared: boolean;
  notes?: string;
  created_by: string;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeTag {
  id: number;
  tenant_id: string;
  name: string;
  slug: string;
  color: string;
  tag_type: 'general' | 'cloud' | 'industry' | 'compliance' | 'product' | 'region';
  usage_count: number;
  created_at: string;
}

export interface PricingTemplate {
  id: number;
  tenant_id: string;
  name: string;
  description?: string;
  cloud_provider?: 'gcp' | 'aws' | 'azure' | 'multi-cloud';
  category?: string;
  estimated_cost_low?: number;
  estimated_cost_high?: number;
  currency: string;
  billing_period: string;
  is_active: boolean;
  usage_count: number;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface KnowledgePricingLink {
  id: number;
  knowledge_bank_id: number;
  pricing_template_id: number;
  pricing_template?: PricingTemplate;
  description?: string;
  is_primary: boolean;
  created_at: string;
}

export interface KnowledgeUsageEvent {
  id: number;
  knowledge_bank_id: number;
  tenant_id: string;
  event_type: 'view' | 'copy' | 'use_in_rfp' | 'export' | 'ai_suggested' | 'ai_matched' | 'search_result';
  rfp_document_id?: number;
  rfp_outcome?: 'won' | 'lost' | 'pending';
  user_id?: string;
  metadata: Record<string, any>;
  created_at: string;
}

export interface KnowledgeEntryLock {
  id: number;
  knowledge_bank_id: number;
  locked_by: string;
  locked_by_name?: string;
  locked_at: string;
  expires_at: string;
}

export interface KnowledgeEntry {
  id: number;
  tenant_id: string;
  question: string;
  answer: string;
  short_answer?: string;
  category?: string;
  category_id?: number;
  tags: string[];
  source_document_id?: number;
  confidence_score: number;
  approved: boolean;
  approved_by?: string;
  approved_by_name?: string;
  approved_at?: string;
  version: number;
  parent_id?: number;
  usage_count: number;
  last_used_at?: string;
  win_rate?: number;
  win_count?: number;
  loss_count?: number;
  content_format: string;
  created_by: string;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
  // Computed/joined fields
  variations_count?: number;
  pricing_links_count?: number;
  lock?: KnowledgeEntryLock;
  freshness?: 'fresh' | 'aging' | 'stale';
}

export interface KnowledgeStats {
  total: number;
  approved: number;
  draft: number;
  coverage: number;
  newThisWeek: number;
  staleCount: number;
  avgWinRate: number;
  topCategories: { name: string; count: number }[];
}

// Helper functions
export function getFreshnessStatus(updatedAt: string): 'fresh' | 'aging' | 'stale' {
  const updated = new Date(updatedAt);
  const now = new Date();
  const monthsDiff = (now.getTime() - updated.getTime()) / (1000 * 60 * 60 * 24 * 30);
  
  if (monthsDiff < 3) return 'fresh';
  if (monthsDiff < 6) return 'aging';
  return 'stale';
}

export function getConfidenceLevel(score: number): 'high' | 'medium' | 'low' {
  if (score >= 0.8) return 'high';
  if (score >= 0.5) return 'medium';
  return 'low';
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength).trim() + '...';
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
