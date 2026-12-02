import { createAnthropic } from "@ai-sdk/anthropic";
import type { LanguageModel } from "ai";
import type { ModelTier } from "@presales/schemas";
import { AiNotConfiguredError, getAiEnv } from "./env";

/**
 * Single source of truth for tier -> concrete model resolution (blueprint §8.2, stack §17).
 * Feature code calls `resolveModel('work')`, never a hardcoded `"claude-..."` string. Env vars
 * can override any tier without a code change.
 *
 * Model IDs verified against platform.claude.com/docs (2026-08-16): Claude Opus 5, Claude
 * Sonnet 5 and Claude Haiku 4.5 are the current dateless-pinned snapshots for their generation.
 */
const DEFAULT_MODEL_IDS: Record<Exclude<ModelTier, "embedding">, string> = {
  fast: "claude-haiku-4-5-20251001",
  work: "claude-sonnet-5",
  reasoning: "claude-opus-5",
};

const TIER_ENV_VAR: Record<Exclude<ModelTier, "embedding">, string> = {
  fast: "MODEL_TIER_FAST",
  work: "MODEL_TIER_WORK",
  reasoning: "MODEL_TIER_REASONING",
};

/**
 * USD per token, by model ID — used to compute `AIRun.costUsd`. Source: platform.claude.com
 * pricing (2026-08-16). Sonnet 5's $2/$10 rate is a promotional rate through 2026-08-31; update
 * this table when Anthropic's standard $3/$15 rate takes effect (tracked in ADR-0005).
 */
const PRICING_PER_TOKEN_USD: Record<string, { input: number; output: number }> = {
  "claude-haiku-4-5-20251001": { input: 1 / 1_000_000, output: 5 / 1_000_000 },
  "claude-sonnet-5": { input: 2 / 1_000_000, output: 10 / 1_000_000 },
  "claude-opus-5": { input: 5 / 1_000_000, output: 25 / 1_000_000 },
};

export function modelIdForTier(tier: Exclude<ModelTier, "embedding">): string {
  const override = process.env[TIER_ENV_VAR[tier]];
  return override && override.trim() ? override.trim() : DEFAULT_MODEL_IDS[tier];
}

export function estimateCostUsd(
  modelId: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const pricing = PRICING_PER_TOKEN_USD[modelId];
  if (!pricing) return 0;
  return inputTokens * pricing.input + outputTokens * pricing.output;
}

let anthropicProvider: ReturnType<typeof createAnthropic> | undefined;

function getAnthropicProvider() {
  if (!anthropicProvider) {
    const env = getAiEnv();
    if (!env.ANTHROPIC_API_KEY) throw new AiNotConfiguredError("Anthropic (ANTHROPIC_API_KEY)");
    anthropicProvider = createAnthropic({ apiKey: env.ANTHROPIC_API_KEY });
  }
  return anthropicProvider;
}

/** Resolves a tier to a ready-to-use AI SDK `LanguageModel`. All providers currently route
 * through Anthropic; the provider abstraction (stack §18) is in place so Gemini/OpenAI can be
 * added per-tier without touching call sites. */
export function resolveModel(tier: Exclude<ModelTier, "embedding">): {
  model: LanguageModel;
  modelId: string;
  provider: string;
} {
  const modelId = modelIdForTier(tier);
  return { model: getAnthropicProvider()(modelId), modelId, provider: "anthropic" };
}
