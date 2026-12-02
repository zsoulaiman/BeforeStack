-- Runs once when the postgres data volume is first initialized (docker-entrypoint-initdb.d).
-- `packages/db`'s migration runner also ensures this idempotently, so this is a fast-path only.
CREATE EXTENSION IF NOT EXISTS vector;
