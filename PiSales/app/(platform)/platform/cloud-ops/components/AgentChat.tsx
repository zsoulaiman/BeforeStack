"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send, Sparkles, Loader2, AlertCircle, MessageSquare, Plug } from "lucide-react";

import { streamAgentChat, fetchAgentCatalog } from "@/lib/agents/client";
import type { AgentEvent, AgentsCatalog } from "@/lib/agents/types";

import { SpecialistBadge, specialistMeta, SPECIALIST_META } from "./SpecialistBadge";
import { ToolTrace, type ToolTraceEntry } from "./ToolTrace";
import { RunInspector } from "./RunInspector";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  // For assistant turns:
  runId?: string;
  specialists?: string[];
  perSpecialistText?: Record<string, string>;
  routeReasoning?: string;
  confidence?: number;
  clarificationQuestion?: string;
  status?: "running" | "complete" | "error" | "clarification";
  costUsd?: number;
  totalMs?: number;
}

export function AgentChat() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [forced, setForced] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<AgentsCatalog | null>(null);
  const [traces, setTraces] = useState<ToolTraceEntry[]>([]);
  const [inspectorRunId, setInspectorRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetchAgentCatalog().then(setCatalog).catch(() => undefined);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, streaming]);

  const submit = useCallback(async () => {
    const message = input.trim();
    if (!message || streaming) return;
    setError(null);
    setInput("");

    const userTurn: ChatTurn = { id: crypto.randomUUID(), role: "user", text: message };
    const assistantId = crypto.randomUUID();
    const assistantTurn: ChatTurn = {
      id: assistantId,
      role: "assistant",
      text: "",
      status: "running",
      specialists: [],
      perSpecialistText: {},
    };
    setTurns((t) => [...t, userTurn, assistantTurn]);
    setStreaming(true);

    const history = turns
      .filter((t) => t.role === "user" || t.role === "assistant")
      .slice(-10)
      .map((t) => ({ role: t.role, content: t.text }));

    try {
      const opts: any = {
        message,
        history,
        onEvent: (event: AgentEvent) => {
          setTurns((curr: ChatTurn[]) => applyEvent(curr, assistantId, event, setTraces));
        },
      };
      if (forced) opts.forceSpecialists = [forced];
      await streamAgentChat(opts);
    } catch (err: any) {
      setError(err?.message || String(err));
      setTurns((curr) =>
        curr.map((t) =>
          t.id === assistantId ? { ...t, status: "error", text: t.text || "Request failed." } : t,
        ),
      );
    } finally {
      setStreaming(false);
    }
  }, [input, streaming, forced, turns]);

  return (
    <div className="grid h-full grid-cols-1 lg:grid-cols-[1fr_360px] gap-4 px-4 py-4">
      {/* Conversation */}
      <div className="flex h-full min-h-0 flex-col rounded-2xl border border-gray-200 bg-white shadow-sm">
        <Header
          catalog={catalog}
          forced={forced}
          onForce={setForced}
          onInspect={(rid) => setInspectorRunId(rid)}
        />
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
          {turns.length === 0 && <WelcomeCard />}
          {turns.map((turn) => (
            <ChatTurnView key={turn.id} turn={turn} onInspect={setInspectorRunId} />
          ))}
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <div className="flex items-center gap-1.5 font-medium">
                <AlertCircle className="h-4 w-4" /> Error
              </div>
              <div className="mt-0.5 text-xs">{error}</div>
            </div>
          )}
        </div>
        <ComposerBar
          value={input}
          onChange={setInput}
          onSubmit={submit}
          disabled={streaming}
          forced={forced}
        />
      </div>

      {/* Tool trace */}
      <div className="hidden h-full min-h-0 flex-col rounded-2xl border border-gray-200 bg-white shadow-sm lg:flex">
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2.5">
          <div className="text-sm font-semibold text-gray-700">Tool trace</div>
          <div className="text-xs text-gray-400">{traces.length} call{traces.length === 1 ? "" : "s"}</div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          <ToolTrace entries={traces} />
        </div>
      </div>

      {inspectorRunId && (
        <RunInspector runId={inspectorRunId} onClose={() => setInspectorRunId(null)} />
      )}
    </div>
  );
}

function applyEvent(
  turns: ChatTurn[],
  assistantId: string,
  event: AgentEvent,
  setTraces: (updater: (prev: ToolTraceEntry[]) => ToolTraceEntry[]) => void,
): ChatTurn[] {
  return turns.map((turn) => {
    if (turn.id !== assistantId) return turn;
    const next = { ...turn };
    switch (event.event) {
      case "route.decision":
        next.runId = event.data.run_id;
        next.specialists = event.data.specialists;
        next.routeReasoning = event.data.reasoning;
        next.confidence = event.data.confidence;
        next.perSpecialistText = next.perSpecialistText || {};
        return next;
      case "clarification.requested":
        next.status = "clarification";
        next.clarificationQuestion = event.data.question;
        next.text = event.data.question;
        return next;
      case "specialist.started":
        next.specialists = Array.from(new Set([...(next.specialists || []), event.data.specialist_id]));
        return next;
      case "specialist.delta":
        next.perSpecialistText = {
          ...(next.perSpecialistText || {}),
          [event.data.specialist_id]:
            (next.perSpecialistText?.[event.data.specialist_id] || "") + event.data.text,
        };
        return next;
      case "specialist.complete":
        next.perSpecialistText = {
          ...(next.perSpecialistText || {}),
          [event.data.specialist_id]: event.data.text,
        };
        return next;
      case "specialist.tool":
        setTraces((prev) => [
          ...prev,
          {
            run_id: event.data.run_id,
            specialist_id: event.data.specialist_id,
            tool: event.data.tool,
            input: event.data.input,
            status: event.data.status,
            latency_ms: event.data.latency_ms,
            mock: event.data.mock,
          },
        ]);
        return next;
      case "synthesis.delta":
        // Streamed synthesis text: only show once synthesis.complete fires.
        return next;
      case "synthesis.complete":
        next.text = event.data.text;
        return next;
      case "run.complete":
        next.status = "complete";
        if (typeof event.data.cost_usd === "number") next.costUsd = event.data.cost_usd;
        if (typeof event.data.total_ms === "number") next.totalMs = event.data.total_ms;
        return next;
      case "run.error":
        next.status = "error";
        next.text = next.text || `Error: ${event.data.message}`;
        return next;
      default:
        return next;
    }
  });
}

function Header({
  catalog,
  forced,
  onForce,
  onInspect,
}: {
  catalog: AgentsCatalog | null;
  forced: string | null;
  onForce: (id: string | null) => void;
  onInspect: (rid: string) => void;
}) {
  const ids = catalog?.specialists.filter((s) => s.available).map((s) => s.id) ?? Object.keys(SPECIALIST_META);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-2.5">
      <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-700">
        <Sparkles className="h-4 w-4 text-purple-600" />
        Multi-Agent Cloud Operations
      </div>
      <span className="text-xs text-gray-400">·</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onForce(null)}
          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
            forced === null
              ? "border-purple-300 bg-purple-50 text-purple-800"
              : "border-gray-200 text-gray-600 hover:bg-gray-50"
          }`}
        >
          Auto-route
        </button>
        {ids.map((id) => (
          <SpecialistBadge key={id} id={id} active={forced === id} onClick={() => onForce(forced === id ? null : id)} />
        ))}
      </div>
      <Link
        href="/platform/cloud-ops/connectors"
        className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 transition hover:bg-gray-50 hover:text-purple-700"
        title="View connector maturity (live / mock / not configured)"
      >
        <Plug className="h-3.5 w-3.5" />
        Connectors
      </Link>
    </div>
  );
}

function WelcomeCard() {
  return (
    <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-6 text-center">
      <Sparkles className="mx-auto h-6 w-6 text-purple-500" />
      <h2 className="mt-2 text-base font-semibold text-gray-800">Ask a multi-domain ops question</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">
        Diana coordinates seven specialists — FinOps, SRE, Network, Security,
        Compliance, Platform Engineering and Solutions Architect — and merges
        their replies with attribution.  Try a cross-domain prompt below.
      </p>
      <ul className="mx-auto mt-3 grid max-w-xl grid-cols-1 gap-2 text-left text-xs text-gray-600 md:grid-cols-2">
        <li className="rounded-md border border-gray-200 bg-white px-3 py-2">
          <strong className="text-gray-800">FinOps + SRE:</strong> Why did our Cloud SQL spend jump 25% this week and is latency rising?
        </li>
        <li className="rounded-md border border-gray-200 bg-white px-3 py-2">
          <strong className="text-gray-800">Security:</strong> Are there over-privileged IAM bindings in our prod project?
        </li>
        <li className="rounded-md border border-gray-200 bg-white px-3 py-2">
          <strong className="text-gray-800">Network:</strong> Is api.example.com TLS cert about to expire?
        </li>
        <li className="rounded-md border border-gray-200 bg-white px-3 py-2">
          <strong className="text-gray-800">Architecture:</strong> Design a multi-region failover for our checkout flow.
        </li>
      </ul>
    </div>
  );
}

function ChatTurnView({ turn, onInspect }: { turn: ChatTurn; onInspect: (rid: string) => void }) {
  if (turn.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-md bg-purple-600 px-3.5 py-2 text-sm text-white shadow-sm">
          {turn.text}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {turn.specialists && turn.specialists.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <MessageSquare className="h-3.5 w-3.5 text-gray-400" />
          <span className="text-[11px] uppercase tracking-wide text-gray-400">Specialists</span>
          {turn.specialists.map((sid) => (
            <SpecialistBadge key={sid} id={sid} />
          ))}
          {turn.runId && (
            <button
              type="button"
              onClick={() => onInspect(turn.runId!)}
              className="ml-auto text-[11px] text-blue-600 hover:underline"
            >
              Inspect run
            </button>
          )}
        </div>
      )}

      {turn.routeReasoning && (
        <div className="text-[11px] italic text-gray-400">{turn.routeReasoning}</div>
      )}

      {turn.status === "running" && !turn.text && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Coordinator is routing & specialists are working…
        </div>
      )}

      {/* Per-specialist sections */}
      {turn.perSpecialistText &&
        Object.keys(turn.perSpecialistText).length > 0 &&
        !turn.text && (
          <div className="space-y-3">
            {Object.entries(turn.perSpecialistText).map(([sid, text]) => (
              <div key={sid} className="rounded-2xl rounded-bl-md border border-gray-200 bg-white px-3.5 py-2 text-sm shadow-sm">
                <div className="mb-1 flex items-center gap-1.5">
                  <SpecialistBadge id={sid} />
                </div>
                <div className="prose prose-sm max-w-none whitespace-pre-wrap text-gray-800">{text}</div>
              </div>
            ))}
          </div>
        )}

      {turn.text && (
        <div className="rounded-2xl rounded-bl-md border border-gray-200 bg-white px-3.5 py-2 text-sm shadow-sm">
          <div className="prose prose-sm max-w-none whitespace-pre-wrap text-gray-800">{turn.text}</div>
          {(turn.totalMs !== undefined || turn.costUsd !== undefined) && (
            <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-2 text-[11px] text-gray-400">
              {turn.totalMs !== undefined && <span>{turn.totalMs}ms</span>}
              {turn.costUsd !== undefined && turn.costUsd > 0 && <span>${turn.costUsd.toFixed(4)}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ComposerBar({
  value,
  onChange,
  onSubmit,
  disabled,
  forced,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled: boolean;
  forced: string | null;
}) {
  return (
    <div className="border-t border-gray-100 px-3 py-3">
      {forced && (
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-purple-50 px-2 py-1 text-[11px] text-purple-700">
          Forcing specialist: {specialistMeta(forced).short}
        </div>
      )}
      <div className="flex items-end gap-2">
        <textarea
          rows={1}
          value={value}
          onChange={(e: any) => onChange(e.target.value)}
          onKeyDown={(e: any) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSubmit();
            }
          }}
          placeholder="Ask about cost, reliability, security, network, compliance, platform or architecture…"
          className="flex-1 resize-none rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm shadow-inner outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-200"
        />
        <button
          type="button"
          onClick={onSubmit}
          disabled={disabled || !value.trim()}
          className="inline-flex items-center justify-center rounded-xl bg-purple-600 px-3 py-2 text-white shadow-sm transition disabled:cursor-not-allowed disabled:bg-gray-300 enabled:hover:bg-purple-700"
        >
          {disabled ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
