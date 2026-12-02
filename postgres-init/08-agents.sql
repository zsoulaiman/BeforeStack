-- ============================================================================
-- 08-agents.sql — Multi-Agent Cloud Operations schema (consolidated)
--
-- Runs once at DB bootstrap via docker-entrypoint-initdb.d against POSTGRES_DB
-- (platform_db). Previously claude_chatbot/migrations/005_agents.sql.
-- Must run AFTER 04-integrations.sql (it ALTERs the integrations table).
-- Idempotent.
-- ============================================================================

CREATE TABLE IF NOT EXISTS agent_runs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       TEXT NOT NULL,
    user_email      TEXT NOT NULL,
    conversation_id TEXT,
    message         TEXT NOT NULL,
    route_decision  JSONB NOT NULL,
    synthesized_text TEXT,
    total_ms        INTEGER,
    total_cost_usd  NUMERIC(10, 6),
    total_tokens    JSONB,
    status          TEXT NOT NULL DEFAULT 'running',
    error_message   TEXT,
    metadata        JSONB DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at    TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS ix_agent_runs_tenant_user
    ON agent_runs (tenant_id, user_email, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_agent_runs_status
    ON agent_runs (status, created_at DESC);

CREATE TABLE IF NOT EXISTS specialist_invocations (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id        UUID NOT NULL REFERENCES agent_runs (id) ON DELETE CASCADE,
    specialist_id TEXT NOT NULL,
    started_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at  TIMESTAMPTZ,
    status        TEXT NOT NULL DEFAULT 'running',
    response      TEXT,
    tools_used    JSONB DEFAULT '[]'::jsonb,
    tokens        JSONB DEFAULT '{}'::jsonb,
    cost_usd      NUMERIC(10, 6),
    duration_ms   INTEGER,
    error_message TEXT
);

CREATE INDEX IF NOT EXISTS ix_specialist_invocations_run
    ON specialist_invocations (run_id);
CREATE INDEX IF NOT EXISTS ix_specialist_invocations_specialist
    ON specialist_invocations (specialist_id, started_at DESC);

CREATE TABLE IF NOT EXISTS agent_feedback (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id       UUID NOT NULL REFERENCES agent_runs (id) ON DELETE CASCADE,
    user_email   TEXT NOT NULL,
    rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment      TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_agent_feedback_run ON agent_feedback (run_id);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_name = 'integrations'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'integrations' AND column_name = 'category'
        ) THEN
            ALTER TABLE integrations
                ADD COLUMN category TEXT NOT NULL DEFAULT 'document';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'integrations' AND column_name = 'specialists'
        ) THEN
            ALTER TABLE integrations
                ADD COLUMN specialists TEXT[] DEFAULT ARRAY[]::TEXT[];
        END IF;
    END IF;
END
$$;
