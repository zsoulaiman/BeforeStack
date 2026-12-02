/**
 * Knowledge Bank AI Match API
 * POST /api/knowledge-bank/ai-match - Match RFP questions to knowledge bank entries
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

// POST - Match RFP questions to knowledge bank entries
export async function POST(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { questions, tenant_id, threshold = 0.3 } = body;

    if (!questions || !Array.isArray(questions) || questions.length === 0) {
      return NextResponse.json({ error: 'questions array is required' }, { status: 400 });
    }

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!auth.tenantId || auth.tenantId !== tenant_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const client = await platformPool.connect();

    try {
      const matches = [];

      for (const rfpQuestion of questions) {
        // Search for matching entries using trigram similarity
        const result = await client.query(
          `SELECT kb.*, 
                  u.name as created_by_name,
                  GREATEST(
                    similarity(kb.question, $1),
                    similarity(kb.answer, $1) * 0.5
                  ) as match_score
           FROM knowledge_bank kb
           INNER JOIN users u ON kb.created_by = u.id
           WHERE kb.tenant_id = $2
           AND kb.approved = true
           AND (
             similarity(kb.question, $1) > $3
             OR similarity(kb.answer, $1) > $3
             OR kb.question ILIKE $4
           )
           ORDER BY match_score DESC
           LIMIT 5`,
          [rfpQuestion, tenant_id, threshold, `%${rfpQuestion.substring(0, 50)}%`]
        );

        const suggestions = result.rows.map((row: any) => ({
          entry: {
            id: row.id,
            question: row.question,
            answer: row.answer,
            short_answer: row.short_answer,
            category: row.category,
            tags: row.tags,
            confidence_score: row.confidence_score,
            usage_count: row.usage_count,
            win_rate: row.win_rate,
            created_by_name: row.created_by_name,
          },
          score: Number.parseFloat(row.match_score) || 0,
        }));

        matches.push({
          rfpQuestion,
          suggestions,
          hasGap: suggestions.length === 0 || (suggestions[0]?.score || 0) < 0.5,
          bestMatch: suggestions[0] || null,
        });
      }

      // Calculate summary stats
      const totalQuestions = matches.length;
      const questionsWithMatches = matches.filter(m => m.suggestions.length > 0).length;
      const gaps = matches.filter(m => m.hasGap).length;

      return NextResponse.json({
        matches,
        summary: {
          totalQuestions,
          questionsWithMatches,
          gaps,
          coveragePercent: Math.round((questionsWithMatches / totalQuestions) * 100),
        },
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error matching RFP questions:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
