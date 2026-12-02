"use client";

import React, { useState } from "react";
import { Gauge, TrendingUp, TrendingDown, ChevronDown, ChevronUp } from "lucide-react";

/**
 * A single signal that moved an architecture score — Diana's "feature importance".
 * Produced by the backend `_score_architecture` heuristic (`score.drivers`).
 */
export interface ConfidenceDriver {
  category: string;
  label: string;
  delta: number;
}

interface DianaConfidenceProps {
  /** 0..1 confidence that the assessment had enough evidence to be trusted. */
  confidence?: number | null;
  /** Concrete signals that moved the score, highest-impact first. */
  drivers?: ConfidenceDriver[] | null;
  /** How many drivers to show before the "show more" toggle. */
  maxVisible?: number;
  className?: string;
}

type Band = { label: string; text: string; bar: string; chip: string };

function bandFor(confidence: number): Band {
  if (confidence >= 0.75) {
    return {
      label: "High",
      text: "text-green-700",
      bar: "bg-green-500",
      chip: "bg-green-100 text-green-700",
    };
  }
  if (confidence >= 0.5) {
    return {
      label: "Medium",
      text: "text-amber-700",
      bar: "bg-amber-500",
      chip: "bg-amber-100 text-amber-700",
    };
  }
  return {
    label: "Low",
    text: "text-red-700",
    bar: "bg-red-500",
    chip: "bg-red-100 text-red-700",
  };
}

/**
 * Renders Diana's confidence band plus the top signals that drove the score —
 * turning an opaque number into an auditable "why". Renders nothing when no
 * confidence/driver data is available, so it is safe to drop in unconditionally.
 */
export default function DianaConfidence({
  confidence,
  drivers,
  maxVisible = 4,
  className = "",
}: DianaConfidenceProps) {
  const [expanded, setExpanded] = useState(false);

  const hasConfidence = typeof confidence === "number" && !Number.isNaN(confidence);
  const list = Array.isArray(drivers) ? drivers : [];
  if (!hasConfidence && list.length === 0) return null;

  const pct = hasConfidence ? Math.round((confidence as number) * 100) : null;
  const band = hasConfidence ? bandFor(confidence as number) : null;

  const visible = expanded ? list : list.slice(0, maxVisible);
  const hidden = Math.max(0, list.length - visible.length);

  return (
    <div className={`mt-3 border-t border-slate-100 pt-3 ${className}`}>
      {band && pct !== null && (
        <>
          <div className="flex items-center justify-between mb-1">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
              <Gauge className="w-3.5 h-3.5" />
              Diana&apos;s confidence
            </span>
            <span className={`text-[11px] font-semibold ${band.text}`}>
              {band.label} · {pct}%
            </span>
          </div>
          <div
            className="h-1.5 bg-slate-100 rounded-full overflow-hidden"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Diana assessment confidence"
            title="How much evidence Diana's assessment had — higher when the canvas exercises more of the checks it looks for."
          >
            <div className={`h-full rounded-full transition-all duration-500 ${band.bar}`} style={{ width: `${pct}%` }} />
          </div>
        </>
      )}

      {list.length > 0 && (
        <div className="mt-2.5">
          <span className="text-[11px] font-medium text-slate-600">Why this score</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {visible.map((d, i) => {
              const positive = d.delta >= 0;
              return (
                <span
                  key={`${d.category}-${d.label}-${i}`}
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                    positive ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
                  }`}
                  title={`${d.category}: ${positive ? "+" : ""}${d.delta}`}
                >
                  {positive ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <TrendingDown className="w-3 h-3" />
                  )}
                  <span>{d.label}</span>
                  <span className="opacity-70">
                    {positive ? "+" : ""}
                    {d.delta}
                  </span>
                </span>
              );
            })}
          </div>
          {(hidden > 0 || expanded) && list.length > maxVisible && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 hover:text-slate-700"
            >
              {expanded ? (
                <>
                  <ChevronUp className="w-3 h-3" /> Show fewer
                </>
              ) : (
                <>
                  <ChevronDown className="w-3 h-3" /> Show {hidden} more
                </>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
