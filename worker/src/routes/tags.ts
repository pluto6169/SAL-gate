import { currentUser } from "../lib/accounts";
import { normalizeArabic } from "../lib/arabic";
import { recordRevision } from "../lib/audit";
import { escapeHtml, renderNotFoundPage, renderTagDetailPage, renderTagsPage, type Language } from "../lib/html";
import { apiError, json, readJson } from "../lib/responses";

function invalid(field: string, message: string): Response {
  return apiError(400, "invalid_input", message, { field });
}
import { siteLanguage, languageCookieHeader } from "../lib/i18n";
import type { Env } from "../types";

// Tag slug rule (documented): slug = the tag's stored text_normalized
// (hamza/alef-maqsura/ta-marbuta unified, whitespace collapsed, lowercased)
// passed through encodeURIComponent. The slug keeps its spaces percent-
// encoded ("%20"), Arabic stays Arabic — never transliterated. Because the
// slug is the normalized text itself, lookup is exact and case-stable.

export function tagSlug(textNormalized: string): string {
  return encodeURIComponent(textNormalized);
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

async function pageUser(request: Request, env: Env): Promise<{ display_name: string } | null> {
  const found = await currentUser(request, env);
  return found ? found.user : null;
}

function explicitLang(request: Request, url: URL): Language | null {
  const value = url.searchParams.get("lang");
  return value === "ar" || value === "en" || value === "fr" ? value : null;
}

export async function tagsPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const user = await pageUser(request, env);
  const lang = siteLanguage(request, url);
  const headers: Record<string, string> = {};
  if (explicitLang(request, url)) headers["set-cookie"] = languageCookieHeader(lang);

  // Approved tags linked to at least one published concept, with the real
  // count of published concepts (not the stored reuse_count).
  const rows = await env.DB.prepare(
    `SELECT t.id, t.lang, t.text, t.text_normalized, COUNT(DISTINCT c.id) AS concept_count
     FROM tags t
     JOIN concept_tags ct ON ct.tag_id = t.id
     JOIN concepts c ON c.id = ct.concept_id AND c.lifecycle_state = 'published'
     WHERE t.status = 'approved'
     GROUP BY t.id
     ORDER BY t.text_normalized`
  ).all<{ id: number; lang: string; text: string; text_normalized: string; concept_count: number }>();

  const tags = rows.results.map((row) => ({
    id: row.id,
    lang: row.lang,
    text: row.text,
    textNormalized: row.text_normalized,
    slug: tagSlug(row.text_normalized),
    conceptCount: Number(row.concept_count ?? 0)
  }));

  const response = html(renderTagsPage(url.origin, tags, user, lang), 200, headers);
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function tagDetailPage(request: Request, env: Env, url: URL, slug: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const user = await pageUser(request, env);
  const lang = siteLanguage(request, url);
  const headers: Record<string, string> = {};
  if (explicitLang(request, url)) headers["set-cookie"] = languageCookieHeader(lang);

  const normalized = normalizeArabic(decodeURIComponent(slug));
  if (!normalized) {
    const r = html(renderNotFoundPage(url.origin, lang), 404, headers);
    return request.method === "HEAD" ? new Response(null, r) : r;
  }

  // Preferred label in the site language, Arabic fallback, then page_title.
  const rows = await env.DB.prepare(
    `SELECT t.id, t.lang, t.text, t.text_normalized,
            c.public_id, c.canonical_url, c.page_title
     FROM tags t
     JOIN concept_tags ct ON ct.tag_id = t.id
     JOIN concepts c ON c.id = ct.concept_id AND c.lifecycle_state = 'published'
     WHERE t.status = 'approved' AND t.text_normalized = ?
     ORDER BY c.public_id`
  ).bind(normalized).all<{
    id: number; lang: string; text: string; text_normalized: string;
    public_id: string; canonical_url: string; page_title: string;
  }>();

  if (!rows.results.length) {
    const r = html(renderNotFoundPage(url.origin, lang), 404, headers);
    return request.method === "HEAD" ? new Response(null, r) : r;
  }

  const first = rows.results[0]!;
  const tag = {
    id: first.id,
    lang: first.lang,
    text: first.text,
    textNormalized: first.text_normalized,
    slug: tagSlug(first.text_normalized),
    conceptCount: rows.results.length
  };

  const concepts = rows.results.map((row, index) => {
    const page = rows.results.filter((r) => r.public_id === row.public_id);
    void page;
    void index;
    return { public_id: row.public_id, canonical_url: row.canonical_url, label: row.page_title, page_title: row.page_title };
  });

  // Resolve preferred labels in site language with Arabic fallback.
  const ids = concepts.map((c) => c.public_id);
  const labels = await env.DB.prepare(
    `SELECT c.public_id, l.lang, l.text
     FROM concepts c JOIN labels l ON l.concept_id = c.id
     WHERE c.public_id IN (${ids.map(() => "?").join(",")})
       AND l.label_type = 'preferred' AND l.status = 'approved' AND l.published_at IS NOT NULL
     ORDER BY CASE l.lang WHEN ? THEN 0 WHEN 'ar' THEN 1 ELSE 2 END`
  ).bind(...ids, lang).all<{ public_id: string; lang: string; text: string }>();
  const labelById = new Map<string, string>();
  for (const row of labels.results) {
    if (!labelById.has(row.public_id)) labelById.set(row.public_id, row.text);
  }
  for (const concept of concepts) {
    concept.label = labelById.get(concept.public_id) ?? concept.page_title;
  }

  const response = html(renderTagDetailPage(url.origin, tag, concepts, user, lang), 200, headers);
  return request.method === "HEAD" ? new Response(null, response) : response;
}

const MAX_TAG = 80;
const LANGS = new Set(["ar", "en", "fr"]);

// Any signed-in user may propose a tag on a published concept. It enters as
// pending (or links to an existing tag keeping that tag's status) and is
// never public until the owner approves it in /admin/.
export async function addUserTag(request: Request, env: Env, publicId: string): Promise<Response> {
  const found = await currentUser(request, env);
  if (!found) {
    return json({ ok: false, error: { code: "unauthorized", message: "Sign in to add a tag." } }, 401);
  }
  if (!/^SAL-CON-[0-9]{6}$/.test(publicId)) {
    return json({ ok: false, error: { code: "concept_not_found", message: "No published concept has this id." } }, 404);
  }
  const concept = await env.DB.prepare(
    "SELECT id, public_id FROM concepts WHERE public_id = ? AND lifecycle_state = 'published'"
  ).bind(publicId).first<{ id: number; public_id: string }>();
  if (!concept) {
    return json({ ok: false, error: { code: "concept_not_found", message: "No published concept has this id." } }, 404);
  }

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const langRaw = body.value.lang;
  const textRaw = body.value.text;
  const lang = typeof langRaw === "string" ? langRaw.trim() : "";
  const tagText = typeof textRaw === "string" ? textRaw.trim() : "";
  if (!LANGS.has(lang)) return invalid("lang", "lang must be ar, en or fr.");
  if (!tagText || [...tagText].length > MAX_TAG) return invalid("text", "text is required and must be at most 80 characters.");

  const normalized = normalizeArabic(tagText);
  const existing = await env.DB.prepare(
    "SELECT id, status, reuse_count FROM tags WHERE lang = ? AND text_normalized = ?"
  ).bind(lang, normalized).first<{ id: number; status: string; reuse_count: number }>();

  let tagId: number;
  let status: string;
  if (existing) {
    tagId = existing.id;
    status = existing.status;
    await env.DB.prepare("UPDATE tags SET reuse_count = reuse_count + 1, updated_at = ? WHERE id = ?")
      .bind(new Date().toISOString(), tagId).run();
  } else {
    const result = await env.DB.prepare(
      "INSERT INTO tags (lang, text, text_normalized, status, reuse_count) VALUES (?, ?, ?, 'pending', 1)"
    ).bind(lang, tagText, normalized).run();
    tagId = Number(result.meta.last_row_id);
    status = "pending";
    await recordRevision(env, {
      entityType: "tag", entityId: tagId, summary: "tag created by user",
      after: { lang, text: tagText, status: "pending", proposed_by_user_id: found.user.id }
    });
  }

  await env.DB.prepare("INSERT OR IGNORE INTO concept_tags (concept_id, tag_id) VALUES (?, ?)")
    .bind(concept.id, tagId).run();

  await recordRevision(env, {
    entityType: "concept", entityId: concept.id, summary: "tag linked to concept by user",
    after: { tag_id: tagId }
  });

  return json({
    tag_id: tagId, concept_id: concept.id, concept_public_id: concept.public_id,
    public_id: concept.public_id, lang, text: tagText, status
  }, 201);
}
