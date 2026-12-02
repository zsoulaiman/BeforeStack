/**
 * Database Schemas Index
 * Export all schema definitions for easy importing
 */

// Multi-Tenancy
export * from './multi-tenancy';

// Role-Based Access Control
export * from './rbac';

// Knowledge Bank & RFP Management
export * from './knowledge-rfp';

// Document Integrations
export * from './integrations';

// Compliance & Governance
export * from './compliance';

// Support Tiers
export * from './support-tiers';

// Combined schema for initialization
import { MULTI_TENANCY_SCHEMA } from './multi-tenancy';
import { RBAC_SCHEMA } from './rbac';
import { KNOWLEDGE_RFP_SCHEMA } from './knowledge-rfp';
import { INTEGRATIONS_SCHEMA } from './integrations';
import { COMPLIANCE_SCHEMA } from './compliance';
import { SUPPORT_TIERS_SCHEMA } from './support-tiers';

/**
 * Get all feature schemas in the correct order for initialization
 * Order matters due to foreign key dependencies
 */
export function getAllFeatureSchemas(): string[] {
  return [
    MULTI_TENANCY_SCHEMA,    // Must be first - creates tenants table
    RBAC_SCHEMA,             // Depends on tenants and users
    KNOWLEDGE_RFP_SCHEMA,    // Depends on tenants, users, projects
    INTEGRATIONS_SCHEMA,     // Depends on tenants, users
    COMPLIANCE_SCHEMA,       // Depends on tenants, users
    SUPPORT_TIERS_SCHEMA,    // Depends on tenants, users, organizations
  ];
}

/**
 * Combined schema string for single execution
 */
export const ALL_FEATURE_SCHEMAS = `
-- ==========================================
-- PISALES FEATURE SCHEMAS
-- Multi-Tenancy, RBAC, Knowledge Bank, RFP,
-- Integrations, Compliance, Support Tiers
-- ==========================================

${MULTI_TENANCY_SCHEMA}

${RBAC_SCHEMA}

${KNOWLEDGE_RFP_SCHEMA}

${INTEGRATIONS_SCHEMA}

${COMPLIANCE_SCHEMA}

${SUPPORT_TIERS_SCHEMA}
`;
