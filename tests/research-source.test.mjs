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
