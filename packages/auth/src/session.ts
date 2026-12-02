import { and, eq, gt, isNull } from "drizzle-orm";
import type { Database } from "@presales/db";
import { schema } from "@presales/db";
import { generateSessionToken, hashSessionToken } from "./crypto";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface CreateSessionInput {
  userId: string;
  activeTenantId?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}

/** Returns the raw token (set as the httpOnly cookie value) — only its hash is ever persisted. */
export async function createSession(
  db: Database,
  input: CreateSessionInput,
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(schema.sessions).values({
    userId: input.userId,
    activeTenantId: input.activeTenantId ?? null,
    tokenHash: hashSessionToken(token),
    userAgent: input.userAgent ?? null,
    ipAddress: input.ipAddress ?? null,
    expiresAt,
  });

  return { token, expiresAt };
}

export async function getSessionByToken(db: Database, token: string) {
  const tokenHash = hashSessionToken(token);
  return db.query.sessions.findFirst({
    where: and(
      eq(schema.sessions.tokenHash, tokenHash),
      isNull(schema.sessions.revokedAt),
      gt(schema.sessions.expiresAt, new Date()),
    ),
    with: { user: true },
  });
}

export async function revokeSession(db: Database, token: string): Promise<void> {
  const tokenHash = hashSessionToken(token);
  await db
    .update(schema.sessions)
    .set({ revokedAt: new Date() })
    .where(eq(schema.sessions.tokenHash, tokenHash));
}

/** Revokes every session for a user — e.g. on password change (blueprint §15.1 session revocation). */
export async function revokeAllSessionsForUser(db: Database, userId: string): Promise<void> {
  await db
    .update(schema.sessions)
    .set({ revokedAt: new Date() })
    .where(eq(schema.sessions.userId, userId));
}
