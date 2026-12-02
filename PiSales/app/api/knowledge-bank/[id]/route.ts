/**
 * Knowledge Bank Single Entry API Routes
 * GET /api/knowledge-bank/[id] - Get single entry with variations
 * PUT /api/knowledge-bank/[id] - Update entry
 * DELETE /api/knowledge-bank/[id] - Delete entry
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

// GET - Get single knowledge bank entry with variations and pricing links
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const requestedEmail = getUserFromRequest(request);
  const { id } = await params;

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const client = await platformPool.connect();

    try {
      // Get the entry
      const entryResult = await client.query(
        `SELECT kb.*, 
                u.name as created_by_name, u.email as created_by_email,
                approver.name as approved_by_name
         FROM knowledge_bank kb
         INNER JOIN users u ON kb.created_by = u.id
         LEFT JOIN users approver ON kb.approved_by = approver.id
         WHERE kb.id = $1`,
        [id]
      );

      if (entryResult.rows.length === 0) {
        return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
      }

      const entry = entryResult.rows[0];

      if (!auth.tenantId || entry.tenant_id !== auth.tenantId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      // Get variations
      const variationsResult = await client.query(
        `SELECT kv.*, u.name as created_by_name
         FROM knowledge_variations kv
         LEFT JOIN users u ON kv.created_by = u.id
         WHERE kv.knowledge_bank_id = $1
         ORDER BY kv.variation_name`,
        [id]
      );

      // Get pricing links
      const pricingResult = await client.query(
        `SELECT * FROM knowledge_pricing_links
         WHERE knowledge_bank_id = $1
         ORDER BY created_at DESC`,
        [id]
      );

      return NextResponse.json({
        ...entry,
        variations: variationsResult.rows,
        pricing_links: pricingResult.rows,
        has_variations: variationsResult.rows.length > 0,
        variations_count: variationsResult.rows.length,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error fetching knowledge entry:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT - Update knowledge bank entry
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const requestedEmail = getUserFromRequest(request);
  const { id } = await params;

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const {
      question,
      answer,
      short_answer,
      category,
      tags,
      confidence_score,
      approved,
    } = body;

    const client = await platformPool.connect();

    try {
      // Get user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [auth.email]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const userId = userResult.rows[0].id;

      const entryTenant = await client.query('SELECT tenant_id FROM knowledge_bank WHERE id = $1', [id]);
      if (entryTenant.rows.length === 0) {
        return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
      }
      if (!auth.tenantId || entryTenant.rows[0].tenant_id !== auth.tenantId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      // Build update query dynamically
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (question !== undefined) {
        updates.push(`question = $${paramIndex++}`);
        values.push(question);
      }
      if (answer !== undefined) {
        updates.push(`answer = $${paramIndex++}`);
        values.push(answer);
      }
      if (short_answer !== undefined) {
        updates.push(`short_answer = $${paramIndex++}`);
        values.push(short_answer);
      }
      if (category !== undefined) {
        updates.push(`category = $${paramIndex++}`);
        values.push(category);
      }
      if (tags !== undefined) {
        updates.push(`tags = $${paramIndex++}`);
        values.push(tags);
      }
      if (confidence_score !== undefined) {
        updates.push(`confidence_score = $${paramIndex++}`);
        values.push(confidence_score);
      }
      if (approved !== undefined) {
        updates.push(`approved = $${paramIndex++}`);
        values.push(approved);
        if (approved) {
          updates.push(`approved_by = $${paramIndex++}`);
          values.push(userId);
          updates.push(`approved_at = NOW()`);
        }
      }

      updates.push(`updated_at = NOW()`);
      updates.push(`version = version + 1`);

      values.push(id);

      const result = await client.query(
        `UPDATE knowledge_bank 
         SET ${updates.join(', ')}
         WHERE id = $${paramIndex}
         RETURNING *`,
        values
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
      }

      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error updating knowledge entry:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Delete knowledge bank entry
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const requestedEmail = getUserFromRequest(request);
  const { id } = await params;

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const client = await platformPool.connect();

    try {
      const entryTenant = await client.query('SELECT tenant_id FROM knowledge_bank WHERE id = $1', [id]);
      if (entryTenant.rows.length === 0) {
        return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
      }
      if (!auth.tenantId || entryTenant.rows[0].tenant_id !== auth.tenantId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const result = await client.query(`DELETE FROM knowledge_bank WHERE id = $1 RETURNING id`, [id]);

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
      }

      return NextResponse.json({ success: true, deleted_id: id });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error deleting knowledge entry:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
