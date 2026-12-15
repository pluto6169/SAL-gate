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

async function poll(fn, label, attempts = 24) {
  for (let i = 0; i < attempts; i += 1) {
    const value = await fn();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 750));
  }
  assert.ok(false, label);
}

test("pipeline-unified: one rebuild refreshes concept page, glossary, tree, tags, search and sitemap together", { skip }, async () => {
  const s = suffix();
  const agentId = await createAgent(`Pipeline ${s}`);
  const scopeKey = `pipe-scope-${s}`;
  const scopeText = scopeKey.replace(/-/g, " ");
  const labelText = `مفهوم خط موحد مؤقت ${s}`;

  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `pipeline-${s}`,
      page_title: `Pipeline concept ${s}`,
      scope: scopeKey,
      concept_class: "field",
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
      text: `تعريف ${labelText} لإثبات التحديث الموحد.`,
      responsible_agent_id: agentId,
    },
  });
  assert.equal(statement.status, 201);
  await publishItem("labels", label.data.id, agentId);
  await publishItem("statements", statement.data.id, agentId);
  assert.equal((await call(`/api/admin/concepts/${id}/publish`, { method: "POST" })).status, 200);

  // Explicit single unified rebuild (also what every admin write triggers).
  const rebuild = await call("/api/admin/review/rebuild", { method: "POST" });
  assert.ok(rebuild.status === 200 || rebuild.status === 207, JSON.stringify(rebuild.data));
  const products = rebuild.data.products ?? {};
  for (const key of ["snapshot", "search", "suggest", "static", "sitemap", "tags"]) {
    assert.equal(products[key]?.ok, true, `product ${key} must report ok: ${JSON.stringify(products[key])}`);
    assert.ok(products[key]?.updated_at, `product ${key} must carry an updated_at time`);
  }

  // Build status ledger is visible to the panel.
  const status = await call("/api/admin/review/build-status");
  assert.equal(status.status, 200);
  assert.ok(status.data.build, "build status must be recorded");
  assert.ok(Array.isArray(status.data.recent) && status.data.recent.length >= 1, "recent build runs must be listed");

  // Same single change, visible everywhere.
  const conceptPage = await poll(async () => {
    const page = await fetchPage(`/c/${publicId}`);
    return page.status === 200 && page.html.includes(labelText) ? page : null;
  }, "static concept page must show the new concept");
  assert.ok(conceptPage.html.includes(`/tags/${encodeURIComponent(scopeText)}`), "concept page links derived tag");

  const glossary = await poll(async () => {
    const page = await fetchPage(`/glossary?q=${encodeURIComponent(labelText)}`);
    return page.status === 200 && page.html.includes(publicId) ? page : null;
  }, "glossary must list the new concept");
  assert.ok(glossary.html.includes(labelText));

  const tree = await poll(async () => {
    const page = await fetchPage(`/tree?q=${encodeURIComponent(labelText)}`);
    return page.status === 200 && page.html.includes(publicId) ? page : null;
  }, "tree must list the new concept");

  const tags = await poll(async () => {
    const page = await fetchPage(`/tags?q=${encodeURIComponent(scopeText)}`);
    return page.status === 200 && page.html.includes(scopeText) ? page : null;
  }, "tags must include the derived scope tag");

  const search = await poll(async () => {
    const res = await call(`/api/search?q=${encodeURIComponent(labelText)}&lang=ar`);
    return res.status === 200 && (res.data.items ?? []).some((i) => i.public_id === publicId) ? res : null;
  }, "search must find the new concept");

  const sitemap = await poll(async () => {
    const res = await fetch(`${baseUrl}/sitemap.xml`);
    const xml = await res.text();
    return res.status === 200 && xml.includes(`/c/${publicId}`) && xml.includes(`/tags/${encodeURIComponent(scopeText)}`) ? xml : null;
  }, "sitemap must include concept and tag pages from the same build");
  assert.ok(sitemap.includes(publicId));
});
