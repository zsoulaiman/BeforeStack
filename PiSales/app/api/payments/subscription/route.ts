import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

/**
 * GET /api/payments/subscription
 *
 * Returns the current user's active subscription (LemonSqueezy-backed),
 * or { subscription: null } when none exists. This powers the Billing tab
 * with real data instead of placeholder values.
 */
export async function GET(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth?.userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await pool.query(
      `SELECT plan_type, status, monthly_amount, renews_at, ends_at, created_at
       FROM subscriptions
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [auth.userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ subscription: null });
    }
    return NextResponse.json({ subscription: result.rows[0] });
  } catch (error: any) {
    // Table may not exist yet (no checkout has ever completed).
    if (error?.code === '42P01') {
      return NextResponse.json({ subscription: null });
    }
    console.error('Subscription lookup error:', error);
    return NextResponse.json({ error: 'Failed to load subscription' }, { status: 500 });
  }
}
