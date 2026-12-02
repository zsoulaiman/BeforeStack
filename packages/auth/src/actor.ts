import { and, eq } from "drizzle-orm";
import type { Database } from "@presales/db";
import { schema } from "@presales/db";
import type { ActorContext } from "@presales/domain";
import { getSessionByToken } from "./session";

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Resolves a session cookie into the `ActorContext` every domain command requires. Returns
 * `null` for anything invalid (expired/revoked session, no active tenant, no membership) — the
 * caller (API route / server action) is responsible for turning that into a 401.
 */
export async function resolveActorContext(
  db: Database,
  token: string,
  meta: RequestMeta = {},
): Promise<ActorContext | null> {
  const session = await getSessionByToken(db, token);
  if (!session || !session.activeTenantId) return null;

  const membership = await db.query.memberships.findFirst({
    where: and(
      eq(schema.memberships.tenantId, session.activeTenantId),
      eq(schema.memberships.userId, session.userId),
      eq(schema.memberships.status, "ACTIVE"),
    ),
  });
  if (!membership) return null;

  return {
    tenantId: session.activeTenantId,
    userId: session.userId,
    role: membership.role,
    actorType: "USER",
    ipAddress: meta.ipAddress ?? null,
    userAgent: meta.userAgent ?? null,
  };
}
