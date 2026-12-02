/**
 * Wire types for the Multi-Agent Cloud Operations system.
 *
 * Keep in lockstep with claude_chatbot/agents/streaming.py.
 */

export type AgentEventType =
  | "route.decision"
  | "clarification.requested"
  | "specialist.started"
  | "specialist.tool"
  | "specialist.delta"
  | "specialist.complete"
  | "synthesis.delta"
  | "synthesis.complete"
  | "run.complete"
  | "run.error";

export interface RouteDecision {
  run_id: string;
  specialists: string[];
  reasoning: string;
  confidence: number;
  needs_clarification: boolean;
  clarification_question: string | null;
  forced?: boolean;
}

export interface SpecialistStarted {
  run_id: string;
  specialist_id: string;
  title?: string;
}

export interface SpecialistToolEvent {
  run_id: string;
  specialist_id: string;
  tool: string;
  input: Record<string, unknown>;
  status: "ok" | "error" | "not_configured";
  latency_ms: number;
  mock: boolean;
}

export interface SpecialistDelta {
  run_id: string;
  specialist_id: string;
  text: string;
}

export interface SpecialistComplete {
  run_id: string;
  specialist_id: string;
  text: string;
  tokens?: { input: number; output: number };
  tools_used: SpecialistToolEvent[];
  duration_ms: number;
}

export interface SynthesisEvent {
  run_id: string;
  text: string;
  attributions?: { specialist_id: string; span: [number, number] | null }[];
}

export interface RunComplete {
  run_id: string;
  total_ms: number;
  status: "complete" | "clarification" | "error";
  cost_usd?: number;
  total_tokens?: { input: number; output: number };
}

export interface RunError {
  message: string;
}

export type AgentEvent =
  | { event: "route.decision"; data: RouteDecision }
  | { event: "clarification.requested"; data: { run_id: string; question: string } }
  | { event: "specialist.started"; data: SpecialistStarted }
  | { event: "specialist.tool"; data: SpecialistToolEvent }
  | { event: "specialist.delta"; data: SpecialistDelta }
  | { event: "specialist.complete"; data: SpecialistComplete }
  | { event: "synthesis.delta"; data: SynthesisEvent }
  | { event: "synthesis.complete"; data: SynthesisEvent }
  | { event: "run.complete"; data: RunComplete }
  | { event: "run.error"; data: RunError };

export interface SpecialistCatalogEntry {
  id: string;
  title: string;
  description: string;
  capabilities: string[];
  category: string;
  model: string;
  available: boolean;
  tools: {
    name: string;
    description: string;
    is_mock: boolean;
    requires_integration?: string | null;
    enabled: boolean;
  }[];
}

export interface AgentsCatalog {
  specialists: SpecialistCatalogEntry[];
  tools: SpecialistCatalogEntry["tools"];
  tenant_id?: string | null;
}

/** Connector-maturity status for one provider (H2). */
export type ConnectorStatus = "live" | "not_configured" | "mock";

export interface ConnectorProvider {
  provider: string;
  name: string;
  category: string;
  specialists: string[];
  /** Whether a live connector ships in this release (vs. a mock placeholder). */
  real: boolean;
  /** Maturity status sourced from the backend catalog. */
  status: ConnectorStatus;
  /** Whether the live credentials actually resolve in this environment. */
  configured: boolean;
}

export interface IntegrationsCatalog {
  providers: ConnectorProvider[];
  tenant_id?: string | null;
}
