-- Cloud Armor Pricing Database Schema
-- All prices populated from Google Cloud Billing API - NO HARDCODED PRICES
-- SKU Reference: https://cloud.google.com/skus

-- ============================================================================
-- STANDARD TIER PRICING
-- Charges based on policies, rules, and requests (global and regional)
-- ============================================================================
CREATE TABLE IF NOT EXISTS cloud_armor_standard_pricing (
    id SERIAL PRIMARY KEY,
    sku_id VARCHAR(20) NOT NULL,             -- GCP SKU ID
    component VARCHAR(50) NOT NULL,          -- policy_global, policy_regional, rule_global, rule_regional, request_global, request_regional
    scope VARCHAR(20) NOT NULL,              -- global, regional
    unit_price DECIMAL(12, 8) NOT NULL,
    unit VARCHAR(50) NOT NULL,               -- per_policy, per_rule, per_million_requests
    description TEXT,
    period VARCHAR(20) DEFAULT 'month',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(sku_id)
);

-- Standard Tier SKU Reference:
-- Global:
--   1A87-DEB9-C4BE: Networking Cloud Armor Requests (per million)
--   4B13-E64F-4A2B: Networking Cloud Armor Policy (per policy/month)
--   A321-89BD-F5BC: Networking Cloud Armor Rule (per rule/month)
-- Regional:
--   928E-CF60-E186: Networking Cloud Armor Requests Regional (per million)
--   26E3-0501-E08C: Networking Cloud Armor Policy Regional (per policy/month)
--   15EF-FD49-BC8F: Networking Cloud Armor Rule Regional (per rule/month)

-- ============================================================================
-- ENTERPRISE TIER PRICING (Pay-as-you-go and Annual)
-- Flat monthly fee + data processing fees, policies/rules/requests included
-- ============================================================================
CREATE TABLE IF NOT EXISTS cloud_armor_enterprise_pricing (
    id SERIAL PRIMARY KEY,
    sku_id VARCHAR(20) NOT NULL,             -- GCP SKU ID
    component VARCHAR(80) NOT NULL,          -- enrollment, protected_resource, protected_resource_regional, data_processing_lb, data_processing_cdn, data_processing_network_ddos
    pricing_model VARCHAR(20) NOT NULL,      -- paygo, annual
    scope VARCHAR(20) DEFAULT 'global',      -- global, regional
    unit_price DECIMAL(12, 8) NOT NULL,
    unit VARCHAR(50) NOT NULL,               -- per_month, per_resource, per_gib
    description TEXT,
    included_resources INT DEFAULT 0,        -- e.g., 2 for enrollment
    period VARCHAR(20) DEFAULT 'month',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(sku_id)
);

-- Enterprise Tier SKU Reference (Pay-as-you-go):
--   8463-DF87-CC7B: Networking Cloud Armor Enterprise Paygo: Enrollment (base fee, includes 2 resources)
--   F256-F90D-E68C: Networking Cloud Armor Enterprise Paygo: Protected Resource
--   0D04-28BC-8D89: Networking Cloud Armor Enterprise Paygo: Protected Regional Resource
--   D2B2-F2DB-3E57: Networking Cloud Armor Enterprise Paygo: Data Processing Fee for Load Balancer (per GiB)
--   EE98-AADA-1E97: Networking Cloud Armor Enterprise Paygo: Data Processing Fee for CDN (per GiB)
--   968F-098B-0E0E: Networking Cloud Armor Enterprise Paygo: Data Processing Fee for Network DDoS Protection (per GiB)

-- ============================================================================
-- PRICING SYNC LOG
-- ============================================================================
CREATE TABLE IF NOT EXISTS cloud_armor_sync_log (
    id SERIAL PRIMARY KEY,
    sync_started_at TIMESTAMP NOT NULL,
    sync_completed_at TIMESTAMP,
    records_updated INT DEFAULT 0,
    status VARCHAR(20) DEFAULT 'running',
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_ca_standard_sku ON cloud_armor_standard_pricing(sku_id);
CREATE INDEX IF NOT EXISTS idx_ca_standard_component ON cloud_armor_standard_pricing(component);
CREATE INDEX IF NOT EXISTS idx_ca_standard_scope ON cloud_armor_standard_pricing(scope);
CREATE INDEX IF NOT EXISTS idx_ca_enterprise_sku ON cloud_armor_enterprise_pricing(sku_id);
CREATE INDEX IF NOT EXISTS idx_ca_enterprise_component ON cloud_armor_enterprise_pricing(component);
CREATE INDEX IF NOT EXISTS idx_ca_enterprise_model ON cloud_armor_enterprise_pricing(pricing_model);
CREATE INDEX IF NOT EXISTS idx_ca_sync_status ON cloud_armor_sync_log(status);
