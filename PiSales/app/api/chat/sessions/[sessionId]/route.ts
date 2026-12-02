import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/auth/middleware';

export const runtime = 'nodejs';

function getBackendUrl(): string {
  return process.env.BACKEND_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:8000' : 'http://backend:8000');
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { sessionId } = await params;
    const body = await request.json();
    const forwarded = { ...(body || {}), user_email: auth.email };

    const res = await fetch(`${getBackendUrl()}/api/chat/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(forwarded),
      cache: 'no-store',
    });

    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : await res.text();

    return NextResponse.json(payload, { status: res.status });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { sessionId } = await params;
    const qs = new URLSearchParams({ user_email: auth.email });

    const res = await fetch(`${getBackendUrl()}/api/chat/sessions/${encodeURIComponent(sessionId)}?${qs.toString()}`, {
      method: 'DELETE',
      cache: 'no-store',
    });

    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : await res.text();

    return NextResponse.json(payload, { status: res.status });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}
