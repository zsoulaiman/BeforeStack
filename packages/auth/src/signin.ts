import { and, eq } from "drizzle-orm";
import type { Database } from "@presales/db";
import { schema } from "@presales/db";
import type { SignInInput } from "@presales/schemas";
import { signInInputSchema } from "@presales/schemas";
import { verifyPassword } from "./password";
import { decryptSecret } from "./crypto";
import { verifyTotpCode } from "./totp";

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid email or password.");
  }
}

export class TotpRequiredError extends Error {
  constructor() {
    super("A verification code is required to sign in.");
  }
}

export class InvalidTotpError extends Error {
  constructor() {
    super("Invalid verification code.");
  }
}

export interface SignInResult {
  user: typeof schema.users.$inferSelect;
  activeTenantId: string | null;
}

/**
 * Verifies credentials and, if enrolled, a TOTP code. Deliberately returns the *same*
 * `InvalidCredentialsError` for "no such user" and "wrong password" so the endpoint never
 * discloses account existence via timing or message differences.
 */
export async function authenticate(db: Database, rawInput: SignInInput): Promise<SignInResult> {
  const input = signInInputSchema.parse(rawInput);

  const user = await db.query.users.findFirst({ where: eq(schema.users.email, input.email) });
  if (!user || !user.passwordHash) {
    // Run a hash verification anyway against a fixed dummy hash to keep timing consistent
    // regardless of whether the account exists.
    await verifyPassword(
      "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      input.password,
    ).catch(() => false);
    throw new InvalidCredentialsError();
  }

  const passwordValid = await verifyPassword(user.passwordHash, input.password);
  if (!passwordValid) throw new InvalidCredentialsError();

  if (user.totpEnabled) {
    if (!input.totpCode) throw new TotpRequiredError();
    if (!user.totpSecretEncrypted) throw new InvalidTotpError();
    const secret = decryptSecret(user.totpSecretEncrypted);
    const valid = await verifyTotpCode(secret, input.totpCode);
    if (!valid) throw new InvalidTotpError();
  }

  await db
    .update(schema.users)
    .set({ lastLoginAt: new Date() })
    .where(eq(schema.users.id, user.id));

  const membership = await db.query.memberships.findFirst({
    where: and(eq(schema.memberships.userId, user.id), eq(schema.memberships.status, "ACTIVE")),
  });

  return { user, activeTenantId: membership?.tenantId ?? null };
}
