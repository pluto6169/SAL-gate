// Deterministic local test seed: writes a tiny, fixed v1 catalogue snapshot
// into the LOCAL KV namespace only (never --remote). The built Worker
// serves public pages/search from this snapshot, so every test starts from
// the same small catalogue instead of an empty/unavailable one.
//
// Run from worker/: node scripts/seed-test-snapshot.mjs
// It shells out to the installed wrangler binary directly (no shell), which
// keeps the JSON body intact on Windows where a shell would mangle quotes.
import { spawnSync } from "node:child_process";
import { writeFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.resolve(here, "..");
const wranglerBin = path.join(workerDir, "node_modules", "wrangler", "bin", "wrangler.js");
const tmpBody = path.join(workerDir, ".test-snapshot-body.json");

const statement = (id, lang, text) => ({
  id,
  lang,
  type: "definition",
  text,
  authorship: "original",
  text_normalized: text,
  reviewed_at: "2026-01-01T00:00:00.000Z",
  responsible_agent: "Local test seed",
  reviewer_agent_type: "person",
});
const concept = (id, publicId, slug, titles, definitions, identifiers = []) => ({
  id,
  public_id: publicId,
  canonical_url: `/c/${publicId}`,
  canonical_slug: slug,
  publication_date: "2026-01-01",
  version_identifier: "1",
  page_title: titles.ar,
  concept_class: "field",
  scope: "general",
  updated_at: "2026-01-01T00:00:00.000Z",
  labels: Object.entries(titles).map(([lang, text]) => ({
    lang,
    type: "preferred",
    text,
    text_normalized: text,
  })),
  statements: definitions.map(([lang, text], i) => statement(id * 10 + i + 1, lang, text)),
  // One real neighbour so discovery-path / atlas-edge rendering has data
  // from the first request (the first rebuild replaces the seed wholesale).
  relations: id === 900001
    ? [{ type: "related", direction: "outgoing", other_id: "SAL-CON-900002", other_url: "/c/SAL-CON-900002" }]
    : id === 900002
      ? [{ type: "related", direction: "incoming", other_id: "SAL-CON-900001", other_url: "/c/SAL-CON-900001" }]
      : [],
  identifiers,
  evidence: [],
  tags: [],
  editorial: null,
});

// Fixed IDs well outside the range the tests allocate during a run, so the
// seed can never collide with a test-created concept.
export const SEED_CONCEPTS = [
  concept(900001, "SAL-CON-900001", "seed-archive", { ar: "الأرشفة", en: "Archiving", fr: "Archivage" }, [
    ["ar", "حفظ الوثائق وتنظيمها للرجوع إليها لاحقًا."],
    ["en", "Preserving and organising records for later retrieval."],
    ["fr", "Conserver et organiser les archives pour une consultation ultérieure."],
  ]),
  concept(900002, "SAL-CON-900002", "seed-cataloguing", { ar: "الفهرسة", en: "Cataloguing", fr: "Catalogage" }, [
    ["ar", "وصف مصادر المعلومات تمهيدًا لتنظيمها واسترجاعها."],
    ["en", "Describing information sources so they can be organised and retrieved."],
    ["fr", "Décrire les sources d'information pour les organiser et les retrouver."],
  ], [{ scheme: "lis", identifier: "lis:marc21", external_key: "lis:marc21" }]),
  concept(900003, "SAL-CON-900003", "seed-library", { ar: "المكتبة", en: "Library", fr: "Bibliothèque" }, [
    ["ar", "مؤسسة تجمع مصادر المعلومات وتنظمها وتتيحها للقراء."],
    ["en", "An institution that collects, organises and lends information sources."],
    ["fr", "Une institution qui collecte, organise et prête des sources d'information."],
  ]),
];

const snapshot = {
  format: "sal-catalogue-snapshot",
  version: 1,
  built_at: "2026-01-01T00:00:00.000Z",
  stats: {
    concepts_published: SEED_CONCEPTS.length,
    concepts_draft: 0,
    labels_published: 9,
    statements_published: 9,
    statements_ai_draft_published: 0,
    relations_approved: 1,
    relations_draft: 0,
    sources: 0,
  },
  featured_id: "SAL-CON-900001",
  latest_ids: SEED_CONCEPTS.map((c) => c.public_id),
  home_sources: [],
  gates: [],
  concepts: SEED_CONCEPTS,
  relations: [{ from_id: "SAL-CON-900001", to_id: "SAL-CON-900002", type: "related" }],
  sources: [],
  used_by: {},
  relation_types: [],
  schemes: [],
  tags: [],
  tag_concepts: [],
  placements: [],
  scheme_nodes: [],
  schemes_full: [],
};

try {
  writeFileSync(tmpBody, JSON.stringify(snapshot), "utf8");
  const result = spawnSync(
    process.execPath,
    [
      wranglerBin,
      "kv",
      "key",
      "put",
      "catalogue",
      "--local",
      "--binding",
      "SAL_SNAPSHOT",
      "--path",
      tmpBody,
    ],
    { cwd: workerDir, stdio: "inherit" }
  );
  if (result.status !== 0) {
    console.error("seed-test-snapshot: wrangler kv key put failed");
    process.exit(result.status ?? 1);
  }
  console.log(`seed-test-snapshot: seeded ${SEED_CONCEPTS.length} concepts into local KV (catalogue)`);
} finally {
  rmSync(tmpBody, { force: true });
}
