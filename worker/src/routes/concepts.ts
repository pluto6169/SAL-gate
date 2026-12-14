import { apiError, json } from "../lib/responses";
import { conceptPlacements, type PlacementSummary } from "./schemes";
import type { Env } from "../types";

const LANGS = new Set(["ar", "en", "fr"]);

interface ConceptRow {
  id: number;
  public_id: string;
  canonical_slug: string;
  canonical_url: string;
  page_title: string;
  scope: string;
  concept_class: string;
  lifecycle_state: string;
  publication_date: string | null;
  version_identifier: string | null;
  updated_at: string;
}

interface LabelRow {
  concept_id: number;
  lang: string;
  label_type: string;
  text: string;
}

interface StatementRow {
  concept_id: number;
  lang: string;
  statement_type: string;
  authorship_type: string;
  text: string;
  status: string;
  reviewed_at: string | null;
  responsible_agent: string | null;
}

interface TagRow {
  concept_id: number;
  lang: string;
  text: string;
  text_normalized: string;
  reuse_count: number;
}

interface RelationRow {
  relation_type: string;
  from_concept_id: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
}

interface SourceRow {
  title: string;
  author: string | null;
  year: number | null;
  source_type: string;
  license: string | null;
  access_note: string | null;
}

const PUBLIC_CONCEPT_SELECT = `
  SELECT id, public_id, canonical_slug, canonical_url, page_title, scope,
         concept_class, lifecycle_state, publication_date, version_identifier,
         updated_at
  FROM concepts`;

function parseLimit(url: URL): number {
  const value = Number(url.searchParams.get("limit") ?? "20");
  if (!Number.isFinite(value) || value <= 0) return 20;
  return Math.min(Math.floor(value), 100);
}

function parseOffset(url: URL): number {
  const value = Number(url.searchParams.get("offset") ?? "0");
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

export interface PublicConcept {
  public_id: string;
  canonical_slug: string;
  canonical_url: string;
  page_title: string;
  scope: string;
  class: string;
  lifecycle_state: string;
  publication_date: string | null;
  version_identifier: string | null;
  updated_at: string;
  labels: Array<{ lang: string; label_type: string; text: string }>;
  statements: Array<{
    lang: string;
    statement_type: string;
    authorship_type: string;
    text: string;
    status: string;
    reviewed_at: string | null;
    responsible_agent: string | null;
  }>;
  tags: Array<{ lang: string; text: string; text_normalized: string; reuse_count: number }>;
  relations: Array<{
    type: string;
    direction: string;
    public_id: string;
    canonical_url: string;
    page_title: string;
    titles: Array<{ lang: string; text: string }>;
  }>;
  sources: SourceRow[];
  placements: PlacementSummary[];
  languages: string[];
  treeChildren?: Array<{ public_id: string; canonical_url: string; label: string; page_title: string }>;
}

function shape(concept: ConceptRow): PublicConcept {
  return {
    public_id: concept.public_id,
    canonical_slug: concept.canonical_slug,
    canonical_url: concept.canonical_url,
    page_title: concept.page_title,
    scope: concept.scope,
    class: concept.concept_class,
    lifecycle_state: concept.lifecycle_state,
    publication_date: concept.publication_date,
    version_identifier: concept.version_identifier,
    updated_at: concept.updated_at,
    labels: [],
    statements: [],
    tags: [],
    relations: [],
    sources: [],
    placements: [],
    languages: []
  };
}

async function attachPublishedDetails(
  env: Env,
  rows: ConceptRow[],
  lang: string | null
) {
  const shaped = rows.map(shape);
  if (!rows.length) return shaped;

  const byId = new Map<number, PublicConcept>();
  rows.forEach((row, index) => {
    const item = shaped[index];
    if (item) byId.set(row.id, item);
  });
  const ids = rows.map((row) => row.id);
  const placeholders = ids.map(() => "?").join(", ");
  const langClause = lang ? " AND lang = ?" : "";
  const langArgs = lang ? [lang] : [];

  const labels = await env.DB.prepare(
    `SELECT concept_id, lang, label_type, text
     FROM labels
     WHERE concept_id IN (${placeholders})
       AND status = 'approved'
       AND published_at IS NOT NULL${langClause}
     ORDER BY concept_id, lang, label_type`
  )
    .bind(...ids, ...langArgs)
    .all<LabelRow>();

  const statements = await env.DB.prepare(
    `SELECT s.concept_id, s.lang, s.statement_type, s.authorship_type, s.text, s.status, s.reviewed_at,
            a.display_name AS responsible_agent
     FROM statements s
     LEFT JOIN agents a ON a.id = s.responsible_agent_id
     WHERE s.concept_id IN (${placeholders})
       AND s.status = 'approved'
       AND s.published_at IS NOT NULL
       AND s.authorship_type <> 'ai_draft'${langClause.replace("lang", "s.lang")}
     ORDER BY s.concept_id, s.lang, s.statement_type`
  )
    .bind(...ids, ...langArgs)
    .all<StatementRow>();

  const tags = await env.DB.prepare(
    `SELECT ct.concept_id, t.lang, t.text, t.text_normalized, t.reuse_count
     FROM concept_tags ct
     JOIN tags t ON t.id = ct.tag_id
     WHERE ct.concept_id IN (${placeholders})
       AND t.status = 'approved'${langClause.replace("lang", "t.lang")}
     ORDER BY ct.concept_id, t.reuse_count DESC, t.text`
  )
    .bind(...ids, ...langArgs)
    .all<TagRow>();

  for (const row of labels.results) {
    byId.get(row.concept_id)?.labels.push({
      lang: row.lang,
      label_type: row.label_type,
      text: row.text
    });
  }
  for (const row of statements.results) {
    byId.get(row.concept_id)?.statements.push({
      lang: row.lang,
      statement_type: row.statement_type,
      authorship_type: row.authorship_type,
      text: row.text,
      status: row.status,
      reviewed_at: row.reviewed_at,
      responsible_agent: row.responsible_agent
    });
  }
  for (const row of tags.results) {
    byId.get(row.concept_id)?.tags.push({
      lang: row.lang,
      text: row.text,
      text_normalized: row.text_normalized,
      reuse_count: row.reuse_count
    });
  }

  return shaped;
}

export async function listConcepts(env: Env, url: URL): Promise<Response> {
  const lang = url.searchParams.get("lang");
  if (lang && !LANGS.has(lang)) {
    return apiError(400, "invalid_language", "lang must be ar, en or fr.");
  }

  const limit = parseLimit(url);
  const offset = parseOffset(url);

  const rows = await env.DB.prepare(
    `${PUBLIC_CONCEPT_SELECT}
     WHERE lifecycle_state = 'published'
     ORDER BY public_id
     LIMIT ? OFFSET ?`
  )
    .bind(limit, offset)
    .all<ConceptRow>();

  const items = await attachPublishedDetails(env, rows.results, lang);
  return json({ items, limit, offset });
}

export async function loadConcept(env: Env, publicId: string): Promise<PublicConcept | null> {
  if (!/^SAL-CON-[0-9]{6}$/.test(publicId)) return null;

  const row = await env.DB.prepare(
    `${PUBLIC_CONCEPT_SELECT} WHERE public_id = ? AND lifecycle_state = 'published'`
  )
    .bind(publicId)
    .first<ConceptRow>();

  if (!row) return null;

  const [concept] = await attachPublishedDetails(env, [row], null);
  if (!concept) return null;

  const relations = await env.DB.prepare(
    `SELECT r.relation_type, r.from_concept_id,
            target.public_id, target.canonical_url, target.page_title,
            l.lang AS label_lang, l.text AS label_text
     FROM relations r
     JOIN concepts target
       ON target.id = CASE WHEN r.from_concept_id = ? THEN r.to_concept_id
                           ELSE r.from_concept_id END
     LEFT JOIN labels l
       ON l.concept_id = target.id
       AND l.label_type = 'preferred'
       AND l.status = 'approved'
       AND l.published_at IS NOT NULL
     WHERE (r.from_concept_id = ? OR r.to_concept_id = ?)
       AND r.status = 'approved'
       AND target.lifecycle_state = 'published'
     ORDER BY r.relation_type, target.page_title, l.lang`
  )
    .bind(row.id, row.id, row.id)
    .all<RelationRow & { label_lang: string | null; label_text: string | null }>();

  const titlesByTarget = new Map<string, Array<{ lang: string; text: string }>>();
  for (const relation of relations.results) {
    if (!relation.label_lang || !relation.label_text) continue;
    const list = titlesByTarget.get(relation.public_id) ?? [];
    list.push({ lang: relation.label_lang, text: relation.label_text });
    titlesByTarget.set(relation.public_id, list);
  }

  concept.relations = relations.results.map((relation) => ({
    type: relation.relation_type,
    direction: relation.from_concept_id === row.id ? "outgoing" : "incoming",
    public_id: relation.public_id,
    canonical_url: relation.canonical_url,
    page_title: relation.page_title,
    titles: titlesByTarget.get(relation.public_id) ?? []
  }));

  const sources = await env.DB.prepare(
    `SELECT DISTINCT s.title, a.display_name AS author, s.year,
            s.source_type, l.code AS license, s.access_note
     FROM statement_evidence ev
     JOIN statements st ON st.id = ev.statement_id
     JOIN sources s ON s.id = ev.source_id
     LEFT JOIN agents a ON a.id = s.author_agent_id
     LEFT JOIN licenses l ON l.id = s.license_id
     WHERE st.concept_id = ?
       AND st.status = 'approved'
       AND st.published_at IS NOT NULL
       AND st.authorship_type <> 'ai_draft'
     ORDER BY s.year, s.title`
  )
    .bind(row.id)
    .all<SourceRow>();

  concept.sources = sources.results;
  concept.placements = await conceptPlacements(env, row.id);

  const languages = await env.DB.prepare(
    `SELECT DISTINCT lang
     FROM labels
     WHERE concept_id = ?
       AND label_type = 'preferred'
       AND status = 'approved'
       AND published_at IS NOT NULL
     ORDER BY CASE lang WHEN 'ar' THEN 0 WHEN 'en' THEN 1 ELSE 2 END`
  )
    .bind(row.id)
    .all<{ lang: string }>();
  concept.languages = languages.results.map((item) => item.lang);

  return concept;
}

export async function getConceptByPublicId(env: Env, publicId: string): Promise<Response> {
  const concept = await loadConcept(env, publicId);
  if (!concept) {
    return apiError(404, "concept_not_found", "No published concept has this public id.");
  }
  return json({ concept });
}
