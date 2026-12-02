/**
 * RFP Questions API Routes
 * GET /api/rfp/:id/questions - List questions for an RFP
 * POST /api/rfp/:id/questions - Add question to RFP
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

// GET - List RFP questions
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rfpId } = await params;
  const userEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const sectionId = url.searchParams.get('section_id');
  const status = url.searchParams.get('status');
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const client = await platformPool.connect();
    
    try {
      let query = `
        SELECT q.*, 
               s.name as section_name,
               kb.question as suggested_question, kb.answer as suggested_answer,
               answerer.name as answered_by_name,
               approver.name as approved_by_name
        FROM rfp_questions q
        LEFT JOIN rfp_sections s ON q.section_id = s.id
        LEFT JOIN knowledge_bank kb ON q.suggested_answer_id = kb.id
        LEFT JOIN users answerer ON q.answered_by = answerer.id
        LEFT JOIN users approver ON q.approved_by = approver.id
        WHERE q.rfp_document_id = $1
      `;
      const values: any[] = [rfpId];
      let paramIndex = 2;

      if (sectionId) {
        query += ` AND q.section_id = $${paramIndex++}`;
        values.push(sectionId);
      }

      if (status) {
        query += ` AND q.status = $${paramIndex++}`;
        values.push(status);
      }

      query += ` ORDER BY q.section_id NULLS LAST, q.order_index`;

      const result = await client.query(query, values);

      // Get completion stats
      const statsResult = await client.query(
        `SELECT 
           COUNT(*) as total,
           COUNT(*) FILTER (WHERE status = 'pending') as pending,
           COUNT(*) FILTER (WHERE status = 'ai_suggested') as ai_suggested,
           COUNT(*) FILTER (WHERE status = 'answered') as answered,
           COUNT(*) FILTER (WHERE status = 'approved') as approved,
           COUNT(*) FILTER (WHERE status = 'skipped') as skipped
         FROM rfp_questions WHERE rfp_document_id = $1`,
        [rfpId]
      );

      // Get sections
      const sectionsResult = await client.query(
        `SELECT * FROM rfp_sections WHERE rfp_document_id = $1 ORDER BY order_index`,
        [rfpId]
      );

      return NextResponse.json({
        questions: result.rows,
        stats: statsResult.rows[0],
        sections: sectionsResult.rows,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing RFP questions:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Add question to RFP
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rfpId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { 
      section_id,
      question_text, 
      question_type = 'text',
      is_required = true,
      max_length,
      order_index
    } = body;

    if (!question_text) {
      return NextResponse.json({ error: 'question_text is required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      // Get next order index if not provided
      let finalOrderIndex = order_index;
      if (finalOrderIndex === undefined) {
        const orderResult = await client.query(
          `SELECT COALESCE(MAX(order_index), 0) + 1 as next_index 
           FROM rfp_questions WHERE rfp_document_id = $1`,
          [rfpId]
        );
        finalOrderIndex = orderResult.rows[0].next_index;
      }

      // Create question
      const result = await client.query(
        `INSERT INTO rfp_questions 
         (rfp_document_id, section_id, question_text, question_type, is_required, max_length, order_index, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
         RETURNING *`,
        [rfpId, section_id, question_text, question_type, is_required, max_length, finalOrderIndex]
      );

      return NextResponse.json(result.rows[0], { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error adding RFP question:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
