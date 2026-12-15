// Builds the read snapshot from D1 (write-side only) and stores it in KV. // The public pages, search and the assistant read ONLY this snapshot, so
// normal visitor traffic never touches the D1 daily read quota.
//
// The export script (scripts/export-snapshot.mjs) mirrors these queries
// against the remote D1 and uploads the same shape; both must stay in sync
// with lib/snapshot.ts (version 1). Keep that version in step.

import { normalizeArabic } from "./arabic";
import type { Env } from "../types";
import {
  SNAPSHOT_FALLBACK_KEY,
  SNAPSHOT_KEY,
  readRawPrefixed,
  resetSnapshotCache,
  storePrefixed,
  type Snapshot,
  type SnapshotConcept,
  type SnapshotSource,
} from "./snapshot";
import { bumpPublicCacheEpoch } from "./public-cache";
import { GATE_DEFS } from "../routes/preview";

interface Row {
  [key: string]: unknown;
}

function s(value: unknown): string {
  return value == null ? "" : String(value);
}
function sn(value: unknown): string | null {
  return value == null || value === "" ? null : String(value);
}
function n(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}
function nOrNull(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Local limit log: one line to the console (Wrangler logs) whenever a
 *  quota / limit error is seen, so an operator notices before visitors
 *  do. The export script appends to scripts/limit-log.txt locally. */
export function logLimitEvent(kind: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.warn(`[limit-log] ${new Date().toISOString()} kind=${kind} ${message}`);
}

function isLimitError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /exceeded|limit|quota|7500/i.test(message);
}

export async function buildSnapshot(env: Env): Promise<Snapshot> {
  const DB = env.DB;

  const conceptRows = (
    await DB.prepare(
      `SELECT id, public_id, canonical_slug, canonical_url, page_title, scope,
              concept_class, lifecycle_state, publication_date, version_identifier, updated_at
       FROM concepts WHERE lifecycle_state = 'published' ORDER BY updated_at DESC, public_id DESC`
    ).all<Row>()
  ).results;

  const byId = new Map<number, SnapshotConcept>();
  const byPublicId = new Map<string, SnapshotConcept>();
  for (const row of conceptRows) {
    const concept: SnapshotConcept = {
      id: n(row.id),
      public_id: s(row.public_id),
      canonical_url: s(row.canonical_url),
      canonical_slug: s(row.canonical_slug),
      publication_date: sn(row.publication_date),
      version_identifier: sn(row.version_identifier),
      page_title: s(row.page_title),
      concept_class: sn(row.concept_class),
      scope: sn(row.scope),
      updated_at: sn(row.updated_at),
      labels: [],
      statements: [],
      relations: [],
      identifiers: [],
      evidence: [],
      // Extensions (snapshot.ts optional fields, used by the page layer):
      tags: [],
      editorial: null,
    } as SnapshotConcept;
    byId.set(concept.id, concept);
    byPublicId.set(concept.public_id, concept);
  }

  const labelRows = (
    await DB.prepare(
      `SELECT l.concept_id, l.lang, l.label_type, l.text, l.text_normalized
       FROM labels l JOIN concepts c ON c.id = l.concept_id
       WHERE c.lifecycle_state = 'published' AND l.status = 'approved' AND l.published_at IS NOT NULL
       ORDER BY l.lang, l.label_type, l.id`
    ).all<Row>()
  ).results;
  for (const row of labelRows) {
    const concept = byId.get(n(row.concept_id));
    if (!concept) continue;
    concept.labels.push({
      lang: s(row.lang),
      type: s(row.label_type),
      text: s(row.text),
      text_normalized: s(row.text_normalized) || normalizeArabic(s(row.text)),
    });
  }

  const statementRows = (
    await DB.prepare(
      `SELECT st.id, st.concept_id, st.lang, st.statement_type, st.authorship_type, st.text,
              st.reviewed_at, a.display_name AS responsible_agent, ra.agent_type AS reviewer_agent_type
       FROM statements st JOIN concepts c ON c.id = st.concept_id
       LEFT JOIN agents a ON a.id = st.responsible_agent_id
       LEFT JOIN agents ra ON ra.id = st.reviewed_by_agent_id
       WHERE c.lifecycle_state = 'published' AND st.status = 'approved' AND st.published_at IS NOT NULL
       ORDER BY st.id`
    ).all<Row>()
  ).results;
  const statementConcept = new Map<number, SnapshotConcept>();
  for (const row of statementRows) {
    const concept = byId.get(n(row.concept_id));
    if (!concept) continue;
    const statementId = n(row.id);
    concept.statements.push({
      id: statementId,
      lang: s(row.lang),
      type: s(row.statement_type),
      authorship: s(row.authorship_type),
      text: s(row.text),
      text_normalized: normalizeArabic(s(row.text)),
      reviewed_at: sn(row.reviewed_at),
      responsible_agent: sn(row.responsible_agent),
      reviewer_agent_type: sn(row.reviewer_agent_type),
    } as SnapshotConcept["statements"][number]);
    statementConcept.set(statementId, concept);
  }

  const editorialRows = (
    await DB.prepare(
      `SELECT concept_id, terminological_status, translation_review_status,
              classification_review_status, source_release
       FROM concept_editorial_metadata`
    ).all<Row>()
  ).results;
  for (const row of editorialRows) {
    const concept = byId.get(n(row.concept_id));
    if (!concept) continue;
    (concept as SnapshotConcept & { editorial?: unknown }).editorial = {
      terminological_status: sn(row.terminological_status),
      translation_review_status: sn(row.translation_review_status),
      classification_review_status: sn(row.classification_review_status),
      source_release: sn(row.source_release),
    };
  }

  const identifierRows = (
    await DB.prepare(
      `SELECT concept_id, scheme, identifier, external_key
       FROM concept_identifiers ORDER BY concept_id, scheme`
    ).all<Row>()
  ).results;
  for (const row of identifierRows) {
    const concept = byId.get(n(row.concept_id));
    if (!concept) continue;
    concept.identifiers.push({
      scheme: s(row.scheme),
      identifier: s(row.identifier),
      external_key: sn(row.external_key),
    });
  }

  const tagRows = (
    await DB.prepare(
      `SELECT ct.concept_id, t.id AS tag_id, t.lang, t.text, t.text_normalized, t.reuse_count
       FROM concept_tags ct
       JOIN tags t ON t.id = ct.tag_id AND t.status = 'approved'
       JOIN concepts c ON c.id = ct.concept_id AND c.lifecycle_state = 'published'
       ORDER BY t.text_normalized, ct.concept_id`
    ).all<Row>()
  ).results;
  const tagAgg = new Map<string, { id: string; label: string; lang: string; text: string; text_normalized: string; concept_count: number }>();
  for (const row of tagRows) {
    const concept = byId.get(n(row.concept_id)) as (SnapshotConcept & { tags?: Array<Record<string, unknown>> }) | undefined;
    if (!concept) continue;
    const tagId = String(n(row.tag_id));
    (concept.tags ??= []).push({
      id: tagId,
      label: s(row.text),
      lang: s(row.lang),
      text: s(row.text),
      text_normalized: s(row.text_normalized),
      reuse_count: n(row.reuse_count),
    });
    const entry = tagAgg.get(tagId) ?? {
      id: tagId,
      label: s(row.text),
      lang: s(row.lang),
      text: s(row.text),
      text_normalized: s(row.text_normalized),
      concept_count: 0,
    };
    entry.concept_count += 1;
    tagAgg.set(tagId, entry);
  }

  const relationRows = (
    await DB.prepare(
      `SELECT r.from_concept_id, r.to_concept_id, r.relation_type
       FROM relations r
       JOIN concepts a ON a.id = r.from_concept_id AND a.lifecycle_state = 'published'
       JOIN concepts b ON b.id = r.to_concept_id AND b.lifecycle_state = 'published'
       WHERE r.status = 'approved'
       ORDER BY r.from_concept_id, r.to_concept_id, r.relation_type`
    ).all<Row>()
  ).results;
  const relations: Snapshot["relations"] = [];
  for (const row of relationRows) {
    const from = byId.get(n(row.from_concept_id));
    const to = byId.get(n(row.to_concept_id));
    if (!from || !to) continue;
    const type = s(row.relation_type);
    relations.push({ from_id: from.public_id, to_id: to.public_id, type });
    from.relations.push({ type, direction: "outgoing", other_id: to.public_id, other_url: to.canonical_url });
    to.relations.push({ type, direction: "incoming", other_id: from.public_id, other_url: from.canonical_url });
  }

  const sourceRows = (
    await DB.prepare(
      `SELECT so.id, so.public_id, so.title, so.year, so.source_type, so.identifier, so.url,
              so.access_note, lic.name AS license_name,
              au.display_name AS author_name, pu.display_name AS publisher_name
       FROM sources so
       LEFT JOIN licenses lic ON lic.id = so.license_id
       LEFT JOIN agents au ON au.id = so.author_agent_id
       LEFT JOIN agents pu ON pu.id = so.publisher_agent_id
       ORDER BY so.public_id`
    ).all<Row>()
  ).results;
  const sources: SnapshotSource[] = sourceRows.map((row) => ({
    public_id: s(row.public_id),
    title: s(row.title),
    author: sn(row.author_name),
    publisher: sn(row.publisher_name),
    year: nOrNull(row.year),
    source_type: s(row.source_type),
    identifier: sn(row.identifier),
    url: sn(row.url),
    access_note: sn(row.access_note),
    license: sn(row.license_name),
  }));
  const sourceByPublicId = new Map(sources.map((source) => [source.public_id, source]));
  const sourcePkByPublicId = new Map(sourceRows.map((row) => [s(row.public_id), n(row.id)]));
  const usedBy: Record<string, number> = {};
  for (const source of sources) usedBy[source.public_id] = 0;

  const evidenceRows = (
    await DB.prepare(
      `SELECT ev.statement_id, ev.locator, ev.evidence_type, ev.evidence_role, ev.source_id
       FROM statement_evidence ev
       JOIN statements st ON st.id = ev.statement_id
       JOIN concepts c ON c.id = st.concept_id AND c.lifecycle_state = 'published'
       WHERE st.status = 'approved' AND st.published_at IS NOT NULL
       ORDER BY ev.statement_id, ev.id`
    ).all<Row>()
  ).results;
  const evidenceByStatement = new Map<number, SnapshotConcept["evidence"][number]>();
  for (const row of evidenceRows) {
    const concept = statementConcept.get(n(row.statement_id));
    if (!concept) continue;
    const publicIdByPk = [...sourcePkByPublicId.entries()].find(([, pk]) => pk === n(row.source_id))?.[0];
    const source = publicIdByPk ? sourceByPublicId.get(publicIdByPk) : undefined;
    if (!source) continue;
    let entry = evidenceByStatement.get(n(row.statement_id));
    if (!entry) {
      entry = {
        statement_id: n(row.statement_id),
        locator: sn(row.locator),
        evidence_type: s(row.evidence_type),
        evidence_role: s(row.evidence_role),
        sources: [],
      };
      evidenceByStatement.set(entry.statement_id, entry);
      concept.evidence.push(entry);
    }
    entry.sources.push({
      source_id: source.public_id,
      title: source.title,
      year: source.year,
      source_type: source.source_type,
      locator: sn(row.locator),
      author: source.author,
      publisher: source.publisher,
      license: source.license,
      access_note: source.access_note,
      identifier: source.identifier,
      url: source.url,
    });
  }
  for (const concept of byId.values()) {
    const seen = new Set<string>();
    for (const ev of concept.evidence) {
      for (const ref of ev.sources) {
        if (seen.has(ref.source_id)) continue;
        seen.add(ref.source_id);
        usedBy[ref.source_id] = (usedBy[ref.source_id] ?? 0) + 1;
      }
    }
  }

  const typeRows = (
    await DB.prepare(
      `SELECT code, label, vocabulary, color FROM relation_types WHERE is_active = 1 ORDER BY code`
    ).all<Row>()
  ).results;
  const relation_types: Snapshot["relation_types"] = typeRows.map((row) => ({
    code: s(row.code),
    label: s(row.label),
    vocabulary: s(row.vocabulary),
    color: sn(row.color),
  }));

  const schemeRows = (
    await DB.prepare(
      `SELECT id, code, title, language, scope, scheme_type, description
       FROM knowledge_schemes WHERE deleted_at IS NULL ORDER BY title`
    ).all<Row>()
  ).results;
  const schemesFull = schemeRows.map((row) => ({
    id: n(row.id),
    code: s(row.code),
    title: s(row.title),
    language: sn(row.language),
    scope: s(row.scope),
    scheme_type: s(row.scheme_type),
    description: sn(row.description),
  }));
  const schemeById = new Map(schemesFull.map((scheme) => [scheme.id, scheme]));

  const nodeRows = (
    await DB.prepare(
      `SELECT id, scheme_id, parent_node_id, slug, node_label, notation, sort_order
       FROM knowledge_nodes WHERE deleted_at IS NULL ORDER BY scheme_id, sort_order, id`
    ).all<Row>()
  ).results;
  const scheme_nodes: Snapshot["scheme_nodes"] = nodeRows.map((row) => ({
    id: n(row.id),
    scheme_id: n(row.scheme_id),
    code: schemeById.get(n(row.scheme_id))?.code ?? null,
    title: schemeById.get(n(row.scheme_id))?.title ?? null,
    parent_id: row.parent_node_id == null ? null : n(row.parent_node_id),
    slug: s(row.slug),
    node_label: s(row.node_label),
    notation: sn(row.notation),
    sort_order: n(row.sort_order),
  }));

  const placementRows = (
    await DB.prepare(
      `SELECT p.concept_id, p.node_id, p.is_primary, p.sort_order, n.scheme_id
       FROM concept_placements p
       JOIN concepts c ON c.id = p.concept_id AND c.lifecycle_state = 'published'
       JOIN knowledge_nodes n ON n.id = p.node_id AND n.deleted_at IS NULL
       ORDER BY p.concept_id, p.sort_order`
    ).all<Row>()
  ).results;
  const placements: Snapshot["placements"] = placementRows
    .filter((row) => byId.has(n(row.concept_id)))
    .map((row) => ({
      concept_id: n(row.concept_id),
      scheme_id: n(row.scheme_id),
      public_id: byId.get(n(row.concept_id))!.public_id,
      node_id: n(row.node_id),
      is_primary: n(row.is_primary) === 1,
      sort_order: n(row.sort_order),
    }));

  // Precomputed stats (no COUNT(*) at request time) ----------
  const countRow = (
    await DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS concepts_published,
         (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'draft') AS concepts_draft,
         (SELECT COUNT(*) FROM labels WHERE status = 'approved' AND published_at IS NOT NULL) AS labels_published,
         (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL) AS statements_published,
         (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL AND authorship_type = 'ai_draft') AS statements_ai_draft_published,
         (SELECT COUNT(*) FROM relations WHERE status = 'approved') AS relations_approved,
         (SELECT COUNT(*) FROM relations WHERE status = 'draft') AS relations_draft`
    ).all<Row>()
  ).results[0] ?? {};
  const stats: Snapshot["stats"] = {
    concepts_published: n(countRow.concepts_published),
    concepts_draft: n(countRow.concepts_draft),
    labels_published: n(countRow.labels_published),
    statements_published: n(countRow.statements_published),
    statements_ai_draft_published: n(countRow.statements_ai_draft_published),
    relations_approved: n(countRow.relations_approved),
    relations_draft: n(countRow.relations_draft),
    sources: sources.length,
  };

  const ordered = [...byId.values()]; // updated_at DESC already
  const featured_id = ordered[0]?.public_id ?? "";
  const latest_ids = ordered.slice(0, 6).map((c) => c.public_id);

  const homeSources = sources
    .filter((source) => (usedBy[source.public_id] ?? 0) > 0)
    .sort((a, b) => (usedBy[b.public_id] ?? 0) - (usedBy[a.public_id] ?? 0) || a.title.localeCompare(b.title))
    .slice(0, 6)
    .map((source) => ({ title: source.title, year: source.year, source_type: source.source_type, url: source.url }));

  const gates = GATE_DEFS.map((def) => {
    const concept = [...byPublicId.values()].find((c) =>
      c.identifiers.some((id) => id.external_key === def.ext || id.identifier === def.ext)
    );
    const ar = concept?.labels.find((l) => l.type === "preferred" && l.lang === "ar")?.text ?? "";
    return {
      ext: def.ext,
      public_id: concept?.public_id ?? "",
      rel_count: concept?.relations.length ?? 0,
      ar,
    };
  });

  return {
    format: "sal-catalogue-snapshot",
    version: 1,
    built_at: new Date().toISOString(),
    stats,
    featured_id,
    latest_ids,
    home_sources: homeSources,
    gates,
    concepts: ordered,
    relations,
    sources,
    used_by: usedBy,
    relation_types,
    schemes: schemesFull.map((scheme) => ({ code: scheme.code, title: scheme.title })),
    tags: [...tagAgg.values()].map((entry) => ({
      id: entry.id,
      label: entry.label,
      concept_count: entry.concept_count,
      lang: entry.lang,
      text: entry.text,
      text_normalized: entry.text_normalized,
    })),
    tag_concepts: [...byId.values()].flatMap((concept) =>
      ((concept as SnapshotConcept & { tags?: Array<{ id: string }> }).tags ?? []).map((tag) => ({
        tag_id: tag.id,
        public_id: concept.public_id,
        canonical_url: concept.canonical_url,
      }))
    ),
    placements,
    scheme_nodes,
    schemes_full: schemesFull,
  } satisfies Snapshot;
}

// Serialise rebuilds within this isolate: concurrent admin writes must
// not interleave KV part writes, which would corrupt the snapshot that
// readers then load (missing concepts/tags after a mid-write read).
let rebuildChain: Promise<unknown> = Promise.resolve();

export async function rebuildAndStoreSnapshot(env: Env): Promise<boolean> {
  if (!env.SAL_SNAPSHOT) return false;
  const run = async (): Promise<boolean> => {
    try {
      const snapshot = await buildSnapshot(env);
      const body = JSON.stringify(snapshot);
      const previous = await readRawPrefixed(env.SAL_SNAPSHOT!, SNAPSHOT_KEY);
      if (previous) {
        await storePrefixed(env.SAL_SNAPSHOT!, SNAPSHOT_FALLBACK_KEY, previous);
      }
      await storePrefixed(env.SAL_SNAPSHOT!, SNAPSHOT_KEY, body);
      resetSnapshotCache(); // this isolate must not keep serving the old (or empty) copy
      bumpPublicCacheEpoch(); // and drop public HTML/JSON keyed to the previous snapshot
      return true;
    } catch (error) {
      if (isLimitError(error)) logLimitEvent("snapshot_rebuild_limit", error);
      else logLimitEvent("snapshot_rebuild_failed", error);
      return false;
    }
  };
  const result = rebuildChain.then(run, run);
  rebuildChain = result.catch(() => undefined);
  return result;
}
