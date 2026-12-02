import { z } from "zod";
import { OPPORTUNITY_STAGES } from "./enums";

export const createOpportunityInputSchema = z.object({
  name: z.string().trim().min(2).max(200),
  customerAccountName: z.string().trim().min(1).max(200),
  estimatedValue: z.number().nonnegative().max(1_000_000_000).nullable().optional(),
  currency: z.string().length(3).default("USD"),
  description: z.string().trim().max(5000).optional(),
});
export type CreateOpportunityInput = z.infer<typeof createOpportunityInputSchema>;

export const updateOpportunityInputSchema = z.object({
  opportunityId: z.uuid(),
  name: z.string().trim().min(2).max(200).optional(),
  estimatedValue: z.number().nonnegative().max(1_000_000_000).nullable().optional(),
  description: z.string().trim().max(5000).optional(),
  stage: z.enum(OPPORTUNITY_STAGES).optional(),
});
export type UpdateOpportunityInput = z.infer<typeof updateOpportunityInputSchema>;

export const addStakeholderInputSchema = z.object({
  opportunityId: z.uuid(),
  name: z.string().trim().min(1).max(200),
  title: z.string().trim().max(200).optional(),
  email: z.email().optional(),
  role: z
    .enum(["ECONOMIC_BUYER", "CHAMPION", "TECHNICAL_EVALUATOR", "INFLUENCER", "OTHER"])
    .default("OTHER"),
  notes: z.string().trim().max(2000).optional(),
});
export type AddStakeholderInput = z.infer<typeof addStakeholderInputSchema>;
