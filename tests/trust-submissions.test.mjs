// Trust policy (gates 1-6, transitional warning) and the beneficiary
// submission / reviewer-appointment flow.
import test from "node:test";
import assert from "node:assert/strict";
import { evaluateTrust, trustWarning } from "../worker/src/lib/trust.ts";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

async function call(path, { method = "GET", body, cookie, auth, headers: extraHeaders = {} } = {}) {
  const headers = { accept: "application/json", ...extraHeaders };
  if (body !== undefined && !headers["content-type"]) headers["content-type"] = "application/json";
  if (auth) headers.authorization = `Bearer ${auth}`;
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { status: response.status, data, headers: response.headers };
}

async function fetchPage(path, cookie) {
  const headers = { accept: "text/html" };
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, { headers });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

function csrfFromHtml(html) {
  const meta = /<meta name="sal-csrf" content="([^"]+)"/.exec(html);
  if (meta?.[1]) return meta[1];
  const input = /name="csrf_token" value="([^"]+)"/.exec(html);
  return input?.[1] ?? null;
}

function sessionCookieFrom(headers) {
  const raw = headers.getSetCookie?.()[0] ?? headers.get("set-cookie") ?? "";
  const match = /sal-session=([^;]+)/.exec(raw);
  return match ? `sal-session=${match[1]}` : null;
}

async function registerAndVerify(suffix) {
  const email = `trust-${suffix}@example.com`;
  const password = "trust-password-123";
  const reg = await call("/api/auth/register", {
    method: "POST",
    body: { email, display_name: `مراجع ${suffix}`, password },
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const cookie = sessionCookieFrom(reg.headers);
  assert.ok(cookie, "register sets session cookie");
  const account = await fetchPage("/account", cookie);
  const csrf = csrfFromHtml(account.html);
  assert.ok(csrf, "account page carries CSRF");
  const sent = await call("/api/account/verify-email/request", {
    method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: {},
  });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  const outbox = await call(`/api/auth/dev-outbox?to=${encodeURIComponent(email)}`, { auth: token });
  assert.equal(outbox.status, 200);
  const items = outbox.data.items ?? [];
  let link = null;
  for (const item of [...items].reverse()) {
    const match = /https?:\/\/[^\s]+(\/verify-email\?token=[A-Za-z0-9_-]+)/.exec(`${item.text ?? ""}\n${item.html ?? ""}`);
    if (match) { link = match[1]; break; }
  }
  assert.ok(link, "verification email has a link");
  const confirmed = await fetchPage(link, cookie);
  assert.equal(confirmed.status, 200);
  assert.ok(confirmed.html.includes("تم تأكيد بريدك الإلكتروني"));
  return { email, password, cookie, csrf };
}

test("trust policy: default deny, gates 2-3 classify, gates 4-5 block new rights use, excluded never eligible", () => {
  const all = {
    conceptPublished: true, humanReviewed: true, hasExactEvidence: true,
    sourceComplete: true, rightsAllowed: true, indexSynced: true,
  };
  const verified = evaluateTrust(all);
  assert.equal(verified.state, "verified");
  assert.equal(verified.eligibleStrict, true);
  assert.equal(verified.allowsNewRightsUse, true);
  assert.equal(trustWarning("ar", ["verified"]), null);

  const excluded = evaluateTrust({ ...all, conceptPublished: false });
  assert.equal(excluded.state, "excluded");
  assert.equal(excluded.eligibleTransitional, false);
  assert.equal(excluded.eligibleStrict, false);
  assert.equal(excluded.allowsNewRightsUse, true, "rights flag alone does not make excluded eligible");

  const transitional = evaluateTrust({ ...all, rightsAllowed: false, sourceComplete: false });
  assert.equal(transitional.state, "unverified");
  assert.equal(transitional.eligibleTransitional, true, "existing content remains retrievable under the exception");
  assert.equal(transitional.eligibleStrict, false, "strict default deny blocks without gates 4-5");
  assert.equal(transitional.allowsNewRightsUse, false, "no new embeddings/translation/long quotation");
  const warning = trustWarning("ar", ["unverified"]);
  assert.ok(warning?.includes("تحذير") && warning.includes("استثناء انتقالي"));

  const needs = evaluateTrust({ ...all, hasExactEvidence: false, sourceComplete: false, rightsAllowed: false });
  assert.equal(needs.state, "needs_evidence");
  assert.equal(needs.eligibleTransitional, true);
  assert.equal(needs.allowsNewRightsUse, false);
  assert.ok(trustWarning("en", ["needs_evidence"])?.includes("needs exact evidence"));

  const unsynced = evaluateTrust({ ...all, indexSynced: false });
  assert.equal(unsynced.eligibleTransitional, false, "gate 6 blocks retrieval until index sync");
  assert.equal(unsynced.eligibleStrict, false);
});

test("submissions and reviewer appointments: verified users only, pending never publishes, reviewer role stays separate", { skip }, async () => {
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
  const user = await registerAndVerify(suffix);

  // Unauthenticated and unverified users cannot submit a suggestion.
  const anon = await call("/api/submissions", { method: "POST", body: { ar_label: `اقتراح ${suffix}`, ar_definition: "تعريف تجريبي للاقتراح في اختبار الثقة." } });
  assert.ok([401, 403].includes(anon.status), `anonymous rejected (${anon.status})`);
  const unverifiedEmail = `trust-unverified-${suffix}@example.com`;
  const unReg = await call("/api/auth/register", { method: "POST", body: { email: unverifiedEmail, display_name: "غير مؤكد", password: "trust-password-123" } });
  assert.equal(unReg.status, 201);
  const unCookie = sessionCookieFrom(unReg.headers);
  const unAccount = await fetchPage("/account", unCookie);
  const unCsrf = csrfFromHtml(unAccount.html);
  const unverified = await call("/api/submissions", {
    method: "POST", cookie: unCookie, headers: { "x-csrf-token": unCsrf },
    body: { ar_label: `اقتراح غير مؤكد ${suffix}`, ar_definition: "تعريف تجريبي لحساب غير مؤكد البريد." },
  });
  assert.ok([401, 403].includes(unverified.status), `unverified email rejected (${unverified.status})`);

  // Verified user: CSRF enforced, then a suggestion is created pending with an event log.
  const suggestionBody = {
    ar_label: `مصطلح الثقة ${suffix}`,
    en_label: `Trust term ${suffix}`,
    ar_definition: `تعريف تجريبي لمصطلح الثقة ${suffix} في اختبار سياسة الثقة.`,
    source_title: "اختبار الثقة",
  };
  const noCsrf = await call("/api/submissions", {
    method: "POST", cookie: user.cookie, headers: { "x-csrf-token": "wrong-token" }, body: suggestionBody,
  });
  assert.equal(noCsrf.status, 403, "submission rejects a wrong CSRF token");
  const created = await call("/api/submissions", {
    method: "POST", cookie: user.cookie, headers: { "x-csrf-token": user.csrf }, body: suggestionBody,
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.status, "pending");
  const submissionId = created.data.id;

  // Owner sees it pending in the queue and its submission event.
  const queue = await call("/api/review/queue?type=submissions&status=pending", { auth: token });
  assert.equal(queue.status, 200, JSON.stringify(queue.data));
  assert.ok((queue.data.items ?? []).some((it) => Number(it.id) === Number(submissionId)), "submission in review queue");
  const detail = await call(`/api/review/submissions/${submissionId}`, { auth: token });
  assert.equal(detail.status, 200);
  assert.ok((detail.data.events ?? []).some((ev) => ev.action === "submitted"), "submission_events logs submitted");
  const dashboardOwner = await call("/api/review/dashboard", { auth: token });
  assert.equal(dashboardOwner.status, 200, JSON.stringify(dashboardOwner.data));
  assert.ok(dashboardOwner.data.dashboard.trust && typeof dashboardOwner.data.dashboard.trust.verified === "number");

  // Regular registered user cannot open the reviewer API.
  const deniedQueue = await call("/api/review/queue?type=submissions", { cookie: user.cookie });
  assert.ok([401, 403].includes(deniedQueue.status), `regular user denied review queue (${deniedQueue.status})`);

  // Owner appoints the verified user as reviewer (separate from users.role).
  const appt = await call("/api/admin/reviewers", { method: "POST", auth: token, body: { email: user.email } });
  assert.equal(appt.status, 201, JSON.stringify(appt.data));
  assert.ok(appt.data.agent_id, "reviewer linked to a person agent");
  const list = await call("/api/admin/reviewers", { auth: token });
  assert.equal(list.status, 200);
  const row = (list.data.items ?? []).find((it) => it.email === user.email);
  assert.ok(row && row.agent_public_id && !row.revoked_at, "appointment listed with agent");
  const dashboardReviewer = await call("/api/review/dashboard", { cookie: user.cookie });
  assert.equal(dashboardReviewer.status, 200, "appointed reviewer opens dashboard with session");

  // Reviewer rejects the pending suggestion: decision logged, nothing published.
  const decision = await call(`/api/review/submissions/${submissionId}`, {
    method: "POST", cookie: user.cookie, headers: { "x-csrf-token": user.csrf },
    body: { action: "reject", note: `مرفوض في الاختبار ${suffix}` },
  });
  assert.equal(decision.status, 200, JSON.stringify(decision.data));
  assert.equal(decision.data.status, "rejected");
  const after = await call(`/api/review/submissions/${submissionId}`, { auth: token });
  assert.ok((after.data.events ?? []).some((ev) => ev.action === "rejected"), "rejection event logged");

  // Published-concept change request: pending, verified user only.
  const glossary = await fetchPage("/glossary");
  const conceptId = /SAL-CON-\d{6}/.exec(glossary.html)?.[0];
  assert.ok(conceptId, "glossary exposes a published concept id");
  const badChange = await call("/api/change-requests", {
    method: "POST", cookie: user.cookie, headers: { "x-csrf-token": user.csrf },
    body: { concept_public_id: conceptId, field: "definition", details: "تغيير" },
  });
  assert.equal(badChange.status, 400, "short change detail rejected");
  const change = await call("/api/change-requests", {
    method: "POST", cookie: user.cookie, headers: { "x-csrf-token": user.csrf },
    body: { concept_public_id: conceptId, field: "definition", details: `طلب توضيح التعريف ${suffix} مع إضافة مصدر.` },
  });
  assert.equal(change.status, 201, JSON.stringify(change.data));
  assert.equal(change.data.status, "pending");
  assert.equal(change.data.id > 0, true);

  // Revoking the appointment removes reviewer access.
  const revoke = await call(`/api/admin/reviewers/${appt.data.user_id}`, { method: "DELETE", auth: token });
  assert.equal(revoke.status, 200, JSON.stringify(revoke.data));
  assert.ok(Number(revoke.data.revoked) >= 1);
  const afterRevoke = await call("/api/review/dashboard", { cookie: user.cookie });
  assert.ok([401, 403].includes(afterRevoke.status), `revoked reviewer denied (${afterRevoke.status})`);
});
