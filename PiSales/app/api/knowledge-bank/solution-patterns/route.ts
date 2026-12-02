/**
 * Solution Patterns API Routes
 * GET /api/knowledge-bank/solution-patterns - List all solution patterns
 * POST /api/knowledge-bank/solution-patterns - Create new solution pattern
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const industry = url.searchParams.get('industry');
  const complexity = url.searchParams.get('complexity');
  const status = url.searchParams.get('status');
  const search = url.searchParams.get('search');
  const limit = Number.parseInt(url.searchParams.get('limit') || '50');
  const offset = Number.parseInt(url.searchParams.get('offset') || '0');

  try {
    let query = `SELECT * FROM solution_patterns WHERE 1=1`;
    const values: any[] = [];
    let paramIndex = 1;

    if (industry) {
      query += ` AND industry = $${paramIndex++}`;
      values.push(industry);
    }
    if (complexity) {
      query += ` AND complexity_level = $${paramIndex++}`;
      values.push(complexity);
    }
    if (status) {
      query += ` AND status = $${paramIndex++}`;
      values.push(status);
    }
    if (search) {
      query += ` AND (name ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`;
      values.push(`%${search}%`);
      paramIndex++;
    }

    // Count
    const countResult = await platformPool.query(
      `SELECT COUNT(*) FROM (${query}) as filtered`,
      values
    );
    const total = Number.parseInt(countResult.rows[0].count);

    // Paginate
    query += ` ORDER BY updated_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    values.push(limit, offset);

    const result = await platformPool.query(query, values);

    // Get distinct industries for filtering
    const industriesResult = await platformPool.query(
      `SELECT DISTINCT industry, COUNT(*)::INTEGER as count FROM solution_patterns WHERE industry IS NOT NULL GROUP BY industry ORDER BY count DESC`
    );

    return NextResponse.json({
      patterns: result.rows,
      total,
      limit,
      offset,
      industries: industriesResult.rows,
    });
  } catch (error: any) {
    console.error('Error listing solution patterns:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      name, description, industry, company_size, maturity_level,
      typical_triggers, architecture_diagram_id, technology_stack,
      integration_model, cloud_providers, complexity_level, risks,
      when_to_use, when_to_avoid, deal_size_low, deal_size_high,
      currency, margin_target, cost_breakdown, competitor_price_low,
      competitor_price_high, team_composition, effort_estimation,
      total_duration, required_skills, win_rate, experts, tags,
      status, created_by,
    } = body;

    if (!name || !created_by) {
      return NextResponse.json({ error: 'name and created_by are required' }, { status: 400 });
    }

    const result = await platformPool.query(
      `INSERT INTO solution_patterns (
        name, description, industry, company_size, maturity_level,
        typical_triggers, architecture_diagram_id, technology_stack,
        integration_model, cloud_providers, complexity_level, risks,
        when_to_use, when_to_avoid, deal_size_low, deal_size_high,
        currency, margin_target, cost_breakdown, competitor_price_low,
        competitor_price_high, team_composition, effort_estimation,
        total_duration, required_skills, win_rate, experts, tags,
        status, created_by
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
        $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
      ) RETURNING *`,
      [
        name, description || null, industry || null, company_size || null, maturity_level || null,
        typical_triggers || [], architecture_diagram_id || null, technology_stack || [],
        integration_model || null, cloud_providers || [], complexity_level || 'medium',
        JSON.stringify(risks || []), when_to_use || [], when_to_avoid || [],
        deal_size_low || null, deal_size_high || null, currency || 'EUR',
        margin_target || null, JSON.stringify(cost_breakdown || {}),
        competitor_price_low || null, competitor_price_high || null,
        JSON.stringify(team_composition || []), JSON.stringify(effort_estimation || {}),
        total_duration || null, required_skills || [], win_rate || null,
        JSON.stringify(experts || []), tags || [], status || 'draft', created_by,
      ]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error: any) {
    console.error('Error creating solution pattern:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
