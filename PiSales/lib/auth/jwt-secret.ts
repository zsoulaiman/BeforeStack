/**
 * Single source of truth for resolving the JWT signing/verification secret.
 *
 * Edge-safe: this module has NO imports, so it can be used from both the Node
 * runtime (lib/auth/jwt.ts via `jsonwebtoken`) and the Edge middleware
 * (middleware.ts via `jose`). Keep it dependency-free.
 *
 * Resolution:
 *   1. process.env.JWT_SECRET (required in production).
 *   2. A non-production development fallback (never used in production).
 */

const DEV_FALLBACK_SECRET = 'pisales-jwt-secret-change-in-production';

/** Resolve the raw JWT secret string. Throws in production if unset. */
export function getJwtSecretString(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }

  return DEV_FALLBACK_SECRET;
}
