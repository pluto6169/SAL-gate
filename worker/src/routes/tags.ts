import { currentUser, verifyCsrf } from "../lib/accounts";
import { normalizeArabic } from "../lib/arabic";
import { recordRevision } from "../lib/audit";
import { escapeHtml, renderNotFoundPage, renderTagDetailPage, renderTagsPage, type Language } from "../lib/html";
import { apiError, json, readJson } from "../lib/responses";

function invalid(field: string, message: string): Response {
  return apiError(400, "invalid_input", message, { field });
}
import { siteLanguage, siteTheme, languageCookieHeader } from "../lib/i18n";
import type { Env } from "../types";
import { snap, conceptByPublicId, labelIn } from "../lib/snapshot-read";
import { loadTagsView } from "../lib/views";
import { busyPage } from "./preview";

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

  const view = await loadTagsView(env);
  const snapshot = view ? null : await snap(env);
  const tagRows = view ? view.tags : snapshot?.tags;
  const rows = { results: tagRows ? tagRows.map((tg) => ({
    id: Number(tg.id) || 0,
    lang: tg.lang ?? "ar",
    text: tg.text ?? tg.label ?? "",
    text_normalized: tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? ""),
    concept_count: tg.concept_count ?? 0,
    kind: (tg as { kind?: string }).kind ?? "free"
  })) : [] };
  if (!tagRows) {
    const r = busyPage(lang, siteTheme(request));
    return request.method === "HEAD" ? new Response(null, r) : r;
  }

  const allTags = rows.results.map((row) => ({
    id: Number(row.id) || 0,
    lang: row.lang,
    text: row.text,
    textNormalized: row.text_normalized,
    slug: tagSlug(row.text_normalized),
    conceptCount: Number(row.concept_count ?? 0),
    kind: row.kind
  }));

  // Search / kind filter / sort / pagination all live in the URL so a
  // link can be shared: ?q=&kind=&sort=alpha|count&page=
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const needle = normalizeArabic(q);
  const kindParam = (url.searchParams.get("kind") ?? "").trim();
  const kind = ["free", "scope", "class"].includes(kindParam) ? kindParam : "";
  const sortRaw = (url.searchParams.get("sort") ?? "alpha").trim();
  const sort = sortRaw === "count" ? "count" : "alpha";
  const pageNumRaw = Number(url.searchParams.get("page") ?? "1");
  const requestedPage = Number.isFinite(pageNumRaw) && pageNumRaw >= 1 ? Math.floor(pageNumRaw) : 1;
  const filtered = allTags.filter((tag) => {
    if (kind && (tag.kind ?? "free") !== kind) return false;
    if (needle && !normalizeArabic(tag.text).includes(needle) && !normalizeArabic(tag.textNormalized).includes(needle)) return false;
    return true;
  });
  filtered.sort(sort === "count"
    ? (a, b) => b.conceptCount - a.conceptCount || normalizeArabic(a.text).localeCompare(normalizeArabic(b.text))
    : (a, b) => normalizeArabic(a.text).localeCompare(normalizeArabic(b.text)));
  const PER_PAGE = 24;
  const resultCount = filtered.length;
  const pages = Math.max(1, Math.ceil(resultCount / PER_PAGE));
  const page = Math.min(requestedPage, pages);
  const tags = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const response = html(renderTagsPage(url.origin, { tags, total: allTags.length, page, pages, perPage: PER_PAGE, q, kind, sort, resultCount }, user, lang), 200, headers);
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

  const view = await loadTagsView(env);
  const snapshot = view
    ? ({
        tags: view.tags,
        tag_concepts: view.tagConcepts,
        concepts: view.concepts.map((c) => ({
          ...c,
          statements: c.statements,
          tags: c.tags,
          relations: Array.from({ length: c.relationCount }, () => ({}))
        }))
      } as unknown as NonNullable<Awaited<ReturnType<typeof snap>>>)
    : await snap(env);
  if (!snapshot) {
    const r = busyPage(lang, siteTheme(request));
    return request.method === "HEAD" ? new Response(null, r) : r;
  }
  const matchedTag = snapshot.tags.find((tg) => (tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")) === normalized);
  if (!matchedTag) {
    const r = html(renderNotFoundPage(url.origin, lang), 404, headers);
    return request.method === "HEAD" ? new Response(null, r) : r;
  }
  const conceptIds = new Set<string>();
  for (const tc of snapshot.tag_concepts) if (tc.tag_id === matchedTag.id) conceptIds.add(tc.public_id);
  // Derived tags (scope/class) also match by derived normalized text on
  // the concept itself, so the page works before any seed/rebuild.
  const concepts = snapshot.concepts.filter((c) => conceptIds.has(c.public_id) || (c.tags ?? []).some((tg) => (tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")) === normalized));
  if (!concepts.length) {
    const r = html(renderNotFoundPage(url.origin, lang), 404, headers);
    return request.method === "HEAD" ? new Response(null, r) : r;
  }
  const tag = {
    id: Number(matchedTag.id) || 0,
    lang: matchedTag.lang ?? "ar",
    text: matchedTag.text ?? matchedTag.label ?? "",
    textNormalized: matchedTag.text_normalized ?? normalized,
    slug: tagSlug(matchedTag.text_normalized ?? normalized),
    conceptCount: concepts.length,
    kind: (matchedTag as { kind?: string }).kind ?? (concepts[0]?.tags ?? []).find((tg) => (tg.text_normalized ?? "") === normalized)?.kind ?? "free"
  };
  const cards = concepts.map((c) => {
    const label = labelIn(c, lang) || labelIn(c, "ar") || c.page_title;
    const labelLang = c.labels.find((l) => l.type === "preferred" && l.lang === lang)?.lang ?? c.labels.find((l) => l.type === "preferred")?.lang ?? "ar";
    const def = c.statements.find((s) => s.type === "definition" && s.lang === lang)?.text ?? c.statements.find((s) => s.type === "definition")?.text ?? "";
    const excerpt = String(def).replace(/\s+/g, " ").trim().slice(0, 220);
    return {
      public_id: c.public_id,
      canonical_url: c.canonical_url,
      label,
      page_title: c.page_title,
      lang: labelLang,
      excerpt,
      conceptClass: c.concept_class,
      relationCount: c.relations.length
    };
  });
  cards.sort((a, b) => normalizeArabic(a.label).localeCompare(normalizeArabic(b.label)) || a.public_id.localeCompare(b.public_id));
  const response = html(renderTagDetailPage(url.origin, tag, cards, user, lang), 200, headers);
  return request.method === "HEAD" ? new Response(null, response) : response;
}

// Any signed-in user may propose a tag on a published concept. It enters as
// pending (or links to an existing tag keeping that tag's status) and is
// never public until the owner approves it in /admin/.
const MAX_TAG = 80;
const LANGS = new Set(["ar", "en", "fr"]);

export async function addUserTag(request: Request, env: Env, publicId: string): Promise<Response> {
  const found = await currentUser(request, env);
  if (!found) {
    return json({ ok: false, error: { code: "unauthorized", message: "Sign in to add a tag." } }, 401);
  }
  if (found.user.role !== "visitor") {
    return json({ ok: false, error: { code: "forbidden_role", message: "Workspace APIs are for visitor accounts only." } }, 403);
  }
  if (!(await verifyCsrf(request, env))) {
    return json({ ok: false, error: { code: "csrf_failed", message: "Reload the page and try again." } }, 403);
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
