/**
 * RFP Analyses Persistence API
 * GET    /api/rfp/analyses - List saved analyses for a user/project
 * POST   /api/rfp/analyses - Create/save a new analysis
 * PATCH  /api/rfp/analyses - Update an existing analysis (analysis result, proposal, chat, etc.)
 * DELETE /api/rfp/analyses - Delete an analysis by id
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

function getUserEmail(req: NextRequest): string | null {
  const iap = req.headers.get('X-Goog-Authenticated-User-Email');
  if (iap) return iap.replace('accounts.google.com:', '');
  const url = new URL(req.url);
  return url.searchParams.get('user_email');
}

// GET - List all saved RFP analyses for a user (optionally filtered by project)
export async function GET(request: NextRequest) {
  const userEmail = getUserEmail(request);
  if (!userEmail) {
    return NextResponse.json({ error: 'user_email required' }, { status: 400 });
  }

  const url = new URL(request.url);
  const projectId = url.searchParams.get('project_id');

  try {
    let query = `SELECT id, user_email, project_id, file_name, file_size, file_url, file_gcs_path,
                        status, analysis, proposal_outline, chat_messages, starred, error_message,
                        created_at, updated_at
                 FROM rfp_analyses WHERE user_email = $1`;
    const values: any[] = [userEmail];

    if (projectId) {
      query += ` AND project_id = $2`;
      values.push(Number.parseInt(projectId));
    }

    query += ` ORDER BY updated_at DESC`;

    const result = await platformPool.query(query, values);
    return NextResponse.json({ analyses: result.rows });
  } catch (error: any) {
    console.error('Error listing RFP analyses:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create a new analysis record (when file is uploaded)
export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { project_id, file_name, file_size, file_url, file_gcs_path, status } = body;
    // Identity comes from the verified session, never from the request body.
    const user_email = auth.email;

    if (!file_name) {
      return NextResponse.json({ error: 'file_name required' }, { status: 400 });
    }

    const result = await platformPool.query(
      `INSERT INTO rfp_analyses (user_email, project_id, file_name, file_size, file_url, file_gcs_path, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [user_email, project_id || null, file_name, file_size || 0, file_url || null, file_gcs_path || null, status || 'pending']
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error: any) {
    console.error('Error creating RFP analysis:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PATCH - Update an existing analysis (analysis result, proposal, chat, status, starred)
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, analysis, proposal_outline, chat_messages, status, starred, error_message, file_url, file_gcs_path } = body;

    if (!id) {
      return NextResponse.json({ error: 'id required' }, { status: 400 });
    }

    const setClauses: string[] = [];
    const values: any[] = [];
    let paramIdx = 1;

    if (analysis !== undefined) {
      setClauses.push(`analysis = $${paramIdx++}`);
      values.push(JSON.stringify(analysis));
    }
    if (proposal_outline !== undefined) {
      setClauses.push(`proposal_outline = $${paramIdx++}`);
      values.push(proposal_outline);
    }
    if (chat_messages !== undefined) {
      setClauses.push(`chat_messages = $${paramIdx++}`);
      values.push(JSON.stringify(chat_messages));
    }
    if (status !== undefined) {
      setClauses.push(`status = $${paramIdx++}`);
      values.push(status);
    }
    if (starred !== undefined) {
      setClauses.push(`starred = $${paramIdx++}`);
      values.push(starred);
    }
    if (error_message !== undefined) {
      setClauses.push(`error_message = $${paramIdx++}`);
      values.push(error_message);
    }
    if (file_url !== undefined) {
      setClauses.push(`file_url = $${paramIdx++}`);
      values.push(file_url);
    }
    if (file_gcs_path !== undefined) {
      setClauses.push(`file_gcs_path = $${paramIdx++}`);
      values.push(file_gcs_path);
    }

    if (setClauses.length === 0) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    setClauses.push(`updated_at = NOW()`);
    values.push(id);

    const query = `UPDATE rfp_analyses SET ${setClauses.join(', ')} WHERE id = $${paramIdx} RETURNING *`;
    const result = await platformPool.query(query, values);

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Analysis not found' }, { status: 404 });
    }

    return NextResponse.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error updating RFP analysis:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - Remove an analysis
export async function DELETE(request: NextRequest) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');

  if (!id) {
    return NextResponse.json({ error: 'id required' }, { status: 400 });
  }

  try {
    await platformPool.query(`DELETE FROM rfp_analyses WHERE id = $1`, [Number.parseInt(id)]);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting RFP analysis:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
