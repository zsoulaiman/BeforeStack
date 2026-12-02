import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

// GET - Check user's remaining credits
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('user_id');
    const email = searchParams.get('email');

    if (!userId && !email) {
      return NextResponse.json(
        { error: 'user_id or email is required' },
        { status: 400 }
      );
    }

    const query = userId 
      ? 'SELECT id, email, diana_credits, diana_credits_used, subscription_status FROM users WHERE id = $1'
      : 'SELECT id, email, diana_credits, diana_credits_used, subscription_status FROM users WHERE email = $1';
    
    const result = await pool.query(query, [userId || email]);

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    const user = result.rows[0];
    const isUnlimited = user.subscription_status === 'paid' || user.subscription_status === 'enterprise';

    return NextResponse.json({
      user_id: user.id,
      email: user.email,
      credits_remaining: isUnlimited ? -1 : (user.diana_credits || 0),
      credits_used: user.diana_credits_used || 0,
      subscription_status: user.subscription_status || 'free',
      is_unlimited: isUnlimited,
      can_use_diana: isUnlimited || (user.diana_credits || 0) > 0,
    });
  } catch (error) {
    console.error('Credits check error:', error);
    return NextResponse.json(
      { error: 'Failed to check credits' },
      { status: 500 }
    );
  }
}

// POST - Use a credit (decrement)
export async function POST(request: NextRequest) {
  try {
    const { user_id, email, action_type = 'chat' } = await request.json();

    if (!user_id && !email) {
      return NextResponse.json(
        { error: 'user_id or email is required' },
        { status: 400 }
      );
    }

    // First get user ID if email provided
    let actualUserId = user_id;
    if (!actualUserId && email) {
      const userResult = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
      if (userResult.rows.length === 0) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        );
      }
      actualUserId = userResult.rows[0].id;
    }

    // Get current credits and subscription status
    const userResult = await pool.query(
      'SELECT diana_credits, subscription_status FROM users WHERE id = $1',
      [actualUserId]
    );

    if (userResult.rows.length === 0) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    const user = userResult.rows[0];
    const isUnlimited = user.subscription_status === 'paid' || user.subscription_status === 'enterprise';

    // Check if user can use Diana
    if (!isUnlimited && (user.diana_credits || 0) <= 0) {
      return NextResponse.json({
        success: false,
        credits_remaining: 0,
        message: 'No credits remaining. Please upgrade to continue using Diana.',
        requires_payment: true,
      }, { status: 402 }); // 402 Payment Required
    }

    // Decrement credits if not unlimited
    if (!isUnlimited) {
      await pool.query(
        'UPDATE users SET diana_credits = diana_credits - 1, diana_credits_used = diana_credits_used + 1 WHERE id = $1',
        [actualUserId]
      );
    }

    // Log usage
    try {
      await pool.query(
        'INSERT INTO diana_usage_log (user_id, action_type, credits_used) VALUES ($1, $2, $3)',
        [actualUserId, action_type, isUnlimited ? 0 : 1]
      );
    } catch (logError) {
      // Log error but don't fail the request - table might not exist yet
      console.warn('Failed to log Diana usage:', logError);
    }

    // Get updated credits
    const updatedResult = await pool.query(
      'SELECT diana_credits FROM users WHERE id = $1',
      [actualUserId]
    );

    return NextResponse.json({
      success: true,
      credits_remaining: isUnlimited ? -1 : (updatedResult.rows[0]?.diana_credits || 0),
      is_unlimited: isUnlimited,
      message: isUnlimited ? 'Unlimited credits' : 'Credit used successfully',
    });
  } catch (error) {
    console.error('Use credit error:', error);
    return NextResponse.json(
      { error: 'Failed to use credit' },
      { status: 500 }
    );
  }
}
