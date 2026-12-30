// Collaboration and permissions for the research editor: share links with
// hashed tokens, access log, comments and shared draft edits. Drafts stay
// private; every share page is noindex/noarchive and needs a signed-in account.

import { currentUser, requireUser, verifyCsrf } from "../lib/accounts";
import { escapeHtml as esc, document } from "../lib/html";
import { isLanguage, siteTheme, type Language, type Theme } from "../lib/i18n";
import { apiError, json } from "../lib/responses";
import {
  WRITE_MAX_BYTES,
  WRITE_REQUEST_MAX_BYTES,
  WRITE_SNAPSHOTS_MAX,
  WRITE_SNAPSHOT_MAX_BYTES,
  WRITE_SNAPSHOTS_TOTAL_MAX_BYTES,
  emptyDraft,
  enforceSnapshots,
  normalizeDraft,
  normalizeSnapshots,
  type WriteDraft
} from "../lib/write";
import {
  COMMENT_QUOTE_MAX,
  SHARE_MAX_PER_OWNER,
  SHARE_TOKEN_RE,
  canCommentShared,
  canEditShared,
  canExportShared,
  cleanCommentBody,
  cleanCommentQuote,
  conflictSnapshotName,
  draftSignature,
  hashShareToken,
  isSharePermission,
  normalizeShareExpiry,
  randomShareToken,
  sanitizeCommentAnchor,
  shareIsActive,
  type SharePermission
} from "../lib/write-collab";
import { WRITE_UI, editorPage, type SharedEditorInfo } from "./write";
import type { Env } from "../types";

type DraftRow = { title: string; data_json: string; size_bytes: number; updated_at: string };
type ShareRow = {
  id: number;
  owner_id: number;
  token_hash: string;
  permission: SharePermission;
  expires_at: string | null;
  created_at: string;
  revoked_at: string | null;
};
type ShareLookup = ShareRow & { owner_name: string };
type CommentRow = {
  id: number;
  parent_id: number | null;
  author_id: number;
  author_name: string;
  body: string;
  quote: string;
  anchor_json: string;
  resolved: number;
  resolved_by: number | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
};
type Viewer = { id: number; display_name: string };

const SHARE_HEADERS = {
  "cache-control": "private, no-store",
  vary: "Cookie",
  "x-robots-tag": "noindex, nofollow, noarchive"
};

function localizedSharePath(lang: Language, token: string): string {
  return lang === "ar" ? `/write/share/${token}` : `/${lang}/write/share/${token}`;
}

function withShareHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("cache-control", "private, no-store");
  headers.set("vary", "Cookie");
  headers.set("x-robots-tag", "noindex, nofollow, noarchive");
  return new Response(response.body, { status: response.status, headers });
}

async function readLimitedJson(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, response: apiError(413, "payload_too_large", `Body must be at most ${maxBytes} bytes.`) };
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > maxBytes) {
    return { ok: false, response: apiError(413, "payload_too_large", `Body must be at most ${maxBytes} bytes.`) };
  }
  let parsed: unknown;
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    return { ok: false, response: apiError(400, "invalid_json", "Body must be valid JSON.") };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, response: apiError(400, "invalid_json", "Body must be a JSON object.") };
  }
  return { ok: true, value: parsed as Record<string, unknown> };
}

async function verifyCsrfToken(request: Request, env: Env, bodyToken: unknown): Promise<boolean> {
  const token = request.headers.get("x-csrf-token") || (typeof bodyToken === "string" ? bodyToken : "");
  if (!token) return false;
  return verifyCsrf(request, env, token);
}

async function loadDraft(env: Env, ownerId: number): Promise<{ draft: WriteDraft; exists: boolean; updatedAt: string }> {
  const row = await env.DB.prepare(
    "SELECT title, data_json, size_bytes, updated_at FROM write_drafts WHERE user_id = ?"
  ).bind(ownerId).first<DraftRow>();
  if (!row) return { draft: emptyDraft("ar"), exists: false, updatedAt: "" };
  let draft = emptyDraft();
  try {
    const normalized = normalizeDraft(JSON.parse(row.data_json));
    if (normalized) {
      draft = normalized.draft;
      const checked = enforceSnapshots(draft.snapshots);
      draft.snapshots = checked.ok ? checked.snapshots : [];
    }
  } catch {
    draft = emptyDraft();
  }
  return { draft, exists: true, updatedAt: row.updated_at };
}

function draftSizeError(draft: WriteDraft): Response | null {
  const baseBytes = new TextEncoder().encode(JSON.stringify({ ...draft, snapshots: [] })).length;
  if (baseBytes > WRITE_MAX_BYTES) {
    return apiError(413, "draft_too_large", `The draft must be at most ${WRITE_MAX_BYTES} bytes.`, { limit_bytes: WRITE_MAX_BYTES });
  }
  const dataJson = JSON.stringify(draft);
  const sizeBytes = new TextEncoder().encode(dataJson).length;
  if (sizeBytes > WRITE_MAX_BYTES + WRITE_SNAPSHOTS_TOTAL_MAX_BYTES + 64 * 1024) {
    return apiError(413, "snapshot_total_limit", "The draft and its snapshots are too large to store.", {
      limit_bytes: WRITE_MAX_BYTES,
      total_limit_bytes: WRITE_SNAPSHOTS_TOTAL_MAX_BYTES
    });
  }
  return null;
}

async function saveDraft(env: Env, ownerId: number, draft: WriteDraft, now: string): Promise<number> {
  const dataJson = JSON.stringify(draft);
  const sizeBytes = new TextEncoder().encode(dataJson).length;
  await env.DB.prepare(
    `INSERT INTO write_drafts (user_id, title, data_json, size_bytes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       title = excluded.title,
       data_json = excluded.data_json,
       size_bytes = excluded.size_bytes,
       updated_at = excluded.updated_at`
  ).bind(ownerId, draft.title, dataJson, sizeBytes, now, now).run();
  return sizeBytes;
}

async function logAccess(env: Env, share: ShareRow, userId: number, action: "open" | "edit" | "comment" | "resolve", now: string): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO write_share_access (share_id, owner_id, user_id, action, at) VALUES (?, ?, ?, ?, ?)"
  ).bind(share.id, share.owner_id, userId, action, now).run();
}

async function resolveShare(
  request: Request,
  env: Env,
  token: string
): Promise<{ ok: true; found: NonNullable<Awaited<ReturnType<typeof currentUser>>>; share: ShareRow; ownerName: string } | { ok: false; response: Response }> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return { ok: false, response: withShareHeaders(found) };
  if (!SHARE_TOKEN_RE.test(token)) {
    return { ok: false, response: withShareHeaders(apiError(404, "share_invalid", "This share link is not valid.")) };
  }
  const tokenHash = await hashShareToken(token);
  const row = await env.DB.prepare(
    `SELECT s.id, s.owner_id, s.token_hash, s.permission, s.expires_at, s.created_at, s.revoked_at, u.display_name AS owner_name
     FROM write_shares s JOIN users u ON u.id = s.owner_id WHERE s.token_hash = ?`
  ).bind(tokenHash).first<ShareLookup>();
  if (!row) {
    return { ok: false, response: withShareHeaders(apiError(404, "share_invalid", "This share link is not valid.")) };
  }
  const now = new Date().toISOString();
  if (row.revoked_at) {
    return { ok: false, response: withShareHeaders(apiError(410, "share_revoked", "This share link was revoked.")) };
  }
  if (!shareIsActive(row, now)) {
    return { ok: false, response: withShareHeaders(apiError(410, "share_expired", "This share link has expired.")) };
  }
  return { ok: true, found, share: row, ownerName: row.owner_name };
}

async function listComments(
  env: Env,
  ownerId: number,
  viewerId: number,
  opts: { isDraftOwner: boolean; permission?: SharePermission }
): Promise<Record<string, unknown>[]> {
  const rows = await env.DB.prepare(
    `SELECT c.id, c.parent_id, c.author_id, u.display_name AS author_name, c.body, c.quote, c.anchor_json,
            c.resolved, c.resolved_by, c.resolved_at, c.created_at, c.updated_at
     FROM write_comments c JOIN users u ON u.id = c.author_id
     WHERE c.owner_id = ? ORDER BY c.created_at ASC, c.id ASC`
  ).bind(ownerId).all<CommentRow>();
  return (rows.results ?? []).map((row) => {
    let anchor: unknown = null;
    try { anchor = JSON.parse(row.anchor_json); } catch { anchor = null; }
    const isAuthor = row.author_id === viewerId;
    const canResolve = opts.isDraftOwner || isAuthor || opts.permission === "edit";
    return {
      id: row.id,
      parent_id: row.parent_id,
      author_id: row.author_id,
      author_name: row.author_name,
      body: row.body,
      quote: row.quote,
      anchor,
      resolved: row.resolved === 1,
      resolved_by: row.resolved_by,
      resolved_at: row.resolved_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
      is_author: isAuthor,
      can_resolve: canResolve
    };
  });
}

function shareSummary(share: ShareRow): Record<string, unknown> {
  return {
    id: share.id,
    permission: share.permission,
    expires_at: share.expires_at,
    created_at: share.created_at,
    active: shareIsActive(share, new Date().toISOString())
  };
}

function shareState(
  share: ShareRow,
  ownerName: string,
  draftState: { draft: WriteDraft; exists: boolean; updatedAt: string },
  comments: Record<string, unknown>[],
  viewer: Viewer
): Record<string, unknown> {
  return {
    ok: true,
    permission: share.permission,
    share: shareSummary(share),
    owner: { name: ownerName },
    exists: draftState.exists,
    draft: draftState.draft,
    updated_at: draftState.updatedAt,
    comments,
    you: { id: viewer.id, name: viewer.display_name },
    can: {
      edit: canEditShared(share.permission),
      comment: canCommentShared(share.permission),
      export: canExportShared(share.permission)
    }
  };
}

async function createComment(
  request: Request,
  env: Env,
  ownerId: number,
  viewer: Viewer,
  bodyValue: Record<string, unknown>,
  opts: { isDraftOwner: boolean; permission?: SharePermission; share?: ShareRow; now: string }
): Promise<Response> {
  if (!(await verifyCsrfToken(request, env, bodyValue.csrf_token))) {
    return apiError(403, "csrf_failed", "Invalid CSRF token.");
  }
  if (!opts.isDraftOwner && opts.permission && !canCommentShared(opts.permission)) {
    return apiError(403, "forbidden", "Your permission does not allow comments.");
  }
  const body = cleanCommentBody(bodyValue.body);
  if (!body) return apiError(400, "comment_empty", "Write the comment text first.");
  const quote = cleanCommentQuote(bodyValue.quote).slice(0, COMMENT_QUOTE_MAX);
  const anchor = sanitizeCommentAnchor(bodyValue.anchor);
  let parentId: number | null = null;
  if (bodyValue.parent_id !== undefined && bodyValue.parent_id !== null && bodyValue.parent_id !== "") {
    const wanted = Number(bodyValue.parent_id);
    if (!Number.isInteger(wanted) || wanted <= 0) return apiError(400, "invalid_parent", "Reply target is invalid.");
    const parent = await env.DB.prepare(
      "SELECT id, parent_id FROM write_comments WHERE id = ? AND owner_id = ?"
    ).bind(wanted, ownerId).first<{ id: number; parent_id: number | null }>();
    if (!parent) return apiError(404, "comment_not_found", "The comment to reply to was not found.");
    parentId = parent.parent_id ?? parent.id;
  }
  const now = opts.now;
  const inserted = await env.DB.prepare(
    `INSERT INTO write_comments (owner_id, parent_id, author_id, body, quote, anchor_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(ownerId, parentId, viewer.id, body, quote, JSON.stringify(anchor || {}), now, now).run();
  if (opts.share) await logAccess(env, opts.share, viewer.id, "comment", now);
  const id = Number((inserted.meta as { last_row_id?: number } | undefined)?.last_row_id ?? 0);
  const comments = await listComments(env, ownerId, viewer.id, { isDraftOwner: opts.isDraftOwner, permission: opts.permission });
  return json({ ok: true, id, comment: comments.find((c) => c.id === id) || null, comments });
}

async function resolveComment(
  request: Request,
  env: Env,
  ownerId: number,
  viewer: Viewer,
  commentId: number,
  bodyValue: Record<string, unknown>,
  opts: { isDraftOwner: boolean; permission?: SharePermission; share?: ShareRow; now: string }
): Promise<Response> {
  if (!(await verifyCsrfToken(request, env, bodyValue.csrf_token))) {
    return apiError(403, "csrf_failed", "Invalid CSRF token.");
  }
  const row = await env.DB.prepare(
    "SELECT id, owner_id, author_id, resolved FROM write_comments WHERE id = ? AND owner_id = ?"
  ).bind(commentId, ownerId).first<{ id: number; owner_id: number; author_id: number; resolved: number }>();
  if (!row) return apiError(404, "comment_not_found", "The comment was not found.");
  if (!opts.isDraftOwner) {
    if (opts.permission === "read") return apiError(403, "forbidden", "Your permission does not allow resolving comments.");
    const allowed = opts.permission === "edit" || viewer.id === row.author_id;
    if (!allowed) return apiError(403, "forbidden", "Only the comment author, the draft owner or an editor can resolve this comment.");
  }
  const shouldResolve = bodyValue.resolved !== false;
  const now = opts.now;
  await env.DB.prepare(
    "UPDATE write_comments SET resolved = ?, resolved_by = ?, resolved_at = ?, updated_at = ? WHERE id = ? AND owner_id = ?"
  ).bind(shouldResolve ? 1 : 0, shouldResolve ? viewer.id : null, shouldResolve ? now : null, now, row.id, ownerId).run();
  if (opts.share) await logAccess(env, opts.share, viewer.id, "resolve", now);
  const comments = await listComments(env, ownerId, viewer.id, { isDraftOwner: opts.isDraftOwner, permission: opts.permission });
  return json({ ok: true, comments });
}

// ---------------------------------------------------------------------------
// Share pages: /write/share/<token>, /en/write/share/<token>, /fr/write/share/<token>
// ---------------------------------------------------------------------------

function shareErrorPage(lang: Language, user: { display_name: string; csrf_token?: string } | null, theme: Theme, url: URL, status: number): Response {
  const ui = WRITE_UI[lang];
  const editorPath = lang === "ar" ? "/write" : `/${lang}/write`;
  const body = `<article class="write-terms">
    <h1>${esc(ui.sharedNotFoundTitle)}</h1>
    <p>${esc(ui.sharedNotFoundBody)}</p>
    <p><a class="write-btn write-btn-primary" href="${esc(editorPath)}">${esc(ui.termsBack)}</a></p>
  </article>`;
  const html = document({
    title: `${ui.sharedNotFoundTitle} — SAL Gate`,
    description: ui.sharedNotFoundBody,
    canonical: `${url.origin}${url.pathname}`,
    robots: "noindex, nofollow, noarchive",
    ogType: "website",
    body,
    lang,
    theme,
    user,
    currentPath: editorPath
  });
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", ...SHARE_HEADERS } });
}

export async function handleWriteSharePage(request: Request, env: Env, url: URL): Promise<Response | null> {
  const match = /^\/(?:(en|fr)\/)?write\/share\/([^/]+)\/?$/.exec(url.pathname);
  if (!match) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD", ...SHARE_HEADERS } });
  }
  const rawLang = match[1];
  const lang: Language = rawLang === "en" ? "en" : rawLang === "fr" ? "fr" : "ar";
  const token = match[2] ?? "";
  const theme = siteTheme(request);
  const found = await currentUser(request, env);
  const user = found ? found.user : null;
  if (!user) {
    const next = encodeURIComponent(url.pathname + url.search);
    const langQuery = lang === "ar" ? "" : `&lang=${lang}`;
    return new Response(null, {
      status: 302,
      headers: { location: `/login?next=${next}${langQuery}`, ...SHARE_HEADERS }
    });
  }
  if (!SHARE_TOKEN_RE.test(token)) {
    return request.method === "HEAD" ? new Response(null, shareErrorPage(lang, user, theme, url, 404)) : shareErrorPage(lang, user, theme, url, 404);
  }
  const tokenHash = await hashShareToken(token);
  const row = await env.DB.prepare(
    `SELECT s.id, s.owner_id, s.token_hash, s.permission, s.expires_at, s.created_at, s.revoked_at, u.display_name AS owner_name
     FROM write_shares s JOIN users u ON u.id = s.owner_id WHERE s.token_hash = ?`
  ).bind(tokenHash).first<ShareLookup>();
  const now = new Date().toISOString();
  if (!row) return request.method === "HEAD" ? new Response(null, shareErrorPage(lang, user, theme, url, 404)) : shareErrorPage(lang, user, theme, url, 404);
  if (row.revoked_at || !shareIsActive(row, now)) {
    return request.method === "HEAD" ? new Response(null, shareErrorPage(lang, user, theme, url, 410)) : shareErrorPage(lang, user, theme, url, 410);
  }
  if (row.owner_id === user.id) {
    const editorPath = lang === "ar" ? "/write" : `/${lang}/write`;
    return new Response(null, { status: 302, headers: { location: editorPath, ...SHARE_HEADERS } });
  }
  await logAccess(env, row, user.id, "open", now);
  const shared: SharedEditorInfo = {
    token,
    permission: row.permission,
    ownerName: row.owner_name,
    expiresAt: row.expires_at,
    shareId: row.id
  };
  const html = editorPage(lang, url, user, theme, { shared });
  const headers = new Headers({
    "content-type": "text/html; charset=utf-8",
    ...SHARE_HEADERS,
    "cdn-cache-control": "no-store"
  });
  if (isLanguage(url.searchParams.get("lang"))) {
    headers.set("set-cookie", `sal-lang=${lang}; Path=/; Max-Age=31536000; SameSite=Lax`);
  }
  const response = new Response(html, { status: 200, headers });
  return request.method === "HEAD" ? new Response(null, response) : response;
}

// ---------------------------------------------------------------------------
// Owner APIs: /api/write/shares, /api/write/shares/<id>/revoke, /api/write/comments...
// ---------------------------------------------------------------------------

async function ownerSharesApi(request: Request, env: Env, url: URL): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const ownerId = found.user.id;
  const path = url.pathname.replace(/\/+$/, "");

  if (path === "/api/write/shares") {
    if (request.method === "GET" || request.method === "HEAD") {
      const rows = await env.DB.prepare(
        `SELECT s.id, s.permission, s.expires_at, s.created_at,
          (SELECT MAX(a.at) FROM write_share_access a WHERE a.share_id = s.id) AS last_access_at,
          (SELECT u.display_name FROM write_share_access a JOIN users u ON u.id = a.user_id
            WHERE a.share_id = s.id ORDER BY a.at DESC, a.id DESC LIMIT 1) AS last_access_name,
          (SELECT COUNT(*) FROM write_share_access a WHERE a.share_id = s.id) AS access_count
         FROM write_shares s WHERE s.owner_id = ? AND s.revoked_at IS NULL ORDER BY s.id DESC`
      ).bind(ownerId).all<{
        id: number; permission: SharePermission; expires_at: string | null; created_at: string;
        last_access_at: string | null; last_access_name: string | null; access_count: number;
      }>();
      const now = new Date().toISOString();
      const shares = (rows.results ?? []).filter((row) => shareIsActive(row, now)).map((row) => ({
        id: row.id,
        permission: row.permission,
        expires_at: row.expires_at,
        created_at: row.created_at,
        active: true,
        last_access_at: row.last_access_at,
        last_access_name: row.last_access_name || "",
        access_count: Number(row.access_count) || 0
      }));
      if (request.method === "HEAD") return new Response(null, { status: 200, headers: { "cache-control": "no-store" } });
      const logRows = await env.DB.prepare(
        `SELECT a.action, a.at, a.share_id, u.display_name AS user_name, s.permission
         FROM write_share_access a JOIN users u ON u.id = a.user_id JOIN write_shares s ON s.id = a.share_id
         WHERE s.owner_id = ? ORDER BY a.at DESC, a.id DESC LIMIT 50`
      ).bind(ownerId).all<{ action: string; at: string; share_id: number; user_name: string; permission: SharePermission }>();
      const log = (logRows.results ?? []).map((row) => ({
        action: row.action,
        at: row.at,
        share_id: row.share_id,
        user_name: row.user_name,
        permission: row.permission
      }));
      return json({ ok: true, shares, log });
    }
    if (request.method === "POST") {
      const body = await readLimitedJson(request, 8 * 1024);
      if (!body.ok) return body.response;
      if (!(await verifyCsrfToken(request, env, body.value.csrf_token))) {
        return apiError(403, "csrf_failed", "Invalid CSRF token.");
      }
      if (!isSharePermission(body.value.permission)) {
        return apiError(400, "invalid_permission", "Permission must be read, comment or edit.");
      }
      const expiry = normalizeShareExpiry(body.value.expires_at);
      if (!expiry.ok) {
        return apiError(400, expiry.code, expiry.code === "expiry_past" ? "Expiry date must be in the future." : "Expiry date is invalid.");
      }
      const countRow = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM write_shares WHERE owner_id = ? AND revoked_at IS NULL"
      ).bind(ownerId).first<{ n: number }>();
      if ((Number(countRow?.n) || 0) >= SHARE_MAX_PER_OWNER) {
        return apiError(409, "too_many_shares", "Too many active share links. Revoke one first.");
      }
      const token = randomShareToken();
      const tokenHash = await hashShareToken(token);
      const now = new Date().toISOString();
      const inserted = await env.DB.prepare(
        `INSERT INTO write_shares (owner_id, token_hash, permission, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(ownerId, tokenHash, body.value.permission, expiry.value, now).run();
      const id = Number((inserted.meta as { last_row_id?: number } | undefined)?.last_row_id ?? 0);
      return json({
        ok: true,
        token,
        share: { id, permission: body.value.permission, expires_at: expiry.value, created_at: now, active: true }

      });
    }
    return apiError(405, "method_not_allowed", "Use GET or POST.");
  }

  const revokeMatch = /^\/api\/write\/shares\/(\d+)\/revoke$/.exec(path);
  if (revokeMatch) {
    if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");
    const body = await readLimitedJson(request, 4 * 1024);
    if (!body.ok) return body.response;
    if (!(await verifyCsrfToken(request, env, body.value.csrf_token))) {
      return apiError(403, "csrf_failed", "Invalid CSRF token.");
    }
    const id = Number(revokeMatch[1]);
    const result = await env.DB.prepare(
      "UPDATE write_shares SET revoked_at = ? WHERE id = ? AND owner_id = ? AND revoked_at IS NULL"
    ).bind(new Date().toISOString(), id, ownerId).run();
    if (!result.meta || !result.meta.changes) return apiError(404, "share_not_found", "Share not found.");
    return json({ ok: true, revoked: true, id });
  }

  return apiError(404, "not_found", "No matching share endpoint.");
}

async function ownerCommentsApi(request: Request, env: Env, url: URL): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const ownerId = found.user.id;
  const viewer: Viewer = { id: found.user.id, display_name: found.user.display_name };
  const path = url.pathname.replace(/\/+$/, "");

  if (path === "/api/write/comments") {
    if (request.method === "GET" || request.method === "HEAD") {
      const comments = await listComments(env, ownerId, viewer.id, { isDraftOwner: true });
      if (request.method === "HEAD") return new Response(null, { status: 200, headers: { "cache-control": "no-store" } });
      return json({ ok: true, comments });
    }
    if (request.method === "POST") {
      const body = await readLimitedJson(request, 16 * 1024);
      if (!body.ok) return body.response;
      return createComment(request, env, ownerId, viewer, body.value, { isDraftOwner: true, now: new Date().toISOString() });
    }
    return apiError(405, "method_not_allowed", "Use GET or POST.");
  }
  const resolveMatch = /^\/api\/write\/comments\/(\d+)\/resolve$/.exec(path);
  if (resolveMatch) {
    if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");
    const body = await readLimitedJson(request, 4 * 1024);
    if (!body.ok) return body.response;
    return resolveComment(request, env, ownerId, viewer, Number(resolveMatch[1]), body.value, { isDraftOwner: true, now: new Date().toISOString() });
  }
  return apiError(404, "not_found", "No matching comment endpoint.");
}

// ---------------------------------------------------------------------------
// Shared APIs: /api/write/share/<token>, /api/write/share/<token>/comments...
// ---------------------------------------------------------------------------

async function sharedApi(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "");
  const stateMatch = /^\/api\/write\/share\/([^/]+)$/.exec(path);
  const commentsMatch = /^\/api\/write\/share\/([^/]+)\/comments$/.exec(path);
  const resolveMatch = /^\/api\/write\/share\/([^/]+)\/comments\/(\d+)\/resolve$/.exec(path);
  const token = stateMatch?.[1] || commentsMatch?.[1] || resolveMatch?.[1] || "";
  if (!token) return withShareHeaders(apiError(404, "not_found", "No matching share endpoint."));
  const resolved = await resolveShare(request, env, token);
  if (!resolved.ok) return resolved.response;
  const { found, share, ownerName } = resolved;
  const viewer: Viewer = { id: found.user.id, display_name: found.user.display_name };
  const now = new Date().toISOString();

  if (stateMatch) {
    if (request.method === "HEAD") return new Response(null, { status: 200, headers: { "cache-control": "private, no-store", vary: "Cookie" } });
    if (request.method === "GET") {
      const draftState = await loadDraft(env, share.owner_id);
      const comments = await listComments(env, share.owner_id, viewer.id, { isDraftOwner: false, permission: share.permission });
      return withShareHeaders(json(shareState(share, ownerName, draftState, comments, viewer)));
    }
    if (request.method === "PUT") {
      if (!canEditShared(share.permission)) {
        return withShareHeaders(apiError(403, "forbidden", "Your permission does not allow editing this draft."));
      }
      const body = await readLimitedJson(request, WRITE_REQUEST_MAX_BYTES);
      if (!body.ok) return withShareHeaders(body.response);
      if (!(await verifyCsrfToken(request, env, body.value.csrf_token))) {
        return withShareHeaders(apiError(403, "csrf_failed", "Invalid CSRF token."));
      }
      const normalized = normalizeDraft(body.value);
      if (!normalized) return withShareHeaders(apiError(400, "invalid_draft", "Draft payload is invalid."));
      const incoming = normalized.draft;
      const snapshotsCheck = enforceSnapshots(incoming.snapshots);
      if (!snapshotsCheck.ok) {
        const message = snapshotsCheck.code === "snapshot_too_large"
          ? `Each snapshot must be at most ${WRITE_SNAPSHOT_MAX_BYTES} bytes.`
          : snapshotsCheck.code === "snapshot_limit_named"
            ? `A draft can keep at most ${WRITE_SNAPSHOTS_MAX} snapshots; named snapshots are not removed automatically.`
            : `All snapshots together must be at most ${WRITE_SNAPSHOTS_TOTAL_MAX_BYTES} bytes; named snapshots are not removed automatically.`;
        return withShareHeaders(apiError(413, snapshotsCheck.code, message));
      }
      incoming.snapshots = snapshotsCheck.snapshots;
      const current = await loadDraft(env, share.owner_id);
      const base = typeof body.value.base_updated_at === "string" ? body.value.base_updated_at : "";
      if (current.exists && base && current.updatedAt !== base && draftSignature(current.draft) !== draftSignature(incoming)) {
        // The other writer's words are kept as a named Snapshot in the server copy.
        let serverDraft = current.draft;
        let snapshotSaved = false;
        let snapshotName = conflictSnapshotName(incoming.docLang, viewer.display_name);
        const seq = current.draft.snapshots.reduce((max, snap) => Math.max(max, snap.seq || 0), 0) + 1;
        const snap = {
          id: "snap-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          createdAt: now,
          name: snapshotName,
          auto: false,
          seq,
          words: 0,
          images: [] as string[],
          content: {
            title: incoming.title,
            docLang: incoming.docLang,
            citationStyle: incoming.citationStyle,
            html: incoming.html,
            sources: incoming.sources,
            analyses: incoming.analyses
          }
        };
        const merged = normalizeSnapshots([...current.draft.snapshots, snap], current.draft.docLang);
        const checked = enforceSnapshots(merged);
        if (checked.ok) {
          const candidate: WriteDraft = { ...current.draft, snapshots: checked.snapshots };
          if (!draftSizeError(candidate)) {
            await saveDraft(env, share.owner_id, candidate, now);
            serverDraft = candidate;
            snapshotSaved = true;
          }
        }
        await logAccess(env, share, viewer.id, "edit", now);
        const updatedAt = snapshotSaved ? now : current.updatedAt;
        const comments = await listComments(env, share.owner_id, viewer.id, { isDraftOwner: false, permission: share.permission });
        return withShareHeaders(json({
          ok: false,
          error: { code: "edit_conflict", message: "A newer version exists on the server." },
          conflict: true,
          snapshot_name: snapshotName,
          saved_snapshot: snapshotSaved,
          ...shareState(share, ownerName, { draft: serverDraft, exists: true, updatedAt }, comments, viewer)
        }, 409));
      }
      const sizeError = draftSizeError(incoming);
      if (sizeError) return withShareHeaders(sizeError);
      await saveDraft(env, share.owner_id, incoming, now);
      await logAccess(env, share, viewer.id, "edit", now);
      const comments = await listComments(env, share.owner_id, viewer.id, { isDraftOwner: false, permission: share.permission });
      return withShareHeaders(json({
        ok: true,
        saved: true,
        ...shareState(share, ownerName, { draft: incoming, exists: true, updatedAt: now }, comments, viewer)
      }));
    }
    return withShareHeaders(apiError(405, "method_not_allowed", "Use GET or PUT."));
  }

  if (commentsMatch) {
    if (request.method === "GET" || request.method === "HEAD") {
      const comments = await listComments(env, share.owner_id, viewer.id, { isDraftOwner: false, permission: share.permission });
      if (request.method === "HEAD") return new Response(null, { status: 200, headers: { "cache-control": "private, no-store", vary: "Cookie" } });
      return withShareHeaders(json({ ok: true, permission: share.permission, comments }));
    }
    if (request.method === "POST") {
      const body = await readLimitedJson(request, 16 * 1024);
      if (!body.ok) return withShareHeaders(body.response);
      return withShareHeaders(await createComment(request, env, share.owner_id, viewer, body.value, {
        isDraftOwner: false,
        permission: share.permission,
        share,
        now
      }));
    }
    return withShareHeaders(apiError(405, "method_not_allowed", "Use GET or POST."));
  }

  if (resolveMatch) {
    if (request.method !== "POST") return withShareHeaders(apiError(405, "method_not_allowed", "Use POST."));
    const body = await readLimitedJson(request, 4 * 1024);
    if (!body.ok) return withShareHeaders(body.response);
    return withShareHeaders(await resolveComment(request, env, share.owner_id, viewer, Number(resolveMatch[2]), body.value, {
      isDraftOwner: false,
      permission: share.permission,
      share,
      now
    }));
  }
  return withShareHeaders(apiError(404, "not_found", "No matching share endpoint."));
}

export async function writeShareApi(request: Request, env: Env, url: URL): Promise<Response | null> {
  const path = url.pathname.replace(/\/+$/, "");
  if (path === "/api/write/shares" || /^\/api\/write\/shares\/\d+\/revoke$/.test(path)) {
    return ownerSharesApi(request, env, url);
  }
  if (path === "/api/write/comments" || /^\/api\/write\/comments\/\d+\/resolve$/.test(path)) {
    return ownerCommentsApi(request, env, url);
  }
  if (/^\/api\/write\/share\/[^/]+(?:\/comments(?:\/\d+\/resolve)?)?$/.test(path)) {
    return sharedApi(request, env, url);
  }
  return null;
}

export { localizedSharePath };
