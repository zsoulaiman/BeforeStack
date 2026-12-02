import type { Database } from "@presales/db";
import { schema } from "@presales/db";
import type { AiReviewStatus, AiValidationStatus, ModelTier } from "@presales/schemas";

export interface RecordAiRunInput {
  tenantId: string;
  opportunityId?: string | null;
  requestedByUserId?: string | null;
  taskType: string;
  modelTier: ModelTier;
  provider: string;
  model: string;
  promptVersion: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  traceId?: string | null;
  confidence?: number | null;
  validationStatus?: AiValidationStatus;
  humanReviewStatus?: AiReviewStatus;
  errorMessage?: string | null;
}

/**
 * Writes exactly one `AIRun` row — blueprint §8.3. Every model call in this package (Diana, the
 * requirement-extraction tool, and every specialist agent added later) must call this before
 * returning, success or failure, so cost/latency/quality are always reconstructable.
 */
export async function recordAiRun(db: Database, input: RecordAiRunInput) {
  const [run] = await db
    .insert(schema.aiRuns)
    .values({
      tenantId: input.tenantId,
      opportunityId: input.opportunityId ?? null,
      requestedByUserId: input.requestedByUserId ?? null,
      taskType: input.taskType,
      modelTier: input.modelTier,
      provider: input.provider,
      model: input.model,
      promptVersion: input.promptVersion,
      inputTokens: input.inputTokens,
      outputTokens: input.outputTokens,
      costUsd: input.costUsd.toFixed(6),
      latencyMs: input.latencyMs,
      traceId: input.traceId ?? null,
      confidence: input.confidence != null ? input.confidence.toFixed(2) : null,
      validationStatus: input.validationStatus ?? "UNVERIFIED",
      humanReviewStatus: input.humanReviewStatus ?? "NOT_REQUIRED",
      errorMessage: input.errorMessage ?? null,
    })
    .returning();
  if (!run) throw new Error("Failed to record AI run");
  return run;
}
