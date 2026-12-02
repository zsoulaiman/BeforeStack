import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { hashVerificationToken, checkRateLimit, constantTimeDelay, generateVerificationToken } from '@/lib/security';
import { sendVerificationEmail } from '@/lib/email';

/**
 * GET /api/auth/verify-email?token=xxx
 * Verify user's email address using the token sent via email
 */
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    // Get client IP for rate limiting
    const forwarded = request.headers.get('x-forwarded-for');
    const clientIP = forwarded?.split(',')[0]?.trim() || 
                     request.headers.get('x-real-ip') || 
                     'unknown';

    // Rate limiting: 10 requests per minute per IP
    const rateLimitResult = checkRateLimit(`verify-email:${clientIP}`, {
      maxRequests: 10,
      windowMs: 60000,
      blockDurationMs: 300000,
    });

    if (!rateLimitResult.allowed) {
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { error: 'Too many verification attempts. Please try again later.' },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');

    if (!token) {
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { error: 'Verification token is required' },
        { status: 400 }
      );
    }

    // Hash the token to compare with stored hash
    const tokenHash = hashVerificationToken(token);

    // Find user with matching token that hasn't expired
    const result = await pool.query(
      `SELECT id, email, email_verified, email_verification_expires 
       FROM users 
       WHERE email_verification_token = $1`,
      [tokenHash]
    );

    // Always take same time regardless of result (timing attack prevention)
    await constantTimeDelay(50, 100);

    if (result.rows.length === 0) {
      // Ensure minimum response time
      const elapsedTime = Date.now() - startTime;
      if (elapsedTime < 300) {
        await new Promise(resolve => setTimeout(resolve, 300 - elapsedTime));
      }
      
      return NextResponse.json(
        { error: 'Invalid or expired verification link' },
        { status: 400 }
      );
    }

    const user = result.rows[0];

    // Check if already verified
    if (user.email_verified) {
      return NextResponse.json(
        { message: 'Email already verified', alreadyVerified: true },
        { status: 200 }
      );
    }

    // Check if token has expired
    if (new Date(user.email_verification_expires) < new Date()) {
      return NextResponse.json(
        { error: 'Verification link has expired. Please request a new one.' },
        { status: 400 }
      );
    }

    // Update user as verified and clear verification token
    await pool.query(
      `UPDATE users 
       SET email_verified = true, 
           email_verification_token = NULL, 
           email_verification_expires = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [user.id]
    );

    console.log(`Email verified for user ${user.email}`);

    // Ensure minimum response time
    const elapsedTime = Date.now() - startTime;
    if (elapsedTime < 300) {
      await new Promise(resolve => setTimeout(resolve, 300 - elapsedTime));
    }

    return NextResponse.json(
      { 
        message: 'Email verified successfully',
        verified: true,
      },
      { status: 200 }
    );

  } catch (error) {
    console.error('Email verification error:', error);
    
    // Ensure minimum response time even on errors
    const elapsedTime = Date.now() - startTime;
    if (elapsedTime < 300) {
      await new Promise(resolve => setTimeout(resolve, 300 - elapsedTime));
    }
    
    return NextResponse.json(
      { error: 'An error occurred during verification' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/auth/verify-email
 * Resend verification email
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    // Get client IP for rate limiting
    const forwarded = request.headers.get('x-forwarded-for');
    const clientIP = forwarded?.split(',')[0]?.trim() || 
                     request.headers.get('x-real-ip') || 
                     'unknown';

    // Strict rate limiting for resend: 3 requests per 10 minutes
    const rateLimitResult = checkRateLimit(`resend-verify:${clientIP}`, {
      maxRequests: 3,
      windowMs: 600000, // 10 minutes
      blockDurationMs: 1800000, // 30 minutes block
    });

    if (!rateLimitResult.allowed) {
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        { status: 429 }
      );
    }

    const { email } = await request.json();

    if (!email) {
      await constantTimeDelay(100, 200);
      return NextResponse.json(
        { error: 'Email is required' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Find user (always take same time to prevent enumeration)
    const result = await pool.query(
      `SELECT id, email, name, email_verified FROM users WHERE email = $1`,
      [normalizedEmail]
    );

    // Generate new token
    const verificationData = generateVerificationToken();

    // Always perform token generation to maintain constant time
    await constantTimeDelay(50, 100);

    // Generic success response regardless of whether user exists
    // This prevents email enumeration attacks
    const successResponse = {
      message: 'If an account exists with this email, a verification link will be sent.',
    };

    if (result.rows.length === 0) {
      // User doesn't exist - return success anyway
      const elapsedTime = Date.now() - startTime;
      if (elapsedTime < 500) {
        await new Promise(resolve => setTimeout(resolve, 500 - elapsedTime));
      }
      return NextResponse.json(successResponse, { status: 200 });
    }

    const user = result.rows[0];

    if (user.email_verified) {
      // Already verified - return success anyway
      const elapsedTime = Date.now() - startTime;
      if (elapsedTime < 500) {
        await new Promise(resolve => setTimeout(resolve, 500 - elapsedTime));
      }
      return NextResponse.json(successResponse, { status: 200 });
    }

    // Update user with new verification token
    await pool.query(
      `UPDATE users 
       SET email_verification_token = $1,
           email_verification_expires = $2,
           updated_at = NOW()
       WHERE id = $3`,
      [verificationData.hash, verificationData.expiresAt, user.id]
    );

    // Send verification email
    const emailSent = await sendVerificationEmail(user.email, user.name || 'User', verificationData.token);
    if (!emailSent) {
      console.warn(`Failed to send verification email to ${user.email}`);
    } else {
      console.log(`Verification email resent to ${user.email}`);
    }

    // Ensure minimum response time
    const elapsedTime = Date.now() - startTime;
    if (elapsedTime < 500) {
      await new Promise(resolve => setTimeout(resolve, 500 - elapsedTime));
    }

    return NextResponse.json(successResponse, { status: 200 });

  } catch (error) {
    console.error('Resend verification error:', error);
    
    const elapsedTime = Date.now() - startTime;
    if (elapsedTime < 500) {
      await new Promise(resolve => setTimeout(resolve, 500 - elapsedTime));
    }
    
    return NextResponse.json(
      { error: 'An error occurred. Please try again later.' },
      { status: 500 }
    );
  }
}
