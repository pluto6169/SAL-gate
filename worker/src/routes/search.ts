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
import { sanitizeZeroQuery } from "../lib/gap-rules";
import { apiError, json } from "../lib/responses";
import { snap, labelIn } from "../lib/snapshot-read";
import { loadSearchView } from "../lib/views";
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
  reason?:
    | "name"
    | "alt"
    | "definition"
    | "tag"
    | "relation"
    | "source"
    | "code"
    | "close";
  concept_class?: string | null;
  sources?: Array<{ public_id: string; title: string }>;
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

export interface SearchOutcome {
  query: string;
  normalized: string;
  tokens: string[];
  lang: string | null;
  limit: number;
  items: ReturnType<typeof shapeItem>[];
  sources: Array<{ kind: "source"; public_id: string; title: string; author: string | null; year: number | null; source_type: string; href: string }>;
  tags: Array<{ kind: "tag"; slug: string; text: string; lang: string; count: number; href: string }>;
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

export async function runSearch(
  env: Env,
  rawQuery: string,
  lang: string | null,
  limit: number,
  snapshotOverride?: NonNullable<Awaited<ReturnType<typeof snap>>> | null
): Promise<SearchOutcome> {
  const normalized = normalizeArabic(rawQuery);
  const tokensAll = queryTokens(normalized);
  const snapshot = snapshotOverride !== undefined ? snapshotOverride : await snap(env);
  if (!snapshot) {
    return { query: rawQuery, normalized, tokens: tokensAll, lang, limit, items: [], sources: [], tags: [], suggestions: [] };
  }
  const extra = snapshot as unknown as {
    sources?: Array<{ public_id: string; title: string; author?: string | null; year?: number | null; source_type?: string }>;
    tags?: Array<{ slug?: string; text?: string; label?: string; lang?: string; count?: number; concept_count?: number }>;
  };
  const sourceMatches = (extra.sources ?? [])
    .filter((src) => normalized && normalizeArabic(`${src.public_id} ${src.title} ${src.author ?? ""}`).includes(normalized))
    .slice(0, limit)
    .map((src) => ({
      kind: "source" as const,
      public_id: src.public_id,
      title: src.title,
      author: src.author ?? null,
      year: src.year ?? null,
      source_type: src.source_type ?? "",
      href: `/sources/${src.public_id}`
    }));
  const tagMatches = (extra.tags ?? [])
    .filter((tg) => {
      const text = tg.text ?? tg.label ?? "";
      if (!normalized || !normalizeArabic(text).includes(normalized)) return false;
      return !lang || !tg.lang || tg.lang === lang;
    })
    .slice(0, limit)
    .map((tg) => {
      const text = tg.text ?? tg.label ?? "";
      const slug = tg.slug ?? encodeURIComponent(normalizeArabic(text));
      return {
        kind: "tag" as const,
        slug,
        text,
        lang: tg.lang ?? "ar",
        count: tg.count ?? tg.concept_count ?? 0,
        href: `/tags/${slug}`
      };
    });
  const needle = normalized;
  const hits: Hit[] = [];
  const suggestionByNormalized = new Map<string, { display: string; distance: number }>();
  const langOk = (l: string) => !lang || l === lang;

  const addSuggestion = (originalText: string, word: string) => {
    const normWord = normalizeArabic(word);
    const queryTokensForFuzzy = (tokensAll.length ? tokensAll : [needle]).slice(0, 4);
    let best = Number.POSITIVE_INFINITY;
    for (const qt of queryTokensForFuzzy) {
      const d = bestWordDistance(normWord, qt);
      if (d < best) best = d;
    }
    const maxAllowed = Math.max(...queryTokensForFuzzy.map((qt) => maxDistanceFor(qt)).concat([0]));
    if (Number.isFinite(best) && best <= maxAllowed && best > 0) {
      const existing = suggestionByNormalized.get(normWord);
      if (!existing || best < existing.distance) {
        suggestionByNormalized.set(normWord, { display: displayWordFor(originalText, normWord, normalizeArabic), distance: best });
      }
    }
  };

  for (const c of snapshot.concepts) {
    let bestHit: Hit | null = null;
    const sourcesOf = (c.evidence ?? []).flatMap((ev) =>
      (ev.sources ?? []).map((s) => ({ public_id: s.source_id, title: s.title }))
    );
    const dedupSources = sourcesOf.filter(
      (s, i, arr) => arr.findIndex((x) => x.public_id === s.public_id) === i
    );
    const defExcerpt = (langCode: string) => {
      const def =
        c.statements.find((s) => s.type === "definition" && s.lang === langCode)?.text ??
        c.statements.find((s) => s.type === "definition")?.text ??
        "";
      return def.slice(0, 240);
    };
    const consider = (
      text: string,
      hitLang: string,
      score: number,
      excerpt: string,
      reason: NonNullable<Hit["reason"]>
    ) => {
      if (!langOk(hitLang)) return;
      const hit: Hit = {
        concept_id: c.id,
        public_id: c.public_id,
        canonical_url: c.canonical_url,
        page_title: c.page_title,
        matched: text,
        lang: hitLang,
        excerpt: defExcerpt(hitLang) || excerpt,
        score,
        distance: 0,
        exact: true,
        reuse_count: c.tags?.length ?? 0,
        updated_at: c.updated_at ?? "",
        reason,
        concept_class: c.concept_class ?? null,
        sources: dedupSources
      };
      if (!bestHit || hit.score < bestHit.score) bestHit = hit;
    };
    if (needle && normalizeArabic(c.public_id).includes(needle)) {
      consider(c.public_id, lang ?? "ar", 1, defExcerpt(lang ?? "ar"), "code");
    }
    for (const s of dedupSources) {
      if (needle && normalizeArabic(`${s.public_id} ${s.title}`).includes(needle)) {
        consider(s.title, lang ?? "ar", 5, defExcerpt(lang ?? "ar"), "source");
      }
    }
    for (const l of c.labels) {
      const textNorm = l.text_normalized ?? normalizeArabic(l.text);
      if (needle && textNorm.includes(needle)) {
        const reason: NonNullable<Hit["reason"]> =
          l.type === "preferred" ? "name" : l.type === "hidden" || l.type === "synonym" ? "alt" : "alt";
        consider(l.text, l.lang, l.type === "preferred" ? 0 : 2, l.text, reason);
      }
    }
    for (const s of c.statements) {
      const textNorm = s.text_normalized ?? normalizeArabic(s.text);
      if (needle && textNorm.includes(needle)) consider(s.text, s.lang, 3, s.text.slice(0, 200), "definition");
    }
    for (const tg of c.tags ?? []) {
      const text = tg.text ?? tg.label ?? "";
      const textNorm = tg.text_normalized ?? normalizeArabic(text);
      if (needle && textNorm.includes(needle)) consider(text, tg.lang ?? "ar", 4, text, "tag");
    }
    void labelIn;
    if (!bestHit && hits.length < FUZZY_TRIGGER_COUNT) {
      // Fuzzy layer: when the exact substring missed, a close label/statement
      // word still surfaces the concept (flagged non-exact). This restores
      // the did-you-mean behaviour the snapshot rewrite dropped: a typo
      // query must find the concept, not only offer a suggestion word.
      type FuzzyBest = { text: string; lang: string; excerpt: string; score: number; distance: number };
      const fuzzyHolder: { current: FuzzyBest | null } = { current: null };
      const considerFuzzy = (text: string, hitLang: string, score: number, excerpt: string) => {
        if (!langOk(hitLang)) return;
        const normText = normalizeArabic(text);
        let best = Number.POSITIVE_INFINITY;
        for (const w of textWords(normText)) {
          const normWord = normalizeArabic(w);
          const queryTokensForFuzzy = (tokensAll.length ? tokensAll : [needle]).slice(0, 4);
          for (const qt of queryTokensForFuzzy) {
            const d = bestWordDistance(normWord, qt);
            if (d < best) best = d;
          }
        }
        const queryTokensForFuzzy = (tokensAll.length ? tokensAll : [needle]).slice(0, 4);
        const maxAllowed = Math.max(...queryTokensForFuzzy.map((qt) => maxDistanceFor(qt)).concat([0]));
        if (Number.isFinite(best) && best > 0 && best <= maxAllowed) {
          const cur = fuzzyHolder.current;
          if (!cur || best < cur.distance || (best === cur.distance && score < cur.score)) {
            fuzzyHolder.current = { text, lang: hitLang, excerpt, score, distance: best };
          }
        }
      };
      for (const l of c.labels) considerFuzzy(l.text, l.lang, l.type === "preferred" ? 0 : 2, l.text);
      for (const s of c.statements) considerFuzzy(s.text, s.lang, 3, s.text.slice(0, 200));
      const bestFuzzy = fuzzyHolder.current;
      if (bestFuzzy) {
        const fuzzyHit: Hit = {
          concept_id: c.id,
          public_id: c.public_id,
          canonical_url: c.canonical_url,
          page_title: c.page_title,
          matched: bestFuzzy.text,
          lang: bestFuzzy.lang,
          excerpt: defExcerpt(bestFuzzy.lang) || bestFuzzy.excerpt,
          score: bestFuzzy.score,
          distance: bestFuzzy.distance,
          exact: false,
          reuse_count: c.tags?.length ?? 0,
          updated_at: c.updated_at ?? "",
          reason: bestFuzzy.score === 0 ? "close" : "definition",
          concept_class: c.concept_class ?? null,
          sources: dedupSources
        };
        hits.push(fuzzyHit);
      }
    } else if (bestHit) {
      hits.push(bestHit);
    }
    if (!bestHit && hits.length < limit) {
      // collect suggestion words from labels
      for (const l of c.labels) {
        if (!langOk(l.lang)) continue;
        for (const w of textWords(normalizeArabic(l.text))) addSuggestion(l.text, w);
      }
    }
  }
  // Exact matches (name, definition, tag, code, source) must outrank
  // fuzzy "close" guesses; a real tag-only match has to surface as a
  // tag hit instead of being pushed out by approximate label matches.
  hits.sort((a, b) => Number(b.exact) - Number(a.exact) || a.score - b.score || a.distance - b.distance || ((a.updated_at ?? "") > (b.updated_at ?? "") ? -1 : (a.updated_at ?? "") < (b.updated_at ?? "") ? 1 : 0) || (a.public_id < b.public_id ? -1 : a.public_id > b.public_id ? 1 : 0));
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
    items: hits.slice(0, limit).map(shapeItem),
    sources: sourceMatches,
    tags: tagMatches,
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
    exact: item.exact,
    reason: item.reason ?? "definition",
    concept_class: item.concept_class ?? null,
    sources: item.sources ?? []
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


export interface SuggestItem {
  text: string;
  lang: string;
  kind: "concept" | "code" | "type";
  public_id?: string;
  canonical_url?: string;
  concept_class?: string | null;
}

export function suggestFromSnapshot(
  snapshot: NonNullable<Awaited<ReturnType<typeof snap>>>,
  rawNeedle: string,
  lang: string | null,
  limit = 8
): SuggestItem[] {
  const needle = normalizeArabic(rawNeedle).trim();
  if (needle.replace(/ /g, "").length < 2) return [];
  const out: SuggestItem[] = [];
  const seen = new Set<string>();
  const langOk = (l: string) => !lang || l === lang;
  const push = (item: SuggestItem) => {
    const key = `${item.kind}|${normalizeArabic(item.text)}|${item.lang}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(item);
  };
  // Codes first: a SAL-CON search should surface the concept itself.
  for (const c of snapshot.concepts) {
    if (normalizeArabic(c.public_id).includes(needle)) {
      const label =
        (lang ? snapshot.concepts.find((x) => x.id === c.id) && c.labels.find((l) => l.type === "preferred" && l.lang === lang)?.text : undefined) ??
        c.labels.find((l) => l.type === "preferred" && l.lang === "ar")?.text ??
        c.labels.find((l) => l.type === "preferred")?.text ??
        c.page_title;
      push({ text: label || c.public_id, lang: lang ?? "ar", kind: "code", public_id: c.public_id, canonical_url: c.canonical_url, concept_class: c.concept_class ?? null });
      if (out.length >= limit) return out.slice(0, limit);
    }
  }
  // Types present in the data (for the type jump list).
  const types = [...new Set(snapshot.concepts.map((c) => String(c.concept_class ?? "").trim()).filter(Boolean))].sort();
  for (const tp of types) {
    if (normalizeArabic(tp).includes(needle)) {
      push({ text: tp, lang: lang ?? "ar", kind: "type", concept_class: tp });
      if (out.length >= limit) return out.slice(0, limit);
    }
  }
  // Labels in all languages (preferred first), then definitions words.
  for (const pass of ["preferred", "other"] as const) {
    for (const c of snapshot.concepts) {
      for (const l of c.labels) {
        if (!langOk(l.lang)) continue;
        if (pass === "preferred" && l.type !== "preferred") continue;
        if (pass === "other" && l.type === "preferred") continue;
        if (normalizeArabic(l.text).includes(needle)) {
          push({ text: l.text, lang: l.lang, kind: "concept", public_id: c.public_id, canonical_url: c.canonical_url, concept_class: c.concept_class ?? null });
          if (out.length >= limit) return out.slice(0, limit);
        }
      }
    }
  }
  return out.slice(0, limit);
}

export async function searchSuggest(env: Env, url: URL): Promise<Response> {
  const rawQuery = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const lang = url.searchParams.get("lang");
  if (lang && !LANGS.has(lang)) {
    return apiError(400, "invalid_language", "lang must be ar, en or fr.");
  }
  const snapshot = await snap(env);
  if (!snapshot) {
    return json({ q: rawQuery, items: [], suggestions: [] }, 200, {
      "cache-control": "public, max-age=60"
    });
  }
  const items = suggestFromSnapshot(snapshot, rawQuery, lang, 8);
  return json(
    { q: rawQuery, lang, items, suggestions: items.map((i) => i.text) },
    200,
    { "cache-control": "public, max-age=300" }
  );
}

// Record only queries that return no concept, source or tag result. The row
// keeps the normalized query and a counter only: no IP, user or session id.
export async function recordZeroSearch(env: Env, rawQuery: string, lang: string | null): Promise<void> {
  const clean = sanitizeZeroQuery(rawQuery);
  if (!clean) return;
  const langValue = lang && LANGS.has(lang) ? lang : "und";
  try {
    await env.DB.prepare(
      `INSERT INTO search_zero_logs (query_normalized, query_display, lang)
       VALUES (?, ?, ?)
       ON CONFLICT(query_normalized, lang) DO UPDATE SET
         zero_count = zero_count + 1,
         last_seen = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
    ).bind(clean.query_normalized, clean.query_display, langValue).run();
  } catch {
    // A missing log table or a storage hiccup must never break a search.
  }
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
    const view = await loadSearchView(env);
    const snapshotOverride = view
      ? ({ concepts: view.docs, sources: view.sources ?? [], tags: view.tags ?? [] } as unknown as NonNullable<Awaited<ReturnType<typeof snap>>>)
      : undefined;
    outcome = await runSearch(env, rawQuery, lang, limit, snapshotOverride);
  } catch {
    // A bad MATCH expression must never become a 500.
    return apiError(400, "invalid_query", "The search query could not be parsed.", {
      field: "q"
    });
  }

  if (!outcome.items.length && !outcome.sources.length && !outcome.tags.length) {
    await recordZeroSearch(env, rawQuery, lang);
  }

  return json({
    query: outcome.query,
    normalized: outcome.normalized,
    lang: outcome.lang,
    limit: outcome.limit,
    items: outcome.items,
    sources: outcome.sources,
    tags: outcome.tags,
    suggestions: outcome.suggestions,
    fuzzy: outcome.suggestions.length > 0 || outcome.items.some((item: { exact: boolean }) => !item.exact)
  });
}
