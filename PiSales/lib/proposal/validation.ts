/**
 * Proposal Generation Pipeline - Validation Utilities
 */

import type { Replacement, ClientData, ValidationResult } from './types';

/**
 * Validate that a replacement's find text exists in the template
 */
export function validateReplacementExists(
  replacement: Replacement,
  templateText: string
): boolean {
  return templateText.includes(replacement.find);
}

/**
 * Validate all replacements against template
 */
export function validateReplacementsAgainstTemplate(
  replacements: Replacement[],
  templateText: string
): {
  valid: Replacement[];
  invalid: Replacement[];
  warnings: string[];
} {
  const valid: Replacement[] = [];
  const invalid: Replacement[] = [];
  const warnings: string[] = [];
  
  for (const rep of replacements) {
    if (validateReplacementExists(rep, templateText)) {
      valid.push(rep);
    } else {
      invalid.push(rep);
      warnings.push(`Find text not in template: "${rep.find.slice(0, 40)}..."`);
    }
  }
  
  console.log(`[validation] ${valid.length} valid, ${invalid.length} invalid replacements`);
  
  return { valid, invalid, warnings };
}

/**
 * Check if replacement contains client name
 */
export function containsClientName(text: string, clientName: string): boolean {
  if (!clientName || clientName === 'Not specified') return true;
  const normalizedText = text.toLowerCase();
  const normalizedName = clientName.toLowerCase();
  
  // Check for exact match or partial match
  return normalizedText.includes(normalizedName) || 
         normalizedName.split(' ').some(part => 
           part.length > 3 && normalizedText.includes(part)
         );
}

/**
 * Check for common placeholder patterns that should have been replaced
 */
export function findUnreplacedPlaceholders(text: string): string[] {
  const patterns = [
    /\[([^\]]+)\]/g,           // [placeholder]
    /\{([^}]+)\}/g,            // {placeholder}
    /<([^>]+)>/g,              // <placeholder>
    /\{\{([^}]+)\}\}/g,        // {{placeholder}}
    /<<([^>]+)>>/g,            // <<placeholder>>
  ];
  
  const found: string[] = [];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const content = match[1];
      // Skip likely intentional brackets (code, XML, etc.)
      if (content && content.length > 2 && content.length < 50 && !/^[a-z]+$/.test(content)) {
        found.push(match[0]);
      }
    }
  }
  
  return [...new Set(found)];
}

/**
 * Validate client data completeness
 */
export function validateClientData(clientData: ClientData): {
  valid: boolean;
  missingRequired: string[];
  missingOptional: string[];
} {
  const missingRequired: string[] = [];
  const missingOptional: string[] = [];
  
  // Required fields
  if (!clientData.clientName || clientData.clientName === 'Not specified') {
    missingRequired.push('clientName');
  }
  
  // Optional but recommended fields
  if (!clientData.projectObjective) missingOptional.push('projectObjective');
  if (!clientData.clientAddress) missingOptional.push('clientAddress');
  if (!clientData.proposalDate) missingOptional.push('proposalDate');
  if (!clientData.architecture) missingOptional.push('architecture');
  if (!clientData.pricing?.totalMonthlyCost) missingOptional.push('pricing');
  
  return {
    valid: missingRequired.length === 0,
    missingRequired,
    missingOptional,
  };
}

/**
 * Check for invented/hallucinated data patterns
 */
export function detectInventedData(
  replacement: Replacement,
  clientData: ClientData
): {
  hasInventedPricing: boolean;
  hasInventedSpecs: boolean;
  warnings: string[];
} {
  const text = replacement.replace;
  const warnings: string[] = [];
  
  // Check for pricing when none provided
  const hasPricing = clientData.pricing && clientData.pricing.totalMonthlyCost > 0;
  const pricePattern = /\$\s*\d{2,}|\d{2,}\s*(?:USD|SAR|EUR)/i;
  const hasInventedPricing = !hasPricing && pricePattern.test(text);
  
  if (hasInventedPricing) {
    warnings.push('Contains pricing but no pricing data provided');
  }
  
  // Check for specific technical specs that might be invented
  const specPatterns = [
    /\b\d+\s*(?:vCPU|cores?|GB|TB)\b/i,
    /\b(?:n1-|e2-|c2-|m1\.|t2\.|t3\.)[a-z0-9-]+\b/i, // Cloud instance types
  ];
  
  let hasInventedSpecs = false;
  if (!clientData.architecture?.services?.length) {
    for (const pattern of specPatterns) {
      if (pattern.test(text)) {
        hasInventedSpecs = true;
        warnings.push('Contains technical specs but no architecture data provided');
        break;
      }
    }
  }
  
  return { hasInventedPricing, hasInventedSpecs, warnings };
}

/**
 * Generate a validation report
 */
export function generateValidationReport(
  replacements: Replacement[],
  templateText: string,
  clientData: ClientData
): ValidationResult {
  const issues: string[] = [];
  let score = 100;
  
  // Check template coverage
  const templateCheck = validateReplacementsAgainstTemplate(replacements, templateText);
  if (templateCheck.invalid.length > 0) {
    issues.push(`${templateCheck.invalid.length} replacements don't match template text`);
    score -= templateCheck.invalid.length * 2;
  }
  
  // Check client data
  const clientCheck = validateClientData(clientData);
  if (!clientCheck.valid) {
    issues.push(`Missing required fields: ${clientCheck.missingRequired.join(', ')}`);
    score -= 20;
  }
  if (clientCheck.missingOptional.length > 0) {
    issues.push(`Missing optional fields: ${clientCheck.missingOptional.join(', ')}`);
    score -= clientCheck.missingOptional.length * 2;
  }
  
  // Check for invented data
  for (const rep of replacements) {
    const invented = detectInventedData(rep, clientData);
    if (invented.hasInventedPricing) {
      issues.push('Detected potentially invented pricing');
      score -= 10;
    }
    if (invented.hasInventedSpecs) {
      issues.push('Detected potentially invented technical specs');
      score -= 5;
    }
  }
  
  // Ensure score stays in range
  score = Math.max(0, Math.min(100, score));
  
  return {
    valid: score >= 50,
    issues,
    score,
  };
}
