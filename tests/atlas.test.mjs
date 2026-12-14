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

async function fetchPage(path) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { accept: "text/html" } });
  return { status: response.status, html: await response.text() };
}

async function createAgent(suffix) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Atlas Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201);
  return agent.data.id;
}

async function publishItem(kind, id, reviewerId) {
  assert.equal((await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" })).status, 200);
  assert.equal(
    (
      await call(`/api/admin/${kind}/${id}/approve`, {
        method: "POST",
        body: { reviewer_agent_id: reviewerId }
      })
    ).status,
    200
  );
  assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200);
}

// Published concept with an Arabic label and definition, plus an optional English pair.
async function createConcept(agentId, suffix, slugSuffix, english = false) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `atlas-${slugSuffix}-${suffix}`,
      page_title: `Atlas ${slugSuffix}`,
      scope: "general",
      concept_class: "field"
    }
  });
  assert.equal(concept.status, 201);
  const conceptId = concept.data.id;
  const arTitle = `أطلس ${slugSuffix} ${suffix}`;
  const enTitle = `Atlas ${slugSuffix} ${suffix}`;

  const label = await call(`/api/admin/concepts/${conceptId}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: arTitle }
  });
  assert.equal(label.status, 201);
  await publishItem("labels", label.data.id, agentId);

  if (english) {
    const enLabel = await call(`/api/admin/concepts/${conceptId}/labels`, {
      method: "POST",
      body: { lang: "en", label_type: "preferred", text: enTitle }
    });
    assert.equal(enLabel.status, 201);
    await publishItem("labels", enLabel.data.id, agentId);
  }

  const statement = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف أطلس ${slugSuffix} ${suffix}`,
      responsible_agent_id: agentId
    }
  });
  assert.equal(statement.status, 201);
  await publishItem("statements", statement.data.id, agentId);

  assert.equal((await call(`/api/admin/concepts/${conceptId}/publish`, { method: "POST" })).status, 200);
  return { id: conceptId, publicId: concept.data.public_id, title: arTitle, titleEn: enTitle };
}

async function createRelation(fromPublicId, toPublicId, type) {
  const relation = await call("/api/admin/relations", {
    method: "POST",
    body: {
      from_public_id: fromPublicId,
      to_public_id: toPublicId,
      relation_type: type,
      status: "approved"
    }
  });
  assert.equal(relation.status, 201, `relation ${type}`);
  return relation.data.id;
}

test("atlas page renders the graph, the legend and a text alternative", { skip }, async () => {
  const page = await fetchPage("/atlas");
  assert.equal(page.status, 200);
  assert.match(page.html, /<html lang="ar" dir="rtl">/);
  assert.ok(page.html.includes("<h1>أطلس المفاهيم</h1>"));
  assert.ok(page.html.includes("data-atlas-svg"), "the SVG graph must be in the HTML");
  assert.ok(page.html.includes("data-atlas-legend"), "the colour legend must be in the HTML");
  assert.ok(page.html.includes("var(--rel-broader)"), "relation colours must come from tokens");
  assert.ok(page.html.includes("data-atlas-text"), "the text alternative must be in the HTML");
  assert.ok(page.html.includes("البديل النصي الكامل"), "text alternative must be visible as a section");
  assert.ok(page.html.includes("/atlas.js"), "the small atlas script must be loaded");
  assert.ok(page.html.includes('href="/atlas"'), "the header must link to the atlas");
});

test("atlas shows one hop around the focus, filters by relation and applies the limit", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "hub");
  const first = await createConcept(agentId, suffix, "first");
  const second = await createConcept(agentId, suffix, "second");
  const third = await createConcept(agentId, suffix, "third");

  await createRelation(hub.publicId, first.publicId, "broader");
  await createRelation(hub.publicId, second.publicId, "related");
  await createRelation(third.publicId, hub.publicId, "part_of");

  const page = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.equal(page.status, 200);
  assert.ok(page.html.includes(`data-shown="3"`), "three neighbours must be shown");
  assert.ok(page.html.includes(`data-focus`) || page.html.includes(hub.publicId));
  assert.ok(page.html.includes('data-edge-type="broader"'));
  assert.ok(page.html.includes('data-edge-type="related"'));
  assert.ok(page.html.includes('data-edge-type="part_of"'));
  assert.ok(page.html.includes('stroke-dasharray="2 6"'), "each type must have its own line shape");
  assert.ok(page.html.includes(first.title) && page.html.includes(second.title));
  assert.ok(page.html.includes("عرض 3 من أصل 3"), "the graph must say how many neighbours are shown");

  const filtered = await fetchPage(`/atlas?focus=${hub.publicId}&relation=broader`);
  assert.equal(filtered.status, 200);
  assert.ok(filtered.html.includes('data-edge-type="broader"'));
  assert.ok(!filtered.html.includes('data-edge-type="related"'), "server filter must drop other types");
  assert.ok(filtered.html.includes('data-shown="1"'));

  const limited = await fetchPage(`/atlas?focus=${hub.publicId}&limit=1`);
  assert.ok(limited.html.includes('data-shown="1"'), "the first round must respect the limit");
  assert.ok(limited.html.includes("حد الجولة الأولى"), "the page must state the round limit");
  assert.ok(limited.html.includes("عرض 1 من أصل 3"));
});

test("atlas filters by tree branch", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "branchhub");
  const inside = await createConcept(agentId, suffix, "inside");
  const outside = await createConcept(agentId, suffix, "outside");
  await createRelation(hub.publicId, inside.publicId, "related");
  await createRelation(hub.publicId, outside.publicId, "related");

  const schemeCode = `atlas-branch-${suffix}`;
  const scheme = await call("/api/admin/schemes", {
    method: "POST",
    body: { code: schemeCode, title: `فرع أطلس ${suffix}`, language: "ar", scope: "general", scheme_type: "taxonomy" }
  });
  assert.equal(scheme.status, 201);
  const node = await call(`/api/admin/schemes/${scheme.data.id}/nodes`, {
    method: "POST",
    body: { node_label: `عقدة ${suffix}`, slug: `node-${suffix}`, sort_order: 0 }
  });
  assert.equal(node.status, 201);
  for (const publicId of [hub.publicId, inside.publicId]) {
    const placed = await call(`/api/admin/nodes/${node.data.id}/placements`, {
      method: "POST",
      body: { concept_public_id: publicId, is_primary: false }
    });
    assert.equal(placed.status, 201);
  }

  const all = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.ok(all.html.includes('data-shown="2"'));
  const filtered = await fetchPage(`/atlas?focus=${hub.publicId}&branch=${schemeCode}`);
  assert.equal(filtered.status, 200);
  assert.ok(filtered.html.includes('data-shown="1"'), "only neighbours in the branch must show");
  assert.ok(!filtered.html.includes(outside.title), "the outside concept must be hidden");
});

test("relation titles follow the page language with an Arabic fallback badge", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "langhub", true);
  const english = await createConcept(agentId, suffix, "english", true);
  const arabicOnly = await createConcept(agentId, suffix, "arabiconly");
  await createRelation(hub.publicId, english.publicId, "related");
  await createRelation(hub.publicId, arabicOnly.publicId, "broader");

  const page = await fetchPage(`/c/${hub.publicId}?lang=en`);
  assert.equal(page.status, 200);
  assert.ok(page.html.includes(english.titleEn), "the English label must be used on the English page");
  assert.ok(page.html.includes('lang="ar" dir="rtl"'), "the Arabic fallback keeps its language marker");
  assert.ok(page.html.includes("in Arabic"), "a clear badge must say the title is in Arabic");
  assert.ok(page.html.includes(arabicOnly.title), "the Arabic title is still shown as fallback");
});
