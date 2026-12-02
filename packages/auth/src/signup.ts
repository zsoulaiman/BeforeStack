import { eq } from "drizzle-orm";
import type { Database } from "@presales/db";
import { schema } from "@presales/db";
import type { SignUpInput } from "@presales/schemas";
import { signUpInputSchema } from "@presales/schemas";
import { ConflictError, recordAuditEvent, type ActorContext } from "@presales/domain";
import { hashPassword } from "./password";

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "tenant"
  );
}

export interface SignUpResult {
  tenant: typeof schema.tenants.$inferSelect;
  user: typeof schema.users.$inferSelect;
}

/**
 * Creates a brand-new tenant with its first user as `OWNER`. This is the one place in the system
 * that legitimately runs without a pre-existing `ActorContext` — the actor is created by this
 * very operation, so authorization is implicit (anyone may create a new tenant) rather than
 * permission-checked.
 */
export async function signUp(db: Database, rawInput: SignUpInput): Promise<SignUpResult> {
  const input = signUpInputSchema.parse(rawInput);

  const existingUser = await db.query.users.findFirst({
    where: eq(schema.users.email, input.email),
  });
  if (existingUser) {
    throw new ConflictError("An account with this email already exists.");
  }

  const passwordHash = await hashPassword(input.password);
  const baseSlug = slugify(input.tenantName);

  return db.transaction(async (tx) => {
    let slug = baseSlug;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const collision = await tx.query.tenants.findFirst({ where: eq(schema.tenants.slug, slug) });
      if (!collision) break;
      slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const [tenant] = await tx
      .insert(schema.tenants)
      .values({ name: input.tenantName, slug })
      .returning();
    if (!tenant) throw new Error("Failed to create tenant");

    const [user] = await tx
      .insert(schema.users)
      .values({ email: input.email, name: input.name, passwordHash })
      .returning();
    if (!user) throw new Error("Failed to create user");

    await tx
      .insert(schema.memberships)
      .values({ tenantId: tenant.id, userId: user.id, role: "OWNER" });

    const ctx: ActorContext = {
      tenantId: tenant.id,
      userId: user.id,
      role: "OWNER",
      actorType: "USER",
    };
    await recordAuditEvent(tx, ctx, {
      action: "tenant.created",
      resourceType: "tenant",
      resourceId: tenant.id,
      metadata: { name: tenant.name },
    });
    await recordAuditEvent(tx, ctx, {
      action: "user.signed_up",
      resourceType: "user",
      resourceId: user.id,
      metadata: { email: user.email },
    });

    return { tenant, user };
  });
}
