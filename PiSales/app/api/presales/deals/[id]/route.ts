import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';

// PATCH /api/presales/deals/[id] - Update a deal (e.g., change stage)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const { stage, priority, assigned_to, due_date, name, description, client_name, value, sales_rep, technical_lead, next_steps, currency } = body;

    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(String(name));
    }

    if (description !== undefined) {
      updates.push(`description = $${paramIndex++}`);
      values.push(description || '');
    }

    if (client_name !== undefined) {
      updates.push(`client_name = $${paramIndex++}`);
      values.push(client_name || null);
    }

    if (value !== undefined) {
      updates.push(`value = $${paramIndex++}`);
      values.push(value === null || value === '' ? 0 : Number(value));
    }

    if (currency !== undefined) {
      updates.push(`currency = $${paramIndex++}`);
      values.push(currency || null);
    }

    if (stage !== undefined) {
      const stageUpper = String(stage).toUpperCase();
      updates.push(`stage = $${paramIndex++}`);
      values.push(stageUpper);

      if (['WON', 'LOST'].includes(stageUpper)) {
        updates.push(`closed_at = NOW()`);
      } else {
        updates.push(`closed_at = NULL`);
      }
    }

    if (priority !== undefined) {
      updates.push(`priority = $${paramIndex++}`);
      values.push(String(priority).toUpperCase());
    }

    if (assigned_to !== undefined) {
      updates.push(`assigned_to = $${paramIndex++}`);
      values.push(assigned_to || null);
    }

    if (due_date !== undefined) {
      updates.push(`due_date = $${paramIndex++}`);
      values.push(due_date || null);
    }

    if (sales_rep !== undefined) {
      updates.push(`sales_rep = $${paramIndex++}`);
      values.push(sales_rep || null);
    }

    if (technical_lead !== undefined) {
      updates.push(`technical_lead = $${paramIndex++}`);
      values.push(technical_lead || null);
    }

    if (next_steps !== undefined) {
      updates.push(`next_steps = $${paramIndex++}`);
      values.push(next_steps || null);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: 'No updates provided' }, { status: 400 });
    }

    updates.push('updated_at = NOW()');
    values.push(id);

    const result = await db.query(
      `UPDATE deals SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating deal:', error);
    return NextResponse.json({ error: 'Failed to update deal' }, { status: 500 });
  }
}

// DELETE /api/presales/deals/[id] - Delete a deal
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  try {
    const result = await db.query(
      `DELETE FROM deals WHERE id = $1 RETURNING *`,
      [id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Deal deleted successfully' });
  } catch (error) {
    console.error('Error deleting deal:', error);
    return NextResponse.json({ error: 'Failed to delete deal' }, { status: 500 });
  }
}

// PUT /api/presales/deals/[id] - Update deal stage via query param
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const stage = searchParams.get('stage');
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  if (!stage) {
    return NextResponse.json({ error: 'stage is required' }, { status: 400 });
  }

  try {
    const stageUpper = stage.toUpperCase();
    const shouldClose = ['WON', 'LOST'].includes(stageUpper);
    const result = await db.query(
      `UPDATE deals SET stage = $1, updated_at = NOW(), closed_at = ${shouldClose ? 'NOW()' : 'NULL'} WHERE id = $2 RETURNING *`,
      [stageUpper, id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating deal:', error);
    return NextResponse.json({ error: 'Failed to update deal' }, { status: 500 });
  }
}
