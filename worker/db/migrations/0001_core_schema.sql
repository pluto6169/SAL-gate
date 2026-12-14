-- SAL Gate — core schema
-- Migration: 0001_core_schema
-- Source of truth: docs 01 (data model v1.1) and 02 (editorial, rights and
-- citation policy v1.1).
--
-- Entities (14):
--   concepts, labels, statements, agents, sources, statement_evidence,
--   relations, knowledge_schemes, knowledge_nodes, concept_placements,
--   licenses, rights_assessments, revisions, review_events.
--
-- Rules encoded here:
--   * A concept holds identity only. Names live in `labels`, text lives in
--     `statements`, and tree position lives in `concept_placements`.
--   * Concept state is split: `scope` and `lifecycle_state` are separate.
--     Review history lives in `review_events`, not in one status column.
--   * Every statement has authorship_type, responsible_agent_id and status.
--   * An ai_draft statement can only be approved after a human review.
--   * A translation records its source language and its translator agent.
--   * Languages are ar, en and fr only.
--   * Labels and statements keep original text plus normalized text for search.
--   * Canonical concept URL is /c/<public_id>, for example /c/SAL-CON-000001.
--   * The public id and the slug are permanent: triggers refuse to change them.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- agents: people and organizations. Authors, translators, publishers,
-- reviewers, editors. Data model 01 §2.
-- ---------------------------------------------------------------------------
CREATE TABLE agents (
    id INTEGER PRIMARY KEY,
    public_id TEXT NOT NULL UNIQUE
        CHECK (public_id GLOB 'SAL-AGT-[0-9][0-9][0-9][0-9][0-9][0-9]'),
    agent_type TEXT NOT NULL CHECK (agent_type IN ('person', 'organization')),
    display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
    display_name_normalized TEXT NOT NULL DEFAULT '',
    orcid TEXT,
    url TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ---------------------------------------------------------------------------
-- licenses: reuse terms of a source. Data model 01 §2 (name, URI, conditions).
-- ---------------------------------------------------------------------------
CREATE TABLE licenses (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    uri TEXT,
    conditions TEXT,
    allows_redistribution INTEGER NOT NULL DEFAULT 0
        CHECK (allows_redistribution IN (0, 1)),
    allows_commercial_use INTEGER NOT NULL DEFAULT 0
        CHECK (allows_commercial_use IN (0, 1)),
    allows_derivatives INTEGER NOT NULL DEFAULT 0
        CHECK (allows_derivatives IN (0, 1)),
    requires_attribution INTEGER NOT NULL DEFAULT 1
        CHECK (requires_attribution IN (0, 1)),
    requires_share_alike INTEGER NOT NULL DEFAULT 0
        CHECK (requires_share_alike IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ---------------------------------------------------------------------------
-- concepts: stable identity only. No name, no text, no tree position here.
-- Data model 01 §2 and §7.
-- ---------------------------------------------------------------------------
CREATE TABLE concepts (
    id INTEGER PRIMARY KEY,
    public_id TEXT NOT NULL UNIQUE
        CHECK (public_id GLOB 'SAL-CON-[0-9][0-9][0-9][0-9][0-9][0-9]'),
    canonical_slug TEXT NOT NULL UNIQUE
        CHECK (length(trim(canonical_slug)) > 0),
    canonical_url TEXT NOT NULL UNIQUE
        CHECK (canonical_url = '/c/' || public_id),
    page_title TEXT NOT NULL
        CHECK (length(trim(page_title)) > 0),
    scope TEXT NOT NULL DEFAULT 'general'
        CHECK (length(trim(scope)) > 0),
    concept_class TEXT NOT NULL
        CHECK (concept_class IN ('field', 'process', 'tool', 'data', 'principle')),
    lifecycle_state TEXT NOT NULL DEFAULT 'draft'
        CHECK (lifecycle_state IN ('draft', 'in_review', 'published',
                                   'deprecated', 'archived')),
    publication_date TEXT,
    version_identifier TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TRIGGER concepts_keep_canonical_slug
BEFORE UPDATE OF canonical_slug ON concepts
FOR EACH ROW
WHEN OLD.canonical_slug <> NEW.canonical_slug
BEGIN
    SELECT RAISE(ABORT, 'canonical_slug is permanent');
END;

CREATE TRIGGER concepts_keep_public_id
BEFORE UPDATE OF public_id ON concepts
FOR EACH ROW
WHEN OLD.public_id <> NEW.public_id
BEGIN
    SELECT RAISE(ABORT, 'public_id is permanent');
END;

-- ---------------------------------------------------------------------------
-- labels: names of a concept, per language and type.
-- Data model 01 §2 and §3.
-- ---------------------------------------------------------------------------
CREATE TABLE labels (
    id INTEGER PRIMARY KEY,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    lang TEXT NOT NULL CHECK (lang IN ('ar', 'en', 'fr')),
    label_type TEXT NOT NULL
        CHECK (label_type IN ('preferred', 'alternative', 'abbreviation',
                              'variant', 'deprecated', 'hidden')),
    text TEXT NOT NULL CHECK (length(trim(text)) > 0),
    text_normalized TEXT NOT NULL CHECK (length(trim(text_normalized)) > 0),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'deprecated')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (concept_id, lang, label_type, text)
);

-- One preferred label per concept per language.
CREATE UNIQUE INDEX idx_labels_one_preferred
    ON labels (concept_id, lang)
    WHERE label_type = 'preferred';

CREATE INDEX idx_labels_concept ON labels (concept_id);
CREATE INDEX idx_labels_lang ON labels (lang);
CREATE INDEX idx_labels_status ON labels (status);
CREATE INDEX idx_labels_normalized ON labels (text_normalized);

-- ---------------------------------------------------------------------------
-- statements: every published text of a concept, with authorship and review.
-- Data model 01 §2, §3 and §6; policy 02 §2 and §10.
-- ---------------------------------------------------------------------------
CREATE TABLE statements (
    id INTEGER PRIMARY KEY,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    lang TEXT NOT NULL CHECK (lang IN ('ar', 'en', 'fr')),
    source_lang TEXT CHECK (source_lang IS NULL OR source_lang IN ('ar', 'en', 'fr')),
    statement_type TEXT NOT NULL
        CHECK (statement_type IN ('definition', 'scope_note', 'usage_note',
                                  'editorial_note', 'example')),
    authorship_type TEXT NOT NULL
        CHECK (authorship_type IN ('original', 'quoted', 'adapted',
                                   'synthesized', 'translation', 'ai_draft')),
    text TEXT NOT NULL CHECK (length(trim(text)) > 0),
    text_normalized TEXT NOT NULL CHECK (length(trim(text_normalized)) > 0),
    responsible_agent_id INTEGER NOT NULL
        REFERENCES agents(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'in_review', 'approved', 'rejected', 'archived')),
    reviewed_by_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (concept_id, lang, statement_type, text),
    -- A translation needs the source language and its translator agent.
    CHECK (authorship_type <> 'translation'
           OR (source_lang IS NOT NULL AND responsible_agent_id IS NOT NULL)),
    -- A review record needs both a reviewer and a time.
    CHECK ((reviewed_by_agent_id IS NULL AND reviewed_at IS NULL)
           OR (reviewed_by_agent_id IS NOT NULL AND reviewed_at IS NOT NULL)),
    -- No machine draft goes public without a human reviewer.
    CHECK (authorship_type <> 'ai_draft'
           OR status <> 'approved'
           OR (reviewed_by_agent_id IS NOT NULL AND reviewed_at IS NOT NULL))
);

CREATE INDEX idx_statements_concept ON statements (concept_id);
CREATE INDEX idx_statements_lang ON statements (lang);
CREATE INDEX idx_statements_status ON statements (status);
CREATE INDEX idx_statements_authorship ON statements (authorship_type);
CREATE INDEX idx_statements_agent ON statements (responsible_agent_id);
CREATE INDEX idx_statements_normalized ON statements (text_normalized);

-- ---------------------------------------------------------------------------
-- sources: the documents behind the statements.
-- Data model 01 §2 (title, creator, date, identifier, source_type).
-- ---------------------------------------------------------------------------
CREATE TABLE sources (
    id INTEGER PRIMARY KEY,
    public_id TEXT NOT NULL UNIQUE
        CHECK (public_id GLOB 'SAL-SRC-[0-9][0-9][0-9][0-9][0-9][0-9]'),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    author_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    publisher_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    year INTEGER CHECK (year IS NULL OR (year BETWEEN 1400 AND 2200)),
    source_type TEXT NOT NULL
        CHECK (source_type IN ('book', 'journal_article', 'report', 'standard',
                               'thesis', 'website', 'dataset', 'other')),
    license_id INTEGER REFERENCES licenses(id) ON DELETE SET NULL,
    identifier TEXT,
    url TEXT,
    access_note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_sources_author ON sources (author_agent_id);
CREATE INDEX idx_sources_publisher ON sources (publisher_agent_id);
CREATE INDEX idx_sources_license ON sources (license_id);
CREATE INDEX idx_sources_type ON sources (source_type);

-- ---------------------------------------------------------------------------
-- statement_evidence: which part of which source supports a statement.
-- Policy 02 §3: say whether the source is the wording, the evidence or context.
-- ---------------------------------------------------------------------------
CREATE TABLE statement_evidence (
    id INTEGER PRIMARY KEY,
    statement_id INTEGER NOT NULL REFERENCES statements(id) ON DELETE CASCADE,
    source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    evidence_type TEXT NOT NULL
        CHECK (evidence_type IN ('direct_quote', 'paraphrase', 'data', 'figure')),
    evidence_role TEXT NOT NULL DEFAULT 'supporting_evidence'
        CHECK (evidence_role IN ('wording_source', 'supporting_evidence', 'context')),
    locator TEXT NOT NULL DEFAULT '',
    quoted_text TEXT,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (statement_id, source_id, locator)
);

CREATE INDEX idx_evidence_statement ON statement_evidence (statement_id);
CREATE INDEX idx_evidence_source ON statement_evidence (source_id);

-- ---------------------------------------------------------------------------
-- relations: typed links between concepts. Not tree placement.
-- Data model 01 §4. SKOS predicates plus SAL predicates.
-- ---------------------------------------------------------------------------
CREATE TABLE relations (
    id INTEGER PRIMARY KEY,
    from_concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    to_concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    relation_type TEXT NOT NULL
        CHECK (relation_type IN ('broader', 'narrower', 'related', 'exact_match',
                                 'close_match', 'part_of', 'used_in', 'supports',
                                 'precedes', 'translation_of')),
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'in_review', 'approved', 'rejected', 'archived')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (from_concept_id, to_concept_id, relation_type),
    CHECK (from_concept_id <> to_concept_id)
);

CREATE INDEX idx_relations_from ON relations (from_concept_id);
CREATE INDEX idx_relations_to ON relations (to_concept_id);
CREATE INDEX idx_relations_type ON relations (relation_type);

-- ---------------------------------------------------------------------------
-- knowledge_schemes: taxonomy, thesaurus, classification, ontology.
-- Data model 01 §2 (title, language, scope).
-- ---------------------------------------------------------------------------
CREATE TABLE knowledge_schemes (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE CHECK (length(trim(code)) > 0),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    language TEXT CHECK (language IS NULL OR language IN ('ar', 'en', 'fr')),
    scope TEXT NOT NULL DEFAULT 'general' CHECK (length(trim(scope)) > 0),
    scheme_type TEXT NOT NULL
        CHECK (scheme_type IN ('taxonomy', 'thesaurus', 'classification', 'ontology')),
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ---------------------------------------------------------------------------
-- knowledge_nodes: nodes of a scheme. A node is not a concept.
-- Data model 01 §2 (scheme_id, parent_node_id, node_label).
-- ---------------------------------------------------------------------------
CREATE TABLE knowledge_nodes (
    id INTEGER PRIMARY KEY,
    scheme_id INTEGER NOT NULL REFERENCES knowledge_schemes(id) ON DELETE CASCADE,
    parent_node_id INTEGER REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
    slug TEXT NOT NULL CHECK (length(trim(slug)) > 0),
    node_label TEXT NOT NULL CHECK (length(trim(node_label)) > 0),
    notation TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (scheme_id, slug),
    CHECK (parent_node_id IS NULL OR parent_node_id <> id)
);

CREATE INDEX idx_nodes_scheme ON knowledge_nodes (scheme_id);
CREATE INDEX idx_nodes_parent ON knowledge_nodes (parent_node_id);

-- ---------------------------------------------------------------------------
-- concept_placements: where a concept sits in a scheme. Separate from concepts.
-- A concept can have several placements and one primary placement.
-- ---------------------------------------------------------------------------
CREATE TABLE concept_placements (
    id INTEGER PRIMARY KEY,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    node_id INTEGER NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
    is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (concept_id, node_id)
);

CREATE INDEX idx_placements_concept ON concept_placements (concept_id);
CREATE INDEX idx_placements_node ON concept_placements (node_id);
CREATE UNIQUE INDEX idx_placements_one_primary
    ON concept_placements (concept_id)
    WHERE is_primary = 1;

-- ---------------------------------------------------------------------------
-- rights_assessments: one decision per source and use type.
-- Data model 01 §2 (decision, rationale, reviewer); policy 02 §5 use purposes.
-- ---------------------------------------------------------------------------
CREATE TABLE rights_assessments (
    id INTEGER PRIMARY KEY,
    source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    use_type TEXT NOT NULL
        CHECK (use_type IN ('preservation_copy', 'ocr_text_extraction',
                            'display_full_text', 'display_excerpt', 'quotation',
                            'translation_or_adaptation', 'indexing_and_search',
                            'embeddings', 'rag_use', 'redistribution_or_export')),
    decision TEXT NOT NULL DEFAULT 'pending'
        CHECK (decision IN ('pending', 'allowed', 'restricted', 'prohibited')),
    rationale TEXT,
    reviewer_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (source_id, use_type)
);

CREATE INDEX idx_rights_source ON rights_assessments (source_id);

-- ---------------------------------------------------------------------------
-- revisions: change log for any entity, with a per-entity revision number.
-- Data model 01 §2 (revision_no, changed_by, changed_at).
-- ---------------------------------------------------------------------------
CREATE TABLE revisions (
    id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL
        CHECK (entity_type IN ('concept', 'label', 'statement', 'agent', 'source',
                               'relation', 'knowledge_scheme', 'knowledge_node',
                               'concept_placement', 'license', 'rights_assessment')),
    entity_id INTEGER NOT NULL,
    revision_no INTEGER NOT NULL CHECK (revision_no >= 1),
    actor_agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
    summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
    before_json TEXT,
    after_json TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (entity_type, entity_id, revision_no)
);

CREATE INDEX idx_revisions_entity ON revisions (entity_type, entity_id);
CREATE INDEX idx_revisions_actor ON revisions (actor_agent_id);

-- ---------------------------------------------------------------------------
-- review_events: editorial review log, with reviewer and outcome.
-- Data model 01 §2 (event_type, reviewer, timestamp); policy 02 §4.
-- ---------------------------------------------------------------------------
CREATE TABLE review_events (
    id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL
        CHECK (entity_type IN ('concept', 'label', 'statement', 'agent', 'source',
                               'relation', 'knowledge_scheme', 'knowledge_node',
                               'concept_placement', 'license', 'rights_assessment')),
    entity_id INTEGER NOT NULL,
    reviewer_agent_id INTEGER NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    event_type TEXT NOT NULL
        CHECK (event_type IN ('submitted', 'approved', 'changes_requested',
                              'rejected', 'withdrawn')),
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_review_events_entity ON review_events (entity_type, entity_id);
CREATE INDEX idx_review_events_reviewer ON review_events (reviewer_agent_id);

-- ---------------------------------------------------------------------------
-- Full-text search over normalized Arabic, English and French text.
-- `unicode61` with remove_diacritics=2 folds Arabic diacritics.
-- rowid ranges: labels = id, statements = id + 1000000000.
-- Keep the ranges apart so one index holds both entity types.
-- ---------------------------------------------------------------------------
CREATE VIRTUAL TABLE search_index USING fts5(
    text,
    text_normalized,
    lang UNINDEXED,
    entity_type UNINDEXED,
    entity_id UNINDEXED,
    tokenize = 'unicode61 remove_diacritics 2'
);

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

CREATE TRIGGER statements_search_insert AFTER INSERT ON statements
BEGIN
    INSERT INTO search_index (rowid, text, text_normalized, lang, entity_type, entity_id)
    VALUES (NEW.id + 1000000000, NEW.text, NEW.text_normalized, NEW.lang, 'statement', NEW.id);
END;

CREATE TRIGGER statements_search_update AFTER UPDATE ON statements
BEGIN
    DELETE FROM search_index WHERE rowid = OLD.id + 1000000000;
    INSERT INTO search_index (rowid, text, text_normalized, lang, entity_type, entity_id)
    VALUES (NEW.id + 1000000000, NEW.text, NEW.text_normalized, NEW.lang, 'statement', NEW.id);
END;

CREATE TRIGGER statements_search_delete AFTER DELETE ON statements
BEGIN
    DELETE FROM search_index WHERE rowid = OLD.id + 1000000000;
END;
