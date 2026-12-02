/**
 * Shared helpers for the ``/api/proposal-fill/*`` Next.js proxies.
 *
 * The Python backend's ``/api/proposal-fill/*`` endpoints are protected by
 * ``require_auth_user`` (Bearer JWT). We re-mint the token from the Next.js
 * session cookie so a single server-to-server fetch carries auth.
 */

import type { NextRequest } from "next/server";
import { generateToken } from "@/lib/auth/jwt";
import { getAuthFromRequest } from "@/lib/auth/middleware";

export function getBackendUrl(): string {
  return (
    process.env.BACKEND_URL ||
    (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "http://backend:8000")
  );
}

export async function getAuthBearer(
  request: NextRequest
): Promise<{ token: string; email: string; tenantId: string | null } | null> {
  const auth = await getAuthFromRequest(request);
  if (!auth || !auth.email) return null;
  const token = generateToken({
    userId: auth.userId,
    email: auth.email,
    tenantId: auth.tenantId ?? null,
    role: auth.role ?? null,
  });
  return { token, email: auth.email, tenantId: auth.tenantId ?? null };
}
