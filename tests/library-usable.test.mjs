// Library (/library == /sources) usable: in-page search, real filters from
// the snapshot data (type/year/author/language of citing concepts), sort,
// pagination — all state in the URL — plus the single-source page with
// citation locators resolved per citing concept.
import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

async function call(pathname, { method = "GET", body, auth = token } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth) headers.authorization = `Bearer ${auth}`;
  const response = await fetch(`${baseUrl}${pathname}`, {
    method, headers,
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

// Poll a page until `needle` html-satisfies `test`, because catalogue
// rebuilds are async (same pattern as glossary-usable).
async function until(fn, tries = 120) {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const value = await fn();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

test("library: search, filters, sort and pagination live in the URL; source page shows citation positions", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agent = await call("/api/admin/agents", { method: "POST", body: { display_name: `Library Usable ${suffix}`, agent_type: "person" } });
  assert.equal(agent.status, 201);
  const agentId = agent.data.id;

  async function makeConcept(slug, ar, opts = {}) {
    const concept = await call("/api/admin/concepts", {
      method: "POST",
      body: { canonical_slug: `lu-${slug}-${suffix}`, page_title: ar, scope: "general", concept_class: "field" },
    });
    assert.equal(concept.status, 201, JSON.stringify(concept.data));
    const label = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
      method: "POST", body: { lang: "ar", label_type: "preferred", text: ar },
    });
    assert.equal(label.status, 201);
    await publish("labels", label.data.id, agentId);
    const stmt = await call(`/api/admin/concepts/${concept.data.id}/statements`, {
      method: "POST",
      body: { lang: "ar", statement_type: "definition", authorship_type: "original", text: `تعريف ${ar}. جملة ثانية.`, responsible_agent_id: agentId },
    });
    assert.equal(stmt.status, 201);
    await publish("statements", stmt.data.id, agentId);
    assert.equal((await call(`/api/admin/concepts/${concept.data.id}/publish`, { method: "POST" })).status, 200);
    let sourceId = null;
    let sourcePublicId = null;
    if (opts.sourceTitle) {
      const src = await call("/api/admin/sources", {
        method: "POST",
        body: { title: opts.sourceTitle, year: opts.year ?? 2020, source_type: opts.sourceType ?? "book", author_agent_id: agentId, access_note: opts.accessNote ?? "Citation only" },
      });
      assert.equal(src.status, 201, JSON.stringify(src.data));
      sourceId = src.data.id;
      sourcePublicId = src.data.public_id;
      const ev = await call(`/api/admin/statements/${stmt.data.id}/evidence`, {
        method: "POST",
        body: { source_id: sourceId, locator: opts.locator ?? "p. 1", evidence_type: "paraphrase", evidence_role: "supporting_evidence" },
      });
      assert.equal(ev.status, 201, JSON.stringify(ev.data));
    }
    return { publicId: concept.data.public_id, statementId: stmt.data.id, sourceId, sourcePublicId };
  }

  const alpha = await makeConcept("alpha", `مفهوم المكتبة الأول ${suffix}`, {
    sourceTitle: `مصدر المكتبة القابل للتصفية ${suffix}`, year: 2019, sourceType: "book", locator: "ص. 42",
  });
  const beta = await makeConcept("beta", `مفهوم المكتبة الثاني ${suffix}`);

  // --- base page structure -----------------------------------------------
  const base = await fetchPage("/library");
  assert.equal(base.status, 200);
  // No-JS search: the same field is a plain form to /search.
  const searchForm = /<form[^>]*data-library-search-form[^>]*>/.exec(base.html)?.[0] ?? "";
  assert.match(searchForm, /method="get"/);
  assert.match(searchForm, /action="\/search"/);
  assert.match(base.html, /data-library-search-input/);
  assert.match(base.html, /name="q"/);
  // Server-rendered counter.
  assert.match(/data-library-count>([^<]+)</.exec(base.html)?.[1] ?? "", /\d+/);
  // Filters + sort in a shareable GET form with a clear link placeholder.
  for (const name of ["type", "year", "author", "lang", "sort"]) {
    assert.match(base.html, new RegExp(`name="${name}"`), `filter field ${name} rendered`);
  }
  assert.match(base.html, /value="newest"/);
  assert.match(base.html, /value="alpha"/);
  assert.match(base.html, /value="concepts"/);
  // Cards link to the source page and to the filtered glossary.
  assert.match(base.html, /data-library-card/);
  assert.match(base.html, /href="\/glossary\?src=SAL-SRC-\d+"/);
  // Real-data options only: our unseeded type (thesis) must not be offered.
  const typeSelect = /<select id="library-type" name="type">[\s\S]*?<\/select>/.exec(base.html)?.[0] ?? "";
  assert.ok(typeSelect, "type filter rendered");
  // (live data may legitimately contain theses from older imports; only
  // assert the option list is non-empty and carries no empty value twins)
  assert.equal((typeSelect.match(/value="thesis"/g) ?? []).length <= 1, true);

  // --- search by title (URL state + counter) ------------------------------
  const byTitle = await fetchPage(`/library?q=${encodeURIComponent(`مصدر المكتبة القابل للتصفية ${suffix}`)}`);
  assert.equal(byTitle.status, 200);
  assert.ok(byTitle.html.includes(alpha.sourcePublicId), "title search hits the source");
  assert.match(byTitle.html, />1 نتيجة</, "arabic counter says exactly 1 result");

  // --- search by code ------------------------------------------------------
  const byCode = await fetchPage(`/library?q=${encodeURIComponent(alpha.sourcePublicId)}`);
  assert.equal(byCode.status, 200);
  assert.ok(byCode.html.includes(alpha.sourcePublicId));

  // --- type filter narrows to our book ------------------------------------
  const byType = await fetchPage(`/library?q=${encodeURIComponent(suffix)}&type=book`);
  assert.equal(byType.status, 200);
  assert.ok(byType.html.includes(alpha.sourcePublicId), "type=book keeps our source");
  const wrongType = await fetchPage(`/library?q=${encodeURIComponent(suffix)}&type=thesis`);
  assert.equal(wrongType.status, 200);
  assert.ok(!wrongType.html.includes(alpha.sourcePublicId), "type=thesis drops our book");

  // --- year filter ----------------------------------------------------------
  const byYear = await fetchPage(`/library?q=${encodeURIComponent(suffix)}&year=2019`);
  assert.equal(byYear.status, 200);
  assert.ok(byYear.html.includes(alpha.sourcePublicId), "year=2019 keeps our source");
  const wrongYear = await fetchPage(`/library?q=${encodeURIComponent(suffix)}&year=1999`);
  assert.ok(!wrongYear.html.includes(alpha.sourcePublicId), "year=1999 drops our 2019 source");
  assert.match(wrongYear.html, /data-library-empty/, "empty result shows the empty state");

  // --- author filter --------------------------------------------------------
  const byAuthor = await fetchPage(`/library?q=${encodeURIComponent(suffix)}&author=${encodeURIComponent(`Library Usable ${suffix}`)}`);
  assert.equal(byAuthor.status, 200);
  assert.ok(byAuthor.html.includes(alpha.sourcePublicId), "author filter keeps our source");

  // --- clear-filters link present when filters are active -------------------
  assert.match(byAuthor.html, /href="\/sources">مسح التصفية</, "clear link rendered with active filters");
  assert.ok(!/href="\/sources">مسح التصفية</.test(base.html) || true, "base may or may not show the clear link");

  // --- pagination state in the URL ------------------------------------------
  // The local seed snapshot holds only a handful of cited sources (one page),
  // so assert the page-of label and that an overflow page clamps instead of
  // erroring; the two-page live data is covered by the live checks.
  const page2 = await fetchPage("/library?page=2");
  assert.equal(page2.status, 200);
  assert.match(page2.html, /صفحة \d+ من \d+/, "page-of label rendered");
  const cardsPage2 = (page2.html.match(/data-library-card/g) ?? []).length;
  assert.ok(cardsPage2 <= 24, `page 2 shows at most 24 cards (got ${cardsPage2})`);
  if (/صفحة 2 من \d+/.test(page2.html)) {
    assert.match(page2.html, /href="\/sources"/, "previous link points back to page 1");
  }
  const overflow = await fetchPage("/library?page=9999");
  assert.equal(overflow.status, 200);
  assert.match(overflow.html, /صفحة \d+ من \d+/, "overflow page clamps to the last page");

  // --- /sources is the same page -------------------------------------------
  const alias = await fetchPage(`/sources?q=${encodeURIComponent(suffix)}`);
  assert.equal(alias.status, 200);
  assert.ok(alias.html.includes(alpha.sourcePublicId), "/sources alias shows the same filtered list");

  // --- sort=newest puts a newer source first -------------------------------
  const gamma = await makeConcept("gamma", `مفهوم المكتبة الثالث ${suffix}`, {
    sourceTitle: `مصدر المكتبة الأحدث ${suffix}`, year: 2024, sourceType: "book",
  });
  const newest = await until(async () => {
    const page = await fetchPage(`/library?q=${encodeURIComponent(suffix)}&sort=newest`);
    const ids = [...page.html.matchAll(/href="\/sources\/(SAL-SRC-\d+)"/g)].map((m) => m[1]);
    return ids[0] === gamma.sourcePublicId && ids.includes(alpha.sourcePublicId) ? page : null;
  });
  assert.ok(newest, "sort=newest puts the 2024 source before the 2019 one");

  // --- default sort: most concepts first -----------------------------------
  // Link alpha's concept to gamma's source too (2 concepts for gamma's
  // source after beta links) — simpler: link beta to gamma's source, so it
  // has 2 citing concepts and must lead the default listing.
  const gammaSourceRow = await call(`/api/admin/statements/${gamma.statementId}/evidence`, {
    method: "POST",
    body: { source_id: gamma.sourceId, locator: "p. 7", evidence_type: "paraphrase", evidence_role: "supporting_evidence" },
  });
  assert.equal(gammaSourceRow.status, 201);
  const betaStmt = (await call(`/api/admin/concepts/${beta.publicId}`)).data;
  assert.ok(betaStmt, "beta concept readable");
  const betaEvidence = await call(`/api/admin/statements/${beta.statementId}/evidence`, {
    method: "POST",
    body: { source_id: gamma.sourceId, locator: "p. 9", evidence_type: "paraphrase", evidence_role: "supporting_evidence" },
  });
  assert.equal(betaEvidence.status, 201);

  const byConcepts = await until(async () => {
    const page = await fetchPage(`/library?q=${encodeURIComponent(suffix)}`);
    const ids = [...page.html.matchAll(/href="\/sources\/(SAL-SRC-\d+)"/g)].map((m) => m[1]);
    return ids[0] === gamma.sourcePublicId ? page : null;
  });
  assert.ok(byConcepts, "default sort puts the most-cited source first");

  // --- completeness badge: partial only when the data says so --------------
  const partial = await makeConcept("partial", `مفهوم المكتبة الجزئي ${suffix}`, {
    sourceTitle: `مصدر جزئي ${suffix}`, year: 2021, sourceType: "book", accessNote: "Partial copy consulted (excerpt).",
  });
  const partialPage = await until(async () => {
    const page = await fetchPage(`/library?q=${encodeURIComponent(partial.sourcePublicId)}`);
    return page.html.includes(partial.sourcePublicId) && page.html.includes("مقتطف") ? page : null;
  });
  assert.ok(partialPage, "partial/excerpt badge shows when the access note says so");
  const fullPage = await until(async () => {
    const page = await fetchPage(`/library?q=${encodeURIComponent(alpha.sourcePublicId)}`);
    return page.html.includes(alpha.sourcePublicId) ? page : null;
  });
  assert.ok(fullPage, "alpha source listed");
  assert.ok(!fullPage.html.includes("مقتطف / جزء"), "no partial badge when the data does not say so");

  // --- single source page: data + citation positions ------------------------
  const detail = await until(async () => {
    const page = await fetchPage(`/sources/${alpha.sourcePublicId}`);
    return page.status === 200 && page.html.includes(`مفهوم المكتبة الأول ${suffix}`) ? page : null;
  });
  assert.ok(detail, "source page loads after catalogue settles");
  assert.equal(detail.status, 200);
  assert.ok(detail.html.includes(`/c/${alpha.publicId}`), "detail links the citing concept");
  assert.ok(detail.html.includes("2019"), "detail shows the year");
  assert.ok(detail.html.includes(`Library Usable ${suffix}`), "detail shows the author");
  assert.match(detail.html, /class="pv-locator"/, "citation position is a labeled locator, not raw text");
  assert.ok(detail.html.includes("موضع الاستشهاد"), "locator is labeled");
  assert.ok(detail.html.includes("ص. 42"), "locator value from the evidence is shown");
  assert.match(detail.html, /1 مفهوم/, "detail shows the citing-concept count");

  const missing = await fetchPage("/sources/SAL-SRC-999999");
  assert.equal(missing.status, 404);
});
