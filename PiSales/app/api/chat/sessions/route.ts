import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/auth/middleware';

export const runtime = 'nodejs';

function getBackendUrl(): string {
  return process.env.BACKEND_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:8000' : 'http://backend:8000');
}

export async function GET(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    console.error('[SESSIONS API] Unauthorized - no auth');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('project_id');
    const platform = searchParams.get('platform') || 'custom_platform';
    console.log(`[SESSIONS API] Fetching sessions for user=${auth.email}, project=${projectId}, platform=${platform}`);

    // For public_diana, project_id is not required
    // For other platforms, require project_id for proper isolation
    if (!projectId && platform !== 'public_diana') {
      console.warn('[SESSIONS API] No project_id provided, returning empty');
      return NextResponse.json([]);
    }

    const qs = new URLSearchParams({ user_email: auth.email });
    if (projectId) {
      qs.set('project_id', projectId);
    }
    qs.set('platform', platform);
    const backendUrl = `${getBackendUrl()}/api/chat/sessions?${qs.toString()}`;
    console.log(`[SESSIONS API] Calling backend: ${backendUrl}`);

    const res = await fetch(backendUrl, {
      method: 'GET',
      cache: 'no-store',
    });

    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : await res.text();
    console.log(`[SESSIONS API] Backend response status=${res.status}, sessions count=${Array.isArray(payload) ? payload.length : 'N/A'}`);

    return NextResponse.json(payload, { status: res.status });
  } catch (error: any) {
    console.error('[SESSIONS API] Error:', error);
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}
