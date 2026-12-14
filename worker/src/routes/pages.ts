import {
  renderConceptLanguageUnavailable,
  renderConceptPage,
  renderNotFoundPage,
  renderRobots,
  renderSitemap,
  type Language
} from "../lib/html";
import { loadConcept } from "./concepts";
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

  const response =
    requested && !available.includes(requested)
      ? html(renderConceptLanguageUnavailable(concept, url.origin, requested, available), 200, headers)
      : html(renderConceptPage(concept, url.origin, lang, available), 200, headers);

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
