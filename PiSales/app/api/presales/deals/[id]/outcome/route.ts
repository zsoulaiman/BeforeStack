import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

// PUT /api/presales/deals/[id]/outcome - Close a deal with outcome data
export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  const dealId = params.id;
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const {
      outcome, // won, lost, postponed, poc_requested
      industry,
      customer_size,
      cloud_services,
      estimated_monthly_cost,
      lessons_learned,
      technical_requirements,
      business_problem,
      risks_constraints,
      proposed_architecture,
      competitors,
      win_reasons,
      loss_reasons,
      tags,
    } = body;

    if (!outcome) {
      return NextResponse.json({ error: 'outcome is required' }, { status: 400 });
    }

    const closedAt = (outcome === 'won' || outcome === 'lost') ? 'NOW()' : 'NULL';

    const result = await platformPool.query(
      `UPDATE deals SET
        outcome = $1,
        industry = COALESCE($2, industry),
        customer_size = COALESCE($3, customer_size),
        cloud_services = COALESCE($4, cloud_services),
        estimated_monthly_cost = COALESCE($5, estimated_monthly_cost),
        lessons_learned = COALESCE($6, lessons_learned),
        technical_requirements = COALESCE($7, technical_requirements),
        business_problem = COALESCE($8, business_problem),
        risks_constraints = COALESCE($9, risks_constraints),
        proposed_architecture = COALESCE($10, proposed_architecture),
        competitors = COALESCE($11, competitors),
        win_reasons = COALESCE($12, win_reasons),
        loss_reasons = COALESCE($13, loss_reasons),
        tags = COALESCE($14, tags),
        closed_at = ${closedAt === 'NOW()' ? 'NOW()' : 'closed_at'},
        updated_at = NOW()
      WHERE id = $15
      RETURNING *`,
      [
        outcome,
        industry || null,
        customer_size || null,
        cloud_services || null,
        estimated_monthly_cost || null,
        lessons_learned || null,
        technical_requirements || null,
        business_problem || null,
        risks_constraints || null,
        proposed_architecture || null,
        competitors || null,
        win_reasons || null,
        loss_reasons || null,
        tags || null,
        dealId,
      ]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    // Auto-create a proposal reference when deal is closed
    if (outcome === 'won' || outcome === 'lost') {
      const deal = result.rows[0];
      try {
        await platformPool.query(
          `INSERT INTO proposal_references (
            project_id, deal_id, user_email, title, industry, use_case,
            customer_size, cloud_services, monthly_cost, outcome, deal_value,
            win_factors, loss_factors, lessons_learned, tags, cloud_provider
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'multi')
          ON CONFLICT DO NOTHING`,
          [
            deal.project_id,
            deal.id,
            userEmail,
            deal.name,
            deal.industry || null,
            deal.business_problem || deal.description || null,
            deal.customer_size || null,
            deal.cloud_services || null,
            deal.estimated_monthly_cost || null,
            outcome,
            deal.value || null,
            deal.win_reasons || null,
            deal.loss_reasons || null,
            deal.lessons_learned || null,
            deal.tags || null,
          ]
        );
      } catch (refErr) {
        console.error('Failed to auto-create proposal reference:', refErr);
      }
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating deal outcome:', error);
    return NextResponse.json({ error: 'Failed to update outcome' }, { status: 500 });
  }
}
