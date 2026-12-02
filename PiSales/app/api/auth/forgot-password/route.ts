import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

// POST /api/auth/forgot-password - Request password reset
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Check if user exists
    const userResult = await pool.query(
      'SELECT id, email, name FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    // Always return success to prevent email enumeration
    // In production, you would send an actual email here
    if (userResult.rows.length > 0) {
      // User exists - in production, generate a reset token and send email
      console.log(`Password reset requested for: ${email}`);
      
      // TODO: Implement actual email sending
      // const resetToken = generateResetToken();
      // await saveResetToken(userResult.rows[0].id, resetToken);
      // await sendResetEmail(email, resetToken);
    }

    // Always return success to prevent email enumeration attacks
    return NextResponse.json({ 
      success: true, 
      message: 'If an account exists with this email, a reset link will be sent.' 
    });

  } catch (error) {
    console.error('Error in forgot-password:', error);
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}
