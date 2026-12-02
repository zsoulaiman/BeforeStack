import { z } from "zod";

const envSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1).optional(),
  OPENAI_API_KEY: z.string().min(1).optional(),
});

let cached: z.infer<typeof envSchema> | undefined;

export function getAiEnv() {
  if (!cached) {
    cached = envSchema.parse({
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
      GOOGLE_GENERATIVE_AI_API_KEY: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    });
  }
  return cached;
}

export class AiNotConfiguredError extends Error {
  constructor(provider: string) {
    super(
      `${provider} is not configured. Set the required API key in your environment. AI features fail closed — they never fabricate output when unconfigured.`,
    );
  }
}
