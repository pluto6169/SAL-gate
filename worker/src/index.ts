import { requireOwner } from "./lib/auth";
import {
  accountPage,
  forgotPage,
  handleAccountData,
  handleAuth,
  handleWorkspace,
  loginPage,
  logoutPage,
  registerPage,
  resetPage,
  verifyEmailPage
} from "./routes/accounts";
import { atlasPage } from "./routes/atlas";
import { apiError, json } from "./lib/responses";
import { TTL, cacheControl, cacheGet, cachePut } from "./lib/public-cache";
import { refreshSnapshotFingerprint } from "./lib/snapshot";
import { busyPage } from "./routes/preview";
import { siteLanguage, siteTheme } from "./lib/i18n";
import { handleAdmin } from "./routes/admin";
import { handleGapRadarApi, handleGapRadarPage } from "./routes/gap-radar";
import { handleAdminReview } from "./routes/admin-review";
import { getConceptByPublicId, listConcepts } from "./routes/concepts";
import { conceptPage, conceptPreviewApi, missingConceptPage, robots, searchPage, sitemap } from "./routes/pages";
import { handleAeo } from "./routes/aeo";
import {
  glossaryPage,
  linguaPage,
  librarySourcesApi,
  portalPage,
  sourcePage,
  sourcesPage,
  treeConceptPage,
  treeHomePage
} from "./routes/products";
import { handleHealth } from "./routes/health";
import { handleImportV2 } from "./routes/import-v2";
import { previewConceptPage, previewDiscoverApi, previewHomePage, previewPathApi, previewSearchApi, previewSourceConceptsApi } from "./routes/preview";
import { conceptPage as livingConceptPage, homePage as livingHomePage, statsApi, livingDiscoverApi, livingPathApi, livingSourceConceptsApi } from "./routes/living";
import { conceptAliasTarget } from "./lib/concept-alias";
import { searchConcepts, searchSuggest } from "./routes/search";

import { handleRagAdmin } from "./routes/rag";
import { assistantApi, assistantPage } from "./routes/assistant";
import { handleSubmissions, handleReviewers, suggestPage, reviewPage } from "./routes/submissions";
import { addUserTag, tagDetailPage, tagsPage } from "./routes/tags";
import { researchPage } from "./routes/research";
import { researchChatApi, researchHomePage, researchProjectApi, researchProjectPage } from "./routes/research-workspace";
import { compassPage } from "./routes/compass";
import { nutPage, nutTermsApi, nutWorkspaceApi } from "./routes/nut";
import { nutHypatiaApi } from "./lib/nut-ai";
import { handleWrite, writeCrossrefApi, writeDraftApi, writeExportApi } from "./routes/write";
import { handleWriteSharePage, writeShareApi } from "./routes/write-share";
import { isSeoArticlePath, seoArticlePage } from "./routes/seo-content";
import { listPublicSchemes,
  nodePage,
  publicSchemeTree,
  schemeListPage,
  schemePage
} from "./routes/schemes";
import type { Env } from "./types";

function isDatabaseError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /D1_ERROR|exceeded.*free tier|row read limit|no such table|SQLITE_|database is locked|database unavailable/i.test(message);
}

function publicTtlFor(url: URL, response: Response): number | null {
  const path = url.pathname;
  // /research renders fresh from D1 research_cache and live fallbacks; a
  // stale edge copy would hide retries and cache updates.
  if (path === "/research" || path === "/research/" || path === "/api/research/chat" || path === "/api/research/project") return null;
  // /nut HTML carries the signed-in account state and a no-store header.
  if (path === "/nut" || path === "/nut/") return null;
  // Research editor pages are private, noindex and carry the session header.
  if (/^\/(?:(?:en|fr)\/)?write(?:\/|$)/.test(path)) return null;
  if (path === "/compass" || path === "/compass/") return TTL.lists;
  if (url.pathname === "/" || url.pathname === "/index.html") return TTL.home;
  if (/^\/c\/SAL-CON-[0-9]{6}\/?$/.test(path)) return TTL.concept;
  if (path === "/glossary" || path === "/glossary/" || path === "/tree" || path === "/tree/" || path === "/lingua" || path === "/lingua/" || path.startsWith("/tree/")) return TTL.lists;
  if (path === "/atlas" || path === "/atlas/") return TTL.atlas;
  if (path === "/sources" || path === "/sources/" || path === "/tags" || path === "/tags/" || path === "/t" || path === "/t/" || path.startsWith("/t/") || path === "/search" || path === "/search/") return TTL.lists;
  if (path === "/api/search-suggest" || path === "/api/search/suggest") return TTL.stats;
  if (path === "/api/stats") return TTL.stats;
  if (path === "/api/nut/sources" || path === "/api/nut/terms") return TTL.lists;
  if (path === "/sitemap.xml" || path === "/robots.txt") return TTL.static;
  if (response.headers.get("content-type")?.includes("text/html")) return TTL.lists;
  return null;
}

function withCacheControl(response: Response, seconds: number): Response {
  const headers = new Headers(response.headers);
  const existing = headers.get("cache-control") ?? "";
  if (!existing.includes("no-store")) headers.set("cache-control", cacheControl(seconds));
  return new Response(response.body, { status: response.status, headers });
}

function isPublicHtmlOrJson(request: Request, url: URL, response: Response): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const ct = response.headers.get("content-type") ?? "";
  if (ct.includes("text/html") || ct.includes("application/json") || ct.includes("text/xml")) return true;
  return false;
}

async function route(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);

  if (url.pathname === "/admin/gap-radar" || url.pathname === "/admin/gap-radar/") {
    return handleGapRadarPage(request, env, url);
  }

  if (url.pathname === "/admin" || url.pathname === "/admin/" || url.pathname.startsWith("/admin/")) {
    const denied = requireOwner(request, env);
    if (denied || !env.ASSETS) {
      if (denied?.status === 401) {
        return new Response("لوحة الإدارة للمالك فقط. افتحها بـ OWNER_TOKEN من /admin/ في المتصفح بعد تسجيل الدخول الإداري.", {
          status: 403,
          headers: { "content-type": "text/plain; charset=utf-8" }
        });
      }
      return denied ?? apiError(404, "not_found", "Admin assets are not available.");
    }
    return env.ASSETS.fetch(request);
  }

  if (url.pathname === "/sitemap.xml") {
    return sitemap(env, url, request);
  }

  if (url.pathname === "/robots.txt") {
    return robots(url, request);
  }

  if (url.pathname === "/llms.txt" || url.pathname === "/llms-full.txt") {
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
  }

  // Public AEO/GEO pages (about, FAQ, concept pages) render from the static
  // bundle: no D1 read and no KV read.
  const aeoResponse = handleAeo(request, url);
  if (aeoResponse) return aeoResponse;

  const seoPath = url.pathname.replace(/\/+$/, "") || "/";
  const prefixedGuide = seoPath.match(/^\/(en|fr)(\/guide\/[^/]+)$/);
  if (prefixedGuide && isSeoArticlePath(prefixedGuide[2]!)) {
    return seoArticlePage(request, env, url, prefixedGuide[2]!, prefixedGuide[1] as "en" | "fr");
  }
  if (isSeoArticlePath(seoPath)) {
    return seoArticlePage(request, env, url, seoPath);
  }

  // Living Library production: / and /c/<id> (published only).
  if (url.pathname === "/") {
    return livingHomePage(request, env, url);
  }
  if (url.pathname === "/api/discovery-path") {
    if (request.method !== "GET" && request.method !== "HEAD") return apiError(405, "method_not_allowed", "Use GET.");
    return livingPathApi(env, url);
  }
  if (url.pathname === "/api/discover") {
    if (request.method !== "GET" && request.method !== "HEAD") return apiError(405, "method_not_allowed", "Use GET.");
    return livingDiscoverApi(env, url);
  }
  if (url.pathname === "/api/source-concepts") {
    if (request.method !== "GET" && request.method !== "HEAD") return apiError(405, "method_not_allowed", "Use GET.");
    return livingSourceConceptsApi(env, url);
  }
  if (url.pathname === "/api/stats") {
    return statsApi(request, env);
  }
  if (url.pathname === "/api/nut/sources") {
    if (request.method !== "GET" && request.method !== "HEAD") return apiError(405, "method_not_allowed", "Use GET.");
    return librarySourcesApi(env);
  }
  if (url.pathname === "/api/nut/terms") {
    if (request.method !== "GET" && request.method !== "HEAD") return apiError(405, "method_not_allowed", "Use GET.");
    return nutTermsApi(env);
  }
  if (url.pathname === "/api/nut/workspace") {
    return nutWorkspaceApi(request, env);
  }
  if (url.pathname === "/api/nut/hypatia") {
    return nutHypatiaApi(request, env);
  }
  if (url.pathname === "/api/write/draft" || url.pathname === "/api/write/draft/") {
    return writeDraftApi(request, env);
  }
  if (url.pathname === "/api/write/crossref" || url.pathname === "/api/write/crossref/") {
    return writeCrossrefApi(request, env);
  }
  if (url.pathname === "/api/write/export" || url.pathname === "/api/write/export/") {
    return writeExportApi(request);
  }
  const shareApi = await writeShareApi(request, env, url);
  if (shareApi) return shareApi;
  const writeSharePage = await handleWriteSharePage(request, env, url);
  if (writeSharePage) return writeSharePage;
  const writePage = await handleWrite(request, env, url);
  if (writePage) return writePage;
  const localizedConceptMatch = url.pathname.match(/^\/(en|fr)\/c\/(SAL-CON-[0-9]{6})\/?$/);
  if (localizedConceptMatch) {
    const pathLang = localizedConceptMatch[1] as "en" | "fr";
    const publicId = localizedConceptMatch[2] ?? "";
    const target = conceptAliasTarget(publicId);
    if (target) return redirect301(url, `/${pathLang}/c/${target}`);
    return livingConceptPage(request, env, url, publicId, pathLang);
  }
  const livingConceptMatch = url.pathname.match(/^\/c\/(SAL-CON-[0-9]{6})\/?$/);
  if (livingConceptMatch) {
    const publicId = livingConceptMatch[1] ?? "";
    const target = conceptAliasTarget(publicId);
    if (target) return redirect301(url, `/c/${target}`);
    return livingConceptPage(request, env, url, publicId);
  }

  const conceptMatch = url.pathname.match(/^\/c\/([^/]+)\/?$/);
  if (conceptMatch) {
    return conceptPage(request, env, url, conceptMatch[1] ?? "");
  }

  if (url.pathname === "/c" || url.pathname.startsWith("/c/")) {
    return missingConceptPage(request, url);
  }

  if (url.pathname === "/search" || url.pathname === "/search/") {
    return searchPage(request, env, url);
  }

  if (url.pathname === "/index.html") {
    if (request.method === "GET" || request.method === "HEAD") {
      return livingHomePage(request, env, url);
    }
    return apiError(405, "method_not_allowed", "Use GET.");
  }

  if (url.pathname === "/preview" || url.pathname === "/preview/") {
    return previewHomePage(request, env, url);
  }

  const previewConceptMatch = url.pathname.match(/^\/preview\/c\/([^/]+)\/?$/);
  if (previewConceptMatch) {
    return previewConceptPage(request, env, url, decodeURIComponent(previewConceptMatch[1] ?? ""));
  }

  if (url.pathname === "/rag" || url.pathname === "/rag/") {
    // One Hypatia experience: the old assistant URL redirects to /assistant.
    const target = new URL("/assistant", url.origin);
    target.search = url.search;
    return Response.redirect(target.toString(), 301);
  }

  if (url.pathname === "/assistant" || url.pathname === "/assistant/") {
    return assistantPage(request, env, url);
  }

  if (url.pathname === "/suggest" || url.pathname === "/suggest/") {
    return suggestPage(request, env, url);
  }

  if (url.pathname === "/review" || url.pathname === "/review/") {
    return reviewPage(request, env, url);
  }

  if (url.pathname === "/api/submissions" || url.pathname.startsWith("/api/submissions/") ||
      url.pathname === "/api/change-requests" || url.pathname === "/api/change-requests/" ||
      url.pathname === "/api/review" || url.pathname.startsWith("/api/review/")) {
    return handleSubmissions(request, env, parts.slice(1));
  }

  if (url.pathname === "/research" || url.pathname === "/research/") {
    if (url.searchParams.get("project")) return researchProjectPage(request, env, url, ctx);
    if (!url.searchParams.get("q") && !url.searchParams.get("concept") && !url.searchParams.get("tag") && !url.searchParams.get("share")) {
      const home = await researchHomePage(request, env, url);
      if (home) return home;
    }
    return researchPage(request, env, url, ctx);
  }

  if (url.pathname === "/api/research/chat" || url.pathname === "/api/research/chat/") {
    return researchChatApi(request, env, url, ctx);
  }

  if (url.pathname === "/api/research/project" || url.pathname === "/api/research/project/") {
    return researchProjectApi(request, env, url);
  }

  if (url.pathname === "/compass" || url.pathname === "/compass/") {
    return compassPage(request, env, url);
  }

  if (url.pathname === "/api/assistant" || url.pathname === "/api/assistant/") {
    return assistantApi(request, env, url);
  }

  if (url.pathname === "/tags" || url.pathname === "/tags/") {
    return tagsPage(request, env, url);
  }

  const tagMatch = url.pathname.match(/^\/tags\/([^/]+)\/?$/);
  if (tagMatch) {
    return tagDetailPage(request, env, url, decodeURIComponent(tagMatch[1] ?? ""));
  }

  const userTagMatch = url.pathname.match(/^\/api\/workspace\/concepts\/([^/]+)\/tags\/?$/);
  if (userTagMatch) {
    if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");
    return addUserTag(request, env, decodeURIComponent(userTagMatch[1] ?? ""));
  }

  if (url.pathname === "/glossary" || url.pathname === "/glossary/") {
    return glossaryPage(request, env, url);
  }

  if (url.pathname === "/sources" || url.pathname === "/sources/" || url.pathname === "/library" || url.pathname === "/library/") {
    return sourcesPage(request, env, url);
  }

  const sourceMatch = url.pathname.match(/^\/sources\/([^/]+)\/?$/);
  if (sourceMatch) {
    return sourcePage(request, env, url, decodeURIComponent(sourceMatch[1] ?? ""));
  }

  if (url.pathname === "/lingua" || url.pathname === "/lingua/") {
    return linguaPage(request, env, url);
  }

  if (url.pathname === "/tree" || url.pathname === "/tree/") {
    return treeHomePage(request, env, url);
  }

  const treeMatch = url.pathname.match(/^\/tree\/([^/]+)\/?$/);
  if (treeMatch) {
    return treeConceptPage(request, env, url, decodeURIComponent(treeMatch[1] ?? ""));
  }

  if (url.pathname === "/atlas" || url.pathname === "/atlas/") {
    return atlasPage(request, env, url);
  }

  if (url.pathname === "/nut" || url.pathname === "/nut/") {
    return nutPage(request, env, url);
  }

  if (url.pathname === "/login" || url.pathname === "/login/") {
    return loginPage(request, env, url);
  }

  if (url.pathname === "/register" || url.pathname === "/register/") {
    return registerPage(request, env, url);
  }

  if (url.pathname === "/account" || url.pathname === "/account/") {
    return accountPage(request, env, url);
  }

  if (url.pathname === "/logout" || url.pathname === "/logout/") {
    return logoutPage(request, env, url);
  }

  if (url.pathname === "/forgot" || url.pathname === "/forgot/") {
    return forgotPage(request, env, url);
  }

  if (url.pathname === "/reset" || url.pathname === "/reset/") {
    return resetPage(request, env, url);
  }

  if (url.pathname === "/verify-email" || url.pathname === "/verify-email/") {
    return verifyEmailPage(request, env, url);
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

  const previewMatch = url.pathname.match(/^\/api\/concept-preview\/(SAL-CON-[0-9]{6})\/?$/);
  if (previewMatch) {
    if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
    return conceptPreviewApi(env, previewMatch[1] ?? "");
  }

  if (parts[0] !== "api") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return apiError(405, "method_not_allowed", "Use GET.");
    }
    return missingConceptPage(request, url);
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
      const aliasTarget = conceptAliasTarget(publicId);
      if (aliasTarget) return redirect301(url, `/api/concepts/${aliasTarget}`);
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

  if (resource === "preview" && parts[2] === "search") {
    if (request.method !== "GET") {
      return apiError(405, "method_not_allowed", "Use GET.");
    }
    return previewSearchApi(env, url);
  }

  if (resource === "preview" && parts[2] === "discovery-path") {
    if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
    return previewPathApi(env, url);
  }

  if (resource === "preview" && parts[2] === "discover") {
    if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
    return previewDiscoverApi(env, url);
  }

  if (resource === "preview" && parts[2] === "source-concepts") {
    if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
    return previewSourceConceptsApi(env, url);
  }

  if (resource === "search-suggest" || (resource === "search" && parts[2] === "suggest")) {
    if (request.method !== "GET") {
      return apiError(405, "method_not_allowed", "Use GET.");
    }
    return searchSuggest(env, url);
  }

  if (resource === "search") {
    if (request.method !== "GET") {
      return apiError(405, "method_not_allowed", "Use GET.");
    }
    return searchConcepts(env, url);
  }

  if (resource === "auth") {
    return handleAuth(request, env, parts.slice(2));
  }

  if (resource === "workspace") {
    return handleWorkspace(request, env, parts.slice(2));
  }

  if (resource === "account") {
    return handleAccountData(request, env, parts.slice(2));
  }

  if (resource === "admin") {
    if (parts[2] === "gap-radar" || parts[2] === "gap-radar.csv") {
      return handleGapRadarApi(request, env, url);
    }
    const denied = requireOwner(request, env);
    if (denied) return denied;
    if (parts[2] === "import" && parts[3] === "v2") {
      return handleImportV2(request, env, url);
    }
    if (parts[2] === "rag") {
      return handleRagAdmin(request, env, parts.slice(2));
    }
    if (parts[2] === "reviewers") {
      return handleReviewers(request, env, parts.slice(3));
    }
    if (parts[2] === "review") {
      return handleAdminReview(request, env, parts.slice(3));
    }
    return handleAdmin(request, env, parts.slice(2));
  }

  return apiError(404, "not_found", "No route matches this path.");
}

function redirect301(url: URL, pathname: string): Response {
  const target = new URL(pathname, url.origin);
  target.search = url.search;
  return new Response(null, {
    status: 301,
    headers: { location: target.toString(), "cache-control": "public, max-age=3600" }
  });
}

async function withServerTheme(request: Request, response: Response): Promise<Response> {
  const ct = response.headers.get("content-type") ?? "";
  if (!ct.includes("text/html")) return response;
  const body = await response.text();
  if (!body.includes("<html lang=")) return new Response(body, response);
  const theme = siteTheme(request);
  let fixed = body.replace(/data-theme="(dark|light)"/, `data-theme="${theme}"`);
  if (fixed === body) fixed = body.replace("<html lang=", `<html data-theme="${theme}" lang=`);
  // Drop any duplicate data-theme the fallback may have introduced.
  fixed = fixed.replace(/(<html[^>]*?)\s+data-theme="(?:dark|light)"(?=[^>]*data-theme="(?:dark|light)")/, "$1");
  const headers = new Headers(response.headers);
  headers.set("vary", "Cookie");
  return new Response(fixed, { status: response.status, headers });
}

function unavailableResponse(url: URL, lang: ReturnType<typeof siteLanguage>, theme: string): Response {
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    return json(
      { error: { code: "snapshot_unavailable", message: "The catalogue is temporarily unavailable. Try again shortly." } },
      503,
      { "cache-control": "no-store", "retry-after": "2" }
    );
  }
  return busyPage(lang, theme);
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext) {
    const url = new URL(request.url);
    const lang = siteLanguage(request, url);
    const theme = siteTheme(request);
    // Refresh the public-cache fingerprint from the tiny build_status value
    // BEFORE the cache lookup, so a rebuilt built_at always moves cached
    // pages to a new key in every isolate. Do NOT parse the full snapshot
    // here: cold Workers Free isolates have a 10 ms CPU budget and the
    // snapshot parse alone costs ~35-45 ms (Cloudflare 1102). Routes load
    // the snapshot (or a compact view) only when they need it.
    const cacheScope = !/^\/(?:admin(?:\/|$)|(?:(?:en|fr)\/)?write(?:\/|$)|api\/(?:admin|auth|workspace|account|nut\/workspace|nut\/hypatia|write)(?:\/|$))/.test(url.pathname);
    if ((request.method === "GET" || request.method === "HEAD") && cacheScope) {
      await refreshSnapshotFingerprint(env.SAL_SNAPSHOT);
    }
    const cached = isPublicHtmlOrJson(request, url, new Response(null, { headers: { "content-type": "text/html" } }))
      ? await cacheGet(request, url, lang, theme)
      : null;
    if (cached) return cached;
    try {
      const response = await withServerTheme(request, await route(request, env, ctx));
      const ttl = publicTtlFor(url, response);
      if (ttl !== null && isPublicHtmlOrJson(request, url, response)) {
        return cachePut(request, url, lang, theme, withCacheControl(response, ttl));
      }
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      // A UNIQUE violation is a client conflict (409), not a busy database:
      // it must be checked before isDatabaseError, whose SQLITE_ pattern
      // otherwise swallows it as 503 database_busy.
      if (message.includes("UNIQUE constraint failed")) {
        return apiError(409, "conflict", "This record already exists.");
      }
      if (isDatabaseError(error)) {
        const langNow = siteLanguage(request, url);
        const themeNow = siteTheme(request);
        const stale = await cacheGet(request, url, langNow, themeNow);
        if (stale) return stale;
        const ct = request.headers.get("accept") ?? "";
        if (/^\/api\/(?:auth|workspace|account|write)(?:\/|$)/.test(url.pathname)) {
          return json({ error: { code: "accounts_unavailable", message: "خدمة الحسابات غير متاحة مؤقتًا. حاول بعد قليل." } }, 503, { "cache-control": "no-store" });
        }
        if (ct.includes("application/json")) {
          return json({ error: { code: "database_busy", message: "The museum database is busy. Try again shortly." } }, 503, { "cache-control": "no-store" });
        }
        return busyPage(langNow, themeNow);
      }
      console.error("request failed", error);
      const ct = request.headers.get("accept") ?? "";
      if (ct.includes("application/json")) return apiError(500, "internal_error", "The request failed.");
      return busyPage(lang, theme);
    }
  }
} satisfies ExportedHandler<Env>;
