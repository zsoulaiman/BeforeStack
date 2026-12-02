/**
 * Knowledge Bank API Routes
 * GET /api/knowledge-bank - List knowledge bank entries
 * POST /api/knowledge-bank - Create new entry
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

// Helper to get user from request
function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

// GET - List knowledge bank entries
export async function GET(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const requestedEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');
  const category = url.searchParams.get('category');
  const search = url.searchParams.get('search');
  const approved = url.searchParams.get('approved');
  const limit = Number.parseInt(url.searchParams.get('limit') || '50');
  const offset = Number.parseInt(url.searchParams.get('offset') || '0');
  
  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Knowledge Bank is shared across all projects and organizations
  // tenant_id is optional - used for filtering but not required

  try {
    const client = await platformPool.connect();
    
    try {
      let query = `
        SELECT kb.*, 
               u.name as created_by_name, u.email as created_by_email,
               approver.name as approved_by_name
        FROM knowledge_bank kb
        INNER JOIN users u ON kb.created_by = u.id
        LEFT JOIN users approver ON kb.approved_by = approver.id
        WHERE 1=1
      `;
      const values: any[] = [];
      let paramIndex = 1;

      if (tenantId) {
        query += ` AND kb.tenant_id = $${paramIndex++}`;
        values.push(tenantId);
      }

      if (category) {
        query += ` AND kb.category = $${paramIndex++}`;
        values.push(category);
      }

      if (search) {
        query += ` AND (kb.question ILIKE $${paramIndex} OR kb.answer ILIKE $${paramIndex} OR $${paramIndex + 1} = ANY(kb.tags))`;
        values.push(`%${search}%`);
        values.push(search);
        paramIndex += 2;
      }

      if (approved !== null && approved !== undefined) {
        query += ` AND kb.approved = $${paramIndex++}`;
        values.push(approved === 'true');
      }

      // Get total count
      const countResult = await client.query(
        `SELECT COUNT(*) FROM (${query}) as filtered`,
        values
      );
      const total = Number.parseInt(countResult.rows[0].count);

      // Add pagination
      query += ` ORDER BY kb.usage_count DESC, kb.updated_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
      values.push(limit, offset);

      const result = await client.query(query, values);

      // Get categories for filtering (across all tenants since KB is shared)
      const categoriesResult = await client.query(
        `SELECT DISTINCT category, COUNT(*) as count 
         FROM knowledge_bank 
         WHERE category IS NOT NULL
         GROUP BY category ORDER BY count DESC`
      );

      return NextResponse.json({
        entries: result.rows,
        total,
        limit,
        offset,
        categories: categoriesResult.rows,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing knowledge bank:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create knowledge bank entry
export async function POST(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { 
      tenant_id, 
      question, 
      answer, 
      category, 
      tags = [], 
      source_document_id,
      confidence_score = 1.0 
    } = body;

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!auth.tenantId || auth.tenantId !== tenant_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!question || !answer) {
      return NextResponse.json({ error: 'question and answer are required' }, { status: 400 });
    }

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

      // Create entry
      const result = await client.query(
        `INSERT INTO knowledge_bank 
         (tenant_id, question, answer, category, tags, source_document_id, confidence_score, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [tenant_id, question, answer, category, tags, source_document_id, confidence_score, userId]
      );

      return NextResponse.json(result.rows[0], { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error creating knowledge bank entry:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
