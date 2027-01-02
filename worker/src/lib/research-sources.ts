// Verified research sources for the Hypatia research workspace.
//
// The registry below is the output of scripts/test-research-sources.mjs
// (docs/research-sources.json): only sources that passed the 5 checks are
// exposed. Sources without a machine API are listed separately as external
// search links (bottom of the page, never mixed with fetched records).
// Failed sources (ScientiGate, IASJ, Shamaa search, EULC, Bibliotheca
// Alexandrina OPAC) are intentionally absent.
//
// Free public endpoints only, no keys. Existing providers (OpenAlex, Crossref,
// DOAJ, Open Library) reuse collectResearch + D1 research_cache; the added
// providers use research_sources_cache (7 days). Fetches run one at a time and
// fit inside the Worker subrequest budget.

import { collectResearch, isArabicText, normalizeResearchText, type ResearchItem } from "./research";
import { resolveResearchFetcher } from "./research-fake";
import { normalizeArabic } from "./arabic";
import type { Env } from "../types";
import { isTopicRelevant } from "./research-topic";

export const WORKSPACE_CACHE_VERSION = "ws1";
export const WORKSPACE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const WORKSPACE_TIMEOUT_MS = 5000;
export const WORKSPACE_USER_AGENT = "Mozilla/5.0 (compatible; SALGateResearch/1.0; +https://sal-gate-api.mohammedtarek882.workers.dev/research)";

export type WorkType = "article" | "book" | "thesis" | "other";
export type WorkLanguage = "ar" | "en" | "fr" | "other";
export type WorkAccess = "open" | "metadata_only" | "unknown";

export interface Work {
  key: string;
  title: string;
  authors: string[];
  year: string | null;
  venue: string | null;
  type: WorkType;
  doi: string | null;
  handle: string | null;
  record_url: string;
  fulltext_url: string | null;
  language: WorkLanguage;
  access: WorkAccess;
  source: string;
  source_label: string;
  abstract?: string | null;
}

export interface ProviderRun {
  id: string;
  label: string;
  state: "live" | "cache" | "stale" | "stale_error" | "error" | "skipped";
  count: number;
  fetched_at: string | null;
  error?: string | null;
}

// --- Registry (must match docs/research-sources.json) ----------------------
export const LEGACY_LITERATURE_PROVIDERS = ["openalex", "crossref", "doaj", "openlibrary"] as const;

export interface AddedProvider { id: string; label: string; base?: string; arabic: boolean; note: string }
export const ADDED_PROVIDERS: AddedProvider[] = [
  { id: "openaire", label: "OpenAIRE", arabic: true, note: "api.openaire.eu — free public API" },
  { id: "qspace", label: "QSpace — Qatar University", base: "https://qspace.qu.edu.qa", arabic: true, note: "DSpace 7 REST" },
  { id: "ust", label: "UST Yemen Repository", base: "https://repository.ust.edu.ye", arabic: true, note: "DSpace 7 REST" },
  { id: "toubkal", label: "Toubkal — IMIST Morocco", base: "https://toubkal.imist.ma", arabic: true, note: "DSpace 7 REST" },
  { id: "najah", label: "An-Najah Repository", base: "https://repository.najah.edu", arabic: true, note: "DSpace 7 REST" },
  { id: "aub", label: "AUB ScholarWorks", base: "https://scholarworks.aub.edu.lb", arabic: true, note: "DSpace 7 REST" },
  { id: "tlemcen", label: "Tlemcen DSpace", base: "https://dspace.univ-tlemcen.dz", arabic: true, note: "DSpace 7 REST" },
  { id: "batna", label: "Batna DSpace", base: "https://dspace.univ-batna.dz", arabic: true, note: "DSpace 7 REST" },
  { id: "annaba", label: "Annaba DSpace", base: "https://dspace.univ-annaba.dz", arabic: true, note: "DSpace 7 REST" },
  { id: "chlef", label: "Chlef DSpace", base: "https://dspace.univ-chlef.dz", arabic: true, note: "DSpace 7 REST" },
  { id: "tiaret", label: "Tiaret DSpace", base: "https://dspace.univ-tiaret.dz", arabic: true, note: "DSpace 7 REST" },
  { id: "sba", label: "SBA DSpace — Sidi Bel Abbès", base: "https://dspace.univ-sba.dz", arabic: true, note: "DSpace 7 REST" },
  { id: "setif2", label: "Setif2 DSpace — Sétif 2", base: "https://dspace.univ-setif2.dz", arabic: true, note: "DSpace 7 REST" },
  { id: "boumerdes", label: "Boumerdes DSpace", base: "https://dspace.univ-boumerdes.dz", arabic: true, note: "DSpace 7 REST" },
  { id: "adu", label: "Abu Dhabi University Repository", base: "https://repository.adu.ac.ae", arabic: true, note: "DSpace 7 REST" },
  { id: "ndltd", label: "NDLTD Union Catalog", arabic: true, note: "search.ndltd.org API" },
  { id: "archive", label: "Internet Archive", arabic: true, note: "archive.org advancedsearch" },
  { id: "thesesfr", label: "theses.fr", arabic: false, note: "French theses; English fallback works, no Arabic records" }
];

export const PROVIDER_LABELS: Record<string, string> = {
  openalex: "OpenAlex",
  crossref: "Crossref",
  doaj: "DOAJ",
  openlibrary: "Open Library",
  openaire: "OpenAIRE",
  qspace: "QSpace — Qatar University",
  ust: "UST Yemen Repository",
  toubkal: "Toubkal — IMIST Morocco",
  najah: "An-Najah Repository",
  aub: "AUB ScholarWorks",
  tlemcen: "Tlemcen DSpace",
  batna: "Batna DSpace",
  annaba: "Annaba DSpace",
  chlef: "Chlef DSpace",
  tiaret: "Tiaret DSpace",
  sba: "SBA DSpace — Sidi Bel Abbès",
  setif2: "Setif2 DSpace — Sétif 2",
  boumerdes: "Boumerdes DSpace",
  adu: "Abu Dhabi University Repository",
  ndltd: "NDLTD Union Catalog",
  archive: "Internet Archive",
  thesesfr: "theses.fr"
};

// Sources without a machine endpoint: browser search links only, shown at the
// very bottom in their own section. Only entries that passed reachability
// tests are listed here.
export interface ExternalSource { id: string; label: string; arabic: boolean; url: (q: string) => string }
export const EXTERNAL_SOURCES: ExternalSource[] = [
  { id: "al-idrisi", label: "Al-Idrisi", arabic: true, url: (q) => `https://academicssearchengine.com/en/?ald_q=${encodeURIComponent(q)}&ald_src=t` },
  { id: "theses-algerie", label: "Thèses-Algérie", arabic: true, url: (q) => `https://theses-algerie.com/?q=${encodeURIComponent(q)}` },
  { id: "asjp", label: "ASJP", arabic: true, url: () => "https://asjp.cerist.dz/en/advancedResearch" },
  { id: "zagazig", label: "Zagazig University", arabic: true, url: () => "https://publications.zu.edu.eg/" },
  { id: "aco", label: "Arabic Collections Online", arabic: false, url: (q) => `https://aco.dlib.nyu.edu/search?search_api_fulltext=${encodeURIComponent(q)}` },
  { id: "doab", label: "DOAB", arabic: false, url: (q) => `https://doabooks.org/search?q=${encodeURIComponent(q)}` }
];

export const ALL_LITERATURE_PROVIDERS = [...LEGACY_LITERATURE_PROVIDERS, ...ADDED_PROVIDERS.map((p) => p.id)];

// --- Helpers ---------------------------------------------------------------
function str(v: unknown): string { return typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : ""; }
function rec(v: unknown): Record<string, unknown> { return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {}; }
function arr(v: unknown): unknown[] { return Array.isArray(v) ? v : []; }
function one(v: unknown): unknown { return Array.isArray(v) ? v[0] : v; }

export function normalizeWorkLanguage(raw: unknown, title: string): WorkLanguage {
  if (isArabicText(title)) return "ar";
  const r = str(raw).toLowerCase();
  const first = r.split(/[,;/|\s]+/).filter(Boolean)[0] ?? "";
  // A DOAJ journal-language code can be "ar" while the article title itself is
  // English; count a record as Arabic only when its title is actually Arabic.
  if (/^(ar|ara|arabic|العربية|arabe)$/.test(first)) return /[A-Za-z]/.test(title) ? "en" : "ar";
  if (/^(en|eng|english|anglais)$/.test(first)) return "en";
  if (/^(fr|fra|fre|french|français|francais)$/.test(first)) return "fr";
  if (!first) return /[A-Za-z]/.test(title) ? "en" : "other";
  return "other";
}

export function workKey(w: Pick<Work, "doi" | "handle" | "title" | "year" | "authors">): string {
  const basis = w.doi ? `doi:${w.doi.toLowerCase()}` : w.handle ? `hdl:${w.handle.toLowerCase()}` : `t:${normalizeResearchText(w.title)}|${w.year ?? ""}|${normalizeArabic(w.authors[0] ?? "")}`;
  let h = 2166136261;
  for (let i = 0; i < basis.length; i++) { h ^= basis.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `w${(h >>> 0).toString(36)}`;
}

function cleanDoi(raw: unknown): string | null {
  const v = str(raw).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").trim();
  return /^10\.\d{4,9}\/\S+$/.test(v) ? v : null;
}
function cleanHandle(raw: unknown): string | null {
  const v = str(raw).replace(/^https?:\/\/[^/]+\/handle\//i, "").trim();
  return /^\d+\/\d+$/.test(v) ? v : null;
}
function limitAuthors(list: unknown[], max = 6): string[] {
  const out: string[] = [];
  for (const a of list) {
    const v = str(a);
    if (v && !out.includes(v)) out.push(v);
    if (out.length >= max) break;
  }
  return out;
}
function trunc(text: string, max = 1200): string | null {
  const t = text.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
}
function workType(raw: string): WorkType {
  const t = raw.toLowerCase();
  if (/thesis|dissertation|doctoral|master|thèse|these/.test(t)) return "thesis";
  if (/book|monograph|texte|text/.test(t)) return "book";
  if (/article|paper|journal|publication|review|research/.test(t)) return "article";
  return "other";
}
function sourceLabel(id: string): string { return PROVIDER_LABELS[id] ?? id; }

// --- Provider URLs & transforms (pure) -------------------------------------
export function addedProviderUrl(id: string, query: string): string {
  const q = encodeURIComponent(query);
  const p = ADDED_PROVIDERS.find((x) => x.id === id);
  switch (id) {
    case "openaire": return `https://api.openaire.eu/search/publications?keywords=${q}&size=10&format=json`;
    case "ndltd": return `https://search.ndltd.org/api/search?q=${q}&page_size=10`;
    case "archive": {
      const ar = /[\u0600-\u06FF]/.test(query);
      const full = ar ? `${query} AND mediatype:texts AND (language:Arabic OR language:ara OR language:ar)` : query;
      return `https://archive.org/advancedsearch.php?q=${encodeURIComponent(full)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year&fl[]=language&fl[]=mediatype&fl[]=description&rows=20&output=json`;
    }
    case "thesesfr": return `https://theses.fr/api/v1/theses/recherche/?q=${q}&nombre=6`;
    default: return `${p?.base ?? ""}/server/api/discover/search/objects?query=${q}&size=10`;
  }
}

export function transformOpenAire(json: unknown, source: string, query: string): Work[] {
  const results = rec(rec(rec(json).response).results).result;
  const list = Array.isArray(results) ? results : results ? [results] : [];
  const out: Work[] = [];
  for (const raw of list) {
    const res = rec(rec(rec(rec(raw).metadata)["oaf:entity"])["oaf:result"]);
    const title = str(rec(one(res.title))["$"]) || str(one(res.title));
    if (!title) continue;
    const doiVal = arr(res.pid).filter((p) => str(rec(p)["@classid"]) === "doi").map((p) => str(rec(p)["$"]))[0] ?? "";
    const doi = cleanDoi(doiVal);
    const children = arr(rec(res.children).instance).map((x) => rec(x));
    const web = children.flatMap((c) => arr(c.webresource)).map((w) => str(rec(rec(w).url)["$"]) || str(rec(w).url)).find((u) => /^https?:\/\//.test(u)) ?? null;
    const objId = str(rec(rec(raw).header)["dri:objIdentifier"]?.["$" as never]) || str(rec(rec(raw).header)["dri:objIdentifier"]) || "";
    const recordUrl = doi ? `https://doi.org/${doi}` : web || `https://explore.openaire.eu/search/publication?articleId=${encodeURIComponent(objId || title)}`;
    const authors = limitAuthors(arr(res.creator).map((c) => str(rec(c)["@name"]) || str(rec(c)["$"]) || str(c)));
    const accessRaw = str(rec(res.bestaccessright)["@classname"]).toLowerCase();
    const abstract = trunc(str(rec(res.description)["$"]) || str(one(res.description)));
    const language = normalizeWorkLanguage(str(rec(one(res.language))["$"]) || str(one(res.language)), title);
    const type = workType(str(rec(res.resulttype)["@classname"]) + " " + str(res.resourcetype?.["@classname" as never]));
    const rawYear = str(rec(res.dateofacceptance)["$"]) || str(one(res.dateofacceptance));
    const ym = rawYear.match(/^(\d{4})/);
    out.push({
      key: "", title, authors, year: ym ? ym[1]! : null,
      venue: str(rec(res.publisher)["$"]) || str(one(res.publisher)) || null, type,
      doi, handle: null, record_url: recordUrl, fulltext_url: web, language,
      access: accessRaw.includes("open") || Boolean(web) ? "open" : "metadata_only",
      source, source_label: sourceLabel(source), abstract
    });
  }
  return out.map((w) => ({
    ...w,
    year: w.year ? w.year.slice(0, 4) : null,
    key: workKey(w)
  }));
}

export function transformDspace(json: unknown, source: string, base: string): Work[] {
  const sr = rec(rec(rec(json)._embedded).searchResult);
  const objs = arr(rec(sr._embedded).objects).map((o) => rec(rec(rec(o)._embedded).indexableObject));
  const out: Work[] = [];
  for (const o of objs) {
    const md = rec(o.metadata);
    const vals = (k: string) => arr(md[k]).map((x) => str(rec(x).value)).filter(Boolean);
    const title = str(o.name) || vals("dc.title")[0] || "";
    if (!title) continue;
    const handle = cleanHandle(o.handle);
    const uuid = str(o.uuid);
    const recordUrl = handle ? `${base}/handle/${handle}` : `${base}/server/api/core/items/${uuid}`;
    const issued = (vals("dc.date.issued")[0] || vals("dc.date.accessioned")[0] || "").slice(0, 4) || null;
    const doiRaw = vals("dc.identifier.doi")[0] || vals("dc.identifier.uri").find((u) => /doi\.org\//i.test(u)) || "";
    const w: Work = {
      key: "", title,
      authors: limitAuthors([...vals("dc.contributor.author"), ...vals("dc.creator"), ...vals("dc.contributor.advisor")]),
      year: issued,
      venue: vals("dc.publisher")[0] || vals("dc.contributor.department")[0] || base.replace(/^https?:\/\//, ""),
      type: workType(vals("dc.type")[0] || ""),
      doi: cleanDoi(doiRaw), handle,
      record_url: recordUrl, fulltext_url: vals("dc.identifier.uri").find((u) => /^https?:\/\//.test(u) && u !== recordUrl) ?? null,
      language: normalizeWorkLanguage(vals("dc.language")[0], title),
      access: "open", source, source_label: sourceLabel(source),
      abstract: trunc(vals("dc.description.abstract")[0] || "")
    };
    out.push({ ...w, key: workKey(w) });
  }
  return out;
}

export function transformNdltd(json: unknown, source: string): Work[] {
  const out: Work[] = [];
  for (const raw of arr(rec(json).items)) {
    const r = rec(raw);
    const title = str(r.title);
    if (!title) continue;
    const itemUrl = str(r.item_url);
    const sourceUrl = str(r.source_url);
    const recordUrl = /^https?:\/\//.test(sourceUrl) ? sourceUrl : /^https?:\/\//.test(itemUrl) ? itemUrl : itemUrl ? `https://search.ndltd.org${itemUrl}` : `https://search.ndltd.org/search.php?q=${encodeURIComponent(title)}`;
    const doi = cleanDoi(r.doi) ?? cleanDoi(arr(r.links).map((l) => str(rec(l).url) || str(l)).find((u) => /doi\.org\//i.test(u)));
    const w: Work = {
      key: "", title,
      authors: limitAuthors(arr(r.creators).map((c) => str(c))),
      year: str(r.year).slice(0, 4) || null,
      venue: str(r.institution) || str(r.repo_id) || null,
      type: "thesis", doi, handle: cleanHandle(itemUrl),
      record_url: recordUrl, fulltext_url: null,
      language: normalizeWorkLanguage(arr(r.languages).map(str)[0], title),
      access: str(r.oai_identifier) ? "open" : "metadata_only",
      source, source_label: sourceLabel(source), abstract: trunc(str(r.description))
    };
    out.push({ ...w, key: workKey(w) });
  }
  return out;
}

export function transformArchive(json: unknown, source: string): Work[] {
  const docs = arr(rec(rec(json).response).docs);
  const out: Work[] = [];
  for (const raw of docs) {
    const d = rec(raw);
    const title = str(d.title);
    const identifier = str(d.identifier);
    if (!title || !identifier) continue;
    const w: Work = {
      key: "", title,
      authors: limitAuthors(Array.isArray(d.creator) ? d.creator.map(str) : [str(d.creator)]),
      year: str(d.year).slice(0, 4) || null,
      venue: "Internet Archive",
      type: workType(str(d.mediatype) || "text"),
      doi: cleanDoi(d.doi), handle: null,
      record_url: `https://archive.org/details/${encodeURIComponent(identifier)}`,
      fulltext_url: `https://archive.org/download/${encodeURIComponent(identifier)}`,
      language: normalizeWorkLanguage(d.language, title),
      access: "open", source, source_label: sourceLabel(source),
      abstract: trunc(Array.isArray(d.description) ? d.description.map(str).join(" ") : str(d.description))
    };
    out.push({ ...w, key: workKey(w) });
  }
  return out;
}

export function transformThesesFr(json: unknown, source: string): Work[] {
  const out: Work[] = [];
  for (const raw of arr(rec(json).theses)) {
    const t = rec(raw);
    const title = str(t.titrePrincipal);
    if (!title) continue;
    const id = str(t.id);
    const date = str(t.dateSoutenance);
    const year = /^\d{2}\/\d{2}\/(\d{4})$/.exec(date)?.[1] ?? ((date.slice(0, 4).match(/^\d{4}$/) ? date.slice(0, 4) : "") || null);
    const w: Work = {
      key: "", title,
      authors: limitAuthors(arr(t.auteurs).map((a) => [str(rec(a).prenom), str(rec(a).nom)].filter(Boolean).join(" "))),
      year, venue: str(t.etabSoutenanceN) || null, type: "thesis",
      doi: cleanDoi(t.doi), handle: null,
      record_url: id ? `https://theses.fr/${encodeURIComponent(id)}` : "https://theses.fr/",
      fulltext_url: null, language: "fr", access: "open",
      source, source_label: sourceLabel(source),
      abstract: trunc(str(rec(t.resume).principal) || str(t.resume))
    };
    out.push({ ...w, key: workKey(w) });
  }
  return out;
}

function legacyToWork(item: ResearchItem, source: string): Work {
  const title = item.title;
  const doi = cleanDoi(item.doi);
  const w: Work = {
    key: "", title,
    authors: limitAuthors(item.authors ?? []),
    year: item.year ? String(item.year).slice(0, 4) : null,
    venue: item.venue ?? null,
    type: item.kind === "book" ? "book" : item.kind === "thesis" ? "thesis" : "article",
    doi, handle: null,
    record_url: item.url,
    fulltext_url: item.url,
    language: normalizeWorkLanguage(item.language, title),
    access: "open",
    source, source_label: sourceLabel(source),
    abstract: trunc(item.description ?? "")
  };
  return { ...w, key: workKey(w) };
}

// --- Dedupe: DOI -> handle -> normalized title+year+author -----------------
export function dedupeWorks(items: Work[]): Work[] {
  const out: Work[] = [];
  const byDoi = new Map<string, Work>();
  const byHandle = new Map<string, Work>();
  const byTitle = new Map<string, Work>();
  const titleKey = (w: Work) => `${normalizeResearchText(w.title)}|${w.year ?? ""}|${normalizeArabic(w.authors[0] ?? "")}`;
  for (const item of items) {
    if (!item.title) continue;
    const doiKey = item.doi?.toLowerCase();
    const hdlKey = item.handle?.toLowerCase();
    const tKey = titleKey(item);
    const existing = (doiKey && byDoi.get(doiKey)) || (hdlKey && byHandle.get(hdlKey)) || byTitle.get(tKey);
    if (existing) {
      if (!existing.doi && item.doi) existing.doi = item.doi;
      if (!existing.handle && item.handle) existing.handle = item.handle;
      if (!existing.fulltext_url && item.fulltext_url) existing.fulltext_url = item.fulltext_url;
      if (!existing.abstract && item.abstract) existing.abstract = item.abstract;
      if (!existing.venue && item.venue) existing.venue = item.venue;
      if (!existing.authors.length && item.authors.length) existing.authors = item.authors;
      if (existing.access !== "open" && item.access === "open") existing.access = "open";
      if (doiKey) byDoi.set(doiKey, existing);
      if (hdlKey) byHandle.set(hdlKey, existing);
      continue;
    }
    out.push(item);
    if (doiKey) byDoi.set(doiKey, item);
    if (hdlKey) byHandle.set(hdlKey, item);
    byTitle.set(tKey, item);
  }
  return out;
}

// Arabic first (ar -> en -> fr -> other), stable inside a language.
export function sortArabicFirst(items: Work[]): Work[] {
  const rank: Record<WorkLanguage, number> = { ar: 0, en: 1, fr: 2, other: 3 };
  return items.map((w, i) => ({ w, i })).sort((a, b) => rank[a.w.language] - rank[b.w.language] || a.i - b.i).map((x) => x.w);
}

// --- Local-only fake responses for the added providers ---------------------
// Mirrors the real JSON shapes; active only when RESEARCH_FAKE is set and
// ENVIRONMENT !== "production" (same rule as research-fake.ts).
export function fakeWorkspaceFetch(env: { RESEARCH_FAKE?: string; ENVIRONMENT?: string }, url: string, query: string): Response | null {
  if (!env.RESEARCH_FAKE || env.ENVIRONMENT === "production") return null;
  const qLower = query.toLowerCase();
  const known = Object.keys(WORKSPACE_FIXTURES).find((k) => qLower.includes(k)) ?? (/البيانات الوصفية|النماذج اللغوية|نماذج اللغة|الفهرسة|marc|مارك|metadata|métadonnées|metadonnees/.test(qLower) ? "metadata" : undefined);
  if (!known && query.includes("outage")) return new Response(JSON.stringify({ error: "fake outage" }), { status: 503, headers: { "content-type": "application/json" } });
  const fixture = known ? WORKSPACE_FIXTURES[known]! : null;
  const json = (payload: unknown) => new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } });
  if (url.includes("api.openaire.eu")) return json(fixture?.openaire ?? { response: { results: { result: [] } } });
  if (url.includes("qspace.qu.edu.qa")) return json(fixture?.qspace ?? dspaceFake([]));
  if (url.includes("repository.ust.edu.ye")) return json(fixture?.ust ?? dspaceFake([]));
  if (url.includes("toubkal.imist.ma")) return json(fixture?.toubkal ?? dspaceFake([]));
  if (url.includes("repository.najah.edu")) return json(fixture?.najah ?? dspaceFake([]));
  if (url.includes("scholarworks.aub.edu.lb")) return json(fixture?.aub ?? dspaceFake([]));
  if (url.includes("dspace.univ-tlemcen.dz")) return json(fixture?.tlemcen ?? dspaceFake([]));
  if (url.includes("dspace.univ-batna.dz")) return json(fixture?.batna ?? dspaceFake([]));
  if (url.includes("dspace.univ-annaba.dz")) return json(fixture?.annaba ?? dspaceFake([]));
  if (url.includes("dspace.univ-chlef.dz")) return json(fixture?.chlef ?? dspaceFake([]));
  if (url.includes("dspace.univ-tiaret.dz")) return json(fixture?.tiaret ?? dspaceFake([]));
  if (url.includes("dspace.univ-sba.dz")) return json(fixture?.sba ?? dspaceFake([]));
  if (url.includes("dspace.univ-setif2.dz")) return json(fixture?.setif2 ?? dspaceFake([]));
  if (url.includes("dspace.univ-boumerdes.dz")) return json(fixture?.boumerdes ?? dspaceFake([]));
  if (url.includes("repository.adu.ac.ae")) return json(fixture?.adu ?? dspaceFake([]));
  if (url.includes("search.ndltd.org")) return json(fixture?.ndltd ?? { total: 0, items: [] });
  if (url.includes("archive.org")) return json(fixture?.archive ?? { response: { numFound: 0, docs: [] } });
  if (url.includes("theses.fr")) return json(fixture?.thesesfr ?? { totalHits: 0, theses: [] });
  return null;
}

function dspaceFake(items: Array<{ handle: string; title: string; authors: string[]; year: string; publisher: string; type?: string; lang?: string; abstract?: string }>) {
  return {
    _embedded: {
      searchResult: {
        page: { totalElements: items.length },
        _embedded: {
          objects: items.map((it, i) => ({
            _embedded: {
              indexableObject: {
                uuid: `fake-${i + 1}`,
                handle: it.handle,
                name: it.title,
                metadata: {
                  "dc.title": [{ value: it.title }],
                  "dc.contributor.author": it.authors.map((value) => ({ value })),
                  "dc.date.issued": [{ value: it.year }],
                  "dc.publisher": [{ value: it.publisher }],
                  ...(it.type ? { "dc.type": [{ value: it.type }] } : {}),
                  ...(it.lang ? { "dc.language": [{ value: it.lang }] } : {}),
                  ...(it.abstract ? { "dc.description.abstract": [{ value: it.abstract }] } : {}),
                  "dc.identifier.uri": [{ value: `https://example.invalid/handle/${it.handle}` }]
                }
              }
            }
          }))
        }
      }
    }
  };
}

function openaireFakeItem(r: { title: string; creator: string; year: string; publisher: string; doi?: string; lang: string; web?: string; abstract?: string }) {
  return {
    header: { "dri:objIdentifier": { $: `fake-${encodeURIComponent(r.title).slice(0, 20)}` } },
    metadata: {
      "oaf:entity": {
        "oaf:result": {
          title: { $: r.title }, creator: [{ "@name": r.creator, $: r.creator }],
          dateofacceptance: { $: r.year }, publisher: { $: r.publisher },
          ...(r.doi ? { pid: [{ "@classid": "doi", $: r.doi }] } : {}),
          language: { $: r.lang }, bestaccessright: { "@classname": r.web ? "Open Access" : "Restricted" },
          ...(r.abstract ? { description: { $: r.abstract } } : {}),
          ...(r.web ? { children: { instance: [{ webresource: { url: { $: r.web } } }] } } : {})
        }
      }
    }
  };
}

// Keyed by topic substring (local fake only). Records are realistic test
// fixtures for the MARC 21 / LLM / metadata acceptance topic, including one
// deliberate DOI duplicate (OpenAIRE + NDLTD) to exercise dedupe.
const WORKSPACE_FIXTURES: Record<string, Record<string, unknown>> = {
  metadata: {
    openaire: {
      response: {
        results: {
          result: [
            openaireFakeItem({ title: "تقييم استخدام النماذج اللغوية الكبيرة في إنشاء البيانات الوصفية وفق معيار MARC21: Test Fixture", creator: "أحمد المصري", year: "2024-05-01", publisher: "المجلة العربية للدراسات المعلوماتية", doi: "10.5555/marc.000001", lang: "ar", abstract: "دراسة تقيّم جودة البيانات الوصفية المنتجة آليًا وفق معيار MARC21 في المكتبات الجامعية." }),
            openaireFakeItem({ title: "Large Language Models for Metadata Generation in Academic Libraries: Test Fixture", creator: "Lina Haddad", year: "2023-09-10", publisher: "Library Hi Tech", doi: "10.5555/marc.000002", lang: "en", web: "https://example.invalid/fulltext/marc-000002", abstract: "An evaluation of LLM-generated descriptive metadata against MARC21." })
          ]
        }
      }
    },
    qspace: dspaceFake([
      { handle: "10576/fake-marc-1", title: "مدى استخدام النماذج اللغوية الكبيرة في المكتبات الجامعية القطرية: Test Fixture", authors: ["المناعي, معالي جاسم"], year: "2025", publisher: "Qatar University", type: "Thesis", lang: "ar", abstract: "أطروحة تناقش استخدام النماذج اللغوية الكبيرة في الفهرسة الوصفية." },
      { handle: "10576/fake-marc-2", title: "MARC21 Metadata Quality in University Libraries: Test Fixture", authors: ["Al Rawi, Hikmat Ahmed"], year: "2022", publisher: "Qatar University", lang: "en" }
    ]),
    ust: dspaceFake([
      { handle: "123456789/fake-marc-3", title: "البيانات الوصفية وفق معيار MARC21 في المكتبات الجامعية اليمنية: Test Fixture", authors: ["فائز، رعد حسن منصر"], year: "2023", publisher: "جامعة العلوم والتكنولوجيا – صنعاء", lang: "ar" }
    ]),
    toubkal: dspaceFake([
      { handle: "123456789/fake-marc-4", title: "الفهرسة الوصفية الآلية ومعيار MARC21 في المكتبات الجامعية المغربية: Test Fixture", authors: ["بنعيسى، سعاد"], year: "2021", publisher: "جامعة محمد الخامس", type: "Thesis", lang: "ar" },
      { handle: "123456789/fake-marc-5", title: "Catalogage descriptif et métadonnées MARC21: Test Fixture", authors: ["Karim Belkacem"], year: "2020", publisher: "IMIST", lang: "fr" }
    ]),
    najah: dspaceFake([
      { handle: "20.500.12819/fake-marc-6", title: "جودة البيانات الوصفية في المستودعات الرقمية الجامعية: Test Fixture", authors: ["سمير قاسم"], year: "2024", publisher: "جامعة النجاح الوطنية", type: "Thesis", lang: "ar" }
    ]),
    aub: dspaceFake([
      { handle: "10938/fake-marc-7", title: "Metadata quality and descriptive cataloging in academic libraries: Test Fixture", authors: ["Rana Khoury"], year: "2023", publisher: "American University of Beirut", lang: "en" }
    ]),
    tlemcen: dspaceFake([
      { handle: "11285/fake-marc-8", title: "استخدام النماذج اللغوية في الفهرسة الوصفية: Test Fixture", authors: ["أمينة بلقاسم"], year: "2024", publisher: "جامعة تلمسان", type: "Thesis", lang: "ar" }
    ]),
    batna: dspaceFake([
      { handle: "123456789/fake-marc-9", title: "البيانات الوصفية وفق معيار MARC21 في المكتبات الجامعية الجزائرية: Test Fixture", authors: ["نادية عيسى"], year: "2022", publisher: "جامعة باتنة", lang: "ar" }
    ]),
    annaba: dspaceFake([
      { handle: "123456789/fake-marc-10", title: "الفهرسة الوصفية في المكتبات الجامعية: Test Fixture", authors: ["ليلى مراد"], year: "2023", publisher: "جامعة عنابة", lang: "ar" }
    ]),
    chlef: dspaceFake([
      { handle: "123456789/fake-marc-11", title: "مارك 21 والبيانات الوصفية: Test Fixture", authors: ["كريم صالح"], year: "2021", publisher: "جامعة الشلف", lang: "ar" }
    ]),
    tiaret: dspaceFake([
      { handle: "123456789/fake-marc-12", title: "تقييم البيانات الوصفية في المكتبات الجامعية: Test Fixture", authors: ["هشام عمر"], year: "2025", publisher: "جامعة تيارت", lang: "ar" }
    ]),
    ndltd: {
      total: 2,
      items: [
        { title: "تقييم استخدام النماذج اللغوية الكبيرة في إنشاء البيانات الوصفية وفق معيار MARC21: Test Fixture", creators: ["أحمد المصري"], year: 2024, institution: "جامعة القاهرة", source_url: "https://search.ndltd.org/fixture/1", languages: ["ar"], doi: "10.5555/marc.000001", description: "نسخة مكررة بالـ DOI لاختبار إزالة التكرار." },
        { title: "LLMs and Descriptive Cataloging in University Libraries: Test Fixture", creators: ["Sara Mansour"], year: 2022, institution: "American University in Cairo", item_url: "/etd/fixture/2", languages: ["en"], description: "Thesis on LLM-assisted descriptive cataloging." }
      ]
    },
    archive: {
      response: {
        numFound: 1,
        docs: [
          { identifier: "fake-marc21-arabic", title: "دليل البيانات الوصفية ومعيار مارك 21 في المكتبات الجامعية: Test Fixture", creator: "لجنة الفهرسة", year: "2019", language: "Arabic", mediatype: "texts", description: "دليل عربي للبيانات الوصفية." }
        ]
      }
    },
    thesesfr: {
      totalHits: 2,
      theses: [
        { id: "2022FAKE01", titrePrincipal: "Les grands modèles de langue pour le catalogage descriptif MARC21: Test Fixture", auteurs: [{ nom: "Dupont", prenom: "Claire" }], dateSoutenance: "12/06/2022", etabSoutenanceN: "Université de Lyon" },
        { id: "2020FAKE02", titrePrincipal: "Métadonnées et normes de catalogage dans les bibliothèques universitaires: Test Fixture", auteurs: [{ nom: "Martin", prenom: "Paul" }], dateSoutenance: "03/09/2020", etabSoutenanceN: "Université de Paris" }
      ]
    }
  }
};

// --- Fetch with D1 cache ---------------------------------------------------
interface CacheRow { items_json: string; fetched_at: string; expires_at: string }

async function cacheGet(env: Env, key: string): Promise<CacheRow | null> {
  try {
    return await env.DB.prepare("SELECT items_json, fetched_at, expires_at FROM research_sources_cache WHERE cache_key = ?").bind(key).first<CacheRow>();
  } catch { return null; }
}
async function cachePut(env: Env, key: string, provider: string, query: string, items: Work[], fetchedAt: string, expiresAt: string): Promise<void> {
  try {
    await env.DB.prepare("INSERT INTO research_sources_cache (cache_key, provider, query, items_json, fetched_at, expires_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET items_json = excluded.items_json, fetched_at = excluded.fetched_at, expires_at = excluded.expires_at")
      .bind(key, provider, query, JSON.stringify(items), fetchedAt, expiresAt).run();
  } catch (e) { console.warn(`[research] cache write failed: ${e instanceof Error ? e.message : String(e)}`); }
}

async function fetchAddedProvider(env: Env, id: string, query: string, fetcher: (url: string, init?: RequestInit) => Promise<Response>): Promise<ProviderRun> {
  const key = `${WORKSPACE_CACHE_VERSION}:${id}:${normalizeArabic(query)}`;
  const now = Date.now();
  const cached = await cacheGet(env, key);
  if (cached && Date.parse(cached.expires_at) > now) {
    try { const items = JSON.parse(cached.items_json) as Work[]; return { id, label: sourceLabel(id), state: "cache", count: items.length, fetched_at: cached.fetched_at }; } catch { /* refetch */ }
  }
  const url = addedProviderUrl(id, query);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), WORKSPACE_TIMEOUT_MS);
  try {
    const fake = fakeWorkspaceFetch(env, url, query);
    const res = fake ?? await fetcher(url, { signal: ctrl.signal, headers: { "user-agent": WORKSPACE_USER_AGENT, accept: "application/json" } });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      if (res.status === 429) return rateLimitedOrCached(id, cached, err.message);
      throw err;
    }
    const json = await res.json();
    let items: Work[];
    if (id === "openaire") items = transformOpenAire(json, id, query);
    else if (id === "ndltd") items = transformNdltd(json, id);
    else if (id === "archive") items = transformArchive(json, id);
    else if (id === "thesesfr") items = transformThesesFr(json, id);
    else items = transformDspace(json, id, ADDED_PROVIDERS.find((p) => p.id === id)?.base ?? "");
    const fetchedAt = new Date().toISOString();
    const expiresAt = new Date(now + WORKSPACE_TTL_MS).toISOString();
    await cachePut(env, key, id, query, items, fetchedAt, expiresAt);
    return { id, label: sourceLabel(id), state: "live", count: items.length, fetched_at: fetchedAt };
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 120) : String(e).slice(0, 120);
    if (cached) {
      try { return { id, label: sourceLabel(id), state: "stale_error", count: (JSON.parse(cached.items_json) as Work[]).length, fetched_at: cached.fetched_at, error: msg }; } catch { /* ignore */ }
    }
    return { id, label: sourceLabel(id), state: "error", count: 0, fetched_at: null, error: msg };
  } finally { clearTimeout(timer); }
}

// Rate-limited providers are reported as temporarily skipped, never as a user
// error. If a cached copy exists it is served instead (state "stale").
function rateLimitedOrCached(id: string, cached: CacheRow | null, msg: string): ProviderRun {
  if (cached) {
    try { return { id, label: sourceLabel(id), state: "stale", count: (JSON.parse(cached.items_json) as Work[]).length, fetched_at: cached.fetched_at, error: null }; } catch { /* treat as empty */ }
  }
  console.warn(`[research] ${id} temporarily unavailable: ${msg}`);
  return { id, label: sourceLabel(id), state: "skipped", count: 0, fetched_at: null, error: "rate_limited" };
}

// Legacy providers (OpenAlex, Crossref, DOAJ, Open Library): cached rows are
// always used; HTTP 429 with an existing cache row is served as "stale" and
// without cache is reported as temporarily skipped (no user-facing error).
function legacyRun(o: Awaited<ReturnType<typeof collectResearch>>[keyof Awaited<ReturnType<typeof collectResearch>>] | undefined, id: string, count: number): ProviderRun {
  const label = sourceLabel(id);
  if (!o) return { id, label, state: "error", count, fetched_at: null, error: "no_outcome" };
  const rateLimited = /HTTP 429|retry-after=/i.test(o.error ?? "");
  const fromCache = (o.items?.length ?? 0) > 0 && (o.state === "stale_error" || o.state === "error" || o.state === "stale");
  if (o.state === "stale_error") {
    return { id, label, state: "stale", count, fetched_at: o.fetchedAt ?? null, error: null };
  }
  if (rateLimited) {
    return fromCache
      ? { id, label, state: "stale", count, fetched_at: o.fetchedAt ?? null, error: null }
      : { id, label, state: "skipped", count: 0, fetched_at: null, error: "rate_limited" };
  }
  return { id, label, state: o.state, count, fetched_at: o.fetchedAt ?? null, error: o.error ?? null };
}

export interface LiteratureQuery {
  ar: string;
  en: string;
  fr: string;
  phrases?: string[];
  corePhrases?: string[];
  tokens?: string[];
  libraryContext?: boolean;
  arabicTitleQueries?: string[];
  arabicQueries?: string[];
  perProvider?: Record<string, string>;
}

export interface LiteratureResult {
  items: Work[];
  providers: ProviderRun[];
  fetched_at: string;
  elapsed_ms: number;
}

const DSPACE_IDS = ["qspace", "ust", "toubkal", "najah", "aub", "tlemcen", "batna", "annaba", "chlef", "tiaret", "sba", "setif2", "boumerdes", "adu"];
const STATE_RANK: Record<ProviderRun["state"], number> = { live: 0, cache: 1, stale: 2, stale_error: 3, skipped: 4, error: 5 };

// High-yield Arabic passes per provider. The first matching terms from the
// topic analysis are used, then remaining topic Arabic phrases fill the rest.
const DOAJ_AR_PREF = ["الفهرسة", "الفهرسة الوصفية", "مارك 21", "البيانات الوصفية", "الميتاداتا", "فهارس", "رؤوس الموضوعات", "الوصف الببليوجرافي", "الذكاء الاصطناعي", "النماذج اللغوية الكبيرة"];
const CROSSREF_AR_PREF = ["الفهرسة", "مارك 21", "البيانات الوصفية", "الميتاداتا", "الوصف الببليوجرافي", "الذكاء الاصطناعي", "النماذج اللغوية الكبيرة"];
const OPENAIRE_AR_PREF = ["مارك 21", "الفهرسة الوصفية", "الفهرسة", "البيانات الوصفية", "الميتاداتا", "الوصف الببليوجرافي", "رؤوس الموضوعات", "الذكاء الاصطناعي", "النماذج اللغوية الكبيرة"];
const ARCHIVE_AR_PREF = ["الفهرسة الوصفية", "الفهرسة الآلية", "مارك 21", "البيانات الوصفية", "الميتاداتا", "الوصف الببليوجرافي", "الذكاء الاصطناعي", "النماذج اللغوية الكبيرة"];
const NDLTD_AR_PREF = ["الفهرسة", "مارك 21", "الفهرس العربي الموحد", "الفهارس الآلية", "البيانات الوصفية", "الذكاء الاصطناعي", "النماذج اللغوية الكبيرة"];
const DSPACE_AR_PREF = ["البيانات الوصفية", "الفهرسة", "مارك 21", "MARC21", "الميتاداتا", "الوصف الببليوجرافي", "رؤوس الموضوعات", "الذكاء الاصطناعي", "النماذج اللغوية الكبيرة"];

function pickArabicTerms(arPasses: string[], preferred: string[], max: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const key = (s: string) => normalizeResearchText(s).toLowerCase();
  const add = (raw: string) => {
    const v = raw.replace(/"/g, "").trim();
    if (v.length < 4 || out.length >= max) return;
    const k = key(v);
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push(v);
  };
  for (const pref of preferred) {
    const pk = key(pref);
    if (!pk) continue;
    const exact = arPasses.find((x) => key(x) === pk);
    const loose = exact ?? arPasses.find((x) => key(x).includes(pk));
    if (loose) add(loose);
    if (out.length >= max) return out;
  }
  for (const p of arPasses) {
    add(p);
    if (out.length >= max) break;
  }
  return out;
}

// One DSpace query with quoted OR phrases: unquoted multi-word Arabic queries
// were OR-ed by Solr and returned unrelated top rows (why UST/Toubkal appeared
// empty after the relevance gate). Quoted phrases + size=10 surface on-topic
// titles while the relevance gate still drops unrelated hits.
function dspaceArabicQuery(arPasses: string[]): string | null {
  const terms = pickArabicTerms(arPasses, DSPACE_AR_PREF, 4);
  if (!terms.length) return null;
  return `(${terms.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ")})`;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i]!, i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

interface AddedTask { providerId: string; query: string; extra?: boolean }

function taskQueryKey(providerId: string, query: string): string {
  return `${WORKSPACE_CACHE_VERSION}:${providerId}:${normalizeArabic(query)}`;
}

// Fetch literature for a chosen topic: queries and the relevance gate come
// from the topic terms (queries.phrases / queries.tokens), never from the
// glossary. Arabic passes run on DOAJ, Crossref, OpenAIRE, Internet Archive,
// NDLTD and every DSpace repository in parallel (bounded concurrency), inside
// the Worker subrequest budget (<= 50, each pass is one subrequest).
export async function fetchWorkspaceLiterature(
  env: Env,
  queries: LiteratureQuery,
  opts: { force?: boolean; waitUntil?: (p: Promise<unknown>) => void } = {}
): Promise<LiteratureResult> {
  const started = Date.now();
  const fetcher = resolveResearchFetcher(env);
  const runs: ProviderRun[] = [];
  const collected: Work[] = [];
  const arPasses = [...new Set((queries.arabicQueries ?? queries.arabicTitleQueries ?? []).map((t) => t.trim()).filter((t) => t.length >= 4))].slice(0, 14);
  const arabicTopic = /[\u0600-\u06FF]/.test(queries.ar || "") || arPasses.some((t) => /[\u0600-\u06FF]/.test(t));

  // 1) Legacy providers (OpenAlex, Crossref, DOAJ, Open Library): one call per
  // provider so they run in parallel with the Arabic extra passes and the
  // added providers (previous sequential chain exhausted the 26s budget).
  const legacyRuns = new Map<string, ProviderRun>();
  for (const id of LEGACY_LITERATURE_PROVIDERS) {
    const run: ProviderRun = { id, label: sourceLabel(id), state: "skipped", count: 0, fetched_at: null, error: "not_run" };
    legacyRuns.set(id, run);
    runs.push(run);
  }
  const mergeLegacyRun = (id: string, next: ProviderRun) => {
    const cur = legacyRuns.get(id)!;
    if (STATE_RANK[next.state] < STATE_RANK[cur.state] || cur.error === "not_run") {
      cur.state = next.state;
      cur.error = next.error ?? null;
    }
    if (next.fetched_at && (!cur.fetched_at || next.fetched_at > cur.fetched_at)) cur.fetched_at = next.fetched_at;
  };
  const runLegacyPass = async (providerId: typeof LEGACY_LITERATURE_PROVIDERS[number], term: string) => {
    try {
      const out = await collectResearch(env, term.slice(0, 120), { force: opts.force, providers: [providerId] }, opts.waitUntil);
      const o = out[providerId];
      const works = (o?.items ?? []).map((it) => legacyToWork(it, providerId));
      collected.push(...works);
      mergeLegacyRun(providerId, legacyRun(o, providerId, works.length));
    } catch (e) {
      console.warn(`[research] ${providerId} pass failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const legacyJobs: Array<Promise<void>> = LEGACY_LITERATURE_PROVIDERS.map((id) => runLegacyPass(id, queries.en));
  if (arabicTopic) {
    const doajTerms = pickArabicTerms(arPasses, DOAJ_AR_PREF, 4);
    for (const term of doajTerms) legacyJobs.push(runLegacyPass("doaj", term));
    const crTerms = pickArabicTerms(arPasses, CROSSREF_AR_PREF, 2);
    for (const term of crTerms) legacyJobs.push(runLegacyPass("crossref", term));
  }

  // 2) Added providers: build tasks (Arabic primary + targeted extra passes),
  // run alongside legacy with concurrency 5 and a wall-clock budget.
  const tasks: AddedTask[] = [];
  const pushTask = (providerId: string, query: string, extra = false) => {
    const q = query.trim().slice(0, 160);
    if (q.length < 4) return;
    if (tasks.some((t) => t.providerId === providerId && t.query === q)) return;
    tasks.push({ providerId, query: q, extra });
  };
  const openaireAr = arabicTopic ? pickArabicTerms(arPasses, OPENAIRE_AR_PREF, 3) : [];
  if (arabicTopic && openaireAr.length < 3) {
    const full = (queries.ar || "").trim();
    if (full.length >= 4 && full.length <= 120) openaireAr.push(full);
  }
  const archiveAr = arabicTopic ? pickArabicTerms(arPasses, ARCHIVE_AR_PREF, 4) : [];
  const ndltdAr = arabicTopic ? pickArabicTerms(arPasses, NDLTD_AR_PREF, 2) : [];
  const dspaceAr = arabicTopic ? dspaceArabicQuery(arPasses) : null;
  for (const p of ADDED_PROVIDERS) {
    let primary = queries.perProvider?.[p.id] ?? (p.id === "thesesfr" ? (queries.fr || queries.en) : (queries.ar || queries.en));
    if (p.id === "openaire" && openaireAr.length) {
      primary = openaireAr[0]!;
      for (const q of openaireAr.slice(1)) pushTask(p.id, q, true);
    } else if (p.id === "archive" && archiveAr.length) {
      primary = `"${archiveAr[0]!}"`;
      for (const q of archiveAr.slice(1)) pushTask(p.id, `"${q}"`, true);
    } else if (p.id === "ndltd" && ndltdAr.length) {
      primary = ndltdAr[0]!;
      for (const q of ndltdAr.slice(1)) pushTask(p.id, q, true);
    } else if (DSPACE_IDS.includes(p.id) && dspaceAr) {
      primary = dspaceAr;
    }
    pushTask(p.id, primary);
  }
  const budgetMs = 26000;
  const runMap = new Map<string, ProviderRun>();
  for (const p of ADDED_PROVIDERS) {
    runMap.set(p.id, { id: p.id, label: p.label, state: "skipped", count: 0, fetched_at: null, error: "not_run" });
  }
  const mergeRun = (id: string, r: ProviderRun) => {
    const cur = runMap.get(id)!;
    cur.count += r.count;
    if (STATE_RANK[r.state] < STATE_RANK[cur.state] || cur.error === "not_run") {
      cur.state = r.state;
      cur.error = r.error ?? null;
    }
    if (r.fetched_at && (!cur.fetched_at || r.fetched_at > cur.fetched_at)) cur.fetched_at = r.fetched_at;
  };
  const addedJob = mapLimit(tasks, 5, async (task) => {
    if (Date.now() - started > budgetMs) {
      mergeRun(task.providerId, { id: task.providerId, label: sourceLabel(task.providerId), state: "skipped", count: 0, fetched_at: null, error: "time_budget" });
      return;
    }
    const run = await fetchAddedProvider(env, task.providerId, task.query, fetcher);
    mergeRun(task.providerId, run);
    if (run.count > 0) {
      const row = await cacheGet(env, taskQueryKey(task.providerId, task.query));
      if (row) { try { collected.push(...(JSON.parse(row.items_json) as Work[])); } catch { /* skip */ } }
    }
  });
  await Promise.all([addedJob, Promise.all(legacyJobs)]);
  for (const p of ADDED_PROVIDERS) runs.push(runMap.get(p.id)!);

  // Relevance gate: topic-driven and Arabic-aware. Records must match a topic
  // phrase or several topical tokens; generic words alone do not pass.
  const phrases = (queries.phrases ?? []).map((p) => p.toLowerCase()).filter((p) => p.length >= 3);
  const corePhrases = (queries.corePhrases ?? []).map((p) => p.toLowerCase()).filter((p) => p.length >= 4);
  const tokens = (queries.tokens ?? []).map((t) => t.toLowerCase()).filter((t) => t.length >= 3);
  const gate = { phrases, corePhrases, tokens, libraryContext: Boolean(queries.libraryContext) };
  const relevant = phrases.length || tokens.length || corePhrases.length
    ? collected.filter((w) => isTopicRelevant(w, gate))
    : collected;
  // Arabic-capable providers first so merged duplicates keep Arabic metadata.
  const priority: Record<string, number> = {
    archive: 0, doaj: 0, openaire: 1, qspace: 1, ust: 1, toubkal: 1, najah: 1, aub: 1, tlemcen: 1, batna: 1, annaba: 1, chlef: 1, tiaret: 1, sba: 1, setif2: 1, boumerdes: 1, adu: 1, ndltd: 1,
    openalex: 2, crossref: 3, openlibrary: 4, thesesfr: 5
  };
  const ordered = relevant.map((w, i) => ({ w, i })).sort((a, b) => (priority[a.w.source] ?? 9) - (priority[b.w.source] ?? 9) || a.i - b.i).map((x) => x.w);
  const deduped = sortArabicFirst(dedupeWorks(ordered));
  // Provider counts reflect the deduplicated relevant records shown.
  const finalBySource: Record<string, number> = {};
  for (const w of deduped) finalBySource[w.source] = (finalBySource[w.source] ?? 0) + 1;
  for (const r of runs) r.count = finalBySource[r.id] ?? 0;
  return { items: deduped, providers: runs, fetched_at: new Date().toISOString(), elapsed_ms: Date.now() - started };
}

export { isArabicText };
