import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

function getBackendUrl() {
  return process.env.BACKEND_URL || 'http://backend:8000';
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const res = await fetch(`${getBackendUrl()}/api/rfp/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });

    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
      // Extract error message as string
      let errorMessage = 'RFP chat failed';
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
    console.error('Error proxying /api/rfp/chat:', error);
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}
