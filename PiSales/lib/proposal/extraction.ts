/**
 * Proposal Generation Pipeline - Phase 1: Extraction
 * 
 * Step 1.1: Extract template structure (Gemini)
 * Step 1.2: Extract reference patterns (Gemini)
 * Step 1.3: Validate & merge extractions (Code)
 */

import { callClaude, extractJsonFromResponse } from './claude';
import { PROMPTS } from './prompts';
import type { ExtractedItem, ExtractedPatterns, ExtractionResult } from './types';

/**
 * Step 1.1: Extract template structure using Gemini
 */
export async function extractTemplateStructure(templateText: string): Promise<{
  items: ExtractedItem[];
  warnings: string[];
}> {
  const warnings: string[] = [];
  
  try {
    const prompt = PROMPTS.extractTemplate(templateText);
    const responseText = await callClaude(prompt);
    const parsed = extractJsonFromResponse(responseText);
    
    if (!parsed || !Array.isArray(parsed.items)) {
      warnings.push('Failed to parse template extraction response');
      return { items: [], warnings };
    }
    
    // Validate and normalize items
    const items: ExtractedItem[] = parsed.items
      .filter((item: any) => {
        if (!item.text || typeof item.text !== 'string') return false;
        if (!item.type) return false;
        if (item.confidence !== undefined && item.confidence < 0.3) return false;
        return true;
      })
      .map((item: any, index: number) => ({
        id: item.id || `item_${index + 1}`,
        text: String(item.text),
        type: validateItemType(item.type),
        context: String(item.context || 'unknown'),
        location: validateLocation(item.location),
        confidence: typeof item.confidence === 'number' ? item.confidence : 0.5,
      }));
    
    console.log(`[extraction] Extracted ${items.length} items from template`);
    
    return { items, warnings };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    warnings.push(`Template extraction failed: ${msg}`);
    return { items: [], warnings };
  }
}

/**
 * Step 1.2: Extract patterns from reference documents
 */
export async function extractReferencePatterns(
  ref1Text: string,
  ref2Text: string,
  templateText: string
): Promise<{
  patterns: ExtractedPatterns | null;
  warnings: string[];
}> {
  const warnings: string[] = [];
  
  try {
    const prompt = PROMPTS.extractReferencePatterns(ref1Text, ref2Text, templateText);
    const responseText = await callClaude(prompt);
    const parsed = extractJsonFromResponse(responseText);
    
    if (!parsed || !parsed.patterns) {
      warnings.push('Failed to parse reference patterns response');
      return { patterns: null, warnings };
    }
    
    const parsedPatterns = parsed.patterns as Record<string, unknown>;
    const patterns: ExtractedPatterns = {
      patterns: {
        tone: validateTone(String(parsedPatterns.tone || '')),
        detail_level: validateDetailLevel(String(parsedPatterns.detail_level || '')),
        paragraph_style: validateParagraphStyle(String(parsedPatterns.paragraph_style || '')),
        uses_bullets: Boolean(parsedPatterns.uses_bullets),
        typical_section_length: String(parsedPatterns.typical_section_length || '1 paragraph'),
      },
      section_examples: Array.isArray(parsed.section_examples) 
        ? parsed.section_examples.map((ex: any) => ({
            section_name: String(ex.section_name || ''),
            template_had: String(ex.template_had || ''),
            example_had: String(ex.example_had || ''),
            content_type: String(ex.content_type || ''),
          }))
        : [],
      placeholder_mappings: Array.isArray(parsed.placeholder_mappings)
        ? parsed.placeholder_mappings.map((pm: any) => ({
            template_text: String(pm.template_text || ''),
            becomes: String(pm.becomes || ''),
            pattern: String(pm.pattern || 'direct replacement'),
          }))
        : [],
    };
    
    console.log(`[extraction] Extracted patterns: tone=${patterns.patterns.tone}, ${patterns.placeholder_mappings.length} mappings`);
    
    return { patterns, warnings };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    warnings.push(`Pattern extraction failed: ${msg}`);
    return { patterns: null, warnings };
  }
}

/**
 * Step 1.3: Validate & merge extractions
 */
export async function runExtractionPhase(
  templateText: string,
  ref1Text: string,
  ref2Text: string
): Promise<ExtractionResult> {
  const warnings: string[] = [];
  
  // Run both extractions in parallel
  const [templateResult, patternResult] = await Promise.all([
    extractTemplateStructure(templateText),
    extractReferencePatterns(ref1Text, ref2Text, templateText),
  ]);
  
  warnings.push(...templateResult.warnings);
  warnings.push(...patternResult.warnings);
  
  let items = templateResult.items;
  
  // Enhance items using pattern mappings
  if (patternResult.patterns?.placeholder_mappings) {
    for (const mapping of patternResult.patterns.placeholder_mappings) {
      // Check if this mapping identifies a placeholder not already found
      const exists = items.some(item => 
        item.text.toLowerCase().includes(mapping.template_text.toLowerCase())
      );
      
      if (!exists && mapping.template_text.length > 2) {
        // Check if the template actually contains this text
        if (templateText.includes(mapping.template_text)) {
          items.push({
            id: `pattern_${items.length + 1}`,
            text: mapping.template_text,
            type: 'placeholder',
            context: 'from pattern matching',
            location: 'unknown',
            confidence: 0.7,
          });
        }
      }
    }
  }
  
  // Deduplicate items by text
  const seen = new Set<string>();
  items = items.filter(item => {
    const key = item.text.toLowerCase().trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  
  // Sort by confidence (highest first)
  items.sort((a, b) => b.confidence - a.confidence);
  
  console.log(`[extraction] Final: ${items.length} unique items to fill`);
  
  return {
    items,
    patterns: patternResult.patterns,
    warnings,
  };
}

// Validation helpers
function validateItemType(type: string): ExtractedItem['type'] {
  const valid = ['placeholder', 'instruction', 'empty_section', 'example_block', 'generic_text'];
  return valid.includes(type) ? type as ExtractedItem['type'] : 'placeholder';
}

function validateLocation(location: string): ExtractedItem['location'] {
  const valid = ['cover', 'body', 'pricing', 'scope', 'appendix', 'unknown'];
  return valid.includes(location) ? location as ExtractedItem['location'] : 'unknown';
}

function validateTone(tone: string): 'formal' | 'semi-formal' | 'technical' {
  const valid = ['formal', 'semi-formal', 'technical'];
  return valid.includes(tone) ? tone as any : 'formal';
}

function validateDetailLevel(level: string): 'high' | 'medium' | 'low' {
  const valid = ['high', 'medium', 'low'];
  return valid.includes(level) ? level as any : 'medium';
}

function validateParagraphStyle(style: string): 'short' | 'medium' | 'long' {
  const valid = ['short', 'medium', 'long'];
  return valid.includes(style) ? style as any : 'medium';
}
