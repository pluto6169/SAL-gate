import { requireOwner } from "./lib/auth";
import { atlasPage } from "./routes/atlas";
import { apiError, json } from "./lib/responses";
import { handleAdmin } from "./routes/admin";
import { getConceptByPublicId, listConcepts } from "./routes/concepts";
import { conceptPage, missingConceptPage, robots, sitemap } from "./routes/pages";
import { handleHealth } from "./routes/health";
import { searchConcepts } from "./routes/search";
import {
  listPublicSchemes,
  nodePage,
  publicSchemeTree,
  schemeListPage,
  schemePage
} from "./routes/schemes";
import type { Env } from "./types";

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);

  if (url.pathname === "/sitemap.xml") {
    return sitemap(env, url, request);
  }

  if (url.pathname === "/robots.txt") {
    return robots(url, request);
  }

  const conceptMatch = url.pathname.match(/^\/c\/([^/]+)\/?$/);
  if (conceptMatch) {
    return conceptPage(request, env, url, conceptMatch[1] ?? "");
  }

  if (url.pathname === "/c" || url.pathname.startsWith("/c/")) {
    return missingConceptPage(request, url);
  }

  if (url.pathname === "/atlas" || url.pathname === "/atlas/") {
    return atlasPage(request, env, url);
  }

  if (url.pathname === "/t" || url.pathname === "/t/") {
    return schemeListPage(env, url, request);
  }

  const nodeMatch = url.pathname.match(/^\/t\/([^/]+)\/([^/]+)\/?$/);
  if (nodeMatch) {
    return nodePage(env, url, request, decodeURIComponent(nodeMatch[1]!), decodeURIComponent(nodeMatch[2]!));
  }

  const schemeMatch = url.pathname.match(/^\/t\/([^/]+)\/?$/);
  if (schemeMatch) {
    return schemePage(env, url, request, decodeURIComponent(schemeMatch[1]!));
  }

  if (url.pathname.startsWith("/t/")) {
    return schemeListPage(env, url, request);
  }

  if (parts[0] !== "api") {
    return apiError(
      404,
      "not_found",
      "Static pages come from the Assets binding on the Worker."
    );
  }

  const resource = parts[1];
  if (!resource) return apiError(404, "not_found", "No route matches this path.");

  if (resource === "health") {
    if (request.method !== "GET") {
      return apiError(405, "method_not_allowed", "Use GET.");
    }
    return handleHealth(env, url);
  }

  if (resource === "concepts") {
    if (request.method !== "GET") {
      return apiError(405, "method_not_allowed", "Use GET.");
    }
    if (parts.length === 2) return listConcepts(env, url);
    if (parts.length === 3) {
      const publicId = parts[2];
      if (!publicId) return apiError(404, "concept_not_found", "No published concept found.");
      return getConceptByPublicId(env, publicId);
    }
    return apiError(404, "not_found", "No route matches this path.");
  }

  if (resource === "schemes") {
    if (request.method !== "GET") {
      return apiError(405, "method_not_allowed", "Use GET.");
    }
    if (parts.length === 2) return listPublicSchemes(env);
    if (parts.length === 4 && parts[3] === "tree") {
      return publicSchemeTree(env, parts[2] ?? "");
    }
    return apiError(404, "not_found", "No route matches this path.");
  }

  if (resource === "search") {
    if (request.method !== "GET") {
      return apiError(405, "method_not_allowed", "Use GET.");
    }
    return searchConcepts(env, url);
  }

  if (resource === "admin") {
    const denied = requireOwner(request, env);
    if (denied) return denied;
    return handleAdmin(request, env, parts.slice(2));
  }

  return apiError(404, "not_found", "No route matches this path.");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await route(request, env);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("UNIQUE constraint failed")) {
        return apiError(409, "conflict", "This record already exists.");
      }
      console.error("request failed", error);
      return apiError(500, "internal_error", "The request failed.");
    }
  }
} satisfies ExportedHandler<Env>;
