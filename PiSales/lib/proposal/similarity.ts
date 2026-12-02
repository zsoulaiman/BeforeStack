/**
 * Proposal Generation Pipeline - Anti-Copying Detection
 * 
 * Detects when generated content is too similar to reference documents.
 * Uses n-gram similarity and exact phrase matching.
 */

import type { Replacement } from './types';

/**
 * Generate n-grams from text
 */
function generateNgrams(text: string, n: number): Set<string> {
  const words = text.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2);
  
  const ngrams = new Set<string>();
  for (let i = 0; i <= words.length - n; i++) {
    ngrams.add(words.slice(i, i + n).join(' '));
  }
  return ngrams;
}

/**
 * Calculate Jaccard similarity between two sets
 */
function jaccardSimilarity(set1: Set<string>, set2: Set<string>): number {
  if (set1.size === 0 || set2.size === 0) return 0;
  
  let intersection = 0;
  for (const item of set1) {
    if (set2.has(item)) intersection++;
  }
  
  const union = set1.size + set2.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Find exact phrase matches (sequences of 5+ words)
 */
function findExactPhrases(generated: string, reference: string, minWords: number = 5): string[] {
  const genWords = generated.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 0);
  
  const refLower = reference.toLowerCase();
  const matches: string[] = [];
  
  // Check sequences of minWords to 15 words
  for (let len = minWords; len <= Math.min(15, genWords.length); len++) {
    for (let i = 0; i <= genWords.length - len; i++) {
      const phrase = genWords.slice(i, i + len).join(' ');
      if (refLower.includes(phrase)) {
        // Check if this is a significant phrase (not just common words)
        const commonPhrases = [
          'the client', 'this proposal', 'we will', 'our team',
          'the project', 'in order to', 'as part of', 'based on',
        ];
        const isCommon = commonPhrases.some(cp => phrase.includes(cp));
        if (!isCommon && phrase.length > 20) {
          matches.push(phrase);
        }
      }
    }
  }
  
  return matches;
}

/**
 * Check if a replacement contains copied content from references
 */
export function checkForCopying(
  replacement: Replacement,
  ref1Text: string,
  ref2Text: string,
  threshold: number = 0.3
): {
  isCopied: boolean;
  similarity: number;
  copiedPhrases: string[];
  source: 'ref1' | 'ref2' | null;
} {
  const replaceText = replacement.replace;
  
  // Skip very short replacements
  if (replaceText.length < 50) {
    return { isCopied: false, similarity: 0, copiedPhrases: [], source: null };
  }
  
  // Generate 3-grams for similarity comparison
  const replaceNgrams = generateNgrams(replaceText, 3);
  const ref1Ngrams = generateNgrams(ref1Text, 3);
  const ref2Ngrams = generateNgrams(ref2Text, 3);
  
  const sim1 = jaccardSimilarity(replaceNgrams, ref1Ngrams);
  const sim2 = jaccardSimilarity(replaceNgrams, ref2Ngrams);
  
  // Find exact copied phrases
  const phrases1 = findExactPhrases(replaceText, ref1Text);
  const phrases2 = findExactPhrases(replaceText, ref2Text);
  
  const maxSimilarity = Math.max(sim1, sim2);
  const allPhrases = [...phrases1, ...phrases2];
  const source = sim1 > sim2 ? 'ref1' : (sim2 > sim1 ? 'ref2' : null);
  
  // Content is considered copied if:
  // 1. Similarity exceeds threshold, OR
  // 2. Contains exact phrases of 6+ words from references
  const isCopied = maxSimilarity > threshold || allPhrases.some(p => p.split(' ').length >= 6);
  
  return {
    isCopied,
    similarity: maxSimilarity,
    copiedPhrases: allPhrases,
    source: isCopied ? source : null,
  };
}

/**
 * Validate all replacements for copying
 */
export function validateNoCopying(
  replacements: Replacement[],
  ref1Text: string,
  ref2Text: string
): {
  valid: Replacement[];
  flagged: Array<{ replacement: Replacement; reason: string; similarity: number }>;
  warnings: string[];
} {
  const valid: Replacement[] = [];
  const flagged: Array<{ replacement: Replacement; reason: string; similarity: number }> = [];
  const warnings: string[] = [];
  
  for (const replacement of replacements) {
    const check = checkForCopying(replacement, ref1Text, ref2Text);
    
    if (check.isCopied) {
      const firstCopied = check.copiedPhrases.length > 0 ? check.copiedPhrases[0] : undefined;
      flagged.push({
        replacement,
        reason: firstCopied
          ? `Contains copied phrases: "${firstCopied.slice(0, 50)}..."`
          : `High similarity (${(check.similarity * 100).toFixed(1)}%) to reference ${check.source}`,
        similarity: check.similarity,
      });
      
      warnings.push(
        `Replacement for "${replacement.find.slice(0, 30)}..." flagged for potential copying`
      );
    } else {
      valid.push(replacement);
    }
  }
  
  console.log(`[similarity] ${valid.length} valid, ${flagged.length} flagged for copying`);
  
  return { valid, flagged, warnings };
}

/**
 * Simple hash for quick duplicate detection
 */
export function textHash(text: string): string {
  const normalized = (text || '').toLowerCase().replace(/\s+/g, ' ').trim();
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return hash.toString(16);
}
