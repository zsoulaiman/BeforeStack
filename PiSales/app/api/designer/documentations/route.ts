/**
 * Architecture Documentations API
 * POST /api/designer/documentations - Save generated documentation
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { architecture_id, user_email, content } = body;

    if (!architecture_id || !user_email || !content) {
      return NextResponse.json({ error: 'architecture_id, user_email, and content are required' }, { status: 400 });
    }

    // Upsert: insert or update if doc for this architecture already exists
    const result = await platformPool.query(
      `INSERT INTO architecture_documentations (architecture_id, user_email, content, created_at, updated_at)
       VALUES ($1, $2, $3, NOW(), NOW())
       ON CONFLICT (architecture_id) DO UPDATE SET content = $3, updated_at = NOW()
       RETURNING *`,
      [architecture_id, user_email, content]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error: any) {
    console.error('Error saving documentation:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
