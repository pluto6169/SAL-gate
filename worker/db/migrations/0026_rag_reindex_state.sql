-- SAL Gate - resumable RAG reindex state and recorded batch failures
-- Migration: 0026_rag_reindex_state
--
-- One row (id = 1) stores the progress of the active or last reindex job so
-- the admin dashboard can stop, resume and report exact numbers. Failed
-- chunks are stored with the real Workers AI error text and retried from
-- the same cursor on the next call. No content row is stored or deleted
-- here; rag_chunks stays a rebuildable derived index.

PRAGMA foreign_keys = ON;

CREATE TABLE rag_reindex_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'paused', 'complete', 'failed')),
    mode TEXT NOT NULL DEFAULT 'incremental' CHECK (mode IN ('incremental', 'force')),
    cursor TEXT,
    batch_size INTEGER NOT NULL DEFAULT 20,
    chunks_per_call INTEGER NOT NULL DEFAULT 200,
    eligible_total INTEGER NOT NULL DEFAULT 0,
    pending_total INTEGER NOT NULL DEFAULT 0,
    processed_total INTEGER NOT NULL DEFAULT 0,
    indexed_total INTEGER NOT NULL DEFAULT 0,
    skipped_total INTEGER NOT NULL DEFAULT 0,
    blocked_total INTEGER NOT NULL DEFAULT 0,
    removed_total INTEGER NOT NULL DEFAULT 0,
    failed_total INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    last_error_at TEXT,
    started_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    finished_at TEXT
);

CREATE TABLE rag_reindex_failures (
    id INTEGER PRIMARY KEY,
    chunk_kind TEXT NOT NULL CHECK (chunk_kind IN ('label', 'definition')),
    source_id INTEGER NOT NULL,
    chunk_key TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 1 CHECK (attempts >= 1),
    error TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (chunk_kind, source_id)
);

CREATE INDEX idx_rag_reindex_failures_updated ON rag_reindex_failures (updated_at DESC);

INSERT OR IGNORE INTO rag_reindex_state (id) VALUES (1);
