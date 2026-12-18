import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const ownerToken = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

async function call(path, { method = "GET", body, cookie, auth, headers: extraHeaders = {} } = {}) {
  const headers = { accept: "application/json", ...extraHeaders };
  if (body !== undefined && !headers["content-type"]) headers["content-type"] = "application/json";
  if (auth) headers.authorization = `Bearer ${auth}`;
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await response.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  return { status: response.status, data, headers: response.headers };
}

async function fetchPage(path, cookie) {
  const headers = { accept: "text/html" };
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, { headers });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

function sessionCookieFrom(headers) {
  const raw = headers.getSetCookie?.()[0] ?? headers.get("set-cookie") ?? "";
  const match = /sal-session=([^;]+)/.exec(raw);
  return match ? `sal-session=${match[1]}` : null;
}

function csrfFromHtml(html) {
  const meta = /<meta name="sal-csrf" content="([^"]+)"/.exec(html);
  if (meta?.[1]) return meta[1];
  const input = /name="csrf_token" value="([^"]+)"/.exec(html);
  return input?.[1] ?? null;
}

async function anonymousCsrf() {
  const page = await fetchPage("/forgot");
  const raw = (page.headers.getSetCookie?.() ?? [page.headers.get("set-cookie") ?? ""]).join("; ");
  const match = /sal-csrf=([^;]+)/.exec(raw);
  const csrf = csrfFromHtml(page.html);
  assert.ok(match?.[1] && csrf, "forgot page must set anonymous CSRF cookie and token");
  return { csrf, cookie: `sal-csrf=${match[1]}` };
}

async function registerUser(suffix) {
  const email = `verify-${suffix}@example.com`;
  const password = "verify-password-123";
  const res = await call("/api/auth/register", {
    method: "POST",
    body: { email, display_name: "مستخدم البريد", password }
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const cookie = sessionCookieFrom(res.headers);
  assert.ok(cookie, "register must set sal-session");
  return { email, password, cookie };
}

async function outboxFor(email) {
  const res = await call(`/api/auth/dev-outbox?to=${encodeURIComponent(email)}`, { auth: ownerToken });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data.items ?? [];
}

function linkFromOutbox(items, path) {
  const pattern = new RegExp(`https?://[^\\s]+${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\?token=([A-Za-z0-9_-]+)`);
  for (const item of [...items].reverse()) {
    const haystack = `${item.text ?? ""}\n${item.html ?? ""}`;
    const match = pattern.exec(haystack);
    if (match) return { url: match[0], token: match[1] };
  }
  return null;
}

test("email pages and account verification banner are present", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(`${suffix}pages`);

  const login = await fetchPage("/login");
  assert.equal(login.status, 200);
  assert.ok(login.html.includes('href="/forgot"'));
  assert.ok(login.html.includes("نسيت كلمة المرور؟"));

  const forgot = await fetchPage("/forgot");
  assert.equal(forgot.status, 200);
  assert.ok(forgot.html.includes('id="forgot-form"'));
  assert.ok(forgot.html.includes('action="/api/auth/forgot"'));
  assert.ok(forgot.html.includes("name=\"csrf_token\""));

  const badReset = await fetchPage("/reset?token=bad");
  assert.equal(badReset.status, 200);
  assert.ok(badReset.html.includes("رابط الاستعادة غير صالح"));

  const badVerify = await fetchPage("/verify-email?token=bad");
  assert.equal(badVerify.status, 200);
  assert.ok(badVerify.html.includes("رابط التحقق غير صالح"));

  const account = await fetchPage("/account", user.cookie);
  assert.equal(account.status, 200);
  assert.ok(account.html.includes('data-email-status="unverified"'));
  assert.ok(account.html.includes('id="verify-email-form"'));
  assert.ok(account.html.includes('action="/api/account/verify-email/request"'));
  assert.ok(account.html.includes("إعادة إرسال رابط التحقق"));

  assert.equal((await call("/api/account/verify-email/request", { method: "POST" })).status, 401);
  const badCsrf = await call("/api/account/verify-email/request", {
    method: "POST",
    cookie: user.cookie,
    headers: { "x-csrf-token": "wrong-token" },
    body: {}
  });
  assert.equal(badCsrf.status, 403);
});

test("email verification token works once and expired tokens are rejected", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(`${suffix}valid`);
  const account = await fetchPage("/account", user.cookie);
  const csrf = csrfFromHtml(account.html);
  assert.ok(csrf);

  const sent = await call("/api/account/verify-email/request", {
    method: "POST",
    cookie: user.cookie,
    headers: { "x-csrf-token": csrf },
    body: {}
  });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal(sent.data.delivery, "sent");
  assert.ok(!JSON.stringify(sent.data).includes("token="), "API must never return the raw token");

  const items = await outboxFor(user.email);
  assert.ok(items.length >= 1, "fake provider captured the verification email");
  assert.ok(items[items.length - 1].subject.includes("SAL Gate"));
  const link = linkFromOutbox(items, "/verify-email");
  assert.ok(link, "verification email contains a link");

  const confirmed = await fetchPage(link.url.replace(baseUrl, ""));
  assert.equal(confirmed.status, 200);
  assert.ok(confirmed.html.includes("تم تأكيد بريدك الإلكتروني"));

  const accountAfter = await fetchPage("/account", user.cookie);
  assert.ok(accountAfter.html.includes('data-email-status="verified"'));
  assert.ok(!accountAfter.html.includes('id="verify-email-form"'));

  const reused = await fetchPage(link.url.replace(baseUrl, ""));
  assert.equal(reused.status, 200);
  assert.ok(reused.html.includes("رابط التحقق غير صالح"), "used verification token must be rejected");

  const already = await call("/api/account/verify-email/request", {
    method: "POST",
    cookie: user.cookie,
    headers: { "x-csrf-token": csrf },
    body: {}
  });
  assert.equal(already.status, 200);
  assert.equal(already.data.already_verified, true);

  const expiredUser = await registerUser(`${suffix}expired`);
  const expiredAccount = await fetchPage("/account", expiredUser.cookie);
  const expiredCsrf = csrfFromHtml(expiredAccount.html);
  const expiredSent = await call("/api/account/verify-email/request", {
    method: "POST",
    cookie: expiredUser.cookie,
    headers: { "x-csrf-token": expiredCsrf },
    body: { ttl_seconds: 1 }
  });
  assert.equal(expiredSent.status, 200, JSON.stringify(expiredSent.data));
  const expiredLink = linkFromOutbox(await outboxFor(expiredUser.email), "/verify-email");
  assert.ok(expiredLink);
  await new Promise((resolve) => setTimeout(resolve, 1250));
  const expiredPage = await fetchPage(expiredLink.url.replace(baseUrl, ""));
  assert.ok(expiredPage.html.includes("رابط التحقق غير صالح"), "expired verification token must be rejected");
  const stillUnverified = await fetchPage("/account", expiredUser.cookie);
  assert.ok(stillUnverified.html.includes('data-email-status="unverified"'));
});

test("forgot responses hide account existence and the IP+email limit applies", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const known = await registerUser(`${suffix}known`);
  const unknownEmail = `verify-${suffix}-unknown@example.com`;
  const anon = await anonymousCsrf();

  const knownRes = await call("/api/auth/forgot", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { email: known.email }
  });
  const unknownRes = await call("/api/auth/forgot", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { email: unknownEmail }
  });
  assert.equal(knownRes.status, 200);
  assert.equal(unknownRes.status, 200);
  assert.deepEqual(knownRes.data, unknownRes.data, "existing and unknown emails get the same body");
  assert.ok(!JSON.stringify(knownRes.data).includes(known.email));
  assert.ok(knownRes.data.message.includes("إن كان هذا البريد مسجلًا"));

  const knownMail = await outboxFor(known.email);
  const unknownMail = await outboxFor(unknownEmail);
  assert.equal(unknownMail.length, 0, "no email is sent for unknown addresses");
  assert.ok(linkFromOutbox(knownMail, "/reset"), "known address gets a reset link");

  const wrongCsrf = await call("/api/auth/forgot", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": "wrong-token" },
    body: { email: known.email }
  });
  assert.equal(wrongCsrf.status, 403);

  const limitedEmail = `verify-${suffix}-limit@example.com`;
  for (let i = 0; i < 5; i += 1) {
    const res = await call("/api/auth/forgot", {
      method: "POST",
      cookie: anon.cookie,
      headers: { "x-csrf-token": anon.csrf },
      body: { email: limitedEmail }
    });
    assert.equal(res.status, 200, `request ${i + 1}`);
  }
  const over = await call("/api/auth/forgot", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { email: limitedEmail }
  });
  assert.equal(over.status, 429);
  assert.equal(over.data.error.code, "too_many_requests");
  assert.ok(Number(over.headers.get("retry-after")) > 0);

  const overUnknown = await call("/api/auth/forgot", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { email: `verify-${suffix}-limit-other@example.com` }
  });
  assert.equal(overUnknown.status, 200);
});

test("password reset is one-time, expires, invalidates old sessions and allows login with the new password", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(`${suffix}reset`);
  const anon = await anonymousCsrf();

  const forgot = await call("/api/auth/forgot", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { email: user.email }
  });
  assert.equal(forgot.status, 200);
  const link = linkFromOutbox(await outboxFor(user.email), "/reset");
  assert.ok(link, "reset link was sent");
  const resetPage = await fetchPage(link.url.replace(baseUrl, ""));
  assert.equal(resetPage.status, 200);
  assert.ok(resetPage.html.includes('id="reset-form"'));
  assert.ok(resetPage.html.includes('name="token"'));
  assert.ok(resetPage.html.includes('name="password_confirm"'));

  const newPassword = "new-password-456";
  const badToken = await call("/api/auth/reset", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { token: "not-a-valid-token", password: newPassword }
  });
  assert.equal(badToken.status, 400);
  assert.equal(badToken.data.error.code, "invalid_token");

  const reset = await call("/api/auth/reset", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { token: link.token, password: newPassword }
  });
  assert.equal(reset.status, 200, JSON.stringify(reset.data));

  assert.equal((await call("/api/auth/me", { cookie: user.cookie })).status, 401, "old session is invalid after reset");
  const oldLogin = await call("/api/auth/login", {
    method: "POST",
    body: { email: user.email, password: user.password }
  });
  assert.equal(oldLogin.status, 401);
  const newLogin = await call("/api/auth/login", {
    method: "POST",
    body: { email: user.email, password: newPassword }
  });
  assert.equal(newLogin.status, 200, JSON.stringify(newLogin.data));
  const newCookie = sessionCookieFrom(newLogin.headers);
  assert.ok(newCookie);
  assert.equal((await call("/api/auth/me", { cookie: newCookie })).status, 200);

  const reused = await call("/api/auth/reset", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { token: link.token, password: "another-password-789" }
  });
  assert.equal(reused.status, 400, "used reset token is invalid");
  assert.equal(reused.data.error.code, "invalid_token");

  const expiredUser = await registerUser(`${suffix}expired`);
  const expiredForgot = await call("/api/auth/forgot", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { email: expiredUser.email, ttl_seconds: 1 }
  });
  assert.equal(expiredForgot.status, 200);
  const expiredLink = linkFromOutbox(await outboxFor(expiredUser.email), "/reset");
  assert.ok(expiredLink);
  await new Promise((resolve) => setTimeout(resolve, 1250));
  const expiredReset = await call("/api/auth/reset", {
    method: "POST",
    cookie: anon.cookie,
    headers: { "x-csrf-token": anon.csrf },
    body: { token: expiredLink.token, password: "expired-password-111" }
  });
  assert.equal(expiredReset.status, 400);
  assert.equal(expiredReset.data.error.code, "invalid_token");
});
