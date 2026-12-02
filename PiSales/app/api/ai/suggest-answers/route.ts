/**
 * AI Answer Suggestion API
 * POST /api/ai/suggest-answers - Get AI-powered answer suggestions for a question
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import { getAuthFromRequest } from '@/lib/auth/middleware';
import { modelFast } from '@/lib/ai/models';

interface AnswerSuggestion {
  knowledge_bank_id: number;
  question: string;
  answer: string;
  category: string | null;
  confidence_score: number;
  similarity_score: number;
  source: 'knowledge_bank' | 'ai_generated';
  tags: string[];
}

// POST - Get answer suggestions
export async function POST(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { tenant_id, question, limit = 5, include_ai = true } = body;

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!auth.tenantId || auth.tenantId !== tenant_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!question) {
      return NextResponse.json({ error: 'question is required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      const suggestions: AnswerSuggestion[] = [];

      // Method 1: Text similarity search using trigram matching
      const trigramResult = await client.query(
        `SELECT kb.id as knowledge_bank_id, kb.question, kb.answer, kb.category, 
                kb.confidence_score, kb.tags,
                similarity(kb.question, $2) as similarity_score
         FROM knowledge_bank kb
         WHERE kb.tenant_id = $1 
         AND kb.approved = TRUE
         AND similarity(kb.question, $2) > 0.1
         ORDER BY similarity(kb.question, $2) DESC
         LIMIT $3`,
        [tenant_id, question, limit]
      );

      for (const row of trigramResult.rows) {
        suggestions.push({
          knowledge_bank_id: row.knowledge_bank_id,
          question: row.question,
          answer: row.answer,
          category: row.category,
          confidence_score: Number.parseFloat(row.confidence_score),
          similarity_score: Number.parseFloat(row.similarity_score),
          source: 'knowledge_bank',
          tags: row.tags || [],
        });
      }

      // Method 2: Keyword-based search as fallback
      if (suggestions.length < limit) {
        const keywords = question
          .toLowerCase()
          .split(/\s+/)
          .filter((w: string) => w.length > 3)
          .slice(0, 5);

        if (keywords.length > 0) {
          const keywordPatterns = keywords.map((k: string) => `%${k}%`);
          const excludedIds = suggestions
            .map((s) => s.knowledge_bank_id)
            .filter((id) => typeof id === 'number' && id > 0);

          const keywordResult = await client.query(
            `SELECT kb.id as knowledge_bank_id, kb.question, kb.answer, kb.category,
                    kb.confidence_score, kb.tags,
                    0.5 as similarity_score
             FROM knowledge_bank kb
             WHERE kb.tenant_id = $1
             AND kb.approved = TRUE
             AND NOT (kb.id = ANY($2::int[]))
             AND (
               kb.question ILIKE ANY($3::text[])
               OR kb.answer ILIKE ANY($3::text[])
             )
             ORDER BY kb.usage_count DESC
             LIMIT $4`,
            [tenant_id, excludedIds.length ? excludedIds : [0], keywordPatterns, limit - suggestions.length]
          );

          for (const row of keywordResult.rows) {
            suggestions.push({
              knowledge_bank_id: row.knowledge_bank_id,
              question: row.question,
              answer: row.answer,
              category: row.category,
              confidence_score: Number.parseFloat(row.confidence_score),
              similarity_score: Number.parseFloat(row.similarity_score),
              source: 'knowledge_bank',
              tags: row.tags || [],
            });
          }
        }
      }

      // Method 3: AI-generated answer (if enabled and API key available)
      let aiSuggestion = null;
      if (include_ai && process.env.ANTHROPIC_API_KEY && suggestions.length < limit) {
        try {
          // Get context from top knowledge bank entries
          const contextEntries = suggestions.slice(0, 3).map(s => 
            `Q: ${s.question}\nA: ${s.answer}`
          ).join('\n\n');

          const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': process.env.ANTHROPIC_API_KEY,
              'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
              model: modelFast(),
              max_tokens: 500,
              messages: [
                {
                  role: 'user',
                  content: `You are an expert at answering RFP (Request for Proposal) questions.
Use the following context from the knowledge base to help formulate your answer.
If the context is relevant, incorporate it. If not, provide a professional response.
Keep answers concise but comprehensive.

Context from knowledge base:
${contextEntries || 'No relevant context available.'}

Please provide a professional answer to this RFP question: ${question}`
                }
              ],
            }),
          });

          if (response.ok) {
            const data = await response.json();
            const aiAnswer = data.content?.[0]?.text;

            if (aiAnswer) {
              aiSuggestion = {
                knowledge_bank_id: 0,
                question: question,
                answer: aiAnswer,
                category: null,
                confidence_score: 0.8,
                similarity_score: 0.9,
                source: 'ai_generated' as const,
                tags: ['ai-generated'],
              };
            }
          }
        } catch (aiError) {
          console.error('AI suggestion error:', aiError);
          // Continue without AI suggestion
        }
      }

      // Sort by combined score
      suggestions.sort((a, b) => {
        const scoreA = a.similarity_score * a.confidence_score;
        const scoreB = b.similarity_score * b.confidence_score;
        return scoreB - scoreA;
      });

      return NextResponse.json({
        question,
        suggestions: suggestions.slice(0, limit),
        ai_suggestion: aiSuggestion,
        total_found: suggestions.length,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error getting answer suggestions:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
