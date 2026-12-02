/**
 * Canvas Presence API
 * GET    /api/canvas/presence?architecture_id=xxx - List active users on canvas
 * POST   /api/canvas/presence - Update/upsert user presence (heartbeat)
 * DELETE /api/canvas/presence - Remove user presence (leave canvas)
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

// Users are considered "active" if seen in the last 30 seconds
const PRESENCE_TIMEOUT_SECONDS = 30;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const architectureId = searchParams.get('architecture_id');

  if (!architectureId) {
    return NextResponse.json({ error: 'architecture_id required' }, { status: 400 });
  }

  try {
    // Clean up stale presence entries (older than timeout)
    await platformPool.query(
      `DELETE FROM canvas_presence WHERE last_seen < NOW() - INTERVAL '${PRESENCE_TIMEOUT_SECONDS} seconds'`
    );

    const result = await platformPool.query(
      `SELECT * FROM canvas_presence WHERE architecture_id = $1 ORDER BY last_seen DESC`,
      [architectureId]
    );
    return NextResponse.json({ users: result.rows });
  } catch (error: any) {
    console.error('Error fetching canvas presence:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { architecture_id, user_email, user_name, cursor_x, cursor_y, color } = body;

    if (!architecture_id || !user_email) {
      return NextResponse.json({ error: 'architecture_id and user_email required' }, { status: 400 });
    }

    // Upsert presence
    const result = await platformPool.query(
      `INSERT INTO canvas_presence (architecture_id, user_email, user_name, cursor_x, cursor_y, color, last_seen)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (architecture_id, user_email) 
       DO UPDATE SET cursor_x = $4, cursor_y = $5, last_seen = NOW(), user_name = COALESCE($3, canvas_presence.user_name)
       RETURNING *`,
      [architecture_id, user_email, user_name || user_email.split('@')[0], cursor_x || 0, cursor_y || 0, color || '#3B82F6']
    );

    return NextResponse.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error updating canvas presence:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const architectureId = searchParams.get('architecture_id');
  const userEmail = searchParams.get('user_email');

  if (!architectureId || !userEmail) {
    return NextResponse.json({ error: 'architecture_id and user_email required' }, { status: 400 });
  }

  try {
    await platformPool.query(
      'DELETE FROM canvas_presence WHERE architecture_id = $1 AND user_email = $2',
      [architectureId, userEmail]
    );
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error removing canvas presence:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
