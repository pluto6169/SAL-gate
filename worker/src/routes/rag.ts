import { currentUser } from "../lib/accounts";
import {
  askRag,
  importRagIndex,
  exportRagIndex,
  loadConceptChunks,
  reindexAll,
  reindexSlice,
  type RagResult
} from "../lib/rag";
import { resolveAiRunner } from "../lib/rag-fake";
import { apiError, json, readJson } from "../lib/responses";
import { renderRagPage, type RagPageResult, type RagPageSource } from "../lib/html";
import { isLanguage, languageCookieHeader, siteLanguage } from "../lib/i18n";
import type { Env } from "../types";

function html(body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      vary: "Cookie",
      ...headers
    }
  });
}

function pageSources(result: RagResult): RagPageSource[] {
  return result.sources.map((s) => ({
    n: s.n,
    public_id: s.public_id,
    canonical_url: s.canonical_url,
    title: s.label ?? s.page_title,
    lang: s.lang,
    kind: s.kind,
    text: s.text,
    trust_state: s.trust_state,
    trust_label: s.trust_label
  }));
}

function pageResult(result: RagResult): RagPageResult {
  return {
    status: result.status, answer: result.answer, sources: pageSources(result), error: result.error,
    warning: result.transparency?.warning ?? null
  };
}

export async function ragPage(request: Request, env: Env, url: URL): Promise<Response> {
  const found = await currentUser(request, env);
  const user = found ? found.user : null;
  const lang = siteLanguage(request, url);
  const headers: Record<string, string> = {};
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);

  if (request.method === "GET" || request.method === "HEAD") {
    const question = (url.searchParams.get("q") ?? "").trim();
    if (!question) {
      const response = html(renderRagPage(url.origin, { question: "", result: null, user, lang }), headers);
      return request.method === "HEAD" ? new Response(null, response) : response;
    }
    const result = await askRag(env, question);
    const response = html(renderRagPage(url.origin, { question, result: pageResult(result), user, lang }), headers);
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  if (request.method === "POST") {
    let question = "";
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
      try {
        const form = await request.formData();
        question = String(form.get("q") ?? "");
      } catch {
        question = "";
      }
    } else {
      question = url.searchParams.get("q") ?? "";
    }
    const result = await askRag(env, question);
    return html(renderRagPage(url.origin, { question, result: pageResult(result), user, lang }), headers);
  }

  return new Response("Use GET or POST.", {
    status: 405,
    headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, POST, HEAD" }
  });
}

// POST /api/admin/rag/reindex (owner token already checked in index.ts)
export async function handleRagAdmin(request: Request, env: Env, parts: string[]): Promise<Response> {
  const [resource, action] = parts;
  if (resource !== "rag") return apiError(404, "not_found", "No route matches this path.");

  if (action === "reindex") {
    if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");
    let force = false;
    let offset = 0;
    let limit = 0;
    let concepts = false;
    try {
      const body = await readJson(request);
      if (body.ok) {
        force = body.value.force === true;
        concepts = body.value.concepts === true;
        const off = Number(body.value.offset);
        offset = Number.isFinite(off) && off > 0 ? Math.floor(off) : 0;
        const lim = Number(body.value.limit);
        limit = Number.isFinite(lim) && lim > 0 ? Math.floor(lim) : 0;
      }
    } catch { /* empty body is fine */ }
    try {
      const run = resolveAiRunner(env);
      if (concepts) {
        const chunks = await loadConceptChunks(env);
        const slice = chunks.slice(offset, offset + (limit > 0 ? limit : chunks.length));
        const stats = await reindexAll(env, run, { force: true, chunks: slice });
        const next = offset + slice.length < chunks.length ? offset + slice.length : null;
        return json({ ok: true, mode: "concepts", ...stats, offset, next });
      }
      if (limit > 0) {
        const stats = await reindexSlice(env, run, offset, limit);
        return json({ ok: true, mode: "slice", ...stats });
      }
      const stats = await reindexAll(env, run, { force });
      return json({ ok: true, ...stats });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "ai_unavailable") {
        return apiError(503, "ai_unavailable", "Workers AI is not available. Run with remote access or deploy, then retry.");
      }
      return apiError(503, "ai_unavailable", "Workers AI failed. The index was not changed.");
    }
  }

  if (action === "export") {
    if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
    const payload = await exportRagIndex(env);
    return new Response(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": "attachment; filename=\"sal-rag-index.json\"",
        "cache-control": "no-store"
      }
    });
  }

  if (action === "import") {
    if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");
    const body = await readJson(request);
    if (!body.ok) return body.response;
    const stats = await importRagIndex(env, body.value);
    return json({ ok: true, ...stats });
  }

  return apiError(404, "not_found", "No route matches this path.");
}
