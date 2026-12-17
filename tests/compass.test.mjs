// Compass (/compass) tests: steps built from real published snapshot data
// (concepts, definitions, approved relations, tags and cited sources), the
// empty/error states with tag suggestions, and the share URL/state hooks.
// No external network and no real production data are touched.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

async function call(pathname, { method = "GET", body, auth = token } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth) headers.authorization = `Bearer ${auth}`;
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { /* html */ }
  return { status: response.status, data, raw, headers: response.headers };
}

async function fetchPage(pathname) {
  const response = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" } });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

let counter = 0;
function unique(prefix) {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}`;
}

async function publishLabel(conceptId, agentId, { lang, text }) {
  const res = await call(`/api/admin/concepts/${conceptId}/labels`, {
    method: "POST",
    body: { lang, label_type: "preferred", text }
  });
  assert.equal(res.status, 201, `label: ${res.raw}`);
  for (const action of ["submit", "approve", "publish"]) {
    const body = action === "approve" ? { reviewer_agent_id: agentId } : {};
    const r = await call(`/api/admin/labels/${res.data.id}/${action}`, { method: "POST", body });
    assert.equal(r.status, 200, `label ${action}: ${r.raw}`);
  }
}

async function publishDefinition(conceptId, agentId, text) {
  const res = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    body: { lang: "ar", statement_type: "definition", authorship_type: "original", text, responsible_agent_id: agentId }
  });
  assert.equal(res.status, 201, `statement: ${res.raw}`);
  for (const action of ["submit", "approve", "publish"]) {
    const body = action === "approve" ? { reviewer_agent_id: agentId } : {};
    const r = await call(`/api/admin/statements/${res.data.id}/${action}`, { method: "POST", body });
    assert.equal(r.status, 200, `statement ${action}: ${r.raw}`);
  }
  return res.data.id;
}

async function createConcept(agentId, { slug, en, ar, definition, tags = [] }) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: { canonical_slug: slug, page_title: en, scope: "general", concept_class: "field" }
  });
  assert.equal(concept.status, 201, `concept: ${concept.raw}`);
  const id = concept.data.id;
  await publishLabel(id, agentId, { lang: "en", text: en });
  await publishLabel(id, agentId, { lang: "ar", text: ar });
  const statementId = await publishDefinition(id, agentId, definition);
  assert.equal((await call(`/api/admin/concepts/${id}/publish`, { method: "POST" })).status, 200, "concept publish");
  const tagIds = [];
  for (const tag of tags) {
    const created = await call(`/api/admin/concepts/${id}/tags`, {
      method: "POST",
      body: { lang: "ar", text: tag }
    });
    assert.equal(created.status, 201, `tag: ${created.raw}`);
    tagIds.push(created.data.id ?? created.data.tag_id);
  }
  return { id, publicId: concept.data.public_id, statementId, tagIds };
}

async function approveRelation(fromPublicId, toPublicId, type) {
  const relation = await call("/api/admin/relations", {
    method: "POST",
    body: { from_public_id: fromPublicId, to_public_id: toPublicId, relation_type: type, status: "draft" }
  });
  assert.equal(relation.status, 201, `relation: ${relation.raw}`);
  assert.equal((await call(`/api/admin/relations/${relation.data.id}`, { method: "PATCH", body: { status: "approved" } })).status, 200, "relation approve");
}

async function createSource(agentId, title) {
  const source = await call("/api/admin/sources", {
    method: "POST",
    body: { title, year: 2021, source_type: "book", author_agent_id: agentId, access_note: "Citation only" }
  });
  assert.equal(source.status, 201, `source: ${source.raw}`);
  return source.data;
}

async function linkEvidence(statementId, sourceId, locator = "p. 12") {
  const evidence = await call(`/api/admin/statements/${statementId}/evidence`, {
    method: "POST",
    body: { source_id: sourceId, locator, evidence_type: "paraphrase", evidence_role: "supporting_evidence" }
  });
  assert.equal(evidence.status, 201, `evidence: ${evidence.raw}`);
}

test("compass: builds five ordered steps from real published concepts, relations, tags and sources", { skip }, async () => {
  const marker = unique("cmp");
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Compass Tester ${marker}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201, `agent: ${agent.raw}`);
  const agentId = agent.data.id;

  const uniqueTopicToken = `عنقاء${marker}`;
  const topic = `${uniqueTopicToken} المكتبات الرقمية`;
  const tagShared = `وسم مشترك ${marker}`;
  const definitionA = `تعريف منشور لمفهوم المكتبات الرقمية ${uniqueTopicToken} في علوم المكتبات.`;
  const definitionB = `تعريف منشور لمفهوم الاسترجاع التجريبي ${marker} في الوصف الموضوعي.`;
  const definitionC = `تعريف منشور لمفهوم الفهرسة التجريبية ${marker} في الوصف الموضوعي.`;

  const a = await createConcept(agentId, {
    slug: `compass-a-${marker}`,
    en: `Digital Libraries Fixture ${marker}`,
    ar: `${uniqueTopicToken} المكتبات الرقمية`,
    definition: definitionA,
    tags: [tagShared]
  });
  const b = await createConcept(agentId, {
    slug: `compass-b-${marker}`,
    en: `Retrieval Compass Fixture ${marker}`,
    ar: `استرجاع تجريبي ${marker}`,
    definition: definitionB,
    tags: [tagShared]
  });
  const c = await createConcept(agentId, {
    slug: `compass-c-${marker}`,
    en: `Metadata Compass Fixture ${marker}`,
    ar: `فهرسة تجريبية ${marker}`,
    definition: definitionC
  });
  for (const tagId of [a.tagIds[0], b.tagIds[0]]) {
    assert.equal((await call(`/api/admin/tags/${tagId}/approve`, {
      method: "POST",
      body: { reviewer_agent_id: agentId }
    })).status, 200, "tag approve");
  }
  await approveRelation(a.publicId, b.publicId, "broader");
  await approveRelation(a.publicId, c.publicId, "related");
  await approveRelation(b.publicId, c.publicId, "part_of");

  const sourceTitle = `مصدر البوصلة ${marker}`;
  const source = await createSource(agentId, sourceTitle);
  await linkEvidence(a.statementId, source.id, "p. 12");
  await linkEvidence(b.statementId, source.id, "p. 18");

  const rebuild = await call("/api/admin/review/rebuild", { method: "POST" });
  assert.ok([200, 207].includes(rebuild.status), `rebuild: ${rebuild.raw}`);

  const page = await fetchPage(`/compass?q=${encodeURIComponent(topic)}&lang=ar`);
  assert.equal(page.status, 200);
  const html = page.html;
  assert.ok(!html.includes("قريبًا") && !html.includes(">Soon<") && !html.includes("Bientôt"), "no coming-soon message");
  assert.ok(html.includes("data-compass"), "compass root exists");
  assert.ok(html.includes("data-compass-key="), "progress key exists");
  for (const step of ["start", "related", "sources", "questions", "next"]) {
    assert.ok(html.includes(`data-compass-step-id="${step}"`), `step ${step} exists`);
  }
  assert.equal((html.match(/data-compass-done="/g) ?? []).length, 5, "each step has a done control");
  assert.ok(html.includes("data-compass-reset"), "start-over control exists");
  assert.ok(html.includes("لماذا هذا هنا؟"), "each step explains why it is here");

  // Step 1: real published concepts, definitions, codes and links.
  assert.ok(html.includes(a.publicId), "start concept code is shown");
  assert.ok(html.includes(`/c/${a.publicId}`), "start concept links to its page");
  assert.ok(html.includes(definitionA), "real published definition is shown");
  assert.ok(html.includes("data-compass-definition"), "definition marker exists");

  // Step 2: direct approved relations with their types.
  assert.ok(html.includes(`data-compass-related="${b.publicId}"`), "broader related concept is shown");
  assert.ok(html.includes(`data-compass-related="${c.publicId}"`), "related concept is shown");
  assert.ok(html.includes('data-compass-relation="broader"') && html.includes('data-compass-relation="related"'), "relation types are kept");
  assert.ok(html.includes("أعم") && html.includes("ذات صلة"), "relation labels are localized");

  // Step 3: published library sources linked from evidence + Research with the same topic.
  assert.ok(html.includes(sourceTitle), "published source title is shown");
  assert.ok(html.includes(`/sources/${source.public_id}`), "source links to its library page");
  assert.ok(html.includes("p. 12"), "source locator is shown");
  assert.ok(html.includes("مصدر منشور يستشهد به"), "source reason names the citing concept");
  const researchLink = /data-compass-research-link[^>]*href="([^"]+)"|href="([^"]+)"[^>]*data-compass-research-link/.exec(html);
  const researchHref = (researchLink?.[1] ?? researchLink?.[2] ?? "").replace(/&amp;/g, "&");
  assert.ok(researchHref.startsWith("/research?"), "Research link exists");
  const researchUrl = new URL(researchHref, baseUrl);
  assert.equal(researchUrl.searchParams.get("q"), topic, "Research link keeps the same topic");
  assert.equal(researchUrl.searchParams.get("lang"), "ar", "Research link keeps the language");

  // Step 4: questions from real relations and tags, with reasons.
  const questionCount = (html.match(/data-compass-question/g) ?? []).length;
  assert.ok(questionCount >= 3, `at least three questions, got ${questionCount}`);
  assert.ok(html.includes("من علاقة"), "question reason names the relation");
  assert.ok(html.includes("من الوسم"), "question reason names the tag");
  assert.ok(html.includes("أعم") && html.includes("ذات صلة"), "different relation types are used");

  // Step 5: next suggestions (concept, citation, atlas, tree).
  for (const next of ["concept", "cite", "atlas", "tree"]) {
    assert.ok(html.includes(`data-compass-next="${next}"`), `next suggestion ${next} exists`);
  }
  assert.ok(html.includes(`/compass?concept=${b.publicId}`), "next concept opens its own Compass path");
  assert.ok(html.includes(`/c/${a.publicId}#pv-sec-cite`), "citation link targets the concept citation section");
  assert.ok(html.includes('href="/atlas"'), "atlas link exists");
  assert.ok(html.includes(`/tree/${a.publicId}`), "tree link targets the concept node");

  // Share URL keeps the full path state and reopens the same path.
  const shareRaw = /data-compass-share-url="([^"]+)"/.exec(html)?.[1] ?? "";
  assert.ok(shareRaw, "share URL attribute exists");
  const share = new URL(shareRaw.replace(/&amp;/g, "&"));
  assert.equal(share.pathname, "/compass");
  assert.equal(share.searchParams.get("q"), topic, "share URL keeps the topic");
  assert.equal(share.searchParams.get("lang"), "ar", "share URL keeps the language");
  const reopened = await fetchPage(`${share.pathname}${share.search}`);
  assert.equal(reopened.status, 200);
  assert.ok(reopened.html.includes(`data-compass-concept="${a.publicId}"`), "share URL reproduces the same path");
  assert.ok(reopened.html.includes(sourceTitle), "share URL reproduces the same source step");

  // Concept input builds the path around the chosen published concept.
  const conceptPage = await fetchPage(`/compass?concept=${a.publicId}&lang=en`);
  assert.equal(conceptPage.status, 200);
  assert.ok(conceptPage.html.includes(`data-compass-concept="${a.publicId}"`), "concept path starts from the chosen concept");
  assert.ok(conceptPage.html.includes("Start here") && conceptPage.html.includes("Build the picture"), "English step headings");
  const conceptShare = new URL((/data-compass-share-url="([^"]+)"/.exec(conceptPage.html)?.[1] ?? "").replace(/&amp;/g, "&"));
  assert.equal(conceptShare.searchParams.get("concept"), a.publicId, "concept share URL keeps the concept id");
  assert.equal(conceptShare.searchParams.get("lang"), "en", "concept share URL keeps the language");
  const conceptResearch = new URL((/data-compass-research-link[^>]*href="([^"]+)"|href="([^"]+)"[^>]*data-compass-research-link/.exec(conceptPage.html)?.slice(1).find(Boolean) ?? "").replace(/&amp;/g, "&"), baseUrl);
  assert.equal(conceptResearch.searchParams.get("concept"), a.publicId, "Research link for a concept keeps the concept id");
  assert.equal(conceptResearch.searchParams.get("lang"), "en", "Research link for a concept keeps the language");

  // Tag input uses published tag-concepts and shared-tag questions.
  const tagPage = await fetchPage(`/compass?tag=${encodeURIComponent(tagShared)}&lang=ar`);
  assert.equal(tagPage.status, 200);
  assert.ok(tagPage.html.includes(`data-compass-concept="${a.publicId}"`), "tag path includes the tagged concept A");
  assert.ok(tagPage.html.includes(`data-compass-concept="${b.publicId}"`), "tag path includes the tagged concept B");
  assert.ok(tagPage.html.includes("من الوسم المشترك"), "shared tag question is built from the real tag");

  // Static hooks: progress is localStorage only and share copy is wired.
  const js = readFileSync(path.join(webDir, "preview.js"), "utf8");
  assert.match(js, /sal-compass:v1:/, "localStorage progress key exists");
  assert.match(js, /localStorage\.setItem\(storageKey/, "progress writes to localStorage");
  assert.match(js, /localStorage\.removeItem\(storageKey/, "start over clears localStorage progress");
  assert.match(js, /data-compass-share/, "share copy handler is wired");
});

test("compass: start, unmatched topic and unknown concept show clear states with tag suggestions", { skip }, async () => {
  const start = await fetchPage("/compass?lang=ar");
  assert.equal(start.status, 200);
  assert.ok(start.html.includes("موضوعات جاهزة"), "ready topics heading on start");
  assert.ok(start.html.includes("data-compass-ready-topics"), "ready topics list exists");
  assert.ok(start.html.includes("/compass?tag="), "ready topics link to real tags");
  assert.ok(start.html.includes("data-compass-popular-concepts"), "published concepts list exists");
  assert.ok(!start.html.includes("data-compass-step-id="), "start page has no path steps");
  assert.ok(!start.html.includes("قريبًا"), "start page has no coming-soon text");

  const missingTopic = `zzzzunknown${unique("none")}`;
  const empty = await fetchPage(`/compass?q=${encodeURIComponent(missingTopic)}&lang=ar`);
  assert.equal(empty.status, 200);
  assert.ok(empty.html.includes("data-compass-empty"), "unmatched topic shows the empty state");
  assert.ok(empty.html.includes("لا توجد مفاهيم منشورة مطابقة لموضوع"), "unmatched topic message is explicit");
  assert.ok(empty.html.includes("data-compass-ready-topics"), "unmatched topic suggests existing tags");
  assert.ok(!empty.html.includes("data-compass-step-id="), "unmatched topic has no fake steps");

  const short = await fetchPage("/compass?q=a&lang=ar");
  assert.equal(short.status, 200);
  assert.ok(short.html.includes("اكتب حرفين على الأقل"), "short topic has a clear message");

  const missingConcept = await fetchPage("/compass?concept=SAL-CON-999999&lang=ar");
  assert.equal(missingConcept.status, 200);
  assert.ok(missingConcept.html.includes("المفهوم المطلوب غير منشور أو غير موجود"), "unknown concept is explained");
  assert.ok(missingConcept.html.includes("data-compass-empty"), "unknown concept offers suggestions");

  const missingTag = await fetchPage(`/compass?tag=${encodeURIComponent(`وسم غير موجود ${unique("tag")}`)}&lang=ar`);
  assert.equal(missingTag.status, 200);
  assert.ok(missingTag.html.includes("الوسم المطلوب غير موجود"), "unknown tag is explained");
  assert.ok(missingTag.html.includes("data-compass-ready-topics"), "unknown tag suggests existing tags");
});
