/**
 * Solution Pattern Single Entry API
 * GET /api/knowledge-bank/solution-patterns/[id]
 * PUT /api/knowledge-bank/solution-patterns/[id]
 * DELETE /api/knowledge-bank/solution-patterns/[id]
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { id } = params;

  try {
    const result = await platformPool.query(
      `SELECT * FROM solution_patterns WHERE id = $1`,
      [Number.parseInt(id)]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Pattern not found' }, { status: 404 });
    }

    return NextResponse.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error fetching solution pattern:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { id } = params;

  try {
    const body = await request.json();
    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    const fields = [
      'name', 'description', 'industry', 'company_size', 'maturity_level',
      'integration_model', 'complexity_level', 'currency', 'total_duration',
      'status', 'architecture_diagram_id', 'margin_target', 'win_rate',
      'deal_size_low', 'deal_size_high', 'competitor_price_low', 'competitor_price_high',
      'avg_deal_value', 'total_deals', 'won_deals', 'lost_deals',
    ];

    const arrayFields = [
      'typical_triggers', 'technology_stack', 'cloud_providers',
      'when_to_use', 'when_to_avoid', 'required_skills', 'tags',
    ];

    const jsonFields = [
      'risks', 'cost_breakdown', 'team_composition', 'effort_estimation', 'experts',
    ];

    for (const field of fields) {
      if (body[field] !== undefined) {
        updates.push(`${field} = $${paramIndex++}`);
        values.push(body[field]);
      }
    }

    for (const field of arrayFields) {
      if (body[field] !== undefined) {
        updates.push(`${field} = $${paramIndex++}`);
        values.push(body[field]);
      }
    }

    for (const field of jsonFields) {
      if (body[field] !== undefined) {
        updates.push(`${field} = $${paramIndex++}`);
        values.push(JSON.stringify(body[field]));
      }
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    updates.push(`updated_at = NOW()`);
    values.push(Number.parseInt(id));

    const result = await platformPool.query(
      `UPDATE solution_patterns SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Pattern not found' }, { status: 404 });
    }

    return NextResponse.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error updating solution pattern:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { id } = params;

  try {
    const result = await platformPool.query(
      `DELETE FROM solution_patterns WHERE id = $1 RETURNING id`,
      [Number.parseInt(id)]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Pattern not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, deleted_id: id });
  } catch (error: any) {
    console.error('Error deleting solution pattern:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
