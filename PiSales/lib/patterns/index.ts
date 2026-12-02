/**
 * Enterprise Architecture Pattern Library
 * Central registry and utilities for all architecture patterns
 */

import type {
  Pattern,
  SecurityPattern,
  PatternCategory,
  PatternRegistry,
  PatternSearchResult,
  PatternSuggestion,
} from './types';

import { dddPatterns } from './ddd';
import { microservicesPatterns } from './microservices';
import { securityPatterns } from './security';
import { eaiPatterns } from './eai';

// Export all types
export * from './types';

// Export individual pattern collections
export { dddPatterns } from './ddd';
export { microservicesPatterns } from './microservices';
export { securityPatterns } from './security';
export { eaiPatterns } from './eai';
export { aiArchitecturePatterns, AI_ICON_REGISTRY, ACTOR_TYPES, CLUSTER_STYLES } from './ai-ml';

/**
 * Complete pattern registry
 */
export const patternRegistry: PatternRegistry = {
  ddd: dddPatterns,
  microservices: microservicesPatterns,
  security: securityPatterns,
  eai: eaiPatterns,
};

/**
 * Get all patterns as a flat array
 */
export function getAllPatterns(): (Pattern | SecurityPattern)[] {
  return [
    ...dddPatterns,
    ...microservicesPatterns,
    ...securityPatterns,
    ...eaiPatterns,
  ];
}

/**
 * Get patterns by category
 */
export function getPatternsByCategory(category: PatternCategory): (Pattern | SecurityPattern)[] {
  return patternRegistry[category] || [];
}

/**
 * Get a specific pattern by ID
 */
export function getPatternById(id: string): Pattern | SecurityPattern | undefined {
  return getAllPatterns().find(p => p.id === id);
}

/**
 * Search patterns by keyword
 */
export function searchPatterns(query: string): PatternSearchResult[] {
  const lowerQuery = query.toLowerCase();
  const keywords = lowerQuery.split(/\s+/).filter(k => k.length > 2);
  
  const results: PatternSearchResult[] = [];
  
  for (const pattern of getAllPatterns()) {
    const matchedKeywords: string[] = [];
    let score = 0;
    
    // Check name (highest weight)
    if (pattern.name.toLowerCase().includes(lowerQuery)) {
      score += 10;
      matchedKeywords.push('name');
    }
    
    // Check description
    if (pattern.description.toLowerCase().includes(lowerQuery)) {
      score += 5;
      matchedKeywords.push('description');
    }
    
    // Check tags
    for (const tag of pattern.tags || []) {
      if (keywords.some(k => tag.includes(k))) {
        score += 3;
        matchedKeywords.push(`tag:${tag}`);
      }
    }
    
    // Check whenToUse
    for (const useCase of pattern.whenToUse) {
      if (keywords.some(k => useCase.toLowerCase().includes(k))) {
        score += 2;
        matchedKeywords.push('use-case');
        break;
      }
    }
    
    // Check individual keywords
    for (const keyword of keywords) {
      if (pattern.name.toLowerCase().includes(keyword)) score += 1;
      if (pattern.id.includes(keyword)) score += 1;
    }
    
    if (score > 0) {
      results.push({
        pattern,
        relevanceScore: score,
        matchedKeywords: [...new Set(matchedKeywords)],
      });
    }
  }
  
  return results.sort((a, b) => b.relevanceScore - a.relevanceScore);
}

/**
 * Keyword triggers for pattern suggestions
 */
const patternTriggers: Array<{
  keywords: string[];
  patternId: string;
  reason: string;
  priority: 'high' | 'medium' | 'low';
}> = [
  // DDD triggers
  {
    keywords: ['multiple teams', 'team boundary', 'team autonomy', 'different teams'],
    patternId: 'bounded-context',
    reason: 'Multiple teams benefit from clear bounded contexts for autonomy',
    priority: 'high',
  },
  {
    keywords: ['domain model', 'business logic', 'entity', 'aggregate'],
    patternId: 'aggregate',
    reason: 'Complex domain logic should be organized into aggregates',
    priority: 'medium',
  },
  {
    keywords: ['legacy integration', 'legacy system', 'external api', 'third party'],
    patternId: 'anti-corruption-layer',
    reason: 'Legacy/external integrations need an anti-corruption layer to protect domain model',
    priority: 'high',
  },
  {
    keywords: ['audit trail', 'history', 'state changes', 'temporal'],
    patternId: 'domain-events',
    reason: 'Domain events enable audit trails and tracking state changes',
    priority: 'medium',
  },
  
  // Microservices triggers
  {
    keywords: ['distributed transaction', 'cross-service transaction', 'multiple services transaction'],
    patternId: 'saga-choreography',
    reason: 'Distributed transactions need saga pattern for consistency',
    priority: 'high',
  },
  {
    keywords: ['workflow', 'orchestration', 'complex transaction', 'step by step'],
    patternId: 'saga-orchestration',
    reason: 'Complex workflows benefit from orchestrated saga pattern',
    priority: 'high',
  },
  {
    keywords: ['read-heavy', 'high read', 'separate read write', 'query performance'],
    patternId: 'cqrs',
    reason: 'Read-heavy workloads benefit from CQRS separation',
    priority: 'high',
  },
  {
    keywords: ['event store', 'event history', 'replay events', 'time travel'],
    patternId: 'event-sourcing',
    reason: 'Event sourcing provides complete history and replay capability',
    priority: 'medium',
  },
  {
    keywords: ['fault tolerance', 'resilience', 'failure handling', 'circuit'],
    patternId: 'circuit-breaker',
    reason: 'Circuit breaker prevents cascade failures',
    priority: 'high',
  },
  {
    keywords: ['resource isolation', 'tenant isolation', 'noisy neighbor', 'bulkhead'],
    patternId: 'bulkhead',
    reason: 'Bulkhead pattern isolates failures and prevents resource starvation',
    priority: 'medium',
  },
  {
    keywords: ['api management', 'single entry', 'gateway', 'rate limiting'],
    patternId: 'api-gateway',
    reason: 'API Gateway provides unified entry point and cross-cutting concerns',
    priority: 'medium',
  },
  {
    keywords: ['service mesh', 'mtls between services', 'sidecar', 'istio'],
    patternId: 'service-mesh',
    reason: 'Service mesh handles service-to-service communication concerns',
    priority: 'medium',
  },
  {
    keywords: ['migrate monolith', 'modernize legacy', 'strangler', 'incremental migration'],
    patternId: 'strangler-fig',
    reason: 'Strangler fig pattern enables gradual migration from monolith',
    priority: 'high',
  },
  
  // Security triggers
  {
    keywords: ['authentication', 'login', 'oauth', 'sso', 'single sign-on'],
    patternId: 'oauth2-authorization-code',
    reason: 'OAuth2 Authorization Code flow is recommended for web app authentication',
    priority: 'high',
  },
  {
    keywords: ['spa', 'single page', 'react', 'angular', 'vue', 'frontend auth'],
    patternId: 'oauth2-pkce',
    reason: 'PKCE flow is required for SPAs and public clients',
    priority: 'high',
  },
  {
    keywords: ['service to service', 'm2m', 'machine to machine', 'backend auth'],
    patternId: 'oauth2-client-credentials',
    reason: 'Client Credentials flow is for service-to-service authentication',
    priority: 'high',
  },
  {
    keywords: ['iot', 'device', 'smart tv', 'cli tool', 'terminal'],
    patternId: 'oauth2-device-flow',
    reason: 'Device flow is for input-constrained devices',
    priority: 'medium',
  },
  {
    keywords: ['identity', 'user info', 'id token', 'oidc', 'openid'],
    patternId: 'openid-connect',
    reason: 'OpenID Connect provides standardized identity layer',
    priority: 'high',
  },
  {
    keywords: ['enterprise sso', 'saml', 'corporate', 'federation'],
    patternId: 'saml2',
    reason: 'SAML is standard for enterprise SSO and federation',
    priority: 'medium',
  },
  {
    keywords: ['zero trust', 'mtls', 'mutual tls', 'certificate auth'],
    patternId: 'mtls',
    reason: 'mTLS provides strong mutual authentication for zero-trust',
    priority: 'high',
  },
  {
    keywords: ['api key', 'simple auth', 'developer portal'],
    patternId: 'api-key-management',
    reason: 'API keys for simple client identification and rate limiting',
    priority: 'low',
  },
  {
    keywords: ['waf', 'ddos', 'sql injection', 'xss', 'firewall', 'protection'],
    patternId: 'waf-patterns',
    reason: 'WAF protects against common web attacks',
    priority: 'high',
  },
  
  // EAI triggers
  {
    keywords: ['message routing', 'content routing', 'route message'],
    patternId: 'message-router',
    reason: 'Message router directs messages based on content or rules',
    priority: 'medium',
  },
  {
    keywords: ['enrich message', 'add context', 'lookup data', 'reference data'],
    patternId: 'content-enricher',
    reason: 'Content enricher adds context from external sources',
    priority: 'medium',
  },
  {
    keywords: ['filter message', 'remove unwanted', 'message filter'],
    patternId: 'message-filter',
    reason: 'Message filter removes unwanted messages from stream',
    priority: 'low',
  },
  {
    keywords: ['split message', 'batch process', 'fan out', 'aggregate'],
    patternId: 'splitter-aggregator',
    reason: 'Splitter/Aggregator for parallel processing of message parts',
    priority: 'medium',
  },
  {
    keywords: ['canonical', 'data model', 'standardize', 'common format'],
    patternId: 'canonical-data-model',
    reason: 'Canonical data model standardizes integration formats',
    priority: 'medium',
  },
  {
    keywords: ['esb', 'enterprise service bus', 'integration hub'],
    patternId: 'esb',
    reason: 'ESB provides central integration backbone',
    priority: 'low',
  },
  {
    keywords: ['pub sub', 'publish subscribe', 'broadcast', 'event distribution'],
    patternId: 'publish-subscribe',
    reason: 'Pub/Sub for one-to-many message distribution',
    priority: 'medium',
  },
  {
    keywords: ['request reply', 'rpc', 'synchronous messaging'],
    patternId: 'request-reply',
    reason: 'Request-Reply for RPC-style async communication',
    priority: 'low',
  },
];

/**
 * Suggest patterns based on user input
 */
export function suggestPatterns(userMessage: string): PatternSuggestion[] {
  const lowerMessage = userMessage.toLowerCase();
  const suggestions: PatternSuggestion[] = [];
  const seenPatterns = new Set<string>();
  
  for (const trigger of patternTriggers) {
    if (seenPatterns.has(trigger.patternId)) continue;
    
    const matchedKeywords = trigger.keywords.filter(k => lowerMessage.includes(k));
    if (matchedKeywords.length > 0) {
      const pattern = getPatternById(trigger.patternId);
      if (pattern) {
        suggestions.push({
          pattern,
          reason: trigger.reason,
          triggerKeywords: matchedKeywords,
          priority: trigger.priority,
        });
        seenPatterns.add(trigger.patternId);
      }
    }
  }
  
  // Sort by priority
  const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
  return suggestions.sort((a, b) => (priorityOrder[a.priority] ?? 99) - (priorityOrder[b.priority] ?? 99));
}

/**
 * Get related patterns for a given pattern
 */
export function getRelatedPatterns(patternId: string): (Pattern | SecurityPattern)[] {
  const pattern = getPatternById(patternId);
  if (!pattern || !pattern.relatedPatterns) return [];
  
  return pattern.relatedPatterns
    .map(id => getPatternById(id))
    .filter((p): p is Pattern | SecurityPattern => p !== undefined);
}

/**
 * Get patterns by cloud provider
 */
export function getPatternsByProvider(provider: 'gcp' | 'aws' | 'azure'): (Pattern | SecurityPattern)[] {
  return getAllPatterns().filter(pattern =>
    pattern.cloudImplementations.some(impl => impl.provider === provider)
  );
}

/**
 * Get category display name
 */
export function getCategoryDisplayName(category: PatternCategory): string {
  const names: Record<PatternCategory, string> = {
    ddd: 'Domain-Driven Design',
    microservices: 'Microservices',
    security: 'Security',
    eai: 'Enterprise Application Integration',
  };
  return names[category];
}

/**
 * Get category description
 */
export function getCategoryDescription(category: PatternCategory): string {
  const descriptions: Record<PatternCategory, string> = {
    ddd: 'Patterns for modeling complex domains with bounded contexts, aggregates, and domain events',
    microservices: 'Patterns for building distributed systems including sagas, CQRS, and resilience patterns',
    security: 'Authentication, authorization, and protection patterns including OAuth2, SAML, and WAF',
    eai: 'Enterprise integration patterns for messaging, routing, and data transformation',
  };
  return descriptions[category];
}

/**
 * Pattern statistics
 */
export function getPatternStats(): {
  total: number;
  byCategory: Record<PatternCategory, number>;
} {
  return {
    total: getAllPatterns().length,
    byCategory: {
      ddd: dddPatterns.length,
      microservices: microservicesPatterns.length,
      security: securityPatterns.length,
      eai: eaiPatterns.length,
    },
  };
}
