/**
 * Thin SSE client for the multi-agent ``/api/agents/chat/stream`` endpoint.
 *
 * Browsers' built-in ``EventSource`` only does GETs — we need POST with a
 * JSON body, so we use ``fetch`` + a ``ReadableStream`` reader and parse
 * the SSE ourselves.  The line-oriented format is:
 *
 *     event: <type>
 *     data: <json>
 *     <blank line>
 */

import type { AgentEvent } from "./types";

export type AgentEventHandler = (event: AgentEvent) => void;

export interface StreamOptions {
  message: string;
  conversationId?: string;
  forceSpecialists?: string[];
  history?: { role: "user" | "assistant"; content: string }[];
  metadata?: Record<string, unknown>;
  onEvent: AgentEventHandler;
  signal?: AbortSignal;
}

export async function streamAgentChat(opts: StreamOptions): Promise<void> {
  const body = {
    message: opts.message,
    conversation_id: opts.conversationId,
    force_specialists: opts.forceSpecialists,
    history: opts.history,
    metadata: opts.metadata,
  };

  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(body),
    credentials: "include",
  };
  if (opts.signal) init.signal = opts.signal;
  const res = await fetch("/api/agents/chat/stream", init);

  if (!res.ok || !res.body) {
    const errText = await safeReadText(res);
    throw new Error(`Multi-agent stream failed: ${res.status} ${errText}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE frames are separated by a blank line.
    let separatorIndex;
    while ((separatorIndex = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);
      const parsed = parseFrame(frame);
      if (parsed) {
        opts.onEvent(parsed);
      }
    }
  }
}

function parseFrame(frame: string): AgentEvent | null {
  let eventName: string | null = null;
  const dataLines: string[] = [];
  for (const rawLine of frame.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (line.startsWith(":")) continue; // SSE comment
    if (line.startsWith("event:")) {
      eventName = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trim());
    }
  }
  if (!dataLines.length) return null;
  try {
    const json = JSON.parse(dataLines.join("\n"));
    return { event: (json.event || eventName) as AgentEvent["event"], data: json.data } as AgentEvent;
  } catch (err) {
    console.warn("Failed to parse agent SSE frame", err, frame);
    return null;
  }
}

async function safeReadText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return "";
  }
}

export async function fetchAgentCatalog() {
  const res = await fetch("/api/agents", { credentials: "include" });
  if (!res.ok) throw new Error(`Failed to fetch agent catalog: ${res.status}`);
  return (await res.json()) as import("./types").AgentsCatalog;
}

export async function fetchAgentRun(runId: string) {
  const res = await fetch(`/api/agents/runs/${encodeURIComponent(runId)}`, { credentials: "include" });
  if (!res.ok) throw new Error(`Failed to fetch run: ${res.status}`);
  return await res.json();
}

export async function fetchIntegrationsCatalog() {
  const res = await fetch("/api/agents/integrations/catalog", { credentials: "include" });
  if (!res.ok) throw new Error(`Failed to fetch integrations catalog: ${res.status}`);
  return (await res.json()) as import("./types").IntegrationsCatalog;
}
