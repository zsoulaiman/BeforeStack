"use client";

/**
 * Inline cloud-operations trace card for Diana's chat.
 *
 * While Diana runs a multi-agent operation the card is expanded and shows, in
 * real time, her routing plan ("what Diana is thinking"), the specialists she
 * engaged, and every tool call (the trace). When the result is ready the card
 * auto-minimizes to a compact summary chip and the synthesized answer renders
 * beneath it. Clicking the chip re-expands the full trace.
 */

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  FileWarning,
  Loader2,
  XCircle,
  Wrench,
} from "lucide-react";

import type { OpsRunState, OpsToolCall } from "@/lib/agents/opsRun";
import { SpecialistBadge, specialistMeta } from "@/lib/agents/specialists";

function isTerminal(status: OpsRunState["status"]): boolean {
  return status === "complete" || status === "error";
}

export default function OpsTraceCard({ run }: { run: OpsRunState }) {
  const running = run.status === "running";
  const [expanded, setExpanded] = useState(true);
  const userToggledRef = useRef(false);
  const prevStatusRef = useRef(run.status);

  // Auto-minimize once the operation reaches a terminal state — unless the user
  // has taken manual control of the toggle.
  useEffect(() => {
    const becameTerminal = isTerminal(run.status) && prevStatusRef.current === "running";
    if (becameTerminal && !userToggledRef.current) {
      setExpanded(false);
    }
    prevStatusRef.current = run.status;
  }, [run.status]);

  const toggle = () => {
    userToggledRef.current = true;
    setExpanded((v) => !v);
  };

  const toolCount = run.tools.length;
  const specialistShorts = run.specialists.map((id) => specialistMeta(id).short);

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50/70 to-white shadow-sm">
      {/* Summary / header bar (always visible, click to expand/collapse) */}
      <button
        type="button"
        onClick={toggle}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-purple-50"
      >
        {running ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-purple-600" />
        ) : run.status === "error" ? (
          <XCircle className="h-4 w-4 shrink-0 text-red-600" />
        ) : (
          <Activity className="h-4 w-4 shrink-0 text-purple-600" />
        )}

        <span className="text-xs font-semibold text-purple-900">
          {running
            ? "Diana is running a cloud operation…"
            : run.status === "error"
              ? "Cloud operation failed"
              : "Cloud operation"}
        </span>

        {/* compact summary chips */}
        <span className="ml-1 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500">
          {toolCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5 ring-1 ring-gray-200">
              <Wrench className="h-3 w-3" /> {toolCount} tool call{toolCount === 1 ? "" : "s"}
            </span>
          )}
          {!expanded && specialistShorts.length > 0 && (
            <span className="truncate">{specialistShorts.join(" · ")}</span>
          )}
          {typeof run.totalMs === "number" && <span>{run.totalMs}ms</span>}
          {typeof run.costUsd === "number" && run.costUsd > 0 && (
            <span>${run.costUsd.toFixed(4)}</span>
          )}
        </span>

        <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-purple-700">
          {expanded ? (
            <>
              Hide trace <ChevronDown className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              View trace <ChevronRight className="h-3.5 w-3.5" />
            </>
          )}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-purple-100 px-3 py-2.5">
          {/* Specialists engaged */}
          {run.specialists.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] uppercase tracking-wide text-gray-400">Specialists</span>
              {run.specialists.map((id) => (
                <SpecialistBadge key={id} id={id} />
              ))}
            </div>
          )}

          {/* Diana's routing plan ("what she's thinking") */}
          {run.routeReasoning && (
            <p className="mb-2 text-[11px] italic leading-relaxed text-gray-500">
              {run.routeReasoning}
            </p>
          )}

          {/* Tool trace */}
          {run.tools.length > 0 ? (
            <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100 bg-white">
              {run.tools.map((t, i) => (
                <ToolRow key={i} call={t} />
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-gray-400">
              {running ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" /> Routing &amp; gathering data…
                </>
              ) : (
                "No tool calls were needed."
              )}
            </div>
          )}

          {/* Live "thinking" preview while running (hidden once the answer is ready) */}
          {running && <ThinkingPreview perSpecialist={run.perSpecialist} />}
        </div>
      )}
    </div>
  );
}

function ToolRow({ call }: { call: OpsToolCall }) {
  const [open, setOpen] = useState(false);
  const meta = specialistMeta(call.specialistId);
  const StatusIcon =
    call.status === "ok"
      ? CheckCircle2
      : call.status === "running"
        ? Loader2
        : call.status === "not_configured"
          ? FileWarning
          : XCircle;
  const statusClass =
    call.status === "ok"
      ? "text-emerald-600"
      : call.status === "running"
        ? "text-blue-500 animate-spin"
        : call.status === "not_configured"
          ? "text-amber-600"
          : "text-red-600";

  return (
    <li className="px-2.5 py-1.5 text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 text-left"
      >
        {open ? (
          <ChevronDown className="h-3 w-3 shrink-0 text-gray-400" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0 text-gray-400" />
        )}
        <span
          className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${meta.color}`}
          title={meta.title}
        >
          {meta.short}
        </span>
        <code className="flex-1 truncate font-mono text-[11px] text-gray-800">{call.tool}</code>
        {call.mock && (
          <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
            mock
          </span>
        )}
        <span className="shrink-0 text-[10px] text-gray-500">{call.latencyMs}ms</span>
        <StatusIcon className={`h-3.5 w-3.5 shrink-0 ${statusClass}`} />
      </button>
      {open && (
        <div className="mt-1.5 ml-5 rounded-md bg-gray-50 p-2 font-mono text-[11px] leading-relaxed text-gray-700">
          <div className="text-gray-500">input:</div>
          <pre className="whitespace-pre-wrap break-words">
            {JSON.stringify(call.input ?? {}, null, 2)}
          </pre>
        </div>
      )}
    </li>
  );
}

function ThinkingPreview({ perSpecialist }: { perSpecialist: Record<string, string> }) {
  const entries = Object.entries(perSpecialist).filter(([, text]) => text.trim().length > 0);
  if (entries.length === 0) return null;
  return (
    <div className="mt-2 space-y-1.5">
      {entries.map(([sid, text]) => (
        <div key={sid} className="rounded-md bg-white/70 p-2 text-[11px] leading-relaxed text-gray-500">
          <span className="mr-1 font-medium text-gray-600">{specialistMeta(sid).short}:</span>
          <span className="line-clamp-3 whitespace-pre-wrap align-top">{text}</span>
        </div>
      ))}
    </div>
  );
}
