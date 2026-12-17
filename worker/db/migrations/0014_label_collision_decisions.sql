-- SAL Gate — label collision decisions + duplicate source merge
-- Migration: 0014_label_collision_decisions
--
-- Owner ruling (Pluto, 2026-12-17): "التصادمات حلها براحتك انت", with one
-- rule: one meaning = one concept. This migration applies the 9 preferred
-- label collisions recorded in docs/IMPORT_V2.md and the single
-- duplicate_url warning. It never deletes a row: secondary concepts are
-- deprecated and kept for history, their relations/labels are archived,
-- statements/evidence/relations are copied to the primary concept.
--
-- Merged (same meaning; primary <- secondary):
--   SAL-CON-000062 <- SAL-CON-000001  (الوصف الببليوجرافي)
--   SAL-CON-000302 <- SAL-CON-000100  (رقم الاستدعاء / Call Number / Cote)
--   SAL-CON-000250 <- SAL-CON-000359  (COUNTER Code of Practice)
--   SAL-CON-000232 <- SAL-CON-000780  (رسوم معالجة المقال / APC)
--
-- Kept separate (different meanings) with a distinct French preferred
-- label; the old shared French label stays as an alternative label:
--   SAL-CON-000024 vs SAL-CON-000025  (Academic Library vs University Library)
--   SAL-CON-000012 vs SAL-CON-000147  (Information Seeking vs Information Retrieval)
--
-- Duplicate source URL: SAL-SRC-000018 -> SAL-SRC-000042 (IIIF API
-- Specifications, https://iiif.io/api/). Evidence moves to 000042 and
-- 000018 is marked merged_into_source_id (hidden from the public snapshot,
-- row kept).

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Duplicate source support column (additive, keeps the old row visible to
-- the admin but out of public products when merged_into_source_id is set).
-- ---------------------------------------------------------------------------
ALTER TABLE sources ADD COLUMN merged_into_source_id INTEGER REFERENCES sources(id);

-- ===========================================================================
-- MERGE 1: SAL-CON-000001 -> SAL-CON-000062 (الوصف الببليوجرافي)
-- ===========================================================================
INSERT OR IGNORE INTO labels (concept_id, lang, label_type, text, text_normalized,
                              status, submitted_at, reviewed_at, published_at)
SELECT p.id, l.lang, 'alternative', l.text, l.text_normalized, 'approved',
       COALESCE(l.published_at, p.publication_date),
       COALESCE(l.published_at, p.publication_date),
       COALESCE(l.published_at, p.publication_date)
FROM labels l
JOIN concepts s ON s.id = l.concept_id AND s.public_id = 'SAL-CON-000001'
JOIN concepts p ON p.public_id = 'SAL-CON-000062'
WHERE l.label_type = 'preferred'
  AND NOT EXISTS (
    SELECT 1 FROM labels x
    WHERE x.concept_id = p.id AND x.lang = l.lang
      AND x.text_normalized = l.text_normalized
  );

INSERT OR IGNORE INTO statement_evidence
  (statement_id, source_id, evidence_type, evidence_role, locator, quoted_text, note, created_at)
SELECT pst.id, ev.source_id, ev.evidence_type, ev.evidence_role, ev.locator,
       ev.quoted_text, ev.note, ev.created_at
FROM statements sst
JOIN concepts sec ON sec.id = sst.concept_id AND sec.public_id = 'SAL-CON-000001'
JOIN concepts pri ON pri.public_id = 'SAL-CON-000062'
JOIN statements pst ON pst.concept_id = pri.id AND pst.lang = sst.lang
  AND pst.statement_type = sst.statement_type AND pst.text = sst.text
JOIN statement_evidence ev ON ev.statement_id = sst.id
WHERE sst.concept_id = sec.id;

UPDATE OR IGNORE statements
SET concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000062'),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000001');

INSERT OR IGNORE INTO concept_tags (concept_id, tag_id)
SELECT pri.id, sct.tag_id
FROM concept_tags sct
JOIN concepts sec ON sec.id = sct.concept_id AND sec.public_id = 'SAL-CON-000001'
JOIN concepts pri ON pri.public_id = 'SAL-CON-000062';

INSERT OR IGNORE INTO relations (from_concept_id, to_concept_id, relation_type, status, created_at)
SELECT mapped.nf, mapped.nt, mapped.relation_type, mapped.status, mapped.created_at
FROM (
  SELECT CASE WHEN r.from_concept_id = sec.id THEN pri.id ELSE r.from_concept_id END AS nf,
         CASE WHEN r.to_concept_id = sec.id THEN pri.id ELSE r.to_concept_id END AS nt,
         r.relation_type, r.status, r.created_at
  FROM relations r
  JOIN concepts sec ON sec.public_id = 'SAL-CON-000001'
  JOIN concepts pri ON pri.public_id = 'SAL-CON-000062'
  WHERE (r.from_concept_id = sec.id OR r.to_concept_id = sec.id)
    AND r.status <> 'archived'
) AS mapped
WHERE mapped.nf <> mapped.nt;

UPDATE relations SET status = 'archived'
WHERE (from_concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000001')
   OR to_concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000001'))
  AND status <> 'archived';

UPDATE labels SET label_type = 'deprecated', status = 'deprecated',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000001')
  AND label_type = 'preferred';

UPDATE concepts SET lifecycle_state = 'deprecated',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE public_id = 'SAL-CON-000001' AND lifecycle_state = 'published';

-- ===========================================================================
-- MERGE 2: SAL-CON-000100 -> SAL-CON-000302 (رقم الاستدعاء / Call Number)
-- ===========================================================================
INSERT OR IGNORE INTO labels (concept_id, lang, label_type, text, text_normalized,
                              status, submitted_at, reviewed_at, published_at)
SELECT p.id, l.lang, 'alternative', l.text, l.text_normalized, 'approved',
       COALESCE(l.published_at, p.publication_date),
       COALESCE(l.published_at, p.publication_date),
       COALESCE(l.published_at, p.publication_date)
FROM labels l
JOIN concepts s ON s.id = l.concept_id AND s.public_id = 'SAL-CON-000100'
JOIN concepts p ON p.public_id = 'SAL-CON-000302'
WHERE l.label_type = 'preferred'
  AND NOT EXISTS (
    SELECT 1 FROM labels x
    WHERE x.concept_id = p.id AND x.lang = l.lang
      AND x.text_normalized = l.text_normalized
  );

INSERT OR IGNORE INTO statement_evidence
  (statement_id, source_id, evidence_type, evidence_role, locator, quoted_text, note, created_at)
SELECT pst.id, ev.source_id, ev.evidence_type, ev.evidence_role, ev.locator,
       ev.quoted_text, ev.note, ev.created_at
FROM statements sst
JOIN concepts sec ON sec.id = sst.concept_id AND sec.public_id = 'SAL-CON-000100'
JOIN concepts pri ON pri.public_id = 'SAL-CON-000302'
JOIN statements pst ON pst.concept_id = pri.id AND pst.lang = sst.lang
  AND pst.statement_type = sst.statement_type AND pst.text = sst.text
JOIN statement_evidence ev ON ev.statement_id = sst.id
WHERE sst.concept_id = sec.id;

UPDATE OR IGNORE statements
SET concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000302'),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000100');

INSERT OR IGNORE INTO concept_tags (concept_id, tag_id)
SELECT pri.id, sct.tag_id
FROM concept_tags sct
JOIN concepts sec ON sec.id = sct.concept_id AND sec.public_id = 'SAL-CON-000100'
JOIN concepts pri ON pri.public_id = 'SAL-CON-000302';

INSERT OR IGNORE INTO relations (from_concept_id, to_concept_id, relation_type, status, created_at)
SELECT mapped.nf, mapped.nt, mapped.relation_type, mapped.status, mapped.created_at
FROM (
  SELECT CASE WHEN r.from_concept_id = sec.id THEN pri.id ELSE r.from_concept_id END AS nf,
         CASE WHEN r.to_concept_id = sec.id THEN pri.id ELSE r.to_concept_id END AS nt,
         r.relation_type, r.status, r.created_at
  FROM relations r
  JOIN concepts sec ON sec.public_id = 'SAL-CON-000100'
  JOIN concepts pri ON pri.public_id = 'SAL-CON-000302'
  WHERE (r.from_concept_id = sec.id OR r.to_concept_id = sec.id)
    AND r.status <> 'archived'
) AS mapped
WHERE mapped.nf <> mapped.nt;

UPDATE relations SET status = 'archived'
WHERE (from_concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000100')
   OR to_concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000100'))
  AND status <> 'archived';

UPDATE labels SET label_type = 'deprecated', status = 'deprecated',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000100')
  AND label_type = 'preferred';

UPDATE concepts SET lifecycle_state = 'deprecated',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE public_id = 'SAL-CON-000100' AND lifecycle_state = 'published';

-- ===========================================================================
-- MERGE 3: SAL-CON-000359 -> SAL-CON-000250 (COUNTER Code of Practice)
-- ===========================================================================
INSERT OR IGNORE INTO labels (concept_id, lang, label_type, text, text_normalized,
                              status, submitted_at, reviewed_at, published_at)
SELECT p.id, l.lang, 'alternative', l.text, l.text_normalized, 'approved',
       COALESCE(l.published_at, p.publication_date),
       COALESCE(l.published_at, p.publication_date),
       COALESCE(l.published_at, p.publication_date)
FROM labels l
JOIN concepts s ON s.id = l.concept_id AND s.public_id = 'SAL-CON-000359'
JOIN concepts p ON p.public_id = 'SAL-CON-000250'
WHERE l.label_type = 'preferred'
  AND NOT EXISTS (
    SELECT 1 FROM labels x
    WHERE x.concept_id = p.id AND x.lang = l.lang
      AND x.text_normalized = l.text_normalized
  );

INSERT OR IGNORE INTO statement_evidence
  (statement_id, source_id, evidence_type, evidence_role, locator, quoted_text, note, created_at)
SELECT pst.id, ev.source_id, ev.evidence_type, ev.evidence_role, ev.locator,
       ev.quoted_text, ev.note, ev.created_at
FROM statements sst
JOIN concepts sec ON sec.id = sst.concept_id AND sec.public_id = 'SAL-CON-000359'
JOIN concepts pri ON pri.public_id = 'SAL-CON-000250'
JOIN statements pst ON pst.concept_id = pri.id AND pst.lang = sst.lang
  AND pst.statement_type = sst.statement_type AND pst.text = sst.text
JOIN statement_evidence ev ON ev.statement_id = sst.id
WHERE sst.concept_id = sec.id;

UPDATE OR IGNORE statements
SET concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000250'),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000359');

INSERT OR IGNORE INTO concept_tags (concept_id, tag_id)
SELECT pri.id, sct.tag_id
FROM concept_tags sct
JOIN concepts sec ON sec.id = sct.concept_id AND sec.public_id = 'SAL-CON-000359'
JOIN concepts pri ON pri.public_id = 'SAL-CON-000250';

INSERT OR IGNORE INTO relations (from_concept_id, to_concept_id, relation_type, status, created_at)
SELECT mapped.nf, mapped.nt, mapped.relation_type, mapped.status, mapped.created_at
FROM (
  SELECT CASE WHEN r.from_concept_id = sec.id THEN pri.id ELSE r.from_concept_id END AS nf,
         CASE WHEN r.to_concept_id = sec.id THEN pri.id ELSE r.to_concept_id END AS nt,
         r.relation_type, r.status, r.created_at
  FROM relations r
  JOIN concepts sec ON sec.public_id = 'SAL-CON-000359'
  JOIN concepts pri ON pri.public_id = 'SAL-CON-000250'
  WHERE (r.from_concept_id = sec.id OR r.to_concept_id = sec.id)
    AND r.status <> 'archived'
) AS mapped
WHERE mapped.nf <> mapped.nt;

UPDATE relations SET status = 'archived'
WHERE (from_concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000359')
   OR to_concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000359'))
  AND status <> 'archived';

UPDATE labels SET label_type = 'deprecated', status = 'deprecated',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000359')
  AND label_type = 'preferred';

UPDATE concepts SET lifecycle_state = 'deprecated',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE public_id = 'SAL-CON-000359' AND lifecycle_state = 'published';

-- ===========================================================================
-- MERGE 4: SAL-CON-000780 -> SAL-CON-000232 (رسوم معالجة المقال / APC)
-- Primary is 000232: its sources (ISO 5127, ODLIS) belong to the topic,
-- it is concept_class='process', and it has more relations. 000780's
-- statements/evidence/relations and alternative labels move to it.
-- ===========================================================================
INSERT OR IGNORE INTO labels (concept_id, lang, label_type, text, text_normalized,
                              status, submitted_at, reviewed_at, published_at)
SELECT p.id, l.lang, 'alternative', l.text, l.text_normalized, 'approved',
       COALESCE(l.published_at, p.publication_date),
       COALESCE(l.published_at, p.publication_date),
       COALESCE(l.published_at, p.publication_date)
FROM labels l
JOIN concepts s ON s.id = l.concept_id AND s.public_id = 'SAL-CON-000780'
JOIN concepts p ON p.public_id = 'SAL-CON-000232'
WHERE l.label_type IN ('preferred', 'alternative', 'abbreviation', 'variant')
  AND NOT EXISTS (
    SELECT 1 FROM labels x
    WHERE x.concept_id = p.id AND x.lang = l.lang
      AND x.text_normalized = l.text_normalized
  );

INSERT OR IGNORE INTO statement_evidence
  (statement_id, source_id, evidence_type, evidence_role, locator, quoted_text, note, created_at)
SELECT pst.id, ev.source_id, ev.evidence_type, ev.evidence_role, ev.locator,
       ev.quoted_text, ev.note, ev.created_at
FROM statements sst
JOIN concepts sec ON sec.id = sst.concept_id AND sec.public_id = 'SAL-CON-000780'
JOIN concepts pri ON pri.public_id = 'SAL-CON-000232'
JOIN statements pst ON pst.concept_id = pri.id AND pst.lang = sst.lang
  AND pst.statement_type = sst.statement_type AND pst.text = sst.text
JOIN statement_evidence ev ON ev.statement_id = sst.id
WHERE sst.concept_id = sec.id;

UPDATE OR IGNORE statements
SET concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000232'),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000780');

INSERT OR IGNORE INTO concept_tags (concept_id, tag_id)
SELECT pri.id, sct.tag_id
FROM concept_tags sct
JOIN concepts sec ON sec.id = sct.concept_id AND sec.public_id = 'SAL-CON-000780'
JOIN concepts pri ON pri.public_id = 'SAL-CON-000232';

INSERT OR IGNORE INTO relations (from_concept_id, to_concept_id, relation_type, status, created_at)
SELECT mapped.nf, mapped.nt, mapped.relation_type, mapped.status, mapped.created_at
FROM (
  SELECT CASE WHEN r.from_concept_id = sec.id THEN pri.id ELSE r.from_concept_id END AS nf,
         CASE WHEN r.to_concept_id = sec.id THEN pri.id ELSE r.to_concept_id END AS nt,
         r.relation_type, r.status, r.created_at
  FROM relations r
  JOIN concepts sec ON sec.public_id = 'SAL-CON-000780'
  JOIN concepts pri ON pri.public_id = 'SAL-CON-000232'
  WHERE (r.from_concept_id = sec.id OR r.to_concept_id = sec.id)
    AND r.status <> 'archived'
) AS mapped
WHERE mapped.nf <> mapped.nt;

UPDATE relations SET status = 'archived'
WHERE (from_concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000780')
   OR to_concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000780'))
  AND status <> 'archived';

UPDATE labels SET label_type = 'deprecated', status = 'deprecated',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000780')
  AND label_type IN ('preferred', 'alternative', 'abbreviation', 'variant');

UPDATE concepts SET lifecycle_state = 'deprecated',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE public_id = 'SAL-CON-000780' AND lifecycle_state = 'published';

-- ===========================================================================
-- KEEP SEPARATE 1: SAL-CON-000024 vs SAL-CON-000025 (French)
-- Academic Library (broader) vs University Library (narrower, broader->024).
-- Keep both; 024 gets the accurate French preferred label and keeps the
-- shared old label as an alternative. 025 keeps "Bibliothèque universitaire".
-- ===========================================================================
UPDATE labels SET label_type = 'alternative',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000024')
  AND lang = 'fr' AND label_type = 'preferred'
  AND text_normalized = 'bibliothèque universitaire';

INSERT OR IGNORE INTO labels (concept_id, lang, label_type, text, text_normalized,
                              status, submitted_at, reviewed_at, published_at)
SELECT c.id, 'fr', 'preferred', 'Bibliothèque académique', 'bibliothèque académique',
       'approved', c.publication_date, c.publication_date, c.publication_date
FROM concepts c
WHERE c.public_id = 'SAL-CON-000024'
  AND NOT EXISTS (
    SELECT 1 FROM labels l
    WHERE l.concept_id = c.id AND l.lang = 'fr' AND l.label_type = 'preferred'
  );

INSERT OR IGNORE INTO collision_decisions
  (lang, text_normalized, concept_ids_json, decision, note, created_at, updated_at)
SELECT 'fr', 'bibliothèque universitaire',
       (SELECT '[' || group_concat(id, ',') || ']' FROM
          (SELECT id FROM concepts WHERE public_id IN ('SAL-CON-000024','SAL-CON-000025') ORDER BY id)),
       'keep_separate',
       'معنيان مختلفان: المكتبة الأكاديمية أوسع (تشمل مؤسسات التعليم العالي) والمكتبة الجامعية أخص (تابعة لجامعة، وعلاقة أعم/أخص بينهما قائمة). أُبقي المفهومان، وصُحّحت التسمية الفرنسية للمكتبة الأكاديمية إلى «Bibliothèque académique» وبقيت «Bibliothèque universitaire» بديلة عليها.',
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE EXISTS (SELECT 1 FROM concepts WHERE public_id = 'SAL-CON-000024')
  AND EXISTS (SELECT 1 FROM concepts WHERE public_id = 'SAL-CON-000025');

-- ===========================================================================
-- KEEP SEPARATE 2: SAL-CON-000012 vs SAL-CON-000147 (French)
-- Information Seeking vs Information Retrieval: different meanings.
-- 012 gets "Quête d’information" and keeps the old shared label as an
-- alternative; 147 keeps "Recherche d’information" (gate label, GATE_DEFS).
-- ===========================================================================
UPDATE labels SET label_type = 'alternative',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE concept_id = (SELECT id FROM concepts WHERE public_id = 'SAL-CON-000012')
  AND lang = 'fr' AND label_type = 'preferred'
  AND text_normalized = 'recherche d’information';

INSERT OR IGNORE INTO labels (concept_id, lang, label_type, text, text_normalized,
                              status, submitted_at, reviewed_at, published_at)
SELECT c.id, 'fr', 'preferred', 'Quête d’information', 'quête d’information',
       'approved', c.publication_date, c.publication_date, c.publication_date
FROM concepts c
WHERE c.public_id = 'SAL-CON-000012'
  AND NOT EXISTS (
    SELECT 1 FROM labels l
    WHERE l.concept_id = c.id AND l.lang = 'fr' AND l.label_type = 'preferred'
  );

INSERT OR IGNORE INTO collision_decisions
  (lang, text_normalized, concept_ids_json, decision, note, created_at, updated_at)
SELECT 'fr', 'recherche d’information',
       (SELECT '[' || group_concat(id, ',') || ']' FROM
          (SELECT id FROM concepts WHERE public_id IN ('SAL-CON-000012','SAL-CON-000147') ORDER BY id)),
       'keep_separate',
       'معنيان مختلفان: البحث عن المعلومات سلوك المستخدم لسدّ حاجة معلوماتية، واسترجاع المعلومات عملية الأنظمة لتمثيل المخزون واسترجاعه؛ لكل منهما تعريف ومصادر وعلاقات مختلفة. أُبقي المفهومان، وصُحّحت التسمية الفرنسية للبحث عن المعلومات إلى «Quête d’information» وبقيت «Recherche d’information» بديلة عليه.',
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE EXISTS (SELECT 1 FROM concepts WHERE public_id = 'SAL-CON-000012')
  AND EXISTS (SELECT 1 FROM concepts WHERE public_id = 'SAL-CON-000147');

-- ===========================================================================
-- DUPLICATE URL: SAL-SRC-000018 -> SAL-SRC-000042 (IIIF API Specifications)
-- Move all evidence that has no conflict (unique statement_id+source_id+
-- locator), keep both source rows, and hide the merged row from products.
-- Note: statements with a conflicting evidence row keep their row on the
-- old source (no delete); we checked there are none for this pair.
-- ===========================================================================
UPDATE OR IGNORE statement_evidence
SET source_id = (SELECT id FROM sources WHERE public_id = 'SAL-SRC-000042')
WHERE source_id = (SELECT id FROM sources WHERE public_id = 'SAL-SRC-000018');

UPDATE sources
SET merged_into_source_id = (SELECT id FROM sources WHERE public_id = 'SAL-SRC-000042'),
    access_note = COALESCE(access_note || ' ', '')
      || 'Duplicate URL merged into SAL-SRC-000042 by migration 0014; row kept for history.',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE public_id = 'SAL-SRC-000018'
  AND merged_into_source_id IS NULL
  AND EXISTS (SELECT 1 FROM sources WHERE public_id = 'SAL-SRC-000042');
