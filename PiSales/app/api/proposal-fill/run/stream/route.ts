import { NextRequest, NextResponse } from "next/server";
import { getAuthBearer, getBackendUrl } from "../../_backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Run the agent; proxy the backend SSE stream straight through to the browser.
export async function POST(request: NextRequest) {
  const auth = await getAuthBearer(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const inForm = await request.formData();
  const params = new URLSearchParams();
  inForm.forEach((v, k) => {
    if (typeof v === "string") params.append(k, v);
  });

  const res = await fetch(`${getBackendUrl()}/api/proposal-fill/run/stream`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${auth.token}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params,
  });

  if (!res.ok || !res.body) {
    const text = await res.text();
    return new NextResponse(text || "stream failed", { status: res.status || 502 });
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
