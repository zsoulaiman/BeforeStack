import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

async function ensureTable() {
  await platformPool.query(`
    CREATE TABLE IF NOT EXISTS meeting_notes (
      id SERIAL PRIMARY KEY,
      user_email TEXT NOT NULL,
      project_id INTEGER,
      title VARCHAR(255) NOT NULL DEFAULT 'Untitled Meeting',
      date DATE DEFAULT CURRENT_DATE,
      duration VARCHAR(50) DEFAULT '',
      participants TEXT[] DEFAULT '{}',
      status VARCHAR(20) DEFAULT 'completed',
      transcript TEXT DEFAULT '',
      summary TEXT DEFAULT '',
      action_items TEXT[] DEFAULT '{}',
      key_points TEXT[] DEFAULT '{}',
      meeting_link TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await platformPool.query(`CREATE INDEX IF NOT EXISTS idx_meeting_notes_email ON meeting_notes(user_email)`);
}

// GET - List meeting notes
export async function GET(request: NextRequest) {
  try {
    await ensureTable();
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const projectId = searchParams.get('project_id');

    if (!userEmail) {
      return NextResponse.json({ error: 'user_email required' }, { status: 400 });
    }

    let query = `SELECT * FROM meeting_notes WHERE user_email = $1`;
    const params: any[] = [userEmail];

    if (projectId) {
      query += ` AND project_id = $2`;
      params.push(projectId);
    }

    query += ` ORDER BY created_at DESC`;

    const { rows } = await platformPool.query(query, params);

    // Map DB rows to frontend format
    const meetings = rows.map((r: any) => ({
      id: String(r.id),
      title: r.title,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : '',
      duration: r.duration || '',
      participants: r.participants || [],
      status: r.status || 'completed',
      transcript: r.transcript || '',
      summary: r.summary || '',
      actionItems: r.action_items || [],
      keyPoints: r.key_points || [],
      meetingLink: r.meeting_link || '',
    }));

    return NextResponse.json({ meetings });
  } catch (error) {
    console.error('Meeting notes GET error:', error);
    return NextResponse.json({ meetings: [] });
  }
}

// POST - Create a meeting note
export async function POST(request: NextRequest) {
  try {
    await ensureTable();
    const body = await request.json();
    const {
      user_email, project_id, title, date, duration,
      participants, status, transcript, summary,
      action_items, key_points, meeting_link
    } = body;

    if (!user_email) {
      return NextResponse.json({ error: 'user_email required' }, { status: 400 });
    }

    const { rows } = await platformPool.query(
      `INSERT INTO meeting_notes 
        (user_email, project_id, title, date, duration, participants, status, transcript, summary, action_items, key_points, meeting_link)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        user_email,
        project_id || null,
        title || 'Untitled Meeting',
        date || new Date().toISOString().split('T')[0],
        duration || '',
        participants || [],
        status || 'completed',
        transcript || '',
        summary || '',
        action_items || [],
        key_points || [],
        meeting_link || null,
      ]
    );

    const r = rows[0];
    return NextResponse.json({
      id: String(r.id),
      title: r.title,
      date: r.date ? new Date(r.date).toISOString().split('T')[0] : '',
      duration: r.duration,
      participants: r.participants || [],
      status: r.status,
      transcript: r.transcript,
      summary: r.summary,
      actionItems: r.action_items || [],
      keyPoints: r.key_points || [],
    });
  } catch (error) {
    console.error('Meeting notes POST error:', error);
    return NextResponse.json({ error: 'Failed to create meeting note' }, { status: 500 });
  }
}

// PATCH - Update a meeting note
export async function PATCH(request: NextRequest) {
  try {
    await ensureTable();
    const body = await request.json();
    const { id, title, transcript, summary, action_items, key_points, status } = body;

    if (!id) {
      return NextResponse.json({ error: 'id required' }, { status: 400 });
    }

    const updates: string[] = [];
    const params: any[] = [];
    let idx = 1;

    if (title !== undefined) { updates.push(`title = $${idx++}`); params.push(title); }
    if (transcript !== undefined) { updates.push(`transcript = $${idx++}`); params.push(transcript); }
    if (summary !== undefined) { updates.push(`summary = $${idx++}`); params.push(summary); }
    if (action_items !== undefined) { updates.push(`action_items = $${idx++}`); params.push(action_items); }
    if (key_points !== undefined) { updates.push(`key_points = $${idx++}`); params.push(key_points); }
    if (status !== undefined) { updates.push(`status = $${idx++}`); params.push(status); }
    updates.push(`updated_at = NOW()`);

    params.push(id);

    const { rows } = await platformPool.query(
      `UPDATE meeting_notes SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
      params
    );

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Meeting note not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Meeting notes PATCH error:', error);
    return NextResponse.json({ error: 'Failed to update meeting note' }, { status: 500 });
  }
}

// DELETE - Delete a meeting note
export async function DELETE(request: NextRequest) {
  try {
    await ensureTable();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'id required' }, { status: 400 });
    }

    await platformPool.query(`DELETE FROM meeting_notes WHERE id = $1`, [id]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Meeting notes DELETE error:', error);
    return NextResponse.json({ error: 'Failed to delete meeting note' }, { status: 500 });
  }
}
