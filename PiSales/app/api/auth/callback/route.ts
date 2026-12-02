import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const error = searchParams.get('error');

  // Handle authentication errors
  if (error) {
    console.error('Authentication error:', error);
    return NextResponse.redirect(new URL('/auth/signin?error=AuthenticationFailed', request.url));
  }

  // Handle successful authentication
  if (code && state === 'auth_request') {
    // In a real implementation, you would:
    // 1. Exchange the code for tokens
    // 2. Validate the tokens
    // 3. Create a session
    // 4. Store user information

    console.log('Authentication successful, code received:', code);

    // For now, redirect to a success page
    return NextResponse.redirect(new URL('/auth/success', request.url));
  }

  // Fallback redirect
  return NextResponse.redirect(new URL('/auth/signin', request.url));
}