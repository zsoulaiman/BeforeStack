/**
 * Canvas Comments API
 * GET    /api/canvas/comments?architecture_id=xxx - List comments for an architecture
 * POST   /api/canvas/comments - Create a new comment
 * PATCH  /api/canvas/comments - Update/resolve a comment
 * DELETE /api/canvas/comments?id=xxx - Delete a comment
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const architectureId = searchParams.get('architecture_id');

  if (!architectureId) {
    return NextResponse.json({ error: 'architecture_id required' }, { status: 400 });
  }

  try {
    const result = await platformPool.query(
      `SELECT * FROM canvas_comments 
       WHERE architecture_id = $1 
       ORDER BY created_at ASC`,
      [architectureId]
    );
    return NextResponse.json({ comments: result.rows });
  } catch (error: any) {
    console.error('Error fetching canvas comments:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { architecture_id, user_email, user_name, content, x, y, node_id, parent_id } = body;

    if (!architecture_id || !user_email || !content) {
      return NextResponse.json({ error: 'architecture_id, user_email, and content required' }, { status: 400 });
    }

    const result = await platformPool.query(
      `INSERT INTO canvas_comments (architecture_id, user_email, user_name, content, x, y, node_id, parent_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [architecture_id, user_email, user_name || user_email.split('@')[0], content, x || 0, y || 0, node_id || null, parent_id || null]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error: any) {
    console.error('Error creating canvas comment:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, content, resolved, resolved_by } = body;

    if (!id) {
      return NextResponse.json({ error: 'id required' }, { status: 400 });
    }

    const setClauses: string[] = [];
    const values: any[] = [];
    let paramIdx = 1;

    if (content !== undefined) {
      setClauses.push(`content = $${paramIdx++}`);
      values.push(content);
    }
    if (resolved !== undefined) {
      setClauses.push(`resolved = $${paramIdx++}`);
      values.push(resolved);
    }
    if (resolved_by !== undefined) {
      setClauses.push(`resolved_by = $${paramIdx++}`);
      values.push(resolved_by);
    }

    if (setClauses.length === 0) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    setClauses.push(`updated_at = NOW()`);
    values.push(id);

    const query = `UPDATE canvas_comments SET ${setClauses.join(', ')} WHERE id = $${paramIdx} RETURNING *`;
    const result = await platformPool.query(query, values);

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }

    return NextResponse.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error updating canvas comment:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ error: 'id required' }, { status: 400 });
  }

  try {
    await platformPool.query('DELETE FROM canvas_comments WHERE id = $1', [Number.parseInt(id)]);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting canvas comment:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
