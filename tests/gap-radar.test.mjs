import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import {
  computeLanguageGaps,
  computeRelationGaps,
  compareSitemapSets,
  nearestConcept,
  sanitizeZeroQuery,
  csvEscape
} from "../worker/src/lib/gap-rules.ts";

const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

function loadGap() {
  let fetchCalls = 0;
  let xhrCalls = 0;
  const sandbox = {
    window: {},
    globalThis: {},
    Date,
    Math,
    setTimeout,
    clearTimeout,
    fetch: () => { fetchCalls += 1; throw new Error("gap radar must never use fetch"); },
    XMLHttpRequest: function () { xhrCalls += 1; throw new Error("gap radar must never use XHR"); }
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(read("web/write-gap.js"), sandbox, { filename: "write-gap.js" });
  const G = sandbox.window.SAL_WRITE_GAP || sandbox.SAL_WRITE_GAP;
  return { G, fetchCalls: () => fetchCalls, xhrCalls: () => xhrCalls };
}

async function call(apiPath, { method = "GET", body, auth, cookie, headers: extraHeaders = {} } = {}) {
  const headers = { accept: "application/json", ...extraHeaders };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth) headers.authorization = `Bearer ${auth}`;
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${apiPath}`, {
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
  return { status: response.status, data, raw, headers: response.headers };
}

async function page(apiPath, { auth, cookie } = {}) {
  const headers = { accept: "text/html" };
  if (auth) headers.authorization = `Bearer ${auth}`;
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${apiPath}`, { headers });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

function sessionCookieFrom(headers) {
  const setCookie = headers.get("set-cookie") ?? headers.getSetCookie?.()?.[0] ?? "";
  const match = /sal-session=([^;]+)/.exec(setCookie);
  return match ? `sal-session=${match[1]}` : null;
}

async function createAgent(suffix) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    auth: token,
    body: { display_name: `Gap Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201, "agent create");
  return agent.data.id;
}

async function createPublishedConcept(agentId, suffix, tag, labelText) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    auth: token,
    body: {
      canonical_slug: `gap-${tag}-${suffix}`,
      page_title: `صفحة ${labelText}`,
      scope: "general",
      concept_class: "process"
    }
  });
  assert.equal(concept.status, 201, "concept create");
  const label = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
    method: "POST",
    auth: token,
    body: { lang: "ar", label_type: "preferred", text: labelText }
  });
  assert.equal(label.status, 201, "label create");
  const statement = await call(`/api/admin/concepts/${concept.data.id}/statements`, {
    method: "POST",
    auth: token,
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف ${labelText} في علوم المعلومات`,
      responsible_agent_id: agentId
    }
  });
  assert.equal(statement.status, 201, "statement create");
  for (const [kind, id] of [["labels", label.data.id], ["statements", statement.data.id]]) {
    const submitted = await call(`/api/admin/${kind}/${id}/submit`, { method: "POST", auth: token });
    assert.equal(submitted.status, 200, `${kind} submit`);
    const approved = await call(`/api/admin/${kind}/${id}/approve`, {
      method: "POST",
      auth: token,
      body: { reviewer_agent_id: agentId }
    });
    assert.equal(approved.status, 200, `${kind} approve`);
    const published = await call(`/api/admin/${kind}/${id}/publish`, { method: "POST", auth: token });
    assert.equal(published.status, 200, `${kind} publish`);
  }
  const publishedConcept = await call(`/api/admin/concepts/${concept.data.id}/publish`, {
    method: "POST",
    auth: token
  });
  assert.equal(publishedConcept.status, 200, "concept publish");
  return { publicId: concept.data.public_id, conceptId: concept.data.id };
}

// ---- pure knowledge rules -------------------------------------------------

test("gap rules: language gaps count missing labels and definitions for ar/en/fr", () => {
  const concepts = [
    { id: 1, public_id: "SAL-CON-000001", canonical_url: "/c/SAL-CON-000001", page_title: "فهرسة" },
    { id: 2, public_id: "SAL-CON-000002", canonical_url: "/c/SAL-CON-000002", page_title: "أرشيف" },
    { id: 3, public_id: "SAL-CON-000003", canonical_url: "/c/SAL-CON-000003", page_title: "مكتبة" }
  ];
  const labels = [
    { concept_id: 1, lang: "ar", text: "فهرسة" },
    { concept_id: 1, lang: "en", text: "Cataloging" },
    { concept_id: 1, lang: "fr", text: "Catalogage" },
    { concept_id: 2, lang: "ar", text: "أرشيف" },
    { concept_id: 3, lang: "ar", text: "مكتبة" }
  ];
  const definitions = [
    { concept_id: 1, lang: "ar", text: "تعريف" },
    { concept_id: 1, lang: "en", text: "definition" },
    { concept_id: 1, lang: "fr", text: "définition" },
    { concept_id: 2, lang: "ar", text: "تعريف" },
    { concept_id: 3, lang: "ar", text: "تعريف" }
  ];
  const gaps = computeLanguageGaps(concepts, labels, definitions);
  assert.equal(gaps.length, 2, "concept 1 has full coverage");
  assert.deepEqual(gaps.map((g) => g.public_id), ["SAL-CON-000002", "SAL-CON-000003"]);
  for (const gap of gaps) {
    assert.equal(gap.impact, 4);
    assert.equal(gap.missing_label_count, 2);
    assert.equal(gap.missing_definition_count, 2);
    assert.deepEqual(gap.missing, [
      { lang: "en", missing: ["label", "definition"] },
      { lang: "fr", missing: ["label", "definition"] }
    ]);
  }
  // A blank label or definition does not count as coverage.
  const blank = computeLanguageGaps([concepts[0]], [{ concept_id: 1, lang: "ar", text: "  " }], []);
  assert.equal(blank[0].impact, 6);
  assert.equal(blank[0].missing_count, 3);
});

test("gap rules: relation orphans, isolated nodes and separate connected groups", () => {
  const concepts = [1, 2, 3, 4, 5, 6].map((id) => ({
    id,
    public_id: `SAL-CON-00000${id}`,
    canonical_url: `/c/SAL-CON-00000${id}`,
    page_title: `مفهوم ${id}`
  }));
  const edges = [
    { from_concept_id: 1, to_concept_id: 2 },
    { from_concept_id: 2, to_concept_id: 3 },
    { from_concept_id: 4, to_concept_id: 5 },
    { from_concept_id: 1, to_concept_id: 6 }
  ];
  const result = computeRelationGaps(concepts, edges);
  assert.deepEqual(result.orphans.map((o) => o.concept_id), []);
  assert.deepEqual(result.isolated.map((o) => o.concept_id), [3, 4, 5, 6]);
  assert.equal(result.components.length, 1, "only the smaller size-2 group is separate");
  assert.equal(result.components[0].size, 2);
  assert.equal(result.components[0].edges, 1);
  assert.deepEqual(result.components[0].members.map((m) => m.concept_id).sort(), [4, 5]);
  assert.equal(result.degreeById[1], 2);
  assert.equal(result.degreeById[2], 2);
  assert.equal(result.degreeById[3], 1);

  const withOrphan = computeRelationGaps(concepts, []);
  assert.equal(withOrphan.orphans.length, 6);
  assert.equal(withOrphan.components.length, 0);
  assert.equal(withOrphan.isolated.length, 0);
});

test("gap rules: sitemap comparison, nearest concept, zero-query sanitizing and CSV escaping", () => {
  const cmp = compareSitemapSets(["A", "B", "C"], ["B", "C", "D"]);
  assert.deepEqual(cmp.missing, ["A"]);
  assert.deepEqual(cmp.stale, ["D"]);
  const same = compareSitemapSets(["A"], ["A"]);
  assert.deepEqual(same.missing, []);
  assert.deepEqual(same.stale, []);

  const labels = [
    { concept_id: 1, public_id: "SAL-CON-000001", canonical_url: "/c/SAL-CON-000001", title: "فهرسة", lang: "ar", text: "فهرسة" },
    { concept_id: 2, public_id: "SAL-CON-000002", canonical_url: "/c/SAL-CON-000002", title: "أرشيف", lang: "ar", text: "أرشيف رقمي" },
    { concept_id: 3, public_id: "SAL-CON-000003", canonical_url: "/c/SAL-CON-000003", title: "الواقع المعزز", lang: "ar", text: "AR" }
  ];
  assert.equal(nearestConcept("فهرسه", labels)?.public_id, "SAL-CON-000001");
  assert.equal(nearestConcept("ارشيف رقمي", labels)?.public_id, "SAL-CON-000002");
  assert.equal(nearestConcept("zzzzqqqq", labels), null);
  assert.equal(nearestConcept("zzqxradar", labels), null, "short acronym label must not match inside a long word");
  assert.equal(nearestConcept("ar", labels)?.public_id, "SAL-CON-000003", "short label still matches exactly");
  assert.equal(nearestConcept("", labels), null);

  const clean = sanitizeZeroQuery("  زززز test@example.org https://example.org/x +201001234567  ");
  assert.ok(clean);
  assert.equal(clean.query_display, "زززز");
  assert.ok(!clean.query_display.includes("@"));
  assert.ok(!clean.query_normalized.includes("http"));
  assert.equal(sanitizeZeroQuery("test@example.org"), null);
  assert.equal(sanitizeZeroQuery("   "), null);
  // No PII fields exist in the sanitized shape.
  assert.deepEqual(Object.keys(clean).sort(), ["query_display", "query_normalized"]);

  assert.equal(csvEscape("plain"), "plain");
  assert.equal(csvEscape('a,"b"\nc'), '"a,""b""\nc"');
  assert.equal(csvEscape(12), "12");
  assert.equal(csvEscape(null), "");
});

// ---- editor gap radar (local module) --------------------------------------

const longSentence = Array.from({ length: 40 }, (_, i) => `كلمة${i + 1}`).join(" ");
const gapHtml = [
  "<h1>مقدمة</h1>",
  '<p>نص تمهيدي قصير عن الفهرسة (Smith, 2020) ومرجع (Jones, 2019) [1] [3] <a href="/missing-page">رابط مكسور</a> <a href="/c/SAL-CON-000001">مفهوم</a> <a href="#nope">مرساة</a> <a href="#ok">مرساة سليمة</a> <span id="ok"></span></p>',
  "<h2>عنوان فرعي بلا نص</h2>",
  "<h2>قسم قصير</h2><p>كلمتان فقط</p>",
  `<h2>قسم طويل</h2><p>${longSentence} [3]</p>`
].join("");
const gapSources = [
  { id: "s1", title: "كتاب في الفهرسة", authors: ["Smith"], year: "2020", url: "https://example.org/a" },
  { id: "s2", title: "مرجع غير مذكور", authors: ["Other"], year: "2022", url: "https://example.org/b" },
  { id: "s3", title: "كتاب في الفهرسة", authors: ["Smith"], year: "2020", url: "https://example.org/a" }
];

test("editor gap radar: all gap types from one known draft with exact counts", () => {
  const { G, fetchCalls, xhrCalls } = loadGap();
  const result = G.analyze({ html: gapHtml, title: "مسودة", sources: gapSources, lang: "ar" });
  const t = result.totals.byType;
  assert.equal(t.empty_section, 1);
  assert.equal(t.short_section, 1);
  assert.equal(t.long_sentence, 1);
  assert.equal(t.no_references, undefined, "draft has sources so no_references is absent");
  assert.equal(t.source_not_mentioned, 1);
  assert.equal(t.unlinked_citation, 1);
  assert.equal(t.broken_internal_link, 2);
  assert.equal(t.duplicate_reference, 1);
  assert.equal(t.reference_numbers_not_sequential, 1);
  assert.equal(result.totals.total, 9);

  const emptyHeading = result.gaps.find((g) => g.type === "empty_section");
  assert.equal(emptyHeading.subtype, "empty_subheading");
  assert.match(emptyHeading.matchText, /عنوان فرعي بلا نص/);

  const short = result.gaps.find((g) => g.type === "short_section");
  assert.equal(short.params.words, 2);
  const long = result.gaps.find((g) => g.type === "long_sentence");
  assert.equal(long.params.words, 41, "40 words plus the [3] marker");
  const unlinked = result.gaps.find((g) => g.type === "unlinked_citation");
  assert.match(unlinked.matchText, /Jones/);
  const mentioned = result.gaps.find((g) => g.type === "source_not_mentioned");
  assert.equal(mentioned.sourceId, "s2");
  const dup = result.gaps.find((g) => g.type === "duplicate_reference");
  assert.equal(dup.sourceId, "s3");
  const seq = result.gaps.find((g) => g.type === "reference_numbers_not_sequential");
  assert.equal(seq.params.actual, 3);
  assert.equal(seq.params.expected, 2);
  assert.ok(result.gaps.filter((g) => g.type === "broken_internal_link").some((g) => g.params.href === "/missing-page"));
  assert.ok(result.gaps.filter((g) => g.type === "broken_internal_link").some((g) => g.params.href === "#nope"));

  // Order: no_references first, then deterministic grouping.
  const noRef = G.analyze({ html: "<p>نص عربي قصير بدون مراجع.</p>", title: "", sources: [], lang: "ar" });
  assert.equal(noRef.totals.byType.no_references, 1);
  assert.equal(noRef.gaps[0].type, "no_references");

  // Empty draft gives no gaps.
  const empty = G.analyze({ html: "", title: "", sources: [], lang: "ar" });
  assert.equal(empty.totals.total, 0);

  // Local only: no network API was touched.
  assert.equal(fetchCalls(), 0);
  assert.equal(xhrCalls(), 0);
});

test("editor gap radar: trilingual descriptions, localizations and location text", () => {
  const { G } = loadGap();
  const result = G.analyze({ html: gapHtml, title: "مسودة", sources: gapSources, lang: "ar" });
  const languages = ["ar", "en", "fr"];
  for (const gap of result.gaps) {
    const texts = languages.map((lang) => G.describe(gap, lang));
    for (let i = 0; i < texts.length; i += 1) {
      assert.equal(typeof texts[i], "string");
      assert.ok(texts[i].length > 5, `description exists for ${gap.type} in ${languages[i]}`);
      assert.ok(!/undefined/.test(texts[i]));
    }
    assert.notEqual(texts[0], texts[1], `ar/en differ for ${gap.type}`);
    assert.notEqual(texts[1], texts[2], `en/fr differ for ${gap.type}`);
    for (const lang of languages) {
      const loc = G.locationText(gap, lang);
      assert.equal(typeof loc, "string");
      assert.ok(loc.length > 0, `location exists for ${gap.type} in ${lang}`);
    }
  }
});

test("editor gap radar: sentence threshold is 35 words", () => {
  const { G } = loadGap();
  const words = (count) => Array.from({ length: count }, (_, i) => `كلمة${i + 1}`).join(" ");
  const ok = G.analyze({ html: `<p>${words(35)}</p>`, title: "", sources: [], lang: "ar" });
  assert.equal(ok.totals.byType.long_sentence, undefined);
  const bad = G.analyze({ html: `<p>${words(36)}</p>`, title: "", sources: [], lang: "ar" });
  assert.equal(bad.totals.byType.long_sentence, 1);
});

// ---- static UI and offline checks -----------------------------------------

test("gap radar static: admin page is noindex and self-contained; editor page wiring is local", async () => {
  const adminHtml = read("web/admin/gap-radar.html");
  assert.match(adminHtml, /<meta name="robots" content="noindex, nofollow">/);
  assert.ok(!/<script[^>]+src=/i.test(adminHtml), "admin gap radar uses no external scripts");
  assert.ok(!/https?:\/\/(?!example)/i.test(adminHtml.match(/<script[\s\S]*<\/script>/i)?.[0] ?? ""), "no CDN in inline script");
  assert.match(adminHtml, /\/api\/admin\/gap-radar/);
  assert.match(adminHtml, /text\/csv|gap-radar\.csv|format=csv/);
  assert.match(adminHtml, /@media \(max-width:\s*390px\)|@media \(max-width:\s*480px\)|@media \(max-width:\s*640px\)/);

  const sw = read("web/write-sw.js");
  assert.ok(sw.includes('"/write-gap.js"'));
  assert.ok(sw.indexOf('"/write-gap.js"') < sw.indexOf('"/write.js"'));
  const swAssets = sw.slice(sw.indexOf("var CORE_ASSETS"), sw.indexOf("];", sw.indexOf("var CORE_ASSETS")));
  assert.ok(swAssets.includes('"/write-gap.js"'));

  const gapModule = read("web/write-gap.js");
  assert.ok(!/\bfetch\s*\(/.test(gapModule), "editor gap module has no fetch");
  assert.ok(!/XMLHttpRequest/.test(gapModule), "editor gap module has no XHR");
  const writeJs = read("web/write.js");
  const gapBlock = writeJs.slice(writeJs.indexOf("local draft gap radar"), writeJs.indexOf("// ---- start"));
  assert.ok(gapBlock.includes("GAP.analyze"));
  assert.ok(gapBlock.includes("goToDraftResult"));
  assert.ok(gapBlock.includes("goToReadingResult"));
  assert.ok(!/\bfetch\s*\(/.test(gapBlock), "gap radar UI code makes no network requests");

  const css = read("web/write.css");
  assert.match(css, /\.write-gap-panel/);
  assert.match(css, /@media \(max-width:\s*480px\)\s*\{[\s\S]*?\.write-gap-panel/);

  const ar = await page("/write");
  const en = await page("/en/write");
  const fr = await page("/fr/write");
  assert.equal(ar.status, 200);
  assert.equal(en.status, 200);
  assert.equal(fr.status, 200);
  assert.match(ar.html, /data-offline-version="2026-12-30-gap-1"/);
  assert.match(ar.html, /id="write-gap-panel"/);
  assert.match(ar.html, /id="write-gap-open"/);
  assert.match(ar.html, /رادار الفجوات/);
  assert.match(ar.html, /روح للمكان/);
  assert.match(en.html, /Draft gap radar/);
  assert.match(en.html, /Go to place/);
  assert.match(fr.html, /Radar des lacunes du brouillon/);
  assert.match(fr.html, /Aller au passage/);
  for (const html of [ar.html, en.html, fr.html]) {
    const sem = html.indexOf("/write-semantic.js");
    const gap = html.indexOf("/write-gap.js");
    const main = html.indexOf("/write.js");
    assert.ok(sem > 0 && gap > sem && main > gap, "script order: semantic, gap, main");
  }
});

// ---- API and live server checks -------------------------------------------

test("gap radar API: admin only (403), noindex, JSON and CSV", { skip }, async () => {
  for (const auth of [null, "wrong-token"]) {
    const api = await call("/api/admin/gap-radar", { auth });
    assert.equal(api.status, 403, "bad auth gets 403");
    assert.match(api.headers.get("x-robots-tag") ?? "", /noindex/);
    const html = await page("/admin/gap-radar", { auth });
    assert.equal(html.status, 403);
    assert.match(html.headers.get("x-robots-tag") ?? "", /noindex/);
    assert.match(html.html, /noindex/);
  }

  const suffix = Date.now().toString(36);
  const reg = await call("/api/auth/register", {
    method: "POST",
    body: { email: `gap-viewer-${suffix}@example.com`, display_name: "Gap Viewer", password: "secret-password-123" }
  });
  assert.equal(reg.status, 201);
  const cookie = sessionCookieFrom(reg.headers);
  assert.ok(cookie, "session cookie");
  const userApi = await call("/api/admin/gap-radar", { cookie });
  assert.equal(userApi.status, 403, "regular signed-in user gets 403");
  const userPage = await page("/admin/gap-radar", { cookie });
  assert.equal(userPage.status, 403);

  const ownerApi = await call("/api/admin/gap-radar", { auth: token });
  assert.equal(ownerApi.status, 200);
  assert.match(ownerApi.headers.get("x-robots-tag") ?? "", /noindex/);
  assert.match(ownerApi.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(ownerApi.data.filters.type, "all");
  assert.equal(ownerApi.data.filters.lang, "all");
  assert.equal(ownerApi.data.filtered_count, ownerApi.data.gaps.length);
  assert.equal(ownerApi.data.summary.total_gaps, ownerApi.data.gaps.length);
  for (let i = 1; i < ownerApi.data.gaps.length; i += 1) {
    assert.ok(ownerApi.data.gaps[i - 1].impact >= ownerApi.data.gaps[i].impact, "gaps sorted by impact desc");
  }
  assert.ok(ownerApi.data.summary.total_impact > 0);
  assert.equal(ownerApi.data.sources.database, "D1");
  assert.equal(ownerApi.data.sources.zero_log_table, "search_zero_logs");

  const ownerPage = await page("/admin/gap-radar", { auth: token });
  assert.equal(ownerPage.status, 200);
  assert.match(ownerPage.headers.get("x-robots-tag") ?? "", /noindex/);
  assert.match(ownerPage.html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(ownerPage.html, /رادار الفجوات/);
  assert.ok(!/<script[^>]+src=/i.test(ownerPage.html));

  // Filters and CSV.
  const filtered = await call("/api/admin/gap-radar?type=language&lang=fr", { auth: token });
  assert.equal(filtered.status, 200);
  assert.ok(filtered.data.gaps.every((gap) => gap.type === "language" && gap.languages.includes("fr")));
  assert.equal(filtered.data.filtered_count, filtered.data.gaps.length);
  const sortedAgain = filtered.data.gaps.every((g, i, arr) => i === 0 || arr[i - 1].impact >= g.impact);
  assert.ok(sortedAgain);
  const langOnly = await call("/api/admin/gap-radar?lang=en", { auth: token });
  assert.ok(langOnly.data.gaps.every((gap) => gap.lang === "en" || gap.languages.includes("en")));

  const csv = await call("/api/admin/gap-radar.csv?type=language&lang=fr", { auth: token });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type") ?? "", /text\/csv/);
  assert.match(csv.headers.get("content-disposition") ?? "", /attachment; filename="gap-radar-\d{4}-\d{2}-\d{2}\.csv"/);
  assert.match(csv.headers.get("x-robots-tag") ?? "", /noindex/);
  const csvLines = csv.raw.split("\r\n").filter((line) => line.length > 0);
  assert.equal(csvLines[0], "type,subtype,lang,title,public_id,url,impact,numbers_json,detail_json");
  assert.equal(csvLines.length, filtered.data.gaps.length + 1);
  const csvAlt = await call("/api/admin/gap-radar?type=language&lang=fr&format=csv", { auth: token });
  assert.equal(csvAlt.status, 200);
  assert.equal(csvAlt.raw, csv.raw);
  const csvDenied = await call("/api/admin/gap-radar.csv", { auth: "wrong-token" });
  assert.equal(csvDenied.status, 403);
});

test("gap radar API: known test data changes numbers with deltas and matches /api/stats", { skip }, async () => {
  const before = await call("/api/admin/gap-radar", { auth: token });
  assert.equal(before.status, 200);
  const b = before.data;
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);

  const c1 = await createPublishedConcept(agentId, suffix, "t1", `فهرسة ${suffix}`);
  const c2 = await createPublishedConcept(agentId, suffix, "t2", `أرشيف ${suffix}`);
  const c3 = await createPublishedConcept(agentId, suffix, "t3", `مكتبة ${suffix}`);

  // After 3 new ar-only published concepts: language +3 items impact +12, orphans +3.
  const mid = (await call("/api/admin/gap-radar", { auth: token })).data;
  assert.equal(mid.summary.counts_by_type.language - b.summary.counts_by_type.language, 3);
  assert.equal(mid.summary.language_missing_slots - b.summary.language_missing_slots, 12);
  assert.equal(mid.summary.relation_orphans - b.summary.relation_orphans, 3);
  for (const concept of [c1, c2, c3]) {
    const gap = mid.gaps.find((g) => g.type === "language" && g.public_id === concept.publicId);
    assert.ok(gap, "new concept has a language gap");
    assert.equal(gap.impact, 4);
    assert.deepEqual(gap.languages, ["en", "fr"]);
    assert.equal(gap.numbers.missing_labels, 2);
    assert.equal(gap.numbers.missing_definitions, 2);
    const orphan = mid.gaps.find((g) => g.type === "relation_orphan" && g.public_id === concept.publicId);
    assert.ok(orphan, "new concept is an orphan");
    assert.equal(orphan.impact, 1);
  }

  // Connect c1-c2 and c1-c3 with approved relations: separate size-3 group, 2 isolated (degree 1).
  for (const target of [c2, c3]) {
    const rel = await call("/api/admin/relations", {
      method: "POST",
      auth: token,
      body: {
        from_public_id: c1.publicId,
        to_public_id: target.publicId,
        relation_type: "related",
        status: "approved"
      }
    });
    assert.equal(rel.status, 201, `relation create ${JSON.stringify(rel.data)}`);
  }
  const relReport = (await call("/api/admin/gap-radar", { auth: token })).data;
  assert.equal(relReport.summary.relation_orphans - b.summary.relation_orphans, 0);
  assert.equal(relReport.summary.relation_isolated - b.summary.relation_isolated, 2);
  assert.equal(relReport.summary.relation_components - b.summary.relation_components, 1);
  assert.equal(relReport.summary.relation_edges_published - b.summary.relation_edges_published, 2);
  const comp = relReport.gaps.find((g) => g.type === "relation_component" && g.detail.members.some((m) => m.public_id === c1.publicId));
  assert.ok(comp, "separate connected group is listed");
  assert.equal(comp.numbers.size, 3);
  assert.equal(comp.numbers.edges, 2);
  assert.deepEqual(comp.detail.members.map((m) => m.public_id).sort(), [c1.publicId, c2.publicId, c3.publicId].sort());
  for (const concept of [c2, c3]) {
    const iso = relReport.gaps.find((g) => g.type === "relation_isolated" && g.public_id === concept.publicId);
    assert.ok(iso, "degree-1 concept is isolated");
    assert.equal(iso.numbers.degree, 1);
  }
  assert.ok(!relReport.gaps.some((g) => g.type === "relation_isolated" && g.public_id === c1.publicId), "degree-2 c1 is not isolated");

  // A source with only a title: missing author, year and identifier.
  const sourceRes = await call("/api/admin/sources", {
    method: "POST",
    auth: token,
    body: { title: `مصدر ناقص ${suffix}`, source_type: "book" }
  });
  assert.equal(sourceRes.status, 201);
  const sourcePublicId = sourceRes.data.public_id;

  // A pending rights assessment on that source.
  const rightsRes = await call(`/api/admin/sources/${sourceRes.data.id}/rights`, {
    method: "POST",
    auth: token,
    body: { use_type: "quotation", decision: "pending" }
  });
  assert.ok(rightsRes.status === 200 || rightsRes.status === 201, `rights create ${JSON.stringify(rightsRes.data)}`);

  const trust = (await call("/api/admin/gap-radar", { auth: token })).data;
  assert.equal(trust.summary.counts_by_type.trust_source_missing_metadata - b.summary.counts_by_type.trust_source_missing_metadata, 1);
  assert.equal(trust.summary.trust_source_missing_author - b.summary.trust_source_missing_author, 1);
  assert.equal(trust.summary.trust_source_missing_year - b.summary.trust_source_missing_year, 1);
  assert.equal(trust.summary.trust_source_missing_identifier - b.summary.trust_source_missing_identifier, 1);
  const sourceGap = trust.gaps.find((g) => g.type === "trust_source_missing_metadata" && g.public_id === sourcePublicId);
  assert.ok(sourceGap, "new incomplete source is listed");
  assert.equal(sourceGap.impact, 3);
  assert.deepEqual(sourceGap.detail.missing.sort(), ["author", "identifier", "year"]);
  const rightsGap = trust.gaps.find((g) => g.type === "trust_rights_pending" && g.public_id === sourcePublicId);
  assert.ok(rightsGap, "pending rights row is listed");
  assert.equal(rightsGap.impact, 1);
  assert.equal(rightsGap.detail.use_type, "quotation");
  assert.equal(rightsGap.numbers.decision, "pending");

  // Zero-result search logging: query with email is sanitized, no PII is stored.
  const rawQuery = `zzqx${suffix} person@example.org`;
  for (let i = 0; i < 2; i += 1) {
    const search = await call(`/api/search?q=${encodeURIComponent(rawQuery)}&lang=ar`, { auth: null });
    assert.equal(search.status, 200);
    assert.equal((search.data.items ?? []).length, 0);
    assert.equal((search.data.sources ?? []).length, 0);
    assert.equal((search.data.tags ?? []).length, 0);
  }
  const zeroReport = await call("/api/admin/gap-radar?type=zero_query", { auth: token });
  assert.equal(zeroReport.status, 200);
  assert.equal(zeroReport.data.filtered_count, zeroReport.data.summary.zero_queries);
  const zeroGap = zeroReport.data.gaps.find((g) => g.detail.query_normalized === `zzqx${suffix}`);
  assert.ok(zeroGap, "zero-result query is logged as a gap");
  assert.equal(zeroGap.numbers.zero_count, 2);
  assert.equal(zeroGap.impact, 2);
  assert.ok(!zeroGap.title.includes("@"), "email was stripped from stored query");
  assert.ok(!zeroGap.detail.query_normalized.includes("@"));
  assert.deepEqual(Object.keys(zeroGap.detail).sort(), ["first_seen", "lang", "last_seen", "nearest_concept", "query_normalized"]);
  assert.ok(zeroGap.subtype === "nearest_concept_found" || zeroGap.subtype === "nearest_concept_none");
  if (zeroGap.detail.nearest_concept) {
    assert.ok(zeroGap.detail.nearest_concept.public_id.startsWith("SAL-CON-"), "nearest concept is a real published concept");
    assert.ok(zeroGap.detail.nearest_concept.similarity >= 0.33);
  }
  assert.match(zeroGap.detail.first_seen, /^\d{4}-\d{2}-\d{2}T/);
  assert.match(zeroGap.detail.last_seen, /^\d{4}-\d{2}-\d{2}T/);

  // Stats keys and values must equal /api/stats exactly.
  const publicStats = await call("/api/stats", { auth: null });
  assert.equal(publicStats.status, 200);
  const latest = (await call("/api/admin/gap-radar", { auth: token })).data;
  assert.deepEqual(Object.keys(latest.stats).sort(), Object.keys(publicStats.data).sort());
  assert.deepEqual(latest.stats, publicStats.data, "gap radar stats match /api/stats");
  assert.equal(latest.stats.concepts_published - b.stats.concepts_published, 3);
  assert.equal(latest.stats.relations_approved - b.stats.relations_approved, 2);
  assert.equal(latest.stats.sources_published - b.stats.sources_published, 1);

  // Counts by type match the full list and the filtered list.
  for (const [type, count] of Object.entries(latest.summary.counts_by_type)) {
    const filtered = await call(`/api/admin/gap-radar?type=${encodeURIComponent(type)}`, { auth: token });
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.filtered_count, count, `filter ${type} matches counts_by_type`);
    assert.ok(filtered.data.gaps.every((gap) => gap.type === type));
  }
});
