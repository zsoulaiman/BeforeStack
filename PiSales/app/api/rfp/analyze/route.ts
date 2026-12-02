import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

function getBackendUrl() {
  // In Docker, backend is reachable via service name `backend`
  return process.env.BACKEND_URL || 'http://backend:8000';
}

export async function POST(request: NextRequest) {
  try {
    const incoming = await request.formData();

    const file = incoming.get('file');
    const userEmail = incoming.get('user_email');

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'file is required' }, { status: 400 });
    }

    const formData = new FormData();
    formData.append('file', file, file.name);
    if (typeof userEmail === 'string' && userEmail.trim()) {
      formData.append('user_email', userEmail);
    }

    const res = await fetch(`${getBackendUrl()}/api/rfp/analyze`, {
      method: 'POST',
      body: formData,
      // Avoid caching by proxies
      cache: 'no-store',
    });

    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
      // Extract error message as string
      let errorMessage = 'RFP analysis failed';
      if (typeof payload === 'string') {
        errorMessage = payload;
      } else if (payload?.detail) {
        errorMessage = typeof payload.detail === 'string' ? payload.detail : JSON.stringify(payload.detail);
      } else if (payload?.error) {
        errorMessage = typeof payload.error === 'string' ? payload.error : JSON.stringify(payload.error);
      }
      
      return NextResponse.json(
        {
          error: errorMessage,
          detail: errorMessage,
        },
        { status: res.status }
      );
    }

    return NextResponse.json(payload);
  } catch (error: any) {
    console.error('Error proxying /api/rfp/analyze:', error);
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}
