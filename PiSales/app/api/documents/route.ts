import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

async function ensureTable() {
  await platformPool.query(`
    CREATE TABLE IF NOT EXISTS user_documents (
      id SERIAL PRIMARY KEY,
      user_email TEXT NOT NULL,
      project_id INTEGER,
      name VARCHAR(255) NOT NULL DEFAULT 'Untitled',
      type VARCHAR(20) NOT NULL DEFAULT 'document',
      content TEXT DEFAULT '',
      starred BOOLEAN DEFAULT false,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await platformPool.query(`CREATE INDEX IF NOT EXISTS idx_user_documents_email ON user_documents(user_email)`);
}

// GET - List documents for a user
export async function GET(request: NextRequest) {
  try {
    await ensureTable();
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const projectId = searchParams.get('project_id');

    if (!userEmail) {
      return NextResponse.json({ error: 'user_email required' }, { status: 400 });
    }

    let query = `SELECT * FROM user_documents WHERE user_email = $1`;
    const params: any[] = [userEmail];

    if (projectId) {
      query += ` AND project_id = $2`;
      params.push(projectId);
    }

    query += ` ORDER BY updated_at DESC`;

    const { rows } = await platformPool.query(query, params);
    return NextResponse.json({ documents: rows });
  } catch (error) {
    console.error('Documents GET error:', error);
    return NextResponse.json({ documents: [] });
  }
}

// POST - Create a new document
export async function POST(request: NextRequest) {
  try {
    await ensureTable();
    const auth = await getAuthFromRequest(request);
    if (!auth?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const { project_id, name, type, content, starred } = body;
    // Identity comes from the verified session, never from the request body.
    const user_email = auth.email;

    const { rows } = await platformPool.query(
      `INSERT INTO user_documents (user_email, project_id, name, type, content, starred)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [user_email, project_id || null, name || 'Untitled', type || 'document', content || '', starred || false]
    );

    return NextResponse.json(rows[0]);
  } catch (error) {
    console.error('Documents POST error:', error);
    return NextResponse.json({ error: 'Failed to create document' }, { status: 500 });
  }
}

// PATCH - Update a document
export async function PATCH(request: NextRequest) {
  try {
    await ensureTable();
    const body = await request.json();
    const { id, name, content, starred } = body;

    if (!id) {
      return NextResponse.json({ error: 'id required' }, { status: 400 });
    }

    const updates: string[] = [];
    const params: any[] = [];
    let idx = 1;

    if (name !== undefined) { updates.push(`name = $${idx++}`); params.push(name); }
    if (content !== undefined) { updates.push(`content = $${idx++}`); params.push(content); }
    if (starred !== undefined) { updates.push(`starred = $${idx++}`); params.push(starred); }
    updates.push(`updated_at = NOW()`);

    params.push(id);

    const { rows } = await platformPool.query(
      `UPDATE user_documents SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
      params
    );

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    return NextResponse.json(rows[0]);
  } catch (error) {
    console.error('Documents PATCH error:', error);
    return NextResponse.json({ error: 'Failed to update document' }, { status: 500 });
  }
}

// DELETE - Delete a document
export async function DELETE(request: NextRequest) {
  try {
    await ensureTable();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'id required' }, { status: 400 });
    }

    await platformPool.query(`DELETE FROM user_documents WHERE id = $1`, [id]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Documents DELETE error:', error);
    return NextResponse.json({ error: 'Failed to delete document' }, { status: 500 });
  }
}
