import { NextRequest, NextResponse } from "next/server";
import { getAuthBearer, getBackendUrl } from "../_backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Upload a template (+ RFP) -> backend builds the RFP index + extracts placeholders.
export async function POST(request: NextRequest) {
  const auth = await getAuthBearer(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await request.formData();
  const res = await fetch(`${getBackendUrl()}/api/proposal-fill/prepare`, {
    method: "POST",
    headers: { Authorization: `Bearer ${auth.token}` },
    body: form, // forwarded as multipart (boundary set by fetch)
  });

  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
  });
}
