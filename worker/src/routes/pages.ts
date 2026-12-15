import { currentUser } from "../lib/accounts";
import {
  renderConceptLanguageUnavailable,
  renderConceptPage,
  renderNotFoundPage,
  renderRobots,
  renderSearchResultsPage,
  renderSitemap,
  type Language
} from "../lib/html";
import { loadConcept } from "./concepts";
import { loadTreeGraph, liteOf } from "./products";
import { normalizeArabic } from "../lib/arabic";
import { isLanguage as siteIsLanguage, languageCookieHeader, siteLanguage, siteTheme, t } from "../lib/i18n";
import { tagSlug } from "./tags";
import { runSearch, validateSearchQuery } from "./search";
import { snap, conceptByPublicId, labelIn } from "../lib/snapshot-read";
import type { Env } from "../types";

const LANGS: Language[] = ["ar", "en", "fr"];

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

function isLanguage(value: string | null): value is Language {
  return value !== null && (LANGS as string[]).includes(value);
}

function langFromCookie(header: string | null): Language | null {
  if (!header) return null;
  const match = /(?:^|;\s*)sal-lang=(ar|en|fr)(?:;|$)/.exec(header);
  return match && isLanguage(match[1] ?? null) ? (match[1] as Language) : null;
}

export async function conceptPage(
  request: Request,
  env: Env,
  url: URL,
  publicId: string
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();

  const concept = /^SAL-CON-[0-9]{6}$/.test(publicId)
    ? await loadConcept(env, publicId)
    : null;

  if (!concept) {
    const response = html(renderNotFoundPage(url.origin, siteLanguage(request, url), siteTheme(request)), 404);
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  const languages = concept.languages.filter(isLanguage);
  const available: Language[] = languages.length ? languages : ["ar"];
  const explicit = url.searchParams.get("lang");
  const requested: Language | null = isLanguage(explicit) ? explicit : null;
  const stored = langFromCookie(request.headers.get("cookie"));
  const fallback = available.includes("ar") ? "ar" : available[0] ?? "ar";
  const lang: Language = requested ?? (stored && available.includes(stored) ? stored : fallback);

  const headers: Record<string, string> = {};
  if (requested) {
    headers["set-cookie"] = `sal-lang=${requested}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }

  const found = await currentUser(request, env);
  let workspace: Parameters<typeof renderConceptPage>[4] = { user: null, favorited: false, collections: [] };
  if (found) {
    const conceptId = concept.public_id;
    const fav = await env.DB.prepare(
      "SELECT concept_id FROM favorites WHERE user_id = ? AND concept_id = (SELECT id FROM concepts WHERE public_id = ?)"
    )
      .bind(found.user.id, conceptId)
      .first<{ concept_id: number }>();
    const cols = await env.DB.prepare(
      "SELECT id, name FROM collections WHERE user_id = ? ORDER BY updated_at DESC"
    )
      .bind(found.user.id)
      .all<{ id: number; name: string }>();
    workspace = { user: found.user, favorited: Boolean(fav), collections: cols.results };
  }

  // Tree children (direct narrower concepts) for the context panel.
  try {
    const graph = await loadTreeGraph(env);
    const me = [...graph.concepts.values()].find((c) => c.public_id === concept.public_id);
    if (me) {
      concept.treeChildren = (graph.children.get(me.id) ?? [])
        .map((id) => graph.concepts.get(id))
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
        .map(liteOf);
    }
  } catch {
    concept.treeChildren = [];
  }

  const response =
    requested && !available.includes(requested)
      ? html(renderConceptLanguageUnavailable(concept, url.origin, requested, available), 200, headers)
      : html(renderConceptPage(concept, url.origin, lang, available, workspace), 200, headers);

  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function conceptPreviewApi(env: Env, publicId: string): Promise<Response> {
  const concept = /^SAL-CON-[0-9]{6}$/.test(publicId) ? await loadConcept(env, publicId) : null;
  if (!concept) {
    return new Response(JSON.stringify({ error: "concept_not_found" }), {
      status: 404,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" }
    });
  }
  const preferred = concept.labels.find((l) => l.label_type === "preferred" && l.lang === "ar")?.text
    ?? concept.labels.find((l) => l.label_type === "preferred")?.text
    ?? concept.page_title;
  const definition = concept.statements.find((st) => st.statement_type === "definition");
  return new Response(JSON.stringify({
    public_id: concept.public_id,
    title: preferred,
    definition: definition?.text ?? "",
    status: concept.lifecycle_state,
    canonical_url: concept.canonical_url
  }), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" }
  });
}

export function missingConceptPage(request: Request, url: URL): Response {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  return html(renderNotFoundPage(url.origin, siteLanguage(request, url), siteTheme(request)), 404);
}

export async function sitemap(env: Env, url: URL, request: Request): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const snapshot = await snap(env);
  const rows = snapshot ? snapshot.concepts.map((c) => ({ public_id: c.public_id, updated_at: c.updated_at ?? "" })) : [];
  const response = new Response(renderSitemap(rows, url.origin), {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=60"
    }
  });
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export function robots(url: URL, request: Request): Response {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const response = new Response(renderRobots(url.origin), {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300"
    }
  });
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function searchPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();

  const rawQuery = (url.searchParams.get("q") ?? "").trim();
  const langParam = url.searchParams.get("lang");
  const lang: Language | null = isLanguage(langParam) ? langParam : null;
  const siteLang: Language = siteLanguage(request, url);
  const headers: Record<string, string> = {};
  if (siteIsLanguage(langParam)) headers["set-cookie"] = languageCookieHeader(siteLang);
  const tagParam = url.searchParams.get("tag");
  const snapshot = await snap(env);
  if (!snapshot) {
    const busyBody = renderNotFoundPage(url.origin, siteLang);
    const response = html(busyBody, 200, headers);
    return request.method === "HEAD" ? new Response(null, response) : response;
  }
  const tagList = snapshot.tags.map((tg) => ({ slug: tagSlug(tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")), text: tg.text ?? tg.label ?? "", lang: tg.lang ?? "ar" }));
  const tagFilter = tagParam ? tagList.find((row) => row.slug === tagParam) ?? null : null;
  const found = await currentUser(request, env);
  const user = found ? found.user : null;

  // Empty /search (no query, no tag): a proper start state, not an error.
  if (!rawQuery && !tagParam) {
    const popular = [...snapshot.concepts]
      .sort((a, b) => (b.relations?.length ?? 0) - (a.relations?.length ?? 0) || a.public_id.localeCompare(b.public_id))
      .slice(0, 6)
      .map((c) => ({
        public_id: c.public_id,
        canonical_url: c.canonical_url || `/c/${c.public_id}`,
        page_title: labelIn(c, siteLang) || labelIn(c, "ar") || c.page_title
      }));
    const response = html(
      renderSearchResultsPage(
        url.origin,
        { query: "", lang, items: [], suggestions: [], tag: null, tags: tagList, popular },
        user,
        siteLang
      ),
      200,
      headers
    );
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  // A search page is a page: always 200. Form problems are shown inside the page,
  // never as a bare error status. The JSON API keeps its own 400 codes.
  const fail = (error: string) =>
    renderSearchResultsPage(
      url.origin,
      { query: rawQuery, lang, items: [], suggestions: [], error, tag: tagFilter, tags: tagList },
      user,
      siteLang
    );

  const validation = validateSearchQuery(rawQuery, normalizeArabic(rawQuery));
  if (!validation.ok) {
    const response = html(
      fail(
        validation.code === "query_too_long"
          ? t(siteLang, "searchTooLongMsg")
          : t(siteLang, "searchTooShortMsg")
      )
    );
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  if (langParam && !lang) {
    const response = html(fail(t(siteLang, "searchLangUnsupportedMsg")), 200, headers);
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  let outcome;
  try {
    outcome = await runSearch(env, rawQuery, lang, 20);
  } catch {
    const response = html(fail(t(siteLang, "searchFailedMsg")), 200, headers);
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  let items = outcome.items;
  if (tagFilter) {
    const tagNormalized = normalizeArabic(decodeURIComponent(tagFilter.slug));
    const allowedIds = new Set<string>();
    for (const c of snapshot.concepts) {
      if ((c.tags ?? []).some((tg) => (tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")) === tagNormalized)) allowedIds.add(c.public_id);
    }
    items = items.filter((item: { public_id: string }) => allowedIds.has(item.public_id));
  }
  const response = html(
    renderSearchResultsPage(
      url.origin,
      { query: outcome.query, lang: outcome.lang, items, suggestions: outcome.suggestions, tag: tagFilter, tags: tagList },
      user,
      siteLang
    ),
    200,
    headers
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}
