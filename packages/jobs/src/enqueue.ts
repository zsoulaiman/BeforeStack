import type { Database } from "@presales/db";
import { schema } from "@presales/db";

/**
 * Anything with `.insert()` — the top-level `Database` or a `tx` inside a transaction. Callers
 * must enqueue in the *same transaction* as the domain mutation that triggers the event
 * (transactional outbox pattern, blueprint §12.3 / stack §25): if the transaction rolls back, the
 * event never existed.
 */
type Executor = Pick<Database, "insert">;

export interface OutboxEventDraft {
  tenantId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

export async function enqueueOutboxEvent(
  executor: Executor,
  draft: OutboxEventDraft,
): Promise<void> {
  await executor.insert(schema.outboxEvents).values({
    tenantId: draft.tenantId,
    eventType: draft.eventType,
    payload: draft.payload,
  });
}
