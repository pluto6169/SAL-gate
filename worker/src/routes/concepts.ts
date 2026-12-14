import { apiError, json } from "../lib/responses";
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
  responsible_agent: string | null;
}

interface TagRow {
  concept_id: number;
  lang: string;
  text: string;
  reuse_count: number;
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

function shape(concept: ConceptRow) {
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
    labels: [] as Array<{ lang: string; label_type: string; text: string }>,
    statements: [] as Array<{
      lang: string;
      statement_type: string;
      authorship_type: string;
      text: string;
      responsible_agent: string | null;
    }>,
    tags: [] as Array<{ lang: string; text: string; reuse_count: number }>
  };
}

async function attachPublishedDetails(
  env: Env,
  rows: ConceptRow[],
  lang: string | null
) {
  const shaped = rows.map(shape);
  if (!rows.length) return shaped;

  const byId = new Map<number, (typeof shaped)[number]>();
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
    `SELECT s.concept_id, s.lang, s.statement_type, s.authorship_type, s.text,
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
    `SELECT ct.concept_id, t.lang, t.text, t.reuse_count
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
      responsible_agent: row.responsible_agent
    });
  }
  for (const row of tags.results) {
    byId.get(row.concept_id)?.tags.push({
      lang: row.lang,
      text: row.text,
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

export async function getConceptByPublicId(env: Env, publicId: string): Promise<Response> {
  if (!/^SAL-CON-[0-9]{6}$/.test(publicId)) {
    return apiError(404, "concept_not_found", "No published concept has this public id.");
  }

  const row = await env.DB.prepare(
    `${PUBLIC_CONCEPT_SELECT} WHERE public_id = ? AND lifecycle_state = 'published'`
  )
    .bind(publicId)
    .first<ConceptRow>();

  if (!row) {
    return apiError(404, "concept_not_found", "No published concept has this public id.");
  }

  const [concept] = await attachPublishedDetails(env, [row], null);
  return json({ concept });
}
