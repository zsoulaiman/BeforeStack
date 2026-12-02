/**
 * Single source of truth for Claude model selection (WS0.3) — the frontend
 * mirror of `claude_chatbot/config/models.py`.
 *
 * Three logical tiers map to concrete Claude model IDs in exactly one place.
 * Resolve a model through `modelFast()` / `modelWork()` / `modelFrontier()`
 * instead of hard-coding a "claude-*" literal anywhere else.
 *
 *   MODEL_TIER_FAST      routing / classification / cheap calls  -> current-gen Haiku
 *   MODEL_TIER_WORK      default chat + work                     -> current-gen Sonnet
 *   MODEL_TIER_FRONTIER  hard reasoning + synthesis              -> current-gen Opus
 *
 * Resolution order per tier:
 *   1. The canonical tier env var (MODEL_TIER_FAST / _WORK / _FRONTIER).
 *   2. A legacy env var historically mapped to that tier (deprecated).
 *   3. The verified default below.
 *
 * Model identifiers verified against docs.claude.com (Models overview).
 * NOTE: `claude-sonnet-4-20250514` / `claude-opus-4-20250514` are DEPRECATED
 * and retire on 2026-06-15 — do not reintroduce them as defaults. The previous
 * fast default `claude-3-haiku-20240307` is superseded by `claude-haiku-4-5`.
 */

export type ModelTier = 'fast' | 'work' | 'frontier';

// The ONE mapping: tier -> concrete, non-deprecated model id.
const DEFAULTS: Record<ModelTier, string> = {
  fast: 'claude-haiku-4-5-20251001',
  work: 'claude-sonnet-4-6',
  frontier: 'claude-opus-4-5-20251101',
};

// Canonical, forward-looking tier env vars.
const TIER_ENV: Record<ModelTier, string> = {
  fast: 'MODEL_TIER_FAST',
  work: 'MODEL_TIER_WORK',
  frontier: 'MODEL_TIER_FRONTIER',
};

// Deprecated env vars kept ONLY as a back-compat fallback. Do not extend.
const LEGACY_ENV: Record<ModelTier, string[]> = {
  fast: [],
  work: [],
  frontier: ['CLAUDE_MODEL'],
};

function firstEnv(names: string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim()) return value.trim();
  }
  return undefined;
}

/** Resolve a tier to a concrete Claude model id (env-overridable). */
export function modelForTier(tier: ModelTier): string {
  const explicit = process.env[TIER_ENV[tier]];
  if (explicit && explicit.trim()) return explicit.trim();
  const legacy = firstEnv(LEGACY_ENV[tier]);
  if (legacy) return legacy;
  return DEFAULTS[tier];
}

/** Cheap/fast tier — routing, classification, lightweight extraction. */
export const modelFast = (): string => modelForTier('fast');

/** Default working tier — chat, voice, calculator guidance. */
export const modelWork = (): string => modelForTier('work');

/** Frontier tier — hard reasoning and synthesis (e.g. proposal generation). */
export const modelFrontier = (): string => modelForTier('frontier');
