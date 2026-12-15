-- SAL Gate — unified update pipeline + real derived tags
-- Migration: 0011_unified_pipeline
--
-- ADDITIVE ONLY. This migration never deletes or rewrites existing rows:
--   * tags.kind is a new column (existing rows, if any, read 'free').
--   * Derived tag rows are INSERT OR IGNOREd from published concepts'
--     own fields (scope + concept_class) and linked via concept_tags.
--     These are system tags derived from real concept data, so they are
--     created already 'approved' (the owner decision of 2026-12-15:
--     tags built from concept data appear immediately; community tags
--     proposed by users still start 'pending' for owner review).
--   * build_runs is a new ledger table for the unified pipeline.
--
-- Tag naming: the tag text is the concept field value made readable
-- (hyphenated scope slugs become spaced words). text_normalized is its
-- lowercase form. The snapshot builder re-derives the same values, so a
-- later scope/class-only change surfaces even before this seed runs.

PRAGMA foreign_keys = ON;

ALTER TABLE tags ADD COLUMN kind TEXT NOT NULL DEFAULT 'free'
    CHECK (kind IN ('free', 'scope', 'class'));

CREATE INDEX idx_tags_kind ON tags (kind);

-- ---------------------------------------------------------------------------
-- Derived tags from concepts.scope (21 real values in production data)
-- ---------------------------------------------------------------------------
WITH m(scope_key, disp) AS (VALUES
  ('ai-systems', 'AI systems'),
  ('computer-vision', 'Computer vision'),
  ('digital', 'Digital'),
  ('critical-lis', 'Critical LIS'),
  ('ai-governance', 'AI governance'),
  ('research-data', 'Research data'),
  ('reference-research', 'Reference research'),
  ('organization', 'Organization'),
  ('cataloguing', 'Cataloguing'),
  ('smart-immersive', 'Smart & immersive'),
  ('scholarly-futures', 'Scholarly futures'),
  ('discovery', 'Discovery'),
  ('digital-preservation', 'Digital preservation'),
  ('publishing', 'Publishing'),
  ('collections', 'Collections'),
  ('libraries', 'Libraries'),
  ('management', 'Management'),
  ('archives', 'Archives'),
  ('foundations', 'Foundations'),
  ('emerging', 'Emerging'),
  ('general', 'General')
)
INSERT OR IGNORE INTO tags (lang, text, text_normalized, status, reuse_count, kind)
SELECT 'en', disp, lower(disp), 'approved', 1, 'scope'
FROM m
WHERE EXISTS (
  SELECT 1 FROM concepts c
  WHERE c.lifecycle_state = 'published' AND trim(c.scope) = m.scope_key
);

WITH m(scope_key, disp) AS (VALUES
  ('ai-systems', 'AI systems'),
  ('computer-vision', 'Computer vision'),
  ('digital', 'Digital'),
  ('critical-lis', 'Critical LIS'),
  ('ai-governance', 'AI governance'),
  ('research-data', 'Research data'),
  ('reference-research', 'Reference research'),
  ('organization', 'Organization'),
  ('cataloguing', 'Cataloguing'),
  ('smart-immersive', 'Smart & immersive'),
  ('scholarly-futures', 'Scholarly futures'),
  ('discovery', 'Discovery'),
  ('digital-preservation', 'Digital preservation'),
  ('publishing', 'Publishing'),
  ('collections', 'Collections'),
  ('libraries', 'Libraries'),
  ('management', 'Management'),
  ('archives', 'Archives'),
  ('foundations', 'Foundations'),
  ('emerging', 'Emerging'),
  ('general', 'General')
)
INSERT OR IGNORE INTO concept_tags (concept_id, tag_id)
SELECT c.id, t.id
FROM concepts c
JOIN m ON m.scope_key = trim(c.scope)
JOIN tags t ON t.lang = 'en' AND t.kind = 'scope' AND t.text_normalized = lower(m.disp)
WHERE c.lifecycle_state = 'published';

-- Unknown scope values (future scopes) still derive a tag so no published
-- concept is left tagless by the seed.
INSERT OR IGNORE INTO tags (lang, text, text_normalized, status, reuse_count, kind)
SELECT 'en', replace(trim(scope), '-', ' '), lower(replace(trim(scope), '-', ' ')), 'approved', 1, 'scope'
FROM concepts
WHERE lifecycle_state = 'published' AND trim(scope) <> ''
  AND trim(scope) NOT IN (
    'ai-systems','computer-vision','digital','critical-lis','ai-governance',
    'research-data','reference-research','organization','cataloguing',
    'smart-immersive','scholarly-futures','discovery','digital-preservation',
    'publishing','collections','libraries','management','archives',
    'foundations','emerging','general'
  )
GROUP BY trim(scope);

INSERT OR IGNORE INTO concept_tags (concept_id, tag_id)
SELECT c.id, t.id
FROM concepts c
JOIN tags t ON t.lang = 'en' AND t.kind = 'scope'
  AND t.text_normalized = lower(replace(trim(c.scope), '-', ' '))
WHERE c.lifecycle_state = 'published' AND trim(c.scope) <> '';

-- ---------------------------------------------------------------------------
-- Derived tags from concepts.concept_class
-- ---------------------------------------------------------------------------
WITH m(cls) AS (VALUES ('field'), ('process'), ('tool'), ('data'), ('principle'))
INSERT OR IGNORE INTO tags (lang, text, text_normalized, status, reuse_count, kind)
SELECT 'en', cls, cls, 'approved', 1, 'class'
FROM m
WHERE EXISTS (
  SELECT 1 FROM concepts c
  WHERE c.lifecycle_state = 'published' AND trim(c.concept_class) = m.cls
);

INSERT OR IGNORE INTO concept_tags (concept_id, tag_id)
SELECT c.id, t.id
FROM concepts c
JOIN tags t ON t.lang = 'en' AND t.kind = 'class' AND t.text_normalized = trim(c.concept_class)
WHERE c.lifecycle_state = 'published' AND trim(c.concept_class) <> '';

-- ---------------------------------------------------------------------------
-- Unified pipeline ledger: one row per rebuild attempt, one products_json
-- entry per product step ('snapshot', 'search', 'static', 'sitemap') with
-- ok/updated_at/error so partial failures are visible in the admin panel.
-- ---------------------------------------------------------------------------
CREATE TABLE build_runs (
    id INTEGER PRIMARY KEY,
    trigger TEXT NOT NULL CHECK (length(trim(trigger)) > 0),
    status TEXT NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed')),
    built_at TEXT,
    products_json TEXT NOT NULL DEFAULT '{}',
    error TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_build_runs_created ON build_runs (created_at DESC);
