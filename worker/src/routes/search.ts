import { normalizeArabic } from "../lib/arabic";
import { apiError, json } from "../lib/responses";
import type { Env } from "../types";

const LANGS = new Set(["ar", "en", "fr"]);
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

interface HitRow {
  concept_id: number;
  lang: string;
  excerpt: string;
  score: number;
}

interface ConceptRow {
  id: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
}

interface Hit {
  concept_id: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
  matched: string;
  lang: string;
  excerpt: string;
  score: number;
}

function parseLimit(url: URL): number {
  const value = Number(url.searchParams.get("limit") ?? String(DEFAULT_LIMIT));
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_LIMIT;
  return Math.min(Math.floor(value), MAX_LIMIT);
}

// Keep only letters and digits, so FTS operators such as " * ( ) : - cannot
// reach the MATCH parser.
function toMatchExpression(normalized: string): string | null {
  const tokens = normalized
    .split(" ")
    .map((token) => token.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((token) => token.length > 0);

  if (tokens.length === 0) return null;

  return tokens
    .map((token, index) => (index === tokens.length - 1 ? `${token}*` : token))
    .join(" ");
}

async function searchLabels(
  env: Env,
  match: string,
  lang: string | null,
  limit: number
): Promise<HitRow[]> {
  const rows = await env.DB.prepare(
    `SELECT l.concept_id AS concept_id, l.lang AS lang,
            snippet(search_index, 0, '«', '»', '…', 14) AS excerpt,
            bm25(search_index) AS score
     FROM search_index
     JOIN labels l ON l.id = search_index.entity_id
     WHERE search_index MATCH ?
       AND search_index.entity_type = 'label'
       AND l.status = 'approved'
       AND l.published_at IS NOT NULL
       AND (? IS NULL OR l.lang = ?)
     ORDER BY score
     LIMIT ?`
  )
    .bind(match, lang, lang, limit)
    .all<HitRow>();
  return rows.results;
}

async function searchStatements(
  env: Env,
  match: string,
  lang: string | null,
  limit: number
): Promise<HitRow[]> {
  const rows = await env.DB.prepare(
    `SELECT s.concept_id AS concept_id, s.lang AS lang,
            snippet(search_index, 0, '«', '»', '…', 14) AS excerpt,
            bm25(search_index) AS score
     FROM search_index
     JOIN statements s ON s.id = search_index.entity_id
     WHERE search_index MATCH ?
       AND search_index.entity_type = 'statement'
       AND s.status = 'approved'
       AND s.published_at IS NOT NULL
       AND s.authorship_type <> 'ai_draft'
       AND (? IS NULL OR s.lang = ?)
     ORDER BY score
     LIMIT ?`
  )
    .bind(match, lang, lang, limit)
    .all<HitRow>();
  return rows.results;
}

async function searchTags(
  env: Env,
  match: string,
  lang: string | null,
  limit: number
): Promise<HitRow[]> {
  const rows = await env.DB.prepare(
    `SELECT ct.concept_id AS concept_id, t.lang AS lang,
            snippet(search_index, 0, '«', '»', '…', 14) AS excerpt,
            bm25(search_index) AS score
     FROM search_index
     JOIN tags t ON t.id = search_index.entity_id
     JOIN concept_tags ct ON ct.tag_id = t.id
     WHERE search_index MATCH ?
       AND search_index.entity_type = 'tag'
       AND t.status = 'approved'
       AND (? IS NULL OR t.lang = ?)
     ORDER BY score
     LIMIT ?`
  )
    .bind(match, lang, lang, limit)
    .all<HitRow>();
  return rows.results;
}

export async function searchConcepts(env: Env, url: URL): Promise<Response> {
  const rawQuery = (url.searchParams.get("q") ?? "").trim();
  const normalized = normalizeArabic(rawQuery);

  if (normalized.replace(/ /g, "").length < 2) {
    return apiError(
      400,
      "query_too_short",
      "q must contain at least two letters or digits.",
      { field: "q" }
    );
  }

  const lang = url.searchParams.get("lang");
  if (lang && !LANGS.has(lang)) {
    return apiError(400, "invalid_language", "lang must be ar, en or fr.");
  }

  const match = toMatchExpression(normalized);
  if (!match) {
    return apiError(
      400,
      "invalid_query",
      "q must contain letters or digits after normalization.",
      { field: "q" }
    );
  }

  const limit = parseLimit(url);

  let hits: HitRow[] = [];
  try {
    const perKind = Math.max(limit, 20);
    const [labels, statements, tags] = await Promise.all([
      searchLabels(env, match, lang, perKind),
      searchStatements(env, match, lang, perKind),
      searchTags(env, match, lang, perKind)
    ]);
    hits = [
      ...labels.map((row) => ({ ...row, matched: "label" })),
      ...statements.map((row) => ({ ...row, matched: "statement" })),
      ...tags.map((row) => ({ ...row, matched: "tag" }))
    ];
  } catch {
    // A bad MATCH expression must never become a 500.
    return apiError(400, "invalid_query", "The search query could not be parsed.", {
      field: "q"
    });
  }

  if (!hits.length) {
    return json({ query: rawQuery, normalized, lang, limit, items: [] });
  }

  const ids = [...new Set(hits.map((hit) => hit.concept_id))];
  const placeholders = ids.map(() => "?").join(", ");
  const concepts = await env.DB.prepare(
    `SELECT id, public_id, canonical_url, page_title
     FROM concepts
     WHERE id IN (${placeholders}) AND lifecycle_state = 'published'`
  )
    .bind(...ids)
    .all<ConceptRow>();

  const byId = new Map(concepts.results.map((row) => [row.id, row]));
  const best = new Map<string, Hit>();

  for (const hit of hits) {
    const concept = byId.get(hit.concept_id);
    if (!concept) continue;
    const existing = best.get(concept.public_id);
    if (existing && existing.score <= hit.score) continue;
    best.set(concept.public_id, {
      concept_id: hit.concept_id,
      public_id: concept.public_id,
      canonical_url: concept.canonical_url,
      page_title: concept.page_title,
      matched: (hit as HitRow & { matched: string }).matched,
      lang: hit.lang,
      excerpt: hit.excerpt,
      score: hit.score
    });
  }

  const items = [...best.values()]
    .sort((left, right) => left.score - right.score)
    .slice(0, limit)
    .map((item) => ({
      public_id: item.public_id,
      canonical_url: item.canonical_url,
      page_title: item.page_title,
      matched: item.matched,
      lang: item.lang,
      excerpt: item.excerpt
    }));

  return json({ query: rawQuery, normalized, lang, limit, items });
}
