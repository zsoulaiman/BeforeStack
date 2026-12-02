"use client";

import React from "react";
import { AlertTriangle, ShieldAlert, Wrench, Loader2, CheckCircle2 } from "lucide-react";

/** A one-click remediation Diana can apply to the canvas. */
export interface LintFix {
  action: "add_service";
  service_key: string;
  label: string;
}

/** A single structured lint finding from the backend `/api/architecture/lint`. */
export interface LintItem {
  id: string;
  severity: "high" | "medium" | "low" | "info";
  category: string;
  title: string;
  detail: string;
  fix?: LintFix | null;
}

interface ArchitectureLintProps {
  items?: LintItem[] | null;
  /** Invoked when the user clicks the one-click fix for an item. */
  onApplyFix?: (fix: LintFix, item: LintItem) => void;
  /** Ids currently being applied (shows a spinner on that item's button). */
  applyingIds?: Set<string>;
  /** Ids already applied (shows a check + disables the button). */
  appliedIds?: Set<string>;
  loading?: boolean;
  className?: string;
}

const SEVERITY_STYLES: Record<
  LintItem["severity"],
  { dot: string; chip: string; icon: React.ReactNode }
> = {
  high: {
    dot: "bg-red-500",
    chip: "bg-red-50 text-red-700",
    icon: <ShieldAlert className="w-3.5 h-3.5 text-red-500" />,
  },
  medium: {
    dot: "bg-amber-500",
    chip: "bg-amber-50 text-amber-700",
    icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />,
  },
  low: {
    dot: "bg-sky-500",
    chip: "bg-sky-50 text-sky-700",
    icon: <AlertTriangle className="w-3.5 h-3.5 text-sky-500" />,
  },
  info: {
    dot: "bg-slate-400",
    chip: "bg-slate-100 text-slate-600",
    icon: <AlertTriangle className="w-3.5 h-3.5 text-slate-400" />,
  },
};

/**
 * Renders the architecture lint findings with inline, one-click "Fix" actions.
 * Renders nothing when there are no items, so it is safe to drop in
 * unconditionally next to the validation results.
 */
export default function ArchitectureLint({
  items,
  onApplyFix,
  applyingIds,
  appliedIds,
  loading = false,
  className = "",
}: ArchitectureLintProps) {
  const list = Array.isArray(items) ? items : [];

  if (loading) {
    return (
      <div className={`mt-3 flex items-center gap-2 text-xs text-slate-500 ${className}`}>
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Linting architecture…
      </div>
    );
  }

  if (list.length === 0) {
    return (
      <div className={`mt-3 flex items-center gap-2 text-xs text-green-600 ${className}`}>
        <CheckCircle2 className="w-3.5 h-3.5" />
        No lint findings — architecture covers the key best-practice checks.
      </div>
    );
  }

  return (
    <div className={`mt-3 space-y-2 ${className}`}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Architecture lint
        </span>
        <span className="text-[10px] text-slate-400">{list.length} finding{list.length === 1 ? "" : "s"}</span>
      </div>

      {list.map((item) => {
        const sev = SEVERITY_STYLES[item.severity] ?? SEVERITY_STYLES.info;
        const applying = applyingIds?.has(item.id) ?? false;
        const applied = appliedIds?.has(item.id) ?? false;
        return (
          <div
            key={item.id}
            className="rounded-lg border border-slate-200 bg-white p-2.5"
          >
            <div className="flex items-start gap-2">
              <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${sev.dot}`} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  {sev.icon}
                  <span className="text-xs font-medium text-slate-800">{item.title}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-medium capitalize ${sev.chip}`}>
                    {item.category}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{item.detail}</p>

                {item.fix && onApplyFix && (
                  <button
                    type="button"
                    disabled={applying || applied}
                    onClick={() => onApplyFix(item.fix as LintFix, item)}
                    className={`mt-1.5 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium transition-colors ${
                      applied
                        ? "bg-green-50 text-green-600 cursor-default"
                        : "bg-slate-900 text-white hover:bg-slate-700 disabled:opacity-60"
                    }`}
                  >
                    {applied ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" /> Added {item.fix.label}
                      </>
                    ) : applying ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" /> Adding…
                      </>
                    ) : (
                      <>
                        <Wrench className="w-3 h-3" /> Fix: add {item.fix.label}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
