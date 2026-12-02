/**
 * Project Q&A Persistence API
 * GET /api/projects/[id]/qa - Load saved Q&A sections for a project
 * PUT /api/projects/[id]/qa - Save (upsert) Q&A sections for a project
 *
 * The Q&A page previously kept answers only in component state (lost on
 * reload). This stores the full sections array as JSONB so other features
 * (e.g. Proposal Preparation context sources) can consume answered Q&A.
 */

import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

export const runtime = 'nodejs';

function getDb(platform: string | null) {
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

async function ensureTable(db: any) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS project_qa (
      project_id INTEGER PRIMARY KEY,
      qa_sections JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_by VARCHAR(255),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const projectId = Number(id);
    if (!Number.isFinite(projectId)) {
      return NextResponse.json({ error: 'Invalid project id' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const db = getDb(searchParams.get('platform'));
    await ensureTable(db);

    const result = await db.query(
      `SELECT qa_sections, updated_by, updated_at FROM project_qa WHERE project_id = $1`,
      [projectId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ qa_sections: null });
    }

    return NextResponse.json({
      qa_sections: result.rows[0].qa_sections,
      updated_by: result.rows[0].updated_by,
      updated_at: result.rows[0].updated_at,
    });
  } catch (error: any) {
    console.error('Project Q&A GET error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const projectId = Number(id);
    if (!Number.isFinite(projectId)) {
      return NextResponse.json({ error: 'Invalid project id' }, { status: 400 });
    }

    const body = await request.json();
    const sections = body?.qa_sections;
    if (!Array.isArray(sections)) {
      return NextResponse.json({ error: 'qa_sections must be an array' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const db = getDb(searchParams.get('platform'));
    await ensureTable(db);

    await db.query(
      `INSERT INTO project_qa (project_id, qa_sections, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, NOW())
       ON CONFLICT (project_id)
       DO UPDATE SET qa_sections = $2::jsonb, updated_by = $3, updated_at = NOW()`,
      [projectId, JSON.stringify(sections), auth.email]
    );

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Project Q&A PUT error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
