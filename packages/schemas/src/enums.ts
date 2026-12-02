/**
 * Canonical enumerations shared across the domain, database and AI layers.
 * These are the single source of truth for lifecycle states, roles and
 * classification values — never redeclare them ad hoc in a feature module.
 */

/** Opportunity lifecycle — blueprint §4.2. */
export const OPPORTUNITY_STAGES = [
  "DRAFT",
  "DISCOVERY",
  "QUALIFIED",
  "SOLUTION_DESIGN",
  "COMMERCIALIZATION",
  "PARTNER_REVIEW",
  "PROPOSAL_READY",
  "CUSTOMER_REVIEW",
  "DECISION",
  "WON",
  "LOST",
  "STALLED",
  "CANCELLED",
  "DELIVERY_HANDOFF",
] as const;
export type OpportunityStage = (typeof OPPORTUNITY_STAGES)[number];

/** Product-facing workspace stage rail — blueprint §5.2. Distinct from the lifecycle state machine. */
export const WORKSPACE_STAGES = [
  "DISCOVER",
  "UNDERSTAND",
  "DESIGN",
  "COST",
  "SOURCE",
  "RFP",
  "PROPOSAL",
  "DECIDE",
  "HANDOFF",
] as const;
export type WorkspaceStage = (typeof WORKSPACE_STAGES)[number];

/** Membership roles — coarse-grained; fine-grained access is via `Permission`. */
export const ROLES = ["OWNER", "ADMIN", "MEMBER", "VIEWER"] as const;
export type Role = (typeof ROLES)[number];

/** Fine-grained permissions checked by domain services on every mutation. */
export const PERMISSIONS = [
  "opportunity:read",
  "opportunity:write",
  "opportunity:delete",
  "requirement:read",
  "requirement:write",
  "requirement:approve",
  "architecture:read",
  "architecture:write",
  "cost:read",
  "cost:write",
  "rfp:read",
  "rfp:write",
  "partner:read",
  "partner:write",
  "partner:reveal",
  "proposal:read",
  "proposal:write",
  "proposal:approve",
  "proposal:send",
  "member:manage",
  "audit:read",
  "billing:manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Default role -> permission grants. Additive, never implicit. */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  OWNER: [...PERMISSIONS],
  ADMIN: PERMISSIONS.filter((p) => p !== "billing:manage"),
  MEMBER: [
    "opportunity:read",
    "opportunity:write",
    "requirement:read",
    "requirement:write",
    "requirement:approve",
    "architecture:read",
    "architecture:write",
    "cost:read",
    "cost:write",
    "rfp:read",
    "rfp:write",
    "partner:read",
    "proposal:read",
    "proposal:write",
    "audit:read",
  ],
  VIEWER: [
    "opportunity:read",
    "requirement:read",
    "architecture:read",
    "cost:read",
    "rfp:read",
    "partner:read",
    "proposal:read",
    "audit:read",
  ],
};

/** Requirement classification — blueprint §6.1 / §7.2 (Requirement Analyst). */
export const REQUIREMENT_KINDS = [
  "FUNCTIONAL",
  "NON_FUNCTIONAL",
  "COMMERCIAL",
  "CONSTRAINT",
] as const;
export type RequirementKind = (typeof REQUIREMENT_KINDS)[number];

export const REQUIREMENT_SOURCE_TYPES = [
  "MANUAL",
  "AI_EXTRACTED",
  "DOCUMENT_UPLOAD",
  "MEETING_TRANSCRIPT",
] as const;
export type RequirementSourceType = (typeof REQUIREMENT_SOURCE_TYPES)[number];

export const REQUIREMENT_STATUSES = ["PROPOSED", "APPROVED", "REJECTED", "SUPERSEDED"] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

/** AI model tiers — blueprint §8.2 / stack §17. Routing is policy-driven, never hardcoded. */
export const MODEL_TIERS = ["fast", "work", "reasoning", "embedding"] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];

/** Tool side-effect classes — stack §37. Governs AI approval policy. */
export const TOOL_SIDE_EFFECT_CLASSES = ["READ", "PROPOSE", "WRITE", "IRREVERSIBLE"] as const;
export type ToolSideEffectClass = (typeof TOOL_SIDE_EFFECT_CLASSES)[number];

/** Human review status recorded on every AIRun — blueprint §8.3. */
export const AI_REVIEW_STATUSES = [
  "PENDING",
  "ACCEPTED",
  "EDITED",
  "REJECTED",
  "NOT_REQUIRED",
] as const;
export type AiReviewStatus = (typeof AI_REVIEW_STATUSES)[number];

export const AI_VALIDATION_STATUSES = ["VALID", "INVALID", "UNVERIFIED"] as const;
export type AiValidationStatus = (typeof AI_VALIDATION_STATUSES)[number];
