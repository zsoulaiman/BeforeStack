/**
 * Single-run state for an embedded multi-agent cloud-ops run.
 *
 * Wraps the raw `streamAgentChat` SSE stream (from `./client`) into one
 * accumulating `OpsRunState` via a pure reducer, so any Diana chat surface can
 * drive an inline trace card without re-implementing event handling.
 *
 * Event payload semantics (verified against claude_chatbot/agents/coordinator.py):
 *   - `specialist.delta`  -> incremental token chunks (APPEND).
 *   - `synthesis.delta`   -> the full synthesized text (REPLACE).
 *   - `synthesis.complete`-> authoritative full text (REPLACE).
 */

import { streamAgentChat } from "./client";
import type { AgentEvent } from "./types";

export interface OpsToolCall {
  specialistId: string;
  tool: string;
  input: Record<string, unknown>;
  status: "ok" | "error" | "not_configured" | "running";
  latencyMs: number;
  mock?: boolean;
}

export type OpsRunStatus = "running" | "complete" | "error" | "clarification";

export interface OpsRunState {
  /** local id (chat message id this run belongs to) */
  id: string;
  /** backend run id (once route.decision arrives) */
  runId?: string;
  status: OpsRunStatus;
  specialists: string[];
  routeReasoning?: string;
  confidence?: number;
  clarificationQuestion?: string;
  tools: OpsToolCall[];
  perSpecialist: Record<string, string>;
  /** synthesized answer text */
  text: string;
  costUsd?: number;
  totalMs?: number;
  error?: string;
}

export function createOpsRun(id: string): OpsRunState {
  return { id, status: "running", specialists: [], tools: [], perSpecialist: {}, text: "" };
}

/** Pure reducer: fold one AgentEvent into the run state. */
export function reduceOpsEvent(state: OpsRunState, event: AgentEvent): OpsRunState {
  switch (event.event) {
    case "route.decision":
      return {
        ...state,
        runId: event.data.run_id,
        specialists: event.data.specialists || [],
        routeReasoning: event.data.reasoning,
        confidence: event.data.confidence,
      };
    case "clarification.requested":
      return {
        ...state,
        status: "clarification",
        clarificationQuestion: event.data.question,
        text: event.data.question,
      };
    case "specialist.started":
      return {
        ...state,
        specialists: Array.from(new Set([...(state.specialists || []), event.data.specialist_id])),
      };
    case "specialist.tool":
      return {
        ...state,
        tools: [
          ...state.tools,
          {
            specialistId: event.data.specialist_id,
            tool: event.data.tool,
            input: event.data.input,
            status: event.data.status,
            latencyMs: event.data.latency_ms,
            mock: event.data.mock,
          },
        ],
      };
    case "specialist.delta":
      return {
        ...state,
        perSpecialist: {
          ...state.perSpecialist,
          [event.data.specialist_id]:
            (state.perSpecialist[event.data.specialist_id] || "") + event.data.text,
        },
      };
    case "specialist.complete":
      return {
        ...state,
        perSpecialist: { ...state.perSpecialist, [event.data.specialist_id]: event.data.text },
      };
    case "synthesis.delta":
    case "synthesis.complete":
      // Full text in both cases — replace rather than append.
      return { ...state, text: event.data.text };
    case "run.complete": {
      const patch: Partial<OpsRunState> = {
        status: state.status === "clarification" ? "clarification" : "complete",
      };
      if (typeof event.data.cost_usd === "number") patch.costUsd = event.data.cost_usd;
      if (typeof event.data.total_ms === "number") patch.totalMs = event.data.total_ms;
      return { ...state, ...patch };
    }
    case "run.error":
      return {
        ...state,
        status: "error",
        error: event.data.message,
        text: state.text || `Error: ${event.data.message}`,
      };
    default:
      return state;
  }
}

export interface StreamOpsRunOptions {
  message: string;
  history?: { role: "user" | "assistant"; content: string }[];
  conversationId?: string;
  forceSpecialists?: string[];
  signal?: AbortSignal;
  /** local id to associate with the run (e.g. the assistant message id) */
  runId?: string;
  /** called on every state transition so the UI can re-render live */
  onState: (state: OpsRunState) => void;
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ops-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Stream a multi-agent run, threading state through the reducer. Resolves with
 *  the final state. Never throws for stream-level issues — they land as an
 *  `error` status so the caller can render gracefully. */
export async function streamOpsRun(opts: StreamOpsRunOptions): Promise<OpsRunState> {
  let state = createOpsRun(opts.runId || newId());
  opts.onState(state);

  try {
    const streamOpts: Parameters<typeof streamAgentChat>[0] = {
      message: opts.message,
      onEvent: (event: AgentEvent) => {
        state = reduceOpsEvent(state, event);
        opts.onState(state);
      },
    };
    if (opts.history) streamOpts.history = opts.history;
    if (opts.conversationId) streamOpts.conversationId = opts.conversationId;
    if (opts.forceSpecialists) streamOpts.forceSpecialists = opts.forceSpecialists;
    if (opts.signal) streamOpts.signal = opts.signal;

    await streamAgentChat(streamOpts);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    state = { ...state, status: "error", error: message, text: state.text || `Error: ${message}` };
    opts.onState(state);
    return state;
  }

  // Defensive: if the backend closed the stream without a terminal event.
  if (state.status === "running") {
    state = state.text
      ? { ...state, status: "complete" }
      : { ...state, status: "error", error: "Stream ended without a result." };
    opts.onState(state);
  }
  return state;
}
