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
  return { status: response.status, data };
}

async function createAgent(suffix) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `SSR Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201);
  return agent.data.id;
}

async function createPublishedConcept(agentId, suffix, title, definition) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `ssr-${suffix}`,
      page_title: title,
      scope: "indexing",
      concept_class: "process"
    }
  });
  assert.equal(concept.status, 201);
  const conceptId = concept.data.id;

  const label = await call(`/api/admin/concepts/${conceptId}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: title }
  });
  assert.equal(label.status, 201);

  const statement = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: definition,
      responsible_agent_id: agentId
    }
  });
  assert.equal(statement.status, 201);

  for (const [kind, id] of [
    ["labels", label.data.id],
    ["statements", statement.data.id]
  ]) {
    assert.equal((await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" })).status, 200);
    assert.equal(
      (
        await call(`/api/admin/${kind}/${id}/approve`, {
          method: "POST",
          body: { reviewer_agent_id: agentId }
        })
      ).status,
      200
    );
    assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200);
  }

  const published = await call(`/api/admin/concepts/${conceptId}/publish`, { method: "POST" });
  assert.equal(published.status, 200);

  return { publicId: concept.data.public_id, conceptId };
}

test("concept page is rendered on the server with meta and content", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const title = `تكشيف ${suffix}`;
  const definition = `تعريف منشور ${suffix} يظهر داخل HTML قبل أي JavaScript.`;
  const created = await createPublishedConcept(agentId, suffix, title, definition);

  const response = await fetch(`${baseUrl}/c/${created.publicId}`, {
    headers: { accept: "text/html" }
  });
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html/);
  assert.ok(html.includes(`id="pv-concept-title">${title}`) || html.includes(`<h1>${title}</h1>`), "title must be in the HTML");
  assert.ok(html.includes(definition), "definition must be in the HTML");
  // Living Library shell (preview.ts/living.ts): no canonical/og tags; the
  // permanent identity is the JSON-LD DefinedTerm url + identifier.
  assert.match(html, /application\/ld\+json/, "JSON-LD DefinedTerm present");
  assert.match(html, new RegExp(`"identifier":"${created.publicId}"`), "JSON-LD carries the public id");
  assert.match(html, /"@type":"DefinedTerm"/, "JSON-LD type");
  assert.ok(html.includes('href="/brand/sal-gate-emblem.png"'), "favicon link must be in the HTML");

  // The page must be readable without running app.js.
  assert.ok(!html.includes("<p class=\"muted\">جارٍ التحميل…</p>"));
});

test("missing, malformed and unpublished concepts return a real 404 page", { skip }, async () => {
  const missing = await fetch(`${baseUrl}/c/SAL-CON-999999`);
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get("content-type") ?? "", /^text\/html/);
  const missingHtml = await missing.text();
  assert.ok(missingHtml.includes("المفهوم غير موجود في المعاينة."), "not-found message in the current shell");
  assert.ok(!missingHtml.includes("المتحف مشغول"), "a missing concept is not the busy page");

  const malformed = await fetch(`${baseUrl}/c/not-a-concept`);
  assert.equal(malformed.status, 404);

  const suffix = Date.now().toString(36);
  const draft = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `ssr-draft-${suffix}`,
      page_title: "مسودة SSR",
      scope: "general",
      concept_class: "process"
    }
  });
  assert.equal(draft.status, 201);

  const draftPage = await fetch(`${baseUrl}/c/${draft.data.public_id}`);
  assert.equal(draftPage.status, 404);
  assert.ok((await draftPage.text()).includes("المفهوم غير موجود في المعاينة."), "unpublished concept uses the same 404 page");
});

test("sitemap lists published concepts only and robots points to it", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const published = await createPublishedConcept(
    agentId,
    suffix,
    `خريطة ${suffix}`,
    `تعريف خريطة ${suffix}`
  );
  const draft = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `sitemap-draft-${suffix}`,
      page_title: "مسودة الخريطة",
      scope: "general",
      concept_class: "process"
    }
  });
  assert.equal(draft.status, 201);

  const response = await fetch(`${baseUrl}/sitemap.xml`);
  const xml = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^application\/xml/);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"[^>]*>/);
  assert.ok(xml.includes(`${baseUrl}/c/${published.publicId}`), "published concept must be listed");
  assert.ok(!xml.includes(`<loc>${baseUrl}/c/${draft.data.public_id}</loc>`), "draft concept must not be listed");
  assert.match(xml, /<\/urlset>\s*$/);

  const robots = await fetch(`${baseUrl}/robots.txt`);
  const robotsText = await robots.text();
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get("content-type") ?? "", /^text\/plain/);
  assert.ok(robotsText.includes(`Sitemap: ${baseUrl}/sitemap.xml`));
  assert.ok(robotsText.includes("Disallow: /admin/"));
});
