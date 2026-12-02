/**
 * Proposal Generation Pipeline - Phase 2: Generation
 * 
 * Step 2.1: Generate content for each item (Gemini)
 * Step 2.2: Validate no copying from references (Code)
 * Step 2.3: Fill missing with web search (Gemini) - optional
 */

import { callClaude, extractJsonFromResponse } from './claude';
import { PROMPTS } from './prompts';
import { validateNoCopying } from './similarity';
import type { 
  ExtractedItem, 
  ExtractedPatterns, 
  ClientData, 
  Replacement,
  ContentGenerationResult 
} from './types';

/**
 * Step 2.1: Generate content for extracted items
 */
export async function generateContentForItems(
  items: ExtractedItem[],
  patterns: ExtractedPatterns | null,
  clientData: ClientData,
  ref1Text: string,
  ref2Text: string
): Promise<{
  replacements: Replacement[];
  warnings: string[];
}> {
  const warnings: string[] = [];
  
  if (items.length === 0) {
    warnings.push('No items to generate content for');
    return { replacements: [], warnings };
  }
  
  try {
    // If too many items, batch them
    const batchSize = 30;
    const allReplacements: Replacement[] = [];
    
    for (let i = 0; i < items.length; i += batchSize) {
      const batch = items.slice(i, i + batchSize);
      const prompt = PROMPTS.generateContent(
        batch,
        patterns,
        clientData,
        ref1Text,
        ref2Text
      );
      
      const responseText = await callClaude(prompt);
      const parsed = extractJsonFromResponse(responseText);
      
      if (!parsed || !Array.isArray(parsed.replacements)) {
        warnings.push(`Failed to parse generation response for batch ${Math.floor(i / batchSize) + 1}`);
        continue;
      }
      
      // Process replacements
      for (const rep of parsed.replacements) {
        if (!rep.find || rep.replace === undefined) continue;
        
        // Verify the find text matches an item
        const matchingItem = batch.find(item => 
          item.text === rep.find || 
          item.id === rep.id
        );
        
        if (!matchingItem && !items.some(item => item.text === rep.find)) {
          warnings.push(`Generated replacement for unknown text: "${String(rep.find).slice(0, 30)}..."`);
        }
        
        allReplacements.push({
          id: rep.id || `gen_${allReplacements.length + 1}`,
          find: String(rep.find),
          replace: String(rep.replace || ''),
          type: rep.type || 'generated',
          confidence: typeof rep.confidence === 'number' ? rep.confidence : 0.8,
          validated: false,
          source: 'gemini',
        });
      }
    }
    
    console.log(`[generation] Generated ${allReplacements.length} replacements`);
    
    return { replacements: allReplacements, warnings };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    warnings.push(`Content generation failed: ${msg}`);
    return { replacements: [], warnings };
  }
}

/**
 * Step 2.2: Validate no copying from references
 */
export function validateReplacements(
  replacements: Replacement[],
  ref1Text: string,
  ref2Text: string
): {
  validReplacements: Replacement[];
  warnings: string[];
} {
  const { valid, flagged, warnings } = validateNoCopying(replacements, ref1Text, ref2Text);
  
  // Mark valid replacements as validated
  const validReplacements = valid.map(r => ({ ...r, validated: true }));
  
  // For flagged replacements, we can either:
  // 1. Reject them entirely
  // 2. Try to regenerate them
  // 3. Mark them for manual review
  // 
  // For now, we'll reject high-similarity ones and keep borderline ones with a warning
  for (const { replacement, similarity } of flagged) {
    if (similarity < 0.5) {
      // Borderline - include but mark as not validated
      validReplacements.push({ ...replacement, validated: false });
    } else {
      // Too similar - create a fallback replacement
      validReplacements.push({
        ...replacement,
        replace: 'To be determined upon project scoping',
        validated: true,
        source: 'fallback',
      });
      warnings.push(`Replacement for "${replacement.find.slice(0, 30)}..." was too similar to references, using fallback`);
    }
  }
  
  return { validReplacements, warnings };
}

/**
 * Step 2.3: Fill missing information with web search (optional)
 * Note: This requires a web search API integration
 */
export async function fillMissingWithWebSearch(
  clientData: ClientData,
  missingFields: string[]
): Promise<{
  enrichedData: ClientData;
  warnings: string[];
}> {
  const warnings: string[] = [];
  
  // Web search integration would go here
  // For now, just return the original data with a warning
  if (missingFields.length > 0) {
    warnings.push(`Missing fields not filled (no web search configured): ${missingFields.join(', ')}`);
  }
  
  return { enrichedData: clientData, warnings };
}

/**
 * Run the complete generation phase
 */
export async function runGenerationPhase(
  items: ExtractedItem[],
  patterns: ExtractedPatterns | null,
  clientData: ClientData,
  ref1Text: string,
  ref2Text: string
): Promise<ContentGenerationResult> {
  const warnings: string[] = [];
  
  // Step 2.1: Generate content
  const genResult = await generateContentForItems(items, patterns, clientData, ref1Text, ref2Text);
  warnings.push(...genResult.warnings);
  
  // Step 2.2: Validate no copying
  const valResult = validateReplacements(genResult.replacements, ref1Text, ref2Text);
  warnings.push(...valResult.warnings);
  
  // Step 2.3: Fill missing (optional - would need web search API)
  const missingFields: string[] = [];
  if (!clientData.clientAddress) missingFields.push('client address');
  
  if (missingFields.length > 0) {
    const fillResult = await fillMissingWithWebSearch(clientData, missingFields);
    warnings.push(...fillResult.warnings);
  }
  
  return {
    replacements: valResult.validReplacements,
    warnings,
  };
}
