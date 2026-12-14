-- Cloud Migration: Embedding version tracking & Supabase private document storage metadata

ALTER TABLE user_memory
    ADD COLUMN IF NOT EXISTS embedding_model VARCHAR(128) NOT NULL DEFAULT 'trigram-v1',
    ADD COLUMN IF NOT EXISTS embedding_version VARCHAR(128) NOT NULL DEFAULT 'trigram-v1:384';

CREATE INDEX IF NOT EXISTS idx_user_memory_user_version
    ON user_memory (user_id, embedding_version);

ALTER TABLE rag_knowledge_documents
    ADD COLUMN IF NOT EXISTS embedding_model VARCHAR(128) NOT NULL DEFAULT 'trigram-v1',
    ADD COLUMN IF NOT EXISTS embedding_version VARCHAR(128) NOT NULL DEFAULT 'trigram-v1:384',
    ADD COLUMN IF NOT EXISTS embedding_json JSONB,
    ADD COLUMN IF NOT EXISTS storage_bucket VARCHAR(128),
    ADD COLUMN IF NOT EXISTS storage_object_key TEXT,
    ADD COLUMN IF NOT EXISTS is_confidential BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_rag_knowledge_docs_version
    ON rag_knowledge_documents (embedding_version);

CREATE TABLE IF NOT EXISTS workflow_dead_letter (
    id BIGSERIAL PRIMARY KEY,
    stream_id VARCHAR(128) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    workflow_id BIGINT,
    user_id BIGINT,
    payload JSONB NOT NULL,
    error_message TEXT NOT NULL,
    attempts INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workflow_dlq_created
    ON workflow_dead_letter (created_at DESC);
