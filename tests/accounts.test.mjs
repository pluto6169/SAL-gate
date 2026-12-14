import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

async function call(path, { method = "GET", body, cookie, auth } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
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
  const setCookie =
    headers.get("set-cookie") ?? headers.getSetCookie?.()?.[0] ?? "";
  const match = /sal-session=([^;]+)/.exec(setCookie);
  return match ? `sal-session=${match[1]}` : null;
}

async function registerUser(suffix, name = "مستخدم اختبار") {
  const email = `workspace-${suffix}@example.com`;
  const password = "secret-password-123";
  const res = await call("/api/auth/register", {
    method: "POST",
    body: { email, display_name: name, password }
  });
  assert.equal(res.status, 201, `register ${email}: ${JSON.stringify(res.data)}`);
  const cookie = sessionCookieFrom(res.headers);
  assert.ok(cookie, "register must set a session cookie");
  assert.match(res.headers.get("set-cookie") ?? "", /HttpOnly/);
  assert.match(res.headers.get("set-cookie") ?? "", /SameSite=Lax/);
  assert.match(res.headers.get("set-cookie") ?? "", /Secure/);
  return { email, password, cookie, user: res.data.user };
}

async function publishConceptForWorkspace(suffix, label) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    auth: token,
    body: { display_name: `Workspace Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201);
  const agentId = agent.data.id;

  const concept = await call("/api/admin/concepts", {
    method: "POST",
    auth: token,
    body: {
      canonical_slug: `workspace-${label}-${suffix}`,
      page_title: `Workspace ${label}`,
      scope: "general",
      concept_class: "field"
    }
  });
  assert.equal(concept.status, 201);
  const conceptId = concept.data.id;

  const labelRes = await call(`/api/admin/concepts/${conceptId}/labels`, {
    method: "POST",
    auth: token,
    body: { lang: "ar", label_type: "preferred", text: `مساحة عمل ${label} ${suffix}` }
  });
  assert.equal(labelRes.status, 201);
  for (const action of ["submit", "approve", "publish"]) {
    const body = action === "approve" ? { reviewer_agent_id: agentId } : undefined;
    const step = await call(`/api/admin/labels/${labelRes.data.id}/${action}`, {
      method: "POST",
      auth: token,
      body
    });
    assert.equal(step.status, 200, `${action} label`);
  }

  const statement = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    auth: token,
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف اختبار مساحة العمل ${label}`,
      responsible_agent_id: agentId
    }
  });
  assert.equal(statement.status, 201);
  for (const action of ["submit", "approve", "publish"]) {
    const body = action === "approve" ? { reviewer_agent_id: agentId } : undefined;
    const step = await call(`/api/admin/statements/${statement.data.id}/${action}`, {
      method: "POST",
      auth: token,
      body
    });
    assert.equal(step.status, 200, `${action} statement`);
  }

  const published = await call(`/api/admin/concepts/${conceptId}/publish`, {
    method: "POST",
    auth: token
  });
  assert.equal(published.status, 200);
  return { id: conceptId, publicId: concept.data.public_id };
}

test("register, login and session cookie work for a regular user", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);

  const me = await call("/api/auth/me", { cookie: user.cookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.email, user.email);

  const out = await call("/api/auth/logout", { method: "POST", cookie: user.cookie });
  assert.equal(out.status, 200);
  const after = await call("/api/auth/me", { cookie: user.cookie });
  assert.equal(after.status, 401, "logged-out session must be gone");

  const login = await call("/api/auth/login", {
    method: "POST",
    body: { email: user.email, password: user.password }
  });
  assert.equal(login.status, 200);
  const cookie = sessionCookieFrom(login.headers);
  assert.ok(cookie);
  const meAgain = await call("/api/auth/me", { cookie });
  assert.equal(meAgain.status, 200);
  assert.equal(meAgain.data.user.display_name, "مستخدم اختبار");

  const wrong = await call("/api/auth/login", {
    method: "POST",
    body: { email: user.email, password: "wrong-password" }
  });
  assert.equal(wrong.status, 401);

  const duplicate = await call("/api/auth/register", {
    method: "POST",
    body: { email: user.email, display_name: "آخر", password: "another-password-1" }
  });
  assert.equal(duplicate.status, 409);
});

test("login attempts are rate limited after five failures", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);
  for (let i = 0; i < 5; i += 1) {
    const failed = await call("/api/auth/login", {
      method: "POST",
      body: { email: user.email, password: `bad-${i}` }
    });
    assert.equal(failed.status, 401);
  }
  const blocked = await call("/api/auth/login", {
    method: "POST",
    body: { email: user.email, password: user.password }
  });
  assert.equal(blocked.status, 429, "sixth attempt in the window must be limited");
  assert.equal(blocked.data.error.code, "too_many_attempts");
});

test("workspace data is isolated between users", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const alice = await registerUser(`${suffix}a`, "أليس");
  const bob = await registerUser(`${suffix}b`, "بوب");
  const concept = await publishConceptForWorkspace(suffix, "iso");

  const fav = await call("/api/workspace/favorites", {
    method: "POST",
    cookie: alice.cookie,
    body: { concept_public_id: concept.publicId }
  });
  assert.equal(fav.status, 201);

  const note = await call("/api/workspace/notes", {
    method: "POST",
    cookie: alice.cookie,
    body: { concept_public_id: concept.publicId, body: "ملاحظة أليس الخاصة" }
  });
  assert.equal(note.status, 201);
  const noteId = note.data.id;

  const collection = await call("/api/workspace/collections", {
    method: "POST",
    cookie: alice.cookie,
    body: { name: "مجموعة أليس", is_private: true }
  });
  assert.equal(collection.status, 201);
  assert.equal(collection.data.is_private, 1);

  // Bob sees none of Alice's data.
  const bobFavs = await call("/api/workspace/favorites", { cookie: bob.cookie });
  assert.equal(bobFavs.status, 200);
  assert.ok(!(bobFavs.data.items ?? []).some((item) => item.public_id === concept.publicId));

  const bobNotes = await call("/api/workspace/notes", { cookie: bob.cookie });
  assert.ok(!(bobNotes.data.items ?? []).some((item) => item.body.includes("أليس")));

  const bobCollections = await call("/api/workspace/collections", { cookie: bob.cookie });
  assert.ok(!(bobCollections.data.items ?? []).some((item) => item.name === "مجموعة أليس"));

  // Bob cannot delete Alice's note or collection, nor add to her collection.
  const delNote = await call(`/api/workspace/notes/${noteId}`, { method: "DELETE", cookie: bob.cookie });
  assert.equal(delNote.status, 200);
  const aliceNotes = await call("/api/workspace/notes", { cookie: alice.cookie });
  assert.ok((aliceNotes.data.items ?? []).some((item) => item.id === noteId), "Alice note must survive Bob delete attempt");

  const delCollection = await call(`/api/workspace/collections/${collection.data.id}`, {
    method: "DELETE",
    cookie: bob.cookie
  });
  assert.equal(delCollection.status, 404);

  const addToAlice = await call(`/api/workspace/collections/${collection.data.id}/items`, {
    method: "POST",
    cookie: bob.cookie,
    body: { concept_public_id: concept.publicId }
  });
  assert.equal(addToAlice.status, 404);

  // Unauthenticated workspace access is refused.
  const anon = await call("/api/workspace/favorites");
  assert.equal(anon.status, 401);
});

test("account export contains only the user's own data and delete removes it", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);
  const concept = await publishConceptForWorkspace(suffix, "export");

  assert.equal(
    (await call("/api/workspace/favorites", {
      method: "POST",
      cookie: user.cookie,
      body: { concept_public_id: concept.publicId }
    })).status,
    201
  );
  assert.equal(
    (await call("/api/workspace/notes", {
      method: "POST",
      cookie: user.cookie,
      body: { concept_public_id: concept.publicId, body: "ملاحظة للتصدير" }
    })).status,
    201
  );

  const exported = await call("/api/account/export", { cookie: user.cookie });
  assert.equal(exported.status, 200);
  assert.equal(exported.data.user.email, user.email);
  assert.ok((exported.data.favorites ?? []).some((item) => item.public_id === concept.publicId));
  assert.ok((exported.data.notes ?? []).some((item) => item.body === "ملاحظة للتصدير"));
  assert.ok(!("password_hash" in exported.data.user), "export must not leak the password hash");
  assert.ok(!JSON.stringify(exported.data).includes("pbkdf2$"), "export must not contain hashes");

  const wrongPassword = await call("/api/account/delete", {
    method: "POST",
    cookie: user.cookie,
    body: { password: "not-the-password" }
  });
  assert.equal(wrongPassword.status, 401);
  assert.equal((await call("/api/auth/me", { cookie: user.cookie })).status, 200, "wrong password must not delete");

  const deleted = await call("/api/account/delete", {
    method: "POST",
    cookie: user.cookie,
    body: { password: user.password }
  });
  assert.equal(deleted.status, 200);

  assert.equal((await call("/api/auth/me", { cookie: user.cookie })).status, 401);
  const loginAfter = await call("/api/auth/login", {
    method: "POST",
    body: { email: user.email, password: user.password }
  });
  assert.equal(loginAfter.status, 401, "deleted account cannot log in");
});

test("regular users cannot open the admin panel or its API", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);

  const api = await call("/api/admin/concepts", { cookie: user.cookie });
  assert.equal(api.status, 401, "a regular user has no owner credential");

  const page = await fetchPage("/admin/", user.cookie);
  assert.equal(page.status, 403, "the admin panel page is forbidden for regular users");

  const withToken = await call("/api/admin/concepts", { auth: token });
  assert.equal(withToken.status, 200, "owner token must keep working");
});

test("account pages render login, register and workspace", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(suffix);

  const login = await fetchPage("/login");
  assert.equal(login.status, 200);
  assert.ok(login.html.includes("تسجيل الدخول"));
  assert.ok(login.html.includes('id="login-form"'));

  const register = await fetchPage("/register");
  assert.equal(register.status, 200);
  assert.ok(register.html.includes("إنشاء حساب"));
  assert.ok(register.html.includes('id="register-form"'));

  const workspace = await fetchPage("/account", user.cookie);
  assert.equal(workspace.status, 200);
  assert.ok(workspace.html.includes("مفضلتي"));
  assert.ok(workspace.html.includes("ملاحظاتي"));
  assert.ok(workspace.html.includes("مجموعاتي"));
  assert.ok(workspace.html.includes("تصدير بياناتي"));
  assert.ok(workspace.html.includes("حذف حسابي"));
  assert.ok(workspace.html.includes("مساحة العمل"), "header must link to the workspace");

  const anonymous = await fetchPage("/account");
  assert.equal(anonymous.status, 200);
  assert.ok(anonymous.html.includes("سجّل الدخول أولًا"));

});
