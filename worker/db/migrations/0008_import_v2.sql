-- SAL Gate — trilingual dictionary import v2
-- Migration: 0008_import_v2
--
-- Adds:
--   * concept_identifiers / source_identifiers: stable external keys such as
--     lis:computer-vision or src:w3c-skos, UNIQUE on (scheme, identifier).
--     The system SAL-CON-xxxxxx / SAL-SRC-xxxxxx stay the canonical ids.
--   * concept_editorial_metadata: terminological maturity, kept apart from
--     lifecycle_state. `established` never means reviewed or approved.
--   * import_batches: one ledger row per batch_id + phase with checksum,
--     status and counters, so a re-run is safe and resumable.
--   * relation_types seeds for the SAL custom types `use` / `used_for`.
--     They are stored as-is and never silently mapped to `related`.
--
-- Imported content always starts unpublished: concepts draft, labels
-- pending, statements draft ai_draft, relations draft, source rights
-- pending for the sensitive uses.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- concept_identifiers: external identity of a concept.
-- ---------------------------------------------------------------------------
CREATE TABLE concept_identifiers (
    id INTEGER PRIMARY KEY,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    scheme TEXT NOT NULL CHECK (length(trim(scheme)) > 0),
    identifier TEXT NOT NULL CHECK (length(trim(identifier)) > 0),
    external_key TEXT NOT NULL CHECK (length(trim(external_key)) > 0),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (scheme, identifier),
    UNIQUE (concept_id, scheme)
);

CREATE INDEX idx_concept_identifiers_concept
    ON concept_identifiers (concept_id);

-- ---------------------------------------------------------------------------
-- source_identifiers: external identity of a source.
-- ---------------------------------------------------------------------------
CREATE TABLE source_identifiers (
    id INTEGER PRIMARY KEY,
    source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    scheme TEXT NOT NULL CHECK (length(trim(scheme)) > 0),
    identifier TEXT NOT NULL CHECK (length(trim(identifier)) > 0),
    external_key TEXT NOT NULL CHECK (length(trim(external_key)) > 0),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (scheme, identifier),
    UNIQUE (source_id, scheme)
);

CREATE INDEX idx_source_identifiers_source
    ON source_identifiers (source_id);

-- ---------------------------------------------------------------------------
-- concept_editorial_metadata: maturity and review axes, separate from
-- concepts.lifecycle_state. All review axes start pending on import.
-- ---------------------------------------------------------------------------
CREATE TABLE concept_editorial_metadata (
    concept_id INTEGER PRIMARY KEY REFERENCES concepts(id) ON DELETE CASCADE,
    terminological_status TEXT NOT NULL DEFAULT 'unreviewed'
        CHECK (terminological_status IN
               ('established', 'emerging', 'contested', 'unreviewed')),
    translation_review_status TEXT NOT NULL DEFAULT 'pending',
    classification_review_status TEXT NOT NULL DEFAULT 'pending',
    editorial_source_status TEXT,
    source_translation_status TEXT,
    concept_class_status TEXT,
    source_release TEXT,
    source_dictionary_version TEXT,
    source_review_note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ---------------------------------------------------------------------------
-- import_batches: ledger for v2 batches. counters_json holds the phase
-- counters; errors_json holds the last rejection details. A completed row
-- with the same checksum proves the batch was already applied.
-- ---------------------------------------------------------------------------
CREATE TABLE import_batches (
    batch_id TEXT NOT NULL,
    phase TEXT NOT NULL CHECK (phase IN ('sources', 'concepts', 'relations')),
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

CREATE INDEX idx_import_batches_status ON import_batches (status);

-- ---------------------------------------------------------------------------
-- Relation types used by the dictionary package. `use` is stored directionally
-- as given; `used_for` is the inverse view and is not collapsed into related.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO relation_types (code, label, vocabulary) VALUES
    ('use', 'يستخدم', 'sal'),
    ('used_for', 'يُستخدم لـ', 'sal');
