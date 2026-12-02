/**
 * Proposal Generation Pipeline - Type Definitions
 */

export interface ExtractedItem {
  id: string;
  text: string;
  type: 'placeholder' | 'instruction' | 'empty_section' | 'example_block' | 'generic_text';
  context: string;
  location: 'cover' | 'body' | 'pricing' | 'scope' | 'appendix' | 'unknown';
  confidence: number;
}

export interface PatternInfo {
  tone: 'formal' | 'semi-formal' | 'technical';
  detail_level: 'high' | 'medium' | 'low';
  paragraph_style: 'short' | 'medium' | 'long';
  uses_bullets: boolean;
  typical_section_length: string;
}

export interface SectionExample {
  section_name: string;
  template_had: string;
  example_had: string;
  content_type: string;
}

export interface PlaceholderMapping {
  template_text: string;
  becomes: string;
  pattern: string;
}

export interface ExtractedPatterns {
  patterns: PatternInfo;
  section_examples: SectionExample[];
  placeholder_mappings: PlaceholderMapping[];
}

export interface Replacement {
  id: string;
  find: string;
  replace: string;
  type: string;
  confidence: number;
  validated: boolean;
  source: 'gemini' | 'fallback' | 'cleanup';
}

export interface ClientData {
  clientName: string;
  clientAddress?: string | undefined;
  projectName?: string | undefined;
  projectObjective?: string | undefined;
  proposalDate?: string | undefined;
  authorName?: string | undefined;
  authorEmail?: string | undefined;
  authorCompany?: string | undefined;
  architecture?: {
    name: string;
    description?: string | undefined;
    services: Array<{
      provider?: string | undefined;
      name?: string | undefined;
      category?: string | undefined;
      sku?: string | undefined;
      monthlyCost?: number | undefined;
    }>;
  } | undefined;
  pricing?: {
    totalMonthlyCost: number;
    currency: string;
    breakdown?: Array<{
      item: string;
      cost: number;
    }> | undefined;
  } | undefined;
  services?: any[] | undefined;
  additionalInfo?: Record<string, any> | undefined;
}

export interface QualityIssue {
  type: 'placeholder' | 'wrong_client' | 'example' | 'instruction' | 'invented' | 'inconsistent';
  text: string;
  suggestion: string;
}

export interface QualityCheckResult {
  issues: QualityIssue[];
  score: number;
  pass: boolean;
}

export interface WebSearchResult {
  found: {
    address: string | null;
    city: string | null;
    country: string | null;
    website: string | null;
  };
  source: string;
}

export interface GenerationResult {
  success: boolean;
  buffer?: Buffer;
  replacements: Replacement[];
  warnings: string[];
  errors: string[];
  qualityScore?: number;
}

export interface ValidationResult {
  valid: boolean;
  issues: string[];
  score: number;
}

export interface PipelineContext {
  templateText: string;
  templateBuffer: Buffer;
  ref1Text: string;
  ref2Text: string;
  clientData: ClientData;
  extractedItems: ExtractedItem[];
  extractedPatterns: ExtractedPatterns | null;
  replacements: Replacement[];
  warnings: string[];
  errors: string[];
}

export interface ExtractionResult {
  items: ExtractedItem[];
  patterns: ExtractedPatterns | null;
  warnings: string[];
}

export interface ContentGenerationResult {
  replacements: Replacement[];
  warnings: string[];
}

export interface CleanupResult {
  replacements: Replacement[];
  removedCount: number;
  warnings: string[];
}
