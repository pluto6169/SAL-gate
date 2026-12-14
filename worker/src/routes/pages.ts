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
import { normalizeArabic } from "../lib/arabic";
import { runSearch, validateSearchQuery } from "./search";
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
    const response = html(renderNotFoundPage(url.origin), 404);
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

  const response =
    requested && !available.includes(requested)
      ? html(renderConceptLanguageUnavailable(concept, url.origin, requested, available), 200, headers)
      : html(renderConceptPage(concept, url.origin, lang, available, workspace), 200, headers);

  return request.method === "HEAD" ? new Response(null, response) : response;
}

export function missingConceptPage(request: Request, url: URL): Response {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  return html(renderNotFoundPage(url.origin), 404);
}

export async function sitemap(env: Env, url: URL, request: Request): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();

  const rows = await env.DB.prepare(
    `SELECT public_id, updated_at FROM concepts
     WHERE lifecycle_state = 'published'
     ORDER BY public_id`
  ).all<{ public_id: string; updated_at: string }>();

  const response = new Response(renderSitemap(rows.results, url.origin), {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300"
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
  const found = await currentUser(request, env);
  const user = found ? found.user : null;

  // A search page is a page: always 200. Form problems are shown inside the page,
  // never as a bare error status. The JSON API keeps its own 400 codes.
  const fail = (error: string) =>
    renderSearchResultsPage(url.origin, { query: rawQuery, lang, items: [], suggestions: [], error }, user);

  const validation = validateSearchQuery(rawQuery, normalizeArabic(rawQuery));
  if (!validation.ok) {
    const response = html(
      fail(
        validation.code === "query_too_long"
          ? "البحث طويل أو فيه كلمات كتير. اختصر البحث وحاول تاني."
          : "اكتب حرفين على الأقل للبحث."
      )
    );
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  if (langParam && !lang) {
    const response = html(fail("لغة البحث غير مدعومة. اختر العربية أو الإنجليزية أو الفرنسية."));
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  let outcome;
  try {
    outcome = await runSearch(env, rawQuery, lang, 20);
  } catch {
    const response = html(fail("تعذر تنفيذ البحث حاليًا. حاول مرة أخرى."));
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  const response = html(
    renderSearchResultsPage(
      url.origin,
      { query: outcome.query, lang: outcome.lang, items: outcome.items, suggestions: outcome.suggestions },
      user
    )
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}
