import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getAuthEnv } from "./env";

const ALGORITHM = "aes-256-gcm";

/** AES-256-GCM envelope: `iv:authTag:ciphertext`, all hex. Used for at-rest secrets we must be
 * able to read back (TOTP seeds) — never for passwords, which are one-way hashed instead. */
export function encryptSecret(plaintext: string): string {
  const key = Buffer.from(getAuthEnv().AUTH_ENCRYPTION_KEY, "hex");
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv.toString("hex"), authTag.toString("hex"), ciphertext.toString("hex")].join(":");
}

export function decryptSecret(envelope: string): string {
  const key = Buffer.from(getAuthEnv().AUTH_ENCRYPTION_KEY, "hex");
  const [ivHex, authTagHex, ciphertextHex] = envelope.split(":");
  if (!ivHex || !authTagHex || !ciphertextHex) {
    throw new Error("Malformed encrypted secret envelope");
  }
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, "hex")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}

/** Session tokens are random and stored only as a hash — a leaked DB row can never be replayed. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
