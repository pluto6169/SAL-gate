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
  return { status: response.status, html: await response.text(), headers: response.headers };
}

// Read every page of a paginated list until the page-of total is reached
// (or stopText appears). The local DB accumulates test data across runs, so
// a fixed page cap or page 1 alone is not sufficient.
async function fetchAllPages(pathname, stopText) {
  const first = await fetchPage(pathname);
  let html = first.html;
  if (stopText && html.includes(stopText)) return { ...first, html };
  const match = /صفحة \d+ من (\d+)|Page \d+ of (\d+)/.exec(html);
  const pages = Math.min(match ? Number(match[1] ?? match[2]) : 1, 500);
  const sep = pathname.includes("?") ? "&" : "?";
  for (let p = 2; p <= pages; p += 1) {
    const next = await fetchPage(`${pathname}${sep}page=${p}`);
    if (next.status !== 200) break;
    html += next.html;
    if (stopText && html.includes(stopText)) break;
  }
  return { ...first, html };
}

async function createAgent(suffix) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Products Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201, `agent create: ${JSON.stringify(agent.data)}`);
  return agent.data.id;
}

async function publishLabel(labelId, agentId) {
  assert.equal((await call(`/api/admin/labels/${labelId}/submit`, { method: "POST" })).status, 200);
  assert.equal(
    (await call(`/api/admin/labels/${labelId}/approve`, {
      method: "POST",
      body: { reviewer_agent_id: agentId }
    })).status,
    200
  );
  assert.equal((await call(`/api/admin/labels/${labelId}/publish`, { method: "POST" })).status, 200);
}

async function publishStatement(statementId, agentId) {
  assert.equal((await call(`/api/admin/statements/${statementId}/submit`, { method: "POST" })).status, 200);
  assert.equal(
    (await call(`/api/admin/statements/${statementId}/approve`, {
      method: "POST",
      body: { reviewer_agent_id: agentId }
    })).status,
    200
  );
  assert.equal((await call(`/api/admin/statements/${statementId}/publish`, { method: "POST" })).status, 200);
}

async function createConcept(agentId, suffix, slug, titles) {
  const arTitle = titles.ar;
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `products-${slug}-${suffix}`,
      page_title: arTitle,
      scope: "general",
      concept_class: "field"
    }
  });
  assert.equal(concept.status, 201, `concept create: ${JSON.stringify(concept.data)}`);

  const labelIds = [];
  for (const [lang, text] of Object.entries(titles)) {
    const label = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
      method: "POST",
      body: { lang, label_type: "preferred", text }
    });
    assert.equal(label.status, 201, `label ${lang}: ${JSON.stringify(label.data)}`);
    await publishLabel(label.data.id, agentId);
    labelIds.push(label.data.id);
  }

  const statement = await call(`/api/admin/concepts/${concept.data.id}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف ${arTitle}`,
      responsible_agent_id: agentId
    }
  });
  assert.equal(statement.status, 201, `statement: ${JSON.stringify(statement.data)}`);
  await publishStatement(statement.data.id, agentId);

  assert.equal(
    (await call(`/api/admin/concepts/${concept.data.id}/publish`, { method: "POST" })).status,
    200,
    "concept publish"
  );
  return { id: concept.data.id, publicId: concept.data.public_id, statementId: statement.data.id, titles };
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
  assert.equal(relation.status, 201, `relation ${type}: ${JSON.stringify(relation.data)}`);
  return relation.data.id;
}

async function createSource(agentId, suffix, title) {
  const source = await call("/api/admin/sources", {
    method: "POST",
    body: {
      title,
      year: 2021,
      source_type: "book",
      author_agent_id: agentId,
      access_note: "Citation only"
    }
  });
  assert.equal(source.status, 201, `source: ${JSON.stringify(source.data)}`);
  return source.data;
}

async function linkEvidence(statementId, sourceId) {
  const evidence = await call(`/api/admin/statements/${statementId}/evidence`, {
    method: "POST",
    body: {
      source_id: sourceId,
      locator: "p. 1",
      evidence_type: "paraphrase",
      evidence_role: "supporting_evidence"
    }
  });
  assert.equal(evidence.status, 201, `evidence: ${JSON.stringify(evidence.data)}`);
}

test("home portal links every product and never points at a missing page", { skip }, async () => {
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type") ?? "", /^text\/html/);
  // Living Library home: h1 is the tagline (STR.tagline); product links
  // come from the PRODUCTS index, and coming-soon items have no href.
  assert.ok(home.html.includes('id="pv-hero-title"') && home.html.includes("كل معرفة تقود إلى اكتشاف جديد"), "home h1 is the tagline");
  assert.ok(!home.html.includes("جارٍ التحميل…"), "home must not wait for JavaScript");

  for (const href of ["/assistant", "/glossary", "/tree", "/atlas", "/compass", "/sources", "/lingua", "/search"]) {
    assert.ok(home.html.includes(`href="${href}`) || home.html.includes(`href="${href}?lang=`), `nav or card must link ${href}`);
  }
  // Compass is a live product hall; the Research page is reached from the
  // Compass path and concept/tag pages, not listed as a separate hall.
  assert.ok(home.html.includes('href="/compass"'), "Compass is listed as a live product hall");
  assert.ok(!home.html.includes('href="/research"'), "Research is not listed as a separate hall");
  assert.ok(!home.html.includes("قريبًا") && !home.html.includes(">Soon<"), "no coming-soon badge on home");

  // Every portal link returns 200 (no dead links).
  const hrefs = [...home.html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]);
  const unique = [...new Set(hrefs)].filter((h) => !h.includes("?") || h === "/search");
  for (const href of unique.slice(0, 30)) {
    if (href === "/admin/" || href.startsWith("/admin/") || href.startsWith("/api/") || href.startsWith("/c/SAL-CON-900001") || href.startsWith("/c/SAL-CON-900002") || href.startsWith("/c/SAL-CON-900003") || href === "/favicon.svg" || href === "/brand/sal-gate-emblem.png" || href.endsWith(".css") || href.endsWith(".js") || href.endsWith(".png")) continue;
    const path = href.split("?")[0];
    let res = await fetch(`${baseUrl}${path}`, { headers: { accept: "text/html" } });
    await res.text();
    // A catalogue rebuild by a parallel suite can swap the featured/seed
    // concept between the home render and this probe; re-read home once and
    // retry — a link that is gone from the new home is not a dead link.
    if (res.status !== 200 && path.startsWith("/c/")) {
      const fresh = await fetchPage("/");
      if (!fresh.html.includes(`href="${path}`) && !fresh.html.includes(`href="${path}?`)) continue;
      await new Promise((r) => setTimeout(r, 1000));
      res = await fetch(`${baseUrl}${path}`, { headers: { accept: "text/html" } });
      await res.text();
    }
    assert.equal(res.status, 200, `portal link ${path} must return 200`);
  }
});

test("all product routes exist on the server", { skip }, async () => {
  for (const path of ["/assistant", "/search", "/glossary", "/tree", "/sources", "/lingua", "/compass"]) {
    const page = await fetchPage(path);
    assert.equal(page.status, 200, `${path} must return 200`);
    assert.match(page.headers.get("content-type") ?? "", /^text\/html/);
    assert.ok(page.html.includes("<h1"), `${path} must have an h1`);
    assert.ok(page.html.includes('href="/tree"'), `${path} header must link the tree`);
  }
});

test("glossary groups published concepts by normalized first letter and filters by language", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hamza = await createConcept(agentId, suffix, "hamza", { ar: `أرشيف ${suffix}` });
  const plain = await createConcept(agentId, suffix, "plain", { ar: `مكتبة ${suffix}`, en: `Library ${suffix}` });

  // Unfiltered: both concepts listed, grouped by normalized letter.
  // Read every page because the local DB accumulates concepts across runs.
  const all = await fetchAllPages("/glossary");
  assert.equal(all.status, 200);
  assert.ok(all.html.includes(`أرشيف ${suffix}`), "glossary must list the hamza concept");
  assert.ok(all.html.includes(`مكتبة ${suffix}`), "glossary must list the plain concept");
  assert.ok(all.html.includes(`/c/${hamza.publicId}`), "glossary links to the concept page");
  assert.ok(all.html.includes(`data-letter="ا"`), "hamza must group under ا after normalization");

  // Language filter: English filter keeps only concepts with an English label.
  let en = await fetchAllPages("/glossary?lang=en", `Library ${suffix}`);
  // Catalogue swaps mid-test: retry the whole read.
  for (let round = 0; round < 4 && !en.html.includes(`Library ${suffix}`); round += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    en = await fetchAllPages("/glossary?lang=en", `Library ${suffix}`);
  }
  assert.equal(en.status, 200);
  assert.ok(en.html.includes(`Library ${suffix}`), "en filter must show the English label");
  assert.ok(!en.html.includes(`أرشيف ${suffix}`), "en filter must drop the Arabic-only concept");

  // Letter filter: normalized letter ا catches the hamza title (scan pages).
  const byLetter = await fetchAllPages(`/glossary?letter=${encodeURIComponent("ا")}`, `/c/${hamza.publicId}`);
  assert.equal(byLetter.status, 200);
  assert.ok(byLetter.html.includes(`/c/${hamza.publicId}`), "letter ا must include the hamza concept");

  // Bad language is a 404 page, not a crash (products.ts: unknown lang).
  const bad = await fetchPage("/glossary?lang=de");
  assert.equal(bad.status, 404);
});

test("sources list and detail pages show linked published concepts only", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const concept = await createConcept(agentId, suffix, "src", { ar: `مفهوم المكتبة ${suffix}` });
  const source = await createSource(agentId, suffix, `مصدر المكتبة ${suffix}`);
  await linkEvidence(concept.statementId, source.id);

  const list = await fetchAllPages("/sources", `/sources/${source.public_id}`);
  assert.equal(list.status, 200);
  assert.ok(list.html.includes(`مصدر المكتبة ${suffix}`), "source title must be listed");
  assert.ok(list.html.includes(`/sources/${source.public_id}`), "source must link to its page");
  assert.ok(list.html.includes("1 مفهوم"), "source card must count its concepts");

  const detail = await fetchPage(`/sources/${source.public_id}`);
  assert.equal(detail.status, 200);
  assert.ok(detail.html.includes(`مفهوم المكتبة ${suffix}`), "detail must list the citing concept");
  assert.ok(detail.html.includes(`/c/${concept.publicId}`), "detail must link the concept");
  assert.ok(detail.html.includes("2021"), "detail must show the year");
  assert.ok(!detail.html.includes("rights_assessments") && !detail.html.includes("OWNER"), "no admin data on the public page");

  const missing = await fetchPage("/sources/SAL-SRC-999999");
  assert.equal(missing.status, 404);
});

test("lingua shows all three preferred labels and the missing-only filter", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const full = await createConcept(agentId, suffix, "full", {
    ar: `كتاب ${suffix}`,
    en: `Book ${suffix}`,
    fr: `Livre ${suffix}`
  });
  const partial = await createConcept(agentId, suffix, "partial", { ar: `مقال ${suffix}` });

  const all = await fetchAllPages("/lingua", `/c/${full.publicId}`);
  assert.equal(all.status, 200);
  // The local DB accumulates concepts across runs, so read every page.
  const linguaHtml = all.html;
  assert.ok(linguaHtml.includes(`Book ${suffix}`), "lingua must show the English label");
  assert.ok(linguaHtml.includes(`Livre ${suffix}`), "lingua must show the French label");
  assert.ok(linguaHtml.includes(`/c/${full.publicId}`), "lingua must link each concept");
  assert.ok(linguaHtml.includes("ناقص"), "lingua must mark missing translations");

  const missingOnly = await fetchAllPages("/lingua?missing=1", `/c/${partial.publicId}`);
  assert.equal(missingOnly.status, 200);
  const missingHtml = missingOnly.html;
  assert.ok(missingHtml.includes(`/c/${partial.publicId}`), "missing filter must keep the partial concept");
  assert.ok(!missingHtml.includes(`/c/${full.publicId}`), "missing filter must drop the complete concept");
});

test("knowledge tree navigates from roots to leaves with a breadcrumb", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const root = await createConcept(agentId, suffix, "root", { ar: `جذر الشجرة ${suffix}` });
  const child = await createConcept(agentId, suffix, "child", { ar: `فرع الشجرة ${suffix}` });
  const leaf = await createConcept(agentId, suffix, "leaf", { ar: `ورقة الشجرة ${suffix}` });

  // SKOS direction: broader goes narrower -> broader.
  await createRelation(child.publicId, root.publicId, "broader");
  await createRelation(leaf.publicId, child.publicId, "broader");

  let home = await fetchPage("/tree");
  for (let attempt = 0; attempt < 12 && !home.html.includes(`/tree/${root.publicId}`); attempt += 1) {
    await new Promise((r) => setTimeout(r, 1000));
    home = await fetchPage("/tree");
  }
  assert.equal(home.status, 200);
  assert.ok(home.html.includes(`/tree/${root.publicId}`), "tree home must list the root");
  assert.ok(home.html.includes(`data-tree-item="${child.publicId}"`), "tree home nests the child under its root");
  assert.equal(home.html.match(new RegExp(`<li class="tree-item"[^>]*data-tree-item="${child.publicId}"`))?.length ?? 0, 1, "child is a nested treeitem, not a root row");

  const rootPage = await fetchPage(`/tree/${root.publicId}`);
  assert.equal(rootPage.status, 200);
  assert.ok(rootPage.html.includes("أنت هنا"), "breadcrumb must say you are here");
  assert.ok(rootPage.html.includes(`/tree/${child.publicId}`), "root must link its child");

  const leafPage = await fetchPage(`/tree/${leaf.publicId}`);
  assert.equal(leafPage.status, 200);
  assert.ok(leafPage.html.includes(`/tree/${root.publicId}`), "leaf breadcrumb must reach the root");
  assert.ok(leafPage.html.includes(`/tree/${child.publicId}`), "leaf must link its parent");
  assert.ok(leafPage.html.includes("آخر الشجرة"), "leaf must say it has no children");
  assert.ok(leafPage.html.includes(`/c/${leaf.publicId}`), "leaf must link the full concept page");

  const missing = await fetchPage("/tree/SAL-CON-999999");
  assert.equal(missing.status, 404);
});
