import { z } from "zod";
import {
  AI_REVIEW_STATUSES,
  AI_VALIDATION_STATUSES,
  MODEL_TIERS,
  TOOL_SIDE_EFFECT_CLASSES,
} from "./enums";

export const aiRunRecordSchema = z.object({
  id: z.uuid(),
  tenantId: z.uuid(),
  opportunityId: z.uuid().nullable(),
  taskType: z.string().max(100),
  modelTier: z.enum(MODEL_TIERS),
  provider: z.string().max(50),
  model: z.string().max(100),
  promptVersion: z.string().max(50),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  costUsd: z.number().nonnegative(),
  latencyMs: z.number().int().nonnegative(),
  traceId: z.string().max(100).nullable(),
  confidence: z.number().min(0).max(1).nullable(),
  validationStatus: z.enum(AI_VALIDATION_STATUSES),
  humanReviewStatus: z.enum(AI_REVIEW_STATUSES),
});
export type AiRunRecord = z.infer<typeof aiRunRecordSchema>;

export const toolDefinitionMetaSchema = z.object({
  id: z.string().max(100),
  name: z.string().max(200),
  description: z.string().max(1000),
  sideEffectClass: z.enum(TOOL_SIDE_EFFECT_CLASSES),
  tenantScoped: z.boolean(),
  timeoutMs: z.number().int().positive().max(120_000),
  version: z.string().max(20),
});
export type ToolDefinitionMeta = z.infer<typeof toolDefinitionMetaSchema>;

export const dianaChatRequestSchema = z.object({
  opportunityId: z.uuid(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(20_000),
      }),
    )
    .min(1)
    .max(100),
});
export type DianaChatRequest = z.infer<typeof dianaChatRequestSchema>;
