// Research external sources: OpenAlex, Crossref, OpenLibrary, id.loc.gov
// (LCSH) and Wikidata. Free public endpoints only, no keys, no OCLC and no
// Dewey. Every provider payload is transformed once and cached in D1
// (research_cache) for 7 days; expired rows are served stale while a
// background refresh runs via ctx.waitUntil. A missing row is fetched now.

import { normalizeArabic } from "./arabic";
import { tokenizeQuestion } from "./rag";
import { labelIn } from "./snapshot-read";
import type { Snapshot, SnapshotConcept } from "./snapshot";
import { resolveResearchFetcher, type ResearchFetch } from "./research-fake";
import type { Env } from "../types";

export const RESEARCH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// Fresh cache older than half its life is refreshed in the background.
export const RESEARCH_REFRESH_AFTER_MS = Math.floor(RESEARCH_TTL_MS / 2);
export const RESEARCH_FETCH_TIMEOUT_MS = 8000;
export const RESEARCH_CACHE_VERSION = "v1";
export const RESEARCH_USER_AGENT = "SALGateResearch/1.0 (+https://sal-gate-api.mohammedtarek882.workers.dev/research)";

export type ResearchProvider = "openalex" | "crossref" | "openlibrary" | "lcsh" | "wikidata";
export const RESEARCH_PROVIDERS: ResearchProvider[] = ["openalex", "crossref", "openlibrary", "lcsh", "wikidata"];

export type ResearchItemKind = "paper" | "book" | "classification";

export interface ResearchItem {
  kind: ResearchItemKind;
  title: string;
  authors: string[];
  year: string | null;
  venue: string | null;
  doi: string | null;
  url: string;
  provider: ResearchProvider;
  scheme?: "LCSH" | "Wikidata";
  authority_id?: string | null;
  description?: string | null;
}

export type ResearchCacheState = "cache" | "live" | "stale" | "error" | "stale_error";

export interface ProviderOutcome {
  provider: ResearchProvider;
  items: ResearchItem[];
  fetchedAt: string | null;
  expiresAt: string | null;
  state: ResearchCacheState;
  error: string | null;
}

export type ResearchOutcomes = Record<ResearchProvider, ProviderOutcome>;

export interface SimilarItem {
  public_id: string;
  title: string;
  url: string;
  reason_kind: "relation" | "tag" | "topic";
  reason_detail: string;
}

// ---------------------------------------------------------------------------
// Provider URLs and transforms (pure; also used by local fake responses)
// ---------------------------------------------------------------------------

export function providerUrl(provider: ResearchProvider, topic: string): string {
  const q = encodeURIComponent(topic);
  switch (provider) {
    case "openalex":
      return `https://api.openalex.org/works?search=${q}&per-page=8&select=id,display_name,publication_year,doi,type,authorships,primary_location`;
    case "crossref":
      return `https://api.crossref.org/works?query=${q}&rows=6&select=DOI,title,author,issued,container-title,type,URL`;
    case "openlibrary":
      return `https://openlibrary.org/search.json?q=${q}&limit=6&fields=key,title,author_name,first_publish_year`;
    case "lcsh":
      return `https://id.loc.gov/authorities/subjects/suggest/?q=${q}&count=5`;
    case "wikidata":
      return `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${q}&language=en&uselang=en&format=json&limit=5&origin=*`;
  }
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function cleanAuthors(list: unknown[]): string[] {
  const out: string[] = [];
  for (const a of list) {
    const v = record(a);
    const name = str(v?.display_name) || str(v?.name) || [str(v?.given), str(v?.family)].filter(Boolean).join(" ");
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= 4) break;
  }
  return out;
}

export function transformOpenAlex(json: unknown): ResearchItem[] {
  const items: ResearchItem[] = [];
  for (const raw of arr(record(json)?.results)) {
    const r = record(raw);
    if (!r) continue;
    const title = str(r.display_name);
    if (!title) continue;
    const doiRaw = str(r.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    const doi = doiRaw || null;
    const url = doi ? `https://doi.org/${doi}` : str(r.id);
    if (!url) continue;
    const type = str(r.type).toLowerCase();
    const kind: ResearchItemKind = ["book", "monograph", "edited-book", "reference-book"].includes(type) ? "book" : "paper";
    const source = record(record(r.primary_location)?.source);
    items.push({
      kind,
      title,
      authors: cleanAuthors(arr(r.authorships).map((a) => record(a)?.author)),
      year: r.publication_year ? String(r.publication_year) : null,
      venue: str(source?.display_name) || null,
      doi,
      url,
      provider: "openalex"
    });
  }
  return items;
}

export function transformCrossref(json: unknown): ResearchItem[] {
  const items: ResearchItem[] = [];
  const message = record(record(json)?.message);
  for (const raw of arr(message?.items)) {
    const r = record(raw);
    if (!r) continue;
    const title = arr(r.title).map(str).find(Boolean) ?? "";
    if (!title) continue;
    const doi = str(r.DOI) || null;
    const url = doi ? `https://doi.org/${doi}` : str(r.URL);
    if (!url) continue;
    const authors: string[] = [];
    for (const a of arr(r.author)) {
      const v = record(a);
      const name = [str(v?.given), str(v?.family)].filter(Boolean).join(" ") || str(v?.name);
      if (name && !authors.includes(name)) authors.push(name);
      if (authors.length >= 4) break;
    }
    const issued = record(r.issued);
    const firstPart = arr(arr(issued?.["date-parts"])[0])[0];
    const year = firstPart != null && String(firstPart).trim() ? String(firstPart) : null;
    const venue = arr(r["container-title"]).map(str).find(Boolean) || null;
    const type = str(r.type).toLowerCase();
    const kind: ResearchItemKind = ["book", "monograph", "edited-book", "book-set"].includes(type) ? "book" : "paper";
    items.push({ kind, title, authors, year, venue, doi, url, provider: "crossref" });
  }
  return items;
}

export function transformOpenLibrary(json: unknown): ResearchItem[] {
  const items: ResearchItem[] = [];
  for (const raw of arr(record(json)?.docs)) {
    const r = record(raw);
    if (!r) continue;
    const title = str(r.title);
    const key = str(r.key);
    if (!title || !key) continue;
    const url = /^https?:\/\//.test(key) ? key : `https://openlibrary.org${key.startsWith("/") ? "" : "/"}${key}`;
    items.push({
      kind: "book",
      title,
      authors: arr(r.author_name).map(str).filter(Boolean).slice(0, 4),
      year: r.first_publish_year ? String(r.first_publish_year) : null,
      venue: null,
      doi: null,
      url,
      provider: "openlibrary"
    });
  }
  return items;
}

export function transformLcsh(json: unknown): ResearchItem[] {
  const items: ResearchItem[] = [];
  // id.loc.gov suggest format: [query, [headings], [counts], [urls]]
  if (!Array.isArray(json)) return items;
  const headings = arr(json[1]).map(str);
  const urls = arr(json[3]).map(str);
  for (let i = 0; i < headings.length; i += 1) {
    const title = headings[i] ?? "";
    const rawUrl = urls[i] ?? "";
    const url = rawUrl.replace(/^http:\/\//i, "https://");
    if (!title || !/^https:\/\//.test(url)) continue;
    items.push({
      kind: "classification",
      title,
      authors: [],
      year: null,
      venue: null,
      doi: null,
      url,
      provider: "lcsh",
      scheme: "LCSH",
      authority_id: url.split("/").filter(Boolean).pop() ?? null,
      description: null
    });
  }
  return items;
}

export function transformWikidata(json: unknown): ResearchItem[] {
  const items: ResearchItem[] = [];
  for (const raw of arr(record(json)?.search)) {
    const r = record(raw);
    if (!r) continue;
    const id = str(r.id);
    const title = str(r.label) || str(record(r.display)?.label && record(record(r.display)?.label)?.value);
    if (!id || !title) continue;
    // Human-readable Wikidata item page (https) is the stable public link.
    const url = `https://www.wikidata.org/wiki/${id}`;
    items.push({
      kind: "classification",
      title,
      authors: [],
      year: null,
      venue: null,
      doi: null,
      url,
      provider: "wikidata",
      scheme: "Wikidata",
      authority_id: id,
      description: str(r.description) || null
    });
  }
  return items;
}

export function transformProvider(provider: ResearchProvider, json: unknown): ResearchItem[] {
  switch (provider) {
    case "openalex": return transformOpenAlex(json);
    case "crossref": return transformCrossref(json);
    case "openlibrary": return transformOpenLibrary(json);
    case "lcsh": return transformLcsh(json);
    case "wikidata": return transformWikidata(json);
  }
}

// ---------------------------------------------------------------------------
// D1 cache (research_cache, TTL 7 days)
// ---------------------------------------------------------------------------

export function researchCacheKey(provider: ResearchProvider, topic: string): string {
  return `${RESEARCH_CACHE_VERSION}:${provider}:${topic.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

interface CachedRow {
  items: ResearchItem[];
  fetchedAt: string;
  expiresAt: string;
}

async function cacheRead(env: Env, key: string): Promise<CachedRow | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      "SELECT payload_json, fetched_at, expires_at FROM research_cache WHERE cache_key = ?"
    ).bind(key).first<{ payload_json: string; fetched_at: string; expires_at: string }>();
    if (!row) return null;
    let items: ResearchItem[] = [];
    try {
      const parsed = JSON.parse(row.payload_json) as { items?: unknown };
      if (Array.isArray(parsed?.items)) items = parsed.items as ResearchItem[];
    } catch { /* treat as corrupt payload: refetch */ }
    return { items, fetchedAt: String(row.fetched_at), expiresAt: String(row.expires_at) };
  } catch {
    // Missing table / D1 trouble: fall back to a live fetch, never a 500.
    return null;
  }
}

async function cacheWrite(env: Env, key: string, provider: ResearchProvider, topic: string, items: ResearchItem[]): Promise<{ fetchedAt: string; expiresAt: string }> {
  const now = new Date();
  const fetchedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + RESEARCH_TTL_MS).toISOString();
  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO research_cache (cache_key, provider, query, payload_json, fetched_at, expires_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET
           provider = excluded.provider, query = excluded.query,
           payload_json = excluded.payload_json,
           fetched_at = excluded.fetched_at, expires_at = excluded.expires_at,
           updated_at = excluded.updated_at`
      ).bind(key, provider, topic, JSON.stringify({ items }), fetchedAt, expiresAt, fetchedAt).run();
    } catch { /* keep serving the fresh payload even if the cache write failed */ }
  }
  return { fetchedAt, expiresAt };
}

async function requestJson(fetcher: ResearchFetch, url: string): Promise<unknown> {
  let res: Response | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    res = await fetcher(url, {
      headers: { accept: "application/json", "user-agent": RESEARCH_USER_AGENT },
      signal: AbortSignal.timeout(RESEARCH_FETCH_TIMEOUT_MS)
    });
    if (res.ok) break;
    // Honor short 429 Retry-After windows (id.loc.gov sends 5s); a long
    // daily-budget window (e.g. OpenAlex hours) is reported, not waited on.
    const retryAfterSec = Number.parseInt(res.headers.get("retry-after") ?? "", 10);
    if (res.status === 429 && attempt < 2 && Number.isFinite(retryAfterSec) && retryAfterSec >= 1 && retryAfterSec <= 6) {
      await new Promise((resolve) => setTimeout(resolve, retryAfterSec * 1000));
      continue;
    }
    break;
  }
  if (!res || !res.ok) {
    const status = res?.status ?? 0;
    let detail = "";
    try { detail = res ? (await res.text()).replace(/\s+/g, " ").slice(0, 180) : ""; } catch { /* no body */ }
    const retryAfter = res?.headers.get("retry-after");
    throw new Error(`HTTP ${status}${retryAfter ? ` retry-after=${retryAfter}` : ""}${detail ? ` ${detail}` : ""}`);
  }
  return res.json();
}

// id.loc.gov rate-limits shared egress IPs (HTTP 429). When the direct LCSH
// suggest API is unavailable, resolve LCSH authority IDs from Wikidata's P244
// (Library of Congress subject headings) claims for the same topic. The shown
// links still go to the official id.loc.gov authority records.
async function lcshViaWikidata(fetcher: ResearchFetch, topic: string): Promise<ResearchItem[]> {
  try {
    const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(topic)}&language=en&uselang=en&format=json&limit=5&origin=*`;
    const search = record(await requestJson(fetcher, searchUrl));
    const ids = arr(search?.search).map((r) => str(record(r)?.id)).filter((id) => /^Q\d+$/.test(id)).slice(0, 5);
    if (!ids.length) return [];
    const entitiesUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join("|")}&props=claims|labels&languages=en&format=json&origin=*`;
    const data = record(await requestJson(fetcher, entitiesUrl));
    const entities = record(data?.entities);
    const items: ResearchItem[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
      const entity = record(entities?.[id]);
      if (!entity) continue;
      const label = str(record(record(entity.labels)?.en)?.value) || str(record(entity.labels)?.en);
      const claims = arr(record(entity.claims)?.P244);
      for (const claim of claims) {
        const value = str(record(record(record(claim)?.mainsnak)?.datavalue)?.value);
        if (!/^[a-z]{2}\d{6,}$/i.test(value) || seen.has(value)) continue;
        seen.add(value);
        items.push({
          kind: "classification",
          title: label || value,
          authors: [],
          year: null,
          venue: null,
          doi: null,
          url: `https://id.loc.gov/authorities/subjects/${value}`,
          provider: "lcsh",
          scheme: "LCSH",
          authority_id: value,
          description: "LCSH authority ID via Wikidata P244"
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchProvider(
  env: Env,
  provider: ResearchProvider,
  topic: string,
  key: string,
  fetcher: ResearchFetch
): Promise<ProviderOutcome> {
  try {
    let json: unknown = null;
    let items: ResearchItem[] | null = null;
    try {
      json = await requestJson(fetcher, providerUrl(provider, topic));
    } catch (primary) {
      if (provider !== "lcsh") throw primary;
      const fallback = await lcshViaWikidata(fetcher, topic);
      if (!fallback.length) throw primary;
      items = fallback;
    }
    if (!items) items = transformProvider(provider, json);
    const saved = await cacheWrite(env, key, provider, topic, items);
    return { provider, items, fetchedAt: saved.fetchedAt, expiresAt: saved.expiresAt, state: "live", error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[research] ${provider} fetch failed: ${message}`);
    return { provider, items: [], fetchedAt: null, expiresAt: null, state: "error", error: message.slice(0, 160) };
  }
}

type WaitUntil = (promise: Promise<unknown>) => void;

function scheduleBackground(promise: Promise<unknown>, waitUntil?: WaitUntil): void {
  const safe = promise.catch(() => undefined);
  if (waitUntil) {
    try { waitUntil(safe); return; } catch { /* fall through */ }
  }
  void safe;
}

export async function collectResearch(
  env: Env,
  topic: string,
  opts: { force?: boolean } = {},
  waitUntil?: WaitUntil
): Promise<ResearchOutcomes> {
  const cleanTopic = topic.trim().slice(0, 120);
  const fetcher = resolveResearchFetcher(env);
  const now = Date.now();
  const outcomes = await Promise.all(RESEARCH_PROVIDERS.map(async (provider): Promise<ProviderOutcome> => {
    const key = researchCacheKey(provider, cleanTopic);
    const cached = await cacheRead(env, key);
    if (!cleanTopic) {
      return { provider, items: [], fetchedAt: null, expiresAt: null, state: "error", error: "empty_topic" };
    }
    if (cached && !opts.force) {
      const expiresMs = Date.parse(cached.expiresAt);
      const fetchedMs = Date.parse(cached.fetchedAt);
      const fresh = Number.isFinite(expiresMs) ? expiresMs > now : false;
      if (fresh) {
        // Fresh cache: serve it. Older than half its life → refresh quietly.
        if (Number.isFinite(fetchedMs) && now - fetchedMs > RESEARCH_REFRESH_AFTER_MS) {
          scheduleBackground(fetchProvider(env, provider, cleanTopic, key, fetcher), waitUntil);
        }
        return { provider, items: cached.items, fetchedAt: cached.fetchedAt, expiresAt: cached.expiresAt, state: "cache", error: null };
      }
      // Expired cache: serve stale immediately, refresh in the background.
      scheduleBackground(fetchProvider(env, provider, cleanTopic, key, fetcher), waitUntil);
      return { provider, items: cached.items, fetchedAt: cached.fetchedAt, expiresAt: cached.expiresAt, state: "stale", error: null };
    }
    const live = await fetchProvider(env, provider, cleanTopic, key, fetcher);
    if (live.state === "error" && cached) {
      // Retry failed but we still have a stored copy: keep showing it.
      return { provider, items: cached.items, fetchedAt: cached.fetchedAt, expiresAt: cached.expiresAt, state: "stale_error", error: live.error };
    }
    return live;
  }));
  const out = {} as ResearchOutcomes;
  for (const o of outcomes) out[o.provider] = o;
  return out;
}

// ---------------------------------------------------------------------------
// Similar topics from our own published snapshot (relations, tags, labels)
// ---------------------------------------------------------------------------

const STOP = new Set([
  "the", "and", "for", "with", "from", "that", "this", "into", "over", "under", "between", "about", "their", "which", "when", "where", "what",
  "les", "des", "une", "dans", "pour", "par", "sur", "avec", "entre", "est", "sont", "cette", "ces", "aux",
  "في", "من", "على", "عن", "إلى", "الى", "هو", "هي", "هذا", "هذه", "التي", "الذي", "بين", "أو", "او", "ثم", "مع", "كل", "عند", "ما", "لا"
]);

function tokensOf(text: string): string[] {
  return normalizeArabic(text)
    .split(/[^\p{L}\p{N}]+/u)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !STOP.has(w));
}

function conceptTitle(c: SnapshotConcept, lang: string): string {
  return labelIn(c, lang) || labelIn(c, "ar") || labelIn(c, "en") || c.page_title;
}

function conceptUrl(c: SnapshotConcept, langSuffix: string): string {
  return `${c.canonical_url || `/c/${c.public_id}`}${langSuffix}`;
}

function conceptTokens(c: SnapshotConcept): Set<string> {
  const out = new Set<string>();
  for (const l of c.labels ?? []) for (const t of tokensOf(l.text ?? "")) out.add(t);
  const def = (c.statements ?? []).find((st) => st.type === "definition");
  if (def) for (const t of tokensOf(def.text ?? "").slice(0, 12)) out.add(t);
  return out;
}

function conceptTagKeys(c: SnapshotConcept): string[] {
  const keys: string[] = [];
  for (const tg of c.tags ?? []) {
    const key = normalizeArabic(tg.text_normalized ?? tg.text ?? tg.label ?? "").trim();
    if (key) keys.push(key);
  }
  return keys;
}

function relationRank(type: string): number {
  if (type === "broader") return 0;
  if (type === "narrower") return 1;
  if (type === "related") return 2;
  return 3;
}

export function similarFromConcept(snapshot: Snapshot, concept: SnapshotConcept, lang: string, langSuffix: string, limit = 8): SimilarItem[] {
  const out: SimilarItem[] = [];
  const seen = new Set<string>([concept.public_id]);
  const byPublic = new Map(snapshot.concepts.map((c) => [c.public_id, c]));
  const push = (target: SnapshotConcept | undefined, kind: SimilarItem["reason_kind"], detail: string) => {
    if (!target || seen.has(target.public_id) || out.length >= limit) return;
    seen.add(target.public_id);
    out.push({ public_id: target.public_id, title: conceptTitle(target, lang), url: conceptUrl(target, langSuffix), reason_kind: kind, reason_detail: detail });
  };
  // 1) Direct relations from the snapshot.
  const relations = [...(concept.relations ?? [])].sort((a, b) => relationRank(a.type) - relationRank(b.type));
  for (const rel of relations) push(byPublic.get(rel.other_id), "relation", rel.type);
  if (out.length >= limit) return out;
  // 2) Concepts sharing at least one tag with this concept.
  const myTags = new Set(conceptTagKeys(concept));
  if (myTags.size) {
    const scored: Array<{ c: SnapshotConcept; overlap: number; tag: string }> = [];
    for (const other of snapshot.concepts) {
      if (seen.has(other.public_id)) continue;
      const shared = conceptTagKeys(other).filter((k) => myTags.has(k));
      if (shared.length) scored.push({ c: other, overlap: shared.length, tag: shared[0]! });
    }
    scored.sort((a, b) => b.overlap - a.overlap || a.c.public_id.localeCompare(b.c.public_id));
    for (const s of scored) push(s.c, "tag", s.tag);
  }
  if (out.length >= limit) return out;
  // 3) Label/definition word overlap over all languages.
  const mine = conceptTokens(concept);
  if (mine.size) {
    const scored: Array<{ c: SnapshotConcept; overlap: number }> = [];
    for (const other of snapshot.concepts) {
      if (seen.has(other.public_id)) continue;
      let overlap = 0;
      for (const t of conceptTokens(other)) if (mine.has(t)) overlap += 1;
      if (overlap > 0) scored.push({ c: other, overlap });
    }
    scored.sort((a, b) => b.overlap - a.overlap || a.c.public_id.localeCompare(b.c.public_id));
    for (const s of scored) push(s.c, "topic", "");
  }
  return out;
}

export function similarFromTag(snapshot: Snapshot, tagText: string, tagNormalized: string, lang: string, langSuffix: string, limit = 8): SimilarItem[] {
  const out: SimilarItem[] = [];
  const seen = new Set<string>();
  const byPublic = new Map(snapshot.concepts.map((c) => [c.public_id, c]));
  const tagId = snapshot.tags.find((tg) => (tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")) === tagNormalized)?.id;
  const ids = new Set<string>();
  if (tagId) for (const tc of snapshot.tag_concepts) if (tc.tag_id === tagId) ids.add(tc.public_id);
  for (const c of snapshot.concepts) {
    if (ids.has(c.public_id) || conceptTagKeys(c).includes(tagNormalized)) {
      if (seen.has(c.public_id)) continue;
      seen.add(c.public_id);
      out.push({ public_id: c.public_id, title: conceptTitle(c, lang), url: conceptUrl(c, langSuffix), reason_kind: "tag", reason_detail: tagText });
      if (out.length >= limit) break;
    }
  }
  // Fill with label-similar concepts if the tag has fewer than `limit` concepts.
  if (out.length < limit) {
    const tokens = new Set(tokensOf(tagText));
    const scored: Array<{ c: SnapshotConcept; overlap: number }> = [];
    for (const c of snapshot.concepts) {
      if (seen.has(c.public_id) || !tokens.size) continue;
      let overlap = 0;
      for (const t of conceptTokens(c)) if (tokens.has(t)) overlap += 1;
      if (overlap > 0) scored.push({ c, overlap });
    }
    scored.sort((a, b) => b.overlap - a.overlap || a.c.public_id.localeCompare(b.c.public_id));
    for (const s of scored) {
      if (seen.has(s.c.public_id)) continue;
      seen.add(s.c.public_id);
      const target = byPublic.get(s.c.public_id);
      if (!target) continue;
      out.push({ public_id: target.public_id, title: conceptTitle(target, lang), url: conceptUrl(target, langSuffix), reason_kind: "tag", reason_detail: tagText });
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function similarFromQuery(snapshot: Snapshot, query: string, lang: string, langSuffix: string, limit = 6): SimilarItem[] {
  const tokens = [...new Set(tokenizeQuestion(query).map((t) => normalizeArabic(t)))].filter((t) => t.length >= 3);
  if (!tokens.length) return [];
  const scored: Array<{ c: SnapshotConcept; overlap: number; hit: string }> = [];
  for (const c of snapshot.concepts) {
    const labelTexts = (c.labels ?? []).map((l) => normalizeArabic(l.text_normalized ?? l.text ?? ""));
    let overlap = 0;
    let hit = "";
    for (const tok of tokens) {
      if (labelTexts.some((t) => t.includes(tok))) {
        overlap += 1;
        if (!hit) hit = tok;
      }
    }
    if (overlap > 0) scored.push({ c, overlap, hit });
  }
  scored.sort((a, b) => b.overlap - a.overlap || a.c.public_id.localeCompare(b.c.public_id));
  return scored.slice(0, limit).map((s) => ({
    public_id: s.c.public_id,
    title: conceptTitle(s.c, lang),
    url: conceptUrl(s.c, langSuffix),
    reason_kind: "topic" as const,
    reason_detail: s.hit
  }));
}

// Topic used for the external open APIs: the English preferred label first
// (best recall in OpenAlex/Crossref/LCSH/Wikidata), then French, Arabic.
export function conceptSearchTopic(concept: SnapshotConcept): string {
  const pref = (lang: string) => (concept.labels ?? []).find((l) => l.type === "preferred" && l.lang === lang)?.text?.trim() ?? "";
  return pref("en") || pref("fr") || pref("ar") || concept.page_title || "";
}
