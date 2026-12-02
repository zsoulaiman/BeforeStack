/**
 * RFP Documents API Routes
 * GET /api/rfp - List RFP documents
 * POST /api/rfp - Create new RFP document
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';

// Helper to get user from request
function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

// GET - List RFP documents
export async function GET(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');
  const projectId = url.searchParams.get('project_id');
  const status = url.searchParams.get('status');
  const limit = Number.parseInt(url.searchParams.get('limit') || '50');
  const offset = Number.parseInt(url.searchParams.get('offset') || '0');
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  if (!tenantId) {
    return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
  }

  try {
    const client = await platformPool.connect();
    
    try {
      let query = `
        SELECT r.*, 
               u.name as created_by_name, u.email as created_by_email,
               assignee.name as assigned_to_name,
               p.name as project_name,
               (SELECT COUNT(*) FROM rfp_questions WHERE rfp_document_id = r.id) as question_count,
               (SELECT COUNT(*) FROM rfp_questions WHERE rfp_document_id = r.id AND status = 'approved') as approved_count
        FROM rfp_documents r
        INNER JOIN users u ON r.created_by = u.id
        LEFT JOIN users assignee ON r.assigned_to = assignee.id
        LEFT JOIN projects p ON r.project_id = p.id
        WHERE r.tenant_id = $1
      `;
      const values: any[] = [tenantId];
      let paramIndex = 2;

      if (projectId) {
        query += ` AND r.project_id = $${paramIndex++}`;
        values.push(projectId);
      }

      if (status) {
        query += ` AND r.status = $${paramIndex++}`;
        values.push(status);
      }

      // Get total count
      const countResult = await client.query(
        `SELECT COUNT(*) FROM (${query}) as filtered`,
        values
      );
      const total = Number.parseInt(countResult.rows[0].count);

      // Add pagination
      query += ` ORDER BY r.deadline ASC NULLS LAST, r.updated_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
      values.push(limit, offset);

      const result = await client.query(query, values);

      // Get status counts
      const statusResult = await client.query(
        `SELECT status, COUNT(*) as count 
         FROM rfp_documents 
         WHERE tenant_id = $1
         GROUP BY status`,
        [tenantId]
      );

      return NextResponse.json({
        documents: result.rows,
        total,
        limit,
        offset,
        status_counts: statusResult.rows,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing RFP documents:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create RFP document
export async function POST(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { 
      tenant_id, 
      project_id,
      name, 
      client_name,
      deadline,
      estimated_value,
      notes,
      assigned_to
    } = body;

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!name) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      // Get user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const userId = userResult.rows[0].id;

      // Create RFP document
      const result = await client.query(
        `INSERT INTO rfp_documents 
         (tenant_id, project_id, name, client_name, deadline, estimated_value, notes, assigned_to, created_by, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'draft')
         RETURNING *`,
        [tenant_id, project_id, name, client_name, deadline, estimated_value, notes, assigned_to, userId]
      );

      return NextResponse.json(result.rows[0], { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error creating RFP document:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
