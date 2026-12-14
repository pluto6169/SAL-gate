-- Stage 7: knowledge schemes and tree.
-- * Soft delete for schemes and nodes.
-- * concept_placements carries scheme_id, and "one primary placement" is now
--   per concept AND per scheme (a concept can be primary in several schemes).

PRAGMA foreign_keys = ON;

ALTER TABLE knowledge_schemes ADD COLUMN deleted_at TEXT;
ALTER TABLE knowledge_nodes ADD COLUMN deleted_at TEXT;

CREATE INDEX idx_nodes_scheme_deleted ON knowledge_nodes (scheme_id, deleted_at);
CREATE INDEX idx_schemes_deleted ON knowledge_schemes (deleted_at);

CREATE TABLE concept_placements_new (
    id INTEGER PRIMARY KEY,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    node_id INTEGER NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
    scheme_id INTEGER NOT NULL REFERENCES knowledge_schemes(id) ON DELETE CASCADE,
    is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (concept_id, node_id)
);

INSERT INTO concept_placements_new
    (id, concept_id, node_id, scheme_id, is_primary, sort_order, created_at)
SELECT p.id, p.concept_id, p.node_id, n.scheme_id, p.is_primary, p.sort_order, p.created_at
FROM concept_placements p
JOIN knowledge_nodes n ON n.id = p.node_id;

DROP TABLE concept_placements;
ALTER TABLE concept_placements_new RENAME TO concept_placements;

CREATE INDEX idx_placements_concept ON concept_placements (concept_id);
CREATE INDEX idx_placements_node ON concept_placements (node_id);
CREATE INDEX idx_placements_scheme ON concept_placements (scheme_id);

-- One primary placement per concept per scheme.
CREATE UNIQUE INDEX idx_placements_one_primary
    ON concept_placements (concept_id, scheme_id)
    WHERE is_primary = 1;
