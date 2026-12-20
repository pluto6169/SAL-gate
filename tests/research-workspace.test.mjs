// Research workspace inside Hypatia: end-to-end tests against the local dev
// server (RESEARCH_FAKE=ok, so external providers answer with real-shape local
// fixtures; no network). Covers: auth gating, the Hypatia dialogue (questions
// -> 3 narrower topics -> choice/edit), real SAL Gate concepts (SAL-CON ids
// from the published snapshot), Boolean search strategies, literature
// (Arabic first, dedupe, language filter, load more), research memory,
// search reproducibility, source-registry truth (docs/research-sources.json)
// and the three UI languages.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";
const here = path.dirname(fileURLToPath(import.meta.url));
const report = JSON.parse(readFileSync(path.join(here, "..", "docs", "research-sources.json"), "utf8"));
const REPORT = new Map(report.sources.map((s) => [s.id, s]));
const USABLE_MACHINE = new Set(report.machine_usable);
const USABLE_EXTERNAL = new Set(report.external_links_usable);
const EXCLUDED = new Set(report.excluded);

const TOPIC = "تقييم استخدام النماذج اللغوية الكبيرة في إنشاء البيانات الوصفية وفق معيار MARC21 بالمكتبات الجامعية";

async function call(pathname, { method = "GET", body, cookie, auth, headers: extraHeaders = {} } = {}) {
  const headers = { accept: "application/json", ...extraHeaders };
  if (body !== undefined && !headers["content-type"]) headers["content-type"] = "application/json";
  if (auth) headers.authorization = `Bearer ${auth}`;
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${pathname}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { /* html */ }
  return { status: response.status, data, raw, headers: response.headers };
}

async function fetchPage(pathname, cookie) {
  const headers = { accept: "text/html" };
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${pathname}`, { headers });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

function sessionCookieFrom(headers) {
  const setCookie = headers.get("set-cookie") ?? headers.getSetCookie?.()?.[0] ?? "";
  const match = /sal-session=([^;]+)/.exec(setCookie);
  return match ? `sal-session=${match[1]}` : null;
}

let counter = 0;
function unique(prefix) {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter}`;
}

async function registerUser(suffix) {
  const email = `research-ws-${suffix}-${Date.now().toString(36)}@example.com`;
  const res = await call("/api/auth/register", { method: "POST", body: { email, display_name: "باحث اختبار", password: "secret-password-123" } });
  assert.equal(res.status, 201, `register: ${res.raw.slice(0, 200)}`);
  const cookie = sessionCookieFrom(res.headers);
  assert.ok(cookie, "session cookie");
  return { cookie, user: res.data.user };
}

async function publishLabel(conceptId, agentId, { lang, text }) {
  const res = await call(`/api/admin/concepts/${conceptId}/labels`, { method: "POST", auth: token, body: { lang, label_type: "preferred", text } });
  assert.equal(res.status, 201, `label: ${res.raw.slice(0, 200)}`);
  for (const action of ["submit", "approve", "publish"]) {
    const body = action === "approve" ? { reviewer_agent_id: agentId } : {};
    const r = await call(`/api/admin/labels/${res.data.id}/${action}`, { method: "POST", auth: token, body });
    assert.equal(r.status, 200, `label ${action}: ${r.raw.slice(0, 200)}`);
  }
}

async function publishConcept(agentId, spec) {
  const suffix = unique("ws");
  const concept = await call("/api/admin/concepts", { method: "POST", auth: token, body: { canonical_slug: `research-${suffix}`, page_title: spec.en, scope: "general", concept_class: "field" } });
  assert.equal(concept.status, 201, `concept: ${concept.raw.slice(0, 200)}`);
  const id = concept.data.id;
  for (const [lang, text] of Object.entries({ ar: spec.ar, en: spec.en, fr: spec.fr })) await publishLabel(id, agentId, { lang, text });
  const def = await call(`/api/admin/concepts/${id}/statements`, { method: "POST", auth: token, body: { lang: "ar", statement_type: "definition", authorship_type: "original", text: `تعريف ${spec.ar} في علوم المكتبات والمعلومات.`, responsible_agent_id: agentId } });
  assert.equal(def.status, 201, `definition: ${def.raw.slice(0, 200)}`);
  for (const action of ["submit", "approve", "publish"]) {
    const body = action === "approve" ? { reviewer_agent_id: agentId } : {};
    const r = await call(`/api/admin/statements/${def.data.id}/${action}`, { method: "POST", auth: token, body });
    assert.equal(r.status, 200, `statement ${action}: ${r.raw.slice(0, 200)}`);
  }
  const pub = await call(`/api/admin/concepts/${id}/publish`, { method: "POST", auth: token });
  assert.equal(pub.status, 200, `publish concept: ${pub.raw.slice(0, 200)}`);
  assert.match(String(concept.data.public_id), /^SAL-CON-\d{6}$/, "concept public id");
  return concept.data.public_id;
}

async function ensureAgent() {
  const agent = await call("/api/admin/agents", { method: "POST", auth: token, body: { display_name: `Research WS Reviewer ${unique("a")}`, agent_type: "person" } });
  assert.equal(agent.status, 201, `agent: ${agent.raw.slice(0, 200)}`);
  return agent.data.id;
}

const ACCEPTANCE_CONCEPTS = [
  { ar: "الذكاء الاصطناعي", en: "Artificial Intelligence", fr: "Intelligence artificielle" },
  { ar: "نموذج لغوي كبير", en: "Large Language Models", fr: "Grands modèles de langue" },
  { ar: "الفهرسة الوصفية", en: "Descriptive Cataloging", fr: "Catalogage descriptif" },
  { ar: "مارك 21", en: "MARC 21", fr: "MARC 21" },
  { ar: "البيانات الوصفية", en: "Metadata", fr: "Métadonnées" }
];

function section(html, name) {
  const re = new RegExp(`<section[^>]*data-ws-section="${name}"[\\s\\S]*?</section>`);
  return re.exec(html)?.[0] ?? "";
}

test("research: source registry truth before UI use", () => {
  assert.equal(report.total_tested >= 15, true, "at least 15 sources tested");
  for (const id of ["openalex", "crossref", "doaj", "openaire", "qspace", "ust", "toubkal", "ndltd", "archive", "thesesfr", "openlibrary"]) {
    assert.equal(USABLE_MACHINE.has(id), true, `${id} is usable machine source`);
  }
  for (const id of ["scientigate", "iasj", "shamaa", "eulc", "bibalex"]) {
    assert.equal(EXCLUDED.has(id), true, `${id} excluded`);
    assert.equal(USABLE_MACHINE.has(id), false, `${id} not usable`);
    assert.equal(USABLE_EXTERNAL.has(id), false, `${id} not an external link`);
  }
  for (const id of USABLE_EXTERNAL) {
    const src = REPORT.get(id);
    assert.equal(src.kind, "html_external_link");
    assert.equal(src.checks.machine_readable, false, `${id} has no machine API`);
  }
});

test("research: workspace requires account and keeps legacy ?q= search public", { skip }, async () => {
  const unauthChat = await call("/api/research/chat", { method: "POST", body: { q: TOPIC, lang: "ar" } });
  assert.equal(unauthChat.status, 401);
  assert.equal(unauthChat.data.status, "auth_required");
  const unauthPage = await fetchPage("/research?project=RP-202601-ABCD");
  assert.equal(unauthPage.status, 401);
  assert.match(unauthPage.html, /\/login\?next=/);
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  assert.match(home.html, /href="\/research"/, "home links to research");
  assert.match(home.html, /data-nav-group="explore"[\s\S]*?href="\/research"/, "research in Explore nav group");
  const legacy = await fetchPage("/research?q=metadata");
  assert.equal(legacy.status, 200);
  assert.match(legacy.html, /data-research-section="start"|data-research-outcomes/, "legacy search page still renders");
});

test("research: full Hypatia flow on MARC21/LLM acceptance topic, memory and reproducibility", { skip }, async () => {
  const { cookie, user } = await registerUser(unique("owner"));
  const agentId = await ensureAgent();
  const conceptIds = {};
  for (const c of ACCEPTANCE_CONCEPTS) conceptIds[c.en] = await publishConcept(agentId, c);

  // 1) Topic -> 2-3 short questions.
  const first = await call("/api/research/chat", { method: "POST", cookie, body: { q: TOPIC, lang: "ar" } });
  assert.equal(first.status, 200, first.raw.slice(0, 300));
  assert.equal(first.data.ok, true);
  assert.equal(first.data.stage, "questions");
  const projectId = first.data.project_id;
  assert.match(projectId, /^RP-\d{4}\d{2}-[A-Z0-9]{4}$/);
  assert.match(first.data.reply, /1\)[\s\S]*2\)[\s\S]*3\)/, "asks 3 short questions");
  assert.equal(first.data.choices.length, 0);

  // 2) Answers -> 3 narrower topics.
  const second = await call("/api/research/chat", { method: "POST", cookie, body: { q: "علم المكتبات والمعلومات\nماجستير\nمكتبة جامعية في مصر", lang: "ar", project_id: projectId } });
  assert.equal(second.status, 200);
  assert.equal(second.data.stage, "topics");
  assert.equal(second.data.choices.length, 3, "3 narrower topics");
  for (const t of second.data.choices) assert.ok(t.value.includes("MARC21"), "narrower topic keeps the subject");

  // 3) Pick one -> concepts, queries, real literature, saved project.
  const picked = second.data.choices[0].value;
  const third = await call("/api/research/chat", { method: "POST", cookie, body: { q: picked, lang: "ar", project_id: projectId } });
  assert.equal(third.status, 200, third.raw.slice(0, 300));
  assert.equal(third.data.stage, "done");
  assert.equal(third.data.project_id, projectId);
  assert.equal(third.data.links[0].href, `/research?project=${projectId}`);
  assert.ok(third.data.summary.concepts >= 5, "concepts extracted");
  assert.ok(third.data.summary.literature >= 10, `literature fetched (got ${third.data.summary.literature})`);
  assert.ok(third.data.summary.arabic >= 3, "Arabic records present");

  const got = await call(`/api/research/project?project=${projectId}`, { cookie });
  assert.equal(got.status, 200);
  const p = got.data.project;
  assert.equal(String(p.user_id), String(user.id));
  assert.equal(p.chosen_topic, picked);
  assert.equal(p.topic, TOPIC);

  // Real SAL Gate concepts with ids and links.
  const ids = p.concepts.map((c) => c.id);
  for (const id of Object.values(conceptIds)) assert.ok(ids.includes(String(id)), `concept ${id} extracted`);
  assert.equal(p.concepts.length, 5);
  for (const c of p.concepts) {
    assert.match(c.id, /^SAL-CON-\d{6}$/);
    assert.match(c.url, /^\/c\/SAL-CON-\d{6}$/);
    assert.ok(c.ar && c.en, "labels from snapshot");
  }
  const arNames = p.concepts.map((c) => c.ar);
  for (const expected of ["الذكاء الاصطناعي", "نموذج لغوي كبير", "الفهرسة الوصفية", "مارك 21", "البيانات الوصفية"]) assert.ok(arNames.includes(expected), `concept label ${expected}`);

  // Search strategy: Boolean queries per verified database.
  const dbQueries = p.queries.filter((q) => q.kind === "database");
  assert.ok(dbQueries.length >= 10, "queries for verified databases");
  const qOpenalex = dbQueries.find((q) => q.provider === "openalex");
  assert.match(qOpenalex.query, /AND/);
  assert.match(qOpenalex.query, /"MARC 21"|MARC 21/);
  assert.match(qOpenalex.query, /OR/);
  assert.ok(dbQueries.find((q) => q.provider === "qspace").query.match(/[\u0600-\u06FF]/), "DSpace query in Arabic");
  assert.ok(dbQueries.find((q) => q.provider === "thesesfr").query.includes("grands modèles de langue") || dbQueries.find((q) => q.provider === "thesesfr").query.includes("modèles"), "theses.fr query in French");

  // Literature: real provider records only, required bibliographic fields.
  assert.ok(p.literature.length >= 10);
  const keys = new Set(p.literature.map((w) => w.key));
  assert.equal(keys.size, p.literature.length, "unique work keys");
  for (const w of p.literature) {
    assert.ok(w.title && w.record_url && w.source, "core bibliographic fields");
    assert.ok(Array.isArray(w.authors));
    assert.ok(["ar", "en", "fr", "other"].includes(w.language));
    assert.ok(["article", "book", "thesis", "other"].includes(w.type));
    assert.ok(["open", "metadata_only", "unknown"].includes(w.access));
    assert.ok("year" in w && "venue" in w && "doi" in w && "handle" in w && "fulltext_url" in w);
    assert.equal(USABLE_MACHINE.has(w.source), true, `${w.source} is a verified machine source`);
    assert.equal(EXCLUDED.has(w.source), false);
  }
  // Arabic first, then English.
  const langs = p.literature.map((w) => w.language);
  const lastAr = langs.lastIndexOf("ar");
  const firstEn = langs.indexOf("en");
  assert.ok(lastAr >= 0 && firstEn > lastAr, "Arabic records come before English");
  assert.ok(langs.includes("fr"), "French records present");
  // Dedupe: the DOI shared by OpenAIRE + NDLTD fixtures appears once, with sources merged.
  const dup = p.literature.filter((w) => w.doi === "10.5555/marc.000001");
  assert.equal(dup.length, 1, "duplicate DOI removed");
  // Abstract is available but not a core list field; deferred placeholders exist.
  assert.ok(p.literature.some((w) => w.abstract), "abstract kept for on-request display");
  assert.deepEqual(p.deferred, { literature_screening: true, evidence_graph: true, methodology_advisor: true });
  assert.ok(Array.isArray(p.screening));
  assert.equal(p.evidence_graph, null);
  assert.equal(p.methodology_advisor, null);

  // Outputs: profile, brief, plan.
  assert.ok(p.profile.topic && p.profile.title && p.profile.scope.subject);
  assert.ok(p.profile.discovery_plan.length >= 3 && p.profile.outputs.length === 6);
  assert.ok(p.brief.idea && p.brief.problem && p.brief.questions.length === 3 && p.brief.objectives.length === 3);
  assert.ok(p.plan.length >= 4);

  // Reproducibility log.
  const allSearch = p.searches.find((s) => s.provider === "all");
  assert.ok(allSearch, "aggregate search log");
  assert.equal(allSearch.result_count, p.literature.length);
  assert.ok(allSearch.sources.length >= 5);
  assert.ok(allSearch.filters && typeof allSearch.filters === "object");
  assert.ok(!Number.isNaN(Date.parse(allSearch.executed_at)), "execution date");
  assert.ok(p.searches.some((s) => s.provider === "openaire" && s.result_count >= 2));
  assert.ok(p.searches.some((s) => s.provider === "qspace" && s.result_count >= 1));
  for (const s of p.searches) {
    assert.equal(USABLE_MACHINE.has(s.provider) || s.provider === "all", true, `search log provider ${s.provider}`);
    assert.ok(Array.isArray(s.sources) && s.sources.length > 0);
  }

  // Workspace page (Arabic): all six outputs + memory + reproducibility + external links at bottom.
  const page = await fetchPage(`/research?project=${projectId}`, cookie);
  assert.equal(page.status, 200);
  const html = page.html;
  for (const name of ["profile", "brief", "concept-map", "literature", "search-strategy", "plan", "memory", "reproducibility", "external-links"]) {
    assert.ok(section(html, name).length > 0, `section ${name} rendered`);
  }
  assert.ok(html.indexOf('id="ws-literature"') < html.indexOf('id="ws-external-links"'), "external links after fetched results");
  assert.ok(html.indexOf('id="ws-memory"') < html.indexOf('id="ws-external-links"'), "external links at the very bottom");
  const extSec = section(html, "external-links");
  for (const id of USABLE_EXTERNAL) assert.ok(extSec.includes(`data-ws-external="${id}"`), `external link ${id} shown in its own section`);
  for (const id of EXCLUDED) {
    assert.equal(html.includes(`data-ws-external="${id}"`), false, `excluded ${id} not linked`);
    assert.equal(html.includes(`data-source="${id}"`), false, `excluded ${id} not a result`);
  }
  assert.equal(section(html, "literature").includes("data-ws-external="), false, "no external links mixed into literature");
  assert.match(html, /data-ws-item/);
  assert.match(html, /<details class="ws-abstract">/, "abstract shown on request only (details)");
  assert.match(html, /data-ws-load-more/, "load more link on first page");
  assert.match(section(html, "search-strategy"), /OpenAlex/);
  assert.match(section(html, "concept-map"), /SAL-CON-\d{6}/);
  assert.match(section(html, "reproducibility"), /data-ws-search="all"/);
  assert.match(html, /data-ws-page>صفحة 1 من 2/);
  assert.ok(page.headers.get("cache-control").includes("no-store"));

  // Language filter + load more pagination.
  const enOnly = await fetchPage(`/research?project=${projectId}&langfilter=en`, cookie);
  const enSec = section(enOnly.html, "literature");
  const enItems = [...enSec.matchAll(/data-ws-item data-key="([^"]+)" data-lang="([^"]+)"/g)];
  assert.ok(enItems.length >= 1, "English filter has items");
  assert.ok(enItems.every((m) => m[2] === "en"), "language filter returns only English");
  const arOnly = await fetchPage(`/research?project=${projectId}&langfilter=ar`, cookie);
  const arItems = [...section(arOnly.html, "literature").matchAll(/data-ws-item data-key="([^"]+)" data-lang="([^"]+)"/g)];
  assert.ok(arItems.length >= 3 && arItems.every((m) => m[2] === "ar"), "Arabic filter only Arabic");
  const page2 = await fetchPage(`/research?project=${projectId}&page=2`, cookie);
  const keys1 = new Set([...section(html, "literature").matchAll(/data-ws-item data-key="([^"]+)"/g)].map((m) => m[1]));
  const keys2 = new Set([...section(page2.html, "literature").matchAll(/data-ws-item data-key="([^"]+)"/g)].map((m) => m[1]));
  assert.ok(keys1.size === 10 && keys2.size === p.literature.length - 10, "pagination splits the collection");
  for (const k of keys2) assert.equal(keys1.has(k), false, "page 2 has new records");

  // Research memory via API (CRUD with CSRF token from page, like the browser).
  const csrf = /data-csrf="([^"]+)"/.exec(html)?.[1] ?? "";
  assert.ok(csrf, "workspace exposes CSRF token");
  const firstKey = p.literature[0].key;
  const selected = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "study_decision", key: firstKey, decision: "selected" } });
  assert.equal(selected.status, 200, selected.raw.slice(0, 200));
  assert.equal(selected.data.project.memory.studies[firstKey].decision, "selected");
  const secondKey = p.literature[1].key;
  const rejected = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "study_decision", key: secondKey, decision: "rejected" } });
  assert.equal(rejected.data.project.memory.studies[secondKey].decision, "rejected");
  const conceptId = p.concepts[0].id;
  const adopted = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "term_decision", id: conceptId, approved: true } });
  assert.ok(adopted.data.project.memory.terms_adopted.includes(conceptId));
  const retitled = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "update_title", title: "عنوان معدّل للبحث" } });
  assert.equal(retitled.data.project.profile.title, "عنوان معدّل للبحث");
  assert.ok(retitled.data.project.memory.edits.some((e) => e.what === "title"));
  const step = retitled.data.project.plan[0];
  const editedPlan = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "update_plan_item", id: step.id, text: "خطوة معدّلة للاختبار" } });
  assert.equal(editedPlan.data.project.plan[0].text, "خطوة معدّلة للاختبار");
  const noted = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "add_note", text: "ملاحظة بحثية تجريبية" } });
  assert.ok(noted.data.project.memory.notes.some((n) => n.text === "ملاحظة بحثية تجريبية"));
  assert.equal(noted.data.project.searches.length, p.searches.length, "memory edits do not rewrite reproducibility log");
  // Missing CSRF token from a cross-site style form is rejected.
  const noCsrf = await call("/api/research/project", { method: "POST", cookie, headers: { "content-type": "application/x-www-form-urlencoded" }, body: undefined });
  assert.ok([400, 403].includes(noCsrf.status));

  // Saved memory renders back on the page.
  const after = await fetchPage(`/research?project=${projectId}`, cookie);
  const mem = section(after.html, "memory");
  assert.ok(mem.includes("خطوة معدّلة للاختبار") || after.html.includes("خطوة معدّلة للاختبار"));
  assert.match(mem, /data-ws-memory-selected>[\s\S]*data-ws-memory/);
  assert.ok(mem.includes(p.literature[0].title.slice(0, 20)), "selected study listed in memory");
  assert.ok(section(after.html, "profile").includes("عنوان معدّل للبحث"), "title edit persisted");

  // Post-done message becomes a project note, not a new project.
  const fourth = await call("/api/research/chat", { method: "POST", cookie, body: { q: "أضف ملاحظة: العينة مكتبة جامعة القاهرة", lang: "ar", project_id: projectId } });
  assert.equal(fourth.status, 200);
  assert.equal(fourth.data.stage, "done");
  assert.equal(fourth.data.project_id, projectId);
  const noted2 = await call(`/api/research/project?project=${projectId}`, { cookie });
  assert.ok(noted2.data.project.memory.notes.some((n) => n.text.includes("جامعة القاهرة")));

  // Three languages (workspace + Hypatia research mode).
  const enPage = await fetchPage(`/research?project=${projectId}&lang=en`, cookie);
  assert.match(enPage.html, /Research Profile/);
  assert.match(enPage.html, /Literature Collection/);
  assert.match(enPage.html, /Research Memory/);
  assert.match(enPage.html, /lang="en"/);
  const frPage = await fetchPage(`/research?project=${projectId}&lang=fr`, cookie);
  assert.match(frPage.html, /Profil de recherche/);
  assert.match(frPage.html, /Mémoire de recherche/);
  const arHome = await fetchPage("/research", cookie);
  assert.equal(arHome.status, 200);
  assert.match(arHome.html, /data-research-home/);
  assert.ok(arHome.html.includes(projectId), "project listed on research home");
  const assistant = await fetchPage("/assistant?mode=research", cookie);
  assert.match(assistant.html, /data-mode="research"/);
  assert.match(assistant.html, /data-initial-mode="research"/);
  const assistantEn = await fetchPage("/assistant?mode=research&lang=en", cookie);
  assert.match(assistantEn.html, /data-mode="research"[^>]*>Research</);
  assert.match(assistantEn.html, /href="\/research"/, "nav Research link in English");

  // Another account cannot read or modify the project.
  const other = await registerUser(unique("other"));
  const otherGet = await call(`/api/research/project?project=${projectId}`, { cookie: other.cookie });
  assert.equal(otherGet.status, 404);
  const otherPost = await call("/api/research/project", { method: "POST", cookie: other.cookie, body: { project_id: projectId, action: "add_note", text: "x" } });
  assert.equal(otherPost.status, 404);
  const otherPage = await fetchPage(`/research?project=${projectId}`, other.cookie);
  assert.equal(otherPage.status, 404);
  const missing = await fetchPage("/research?project=RP-202601-ZZZZ", cookie);
  assert.equal(missing.status, 404);
});

test("research: Hypatia can propose topics from published concepts, then run the same flow", { skip }, async () => {
  const { cookie } = await registerUser(unique("choose"));
  const start = await call("/api/research/chat", { method: "POST", cookie, body: { q: "ساعدني في اختيار موضوع", lang: "ar" } });
  assert.equal(start.status, 200);
  assert.equal(start.data.stage, "start_topics");
  assert.equal(start.data.choices.length, 3);
  const picked = start.data.choices[0].value;
  assert.ok(picked.length > 10);
  const next = await call("/api/research/chat", { method: "POST", cookie, body: { q: picked, lang: "ar", project_id: start.data.project_id } });
  assert.equal(next.data.stage, "questions");
  assert.match(next.data.reply, /1\)/);
  // Edited (not one of the proposed) topic at the topics stage is saved as an edit.
  const answers = await call("/api/research/chat", { method: "POST", cookie, body: { q: "دكتوراه\nمكتبة أكاديمية", lang: "ar", project_id: start.data.project_id } });
  assert.equal(answers.data.stage, "topics");
  const editedTopic = answers.data.choices[2].value + " — بالتطبيق على المكتبات العامة";
  const done = await call("/api/research/chat", { method: "POST", cookie, body: { q: editedTopic, lang: "ar", project_id: start.data.project_id } });
  assert.equal(done.data.stage, "done");
  const got = await call(`/api/research/project?project=${start.data.project_id}`, { cookie });
  assert.equal(got.data.project.chosen_topic, editedTopic);
  assert.ok(got.data.project.memory.edits.some((e) => e.what === "topic" && e.to === editedTopic), "edited topic recorded in memory");
  // English flow uses English prompts and topics.
  const enStart = await call("/api/research/chat", { method: "POST", cookie, body: { q: "artificial intelligence in academic libraries", lang: "en" } });
  assert.equal(enStart.data.stage, "questions");
  assert.match(enStart.data.reply, /specialisation/);
  const enTopics = await call("/api/research/chat", { method: "POST", cookie, body: { q: "PhD\nuniversity library in Egypt", lang: "en", project_id: enStart.data.project_id } });
  assert.equal(enTopics.data.choices.length, 3);
  assert.match(enTopics.data.choices[0].value, /an applied study/);
});
