import "dotenv/config";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@presales/db";
import { jobHandlers } from "./handlers";
import { logger } from "./logger";

const POLL_INTERVAL_MS = 1000;
const MAX_ATTEMPTS = 5;
const BASE_BACKOFF_MS = 2000;

interface ClaimedRow extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  attempts: number;
}

/** Claims and processes exactly one pending outbox row using `FOR UPDATE SKIP LOCKED`, so
 * multiple worker processes can run concurrently without double-processing an event. */
async function processOne(): Promise<boolean> {
  const db = getDb();

  const claimed = await db.transaction(async (tx) => {
    const result = await tx.execute<ClaimedRow>(sql`
      SELECT id, tenant_id, event_type, payload, attempts
      FROM outbox_events
      WHERE status = 'PENDING' AND available_at <= now()
      ORDER BY created_at
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    `);
    const row = result.rows[0];
    if (!row) return null;

    await tx.execute(sql`UPDATE outbox_events SET status = 'PROCESSING' WHERE id = ${row.id}`);
    return row;
  });

  if (!claimed) return false;

  const handler = jobHandlers[claimed.event_type];
  if (!handler) {
    logger.warn(
      { eventType: claimed.event_type, id: claimed.id },
      "No handler registered for outbox event type",
    );
    await db.execute(
      sql`UPDATE outbox_events SET status = 'FAILED', last_error = 'no handler registered', processed_at = now() WHERE id = ${claimed.id}`,
    );
    return true;
  }

  try {
    await handler({ db, tenantId: claimed.tenant_id, payload: claimed.payload });
    await db.execute(
      sql`UPDATE outbox_events SET status = 'PROCESSED', processed_at = now() WHERE id = ${claimed.id}`,
    );
    logger.info({ eventType: claimed.event_type, id: claimed.id }, "Outbox event processed");
  } catch (error) {
    const attempts = claimed.attempts + 1;
    const message = error instanceof Error ? error.message : String(error);
    if (attempts >= MAX_ATTEMPTS) {
      await db.execute(
        sql`UPDATE outbox_events SET status = 'FAILED', attempts = ${attempts}, last_error = ${message}, processed_at = now() WHERE id = ${claimed.id}`,
      );
      logger.error(
        { eventType: claimed.event_type, id: claimed.id, attempts },
        "Outbox event failed permanently",
      );
    } else {
      const backoffMs = BASE_BACKOFF_MS * 2 ** (attempts - 1);
      await db.execute(sql`
        UPDATE outbox_events
        SET status = 'PENDING', attempts = ${attempts}, last_error = ${message},
            available_at = now() + (${backoffMs}::text || ' milliseconds')::interval
        WHERE id = ${claimed.id}
      `);
      logger.warn(
        { eventType: claimed.event_type, id: claimed.id, attempts, backoffMs },
        "Outbox event failed, retrying",
      );
    }
  }

  return true;
}

async function main() {
  logger.info("Outbox worker starting");
  let shuttingDown = false;
  process.on("SIGTERM", () => (shuttingDown = true));
  process.on("SIGINT", () => (shuttingDown = true));

  while (!shuttingDown) {
    const processed = await processOne().catch((error: unknown) => {
      logger.error({ error }, "Worker loop error");
      return false;
    });
    if (!processed) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }

  logger.info("Outbox worker shutting down");
  await closeDb();
}

main().catch((error: unknown) => {
  logger.error({ error }, "Fatal worker error");
  process.exitCode = 1;
});
