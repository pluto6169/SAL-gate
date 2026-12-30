import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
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
  sharePermissionLabel
} from "../worker/src/lib/write-collab.ts";

const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const skip = process.env.SKIP_API_TESTS === "1";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const webDir = path.join(root, "web");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

async function call(pathname, { method = "GET", body, cookie, headers: extraHeaders = {}, redirect = "follow" } = {}) {
  const headers = { accept: "application/json", ...extraHeaders };
  if (body !== undefined && !headers["content-type"]) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    redirect,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { status: response.status, data, raw, headers: response.headers };
}

async function fetchPage(pathname, cookie, redirect = "follow") {
  const headers = { accept: "text/html" };
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${pathname}`, { headers, redirect });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

function sessionCookieFrom(headers) {
  const setCookie = headers.get("set-cookie") ?? headers.getSetCookie?.()?.[0] ?? "";
  const match = /sal-session=([^;]+)/.exec(setCookie);
  return match ? `sal-session=${match[1]}` : null;
}

function csrfFromHtml(html) {
  const meta = /<meta name="sal-csrf" content="([^"]+)"/.exec(html);
  if (meta?.[1]) return meta[1];
  const input = /name="csrf_token" value="([^"]+)"/.exec(html);
  return input?.[1] ?? null;
}

async function registerUser(suffix, name = "مستخدم تعاون") {
  const email = `share-${suffix}@example.com`;
  const res = await call("/api/auth/register", {
    method: "POST",
    body: { email, display_name: name, password: "secret-password-123" }
  });
  assert.equal(res.status, 201, `register ${email}: ${JSON.stringify(res.data)}`);
  const cookie = sessionCookieFrom(res.headers);
  assert.ok(cookie, "register returns a session cookie");
  const page = await fetchPage("/write", cookie);
  assert.equal(page.status, 200);
  const csrf = csrfFromHtml(page.html);
  assert.ok(csrf, "signed-in /write page exposes the CSRF meta");
  return { email, cookie, csrf, name };
}

function draftPayload(html, title = "مسودة اختبار") {
  return {
    title,
    docLang: "ar",
    citationStyle: "apa",
    html,
    sources: [],
    analyses: null,
    snapshots: []
  };
}

async function putOwnerDraft(user, html, extra = {}) {
  return call("/api/write/draft", {
    method: "PUT",
    cookie: user.cookie,
    headers: { "x-csrf-token": user.csrf },
    body: { ...draftPayload(html), ...extra }
  });
}

async function createShare(user, permission, expires_at = null) {
  const res = await call("/api/write/shares", {
    method: "POST",
    cookie: user.cookie,
    headers: { "x-csrf-token": user.csrf },
    body: { permission, expires_at }
  });
  assert.equal(res.status, 200, `create ${permission} share: ${JSON.stringify(res.data)}`);
  assert.ok(res.data?.token && /^[A-Za-z0-9_-]{32,120}$/.test(res.data.token), "share token is long and URL-safe");
  return res.data;
}

async function getShared(token, user) {
  return call(`/api/write/share/${token}`, { cookie: user.cookie });
}

async function putShared(token, user, html, baseUpdatedAt, extra = {}) {
  return call(`/api/write/share/${token}`, {
    method: "PUT",
    cookie: user.cookie,
    headers: { "x-csrf-token": user.csrf },
    body: { ...draftPayload(html, extra.title ?? "مسودة مشتركة"), base_updated_at: baseUpdatedAt, ...extra }
  });
}

test("write collab helpers: permissions, expiry, hashed tokens, comment cleanup and conflict names", async () => {
  assert.equal(isSharePermission("read"), true);
  assert.equal(isSharePermission("comment"), true);
  assert.equal(isSharePermission("edit"), true);
  assert.equal(isSharePermission("admin"), false);
  assert.equal(isSharePermission(null), false);
  assert.equal(canEditShared("read"), false);
  assert.equal(canEditShared("comment"), false);
  assert.equal(canEditShared("edit"), true);
  assert.equal(canCommentShared("read"), false);
  assert.equal(canCommentShared("comment"), true);
  assert.equal(canCommentShared("edit"), true);
  assert.equal(canExportShared("read"), false);
  assert.equal(canExportShared("comment"), false);
  assert.equal(canExportShared("edit"), true);

  const now = Date.parse("2026-12-30T12:00:00.000Z");
  const noExpiry = normalizeShareExpiry(null, now);
  assert.deepEqual(noExpiry, { ok: true, value: null });
  const dayExpiry = normalizeShareExpiry("2026-12-31", now);
  assert.equal(dayExpiry.ok, true);
  assert.equal(dayExpiry.value, "2026-12-31T23:59:59.999Z");
  const isoExpiry = normalizeShareExpiry("2027-01-02T10:20:30.000Z", now);
  assert.equal(isoExpiry.ok, true);
  assert.equal(isoExpiry.value, "2027-01-02T10:20:30.000Z");
  assert.deepEqual(normalizeShareExpiry("2026-02-30", now), { ok: false, code: "invalid_expiry" });
  assert.deepEqual(normalizeShareExpiry("2026-12-29", now), { ok: false, code: "expiry_past" });
  assert.deepEqual(normalizeShareExpiry("not-a-date", now), { ok: false, code: "invalid_expiry" });

  const tokenA = randomShareToken();
  const tokenB = randomShareToken();
  assert.match(tokenA, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(tokenA, tokenB, "tokens are random");
  const hashA = await hashShareToken(tokenA);
  assert.match(hashA, /^[0-9a-f]{64}$/);
  assert.equal(hashA, await hashShareToken(tokenA), "hash is deterministic");
  assert.notEqual(hashA, await hashShareToken(tokenB), "hash differs per token");
  assert.equal(hashA.includes(tokenA), false, "hash never contains the raw token");

  assert.equal(cleanCommentBody("  سطر أول\r\nسطر ثانٍ\u0007  "), "سطر أول\nسطر ثانٍ");
  assert.equal(cleanCommentBody("x".repeat(3000)).length, 2000);
  assert.equal(cleanCommentQuote("  نص   فيه\r\nمسافات  "), "نص فيه مسافات");
  assert.deepEqual(sanitizeCommentAnchor({ start: 2, end: 8 }), { start: 2, end: 8 });
  assert.equal(sanitizeCommentAnchor({ start: -1, end: 4 }), null);
  assert.equal(sanitizeCommentAnchor({ start: 9, end: 2 }), null);
  assert.equal(sanitizeCommentAnchor("bad"), null);

  assert.equal(shareIsActive({ expires_at: null, revoked_at: null }, "2026-12-30T12:00:00.000Z"), true);
  assert.equal(shareIsActive({ expires_at: "2026-12-30T11:59:59.000Z", revoked_at: null }, "2026-12-30T12:00:00.000Z"), false);
  assert.equal(shareIsActive({ expires_at: null, revoked_at: "2026-12-30T11:00:00.000Z" }, "2026-12-30T12:00:00.000Z"), false);

  assert.match(conflictSnapshotName("ar", "سارة"), /تعارض تحرير مشترك — سارة/);
  assert.match(conflictSnapshotName("en", "Sara"), /Shared edit conflict — Sara/);
  assert.match(conflictSnapshotName("fr", "Sara"), /Conflit d’édition partagée — Sara/);
  assert.equal(sharePermissionLabel("ar", "read"), "قراءة");
  assert.equal(sharePermissionLabel("en", "comment"), "Comment");
  assert.equal(sharePermissionLabel("fr", "edit"), "Modifier");
  assert.equal(draftSignature({ title: "a", html: "<p>x</p>" }), draftSignature({ title: "a", html: "<p>x</p>" }));
  assert.notEqual(draftSignature({ title: "a", html: "<p>x</p>" }), draftSignature({ title: "a", html: "<p>y</p>" }));
});

test("write sharing static guarantees: hashed tokens, robots block, SW ignore and RTL/mobile styles", () => {
  const migration = read("worker/db/migrations/0024_write_sharing.sql");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS write_shares/);
  assert.match(migration, /token_hash TEXT NOT NULL UNIQUE/);
  assert.match(migration, /permission TEXT NOT NULL CHECK \(permission IN \('read', 'comment', 'edit'\)\)/);
  assert.doesNotMatch(migration, /^\s*token\s+TEXT/m, "shares never store a plaintext token column");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS write_share_access/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS write_comments/);
  assert.match(migration, /parent_id INTEGER/);
  assert.match(migration, /resolved INTEGER NOT NULL DEFAULT 0/);

  const html = read("worker/src/lib/html.ts");
  assert.match(html, /Disallow: \/write\/share\//);
  assert.match(html, /Disallow: \/en\/write\/share\//);
  assert.match(html, /Disallow: \/fr\/write\/share\//);

  const sw = read("web/write-sw.js");
  assert.match(sw, /write\\\/share/);
  assert.match(sw, /never cached/i);

  const route = read("worker/src/routes/write-share.ts");
  assert.match(route, /x-robots-tag": "noindex, nofollow, noarchive"/);
  assert.match(route, /cache-control": "private, no-store"/);
  assert.match(route, /cdn-cache-control": "no-store"/);
  assert.match(route, /shareIsActive/);
  assert.match(route, /canEditShared\(share\.permission\)/);

  const css = read("web/write.css");
  assert.match(css, /\.write-permission-bar/);
  assert.match(css, /\.write-shared-conflict/);
  assert.match(css, /\.write-comments/);
  assert.match(css, /\.write-sharing/);
  assert.match(css, /#write-app\.write-readonly \.write-toolbar/);
  assert.match(css, /\.write-comment-badge-warn/);
  assert.match(css, /@media \(max-width: 480px\)/);

  const js = read("web/write.js");
  assert.match(js, /function saveSharedNow/);
  assert.match(js, /function renderComments/);
  assert.match(js, /function renderShares/);
  assert.match(js, /textContent = comment\.body/, "comment bodies render as text, never HTML");
  assert.match(js, /contenteditable", "false"/);
  assert.match(js, /applyPermissionMode/);
});

test("write sharing API: auth, read/comment/edit permissions, comments, conflict snapshots, revoke, expiry and noindex", { skip }, async () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const alice = await registerUser(`${suffix}a`, "أليس المالكة");
  const bob = await registerUser(`${suffix}b`, "بوب القارئ");
  const carol = await registerUser(`${suffix}c`, "كارول المعلقة");

  const first = await putOwnerDraft(alice, "<p>النص الأصلي للمسودة</p>");
  assert.equal(first.status, 200, JSON.stringify(first.data));

  // Unauthenticated share pages go to login first, not to the draft.
  const anonCreate = await call("/api/write/shares", { method: "POST", body: { permission: "read", csrf_token: alice.csrf } });
  assert.equal(anonCreate.status, 401, "share creation needs a session");
  const noCsrf = await call("/api/write/shares", { method: "POST", cookie: alice.cookie, body: { permission: "read" } });
  assert.equal(noCsrf.status, 403, "share creation needs CSRF");

  const readShare = await createShare(alice, "read");
  const listBefore = await call("/api/write/shares", { cookie: alice.cookie });
  assert.equal(listBefore.status, 200);
  assert.equal(listBefore.raw.includes(readShare.token), false, "share token is never listed or stored in plaintext in API responses");
  assert.equal(listBefore.raw.includes("token_hash"), false, "token hash is not exposed");
  const listed = listBefore.data.shares.find((s) => s.id === readShare.share.id);
  assert.equal(listed.permission, "read");
  assert.equal(listed.expires_at, null);

  const fakeToken = randomShareToken();
  const invalidApi = await getShared(fakeToken, bob);
  assert.equal(invalidApi.status, 404, "wrong token is rejected");
  assert.match(invalidApi.headers.get("x-robots-tag") ?? "", /noindex.*noarchive/);
  const invalidPage = await fetchPage(`/write/share/${fakeToken}`, bob.cookie);
  assert.equal(invalidPage.status, 404);
  assert.match(invalidPage.html, /noindex, nofollow, noarchive/);
  assert.match(invalidPage.headers.get("x-robots-tag") ?? "", /noindex, nofollow, noarchive/);
  assert.match(invalidPage.headers.get("cache-control") ?? "", /private.*no-store/);

  const anonPage = await fetchPage(`/write/share/${readShare.token}`, null, "manual");
  assert.equal(anonPage.status, 302, "share page requires login");
  assert.match(anonPage.headers.get("location") ?? "", /^\/login\?next=/);
  assert.match(anonPage.headers.get("x-robots-tag") ?? "", /noindex/);

  // Read permission: page renders noindex/read-only, API rejects writes and comments.
  const readPage = await fetchPage(`/write/share/${readShare.token}`, bob.cookie);
  assert.equal(readPage.status, 200);
  assert.match(readPage.html, /<meta name="robots" content="noindex, nofollow, noarchive"/);
  assert.match(readPage.headers.get("x-robots-tag") ?? "", /noindex, nofollow, noarchive/);
  assert.match(readPage.headers.get("cache-control") ?? "", /private, no-store/);
  assert.match(readPage.headers.get("cdn-cache-control") ?? "", /no-store/);
  assert.match(readPage.html, /data-permission="read"/);
  assert.match(readPage.html, /"permission":"read"/);
  assert.match(readPage.html, /"canEdit":false/);
  assert.doesNotMatch(readPage.html, /write-app[^"]*" data-signed-in="0"/);

  const readState = await getShared(readShare.token, bob);
  assert.equal(readState.status, 200);
  assert.deepEqual(readState.data.can, { edit: false, comment: false, export: false });
  const readWrite = await putShared(readShare.token, bob, "<p>محاولة كتابة</p>", readState.data.updated_at);
  assert.equal(readWrite.status, 403, "read permission cannot write on the server");
  const readComment = await call(`/api/write/share/${readShare.token}/comments`, {
    method: "POST", cookie: bob.cookie, headers: { "x-csrf-token": bob.csrf },
    body: { body: "تعليق ممنوع", quote: "", anchor: null }
  });
  assert.equal(readComment.status, 403, "read permission cannot comment");
  const aliceAfterRead = await call("/api/write/draft", { cookie: alice.cookie });
  assert.match(aliceAfterRead.data.draft.html, /النص الأصلي للمسودة/, "read share did not alter the owner draft");

  // Access log: Bob's page open is visible to the owner.
  const listAfterOpen = await call("/api/write/shares", { cookie: alice.cookie });
  const opened = listAfterOpen.data.shares.find((s) => s.id === readShare.share.id);
  assert.ok(opened.last_access_at, "owner sees last access time");
  assert.equal(opened.last_access_name, "بوب القارئ");
  assert.ok(listAfterOpen.data.log.some((entry) => entry.action === "open" && entry.user_name === "بوب القارئ"), "access log records page open");

  // Comment permission: can comment/read, cannot edit text.
  const commentShare = await createShare(alice, "comment");
  const commentPage = await fetchPage(`/en/write/share/${commentShare.token}`, bob.cookie);
  assert.equal(commentPage.status, 200);
  assert.match(commentPage.html, /<html[^>]*lang="en"[^>]*dir="ltr"|<html[^>]*dir="ltr"[^>]*lang="en"/);
  assert.match(commentPage.html, /"permission":"comment"/);
  assert.match(commentPage.html, /"canEdit":false/);
  assert.match(commentPage.html, /Permission: comment/);
  assert.match(commentPage.html, /noindex, nofollow, noarchive/);
  const commentState = await getShared(commentShare.token, bob);
  assert.equal(commentState.status, 200);
  assert.deepEqual(commentState.data.can, { edit: false, comment: true, export: false });
  const commentWrite = await putShared(commentShare.token, bob, "<p>تعديل ممنوع</p>", commentState.data.updated_at);
  assert.equal(commentWrite.status, 403, "comment permission cannot edit the draft on the server");

  const noCsrfComment = await call(`/api/write/share/${commentShare.token}/comments`, {
    method: "POST", cookie: bob.cookie, body: { body: "بدون توكن" }
  });
  assert.equal(noCsrfComment.status, 403);
  const emptyComment = await call(`/api/write/share/${commentShare.token}/comments`, {
    method: "POST", cookie: bob.cookie, headers: { "x-csrf-token": bob.csrf }, body: { body: "   " }
  });
  assert.equal(emptyComment.status, 400);

  const bobComment = await call(`/api/write/share/${commentShare.token}/comments`, {
    method: "POST", cookie: bob.cookie, headers: { "x-csrf-token": bob.csrf },
    body: { body: "تعليق على الاقتباس", quote: "النص الأصلي", anchor: { start: 4, end: 15 } }
  });
  assert.equal(bobComment.status, 200, JSON.stringify(bobComment.data));
  const commentId = bobComment.data.id;
  assert.ok(commentId > 0);
  assert.equal(bobComment.data.comments.length, 1);
  assert.equal(bobComment.data.comments[0].quote, "النص الأصلي");
  assert.deepEqual(bobComment.data.comments[0].anchor, { start: 4, end: 15 });
  assert.equal(bobComment.data.comments[0].author_name, "بوب القارئ");

  // A general comment by Carol through the same comment share.
  const carolGeneral = await call(`/api/write/share/${commentShare.token}/comments`, {
    method: "POST", cookie: carol.cookie, headers: { "x-csrf-token": carol.csrf },
    body: { body: "تعليق عام من كارول", quote: "", anchor: null }
  });
  assert.equal(carolGeneral.status, 200);
  const carolCommentId = carolGeneral.data.id;
  assert.equal(carolGeneral.data.comments.find((c) => c.id === carolCommentId).quote, "");

  // Replies: Carol replies to Bob's comment; the reply is attached to the root.
  const reply = await call(`/api/write/share/${commentShare.token}/comments`, {
    method: "POST", cookie: carol.cookie, headers: { "x-csrf-token": carol.csrf },
    body: { body: "رد كارول", parent_id: commentId }
  });
  assert.equal(reply.status, 200);
  const replyRow = reply.data.comments.find((c) => c.body === "رد كارول");
  assert.ok(replyRow);
  assert.equal(replyRow.parent_id, commentId);
  assert.equal(reply.data.comments.find((c) => c.id === commentId).parent_id, null);

  // Resolve author rules: Carol (comment permission, not author) cannot resolve Bob's comment.
  const carolResolveBob = await call(`/api/write/share/${commentShare.token}/comments/${commentId}/resolve`, {
    method: "POST", cookie: carol.cookie, headers: { "x-csrf-token": carol.csrf }, body: { resolved: true }
  });
  assert.equal(carolResolveBob.status, 403, "only the comment author, owner or editor can resolve");
  const bobResolveOwn = await call(`/api/write/share/${commentShare.token}/comments/${commentId}/resolve`, {
    method: "POST", cookie: bob.cookie, headers: { "x-csrf-token": bob.csrf }, body: { resolved: true }
  });
  assert.equal(bobResolveOwn.status, 200);
  assert.equal(bobResolveOwn.data.comments.find((c) => c.id === commentId).resolved, true);
  const bobReopen = await call(`/api/write/share/${commentShare.token}/comments/${commentId}/resolve`, {
    method: "POST", cookie: bob.cookie, headers: { "x-csrf-token": bob.csrf }, body: { resolved: false }
  });
  assert.equal(bobReopen.status, 200);
  assert.equal(bobReopen.data.comments.find((c) => c.id === commentId).resolved, false);
  const carolResolveOwn = await call(`/api/write/share/${commentShare.token}/comments/${carolCommentId}/resolve`, {
    method: "POST", cookie: carol.cookie, headers: { "x-csrf-token": carol.csrf }, body: { resolved: true }
  });
  assert.equal(carolResolveOwn.status, 200);
  assert.equal(carolResolveOwn.data.comments.find((c) => c.id === carolCommentId).resolved, true);
  // The owner owns every comment on her draft and can resolve it.
  const ownerResolve = await call(`/api/write/comments/${commentId}/resolve`, {
    method: "POST", cookie: alice.cookie, headers: { "x-csrf-token": alice.csrf }, body: { resolved: true }
  });
  assert.equal(ownerResolve.status, 200);
  assert.equal(ownerResolve.data.comments.find((c) => c.id === commentId).resolved, true);
  const ownerComments = await call("/api/write/comments", { cookie: alice.cookie });
  assert.equal(ownerComments.status, 200);
  assert.equal(ownerComments.data.comments.length, 3, "owner sees comments, reply and general comment");
  const strangerComments = await call("/api/write/comments", { cookie: bob.cookie });
  assert.equal(strangerComments.status, 200);
  assert.equal(strangerComments.data.comments.length, 0, "another user's owner comment API never shows Alice's comments");

  // Edit permission: last server version wins and conflict is saved as a named Snapshot.
  const editShare = await createShare(alice, "edit");
  const editPage = await fetchPage(`/fr/write/share/${editShare.token}`, bob.cookie);
  assert.equal(editPage.status, 200);
  assert.match(editPage.html, /<html[^>]*lang="fr"[^>]*dir="ltr"|<html[^>]*dir="ltr"[^>]*lang="fr"/);
  assert.match(editPage.html, /"permission":"edit"/);
  assert.match(editPage.html, /"canEdit":true/);
  assert.match(editPage.html, /"canShare":false/);
  assert.match(editPage.html, /"canDelete":false/);
  assert.match(editPage.html, /Autorisation : modifier/);
  assert.match(editPage.html, /noindex, nofollow, noarchive/);
  // Edit recipients cannot manage shares or delete.
  const editRevokeAttempt = await call(`/api/write/shares/${readShare.share.id}/revoke`, {
    method: "POST", cookie: bob.cookie, headers: { "x-csrf-token": bob.csrf }, body: {}
  });
  assert.equal(editRevokeAttempt.status, 404, "non-owner cannot revoke another owner's share");
  const editDeleteAttempt = await call("/api/write/draft", {
    method: "DELETE", cookie: bob.cookie, headers: { "x-csrf-token": bob.csrf }, body: {}
  });
  assert.equal(editDeleteAttempt.status, 200, "delete only affects the caller's own draft");
  const aliceStillThere = await call("/api/write/draft", { cookie: alice.cookie });
  assert.match(aliceStillThere.data.draft.html, /النص الأصلي للمسودة/, "edit recipient cannot delete the owner draft");

  const bobBase = await getShared(editShare.token, bob);
  assert.deepEqual(bobBase.data.can, { edit: true, comment: true, export: true });
  const bobSave = await putShared(editShare.token, bob, "<p>تعديل بوب الأول</p>", bobBase.data.updated_at);
  assert.equal(bobSave.status, 200, JSON.stringify(bobSave.data));
  assert.equal(bobSave.data.saved, true);
  const bobUpdatedAt = bobSave.data.updated_at;
  assert.ok(bobUpdatedAt && bobUpdatedAt !== bobBase.data.updated_at);

  const carolBase = await getShared(editShare.token, carol);
  assert.equal(carolBase.status, 200);
  assert.match(carolBase.data.draft.html, /تعديل بوب الأول/);
  assert.equal(carolBase.data.updated_at, bobUpdatedAt);
  const carolBaseUpdatedAt = carolBase.data.updated_at;

  // Alice saves a newer owner version while Carol still holds the old base.
  const aliceNewer = await putOwnerDraft(alice, "<p>نسخة أليس الأحدث</p>");
  assert.equal(aliceNewer.status, 200, JSON.stringify(aliceNewer.data));

  const conflict = await putShared(editShare.token, carol, "<p>تعديل كارول المتعارض</p>", carolBaseUpdatedAt);
  assert.equal(conflict.status, 409, JSON.stringify(conflict.data));
  assert.equal(conflict.data.conflict, true);
  assert.match(conflict.data.snapshot_name, /تعارض تحرير مشترك — كارول المعلقة/);
  assert.equal(conflict.data.saved_snapshot, true);
  assert.match(conflict.data.draft.html, /نسخة أليس الأحدث/, "server keeps the last saved version");
  assert.ok(conflict.data.updated_at && conflict.data.updated_at !== carolBaseUpdatedAt);
  const snap = conflict.data.draft.snapshots.find((s) => s.name === conflict.data.snapshot_name);
  assert.ok(snap, "the conflicting words are kept in a named Snapshot");
  assert.match(snap.content.html, /تعديل كارول المتعارض/, "no words are lost in the conflict");
  assert.equal(snap.auto, false);

  const ownerAfterConflict = await call("/api/write/draft", { cookie: alice.cookie });
  assert.match(ownerAfterConflict.data.draft.html, /نسخة أليس الأحدث/);
  const ownerSnap = ownerAfterConflict.data.draft.snapshots.find((s) => s.name === conflict.data.snapshot_name);
  assert.ok(ownerSnap, "owner sees the conflict Snapshot in the draft");
  assert.match(ownerSnap.content.html, /تعديل كارول المتعارض/);

  // Another side polling sees the newer version and the snapshot.
  const bobSees = await getShared(editShare.token, bob);
  assert.match(bobSees.data.draft.html, /نسخة أليس الأحدث/);
  assert.ok(bobSees.data.draft.snapshots.some((s) => s.name === conflict.data.snapshot_name));

  // Carol resolves on top of the newest server version; last server version wins.
  const afterConflict = await putShared(editShare.token, carol, "<p>تعديل كارول بعد الدمج</p>", conflict.data.updated_at);
  assert.equal(afterConflict.status, 200, JSON.stringify(afterConflict.data));
  assert.equal(afterConflict.data.saved, true);
  const ownerFinal = await call("/api/write/draft", { cookie: alice.cookie });
  assert.match(ownerFinal.data.draft.html, /تعديل كارول بعد الدمج/);

  // Schedule pages carry access log actions for edits and comments.
  const logAfter = await call("/api/write/shares", { cookie: alice.cookie });
  const actions = new Set(logAfter.data.log.map((entry) => entry.action));
  for (const action of ["open", "edit", "comment", "resolve"]) {
    assert.ok(actions.has(action), `access log records ${action}`);
  }

  // Expired share: create with a very short ISO expiry, then wait for it to pass.
  const expiring = await createShare(alice, "read", new Date(Date.now() + 1200).toISOString());
  await new Promise((resolve) => setTimeout(resolve, 1600));
  const expiredApi = await getShared(expiring.token, bob);
  assert.equal(expiredApi.status, 410, "expired token is rejected");
  assert.equal(expiredApi.data.error.code, "share_expired");
  const expiredPage = await fetchPage(`/write/share/${expiring.token}`, bob.cookie);
  assert.equal(expiredPage.status, 410);
  assert.match(expiredPage.html, /noindex, nofollow, noarchive/);
  const expiredList = await call("/api/write/shares", { cookie: alice.cookie });
  assert.equal(expiredList.data.shares.some((s) => s.id === expiring.share.id), false, "expired share is not active in owner list");

  // Revoke: the link and all its APIs are immediately closed.
  const revoke = await call(`/api/write/shares/${readShare.share.id}/revoke`, {
    method: "POST", cookie: alice.cookie, headers: { "x-csrf-token": alice.csrf }, body: {}
  });
  assert.equal(revoke.status, 200, JSON.stringify(revoke.data));
  const revokedApi = await getShared(readShare.token, bob);
  assert.equal(revokedApi.status, 410, "revoked token is rejected by the API");
  assert.equal(revokedApi.data.error.code, "share_revoked");
  const revokedWrite = await putShared(readShare.token, bob, "<p>بعد السحب</p>", readState.data.updated_at);
  assert.equal(revokedWrite.status, 410);
  const revokedPage = await fetchPage(`/write/share/${readShare.token}`, bob.cookie);
  assert.equal(revokedPage.status, 410);
  assert.match(revokedPage.html, /noindex, nofollow, noarchive/);
  assert.match(revoke.headers.get("cache-control") ?? "", /no-store/);

  // The revoked edit share is also closed, but another active share stays valid.
  const revokeEdit = await call(`/api/write/shares/${editShare.share.id}/revoke`, {
    method: "POST", cookie: alice.cookie, headers: { "x-csrf-token": alice.csrf }, body: {}
  });
  assert.equal(revokeEdit.status, 200);
  const editAfterRevoke = await getShared(editShare.token, bob);
  assert.equal(editAfterRevoke.status, 410);
  const commentStillValid = await getShared(commentShare.token, bob);
  assert.equal(commentStillValid.status, 200, "revoking one share does not close another");

  // Trilingual Arabic share page (RTL) also carries noindex and the permission bar.
  const arPage = await fetchPage(`/write/share/${commentShare.token}`, bob.cookie);
  assert.equal(arPage.status, 200);
  assert.match(arPage.html, /<html[^>]*lang="ar"[^>]*dir="rtl"|<html[^>]*dir="rtl"[^>]*lang="ar"/);
  assert.match(arPage.html, /الصلاحية: تعليق/);
  assert.match(arPage.html, /noindex, nofollow, noarchive/);

  // Owner draft delete removes its shares and comments; links stop working.
  const deleted = await call("/api/write/draft", {
    method: "DELETE", cookie: alice.cookie, headers: { "x-csrf-token": alice.csrf }, body: {}
  });
  assert.equal(deleted.status, 200);
  const afterDelete = await getShared(commentShare.token, bob);
  assert.equal(afterDelete.status, 404, "deleting the draft removes its shares");
  const ownerCommentsGone = await call("/api/write/comments", { cookie: alice.cookie });
  assert.equal(ownerCommentsGone.data.comments.length, 0, "deleting the draft removes its comments");
  const ownerSharesGone = await call("/api/write/shares", { cookie: alice.cookie });
  assert.equal(ownerSharesGone.data.shares.length, 0);
});
