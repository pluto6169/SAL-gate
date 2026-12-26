#!/usr/bin/env node
// Builds worker/src/routes/aeo-content.ts from the LIVE public API.
// Public AEO/GEO pages are served from this bundled static content: no D1
// read and no KV read happen when a visitor or a crawler opens them.
//
// Every value comes from published catalogue data in the API snapshot:
// preferred labels (ar/en/fr), definitions (ar/en/fr), relations, and sources
// with their verified author / year / publisher / identifier. The script
// fails if any selected concept is missing a language or a definition, so no
// invented or partial page can be generated.
//
// Usage (from worker/): npm run build:aeo
//   node scripts/build-aeo-content.mjs [--base https://...] [--out file]

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DEFAULT = join(HERE, "..", "src", "routes", "aeo-content.ts");

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}

const BASE = arg("--base", "https://sal-gate-api.mohammedtarek882.workers.dev").replace(/\/$/, "");
const OUT = arg("--out", OUT_DEFAULT);
const LANGS = ["ar", "en", "fr"];

// The published concepts exposed as public AEO pages.
const CONCEPT_IDS = [
  // Foundations
  "SAL-CON-000002", "SAL-CON-000003", "SAL-CON-000004", "SAL-CON-000005", "SAL-CON-000007",
  "SAL-CON-000010", "SAL-CON-000011", "SAL-CON-000015", "SAL-CON-000016", "SAL-CON-000021",
  // Libraries
  "SAL-CON-000022", "SAL-CON-000023", "SAL-CON-000024", "SAL-CON-000027", "SAL-CON-000028",
  // Cataloguing and bibliographic models
  "SAL-CON-000059", "SAL-CON-000060", "SAL-CON-000061", "SAL-CON-000062", "SAL-CON-000064",
  "SAL-CON-000069", "SAL-CON-000070", "SAL-CON-000071", "SAL-CON-000073", "SAL-CON-000075",
  // MARC 21
  "SAL-CON-000083", "SAL-CON-000084", "SAL-CON-000085", "SAL-CON-000086",
  // Classification and knowledge organization
  "SAL-CON-000093", "SAL-CON-000094", "SAL-CON-000095", "SAL-CON-000096", "SAL-CON-000125",
  // Metadata and description
  "SAL-CON-000155", "SAL-CON-000157", "SAL-CON-000158", "SAL-CON-000161",
  // Research and information retrieval
  "SAL-CON-000134", "SAL-CON-000142", "SAL-CON-000147", "SAL-CON-000148", "SAL-CON-000480",
  // Archives
  "SAL-CON-000199", "SAL-CON-000200", "SAL-CON-000211", "SAL-CON-000212",
  // Rights and AI systems
  "SAL-CON-000233", "SAL-CON-000279", "SAL-CON-000501"
];

async function getJson(path) {
  const res = await fetch(`${BASE}${path}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`GET ${path} failed with ${res.status}`);
  return res.json();
}

const sourcesPayload = await getJson("/api/nut/sources");
const sourceByTitle = new Map((sourcesPayload.items ?? []).map((s) => [s.title, s]));
const stats = await getJson("/api/stats");

const details = [];
let next = 0;
async function fetchWorker() {
  while (next < CONCEPT_IDS.length) {
    const id = CONCEPT_IDS[next++];
    const payload = await getJson(`/api/concepts/${id}`);
    if (!payload?.concept) throw new Error(`concept ${id} is missing from the live API`);
    details.push(payload.concept);
  }
}
await Promise.all(Array.from({ length: 6 }, () => fetchWorker()));

const preferred = (concept, lang) =>
  concept.labels.find((l) => l.label_type === "preferred" && l.lang === lang)?.text ?? "";
const definition = (concept, lang) =>
  concept.statements.find((s) => s.statement_type === "definition" && s.lang === lang)?.text ?? "";

const concepts = CONCEPT_IDS.map((id) => {
  const concept = details.find((c) => c.public_id === id);
  if (!concept) throw new Error(`concept ${id} missing from fetched details`);
  const labels = Object.fromEntries(LANGS.map((lang) => [lang, preferred(concept, lang)]));
  const definitions = Object.fromEntries(LANGS.map((lang) => [lang, definition(concept, lang)]));
  for (const lang of LANGS) {
    if (!labels[lang]) throw new Error(`${id} has no ${lang} preferred label`);
    if (!definitions[lang]) throw new Error(`${id} has no ${lang} definition`);
  }

  // One relation entry per target concept, keeping every relation type the
  // catalogue records for that target.
  const relationMap = new Map();
  for (const rel of concept.relations ?? []) {
    if (!rel.public_id || rel.public_id === id) continue;
    const titles = {};
    for (const lang of LANGS) {
      titles[lang] =
        rel.titles?.find((t) => t.lang === lang)?.text ||
        rel.titles?.find((t) => t.lang === "ar")?.text ||
        rel.page_title ||
        rel.public_id;
    }
    const current = relationMap.get(rel.public_id) ?? { id: rel.public_id, types: [], titles };
    if (!current.types.includes(rel.type)) current.types.push(rel.type);
    relationMap.set(rel.public_id, current);
  }
  const relations = [...relationMap.values()].map((r) => ({ ...r, types: r.types.sort() }));

  const seenSources = new Set();
  const sources = [];
  for (const src of concept.sources ?? []) {
    const key = `${src.title}|${src.year ?? ""}|${src.source_type}`;
    if (seenSources.has(key)) continue;
    seenSources.add(key);
    const full = sourceByTitle.get(src.title) ?? null;
    if (!full) throw new Error(`${id} source "${src.title}" is not in /api/nut/sources`);
    sources.push({
      public_id: full.public_id ?? null,
      title: full.title ?? src.title,
      author: full.author ?? src.author ?? null,
      year: full.year ?? src.year ?? null,
      publisher: full.publisher ?? null,
      identifier: full.identifier ?? null,
      source_type: full.source_type ?? src.source_type ?? "",
      url: full.url ?? null,
      page_url: full.page_url ?? null
    });
  }

  return {
    id,
    concept_class: concept.class ?? "",
    scope: concept.scope ?? "",
    labels,
    definitions,
    relations,
    sources,
    updated_at: concept.updated_at ?? ""
  };
});

const generatedAt = new Date().toISOString().slice(0, 10);

const body = `// GENERATED FILE — do not edit by hand.
// Regenerate with: cd worker && npm run build:aeo
// Source: live SAL Gate public API (published snapshot): ${BASE}
// Generated: ${generatedAt}
// Public AEO pages render from this static data. They never read D1 or KV.

export type AeoLang = "ar" | "en" | "fr";

export interface AeoLabels {
  ar: string;
  en: string;
  fr: string;
}

export interface AeoSourceRef {
  public_id: string | null;
  title: string;
  author: string | null;
  year: number | null;
  publisher: string | null;
  identifier: string | null;
  source_type: string;
  url: string | null;
  page_url: string | null;
}

export interface AeoRelationRef {
  id: string;
  types: string[];
  titles: AeoLabels;
}

export interface AeoConceptEntry {
  id: string;
  concept_class: string;
  scope: string;
  labels: AeoLabels;
  definitions: AeoLabels;
  relations: AeoRelationRef[];
  sources: AeoSourceRef[];
  updated_at: string;
}

export const AEO_GENERATED_AT = ${JSON.stringify(generatedAt)};

export const AEO_STATS = ${JSON.stringify({
  concepts_published: Number(stats.concepts_published ?? 0),
  labels_published: Number(stats.labels_published ?? 0),
  statements_published: Number(stats.statements_published ?? 0),
  relations_approved: Number(stats.relations_approved ?? 0),
  sources_published: Number(stats.sources_published ?? 0)
}, null, 2)};

export const AEO_CONCEPTS: AeoConceptEntry[] = ${JSON.stringify(concepts, null, 2)};
`;

writeFileSync(OUT, body, "utf8");
console.log(`wrote ${OUT}: ${concepts.length} concepts, ${concepts.reduce((n, c) => n + c.sources.length, 0)} source refs, generated ${generatedAt}`);
