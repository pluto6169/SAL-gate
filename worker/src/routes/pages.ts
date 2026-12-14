import { renderConceptPage, renderNotFoundPage, renderRobots, renderSitemap } from "../lib/html";
import { loadConcept } from "./concepts";
import type { Env } from "../types";

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=60"
    }
  });
}

function methodNotAllowed(): Response {
  return new Response("Use GET.", {
    status: 405,
    headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" }
  });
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

  const response = html(renderConceptPage(concept, url.origin));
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
