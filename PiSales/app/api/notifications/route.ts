import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

// Ensure notifications table exists
async function ensureTable() {
  await platformPool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      user_email TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      message TEXT,
      type TEXT DEFAULT 'info',
      read BOOLEAN DEFAULT false,
      link TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  // Ensure user_email column exists on pre-existing tables
  await platformPool.query(`
    DO $$ BEGIN
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS user_email TEXT NOT NULL DEFAULT '';
    EXCEPTION WHEN others THEN NULL;
    END $$;
  `);
}

export async function GET(request: NextRequest) {
  try {
    await ensureTable();
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    if (!userEmail) {
      return NextResponse.json({ error: 'user_email required' }, { status: 400 });
    }

    const { rows } = await platformPool.query(
      `SELECT * FROM notifications WHERE user_email = $1 ORDER BY created_at DESC LIMIT 20`,
      [userEmail]
    );

    const unreadCount = rows.filter((r: any) => !r.read).length;

    return NextResponse.json({ notifications: rows, unread_count: unreadCount });
  } catch (error) {
    console.error('Notifications error:', error);
    return NextResponse.json({ notifications: [], unread_count: 0 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureTable();
    const body = await request.json();
    const { user_email, title, message, type = 'info', link } = body;

    if (!user_email || !title) {
      return NextResponse.json({ error: 'user_email and title required' }, { status: 400 });
    }

    const { rows } = await platformPool.query(
      `INSERT INTO notifications (user_email, title, message, type, link) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [user_email, title, message || null, type, link || null]
    );

    return NextResponse.json(rows[0]);
  } catch (error) {
    console.error('Create notification error:', error);
    return NextResponse.json({ error: 'Failed to create notification' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await ensureTable();
    const auth = await getAuthFromRequest(request);
    if (!auth?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const { notification_id, mark_all_read } = body;
    // Identity comes from the verified session, never from the request body.
    const user_email = auth.email;

    if (mark_all_read) {
      await platformPool.query(
        `UPDATE notifications SET read = true WHERE user_email = $1`,
        [user_email]
      );
      return NextResponse.json({ success: true });
    }

    if (notification_id) {
      await platformPool.query(
        `UPDATE notifications SET read = true WHERE id = $1 AND user_email = $2`,
        [notification_id, user_email]
      );
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'notification_id or mark_all_read required' }, { status: 400 });
  } catch (error) {
    console.error('Update notification error:', error);
    return NextResponse.json({ error: 'Failed to update notification' }, { status: 500 });
  }
}
