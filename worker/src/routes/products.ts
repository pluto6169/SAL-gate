import { currentUser } from "../lib/accounts";
import { snap, conceptByPublicId, labelIn, anyDefinition, definitionIn } from "../lib/snapshot-read";
import type { Snapshot, SnapshotConcept } from "../lib/snapshot";
import { busyPage, GATE_DEFS } from "./preview";
import { loadGlossaryView, type GlossaryView } from "../lib/views";
import { normalizeArabic } from "../lib/arabic";
import { deriveTrustState } from "../lib/components";
import { entryMatchesGlossaryFilters, gateKeysForIdentifiers, parseGlossaryFilters, type GlossaryFilters } from "../lib/glossary-filters";
import {
  escapeHtml,
  renderGlossaryPage,
  renderLinguaPage,
  renderNotFoundPage,
  renderPortalPage,
  renderSourcePage,
  renderSourcesPage,
  renderTreeConceptPage,
  renderTreeHomePage,
  type GlossaryEntry,
  type Language,
  type TreeNodeEntry,
  type TreeNodeRow
} from "../lib/html";
import { isLanguage as siteIsLanguage, languageCookieHeader, siteLanguage } from "../lib/i18n";
import type { Env } from "../types";
import { apiError, json } from "../lib/responses";

const LANGS: Language[] = ["ar", "en", "fr"];
const LANG_SET = new Set(LANGS);

function isLanguage(value: string | null): value is Language {
  return value !== null && LANG_SET.has(value as Language);
}

function html(body: string, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=60",
      vary: "Cookie",
      ...headers
    }
  });
}

function methodNotAllowed(): Response {
  return new Response("Use GET.", {
    status: 405,
    headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" }
  });
}

function pageLang(request: Request, url: URL): Language {
  return siteLanguage(request, url);
}

function langHeaders(request: Request, url: URL, lang: Language): Record<string, string> {
  return siteIsLanguage(url.searchParams.get("lang")) ? { "set-cookie": languageCookieHeader(lang) } : {};
}

function isGet(request: Request): boolean {
  return request.method === "GET" || request.method === "HEAD";
}

async function pageUser(request: Request, env: Env): Promise<{ display_name: string; csrf_token?: string } | null> {
  const found = await currentUser(request, env);
  return found ? found.user : null;
}

function busyHtml(request: Request, lang: Language): Response {
  const response = busyPage(lang, "light");
  return request.method === "HEAD" ? new Response(null, response) : response;
}

function conceptToEntry(c: SnapshotConcept): { public_id: string; canonical_url: string; page_title: string; labels: Map<Language, string> } {
  const labels = new Map<Language, string>();
  for (const l of c.labels) {
    if (l.type === "preferred" && ["ar", "en", "fr"].includes(l.lang)) labels.set(l.lang as Language, l.text);
  }
  return { public_id: c.public_id, canonical_url: c.canonical_url, page_title: c.page_title, labels };
}

function parsePage(url: URL): number {
  const value = Number(url.searchParams.get("page") ?? "1");
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

function paginate<T>(items: T[], page: number, perPage: number): T[] {
  if (page <= 1) return items.slice(0, perPage);
  return items.slice((page - 1) * perPage, page * perPage);
}

function pageCount(total: number, perPage: number): number {
  return Math.max(1, Math.ceil(total / perPage));
}

// ---------------------------------------------------------------------------
// Home portal
// ---------------------------------------------------------------------------

export async function portalPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (!isGet(request)) return methodNotAllowed();
  const snapshot = await snap(env);
  const lang = pageLang(request, url);
  const headers = langHeaders(request, url, lang);
  if (!snapshot) return busyHtml(request, lang);
  const user = await pageUser(request, env);
  const counts = {
    concepts: snapshot.stats.concepts_published,
    sources: snapshot.stats.sources,
    schemes: snapshot.schemes_full?.length ?? snapshot.schemes.length,
    tags: snapshot.tags.length
  };
  let featured: Parameters<typeof renderPortalPage>[4] = null;
  const fc = snapshot.featured_id ? conceptByPublicId(snapshot, snapshot.featured_id) : (snapshot.concepts[0] ?? null);
  if (fc) {
    const labels = ["ar", "en", "fr"]
      .map((l) => ({ lang: l, text: labelIn(fc, l) }))
      .filter((x) => x.text);
    const title = labelIn(fc, lang) || labels[0]?.text || fc.page_title;
    const defs = fc.statements.filter((st) => st.type === "definition");
    const excerpt = defs.find((d) => d.lang === lang)?.text ?? defs[0]?.text ?? anyDefinition(fc);
    const neighbour_titles = fc.relations.slice(0, 5).map((r) => {
      const o = conceptByPublicId(snapshot, r.other_id);
      return { type: r.type, title: o ? (labelIn(o, "ar") || labelIn(o, "en") || o.page_title) : r.other_id, canonical_url: r.other_url };
    });
    featured = {
      public_id: fc.public_id,
      canonical_url: fc.canonical_url,
      title,
      labels,
      excerpt,
      relation_count: fc.relations.length,
      updated_at: fc.updated_at ?? "",
      neighbor_titles: neighbour_titles
    };
  }
  const response = html(
    renderPortalPage(url.origin, counts, user, lang, featured),
    200,
    headers
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}

// ---------------------------------------------------------------------------
// Glossary: alphabetical index of published concepts
// ---------------------------------------------------------------------------

interface PreferredLabelRow {
  concept_pk: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
  lang: string;
  text: string;
}

const PER_PAGE_GLOSSARY = 24;
const TREE_CHILD_LIMIT = 25;

function firstLetterOf(text: string): string {
  const normalized = normalizeArabic(text);
  return normalized.charAt(0) || "?";
}

function sortKey(text: string): string {
  return normalizeArabic(text);
}

export type GlossarySort = "alpha" | "newest" | "relations";

function firstSentence(text: string): string {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const mm = clean.match(/^[\s\S]*?[.!؟?](?=\s|$)/);
  return (mm ? mm[0] : clean).trim();
}

export async function glossaryPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (!isGet(request)) return methodNotAllowed();

  const langParam = url.searchParams.get("lang");
  const filterLang: Language | null = isLanguage(langParam) ? langParam : null;
  const siteLang = pageLang(request, url);
  const headers = langHeaders(request, url, siteLang);
  if (langParam && !filterLang) {
    return html(renderNotFoundPage(url.origin, siteLang), 404, headers);
  }

  const letterParam = (url.searchParams.get("letter") ?? "").trim();
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const typeParam = (url.searchParams.get("type") ?? "").trim();
  const srcParam = (url.searchParams.get("src") ?? "").trim();
  const tagParam = (url.searchParams.get("tag") ?? "").trim();
  const sortRaw = (url.searchParams.get("sort") ?? "alpha").trim();
  const sort: GlossarySort = sortRaw === "newest" || sortRaw === "relations" ? sortRaw : "alpha";
  const filters = parseGlossaryFilters(url.searchParams);
  const gateOptions = GATE_DEFS.map((def) => ({ value: def.key, label: def.label[siteLang] ?? def.label.ar }));
  const requestedPage = parsePage(url);
  const user = await pageUser(request, env);

  const view = await loadGlossaryView(env);
  // Views cached before issue #8 have no gateKeys: compute gates from the
  // snapshot when a gate filter is active and the view cannot answer it.
  const viewCanFilterGates = !filters.gate || view?.entries.some((e) => Array.isArray(e.gateKeys));
  if (view && viewCanFilterGates) {
    return glossaryPageFromView(request, url, view, {
      filterLang, siteLang, headers, letterParam, q, typeParam, srcParam, tagParam, sort, requestedPage, user, filters, gateOptions
    });
  }

  const snapshot = await snap(env);
  if (!snapshot) return busyHtml(request, siteLang);

  const sourceTitleById = new Map(snapshot.sources.map((src) => [src.public_id, src.title]));
  const sourceCounts = new Map<string, number>();
  for (const c of snapshot.concepts) {
    const seen = new Set<string>();
    for (const ev of c.evidence ?? []) for (const ref of ev.sources ?? []) {
      if (!seen.has(ref.source_id)) { seen.add(ref.source_id); sourceCounts.set(ref.source_id, (sourceCounts.get(ref.source_id) ?? 0) + 1); }
    }
  }
  const sourceOptions = [...sourceCounts.entries()]
    .map(([id, count]) => ({ id, title: sourceTitleById.get(id) ?? id, count }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, siteLang));

  const typeValues = [...new Set(snapshot.concepts.map((c) => String(c.concept_class ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const tagNorm = tagParam ? normalizeArabic(decodeURIComponent(tagParam)) : "";
  const tagOptions = [...snapshot.tags].map((tg) => {
    const norm = tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "");
    return { slug: encodeURIComponent(norm), text: tg.text ?? tg.label ?? "", lang: tg.lang ?? "ar", count: tg.concept_count ?? 0 };
  }).filter((t) => t.text);
  const tagLabel = tagNorm ? tagOptions.find((t) => normalizeArabic(decodeURIComponent(t.slug)) === tagNorm)?.text ?? tagParam : "";

  const displayLang: Language = filterLang ?? siteLang;
  const needle = q ? normalizeArabic(q) : "";
  const matchesSearch = (c: SnapshotConcept): { matchedAlt: string | null; matchedAny: boolean } => {
    if (!needle) return { matchedAlt: null, matchedAny: true };
    if (normalizeArabic(c.public_id).includes(needle)) return { matchedAlt: null, matchedAny: true };
    let alt: string | null = null;
    for (const l of c.labels) {
      if (!normalizeArabic(l.text).includes(needle)) continue;
      if (l.type === "preferred" && l.lang === displayLang) return { matchedAlt: null, matchedAny: true };
      if (l.type !== "preferred") alt = l.text;
      else if (alt === null) alt = l.text;
    }
    if (alt !== null) return { matchedAlt: alt, matchedAny: true };
    return { matchedAlt: null, matchedAny: false };
  };

  const entries: GlossaryEntry[] = [];
  for (const c of snapshot.concepts) {
    const entry = conceptToEntry(c);
    if (filterLang && !entry.labels.has(filterLang)) continue;
    if (typeParam && String(c.concept_class ?? "") !== typeParam) continue;
    if (srcParam && !(c.evidence ?? []).some((ev) => (ev.sources ?? []).some((ref) => ref.source_id === srcParam))) continue;
    if (tagNorm && !(c.tags ?? []).some((tg) => (tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")) === tagNorm)) continue;
    const ms = matchesSearch(c);
    if (!ms.matchedAny) continue;
    const trustState = deriveTrustState(c.statements.map((st) => ({
      authorship_type: st.authorship,
      reviewed_at: st.reviewed_at,
      reviewer_agent_type: st.reviewer_agent_type
    })));
    const gateKeys = gateKeysForIdentifiers(c.identifiers);
    if (!entryMatchesGlossaryFilters({ trustState, gateKeys }, filters)) continue;
    const pick = (lang: Language) => entry.labels.get(lang);
    const chosenLang: Language =
      (filterLang && pick(filterLang) ? filterLang : null) ??
      (pick(displayLang) ? displayLang : null) ??
      (pick("ar") ? "ar" : null) ??
      (pick("en") ? "en" : null) ??
      (pick("fr") ? "fr" : null) ??
      "ar";
    const definition = definitionIn(c, chosenLang) || anyDefinition(c);
    entries.push({
      letter: firstLetterOf(pick(chosenLang) ?? c.page_title),
      label: pick(chosenLang) ?? c.page_title,
      lang: chosenLang,
      public_id: c.public_id,
      canonical_url: c.canonical_url,
      page_title: c.page_title,
      conceptClass: c.concept_class,
      excerpt: firstSentence(definition),
      relationCount: c.relations.length,
      updatedAt: c.updated_at,
      matchedAlt: q ? ms.matchedAlt : null,
      searchText: [...c.labels.map((l) => l.text), c.public_id].join(" "),
      trustState,
      sourceCount: new Set((c.evidence ?? []).flatMap((ev) => (ev.sources ?? []).map((ref) => ref.source_id))).size
    });
  }

  if (sort === "newest") {
    entries.sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")) || a.public_id.localeCompare(b.public_id));
  } else if (sort === "relations") {
    entries.sort((a, b) => ((b.relationCount ?? 0) - (a.relationCount ?? 0)) || sortKey(a.label).localeCompare(sortKey(b.label), "ar") || a.public_id.localeCompare(b.public_id));
  } else {
    entries.sort((a, b) => {
      const byKey = sortKey(a.label).localeCompare(sortKey(b.label), "ar");
      return byKey !== 0 ? byKey : a.public_id.localeCompare(b.public_id);
    });
  }

  const counts: Record<string, number> = {};
  for (const entry of entries) counts[entry.letter] = (counts[entry.letter] ?? 0) + 1;
  const letters = Object.keys(counts).sort((a, b) => sortKey(a).localeCompare(sortKey(b), "ar"));

  const filtered = letterParam
    ? entries.filter((entry) => entry.letter === firstLetterOf(letterParam))
    : entries;

  const total = snapshot.concepts.length;
  const resultCount = filtered.length;
  const pages = pageCount(resultCount, PER_PAGE_GLOSSARY);
  const page = Math.min(requestedPage, pages);
  const pageEntries = paginate(filtered, page, PER_PAGE_GLOSSARY);
  const strippedLetters: string[] = [];

  const response = html(
    renderGlossaryPage(
      url.origin,
      {
        lang: "ar",
        filterLang,
        letter: letterParam ? firstLetterOf(letterParam) : "",
        letters,
        entries: pageEntries,
        total,
        page,
        perPage: PER_PAGE_GLOSSARY,
        pages,
        counts,
        strippedLetters,
        q,
        type: typeParam,
        src: srcParam,
        tag: tagParam,
        tagLabel,
        tags: tagOptions,
        sort,
        types: typeValues,
        sources: sourceOptions,
        resultCount,
        review: filters.review,
        gate: filters.gate,
        view: filters.view,
        gates: gateOptions
      },
      user,
      siteLang
    ),
    200,
    headers
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}

interface GlossaryViewParams {
  filterLang: Language | null;
  siteLang: Language;
  headers: Record<string, string>;
  letterParam: string;
  q: string;
  typeParam: string;
  srcParam: string;
  tagParam: string;
  sort: GlossarySort;
  requestedPage: number;
  user: Awaited<ReturnType<typeof pageUser>>;
  filters: GlossaryFilters;
  gateOptions: Array<{ value: string; label: string }>;
}

/** Same glossary page, built from the compact precomputed view instead of
 *  the 15.5 MB snapshot. Keeps the exact filters, sort, counts and pager. */
function glossaryPageFromView(
  request: Request,
  url: URL,
  view: GlossaryView,
  p: GlossaryViewParams
): Response {
  const { filterLang, siteLang, headers, letterParam, q, typeParam, srcParam, tagParam, sort, requestedPage, user, filters, gateOptions } = p;
  const displayLang: Language = filterLang ?? siteLang;
  const needle = q ? normalizeArabic(q) : "";
  const tagNorm = tagParam ? normalizeArabic(decodeURIComponent(tagParam)) : "";
  const tagOptions = view.tags;
  const tagLabel = tagNorm ? tagOptions.find((t) => normalizeArabic(decodeURIComponent(t.slug)) === tagNorm)?.text ?? tagParam : "";

  const entries: GlossaryEntry[] = [];
  for (const ve of view.entries) {
    if (filterLang && !ve.labels[filterLang]) continue;
    if (typeParam && String(ve.conceptClass ?? "") !== typeParam) continue;
    if (srcParam && !ve.sourceIds.includes(srcParam)) continue;
    if (tagNorm && !ve.tagNorms.includes(tagNorm)) continue;
    if (!entryMatchesGlossaryFilters({
      trustState: ve.trustState ?? "partial_review",
      gateKeys: ve.gateKeys ?? []
    }, filters)) continue;
    let matchedAlt: string | null = null;
    if (needle) {
      let matchedAny = normalizeArabic(ve.public_id).includes(needle);
      if (!matchedAny) {
        for (const l of ve.allLabels) {
          const lnorm = l.norm ?? normalizeArabic(l.text);
          if (!lnorm.includes(needle)) continue;
          if (l.type === "preferred" && l.lang === displayLang) { matchedAny = true; break; }
          if (l.type !== "preferred") matchedAlt = l.text;
          else if (matchedAlt === null) matchedAlt = l.text;
          matchedAny = true;
        }
      }
      if (!matchedAny) continue;
    }
    const pick = (lang: Language) => ve.labels[lang];
    const chosenLang: Language =
      (filterLang && pick(filterLang) ? filterLang : null) ??
      (pick(displayLang) ? displayLang : null) ??
      (pick("ar") ? "ar" : null) ??
      (pick("en") ? "en" : null) ??
      (pick("fr") ? "fr" : null) ??
      "ar";
    const label = pick(chosenLang) ?? ve.page_title;
    const definition = ve.definitions[chosenLang] || ve.definitions.ar || ve.definitions.en || ve.definitions.fr || "";
    entries.push({
      letter: firstLetterOf(label),
      label,
      lang: chosenLang,
      public_id: ve.public_id,
      canonical_url: ve.canonical_url,
      page_title: ve.page_title,
      conceptClass: ve.conceptClass,
      excerpt: firstSentence(definition),
      relationCount: ve.relationCount,
      updatedAt: ve.updatedAt,
      matchedAlt: q ? matchedAlt : null,
      searchText: ve.searchText,
      trustState: ve.trustState,
      sourceCount: ve.sourceCount ?? ve.sourceIds.length
    });
  }

  if (sort === "newest") {
    entries.sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")) || a.public_id.localeCompare(b.public_id));
  } else if (sort === "relations") {
    entries.sort((a, b) => ((b.relationCount ?? 0) - (a.relationCount ?? 0)) || sortKey(a.label).localeCompare(sortKey(b.label), "ar") || a.public_id.localeCompare(b.public_id));
  } else {
    entries.sort((a, b) => {
      const byKey = sortKey(a.label).localeCompare(sortKey(b.label), "ar");
      return byKey !== 0 ? byKey : a.public_id.localeCompare(b.public_id);
    });
  }

  const counts: Record<string, number> = {};
  for (const entry of entries) counts[entry.letter] = (counts[entry.letter] ?? 0) + 1;
  const letters = Object.keys(counts).sort((a, b) => sortKey(a).localeCompare(sortKey(b), "ar"));
  const filtered = letterParam ? entries.filter((entry) => entry.letter === firstLetterOf(letterParam)) : entries;
  const resultCount = filtered.length;
  const pages = pageCount(resultCount, PER_PAGE_GLOSSARY);
  const page = Math.min(requestedPage, pages);
  const pageEntries = paginate(filtered, page, PER_PAGE_GLOSSARY);

  const response = html(
    renderGlossaryPage(
      url.origin,
      {
        lang: "ar",
        filterLang,
        letter: letterParam ? firstLetterOf(letterParam) : "",
        letters,
        entries: pageEntries,
        total: view.total,
        page,
        perPage: PER_PAGE_GLOSSARY,
        pages,
        counts,
        strippedLetters: [],
        q,
        type: typeParam,
        src: srcParam,
        tag: tagParam,
        tagLabel,
        tags: tagOptions,
        sort,
        types: view.types,
        sources: view.sources,
        resultCount,
        review: filters.review,
        gate: filters.gate,
        view: filters.view,
        gates: gateOptions
      },
      user,
      siteLang
    ),
    200,
    headers
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}

// ---------------------------------------------------------------------------
// Library: all published sources as JSON for the Nut citation picker.
// The snapshot carries the published catalogue (54 sources); cited_concepts is
// a 0..n count so uncited published sources still appear in the picker.
// ---------------------------------------------------------------------------

export async function librarySourcesApi(env: Env): Promise<Response> {
  const snapshot = await snap(env);
  if (!snapshot) return apiError(503, "snapshot_unavailable", "The catalogue is temporarily unavailable. Try again shortly.");
  const conceptCount = new Map<string, number>();
  for (const c of snapshot.concepts) {
    const seen = new Set<string>();
    for (const ev of c.evidence) {
      for (const ref of ev.sources) {
        if (seen.has(ref.source_id)) continue;
        seen.add(ref.source_id);
        conceptCount.set(ref.source_id, (conceptCount.get(ref.source_id) ?? 0) + 1);
      }
    }
  }
  const items = snapshot.sources
    .map((s) => ({
      public_id: s.public_id,
      title: s.title,
      author: s.author,
      publisher: s.publisher,
      year: s.year,
      source_type: s.source_type,
      identifier: s.identifier,
      url: s.url,
      page_url: `/sources/${s.public_id}`,
      cited_concepts: conceptCount.get(s.public_id) ?? 0
    }))
    .sort((a, b) => b.cited_concepts - a.cited_concepts || a.title.localeCompare(b.title) || a.public_id.localeCompare(b.public_id));
  return json({ total: items.length, items }, 200, { "cache-control": "public, max-age=300" });
}

// ---------------------------------------------------------------------------
// Library: approved sources and the concepts citing them
// ---------------------------------------------------------------------------

interface SourceCountRow {
  public_id: string;
  title: string;
  author: string | null;
  publisher: string | null;
  year: number | null;
  source_type: string;
  concept_count: number;
  langs: Language[];
  completeness: "partial" | "full" | null;
  search_text: string;
}

const PER_PAGE_LIBRARY = 24;

export type LibrarySort = "concepts" | "alpha" | "newest";

/**
 * /library (== /sources): published sources that at least one published
 * concept cites, built from the snapshot only. Search, filters, sort and
 * pagination all live in the URL (?q=&type=&year=&author=&lang=&sort=&page=).
 * Filter options are derived from the data itself, so an empty filter
 * (e.g. a type with no cited sources) never appears. The language filter
 * narrows by the languages of the citing concepts' labels, which is the
 * only language signal the snapshot carries for a source. Default sort:
 * most linked concepts first.
 */
export async function sourcesPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (!isGet(request)) return methodNotAllowed();
  const user = await pageUser(request, env);
  const siteLang = pageLang(request, url);
  const headers = langHeaders(request, url, siteLang);

  const snapshot = await snap(env);
  if (!snapshot) return busyHtml(request, siteLang);

  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const typeParam = (url.searchParams.get("type") ?? "").trim();
  const yearParam = (url.searchParams.get("year") ?? "").trim();
  const authorParam = (url.searchParams.get("author") ?? "").trim();
  const langParam = url.searchParams.get("lang");
  const filterLang: Language | null = isLanguage(langParam) ? langParam : null;
  const sortRaw = (url.searchParams.get("sort") ?? "concepts").trim();
  const sort: LibrarySort = sortRaw === "alpha" || sortRaw === "newest" ? sortRaw : "concepts";
  const requestedPage = parsePage(url);

  // Concept count + label languages per cited source, from the evidence.
  const conceptCount = new Map<string, number>();
  const sourceLangs = new Map<string, Set<Language>>();
  for (const c of snapshot.concepts) {
    const seen = new Set<string>();
    for (const ev of c.evidence) {
      for (const ref of ev.sources) {
        if (!seen.has(ref.source_id)) {
          seen.add(ref.source_id);
          conceptCount.set(ref.source_id, (conceptCount.get(ref.source_id) ?? 0) + 1);
        }
        let set = sourceLangs.get(ref.source_id);
        if (!set) { set = new Set(); sourceLangs.set(ref.source_id, set); }
        for (const l of c.labels) {
          if (l.type === "preferred" && isLanguage(l.lang)) set.add(l.lang);
        }
      }
    }
  }

  const rows: SourceCountRow[] = snapshot.sources
    .filter((s) => conceptCount.has(s.public_id))
    .map((s) => {
      // Access-note signal only: some imported sources declare themselves a
      // partial/excerpt copy in free text. Anything else stays unmarked —
      // the schema has no completeness column, so we never invent one.
      const note = normalizeArabic(s.access_note ?? "");
      const completeness: SourceCountRow["completeness"] =
        /\b(partial|excerpt|مقتطف|جزء|ناقص)\b/.test(note) ? "partial" : null;
      return {
        public_id: s.public_id,
        title: s.title,
        author: s.author,
        publisher: s.publisher,
        year: s.year,
        source_type: s.source_type,
        concept_count: conceptCount.get(s.public_id) ?? 0,
        langs: [...(sourceLangs.get(s.public_id) ?? [])].sort(),
        completeness,
        search_text: [s.title, s.author ?? "", s.publisher ?? "", s.public_id, s.source_type, s.year ? String(s.year) : ""].join(" ")
      };
    });

  // Options come from the real data (cited sources only).
  const types = [...new Set(rows.map((r) => r.source_type))].sort((a, b) => a.localeCompare(b));
  const years = [...new Set(rows.map((r) => r.year).filter((y): y is number => y !== null))].sort((a, b) => b - a);
  const authors = [...new Set(rows.map((r) => r.author || r.publisher).filter((a): a is string => Boolean(a)))].sort((a, b) => sortKey(a).localeCompare(sortKey(b), "ar"));
  const langs = LANGS.filter((l) => rows.some((r) => (r.langs ?? []).includes(l)));

  const needle = q ? normalizeArabic(q) : "";
  const filtered = rows.filter((r) => {
    if (typeParam && r.source_type !== typeParam) return false;
    if (yearParam && String(r.year ?? "") !== yearParam) return false;
    if (authorParam && (r.author || r.publisher || "") !== authorParam) return false;
    if (filterLang && !(r.langs ?? []).includes(filterLang)) return false;
    if (needle && !normalizeArabic(r.search_text ?? "").includes(needle)) return false;
    return true;
  });

  const byTitle = (a: SourceCountRow, b: SourceCountRow) =>
    sortKey(a.title).localeCompare(sortKey(b.title), "ar") || a.public_id.localeCompare(b.public_id);
  if (sort === "alpha") {
    filtered.sort(byTitle);
  } else if (sort === "newest") {
    filtered.sort((a, b) => (b.year ?? -Infinity) - (a.year ?? -Infinity) || byTitle(a, b));
  } else {
    filtered.sort((a, b) => b.concept_count - a.concept_count || byTitle(a, b));
  }

  const total = rows.length;
  const resultCount = filtered.length;
  const pages = pageCount(resultCount, PER_PAGE_LIBRARY);
  const page = Math.min(requestedPage, pages);
  const pageSources = paginate(filtered, page, PER_PAGE_LIBRARY);

  const response = html(
    renderSourcesPage(
      url.origin,
      {
        sources: pageSources,
        total,
        resultCount,
        q,
        type: typeParam,
        year: yearParam,
        author: authorParam,
        sort,
        page,
        pages,
        types,
        years,
        authors,
        langs,
        filterLang,
        path: url.pathname.replace(/\/+$/, "") === "/library" ? "/library" : "/sources"
      },
      user,
      siteLang
    ),
    200,
    headers
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}

interface SourceDetailRow {
  public_id: string;
  title: string;
  author: string | null;
  publisher: string | null;
  year: number | null;
  source_type: string;
  identifier: string | null;
  url: string | null;
  access_note: string | null;
  license: string | null;
}

interface SourceConceptRow {
  public_id: string;
  canonical_url: string;
  label: string | null;
  page_title: string;
  locators: string[];
}

export async function sourcePage(
  request: Request,
  env: Env,
  url: URL,
  publicId: string
): Promise<Response> {
  if (!isGet(request)) return methodNotAllowed();
  const user = await pageUser(request, env);
  const lang = pageLang(request, url);
  const headers = langHeaders(request, url, lang);

  if (!/^SAL-SRC-[0-9]{6}$/.test(publicId)) {
    return html(renderNotFoundPage(url.origin, lang), 404, headers);
  }

  const snapshot = await snap(env);
  if (!snapshot) return busyHtml(request, lang);
  const sourceSnap = snapshot.sources.find((s) => s.public_id === publicId);
  if (!sourceSnap) return html(renderNotFoundPage(url.origin, lang), 404, headers);
  const source = {
    public_id: sourceSnap.public_id,
    title: sourceSnap.title,
    author: sourceSnap.author,
    publisher: sourceSnap.publisher,
    year: sourceSnap.year,
    source_type: sourceSnap.source_type,
    identifier: sourceSnap.identifier,
    url: sourceSnap.url,
    access_note: sourceSnap.access_note,
    license: sourceSnap.license
  };
  const concepts = {
    results: snapshot.concepts
      .filter((c) => c.evidence.some((ev) => ev.sources.some((s) => s.source_id === publicId)))
      .sort((a, b) => a.public_id.localeCompare(b.public_id))
      .map((c) => {
        const locators: string[] = [];
        for (const ev of c.evidence) {
          for (const ref of ev.sources) {
            if (ref.source_id !== publicId) continue;
            const loc = (ref.locator ?? ev.locator ?? "").trim();
            if (loc && !locators.includes(loc)) locators.push(loc);
          }
        }
        return {
          public_id: c.public_id,
          canonical_url: c.canonical_url,
          // Page language first, then Arabic (source detail already fell back
          // to Arabic labels before); keep the fallback chain explicit.
          label: labelIn(c, lang) || labelIn(c, "ar") || "",
          page_title: c.page_title,
          locators
        };
      })
  } as { results: SourceConceptRow[] };

  const response = html(
    renderSourcePage(
      url.origin,
      {
        public_id: source.public_id,
        title: source.title,
        author: source.author,
        publisher: source.publisher,
        year: source.year,
        source_type: source.source_type,
        identifier: source.identifier,
        url: source.url,
        access_note: source.access_note,
        license: source.license,
        concepts: concepts.results.map((concept) => ({
          public_id: concept.public_id,
          canonical_url: concept.canonical_url,
          label: concept.label ?? "",
          page_title: concept.page_title,
          locators: concept.locators
        }))
      },
      user,
      lang
    ),
    200,
    headers
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}

// ---------------------------------------------------------------------------
// Lingua: preferred labels side by side
// ---------------------------------------------------------------------------

const PER_PAGE_LINGUA = 50;

export async function linguaPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (!isGet(request)) return methodNotAllowed();
  const user = await pageUser(request, env);
  const lang = pageLang(request, url);
  const headers = langHeaders(request, url, lang);

  const missingOnly = url.searchParams.get("missing") === "1";
  const query = url.searchParams.get("q")?.slice(0, 120) ?? "";
  const requestedPage = parsePage(url);

  const snapshot = await snap(env);
  if (!snapshot) return busyHtml(request, lang);
  const rows = { results: snapshot.concepts.map((c) => {
    const e = conceptToEntry(c);
    return { concept_pk: c.id, public_id: c.public_id, canonical_url: c.canonical_url, lang: "", text: "", _labels: e.labels };
  }) } as unknown as { results: Array<PreferredLabelRow & { _labels?: Map<Language, string> }> };
  // Expand into per-language rows the loop below expects.
  const expanded: Array<PreferredLabelRow & { _labels?: Map<Language, string> }> = [];
  for (const c of snapshot.concepts) {
    const e = conceptToEntry(c);
    if (!e.labels.size) {
      expanded.push({ concept_pk: c.id, public_id: c.public_id, canonical_url: c.canonical_url, page_title: c.page_title, lang: "", text: "" });
    }
    for (const [l, text] of e.labels) {
      expanded.push({ concept_pk: c.id, public_id: c.public_id, canonical_url: c.canonical_url, page_title: c.page_title, lang: l, text });
    }
  }
  (rows as { results: typeof expanded }).results = expanded;

  interface LinguaEntry {
    public_id: string;
    canonical_url: string;
    ar: string | null;
    en: string | null;
    fr: string | null;
    translationReviewed: boolean;
    origin: "ai" | "human" | "mixed" | "unspecified";
    searchText: string;
  }
  const byConcept = new Map<number, LinguaEntry>();
  for (const row of rows.results) {
    let entry = byConcept.get(row.concept_pk);
    if (!entry) {
      entry = { public_id: row.public_id, canonical_url: row.canonical_url, ar: null, en: null, fr: null, translationReviewed: false, origin: "unspecified", searchText: "" };
      byConcept.set(row.concept_pk, entry);
    }
    if (row.lang && row.text && isLanguage(row.lang)) {
      entry[row.lang as Language] = row.text;
    }
  }
  // Fill review + origin from the snapshot itself: the editorial flag says
  // whether a human reviewed the translation; statement authorship says
  // where the labels came from. No editorial row means never reviewed.
  for (const c of snapshot.concepts) {
    const entry = byConcept.get(c.id);
    if (!entry) continue;
    const status = c.editorial?.translation_review_status;
    entry.translationReviewed = status === "reviewed";
    const auths = new Set((c.statements ?? []).map((s) => String(s.authorship)));
    const hasAi = auths.has("ai_draft");
    const hasHuman = [...auths].some((a) => a && a !== "ai_draft");
    entry.origin = hasAi && hasHuman ? "mixed" : hasAi ? "ai" : hasHuman ? "human" : "unspecified";
    entry.searchText = [c.public_id, c.page_title, entry.ar ?? "", entry.en ?? "", entry.fr ?? ""].join(" ");
  }

  const complete = (entry: LinguaEntry) => Boolean(entry.ar && entry.en && entry.fr);
  const all = [...byConcept.values()];
  const counts = {
    complete: all.filter(complete).length,
    incomplete: all.filter((entry) => !complete(entry)).length
  };
  const needle = query ? normalizeArabic(query) : "";
  const matches = (entry: LinguaEntry) => !needle || normalizeArabic(entry.searchText).includes(needle);
  const visible = all.filter((entry) => (!missingOnly || !complete(entry)) && matches(entry));
  const firstIncomplete = all.find((entry) => !complete(entry));
  const pages = pageCount(visible.length, PER_PAGE_LINGUA);
  const page = Math.min(requestedPage, pages);
  const pageRows = paginate(visible, page, PER_PAGE_LINGUA).map((entry) => ({
    public_id: entry.public_id,
    canonical_url: entry.canonical_url,
    ar: entry.ar,
    en: entry.en,
    fr: entry.fr,
    complete: complete(entry),
    translationReviewed: entry.translationReviewed,
    origin: entry.origin,
    search_text: entry.searchText
  }));

  const response = html(
    renderLinguaPage(
      url.origin,
      {
        rows: pageRows,
        total: all.length,
        missingOnly,
        query,
        resultCount: visible.length,
        page,
        pages,
        counts,
        firstIncompleteUrl: firstIncomplete ? firstIncomplete.canonical_url : null
      },
      user,
      lang
    ),
    200,
    headers
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}

// ---------------------------------------------------------------------------
// Knowledge tree from approved broader/narrower relations.
// Direction (SKOS): a "broader" row goes from the narrower concept to the
// broader one (from is the child, to is the parent). A "narrower" row is
// the inverse view of the same edge and is also honoured.
// ---------------------------------------------------------------------------

interface ConceptLiteRow {
  id: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
  label: string | null;
}

interface TreeEdgeRow {
  from_id: number;
  to_id: number;
  relation_type: string;
}

export async function loadTreeGraph(env: Env): Promise<{
  concepts: Map<number, ConceptLiteRow>;
  children: Map<number, number[]>;
  parents: Map<number, number[]>;
}> {
  const snapshot = await snap(env);
  const concepts = new Map<number, ConceptLiteRow>();
  const children = new Map<number, Set<number>>();
  const parents = new Map<number, Set<number>>();
  if (!snapshot) return { concepts, children: new Map(), parents: new Map() };
  for (const c of snapshot.concepts) {
    concepts.set(c.id, {
      id: c.id,
      public_id: c.public_id,
      canonical_url: c.canonical_url,
      page_title: c.page_title,
      label: labelIn(c, "ar") || null
    });
  }
  const byPub = new Map(snapshot.concepts.map((c) => [c.public_id, c.id] as const));
  const addEdge = (parent: number, child: number) => {
    if (parent === child || !concepts.has(parent) || !concepts.has(child)) return;
    const childSet = children.get(parent) ?? new Set<number>();
    childSet.add(child);
    children.set(parent, childSet);
    const parentSet = parents.get(child) ?? new Set<number>();
    parentSet.add(parent);
    parents.set(child, parentSet);
  };
  for (const edge of snapshot.relations) {
    if (edge.type !== "broader" && edge.type !== "narrower") continue;
    const from = byPub.get(edge.from_id);
    const to = byPub.get(edge.to_id);
    if (from === undefined || to === undefined) continue;
    if (edge.type === "broader") addEdge(to, from);
    else addEdge(from, to);
  }
  return {
    concepts,
    children: new Map([...children.entries()].map(([key, value]) => [key, [...value].sort((a, b) => a - b)])),
    parents: new Map([...parents.entries()].map(([key, value]) => [key, [...value].sort((a, b) => a - b)]))
  };
}

export function liteOf(row: ConceptLiteRow): { public_id: string; canonical_url: string; label: string; page_title: string } {
  return {
    public_id: row.public_id,
    canonical_url: row.canonical_url,
    label: row.label ?? "",
    page_title: row.page_title
  };
}

function countDescendants(start: number, children: Map<number, number[]>): number {
  const seen = new Set<number>();
  const stack = [...(children.get(start) ?? [])];
  while (stack.length) {
    const current = stack.pop()!;
    if (seen.has(current)) continue;
    seen.add(current);
    for (const next of children.get(current) ?? []) stack.push(next);
  }
  return seen.size;
}

function breadcrumbTo(
  start: number,
  parents: Map<number, number[]>,
  concepts: Map<number, ConceptLiteRow>
): Array<{ public_id: string; canonical_url: string; label: string; page_title: string }> {
  const path: number[] = [];
  const seen = new Set<number>();
  let current: number | undefined = start;
  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    path.unshift(current);
    const parentList: number[] = parents.get(current) ?? [];
    current = parentList.length ? parentList[0] : undefined;
  }
  const breadcrumb: Array<{ public_id: string; canonical_url: string; label: string; page_title: string }> = path
    .map((id) => concepts.get(id))
    .filter((row): row is ConceptLiteRow => Boolean(row))
    .map(liteOf);
  return breadcrumb;
}

const TREE_MAX_LEVELS = 64;

interface TreeBuildNode {
  public_id: string;
  child_count: number;
  descendant_count: number;
  relation_count: number;
  concept_class: string | null;
  search_text: string;
  children: TreeBuildNode[];
}

/**
 * Build the nested tree for /tree from the snapshot directly: labels in
 * the page language plus every label for in-page search, direct/total
 * descendant counts with cycle protection, and multi-parent concepts
 * repeated under each parent (the graph is a DAG, cycles are cut).
 */
function buildTreeNodes(snapshot: Snapshot, lang: Language): { roots: TreeBuildNode[] } {
  const byId = new Map<number, SnapshotConcept>();
  const byPub = new Map<string, SnapshotConcept>();
  for (const c of snapshot.concepts) { byId.set(c.id, c); byPub.set(c.public_id, c); }

  const childrenOf = new Map<number, Set<number>>();
  const parentsOf = new Map<number, Set<number>>();
  const addEdge = (parent: number, child: number) => {
    if (parent === child || !byId.has(parent) || !byId.has(child)) return;
    const cs = childrenOf.get(parent) ?? new Set<number>(); cs.add(child); childrenOf.set(parent, cs);
    const ps = parentsOf.get(child) ?? new Set<number>(); ps.add(parent); parentsOf.set(child, ps);
  };
  for (const edge of snapshot.relations) {
    if (edge.type !== "broader" && edge.type !== "narrower") continue;
    const from = byPub.get(edge.from_id); const to = byPub.get(edge.to_id);
    if (!from || !to) continue;
    if (edge.type === "broader") addEdge(to.id, from.id);
    else addEdge(from.id, to.id);
  }

  const labelOfConcept = (c: SnapshotConcept): string =>
    labelIn(c, lang) || labelIn(c, "ar") || labelIn(c, "en") || labelIn(c, "fr") || c.page_title || c.public_id;

  const countBelow = (start: number, seen: Set<number>): number => {
    let total = 0;
    for (const kid of childrenOf.get(start) ?? []) {
      if (seen.has(kid)) continue;
      seen.add(kid);
      total += 1 + countBelow(kid, seen);
    }
    return total;
  };

  const build = (id: number, path: Set<number>, level: number): TreeBuildNode | null => {
    const c = byId.get(id);
    if (!c || level > TREE_MAX_LEVELS) return null;
    const kids = [...(childrenOf.get(id) ?? [])]
      .map((kid) => byId.get(kid))
      .filter((k): k is SnapshotConcept => Boolean(k))
      .sort((a, b) => sortKey(labelOfConcept(a)).localeCompare(sortKey(labelOfConcept(b)), "ar") || a.public_id.localeCompare(b.public_id));
    const childNodes: TreeBuildNode[] = [];
    for (const kid of kids) {
      if (path.has(kid.id)) continue;
      const node = build(kid.id, new Set([...path, kid.id]), level + 1);
      if (node) childNodes.push(node);
    }
    return {
      public_id: c.public_id,
      child_count: childNodes.length,
      descendant_count: countBelow(id, new Set([id])),
      relation_count: c.relations.length,
      concept_class: c.concept_class ?? null,
      search_text: [...c.labels.map((l) => l.text), c.public_id, c.page_title].join(" "),
      children: childNodes
    };
  };

  const rootConcepts = snapshot.concepts
    .filter((c) => !(parentsOf.get(c.id) ?? new Set()).size)
    .sort((a, b) => sortKey(labelOfConcept(a)).localeCompare(sortKey(labelOfConcept(b)), "ar") || a.public_id.localeCompare(b.public_id));
  const roots: TreeBuildNode[] = [];
  for (const c of rootConcepts) {
    const node = build(c.id, new Set([c.id]), 0);
    if (node) roots.push(node);
  }
  return { roots };
}

function toTreeRow(node: TreeBuildNode, snapshot: Snapshot, lang: Language): TreeNodeRow {
  const c = conceptByPublicId(snapshot, node.public_id);
  const text = c ? (labelIn(c, lang) || labelIn(c, "ar") || labelIn(c, "en") || labelIn(c, "fr") || c.page_title || c.public_id) : node.public_id;
  const shown = node.children.slice(0, TREE_CHILD_LIMIT);
  return {
    public_id: node.public_id,
    canonical_url: c?.canonical_url ?? `/c/${node.public_id}`,
    label: text,
    page_title: c?.page_title ?? node.public_id,
    concept_class: node.concept_class,
    relation_count: node.relation_count,
    child_count: node.child_count,
    descendant_count: node.descendant_count,
    search_text: node.search_text,
    extra_children: Math.max(0, node.children.length - shown.length),
    children: shown.map((kid) => toTreeRow(kid, snapshot, lang))
  };
}

export async function treeHomePage(request: Request, env: Env, url: URL): Promise<Response> {
  if (!isGet(request)) return methodNotAllowed();
  const snapshot = await snap(env);
  const lang = pageLang(request, url);
  if (!snapshot) return busyHtml(request, lang);
  const user = await pageUser(request, env);
  const headers = langHeaders(request, url, lang);

  const focusRaw = (url.searchParams.get("focus") ?? "").trim();
  const focus = /^SAL-CON-[0-9]{6}$/.test(focusRaw) ? focusRaw : "";

  const { roots: builtRoots } = buildTreeNodes(snapshot, lang);
  const primary: TreeNodeEntry[] = [];
  const lone: TreeNodeEntry[] = [];
  for (const node of builtRoots) {
    const entry: TreeNodeEntry = toTreeRow(node, snapshot, lang);
    (entry.child_count > 0 ? primary : lone).push(entry);
  }

  const response = html(
    renderTreeHomePage(url.origin, { primary, lone }, snapshot.concepts.length, user, lang, "dark", focus),
    200,
    headers
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function treeConceptPage(
  request: Request,
  env: Env,
  url: URL,
  publicId: string
): Promise<Response> {
  if (!isGet(request)) return methodNotAllowed();
  const user = await pageUser(request, env);
  const lang = pageLang(request, url);
  const headers = langHeaders(request, url, lang);

  if (!/^SAL-CON-[0-9]{6}$/.test(publicId)) {
    return html(renderNotFoundPage(url.origin, lang), 404, headers);
  }

  const graph = await loadTreeGraph(env);
  const concept = [...graph.concepts.values()].find((row) => row.public_id === publicId);
  if (!concept) return html(renderNotFoundPage(url.origin, lang), 404, headers);

  const childRows = (graph.children.get(concept.id) ?? [])
    .map((id) => graph.concepts.get(id))
    .filter((row): row is ConceptLiteRow => Boolean(row))
    .map(liteOf);
  const parentRows = (graph.parents.get(concept.id) ?? [])
    .map((id) => graph.concepts.get(id))
    .filter((row): row is ConceptLiteRow => Boolean(row))
    .map(liteOf);

  const response = html(
    renderTreeConceptPage(
      url.origin,
      {
        ...liteOf(concept),
        children: childRows,
        parents: parentRows,
        breadcrumb: breadcrumbTo(concept.id, graph.parents, graph.concepts),
        total_descendants: countDescendants(concept.id, graph.children)
      },
      user,
      lang
    ),
    200,
    headers
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}

// Keep the escaper reachable for future templates in this module.
export { escapeHtml };
