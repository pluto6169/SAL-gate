import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../worker/db/migrations/0001_core_schema.sql", import.meta.url),
  "utf8"
);
const workflow = readFileSync(
  new URL("../worker/db/migrations/0002_content_workflow.sql", import.meta.url),
  "utf8"
);

const entities = [
  "concepts",
  "labels",
  "statements",
  "agents",
  "sources",
  "statement_evidence",
  "relations",
  "knowledge_schemes",
  "knowledge_nodes",
  "concept_placements",
  "licenses",
  "rights_assessments",
  "revisions",
  "review_events"
];

test("migration defines all 14 entities", () => {
  for (const entity of entities) {
    assert.match(migration, new RegExp(`CREATE TABLE ${entity} \\(`), entity);
  }
});

test("concept identity is separate from names, text and placements", () => {
  const conceptsBlock = migration.slice(
    migration.indexOf("CREATE TABLE concepts"),
    migration.indexOf("CREATE TRIGGER concepts_keep_canonical_slug")
  );
  assert.doesNotMatch(conceptsBlock, /label|statement|placement/i);
  assert.match(migration, /CREATE TABLE concept_placements/);
  assert.match(migration, /CREATE TABLE knowledge_nodes/);
});

test("concept keeps scope and lifecycle_state as separate fields", () => {
  assert.match(migration, /scope TEXT NOT NULL/);
  assert.match(migration, /lifecycle_state TEXT NOT NULL/);
  const conceptsBlock = migration.slice(
    migration.indexOf("CREATE TABLE concepts"),
    migration.indexOf("CREATE TRIGGER concepts_keep_canonical_slug")
  );
  assert.doesNotMatch(conceptsBlock, /^\s+status\s/m);
});

test("page citation fields from data model section 7 exist", () => {
  for (const field of [
    "page_title",
    "canonical_url",
    "publication_date",
    "version_identifier"
  ]) {
    assert.match(migration, new RegExp(`\\b${field}\\b`), field);
  }
  assert.match(migration, /updated_at TEXT NOT NULL/);
  assert.match(migration, /canonical_url = '\/c\/' \|\| public_id/);
});

test("languages are limited to ar, en, fr", () => {
  assert.match(migration, /lang TEXT NOT NULL CHECK \(lang IN \('ar', 'en', 'fr'\)\)/);
});

test("statement types match the document", () => {
  assert.match(
    migration,
    /statement_type IN \('definition', 'scope_note', 'usage_note',\s+'editorial_note', 'example'\)/
  );
});

test("label types match the document", () => {
  assert.match(
    migration,
    /label_type IN \('preferred', 'alternative', 'abbreviation',\s+'variant', 'deprecated', 'hidden'\)/
  );
});

test("authorship types match the document", () => {
  assert.match(
    migration,
    /authorship_type IN \('original', 'quoted', 'adapted',\s+'synthesized', 'translation', 'ai_draft'\)/
  );
});

test("statements carry authorship, responsible agent and review status", () => {
  assert.match(migration, /authorship_type TEXT NOT NULL/);
  assert.match(
    migration,
    /responsible_agent_id INTEGER NOT NULL\s+REFERENCES agents\(id\)/
  );
  assert.match(migration, /reviewed_by_agent_id INTEGER REFERENCES agents\(id\)/);
});

test("a translation records source language and translator", () => {
  assert.match(migration, /source_lang TEXT/);
  assert.match(migration, /authorship_type <> 'translation'/);
});

test("ai_draft needs a human reviewer before approval", () => {
  assert.match(migration, /authorship_type <> 'ai_draft'/);
  assert.match(migration, /reviewed_by_agent_id IS NOT NULL AND reviewed_at IS NOT NULL/);
});

test("text and normalized text are separate columns", () => {
  assert.match(migration, /text_normalized TEXT NOT NULL/);
});

test("search index uses FTS5", () => {
  assert.match(migration, /CREATE VIRTUAL TABLE search_index USING fts5/);
  assert.match(migration, /remove_diacritics 2/);
});

test("rights are assessed per source and use type", () => {
  assert.match(migration, /UNIQUE \(source_id, use_type\)/);
  assert.match(migration, /decision IN \('pending', 'allowed', 'restricted', 'prohibited'\)/);
});

test("revisions keep a per-entity revision number", () => {
  assert.match(migration, /revision_no INTEGER NOT NULL/);
  assert.match(migration, /UNIQUE \(entity_type, entity_id, revision_no\)/);
});

test("review events use event_type and a reviewer", () => {
  assert.match(migration, /event_type TEXT NOT NULL/);
  assert.match(migration, /reviewer_agent_id INTEGER NOT NULL REFERENCES agents\(id\)/);
});

test("workflow migration adds tags and concept_tags", () => {
  assert.match(workflow, /CREATE TABLE tags \(/);
  assert.match(workflow, /CREATE TABLE concept_tags \(/);
  assert.match(workflow, /status TEXT NOT NULL DEFAULT 'pending'/);
  assert.match(workflow, /reuse_count INTEGER NOT NULL DEFAULT 1/);
});

test("workflow migration adds review lifecycle columns", () => {
  assert.match(workflow, /ALTER TABLE statements ADD COLUMN submitted_at TEXT/);
  assert.match(workflow, /ALTER TABLE statements ADD COLUMN published_at TEXT/);

  for (const column of [
    "submitted_at",
    "reviewed_at",
    "reviewed_by_agent_id",
    "published_at"
  ]) {
    assert.match(workflow, new RegExp(`\\b${column}\\b`), column);
  }
  assert.match(workflow, /CREATE TABLE labels_new/);
  assert.match(workflow, /'in_review'/);
});

test("workflow migration blocks unapproved and ai_draft publication", () => {
  assert.match(workflow, /statements: publish requires approved status/);
  assert.match(workflow, /statements: ai_draft cannot be published/);
  assert.match(workflow, /labels: publish requires approved status/);
});

const relationCatalog = readFileSync(
  new URL("../worker/db/migrations/0003_relations_catalog.sql", import.meta.url),
  "utf8"
);

test("relation catalog seeds SKOS and SAL types", () => {
  assert.match(relationCatalog, /CREATE TABLE relation_types/);
  assert.match(relationCatalog, /'broader', 'أعم', 'skos'/);
  assert.match(relationCatalog, /'part_of', 'جزء من', 'sal'/);
  assert.match(relationCatalog, /REFERENCES relation_types\(code\)/);
});
