import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

test("glossary: search field, counter, filters, sort and pagination live in the URL", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agent = await call("/api/admin/agents", { method: "POST", body: { display_name: `Glossary Usable ${suffix}`, agent_type: "person" } });
  assert.equal(agent.status, 201);
  const agentId = agent.data.id;

  async function makeConcept(slug, ar, opts = {}) {
    const concept = await call("/api/admin/concepts", {
      method: "POST",
      body: { canonical_slug: `gu-${slug}-${suffix}`, page_title: ar, scope: "general", concept_class: opts.conceptClass ?? "field" },
    });
    assert.equal(concept.status, 201, JSON.stringify(concept.data));
    const label = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
      method: "POST", body: { lang: "ar", label_type: "preferred", text: ar },
    });
    assert.equal(label.status, 201);
    await publish("labels", label.data.id, agentId);
    if (opts.alt) {
      const alt = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
        method: "POST", body: { lang: "ar", label_type: "alternative", text: opts.alt },
      });
      assert.equal(alt.status, 201, JSON.stringify(alt.data));
      await publish("labels", alt.data.id, agentId);
    }
    const stmt = await call(`/api/admin/concepts/${concept.data.id}/statements`, {
      method: "POST",
      body: { lang: "ar", statement_type: "definition", authorship_type: "original", text: `تعريف ${ar}. جملة ثانية.`, responsible_agent_id: agentId },
    });
    assert.equal(stmt.status, 201);
    await publish("statements", stmt.data.id, agentId);
    assert.equal((await call(`/api/admin/concepts/${concept.data.id}/publish`, { method: "POST" })).status, 200);
    let statementId = stmt.data.id;
    if (opts.sourceTitle) {
      const src = await call("/api/admin/sources", {
        method: "POST",
        body: { title: opts.sourceTitle, year: 2020, source_type: "book", author_agent_id: agentId, access_note: "Citation only" },
      });
      assert.equal(src.status, 201);
      const ev = await call(`/api/admin/statements/${statementId}/evidence`, {
        method: "POST",
        body: { source_id: src.data.id, locator: "p. 1", evidence_type: "paraphrase", evidence_role: "supporting_evidence" },
      });
      assert.equal(ev.status, 201, JSON.stringify(ev.data));
    }
    return { publicId: concept.data.public_id, statementId };
  }

  const alpha = await makeConcept("alpha", `مكتبة وطنية ${suffix}`, { alt: `مكتبة قومية ${suffix}`, sourceTitle: `مصدر القاموس ${suffix}` });
  const beta = await makeConcept("beta", `أرشيف جامعي ${suffix}`, { conceptClass: "process" });
  // One relation so beta sorts above alpha under sort=relations.
  const rel = await call("/api/admin/relations", {
    method: "POST",
    body: { from_public_id: beta.publicId, to_public_id: alpha.publicId, relation_type: "related", status: "approved" },
  });
  assert.equal(rel.status, 201, JSON.stringify(rel.data));

  // --- base page structure -------------------------------------------------
  const base = await fetchPage("/glossary");
  assert.equal(base.status, 200);
  // No-JS search: the same field is a plain form to /search.
  const searchForm = /<form[^>]*data-glossary-search-form[^>]*>/.exec(base.html)?.[0] ?? "";
  assert.match(searchForm, /method="get"/);
  assert.match(searchForm, /action="\/search"/);
  assert.match(base.html, /data-glossary-search-input/);
  assert.match(base.html, /name="q"/);
  // Server-rendered counter.
  const countMatch = /data-glossary-count>([^<]+)</.exec(base.html);
  assert.ok(countMatch, "results counter rendered");
  // Filters + sort in a shareable GET form with clear link.
  assert.match(base.html, /name="type"/);
  assert.match(base.html, /name="src"/);
  assert.match(base.html, /name="sort"/);
  assert.match(base.html, /value="newest"/);
  assert.match(base.html, /value="relations"/);
  // Cards: name + type chip + excerpt + relation count + page link.
  assert.match(base.html, /data-glossary-card/);
  assert.match(base.html, /pv-latest-type/);
  // Pager carries "page x of y" when there is more than one page.
  const pageOf = /glossaryPageOf|صفحة (\d+) من (\d+)/.exec(base.html);
  assert.ok(pageOf, "page-of label rendered");

  // --- search by name (URL state + counter) --------------------------------
  const byName = await fetchPage(`/glossary?q=${encodeURIComponent(`مكتبة وطنية ${suffix}`)}`);
  assert.equal(byName.status, 200);
  assert.ok(byName.html.includes(`/c/${alpha.publicId}`), "name search hits the concept");
  assert.match(byName.html, />1 نتيجة</, "counter says exactly 1 result");

  // --- search by code -------------------------------------------------------
  const byCode = await fetchPage(`/glossary?q=${encodeURIComponent(alpha.publicId)}`);
  assert.equal(byCode.status, 200);
  assert.ok(byCode.html.includes(`/c/${alpha.publicId}`));

  // --- alternative-label match is flagged -----------------------------------
  const byAlt = await fetchPage(`/glossary?q=${encodeURIComponent(`قومية ${suffix}`)}`);
  assert.equal(byAlt.status, 200);
  assert.ok(byAlt.html.includes(`/c/${alpha.publicId}`));
  assert.ok(byAlt.html.includes(`مكتبة قومية ${suffix}`), "matched alternative label is shown");
  assert.ok(byAlt.html.includes("تسمية بديلة"), "alternative match is explained");

  // --- type filter -----------------------------------------------------------
  const byType = await fetchPage(`/glossary?q=${encodeURIComponent(suffix)}&type=process`);
  assert.equal(byType.status, 200);
  assert.ok(byType.html.includes(`/c/${beta.publicId}`), "type filter keeps field=process concept");
  assert.ok(!byType.html.includes(`/c/${alpha.publicId}`), "type filter drops the field concept");

  // --- source filter ---------------------------------------------------------
  // The source option list is sorted by concept count desc; the new source
  // has 1 concept, so just check the filter narrows to the linked concept.
  // Catalogue rebuilds are async; retry the read until our source option
  // (and the concept it backs) is visible in the current snapshot.
  let bySrc = null;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const sp = await fetchPage(`/glossary?q=${encodeURIComponent(suffix)}`);
    // Scope the option to this run's unique suffix so older test runs with
    // the same title prefix cannot be selected.
    const opt = new RegExp(`<option value="(SAL-SRC-\\d+)">مصدر القاموس ${suffix} \\(`).exec(sp.html);
    if (!opt) { await new Promise((r) => setTimeout(r, 1000)); continue; }
    const candidate = await fetchPage(`/glossary?q=${encodeURIComponent(suffix)}&src=${opt[1]}`);
    if (candidate.html.includes(`/c/${alpha.publicId}`)) { bySrc = candidate; break; }
    await new Promise((r) => setTimeout(r, 1000));
  }
  assert.ok(bySrc, "source filter keeps the linked concept (after catalogue settles)");
  assert.equal(bySrc.status, 200);
  assert.ok(!bySrc.html.includes(`/c/${beta.publicId}`), "source filter drops unlinked concept");

  // --- sort=relations: beta (1 relation) before alpha (0 incoming counted) --
  // Relations are directed in the snapshot; from beta -> alpha counts on beta.
  const byRel = await fetchPage(`/glossary?q=${encodeURIComponent(suffix)}&sort=relations`);
  assert.equal(byRel.status, 200);
  const iBeta = byRel.html.indexOf(`/c/${beta.publicId}`);
  const iAlpha = byRel.html.indexOf(`/c/${alpha.publicId}`);
  assert.ok(iBeta >= 0 && iAlpha >= 0 && iBeta < iAlpha, "sort=relations puts the concept with a relation first");

  // --- no results state --------------------------------------------------------
  const none = await fetchPage(`/glossary?q=${encodeURIComponent(`لا-يوجد-شيء-${suffix}`)}`);
  assert.equal(none.status, 200);
  assert.ok(none.html.includes("لا توجد نتائج مطابقة"), "empty state shown for zero hits");
  assert.match(none.html, />0 نتيجة</);

  // --- pagination: 24 per page, prev/next + page-of in URL -------------------
  // On a small local catalogue there may be fewer than 3 pages (page clamps);
  // when a page 2 exists, its pager must carry prev/next + page-of in the URL.
  const page2 = await fetchPage(`/glossary?page=2`);
  assert.equal(page2.status, 200);
  const page2Of = /صفحة 2 من (\d+)/.exec(page2.html);
  if (page2Of) {
    assert.ok(Number(page2Of[1]) >= 2, "page-of total at least 2");
    assert.ok(page2.html.includes("page=1") || /السابق/.test(page2.html), "page 2 has a previous link");
    const page3 = await fetchPage(`/glossary?page=3`);
    assert.equal(page3.status, 200);
    assert.ok(/صفحة 3 من/.test(page3.html) || Number(page2Of[1]) === 2, "page 3 renders when it exists");
  }

  // Card count on a full page must not exceed 24.
  const full = await fetchPage(`/glossary`);
  const cards = (full.html.match(/data-glossary-card/g) ?? []).length;
  assert.ok(cards > 0 && cards <= 24, `page shows at most 24 cards, got ${cards}`);

  // --- clear filters link returns to bare /glossary --------------------------
  const cleared = await fetchPage(`/glossary?q=${encodeURIComponent(suffix)}`);
  assert.ok(cleared.html.includes(`href="/glossary">مسح التصفية`), "clear-filters link present when filtered");
});

test("glossary instant filter is progressive and token-based (no CDN)", () => {
  const repoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const js = readFileSync(path.join(repoDir, "web", "preview.js"), "utf8");
  assert.match(js, /data-glossary-search-input/, "instant filter wires the search input");
  assert.match(js, /data-glossary-filter-toggle/, "mobile filter toggle wired");
  assert.doesNotMatch(js, /cdn\.|unpkg|jsdelivr/i);
  const css = readFileSync(path.join(repoDir, "web", "preview.css"), "utf8");
  assert.match(css, /\.glossary-filter-toggle/, "filter toggle styled");
  assert.match(css, /max-width: 640px/, "mobile breakpoint present");
});
