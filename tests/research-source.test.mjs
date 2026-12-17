// Research external-source tests. No real network: the local dev server runs
// with RESEARCH_FAKE=ok (worker/.dev.vars) so every provider call is answered
// by worker/src/lib/research-fake.ts with real-shape JSON fixtures. The real
// transform, D1 cache (research_cache), empty state and failure/retry paths
// run unchanged.

import assert from "node:assert/strict";
import { test } from "node:test";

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
  try { data = raw ? JSON.parse(raw) : null; } catch { /* html */ }
  return { status: response.status, data, raw, headers: response.headers };
}

async function fetchPage(path) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { accept: "text/html" } });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

let counter = 0;
function unique(prefix) {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}`;
}

function section(html, name) {
  const re = new RegExp(`<section[^>]*data-research-section="${name}"[\\s\\S]*?</section>`);
  return re.exec(html)?.[0] ?? "";
}

function sectionAttr(sec, attr) {
  return new RegExp(`${attr}="([^"]*)"`).exec(sec)?.[1] ?? "";
}

async function publishLabel(conceptId, agentId, { lang, text }) {
  const res = await call(`/api/admin/concepts/${conceptId}/labels`, {
    method: "POST",
    body: { lang, label_type: "preferred", text }
  });
  assert.equal(res.status, 201, `label: ${res.raw}`);
  const id = res.data.id;
  for (const action of ["submit", "approve", "publish"]) {
    const body = action === "approve" ? { reviewer_agent_id: agentId } : {};
    const r = await call(`/api/admin/labels/${id}/${action}`, { method: "POST", body });
    assert.equal(r.status, 200, `label ${action}: ${r.raw}`);
  }
}

async function publishDefinition(conceptId, agentId, text) {
  const res = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    body: { lang: "ar", statement_type: "definition", authorship_type: "original", text, responsible_agent_id: agentId }
  });
  assert.equal(res.status, 201, `statement: ${res.raw}`);
  const id = res.data.id;
  for (const action of ["submit", "approve", "publish"]) {
    const body = action === "approve" ? { reviewer_agent_id: agentId } : {};
    const r = await call(`/api/admin/statements/${id}/${action}`, { method: "POST", body });
    assert.equal(r.status, 200, `statement ${action}: ${r.raw}`);
  }
}

async function publishTaggedConcept(agentId, { slug, en, ar, tag }) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: { canonical_slug: slug, page_title: en, scope: "general", concept_class: "field" }
  });
  assert.equal(concept.status, 201, `concept: ${concept.raw}`);
  const id = concept.data.id;
  await publishLabel(id, agentId, { lang: "en", text: en });
  await publishLabel(id, agentId, { lang: "ar", text: ar });
  await publishDefinition(id, agentId, `تعريف تجريبي لمفهوم ${ar} في علوم المكتبات والمعلومات.`);
  assert.equal((await call(`/api/admin/concepts/${id}/publish`, { method: "POST" })).status, 200);
  let tagId = null;
  if (tag) {
    const created = await call(`/api/admin/concepts/${id}/tags`, {
      method: "POST",
      body: { lang: "ar", text: tag }
    });
    assert.equal(created.status, 201, `tag: ${created.raw}`);
    tagId = created.data.id ?? created.data.tag_id;
  }
  return { id, publicId: concept.data.public_id, tagId };
}

test("research: direct search transforms mocked provider payloads and answers from cache on repeat", { skip }, async () => {
  const marker = unique("ir");
  const q = `information retrieval ${marker}`;
  const url = `/research?q=${encodeURIComponent(q)}&lang=en`;
  const first = await fetchPage(url);
  assert.equal(first.status, 200);
  const html = first.html;

  // OpenAlex transform (paper + book fields).
  assert.ok(html.includes("Modern Information Retrieval: Test Fixture"), "OpenAlex book title is rendered");
  assert.ok(html.includes("Neural Models for Information Retrieval: Test Fixture"), "OpenAlex paper title is rendered");
  assert.ok(html.includes("Ricardo Baeza-Yates"), "OpenAlex authors are rendered");
  assert.ok(html.includes("1999"), "OpenAlex publication year is rendered");
  assert.ok(html.includes("ACM Press"), "OpenAlex venue is rendered");
  assert.ok(html.includes("https://doi.org/10.1145/ar.000002"), "OpenAlex DOI is linked");

  // Crossref transform.
  assert.ok(html.includes("Information Retrieval Systems: A Crossref Fixture"), "Crossref title is rendered");
  assert.ok(html.includes("Gerard Salton"), "Crossref author is rendered");
  assert.ok(html.includes("Journal of Documentation"), "Crossref venue is rendered");
  assert.ok(html.includes("10.1108/ar.000004"), "Crossref DOI is shown");

  // OpenLibrary transform (books).
  assert.ok(html.includes("Introduction to Information Retrieval: Test Fixture"), "OpenLibrary book is rendered");
  assert.ok(html.includes("https://openlibrary.org/works/OL1000001W"), "OpenLibrary link is rendered");
  assert.ok(html.includes("Christopher D. Manning"), "OpenLibrary authors are rendered");

  // LCSH (id.loc.gov) transform.
  assert.ok(html.includes("https://id.loc.gov/authorities/subjects/sh85066148"), "LCSH heading link is rendered");
  assert.ok(html.includes("Information retrieval--Automation"), "LCSH subheading is rendered");

  // Wikidata transform.
  assert.ok(html.includes("https://www.wikidata.org/wiki/Q816826"), "Wikidata item link is rendered");
  assert.ok(html.includes("Q816826"), "Wikidata id is rendered");

  // Promise/cache metadata for the section (live on first call).
  const papersFirst = section(html, "research-papers");
  assert.ok(papersFirst, "papers section exists");
  assert.equal(sectionAttr(papersFirst, "data-research-cache"), "live", "first call fetched live");
  const fetchedFirst = sectionAttr(papersFirst, "data-research-fetched");
  assert.ok(fetchedFirst, "fetched_at attribute is present");

  // Second call must be served from D1 cache with the same fetched_at.
  const second = await fetchPage(url);
  assert.equal(second.status, 200);
  const papersSecond = section(second.html, "research-papers");
  assert.equal(sectionAttr(papersSecond, "data-research-cache"), "cache", "second call is served from cache");
  assert.equal(sectionAttr(papersSecond, "data-research-fetched"), fetchedFirst, "cached fetched_at is unchanged");

  // Forced refresh bypasses the cache.
  const refreshed = await fetchPage(`${url}&refresh=1`);
  assert.equal(refreshed.status, 200);
  assert.equal(sectionAttr(section(refreshed.html, "research-papers"), "data-research-cache"), "live", "refresh=1 fetches live");

  // Same search in French and Arabic UI.
  const fr = await fetchPage(`/research?q=${encodeURIComponent(q)}&lang=fr`);
  assert.equal(fr.status, 200);
  assert.ok(fr.html.includes("Travaux scientifiques"), "French UI heading");
  assert.ok(fr.html.includes("Classifications thématiques officielles"), "French classification heading");
  const ar = await fetchPage(`/research?q=${encodeURIComponent(q)}&lang=ar`);
  assert.equal(ar.status, 200);
  assert.ok(ar.html.includes("أبحاث علمية"), "Arabic UI heading");
  assert.ok(ar.html.includes('dir="rtl"'), "Arabic UI is RTL");

  // Invalid short query has a clear message, no fetch.
  const invalid = await fetchPage("/research?q=a&lang=en");
  assert.equal(invalid.status, 200);
  assert.ok(invalid.html.includes("Type at least two letters to search."), "invalid query message");
});

test("research: empty results are explicit and cached", { skip }, async () => {
  const q = `zzzzunknown${unique("empty")}`;
  const url = `/research?q=${encodeURIComponent(q)}&lang=en`;
  const first = await fetchPage(url);
  assert.equal(first.status, 200);
  const html = first.html;
  assert.ok(html.includes("No external results for this topic in the open sources right now."), "global empty state is explicit");
  assert.ok(html.includes("No scholarly works for this topic in DOAJ, OpenAlex or Crossref right now."), "papers empty message");
  assert.ok(html.includes("No books or sources for this topic in OpenLibrary, the Library of Congress or OpenAlex right now."), "books empty message");
  assert.ok(html.includes("No subject classifications for this topic in LCSH or Wikidata right now."), "classifications empty message");
  assert.ok(!html.includes("data-provider-error="), "empty is not shown as an error");
  assert.ok(html.includes("No published concepts are linked to this topic in SAL Gate data."), "plan empty state is explicit");
  assert.ok(html.includes('data-research-section="plan"'), "plan section exists even when empty");
  assert.ok(!html.includes("قريبًا") && !html.includes(">Soon<"), "never a coming-soon message");
  assert.equal(sectionAttr(section(html, "research-papers"), "data-research-cache"), "live");
  const second = await fetchPage(url);
  assert.equal(sectionAttr(section(second.html, "research-papers"), "data-research-cache"), "cache", "empty payload is cached too");
});

test("research: provider outage shows clear error messages with a retry link; partial outage keeps good results", { skip }, async () => {
  const marker = unique("out");
  const url = `/research?q=${encodeURIComponent(`outage ${marker}`)}&lang=en`;
  const down = await fetchPage(url);
  assert.equal(down.status, 200);
  for (const provider of ["openalex", "crossref", "openlibrary", "lcsh", "wikidata", "doaj", "loc"]) {
    assert.ok(down.html.includes(`data-provider-error="${provider}"`), `${provider} failure is shown`);
  }
  assert.ok(down.html.includes("Could not fetch results from OpenAlex right now."), "clear failure text");
  assert.ok(down.html.includes("Retry"), "retry label present");
  const retryHref = /class="pv-btn-ghost" href="([^"]*refresh=1[^"]*)"/.exec(down.html)?.[1] ?? "";
  assert.ok(retryHref.startsWith("/research?"), `retry link is a research URL: ${retryHref}`);
  assert.ok(retryHref.includes("outage"), "retry keeps the query");
  const retried = await fetchPage(retryHref.replace(/&amp;/g, "&"));
  assert.equal(retried.status, 200);
  assert.ok(retried.html.includes("Could not fetch results from OpenAlex right now."), "retry retries and reports failure again");

  // Partial outage: LCSH + Wikidata fail, OpenAlex/Crossref/OpenLibrary still shown.
  const partialUrl = `/research?q=${encodeURIComponent(`information retrieval lcsherr ${unique("part")}`)}&lang=en`;
  const partial = await fetchPage(partialUrl);
  assert.equal(partial.status, 200);
  assert.ok(partial.html.includes("Neural Models for Information Retrieval: Test Fixture"), "working provider results still render");
  assert.ok(partial.html.includes('data-provider-error="lcsh"'), "LCSH failure is shown");
  assert.ok(partial.html.includes('data-provider-error="wikidata"'), "Wikidata failure is shown");
  assert.ok(!partial.html.includes('data-provider-error="openalex"'), "OpenAlex is not reported failed");
  assert.ok(partial.html.includes("Retry"), "partial failure keeps the retry link");
});

test("research: concept page and tag pages link to /research with real data and similar topics", { skip }, async () => {
  const marker = unique("rf");
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Research Tester ${marker}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201, `agent: ${agent.raw}`);
  const agentId = agent.data.id;

  const tagText = `وسمبحث${marker}`;
  const a = await publishTaggedConcept(agentId, {
    slug: `research-a-${marker}`,
    en: `Information Retrieval ${marker}`,
    ar: `استرجاع تجريبي ${marker}`,
    tag: tagText
  });
  const b = await publishTaggedConcept(agentId, {
    slug: `research-b-${marker}`,
    en: `Cataloguing ${marker}`,
    ar: `فهرسة تجريبية ${marker}`,
    tag: tagText
  });
  // Both concepts link the same tag; approve it so it is public.
  assert.equal((await call(`/api/admin/tags/${a.tagId}/approve`, {
    method: "POST",
    body: { reviewer_agent_id: agentId }
  })).status, 200, "tag approved");
  // A real relation between the two published concepts feeds the plan questions.
  const relation = await call("/api/admin/relations", {
    method: "POST",
    body: { from_public_id: a.publicId, to_public_id: b.publicId, relation_type: "related", status: "draft" }
  });
  assert.equal(relation.status, 201, `relation: ${relation.raw}`);
  assert.equal((await call(`/api/admin/relations/${relation.data.id}`, { method: "PATCH", body: { status: "approved" } })).status, 200, "relation approved");
  const rebuild = await call("/api/admin/review/rebuild", { method: "POST" });
  assert.ok([200, 207].includes(rebuild.status), `rebuild: ${rebuild.raw}`);

  // Concept page carries a real Research section/link.
  const conceptPage = await fetchPage(`/c/${a.publicId}?lang=en`);
  assert.equal(conceptPage.status, 200);
  assert.ok(conceptPage.html.includes('id="pv-sec-research"'), "concept page has the Research section");
  assert.ok(conceptPage.html.includes(`href="/research?concept=${a.publicId}&lang=en"`), "concept Research link carries the concept id and lang");

  // /research?concept=… shows our data (similar via shared tag) + external fixtures.
  const conceptResearch = await fetchPage(`/research?concept=${a.publicId}&lang=en`);
  assert.equal(conceptResearch.status, 200);
  assert.ok(conceptResearch.html.includes(`Research for concept: Information Retrieval ${marker}`), "concept research heading");
  assert.ok(conceptResearch.html.includes(`External search topic: Information Retrieval ${marker}`), "external topic comes from the concept label");
  assert.ok(conceptResearch.html.includes(b.publicId), "similar topics from our data include the tag-linked concept");
  assert.ok(conceptResearch.html.includes("Shared tag:"), "similar topic states the shared tag reason");
  assert.ok(conceptResearch.html.includes("Neural Models for Information Retrieval: Test Fixture"), "external papers are rendered for the concept");
  const plan = section(conceptResearch.html, "plan");
  assert.ok(plan.includes("Suggested research plan"), "research plan section is rendered");
  assert.ok(plan.includes(`استرجاع تجريبي ${marker}`) || plan.includes(`Cataloguing ${marker}`), "plan lists matched published concepts");
  assert.ok(plan.includes(`تعريف تجريبي لمفهوم استرجاع تجريبي`), "plan shows a real published definition");
  assert.ok(plan.includes(`How does`) && plan.includes(`through the Related relation?`), "plan asks a question from a real relation");
  assert.ok(plan.includes(`under the tag`), "plan asks a question from a real shared tag");

  // Tag page and tags list link to /research.
  const tagPage = await fetchPage(`/tags/${encodeURIComponent(tagText)}?lang=en`);
  assert.equal(tagPage.status, 200);
  const tagLink = /data-tag-research[^>]*href="([^"]*\/research\?[^"]*)"/.exec(tagPage.html)?.[1]
    ?? /href="([^"]*\/research\?[^"]*)"[^>]*data-tag-research/.exec(tagPage.html)?.[1] ?? "";
  assert.ok(tagLink.startsWith("/research?"), "tag page has a Research link");
  const tagResearch = await fetchPage(tagLink.replace(/&amp;/g, "&"));
  assert.equal(tagResearch.status, 200);
  assert.ok(tagResearch.html.includes(`Research for tag: ${tagText}`), "tag research heading");
  assert.ok(tagResearch.html.includes(a.publicId), "tag research lists its concept");

  const tagsList = await fetchPage("/tags?lang=en");
  assert.equal(tagsList.status, 200);
  assert.ok(tagsList.html.includes("data-tag-research"), "tags browse page has Research links");
});

test("research: Arabic DOAJ and Library of Congress sources match normalized Arabic and cache", { skip }, async () => {
  const marker = unique("ar");
  // Use ه instead of ة in the query to prove ta-marbuta/alef normalisation
  // still matches the titles from the providers.
  const q = `تقنيات${marker} معالجه اللغه الطبيعيه في المكتبات`;
  const url = `/research?q=${encodeURIComponent(q)}&lang=ar`;
  const first = await fetchPage(url);
  assert.equal(first.status, 200);
  const html = first.html;

  // DOAJ article transform: Arabic title, author, year, DOI, keywords/subjects.
  assert.ok(html.includes("data-provider=\"doaj\""), "DOAJ items render");
  assert.ok(html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "DOAJ Arabic title is matched after normalisation");
  assert.ok(html.includes("أحمد محمد عبد الله"), "DOAJ author is rendered");
  assert.ok(html.includes("2024"), "DOAJ year is rendered");
  assert.ok(html.includes("https://doi.org/10.1234/sal.fixture.2024"), "DOAJ DOI is linked");
  assert.ok(html.includes("DOAJ"), "DOAJ provider badge is shown");
  assert.ok(!html.includes("الاستخلاص الكيميائي للزيوت العطرية"), "unrelated zero-match Arabic result is filtered out");

  // Library of Congress catalog records (id.loc.gov search JSON/Atom shape).
  assert.ok(html.includes("data-provider=\"loc\""), "Library of Congress items render");
  assert.ok(html.includes("المكتبات الرقمية في العالم العربي"), "LOC Arabic title is rendered");
  assert.ok(html.includes("https://id.loc.gov/resources/instances/990001"), "LOC http link is upgraded to https");

  // OpenLibrary and Wikidata Arabic results remain in their sections.
  assert.ok(html.includes("المكتبات العربية الرقمية: دليل عملي"), "OpenLibrary Arabic book is rendered");
  assert.ok(html.includes("ليلى حسن"), "OpenLibrary author is rendered");
  assert.ok(html.includes("https://www.wikidata.org/wiki/Q28564"), "Wikidata Arabic item link is rendered");
  assert.ok(html.includes("مؤسسة تجمع الكتب"), "Wikidata Arabic description is rendered");
  assert.ok(html.includes('lang="ar" dir="rtl"'), "Arabic description direction is RTL");

  const papersFirst = section(html, "research-papers");
  const fetchedFirst = sectionAttr(papersFirst, "data-research-fetched");
  assert.equal(sectionAttr(papersFirst, "data-research-cache"), "live", "Arabic first call is live");
  assert.ok(fetchedFirst, "Arabic fetched_at is present");
  const second = await fetchPage(url);
  const papersSecond = section(second.html, "research-papers");
  assert.equal(sectionAttr(papersSecond, "data-research-cache"), "cache", "Arabic second call is served from D1 cache");
  assert.equal(sectionAttr(papersSecond, "data-research-fetched"), fetchedFirst, "cached fetched_at is unchanged");

  // The same Arabic results appear in the English and French UI.
  for (const [lang, heading] of [["en", "Scholarly works"], ["fr", "Travaux scientifiques"]]) {
    const page = await fetchPage(`/research?q=${encodeURIComponent(q)}&lang=${lang}`);
    assert.equal(page.status, 200);
    assert.ok(page.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), `Arabic DOAJ title shown in ${lang} UI`);
    assert.ok(page.html.includes("المكتبات الرقمية في العالم العربي"), `Arabic LOC title shown in ${lang} UI`);
    assert.ok(page.html.includes(heading), `${lang} UI heading`);
    assert.ok(!page.html.includes("data-provider-error="), `no provider error in ${lang} UI`);
  }
});

test("research: filters (year, type, language, venue, last 5 years) and share link keep state in the URL", { skip }, async () => {
  const marker = unique("flt");
  const q = `تقنيات${marker} معالجه اللغه الطبيعيه في المكتبات`;
  const base = `/research?q=${encodeURIComponent(q)}&lang=ar`;
  const all = await fetchPage(base);
  assert.equal(all.status, 200);
  assert.ok(all.html.includes("data-research-section=\"filters\""), "filters section exists");
  assert.ok(all.html.includes("عرض 8 من 8 نتيجة"), "summary shows all results before filtering");
  assert.ok(all.html.includes('data-research-filter-summary="8/8"'), "summary count attribute");
  const filters = section(all.html, "filters");
  for (const value of ["paper", "book", "thesis", "unspecified"]) {
    assert.ok(filters.includes(`value="${value}"`), `type option ${value} exists`);
  }
  assert.ok(filters.includes('value="__none__"') && filters.includes("غير محدد"), "missing venue has an explicit unspecified option");

  const byYear = await fetchPage(`${base}&year=2024`);
  assert.ok(byYear.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "2024 DOAJ item stays");
  assert.ok(!byYear.html.includes("التكشيف الآلي والاستخلاص في المكتبات الرقمية"), "2023 item is filtered out");
  assert.ok(byYear.html.includes('data-research-filter-summary="1/8"'), "year filter count");

  const papersOnly = await fetchPage(`${base}&type=paper`);
  assert.ok(papersOnly.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "paper type keeps DOAJ papers");
  assert.ok(!papersOnly.html.includes("المكتبات الرقمية في العالم العربي"), "paper type filters out LOC books");
  assert.ok(papersOnly.html.includes('data-research-filter-summary="2/8"'), "paper filter count");

  const booksOnly = await fetchPage(`${base}&type=book`);
  assert.ok(booksOnly.html.includes("المكتبات الرقمية في العالم العربي"), "book type keeps LOC records");
  assert.ok(booksOnly.html.includes("المكتبات العربية الرقمية: دليل عملي"), "book type keeps OpenLibrary books");
  assert.ok(!booksOnly.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "book type filters out DOAJ papers");
  assert.ok(booksOnly.html.includes('data-research-filter-summary="4/8"'), "book filter count");

  const thesisOnly = await fetchPage(`${base}&type=thesis`);
  assert.ok(thesisOnly.html.includes("data-research-filter-empty"), "zero-match filter shows an explicit empty state");
  assert.ok(thesisOnly.html.includes("لا توجد نتائج مطابقة للفلاتر الحالية"), "zero-match filter text");
  assert.ok(thesisOnly.html.includes('data-research-filter-summary="0/8"'), "thesis filter count");

  const unspecifiedType = await fetchPage(`${base}&type=unspecified`);
  assert.ok(unspecifiedType.html.includes("https://www.wikidata.org/wiki/Q28564"), "unspecified type keeps classifications");
  assert.ok(!unspecifiedType.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "unspecified type filters out papers");
  assert.ok(unspecifiedType.html.includes('data-research-filter-summary="2/8"'), "unspecified type count");

  const noVenue = await fetchPage(`${base}&venue=__none__`);
  assert.ok(noVenue.html.includes("المكتبات العربية الرقمية: دليل عملي"), "unspecified venue keeps OpenLibrary items without venue");
  assert.ok(noVenue.html.includes("https://www.wikidata.org/wiki/Q28564"), "unspecified venue keeps classifications");
  assert.ok(!noVenue.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "unspecified venue filters out items with a journal");
  assert.ok(noVenue.html.includes('data-research-filter-summary="4/8"'), "unspecified venue count");

  const arabicOnly = await fetchPage(`${base}&language=ar`);
  assert.ok(arabicOnly.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "Arabic language keeps Arabic items");
  assert.ok(!arabicOnly.html.includes("Q999001"), "Arabic language filters out the English Wikidata item");
  assert.ok(arabicOnly.html.includes('data-research-filter-summary="7/8"'), "Arabic language count");
  const englishOnly = await fetchPage(`${base}&language=en`);
  assert.ok(englishOnly.html.includes("Q999001"), "English language keeps the English Wikidata item");
  assert.ok(!englishOnly.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "English language filters out Arabic items");
  assert.ok(englishOnly.html.includes('data-research-filter-summary="1/8"'), "English language count");

  const cy = new Date().getUTCFullYear();
  const recentCount = [2024, 2023, 2020, 2022, 2022, 2025].filter((y) => y >= cy - 4).length;
  const recent = await fetchPage(`${base}&recent=5`);
  assert.ok(recent.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "last 5 years keeps recent items");
  if (2020 < cy - 4) assert.ok(!recent.html.includes("المكتبات الرقمية في العالم العربي"), "last 5 years drops the 2020 item");
  assert.ok(recent.html.includes(`data-research-filter-summary="${recentCount}/8"`), "last 5 years count");
  assert.ok(recent.html.includes('data-research-recent aria-current="true"'), "quick last-5-years control is marked active");

  const bogus = await fetchPage(`${base}&year=9999&type=bogus&language=xx&venue=nope&recent=no`);
  assert.ok(bogus.html.includes('data-research-filter-summary="8/8"'), "invalid/old filter values fall back to all results");
  assert.ok(!bogus.html.includes('value="9999"'), "invalid year option is not kept");
  assert.ok(bogus.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "unfiltered results are shown again");

  const filtered = await fetchPage(`${base}&type=paper&year=2024`);
  assert.ok(filtered.html.includes("نسخ رابط البحث"), "copy search link button exists");
  const shareRaw = /data-research-share-url="([^"]+)"/.exec(filtered.html)?.[1] ?? "";
  assert.ok(shareRaw, "share URL attribute exists");
  const share = new URL(shareRaw.replace(/&amp;/g, "&"));
  assert.equal(share.pathname, "/research");
  assert.equal(share.searchParams.get("q"), q, "share URL keeps the query");
  assert.equal(share.searchParams.get("lang"), "ar", "share URL keeps the UI language");
  assert.equal(share.searchParams.get("type"), "paper", "share URL keeps the type filter");
  assert.equal(share.searchParams.get("year"), "2024", "share URL keeps the year filter");
  const reopened = await fetchPage(`${share.pathname}${share.search}`);
  assert.equal(reopened.status, 200);
  assert.ok(reopened.html.includes('data-research-filter-summary="1/8"'), "share URL reproduces the same filtered count");
  assert.ok(reopened.html.includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"), "share URL reproduces the filtered result");
  assert.ok(!reopened.html.includes("المكتبات الرقمية في العالم العربي"), "share URL keeps other results filtered out");
});

test("research: every result has six citation formats with copy buttons and explicit missing data", { skip }, async () => {
  const marker = unique("cit");
  const q = `تقنيات${marker} معالجه اللغه الطبيعيه في المكتبات`;
  const html = (await fetchPage(`/research?q=${encodeURIComponent(q)}&lang=ar`)).html;
  const items = [...html.matchAll(/<li class="pv-research-item" data-provider="([^"]+)" data-kind="([^"]+)">([\s\S]*?)<\/li>/g)];
  const doaj = items.find((m) => m[1] === "doaj" && m[3].includes("تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية"))?.[3] ?? "";
  assert.ok(doaj, "DOAJ item rendered");
  assert.ok(doaj.includes("data-research-cite"), "DOAJ item has a citation widget");
  for (const style of ["APA 7", "MLA 9", "Chicago (author-date)", "Harvard", "IEEE", "BibTeX"]) {
    assert.ok(doaj.includes(style), `citation style ${style} is present`);
  }
  assert.ok(doaj.includes("أحمد محمد عبد الله"), "citation uses the real author");
  assert.ok(doaj.includes("المجلة العربية لعلوم المكتبات والمعلومات"), "citation uses the real journal");
  assert.ok(doaj.includes("https://doi.org/10.1234/sal.fixture.2024"), "citation uses the real DOI");
  assert.ok(doaj.includes("2024"), "citation uses the real year");
  assert.equal((doaj.match(/data-research-copy/g) ?? []).length, 6, "one copy button per citation style");

  const loc = items.find((m) => m[1] === "loc")?.[3] ?? "";
  assert.ok(loc, "LOC item rendered");
  assert.ok(loc.includes("data-research-cite-missing"), "missing metadata is flagged");
  assert.ok(loc.includes("بيانات ناقصة") && loc.includes("المؤلف"), "missing data note names the missing field");
  assert.ok(loc.includes("[المؤلف غير متوفر]"), "missing author is shown as an explicit marker, not invented");

  const en = (await fetchPage(`/research?q=${encodeURIComponent(q)}&lang=en`)).html;
  assert.ok(en.includes("Cite this result") && en.includes("APA 7") && en.includes("Copy"), "English citation UI");
  assert.ok(en.includes("[Author not available]"), "English missing author marker");
  const fr = (await fetchPage(`/research?q=${encodeURIComponent(q)}&lang=fr`)).html;
  assert.ok(fr.includes("Citer ce résultat") && fr.includes("APA 7") && fr.includes("Copier"), "French citation UI");
  assert.ok(fr.includes("[Auteur non disponible]"), "French missing author marker");
});
