/**
 * Knowledge Bank & RFP Management Schema
 * Automated RFP response system with AI-powered answer suggestions
 * 
 * Tables:
 * - knowledge_bank: Q&A repository with versioning
 * - rfp_documents: RFP document tracking
 * - rfp_questions: Individual questions extracted from RFPs
 * - rfp_answers_history: Answer history and suggestions
 * - document_embeddings: Vector embeddings for semantic search
 */

export const KNOWLEDGE_RFP_SCHEMA = `
-- ==========================================
-- KNOWLEDGE BANK TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_bank (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  category VARCHAR(100),
  tags TEXT[] DEFAULT '{}',
  source_document_id INTEGER,
  confidence_score DECIMAL(3, 2) DEFAULT 1.00 CHECK (confidence_score >= 0 AND confidence_score <= 1),
  approved BOOLEAN DEFAULT FALSE,
  approved_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMP WITH TIME ZONE,
  version INTEGER DEFAULT 1,
  parent_id INTEGER REFERENCES knowledge_bank(id) ON DELETE SET NULL,
  usage_count INTEGER DEFAULT 0,
  last_used_at TIMESTAMP WITH TIME ZONE,
  created_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_bank_tenant ON knowledge_bank(tenant_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_bank_category ON knowledge_bank(category);
CREATE INDEX IF NOT EXISTS idx_knowledge_bank_tags ON knowledge_bank USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_knowledge_bank_approved ON knowledge_bank(approved);
CREATE INDEX IF NOT EXISTS idx_knowledge_bank_question_trgm ON knowledge_bank USING GIN(question gin_trgm_ops);

-- Enable trigram extension for fuzzy text search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ==========================================
-- RFP DOCUMENTS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS rfp_documents (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  client_name VARCHAR(255),
  file_url TEXT,
  file_size INTEGER,
  mime_type VARCHAR(100),
  status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'in_progress', 'review', 'submitted', 'won', 'lost', 'cancelled')),
  deadline TIMESTAMP WITH TIME ZONE,
  submission_date TIMESTAMP WITH TIME ZONE,
  estimated_value DECIMAL(15, 2),
  win_probability INTEGER DEFAULT 50 CHECK (win_probability >= 0 AND win_probability <= 100),
  notes TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  assigned_to VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  created_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rfp_documents_tenant ON rfp_documents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_rfp_documents_project ON rfp_documents(project_id);
CREATE INDEX IF NOT EXISTS idx_rfp_documents_status ON rfp_documents(status);
CREATE INDEX IF NOT EXISTS idx_rfp_documents_deadline ON rfp_documents(deadline);
CREATE INDEX IF NOT EXISTS idx_rfp_documents_assigned ON rfp_documents(assigned_to);

-- ==========================================
-- RFP SECTIONS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS rfp_sections (
  id SERIAL PRIMARY KEY,
  rfp_document_id INTEGER NOT NULL REFERENCES rfp_documents(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  order_index INTEGER DEFAULT 0,
  status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'review')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rfp_sections_document ON rfp_sections(rfp_document_id);
CREATE INDEX IF NOT EXISTS idx_rfp_sections_order ON rfp_sections(order_index);

-- ==========================================
-- RFP QUESTIONS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS rfp_questions (
  id SERIAL PRIMARY KEY,
  rfp_document_id INTEGER NOT NULL REFERENCES rfp_documents(id) ON DELETE CASCADE,
  section_id INTEGER REFERENCES rfp_sections(id) ON DELETE SET NULL,
  question_text TEXT NOT NULL,
  question_type VARCHAR(50) DEFAULT 'text' CHECK (question_type IN ('text', 'yes_no', 'multiple_choice', 'table', 'attachment')),
  suggested_answer_id INTEGER REFERENCES knowledge_bank(id) ON DELETE SET NULL,
  final_answer TEXT,
  status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'ai_suggested', 'answered', 'review', 'approved', 'skipped')),
  order_index INTEGER DEFAULT 0,
  is_required BOOLEAN DEFAULT TRUE,
  max_length INTEGER,
  notes TEXT,
  compliance_status VARCHAR(50),
  answered_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  answered_at TIMESTAMP WITH TIME ZONE,
  approved_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rfp_questions_document ON rfp_questions(rfp_document_id);
CREATE INDEX IF NOT EXISTS idx_rfp_questions_section ON rfp_questions(section_id);
CREATE INDEX IF NOT EXISTS idx_rfp_questions_status ON rfp_questions(status);
CREATE INDEX IF NOT EXISTS idx_rfp_questions_order ON rfp_questions(order_index);

-- ==========================================
-- RFP ANSWERS HISTORY TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS rfp_answers_history (
  id SERIAL PRIMARY KEY,
  rfp_question_id INTEGER NOT NULL REFERENCES rfp_questions(id) ON DELETE CASCADE,
  answer_text TEXT NOT NULL,
  source VARCHAR(50) DEFAULT 'manual' CHECK (source IN ('manual', 'ai_suggested', 'knowledge_bank', 'imported', 'template')),
  source_id INTEGER,
  confidence_score DECIMAL(3, 2),
  selected BOOLEAN DEFAULT FALSE,
  feedback VARCHAR(50) CHECK (feedback IN ('helpful', 'not_helpful', 'partially_helpful')),
  created_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rfp_answers_question ON rfp_answers_history(rfp_question_id);
CREATE INDEX IF NOT EXISTS idx_rfp_answers_source ON rfp_answers_history(source);
CREATE INDEX IF NOT EXISTS idx_rfp_answers_selected ON rfp_answers_history(selected);

-- ==========================================
-- DOCUMENT EMBEDDINGS TABLE (for AI search)
-- ==========================================

-- Enable pgvector extension for vector similarity search
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS document_embeddings (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  knowledge_bank_id INTEGER REFERENCES knowledge_bank(id) ON DELETE CASCADE,
  rfp_document_id INTEGER REFERENCES rfp_documents(id) ON DELETE CASCADE,
  chunk_text TEXT NOT NULL,
  chunk_index INTEGER DEFAULT 0,
  embedding vector(1536),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT embedding_source_check CHECK (
    (knowledge_bank_id IS NOT NULL AND rfp_document_id IS NULL) OR
    (knowledge_bank_id IS NULL AND rfp_document_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_embeddings_tenant ON document_embeddings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_knowledge ON document_embeddings(knowledge_bank_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_rfp ON document_embeddings(rfp_document_id);

-- Create HNSW index for fast vector similarity search
CREATE INDEX IF NOT EXISTS idx_embeddings_vector ON document_embeddings 
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ==========================================
-- KNOWLEDGE BANK CATEGORIES TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_categories (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  parent_id INTEGER REFERENCES knowledge_categories(id) ON DELETE SET NULL,
  color VARCHAR(7) DEFAULT '#6A5ACD',
  icon VARCHAR(50),
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, name)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_categories_tenant ON knowledge_categories(tenant_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_categories_parent ON knowledge_categories(parent_id);

-- ==========================================
-- RFP TEMPLATES TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS rfp_templates (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  industry VARCHAR(100),
  sections JSONB DEFAULT '[]'::jsonb,
  default_questions JSONB DEFAULT '[]'::jsonb,
  is_public BOOLEAN DEFAULT FALSE,
  usage_count INTEGER DEFAULT 0,
  created_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rfp_templates_tenant ON rfp_templates(tenant_id);
CREATE INDEX IF NOT EXISTS idx_rfp_templates_industry ON rfp_templates(industry);

-- ==========================================
-- RLS POLICIES
-- ==========================================

ALTER TABLE knowledge_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfp_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfp_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfp_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfp_answers_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfp_templates ENABLE ROW LEVEL SECURITY;

-- Knowledge Bank RLS
DROP POLICY IF EXISTS tenant_isolation_knowledge_bank ON knowledge_bank;
CREATE POLICY tenant_isolation_knowledge_bank ON knowledge_bank
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- RFP Documents RLS
DROP POLICY IF EXISTS tenant_isolation_rfp_documents ON rfp_documents;
CREATE POLICY tenant_isolation_rfp_documents ON rfp_documents
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- RFP Sections RLS (through document)
DROP POLICY IF EXISTS tenant_isolation_rfp_sections ON rfp_sections;
CREATE POLICY tenant_isolation_rfp_sections ON rfp_sections
  FOR ALL USING (
    rfp_document_id IN (
      SELECT id FROM rfp_documents WHERE tenant_id = get_current_tenant_id()
    )
  );

-- RFP Questions RLS (through document)
DROP POLICY IF EXISTS tenant_isolation_rfp_questions ON rfp_questions;
CREATE POLICY tenant_isolation_rfp_questions ON rfp_questions
  FOR ALL USING (
    rfp_document_id IN (
      SELECT id FROM rfp_documents WHERE tenant_id = get_current_tenant_id()
    )
  );

-- RFP Answers History RLS (through question -> document)
DROP POLICY IF EXISTS tenant_isolation_rfp_answers ON rfp_answers_history;
CREATE POLICY tenant_isolation_rfp_answers ON rfp_answers_history
  FOR ALL USING (
    rfp_question_id IN (
      SELECT q.id FROM rfp_questions q
      INNER JOIN rfp_documents d ON q.rfp_document_id = d.id
      WHERE d.tenant_id = get_current_tenant_id()
    )
  );

-- Document Embeddings RLS
DROP POLICY IF EXISTS tenant_isolation_embeddings ON document_embeddings;
CREATE POLICY tenant_isolation_embeddings ON document_embeddings
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- Knowledge Categories RLS
DROP POLICY IF EXISTS tenant_isolation_knowledge_categories ON knowledge_categories;
CREATE POLICY tenant_isolation_knowledge_categories ON knowledge_categories
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- RFP Templates RLS
DROP POLICY IF EXISTS tenant_isolation_rfp_templates ON rfp_templates;
CREATE POLICY tenant_isolation_rfp_templates ON rfp_templates
  FOR ALL USING (tenant_id = get_current_tenant_id() OR is_public = TRUE);

-- ==========================================
-- HELPER FUNCTIONS
-- ==========================================

-- Function to find similar questions using vector similarity
CREATE OR REPLACE FUNCTION find_similar_questions(
  p_tenant_id VARCHAR(36),
  p_query_embedding vector(1536),
  p_limit INTEGER DEFAULT 5,
  p_threshold DECIMAL DEFAULT 0.7
)
RETURNS TABLE (
  knowledge_bank_id INTEGER,
  question TEXT,
  answer TEXT,
  category VARCHAR(100),
  similarity DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    kb.id,
    kb.question,
    kb.answer,
    kb.category,
    (1 - (de.embedding <=> p_query_embedding))::DECIMAL as similarity
  FROM document_embeddings de
  INNER JOIN knowledge_bank kb ON de.knowledge_bank_id = kb.id
  WHERE de.tenant_id = p_tenant_id
  AND kb.approved = TRUE
  AND (1 - (de.embedding <=> p_query_embedding)) >= p_threshold
  ORDER BY de.embedding <=> p_query_embedding
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get RFP completion statistics
CREATE OR REPLACE FUNCTION get_rfp_completion_stats(p_rfp_id INTEGER)
RETURNS TABLE (
  total_questions INTEGER,
  answered_questions INTEGER,
  approved_questions INTEGER,
  pending_questions INTEGER,
  completion_percentage DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*)::INTEGER as total_questions,
    COUNT(*) FILTER (WHERE status IN ('answered', 'approved'))::INTEGER as answered_questions,
    COUNT(*) FILTER (WHERE status = 'approved')::INTEGER as approved_questions,
    COUNT(*) FILTER (WHERE status = 'pending')::INTEGER as pending_questions,
    CASE 
      WHEN COUNT(*) = 0 THEN 0
      ELSE ROUND((COUNT(*) FILTER (WHERE status IN ('answered', 'approved'))::DECIMAL / COUNT(*)) * 100, 2)
    END as completion_percentage
  FROM rfp_questions
  WHERE rfp_document_id = p_rfp_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to increment knowledge bank usage
CREATE OR REPLACE FUNCTION increment_knowledge_usage(p_knowledge_id INTEGER)
RETURNS VOID AS $$
BEGIN
  UPDATE knowledge_bank
  SET usage_count = usage_count + 1,
      last_used_at = NOW()
  WHERE id = p_knowledge_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create embedding entry when knowledge bank entry is created
CREATE OR REPLACE FUNCTION create_knowledge_embedding_placeholder()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO document_embeddings (tenant_id, knowledge_bank_id, chunk_text)
  VALUES (NEW.tenant_id, NEW.id, NEW.question || ' ' || NEW.answer);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_create_knowledge_embedding ON knowledge_bank;
CREATE TRIGGER trg_create_knowledge_embedding
  AFTER INSERT ON knowledge_bank
  FOR EACH ROW
  EXECUTE FUNCTION create_knowledge_embedding_placeholder();

-- ==========================================
-- KNOWLEDGE VARIATIONS TABLE (industry-specific answers)
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_variations (
  id SERIAL PRIMARY KEY,
  knowledge_bank_id INTEGER NOT NULL REFERENCES knowledge_bank(id) ON DELETE CASCADE,
  variation_name VARCHAR(100) NOT NULL,
  variation_type VARCHAR(50) DEFAULT 'industry' CHECK (variation_type IN ('industry', 'region', 'client_size', 'custom')),
  answer_override TEXT NOT NULL,
  short_answer_override TEXT,
  notes TEXT,
  created_by VARCHAR(36) NOT NULL REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(knowledge_bank_id, variation_name)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_variations_entry ON knowledge_variations(knowledge_bank_id);

-- ==========================================
-- KNOWLEDGE PRICING LINKS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_pricing_links (
  id SERIAL PRIMARY KEY,
  knowledge_bank_id INTEGER NOT NULL REFERENCES knowledge_bank(id) ON DELETE CASCADE,
  pricing_template_id INTEGER,
  pricing_template_name VARCHAR(255),
  estimated_cost_range VARCHAR(100),
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_pricing_entry ON knowledge_pricing_links(knowledge_bank_id);

-- ==========================================
-- KNOWLEDGE TAGS TABLE (with metadata)
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_tags (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  color VARCHAR(7) DEFAULT '#6B7280',
  tag_type VARCHAR(50) DEFAULT 'general' CHECK (tag_type IN ('general', 'cloud', 'industry', 'compliance', 'product')),
  usage_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, name)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_tags_tenant ON knowledge_tags(tenant_id);

-- ==========================================
-- KNOWLEDGE USAGE EVENTS TABLE (analytics)
-- ==========================================

CREATE TABLE IF NOT EXISTS knowledge_usage_events (
  id SERIAL PRIMARY KEY,
  knowledge_bank_id INTEGER NOT NULL REFERENCES knowledge_bank(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL CHECK (event_type IN ('view', 'copy', 'use_in_rfp', 'export', 'ai_suggested')),
  rfp_document_id INTEGER REFERENCES rfp_documents(id) ON DELETE SET NULL,
  rfp_outcome VARCHAR(50) CHECK (rfp_outcome IN ('won', 'lost', 'pending', NULL)),
  user_id VARCHAR(36) REFERENCES users(id),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_usage_entry ON knowledge_usage_events(knowledge_bank_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_usage_type ON knowledge_usage_events(event_type);
CREATE INDEX IF NOT EXISTS idx_knowledge_usage_created ON knowledge_usage_events(created_at);

-- ==========================================
-- ADD NEW COLUMNS TO KNOWLEDGE_BANK
-- ==========================================

ALTER TABLE knowledge_bank ADD COLUMN IF NOT EXISTS win_rate DECIMAL(5,2);
ALTER TABLE knowledge_bank ADD COLUMN IF NOT EXISTS short_answer TEXT;

-- ==========================================
-- RLS POLICIES FOR NEW TABLES
-- ==========================================

ALTER TABLE knowledge_variations ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_pricing_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_usage_events ENABLE ROW LEVEL SECURITY;

-- Knowledge Variations RLS (through knowledge_bank)
DROP POLICY IF EXISTS tenant_isolation_knowledge_variations ON knowledge_variations;
CREATE POLICY tenant_isolation_knowledge_variations ON knowledge_variations
  FOR ALL USING (
    knowledge_bank_id IN (
      SELECT id FROM knowledge_bank WHERE tenant_id = get_current_tenant_id()
    )
  );

-- Knowledge Pricing Links RLS (through knowledge_bank)
DROP POLICY IF EXISTS tenant_isolation_knowledge_pricing ON knowledge_pricing_links;
CREATE POLICY tenant_isolation_knowledge_pricing ON knowledge_pricing_links
  FOR ALL USING (
    knowledge_bank_id IN (
      SELECT id FROM knowledge_bank WHERE tenant_id = get_current_tenant_id()
    )
  );

-- Knowledge Tags RLS
DROP POLICY IF EXISTS tenant_isolation_knowledge_tags ON knowledge_tags;
CREATE POLICY tenant_isolation_knowledge_tags ON knowledge_tags
  FOR ALL USING (tenant_id = get_current_tenant_id());

-- Knowledge Usage Events RLS (through knowledge_bank)
DROP POLICY IF EXISTS tenant_isolation_knowledge_usage ON knowledge_usage_events;
CREATE POLICY tenant_isolation_knowledge_usage ON knowledge_usage_events
  FOR ALL USING (
    knowledge_bank_id IN (
      SELECT id FROM knowledge_bank WHERE tenant_id = get_current_tenant_id()
    )
  );

-- ==========================================
-- HELPER FUNCTIONS FOR ANALYTICS
-- ==========================================

-- Function to get knowledge bank stats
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

-- Function to track usage event
CREATE OR REPLACE FUNCTION track_knowledge_usage(
  p_knowledge_id INTEGER,
  p_event_type VARCHAR(50),
  p_user_id VARCHAR(36) DEFAULT NULL,
  p_rfp_id INTEGER DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID AS $$
BEGIN
  INSERT INTO knowledge_usage_events (knowledge_bank_id, event_type, user_id, rfp_document_id, metadata)
  VALUES (p_knowledge_id, p_event_type, p_user_id, p_rfp_id, p_metadata);
  
  -- Also increment usage count
  UPDATE knowledge_bank
  SET usage_count = usage_count + 1,
      last_used_at = NOW()
  WHERE id = p_knowledge_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to calculate win rate for a knowledge entry
CREATE OR REPLACE FUNCTION calculate_knowledge_win_rate(p_knowledge_id INTEGER)
RETURNS DECIMAL AS $$
DECLARE
  v_total INTEGER;
  v_won INTEGER;
BEGIN
  SELECT 
    COUNT(*),
    COUNT(*) FILTER (WHERE rfp_outcome = 'won')
  INTO v_total, v_won
  FROM knowledge_usage_events
  WHERE knowledge_bank_id = p_knowledge_id
  AND event_type = 'use_in_rfp'
  AND rfp_outcome IS NOT NULL;
  
  IF v_total = 0 THEN
    RETURN NULL;
  END IF;
  
  RETURN ROUND((v_won::DECIMAL / v_total) * 100, 2);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
`;

// TypeScript interfaces
export interface KnowledgeBankEntry {
  id: number;
  tenant_id: string;
  question: string;
  answer: string;
  category?: string;
  tags: string[];
  source_document_id?: number;
  confidence_score: number;
  approved: boolean;
  approved_by?: string;
  approved_at?: Date;
  version: number;
  parent_id?: number;
  usage_count: number;
  last_used_at?: Date;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface RFPDocument {
  id: number;
  tenant_id: string;
  project_id?: number;
  name: string;
  client_name?: string;
  file_url?: string;
  file_size?: number;
  mime_type?: string;
  status: 'draft' | 'in_progress' | 'review' | 'submitted' | 'won' | 'lost' | 'cancelled';
  deadline?: Date;
  submission_date?: Date;
  estimated_value?: number;
  win_probability: number;
  notes?: string;
  metadata: Record<string, any>;
  assigned_to?: string;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface RFPSection {
  id: number;
  rfp_document_id: number;
  name: string;
  description?: string;
  order_index: number;
  status: 'pending' | 'in_progress' | 'completed' | 'review';
  created_at: Date;
  updated_at: Date;
}

export interface RFPQuestion {
  id: number;
  rfp_document_id: number;
  section_id?: number;
  question_text: string;
  question_type: 'text' | 'yes_no' | 'multiple_choice' | 'table' | 'attachment';
  suggested_answer_id?: number;
  final_answer?: string;
  status: 'pending' | 'ai_suggested' | 'answered' | 'review' | 'approved' | 'skipped';
  order_index: number;
  is_required: boolean;
  max_length?: number;
  notes?: string;
  compliance_status?: string;
  answered_by?: string;
  answered_at?: Date;
  approved_by?: string;
  approved_at?: Date;
  created_at: Date;
  updated_at: Date;
}

export interface RFPAnswerHistory {
  id: number;
  rfp_question_id: number;
  answer_text: string;
  source: 'manual' | 'ai_suggested' | 'knowledge_bank' | 'imported' | 'template';
  source_id?: number;
  confidence_score?: number;
  selected: boolean;
  feedback?: 'helpful' | 'not_helpful' | 'partially_helpful';
  created_by: string;
  created_at: Date;
}

export interface DocumentEmbedding {
  id: number;
  tenant_id: string;
  knowledge_bank_id?: number;
  rfp_document_id?: number;
  chunk_text: string;
  chunk_index: number;
  embedding?: number[];
  metadata: Record<string, any>;
  created_at: Date;
}

export interface KnowledgeCategory {
  id: number;
  tenant_id: string;
  name: string;
  description?: string;
  parent_id?: number;
  color: string;
  icon?: string;
  order_index: number;
  created_at: Date;
}

export interface RFPTemplate {
  id: number;
  tenant_id: string;
  name: string;
  description?: string;
  industry?: string;
  sections: any[];
  default_questions: any[];
  is_public: boolean;
  usage_count: number;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

// Input types
export interface CreateKnowledgeEntryInput {
  question: string;
  answer: string;
  category?: string;
  tags?: string[];
  source_document_id?: number;
  confidence_score?: number;
}

export interface CreateRFPDocumentInput {
  name: string;
  client_name?: string;
  project_id?: number;
  deadline?: Date;
  estimated_value?: number;
  notes?: string;
}

export interface CreateRFPQuestionInput {
  rfp_document_id: number;
  section_id?: number;
  question_text: string;
  question_type?: 'text' | 'yes_no' | 'multiple_choice' | 'table' | 'attachment';
  is_required?: boolean;
  max_length?: number;
}

export interface AnswerSuggestion {
  knowledge_bank_id: number;
  question: string;
  answer: string;
  category?: string;
  confidence_score: number;
  source: 'knowledge_bank' | 'ai_generated';
}
