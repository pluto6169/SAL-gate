-- SAL Gate — custom relation type colour
-- Migration: 0005_relation_type_color
--
-- Custom relation types may carry an optional hex colour used by the atlas.
-- The ten base SKOS/SAL types keep their fixed colours in web/tokens.css.

ALTER TABLE relation_types ADD COLUMN color TEXT;

-- Revisions for relation_type colour edits need a matching entity_type.
-- SQLite cannot change a CHECK constraint, so revisions is rebuilt.
-- This mirrors the rebuild pattern in 0002_content_workflow.sql.

CREATE TABLE revisions_new (
    id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL
        CHECK (entity_type IN ('concept', 'label', 'statement', 'agent', 'source',
                               'relation', 'knowledge_scheme', 'knowledge_node',
                               'concept_placement', 'license', 'rights_assessment',
                               'tag', 'concept_tag', 'relation_type')),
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
