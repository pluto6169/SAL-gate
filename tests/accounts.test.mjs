import test from "node:test";
import assert from "node:assert/strict";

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

function csrfFromHtml(html) {
  const meta = /<meta name="sal-csrf" content="([^"]+)"/.exec(html);
  if (meta?.[1]) return meta[1];
  const input = /name="csrf_token" value="([^"]+)"/.exec(html);
  return input?.[1] ?? null;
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

test("workspace concept save button, collections lifecycle and persistence work for the owner", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(`${suffix}owner`, "مالك المجموعة");
  const concept = await publishConceptForWorkspace(suffix, "lists");
  const workspace = await fetchPage("/account", user.cookie);
  assert.equal(workspace.status, 200);
  const csrf = csrfFromHtml(workspace.html);
  assert.ok(csrf, "signed-in workspace page carries a CSRF token");
  const headers = { "x-csrf-token": csrf };

  // Use a concept that is currently published in the snapshot.
  const glossary = await fetchPage("/glossary");
  const pageMatch = /\/c\/(SAL-CON-[0-9]{6})/.exec(glossary.html);
  assert.ok(pageMatch, "glossary lists a published concept");
  const pageConceptId = pageMatch[1];
  const anonConcept = await fetchPage(`/c/${pageConceptId}`);
  assert.equal(anonConcept.status, 200);
  assert.ok(anonConcept.html.includes("data-save-login"), "visitor sees a save button");
  assert.ok(
    anonConcept.html.includes(`/login?next=%2Fc%2F${pageConceptId}`),
    "visitor save button links to login with return path"
  );
  assert.ok(!anonConcept.html.includes('action="/api/workspace'), "anonymous concept page has no workspace API form");

  const loginWithNext = await fetchPage(`/login?next=/c/${pageConceptId}`);
  assert.equal(loginWithNext.status, 200);
  assert.ok(loginWithNext.html.includes(`name="next" value="/c/${pageConceptId}"`), "login keeps the return path");

  const signedInConcept = await fetchPage(`/c/${pageConceptId}`, user.cookie);
  assert.equal(signedInConcept.status, 200);
  assert.ok(signedInConcept.html.includes(`data-workspace-concept="${pageConceptId}"`));
  assert.ok(signedInConcept.html.includes('action="/api/workspace/favorites"'));
  assert.ok(signedInConcept.html.includes("data-save-button"));

  const fav = await call("/api/workspace/favorites", {
    method: "POST",
    cookie: user.cookie,
    headers,
    body: { concept_public_id: concept.publicId }
  });
  assert.equal(fav.status, 201, JSON.stringify(fav.data));

  const state1 = await call(`/api/workspace/concepts/${concept.publicId}`, { cookie: user.cookie });
  assert.equal(state1.status, 200);
  assert.equal(state1.data.favorited, true);
  assert.ok(Array.isArray(state1.data.collections));

  const created = await call("/api/workspace/collections", {
    method: "POST",
    cookie: user.cookie,
    headers,
    body: { name: "قراءات أولى" }
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const collectionId = created.data.id;

  const renamed = await call(`/api/workspace/collections/${collectionId}`, {
    method: "PATCH",
    cookie: user.cookie,
    headers,
    body: { name: "قراءات مختارة" }
  });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.data));
  assert.equal(renamed.data.name, "قراءات مختارة");

  const added = await call(`/api/workspace/collections/${collectionId}/items`, {
    method: "POST",
    cookie: user.cookie,
    headers,
    body: { concept_public_id: concept.publicId }
  });
  assert.equal(added.status, 200, JSON.stringify(added.data));

  const collection = await call(`/api/workspace/collections/${collectionId}`, { cookie: user.cookie });
  assert.equal(collection.status, 200);
  assert.equal(collection.data.collection.name, "قراءات مختارة");
  assert.ok(collection.data.collection.items.some((item) => item.public_id === concept.publicId));

  const state2 = await call(`/api/workspace/concepts/${concept.publicId}`, { cookie: user.cookie });
  assert.equal(state2.status, 200);
  assert.equal(state2.data.collections.find((item) => item.id === collectionId)?.contains_concept, true);

  const afterAdd = await fetchPage("/account", user.cookie);
  assert.equal(afterAdd.status, 200);
  assert.ok(afterAdd.html.includes("قراءات مختارة"));
  assert.ok(afterAdd.html.includes("إزالة من المجموعة"));
  assert.ok(afterAdd.html.includes("data-rename-form"));
  assert.ok(afterAdd.html.includes("data-collection-add-form"));

  const removedItem = await call(`/api/workspace/collections/${collectionId}/items/${concept.publicId}`, {
    method: "DELETE",
    cookie: user.cookie,
    headers
  });
  assert.equal(removedItem.status, 200);
  const afterRemove = await call(`/api/workspace/collections/${collectionId}`, { cookie: user.cookie });
  assert.equal(afterRemove.data.collection.items.length, 0);

  const deleted = await call(`/api/workspace/collections/${collectionId}`, {
    method: "DELETE",
    cookie: user.cookie,
    headers
  });
  assert.equal(deleted.status, 200);
  assert.equal((await call("/api/workspace/collections", { cookie: user.cookie })).data.items.length, 0);
});

test("workspace writes reject missing or cross-site CSRF and other users cannot read or change data", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const alice = await registerUser(`${suffix}xa`, "أليس");
  const bob = await registerUser(`${suffix}xb`, "بوب");
  const concept = await publishConceptForWorkspace(suffix, "csrf");
  const aliceCsrf = csrfFromHtml((await fetchPage("/account", alice.cookie)).html);
  const bobCsrf = csrfFromHtml((await fetchPage("/account", bob.cookie)).html);
  assert.ok(aliceCsrf && bobCsrf);
  const aliceHeaders = { "x-csrf-token": aliceCsrf };
  const bobHeaders = { "x-csrf-token": bobCsrf };

  const crossOrigin = await call("/api/workspace/favorites", {
    method: "POST",
    cookie: alice.cookie,
    headers: { origin: "https://evil.example" },
    body: { concept_public_id: concept.publicId }
  });
  assert.equal(crossOrigin.status, 403);
  assert.equal(crossOrigin.data.error.code, "csrf_failed");

  const wrongToken = await call("/api/workspace/collections", {
    method: "POST",
    cookie: alice.cookie,
    headers: { "x-csrf-token": "wrong-token" },
    body: { name: "مرفوضة" }
  });
  assert.equal(wrongToken.status, 403);
  assert.equal(wrongToken.data.error.code, "csrf_failed");

  const formWithoutToken = await call("/api/workspace/collections", {
    method: "POST",
    cookie: alice.cookie,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "name=%D9%85%D8%B1%D9%81%D9%88%D8%B6%D8%A9"
  });
  assert.equal(formWithoutToken.status, 403);
  assert.equal(formWithoutToken.data.error.code, "csrf_failed");

  const created = await call("/api/workspace/collections", {
    method: "POST",
    cookie: alice.cookie,
    headers: aliceHeaders,
    body: { name: "مجموعة أليس المحمية" }
  });
  assert.equal(created.status, 201);
  const collectionId = created.data.id;
  const added = await call(`/api/workspace/collections/${collectionId}/items`, {
    method: "POST",
    cookie: alice.cookie,
    headers: aliceHeaders,
    body: { concept_public_id: concept.publicId }
  });
  assert.equal(added.status, 200);

  // Bob learns the ID but ownership checks refuse every read or write.
  const bobRead = await call(`/api/workspace/collections/${collectionId}`, { cookie: bob.cookie });
  assert.equal(bobRead.status, 404);
  const bobRename = await call(`/api/workspace/collections/${collectionId}`, {
    method: "PATCH",
    cookie: bob.cookie,
    headers: bobHeaders,
    body: { name: "اسم مسروق" }
  });
  assert.equal(bobRename.status, 404);
  const bobRemove = await call(`/api/workspace/collections/${collectionId}/items/${concept.publicId}`, {
    method: "DELETE",
    cookie: bob.cookie,
    headers: bobHeaders
  });
  assert.equal(bobRemove.status, 404);
  const bobDelete = await call(`/api/workspace/collections/${collectionId}`, {
    method: "DELETE",
    cookie: bob.cookie,
    headers: bobHeaders
  });
  assert.equal(bobDelete.status, 404);
  const bobState = await call(`/api/workspace/concepts/${concept.publicId}`, { cookie: bob.cookie });
  assert.equal(bobState.status, 200);
  assert.equal(bobState.data.favorited, false);
  assert.ok(!bobState.data.collections.some((item) => item.id === collectionId));
  const aliceStill = await call(`/api/workspace/collections/${collectionId}`, { cookie: alice.cookie });
  assert.equal(aliceStill.status, 200);
  assert.equal(aliceStill.data.collection.name, "مجموعة أليس المحمية");
  assert.equal(aliceStill.data.collection.items.length, 1);

  assert.equal((await call(`/api/workspace/concepts/${concept.publicId}`)).status, 401);
  assert.equal((await call("/api/workspace/collections", { cookie: bob.cookie })).status, 200);
});

test("workspace enforces logical limits on collections, notes and field sizes", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const user = await registerUser(`${suffix}limit`, "مستخدم الحدود");
  const concept = await publishConceptForWorkspace(suffix, "limit");
  const csrf = csrfFromHtml((await fetchPage("/account", user.cookie)).html);
  assert.ok(csrf);
  const headers = { "x-csrf-token": csrf };

  const longName = await call("/api/workspace/collections", {
    method: "POST",
    cookie: user.cookie,
    headers,
    body: { name: "ا".repeat(201) }
  });
  assert.equal(longName.status, 400);
  assert.equal(longName.data.error.code, "invalid_field");

  const longDescription = await call("/api/workspace/collections", {
    method: "POST",
    cookie: user.cookie,
    headers,
    body: { name: "وصف طويل", description: "ب".repeat(1001) }
  });
  assert.equal(longDescription.status, 400);

  for (let i = 0; i < 50; i += 1) {
    const created = await call("/api/workspace/collections", {
      method: "POST",
      cookie: user.cookie,
      headers,
      body: { name: `مجموعة ${i}` }
    });
    assert.equal(created.status, 201, `collection ${i}: ${JSON.stringify(created.data)}`);
  }
  const overCollections = await call("/api/workspace/collections", {
    method: "POST",
    cookie: user.cookie,
    headers,
    body: { name: "مجموعة إضافية" }
  });
  assert.equal(overCollections.status, 409);
  assert.equal(overCollections.data.error.code, "limit_reached");

  const longNote = await call("/api/workspace/notes", {
    method: "POST",
    cookie: user.cookie,
    headers,
    body: { concept_public_id: concept.publicId, body: "ن".repeat(5001) }
  });
  assert.equal(longNote.status, 400);
  assert.equal(longNote.data.error.code, "invalid_field");

  for (let i = 0; i < 200; i += 1) {
    const created = await call("/api/workspace/notes", {
      method: "POST",
      cookie: user.cookie,
      headers,
      body: { concept_public_id: concept.publicId, body: `ملاحظة ${i}` }
    });
    assert.equal(created.status, 201, `note ${i}: ${JSON.stringify(created.data)}`);
  }
  const overNotes = await call("/api/workspace/notes", {
    method: "POST",
    cookie: user.cookie,
    headers,
    body: { concept_public_id: concept.publicId, body: "ملاحظة إضافية" }
  });
  assert.equal(overNotes.status, 409);
  assert.equal(overNotes.data.error.code, "limit_reached");
});
