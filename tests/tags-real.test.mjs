import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

async function call(path, { method = "GET", body, auth = token } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth) headers.authorization = `Bearer ${auth}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method, headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { /* html */ }
  return { status: response.status, data };
}

async function fetchPage(path) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { accept: "text/html" } });
  return { status: response.status, html: await response.text() };
}

function suffix() {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`.slice(-8);
}

async function createAgent(name) {
  const agent = await call("/api/admin/agents", {
    method: "POST", body: { display_name: name, agent_type: "person" },
  });
  assert.equal(agent.status, 201);
  return agent.data.id;
}

async function publishItem(kind, id, reviewerId) {
  assert.equal((await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" })).status, 200);
  assert.equal((await call(`/api/admin/${kind}/${id}/approve`, {
    method: "POST", body: { reviewer_agent_id: reviewerId },
  })).status, 200);
  assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200);
}

// One published concept with a unique scope so the derived scope tag is
// unique to this test and cannot collide with other suites.
async function createScopedConcept(agentId, scopeKey, labelText) {
  const s = suffix();
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `tagsreal-${s}`,
      page_title: `Tags real ${s}`,
      scope: scopeKey,
      concept_class: "process",
    },
  });
  assert.equal(concept.status, 201);
  const id = concept.data.id;
  const publicId = concept.data.public_id;
  const label = await call(`/api/admin/concepts/${id}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: labelText },
  });
  assert.equal(label.status, 201);
  const statement = await call(`/api/admin/concepts/${id}/statements`, {
    method: "POST",
    body: {
      lang: "ar", statement_type: "definition", authorship_type: "original",
      text: `تعريف ${labelText} في اختبار الوسوم الحقيقية.`,
      responsible_agent_id: agentId,
    },
  });
  assert.equal(statement.status, 201);
  await publishItem("labels", label.data.id, agentId);
  await publishItem("statements", statement.data.id, agentId);
  assert.equal((await call(`/api/admin/concepts/${id}/publish`, { method: "POST" })).status, 200);
  return { id, publicId };
}

test("tags-real: derived scope tag appears on /tags with kind + count, filter/sort/search work via URL", { skip }, async () => {
  const s = suffix();
  const agentId = await createAgent(`Tags Real ${s}`);
  // Unique scope key -> derived display text is the spaced key, unique too.
  const scopeKey = `real-scope-${s}`;
  const scopeText = scopeKey.replace(/-/g, " ");
  const labelText = `مفهوم وسوم حقيقية ${s}`;
  const { publicId } = await createScopedConcept(agentId, scopeKey, labelText);

  // The list must show the derived tag (kind scope, count >= 1) once the
  // publish-triggered unified rebuild has stored the snapshot.
  let found = false;
  for (let attempt = 0; attempt < 20 && !found; attempt += 1) {
    const page = await fetchPage(`/tags?q=${encodeURIComponent(scopeText)}`);
    assert.equal(page.status, 200);
    found = page.html.includes(scopeText) && page.html.includes(publicId.length ? scopeText : "");
    if (!found) await new Promise((r) => setTimeout(r, 750));
  }
  assert.ok(found, "derived scope tag must appear on /tags after publish");

  const filtered = await fetchPage(`/tags?kind=scope&sort=count&q=${encodeURIComponent(scopeText)}`);
  assert.equal(filtered.status, 200);
  assert.match(filtered.html, /data-tags-results/);
  assert.match(filtered.html, /data-tag-kind="scope"/);
  assert.ok(filtered.html.includes(scopeText), "kind=scope filter keeps the derived tag");

  const wrongKind = await fetchPage(`/tags?kind=class&q=${encodeURIComponent(scopeText)}`);
  assert.equal(wrongKind.status, 200);
  assert.ok(!wrongKind.html.includes(`href="/tags/${encodeURIComponent(scopeText)}"`), "kind=class filter must hide scope tag link");

  const sorted = await fetchPage(`/tags?sort=count&q=${encodeURIComponent(scopeText)}`);
  assert.equal(sorted.status, 200);
  assert.match(sorted.html, /data-tags-count/);
});

test("tags-real: tag detail shows the concept with glossary-style card; concept page links to the tag; glossary filters by ?tag=", { skip }, async () => {
  const s = suffix();
  const agentId = await createAgent(`Tags Real Detail ${s}`);
  const scopeKey = `real-detail-${s}`;
  const scopeText = scopeKey.replace(/-/g, " ");
  const labelText = `مفهوم وسم مفصل ${s}`;
  const { publicId } = await createScopedConcept(agentId, scopeKey, labelText);

  const slug = encodeURIComponent(scopeText);
  let detail = null;
  for (let attempt = 0; attempt < 20 && !detail; attempt += 1) {
    const page = await fetchPage(`/tags/${slug}`);
    if (page.status === 200 && page.html.includes(publicId)) detail = page;
    else await new Promise((r) => setTimeout(r, 750));
  }
  assert.ok(detail, "tag detail must list the concept after the unified rebuild");
  assert.match(detail.html, /data-glossary-card|glossary-card|pv-card/);

  const conceptPage = await fetchPage(`/c/${publicId}`);
  assert.equal(conceptPage.status, 200);
  assert.ok(conceptPage.html.includes(`/tags/${slug}`), "concept page must link its tag to /tags/<slug>");

  const glossary = await fetchPage(`/glossary?tag=${slug}`);
  assert.equal(glossary.status, 200);
  assert.ok(glossary.html.includes(publicId), "glossary ?tag= filter must include the tagged concept");

  // Search by the derived tag's own text (English display name). The
  // pipeline test proves the same via its unique scope; here we assert
  // the reason is exactly "tag" for the class tag too.
  const search = await call(`/api/search?q=${encodeURIComponent(scopeText)}`);
  assert.equal(search.status, 200);
  const hit = (search.data.items ?? []).find((item) => item.public_id === publicId);
  assert.ok(hit, "search by tag text must return the concept");
  assert.equal(hit.reason, "tag", "the match must be reported as a tag match");
});
