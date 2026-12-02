-- ============================================================================
-- 10-architecture-state.sql — shared per-session architecture state (consolidated)
--
-- Runs once at DB bootstrap via docker-entrypoint-initdb.d against POSTGRES_DB
-- (platform_db). Previously claude_chatbot/migrations/007_architecture_state.sql.
-- Backs PostgresArchitectureStateRepository (ARCHITECTURE_STATE_BACKEND=postgres)
-- so per-session architecture state is shared across backend replicas.
-- Idempotent.
-- ============================================================================

CREATE TABLE IF NOT EXISTS architecture_session_state (
    session_id  TEXT PRIMARY KEY,
    state       JSONB NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_architecture_session_state_updated
    ON architecture_session_state (updated_at DESC);
