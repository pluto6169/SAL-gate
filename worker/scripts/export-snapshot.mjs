#!/usr/bin/env node
// SAL Gate — export the public read snapshot from remote D1 to KV.
//
// Reads published content from D1 (sal-gate) with `wrangler d1 execute
// --remote --json`, builds the same version-1 catalogue shape as
// lib/snapshot-build.ts, and uploads it to the KV namespace SAL_SNAPSHOT
// (binding in wrangler.toml) as:
//   catalogue       (current: index {"parts": N} or the body itself)
//   catalogue:0..N-1 (body parts, split at 8 MiB)
//   catalogue_prev  (previous, kept as fallback, same layout)
// Normal visitor traffic afterwards reads only KV, never D1.
//
// Usage (from worker/, after the daily D1 quota resets at 00:00 UTC):
//   node scripts/export-snapshot.mjs            # remote export + KV upload
//   node scripts/export-snapshot.mjs --dry-run  # build only, no upload
//
// Requires: wrangler auth, and the KV namespace SAL_SNAPSHOT
// (`npx wrangler kv namespace create SAL_SNAPSHOT`, id in wrangler.toml).
// Free tier only: D1 reads here are a fixed, bounded set of queries run
// once per publish/export — not per visitor.
//
// Limit monitoring: every D1/KV failure whose message matches a quota/limit
// pattern is appended (one line) to scripts/limit-log.txt so the operator
// sees the warning locally before the site goes down. The log is local-only;
// it is never committed.

import { spawnSync } from "node:child_process";
import { writeFileSync, appendFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const LOG_PATH = join(HERE, "limit-log.txt");
const DRY = process.argv.includes("--dry-run");

function logLimit(kind, error) {
  const line = `${new Date().toISOString()} kind=${kind} ${error && error.message ? error.message : String(error)}\n`;
  try { appendFileSync(LOG_PATH, line); } catch {}
  console.error(`[limit-log] ${line.trim()}`);
}
function isLimitError(msg) { return /exceeded|limit|quota|7500/i.test(String(msg ?? "")); }

function runWrangler(args) {
  // Run wrangler.js directly under node, no shell: on Windows a shell splits
  // space-containing --command SQL into separate arguments (observed
  // 2026-12-15), and --file mode returns a summary row instead of results
  // (built 1 concept). Direct spawn keeps SQL as one argument.
  const wranglerJs = join(HERE, "..", "node_modules", "wrangler", "bin", "wrangler.js");
  const r = spawnSync(process.execPath, [wranglerJs, ...args], { encoding: "utf8", shell: false, maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) {
    const errText = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
    throw new Error(`wrangler ${args.join(" ")} failed: ${errText.slice(0, 2000)}`);
  }
  return r.stdout;
}

async function d1Rows(sql) {
  const out = runWrangler(["d1", "execute", "sal-gate", "--remote", "--json", "--command", sql]);
  let parsed;
  const jsonStart = out.indexOf("[");
  const jsonText = jsonStart >= 0 ? out.slice(jsonStart) : out;
  try { parsed = JSON.parse(jsonText); } catch { throw new Error(`bad wrangler json for: ${sql.slice(0, 80)}: ${jsonText.slice(0, 300)}`); }
  const first = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!first?.success) {
    const msg = JSON.stringify(first).slice(0, 1000);
    if (isLimitError(msg)) logLimit("d1_limit", msg);
    throw new Error(`D1 query failed: ${msg}`);
  }
  return first.results ?? [];
}

function rowsOrEmpty(label, sql) {
  return d1Rows(sql).catch((e) => {
    if (isLimitError(e.message)) logLimit(label, e.message);
    else logLimit(label + "_failed", e.message);
    throw e;
  });
}

function s(v) { return v == null ? "" : String(v); }
function sn(v) { return v == null || v === "" ? null : String(v); }
function n(v) { const x = Number(v ?? 0); return Number.isFinite(x) ? x : 0; }
function nOrNull(v) { if (v == null || v === "") return null; const x = Number(v); return Number.isFinite(x) ? x : null; }

// Arabic normalization mirror (lib/arabic.ts): strip diacritics, unify
// alef forms / ya / ta-marbuta, collapse whitespace, lowercase.
function normalizeArabic(input) {
  let t = String(input ?? "");
  t = t.replace(/[\u064B-\u0652\u0640]/g, "");
  t = t.replace(/[إأآا]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  t = t.replace(/\s+/g, " ").trim().toLowerCase();
  return t;
}

async function build() {
  const [conceptRows, labelRows, statementRows, editorialRows, identifierRows, tagRows,
    relationRows, sourceRows, evidenceRows, typeRows, schemeRows, nodeRows, placementRows, statsRows] = await Promise.all([
    rowsOrEmpty("concepts", `SELECT id, public_id, canonical_slug, canonical_url, page_title, scope, concept_class, lifecycle_state, publication_date, version_identifier, updated_at FROM concepts WHERE lifecycle_state = 'published' ORDER BY updated_at DESC, public_id DESC`),
    rowsOrEmpty("labels", `SELECT l.concept_id, l.lang, l.label_type, l.text, l.text_normalized FROM labels l JOIN concepts c ON c.id = l.concept_id WHERE c.lifecycle_state = 'published' AND l.status = 'approved' AND l.published_at IS NOT NULL ORDER BY l.lang, l.label_type, l.id`),
    rowsOrEmpty("statements", `SELECT st.id, st.concept_id, st.lang, st.statement_type, st.authorship_type, st.text, st.reviewed_at, a.display_name AS responsible_agent, ra.agent_type AS reviewer_agent_type FROM statements st JOIN concepts c ON c.id = st.concept_id LEFT JOIN agents a ON a.id = st.responsible_agent_id LEFT JOIN agents ra ON ra.id = st.reviewed_by_agent_id WHERE c.lifecycle_state = 'published' AND st.status = 'approved' AND st.published_at IS NOT NULL ORDER BY st.id`),
    rowsOrEmpty("editorial", `SELECT concept_id, terminological_status, translation_review_status, classification_review_status, source_release FROM concept_editorial_metadata`),
    rowsOrEmpty("identifiers", `SELECT concept_id, scheme, identifier, external_key FROM concept_identifiers ORDER BY concept_id, scheme`),
    rowsOrEmpty("tags", `SELECT ct.concept_id, t.id AS tag_id, t.lang, t.text, t.text_normalized, t.reuse_count, t.kind FROM concept_tags ct JOIN tags t ON t.id = ct.tag_id AND t.status = 'approved' JOIN concepts c ON c.id = ct.concept_id AND c.lifecycle_state = 'published' ORDER BY t.text_normalized, ct.concept_id`),
    rowsOrEmpty("relations", `SELECT r.relation_type AS type, f.public_id AS from_id, t.public_id AS to_id, f.canonical_url AS from_url, t.canonical_url AS to_url, r.from_concept_id, r.to_concept_id FROM relations r JOIN concepts f ON f.id = r.from_concept_id AND f.lifecycle_state = 'published' JOIN concepts t ON t.id = r.to_concept_id AND t.lifecycle_state = 'published' WHERE r.status = 'approved' ORDER BY r.relation_type, f.public_id, t.public_id`),
    rowsOrEmpty("sources", `SELECT s.public_id, s.title, a.display_name AS author, p.display_name AS publisher, s.year, s.source_type, s.identifier, s.url, s.access_note, l.code AS license FROM sources s LEFT JOIN agents a ON a.id = s.author_agent_id LEFT JOIN agents p ON p.id = s.publisher_agent_id LEFT JOIN licenses l ON l.id = s.license_id WHERE s.merged_into_source_id IS NULL ORDER BY s.title, s.public_id`),
    rowsOrEmpty("evidence", `SELECT se.statement_id, se.locator, se.evidence_type, se.evidence_role, src.public_id AS source_id, src.title, src.year, src.source_type, src.url, a.display_name AS author, p.display_name AS publisher, src.identifier, src.access_note, l.code AS license FROM statement_evidence se JOIN sources src ON src.id = se.source_id LEFT JOIN agents a ON a.id = src.author_agent_id LEFT JOIN agents p ON p.id = src.publisher_agent_id LEFT JOIN licenses l ON l.id = src.license_id ORDER BY se.id`),
    rowsOrEmpty("relation_types", `SELECT code, label, vocabulary, color FROM relation_types WHERE is_active = 1 ORDER BY code`),
    rowsOrEmpty("schemes", `SELECT id, code, title, language, scope, scheme_type, description FROM knowledge_schemes WHERE deleted_at IS NULL ORDER BY title`),
    rowsOrEmpty("nodes", `SELECT id, scheme_id, parent_node_id, slug, node_label, notation, sort_order FROM knowledge_nodes WHERE deleted_at IS NULL ORDER BY scheme_id, sort_order, id`),
    rowsOrEmpty("placements", `SELECT p.concept_id, p.node_id, n.scheme_id, c.public_id, p.is_primary, p.sort_order FROM concept_placements p JOIN concepts c ON c.id = p.concept_id AND c.lifecycle_state = 'published' JOIN knowledge_nodes n ON n.id = p.node_id AND n.deleted_at IS NULL ORDER BY p.concept_id`),
    rowsOrEmpty("stats", `SELECT (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS concepts_published, (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'draft') AS concepts_draft, (SELECT COUNT(*) FROM labels WHERE status = 'approved' AND published_at IS NOT NULL) AS labels_published, (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL) AS statements_published, (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL AND authorship_type = 'ai_draft') AS statements_ai_draft_published, (SELECT COUNT(*) FROM relations WHERE status = 'approved') AS relations_approved, (SELECT COUNT(*) FROM relations WHERE status = 'draft') AS relations_draft`),
  ]);

  const byId = new Map();
  const byPub = new Map();
  for (const row of conceptRows) {
    const concept = {
      id: n(row.id), public_id: s(row.public_id), canonical_url: s(row.canonical_url),
      canonical_slug: s(row.canonical_slug), publication_date: sn(row.public_date), version_identifier: sn(row.version_identifier),
      page_title: s(row.page_title), concept_class: sn(row.concept_class), scope: sn(row.scope), updated_at: sn(row.updated_at),
      labels: [], statements: [], relations: [], identifiers: [], evidence: [], tags: [], editorial: null,
    };
    byId.set(concept.id, concept); byPub.set(concept.public_id, concept);
  }
  for (const row of labelRows) {
    const c = byId.get(n(row.concept_id)); if (!c) continue;
    c.labels.push({ lang: s(row.lang), type: s(row.label_type), text: s(row.text), text_normalized: s(row.text_normalized) || normalizeArabic(s(row.text)) });
  }
  const stmtConcept = new Map();
  for (const row of statementRows) {
    const c = byId.get(n(row.concept_id)); if (!c) continue;
    const id = n(row.id);
    c.statements.push({ id, lang: s(row.lang), type: s(row.statement_type), authorship: s(row.authorship_type), text: s(row.text), text_normalized: normalizeArabic(s(row.text)), reviewed_at: sn(row.reviewed_at), responsible_agent: sn(row.responsible_agent), reviewer_agent_type: sn(row.reviewer_agent_type) });
    stmtConcept.set(id, c);
  }
  for (const row of editorialRows) {
    const c = byId.get(n(row.concept_id)); if (!c) continue;
    c.editorial = { terminological_status: sn(row.terminological_status), translation_review_status: sn(row.translation_review_status), classification_review_status: sn(row.classification_review_status), source_release: sn(row.source_release) };
  }
  for (const row of identifierRows) {
    const c = byId.get(n(row.concept_id)); if (!c) continue;
    c.identifiers.push({ scheme: s(row.scheme), identifier: s(row.identifier), external_key: sn(row.external_key) });
  }
  const tagAgg = new Map();
  const derivedScopeLabels = {
    "ai-systems": "AI systems", "computer-vision": "Computer vision", digital: "Digital",
    "critical-lis": "Critical LIS", "ai-governance": "AI governance", "research-data": "Research data",
    "reference-research": "Reference research", organization: "Organization", cataloguing: "Cataloguing",
    "smart-immersive": "Smart & immersive", "scholarly-futures": "Scholarly futures", discovery: "Discovery",
    "digital-preservation": "Digital preservation", publishing: "Publishing", collections: "Collections",
    libraries: "Libraries", management: "Management", archives: "Archives", foundations: "Foundations",
    emerging: "Emerging", general: "General",
  };
  const tagConceptOut = [];
  for (const row of tagRows) {
    const c = byId.get(n(row.concept_id)); if (!c) continue;
    const tg = { id: String(n(row.tag_id)), label: s(row.text), lang: s(row.lang), text: s(row.text), text_normalized: s(row.text_normalized), reuse_count: n(row.reuse_count), kind: s(row.kind) || "free" };
    c.tags.push(tg);
    const e = tagAgg.get(tg.id) ?? { ...tg, concept_count: 0 };
    e.concept_count += 1; tagAgg.set(tg.id, e);
    tagConceptOut.push({ tag_id: tg.id, public_id: c.public_id, canonical_url: c.canonical_url });
  }
  // Derived tags mirror snapshot-build.ts: scope + class, deduped by normalized text.
  {
    const existingNorm = new Set([...tagAgg.values()].map((e) => e.text_normalized));
    const addDerived = (concept, text, kind) => {
      if (!text) return;
      const normalized = text.toLowerCase();
      if ((concept.tags ?? []).some((tg) => String(tg.text_normalized ?? "") === normalized)) return;
      const id = `derived:${kind}:${normalized}`;
      concept.tags.push({ id, label: text, lang: "en", text, text_normalized: normalized, reuse_count: 0, kind });
      if (!existingNorm.has(normalized)) {
        existingNorm.add(normalized);
        tagAgg.set(id, { id, label: text, lang: "en", text, text_normalized: normalized, concept_count: 0, kind });
      }
      const entry = tagAgg.get(id);
      if (entry) entry.concept_count += 1;
      tagConceptOut.push({ tag_id: id, public_id: concept.public_id, canonical_url: concept.canonical_url });
    };
    for (const concept of byId.values()) {
      const scopeKey = String(concept.scope ?? "").trim();
      if (scopeKey) addDerived(concept, derivedScopeLabels[scopeKey] ?? scopeKey.replace(/-/g, " "), "scope");
      const cls = String(concept.concept_class ?? "").trim();
      if (cls) addDerived(concept, cls, "class");
    }
  }
  const relationsOut = [];
  for (const row of relationRows) {
    const from = byPub.get(s(row.from_id)); const to = byPub.get(s(row.to_id));
    if (!from || !to) continue;
    relationsOut.push({ from_id: s(row.from_id), to_id: s(row.to_id), type: s(row.type) });
    from.relations.push({ type: s(row.type), direction: "outgoing", other_id: to.public_id, other_url: to.canonical_url });
    to.relations.push({ type: s(row.type), direction: "incoming", other_id: from.public_id, other_url: from.canonical_url });
  }
  // evidence grouped by statement
  const evByStmt = new Map();
  for (const row of evidenceRows) {
    const sid = n(row.statement_id);
    const c = stmtConcept.get(sid); if (!c) continue;
    const list = evByStmt.get(sid) ?? [];
    list.push({
      source_id: s(row.source_id), title: s(row.title), year: nOrNull(row.year), source_type: s(row.source_type),
      locator: sn(row.locator), author: sn(row.author), publisher: sn(row.publisher), license: sn(row.license),
      access_note: sn(row.access_note), identifier: sn(row.identifier), url: sn(row.url),
    });
    evByStmt.set(sid, list);
    void c;
  }
  // attach evidence rows with their own metadata (evidence_type/role per row)
  const evMeta = new Map();
  for (const row of evidenceRows) evMeta.set(`${n(row.statement_id)}:${s(row.source_id)}`, { evidence_type: s(row.evidence_type), evidence_role: s(row.evidence_role), locator: sn(row.locator) });
  for (const c of byId.values()) {
    const grouped = new Map();
    for (const ev of c.evidence) void ev;
    for (const stmt of c.statements) {
      const refs = evByStmt.get(stmt.id) ?? [];
      if (!refs.length) continue;
      const byKey = new Map();
      for (const ref of refs) {
        const meta = evMeta.get(`${stmt.id}:${ref.source_id}`) ?? { evidence_type: "", evidence_role: "", locator: ref.locator };
        const key = `${meta.evidence_type}|${meta.evidence_role}|${meta.locator ?? ""}`;
        const g = byKey.get(key) ?? { statement_id: stmt.id, locator: meta.locator, evidence_type: meta.evidence_type, evidence_role: meta.evidence_role, sources: [] };
        g.sources.push(ref); byKey.set(key, g);
      }
      for (const g of byKey.values()) c.evidence.push(g);
    }
  }

  const sources = sourceRows.map((r) => ({ public_id: s(r.public_id), title: s(r.title), author: sn(r.author), publisher: sn(r.publisher), year: nOrNull(r.year), source_type: s(r.source_type), identifier: sn(r.identifier), url: sn(r.url), access_note: sn(r.access_note), license: sn(r.license) }));
  const usedBy = {};
  for (const c of byId.values()) {
    const seen = new Set();
    for (const ev of c.evidence) for (const src of ev.sources) if (!seen.has(src.source_id)) { seen.add(src.source_id); usedBy[src.source_id] = (usedBy[src.source_id] ?? 0) + 1; }
  }
  const relCount = (pub) => byPub.get(pub)?.relations.length ?? 0;
  const gates = [];
  // GATE_DEFS mirror: read from preview labels at build time in Worker; here resolved by identifier external_key.
  const GATE_DEFS = [
    { ext: "lis:cataloguing" },
    { ext: "lis:marc21" },
    { ext: "lis:information-retrieval" },
    { ext: "lis:library-information-science" },
  ];
  const extRows = await rowsOrEmpty("gates", `SELECT c.public_id, i.external_key, i.identifier FROM concepts c JOIN concept_identifiers i ON i.concept_id = c.id WHERE c.lifecycle_state = 'published'`);
  const gateByExt = new Map();
  for (const r of extRows) {
    const c = byPub.get(s(r.public_id)); if (!c) continue;
    const ar = c.labels.find((l) => l.lang === "ar" && l.type === "preferred")?.text ?? c.page_title;
    if (s(r.external_key)) gateByExt.set(s(r.external_key), { ext: s(r.external_key), public_id: c.public_id, rel_count: relCount(c.public_id), ar });
    if (s(r.identifier)) gateByExt.set(s(r.identifier), { ext: s(r.identifier), public_id: c.public_id, rel_count: relCount(c.public_id), ar });
  }
  for (const def of GATE_DEFS) {
    gates.push(gateByExt.get(def.ext) ?? { ext: def.ext, public_id: "", rel_count: 0, ar: "" });
  }

  const statsRow = statsRows[0] ?? {};
  const stats = {
    concepts_published: n(statsRow.concepts_published), concepts_draft: n(statsRow.concepts_draft),
    labels_published: n(statsRow.labels_published), statements_published: n(statsRow.statements_published),
    statements_ai_draft_published: n(statsRow.statements_ai_draft_published),
    relations_approved: n(statsRow.relations_approved), relations_draft: n(statsRow.relations_draft),
    sources: sources.length,
  };
  const concepts = [...byId.values()];
  const featured = concepts[0] ?? null;
  const latestIds = concepts.slice(0, 6).map((c) => c.public_id);
  const homeSourcesRows = await rowsOrEmpty("home_sources", `SELECT DISTINCT s.title, s.year, s.source_type, s.url FROM statement_evidence se JOIN statements st ON st.id = se.statement_id JOIN concepts c ON c.id = st.concept_id AND c.lifecycle_state = 'published' JOIN sources s ON s.id = se.source_id WHERE st.status = 'approved' AND st.published_at IS NOT NULL ORDER BY s.title LIMIT 6`);
  const home_sources = homeSourcesRows.map((r) => ({ title: s(r.title), year: nOrNull(r.year), source_type: s(r.source_type), url: sn(r.url) }));

  return {
    format: "sal-catalogue-snapshot", version: 1, built_at: new Date().toISOString(), stats,
    featured_id: featured ? featured.public_id : "", latest_ids: latestIds, home_sources, gates,
    concepts, relations: relationsOut, sources, used_by: usedBy,
    relation_types: typeRows.map((r) => ({ code: s(r.code), label: s(r.label), vocabulary: s(r.vocabulary), color: sn(r.color) })),
    schemes: schemeRows.map((r) => ({ code: s(r.code), title: s(r.title) })),
    tags: [...tagAgg.values()].sort((a, b) => b.concept_count - a.concept_count || String(a.text_normalized).localeCompare(String(b.text_normalized))),
    tag_concepts: tagConceptOut,
    placements: placementRows.map((r) => { const c = byId.get(n(r.concept_id)); return c ? { concept_id: c.id, scheme_id: n(r.scheme_id), public_id: c.public_id, node_id: n(r.node_id), is_primary: Boolean(n(r.is_primary)), sort_order: n(r.sort_order) } : null; }).filter(Boolean),
    scheme_nodes: nodeRows.map((r) => ({ id: n(r.id), scheme_id: n(r.scheme_id), code: null, title: sn(r.node_label), parent_id: r.parent_node_id == null ? null : n(r.parent_node_id), slug: sn(r.slug), notation: sn(r.notation), sort_order: n(r.sort_order) })),
    schemes_full: schemeRows.map((r) => ({ id: n(r.id), code: s(r.code), title: s(r.title), language: sn(r.language), scope: s(r.scope), scheme_type: s(r.scheme_type), description: sn(r.description) })),
  };
}

const SNAPSHOT_PART_BYTES = 8 * 1024 * 1024;
const KV_ID = "a3fb379dc6ba46c686466f8bcdc81ca8";

function splitBody(body) {
  const bytes = Buffer.from(body, "utf8");
  if (bytes.byteLength <= SNAPSHOT_PART_BYTES) return { index: body, parts: [body] };
  const parts = [];
  let start = 0;
  while (start < bytes.byteLength) {
    let end = Math.min(start + SNAPSHOT_PART_BYTES, bytes.byteLength);
    while (end > start && end < bytes.byteLength && (bytes[end] & 0xc0) === 0x80) end -= 1;
    parts.push(bytes.subarray(start, end).toString("utf8"));
    start = end;
  }
  return { index: JSON.stringify({ parts: parts.length }), parts };
}

function kvPut(key, value) {
  const tmp = join(HERE, ".kv-put.json");
  writeFileSync(tmp, value, "utf8");
  try {
    runWrangler(["kv", "key", "put", "--binding", "SAL_SNAPSHOT", "--remote", key, "--path", tmp]);
  } catch (e) {
    if (isLimitError(e.message)) logLimit("kv_put_limit", e.message);
    throw e;
  }
}

function kvGetJoined(prefix) {
  let indexText;
  try {
    indexText = runWrangler(["kv", "key", "get", "--binding", "SAL_SNAPSHOT", "--remote", prefix]);
  } catch {
    return null;
  }
  indexText = indexText.replace(/\n$/, "");
  if (!indexText) return null;
  try {
    const parsed = JSON.parse(indexText);
    if (parsed && typeof parsed.parts === "number" && parsed.parts > 0) {
      const chunks = [];
      for (let i = 0; i < parsed.parts; i++) {
        const part = runWrangler(["kv", "key", "get", "--binding", "SAL_SNAPSHOT", "--remote", `${prefix}:${i}`]).replace(/\n$/, "");
        chunks.push(part);
      }
      return chunks.join("");
    }
  } catch { /* single-part layout */ }
  return indexText;
}

function storeToKv(prefix, body) {
  const { index, parts } = splitBody(body);
  for (let i = 0; i < parts.length; i++) kvPut(`${prefix}:${i}`, parts[i]);
  kvPut(prefix, index);
}

async function uploadToKv(snapshot) {
  const body = JSON.stringify(snapshot);
  const previous = kvGetJoined("catalogue");
  if (previous) {
    storeToKv("catalogue_prev", previous);
    console.log("preserved previous snapshot under catalogue_prev");
  } else {
    console.warn("[export] no previous snapshot to preserve");
  }
  storeToKv("catalogue", body);
  console.log(`uploaded catalogue (${body.length} bytes) to KV namespace ${KV_ID}`);
}


const snapshot = await build().catch((e) => {
  if (isLimitError(e.message)) logLimit("build_failed_limit", e.message);
  console.error(e.message);
  process.exit(1);
});
console.log(`built snapshot: ${snapshot.concepts.length} concepts, ${snapshot.relations.length} relations, ${snapshot.sources.length} sources`);
if (DRY) {
  console.log("dry-run: not uploading");
} else {
  await uploadToKv(snapshot).catch((e) => { console.error(e.message); process.exit(1); });
}
console.log("done");
