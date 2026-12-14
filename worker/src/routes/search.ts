import { normalizeArabic } from "../lib/arabic";
import {
  FUZZY_MAX_LABEL_ROWS,
  FUZZY_MAX_ROWS,
  FUZZY_MAX_STATEMENT_ROWS,
  FUZZY_MAX_TAG_ROWS,
  FUZZY_TIME_BUDGET_MS,
  FUZZY_TOKEN_LIMIT,
  MAX_QUERY_CHARS,
  MAX_QUERY_TOKENS,
  bestWordDistance,
  displayWordFor,
  maxDistanceFor,
  queryTokens,
  textWords
} from "../lib/fuzzy";
import { apiError, json } from "../lib/responses";
import type { Env } from "../types";

const LANGS = new Set(["ar", "en", "fr"]);
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
// The fuzzy layer runs only when the exact layer returns fewer than this.
const FUZZY_TRIGGER_COUNT = 3;
// "Did you mean" never offers more than this many suggestions.
const MAX_SUGGESTIONS = 3;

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
  reuse_count: number;
  updated_at: string;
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
  distance: number;
  exact: boolean;
  reuse_count: number;
  updated_at: string;
}

interface CandidateRow {
  concept_id: number;
  lang: string;
  text: string;
  text_normalized: string;
  kind: "label" | "statement" | "tag";
  kind_rank: number;
}

interface FuzzyMatch {
  concept_id: number;
  lang: string;
  matched: string;
  excerpt: string;
  distance: number;
  suggestionWord: string;
  suggestionNormalized: string;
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

// Candidate rows for the fuzzy layer. Same visibility rules as exact search:
// approved and published only, and ai_draft statements never appear.
async function fuzzyCandidates(env: Env, lang: string | null): Promise<CandidateRow[]> {
  const langClause = lang ? " AND lang = ?" : "";
  const langArgs = lang ? [lang] : [];

  const labels = await env.DB.prepare(
    `SELECT concept_id, lang, text, text_normalized
     FROM labels
     WHERE status = 'approved' AND published_at IS NOT NULL${langClause}
     ORDER BY (label_type = 'preferred') DESC, updated_at DESC
     LIMIT ?`
  )
    .bind(...langArgs, FUZZY_MAX_LABEL_ROWS)
    .all<Omit<CandidateRow, "kind" | "kind_rank">>();
  const tags = await env.DB.prepare(
    `SELECT ct.concept_id AS concept_id, t.lang AS lang, t.text AS text,
            t.text_normalized AS text_normalized
     FROM tags t
     JOIN concept_tags ct ON ct.tag_id = t.id
     WHERE t.status = 'approved'${langClause.replace("lang", "t.lang")}
     ORDER BY t.reuse_count DESC
     LIMIT ?`
  )
    .bind(...langArgs, FUZZY_MAX_TAG_ROWS)
    .all<Omit<CandidateRow, "kind" | "kind_rank">>();
  const statements = await env.DB.prepare(
    `SELECT concept_id, lang, text, text_normalized
     FROM statements
     WHERE status = 'approved' AND published_at IS NOT NULL
       AND authorship_type <> 'ai_draft'${langClause}
     ORDER BY updated_at DESC
     LIMIT ?`
  )
    .bind(...langArgs, FUZZY_MAX_STATEMENT_ROWS)
    .all<Omit<CandidateRow, "kind" | "kind_rank">>();

  return [
    ...labels.results.map((row) => ({ ...row, kind: "label" as const, kind_rank: 0 })),
    ...tags.results.map((row) => ({ ...row, kind: "tag" as const, kind_rank: 1 })),
    ...statements.results.map((row) => ({ ...row, kind: "statement" as const, kind_rank: 2 }))
  ].slice(0, FUZZY_MAX_ROWS);
}

// Score candidate rows against the query tokens within the time budget.
// A row matches when at least one query token is within its allowed distance
// of one of the row's words. The best (smallest) distance wins per row, and
// ties prefer the row kind order label -> tag -> statement.
function scoreFuzzy(
  candidates: CandidateRow[],
  tokens: string[]
): FuzzyMatch[] {
  const deadline = Date.now() + FUZZY_TIME_BUDGET_MS;
  const matches: FuzzyMatch[] = [];

  for (const [index, row] of candidates.entries()) {
    // Check the clock regularly (every 8th row), not per match, so the
    // check itself stays cheap; on expiry return what we have so far.
    if ((index & 7) === 0 && Date.now() > deadline) break;
    const words = textWords(row.text_normalized);
    if (!words.length) continue;
    // AND semantics, like the exact FTS layer: every query token must match
    // some word of the row within its distance budget. A single common word
    // (e.g. "بحث" inside a definition) never pulls a concept in by itself.
    let totalDistance = 0;
    let allTokensMatched = true;
    let suggestionWord = "";
    let suggestionDistance = Number.POSITIVE_INFINITY;

    for (const token of tokens) {
      const maximum = maxDistanceFor(token);
      let tokenBest = Number.POSITIVE_INFINITY;
      let tokenWord = "";
      for (const word of words) {
        if (Math.abs([...word].length - [...token].length) > maximum) continue;
        const distance = bestWordDistance(word, token);
        if (distance < tokenBest) {
          tokenBest = distance;
          tokenWord = word;
          if (tokenBest === 0) break;
        }
      }
      if (!Number.isFinite(tokenBest)) {
        allTokensMatched = false;
        break;
      }
      totalDistance += tokenBest;
      if (tokenBest > 0 && tokenBest < suggestionDistance) {
        suggestionDistance = tokenBest;
        suggestionWord = tokenWord;
      }
    }

    if (!allTokensMatched) continue;
    const bestDistance = totalDistance;
    const bestWord = suggestionWord;

    if (!Number.isFinite(bestDistance)) continue;
    const isExactWord = bestDistance === 0;
    matches.push({
      concept_id: row.concept_id,
      lang: row.lang,
      matched: row.kind,
      excerpt: isExactWord ? snippetWords(row.text, bestWord) : row.text,
      distance: bestDistance,
      suggestionWord: displayWordFor(row.text, bestWord, normalizeArabic),
      suggestionNormalized: bestWord
    });
  }

  return matches;
}

function snippetWords(text: string, normalizedWord: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  const index = words.findIndex(
    (word) => normalizeArabic(word.replace(/[^\p{L}\p{N}]/gu, "")) === normalizedWord
  );
  if (index < 0) return text;
  const start = Math.max(0, index - 4);
  const end = Math.min(words.length, index + 6);
  const slice = words.slice(start, end);
  return `${start > 0 ? "… " : ""}${slice.join(" ")}${end < words.length ? " …" : ""}`;
}

interface SearchOutcome {
  query: string;
  normalized: string;
  tokens: string[];
  lang: string | null;
  limit: number;
  items: Array<{
    public_id: string;
    canonical_url: string;
    page_title: string;
    matched: string;
    lang: string;
    excerpt: string;
    distance: number | null;
    exact: boolean;
  }>;
  suggestions: string[];
}

export type SearchValidation =
  | { ok: true }
  | { ok: false; status: number; code: string; message: string; field?: string };

export function validateSearchQuery(
  rawQuery: string,
  normalized: string
): SearchValidation {
  if ([...rawQuery].length > MAX_QUERY_CHARS) {
    return {
      ok: false,
      status: 400,
      code: "query_too_long",
      message: `q must be at most ${MAX_QUERY_CHARS} characters.`,
      field: "q"
    };
  }
  const tokens = queryTokens(normalized);
  if (tokens.length > MAX_QUERY_TOKENS) {
    return {
      ok: false,
      status: 400,
      code: "query_too_long",
      message: `q must contain at most ${MAX_QUERY_TOKENS} words.`,
      field: "q"
    };
  }
  if (normalized.replace(/ /g, "").length < 2) {
    return {
      ok: false,
      status: 400,
      code: "query_too_short",
      message: "q must contain at least two letters or digits.",
      field: "q"
    };
  }
  return { ok: true };
}

async function loadConcepts(
  env: Env,
  ids: number[]
): Promise<Map<number, ConceptRow>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const placeholders = unique.map(() => "?").join(", ");
  const concepts = await env.DB.prepare(
    `SELECT id, public_id, canonical_url, page_title, updated_at,
            (SELECT COUNT(*) FROM concept_tags ct WHERE ct.concept_id = concepts.id) AS reuse_count
     FROM concepts
     WHERE id IN (${placeholders}) AND lifecycle_state = 'published'`
  )
    .bind(...unique)
    .all<ConceptRow>();
  return new Map(concepts.results.map((row) => [row.id, row]));
}

// Runs exact FTS first; when it finds fewer than FUZZY_TRIGGER_COUNT items
// the fuzzy layer scores candidate rows within its time budget and merges
// them after the exact hits. Exact hits always rank first; fuzzy hits rank
// by distance, then popularity (tag reuse), then recency. Each concept
// appears at most once.
export async function runSearch(
  env: Env,
  rawQuery: string,
  lang: string | null,
  limit: number
): Promise<SearchOutcome> {
  const normalized = normalizeArabic(rawQuery);
  const tokensAll = queryTokens(normalized);
  const match = toMatchExpression(normalized) ?? "";
  const perKind = Math.max(limit, 20);

  const [labels, statements, tags] = await Promise.all([
    searchLabels(env, match, lang, perKind),
    searchStatements(env, match, lang, perKind),
    searchTags(env, match, lang, perKind)
  ]);

  const exactHits: HitRow[] = [
    ...labels.map((row) => ({ ...row, matchedNote: "label" })),
    ...statements.map((row) => ({ ...row, matchedNote: "statement" })),
    ...tags.map((row) => ({ ...row, matchedNote: "tag" }))
  ] as Array<HitRow & { matchedNote: string }>;

  const conceptIds = exactHits.map((hit) => hit.concept_id);
  const byId = await loadConcepts(env, conceptIds);
  const best = new Map<string, Hit>();

  for (const hit of exactHits) {
    const concept = byId.get(hit.concept_id);
    if (!concept) continue;
    const existing = best.get(concept.public_id);
    if (existing && existing.score <= hit.score) continue;
    best.set(concept.public_id, {
      concept_id: hit.concept_id,
      public_id: concept.public_id,
      canonical_url: concept.canonical_url,
      page_title: concept.page_title,
      matched: (hit as HitRow & { matchedNote: string }).matchedNote,
      lang: hit.lang,
      excerpt: hit.excerpt,
      score: hit.score,
      distance: 0,
      exact: true,
      reuse_count: concept.reuse_count,
      updated_at: concept.updated_at
    });
  }

  const exactItems = [...best.values()].sort((left, right) => left.score - right.score);

  if (exactItems.length >= FUZZY_TRIGGER_COUNT) {
    return {
      query: rawQuery,
      normalized,
      tokens: tokensAll,
      lang,
      limit,
      items: exactItems.slice(0, limit).map(shapeItem),
      suggestions: []
    };
  }

  // Few exact hits: score the fuzzy candidates within the time budget.
  const tokens = tokensAll.slice(0, FUZZY_TOKEN_LIMIT);
  const candidates = await fuzzyCandidates(env, lang);
  const fuzzyMatches = tokens.length ? scoreFuzzy(candidates, tokens) : [];

  const fuzzyById = await loadConcepts(env, fuzzyMatches.map((matchRow) => matchRow.concept_id));
  const merged = new Map<string, Hit>(best);
  const suggestionByNormalized = new Map<string, { display: string; distance: number }>();

  for (const fuzzyMatch of fuzzyMatches) {
    const concept = fuzzyById.get(fuzzyMatch.concept_id);
    if (!concept) continue;
    if (fuzzyMatch.distance > 0 && fuzzyMatch.suggestionNormalized) {
      const existing = suggestionByNormalized.get(fuzzyMatch.suggestionNormalized);
      if (!existing || fuzzyMatch.distance < existing.distance) {
        suggestionByNormalized.set(fuzzyMatch.suggestionNormalized, {
          display: fuzzyMatch.suggestionWord,
          distance: fuzzyMatch.distance
        });
      }
    }
    if (merged.has(concept.public_id)) continue;
    merged.set(concept.public_id, {
      concept_id: fuzzyMatch.concept_id,
      public_id: concept.public_id,
      canonical_url: concept.canonical_url,
      page_title: concept.page_title,
      matched: fuzzyMatch.matched,
      lang: fuzzyMatch.lang,
      excerpt: fuzzyMatch.excerpt,
      score: 0,
      distance: fuzzyMatch.distance,
      exact: fuzzyMatch.distance === 0,
      reuse_count: concept.reuse_count,
      updated_at: concept.updated_at
    });
  }

  const fuzzyItems = [...merged.values()].sort(compareByPriority);

  const suggestions = [...suggestionByNormalized.values()]
    .sort((left, right) => left.distance - right.distance)
    .slice(0, MAX_SUGGESTIONS)
    .map((entry) => entry.display);

  return {
    query: rawQuery,
    normalized,
    tokens: tokensAll,
    lang,
    limit,
    items: fuzzyItems.slice(0, limit).map(shapeItem),
    suggestions
  };
}

function shapeItem(item: Hit) {
  return {
    public_id: item.public_id,
    canonical_url: item.canonical_url,
    page_title: item.page_title,
    matched: item.matched,
    lang: item.lang,
    excerpt: item.excerpt,
    distance: item.distance,
    exact: item.exact
  };
}

// Priority: exact matches first, then smaller fuzzy distance, then higher
// popularity (tag reuse), then newer content, then public id for stability.
function compareByPriority(left: Hit, right: Hit): number {
  if (left.exact !== right.exact) return left.exact ? -1 : 1;
  if (left.distance !== right.distance) return left.distance - right.distance;
  if (left.reuse_count !== right.reuse_count) return right.reuse_count - left.reuse_count;
  const byDate = right.updated_at.localeCompare(left.updated_at);
  if (byDate !== 0) return byDate;
  return left.public_id.localeCompare(right.public_id);
}

export async function searchConcepts(env: Env, url: URL): Promise<Response> {
  const rawQuery = (url.searchParams.get("q") ?? "").trim();
  const normalized = normalizeArabic(rawQuery);

  const validation = validateSearchQuery(rawQuery, normalized);
  if (!validation.ok) {
    return apiError(validation.status, validation.code, validation.message, {
      field: validation.field ?? "q"
    });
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

  let outcome: SearchOutcome;
  try {
    outcome = await runSearch(env, rawQuery, lang, limit);
  } catch {
    // A bad MATCH expression must never become a 500.
    return apiError(400, "invalid_query", "The search query could not be parsed.", {
      field: "q"
    });
  }

  return json({
    query: outcome.query,
    normalized: outcome.normalized,
    lang: outcome.lang,
    limit: outcome.limit,
    items: outcome.items,
    suggestions: outcome.suggestions,
    fuzzy: outcome.suggestions.length > 0 || outcome.items.some((item) => !item.exact)
  });
}
