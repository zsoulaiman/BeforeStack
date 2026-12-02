import { z } from "zod";
import { REQUIREMENT_KINDS, REQUIREMENT_SOURCE_TYPES } from "./enums";

export const createRequirementInputSchema = z.object({
  opportunityId: z.uuid(),
  title: z.string().trim().min(2).max(300),
  detail: z.string().trim().max(4000).optional(),
  kind: z.enum(REQUIREMENT_KINDS),
  sourceType: z.enum(REQUIREMENT_SOURCE_TYPES).default("MANUAL"),
  sourceReference: z.string().trim().max(2000).optional(),
  isAssumption: z.boolean().default(false),
});
export type CreateRequirementInput = z.infer<typeof createRequirementInputSchema>;

export const reviewRequirementInputSchema = z.object({
  requirementId: z.uuid(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  editedTitle: z.string().trim().min(2).max(300).optional(),
  editedDetail: z.string().trim().max(4000).optional(),
});
export type ReviewRequirementInput = z.infer<typeof reviewRequirementInputSchema>;

/**
 * Structured-output contract for the AI requirement-extraction tool
 * (`propose_requirements_from_text`). Enforced with `generateObject`/`streamObject`
 * so the model cannot return free-form prose in place of the domain shape.
 */
export const extractedRequirementSchema = z.object({
  title: z.string().trim().min(2).max(300),
  detail: z.string().trim().max(4000),
  kind: z.enum(REQUIREMENT_KINDS),
  isAssumption: z
    .boolean()
    .describe("true if this was inferred rather than explicitly stated by the customer"),
  quote: z
    .string()
    .trim()
    .max(1000)
    .describe("the verbatim source sentence(s) this requirement was derived from, for provenance"),
  confidence: z.number().min(0).max(1),
});
export type ExtractedRequirement = z.infer<typeof extractedRequirementSchema>;

export const extractedRequirementSetSchema = z.object({
  requirements: z.array(extractedRequirementSchema).max(50),
  openQuestions: z
    .array(z.string().trim().max(500))
    .max(20)
    .describe("ambiguities or missing information that should be clarified with the customer"),
});
export type ExtractedRequirementSet = z.infer<typeof extractedRequirementSetSchema>;

export const requirementExtractionRequestSchema = z.object({
  opportunityId: z.uuid(),
  sourceText: z.string().trim().min(20).max(50_000),
  sourceLabel: z.string().trim().max(200).default("Pasted text"),
});
export type RequirementExtractionRequest = z.infer<typeof requirementExtractionRequestSchema>;
