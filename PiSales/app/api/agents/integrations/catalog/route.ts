import { NextRequest, NextResponse } from "next/server";
import { getAuthBearer, getBackendUrl } from "../../_backend";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await getAuthBearer(request);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const upstream = await fetch(`${getBackendUrl()}/api/agents/integrations/catalog`, {
    headers: { Authorization: `Bearer ${auth.token}` },
    cache: "no-store",
  });
  const body = await upstream.text();
  return new NextResponse(body, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("content-type") || "application/json" },
  });
}
