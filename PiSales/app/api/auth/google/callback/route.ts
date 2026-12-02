import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { generateToken } from '@/lib/auth/jwt';

const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:8088/api/auth/google/callback';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const error = searchParams.get('error');

  // Parse state to get redirect destination
  let redirectTo = '/diana';
  if (state) {
    try {
      const stateData = JSON.parse(Buffer.from(state, 'base64').toString());
      redirectTo = stateData.redirect || '/diana';
    } catch (e) {
      console.warn('Failed to parse OAuth state:', e);
    }
  }

  if (error) {
    console.error('Google OAuth error:', error);
    return NextResponse.redirect(new URL(`/login?error=oauth_error`, request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/login?error=no_code', request.url));
  }

  try {
    // Exchange code for tokens
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        code: code,
        grant_type: 'authorization_code',
        redirect_uri: GOOGLE_REDIRECT_URI,
      }),
    });

    const tokens = await tokenResponse.json();

    if (!tokenResponse.ok) {
      console.error('Token exchange error:', tokens);
      return NextResponse.redirect(new URL('/login?error=token_error', request.url));
    }

    // Get user info from Google
    const userResponse = await fetch(`https://www.googleapis.com/oauth2/v2/userinfo?access_token=${tokens.access_token}`);
    const googleUser = await userResponse.json();

    if (!userResponse.ok) {
      console.error('User info error:', googleUser);
      return NextResponse.redirect(new URL('/login?error=userinfo_error', request.url));
    }

    // Check if user exists in database
    const userResult = await pool.query(
      'SELECT id, email, name, diana_credits, subscription_status, google_id FROM users WHERE email = $1',
      [googleUser.email]
    );

    let user;
    let isNewUser = false;

    if (userResult.rows.length === 0) {
      // Create new user with 10 free credits
      const insertResult = await pool.query(
        `INSERT INTO users (email, name, profile_picture, diana_credits, diana_credits_used, subscription_status, google_id)
         VALUES ($1, $2, $3, 10, 0, 'free', $4)
         RETURNING id, email, name, diana_credits, subscription_status`,
        [googleUser.email, googleUser.name, googleUser.picture, googleUser.id]
      );
      user = insertResult.rows[0];
      isNewUser = true;
      console.log(`Created new user via Google OAuth: ${googleUser.email} with 10 free credits`);
    } else {
      user = userResult.rows[0];
      
      // Update google_id if not set and update last login
      if (!user.google_id) {
        await pool.query('UPDATE users SET last_login = NOW(), google_id = $1, profile_picture = COALESCE(profile_picture, $2) WHERE id = $3', 
          [googleUser.id, googleUser.picture, user.id]);
      } else {
        // Just update last login
        await pool.query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]);
      }
    }

    // Generate JWT token
    const token = generateToken({
      userId: user.id.toString(),
      email: user.email,
      tenantId: null,
      role: null,
    });

    // Create user data for client
    const userData = {
      id: user.id,
      email: user.email,
      name: user.name || googleUser.name,
      profile_picture_url: googleUser.picture,
      diana_credits: user.diana_credits,
      subscription_status: user.subscription_status,
      created_at: new Date().toISOString(),
    };

    // Redirect to success page with data in cookie
    const response = NextResponse.redirect(new URL(`/auth/oauth-success?redirect=${encodeURIComponent(redirectTo)}&new_user=${isNewUser}`, request.url));

    // Set auth token cookie
    const isSecure = process.env.COOKIE_SECURE === 'false' ? false : process.env.NODE_ENV === 'production';
    response.cookies.set('pisales_token', token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: '/',
    });

    // Set user data in a cookie that the client can read
    response.cookies.set('pisales_user', JSON.stringify(userData), {
      httpOnly: false,
      maxAge: 60, // 1 minute, just to transfer data to localStorage
      path: '/',
    });

    return response;
  } catch (error) {
    console.error('OAuth callback error:', error);
    return NextResponse.redirect(new URL('/login?error=callback_error', request.url));
  }
}