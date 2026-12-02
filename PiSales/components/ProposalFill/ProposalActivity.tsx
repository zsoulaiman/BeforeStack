"use client";

import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileSearch,
  Loader2,
  ShieldAlert,
  Wrench,
  XCircle,
} from "lucide-react";
import { useState } from "react";

export type ActivityEntry =
  | { kind: "thinking"; text: string }
  | { kind: "rfp"; label: string; detail?: string }
  | {
      kind: "tool";
      seq: number;
      tool: string;
      status: "running" | "ok" | "error";
      latencyMs?: number;
      summary?: Record<string, unknown>;
      injectionFlagged?: boolean;
      inputSummary?: string;
    }
  | {
      kind: "filled";
      placeholderId: string;
      instruction: string;
      preview: string;
      requirements: { section_id?: string; pages?: number[]; summary?: string }[];
    };

function summaryBadges(tool: string, summary?: Record<string, unknown>): string[] {
  if (!summary) return [];
  const out: string[] = [];
  const s = summary as Record<string, unknown>;
  if (tool === "list_placeholders" && s.count != null) out.push(`${s.count} pending`);
  if (tool === "get_rfp_section") {
    if (Array.isArray(s.pages)) out.push(`pp. ${(s.pages as number[]).join(", ")}`);
    if (s.chars != null) out.push(`${s.chars} chars`);
  }
  if (tool === "get_rfp_page" && s.page != null) out.push(`page ${s.page}`);
  if (tool === "search_rfp") {
    if (s.matches != null) out.push(`${s.matches} matches`);
    if (Array.isArray(s.pages) && (s.pages as number[]).length) out.push(`pp. ${(s.pages as number[]).join(", ")}`);
  }
  if (tool === "apply_fill") {
    if (s.remaining != null) out.push(`remaining ${s.remaining}`);
    if (s.chars_written != null) out.push(`${s.chars_written} chars`);
  }
  return out;
}

export function ProposalActivity({ entries }: { entries: ActivityEntry[] }) {
  if (entries.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-4 text-center text-sm text-gray-400">
        <Wrench className="mb-3 h-10 w-10 opacity-50" />
        <p className="font-medium">No activity yet</p>
        <p className="mt-1 text-xs">When the agent runs, its thinking, tool calls and results appear here.</p>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-gray-100 text-xs">
      {entries.map((e, i) => {
        if (e.kind === "thinking") {
          return (
            <li key={i} className="px-3 py-1.5 italic text-gray-400">
              {e.text}
            </li>
          );
        }
        if (e.kind === "rfp") {
          return (
            <li key={i} className="flex items-center gap-2 px-3 py-2">
              <FileSearch className="h-3.5 w-3.5 shrink-0 text-violet-500" />
              <span className="text-gray-700">{e.label}</span>
              {e.detail && <span className="ml-auto shrink-0 text-[10px] text-gray-400">{e.detail}</span>}
            </li>
          );
        }
        if (e.kind === "filled") {
          return (
            <li key={i} className="flex items-center gap-2 px-3 py-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <code className="font-mono text-[11px] text-gray-800">{e.placeholderId}</code>
              <span className="truncate text-gray-500" title={e.instruction}>
                {e.instruction}
              </span>
              {/* requirement chips — synthesis fields (exec summary) show none; never written to the doc */}
              {e.requirements?.length > 0 && (
                <span className="ml-auto flex shrink-0 flex-wrap justify-end gap-1">
                  {e.requirements.map((r, j) => (
                    <span
                      key={j}
                      title={r.summary}
                      className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-700"
                    >
                      {r.section_id ?? ""}
                      {r.pages?.length ? ` · p${r.pages.join(",")}` : ""}
                    </span>
                  ))}
                </span>
              )}
            </li>
          );
        }
        return <ToolRow key={i} entry={e} />;
      })}
    </ul>
  );
}

function ToolRow({ entry }: { entry: Extract<ActivityEntry, { kind: "tool" }> }) {
  const [open, setOpen] = useState(false);
  const Icon =
    entry.status === "ok" ? CheckCircle2 : entry.status === "running" ? Loader2 : XCircle;
  const cls =
    entry.status === "ok"
      ? "text-emerald-600"
      : entry.status === "running"
        ? "animate-spin text-blue-500"
        : "text-red-600";
  const badges = summaryBadges(entry.tool, entry.summary);

  return (
    <li className="px-3 py-2">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 text-left">
        {open ? (
          <ChevronDown className="h-3 w-3 shrink-0 text-gray-400" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0 text-gray-400" />
        )}
        <code className="flex-1 truncate font-mono text-[11px] text-gray-800">{entry.tool}</code>
        {entry.injectionFlagged && (
          <span title="possible prompt-injection in tool input/output">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          </span>
        )}
        {badges.map((b, i) => (
          <span key={i} className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-600">
            {b}
          </span>
        ))}
        {entry.latencyMs != null && entry.status !== "running" && (
          <span className="shrink-0 text-[10px] text-gray-400">{entry.latencyMs}ms</span>
        )}
        <Icon className={`h-3.5 w-3.5 shrink-0 ${cls}`} />
      </button>
      {open && entry.inputSummary && (
        <pre className="ml-5 mt-2 whitespace-pre-wrap break-words rounded-md bg-gray-50 p-2 font-mono text-[11px] text-gray-700">
          {entry.inputSummary}
        </pre>
      )}
    </li>
  );
}
