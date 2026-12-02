/**
 * Enterprise Architecture Pattern Types
 * Defines the structure for all pattern categories
 */

export type PatternCategory = 'ddd' | 'microservices' | 'security' | 'eai';

export type CloudProvider = 'gcp' | 'aws' | 'azure';

export interface CloudServiceMapping {
  provider: CloudProvider;
  services: string[];
  description: string;
  iconKeys?: string[];
}

export interface PatternComponent {
  name: string;
  role: string;
  serviceKey: string;
  provider: CloudProvider;
  connections?: string[];
}

export interface PatternTradeoff {
  advantage: string;
  disadvantage: string;
}

export interface Pattern {
  id: string;
  name: string;
  category: PatternCategory;
  description: string;
  whenToUse: string[];
  cloudImplementations: CloudServiceMapping[];
  components: PatternComponent[];
  connections: Array<{ from: string; to: string; label?: string }>;
  tradeoffs: PatternTradeoff[];
  relatedPatterns?: string[];
  diagramType?: 'sequence' | 'component' | 'c4' | 'flow';
  tags?: string[];
}

export interface SecurityFlow {
  id: string;
  name: string;
  steps: string[];
  useCases: string[];
}

export interface SecurityPattern extends Pattern {
  flows?: SecurityFlow[];
  authType?: 'oauth2' | 'saml' | 'oidc' | 'mtls' | 'apikey' | 'waf';
  securityLevel: 'basic' | 'standard' | 'enterprise' | 'zero-trust';
}

export interface PatternRegistry {
  ddd: Pattern[];
  microservices: Pattern[];
  security: SecurityPattern[];
  eai: Pattern[];
}

export interface PatternSearchResult {
  pattern: Pattern | SecurityPattern;
  relevanceScore: number;
  matchedKeywords: string[];
}

export interface PatternSuggestion {
  pattern: Pattern | SecurityPattern;
  reason: string;
  triggerKeywords: string[];
  priority: 'high' | 'medium' | 'low';
}
