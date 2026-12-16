import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

async function call(path, { method = "GET", body, auth = token, cookie } = {}) {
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
  try { data = raw ? JSON.parse(raw) : null; } catch { /* html */ }
  return { status: response.status, data, headers: response.headers };
}

async function fetchPage(path, { cookie } = {}) {
  const headers = { accept: "text/html" };
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, { headers });
  return { status: response.status, headers: response.headers, html: await response.text() };
}

// Read every page of /tags: the local DB accumulates tags across runs, so a
// new tag may sit on a later page than page 1.
async function fetchAllPages(pathname) {
  const first = await fetchPage(pathname);
  let html = first.html;
  const match = /صفحة \d+ من (\d+)|Page \d+ of (\d+)/.exec(html);
  const pages = Math.min(match ? Number(match[1] ?? match[2]) : 1, 500);
  const sep = pathname.includes("?") ? "&" : "?";
  for (let p = 2; p <= pages; p += 1) {
    const next = await fetchPage(`${pathname}${sep}page=${p}`);
    if (next.status !== 200) break;
    html += next.html;
  }
  return { ...first, html };
}

function suffix() {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`.slice(-8);
}

async function createAgent(name) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: name, agent_type: "person" }
  });
  assert.equal(agent.status, 201);
  return agent.data.id;
}

async function publishItem(kind, id, reviewerId) {
  assert.equal((await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" })).status, 200);
  assert.equal((await call(`/api/admin/${kind}/${id}/approve`, {
    method: "POST", body: { reviewer_agent_id: reviewerId }
  })).status, 200);
  assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200);
}

// Published concept with Arabic label + definition (tag search target).
async function createPublishedConcept(agentId, tag, tagLang = "ar") {
  const s = suffix();
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `tags-${s}`,
      page_title: `Tags concept ${s}`,
      scope: "general",
      concept_class: "field"
    }
  });
  assert.equal(concept.status, 201);
  const id = concept.data.id;
  const publicId = concept.data.public_id;

  const label = await call(`/api/admin/concepts/${id}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: `مفهوم الوسوم ${s}` }
  });
  assert.equal(label.status, 201);
  const statement = await call(`/api/admin/concepts/${id}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف مفهوم الوسوم ${s} لمحتوى النشر والوسوم في المكتبات.`,
      responsible_agent_id: agentId
    }
  });
  assert.equal(statement.status, 201);
  await publishItem("labels", label.data.id, agentId);
  await publishItem("statements", statement.data.id, agentId);
  assert.equal((await call(`/api/admin/concepts/${id}/publish`, { method: "POST" })).status, 200);

  let tagId = null;
  if (tag) {
    const created = await call(`/api/admin/concepts/${id}/tags`, {
      method: "POST",
      body: { lang: tagLang, text: tag }
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    tagId = created.data.id ?? created.data.tag_id;
  }
  return { id, publicId, tagId };
}

async function registerUser(s) {
  const email = `tags-${s}@example.test`;
  const registered = await call("/api/auth/register", {
    auth: null,
    method: "POST",
    body: { email, display_name: `Tag User ${s}`, password: "password-123" }
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.data));
  const cookie = (registered.headers.get("set-cookie") ?? "").split(";")[0];
  assert.ok(cookie.startsWith("sal-session="), "register sets session cookie");
  return { email, cookie };
}

test("tags: browse lists approved tags with counts, hides empty tags", { skip }, async () => {
  const agentId = await createAgent(`Tags Browser ${suffix()}`);
  const tagText = `وسمتصفح${suffix()}`;
  const { tagId } = await createPublishedConcept(agentId, tagText);
  assert.ok(tagId, "admin tag id");
  const approve = await call(`/api/admin/tags/${tagId}/approve`, {
    method: "POST", body: { reviewer_agent_id: agentId }
  });
  assert.equal(approve.status, 200, JSON.stringify(approve.data));

  let page = await fetchAllPages("/tags");
  // Another suite may rebuild the catalogue mid-test; retry the read.
  for (let attempt = 0; attempt < 12 && !page.html.includes(tagText); attempt += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    page = await fetchAllPages("/tags");
  }
  assert.equal(page.status, 200);
  assert.ok(page.html.includes(tagText), "/tags lists the approved tag");
  assert.ok(page.html.includes(`/tags/${encodeURIComponent(tagText)}`), "/tags links to slug page");

  const detail = await fetchPage(`/tags/${encodeURIComponent(tagText)}`);
  assert.equal(detail.status, 200);
  assert.ok(detail.html.includes("SAL-CON-"), "tag page lists its concepts");

  const missing = await fetchPage(`/tags/${encodeURIComponent(`وسمغيرموجود${suffix()}`)}`);
  assert.equal(missing.status, 404);
});

test("tags: user tag is pending — hidden from public and search until owner approves", { skip }, async () => {
  const agentId = await createAgent(`Tags Review ${suffix()}`);
  const { publicId } = await createPublishedConcept(agentId, null);
  const user = await registerUser(suffix());
  const tagText = `وسممعلق${suffix()}`;

  const added = await call(`/api/workspace/concepts/${publicId}/tags`, {
    auth: null,
    cookie: user.cookie,
    method: "POST",
    body: { lang: "ar", text: tagText }
  });
  assert.equal(added.status, 201, JSON.stringify(added.data));
  assert.equal(added.data.status, "pending");
  const tagId = added.data.tag_id;
  assert.ok(tagId);

  // Public surfaces must not show it yet.
  const browse = await fetchAllPages("/tags");
  assert.equal(browse.status, 200);
  assert.ok(!browse.html.includes(tagText), "pending tag hidden from /tags");
  const detailPending = await fetchPage(`/tags/${encodeURIComponent(tagText)}`);
  assert.equal(detailPending.status, 404, "pending tag page is 404");

  const conceptPage = await fetchPage(`/c/${publicId}`);
  assert.equal(conceptPage.status, 200);
  assert.ok(!conceptPage.html.includes(tagText), "pending tag hidden on concept page");

  const searchPending = await fetchPage(`/search?q=${encodeURIComponent(tagText)}`);
  assert.equal(searchPending.status, 200);
  assert.ok(!searchPending.html.includes(publicId), "pending tag not in search results");

  // Owner queue shows it; approval publishes it everywhere.
  const queue = await call("/api/admin/tags");
  assert.equal(queue.status, 200);
  const queued = (queue.data.items ?? []).find((row) => row.id === tagId);
  assert.ok(queued, "pending tag in owner queue");

  const approve = await call(`/api/admin/tags/${tagId}/approve`, {
    method: "POST", body: { reviewer_agent_id: agentId }
  });
  assert.equal(approve.status, 200, JSON.stringify(approve.data));

  let browseAfter = await fetchAllPages("/tags");
  for (let attempt = 0; attempt < 12 && !browseAfter.html.includes(tagText); attempt += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    browseAfter = await fetchAllPages("/tags");
  }
  assert.ok(browseAfter.html.includes(tagText), "approved tag appears on /tags");
  const detailAfter = await fetchPage(`/tags/${encodeURIComponent(tagText)}`);
  assert.equal(detailAfter.status, 200);
  assert.ok(detailAfter.html.includes(publicId), "approved tag page lists the concept");

  // Living Library concept pages do not render a tags section; the approved
  // tag is authoritative in the public concept API (and on /tags pages).
  const apiAfter = await call(`/api/concepts/${publicId}`);
  assert.equal(apiAfter.status, 200);
  assert.ok((apiAfter.data.concept.tags ?? []).some((t) => t.text === tagText), "approved tag in public concept API");

  const searchAfter = await fetchPage(`/search?q=${encodeURIComponent(tagText)}`);
  assert.equal(searchAfter.status, 200);
  assert.ok(searchAfter.html.includes(publicId), "approved tag found by search");

  const filtered = await fetchPage(
    `/search?tag=${encodeURIComponent(tagText)}&q=${encodeURIComponent(tagText)}`
  );
  assert.equal(filtered.status, 200);
  assert.ok(filtered.html.includes(publicId), "tag filter keeps tagged concept");
});

test("tags: anonymous add is rejected (401) and the concept page stays public", { skip }, async () => {
  const agentId = await createAgent(`Tags Anon ${suffix()}`);
  const { publicId } = await createPublishedConcept(agentId, null);

  const anon = await call(`/api/workspace/concepts/${publicId}/tags`, {
    auth: null,
    method: "POST",
    body: { lang: "ar", text: `وسم${suffix()}` }
  });
  assert.equal(anon.status, 401);

  const page = await fetchPage(`/c/${publicId}`);
  assert.equal(page.status, 200);
  assert.ok(!page.html.includes('action="/api/workspace'), "no anonymous tag form on the public concept page");
});

test("tags: owner can reject a pending tag so it never appears", { skip }, async () => {
  const agentId = await createAgent(`Tags Reject ${suffix()}`);
  const { publicId } = await createPublishedConcept(agentId, null);
  const user = await registerUser(suffix());
  const tagText = `وسممرفوض${suffix()}`;
  const added = await call(`/api/workspace/concepts/${publicId}/tags`, {
    auth: null, cookie: user.cookie, method: "POST",
    body: { lang: "ar", text: tagText }
  });
  assert.equal(added.status, 201);
  const rejected = await call(`/api/admin/tags/${added.data.tag_id}/reject`, {
    method: "POST", body: { reviewer_agent_id: agentId }
  });
  assert.equal(rejected.status, 200, JSON.stringify(rejected.data));
  assert.equal(rejected.data.status, "rejected");

  const browse = await fetchPage("/tags");
  assert.ok(!browse.html.includes(tagText), "rejected tag hidden");
  const detail = await fetchPage(`/tags/${encodeURIComponent(tagText)}`);
  assert.equal(detail.status, 404);
});
