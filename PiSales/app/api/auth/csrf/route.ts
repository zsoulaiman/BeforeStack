import { NextRequest, NextResponse } from 'next/server';
import { generateCSRFToken, checkRateLimit } from '@/lib/security';
import { cookies } from 'next/headers';
import crypto from 'crypto';

/**
 * GET /api/auth/csrf
 * Generate a CSRF token for form protection
 */
export async function GET(request: NextRequest) {
  try {
    // Get client IP for rate limiting
    const forwarded = request.headers.get('x-forwarded-for');
    const clientIP = forwarded?.split(',')[0]?.trim() || 
                     request.headers.get('x-real-ip') || 
                     'unknown';

    // Rate limiting: 30 requests per minute
    const rateLimitResult = checkRateLimit(`csrf:${clientIP}`, {
      maxRequests: 30,
      windowMs: 60000,
      blockDurationMs: 60000,
    });

    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        { error: 'Too many requests' },
        { status: 429 }
      );
    }

    // Get or create session ID from cookie
    const cookieStore = await cookies();
    let sessionId = cookieStore.get('session_id')?.value;
    
    if (!sessionId) {
      sessionId = crypto.randomBytes(32).toString('hex');
    }

    // Generate CSRF token
    const csrfToken = generateCSRFToken(sessionId);

    // Create response with token
    const response = NextResponse.json({ 
      csrfToken,
      expiresIn: 3600, // 1 hour
    });

    // Set session cookie if not exists
    response.cookies.set('session_id', sessionId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 86400, // 24 hours
      path: '/',
    });

    return response;

  } catch (error) {
    console.error('CSRF token generation error:', error);
    return NextResponse.json(
      { error: 'Failed to generate token' },
      { status: 500 }
    );
  }
}
