/**
 * Proposal Generation Pipeline - Main Orchestrator
 * 
 * Coordinates the 4-phase proposal generation process:
 * - Phase 1: Extraction (template structure + reference patterns)
 * - Phase 2: Generation (content for each item)
 * - Phase 3: Cleanup & Safety (artifact removal, validation)
 * - Phase 4: Document Generation (apply to DOCX)
 */

import { runExtractionPhase } from './extraction';
import { runGenerationPhase } from './generation';
import { runCleanupPhase } from './cleanup';
import { generateFinalDocx } from './document';
import { validateReplacementsAgainstTemplate, generateValidationReport } from './validation';
import type { 
  ClientData, 
  GenerationResult 
} from './types';

export type { 
  ClientData, 
  GenerationResult, 
  Replacement,
  ExtractedItem,
  ExtractedPatterns,
  QualityCheckResult,
  ValidationResult,
} from './types';

/**
 * Main pipeline orchestrator
 */
export async function generateProposal(
  templateBuffer: Buffer,
  templateText: string,
  ref1Text: string,
  ref2Text: string,
  clientData: ClientData,
  clientLogo?: { buffer: Buffer; filename: string }
): Promise<GenerationResult> {
  const warnings: string[] = [];
  const errors: string[] = [];
  
  console.log('[pipeline] Starting proposal generation');
  console.log(`[pipeline] Client: ${clientData.clientName}`);
  console.log(`[pipeline] Template length: ${templateText.length} chars`);
  console.log(`[pipeline] Ref1 length: ${ref1Text.length} chars`);
  console.log(`[pipeline] Ref2 length: ${ref2Text.length} chars`);
  
  try {
    // ========================================
    // PHASE 1: EXTRACTION
    // ========================================
    console.log('[pipeline] Phase 1: Extraction');
    
    const extractionResult = await runExtractionPhase(templateText, ref1Text, ref2Text);
    warnings.push(...extractionResult.warnings);
    
    if (extractionResult.items.length === 0) {
      errors.push('No items extracted from template');
      return { success: false, replacements: [], warnings, errors };
    }
    
    console.log(`[pipeline] Extracted ${extractionResult.items.length} items`);
    
    // ========================================
    // PHASE 2: GENERATION
    // ========================================
    console.log('[pipeline] Phase 2: Generation');
    
    const generationResult = await runGenerationPhase(
      extractionResult.items,
      extractionResult.patterns,
      clientData,
      ref1Text,
      ref2Text
    );
    warnings.push(...generationResult.warnings);
    
    if (generationResult.replacements.length === 0) {
      errors.push('No replacements generated');
      return { success: false, replacements: [], warnings, errors };
    }
    
    console.log(`[pipeline] Generated ${generationResult.replacements.length} replacements`);
    
    // ========================================
    // PHASE 3: CLEANUP & SAFETY
    // ========================================
    console.log('[pipeline] Phase 3: Cleanup & Safety');
    
    const cleanupResult = await runCleanupPhase(
      generationResult.replacements,
      clientData,
      templateText
    );
    warnings.push(...cleanupResult.warnings);
    
    // Validate replacements against template
    const templateValidation = validateReplacementsAgainstTemplate(
      cleanupResult.replacements,
      templateText
    );
    warnings.push(...templateValidation.warnings);
    
    // Use only valid replacements
    const finalReplacements = templateValidation.valid;
    
    console.log(`[pipeline] ${finalReplacements.length} valid replacements after cleanup`);
    
    // ========================================
    // PHASE 4: DOCUMENT GENERATION
    // ========================================
    console.log('[pipeline] Phase 4: Document Generation');
    
    const documentResult = generateFinalDocx(
      templateBuffer,
      finalReplacements,
      clientData,
      clientLogo
    );
    warnings.push(...documentResult.warnings);
    
    // Generate final validation report
    const validationReport = generateValidationReport(
      finalReplacements,
      templateText,
      clientData
    );
    
    console.log(`[pipeline] Complete. Quality score: ${cleanupResult.qualityScore}, Validation score: ${validationReport.score}`);
    
    return {
      success: true,
      buffer: documentResult.buffer,
      replacements: finalReplacements,
      warnings,
      errors,
      qualityScore: cleanupResult.qualityScore,
    };
    
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    errors.push(`Pipeline failed: ${msg}`);
    console.error('[pipeline] Error:', msg);
    return { success: false, replacements: [], warnings, errors };
  }
}

/**
 * Quick validation without full generation
 * Useful for checking if inputs are valid before running full pipeline
 */
export async function validateInputs(
  templateText: string,
  ref1Text: string,
  ref2Text: string,
  clientData: ClientData
): Promise<{
  valid: boolean;
  issues: string[];
}> {
  const issues: string[] = [];
  
  // Check template
  if (!templateText || templateText.length < 100) {
    issues.push('Template text is too short or empty');
  }
  
  // Check references
  if (!ref1Text || ref1Text.length < 100) {
    issues.push('Reference 1 text is too short or empty');
  }
  if (!ref2Text || ref2Text.length < 100) {
    issues.push('Reference 2 text is too short or empty');
  }
  
  // Check client data
  if (!clientData.clientName || clientData.clientName === 'Not specified') {
    issues.push('Client name is required');
  }
  
  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Re-export individual phase functions for custom pipelines
 */
export { runExtractionPhase } from './extraction';
export { runGenerationPhase } from './generation';
export { runCleanupPhase } from './cleanup';
export { generateFinalDocx } from './document';
export { validateReplacementsAgainstTemplate, generateValidationReport } from './validation';
export { validateNoCopying, checkForCopying } from './similarity';
