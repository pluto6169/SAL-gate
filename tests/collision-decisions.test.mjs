import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const here = new URL("../", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, here), "utf8");

const MIGRATION = read("worker/db/migrations/0014_label_collision_decisions.sql");
const SNAPSHOT_BUILD = read("worker/src/lib/snapshot-build.ts");
const EXPORT_SCRIPT = read("worker/scripts/export-snapshot.mjs");

function freshDb() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  for (const file of [
    "worker/db/migrations/0001_core_schema.sql",
    "worker/db/migrations/0002_content_workflow.sql",
    "worker/db/migrations/0003_relations_catalog.sql",
    "worker/db/migrations/0009_review_admin.sql",
  ]) {
    db.exec(read(file));
  }
  return db;
}

function seed() {
  const db = freshDb();
  const now = "2026-12-14T17:44:36.000Z";
  db.prepare(
    `INSERT INTO agents (id, public_id, agent_type, display_name, display_name_normalized)
     VALUES (1, 'SAL-AGT-000001', 'person', 'Test Agent', 'test agent')`
  ).run();

  const concepts = [
    [1, "SAL-CON-000001", "الوصف الببليوجرافي"],
    [2, "SAL-CON-000012", "البحث عن المعلومات"],
    [3, "SAL-CON-000024", "المكتبة الأكاديمية"],
    [4, "SAL-CON-000025", "مكتبة جامعية"],
    [5, "SAL-CON-000062", "الوصف الببليوجرافي"],
    [6, "SAL-CON-000100", "رقم الاستدعاء"],
    [7, "SAL-CON-000147", "استرجاع المعلومات"],
    [8, "SAL-CON-000232", "رسوم معالجة المقال"],
    [9, "SAL-CON-000250", "معيار كونتر لإحصاءات الاستخدام"],
    [10, "SAL-CON-000302", "رقم الاستدعاء"],
    [11, "SAL-CON-000359", "مدونة ممارسات COUNTER"],
    [12, "SAL-CON-000780", "رسوم معالجة المقال"],
    [20, "SAL-CON-000093", "التصنيف"],
    [21, "SAL-CON-000099", "الترميز التصنيفي"],
    [22, "SAL-CON-000200", "مفهوم اختبار"],
    [23, "SAL-CON-000303", "رقم التصنيف"],
  ];
  const insertConcept = db.prepare(
    `INSERT INTO concepts (id, public_id, canonical_slug, canonical_url, page_title,
                           scope, concept_class, lifecycle_state, publication_date, updated_at)
     VALUES (?, ?, ?, ?, ?, 'general', 'field', 'published', ?, ?)`
  );
  for (const [id, pid, title] of concepts) {
    insertConcept.run(id, pid, pid.toLowerCase(), `/c/${pid}`, title, now, now);
  }

  const insertLabel = db.prepare(
    `INSERT INTO labels (concept_id, lang, label_type, text, text_normalized,
                         status, published_at)
     VALUES (?, ?, ?, ?, ?, 'approved', ?)`
  );
  const labels = [
    [1, "ar", "preferred", "الوصف الببليوجرافي", "الوصف الببليوجرافي"],
    [5, "ar", "preferred", "الوصف الببليوجرافي", "الوصف الببليوجرافي"],
    [5, "en", "preferred", "Bibliographic Description", "bibliographic description"],
    [5, "fr", "preferred", "Description bibliographique", "description bibliographique"],
    [6, "ar", "preferred", "رقم الاستدعاء", "رقم الاستدعاء"],
    [6, "en", "preferred", "Call Number", "call number"],
    [6, "fr", "preferred", "Cote", "cote"],
    [10, "ar", "preferred", "رقم الاستدعاء", "رقم الاستدعاء"],
    [10, "en", "preferred", "Call Number", "call number"],
    [10, "fr", "preferred", "Cote", "cote"],
    [9, "ar", "preferred", "معيار كونتر لإحصاءات الاستخدام", "معيار كونتر لإحصاءات الاستخدام"],
    [9, "en", "preferred", "COUNTER Code of Practice", "counter code of practice"],
    [9, "fr", "preferred", "Code de bonnes pratiques COUNTER", "code de bonnes pratiques counter"],
    [11, "ar", "preferred", "مدونة ممارسات COUNTER", "مدونه ممارسات counter"],
    [11, "en", "preferred", "COUNTER Code of Practice", "counter code of practice"],
    [11, "fr", "preferred", "Code de bonnes pratiques COUNTER", "code de bonnes pratiques counter"],
    [8, "ar", "preferred", "رسوم معالجة المقال", "رسوم معالجه المقال"],
    [8, "en", "preferred", "Article Processing Charge (APC)", "article processing charge (apc)"],
    [8, "fr", "preferred", "Frais de traitement d’article (APC)", "frais de traitement d’article (apc)"],
    [12, "ar", "preferred", "رسوم معالجة المقال", "رسوم معالجه المقال"],
    [12, "ar", "alternative", "APC", "apc"],
    [12, "en", "preferred", "Article Processing Charge", "article processing charge"],
    [12, "fr", "preferred", "Frais de traitement d’article", "frais de traitement d’article"],
    [3, "ar", "preferred", "المكتبة الأكاديمية", "المكتبه الاكاديميه"],
    [3, "en", "preferred", "Academic Library", "academic library"],
    [3, "fr", "preferred", "Bibliothèque universitaire", "bibliothèque universitaire"],
    [4, "ar", "preferred", "مكتبة جامعية", "مكتبه جامعيه"],
    [4, "en", "preferred", "University Library", "university library"],
    [4, "fr", "preferred", "Bibliothèque universitaire", "bibliothèque universitaire"],
    [2, "ar", "preferred", "البحث عن المعلومات", "البحث عن المعلومات"],
    [2, "en", "preferred", "Information Seeking", "information seeking"],
    [2, "fr", "preferred", "Recherche d’information", "recherche d’information"],
    [7, "ar", "preferred", "استرجاع المعلومات", "استرجاع المعلومات"],
    [7, "en", "preferred", "Information Retrieval", "information retrieval"],
    [7, "fr", "preferred", "Recherche d’information", "recherche d’information"],
  ];
  for (const [cid, lang, type, text, norm] of labels) {
    insertLabel.run(cid, lang, type, text, norm, now);
  }

  const insertStatement = db.prepare(
    `INSERT INTO statements (id, concept_id, lang, statement_type, authorship_type,
                             text, text_normalized, responsible_agent_id, status,
                             reviewed_by_agent_id, reviewed_at, published_at)
     VALUES (?, ?, ?, ?, 'original', ?, ?, 1, 'approved', 1, ?, ?)`
  );
  const statements = [
    [1001, 1, "ar", "definition", "تعريف قديم للوصف الببليوجرافي"],
    [1002, 5, "ar", "definition", "تعريف جديد للوصف الببليوجرافي"],
    [1003, 6, "ar", "definition", "تعريف رقم الاستدعاء كمكان رف"],
    [1004, 10, "ar", "definition", "تعريف رقم الاستدعاء كموضع في المجموعة"],
    [1005, 6, "ar", "scope_note", "ملاحظة نطاق عامة"],
    [1006, 10, "ar", "scope_note", "ملاحظة نطاق عامة"],
    [1007, 11, "ar", "definition", "تعريف مدونة ممارسات COUNTER"],
    [1008, 9, "ar", "definition", "تعريف معيار كونتر"],
    [1009, 11, "ar", "scope_note", "ملاحظة نطاق عامة"],
    [1010, 9, "ar", "scope_note", "ملاحظة نطاق عامة"],
    [1011, 12, "ar", "definition", "تعريف رسوم معالجة المقال عند 780"],
    [1012, 8, "ar", "definition", "تعريف رسوم معالجة المقال عند 232"],
  ];
  for (const [id, cid, lang, type, text] of statements) {
    insertStatement.run(id, cid, lang, type, text, text, now, now);
  }

  // Two statements share the same source (duplicate_url pair) and one
  // duplicate scope note has evidence that must be copied to the primary.
  db.prepare(
    `INSERT INTO sources (id, public_id, title, source_type, url, created_at, updated_at)
     VALUES (1, 'SAL-SRC-000001', 'ISO 5127', 'standard', 'https://example.org/iso', ?, ?)`
  ).run(now, now);
  db.prepare(
    `INSERT INTO sources (id, public_id, title, source_type, url, created_at, updated_at)
     VALUES (18, 'SAL-SRC-000018', 'IIIF API Specifications', 'standard', 'https://iiif.io/api/', ?, ?)`
  ).run(now, now);
  db.prepare(
    `INSERT INTO sources (id, public_id, title, source_type, url, created_at, updated_at)
     VALUES (42, 'SAL-SRC-000042', 'IIIF API Specifications', 'standard', 'https://iiif.io/api/', ?, ?)`
  ).run(now, now);

  const insertEvidence = db.prepare(
    `INSERT INTO statement_evidence (statement_id, source_id, evidence_type, evidence_role, locator)
     VALUES (?, ?, 'paraphrase', 'context', '')`
  );
  insertEvidence.run(1003, 18);
  insertEvidence.run(1005, 1);

  const insertRelation = db.prepare(
    `INSERT INTO relations (id, from_concept_id, to_concept_id, relation_type, status, created_at)
     VALUES (?, ?, ?, ?, 'approved', ?)`
  );
  const relations = [
    [201, 6, 21, "broader"],   // 100 broader 99 -> must map to 302 broader 99
    [202, 10, 20, "broader"],  // 302 broader 93
    [203, 10, 6, "related"],   // 302 related 100 -> self after merge, skipped
    [204, 23, 10, "broader"],  // 303 broader 302
    [205, 22, 6, "related"],   // 200 related 100 -> 200 related 302
    [206, 12, 22, "broader"],  // 780 broader 200 -> 232 broader 200
  ];
  for (const [rid, from, to, type] of relations) {
    insertRelation.run(rid, from, to, type, now);
  }

  db.prepare(
    "INSERT INTO tags (id, lang, text, text_normalized, status, reuse_count) VALUES (1, 'en', 'Test tag', 'test tag', 'approved', 1)"
  ).run();
  db.prepare("INSERT INTO concept_tags (concept_id, tag_id) VALUES (6, 1)").run();

  return db;
}

test("migration 0014 is additive: no DELETE and no importer v2 change", () => {
  assert.doesNotMatch(MIGRATION, /\bDELETE\s+FROM\b/i);
  assert.match(MIGRATION, /ALTER TABLE sources ADD COLUMN merged_into_source_id/);
  for (const pid of [
    "SAL-CON-000001", "SAL-CON-000062",
    "SAL-CON-000100", "SAL-CON-000302",
    "SAL-CON-000250", "SAL-CON-000359",
    "SAL-CON-000232", "SAL-CON-000780",
  ]) {
    assert.match(MIGRATION, new RegExp(pid), `${pid} decision must be in migration`);
  }
});

test("snapshot builders hide merged duplicate sources", () => {
  assert.match(SNAPSHOT_BUILD, /WHERE so\.merged_into_source_id IS NULL/);
  assert.match(EXPORT_SCRIPT, /WHERE s\.merged_into_source_id IS NULL/);
});

test("migration 0014 applies all label collision decisions without deleting rows", () => {
  const db = seed();
  const before = {
    concepts: db.prepare("SELECT COUNT(*) AS n FROM concepts").get().n,
    labels: db.prepare("SELECT COUNT(*) AS n FROM labels").get().n,
    statements: db.prepare("SELECT COUNT(*) AS n FROM statements").get().n,
    statement_evidence: db.prepare("SELECT COUNT(*) AS n FROM statement_evidence").get().n,
    relations: db.prepare("SELECT COUNT(*) AS n FROM relations").get().n,
    sources: db.prepare("SELECT COUNT(*) AS n FROM sources").get().n,
  };

  db.exec(MIGRATION);

  const cid = (pid) => db.prepare("SELECT id FROM concepts WHERE public_id = ?").get(pid).id;

  // No row was deleted.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM concepts").get().n, before.concepts);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sources").get().n, before.sources);
  for (const table of ["labels", "statements", "statement_evidence", "relations"]) {
    assert.ok(
      db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n >= before[table],
      `${table} rows must not be deleted`
    );
  }

  // Merged secondaries are deprecated and keep no preferred label.
  for (const pid of ["SAL-CON-000001", "SAL-CON-000100", "SAL-CON-000359", "SAL-CON-000780"]) {
    assert.equal(
      db.prepare("SELECT lifecycle_state FROM concepts WHERE public_id = ?").get(pid).lifecycle_state,
      "deprecated",
      `${pid} must be deprecated`
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM labels WHERE concept_id = ? AND label_type = 'preferred'").get(cid(pid)).n,
      0,
      `${pid} must have no preferred label left`
    );
  }
  for (const pid of ["SAL-CON-000062", "SAL-CON-000302", "SAL-CON-000250", "SAL-CON-000232"]) {
    assert.equal(
      db.prepare("SELECT lifecycle_state FROM concepts WHERE public_id = ?").get(pid).lifecycle_state,
      "published",
      `${pid} primary must stay published`
    );
  }

  // The other names become approved/published alternative labels on the primary.
  const alt = db.prepare(
    `SELECT text, status, published_at FROM labels
     WHERE concept_id = ? AND lang = ? AND label_type = 'alternative' AND text_normalized = ?`
  );
  const arAlt = alt.get(cid("SAL-CON-000250"), "ar", "مدونه ممارسات counter");
  assert.ok(arAlt, "COUNTER Arabic alternative label must exist on 000250");
  assert.equal(arAlt.status, "approved");
  assert.ok(arAlt.published_at, "alternative label must be published for the snapshot");
  assert.ok(alt.get(cid("SAL-CON-000232"), "ar", "apc"), "APC alternative must exist on 000232");
  assert.ok(alt.get(cid("SAL-CON-000232"), "en", "article processing charge"), "English alternative must exist on 000232");
  assert.ok(alt.get(cid("SAL-CON-000232"), "fr", "frais de traitement d’article"), "French alternative must exist on 000232");

  // Kept-separate pairs: distinct French preferred labels + old shared label as alternative.
  const prefFr = (pid) =>
    db.prepare(
      `SELECT text FROM labels WHERE concept_id = ? AND lang = 'fr' AND label_type = 'preferred'`
    ).get(cid(pid))?.text;
  assert.equal(prefFr("SAL-CON-000024"), "Bibliothèque académique");
  assert.equal(prefFr("SAL-CON-000025"), "Bibliothèque universitaire");
  assert.equal(prefFr("SAL-CON-000012"), "Quête d’information");
  assert.equal(prefFr("SAL-CON-000147"), "Recherche d’information");
  assert.ok(alt.get(cid("SAL-CON-000024"), "fr", "bibliothèque universitaire"), "old French label stays as alternative on 024");
  assert.ok(alt.get(cid("SAL-CON-000012"), "fr", "recherche d’information"), "old French label stays as alternative on 012");

  // No preferred-label collision remains.
  const collisions = db.prepare(
    `SELECT l.lang, l.text_normalized, COUNT(*) AS n
     FROM labels l JOIN concepts c ON c.id = l.concept_id
     WHERE l.label_type = 'preferred' AND c.lifecycle_state = 'published'
     GROUP BY l.lang, l.text_normalized HAVING COUNT(*) > 1`
  ).all();
  assert.deepEqual(collisions, []);

  // Decisions for kept-separate pairs are recorded.
  const decisions = db.prepare(
    "SELECT lang, text_normalized, decision, concept_ids_json FROM collision_decisions ORDER BY text_normalized"
  ).all();
  assert.equal(decisions.length, 2);
  assert.ok(decisions.every((row) => row.lang === "fr" && row.decision === "keep_separate"));
  assert.ok(decisions.some((row) => row.text_normalized === "bibliothèque universitaire"));
  assert.ok(decisions.some((row) => row.text_normalized === "recherche d’information"));

  // Statements, evidence and tags are unified on the primary; duplicate
  // statements that already exist on the primary keep their record on the
  // deprecated concept (no delete) while their evidence copies to the primary.
  assert.equal(
    db.prepare("SELECT concept_id FROM statements WHERE id = 1001").get().concept_id,
    cid("SAL-CON-000062"),
    "000001 statement moves to 000062"
  );
  assert.equal(
    db.prepare("SELECT concept_id FROM statements WHERE id = 1003").get().concept_id,
    cid("SAL-CON-000302"),
    "000100 definition moves to 000302"
  );
  assert.equal(
    db.prepare("SELECT concept_id FROM statements WHERE id = 1005").get().concept_id,
    cid("SAL-CON-000100"),
    "conflicting duplicate scope note stays on deprecated 000100"
  );
  assert.equal(
    db.prepare("SELECT concept_id FROM statements WHERE id = 1011").get().concept_id,
    cid("SAL-CON-000232"),
    "000780 statement moves to 000232"
  );
  const copiedEvidence = db.prepare(
    `SELECT COUNT(*) AS n FROM statement_evidence ev
     JOIN statements st ON st.id = ev.statement_id
     WHERE st.concept_id = ? AND st.text = 'ملاحظة نطاق عامة' AND ev.source_id = 1`
  ).get(cid("SAL-CON-000302")).n;
  assert.ok(copiedEvidence >= 1, "evidence of the duplicate scope note is copied to the primary");
  assert.ok(
    db.prepare("SELECT COUNT(*) AS n FROM concept_tags WHERE concept_id = ? AND tag_id = 1").get(cid("SAL-CON-000302")).n >= 1,
    "tags move to the primary"
  );

  // Relations are remapped to the primary, self-edges skipped, old edges archived.
  const rel = db.prepare(
    `SELECT status FROM relations
     WHERE from_concept_id = ? AND to_concept_id = ? AND relation_type = ?`
  );
  assert.equal(rel.get(cid("SAL-CON-000302"), cid("SAL-CON-000099"), "broader")?.status, "approved");
  assert.equal(rel.get(cid("SAL-CON-000200"), cid("SAL-CON-000302"), "related")?.status, "approved");
  assert.equal(rel.get(cid("SAL-CON-000232"), cid("SAL-CON-000200"), "broader")?.status, "approved");
  assert.equal(rel.get(cid("SAL-CON-000200"), cid("SAL-CON-000100"), "related")?.status, "archived");
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM relations WHERE from_concept_id = to_concept_id").get().n,
    0,
    "no self relation is created"
  );

  // Duplicate source: evidence moves to 000042, old row is marked merged and kept.
  const src18 = db.prepare(
    "SELECT merged_into_source_id FROM sources WHERE public_id = 'SAL-SRC-000018'"
  ).get();
  assert.equal(src18.merged_into_source_id, 42);
  assert.equal(
    db.prepare("SELECT source_id FROM statement_evidence WHERE statement_id = 1003").get().source_id,
    42,
    "evidence from the duplicate source moves to 000042"
  );
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM statement_evidence WHERE source_id = 18").get().n,
    0,
    "no evidence remains on the merged source"
  );
});
