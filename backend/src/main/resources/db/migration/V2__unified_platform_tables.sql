-- Phase 0: Unified AI Assistant Platform Schema
-- 1. Enable pgvector extension if available in PostgreSQL
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS vector;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'pgvector extension not available; using JSONB fallback for embeddings.';
END $$;

-- 2. Extend users table for RBAC, streaks, and topic tracking
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(32) NOT NULL DEFAULT 'USER';
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_days INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_streak_date DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS topics_explored TEXT DEFAULT '';

-- 3. Integration providers catalog
CREATE TABLE IF NOT EXISTS integration_providers (
    id BIGSERIAL PRIMARY KEY,
    key VARCHAR(64) NOT NULL UNIQUE,
    display_name VARCHAR(128) NOT NULL,
    auth_type VARCHAR(32) NOT NULL DEFAULT 'OAUTH2', -- OAUTH2, API_KEY, MCP, INTERNAL
    scopes_default TEXT DEFAULT '',
    enabled BOOLEAN NOT NULL DEFAULT TRUE
);

-- 4. Per-user encrypted integration connections (replaces user_google_tokens)
CREATE TABLE IF NOT EXISTS integration_connections (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_key VARCHAR(64) NOT NULL,
    access_token_enc TEXT,
    refresh_token_enc TEXT,
    expires_at TIMESTAMPTZ,
    scopes TEXT DEFAULT '',
    status VARCHAR(32) NOT NULL DEFAULT 'CONNECTED', -- CONNECTED, EXPIRED, REVOKED
    external_account VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, provider_key)
);

CREATE INDEX IF NOT EXISTS idx_integration_connections_user ON integration_connections(user_id);

-- 5. Per-department integration toggles (Admin Console)
CREATE TABLE IF NOT EXISTS department_integrations (
    id BIGSERIAL PRIMARY KEY,
    department VARCHAR(128) NOT NULL,
    provider_key VARCHAR(64) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (department, provider_key)
);

-- 6. Tool definitions registry
CREATE TABLE IF NOT EXISTS tool_definitions (
    id BIGSERIAL PRIMARY KEY,
    provider_key VARCHAR(64) NOT NULL,
    name VARCHAR(128) NOT NULL UNIQUE,
    description TEXT NOT NULL,
    input_schema JSONB NOT NULL DEFAULT '{}'::jsonb,
    risk_level VARCHAR(32) NOT NULL DEFAULT 'READ', -- READ, WRITE, SENSITIVE, BLOCKED
    enabled BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_tool_definitions_provider ON tool_definitions(provider_key);

-- 7. Agent sessions & steps
CREATE TABLE IF NOT EXISTS agent_sessions (
    id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE' -- ACTIVE, PAUSED, COMPLETED, FAILED
);

CREATE INDEX IF NOT EXISTS idx_agent_sessions_user ON agent_sessions(user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS agent_steps (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
    step_no INTEGER NOT NULL,
    role VARCHAR(32) NOT NULL,
    tool_name VARCHAR(128),
    arguments JSONB DEFAULT '{}'::jsonb,
    result_summary TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'DONE', -- PENDING_APPROVAL, APPROVED, REJECTED, DONE, FAILED, UNDONE
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_steps_session ON agent_steps(session_id, step_no);

-- 8. Audit log (immutable history of every tool call)
CREATE TABLE IF NOT EXISTS audit_log (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_key VARCHAR(64) NOT NULL,
    tool_name VARCHAR(128) NOT NULL,
    risk_level VARCHAR(32) NOT NULL,
    arguments_redacted JSONB DEFAULT '{}'::jsonb,
    outcome VARCHAR(64) NOT NULL,
    request_id VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_user_created ON audit_log(user_id, created_at DESC);

-- 9. Workflows & scheduled automations
CREATE TABLE IF NOT EXISTS workflows (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    trigger VARCHAR(128) NOT NULL, -- cron:<expr> or webhook:<name> or manual
    prompt_or_steps JSONB NOT NULL DEFAULT '{}'::jsonb,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_run TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_workflows_user ON workflows(user_id);

-- 10. Semantic user memory (supports pgvector when extension is present)
CREATE TABLE IF NOT EXISTS user_memory (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind VARCHAR(64) NOT NULL,
    content TEXT NOT NULL,
    embedding_json JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'vector') THEN
        ALTER TABLE user_memory ADD COLUMN IF NOT EXISTS embedding vector(384);
        ALTER TABLE rag_knowledge_documents ADD COLUMN IF NOT EXISTS embedding vector(384);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_user_memory_user ON user_memory(user_id);

-- 11. Registered MCP servers
CREATE TABLE IF NOT EXISTS mcp_servers (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(id) ON DELETE CASCADE, -- NULL = org-wide
    name VARCHAR(128) NOT NULL,
    url VARCHAR(512) NOT NULL,
    auth JSONB DEFAULT '{}'::jsonb,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Migrate legacy user_google_tokens into integration_connections, then drop old table
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_google_tokens') THEN
        INSERT INTO integration_connections (user_id, provider_key, refresh_token_enc, scopes, status, created_at)
        SELECT user_id, 'gmail', refresh_token, coalesce(scopes, ''), 'CONNECTED', NOW()
        FROM user_google_tokens
        WHERE refresh_token IS NOT NULL
        ON CONFLICT (user_id, provider_key) DO NOTHING;

        INSERT INTO integration_connections (user_id, provider_key, refresh_token_enc, scopes, status, created_at)
        SELECT user_id, 'calendar', refresh_token, coalesce(scopes, ''), 'CONNECTED', NOW()
        FROM user_google_tokens
        WHERE refresh_token IS NOT NULL
        ON CONFLICT (user_id, provider_key) DO NOTHING;

        DROP TABLE user_google_tokens;
    END IF;
END $$;

-- 13. Seed initial integration providers
INSERT INTO integration_providers (key, display_name, auth_type, scopes_default, enabled)
VALUES
    ('gmail', 'Gmail', 'OAUTH2', 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.modify', TRUE),
    ('calendar', 'Google Calendar', 'OAUTH2', 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly', TRUE),
    ('drive', 'Google Drive', 'OAUTH2', 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly', TRUE),
    ('docs', 'Google Docs', 'OAUTH2', 'https://www.googleapis.com/auth/documents', TRUE),
    ('sheets', 'Google Sheets', 'OAUTH2', 'https://www.googleapis.com/auth/spreadsheets', TRUE),
    ('tasks', 'Google Tasks', 'OAUTH2', 'https://www.googleapis.com/auth/tasks', TRUE),
    ('contacts', 'Google Contacts', 'OAUTH2', 'https://www.googleapis.com/auth/contacts.readonly', TRUE),
    ('slack', 'Slack', 'OAUTH2', 'channels:read search:read chat:write im:write', TRUE),
    ('jira', 'Jira', 'OAUTH2', 'read:jira-work write:jira-work', TRUE),
    ('github', 'GitHub', 'OAUTH2', 'repo read:user', TRUE),
    ('notion', 'Notion', 'OAUTH2', 'read_content update_content insert_content', TRUE),
    ('trello', 'Trello', 'OAUTH2', 'read,write', TRUE),
    ('teams', 'Microsoft Teams', 'OAUTH2', 'ChannelMessage.Send Chat.ReadWrite', TRUE),
    ('zoom', 'Zoom', 'OAUTH2', 'meeting:write meeting:read', TRUE),
    ('internal', 'Internal Assistant Tools', 'INTERNAL', '', TRUE)
ON CONFLICT (key) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    auth_type = EXCLUDED.auth_type,
    scopes_default = EXCLUDED.scopes_default;

-- 14. Seed Productivity Streak achievement
INSERT INTO achievements (name, description, icon_url, points_reward, type, target_value)
VALUES ('Productivity Streak', 'Maintain a 7-day learning & productivity streak', '🔥', 150, 'CONSECUTIVE_DAYS', 7)
ON CONFLICT (name) DO NOTHING;
