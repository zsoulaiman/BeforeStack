/**
 * AI Q&A Extraction API
 * POST /api/ai/extract-qa - Extract Q&A pairs from uploaded documents
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import { modelFast } from '@/lib/ai/models';

// Helper to get user from request
function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

interface ExtractedQA {
  question: string;
  answer: string;
  category?: string;
  confidence: number;
}

// POST - Extract Q&A from document content
export async function POST(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { 
      tenant_id, 
      content, 
      document_id,
      auto_save = false,
      document_type = 'general' 
    } = body;

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!content) {
      return NextResponse.json({ error: 'content is required' }, { status: 400 });
    }

    // Check for API key
    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json({ 
        error: 'AI API key not configured. Please set ANTHROPIC_API_KEY.' 
      }, { status: 500 });
    }

    const client = await platformPool.connect();
    
    try {
      // Get user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const userId = userResult.rows[0].id;

      // Extract Q&A pairs using Claude
      const extractedPairs = await extractWithClaude(content, document_type);

      // Auto-save to knowledge bank if requested
      let savedCount = 0;
      if (auto_save && extractedPairs.length > 0) {
        for (const qa of extractedPairs) {
          if (qa.confidence >= 0.7) {
            await client.query(
              `INSERT INTO knowledge_bank 
               (tenant_id, question, answer, category, source_document_id, confidence_score, created_by, approved)
               VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)
               ON CONFLICT DO NOTHING`,
              [tenant_id, qa.question, qa.answer, qa.category, document_id, qa.confidence, userId]
            );
            savedCount++;
          }
        }
      }

      return NextResponse.json({
        extracted_pairs: extractedPairs,
        total_extracted: extractedPairs.length,
        saved_count: savedCount,
        document_id,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error extracting Q&A:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Extract Q&A using Claude
async function extractWithClaude(content: string, documentType: string): Promise<ExtractedQA[]> {
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: modelFast(),
        max_tokens: 4000,
        messages: [
          {
            role: 'user',
            content: `You are an expert at extracting question-answer pairs from documents for RFP knowledge bases.

Extract clear, reusable Q&A pairs from this ${documentType} document.
Focus on technical capabilities, company info, processes, compliance, and pricing.

For each Q&A pair, provide: question, answer, category, confidence (0-1).

Return ONLY a JSON array, no other text:
[{"question": "...", "answer": "...", "category": "...", "confidence": 0.9}]

Content:
${content.substring(0, 15000)}`
          }
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`Claude API error: ${response.status}`);
    }

    const data = await response.json();
    const responseContent = data.content[0]?.text;

    if (responseContent) {
      // Extract JSON from response
      const jsonMatch = responseContent.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    }

    return [];
  } catch (error) {
    console.error('Claude extraction error:', error);
    return [];
  }
}
