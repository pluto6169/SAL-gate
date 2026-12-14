-- SAL Gate — review admin panel
-- Migration: 0009_review_admin
--
-- Additive only. Supports the owner review queue in web/admin:
--   * collision_decisions: one editorial decision per preferred-label
--     collision (lang + normalized text). `merge_requested` records the
--     request only; no concept is merged or deleted by this panel.
--     `keep_separate` must carry a scope note (enforced in the API).
--   * relation_suggestions_dismissed: suggestions the owner dismissed in
--     the editor, so they do not reappear on the next visit.
--
-- Nothing here alters importer v1/v2 tables, published records, or the
-- existing workflow guards.

PRAGMA foreign_keys = ON;

CREATE TABLE collision_decisions (
    id INTEGER PRIMARY KEY,
    lang TEXT NOT NULL CHECK (lang IN ('ar', 'en', 'fr')),
    text_normalized TEXT NOT NULL CHECK (length(trim(text_normalized)) > 0),
    concept_ids_json TEXT NOT NULL DEFAULT '[]',
    decision TEXT NOT NULL CHECK (decision IN ('merge_requested', 'keep_separate')),
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (lang, text_normalized)
);

CREATE TABLE relation_suggestions_dismissed (
    id INTEGER PRIMARY KEY,
    from_concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    to_concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    relation_type TEXT NOT NULL CHECK (length(trim(relation_type)) > 0),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (from_concept_id, to_concept_id, relation_type),
    CHECK (from_concept_id <> to_concept_id)
);

CREATE INDEX idx_suggestions_dismissed_from
    ON relation_suggestions_dismissed (from_concept_id);
