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

async function createRelation(fromPublicId, toPublicId, type, extra = {}) {
  const relation = await call("/api/admin/relations", {
    method: "POST",
    body: {
      from_public_id: fromPublicId,
      to_public_id: toPublicId,
      relation_type: type,
      status: "approved",
      ...extra
    }
  });
  assert.equal(relation.status, 201, `relation ${type}`);
  return relation.data.id;
}

test("atlas page renders the graph, the legend and a text alternative", { skip }, async () => {
  const page = await fetchPage("/atlas");
  assert.equal(page.status, 200);
  assert.match(page.html, /<html lang="ar" dir="rtl" data-theme="(?:dark|light)">/);
  assert.ok(page.html.includes("<h1>أطلس المفاهيم</h1>"));
  assert.ok(page.html.includes("data-atlas-svg"), "the SVG graph must be in the HTML");
  assert.ok(page.html.includes("data-atlas-legend"), "the colour legend must be in the HTML");
  // Legend swatches use var(--rel-*) tokens; edges render on a focused page.
  // Tokens appear in legend swatches; assert on the legend markup itself.
  assert.match(page.html, /stroke="var\(--rel-[a-z-]+\)"/, "relation colours must come from tokens");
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
  assert.ok(page.html.includes(english.titleEn), "the English label must appear on the English page");
  assert.ok(page.html.includes(`id="pv-concept-title">${hub.titleEn}`), "h1 uses the English label");
  assert.ok(page.html.includes('class="pv-lang-block" lang="ar" dir="rtl"'), "the Arabic fallback keeps its language marker");
  assert.ok(page.html.includes(arabicOnly.title), "the Arabic title is still shown as fallback");
});

test("atlas expand adds a node's neighbours, dedupes and updates the text alternative", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "exphub");
  const leaf = await createConcept(agentId, suffix, "leaf");
  const shared = await createConcept(agentId, suffix, "shared");
  const deep = await createConcept(agentId, suffix, "deep");

  await createRelation(hub.publicId, leaf.publicId, "related");
  await createRelation(hub.publicId, shared.publicId, "related");
  await createRelation(leaf.publicId, shared.publicId, "related");
  await createRelation(leaf.publicId, deep.publicId, "related");

  const base = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.equal(base.status, 200);
  assert.ok(base.html.includes('data-shown="2"'), "first round has hub neighbours only");
  assert.ok(!base.html.includes(deep.title), "deep neighbour must not be in the first round");
  assert.ok(base.html.includes(`expand=${leaf.publicId}`), "expand link must be offered");

  const expanded = await fetchPage(`/atlas?focus=${hub.publicId}&expand=${leaf.publicId}`);
  assert.equal(expanded.status, 200);
  assert.ok(expanded.html.includes('data-shown="3"'), "expand adds the one new neighbour");
  assert.ok(expanded.html.includes(deep.title), "expanded neighbour must appear");
  assert.ok(expanded.html.includes("البديل النصي الكامل"), "text alternative must be present");
  assert.ok(expanded.html.includes(deep.publicId), "text alternative must list the new node");
  assert.ok(expanded.html.includes("رجوع إلى الجولة الأولى"), "reset must return to the first round");

  const twice = await fetchPage(`/atlas?focus=${hub.publicId}&expand=${leaf.publicId}&expand=${leaf.publicId}`);
  assert.ok(twice.html.includes('data-shown="3"'), "duplicate expand must not duplicate nodes");
  const nodeCount = [...twice.html.matchAll(/data-node=/g)].length;
  assert.equal(nodeCount, 4, "focus + 2 neighbours + 1 expanded node, no duplicates");

  const reset = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.ok(reset.html.includes('data-shown="2"'), "reset URL is the first round again");
});

test("atlas expand is capped at twelve per expand", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "caphub");
  const leaf = await createConcept(agentId, suffix, "capleaf");
  await createRelation(hub.publicId, leaf.publicId, "related");
  for (let i = 0; i < 15; i += 1) {
    const extra = await createConcept(agentId, suffix, `cap${i}`);
    await createRelation(leaf.publicId, extra.publicId, "related");
  }
  const page = await fetchPage(`/atlas?focus=${hub.publicId}&expand=${leaf.publicId}`);
  assert.equal(page.status, 200);
  assert.ok(page.html.includes('data-shown="13"'), "1 first-round neighbour + 12 expanded");
  assert.ok(page.html.includes("حد كل توسيع"), "truncation notice must explain the per-expand cap");
});

test("custom relation colour is stored, used in the atlas and rejects base types", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "colhub");
  const leaf = await createConcept(agentId, suffix, "colleaf");
  const customCode = `depends_on_${suffix}`;

  await createRelation(hub.publicId, leaf.publicId, customCode, {
    relation_label: "يعتمد على",
    relation_color: "#5b8def"
  });

  const types = await call("/api/admin/relation-types");
  assert.equal(types.status, 200);
  const stored = (types.data.items ?? []).find((type) => type.code === customCode);
  assert.ok(stored, "custom type must be listed");
  assert.equal(stored.color, "#5b8def");

  const page = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.ok(page.html.includes(customCode), "custom edge must render");
  assert.ok(page.html.includes("#5b8def"), "custom colour must be used in the atlas");

  const base = await call("/api/admin/relation-types/broader", { method: "PATCH", body: { color: "#123456" } });
  assert.equal(base.status, 400, "base types keep fixed colours");

  const tooLight = await call(`/api/admin/relation-types/${customCode}`, { method: "PATCH", body: { color: "#f5f5f5" } });
  assert.equal(tooLight.status, 200);
  const lightPage = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.ok(!lightPage.html.includes("#f5f5f5"), "too-light colour must be replaced by the nearest project colour");
});