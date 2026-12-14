-- SAL Gate — accounts and personal workspace
-- Migration: 0006_accounts_workspace
--
-- Regular users register with email + password (PBKDF2 hash). The owner
-- token path (OWNER_TOKEN) keeps working unchanged for /api/admin/*.
-- Workspace data (favourites, notes, collections) belongs to one user and
-- is never readable by another user or exposed on any public route.

PRAGMA foreign_keys = ON;

CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE CHECK (length(trim(email)) > 0 AND length(email) <= 254),
    display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0 AND length(display_name) <= 100),
    password_hash TEXT NOT NULL CHECK (length(password_hash) > 0),
    email_verified_at TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled', 'deleted')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE sessions (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) > 0),
    expires_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_sessions_user ON sessions (user_id);
CREATE INDEX idx_sessions_expiry ON sessions (expires_at);

CREATE TABLE favorites (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, concept_id)
);

CREATE TABLE concept_notes (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    body TEXT NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 5000),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_concept_notes_user ON concept_notes (user_id, concept_id);

CREATE TABLE collections (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 200),
    description TEXT CHECK (description IS NULL OR length(description) <= 1000),
    is_private INTEGER NOT NULL DEFAULT 1 CHECK (is_private IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_collections_user ON collections (user_id);

CREATE TABLE collection_items (
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (collection_id, concept_id)
);

-- Failed login attempts for a simple rate limit keyed by IP + email.
CREATE TABLE login_attempts (
    id INTEGER PRIMARY KEY,
    ip TEXT NOT NULL CHECK (length(ip) > 0 AND length(ip) <= 100),
    email_normalized TEXT NOT NULL CHECK (length(email_normalized) > 0 AND length(email_normalized) <= 254),
    attempted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_login_attempts_key_time ON login_attempts (ip, email_normalized, attempted_at);

-- Account changes are recorded like every other mutation. Both audit tables
-- are rebuilt with the new entity types (SQLite cannot change a CHECK).
CREATE TABLE revisions_new (
    id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL
        CHECK (entity_type IN ('concept', 'label', 'statement', 'agent', 'source',
                               'relation', 'knowledge_scheme', 'knowledge_node',
                               'concept_placement', 'license', 'rights_assessment',
                               'tag', 'concept_tag', 'relation_type',
                               'user', 'user_favorite', 'user_note', 'user_collection')),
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

CREATE TABLE review_events_new (
    id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL
        CHECK (entity_type IN ('concept', 'label', 'statement', 'agent', 'source',
                               'relation', 'knowledge_scheme', 'knowledge_node',
                               'concept_placement', 'license', 'rights_assessment',
                               'tag', 'concept_tag', 'relation_type',
                               'user', 'user_favorite', 'user_note', 'user_collection')),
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
