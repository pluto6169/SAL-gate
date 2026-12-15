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
    data = raw;
  }
  return { status: response.status, data };
}

async function createPublishedConcept(suffix, title) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Tree Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201);

  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `tree-${suffix}`,
      page_title: title,
      scope: "general",
      concept_class: "field"
    }
  });
  assert.equal(concept.status, 201);

  const label = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: title }
  });
  assert.equal(label.status, 201);

  const statement = await call(`/api/admin/concepts/${concept.data.id}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف ${title}`,
      responsible_agent_id: agent.data.id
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
          body: { reviewer_agent_id: agent.data.id }
        })
      ).status,
      200
    );
    assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200);
  }

  assert.equal(
    (await call(`/api/admin/concepts/${concept.data.id}/publish`, { method: "POST" })).status,
    200
  );

  return concept.data.public_id;
}

async function createScheme(suffix, title) {
  const code = `scheme-${suffix}`;
  const scheme = await call("/api/admin/schemes", {
    method: "POST",
    body: { code, title, language: "ar", scope: "general", scheme_type: "taxonomy" }
  });
  assert.equal(scheme.status, 201);
  return scheme.data;
}

async function createNode(schemeId, label, slug, parentId = null, sortOrder = 0) {
  const node = await call(`/api/admin/schemes/${schemeId}/nodes`, {
    method: "POST",
    body: {
      node_label: label,
      slug,
      parent_node_id: parentId,
      sort_order: sortOrder
    }
  });
  assert.equal(node.status, 201);
  return node.data;
}

test("build a three level tree, place concepts and render pages", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const conceptId = await createPublishedConcept(suffix, `مفهوم الشجرة ${suffix}`);
  const scheme = await createScheme(suffix, `خطة الشجرة ${suffix}`);

  const root = await createNode(scheme.id, "الجذر", "root", null, 1);
  const child = await createNode(scheme.id, "المستوى الثاني", "level-2", root.id, 1);
  const grandchild = await createNode(scheme.id, "المستوى الثالث", "level-3", child.id, 1);
  await createNode(scheme.id, "عقدة بلا مفاهيم", "empty-leaf", root.id, 2);

  const placement = await call(`/api/admin/nodes/${grandchild.id}/placements`, {
    method: "POST",
    body: { concept_public_id: conceptId, is_primary: true }
  });
  assert.equal(placement.status, 201);

  const list = await call("/api/schemes");
  assert.equal(list.status, 200);
  assert.ok(list.data.items.some((item) => item.code === scheme.code && item.concept_count === 1));

  const tree = await call(`/api/schemes/${scheme.code}/tree`);
  assert.equal(tree.status, 200);
  assert.equal(tree.data.scheme.code, scheme.code);
  const rootNode = tree.data.tree.find((node) => node.slug === "root");
  assert.ok(rootNode, "root node must be visible");
  const second = rootNode.children.find((node) => node.slug === "level-2");
  assert.ok(second, "second level must be nested");
  const third = second.children.find((node) => node.slug === "level-3");
  assert.ok(third, "third level must be nested");
  assert.equal(third.concept_count, 1);
  assert.ok(
    !rootNode.children.some((node) => node.slug === "empty-leaf"),
    "a node with no published concept must be hidden"
  );

  const nodePage = await fetch(`${baseUrl}/t/${scheme.code}/level-3`);
  const nodeHtml = await nodePage.text();
  assert.equal(nodePage.status, 200);
  assert.ok(nodeHtml.includes("المستوى الثالث"));
  assert.ok(nodeHtml.includes(`/c/${conceptId}`));
  assert.ok(nodeHtml.includes(`/t/${scheme.code}/root`), "breadcrumb must link to the root");
  assert.ok(nodeHtml.includes(`/t/${scheme.code}/level-2`), "breadcrumb must link the parent");

  const conceptPage = await fetch(`${baseUrl}/c/${conceptId}`);
  const conceptHtml = await conceptPage.text();
  assert.equal(conceptPage.status, 200);
  assert.ok(conceptHtml.includes("مسار اكتشاف") || conceptHtml.includes('id="pv-path-title"'), "discovery context on concept page");
  // The placement is authoritative in the public API and the node page.
  const apiConcept = await call(`/api/concepts/${conceptId}`);
  assert.equal(apiConcept.status, 200);
  assert.ok(apiConcept.data.concept.placements?.some((p) => p.scheme_code === scheme.code), "scheme placement in public API");

  const treePage = await fetch(`${baseUrl}/t/${scheme.code}`);
  const treeHtml = await treePage.text();
  assert.equal(treePage.status, 200);
  assert.ok(treeHtml.includes("<details class=\"tree-branch\""));
  assert.ok(treeHtml.includes("الجذر"));

  const missingNode = await fetch(`${baseUrl}/t/${scheme.code}/does-not-exist`);
  assert.equal(missingNode.status, 404);
});

test("a concept can have a primary placement in two schemes", { skip }, async () => {
  const suffix = `${Date.now().toString(36)}b`;
  const conceptId = await createPublishedConcept(suffix, `مفهوم خطتين ${suffix}`);

  const first = await createScheme(suffix, `خطة أولى ${suffix}`);
  const second = await createScheme(`${suffix}2`, `خطة ثانية ${suffix}`);

  const firstNode = await createNode(first.id, "عقدة أولى", "one");
  const secondNode = await createNode(second.id, "عقدة ثانية", "two");

  const one = await call(`/api/admin/nodes/${firstNode.id}/placements`, {
    method: "POST",
    body: { concept_public_id: conceptId, is_primary: true }
  });
  assert.equal(one.status, 201);

  const two = await call(`/api/admin/nodes/${secondNode.id}/placements`, {
    method: "POST",
    body: { concept_public_id: conceptId, is_primary: true }
  });
  assert.equal(two.status, 201, "a primary placement per scheme must be allowed");

  const concept = await call(`/api/concepts/${conceptId}`);
  assert.equal(concept.status, 200);
  assert.equal(concept.data.concept.placements.length, 2);
  assert.ok(concept.data.concept.placements.every((placement) => placement.is_primary));
});

test("moving a node under its own descendant is refused", { skip }, async () => {
  const suffix = `${Date.now().toString(36)}c`;
  const scheme = await createScheme(suffix, `خطة الدوران ${suffix}`);

  const root = await createNode(scheme.id, "جذر", "root");
  const child = await createNode(scheme.id, "ابن", "child", root.id);
  const grandchild = await createNode(scheme.id, "حفيد", "grandchild", child.id);

  const cycle = await call(`/api/admin/nodes/${root.id}`, {
    method: "PATCH",
    body: { parent_node_id: grandchild.id }
  });
  assert.equal(cycle.status, 400);
  assert.equal(cycle.data.error.code, "cycle_not_allowed");
  assert.match(cycle.data.error.message, /دوران/);

  const self = await call(`/api/admin/nodes/${root.id}`, {
    method: "PATCH",
    body: { parent_node_id: root.id }
  });
  assert.equal(self.status, 400);

  const reorder = await call(`/api/admin/nodes/${child.id}`, {
    method: "PATCH",
    body: { sort_order: 5, node_label: "ابن معدل" }
  });
  assert.equal(reorder.status, 200);
  assert.equal(reorder.data.node_label, "ابن معدل");

  const remove = await call(`/api/admin/nodes/${child.id}`, { method: "DELETE" });
  assert.equal(remove.status, 200);

  const tree = await call(`/api/schemes/${scheme.code}/tree`);
  assert.equal(tree.status, 200);
  assert.ok(
    !JSON.stringify(tree.data.tree).includes("grandchild"),
    "soft delete must hide the subtree"
  );
});

test("scheme routes need the owner token", { skip }, async () => {
  const create = await call("/api/admin/schemes", {
    method: "POST",
    auth: null,
    body: { code: "no-token", title: "No token" }
  });
  assert.equal(create.status, 401);

  const nodes = await call("/api/admin/schemes/1/nodes", {
    method: "POST",
    auth: null,
    body: { node_label: "Denied" }
  });
  assert.equal(nodes.status, 401);
});
