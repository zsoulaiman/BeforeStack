import { z } from "zod";
import type { Database } from "@presales/db";
import { schema } from "@presales/db";

export interface JobHandlerContext {
  db: Database;
  tenantId: string;
  payload: Record<string, unknown>;
}

export type JobHandler = (ctx: JobHandlerContext) => Promise<void>;

const opportunityCreatedPayloadSchema = z.object({
  opportunityId: z.uuid(),
  ownerUserId: z.uuid(),
  name: z.string(),
});

/**
 * Example end-to-end handler: turns an `opportunity.created` outbox event into an in-app
 * notification for the owner. Demonstrates the full outbox -> worker -> side-effect path that
 * later increments (RFP deadlines, partner engagement timers, proposal reminders) build on.
 */
const handleOpportunityCreated: JobHandler = async ({ db, tenantId, payload }) => {
  const parsed = opportunityCreatedPayloadSchema.parse(payload);
  await db.insert(schema.notifications).values({
    tenantId,
    userId: parsed.ownerUserId,
    type: "opportunity.created",
    title: "Opportunity created",
    body: `"${parsed.name}" is ready for discovery.`,
    resourceType: "opportunity",
    resourceId: parsed.opportunityId,
  });
};

export const jobHandlers: Record<string, JobHandler> = {
  "opportunity.created": handleOpportunityCreated,
};
