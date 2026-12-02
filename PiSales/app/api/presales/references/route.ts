import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';

// References are co-located with deals: custom_platform -> platformPool,
// enterprise_platform -> enterprisePool. Defaults to custom_platform to match
// the rest of the presales API (deals/analytics/kpis).
function poolFor(searchParams: URLSearchParams) {
  const platform = searchParams.get('platform') || 'custom_platform';
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

// GET /api/presales/references - Get proposal references
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const projectId = searchParams.get('project_id');
  const industry = searchParams.get('industry');
  const outcome = searchParams.get('outcome');
  const search = searchParams.get('search');
  const db = poolFor(searchParams);

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  try {
    let query = `SELECT pr.*, d.name as deal_name, d.client_name, d.stage as deal_stage, d.value as deal_value_actual
      FROM proposal_references pr
      LEFT JOIN deals d ON pr.deal_id = d.id
      WHERE 1=1`;
    const params: any[] = [];
    let paramIdx = 1;

    if (projectId) {
      query += ` AND pr.project_id = $${paramIdx++}`;
      params.push(projectId);
    }

    if (industry) {
      query += ` AND LOWER(pr.industry) = LOWER($${paramIdx++})`;
      params.push(industry);
    }

    if (outcome) {
      query += ` AND pr.outcome = $${paramIdx++}`;
      params.push(outcome);
    }

    if (search) {
      query += ` AND (LOWER(pr.title) LIKE LOWER($${paramIdx}) OR LOWER(pr.use_case) LIKE LOWER($${paramIdx}) OR LOWER(pr.industry) LIKE LOWER($${paramIdx}))`;
      params.push(`%${search}%`);
      paramIdx++;
    }

    query += ` ORDER BY pr.created_at DESC`;

    const result = await db.query(query, params);
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching references:', error);
    return NextResponse.json({ error: 'Failed to fetch references' }, { status: 500 });
  }
}

// POST /api/presales/references - Create a proposal reference manually
export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const db = poolFor(searchParams);

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const {
      project_id, deal_id, title, industry, use_case, customer_size,
      architecture_summary, cloud_provider, cloud_services, monthly_cost,
      outcome, deal_value, win_factors, loss_factors, lessons_learned,
      architecture_pattern_type, compliance_requirements, tags, is_template,
    } = body;

    if (!title) {
      return NextResponse.json({ error: 'title is required' }, { status: 400 });
    }

    const result = await db.query(
      `INSERT INTO proposal_references (
        project_id, deal_id, user_email, title, industry, use_case, customer_size,
        architecture_summary, cloud_provider, cloud_services, monthly_cost,
        outcome, deal_value, win_factors, loss_factors, lessons_learned,
        architecture_pattern_type, compliance_requirements, tags, is_template
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
      RETURNING *`,
      [
        project_id || null, deal_id || null, userEmail, title,
        industry || null, use_case || null, customer_size || null,
        architecture_summary ? JSON.stringify(architecture_summary) : null,
        cloud_provider || 'gcp', cloud_services || null, monthly_cost || null,
        outcome || null, deal_value || null, win_factors || null,
        loss_factors || null, lessons_learned || null,
        architecture_pattern_type || null, compliance_requirements || null,
        tags || null, is_template || false,
      ]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error('Error creating reference:', error);
    return NextResponse.json({ error: 'Failed to create reference' }, { status: 500 });
  }
}

// DELETE /api/presales/references?id=X&user_email=Y
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const id = searchParams.get('id');
  const db = poolFor(searchParams);

  if (!userEmail || !id) {
    return NextResponse.json({ error: 'user_email and id are required' }, { status: 400 });
  }

  try {
    await db.query('DELETE FROM proposal_references WHERE id = $1', [id]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting reference:', error);
    return NextResponse.json({ error: 'Failed to delete reference' }, { status: 500 });
  }
}
