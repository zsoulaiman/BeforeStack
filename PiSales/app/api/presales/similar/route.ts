import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';

// Co-located with deals/references: custom_platform -> platformPool,
// enterprise_platform -> enterprisePool. Defaults to custom_platform.
function poolFor(searchParams: URLSearchParams) {
  const platform = searchParams.get('platform') || 'custom_platform';
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

// POST /api/presales/similar - Find similar proposals based on industry, services, use case
export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const db = poolFor(searchParams);

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const { industry, cloud_services, use_case, customer_size, budget_range } = body;

    // Build a weighted similarity query
    let query = `
      SELECT pr.*,
        d.name as deal_name, d.client_name, d.stage as deal_stage,
        0 as score
      FROM proposal_references pr
      LEFT JOIN deals d ON pr.deal_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramIdx = 1;
    const scoreExpressions: string[] = [];

    // Industry match (high weight)
    if (industry) {
      scoreExpressions.push(`CASE WHEN LOWER(pr.industry) = LOWER($${paramIdx}) THEN 40 ELSE 0 END`);
      params.push(industry);
      paramIdx++;
    }

    // Customer size match
    if (customer_size) {
      scoreExpressions.push(`CASE WHEN pr.customer_size = $${paramIdx} THEN 15 ELSE 0 END`);
      params.push(customer_size);
      paramIdx++;
    }

    // Cloud services overlap
    if (cloud_services && cloud_services.length > 0) {
      scoreExpressions.push(
        `CASE WHEN pr.cloud_services IS NOT NULL THEN
          LEAST(30, (SELECT COUNT(*) FROM unnest(pr.cloud_services) cs WHERE cs = ANY($${paramIdx})) * 10)
        ELSE 0 END`
      );
      params.push(cloud_services);
      paramIdx++;
    }

    // Use case text similarity (basic keyword matching)
    if (use_case) {
      const keywords = use_case.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3).slice(0, 5);
      for (const kw of keywords) {
        scoreExpressions.push(
          `CASE WHEN LOWER(COALESCE(pr.use_case,'') || ' ' || COALESCE(pr.title,'')) LIKE $${paramIdx} THEN 5 ELSE 0 END`
        );
        params.push(`%${kw}%`);
        paramIdx++;
      }
    }

    // Budget proximity
    if (budget_range) {
      scoreExpressions.push(
        `CASE WHEN pr.monthly_cost IS NOT NULL AND pr.monthly_cost BETWEEN $${paramIdx} * 0.5 AND $${paramIdx} * 2 THEN 10 ELSE 0 END`
      );
      params.push(budget_range);
      paramIdx++;
    }

    // Won deals get a bonus
    scoreExpressions.push(`CASE WHEN pr.outcome = 'won' THEN 10 ELSE 0 END`);

    const scoreCalc = scoreExpressions.length > 0
      ? scoreExpressions.join(' + ')
      : '0';

    query = `
      SELECT pr.*,
        d.name as deal_name, d.client_name, d.stage as deal_stage,
        (${scoreCalc}) as similarity_score
      FROM proposal_references pr
      LEFT JOIN deals d ON pr.deal_id = d.id
      WHERE 1=1
      ORDER BY (${scoreCalc}) DESC, pr.created_at DESC
      LIMIT 10
    `;

    const result = await db.query(query, params);

    // Filter out zero-score results
    const filtered = result.rows.filter((r: any) => Number.parseFloat(r.similarity_score) > 0);

    // Calculate success probability based on similar won deals
    const withProbability = filtered.map((ref: any) => {
      const score = Number.parseFloat(ref.similarity_score);
      const baseProb = ref.outcome === 'won' ? 70 : ref.outcome === 'lost' ? 30 : 50;
      const similarityBonus = Math.min(20, score / 5);
      return {
        ...ref,
        success_probability: Math.min(95, Math.round(baseProb + similarityBonus)),
      };
    });

    return NextResponse.json(withProbability);
  } catch (error) {
    console.error('Error finding similar proposals:', error);
    return NextResponse.json({ error: 'Failed to find similar proposals' }, { status: 500 });
  }
}
