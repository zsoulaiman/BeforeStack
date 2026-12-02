/**
 * Proposal Generation Pipeline - Phase 3: Cleanup & Safety
 * 
 * Step 3.1: Remove remaining template artifacts (Code)
 * Step 3.2: Validate pricing data (Code)
 * Step 3.3: Format validation (Code)
 * Step 3.4: Final quality check (Gemini)
 */

import { callClaude, extractJsonFromResponse } from './claude';
import { PROMPTS } from './prompts';
import type { 
  Replacement, 
  ClientData, 
  CleanupResult,
  QualityCheckResult,
  QualityIssue 
} from './types';

 function normalizeForSample(text: string, maxLen: number): string {
   const cleaned = String(text || '')
     .replace(/\s+/g, ' ')
     .trim();
   if (cleaned.length <= maxLen) return cleaned;
   return cleaned.slice(0, maxLen).trim() + '...';
 }

 function buildQualitySample(replacements: Replacement[]): {
   sample: string;
   sampledFinds: Set<string>;
 } {
   const sampledFinds = new Set<string>();
   if (!Array.isArray(replacements) || replacements.length === 0) {
     return { sample: '', sampledFinds };
   }

   const maxEntries = 20;
   const entries: Replacement[] = [];

   const add = (rep: Replacement | undefined) => {
     if (!rep) return;
     if (sampledFinds.has(rep.find)) return;
     sampledFinds.add(rep.find);
     entries.push(rep);
   };

   // Representative sampling: start/middle/end
   for (const rep of replacements.slice(0, 3)) add(rep);
   if (replacements.length > 6) {
     const midStart = Math.max(0, Math.floor(replacements.length / 2) - 1);
     for (const rep of replacements.slice(midStart, midStart + 3)) add(rep);
   }
   for (const rep of replacements.slice(Math.max(0, replacements.length - 3))) add(rep);

   // Also include likely-problematic replacements (placeholders/instructions)
   const suspicious = replacements.filter(r => /[<{\[]/.test(r.replace) || /\bexample\b/i.test(r.replace) || /\b(?:add|insert|copy|paste|include|update|fill|enter)\b/i.test(r.replace));
   for (const rep of suspicious) {
     if (entries.length >= maxEntries) break;
     add(rep);
   }

   // Fill remaining quota deterministically
   for (const rep of replacements) {
     if (entries.length >= maxEntries) break;
     add(rep);
   }

   const sample = entries
     .slice(0, maxEntries)
     .map(r => `[${normalizeForSample(r.find, 120)}] → ${normalizeForSample(r.replace, 500)}`)
     .join('\n\n');

   return { sample, sampledFinds };
 }

 function selectRepairCandidates(replacements: Replacement[], issues: QualityIssue[], sampledFinds: Set<string>): Replacement[] {
   const candidates: Replacement[] = [];
   const seen = new Set<string>();

   const add = (r: Replacement | undefined) => {
     if (!r) return;
     const key = r.id || r.find;
     if (seen.has(key)) return;
     seen.add(key);
     candidates.push(r);
   };

   // Start with sampled items (since issues are detected in the sample)
   for (const r of replacements) {
     if (!sampledFinds.has(r.find)) continue;
     if (/[<{\[]/.test(r.replace) || /\bexample\b/i.test(r.replace) || /\b(?:add|insert|copy|paste|include|update|fill|enter)\b/i.test(r.replace)) {
       add(r);
     }
   }

   // Then add any replacements that contain issue text
   for (const issue of issues || []) {
     const needle = String(issue?.text || '').trim();
     if (!needle) continue;
     const match = replacements.find(r => r.replace.includes(needle) || r.find.includes(needle));
     add(match);
   }

   // Limit payload
   return candidates.slice(0, 15);
 }

 async function runRepairPass(args: {
   templateText: string;
   clientData: ClientData;
   candidates: Replacement[];
   issues: QualityIssue[];
 }): Promise<{ updates: Array<{ id?: string; find: string; replace: string }>; warnings: string[] }> {
   const warnings: string[] = [];
   const { templateText, clientData, candidates, issues } = args;
   if (!candidates.length || !issues.length) return { updates: [], warnings };

   try {
     const prompt = PROMPTS.repairReplacements(templateText, clientData, candidates, issues);
     const responseText = await callClaude(prompt);
     const parsed = extractJsonFromResponse(responseText);

     const list = (parsed as any)?.replacements;
     if (!Array.isArray(list)) {
       warnings.push('Failed to parse repair pass response');
       return { updates: [], warnings };
     }

     const updates = list
       .filter((r: any) => r && typeof r.find === 'string' && r.replace !== undefined)
       .map((r: any) => ({
         id: typeof r.id === 'string' ? r.id : undefined,
         find: String(r.find),
         replace: String(r.replace ?? ''),
       }));

     return { updates, warnings };
   } catch (error) {
     const msg = error instanceof Error ? error.message : 'Unknown error';
     warnings.push(`Repair pass failed: ${msg}`);
     return { updates: [], warnings };
   }
 }

/**
 * Step 3.1: Remove remaining template artifacts from replacements
 */
export function removeTemplateArtifacts(replacements: Replacement[]): CleanupResult {
  const warnings: string[] = [];
  let removedCount = 0;
  
  const cleaned = replacements.map(rep => {
    let text = rep.replace;
    const originalText = text;
    
    // Remove "EXAMPLE:" blocks and everything after
    const exampleIdx = text.search(/\bEXAMPLE\s*:/i);
    if (exampleIdx >= 0) {
      text = text.slice(0, exampleIdx).trim();
      removedCount++;
    }
    
    // Remove lines that are entirely example blocks
    text = text.replace(/^\s*EXAMPLE\s*:\s*.*$/gim, '');
    
    // Remove instruction text in angle brackets
    text = text.replace(/<[^>]*(?:add|insert|copy|paste|adjust|include|update|fill|enter)[^>]*>/gi, '');
    
    // Remove empty angle bracket placeholders
    text = text.replace(/<[^>]{1,50}>/g, (match) => {
      // Keep legitimate XML-like tags
      if (/^<\/?[a-z]+>$/i.test(match)) return match;
      removedCount++;
      return '';
    });
    
    // Remove instruction lines (common patterns)
    text = text.replace(/^\s*(?:please\s+)?(?:add|insert|copy|paste|include|update)\s+.*$/gim, '');
    
    // Clean up multiple newlines
    text = text.replace(/\n{3,}/g, '\n\n').trim();
    
    if (text !== originalText) {
      warnings.push(`Cleaned artifacts from replacement for "${rep.find.slice(0, 30)}..."`);
    }
    
    return { ...rep, replace: text, source: text !== originalText ? 'cleanup' as const : rep.source };
  });
  
  // Remove empty replacements
  const nonEmpty = cleaned.filter(rep => rep.replace.trim().length > 0);
  removedCount += cleaned.length - nonEmpty.length;
  
  console.log(`[cleanup] Removed ${removedCount} artifacts, ${nonEmpty.length} replacements remain`);
  
  return {
    replacements: nonEmpty,
    removedCount,
    warnings,
  };
}

/**
 * Step 3.2: Validate and fix pricing data
 */
export function validatePricingData(
  replacements: Replacement[],
  clientData: ClientData
): {
  replacements: Replacement[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const hasPricing = clientData.pricing && clientData.pricing.totalMonthlyCost > 0;
  
  const validated = replacements.map(rep => {
    let text = rep.replace;
    
    if (!hasPricing) {
      // Remove any invented prices
      const pricePatterns = [
        /\$\s*\d[\d,\.]*(?:\s*(?:USD|SAR|per\s+month|\/month|monthly))?/gi,
        /SAR\s*\d[\d,\.]*(?:\s*(?:per\s+month|\/month|monthly))?/gi,
        /\d[\d,\.]*\s*(?:USD|SAR)(?:\s*(?:per\s+month|\/month|monthly))?/gi,
      ];
      
      for (const pattern of pricePatterns) {
        if (pattern.test(text)) {
          text = text.replace(pattern, 'TBD');
          warnings.push(`Removed invented pricing from "${rep.find.slice(0, 30)}..."`);
        }
      }
    }
    
    return { ...rep, replace: text };
  });
  
  return { replacements: validated, warnings };
}

/**
 * Step 3.3: Format validation - ensure replacements are reasonable
 */
export function validateFormat(replacements: Replacement[]): {
  replacements: Replacement[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const maxLength = 2000;
  
  const validated = replacements.map(rep => {
    let text = rep.replace;
    
    // Truncate overly long replacements
    if (text.length > maxLength) {
      text = text.slice(0, maxLength) + '...';
      warnings.push(`Truncated overly long replacement for "${rep.find.slice(0, 30)}..."`);
    }
    
    // Ensure no null/undefined text
    if (!text || text === 'null' || text === 'undefined') {
      text = 'To be determined';
      warnings.push(`Fixed null/undefined replacement for "${rep.find.slice(0, 30)}..."`);
    }
    
    return { ...rep, replace: text };
  });
  
  return { replacements: validated, warnings };
}

/**
 * Step 3.4: Final quality check using Gemini
 */
export async function runQualityCheck(
  templateText: string,
  generatedContent: string,
  clientData: ClientData
): Promise<{
  result: QualityCheckResult;
  warnings: string[];
}> {
  const warnings: string[] = [];
  
  try {
    const prompt = PROMPTS.qualityCheck(templateText, generatedContent, clientData);
    const responseText = await callClaude(prompt);
    const parsed = extractJsonFromResponse(responseText);
    
    if (!parsed) {
      warnings.push('Failed to parse quality check response');
      return {
        result: { issues: [], score: 60, pass: false },
        warnings,
      };
    }
    
    const scoreValue = typeof parsed.score === 'number' ? parsed.score : 70;
    const result: QualityCheckResult = {
      issues: Array.isArray(parsed.issues) ? parsed.issues : [],
      score: scoreValue,
      pass: parsed.pass !== false && scoreValue >= 70,
    };
    
    if (!result.pass) {
      warnings.push(`Quality check failed with score ${result.score}`);
      for (const issue of result.issues.slice(0, 3)) {
        warnings.push(`Issue: ${issue.type} - ${issue.text?.slice(0, 50)}...`);
      }
    }
    
    console.log(`[cleanup] Quality check: score=${result.score}, pass=${result.pass}, issues=${result.issues.length}`);
    
    return { result, warnings };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    warnings.push(`Quality check failed: ${msg}`);
    return {
      result: { issues: [], score: 60, pass: false },
      warnings,
    };
  }
}

/**
 * Run the complete cleanup phase
 */
export async function runCleanupPhase(
  replacements: Replacement[],
  clientData: ClientData,
  templateText: string
): Promise<{
  replacements: Replacement[];
  qualityScore: number;
  warnings: string[];
}> {
  const warnings: string[] = [];
  
  // Step 3.1: Remove template artifacts
  const artifactResult = removeTemplateArtifacts(replacements);
  warnings.push(...artifactResult.warnings);
  let cleaned = artifactResult.replacements;
  
  // Step 3.2: Validate pricing
  const pricingResult = validatePricingData(cleaned, clientData);
  warnings.push(...pricingResult.warnings);
  cleaned = pricingResult.replacements;
  
  // Step 3.3: Format validation
  const formatResult = validateFormat(cleaned);
  warnings.push(...formatResult.warnings);
  cleaned = formatResult.replacements;

  // Step 3.4: Quality check (representative sample)
  const sample1 = buildQualitySample(cleaned);
  const qualityResult1 = await runQualityCheck(templateText, sample1.sample, clientData);
  warnings.push(...qualityResult1.warnings);

  // Strict mode (Option 1): if quality is below 70, do one repair pass then re-check.
  let finalQuality = qualityResult1;
  if (finalQuality.result.score < 70 && finalQuality.result.issues.length > 0) {
    const candidates = selectRepairCandidates(cleaned, finalQuality.result.issues, sample1.sampledFinds);
    const repair = await runRepairPass({
      templateText,
      clientData,
      candidates,
      issues: finalQuality.result.issues,
    });
    warnings.push(...repair.warnings);

    if (repair.updates.length > 0) {
      cleaned = cleaned.map(r => {
        const update = repair.updates.find(u => (u.id && u.id === r.id) || u.find === r.find);
        if (!update) return r;
        return {
          ...r,
          replace: update.replace,
          source: 'cleanup',
          validated: false,
        };
      });

      // Re-run local cleanup guards after repair
      const artifactResult2 = removeTemplateArtifacts(cleaned);
      warnings.push(...artifactResult2.warnings);
      cleaned = artifactResult2.replacements;

      const pricingResult2 = validatePricingData(cleaned, clientData);
      warnings.push(...pricingResult2.warnings);
      cleaned = pricingResult2.replacements;

      const formatResult2 = validateFormat(cleaned);
      warnings.push(...formatResult2.warnings);
      cleaned = formatResult2.replacements;

      const sample2 = buildQualitySample(cleaned);
      const qualityResult2 = await runQualityCheck(templateText, sample2.sample, clientData);
      warnings.push(...qualityResult2.warnings);
      finalQuality = qualityResult2;

      if (qualityResult2.result.score > qualityResult1.result.score) {
        warnings.push(`Quality improved after repair pass: ${qualityResult1.result.score} → ${qualityResult2.result.score}`);
      }
    }
  }

  return {
    replacements: cleaned,
    qualityScore: finalQuality.result.score,
    warnings,
  };
}
