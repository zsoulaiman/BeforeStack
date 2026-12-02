import { NextRequest, NextResponse } from "next/server";
import { getAuthBearer, getBackendUrl } from "../../_backend";

export const runtime = "nodejs";
// Streaming requires the response to remain open — disable Next's edge cache.
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await getAuthBearer(request);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.text();
  const upstream = await fetch(`${getBackendUrl()}/api/agents/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      Authorization: `Bearer ${auth.token}`,
    },
    body,
    // No timeout — SSE may run for many seconds.
  });

  if (!upstream.ok || !upstream.body) {
    const errBody = await upstream.text().catch(() => "");
    return NextResponse.json(
      { error: `Upstream multi-agent stream failed: ${upstream.status}`, detail: errBody.slice(0, 500) },
      { status: upstream.status || 502 },
    );
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
