-- Change Request 03: UI Parity & Backend Fixes (B1-B21)

-- 1. User locale, timezone, preferences (B3)
ALTER TABLE users ADD COLUMN IF NOT EXISTS locale VARCHAR(32) NOT NULL DEFAULT 'en';
ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'UTC';
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Case-insensitive unique email index (B18) - safe if existing data has no conflicts
DO $$
BEGIN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Could not create unique lower(email) index: %', SQLERRM;
END $$;

-- 2. Departments table (B17)
CREATE TABLE IF NOT EXISTS departments (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(128) NOT NULL UNIQUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO departments (name, active) VALUES
    ('Engineering', TRUE),
    ('Product', TRUE),
    ('Design', TRUE),
    ('Sales', TRUE),
    ('Marketing', TRUE),
    ('Human Resources', TRUE),
    ('Finance', TRUE),
    ('Operations', TRUE),
    ('General', TRUE)
ON CONFLICT (name) DO NOTHING;

-- 3. Password reset tokens (B16)
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);

-- 4. Conversation ID on chat_messages (B1)
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS conversation_id UUID;
CREATE INDEX IF NOT EXISTS idx_chat_messages_conv ON chat_messages(conversation_id, created_at);

-- 5. Server-enforced undo expiry on agent_steps (B8)
ALTER TABLE agent_steps ADD COLUMN IF NOT EXISTS undo_expires_at TIMESTAMPTZ;

-- 6. Last used timestamp on integration_connections (B12)
ALTER TABLE integration_connections ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ;
