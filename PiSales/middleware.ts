import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { getJwtSecretString } from '@/lib/auth/jwt-secret';

// Routes that require authentication
const PROTECTED_ROUTES = [
  '/platform',
  '/enterprise-platform',
];

// API routes that are reachable without a session.
// Webhooks verify their own HMAC signatures; auth routes mint the session.
const PUBLIC_API_PREFIXES = [
  '/api/auth/',
  '/api/payments/webhook',
  '/api/voice/skribby-webhook',
  '/api/voice/recall-webhook',
];

function getJwtSecretBytes(): Uint8Array {
  return new TextEncoder().encode(getJwtSecretString());
}

interface SessionPayload {
  email?: string;
  role?: string;
}

async function getSession(request: NextRequest): Promise<SessionPayload | null> {
  const authHeader = request.headers.get('Authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
  const token = bearer || request.cookies.get('pisales_token')?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), { algorithms: ['HS256'] });
    return payload as SessionPayload;
  } catch {
    return null;
  }
}

// Roles allowed to act on behalf of other users (team dashboards, admin views).
const PRIVILEGED_ROLES = new Set(['owner', 'admin', 'manager', 'ceo']);

// --- Brute-force protection for credential endpoints -----------------------
// Fixed-window, per-IP. When Upstash Redis REST is configured the limit is
// enforced globally (works across instances on the Edge runtime); otherwise it
// degrades gracefully to a per-instance in-memory window.
const RATE_LIMITED_PATHS = ['/api/auth/login', '/api/auth/register', '/api/auth/forgot-password'];
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

// Distributed limiter — created once if Upstash env vars are present.
const upstashLimiter =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Ratelimit({
        redis: Redis.fromEnv(),
        limiter: Ratelimit.fixedWindow(RATE_LIMIT_MAX, '60 s'),
        prefix: 'pisales:ratelimit',
      })
    : null;

function clientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  );
}

function isRateLimitedInMemory(key: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    // Opportunistic cleanup keeps the map bounded.
    if (rateBuckets.size > 10_000) rateBuckets.clear();
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

async function isRateLimited(request: NextRequest, pathname: string): Promise<boolean> {
  if (!RATE_LIMITED_PATHS.includes(pathname)) return false;
  const key = `${clientIp(request)}:${pathname}`;

  if (upstashLimiter) {
    try {
      const { success } = await upstashLimiter.limit(key);
      return !success;
    } catch {
      // If Redis is unreachable, fail open to in-memory rather than locking users out.
      return isRateLimitedInMemory(key);
    }
  }
  return isRateLimitedInMemory(key);
}

// Routes that should redirect to platform if already authenticated
const AUTH_ROUTES = [
  '/auth/signin',
  '/auth/signup',
  '/login',
  '/signup',
  '/signin',
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip middleware for static files
  if (pathname.startsWith('/_next') || (!pathname.startsWith('/api') && pathname.includes('.'))) {
    return NextResponse.next();
  }

  // API routes: require a verified JWT unless explicitly public.
  if (pathname.startsWith('/api')) {
    if (await isRateLimited(request, pathname)) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }
    const isPublic = PUBLIC_API_PREFIXES.some(
      prefix => pathname === prefix || pathname === prefix.replace(/\/$/, '') || pathname.startsWith(prefix)
    );
    if (isPublic) {
      return NextResponse.next();
    }
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Block impersonation via ?user_email= unless the caller is privileged.
    const requestedEmail = request.nextUrl.searchParams.get('user_email');
    if (
      requestedEmail &&
      session.email &&
      requestedEmail.toLowerCase() !== session.email.toLowerCase() &&
      !PRIVILEGED_ROLES.has((session.role || '').toLowerCase())
    ) {
      return NextResponse.json({ error: 'Forbidden: user_email does not match session' }, { status: 403 });
    }
    return NextResponse.next();
  }

  // Check for authentication token
  const token = request.cookies.get('pisales_token')?.value;
  const isAuthenticated = !!token;

  // Check if route is protected
  const isProtectedRoute = PROTECTED_ROUTES.some(route => 
    pathname === route || pathname.startsWith(`${route}/`)
  );

  // Check if route is an auth route (signin/signup)
  const isAuthRoute = AUTH_ROUTES.some(route => 
    pathname === route || pathname.startsWith(`${route}/`)
  );

  // If trying to access protected route without authentication
  if (isProtectedRoute && !isAuthenticated) {
    const loginUrl = new URL('/login', request.url);
    const platform = pathname.startsWith('/enterprise-platform') ? 'enterprise_platform' : 'custom_platform';
    loginUrl.searchParams.set('platform', platform);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // If authenticated user tries to access auth routes, redirect to platform
  if (isAuthRoute && isAuthenticated) {
    return NextResponse.redirect(new URL('/platform', request.url));
  }

  return NextResponse.next();
}

// Configure which routes the middleware should run on
export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
