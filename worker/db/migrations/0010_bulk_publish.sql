-- SAL Gate — bulk publish of imported ai_draft content + editorial audit
-- Migration: 0010_bulk_publish
--
-- AUTHORIZED by the owner (Pluto) in writing: publish the imported
-- content exactly as-is. authorship_type stays 'ai_draft' forever; this
-- migration never rewrites it to 'human'/'original'.
--
-- Adds:
--   * editorial_audit: one row per owner edit field change on published
--     content (who, entity, field, old value, new value, when).
--   * import_batches.phase 'bulk_publish': rebuilds the ledger table so
--     the bulk publish run is recorded like every import batch.
--   * Replace the two statements_block_ai_draft_publish* triggers (0002)
--     with guards that permit publishing an ai_draft statement ONLY when
--     a reviewer is recorded (statement CHECK in 0001 already requires
--     reviewer + reviewed_at for approved ai_draft rows; the guard here
--     additionally requires them at publish time). All other 0002 guards
--     (publish requires approved status, labels, statements) stay.
--   * Indexes for the public read paths at 854-concept scale.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- editorial_audit
-- ---------------------------------------------------------------------------
CREATE TABLE editorial_audit (
    id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL
        CHECK (entity_type IN ('concept', 'label', 'statement')),
    entity_id INTEGER NOT NULL,
    concept_id INTEGER REFERENCES concepts(id) ON DELETE SET NULL,
    actor_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    actor TEXT NOT NULL DEFAULT 'owner',
    field TEXT NOT NULL CHECK (length(trim(field)) > 0),
    old_value TEXT,
    new_value TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_editorial_audit_concept ON editorial_audit (concept_id, id);
CREATE INDEX idx_editorial_audit_entity ON editorial_audit (entity_type, entity_id);
CREATE INDEX idx_editorial_audit_actor ON editorial_audit (actor_agent_id);

-- ---------------------------------------------------------------------------
-- import_batches: allow phase 'bulk_publish' (rebuild, SQLite cannot
-- alter a CHECK). Same shape, same data, wider CHECK.
-- ---------------------------------------------------------------------------
CREATE TABLE import_batches_new (
    batch_id TEXT NOT NULL,
    phase TEXT NOT NULL CHECK (phase IN ('sources', 'concepts', 'relations', 'bulk_publish')),
    checksum TEXT NOT NULL CHECK (length(trim(checksum)) > 0),
    source_release TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'running', 'completed', 'rejected', 'failed')),
    dry_run INTEGER NOT NULL DEFAULT 0 CHECK (dry_run IN (0, 1)),
    counters_json TEXT NOT NULL DEFAULT '{}',
    errors_json TEXT,
    actor_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (batch_id, phase)
);

INSERT INTO import_batches_new (batch_id, phase, checksum, source_release, status,
                                dry_run, counters_json, errors_json, actor_agent_id,
                                created_at, updated_at)
SELECT batch_id, phase, checksum, source_release, status,
       dry_run, counters_json, errors_json, actor_agent_id, created_at, updated_at
FROM import_batches;

DROP TABLE import_batches;
ALTER TABLE import_batches_new RENAME TO import_batches;

CREATE INDEX idx_import_batches_status ON import_batches (status);

-- ---------------------------------------------------------------------------
-- Publishing guards: an ai_draft statement may be published only with a
-- recorded reviewer (who audited it). authorship_type is never touched.
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS statements_block_ai_draft_publish;
DROP TRIGGER IF EXISTS statements_block_ai_draft_publish_insert;

CREATE TRIGGER statements_block_ai_draft_publish
BEFORE UPDATE OF published_at ON statements
FOR EACH ROW
WHEN NEW.published_at IS NOT NULL AND NEW.authorship_type = 'ai_draft'
  AND (NEW.reviewed_by_agent_id IS NULL OR NEW.reviewed_at IS NULL)
BEGIN
    SELECT RAISE(ABORT, 'statements: ai_draft publish requires a recorded reviewer');
END;

CREATE TRIGGER statements_block_ai_draft_publish_insert
BEFORE INSERT ON statements
FOR EACH ROW
WHEN NEW.published_at IS NOT NULL AND NEW.authorship_type = 'ai_draft'
  AND (NEW.reviewed_by_agent_id IS NULL OR NEW.reviewed_at IS NULL)
BEGIN
    SELECT RAISE(ABORT, 'statements: ai_draft publish requires a recorded reviewer');
END;

-- ---------------------------------------------------------------------------
-- Read-path indexes for the now-published corpus.
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_concepts_lifecycle ON concepts (lifecycle_state, public_id);
CREATE INDEX IF NOT EXISTS idx_relations_status_type ON relations (status, relation_type, from_concept_id, to_concept_id);
CREATE INDEX IF NOT EXISTS idx_labels_published_pref ON labels (status, published_at, label_type, concept_id);
CREATE INDEX IF NOT EXISTS idx_statements_published_def ON statements (status, published_at, statement_type, concept_id);
