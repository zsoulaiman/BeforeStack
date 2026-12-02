"use client";

import { ChevronDown, ChevronRight, Database, FileWarning, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";
import { specialistMeta } from "./SpecialistBadge";

export interface ToolTraceEntry {
  run_id: string;
  specialist_id: string;
  tool: string;
  input: Record<string, unknown>;
  status: "ok" | "error" | "not_configured" | "running";
  latency_ms: number;
  mock?: boolean;
}

export function ToolTrace({ entries }: { entries: ToolTraceEntry[] }) {
  if (entries.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center text-sm text-gray-400 px-4">
        <Database className="h-10 w-10 mb-3 opacity-50" />
        <p className="font-medium">No tool calls yet</p>
        <p className="text-xs mt-1">
          When a specialist queries a tool (GCP Billing, Cloud Logging, GitHub,
          …) the call will appear here in real time.
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-gray-100">
      {entries.map((entry, i) => (
        <ToolTraceRow key={i} entry={entry} />
      ))}
    </ul>
  );
}

function ToolTraceRow({ entry }: { entry: ToolTraceEntry }) {
  const [expanded, setExpanded] = useState(false);
  const meta = specialistMeta(entry.specialist_id);
  const StatusIcon = entry.status === "ok" ? CheckCircle2 : entry.status === "running" ? Loader2 : entry.status === "not_configured" ? FileWarning : XCircle;
  const statusClass = entry.status === "ok"
    ? "text-emerald-600"
    : entry.status === "running"
      ? "text-blue-500 animate-spin"
      : entry.status === "not_configured"
        ? "text-amber-600"
        : "text-red-600";

  return (
    <li className="px-3 py-2 text-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-2 text-left"
      >
        {expanded ? <ChevronDown className="h-3 w-3 shrink-0 text-gray-400" /> : <ChevronRight className="h-3 w-3 shrink-0 text-gray-400" />}
        <span
          className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${meta.color}`}
          title={meta.title}
        >
          {meta.short}
        </span>
        <code className="flex-1 truncate font-mono text-[11px] text-gray-800">{entry.tool}</code>
        {entry.mock && (
          <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
            mock
          </span>
        )}
        <span className="shrink-0 text-[10px] text-gray-500">{entry.latency_ms}ms</span>
        <StatusIcon className={`h-3.5 w-3.5 shrink-0 ${statusClass}`} />
      </button>
      {expanded && (
        <div className="mt-2 ml-5 rounded-md bg-gray-50 p-2 font-mono text-[11px] leading-relaxed text-gray-700">
          <div className="text-gray-500">input:</div>
          <pre className="whitespace-pre-wrap break-words">{JSON.stringify(entry.input, null, 2)}</pre>
        </div>
      )}
    </li>
  );
}
