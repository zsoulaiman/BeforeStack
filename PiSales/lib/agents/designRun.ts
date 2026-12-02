/**
 * Live "design build" state for Diana's architecture-design stream.
 *
 * Diana designs by emitting `<action>{…}</action>` blocks (clusters, services,
 * connections, complete) interleaved with prose. This module folds those raw
 * action strings into one accumulating `DesignRunState` via a pure reducer, so
 * any Diana chat surface can render a live "thinking & track" trace card of the
 * build — what layer/service/connection she just added — without re-parsing.
 *
 * Pure and dependency-free so it can be unit-tested in isolation.
 */

export type DesignItemKind =
  | "cluster"
  | "service"
  | "connection"
  | "complete"
  | "remove"
  | "clear";

export interface DesignItem {
  kind: DesignItemKind;
  label?: string; // service label / cluster name / removed key
  cluster?: string; // the layer a service belongs to
  from?: string; // connection source key
  to?: string; // connection target key
  message?: string; // purpose / data-flow description (Diana's narration)
}

export interface DesignRunState {
  status: "building" | "complete";
  startedAt: number;
  elapsedMs: number;
  items: DesignItem[];
  clusters: string[]; // unique cluster/layer names, in order of first appearance
  serviceCount: number;
  connectionCount: number;
  /** Latest narration (a service/connection purpose) — drives the "thinking" line. */
  lastMessage?: string;
}

export function createDesignRun(): DesignRunState {
  return {
    status: "building",
    startedAt: Date.now(),
    elapsedMs: 0,
    items: [],
    clusters: [],
    serviceCount: 0,
    connectionCount: 0,
  };
}

/** Strip the `<action>` wrapper (if present) and parse the inner JSON. */
function parseAction(rawAction: string): Record<string, unknown> | null {
  const json = rawAction
    .replace(/^\s*<action>/i, "")
    .replace(/<\/action>\s*$/i, "")
    .trim();
  if (!json.startsWith("{")) return null;
  try {
    const obj = JSON.parse(json);
    return obj && typeof obj === "object" ? (obj as Record<string, unknown>) : null;
  } catch {
    return null; // incomplete/streaming JSON — ignore until it's whole
  }
}

/**
 * Fold one raw `<action>…</action>` (or bare JSON) string into the run state.
 * Returns the same reference when the action is unparseable/irrelevant so callers
 * can skip a state update.
 */
export function recordDesignAction(
  state: DesignRunState,
  rawAction: string,
): DesignRunState {
  const obj = parseAction(rawAction);
  if (!obj) return state;
  const type = String(obj.type || "").toLowerCase();
  const str = (v: unknown): string | undefined =>
    typeof v === "string" && v.trim() ? v.trim() : undefined;

  const next: DesignRunState = {
    ...state,
    items: [...state.items],
    clusters: [...state.clusters],
  };

  switch (type) {
    case "cluster": {
      const name = str(obj.name);
      if (!name) return state;
      if (!next.clusters.includes(name)) next.clusters.push(name);
      next.items.push({ kind: "cluster", label: name });
      break;
    }
    case "service": {
      next.serviceCount += 1;
      next.lastMessage = str(obj.message) || str(obj.label);
      next.items.push({
        kind: "service",
        label: str(obj.label) || str(obj.key) || "service",
        cluster: str(obj.cluster),
        message: str(obj.message),
      });
      break;
    }
    case "connection": {
      next.connectionCount += 1;
      next.lastMessage = str(obj.message) || str(obj.label) || next.lastMessage;
      next.items.push({
        kind: "connection",
        from: str(obj.from),
        to: str(obj.to),
        label: str(obj.label),
        message: str(obj.message),
      });
      break;
    }
    case "remove": {
      next.items.push({ kind: "remove", label: str(obj.key) });
      break;
    }
    case "clear": {
      // Provider conversion / reset: drop accumulated structure, keep timing.
      return {
        ...next,
        items: [{ kind: "clear", message: str(obj.message) }],
        clusters: [],
        serviceCount: 0,
        connectionCount: 0,
        elapsedMs: Date.now() - next.startedAt,
      };
    }
    case "complete": {
      next.items.push({ kind: "complete", message: str(obj.message) });
      break;
    }
    default:
      return state; // not an architecture action we track
  }

  next.elapsedMs = Date.now() - next.startedAt;
  return next;
}

/** Mark the run finished (called at stream end). */
export function finalizeDesignRun(state: DesignRunState): DesignRunState {
  return { ...state, status: "complete", elapsedMs: Date.now() - state.startedAt };
}

/** True once the run produced at least one architecture action worth showing. */
export function hasDesignContent(state: DesignRunState | undefined): boolean {
  return !!state && (state.serviceCount > 0 || state.clusters.length > 0);
}
