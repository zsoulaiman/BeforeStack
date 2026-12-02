import { z } from "zod";

/** Every consequential mutation writes one of these — blueprint §15.3 / §19.3. */
export const auditEventInputSchema = z.object({
  tenantId: z.uuid(),
  actorUserId: z.uuid().nullable(),
  actorType: z.enum(["USER", "SYSTEM", "AI"]),
  action: z.string().max(100),
  resourceType: z.string().max(100),
  resourceId: z.string().max(100).nullable(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  ipAddress: z.string().max(64).nullable().optional(),
  userAgent: z.string().max(500).nullable().optional(),
});
export type AuditEventInput = z.infer<typeof auditEventInputSchema>;
