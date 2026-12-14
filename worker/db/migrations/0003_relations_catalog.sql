-- SAL Gate — relation type catalog
-- Migration: 0003_relations_catalog
--
-- Relations used a fixed CHECK list. The data model allows SKOS predicates and
-- SAL predicates, and an editor may need a custom predicate. This migration:
--   * creates relation_types (code, label, vocabulary, is_active);
--   * seeds the SKOS and SAL predicates;
--   * rebuilds relations so relation_type references relation_types(code)
--     instead of a fixed CHECK list.

PRAGMA foreign_keys = ON;

CREATE TABLE relation_types (
    code TEXT PRIMARY KEY CHECK (length(trim(code)) > 0),
    label TEXT NOT NULL CHECK (length(trim(label)) > 0),
    vocabulary TEXT NOT NULL
        CHECK (vocabulary IN ('skos', 'sal', 'custom')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO relation_types (code, label, vocabulary) VALUES
    ('broader', 'أعم', 'skos'),
    ('narrower', 'أخص', 'skos'),
    ('related', 'مرتبط', 'skos'),
    ('exact_match', 'مطابق تام', 'skos'),
    ('close_match', 'مطابق قريب', 'skos'),
    ('part_of', 'جزء من', 'sal'),
    ('used_in', 'يُستخدم في', 'sal'),
    ('supports', 'يدعم', 'sal'),
    ('precedes', 'يمهّد لـ', 'sal'),
    ('translation_of', 'ترجمة', 'sal');

CREATE TABLE relations_new (
    id INTEGER PRIMARY KEY,
    from_concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    to_concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    relation_type TEXT NOT NULL REFERENCES relation_types(code),
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'in_review', 'approved', 'rejected', 'archived')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (from_concept_id, to_concept_id, relation_type),
    CHECK (from_concept_id <> to_concept_id)
);

INSERT INTO relations_new (id, from_concept_id, to_concept_id, relation_type, status, created_at)
SELECT id, from_concept_id, to_concept_id, relation_type, status, created_at
FROM relations;

DROP TABLE relations;
ALTER TABLE relations_new RENAME TO relations;

CREATE INDEX idx_relations_from ON relations (from_concept_id);
CREATE INDEX idx_relations_to ON relations (to_concept_id);
CREATE INDEX idx_relations_type ON relations (relation_type);
CREATE INDEX idx_relations_status ON relations (status);
