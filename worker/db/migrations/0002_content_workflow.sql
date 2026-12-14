-- SAL Gate — content workflow
-- Migration: 0002_content_workflow
--
-- Adds:
--   * tags and concept_tags (tags start as pending; reuse_count tracks reuse).
--   * submitted_at / reviewed_at / reviewed_by_agent_id / published_at on
--     labels and statements, so submission, review and publication are separate.
--   * triggers that block publication of unapproved or ai_draft content.
--   * tag rows in the full-text index.
--   * 'tag' and 'concept_tag' entity types in revisions and review_events.
--     SQLite cannot change a CHECK constraint, so both tables are rebuilt.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- tags: free community labels. A new tag starts as pending.
-- ---------------------------------------------------------------------------
CREATE TABLE tags (
    id INTEGER PRIMARY KEY,
    lang TEXT NOT NULL CHECK (lang IN ('ar', 'en', 'fr')),
    text TEXT NOT NULL CHECK (length(trim(text)) > 0),
    text_normalized TEXT NOT NULL CHECK (length(trim(text_normalized)) > 0),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'deprecated')),
    reuse_count INTEGER NOT NULL DEFAULT 1 CHECK (reuse_count >= 1),
    reviewed_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (lang, text_normalized)
);

CREATE INDEX idx_tags_status ON tags (status);
CREATE INDEX idx_tags_normalized ON tags (text_normalized);

CREATE TABLE concept_tags (
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (concept_id, tag_id)
);

CREATE INDEX idx_concept_tags_tag ON concept_tags (tag_id);

-- ---------------------------------------------------------------------------
-- Review lifecycle columns. statements already has reviewed_at and
-- reviewed_by_agent_id; labels needs all four.
--
-- labels.status must also accept 'draft' and 'in_review'. SQLite cannot change
-- a CHECK constraint, so labels is rebuilt with the same data and the wider
-- status list. Its indexes and triggers are recreated below.
-- ---------------------------------------------------------------------------
CREATE TABLE labels_new (
    id INTEGER PRIMARY KEY,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    lang TEXT NOT NULL CHECK (lang IN ('ar', 'en', 'fr')),
    label_type TEXT NOT NULL
        CHECK (label_type IN ('preferred', 'alternative', 'abbreviation',
                              'variant', 'deprecated', 'hidden')),
    text TEXT NOT NULL CHECK (length(trim(text)) > 0),
    text_normalized TEXT NOT NULL CHECK (length(trim(text_normalized)) > 0),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('draft', 'pending', 'in_review', 'approved',
                          'rejected', 'deprecated')),
    submitted_at TEXT,
    reviewed_at TEXT,
    reviewed_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    published_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (concept_id, lang, label_type, text)
);

INSERT INTO labels_new (id, concept_id, lang, label_type, text, text_normalized,
                        status, created_at, updated_at)
SELECT id, concept_id, lang, label_type, text, text_normalized,
       status, created_at, updated_at
FROM labels;

DROP TABLE labels;
ALTER TABLE labels_new RENAME TO labels;

CREATE UNIQUE INDEX idx_labels_one_preferred
    ON labels (concept_id, lang)
    WHERE label_type = 'preferred';
CREATE INDEX idx_labels_concept ON labels (concept_id);
CREATE INDEX idx_labels_lang ON labels (lang);
CREATE INDEX idx_labels_status ON labels (status);
CREATE INDEX idx_labels_normalized ON labels (text_normalized);
CREATE INDEX idx_labels_published ON labels (published_at);

CREATE TRIGGER labels_search_insert AFTER INSERT ON labels
BEGIN
    INSERT INTO search_index (rowid, text, text_normalized, lang, entity_type, entity_id)
    VALUES (NEW.id, NEW.text, NEW.text_normalized, NEW.lang, 'label', NEW.id);
END;

CREATE TRIGGER labels_search_update AFTER UPDATE ON labels
BEGIN
    DELETE FROM search_index WHERE rowid = OLD.id;
    INSERT INTO search_index (rowid, text, text_normalized, lang, entity_type, entity_id)
    VALUES (NEW.id, NEW.text, NEW.text_normalized, NEW.lang, 'label', NEW.id);
END;

CREATE TRIGGER labels_search_delete AFTER DELETE ON labels
BEGIN
    DELETE FROM search_index WHERE rowid = OLD.id;
END;

ALTER TABLE statements ADD COLUMN submitted_at TEXT;
ALTER TABLE statements ADD COLUMN published_at TEXT;

CREATE INDEX idx_statements_published ON statements (published_at);

-- ---------------------------------------------------------------------------
-- Publication guards. The Worker checks these too; the database must agree.
-- ---------------------------------------------------------------------------
CREATE TRIGGER labels_block_unapproved_publish
BEFORE UPDATE OF published_at ON labels
FOR EACH ROW
WHEN NEW.published_at IS NOT NULL AND NEW.status <> 'approved'
BEGIN
    SELECT RAISE(ABORT, 'labels: publish requires approved status');
END;

CREATE TRIGGER labels_block_unapproved_publish_insert
BEFORE INSERT ON labels
FOR EACH ROW
WHEN NEW.published_at IS NOT NULL AND NEW.status <> 'approved'
BEGIN
    SELECT RAISE(ABORT, 'labels: publish requires approved status');
END;

CREATE TRIGGER statements_block_unapproved_publish
BEFORE UPDATE OF published_at ON statements
FOR EACH ROW
WHEN NEW.published_at IS NOT NULL AND NEW.status <> 'approved'
BEGIN
    SELECT RAISE(ABORT, 'statements: publish requires approved status');
END;

CREATE TRIGGER statements_block_unapproved_publish_insert
BEFORE INSERT ON statements
FOR EACH ROW
WHEN NEW.published_at IS NOT NULL AND NEW.status <> 'approved'
BEGIN
    SELECT RAISE(ABORT, 'statements: publish requires approved status');
END;

CREATE TRIGGER statements_block_ai_draft_publish
BEFORE UPDATE OF published_at ON statements
FOR EACH ROW
WHEN NEW.published_at IS NOT NULL AND NEW.authorship_type = 'ai_draft'
BEGIN
    SELECT RAISE(ABORT, 'statements: ai_draft cannot be published');
END;

CREATE TRIGGER statements_block_ai_draft_publish_insert
BEFORE INSERT ON statements
FOR EACH ROW
WHEN NEW.published_at IS NOT NULL AND NEW.authorship_type = 'ai_draft'
BEGIN
    SELECT RAISE(ABORT, 'statements: ai_draft cannot be published');
END;

-- ---------------------------------------------------------------------------
-- Tag rows join the full-text index. rowid range: tags = id + 2000000000.
-- ---------------------------------------------------------------------------
CREATE TRIGGER tags_search_insert AFTER INSERT ON tags
BEGIN
    INSERT INTO search_index (rowid, text, text_normalized, lang, entity_type, entity_id)
    VALUES (NEW.id + 2000000000, NEW.text, NEW.text_normalized, NEW.lang, 'tag', NEW.id);
END;

CREATE TRIGGER tags_search_update AFTER UPDATE ON tags
BEGIN
    DELETE FROM search_index WHERE rowid = OLD.id + 2000000000;
    INSERT INTO search_index (rowid, text, text_normalized, lang, entity_type, entity_id)
    VALUES (NEW.id + 2000000000, NEW.text, NEW.text_normalized, NEW.lang, 'tag', NEW.id);
END;

CREATE TRIGGER tags_search_delete AFTER DELETE ON tags
BEGIN
    DELETE FROM search_index WHERE rowid = OLD.id + 2000000000;
END;

-- ---------------------------------------------------------------------------
-- Rebuild revisions with tag entity types.
-- ---------------------------------------------------------------------------
CREATE TABLE revisions_new (
    id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL
        CHECK (entity_type IN ('concept', 'label', 'statement', 'agent', 'source',
                               'relation', 'knowledge_scheme', 'knowledge_node',
                               'concept_placement', 'license', 'rights_assessment',
                               'tag', 'concept_tag')),
    entity_id INTEGER NOT NULL,
    revision_no INTEGER NOT NULL CHECK (revision_no >= 1),
    actor_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
    before_json TEXT,
    after_json TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (entity_type, entity_id, revision_no)
);

INSERT INTO revisions_new (id, entity_type, entity_id, revision_no, actor_agent_id,
                           summary, before_json, after_json, created_at)
SELECT id, entity_type, entity_id, revision_no, actor_agent_id,
       summary, before_json, after_json, created_at
FROM revisions;

DROP TABLE revisions;
ALTER TABLE revisions_new RENAME TO revisions;

CREATE INDEX idx_revisions_entity ON revisions (entity_type, entity_id);
CREATE INDEX idx_revisions_actor ON revisions (actor_agent_id);

-- ---------------------------------------------------------------------------
-- Rebuild review_events with tag entity types.
-- ---------------------------------------------------------------------------
CREATE TABLE review_events_new (
    id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL
        CHECK (entity_type IN ('concept', 'label', 'statement', 'agent', 'source',
                               'relation', 'knowledge_scheme', 'knowledge_node',
                               'concept_placement', 'license', 'rights_assessment',
                               'tag', 'concept_tag')),
    entity_id INTEGER NOT NULL,
    reviewer_agent_id INTEGER NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    event_type TEXT NOT NULL
        CHECK (event_type IN ('submitted', 'approved', 'changes_requested',
                              'rejected', 'withdrawn')),
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO review_events_new (id, entity_type, entity_id, reviewer_agent_id,
                               event_type, note, created_at)
SELECT id, entity_type, entity_id, reviewer_agent_id,
       event_type, note, created_at
FROM review_events;

DROP TABLE review_events;
ALTER TABLE review_events_new RENAME TO review_events;

CREATE INDEX idx_review_events_entity ON review_events (entity_type, entity_id);
CREATE INDEX idx_review_events_reviewer ON review_events (reviewer_agent_id);
