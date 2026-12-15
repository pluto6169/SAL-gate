// Owner review panel API (web/admin). Everything here hangs off
// /api/admin/review/* and is reached only after requireOwner in index.ts.
//
// Design constraints:
//   * Additive only. Importer v1/v2, schema 0001-0008 and the existing
//     admin routes are untouched.
//   * Nothing published is deleted or silently rewritten: PATCH edits
//     published text in place (status/published_at/lifecycle untouched)
//     and writes editorial_audit; return-for-edits refuses once anything
//     is published; evidence removal refuses approved rows.
//   * Approve is not publish. Publishing needs an explicit confirm echo
//     and the same gates as the existing workflow (approved rows only,
//     ai_draft statements never publish, one published label minimum).
//   * Accepted relation suggestions are created as `draft` only.

import { recordRevision, recordReviewEvent } from "../lib/audit";
import { rebuildAndStoreSnapshot, runUnifiedPipeline, readBuildStatus } from "../lib/snapshot-build";
import { normalizeArabic } from "../lib/arabic";
import { apiError, json, readJson } from "../lib/responses";
import type { Env } from "../types";

const LANGS = new Set(["ar", "en", "fr"]);
const LABEL_TYPES = new Set([
  "preferred",
  "alternative",
  "abbreviation",
  "variant",
  "deprecated",
  "hidden"
]);
const STATEMENT_TYPES = new Set([
  "definition",
  "scope_note",
  "usage_note",
  "editorial_note",
  "example"
]);
const EVIDENCE_TYPES = new Set(["direct_quote", "paraphrase", "data", "figure"]);
const EVIDENCE_ROLES = new Set(["wording_source", "supporting_evidence", "context"]);
const QUEUE_FILTERS = new Set([
  "all",
  "unreviewed",
  "collision",
  "missing_relations",
  "no_source",
  "published"
]);

const MAX_TEXT = 5000;
const MAX_TAG = 80;
const MAX_REASON = 500;
const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;
const MAX_SOURCES = 200;
const MAX_SUGGESTIONS = 12;

function textField(body: Record<string, unknown>, key: string): string | null {
  const value = body[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function positiveInt(body: Record<string, unknown>, key: string): number | null {
  const value = body[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) return null;
  return value;
}

function invalid(field: string, message: string): Response {
  return apiError(400, "invalid_field", message, { field });
}

function conflict(code: string, message: string, details?: unknown): Response {
  return apiError(409, code, message, details);
}

async function conceptByPublicId(env: Env, publicId: string) {
  return env.DB.prepare(
    `SELECT id, public_id, canonical_slug, page_title, scope, concept_class,
            lifecycle_state, publication_date, version_identifier, created_at, updated_at
     FROM concepts WHERE public_id = ?`
  )
    .bind(publicId)
    .first<Record<string, unknown>>();
}

// The reviewer/editor agent the owner acts as. Reuses the importer v2
// agent when present (its statements are already attributed to it),
// otherwise the earliest agent. Returns null when there are no agents;
// the UI then creates one through the existing agent form flow first.
async function resolveOwnerAgent(env: Env): Promise<number | null> {
  const importer = await env.DB.prepare(
    "SELECT id FROM agents WHERE display_name = ? ORDER BY id LIMIT 1"
  )
    .bind("مستورد القاموس v2")
    .first<{ id: number }>();
  if (importer) return Number(importer.id);
  const first = await env.DB.prepare("SELECT id FROM agents ORDER BY id LIMIT 1").first<{
    id: number;
  }>();
  return first ? Number(first.id) : null;
}

async function recordEditorialAudit(
  env: Env,
  input: {
    entityType: "concept" | "label" | "statement";
    entityId: number;
    conceptId: number;
    field: string;
    oldValue: string | null;
    newValue: string | null;
  }
) {
  const actorAgentId = await resolveOwnerAgent(env);
  await env.DB.prepare(
    `INSERT INTO editorial_audit (entity_type, entity_id, concept_id, actor_agent_id, actor, field, old_value, new_value)
     VALUES (?, ?, ?, ?, 'owner', ?, ?, ?)`
  )
    .bind(input.entityType, input.entityId, input.conceptId, actorAgentId, input.field, input.oldValue, input.newValue)
    .run();
}

async function publishState(env: Env, conceptId: number) {
  const labels = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM labels WHERE concept_id = ? AND published_at IS NOT NULL"
  )
    .bind(conceptId)
    .first<{ n: number }>();
  const statements = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM statements WHERE concept_id = ? AND published_at IS NOT NULL"
  )
    .bind(conceptId)
    .first<{ n: number }>();
  return {
    labelsPublished: Number(labels?.n ?? 0),
    statementsPublished: Number(statements?.n ?? 0)
  };
}

// ---------------------------------------------------------------- queue ---

interface QueueRow {
  id: number;
  public_id: string;
  page_title: string;
  lifecycle_state: string;
  terminological_status: string | null;
  translation_review_status: string | null;
  classification_review_status: string | null;
  ar_preferred: string | null;
  en_preferred: string | null;
  fr_preferred: string | null;
  label_count: number;
  statement_count: number;
  relation_count: number;
  source_count: number;
  has_collision: number;
  has_review_event: number;
  unreviewed_labels: number;
  unreviewed_statements: number;
}

// Flags are computed in SQL so counters and pages agree. Priority order:
// collisions first (they block clean publication), then missing sources,
// then missing relations, then oldest drafts first.
async function queueCounters(env: Env) {
  const row = await env.DB.prepare(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN has_collision = 1 THEN 1 ELSE 0 END) AS collisions,
       SUM(CASE WHEN source_count = 0 THEN 1 ELSE 0 END) AS no_source,
       SUM(CASE WHEN relation_count = 0 THEN 1 ELSE 0 END) AS missing_relations,
       SUM(CASE WHEN unreviewed = 1 THEN 1 ELSE 0 END) AS unreviewed,
       (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS published
     FROM (
       SELECT c.id,
         (SELECT COUNT(*) FROM labels l
           WHERE l.concept_id = c.id AND l.label_type = 'preferred'
             AND EXISTS (SELECT 1 FROM labels o
                          WHERE o.text_normalized = l.text_normalized
                            AND o.lang = l.lang
                            AND o.label_type = 'preferred'
                            AND o.concept_id <> c.id)) > 0 AS has_collision,
         (SELECT COUNT(*) FROM statement_evidence ev
           JOIN statements s ON s.id = ev.statement_id
           WHERE s.concept_id = c.id) AS source_count,
         (SELECT COUNT(*) FROM relations r
           WHERE r.from_concept_id = c.id OR r.to_concept_id = c.id) AS relation_count,
         (NOT EXISTS (SELECT 1 FROM review_events e
                       WHERE e.entity_type = 'concept' AND e.entity_id = c.id)
          AND NOT EXISTS (SELECT 1 FROM labels l
                           WHERE l.concept_id = c.id AND l.status <> 'pending')
          AND NOT EXISTS (SELECT 1 FROM statements s
                           WHERE s.concept_id = c.id AND s.status <> 'draft')) AS unreviewed
       FROM concepts c
       WHERE c.lifecycle_state = 'draft'
     )`
  ).first<Record<string, unknown>>();
  const num = (key: string) => Number(row?.[key] ?? 0);
  return {
    total: num("total"),
    unreviewed: num("unreviewed"),
    collisions: num("collisions"),
    missing_relations: num("missing_relations"),
    no_source: num("no_source"),
    published: num("published")
  };
}

async function listQueue(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") ?? "all";
  const scope = url.searchParams.get("scope") ?? "drafts";
  if (scope !== "drafts" && scope !== "published") {
    return invalid("scope", "scope must be drafts or published.");
  }
  if (!QUEUE_FILTERS.has(filter)) {
    return invalid("filter", "filter must be all, unreviewed, collision, missing_relations or no_source.");
  }
  const q = normalizeArabic(url.searchParams.get("q") ?? "");
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? "0") || 0);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number(url.searchParams.get("limit") ?? String(DEFAULT_LIMIT)) || DEFAULT_LIMIT)
  );

  const filterClause =
    filter === "collision"
      ? "AND has_collision = 1"
      : filter === "no_source"
        ? "AND source_count = 0"
        : filter === "missing_relations"
          ? "AND relation_count = 0"
          : filter === "unreviewed"
            ? "AND unreviewed = 1"
            : "";

  const rows = await env.DB.prepare(
    `SELECT * FROM (
       SELECT c.id, c.public_id, c.page_title, c.lifecycle_state,
         m.terminological_status, m.translation_review_status,
         m.classification_review_status,
         (SELECT l.text FROM labels l WHERE l.concept_id = c.id AND l.lang = 'ar'
           AND l.label_type = 'preferred' LIMIT 1) AS ar_preferred,
         (SELECT l.text FROM labels l WHERE l.concept_id = c.id AND l.lang = 'en'
           AND l.label_type = 'preferred' LIMIT 1) AS en_preferred,
         (SELECT l.text FROM labels l WHERE l.concept_id = c.id AND l.lang = 'fr'
           AND l.label_type = 'preferred' LIMIT 1) AS fr_preferred,
         (SELECT COUNT(*) FROM labels l WHERE l.concept_id = c.id) AS label_count,
         (SELECT COUNT(*) FROM statements s WHERE s.concept_id = c.id) AS statement_count,
         (SELECT COUNT(*) FROM relations r
           WHERE r.from_concept_id = c.id OR r.to_concept_id = c.id
             AND r.status <> 'archived') AS relation_count,
         (SELECT COUNT(DISTINCT ev.source_id) FROM statement_evidence ev
           JOIN statements s ON s.id = ev.statement_id
           WHERE s.concept_id = c.id) AS source_count,
         (EXISTS (SELECT 1 FROM labels l
                   WHERE l.concept_id = c.id AND l.label_type = 'preferred'
                     AND EXISTS (SELECT 1 FROM labels o
                                  WHERE o.text_normalized = l.text_normalized
                                    AND o.lang = l.lang
                                    AND o.label_type = 'preferred'
                                    AND o.concept_id <> c.id))) AS has_collision,
         (EXISTS (SELECT 1 FROM review_events e
                   WHERE e.entity_type = 'concept' AND e.entity_id = c.id)) AS has_review_event,
         (SELECT COUNT(*) FROM labels l WHERE l.concept_id = c.id AND l.status <> 'pending') AS unreviewed_labels,
         (SELECT COUNT(*) FROM statements s WHERE s.concept_id = c.id AND s.status <> 'draft') AS unreviewed_statements,
         (NOT EXISTS (SELECT 1 FROM review_events e
                       WHERE e.entity_type = 'concept' AND e.entity_id = c.id)
          AND NOT EXISTS (SELECT 1 FROM labels l
                           WHERE l.concept_id = c.id AND l.status <> 'pending')
          AND NOT EXISTS (SELECT 1 FROM statements s
                           WHERE s.concept_id = c.id AND s.status <> 'draft')) AS unreviewed
       FROM concepts c
       LEFT JOIN concept_editorial_metadata m ON m.concept_id = c.id
       WHERE c.lifecycle_state IN (${scope === "published" ? "'published'" : "'draft', 'in_review'"})
         AND (? = '' OR c.public_id LIKE ? OR c.page_title LIKE ?
              OR EXISTS (SELECT 1 FROM labels l
                          WHERE l.concept_id = c.id AND l.text_normalized LIKE ?))
     )
     WHERE 1 = 1 ${filterClause}
     ORDER BY has_collision DESC,
              CASE WHEN source_count = 0 THEN 0 ELSE 1 END,
              CASE WHEN relation_count = 0 THEN 0 ELSE 1 END,
              id ASC
     LIMIT ? OFFSET ?`
  )
    .bind(q, `%${q}%`, `%${q}%`, `%${q}%`, limit, offset)
    .all<QueueRow>();

  const counters = await queueCounters(env);
  const items = rows.results.map((row) => ({
    id: row.id,
    public_id: row.public_id,
    page_title: row.page_title,
    lifecycle_state: row.lifecycle_state,
    maturity: row.terminological_status ?? "unreviewed",
    translation_review_status: row.translation_review_status,
    classification_review_status: row.classification_review_status,
    labels: { ar: row.ar_preferred, en: row.en_preferred, fr: row.fr_preferred },
    counts: {
      labels: row.label_count,
      statements: row.statement_count,
      relations: row.relation_count,
      sources: row.source_count
    },
    flags: {
      collision: Boolean(row.has_collision),
      no_source: row.source_count === 0,
      missing_relations: row.relation_count === 0,
      unreviewed:
        Number(row.unreviewed_labels) === 0 && Number(row.unreviewed_statements) === 0
    }
  }));

  return json({ items, counters, filter, offset, limit });
}

// --------------------------------------------------------------- editor ---

async function getConceptEditor(env: Env, publicId: string): Promise<Response> {
  const concept = await conceptByPublicId(env, publicId);
  if (!concept) return apiError(404, "concept_not_found", "No concept has this public id.");
  const conceptId = Number(concept.id);

  const [editorial, labels, statements, relations, tags, identifiers, sources, types] =
    await Promise.all([
      env.DB.prepare(
        `SELECT terminological_status, translation_review_status,
                classification_review_status, editorial_source_status,
                source_translation_status, concept_class_status, source_release,
                source_dictionary_version, source_review_note
         FROM concept_editorial_metadata WHERE concept_id = ?`
      )
        .bind(conceptId)
        .first<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT id, lang, label_type, text, status, submitted_at, reviewed_at,
                reviewed_by_agent_id, published_at, updated_at
         FROM labels WHERE concept_id = ? ORDER BY lang, label_type, id`
      )
        .bind(conceptId)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT id, lang, source_lang, statement_type, authorship_type, text,
                status, responsible_agent_id, submitted_at, reviewed_at,
                reviewed_by_agent_id, published_at, updated_at
         FROM statements WHERE concept_id = ? ORDER BY lang, statement_type, id`
      )
        .bind(conceptId)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT r.id, r.from_concept_id, r.to_concept_id, r.relation_type, r.status,
                fc.public_id AS from_public_id, fc.page_title AS from_title,
                tc.public_id AS to_public_id, tc.page_title AS to_title
         FROM relations r
         JOIN concepts fc ON fc.id = r.from_concept_id
         JOIN concepts tc ON tc.id = r.to_concept_id
         WHERE (r.from_concept_id = ? OR r.to_concept_id = ?)
           AND r.status <> 'archived'
         ORDER BY r.id`
      )
        .bind(conceptId, conceptId)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT t.id, t.lang, t.text, t.status FROM tags t
         JOIN concept_tags ct ON ct.tag_id = t.id
         WHERE ct.concept_id = ? ORDER BY t.lang, t.text`
      )
        .bind(conceptId)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT scheme, identifier, external_key FROM concept_identifiers
         WHERE concept_id = ? ORDER BY id`
      )
        .bind(conceptId)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT id, public_id, title, year, source_type FROM sources
         ORDER BY title, id LIMIT ?`
      )
        .bind(MAX_SOURCES)
        .all<Record<string, unknown>>(),
      env.DB.prepare(
        "SELECT code, label, vocabulary FROM relation_types WHERE is_active = 1 ORDER BY vocabulary, label"
      ).all<Record<string, unknown>>()
    ]);

  // Evidence grouped per statement, with the source title for the picker UI.
  const statementRows = statements.results;
  let evidenceByStatement = new Map<number, Array<Record<string, unknown>>>();
  if (statementRows.length) {
    const evidence = await env.DB.prepare(
      `SELECT ev.id, ev.statement_id, ev.source_id, ev.evidence_type, ev.evidence_role,
              ev.locator, ev.quoted_text, ev.note,
              s.public_id AS source_public_id, s.title AS source_title
       FROM statement_evidence ev
       JOIN sources s ON s.id = ev.source_id
       WHERE ev.statement_id IN (${statementRows.map(() => "?").join(",")})
       ORDER BY ev.id`
    )
      .bind(...statementRows.map((row) => Number(row.id)))
      .all<Record<string, unknown>>();
    for (const row of evidence.results) {
      const key = Number(row.statement_id);
      const list = evidenceByStatement.get(key) ?? [];
      list.push({ ...row, needs_locator: row.evidence_role === "context" && !row.locator });
      evidenceByStatement.set(key, list);
    }
  }
  const statementsWithEvidence = statementRows.map((row) => ({
    ...row,
    evidence: evidenceByStatement.get(Number(row.id)) ?? []
  }));

  const ownerAgentId = await resolveOwnerAgent(env);
  const published = await publishState(env, conceptId);

  return json({
    concept,
    editorial: editorial ?? null,
    labels: labels.results,
    statements: statementsWithEvidence,
    relations: relations.results,
    tags: tags.results,
    identifiers: identifiers.results,
    sources: sources.results,
    relation_types: types.results,
    owner_agent_id: ownerAgentId,
    published
  });
}

// ------------------------------------------------------------- autosave ---

interface LabelPatch {
  id?: number;
  lang: string;
  label_type: string;
  text: string;
}

interface StatementPatch {
  id?: number;
  lang: string;
  statement_type: string;
  text: string;
}

type PatchParseResult =
  | { error: string }
  | { labels: LabelPatch[]; statements: StatementPatch[]; tags: Array<{ lang: string; text: string }> };

function parsePatches(body: Record<string, unknown>): PatchParseResult {
  const labels: LabelPatch[] = [];
  const rawLabels = body.labels;
  if (rawLabels !== undefined) {
    if (!Array.isArray(rawLabels)) return { error: "labels must be an array." };
    for (const entry of rawLabels) {
      if (entry === null || typeof entry !== "object") return { error: "labels entries must be objects." };
      const item = entry as Record<string, unknown>;
      const lang = textField(item, "lang");
      const labelType = textField(item, "label_type") ?? "alternative";
      const text = textField(item, "text");
      const id = positiveInt(item, "id") ?? undefined;
      if (!lang || !LANGS.has(lang)) return { error: "label lang must be ar, en or fr." };
      if (!LABEL_TYPES.has(labelType)) return { error: "label_type is not a valid label type." };
      if (!text || text.length > MAX_TEXT) return { error: "label text is required and at most 5000 characters." };
      labels.push({ id, lang, label_type: labelType, text });
    }
  }

  const statements: StatementPatch[] = [];
  const rawStatements = body.statements;
  if (rawStatements !== undefined) {
    if (!Array.isArray(rawStatements)) return { error: "statements must be an array." };
    for (const entry of rawStatements) {
      if (entry === null || typeof entry !== "object") return { error: "statements entries must be objects." };
      const item = entry as Record<string, unknown>;
      const lang = textField(item, "lang");
      const statementType = textField(item, "statement_type") ?? "definition";
      const text = textField(item, "text");
      const id = positiveInt(item, "id") ?? undefined;
      if (!lang || !LANGS.has(lang)) return { error: "statement lang must be ar, en or fr." };
      if (!STATEMENT_TYPES.has(statementType)) return { error: "statement_type is not a valid statement type." };
      if (!text || text.length > MAX_TEXT) return { error: "statement text is required and at most 5000 characters." };
      statements.push({ id, lang, statement_type: statementType, text });
    }
  }

  const tags: Array<{ lang: string; text: string }> = [];
  const rawTags = body.tags;
  if (rawTags !== undefined) {
    if (!Array.isArray(rawTags)) return { error: "tags must be an array." };
    for (const entry of rawTags) {
      if (entry === null || typeof entry !== "object") return { error: "tags entries must be objects." };
      const item = entry as Record<string, unknown>;
      const lang = textField(item, "lang");
      const text = textField(item, "text");
      if (!lang || !LANGS.has(lang)) return { error: "tag lang must be ar, en or fr." };
      if (!text || text.length > MAX_TAG) return { error: "tag text is required and at most 80 characters." };
      tags.push({ lang, text });
    }
  }

  return { labels, statements, tags };
}

async function patchConcept(request: Request, env: Env, publicId: string): Promise<Response> {
  const concept = await conceptByPublicId(env, publicId);
  if (!concept) return apiError(404, "concept_not_found", "No concept has this public id.");
  const conceptId = Number(concept.id);
  // Published concepts are editable in place: text changes apply live,
  // status/published_at/lifecycle_state never change here, and every
  // change is written to editorial_audit. New rows still start as
  // draft/pending until explicitly approved + published.

  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = parsePatches(body.value);
  if ("error" in parsed) return invalid("body", parsed.error);
  const { labels, statements, tags } = parsed;

  const pageTitle = textField(body.value, "page_title");
  const scope = textField(body.value, "scope");
  if (pageTitle && pageTitle.length > 300) return invalid("page_title", "page_title must be at most 300 characters.");
  if (scope && scope.length > 100) return invalid("scope", "scope must be at most 100 characters.");

  const now = new Date().toISOString();
  const savedLabels: Array<Record<string, unknown>> = [];
  const savedStatements: Array<Record<string, unknown>> = [];

  for (const patch of labels) {
    const normalized = normalizeArabic(patch.text);
    if (patch.id) {
      const existing = await env.DB.prepare(
        "SELECT id, text, status, published_at FROM labels WHERE id = ? AND concept_id = ?"
      )
        .bind(patch.id, conceptId)
        .first<{ id: number; text: string; status: string; published_at: string | null }>();
      if (!existing) return apiError(404, "label_not_found", "No label has this id on this concept.");
      if (existing.text !== patch.text) {
        if (patch.label_type === "preferred") {
          const clash = await env.DB.prepare(
            `SELECT id FROM labels WHERE concept_id = ? AND lang = ?
             AND label_type = 'preferred' AND id <> ? LIMIT 1`
          )
            .bind(conceptId, patch.lang, patch.id)
            .first<{ id: number }>();
          if (clash) return conflict("preferred_exists", "This concept already has a preferred label in this language.");
        }
        await env.DB.prepare(
          "UPDATE labels SET text = ?, text_normalized = ?, updated_at = ? WHERE id = ?"
        )
          .bind(patch.text, normalized, now, patch.id)
          .run();
        await recordRevision(env, {
          entityType: "label",
          entityId: patch.id,
          summary: "label edited in review panel",
          before: { text: existing.text },
          after: { text: patch.text }
        });
        await recordEditorialAudit(env, {
          entityType: "label", entityId: patch.id, conceptId,
          field: "text", oldValue: existing.text, newValue: patch.text
        });
      }
      savedLabels.push({ id: patch.id, lang: patch.lang, label_type: patch.label_type, text: patch.text });
    } else {
      if (patch.label_type === "preferred") {
        const clash = await env.DB.prepare(
          "SELECT id FROM labels WHERE concept_id = ? AND lang = ? AND label_type = 'preferred' LIMIT 1"
        )
          .bind(conceptId, patch.lang)
          .first<{ id: number }>();
        if (clash) return conflict("preferred_exists", "This concept already has a preferred label in this language.");
      }
      const result = await env.DB.prepare(
        `INSERT INTO labels (concept_id, lang, label_type, text, text_normalized, status)
         VALUES (?, ?, ?, ?, ?, 'pending')`
      )
        .bind(conceptId, patch.lang, patch.label_type, patch.text, normalized)
        .run();
      const id = Number(result.meta.last_row_id);
      await recordRevision(env, {
        entityType: "label",
        entityId: id,
        summary: "label created in review panel",
        after: { concept_id: conceptId, lang: patch.lang, label_type: patch.label_type, text: patch.text }
      });
      savedLabels.push({ id, lang: patch.lang, label_type: patch.label_type, text: patch.text });
    }
  }

  const needsAgent = statements.some((entry) => !entry.id);
  const ownerAgentId = needsAgent ? await resolveOwnerAgent(env) : null;
  if (needsAgent && !ownerAgentId) {
    return conflict("no_owner_agent", "No agent exists yet to attribute new statements to.");
  }

  for (const patch of statements) {
    const normalized = normalizeArabic(patch.text);
    if (patch.id) {
      const existing = await env.DB.prepare(
        "SELECT id, text, status, published_at FROM statements WHERE id = ? AND concept_id = ?"
      )
        .bind(patch.id, conceptId)
        .first<{ id: number; text: string; status: string; published_at: string | null }>();
      if (!existing) return apiError(404, "statement_not_found", "No statement has this id on this concept.");
      if (existing.text !== patch.text) {
        await env.DB.prepare(
          "UPDATE statements SET text = ?, text_normalized = ?, updated_at = ? WHERE id = ?"
        )
          .bind(patch.text, normalized, now, patch.id)
          .run();
        await recordRevision(env, {
          entityType: "statement",
          entityId: patch.id,
          summary: "statement edited in review panel",
          before: { text: existing.text },
          after: { text: patch.text }
        });
        await recordEditorialAudit(env, {
          entityType: "statement", entityId: patch.id, conceptId,
          field: "text", oldValue: existing.text, newValue: patch.text
        });
      }
      savedStatements.push({ id: patch.id, lang: patch.lang, statement_type: patch.statement_type, text: patch.text });
    } else {
      const dup = await env.DB.prepare(
        "SELECT id FROM statements WHERE concept_id = ? AND lang = ? AND statement_type = ? AND text = ? LIMIT 1"
      )
        .bind(conceptId, patch.lang, patch.statement_type, patch.text)
        .first<{ id: number }>();
      if (dup) {
        savedStatements.push({ id: Number(dup.id), lang: patch.lang, statement_type: patch.statement_type, text: patch.text });
        continue;
      }
      const result = await env.DB.prepare(
        `INSERT INTO statements (concept_id, lang, statement_type, authorship_type,
                                 text, text_normalized, responsible_agent_id, status)
         VALUES (?, ?, ?, 'original', ?, ?, ?, 'draft')`
      )
        .bind(conceptId, patch.lang, patch.statement_type, patch.text, normalized, ownerAgentId)
        .run();
      const id = Number(result.meta.last_row_id);
      await recordRevision(env, {
        entityType: "statement",
        entityId: id,
        actorAgentId: ownerAgentId,
        summary: "statement created in review panel",
        after: { concept_id: conceptId, lang: patch.lang, statement_type: patch.statement_type, text: patch.text }
      });
      savedStatements.push({ id, lang: patch.lang, statement_type: patch.statement_type, text: patch.text });
    }
  }

  for (const tag of tags) {
    const normalized = normalizeArabic(tag.text);
    const existing = await env.DB.prepare(
      "SELECT id FROM tags WHERE lang = ? AND text_normalized = ?"
    )
      .bind(tag.lang, normalized)
      .first<{ id: number }>();
    let tagId: number;
    if (existing) {
      tagId = Number(existing.id);
      await env.DB.prepare("UPDATE tags SET reuse_count = reuse_count + 1, updated_at = ? WHERE id = ?")
        .bind(now, tagId)
        .run();
    } else {
      const result = await env.DB.prepare(
        "INSERT INTO tags (lang, text, text_normalized, status, reuse_count) VALUES (?, ?, ?, 'pending', 1)"
      )
        .bind(tag.lang, tag.text, normalized)
        .run();
      tagId = Number(result.meta.last_row_id);
      await recordRevision(env, {
        entityType: "tag",
        entityId: tagId,
        summary: "tag created in review panel",
        after: { lang: tag.lang, text: tag.text, status: "pending" }
      });
    }
    await env.DB.prepare("INSERT OR IGNORE INTO concept_tags (concept_id, tag_id) VALUES (?, ?)")
      .bind(conceptId, tagId)
      .run();
  }

  if (pageTitle || scope) {
    await env.DB.prepare(
      `UPDATE concepts SET page_title = COALESCE(?, page_title), scope = COALESCE(?, scope),
         updated_at = ? WHERE id = ?`
    )
      .bind(pageTitle ?? null, scope ?? null, now, conceptId)
      .run();
    if (pageTitle && pageTitle !== String(concept.page_title ?? "")) {
      await recordEditorialAudit(env, {
        entityType: "concept", entityId: conceptId, conceptId,
        field: "page_title", oldValue: String(concept.page_title ?? ""), newValue: pageTitle
      });
    }
    if (scope && scope !== String(concept.scope ?? "")) {
      await recordEditorialAudit(env, {
        entityType: "concept", entityId: conceptId, conceptId,
        field: "scope", oldValue: String(concept.scope ?? ""), newValue: scope
      });
    }
    await recordRevision(env, {
      entityType: "concept",
      entityId: conceptId,
      summary: "concept fields edited in review panel",
      after: { page_title: pageTitle, scope }
    });
  } else {
    await env.DB.prepare("UPDATE concepts SET updated_at = ? WHERE id = ?").bind(now, conceptId).run();
  }

  await rebuildAndStoreSnapshot(env); // keep the public read snapshot in step with D1
  return json({ public_id: publicId, saved_at: now, labels: savedLabels, statements: savedStatements });
}

// ------------------------------------------------- approve / return / publish ---

// One-click approve mirrors the existing per-record workflow: submit
// everything pending, then approve. ai_draft statements are approved
// with the reviewer recorded (the schema CHECK requires exactly that).
// Publishing them is allowed with that reviewer recorded (0010).
async function approveConcept(request: Request, env: Env, publicId: string): Promise<Response> {
  const concept = await conceptByPublicId(env, publicId);
  if (!concept) return apiError(404, "concept_not_found", "No concept has this public id.");
  const conceptId = Number(concept.id);
  // Approving a published concept approves only its not-yet-approved
  // rows (e.g. newly added in the editor); lifecycle_state stays published.

  const body = await readJson(request);
  if (!body.ok) return body.response;
  const reviewerAgentId =
    positiveInt(body.value, "reviewer_agent_id") ?? (await resolveOwnerAgent(env));
  if (!reviewerAgentId) {
    return invalid("reviewer_agent_id", "No reviewer agent exists yet.");
  }
  const note = textField(body.value, "note");

  const now = new Date().toISOString();
  const approved: Array<{ kind: string; id: number }> = [];

  const labels = await env.DB.prepare(
    "SELECT id, status FROM labels WHERE concept_id = ? AND status NOT IN ('approved', 'deprecated')"
  )
    .bind(conceptId)
    .all<{ id: number; status: string }>();
  for (const label of labels.results) {
    if (label.status !== "in_review") {
      await env.DB.prepare(
        "UPDATE labels SET status = 'in_review', submitted_at = COALESCE(submitted_at, ?), updated_at = ? WHERE id = ?"
      )
        .bind(now, now, label.id)
        .run();
    }
    await env.DB.prepare(
      `UPDATE labels SET status = 'approved', reviewed_by_agent_id = ?,
         reviewed_at = ?, updated_at = ? WHERE id = ?`
    )
      .bind(reviewerAgentId, now, now, label.id)
      .run();
    await recordReviewEvent(env, {
      entityType: "label",
      entityId: label.id,
      reviewerAgentId,
      eventType: "approved",
      note
    });
    approved.push({ kind: "label", id: label.id });
  }

  const statements = await env.DB.prepare(
    "SELECT id, status FROM statements WHERE concept_id = ? AND status NOT IN ('approved', 'archived')"
  )
    .bind(conceptId)
    .all<{ id: number; status: string }>();
  for (const statement of statements.results) {
    if (statement.status !== "in_review") {
      await env.DB.prepare(
        "UPDATE statements SET status = 'in_review', submitted_at = COALESCE(submitted_at, ?), updated_at = ? WHERE id = ?"
      )
        .bind(now, now, statement.id)
        .run();
    }
    await env.DB.prepare(
      `UPDATE statements SET status = 'approved', reviewed_by_agent_id = ?,
         reviewed_at = ?, updated_at = ? WHERE id = ?`
    )
      .bind(reviewerAgentId, now, now, statement.id)
      .run();
    await recordReviewEvent(env, {
      entityType: "statement",
      entityId: statement.id,
      reviewerAgentId,
      eventType: "approved",
      note
    });
    approved.push({ kind: "statement", id: statement.id });
  }

  // Editorial axes: reviewed once every label/statement is approved.
  const langs = await env.DB.prepare(
    `SELECT COUNT(DISTINCT lang) AS n FROM labels
     WHERE concept_id = ? AND label_type = 'preferred' AND status = 'approved'`
  )
    .bind(conceptId)
    .first<{ n: number }>();
  const allLangs = Number(langs?.n ?? 0) >= 3;
  await env.DB.prepare(
    `INSERT INTO concept_editorial_metadata (concept_id, translation_review_status, classification_review_status)
     VALUES (?, ?, ?)
     ON CONFLICT(concept_id) DO UPDATE SET
       translation_review_status = excluded.translation_review_status,
       classification_review_status = excluded.classification_review_status,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
  )
    .bind(conceptId, allLangs ? "reviewed" : "pending", "reviewed")
    .run();

  await env.DB.prepare(
    "UPDATE concepts SET lifecycle_state = CASE WHEN lifecycle_state = 'draft' THEN 'in_review' ELSE lifecycle_state END, updated_at = ? WHERE id = ?"
  )
    .bind(now, conceptId)
    .run();

  await recordReviewEvent(env, {
    entityType: "concept",
    entityId: conceptId,
    reviewerAgentId,
    eventType: "approved",
    note
  });
  await recordRevision(env, {
    entityType: "concept",
    entityId: conceptId,
    actorAgentId: reviewerAgentId,
    summary: "concept approved in review panel",
    after: { approved_records: approved.length }
  });

  return json({ public_id: publicId, approved, reviewer_agent_id: reviewerAgentId, approved_at: now });
}

async function returnConcept(request: Request, env: Env, publicId: string): Promise<Response> {
  const concept = await conceptByPublicId(env, publicId);
  if (!concept) return apiError(404, "concept_not_found", "No concept has this public id.");
  const conceptId = Number(concept.id);

  const body = await readJson(request);
  if (!body.ok) return body.response;
  const reason = textField(body.value, "reason");
  if (!reason || reason.length > MAX_REASON) {
    return invalid("reason", "A written reason (at most 500 characters) is required to return a concept for edits.");
  }
  const reviewerAgentId =
    positiveInt(body.value, "reviewer_agent_id") ?? (await resolveOwnerAgent(env));
  if (!reviewerAgentId) return invalid("reviewer_agent_id", "No reviewer agent exists yet.");

  const published = await publishState(env, conceptId);
  if (published.labelsPublished > 0 || published.statementsPublished > 0) {
    return conflict("already_published", "Published records cannot be returned for edits.");
  }

  const now = new Date().toISOString();
  const labelResult = await env.DB.prepare(
    `UPDATE labels SET status = 'pending', reviewed_by_agent_id = NULL,
       reviewed_at = NULL, submitted_at = NULL, updated_at = ?
     WHERE concept_id = ? AND status IN ('approved', 'in_review')`
  )
    .bind(now, conceptId)
    .run();
  const statementResult = await env.DB.prepare(
    `UPDATE statements SET status = 'draft', reviewed_by_agent_id = NULL,
       reviewed_at = NULL, submitted_at = NULL, updated_at = ?
     WHERE concept_id = ? AND status IN ('approved', 'in_review')`
  )
    .bind(now, conceptId)
    .run();

  await env.DB.prepare(
    "UPDATE concepts SET lifecycle_state = 'draft', updated_at = ? WHERE id = ? AND lifecycle_state = 'in_review'"
  )
    .bind(now, conceptId)
    .run();

  await recordReviewEvent(env, {
    entityType: "concept",
    entityId: conceptId,
    reviewerAgentId,
    eventType: "changes_requested",
    note: reason
  });
  await recordRevision(env, {
    entityType: "concept",
    entityId: conceptId,
    actorAgentId: reviewerAgentId,
    summary: "concept returned for edits",
    after: {
      reason,
      labels_reset: Number(labelResult.meta.changes ?? 0),
      statements_reset: Number(statementResult.meta.changes ?? 0)
    }
  });

  return json({
    public_id: publicId,
    reason,
    labels_reset: Number(labelResult.meta.changes ?? 0),
    statements_reset: Number(statementResult.meta.changes ?? 0),
    returned_at: now
  });
}

// Publish gates: approved rows only, at least one approved label.
// ai_draft statements publish only with a recorded reviewer (0010) and
// keep authorship_type='ai_draft'. Publishing an already-published
// concept publishes its approved, unpublished rows; lifecycle unchanged.
// Publishing is an explicit, confirmed action — never automatic.
async function publishApprovedConcept(request: Request, env: Env, publicId: string): Promise<Response> {
  const concept = await conceptByPublicId(env, publicId);
  if (!concept) return apiError(404, "concept_not_found", "No concept has this public id.");
  const conceptId = Number(concept.id);
  // Already-published concepts may publish newly approved rows (above).

  const body = await readJson(request);
  if (!body.ok) return body.response;
  if (body.value.confirm !== true || textField(body.value, "public_id") !== publicId) {
    return invalid("confirm", "Publishing needs {confirm: true, public_id: <this concept>} echoed back.");
  }

  const checks: string[] = [];
  const approvedLabels = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM labels WHERE concept_id = ? AND status = 'approved'"
  )
    .bind(conceptId)
    .first<{ n: number }>();
  if (Number(approvedLabels?.n ?? 0) === 0) checks.push("no approved labels");
  if (checks.length) {
    return apiError(409, "not_ready_to_publish", "The concept is not approved yet.", { missing: checks });
  }

  const now = new Date().toISOString();
  const labelPublish = await env.DB.prepare(
    `UPDATE labels SET published_at = COALESCE(published_at, ?), updated_at = ?
     WHERE concept_id = ? AND status = 'approved'`
  )
    .bind(now, now, conceptId)
    .run();
  const aiDraftWithoutReviewer = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM statements
     WHERE concept_id = ? AND status = 'approved' AND authorship_type = 'ai_draft'
       AND (reviewed_by_agent_id IS NULL OR reviewed_at IS NULL)`
  )
    .bind(conceptId)
    .first<{ n: number }>();
  if (Number(aiDraftWithoutReviewer?.n ?? 0) > 0) {
    return apiError(409, "ai_draft_needs_reviewer", "Approved ai_draft statements need a recorded reviewer before publishing.");
  }
  const statementPublish = await env.DB.prepare(
    `UPDATE statements SET published_at = COALESCE(published_at, ?), updated_at = ?
     WHERE concept_id = ? AND status = 'approved'`
  )
    .bind(now, now, conceptId)
    .run();

  const aiDrafts = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM statements WHERE concept_id = ? AND authorship_type = 'ai_draft' AND status = 'approved' AND published_at IS NOT NULL"
  )
    .bind(conceptId)
    .first<{ n: number }>();

  await env.DB.prepare(
    `UPDATE concepts SET lifecycle_state = 'published',
       publication_date = COALESCE(publication_date, ?),
       version_identifier = COALESCE(version_identifier, '1'),
       updated_at = ? WHERE id = ?`
  )
    .bind(now, now, conceptId)
    .run();

  await recordRevision(env, {
    entityType: "concept",
    entityId: conceptId,
    summary: "concept published from review panel (explicit confirm)",
    before: { lifecycle_state: concept.lifecycle_state },
    after: {
      lifecycle_state: "published",
      labels_published: Number(labelPublish.meta.changes ?? 0),
      statements_published: Number(statementPublish.meta.changes ?? 0),
      ai_draft_statements_published: Number(aiDrafts?.n ?? 0)
    }
  });

  await rebuildAndStoreSnapshot(env); // keep the public read snapshot in step with D1
  return json({
    public_id: publicId,
    lifecycle_state: "published",
    publication_date: now,
    labels_published: Number(labelPublish.meta.changes ?? 0),
    statements_published: Number(statementPublish.meta.changes ?? 0),
    ai_draft_statements_published: Number(aiDrafts?.n ?? 0)
  });
}

// ------------------------------------------------------------ suggestions ---

interface Suggestion {
  to_concept_id: number;
  to_public_id: string;
  to_title: string;
  relation_type: string;
  reason_ar: string;
  kind: string;
  score: number;
}

function tokenize(text: string): Set<string> {
  return new Set(
    normalizeArabic(text)
      .split(/[^a-z\u0600-\u06FF0-9]+/)
      .filter((token) => token.length > 1)
  );
}

async function listSuggestions(env: Env, publicId: string): Promise<Response> {
  const concept = await conceptByPublicId(env, publicId);
  if (!concept) return apiError(404, "concept_not_found", "No concept has this public id.");
  const conceptId = Number(concept.id);
  const title = String(concept.page_title ?? publicId);

  const byPair = new Map<string, Suggestion>();
  const add = (s: Suggestion) => {
    const key = `${s.to_concept_id}:${s.relation_type}`;
    const existing = byPair.get(key);
    if (existing) {
      if (s.score > existing.score) byPair.set(key, s);
      return;
    }
    byPair.set(key, s);
  };

  // 1) Same parent: concepts whose `broader` target matches ours, and
  //    concepts that point `broader` at us (our children) — siblings.
  const parents = await env.DB.prepare(
    "SELECT to_concept_id FROM relations WHERE from_concept_id = ? AND relation_type = 'broader' AND status <> 'archived'"
  )
    .bind(conceptId)
    .all<{ to_concept_id: number }>();
  const parentIds = parents.results.map((row) => Number(row.to_concept_id));
  if (parentIds.length) {
    const siblings = await env.DB.prepare(
      `SELECT c.id, c.public_id, c.page_title FROM concepts c
       JOIN relations r ON r.from_concept_id = c.id
       WHERE r.relation_type = 'broader' AND r.status <> 'archived'
         AND r.to_concept_id IN (${parentIds.map(() => "?").join(",")})
         AND c.id <> ?`
    )
      .bind(...parentIds, conceptId)
      .all<{ id: number; public_id: string; page_title: string }>();
    for (const row of siblings.results) {
      add({
        to_concept_id: Number(row.id),
        to_public_id: row.public_id,
        to_title: row.page_title,
        relation_type: "related",
        kind: "same_parent",
        reason_ar: `لهما نفس الأب في الشجرة، فهما شقيقان مقترحان كعلاقة مرتبطة.`,
        score: 80
      });
    }
  }

  // 2) Shared source through statement evidence.
  const sharedSources = await env.DB.prepare(
    `SELECT DISTINCT c.id, c.public_id, c.page_title, s.title AS source_title
     FROM statement_evidence ev
     JOIN statements mine ON mine.id = ev.statement_id
     JOIN statement_evidence other_ev ON other_ev.source_id = ev.source_id
     JOIN statements theirs ON theirs.id = other_ev.statement_id AND theirs.concept_id <> mine.concept_id
     JOIN concepts c ON c.id = theirs.concept_id
     JOIN sources s ON s.id = ev.source_id
     WHERE mine.concept_id = ?
     LIMIT 40`
  )
    .bind(conceptId)
    .all<{ id: number; public_id: string; page_title: string; source_title: string }>();
  for (const row of sharedSources.results) {
    add({
      to_concept_id: Number(row.id),
      to_public_id: row.public_id,
      to_title: row.page_title,
      relation_type: "related",
      kind: "shared_source",
      reason_ar: `يستندان إلى المصدر نفسه «${row.source_title}» في الأدلة.`,
      score: 60
    });
  }

  // 3) Shared tag.
  const sharedTags = await env.DB.prepare(
    `SELECT DISTINCT c.id, c.public_id, c.page_title, t.text AS tag_text, t.lang AS tag_lang
     FROM concept_tags ct
     JOIN concept_tags other_ct ON other_ct.tag_id = ct.tag_id
     JOIN concepts c ON c.id = other_ct.concept_id AND c.id <> ct.concept_id
     JOIN tags t ON t.id = ct.tag_id
     WHERE ct.concept_id = ?
     LIMIT 40`
  )
    .bind(conceptId)
    .all<{ id: number; public_id: string; page_title: string; tag_text: string; tag_lang: string }>();
  for (const row of sharedTags.results) {
    add({
      to_concept_id: Number(row.id),
      to_public_id: row.public_id,
      to_title: row.page_title,
      relation_type: "related",
      kind: "shared_tag",
      reason_ar: `يشتركان في الوسم «${row.tag_text}» (${row.tag_lang}).`,
      score: 50
    });
  }

  // 4) Atlas neighbours: graph distance 2 through existing relations.
  const neighbours = await env.DB.prepare(
    `SELECT DISTINCT c.id, c.public_id, c.page_title
     FROM relations step1
     JOIN relations step2 ON (step2.from_concept_id = step1.to_concept_id
                              OR step2.to_concept_id = step1.from_concept_id)
     JOIN concepts c ON c.id = CASE
       WHEN step2.from_concept_id = step1.to_concept_id THEN step2.to_concept_id
       ELSE step2.from_concept_id END
     WHERE (step1.from_concept_id = ? OR step1.to_concept_id = ?)
       AND step1.status <> 'archived' AND step2.status <> 'archived'
       AND c.id <> ?
       AND NOT EXISTS (SELECT 1 FROM relations direct
                        WHERE (direct.from_concept_id = ? AND direct.to_concept_id = c.id)
                           OR (direct.from_concept_id = c.id AND direct.to_concept_id = ?))
     LIMIT 40`
  )
    .bind(conceptId, conceptId, conceptId, conceptId, conceptId)
    .all<{ id: number; public_id: string; page_title: string }>();
  for (const row of neighbours.results) {
    add({
      to_concept_id: Number(row.id),
      to_public_id: row.public_id,
      to_title: row.page_title,
      relation_type: "related",
      kind: "atlas_neighbor",
      reason_ar: `جار في الأطلس: يصله به علاقة على بُعد خطوة واحدة عبر وسيط.`,
      score: 40
    });
  }

  // 5) Label overlap: exact normalized preferred collision, or strong
  //    token overlap between preferred labels of the same language.
  const myLabels = await env.DB.prepare(
    "SELECT lang, text, text_normalized FROM labels WHERE concept_id = ? AND label_type = 'preferred'"
  )
    .bind(conceptId)
    .all<{ lang: string; text: string; text_normalized: string }>();
  for (const mine of myLabels.results) {
    const exact = await env.DB.prepare(
      `SELECT c.id, c.public_id, c.page_title FROM labels l
       JOIN concepts c ON c.id = l.concept_id
       WHERE l.lang = ? AND l.label_type = 'preferred'
         AND l.text_normalized = ? AND c.id <> ? LIMIT 5`
    )
      .bind(mine.lang, mine.text_normalized, conceptId)
      .all<{ id: number; public_id: string; page_title: string }>();
    for (const row of exact.results) {
      add({
        to_concept_id: Number(row.id),
        to_public_id: row.public_id,
        to_title: row.page_title,
        relation_type: "exact_match",
        kind: "label_collision",
        reason_ar: `التسمية المفضلة «${mine.text}» (${mine.lang}) مكررة حرفيًا على مفهوم آخر — راجع شاشة التصادمات.`,
        score: 95
      });
    }

    const mineTokens = tokenize(mine.text);
    if (mineTokens.size) {
      const candidates = await env.DB.prepare(
        `SELECT c.id, c.public_id, c.page_title, l.text AS label_text
         FROM labels l JOIN concepts c ON c.id = l.concept_id
         WHERE l.lang = ? AND l.label_type = 'preferred' AND c.id <> ?
         LIMIT 400`
      )
        .bind(mine.lang, conceptId)
        .all<{ id: number; public_id: string; page_title: string; label_text: string }>();
      for (const row of candidates.results) {
        const theirs = tokenize(row.label_text);
        if (!theirs.size) continue;
        let shared = 0;
        for (const token of mineTokens) if (theirs.has(token)) shared += 1;
        const union = mineTokens.size + theirs.size - shared;
        const jaccard = union ? shared / union : 0;
        if (jaccard >= 0.5) {
          add({
            to_concept_id: Number(row.id),
            to_public_id: row.public_id,
            to_title: row.page_title,
            relation_type: "close_match",
            kind: "label_overlap",
            reason_ar: `تسميتاهما متقاربتان (${mine.lang}): «${mine.text}» مقابل «${row.label_text}».`,
            score: Math.round(jaccard * 70)
          });
        }
      }
    }
  }

  // Remove anything already related (either direction, same type) or dismissed.
  const existing = await env.DB.prepare(
    `SELECT from_concept_id, to_concept_id, relation_type FROM relations
     WHERE (from_concept_id = ? OR to_concept_id = ?) AND status <> 'archived'`
  )
    .bind(conceptId, conceptId)
    .all<{ from_concept_id: number; to_concept_id: number; relation_type: string }>();
  const relatedPairs = new Set<string>();
  for (const row of existing.results) {
    const other = Number(row.from_concept_id) === conceptId ? Number(row.to_concept_id) : Number(row.from_concept_id);
    relatedPairs.add(`${other}:${row.relation_type}`);
    relatedPairs.add(`${other}:*`);
  }
  const dismissed = await env.DB.prepare(
    "SELECT to_concept_id, relation_type FROM relation_suggestions_dismissed WHERE from_concept_id = ?"
  )
    .bind(conceptId)
    .all<{ to_concept_id: number; relation_type: string }>();
  const dismissedPairs = new Set(
    dismissed.results.map((row) => `${Number(row.to_concept_id)}:${row.relation_type}`)
  );

  const suggestions = [...byPair.values()]
    .filter((s) => !relatedPairs.has(`${s.to_concept_id}:${s.relation_type}`) && !relatedPairs.has(`${s.to_concept_id}:*`))
    .filter((s) => !dismissedPairs.has(`${s.to_concept_id}:${s.relation_type}`))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SUGGESTIONS);

  return json({ public_id: publicId, title, suggestions });
}

async function createSuggestionRelation(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const fromPublicId = textField(body.value, "from_public_id");
  const toPublicId = textField(body.value, "to_public_id");
  const relationType = textField(body.value, "relation_type") ?? "related";
  if (!fromPublicId || !toPublicId) return invalid("from_public_id", "from_public_id and to_public_id are required.");
  if (fromPublicId === toPublicId) return invalid("to_public_id", "A concept cannot relate to itself.");

  const from = await conceptByPublicId(env, fromPublicId);
  const to = await conceptByPublicId(env, toPublicId);
  if (!from) return apiError(404, "concept_not_found", "No concept has the from public id.");
  if (!to) return apiError(404, "concept_not_found", "No concept has the to public id.");
  const type = await env.DB.prepare("SELECT code FROM relation_types WHERE code = ? AND is_active = 1")
    .bind(relationType)
    .first<{ code: string }>();
  if (!type) return invalid("relation_type", "relation_type must be an active relation type.");

  const exists = await env.DB.prepare(
    "SELECT id FROM relations WHERE from_concept_id = ? AND to_concept_id = ? AND relation_type = ?"
  )
    .bind(Number(from.id), Number(to.id), relationType)
    .first<{ id: number }>();
  if (exists) return conflict("relation_exists", "This relation already exists.");

  const result = await env.DB.prepare(
    `INSERT INTO relations (from_concept_id, to_concept_id, relation_type, status)
     VALUES (?, ?, ?, 'draft')`
  )
    .bind(Number(from.id), Number(to.id), relationType)
    .run();
  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "relation",
    entityId: id,
    summary: "relation created from suggestion (draft)",
    after: { from_public_id: fromPublicId, to_public_id: toPublicId, relation_type: relationType, status: "draft" }
  });
  return json({ id, from_public_id: fromPublicId, to_public_id: toPublicId, relation_type: relationType, status: "draft" }, 201);
}

async function dismissSuggestion(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const fromPublicId = textField(body.value, "from_public_id");
  const toPublicId = textField(body.value, "to_public_id");
  const relationType = textField(body.value, "relation_type") ?? "related";
  if (!fromPublicId || !toPublicId) return invalid("from_public_id", "from_public_id and to_public_id are required.");
  const from = await conceptByPublicId(env, fromPublicId);
  const to = await conceptByPublicId(env, toPublicId);
  if (!from) return apiError(404, "concept_not_found", "No concept has the from public id.");
  if (!to) return apiError(404, "concept_not_found", "No concept has the to public id.");
  await env.DB.prepare(
    `INSERT OR IGNORE INTO relation_suggestions_dismissed (from_concept_id, to_concept_id, relation_type)
     VALUES (?, ?, ?)`
  )
    .bind(Number(from.id), Number(to.id), relationType)
    .run();
  return json({ dismissed: true, from_public_id: fromPublicId, to_public_id: toPublicId, relation_type: relationType });
}

// ---------------------------------------------------------------- evidence ---

async function linkConceptEvidence(request: Request, env: Env, publicId: string): Promise<Response> {
  const concept = await conceptByPublicId(env, publicId);
  if (!concept) return apiError(404, "concept_not_found", "No concept has this public id.");
  const conceptId = Number(concept.id);

  const body = await readJson(request);
  if (!body.ok) return body.response;
  const statementId = positiveInt(body.value, "statement_id");
  const sourceId = positiveInt(body.value, "source_id");
  const evidenceType = textField(body.value, "evidence_type") ?? "paraphrase";
  const evidenceRole = textField(body.value, "evidence_role") ?? "context";
  const locator = textField(body.value, "locator") ?? "";
  if (!statementId) return invalid("statement_id", "statement_id is required.");
  if (!sourceId) return invalid("source_id", "source_id is required.");
  if (!EVIDENCE_TYPES.has(evidenceType)) return invalid("evidence_type", "evidence_type must be direct_quote, paraphrase, data or figure.");
  if (!EVIDENCE_ROLES.has(evidenceRole)) return invalid("evidence_role", "evidence_role must be wording_source, supporting_evidence or context.");
  if (locator.length > 200) return invalid("locator", "locator must be at most 200 characters.");

  const statement = await env.DB.prepare(
    "SELECT id, status, published_at FROM statements WHERE id = ? AND concept_id = ?"
  )
    .bind(statementId, conceptId)
    .first<{ id: number; status: string; published_at: string | null }>();
  if (!statement) return apiError(404, "statement_not_found", "No statement has this id on this concept.");
  if (statement.status === "approved" || statement.published_at) {
    return conflict("record_approved", "Evidence on an approved statement cannot change here.");
  }
  const source = await env.DB.prepare("SELECT id, public_id, title FROM sources WHERE id = ?")
    .bind(sourceId)
    .first<{ id: number; public_id: string; title: string }>();
  if (!source) return invalid("source_id", "source_id must be an existing source.");

  const result = await env.DB.prepare(
    `INSERT INTO statement_evidence (statement_id, source_id, evidence_type, evidence_role, locator)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(statementId, sourceId, evidenceType, evidenceRole, locator)
    .run();
  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "statement",
    entityId: statementId,
    summary: "source linked as evidence from review panel",
    after: { evidence_id: id, source_id: sourceId, evidence_role: evidenceRole, locator }
  });
  return json(
    {
      id,
      statement_id: statementId,
      source_id: sourceId,
      source_public_id: source.public_id,
      source_title: source.title,
      evidence_type: evidenceType,
      evidence_role: evidenceRole,
      locator,
      needs_locator: evidenceRole === "context" && locator === ""
    },
    201
  );
}

async function removeEvidence(env: Env, evidenceId: number): Promise<Response> {
  const row = await env.DB.prepare(
    `SELECT ev.id, ev.statement_id, st.status, st.published_at
     FROM statement_evidence ev JOIN statements st ON st.id = ev.statement_id
     WHERE ev.id = ?`
  )
    .bind(evidenceId)
    .first<{ id: number; statement_id: number; status: string; published_at: string | null }>();
  if (!row) return apiError(404, "evidence_not_found", "No evidence has this id.");
  if (row.status === "approved" || row.published_at) {
    return conflict("record_approved", "Evidence on an approved statement cannot be removed here.");
  }
  await env.DB.prepare("DELETE FROM statement_evidence WHERE id = ?").bind(evidenceId).run();
  await recordRevision(env, {
    entityType: "statement",
    entityId: Number(row.statement_id),
    summary: "evidence removed from review panel",
    before: { evidence_id: evidenceId }
  });
  return json({ id: evidenceId, removed: true });
}

// -------------------------------------------------------------- collisions ---

async function listCollisions(env: Env): Promise<Response> {
  const groups = await env.DB.prepare(
    `SELECT l.lang, l.text_normalized, l.text, COUNT(DISTINCT l.concept_id) AS n
     FROM labels l
     WHERE l.label_type = 'preferred'
     GROUP BY l.lang, l.text_normalized
     HAVING n > 1
     ORDER BY n DESC, l.lang, l.text_normalized
     LIMIT 100`
  ).all<{ lang: string; text_normalized: string; text: string; n: number }>();

  const items = [];
  for (const group of groups.results) {
    const concepts = await env.DB.prepare(
      `SELECT c.id, c.public_id, c.page_title, c.scope, c.lifecycle_state,
              (SELECT ci.external_key FROM concept_identifiers ci
                WHERE ci.concept_id = c.id ORDER BY ci.id LIMIT 1) AS external_key,
              (SELECT l2.text FROM labels l2 WHERE l2.concept_id = c.id
                AND l2.lang = 'ar' AND l2.label_type = 'preferred' LIMIT 1) AS ar_title,
              (SELECT l2.text FROM labels l2 WHERE l2.concept_id = c.id
                AND l2.lang = 'en' AND l2.label_type = 'preferred' LIMIT 1) AS en_title
       FROM labels l
       JOIN concepts c ON c.id = l.concept_id
       WHERE l.lang = ? AND l.text_normalized = ? AND l.label_type = 'preferred'
       GROUP BY c.id
       ORDER BY c.id`
    )
      .bind(group.lang, group.text_normalized)
      .all<Record<string, unknown>>();
    const decision = await env.DB.prepare(
      "SELECT decision, note, updated_at FROM collision_decisions WHERE lang = ? AND text_normalized = ?"
    )
      .bind(group.lang, group.text_normalized)
      .first<Record<string, unknown>>();
    items.push({
      lang: group.lang,
      text_normalized: group.text_normalized,
      text: group.text,
      concepts: concepts.results,
      decision: decision ?? null
    });
  }
  return json({ items });
}

async function decideCollision(
  request: Request,
  env: Env,
  lang: string,
  normalized: string
): Promise<Response> {
  if (!LANGS.has(lang)) return invalid("lang", "lang must be ar, en or fr.");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const decision = textField(body.value, "decision");
  const note = textField(body.value, "note");
  if (decision !== "merge" && decision !== "keep_separate") {
    return invalid("decision", "decision must be merge or keep_separate.");
  }
  if (decision === "keep_separate" && !note) {
    return invalid("note", "Keeping concepts separate needs a scope note explaining the boundary.");
  }
  if (note && note.length > 500) return invalid("note", "note must be at most 500 characters.");

  const stored = decision === "merge" ? "merge_requested" : "keep_separate";
  const conceptRows = await env.DB.prepare(
    `SELECT DISTINCT c.id FROM labels l JOIN concepts c ON c.id = l.concept_id
     WHERE l.lang = ? AND l.text_normalized = ? AND l.label_type = 'preferred' ORDER BY c.id`
  )
    .bind(lang, normalized)
    .all<{ id: number }>();
  const conceptIds = conceptRows.results.map((row) => Number(row.id));
  if (conceptIds.length < 2) {
    return conflict("no_collision", "This label is no longer used by more than one concept.");
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO collision_decisions (lang, text_normalized, concept_ids_json, decision, note, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(lang, text_normalized) DO UPDATE SET
       concept_ids_json = excluded.concept_ids_json,
       decision = excluded.decision,
       note = excluded.note,
       updated_at = excluded.updated_at`
  )
    .bind(lang, normalized, JSON.stringify(conceptIds), stored, note, now)
    .run();

  // For keep_separate the scope note also lands on each concept's
  // editorial metadata, so it is visible in the editor and on the
  // concept itself. Merge is queued only — never executed here.
  if (stored === "keep_separate" && note) {
    for (const conceptId of conceptIds) {
      await env.DB.prepare(
        `INSERT INTO concept_editorial_metadata (concept_id, source_review_note)
         VALUES (?, ?)
         ON CONFLICT(concept_id) DO UPDATE SET
           source_review_note = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
      )
        .bind(conceptId, note, note)
        .run();
      await recordRevision(env, {
        entityType: "concept",
        entityId: conceptId,
        summary: "collision kept separate with scope note",
        after: { lang, text_normalized: normalized, note }
      });
    }
  }

  return json({
    lang,
    text_normalized: normalized,
    decision: stored,
    merged: false,
    note,
    updated_at: now
  });
}

async function getBuildStatus(env: Env): Promise<Response> {
  const [status, runs] = await Promise.all([
    readBuildStatus(env),
    env.DB.prepare("SELECT id, trigger, status, built_at, products_json, error, created_at FROM build_runs ORDER BY id DESC LIMIT 10")
      .all<Record<string, unknown>>()
      .catch(() => ({ results: [] as Array<Record<string, unknown>> })),
  ]);
  const recent = runs.results.map((row) => ({
    ...row,
    products: safeParse(row.products_json),
  }));
  return json({ build: status, recent });
}

function safeParse(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try { return JSON.parse(value); } catch { return null; }
}

async function rebuildNow(env: Env): Promise<Response> {
  const result = await runUnifiedPipeline(env, "admin-panel");
  return json(result, result.ok ? 200 : 207);
}

// ----------------------------------------------------------------- router ---

export async function handleAdminReview(
  request: Request,
  env: Env,
  parts: string[]
): Promise<Response> {
  const method = request.method;
  const allow = (allowed: string): Response | null =>
    allowed
      .split(",")
      .map((entry) => entry.trim())
      .includes(method)
      ? null
      : apiError(405, "method_not_allowed", `Use ${allowed}.`);

  // parts are relative to /api/admin/review
  if (parts.length === 1 && parts[0] === "build-status") {
    return allow("GET") ?? getBuildStatus(env);
  }

  if (parts.length === 1 && parts[0] === "rebuild") {
    return allow("POST") ?? rebuildNow(env);
  }

  if (parts.length === 1 && parts[0] === "queue") {
    return allow("GET") ?? listQueue(request, env);
  }

  if (parts.length === 1 && parts[0] === "collisions") {
    return allow("GET") ?? listCollisions(env);
  }

  if (parts.length === 4 && parts[0] === "collisions" && parts[1] === "decide") {
    const denied = allow("POST");
    if (denied) return denied;
    return decideCollision(request, env, parts[2] ?? "", decodeURIComponent(parts[3] ?? ""));
  }

  if (parts.length === 2 && parts[0] === "concept") {
    return allow("GET, PATCH") ??
      (method === "GET"
        ? getConceptEditor(env, decodeURIComponent(parts[1] ?? ""))
        : patchConcept(request, env, decodeURIComponent(parts[1] ?? "")));
  }

  if (parts.length === 3 && parts[0] === "concept") {
    const publicId = decodeURIComponent(parts[1] ?? "");
    const action = parts[2];
    if (action === "suggestions") {
      return allow("GET") ?? listSuggestions(env, publicId);
    }
    if (action === "approve") return allow("POST") ?? approveConcept(request, env, publicId);
    if (action === "return") return allow("POST") ?? returnConcept(request, env, publicId);
    if (action === "publish") return allow("POST") ?? publishApprovedConcept(request, env, publicId);
    if (action === "evidence") return allow("POST") ?? linkConceptEvidence(request, env, publicId);
    return apiError(404, "not_found", "No review route matches this path.");
  }

  if (parts.length === 2 && parts[0] === "evidence") {
    const id = /^[0-9]+$/.test(parts[1] ?? "") ? Number(parts[1]) : null;
    if (!id) return apiError(404, "not_found", "No evidence has this id.");
    return allow("DELETE") ?? removeEvidence(env, id);
  }

  if (parts.length === 2 && parts[0] === "relations" && parts[1] === "suggestion") {
    return allow("POST") ?? createSuggestionRelation(request, env);
  }

  if (parts.length === 2 && parts[0] === "suggestions" && parts[1] === "dismiss") {
    return allow("POST") ?? dismissSuggestion(request, env);
  }

  return apiError(404, "not_found", "No review route matches this path.");
}
