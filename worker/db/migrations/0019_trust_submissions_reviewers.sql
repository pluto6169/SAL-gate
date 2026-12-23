-- SAL Gate — trust policy, beneficiary submissions and reviewer dashboard
-- Migration: 0019
--
-- Additive only. No existing content or audit row is deleted or rewritten.
--   * rag_chunks gains derived trust metadata (index rows remain rebuildable).
--   * concept_submissions: pending beneficiary term suggestions (never published here).
--   * content_change_requests: pending change requests on published concepts.
--   * submission_events: moderation log for submissions and change requests.
--   * reviewer_appointments: owner-appointed reviewer users linked to a person agent.

PRAGMA foreign_keys = ON;

ALTER TABLE rag_chunks ADD COLUMN trust_state TEXT NOT NULL DEFAULT 'unverified'
    CHECK (trust_state IN ('verified', 'needs_evidence', 'unverified', 'excluded', 'navigation'));
ALTER TABLE rag_chunks ADD COLUMN requires_rights INTEGER NOT NULL DEFAULT 1
    CHECK (requires_rights IN (0, 1));

CREATE TABLE reviewer_appointments (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    agent_id INTEGER NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    granted_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    revoked_at TEXT
);

CREATE INDEX idx_reviewer_appointments_agent ON reviewer_appointments (agent_id);
CREATE INDEX idx_reviewer_appointments_active ON reviewer_appointments (user_id, revoked_at);

CREATE TABLE concept_submissions (
    id INTEGER PRIMARY KEY,
    submitter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'merged', 'rejected', 'withdrawn')),
    ar_label TEXT NOT NULL CHECK (length(trim(ar_label)) > 0),
    en_label TEXT,
    fr_label TEXT,
    ar_definition TEXT NOT NULL CHECK (length(trim(ar_definition)) > 0),
    en_definition TEXT,
    fr_definition TEXT,
    normalized_ar TEXT NOT NULL CHECK (length(trim(normalized_ar)) > 0),
    broader_json TEXT NOT NULL DEFAULT '[]',
    narrower_json TEXT NOT NULL DEFAULT '[]',
    source_title TEXT,
    source_url TEXT,
    source_author TEXT,
    source_year INTEGER,
    source_note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    decided_at TEXT,
    decided_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    decision_note TEXT,
    result_concept_id INTEGER REFERENCES concepts(id) ON DELETE SET NULL,
    merged_concept_id INTEGER REFERENCES concepts(id) ON DELETE SET NULL
);

CREATE INDEX idx_concept_submissions_status ON concept_submissions (status, created_at);
CREATE INDEX idx_concept_submissions_submitter ON concept_submissions (submitter_user_id, created_at);
CREATE INDEX idx_concept_submissions_norm ON concept_submissions (normalized_ar, status);

CREATE TABLE content_change_requests (
    id INTEGER PRIMARY KEY,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    submitter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'rejected', 'withdrawn')),
    field TEXT NOT NULL DEFAULT 'general'
        CHECK (field IN ('general', 'labels', 'definition', 'relations', 'source', 'other')),
    details TEXT NOT NULL CHECK (length(trim(details)) > 0),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    decided_at TEXT,
    decided_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    decision_note TEXT
);

CREATE INDEX idx_change_requests_status ON content_change_requests (status, created_at);
CREATE INDEX idx_change_requests_concept ON content_change_requests (concept_id, status);
CREATE INDEX idx_change_requests_submitter ON content_change_requests (submitter_user_id, created_at);

CREATE TABLE submission_events (
    id INTEGER PRIMARY KEY,
    submission_id INTEGER REFERENCES concept_submissions(id) ON DELETE CASCADE,
    change_request_id INTEGER REFERENCES content_change_requests(id) ON DELETE CASCADE,
    actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL CHECK (length(trim(action)) > 0),
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK ((submission_id IS NOT NULL) + (change_request_id IS NOT NULL) = 1)
);

CREATE INDEX idx_submission_events_submission ON submission_events (submission_id, created_at);
CREATE INDEX idx_submission_events_change ON submission_events (change_request_id, created_at);
