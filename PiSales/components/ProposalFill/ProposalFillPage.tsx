"use client";

import { Download, FileText, Loader2, Play, Upload } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { ProposalActivity, type ActivityEntry } from "./ProposalActivity";

interface Placeholder {
  id: string;
  instruction: string;
  context_before: string;
  context_after: string;
  run_count: number;
  status: string;
}
interface Section {
  section_id: string;
  title: string;
  pages: number[];
  summary: string;
}
interface Comment {
  comment_id: string;
  author: string;
  text: string;
  target_text: string;
  status: string;
}
interface Prepared {
  run_id: string;
  mode?: "fill" | "comments";
  pages: number;
  sections: Section[];
  placeholders: Placeholder[];
  comments?: Comment[];
}

type Phase = "idle" | "preparing" | "prepared" | "running" | "done" | "error";

/** Read an SSE response stream, dispatching each `data:` frame's {event, data} to `onEvent`. */
async function readSSE(
  res: Response,
  onEvent: (event: string, data: Record<string, unknown>) => void
): Promise<void> {
  if (!res.ok || !res.body) throw new Error((await res.text()) || "stream failed");
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const frames = buf.split("\n\n");
    buf = frames.pop() ?? "";
    for (const frame of frames) {
      const line = frame.split("\n").find((l) => l.startsWith("data:"));
      if (!line) continue;
      try {
        const parsed = JSON.parse(line.slice(5).trim());
        onEvent(parsed.event, parsed.data || {});
      } catch {
        /* ignore malformed frame */
      }
    }
  }
}

export default function ProposalFillPage() {
  const [template, setTemplate] = useState<File | null>(null);
  const [rfp, setRfp] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string>("");
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [filledIds, setFilledIds] = useState<Set<string>>(new Set());
  const [summary, setSummary] = useState<{ filled: number; skipped: string[]; injection_flags: number } | null>(null);
  const [mode, setMode] = useState<"fill" | "comments">("fill");
  const [agentContext, setAgentContext] = useState<{ systemPreamble: string; sectionIndex: string } | null>(null);
  const seqRow = useRef<Map<number, number>>(new Map());

  const pushEntry = useCallback((entry: ActivityEntry) => {
    setEntries((prev) => [...prev, entry]);
  }, []);

  const handlePrepareEvent = useCallback(
    (event: string, data: Record<string, unknown>) => {
      if (event === "rfp.extract.done") {
        pushEntry({ kind: "rfp", label: "Extracted RFP text", detail: `${data.pages} pages` });
      } else if (event === "rfp.segment.done") {
        pushEntry({ kind: "rfp", label: "Segmented sections", detail: `${data.count} sections` });
      } else if (event === "rfp.summarize") {
        pushEntry({ kind: "rfp", label: `Summarized ${data.section_id}`, detail: String(data.title || "") });
      } else if (event === "context.ready") {
        setAgentContext({
          systemPreamble: String(data.system_preamble || ""),
          sectionIndex: String(data.section_index || ""),
        });
      } else if (event === "prepared") {
        setPrepared(data as unknown as Prepared);
        setPhase("prepared");
      } else if (event === "run.error") {
        setError(String(data.message || "prepare failed"));
        setPhase("error");
      }
    },
    [pushEntry]
  );

  const prepare = useCallback(async () => {
    if (!template || (mode === "fill" && !rfp)) return;
    setPhase("preparing");
    setError("");
    setEntries([]);
    setAgentContext(null);
    setPrepared(null);
    try {
      const fd = new FormData();
      fd.append("template", template);
      if (rfp) fd.append("rfp", rfp);
      fd.append("mode", mode);
      const res = await fetch("/api/proposal-fill/prepare/stream", { method: "POST", body: fd });
      await readSSE(res, handlePrepareEvent);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  }, [template, rfp, mode, handlePrepareEvent]);

  const handleEvent = useCallback(
    (event: string, data: Record<string, unknown>) => {
      if (event === "thinking.delta") {
        pushEntry({ kind: "thinking", text: String(data.text || "") });
      } else if (event === "tool.call") {
        const seq = Number(data.seq);
        setEntries((prev) => {
          seqRow.current.set(seq, prev.length);
          return [
            ...prev,
            {
              kind: "tool",
              seq,
              tool: String(data.tool),
              status: "running",
              inputSummary: String(data.input_summary || ""),
            },
          ];
        });
      } else if (event === "tool.result") {
        const seq = Number(data.seq);
        setEntries((prev) => {
          const idx = seqRow.current.get(seq);
          if (idx == null) return prev;
          const next = [...prev];
          const row = next[idx];
          if (row && row.kind === "tool") {
            const latency = Number(data.latency_ms);
            next[idx] = {
              ...row,
              status: data.status === "ok" ? "ok" : "error",
              summary: (data.summary as Record<string, unknown>) || {},
              injectionFlagged: Boolean(data.injection_flagged),
              ...(Number.isFinite(latency) ? { latencyMs: latency } : {}),
            };
          }
          return next;
        });
      } else if (event === "placeholder.filled") {
        const pid = String(data.placeholder_id);
        setFilledIds((prev) => new Set(prev).add(pid));
        pushEntry({
          kind: "filled",
          placeholderId: pid,
          instruction: String(data.instruction || ""),
          preview: String(data.preview || ""),
          requirements:
            (data.requirements as { section_id?: string; pages?: number[]; summary?: string }[]) || [],
        });
      } else if (event === "comment.addressed") {
        const cid = String(data.comment_id);
        setFilledIds((prev) => new Set(prev).add(cid));
        pushEntry({
          kind: "filled",
          placeholderId: cid,
          instruction: String(data.instruction || data.preview || "addressed"),
          preview: String(data.preview || ""),
          requirements:
            (data.requirements as { section_id?: string; pages?: number[]; summary?: string }[]) || [],
        });
      } else if (event === "run.complete") {
        setSummary({
          filled: Number(data.filled) || 0,
          skipped: (data.skipped as string[]) || [],
          injection_flags: Number(data.injection_flags) || 0,
        });
        setPhase("done");
      } else if (event === "run.error") {
        setError(String(data.message || "run failed"));
        setPhase("error");
      }
    },
    [pushEntry]
  );

  const run = useCallback(async () => {
    if (!prepared) return;
    setPhase("running");
    // keep the pre-pass entries visible; only reset run-scoped state
    setFilledIds(new Set());
    setSummary(null);
    seqRow.current = new Map();
    try {
      const res = await fetch("/api/proposal-fill/run/stream", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ run_id: prepared.run_id }),
      });
      await readSSE(res, handleEvent);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  }, [prepared, handleEvent]);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <header className="mb-4">
        <h1 className="text-2xl font-semibold text-gray-900">
          {mode === "fill" ? "Proposal Template Fill" : "Proposal Comment Revision"}
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          {mode === "fill" ? (
            <>
              Upload an RFP (PDF) and a proposal template (.docx) whose <strong>yellow-highlighted</strong> text
              describes each field. An isolated agent fills every placeholder from the RFP and returns a .docx with
              Word tracked changes to review.
            </>
          ) : (
            <>
              Upload a reviewed proposal (.docx) with Word comments (RFP optional). The agent revises the text each
              comment targets as a tracked change, then resolves the comment with a reply.
            </>
          )}
        </p>
      </header>

      {/* mode selector */}
      <div className="mb-4 inline-flex rounded-lg border border-gray-200 p-0.5 text-sm">
        {(["fill", "comments"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setPrepared(null);
              setEntries([]);
              setAgentContext(null);
              setError("");
              setPhase("idle");
            }}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
              mode === m ? "bg-gray-900 text-white" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {m === "fill" ? "Fill placeholders" : "Address comments"}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: inputs + placeholders */}
        <section className="space-y-4">
          <div className="rounded-lg border border-gray-200 p-4">
            <h2 className="mb-3 text-sm font-medium text-gray-700">1 · Inputs</h2>
            <div className="space-y-3">
              <FilePick
                label={mode === "fill" ? "Template (.docx)" : "Reviewed proposal (.docx)"}
                accept=".docx"
                file={template}
                onPick={setTemplate}
              />
              <FilePick
                label={mode === "fill" ? "RFP (.pdf)" : "RFP (.pdf, optional)"}
                accept=".pdf"
                file={rfp}
                onPick={setRfp}
              />
            </div>
            <button
              type="button"
              onClick={prepare}
              disabled={!template || (mode === "fill" && !rfp) || phase === "preparing"}
              className="mt-4 inline-flex items-center gap-2 rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {phase === "preparing" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Prepare
            </button>
          </div>

          {/* the exact context handed to the agent (lean, summary-free index) */}
          {agentContext && (
            <details className="rounded-lg border border-gray-200 p-4">
              <summary className="cursor-pointer text-sm font-medium text-gray-700">Context given to the agent</summary>
              <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap text-[11px] leading-relaxed text-gray-600">
                {agentContext.systemPreamble}
                {"\n\n"}
                {agentContext.sectionIndex}
              </pre>
            </details>
          )}

          {prepared && (
            <div className="rounded-lg border border-gray-200 p-4">
              {mode === "fill" ? (
                <>
                  <h2 className="mb-2 text-sm font-medium text-gray-700">
                    2 · Detected — {prepared.placeholders.length} placeholders · RFP {prepared.pages} pages ·{" "}
                    {prepared.sections.length} sections
                  </h2>
                  <ul className="max-h-64 space-y-1 overflow-auto">
                    {prepared.placeholders.map((p) => (
                      <li key={p.id} className="flex items-center gap-2 text-xs">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            filledIds.has(p.id) ? "bg-emerald-500" : "bg-amber-400"
                          }`}
                        />
                        <code className="font-mono text-[11px] text-gray-500">{p.id}</code>
                        <span className="truncate text-gray-700" title={p.instruction}>
                          {p.instruction}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <h2 className="mb-2 text-sm font-medium text-gray-700">
                    2 · Detected — {(prepared.comments ?? []).length} comments
                    {prepared.pages ? ` · RFP ${prepared.pages} pages` : " · no RFP"}
                  </h2>
                  <ul className="max-h-64 space-y-1 overflow-auto">
                    {(prepared.comments ?? []).map((c) => (
                      <li key={c.comment_id} className="flex items-center gap-2 text-xs">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            filledIds.has(c.comment_id) ? "bg-emerald-500" : "bg-amber-400"
                          }`}
                        />
                        <code className="font-mono text-[11px] text-gray-500">{c.comment_id}</code>
                        <span className="truncate text-gray-700" title={c.text}>
                          {c.text || c.target_text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={run}
                  disabled={phase === "running"}
                  className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
                >
                  {phase === "running" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  {phase === "running"
                    ? "Running…"
                    : mode === "fill"
                      ? "Fill placeholders"
                      : "Address comments"}
                </button>
                {phase === "done" && (
                  <a
                    href={`/api/proposal-fill/download/${prepared.run_id}`}
                    className="inline-flex items-center gap-2 rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-800"
                  >
                    <Download className="h-4 w-4" />
                    Download .docx
                  </a>
                )}
              </div>
              {summary && (
                <p className="mt-3 text-xs text-gray-500">
                  {mode === "comments" ? "Addressed" : "Filled"} {summary.filled} · skipped{" "}
                  {summary.skipped.length} · injection flags {summary.injection_flags}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Right: live activity */}
        <section className="rounded-lg border border-gray-200">
          <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
            <FileText className="h-4 w-4 text-gray-400" />
            <h2 className="text-sm font-medium text-gray-700">Agent activity</h2>
          </div>
          <div className="max-h-[28rem] overflow-auto">
            <ProposalActivity entries={entries} />
          </div>
        </section>
      </div>
    </div>
  );
}

function FilePick({
  label,
  accept,
  file,
  onPick,
}: {
  label: string;
  accept: string;
  file: File | null;
  onPick: (f: File | null) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between rounded-md border border-dashed border-gray-300 px-3 py-2 text-sm hover:border-gray-400">
      <span className="text-gray-600">{label}</span>
      <span className="ml-3 truncate text-xs text-gray-400">{file ? file.name : "choose…"}</span>
      <input
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => onPick(e.target.files?.[0] ?? null)}
      />
    </label>
  );
}
