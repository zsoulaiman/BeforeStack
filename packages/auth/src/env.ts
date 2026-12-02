import { z } from "zod";

const envSchema = z.object({
  AUTH_ENCRYPTION_KEY: z
    .string()
    .regex(
      /^[0-9a-f]{64}$/i,
      "AUTH_ENCRYPTION_KEY must be a 32-byte hex string (openssl rand -hex 32)",
    ),
});

let cached: z.infer<typeof envSchema> | undefined;

export function getAuthEnv() {
  if (!cached) {
    cached = envSchema.parse({ AUTH_ENCRYPTION_KEY: process.env.AUTH_ENCRYPTION_KEY });
  }
  return cached;
}
