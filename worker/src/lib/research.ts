// Research external sources: OpenAlex, Crossref, OpenLibrary, DOAJ (Arabic
// journals in library & information science), Library of Congress catalog
// (id.loc.gov search, Arabic records), id.loc.gov LCSH and Wikidata. Free
// public endpoints only, no keys, no OCLC and no Dewey. Every provider
// payload is transformed once and cached in D1 (research_cache for the
// original five providers, research_cache_ext for DOAJ and LOC) for 7 days;
// expired rows are served stale while a background refresh runs via
// ctx.waitUntil. A missing row is fetched now. External requests for one
// search run one at a time (never in parallel).

import { normalizeArabic } from "./arabic";
import { tokenizeQuestion } from "./rag";
import { labelIn } from "./snapshot-read";
import type { Snapshot, SnapshotConcept } from "./snapshot";
import { resolveResearchFetcher, type ResearchFetch } from "./research-fake";
import type { Env } from "../types";

export const RESEARCH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// Fresh cache older than half its life is refreshed in the background.
export const RESEARCH_REFRESH_AFTER_MS = Math.floor(RESEARCH_TTL_MS / 2);
export const RESEARCH_FETCH_TIMEOUT_MS = 6000;
export const RESEARCH_CACHE_VERSION = "v2";
export const RESEARCH_USER_AGENT = "SALGateResearch/1.0 (+https://sal-gate-api.mohammedtarek882.workers.dev/research)";

export type ResearchProvider = "openalex" | "crossref" | "openlibrary" | "lcsh" | "wikidata" | "doaj" | "loc";
export const RESEARCH_PROVIDERS: ResearchProvider[] = ["openalex", "crossref", "openlibrary", "lcsh", "wikidata", "doaj", "loc"];

export type ResearchItemKind = "paper" | "book" | "thesis" | "classification";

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
  subjects?: string[];
  language?: string | null;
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

function doajUrl(query: string): string {
  return `https://doaj.org/api/search/articles/${encodeURIComponent(query)}?pageSize=10`;
}

function openlibraryUrl(query: string): string {
  return `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=6&fields=key,title,author_name,first_publish_year`;
}

function locUrl(query: string): string {
  return `https://id.loc.gov/search/?q=${encodeURIComponent(query)}&format=json`;
}

export function providerUrl(provider: ResearchProvider, topic: string): string {
  const q = encodeURIComponent(topic);
  switch (provider) {
    case "openalex":
      return `https://api.openalex.org/works?search=${q}&per-page=8&select=id,display_name,publication_year,doi,type,authorships,primary_location,language`;
    case "crossref":
      return `https://api.crossref.org/works?query=${q}&rows=8&select=DOI,title,author,issued,container-title,type,URL`;
    case "openlibrary":
      return openlibraryUrl(bibliographicQuery(topic));
    case "lcsh":
      return `https://id.loc.gov/authorities/subjects/suggest/?q=${q}&count=5`;
    case "wikidata": {
      const arabic = isArabicText(topic);
      const search = arabic ? wikidataQuery(topic) : topic;
      const language = arabic ? "ar" : "en";
      return `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(search)}&language=${language}&uselang=${language}&format=json&limit=5&origin=*`;
    }
    case "doaj":
      return doajUrl(doajQuery(topic));
    case "loc":
      return locUrl(bibliographicQuery(topic));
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
    const kind: ResearchItemKind = ["book", "monograph", "edited-book", "reference-book"].includes(type)
      ? "book"
      : ["dissertation", "thesis"].includes(type) ? "thesis" : "paper";
    const source = record(record(r.primary_location)?.source);
    items.push({
      kind,
      title,
      authors: cleanAuthors(arr(r.authorships).map((a) => record(a)?.author)),
      year: r.publication_year ? String(r.publication_year) : null,
      venue: str(source?.display_name) || null,
      doi,
      url,
      provider: "openalex",
      language: str(r.language) || null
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
    const kind: ResearchItemKind = ["book", "monograph", "edited-book", "book-set"].includes(type)
      ? "book"
      : ["dissertation", "thesis"].includes(type) ? "thesis" : "paper";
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
    const display = record(r.display);
    const displayLabel = record(display?.label);
    const displayDescription = record(display?.description);
    const title = str(r.label) || str(displayLabel?.value);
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
      description: str(r.description) || str(displayDescription?.value) || null,
      language: str(r.lang) || str(displayLabel?.language) || null
    });
  }
  return items;
}

export function transformDoaj(json: unknown): ResearchItem[] {
  const items: ResearchItem[] = [];
  for (const raw of arr(record(json)?.results)) {
    const result = record(raw);
    const b = record(result?.bibjson);
    if (!b) continue;
    const title = str(b.title);
    if (!title) continue;
    const identifiers = arr(b.identifier);
    let doi: string | null = null;
    for (const entry of identifiers) {
      const ident = record(entry);
      if (str(ident?.type).toLowerCase() === "doi") {
        const value = str(ident?.id).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
        if (value) { doi = value; break; }
      }
    }
    let linkUrl = "";
    for (const entry of arr(b.link)) {
      const link = record(entry);
      const url = str(link?.url);
      if (/^https?:\/\//i.test(url)) { linkUrl = url; break; }
    }
    const doajId = str(result?.id);
    const url = doi ? `https://doi.org/${doi}` : linkUrl || (doajId ? `https://doaj.org/article/${doajId}` : "");
    if (!url) continue;
    const journal = record(b.journal);
    const authors: string[] = [];
    for (const entry of arr(b.author)) {
      const author = record(entry);
      const name = str(author?.name);
      if (name && !authors.includes(name)) authors.push(name);
      if (authors.length >= 4) break;
    }
    const subjects = [
      ...arr(b.keywords).map(str),
      ...arr(b.subject).map((entry) => str(record(entry)?.term) || str(entry)),
    ].filter((value, index, all) => Boolean(value) && all.indexOf(value) === index);
    const languages = arr(journal?.language).map(str).filter(Boolean);
    items.push({
      kind: "paper",
      title,
      authors,
      year: str(b.year) || null,
      venue: str(journal?.title) || null,
      doi,
      url,
      provider: "doaj",
      subjects: subjects.slice(0, 12),
      language: languages.length ? languages.join(", ") : null,
    });
  }
  return items;
}

function findLocEntries(node: unknown, out: unknown[][] = []): unknown[][] {
  if (!Array.isArray(node)) return out;
  if (node[0] === "atom:entry") out.push(node as unknown[]);
  for (const child of node) if (Array.isArray(child)) findLocEntries(child, out);
  return out;
}

function locChild(entry: unknown[], tag: string): unknown[] | null {
  for (let i = 2; i < entry.length; i += 1) {
    const child = entry[i];
    if (Array.isArray(child) && child[0] === tag) return child;
  }
  return null;
}

export function transformLoc(json: unknown): ResearchItem[] {
  const items: ResearchItem[] = [];
  for (const entry of findLocEntries(json)) {
    const titleNode = locChild(entry, "atom:title");
    const title = str(titleNode?.[2]);
    if (!title) continue;
    let href = "";
    for (let i = 2; i < entry.length; i += 1) {
      const child = entry[i];
      if (!Array.isArray(child) || child[0] !== "atom:link") continue;
      const attrs = record(child[1]);
      const candidate = str(attrs?.href);
      if (str(attrs?.rel) === "alternate" && candidate && !str(attrs?.type)) { href = candidate; break; }
    }
    if (!href) continue;
    const url = href.replace(/^http:\/\//i, "https://");
    const trailingYear = /(?:^|[^\d])((?:18|19|20)\d{2})(?:,\s*\d{4})?\s*$/.exec(title)?.[1] ?? null;
    const created = str(locChild(entry, "dcterms:created")?.[2]);
    const year = trailingYear ?? (/^\d{4}/.test(created) ? created.slice(0, 4) : null);
    items.push({
      kind: "book",
      title,
      authors: [],
      year,
      venue: "Library of Congress",
      doi: null,
      url,
      provider: "loc",
      language: isArabicText(title) ? "ar" : null,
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
    case "doaj": return transformDoaj(json);
    case "loc": return transformLoc(json);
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

const EXT_CACHE_PROVIDERS = new Set<ResearchProvider>(["doaj", "loc"]);

function cacheTable(provider: ResearchProvider): "research_cache" | "research_cache_ext" {
  return EXT_CACHE_PROVIDERS.has(provider) ? "research_cache_ext" : "research_cache";
}

async function cacheRead(env: Env, key: string, provider: ResearchProvider): Promise<CachedRow | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      `SELECT payload_json, fetched_at, expires_at FROM ${cacheTable(provider)} WHERE cache_key = ?`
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
        `INSERT INTO ${cacheTable(provider)} (cache_key, provider, query, payload_json, fetched_at, expires_at, updated_at)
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
    const temporary = res.status === 429 || res.status >= 500;
    if (temporary && attempt < 2) {
      if (res.status === 429 && Number.isFinite(retryAfterSec) && retryAfterSec >= 1 && retryAfterSec <= 5) {
        // Short rate-limit window: wait it out and retry once.
        await new Promise((resolve) => setTimeout(resolve, retryAfterSec * 1000));
        continue;
      }
      // Long daily/shared-IP windows (e.g. OpenAlex) are not retried: one 429
      // is enough to set the D1 cooldown and stop spending requests on it.
      if (res.status === 429) break;
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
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
    const arabic = isArabicText(topic);
    const language = arabic ? "ar" : "en";
    const searchTerm = arabic ? wikidataQuery(topic) : topic;
    const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(searchTerm)}&language=${language}&uselang=${language}&format=json&limit=5&origin=*`;
    const search = record(await requestJson(fetcher, searchUrl));
    const ids = arr(search?.search).map((r) => str(record(r)?.id)).filter((id) => /^Q\d+$/.test(id)).slice(0, 5);
    if (!ids.length) return [];
    const entitiesUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join("|")}&props=claims|labels&languages=${language}|en|ar&format=json&origin=*`;
    const data = record(await requestJson(fetcher, entitiesUrl));
    const entities = record(data?.entities);
    const items: ResearchItem[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
      const entity = record(entities?.[id]);
      if (!entity) continue;
      const labels = record(entity.labels);
      const label = str(record(labels?.[language])?.value) || str(record(labels?.ar)?.value) || str(record(labels?.en)?.value) || str(labels?.[language]) || str(labels?.en);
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
          description: "LCSH authority ID via Wikidata P244",
          language: language
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

// Provider cooldown (research_provider_cooldown): after an HTTP 429 the
// provider is skipped locally until the cooldown ends, so the Worker stops
// spending subrequests on a quota that is already exhausted. The provider
// returns automatically once the cooldown time passes (OpenAlex resets its
// free daily budget at 00:00 UTC; Retry-After is honoured when provided).
async function getCooldown(env: Env, provider: string): Promise<string | null> {
  try {
    const row = await env.DB.prepare("SELECT cooldown_until FROM research_provider_cooldown WHERE provider = ?").bind(provider).first<{ cooldown_until: string }>();
    if (!row) return null;
    return Date.parse(row.cooldown_until) > Date.now() ? row.cooldown_until : null;
  } catch { return null; }
}

async function setCooldown(env: Env, provider: string, until: string, reason: string): Promise<void> {
  try {
    const now = new Date().toISOString();
    await env.DB.prepare("INSERT INTO research_provider_cooldown (provider, cooldown_until, reason, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(provider) DO UPDATE SET cooldown_until = excluded.cooldown_until, reason = excluded.reason, updated_at = excluded.updated_at")
      .bind(provider, until, reason.slice(0, 200), now).run();
  } catch { /* table missing: behave as before (no cooldown) */ }
}

async function clearCooldown(env: Env, provider: string): Promise<void> {
  try { await env.DB.prepare("DELETE FROM research_provider_cooldown WHERE provider = ?").bind(provider).run(); } catch { /* ignore */ }
}

function cooldownUntilFromError(message: string): string {
  const match = /retry-after=([^\s,;]+)/i.exec(message);
  const raw = match?.[1] ?? "";
  const sec = /^\d+$/.test(raw) ? Number.parseInt(raw, 10) : NaN;
  if (Number.isFinite(sec) && sec >= 1 && sec <= 7 * 24 * 60 * 60) return new Date(Date.now() + sec * 1000).toISOString();
  // Retry-After can also be an HTTP date (e.g. OpenAlex quota reset).
  if (raw) {
    const at = Date.parse(raw);
    if (Number.isFinite(at) && at > Date.now()) return new Date(at).toISOString();
  }
  // OpenAlex resets its free daily budget at 00:00 UTC. Return at the first
  // renewal moment (not later) and always at least one short retry window.
  const now = new Date();
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  const fallback = Math.min(nextMidnight, Date.now() + 24 * 60 * 60 * 1000);
  return new Date(Math.max(fallback, Date.now() + 5 * 1000)).toISOString();
}

async function fetchProvider(
  env: Env,
  provider: ResearchProvider,
  topic: string,
  key: string,
  fetcher: ResearchFetch
): Promise<ProviderOutcome> {
  // Active cooldown: no external request is made.
  const cooling = await getCooldown(env, provider);
  if (cooling) {
    return { provider, items: [], fetchedAt: null, expiresAt: null, state: "error", error: `HTTP 429 cooldown_until=${cooling}` };
  }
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
    // Arabic / bibliographic recall fallback: one extra sequential request
    // when the combined query is empty. Still never concurrent with others.
    if (!items.length && provider === "doaj") {
      const alt = doajFallbackQuery(topic);
      if (alt) {
        try {
          items = transformDoaj(await requestJson(fetcher, doajUrl(alt)));
        } catch { /* keep the empty primary result */ }
      }
    } else if (!items.length && isArabicText(topic) && (provider === "openlibrary" || provider === "loc")) {
      const terms = rawQueryTerms(topic);
      if (terms.length > 1) {
        try {
          const altUrl = provider === "openlibrary" ? openlibraryUrl(terms[0]!) : locUrl(terms[0]!);
          items = transformProvider(provider, await requestJson(fetcher, altUrl));
        } catch { /* keep the empty primary result */ }
      }
    }
    items = rankResearchItems(topic, items);
    const saved = await cacheWrite(env, key, provider, topic, items);
    if (provider === "openalex") await clearCooldown(env, provider);
    return { provider, items, fetchedAt: saved.fetchedAt, expiresAt: saved.expiresAt, state: "live", error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[research] ${provider} fetch failed: ${message}`);
    if (provider === "openalex" && /HTTP 429/i.test(message)) {
      await setCooldown(env, provider, cooldownUntilFromError(message), message);
    }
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
  opts: { force?: boolean; providers?: ResearchProvider[] } = {},
  waitUntil?: WaitUntil
): Promise<ResearchOutcomes> {
  const cleanTopic = topic.trim().slice(0, 120);
  const targets = opts.providers && opts.providers.length ? opts.providers : RESEARCH_PROVIDERS;
  const out = {} as ResearchOutcomes;
  if (!cleanTopic) {
    for (const provider of targets) {
      out[provider] = { provider, items: [], fetchedAt: null, expiresAt: null, state: "error", error: "empty_topic" };
    }
    return out;
  }
  const fetcher = resolveResearchFetcher(env);
  const now = Date.now();
  // D1 cache reads are local (not external) and can run together.
  const cachedRows = await Promise.all(targets.map(async (provider) => {
    const key = researchCacheKey(provider, cleanTopic);
    const cached = await cacheRead(env, key, provider);
    return { provider, key, cached };
  }));
  // External requests for one search run strictly one at a time: live
  // fetches and background refreshes share one sequential chain.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = chain.then(fn, fn);
    chain = next.then(() => undefined, () => undefined);
    return next;
  };
  const liveQueue: Array<{ provider: ResearchProvider; key: string; cached: CachedRow | null }> = [];
  const backgroundQueue: Array<{ provider: ResearchProvider; key: string }> = [];
  for (const { provider, key, cached } of cachedRows) {
    if (cached && !opts.force) {
      const expiresMs = Date.parse(cached.expiresAt);
      const fetchedMs = Date.parse(cached.fetchedAt);
      const fresh = Number.isFinite(expiresMs) ? expiresMs > now : false;
      if (fresh) {
        if (Number.isFinite(fetchedMs) && now - fetchedMs > RESEARCH_REFRESH_AFTER_MS) {
          backgroundQueue.push({ provider, key });
        }
        out[provider] = { provider, items: cached.items, fetchedAt: cached.fetchedAt, expiresAt: cached.expiresAt, state: "cache", error: null };
      } else {
        backgroundQueue.push({ provider, key });
        out[provider] = { provider, items: cached.items, fetchedAt: cached.fetchedAt, expiresAt: cached.expiresAt, state: "stale", error: null };
      }
      continue;
    }
    liveQueue.push({ provider, key, cached });
  }
  for (const { provider, key, cached } of liveQueue) {
    const live = await serial(() => fetchProvider(env, provider, cleanTopic, key, fetcher));
    if (live.state === "error" && cached) {
      out[provider] = { provider, items: cached.items, fetchedAt: cached.fetchedAt, expiresAt: cached.expiresAt, state: "stale_error", error: live.error };
    } else {
      out[provider] = live;
    }
  }
  for (const { provider, key } of backgroundQueue) {
    scheduleBackground(serial(() => fetchProvider(env, provider, cleanTopic, key, fetcher)), waitUntil);
  }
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

const RESEARCH_STOP = new Set([
  ...STOP,
  ...["في", "من", "على", "عن", "الى", "إلى", "الي", "التي", "الذي", "بين", "حول", "خلال", "عند", "مع", "او", "أو", "ثم", "ال", "وال", "بال", "لل", "عن", "هذه", "هذا", "ذلك", "تلك", "the", "and", "for", "with", "from", "that", "this", "into", "over", "under", "between", "about", "their", "which", "when", "where", "what", "les", "des", "une", "dans", "pour", "par", "sur", "avec", "entre", "est", "sont", "cette", "ces", "aux"].map((w) => normalizeArabic(w)),
]);

export function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function stripArabicPrefix(token: string): string {
  let t = token;
  if (t.length > 4 && (t.startsWith("و") || t.startsWith("ف")) && t.slice(1).startsWith("ال")) t = t.slice(1);
  if (t.length > 3 && t.startsWith("ال")) t = t.slice(2);
  return t;
}

// Arabic-aware normalization for matching: hamza/alef, ta marbuta, ya,
// diacritics, digits and the definite article (ال) are folded.
export function normalizeResearchText(text: string): string {
  return normalizeArabic(text)
    .split(/[^\p{L}\p{N}]+/u)
    .map(stripArabicPrefix)
    .filter(Boolean)
    .join(" ");
}

function rawQueryTerms(topic: string): string[] {
  const out: string[] = [];
  for (const raw of topic.normalize("NFC").split(/[^\p{L}\p{N}]+/u)) {
    let token = raw.trim();
    if (!token) continue;
    const norm = normalizeArabic(token);
    if (norm.length < 3 || RESEARCH_STOP.has(norm)) continue;
    if (isArabicText(token) && token.length > 4 && (token.startsWith("و") || token.startsWith("ف")) && token.slice(1).startsWith("ال")) {
      token = token.slice(1);
    }
    if (!out.includes(token)) out.push(token);
  }
  return out;
}

function cleanQueryToken(token: string): string {
  return token.replace(/[^\p{L}\p{N}]/gu, "");
}

function doajQuery(topic: string): string {
  const terms = rawQueryTerms(topic).map(cleanQueryToken).filter(Boolean).slice(0, 6);
  if (!terms.length) return `bibjson.title:${cleanQueryToken(topic) || topic}`;
  return terms.map((term) => `bibjson.title:${term}`).join(" AND ");
}

function doajFallbackQuery(topic: string): string {
  const terms = rawQueryTerms(topic).map(cleanQueryToken).filter(Boolean).slice(0, 5);
  if (!terms.length) return "";
  return terms.map((term) => `(bibjson.title:${term} OR bibjson.keywords:${term})`).join(" OR ");
}

function bibliographicQuery(topic: string): string {
  if (!isArabicText(topic)) return topic;
  const terms = rawQueryTerms(topic);
  if (terms.length <= 1) return terms[0] ?? topic;
  return `${terms[0]} ${terms[terms.length - 1]}`;
}

function wikidataQuery(topic: string): string {
  if (!isArabicText(topic)) return topic;
  const terms = rawQueryTerms(topic);
  return terms[terms.length - 1] ?? topic;
}

export function researchTerms(topic: string): string[] {
  return [...new Set(normalizeResearchText(topic).split(" ").filter((t) => t.length >= 3 && !RESEARCH_STOP.has(t)))];
}

function fieldTokens(values: Array<string | null | undefined>): Set<string> {
  const out = new Set<string>();
  for (const value of values) {
    if (!value) continue;
    for (const token of normalizeResearchText(value).split(" ")) {
      if (token.length >= 2) out.add(token);
    }
  }
  return out;
}

function matchesTerms(tokens: Set<string>, terms: string[]): number {
  let count = 0;
  for (const term of terms) {
    for (const token of tokens) {
      if (token === term || token.includes(term) || term.includes(token)) { count += 1; break; }
    }
  }
  return count;
}

// Relevance from titles, subject headings/keywords, authors and bibliographic
// fields, using the simple Arabic normalization above.
export function scoreResearchItem(topic: string, item: ResearchItem): number {
  const terms = researchTerms(topic);
  if (!terms.length) return 0;
  const title = fieldTokens([item.title]);
  const subjects = fieldTokens(item.subjects ?? []);
  const authors = fieldTokens(item.authors);
  const other = fieldTokens([item.venue, item.description]);
  return matchesTerms(title, terms) * 4 + matchesTerms(subjects, terms) * 3 + matchesTerms(authors, terms) * 2 + matchesTerms(other, terms);
}

export function rankResearchItems(topic: string, items: ResearchItem[]): ResearchItem[] {
  if (!isArabicText(topic)) return items;
  const scored = items.map((item) => ({ item, score: scoreResearchItem(topic, item) }));
  const hasMatch = scored.some((entry) => entry.score > 0);
  const kept = hasMatch ? scored.filter((entry) => entry.score > 0) : scored;
  kept.sort((left, right) =>
    right.score - left.score ||
    (Number(right.item.year ?? 0) - Number(left.item.year ?? 0)) ||
    left.item.title.localeCompare(right.item.title)
  );
  return kept.map((entry) => entry.item);
}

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
