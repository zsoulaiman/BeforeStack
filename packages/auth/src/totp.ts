import { generate, generateSecret, generateURI, verify } from "otplib";

const ISSUER = "Ultimate Presales System";

export function createTotpSecret(): string {
  return generateSecret();
}

export function totpEnrollmentUri(secret: string, email: string): string {
  return generateURI({ issuer: ISSUER, label: email, secret });
}

export async function verifyTotpCode(secret: string, token: string): Promise<boolean> {
  const result = await verify({ secret, token, epochTolerance: 30 });
  return result.valid;
}

/** For tests only — generate a currently-valid code for a known secret. */
export async function generateTotpCodeForTesting(secret: string): Promise<string> {
  return generate({ secret });
}
