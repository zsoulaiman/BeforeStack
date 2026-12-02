/**
 * Claude API client for Proposal Generation
 * Uses Claude Opus 4 with extended thinking for high-quality proposal content
 */

import { modelFrontier } from '@/lib/ai/models';

export interface ClaudeResponse {
  content: string;
  thinking?: string;
  usage?: {
    input_tokens: number;
    output_tokens: number;
  };
}

/**
 * Call Claude API with extended thinking enabled
 */
export async function callClaude(
  prompt: string,
  options: {
    maxTokens?: number;
    temperature?: number;
    systemPrompt?: string;
  } = {}
): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not configured');
  }

  const model = modelFrontier();
  const maxTokens = options.maxTokens || 16000;
  const budgetTokens = Math.min(10000, Math.floor(maxTokens * 0.5));

  console.log(`[claude] Calling ${model} with ${prompt.length} chars prompt`);

  const messages: Array<{ role: string; content: string }> = [
    { role: 'user', content: prompt }
  ];

  const requestBody: Record<string, unknown> = {
    model,
    max_tokens: maxTokens,
    temperature: options.temperature ?? 1, // Required for extended thinking
    messages,
  };

  // Add system prompt if provided
  if (options.systemPrompt) {
    requestBody.system = options.systemPrompt;
  }

  // Enable extended thinking for Claude Opus/Sonnet 4
  if (model.includes('claude-sonnet-4') || model.includes('claude-opus')) {
    requestBody.thinking = {
      type: 'enabled',
      budget_tokens: budgetTokens,
    };
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[claude] API error: ${response.status} - ${errorText}`);
      throw new Error(`Claude API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    
    // Extract text content from response
    let textContent = '';
    let thinkingContent = '';
    
    if (Array.isArray(data.content)) {
      for (const block of data.content) {
        if (block.type === 'thinking') {
          thinkingContent = block.thinking || '';
        } else if (block.type === 'text') {
          textContent = block.text || '';
        }
      }
    }

    if (thinkingContent) {
      console.log(`[claude] Extended thinking used: ${thinkingContent.length} chars`);
    }

    console.log(`[claude] Response: ${textContent.length} chars`);
    
    return textContent;
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[claude] Error: ${msg}`);
    throw error;
  }
}

/**
 * Extract JSON from Claude response
 * Claude is generally better at following JSON format instructions
 */
export function extractJsonFromResponse(response: string): Record<string, unknown> | null {
  if (!response || typeof response !== 'string') {
    return null;
  }

  // Try direct parse first
  try {
    return JSON.parse(response.trim());
  } catch {
    // Continue to extraction methods
  }

  // Remove markdown code fences
  let cleaned = response.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

  try {
    return JSON.parse(cleaned);
  } catch {
    // Continue
  }

  // Find JSON object in response
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch {
      // Try to repair common issues
      const repaired = jsonMatch[0]
        .replace(/,\s*}/g, '}')
        .replace(/,\s*]/g, ']')
        .replace(/(['"])?([a-zA-Z_][a-zA-Z0-9_]*)\1\s*:/g, '"$2":')
        .replace(/:\s*'([^']*)'/g, ':"$1"');
      
      try {
        return JSON.parse(repaired);
      } catch {
        // Give up
      }
    }
  }

  console.warn('[claude] Failed to extract JSON from response');
  return null;
}
