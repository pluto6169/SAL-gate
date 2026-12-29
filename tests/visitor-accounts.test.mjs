import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";

async function call(path, { method = "GET", body, cookie, headers = {} } = {}) {
  const requestHeaders = { accept: "application/json", ...headers };
  if (body !== undefined && !requestHeaders["content-type"]) requestHeaders["content-type"] = "application/json";
  if (cookie) requestHeaders.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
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
  const setCookie = headers.get("set-cookie") ?? headers.getSetCookie?.()?.[0] ?? "";
  const match = /sal-session=([^;]+)/.exec(setCookie);
  return match ? `sal-session=${match[1]}` : null;
}

async function registerUser(suffix, name = "زائر اختبار") {
  const email = `visitor-${suffix}@example.com`;
  const password = "visitor-password-123";
  const res = await call("/api/auth/register", {
    method: "POST",
    body: { email, display_name: name, password }
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const cookie = sessionCookieFrom(res.headers);
  assert.ok(cookie, "register must set sal-session");
  return { email, password, cookie, user: res.data.user };
}

function csrfFromHtml(html) {
  const meta = /<meta name="sal-csrf" content="([^"]+)"/.exec(html);
  if (meta?.[1]) return meta[1];
  const input = /name="csrf_token" value="([^"]+)"/.exec(html);
  return input?.[1] ?? null;
}

test("signed session cookie is verified without D1 and tampering is rejected", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);
  assert.equal(user.user.role, "visitor");

  const me = await call("/api/auth/me", { cookie: user.cookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.role, "visitor");

  const sigDot = user.cookie.lastIndexOf(".");
  const tampered = user.cookie.slice(0, sigDot + 1) + (user.cookie[sigDot + 1] === "A" ? "B" : "A") + user.cookie.slice(sigDot + 2);
  const badMe = await call("/api/auth/me", { cookie: tampered });
  assert.equal(badMe.status, 401, "tampered HMAC cookie must be rejected");

  const publicPage = await fetchPage("/glossary", tampered);
  assert.equal(publicPage.status, 200, "public page must stay up with a bad cookie");
  assert.ok(publicPage.html.includes('href="/login"'), "bad cookie is treated as a visitor");

  const anon = await fetchPage("/glossary");
  assert.equal(anon.status, 200);
  assert.ok(anon.html.includes('class="sg-account-link" href="/login"'));
  assert.ok(anon.html.includes("دخول"));
});

test("header account button switches between login and account, and logout clears the cookie", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);

  const page = await fetchPage("/glossary", user.cookie);
  assert.equal(page.status, 200);
  assert.ok(page.html.includes('class="sg-account-link" href="/account"'));
  assert.ok(page.html.includes("حسابي"));
  assert.ok(page.html.includes('action="/logout"'));
  assert.ok(page.html.includes("خروج"));
  assert.ok(page.html.includes('name="sal-csrf"'), "signed-in pages carry the CSRF meta token");

  const out = await call("/api/auth/logout", { method: "POST", cookie: user.cookie });
  assert.equal(out.status, 200);
  assert.match(out.headers.get("set-cookie") ?? "", /sal-session=;.*Max-Age=0/);
  assert.equal((await call("/api/auth/me", { cookie: user.cookie })).status, 401, "logged-out cookie is revoked");
});

test("visitor role cannot open owner admin API or panel", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);
  const me = await call("/api/auth/me", { cookie: user.cookie });
  assert.equal(me.data.user.role, "visitor");
  assert.equal((await call("/api/admin/concepts", { cookie: user.cookie })).status, 401);
  assert.equal((await fetchPage("/admin/", user.cookie)).status, 403);
});

test("profile page edits display name and CSRF rejects cross-site/form posts without a token", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);
  const account = await fetchPage("/account", user.cookie);
  assert.equal(account.status, 200);
  assert.ok(account.html.includes('id="profile-form"'));
  assert.ok(account.html.includes('action="/api/account/profile"'));
  const csrf = csrfFromHtml(account.html);
  assert.ok(csrf, "account page must include a CSRF token");

  const noToken = await call("/api/account/profile", {
    method: "POST",
    cookie: user.cookie,
    headers: { origin: "https://evil.example" },
    body: { display_name: "اسم مسروق" }
  });
  assert.equal(noToken.status, 403, "cross-origin POST without token is rejected");
  assert.equal(noToken.data.error.code, "csrf_failed");

  const formPost = await call("/api/account/profile", {
    method: "POST",
    cookie: user.cookie,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "display_name=%D8%A7%D8%B3%D9%85"
  });
  assert.equal(formPost.status, 403, "form post without csrf_token is rejected");

  const updated = await call("/api/account/profile", {
    method: "POST",
    cookie: user.cookie,
    headers: { "x-csrf-token": csrf },
    body: { display_name: "اسم جديد" }
  });
  assert.equal(updated.status, 200, JSON.stringify(updated.data));
  assert.equal(updated.data.user.display_name, "اسم جديد");
  const newCookie = sessionCookieFrom(updated.headers);
  assert.ok(newCookie, "profile update re-issues a signed cookie");
  const me = await call("/api/auth/me", { cookie: newCookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.display_name, "اسم جديد");
  assert.equal((await call("/api/auth/me", { cookie: user.cookie })).status, 401, "old cookie is revoked after profile update");
});

test("login and register forms include CSRF token and unified login errors do not leak accounts", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);

  const login = await fetchPage("/login");
  assert.equal(login.status, 200);
  assert.ok(login.html.includes('name="csrf_token" value="'));
  const loginCookies = login.headers.getSetCookie?.() ?? [login.headers.get("set-cookie") ?? ""];
  assert.ok(loginCookies.some((value) => value.includes("sal-csrf=")), "login page sets a CSRF cookie");
  assert.ok(loginCookies.some((value) => value.includes("HttpOnly") && value.includes("Secure") && value.includes("SameSite=Lax")));

  const register = await fetchPage("/register");
  assert.equal(register.status, 200);
  assert.ok(register.html.includes('name="csrf_token" value="'));

  const wrongPassword = await call("/api/auth/login", {
    method: "POST",
    body: { email: user.email, password: "wrong-password" }
  });
  const unknownEmail = await call("/api/auth/login", {
    method: "POST",
    body: { email: `missing-${suffix}@example.com`, password: "wrong-password" }
  });
  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.equal(wrongPassword.data.error.code, unknownEmail.data.error.code);
  assert.equal(wrongPassword.data.error.message, unknownEmail.data.error.message);
});
