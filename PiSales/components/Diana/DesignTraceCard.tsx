"use client";

/**
 * Inline architecture-design trace card for Diana's chat.
 *
 * While Diana designs (emitting cluster/service/connection actions) the card is
 * expanded and shows, in real time, the build log — each layer, service and
 * connection as she adds it ("track") plus her latest narration ("thinking").
 * When the build finishes the card auto-minimizes to a compact summary chip
 * (services · connections · layers · time) and the written explanation renders
 * beneath it. Clicking the chip re-expands the full build log.
 */

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  Loader2,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";

import type { DesignItem, DesignRunState } from "@/lib/agents/designRun";

export default function DesignTraceCard({ run }: { run: DesignRunState }) {
  const building = run.status === "building";
  const [expanded, setExpanded] = useState(true);
  const userToggledRef = useRef(false);
  const prevStatusRef = useRef(run.status);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-minimize once the build completes — unless the user took manual control.
  useEffect(() => {
    const becameComplete =
      run.status === "complete" && prevStatusRef.current === "building";
    if (becameComplete && !userToggledRef.current) setExpanded(false);
    prevStatusRef.current = run.status;
  }, [run.status]);

  // Keep the newest build-log row in view while streaming.
  useEffect(() => {
    if (building && expanded) logEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [run.items.length, building, expanded]);

  const toggle = () => {
    userToggledRef.current = true;
    setExpanded((v) => !v);
  };

  const seconds = (run.elapsedMs / 1000).toFixed(1);

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white shadow-sm">
      <button
        type="button"
        onClick={toggle}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-indigo-50"
      >
        {building ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
        ) : (
          <Boxes className="h-4 w-4 shrink-0 text-indigo-600" />
        )}

        <span className="text-xs font-semibold text-indigo-900">
          {building ? "Diana is designing your architecture…" : "Architecture build"}
        </span>

        {/* compact summary chips */}
        <span className="ml-1 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500">
          {run.serviceCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5 ring-1 ring-gray-200">
              <Plus className="h-3 w-3" /> {run.serviceCount} service{run.serviceCount === 1 ? "" : "s"}
            </span>
          )}
          {run.connectionCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5 ring-1 ring-gray-200">
              <ArrowRight className="h-3 w-3" /> {run.connectionCount} connection{run.connectionCount === 1 ? "" : "s"}
            </span>
          )}
          {!expanded && run.clusters.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Layers className="h-3 w-3" /> {run.clusters.length} layer{run.clusters.length === 1 ? "" : "s"}
            </span>
          )}
          {!building && run.elapsedMs > 0 && <span>{seconds}s</span>}
        </span>

        <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700">
          {expanded ? (
            <>
              Hide build <ChevronDown className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              View build <ChevronRight className="h-3.5 w-3.5" />
            </>
          )}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-indigo-100 px-3 py-2.5">
          {/* Layers being assembled */}
          {run.clusters.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] uppercase tracking-wide text-gray-400">Layers</span>
              {run.clusters.map((c) => (
                <span
                  key={c}
                  className="rounded-full border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700"
                >
                  {c}
                </span>
              ))}
            </div>
          )}

          {/* Build log */}
          {run.items.length > 0 ? (
            <ul className="max-h-56 space-y-0.5 overflow-y-auto rounded-lg border border-gray-100 bg-white p-1.5">
              {run.items.map((item, i) => (
                <BuildRow key={i} item={item} />
              ))}
              <div ref={logEndRef} />
            </ul>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-gray-400">
              <Loader2 className="h-3 w-3 animate-spin" /> Planning the architecture…
            </div>
          )}

          {/* Live "thinking" narration while building */}
          {building && run.lastMessage && (
            <p className="mt-2 flex items-start gap-1.5 text-[11px] italic leading-relaxed text-gray-500">
              <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-indigo-400" />
              <span className="line-clamp-2">{run.lastMessage}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function BuildRow({ item }: { item: DesignItem }) {
  if (item.kind === "cluster") {
    return (
      <li className="flex items-center gap-2 px-1.5 py-1 text-[11px]">
        <Layers className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
        <span className="text-gray-500">Layer</span>
        <span className="font-medium text-gray-800">{item.label}</span>
      </li>
    );
  }
  if (item.kind === "service") {
    return (
      <li className="flex items-center gap-2 px-1.5 py-1 text-[11px]">
        <Plus className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
        <span className="font-medium text-gray-800">{item.label}</span>
        {item.cluster && (
          <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500">
            {item.cluster}
          </span>
        )}
        {item.message && <span className="truncate text-gray-400">— {item.message}</span>}
      </li>
    );
  }
  if (item.kind === "connection") {
    return (
      <li className="flex items-center gap-1.5 px-1.5 py-1 text-[11px]">
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-sky-500" />
        <code className="font-mono text-[10px] text-gray-700">{item.from}</code>
        <ArrowRight className="h-3 w-3 shrink-0 text-gray-300" />
        <code className="font-mono text-[10px] text-gray-700">{item.to}</code>
        {item.label && <span className="truncate text-gray-400">— {item.label}</span>}
      </li>
    );
  }
  if (item.kind === "remove") {
    return (
      <li className="flex items-center gap-2 px-1.5 py-1 text-[11px]">
        <Minus className="h-3.5 w-3.5 shrink-0 text-red-400" />
        <span className="text-gray-500">Removed</span>
        <span className="font-medium text-gray-800">{item.label}</span>
      </li>
    );
  }
  if (item.kind === "clear") {
    return (
      <li className="flex items-center gap-2 px-1.5 py-1 text-[11px]">
        <Trash2 className="h-3.5 w-3.5 shrink-0 text-gray-400" />
        <span className="text-gray-500">{item.message || "Cleared the canvas"}</span>
      </li>
    );
  }
  // complete
  return (
    <li className="flex items-center gap-2 px-1.5 py-1 text-[11px]">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
      <span className="font-medium text-emerald-700">{item.message || "Architecture complete"}</span>
    </li>
  );
}
