import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

// GET /api/users/check?email=xxx - Check if user exists and return their info
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const email = searchParams.get('email');

    if (!email) {
      return NextResponse.json({ error: 'email is required' }, { status: 400 });
    }

    const result = await pool.query(
      `SELECT id, email, name FROM users WHERE email = $1`,
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ exists: false, message: 'User does not exist' });
    }

    const user = result.rows[0];
    return NextResponse.json({
      exists: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name || user.email.split('@')[0], // Fallback to email prefix if no name
      }
    });
  } catch (error: any) {
    console.error('Error checking user:', error);
    return NextResponse.json({ error: 'Failed to check user' }, { status: 500 });
  }
}
