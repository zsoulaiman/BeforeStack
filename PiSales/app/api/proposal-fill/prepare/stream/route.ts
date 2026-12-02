import { NextRequest, NextResponse } from "next/server";
import { getAuthBearer, getBackendUrl } from "../../_backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Upload a template (+ optional RFP) -> backend streams the RFP pre-pass (extract/segment/
// summarize) + the final agent context, then a `prepared` event. Proxy the SSE straight through.
export async function POST(request: NextRequest) {
  const auth = await getAuthBearer(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await request.formData();
  const res = await fetch(`${getBackendUrl()}/api/proposal-fill/prepare/stream`, {
    method: "POST",
    headers: { Authorization: `Bearer ${auth.token}` },
    body: form, // forwarded as multipart (boundary set by fetch)
  });

  if (!res.ok || !res.body) {
    const text = await res.text();
    return new NextResponse(text || "prepare stream failed", { status: res.status || 502 });
  }

  return new Response(res.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
