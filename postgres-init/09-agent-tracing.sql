-- ============================================================================
-- 09-agent-tracing.sql — per-tool-call audit (consolidated)
--
-- Runs once at DB bootstrap via docker-entrypoint-initdb.d against POSTGRES_DB
-- (platform_db). Previously claude_chatbot/migrations/006_agent_tracing.sql.
-- Must run AFTER 08-agents.sql (FKs reference agent_runs + specialist_invocations).
-- Idempotent.
-- ============================================================================

CREATE TABLE IF NOT EXISTS tool_invocations (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id                   UUID NOT NULL REFERENCES agent_runs (id) ON DELETE CASCADE,
    specialist_invocation_id UUID REFERENCES specialist_invocations (id) ON DELETE CASCADE,
    specialist_id            TEXT,
    tool                     TEXT NOT NULL,
    status                   TEXT,
    latency_ms               INTEGER,
    mock                     BOOLEAN DEFAULT FALSE,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_tool_invocations_run
    ON tool_invocations (run_id);
CREATE INDEX IF NOT EXISTS ix_tool_invocations_tool
    ON tool_invocations (tool, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_tool_invocations_mock
    ON tool_invocations (mock, created_at DESC);
