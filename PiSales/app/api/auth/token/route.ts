import { NextRequest, NextResponse } from 'next/server';
import { generateToken } from '@/lib/auth/jwt';
import { getAuthFromRequest } from '@/lib/auth/middleware';

/**
 * GET /api/auth/token
 *
 * Re-mints a JWT from the httpOnly session cookie so client components that
 * must call the Python backend directly (cross-origin in dev) can attach a
 * Bearer header without persisting the token in localStorage (XSS-stealable).
 */
export async function GET(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const token = generateToken({
    userId: auth.userId,
    email: auth.email,
    tenantId: auth.tenantId ?? null,
    role: auth.role ?? null,
  });
  return NextResponse.json({ token });
}
