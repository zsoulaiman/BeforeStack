import { NextRequest, NextResponse } from 'next/server';
import { getAuthFromRequest } from '@/lib/auth/middleware';

export const runtime = 'nodejs';

function getBackendUrl(): string {
  return (
    process.env.BACKEND_URL ||
    (process.env.NODE_ENV === 'development' ? 'http://localhost:8000' : 'http://backend:8000')
  );
}

/**
 * Proxy for Diana's AI Terraform generation.
 *
 * Forwards the live architecture ({nodes, edges, options}) to the Python
 * backend, which asks Diana to emit broad, multi-cloud, best-practice HCL for
 * ANY GCP/AWS/Azure service (with a deterministic fallback). The architecture
 * canvas remains the source of truth.
 */
export async function POST(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();

    const res = await fetch(`${getBackendUrl()}/api/architecture/terraform/ai-generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
      cache: 'no-store',
    });

    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await res.json()
      : await res.text();

    return NextResponse.json(payload, { status: res.status });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Terraform generation failed' },
      { status: 500 },
    );
  }
}
