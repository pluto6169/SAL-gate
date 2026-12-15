import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(here, "..", "web");
const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

async function call(pathname, { method = "GET", body, auth = token } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth) headers.authorization = `Bearer ${auth}`;
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { status: response.status, data };
}

async function fetchPage(pathname) {
  const response = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" } });
  return { status: response.status, html: await response.text() };
}

async function publish(kind, id, agentId) {
  assert.equal((await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" })).status, 200);
  assert.equal((await call(`/api/admin/${kind}/${id}/approve`, { method: "POST", body: { reviewer_agent_id: agentId } })).status, 200);
  assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200);
}

function occurrence(haystack, needle) {
  return haystack.split(needle).length - 1;
}

test("tree: real nested tree with roles, two levels open, counts shown", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Tree Interactive ${suffix}`, agent_type: "person" },
  });
  assert.equal(agent.status, 201);
  const agentId = agent.data.id;

  async function makeConcept(slug, ar, opts = {}) {
    const concept = await call("/api/admin/concepts", {
      method: "POST",
      body: { canonical_slug: `ti-${slug}-${suffix}`, page_title: ar, scope: "general", concept_class: opts.conceptClass ?? "field" },
    });
    assert.equal(concept.status, 201, JSON.stringify(concept.data));
    const label = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
      method: "POST",
      body: { lang: "ar", label_type: "preferred", text: ar },
    });
    assert.equal(label.status, 201);
    await publish("labels", label.data.id, agentId);
    const stmt = await call(`/api/admin/concepts/${concept.data.id}/statements`, {
      method: "POST",
      body: { lang: "ar", statement_type: "definition", authorship_type: "original", text: `تعريف ${ar}.`, responsible_agent_id: agentId },
    });
    assert.equal(stmt.status, 201, JSON.stringify(stmt.data));
    await publish("statements", stmt.data.id, agentId);
    assert.equal((await call(`/api/admin/concepts/${concept.data.id}/publish`, { method: "POST" })).status, 200);
    return { id: concept.data.id, publicId: concept.data.public_id };
  }

  async function relate(fromPublicId, toPublicId, type) {
    const rel = await call("/api/admin/relations", {
      method: "POST",
      body: { from_public_id: fromPublicId, to_public_id: toPublicId, relation_type: type, status: "approved" },
    });
    assert.equal(rel.status, 201, JSON.stringify(rel.data));
  }

  const root = await makeConcept("root", `جذر تفاعلي ${suffix}`);
  const child = await makeConcept("child", `فرع تفاعلي ${suffix}`);
  const leaf = await makeConcept("leaf", `ورقة تفاعلية ${suffix}`);
  const lone = await makeConcept("lone", `جذر وحيد ${suffix}`);

  // SKOS direction: broader goes narrower -> broader.
  await relate(child.publicId, root.publicId, "broader");
  await relate(leaf.publicId, child.publicId, "broader");

  let tree = await fetchPage("/tree");
  for (let attempt = 0; attempt < 12 && !tree.html.includes(`data-tree-item="${leaf.publicId}"`); attempt += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    tree = await fetchPage("/tree");
  }
  assert.equal(tree.status, 200);
  const html = tree.html;

  assert.match(html, /role="tree"/, "tree container role shipped");
  assert.match(html, /role="treeitem"/, "treeitem role shipped");
  assert.match(html, /aria-expanded="(true|false)"/, "aria-expanded shipped");
  // Tag integrity: a missing closing quote on aria-selected once swallowed
  // every nested node into one attribute and truncated the wrapper, which
  // silently broke the in-page search (only direct children were seen).
  assert.ok(!/aria-selected="(?:true|false) aria-expanded/.test(html), "aria-selected value is properly closed before aria-expanded");
  assert.match(html, new RegExp(`data-tree-item="${root.publicId}"`), "root node present");
  assert.match(html, new RegExp(`data-tree-item="${child.publicId}"`), "child node nested under root");
  assert.match(html, new RegExp(`data-tree-item="${leaf.publicId}"`), "leaf node nested two levels deep");
  assert.ok(html.includes(`href="/tree/${leaf.publicId}"`), "leaf keeps its /tree/<id> link");
  assert.ok(html.includes(`href="/c/${leaf.publicId}"`), "leaf links the full concept page");

  // Default open state: the first two levels are expanded in the markup.
  const rootOpen = html.match(new RegExp(`data-tree-item="${root.publicId}"[^>]*aria-expanded="(true|false)"`));
  const childOpen = html.match(new RegExp(`data-tree-item="${child.publicId}"[^>]*aria-expanded="(true|false)"`));
  assert.equal(rootOpen?.[1], "true", "root starts expanded");
  assert.equal(childOpen?.[1], "true", "child starts expanded (two levels open by default)");

  // Descendant counts: root has 1 direct child, 2 below it.
  assert.match(html, new RegExp(`data-tree-item="${root.publicId}"[\\s\\S]{0,900}1 ابنًا · 2 مفهومًا تحته`), "root shows direct/total counts");

  // Lone root: grouped under other roots with an explanatory note, no toggle.
  assert.match(html, /جذور أخرى/, "lonely roots get their own heading");
  assert.match(html, /أحادية/, "lone-root note explains the top-level meaning");
  const loneBlock = html.slice(html.indexOf(`data-tree-item="${lone.publicId}"`));
  assert.ok(!/data-tree-toggle/.test(loneBlock.slice(0, 600)), "lone root has no expand toggle");

  // Search form: no-JS fallback goes to /search, JS hook present.
  assert.match(html, /data-tree-search-form/, "in-page search form shipped");
  assert.match(html, /action="\/search"/, "no-JS search falls back to /search");
  assert.match(html, /data-tree-expand-all/, "expand-all control shipped");
  assert.match(html, /data-tree-collapse-all/, "collapse-all control shipped");

  // Focus mode: current node card + marker, expanded path in markup.
  const focused = await fetchPage(`/tree?focus=${leaf.publicId}`);
  assert.equal(focused.status, 200);
  assert.match(focused.html, new RegExp(`data-tree-card="${leaf.publicId}"`), "focus card shipped for the focused node");
  assert.match(focused.html, /العقدة الحالية/, "current-node marker shipped");
  assert.match(focused.html, new RegExp(`href="/c/${leaf.publicId}"`), "focus card links the concept page");
});

test("tree: interactive JS/CSS ship in preview assets without any CDN", { skip }, async () => {
  const js = readFileSync(path.join(webDir, "preview.js"), "utf8");
  assert.match(js, /data-tree-wrap/, "tree JS guards on the tree wrapper");
  assert.match(js, /sal-tree-expanded/, "expanded state persisted in sessionStorage");
  assert.match(js, /data-tree-search-input/, "in-page search wired in JS");
  assert.match(js, /ArrowDown|ArrowRight/, "keyboard navigation wired in JS");
  assert.match(js, /scrollIntoView/, "focused node scrolled into view in JS");
  assert.ok(!/https?:\/\/(?!www\.w3\.org)[^\s"']*\.js/.test(js), "no external script CDN in preview.js");

  const css = readFileSync(path.join(webDir, "preview.css"), "utf8");
  assert.match(css, /\.tree-list/, "tree list styles shipped");
  assert.match(css, /\.tree-card/, "focus card styles shipped");
  assert.ok(!/@import\s+url\(\s*["']?https?:/.test(css), "no CSS @import CDN in preview.css");
});
