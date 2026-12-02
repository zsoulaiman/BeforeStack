import { NextRequest, NextResponse } from "next/server";
import { getAuthBearer, getBackendUrl } from "../../_backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Download the filled .docx (Word tracked changes) for a run.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ run_id: string }> }
) {
  const auth = await getAuthBearer(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { run_id } = await params;
  const res = await fetch(`${getBackendUrl()}/api/proposal-fill/download/${encodeURIComponent(run_id)}`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  });

  if (!res.ok || !res.body) {
    const text = await res.text();
    return new NextResponse(text || "download failed", { status: res.status || 404 });
  }

  return new Response(res.body, {
    status: 200,
    headers: {
      "Content-Type":
        res.headers.get("content-type") ||
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition":
        res.headers.get("content-disposition") || `attachment; filename="proposal-filled-${run_id}.docx"`,
    },
  });
}
