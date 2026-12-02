import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

// GET /api/alerts - Get alerts for a user
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const unreadOnly = searchParams.get('unread_only') === 'true';
  const limit = Number.parseInt(searchParams.get('limit') || '20');

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  try {
    let query = `SELECT * FROM alerts WHERE user_email = $1`;
    const params: any[] = [userEmail];

    if (unreadOnly) {
      query += ` AND is_read = FALSE`;
    }

    query += ` ORDER BY created_at DESC LIMIT $${params.length + 1}`;
    params.push(limit);

    const result = await platformPool.query(query, params);
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching alerts:', error);
    return NextResponse.json({ error: 'Failed to fetch alerts' }, { status: 500 });
  }
}

// POST /api/alerts - Create a new alert (e.g., for mentions)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      user_email,
      from_user_email,
      from_user_name,
      project_id,
      deal_id,
      alert_type,
      title,
      message,
      entity_type,
      entity_id
    } = body;

    if (!user_email || !alert_type || !title) {
      return NextResponse.json({ error: 'user_email, alert_type, and title are required' }, { status: 400 });
    }

    const result = await platformPool.query(
      `INSERT INTO alerts (user_email, from_user_email, from_user_name, project_id, deal_id, alert_type, title, message, entity_type, entity_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [user_email, from_user_email || null, from_user_name || null, project_id || null, deal_id || null, alert_type, title, message || null, entity_type || null, entity_id || null]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error('Error creating alert:', error);
    return NextResponse.json({ error: 'Failed to create alert' }, { status: 500 });
  }
}

// PATCH /api/alerts - Mark alerts as read
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { alert_ids, user_email, mark_all_read } = body;

    if (!user_email) {
      return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
    }

    if (mark_all_read) {
      await platformPool.query(
        `UPDATE alerts SET is_read = TRUE WHERE user_email = $1 AND is_read = FALSE`,
        [user_email]
      );
    } else if (alert_ids && alert_ids.length > 0) {
      await platformPool.query(
        `UPDATE alerts SET is_read = TRUE WHERE id = ANY($1) AND user_email = $2`,
        [alert_ids, user_email]
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating alerts:', error);
    return NextResponse.json({ error: 'Failed to update alerts' }, { status: 500 });
  }
}
