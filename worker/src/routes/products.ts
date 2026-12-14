import { currentUser } from "../lib/accounts";
import { normalizeArabic } from "../lib/arabic";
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
  type Language
} from "../lib/html";
import { isLanguage as siteIsLanguage, languageCookieHeader, siteLanguage } from "../lib/i18n";
import type { Env } from "../types";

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

async function pageUser(request: Request, env: Env): Promise<{ display_name: string } | null> {
  const found = await currentUser(request, env);
  return found ? found.user : null;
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
  const user = await pageUser(request, env);
  const lang = pageLang(request, url);
  const headers = langHeaders(request, url, lang);
  const countRow = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS concepts,
       (SELECT COUNT(DISTINCT source_id) FROM statement_evidence
        JOIN statements st ON st.id = statement_evidence.statement_id
        JOIN concepts c ON c.id = st.concept_id AND c.lifecycle_state = 'published'
        WHERE st.status = 'approved' AND st.published_at IS NOT NULL
          AND st.authorship_type <> 'ai_draft') AS sources,
       (SELECT COUNT(*) FROM knowledge_schemes WHERE deleted_at IS NULL) AS schemes,
       (SELECT COUNT(DISTINCT t.id) FROM tags t
        JOIN concept_tags ct ON ct.tag_id = t.id
        JOIN concepts c ON c.id = ct.concept_id AND c.lifecycle_state = 'published'
        WHERE t.status = 'approved') AS tags`
  ).first<{ concepts: number; sources: number; schemes: number; tags: number }>();

  // Featured museum piece: the most recently published concept with labels.
  const featuredRow = await env.DB.prepare(
    `SELECT c.id, c.public_id, c.canonical_url, c.page_title, c.updated_at,
            (SELECT COUNT(*) FROM relations r
             WHERE r.status = 'approved'
               AND (r.from_concept_id = c.id OR r.to_concept_id = c.id)) AS relation_count
     FROM concepts c
     WHERE c.lifecycle_state = 'published'
     ORDER BY c.updated_at DESC, c.public_id DESC
     LIMIT 1`
  ).first<{ id: number; public_id: string; canonical_url: string; page_title: string; updated_at: string; relation_count: number }>();
  let featured: Parameters<typeof renderPortalPage>[4] = null;
  if (featuredRow) {
    const labelRows = await env.DB.prepare(
      `SELECT lang, text FROM labels
       WHERE concept_id = ? AND label_type = 'preferred'
         AND status = 'approved' AND published_at IS NOT NULL
       ORDER BY CASE lang WHEN 'ar' THEN 0 WHEN 'en' THEN 1 ELSE 2 END`
    ).bind(featuredRow.id).all<{ lang: string; text: string }>();
    const defRows = await env.DB.prepare(
      `SELECT lang, text FROM statements
       WHERE concept_id = ? AND statement_type = 'definition'
         AND status = 'approved' AND published_at IS NOT NULL
         AND authorship_type <> 'ai_draft'
       ORDER BY CASE lang WHEN 'ar' THEN 0 WHEN 'en' THEN 1 ELSE 2 END
       LIMIT 3`
    ).bind(featuredRow.id).all<{ lang: string; text: string }>();
    const labels = labelRows.results;
    const preferred = labels.find((l) => l.lang === lang)?.text
      ?? labels.find((l) => l.lang === "ar")?.text
      ?? labels[0]?.text
      ?? featuredRow.page_title;
    const excerpt = defRows.results.find((d) => d.lang === lang)?.text
      ?? defRows.results[0]?.text
      ?? "";
    const neighborRows = await env.DB.prepare(
      `SELECT target.page_title, target.canonical_url, r.relation_type AS type,
              (SELECT l.text FROM labels l
               WHERE l.concept_id = target.id AND l.label_type = 'preferred'
                 AND l.status = 'approved' AND l.published_at IS NOT NULL
               ORDER BY CASE l.lang WHEN 'ar' THEN 0 WHEN 'en' THEN 1 ELSE 2 END
               LIMIT 1) AS pref_text
       FROM relations r
       JOIN concepts target
         ON target.id = CASE WHEN r.from_concept_id = ? THEN r.to_concept_id
                             ELSE r.from_concept_id END
       WHERE (r.from_concept_id = ? OR r.to_concept_id = ?)
         AND r.status = 'approved' AND target.lifecycle_state = 'published'
       ORDER BY r.relation_type, target.page_title
       LIMIT 5`
    ).bind(featuredRow.id, featuredRow.id, featuredRow.id)
     .all<{ page_title: string; canonical_url: string; type: string; pref_text: string | null }>();
    featured = {
      public_id: featuredRow.public_id,
      canonical_url: featuredRow.canonical_url,
      title: preferred,
      labels: labels.map((l) => ({ lang: l.lang, text: l.text })),
      excerpt,
      relation_count: Number(featuredRow.relation_count ?? 0),
      updated_at: featuredRow.updated_at,
      neighbor_titles: neighborRows.results.map((r) => ({
        type: r.type,
        title: r.pref_text ?? r.page_title,
        canonical_url: r.canonical_url
      }))
    };
  }
  const response = html(
    renderPortalPage(
      url.origin,
      {
        concepts: Number(countRow?.concepts ?? 0),
        sources: Number(countRow?.sources ?? 0),
        schemes: Number(countRow?.schemes ?? 0),
        tags: Number(countRow?.tags ?? 0)
      },
      user,
      lang,
      featured
    ),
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

const PER_PAGE_GLOSSARY = 100;

function firstLetterOf(text: string): string {
  const normalized = normalizeArabic(text);
  return normalized.charAt(0) || "?";
}

function sortKey(text: string): string {
  return normalizeArabic(text);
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
  const requestedPage = parsePage(url);
  const user = await pageUser(request, env);

  // Every published concept with its preferred labels (all languages at once).
  const rows = await env.DB.prepare(
    `SELECT c.id AS concept_pk, c.public_id, c.canonical_url, c.page_title,
            l.lang, l.text
     FROM concepts c
     LEFT JOIN labels l
       ON l.concept_id = c.id
      AND l.label_type = 'preferred'
      AND l.status = 'approved'
      AND l.published_at IS NOT NULL
     WHERE c.lifecycle_state = 'published'
     ORDER BY c.public_id, l.lang`
  ).all<PreferredLabelRow>();

  interface Entry {
    public_id: string;
    canonical_url: string;
    page_title: string;
    labels: Map<Language, string>;
  }
  const byConcept = new Map<number, Entry>();
  for (const row of rows.results) {
    let entry = byConcept.get(row.concept_pk);
    if (!entry) {
      entry = {
        public_id: row.public_id,
        canonical_url: row.canonical_url,
        page_title: row.page_title,
        labels: new Map()
      };
      byConcept.set(row.concept_pk, entry);
    }
    if (row.lang && row.text && isLanguage(row.lang)) {
      entry.labels.set(row.lang as Language, row.text);
    }
  }

  const relevant = [...byConcept.values()].filter((entry) => {
    if (!filterLang) return true;
    return entry.labels.has(filterLang);
  });

  // Display label: the filtered language's preferred label, else Arabic,
  // else the first available language.
  const entries: GlossaryEntry[] = relevant.map((entry) => {
    const pick = (lang: Language) => entry.labels.get(lang);
    const chosenLang: Language =
      (filterLang && pick(filterLang) ? filterLang : null) ??
      (pick("ar") ? "ar" : null) ??
      (pick("en") ? "en" : null) ??
      (pick("fr") ? "fr" : null) ??
      "ar";
    return {
      letter: firstLetterOf(pick(chosenLang) ?? entry.page_title),
      label: pick(chosenLang) ?? entry.page_title,
      lang: chosenLang,
      public_id: entry.public_id,
      canonical_url: entry.canonical_url,
      page_title: entry.page_title
    };
  });

  entries.sort((a, b) => {
    const byKey = sortKey(a.label).localeCompare(sortKey(b.label), "ar");
    return byKey !== 0 ? byKey : a.public_id.localeCompare(b.public_id);
  });

  // Letters present in this filtered set, with counts.
  const counts: Record<string, number> = {};
  for (const entry of entries) counts[entry.letter] = (counts[entry.letter] ?? 0) + 1;
  const letters = Object.keys(counts).sort((a, b) => sortKey(a).localeCompare(sortKey(b), "ar"));

  const filtered = letterParam
    ? entries.filter((entry) => entry.letter === firstLetterOf(letterParam))
    : entries;

  const total = entries.length;
  const pages = pageCount(filtered.length, PER_PAGE_GLOSSARY);
  const page = Math.min(requestedPage, pages);
  const pageEntries = paginate(filtered, page, PER_PAGE_GLOSSARY);
  const strippedLetters = letters.filter((letter) => {
    const firstIndex = entries.findIndex((entry) => entry.letter === letter);
    return firstIndex >= PER_PAGE_GLOSSARY;
  });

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
        strippedLetters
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
}

export async function sourcesPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (!isGet(request)) return methodNotAllowed();
  const user = await pageUser(request, env);
  const lang = pageLang(request, url);
  const headers = langHeaders(request, url, lang);

  const rows = await env.DB.prepare(
    `SELECT s.public_id, s.title,
            a.display_name AS author,
            p.display_name AS publisher,
            s.year, s.source_type,
            COUNT(DISTINCT c.id) AS concept_count
     FROM sources s
     JOIN statement_evidence ev ON ev.source_id = s.id
     JOIN statements st ON st.id = ev.statement_id
       AND st.status = 'approved'
       AND st.published_at IS NOT NULL
       AND st.authorship_type <> 'ai_draft'
     JOIN concepts c ON c.id = st.concept_id AND c.lifecycle_state = 'published'
     LEFT JOIN agents a ON a.id = s.author_agent_id
     LEFT JOIN agents p ON p.id = s.publisher_agent_id
     GROUP BY s.id
     ORDER BY s.title, s.public_id`
  ).all<SourceCountRow>();

  const response = html(
    renderSourcesPage(url.origin, rows.results, rows.results.length, user, lang),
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

  const source = await env.DB.prepare(
    `SELECT s.public_id, s.title,
            a.display_name AS author,
            p.display_name AS publisher,
            s.year, s.source_type, s.identifier, s.url, s.access_note,
            l.code AS license
     FROM sources s
     LEFT JOIN agents a ON a.id = s.author_agent_id
     LEFT JOIN agents p ON p.id = s.publisher_agent_id
     LEFT JOIN licenses l ON l.id = s.license_id
     WHERE s.public_id = ?`
  )
    .bind(publicId)
    .first<SourceDetailRow>();

  if (!source) return html(renderNotFoundPage(url.origin, lang), 404, headers);

  const concepts = await env.DB.prepare(
    `SELECT c.public_id, c.canonical_url, l.text AS label, c.page_title
     FROM statement_evidence ev
     JOIN statements st ON st.id = ev.statement_id
       AND st.status = 'approved'
       AND st.published_at IS NOT NULL
       AND st.authorship_type <> 'ai_draft'
     JOIN concepts c ON c.id = st.concept_id AND c.lifecycle_state = 'published'
     JOIN sources s ON s.id = ev.source_id
     LEFT JOIN labels l
       ON l.concept_id = c.id
      AND l.label_type = 'preferred'
      AND l.lang = 'ar'
      AND l.status = 'approved'
      AND l.published_at IS NOT NULL
     WHERE s.public_id = ?
     GROUP BY c.id
     ORDER BY c.public_id`
  )
    .bind(publicId)
    .all<SourceConceptRow>();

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
          page_title: concept.page_title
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
  const requestedPage = parsePage(url);

  const rows = await env.DB.prepare(
    `SELECT c.id AS concept_pk, c.public_id, c.canonical_url, l.lang, l.text
     FROM concepts c
     LEFT JOIN labels l
       ON l.concept_id = c.id
      AND l.label_type = 'preferred'
      AND l.status = 'approved'
      AND l.published_at IS NOT NULL
     WHERE c.lifecycle_state = 'published'
     ORDER BY c.public_id`
  ).all<PreferredLabelRow>();

  interface LinguaEntry {
    public_id: string;
    canonical_url: string;
    ar: string | null;
    en: string | null;
    fr: string | null;
  }
  const byConcept = new Map<number, LinguaEntry>();
  for (const row of rows.results) {
    let entry = byConcept.get(row.concept_pk);
    if (!entry) {
      entry = { public_id: row.public_id, canonical_url: row.canonical_url, ar: null, en: null, fr: null };
      byConcept.set(row.concept_pk, entry);
    }
    if (row.lang && row.text && isLanguage(row.lang)) {
      entry[row.lang as Language] = row.text;
    }
  }

  const complete = (entry: LinguaEntry) => Boolean(entry.ar && entry.en && entry.fr);
  const all = [...byConcept.values()];
  const counts = {
    complete: all.filter(complete).length,
    incomplete: all.filter((entry) => !complete(entry)).length
  };
  const visible = missingOnly ? all.filter((entry) => !complete(entry)) : all;
  const pages = pageCount(visible.length, PER_PAGE_LINGUA);
  const page = Math.min(requestedPage, pages);
  const pageRows = paginate(visible, page, PER_PAGE_LINGUA).map((entry) => ({
    public_id: entry.public_id,
    canonical_url: entry.canonical_url,
    ar: entry.ar,
    en: entry.en,
    fr: entry.fr,
    complete: complete(entry)
  }));

  const response = html(
    renderLinguaPage(
      url.origin,
      { rows: pageRows, total: all.length, missingOnly, page, pages, counts },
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
  const conceptRows = await env.DB.prepare(
    `SELECT c.id, c.public_id, c.canonical_url, c.page_title,
            l.text AS label
     FROM concepts c
     LEFT JOIN labels l
       ON l.concept_id = c.id
      AND l.label_type = 'preferred'
      AND l.lang = 'ar'
      AND l.status = 'approved'
      AND l.published_at IS NOT NULL
     WHERE c.lifecycle_state = 'published'
     ORDER BY c.public_id`
  ).all<ConceptLiteRow>();

  const concepts = new Map<number, ConceptLiteRow>();
  for (const row of conceptRows.results) concepts.set(row.id, row);

  const edgeRows = await env.DB.prepare(
    `SELECT from_concept_id AS from_id, to_concept_id AS to_id, relation_type
     FROM relations
     WHERE status = 'approved'
       AND relation_type IN ('broader', 'narrower')
       AND from_concept_id IS NOT NULL
       AND to_concept_id IS NOT NULL`
  ).all<TreeEdgeRow>();

  const children = new Map<number, Set<number>>();
  const parents = new Map<number, Set<number>>();
  const addEdge = (parent: number, child: number) => {
    if (parent === child || !concepts.has(parent) || !concepts.has(child)) return;
    const childSet = children.get(parent) ?? new Set<number>();
    childSet.add(child);
    children.set(parent, childSet);
    const parentSet = parents.get(child) ?? new Set<number>();
    parentSet.add(parent);
    parents.set(child, parentSet);
  };

  for (const edge of edgeRows.results) {
    if (edge.relation_type === "broader") {
      // from = narrower (child), to = broader (parent)
      addEdge(edge.to_id, edge.from_id);
    } else {
      // narrower: from = broader (parent), to = narrower (child)
      addEdge(edge.from_id, edge.to_id);
    }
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

export async function treeHomePage(request: Request, env: Env, url: URL): Promise<Response> {
  if (!isGet(request)) return methodNotAllowed();
  const user = await pageUser(request, env);
  const lang = pageLang(request, url);
  const headers = langHeaders(request, url, lang);
  const graph = await loadTreeGraph(env);

  const roots = [...graph.concepts.values()]
    .filter((row) => !(graph.parents.get(row.id) ?? []).length)
    .map((row) => ({
      ...liteOf(row),
      child_count: (graph.children.get(row.id) ?? []).length,
      descendant_count: countDescendants(row.id, graph.children)
    }))
    .sort((a, b) => sortKey(a.label || a.page_title).localeCompare(sortKey(b.label || b.page_title), "ar"));

  const response = html(
    renderTreeHomePage(url.origin, roots, graph.concepts.size, user, lang),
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
