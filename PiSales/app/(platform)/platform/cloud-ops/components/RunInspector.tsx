"use client";

import { X, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchAgentRun } from "@/lib/agents/client";
import { specialistMeta } from "./SpecialistBadge";

export function RunInspector({ runId, onClose }: { runId: string; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchAgentRun(runId)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="relative w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-5 py-3">
          <div>
            <div className="text-xs uppercase tracking-wide text-gray-500">Run inspector</div>
            <div className="font-mono text-sm text-gray-800">{runId}</div>
          </div>
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-gray-100" aria-label="Close">
            <X className="h-4 w-4 text-gray-600" />
          </button>
        </div>
        <div className="p-5">
          {loading && <div className="text-sm text-gray-500">Loading run…</div>}
          {error && (
            <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              <p className="font-medium">Failed to load run</p>
              <p className="text-xs">{error}</p>
            </div>
          )}
          {data && (
            <div className="space-y-5">
              <section>
                <h3 className="mb-2 text-sm font-semibold text-gray-700">Route decision</h3>
                <pre className="overflow-x-auto rounded-md bg-gray-50 p-3 text-xs leading-relaxed">
                  {JSON.stringify(data.route_decision, null, 2)}
                </pre>
              </section>
              <section>
                <h3 className="mb-2 text-sm font-semibold text-gray-700">Specialists</h3>
                <div className="space-y-3">
                  {(data.specialist_invocations || []).map((inv: any) => {
                    const meta = specialistMeta(inv.specialist_id);
                    const Icon = meta.icon;
                    return (
                      <div key={inv.id} className="rounded-lg border border-gray-200 p-3">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.color}`}>
                            <Icon className="h-3 w-3" /> {meta.short}
                          </span>
                          <span className="text-xs text-gray-500">{inv.status}</span>
                          <span className="ml-auto text-xs text-gray-500">{inv.duration_ms ?? 0}ms</span>
                        </div>
                        <div className="mt-2 whitespace-pre-wrap text-xs text-gray-700">{inv.response || "_(no text)_"}</div>
                        {Array.isArray(inv.tools_used) && inv.tools_used.length > 0 && (
                          <div className="mt-2 text-[11px] text-gray-500">
                            Tools: {inv.tools_used.map((t: any) => `${t.tool} (${t.latency_ms}ms)`).join(", ")}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
              <section className="grid grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg border border-gray-200 p-3">
                  <div className="text-gray-500">Total ms</div>
                  <div className="text-base font-semibold">{data.total_ms}</div>
                </div>
                <div className="rounded-lg border border-gray-200 p-3">
                  <div className="text-gray-500">Cost (USD)</div>
                  <div className="text-base font-semibold">${Number(data.total_cost_usd || 0).toFixed(4)}</div>
                </div>
              </section>
              <a
                href={`/api/agents/runs/${encodeURIComponent(runId)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
              >
                Raw audit JSON <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
