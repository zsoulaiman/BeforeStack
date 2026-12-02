import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

// GET - List documents for a deal
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const dealId = searchParams.get('deal_id');
  const userEmail = searchParams.get('user_email');

  if (!dealId || !userEmail) {
    return NextResponse.json({ error: 'deal_id and user_email are required' }, { status: 400 });
  }

  try {
    const result = await platformPool.query(
      `SELECT id, deal_id, name, type, file_url as url, file_size, analysis, created_at FROM deal_documents WHERE deal_id = $1 ORDER BY created_at DESC`,
      [dealId]
    );
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching deal documents:', error);
    return NextResponse.json({ error: 'Failed to fetch documents' }, { status: 500 });
  }
}

// POST - Add a document to a deal
export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const dealId = searchParams.get('deal_id');
  const userEmail = searchParams.get('user_email');

  if (!dealId || !userEmail) {
    return NextResponse.json({ error: 'deal_id and user_email are required' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const { name, type, url, analysis } = body;

    if (!name || !url) {
      return NextResponse.json({ error: 'Document name and url are required' }, { status: 400 });
    }

    const result = await platformPool.query(
      `INSERT INTO deal_documents (deal_id, name, type, file_url, analysis)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, deal_id, name, type, file_url as url, file_size, analysis, created_at`,
      [dealId, name, type || 'file', url, analysis || null]
    );

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error('Error creating deal document:', error);
    return NextResponse.json({ error: 'Failed to create document' }, { status: 500 });
  }
}

// DELETE - Remove a document from a deal
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get('document_id');
  const userEmail = searchParams.get('user_email');

  if (!documentId || !userEmail) {
    return NextResponse.json({ error: 'document_id and user_email are required' }, { status: 400 });
  }

  try {
    await platformPool.query(
      `DELETE FROM deal_documents WHERE id = $1`,
      [documentId]
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting deal document:', error);
    return NextResponse.json({ error: 'Failed to delete document' }, { status: 500 });
  }
}
