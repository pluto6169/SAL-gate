import { currentUser } from "../lib/accounts";
import {
  askRag,
  importRagIndex,
  exportRagIndex,
  getReindexStatus,
  reindexStep,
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

// Admin-only resumable RAG reindex (owner token/session checked in index.ts).
// GET  /api/admin/rag/reindex -> progress report (chunks done, remaining,
//                                 failed + why) without changing anything.
// POST /api/admin/rag/reindex -> run one small resumable window.
//   body { force?: boolean, action?: "start" | "continue" }
//   AI or batch failures are recorded with the real error text and the job
//   pauses at the failed batch; the next POST retries from the same cursor.
export async function handleRagAdmin(request: Request, env: Env, parts: string[]): Promise<Response> {
  const [resource, action] = parts;
  if (resource !== "rag") return apiError(404, "not_found", "No route matches this path.");

  if (action === "reindex") {
    if (request.method === "GET" || request.method === "HEAD") {
      try {
        const report = await getReindexStatus(env);
        return json({ ok: true, ...report });
      } catch (error) {
        const message = error instanceof Error ? error.message : "unknown_error";
        console.error(JSON.stringify({ rag: "reindex_status_failed", error: message.slice(0, 300) }));
        return apiError(500, "reindex_failed", "Could not read the reindex state.");
      }
    }
    if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use GET or POST.");
    let force = false;
    let actionOpt: "start" | "continue" = "continue";
    try {
      const body = await readJson(request);
      if (body.ok) {
        force = body.value.force === true;
        if (body.value.action === "start" || body.value.reset === true) actionOpt = "start";
      }
    } catch { /* empty body is fine */ }
    try {
      const run = resolveAiRunner(env);
      const report = await reindexStep(env, run, { force, action: actionOpt });
      return json({ ok: true, ...report });
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown_error";
      console.error(JSON.stringify({ rag: "reindex_failed", error: message.slice(0, 400) }));
      return apiError(500, "reindex_failed", "Reindex failed before it could save progress.");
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
