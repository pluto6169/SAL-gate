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
// Machine sources wired in worker/src/lib/research-sources.ts.
const REGISTERED_MACHINE = new Set(["openalex", "crossref", "doaj", "openlibrary", "openaire", "qspace", "ust", "toubkal", "najah", "aub", "tlemcen", "batna", "annaba", "chlef", "tiaret", "sba", "setif2", "boumerdes", "adu", "ndltd", "archive", "thesesfr"]);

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
  assert.equal(report.total_tested >= 29, true, "at least 29 sources tested (including new Arabic repositories)");
  // Every registered machine source was tested by the source script.
  for (const id of REGISTERED_MACHINE) assert.equal(REPORT.get(id).kind, "machine", `${id} tested as machine source`);
  // Nothing outside the verified registry can appear as usable machine output.
  for (const id of USABLE_MACHINE) assert.equal(REGISTERED_MACHINE.has(id), true, `${id} usable machine source is in the verified registry`);
  // New Arabic repositories that pass the script on this run are usable.
  for (const id of ["najah", "batna", "chlef", "tiaret", "sba", "setif2", "boumerdes", "adu"]) {
    assert.equal(USABLE_MACHINE.has(id), true, `${id} is usable machine source`);
  }
  // Tlemcen flaps on the test machine network; it stays registered, is
  // reported as partial/flaky when down, and is usable when reachable.
  for (const id of ["tlemcen"]) {
    assert.equal(EXCLUDED.has(id), false, `${id} stays registered, not excluded`);
    assert.equal(report.flaky_registered.includes(id), true, `${id} recorded as flaky registered source`);
    if (USABLE_MACHINE.has(id)) assert.equal(REPORT.get(id).checks.machine_readable, true, `${id} machine readable when usable`);
    else assert.equal(report.machine_partial.includes(id), true, `${id} reported partial when network is down`);
  }
  // Excluded sources (failed checks): never machine-usable and never external.
  for (const id of EXCLUDED) {
    assert.equal(USABLE_MACHINE.has(id), false, `${id} not usable machine source`);
    assert.equal(USABLE_EXTERNAL.has(id), false, `${id} not an external link`);
  }
  // HTML-only sources have no machine API (so they can never be mixed into results).
  for (const id of USABLE_EXTERNAL) {
    const src = REPORT.get(id);
    assert.equal(src.kind, "html_external_link");
    assert.equal(src.checks.machine_readable, false, `${id} has no machine API`);
  }
  // The six external browser links verified for the workspace.
  for (const id of ["al-idrisi", "theses-algerie", "asjp", "zagazig", "aco", "doab"]) {
    assert.equal(USABLE_EXTERNAL.has(id), true, `${id} external link usable`);
  }
  // Unauthorized / unstable sources never enter the results or the external list.
  for (const id of ["scientigate", "shamaa", "eulc", "iasj", "bibalex"]) {
    assert.equal(USABLE_MACHINE.has(id), false, `${id} not a machine source`);
  }
  // Every new DSpace repository passed the machine-readable and Arabic search checks.
  for (const id of ["najah", "aub", "batna", "annaba", "chlef", "tiaret", "sba", "setif2", "boumerdes", "adu"]) {
    const src = REPORT.get(id);
    assert.equal(src.checks.machine_readable, true, `${id} machine readable`);
    assert.equal(src.checks.arabic_search, true, `${id} returns Arabic records`);
  }
  if (USABLE_MACHINE.has("tlemcen")) {
    const src = REPORT.get("tlemcen");
    assert.equal(src.checks.machine_readable, true, "tlemcen machine readable when reachable");
    assert.equal(src.checks.arabic_search, true, "tlemcen returns Arabic records when reachable");
  } else {
    assert.equal(report.machine_partial.includes("tlemcen"), true, "tlemcen partial when network is down");
    assert.equal(report.flaky_registered.includes("tlemcen"), true, "tlemcen recorded as flaky network source");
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

  // 2) Answers -> 4-5 narrower directions with different approaches, title formats and an English counterpart.
  const second = await call("/api/research/chat", { method: "POST", cookie, body: { q: "علم المكتبات والمعلومات\nماجستير\nمكتبة جامعية في مصر", lang: "ar", project_id: projectId } });
  assert.equal(second.status, 200);
  assert.equal(second.data.stage, "topics");
  assert.ok(second.data.choices.length >= 4 && second.data.choices.length <= 5, `4-5 directions (got ${second.data.choices.length})`);
  for (const t of second.data.choices) {
    assert.ok(t.value.includes("MARC21"), "narrower direction keeps the subject");
    assert.ok(t.label.includes("EN:") || /[A-Za-z]{4,}/.test(t.label), "choice shows an English counterpart");
  }
  assert.match(second.data.reply, /EN:/, "reply lists English titles");
  assert.equal(second.data.reply.includes("قوالب محلية"), false, "model path used when the model answers");

  // 3) Pick one -> concepts, queries, real literature, saved project.
  const picked = second.data.choices[0].value;
  const third = await call("/api/research/chat", { method: "POST", cookie, body: { q: picked, lang: "ar", project_id: projectId } });
  assert.equal(third.status, 200, third.raw.slice(0, 300));
  assert.equal(third.data.stage, "done");
  assert.equal(third.data.project_id, projectId);
  assert.ok(third.data.links.some((l) => l.href === `/research?project=${projectId}`), "link to the research file");
  assert.equal(third.data.links[0].href, `/research?project=${projectId}#ws-literature`, "previous-studies link is first");
  assert.ok(third.data.summary.concepts >= 5, "concepts extracted");
  assert.ok(third.data.summary.literature >= 10, `literature fetched (got ${third.data.summary.literature})`);
  assert.ok(third.data.summary.arabic >= 3, "Arabic records present");

  const got = await call(`/api/research/project?project=${projectId}`, { cookie });
  assert.equal(got.status, 200);
  const p = got.data.project;
  assert.equal(String(p.user_id), String(user.id));
  assert.equal(p.chosen_topic, picked);
  assert.equal(p.topic, TOPIC);

  // Model ideation: 4-5 directions, different approaches/formats, English titles,
  // topic terms stored, and at most 3 model calls per project.
  assert.ok(Array.isArray(p.directions) && p.directions.length >= 4 && p.directions.length <= 5, "directions saved");
  assert.equal(new Set(p.directions.map((d) => d.approach)).size, p.directions.length, "each direction has a different approach");
  const formats = new Set(p.directions.map((d) => d.format));
  for (const f of ["descriptive", "question", "comparative", "applied"]) assert.equal(formats.has(f), true, `title format ${f} present`);
  for (const d of p.directions) {
    assert.ok(d.title && d.question && d.keywords_ar.length >= 1 && d.keywords_en.length >= 1);
    assert.match(d.title_en, /[A-Za-z]{4,}/, "English counterpart title");
  }
  assert.ok(p.ai_calls >= 1 && p.ai_calls <= 3, `model calls within budget (${p.ai_calls})`);
  assert.ok(p.search_terms && p.search_terms.ar.length >= 1 && p.search_terms.en.length >= 1, "topic search terms stored");
  assert.equal(p.ai_steps && typeof p.ai_steps === "object", true);
  assert.ok(p.ai_steps.directions && p.ai_steps.terms && p.ai_steps.brief, "each model step result stored in D1");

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
    assert.equal(REGISTERED_MACHINE.has(w.source), true, `${w.source} is a verified machine source`);
    // Unauthorized / unstable sources never appear. Registered repositories
    // that only flaked on the test machine network (e.g. UST Yemen) stay in
    // the registry with retries and are allowed here.
    for (const bad of ["iasj", "eulc", "scientigate", "shamaa", "bibalex"]) assert.equal(w.source === bad, false, `${bad} is not shown`);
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
  // Abstract is available but not a core list field; advanced fields are real now.
  assert.ok(p.literature.some((w) => w.abstract), "abstract kept for on-request display");
  assert.deepEqual(p.deferred, { literature_screening: false, evidence_graph: false, methodology_advisor: false });
  assert.equal(typeof p.screening, "object");
  assert.ok(!Array.isArray(p.screening), "screening is a per-study decision map");
  assert.ok(p.evidence_graph && Array.isArray(p.evidence_graph.nodes) && Array.isArray(p.evidence_graph.edges), "evidence graph built from project data");
  assert.equal(p.methodology_advisor, null, "methodology advisor saved only after asking in Hypatia");

  // Evidence graph: only real nodes/edges, each with a source and a reason.
  {
    const g = p.evidence_graph;
    const ids = new Set(g.nodes.map((n) => n.id));
    const layers = new Set(g.nodes.map((n) => n.layer));
    for (const l of ["topic", "concept", "article", "author", "institution"]) assert.equal(layers.has(l), true, `graph layer ${l} present from real data`);
    for (const n of g.nodes) { assert.ok(String(n.source || "").trim().length > 3, `node source ${n.id}`); assert.ok(String(n.evidence || "").trim().length > 5, `node reason ${n.id}`); }
    for (const e of g.edges) {
      assert.ok(ids.has(e.from) && ids.has(e.to), `edge endpoints exist ${e.id}`);
      assert.ok(String(e.source || "").trim().length > 3, `edge source ${e.id}`);
      assert.ok(String(e.evidence || "").trim().length > 5, `edge reason ${e.id}`);
    }
    const conceptNodes = g.nodes.filter((n) => n.layer === "concept");
    assert.equal(conceptNodes.length, p.concepts.length, "concept nodes = project SAL Gate concepts");
    for (const c of p.concepts) assert.ok(ids.has(`concept:${c.id}`), `concept node ${c.id}`);
    const articleNodes = g.nodes.filter((n) => n.layer === "article");
    assert.equal(articleNodes.length, p.literature.length, "article nodes = real literature records");
    for (const w of p.literature) assert.ok(ids.has(`article:${w.key}`), `article node ${w.key}`);
    const authorNames = new Set(g.nodes.filter((n) => n.layer === "author").map((n) => n.label));
    const litAuthors = new Set(p.literature.flatMap((w) => w.authors));
    for (const a of authorNames) assert.ok(litAuthors.has(a), `author ${a} comes from a real record`);
    const instNames = new Set(g.nodes.filter((n) => n.layer === "institution").map((n) => n.label));
    const thesisVenues = new Set(p.literature.filter((w) => w.type === "thesis" && w.venue).map((w) => w.venue));
    for (const i of instNames) assert.ok(thesisVenues.has(i), `institution ${i} comes from a real thesis record`);
    // Concept → article edges only when the concept label really occurs in title/venue.
    const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    let conceptEdges = 0;
    for (const e of g.edges.filter((x) => x.type === "concept_in_title")) {
      conceptEdges += 1;
      const key = e.to.replace(/^article:/, "");
      const w = p.literature.find((x) => x.key === key);
      assert.ok(w, "edge points to a real work");
      const cid = e.from.replace(/^concept:/, "");
      const c = p.concepts.find((x) => x.id === cid);
      const hay = norm(`${w.title} ${w.venue || ""}`);
      assert.ok(c.labels.some((l) => norm(l.text).length >= 4 && hay.includes(norm(l.text))), `edge ${e.id} backed by a real label match`);
    }
    assert.ok(conceptEdges >= 1, "at least one concept→article edge backed by a title/venue match");
    const studyEdges = g.edges.filter((e) => e.type === "includes_study");
    assert.equal(studyEdges.length, p.literature.length, "every real article is linked to the topic");
    for (const e of studyEdges) {
      const w = p.literature.find((x) => x.key === e.to.replace(/^article:/, ""));
      assert.ok(w, "study edge points to a real record");
      assert.ok(e.evidence.includes(w.record_url), "topic→article edge names the real provider record");
      assert.ok(e.source.includes(w.source_label), "edge source names the real provider");
    }
    assert.ok(g.edges.some((e) => e.type === "authored_by"), "author edges exist");
    assert.ok(g.edges.some((e) => e.type === "supported_by_source") === g.nodes.some((n) => n.layer === "reference"), "reference edges exist exactly when snapshot references exist");
  }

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
    assert.equal(REGISTERED_MACHINE.has(s.provider) || s.provider === "all", true, `search log provider ${s.provider}`);
    assert.ok(Array.isArray(s.sources) && s.sources.length > 0);
  }

  // Workspace page (Arabic): all six outputs + memory + reproducibility + external links at bottom.
  const page = await fetchPage(`/research?project=${projectId}`, cookie);
  assert.equal(page.status, 200);
  const html = page.html;
  for (const name of ["profile", "brief", "concept-map", "evidence-graph", "literature", "search-strategy", "methodology", "plan", "memory", "reproducibility", "external-links"]) {
    assert.ok(section(html, name).length > 0, `section ${name} rendered`);
  }
  assert.ok(html.indexOf('id="ws-literature"') < html.indexOf('id="ws-external-links"'), "external links after fetched results");
  assert.ok(html.indexOf('id="ws-memory"') < html.indexOf('id="ws-external-links"'), "external links at the very bottom");
  const extSec = section(html, "external-links");
  for (const id of ["al-idrisi", "theses-algerie", "asjp", "zagazig", "aco", "doab"]) assert.ok(extSec.includes(`data-ws-external="${id}"`), `external link ${id} shown in its own section`);
  for (const id of [...EXCLUDED, "scientigate", "shamaa", "eulc", "iasj", "bibalex"]) {
    assert.equal(html.includes(`data-ws-external="${id}"`), false, `excluded ${id} not linked`);
    // UST Yemen / Tlemcen are registered DSpace repositories that flake on
    // the test machine network; they stay in the registry with retries.
    if (!REGISTERED_MACHINE.has(id)) assert.equal(html.includes(`data-source="${id}"`), false, `excluded ${id} not a result`);
  }
  assert.equal(section(html, "literature").includes("data-ws-external="), false, "no external links mixed into literature");
  assert.match(html, /data-ws-item/);
  assert.match(html, /<details class="ws-abstract">/, "abstract shown on request only (details)");
  assert.match(html, /data-ws-load-more/, "load more link on first page");
  assert.match(section(html, "search-strategy"), /OpenAlex/);
  assert.match(section(html, "concept-map"), /SAL-CON-\d{6}/);
  {
    const gSec = section(html, "evidence-graph");
    assert.ok(gSec.includes(`data-ws-graph-nodes="${p.evidence_graph.nodes.length}"`), "graph node count rendered");
    assert.ok(gSec.includes(`data-ws-graph-edges="${p.evidence_graph.edges.length}"`), "graph edge count rendered");
    assert.match(gSec, /<svg class="ws-graph-svg"/, "SVG graph rendered without external libraries");
    assert.equal((gSec.match(/data-graph-node="/g) || []).length, p.evidence_graph.nodes.length, "every graph node rendered in SVG");
    assert.match(gSec, /data-graph-json/, "graph data embedded for node/edge selection");
    {
      const rawJson = /<script type="application\/json" data-graph-json>([\s\S]*?)<\/script>/.exec(gSec)?.[1] ?? "";
      const parsed = JSON.parse(rawJson);
      assert.equal(parsed.nodes.length, p.evidence_graph.nodes.length, "embedded graph JSON parses (click/keyboard selection works)");
      assert.equal(parsed.edges.length, p.evidence_graph.edges.length, "embedded graph edges parse");
      assert.equal(parsed.nodes[0].layer_label.length > 0, true, "localized layer label in graph JSON");
      assert.equal(parsed.edges[0].evidence.length > 5, true, "edge evidence in graph JSON");
    }
    assert.match(gSec, /data-graph-detail/, "detail panel for source + reason");
    assert.match(gSec, /tabindex="0" role="button" data-graph-node=/, "graph nodes are keyboard focusable");
    assert.ok((gSec.match(/data-graph-edge-ref="/g) || []).length === p.evidence_graph.edges.length, "edge evidence table lists every edge");
    assert.match(gSec, /جدول العلاقات والأدلة/, "evidence table rendered");
    assert.ok(section(html, "methodology").includes("data-ws-ask-methodology"), "methodology prompt link before asking");
    assert.ok(!/قريبًا|coming soon|bientôt/i.test(gSec + section(html, "methodology")), "no placeholder text");
  }
  assert.match(section(html, "reproducibility"), /data-ws-search="all"/);
  const totalPages = Math.ceil(p.literature.length / 10);
  assert.match(html, new RegExp(`data-ws-page>صفحة 1 من ${totalPages}`));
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
  assert.ok(keys1.size === 10 && keys2.size === Math.min(10, p.literature.length - 10), "pagination splits the collection");
  for (const k of keys2) assert.equal(keys1.has(k), false, "page 2 has new records");

  // Research memory via API (CRUD with CSRF token from page, like the browser).
  const csrf = /data-csrf="([^"]+)"/.exec(html)?.[1] ?? "";
  assert.ok(csrf, "workspace exposes CSRF token");
  const firstKey = p.literature[0].key;
  // Screening: Relevant at title/abstract stage.
  const selected = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: firstKey, status: "relevant" } });
  assert.equal(selected.status, 200, selected.raw.slice(0, 200));
  assert.equal(selected.data.project.screening[firstKey].status, "relevant");
  assert.equal(selected.data.project.screening[firstKey].stage, "title_abstract");
  assert.equal(selected.data.project.screening[firstKey].history.length, 1);
  assert.ok(!Number.isNaN(Date.parse(selected.data.project.screening[firstKey].at)), "decision date recorded");
  // Not Relevant without a reason or note is rejected.
  const secondKey = p.literature[1].key;
  const noReason = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: secondKey, status: "not_relevant" } });
  assert.equal(noReason.status, 400);
  assert.match(noReason.raw, /exclusion_reason_required/);
  // Not Relevant with a reason + note.
  const rejected = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: secondKey, status: "not_relevant", reason: "outside_scope", note: "لا يتناول المكتبات الجامعية" } });
  assert.equal(rejected.status, 200, rejected.raw.slice(0, 200));
  assert.equal(rejected.data.project.screening[secondKey].status, "not_relevant");
  assert.equal(rejected.data.project.screening[secondKey].reason, "outside_scope");
  assert.equal(rejected.data.project.screening[secondKey].note, "لا يتناول المكتبات الجامعية");
  // Free-text exclusion reason is accepted too.
  const thirdKey = p.literature[2].key;
  const freeReason = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: thirdKey, status: "not_relevant", note: "سبب حر: دراسة عن الأرشيف فقط" } });
  assert.equal(freeReason.status, 200, freeReason.raw.slice(0, 200));
  assert.equal(freeReason.data.project.screening[thirdKey].note, "سبب حر: دراسة عن الأرشيف فقط");
  // Full Text Needed → Relevant moves to the full-text stage and keeps history.
  const fourthKey = p.literature[3].key;
  const needFull = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: fourthKey, status: "full_text_needed" } });
  assert.equal(needFull.data.project.screening[fourthKey].status, "full_text_needed");
  assert.equal(needFull.data.project.screening[fourthKey].stage, "title_abstract");
  const fullDecided = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: fourthKey, status: "relevant" } });
  assert.equal(fullDecided.data.project.screening[fourthKey].status, "relevant");
  assert.equal(fullDecided.data.project.screening[fourthKey].stage, "full_text", "follow-up decision is recorded at the full-text stage");
  assert.deepEqual(fullDecided.data.project.screening[fourthKey].history.map((h) => [h.status, h.stage]), [["full_text_needed", "title_abstract"], ["relevant", "full_text"]]);
  // Maybe Relevant and Duplicate states persist.
  const fifthKey = p.literature[4].key;
  const maybe = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: fifthKey, status: "maybe_relevant" } });
  assert.equal(maybe.data.project.screening[fifthKey].status, "maybe_relevant");
  const sixthKey = p.literature[5].key;
  const dupe = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: sixthKey, status: "duplicate", note: "نسخة منشورة أخرى" } });
  assert.equal(dupe.data.project.screening[sixthKey].status, "duplicate");
  // Invalid status / unknown study are rejected.
  const badStatus = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: firstKey, status: "accepted" } });
  assert.equal(badStatus.status, 400);
  const unknownStudy = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: { project_id: projectId, action: "screening_decision", key: "wnope", status: "relevant" } });
  assert.equal(unknownStudy.status, 400);
  // Screening needs the account and the CSRF token.
  const screenNoCsrf = await call("/api/research/project", { method: "POST", cookie, headers: { "x-csrf-token": "wrong-token" }, body: { project_id: projectId, action: "screening_decision", key: firstKey, status: "duplicate" } });
  assert.equal(screenNoCsrf.status, 403);
  assert.equal((await call(`/api/research/project?project=${projectId}`, { cookie })).data.project.screening[firstKey].status, "relevant", "rejected CSRF call did not change the decision");
  const screenGuest = await call("/api/research/project", { method: "POST", body: { project_id: projectId, action: "screening_decision", key: firstKey, status: "duplicate" } });
  assert.equal(screenGuest.status, 401);
  // Screening decisions are recorded in research memory as researcher decisions.
  assert.ok(fullDecided.data.project.memory.edits.some((e) => e.what === "screening"), "screening decision recorded in memory edits");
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
  assert.ok(mem.includes(p.literature[0].title.slice(0, 20)), "relevant study listed in memory");
  assert.match(mem, /data-ws-memory-screening>/, "screening decision log in memory");
  assert.match(mem, /data-ws-memory-screen="[^"]+" data-status="not_relevant" data-stage="title_abstract"/, "excluded study recorded with its stage");
  assert.ok(mem.includes("سبب حر: دراسة عن الأرشيف فقط"), "free-text exclusion reason shown in memory");
  assert.ok(mem.includes("لا يتناول المكتبات الجامعية"), "exclusion note shown in memory");
  assert.match(mem, /data-ws-memory-screen-counts>[^<]*مرتبطة 2/, "memory counts reflect screening decisions");
  assert.ok(section(after.html, "profile").includes("عنوان معدّل للبحث"), "title edit persisted");

  // Literature page: status counts, per-record status controls and status filter.
  {
    const litSec = section(after.html, "literature");
    assert.match(litSec, /data-ws-status-counts="/, "status counts rendered");
    const counts = JSON.parse((/data-ws-status-counts="([^"]+)"/.exec(litSec)?.[1] ?? "{}").replace(/&quot;/g, '"'));
    assert.equal(counts.relevant, 2, "relevant count");
    assert.equal(counts.not_relevant, 2, "not relevant count");
    assert.equal(counts.maybe_relevant, 1, "maybe relevant count");
    assert.equal(counts.duplicate, 1, "duplicate count");
    assert.equal(counts.full_text_needed, 0, "full text needed count after full-text decision");
    assert.equal(counts.unscreened, p.literature.length - 6, "unscreened count");
    assert.equal(litSec.includes(`data-ws-screen="${firstKey}"`), true, "per-record screening controls");
    assert.match(litSec, new RegExp(`data-ws-screen="${firstKey}"[\\s\\S]*?data-ws-screen-current="relevant"`), "saved status shown on the record");
    assert.match(litSec, /data-ws-action="screening_decision"[^>]*data-key="[^"]+" data-status="relevant"/, "quick status buttons");
    assert.match(litSec, /data-ws-exclude-form/, "exclusion reason form on each record");
    assert.match(litSec, /data-ws-exclude-reason/, "reason list in the exclusion form");
    assert.match(litSec, /فحص النص الكامل/, "full-text stage shown");
    const onlyMaybe = await fetchPage(`/research?project=${projectId}&status=maybe_relevant`, cookie);
    const maybeItems = [...section(onlyMaybe.html, "literature").matchAll(/data-ws-item data-key="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(maybeItems, [fifthKey], "status filter returns only the matching record");
    const onlyRelevant = await fetchPage(`/research?project=${projectId}&status=relevant`, cookie);
    const relItems = [...section(onlyRelevant.html, "literature").matchAll(/data-ws-item data-key="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(new Set(relItems), new Set([firstKey, fourthKey]), "relevant filter includes full-text relevant record");
  }

  // Post-done message becomes a project note, not a new project.
  const fourth = await call("/api/research/chat", { method: "POST", cookie, body: { q: "أضف ملاحظة: العينة مكتبة جامعة القاهرة", lang: "ar", project_id: projectId } });
  assert.equal(fourth.status, 200);
  assert.equal(fourth.data.stage, "done");
  assert.equal(fourth.data.project_id, projectId);
  const noted2 = await call(`/api/research/project?project=${projectId}`, { cookie });
  assert.ok(noted2.data.project.memory.notes.some((n) => n.text.includes("جامعة القاهرة")));

  // Research Methodology Advisor inside Hypatia research dialogue: guidance +
  // only real references from the project collection (or an honest "none").
  {
    const meth = await call("/api/research/chat", { method: "POST", cookie, body: { q: "اقترح لي المنهجية المناسبة لموضوعي وأدوات جمع البيانات وحدود كل منهج", lang: "ar", project_id: projectId } });
    assert.equal(meth.status, 200, meth.raw.slice(0, 300));
    assert.equal(meth.data.ok, true);
    assert.equal(meth.data.stage, "done");
    assert.equal(meth.data.project_id, projectId);
    assert.match(meth.data.reply, /المنهجية المقترحة/);
    assert.match(meth.data.reply, /أدوات جمع البيانات/);
    assert.match(meth.data.reply, /الحدود/);
    assert.match(meth.data.reply, /المراجع المنهجية/);
    assert.ok(meth.data.links.some((l) => l.href === `/research?project=${projectId}`), "link to the methodology section");
    const gotMeth = await call(`/api/research/project?project=${projectId}`, { cookie });
    const a = gotMeth.data.project.methodology_advisor;
    assert.ok(a, "methodology advice saved in the project (D1)");
    assert.equal(a.topic, picked);
    assert.ok(Array.isArray(a.methods) && a.methods.length >= 2, "methods tailored to the topic");
    for (const m of a.methods) {
      assert.ok(m.name && m.description, "method has name and description");
      assert.ok(Array.isArray(m.tools) && m.tools.length >= 1, "method lists data-collection tools");
      assert.ok(Array.isArray(m.limits) && m.limits.length >= 1, "method lists limits");
    }
    assert.ok(["sufficient", "partial", "none"].includes(a.sufficiency));
    assert.ok(a.sufficiency_note.length > 10, "sufficiency stated plainly");
    assert.ok(Array.isArray(a.references), "references array (may be empty)");
    for (const r of a.references) {
      const w = p.literature.find((x) => x.key === r.key);
      assert.ok(w, `methodology reference ${r.key} is a real project record`);
      assert.equal(r.title, w.title);
      assert.equal(r.record_url, w.record_url);
      assert.equal(REGISTERED_MACHINE.has(r.source), true, "reference comes from a verified source");
    }
    if (a.references.length === 0) {
      assert.equal(a.sufficiency, "none");
      assert.match(a.sufficiency_note, /لا توجد/);
      assert.match(meth.data.reply, /لا توجد/);
    } else {
      assert.ok(a.references.length <= 8);
    }
    for (const g of a.glossary) {
      assert.match(g.id, /^SAL-CON-\d{6}$/, "glossary anchor is a real SAL Gate concept");
      assert.ok(g.definition.length > 10, "glossary anchor carries its published definition");
    }
    assert.ok(gotMeth.data.project.memory.edits.some((e) => e.what === "methodology"), "methodology advice recorded in memory edits");
    assert.ok(gotMeth.data.project.memory.notes.some((n) => n.text.includes("سؤال منهجية")), "methodology question noted in memory");
    const methPage = await fetchPage(`/research?project=${projectId}`, cookie);
    const mSec = section(methPage.html, "methodology");
    assert.ok(mSec.includes(`data-ws-sufficiency="${a.sufficiency}"`), "saved methodology rendered in workspace");
    assert.ok(mSec.includes(a.methods[0].name.slice(0, 15)), "method name rendered");
    assert.equal((mSec.match(/data-ws-method-ref="/g) || []).length, a.references.length, "only saved real references rendered");
    assert.ok(mSec.includes(a.sufficiency_note.slice(0, 25)), "sufficiency note rendered");
    const methEn = await fetchPage(`/research?project=${projectId}&lang=en`, cookie);
    const methEnSec = section(methEn.html, "methodology");
    assert.match(methEnSec, /Methodology Advisor/);
    assert.match(methEnSec, /Suggested methods/);
    assert.match(methEnSec, /Data-collection tools/);
    assert.ok(methEnSec.includes(a.sufficiency_note) === false, "stored Arabic note is not shown verbatim in the English page");
    assert.match(methEnSec, /(Methodology references|There are not enough|Methodology references in your project collection are few|real studies in your project collection)/);
    const methFr = await fetchPage(`/research?project=${projectId}&lang=fr`, cookie);
    const methFrSec = section(methFr.html, "methodology");
    assert.match(methFrSec, /Conseiller méthodologique/);
    assert.match(methFrSec, /Méthodes suggérées/);
    assert.match(methFrSec, /Outils de collecte/);
  }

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
  assert.ok(enTopics.data.choices.length >= 4 && enTopics.data.choices.length <= 5, "English flow also gets 4-5 directions");
  assert.match(enTopics.data.reply, /English counterpart/, "English prompt for ideation");
  for (const c of enTopics.data.choices) assert.ok(String(c.value).length > 12, "English direction title");
});

test("research: topic outside the glossary gets honest not-found note and still searches", { skip }, async () => {
  const { cookie } = await registerUser(unique("offgloss"));
  const topic = "أثر الرقمنة على خدمات الإعارة في المكتبات العامة";
  const first = await call("/api/research/chat", { method: "POST", cookie, body: { q: topic, lang: "ar" } });
  assert.equal(first.status, 200);
  const projectId = first.data.project_id;
  const dirs = await call("/api/research/chat", { method: "POST", cookie, body: { q: "ماجستير\nمكتبة عامة", lang: "ar", project_id: projectId } });
  assert.equal(dirs.data.stage, "topics");
  const picked = dirs.data.choices[0].value;
  const done = await call("/api/research/chat", { method: "POST", cookie, body: { q: picked, lang: "ar", project_id: projectId } });
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  assert.equal(done.data.stage, "done");
  assert.match(done.data.reply, /غير موجود[ة]? في قاموس|غير موجودة في قاموس SAL Gate|المفاهيم غير موجودة في قاموس SAL Gate/, "say plainly the concept is not in the glossary");
  assert.ok(done.data.links.some((l) => l.href.endsWith("#ws-literature")), "direct link to previous studies");
  const got = await call(`/api/research/project?project=${projectId}`, { cookie });
  const p = got.data.project;
  assert.equal(p.concepts.length, 0, "no fake glossary concept for an outside topic");
  assert.ok(p.glossary_not_found.length >= 1, "missing terms listed plainly");
  // Search queries are built from the chosen topic terms, not from any glossary label.
  assert.ok(p.queries.some((q) => q.provider === "openalex" && /رقمنة|الإعارة|المكتبات|digitization|lending|public libraries/i.test(q.query)), "topic-driven query");
  assert.ok(p.search_terms.ar.some((t) => /رقمن|إعارة|مكتبات/i.test(t)), "topic terms extracted");
  const page = await fetchPage(`/research?project=${projectId}`, cookie);
  assert.equal(page.status, 200, "page renders even with zero glossary matches");
  assert.match(section(page.html, "profile"), /data-ws-glossary-missing/);
  assert.match(section(page.html, "literature"), /الدراسات السابقة/);
});

test("research: model quota failure falls back to creative templates without breaking", { skip }, async () => {
  const { cookie } = await registerUser(unique("quota"));
  const topic = "أثر الرقمنة في المكتبات العامة [[ai-fail]]";
  const first = await call("/api/research/chat", { method: "POST", cookie, body: { q: topic, lang: "ar" } });
  assert.equal(first.status, 200);
  const projectId = first.data.project_id;
  const dirs = await call("/api/research/chat", { method: "POST", cookie, body: { q: "ماجستير", lang: "ar", project_id: projectId } });
  assert.equal(dirs.status, 200, dirs.raw.slice(0, 300));
  assert.equal(dirs.data.stage, "topics");
  assert.ok(dirs.data.choices.length >= 4 && dirs.data.choices.length <= 5, "template fallback still gives 4-5 directions");
  assert.match(dirs.data.reply, /قوالب محلية/, "fallback note shown");
  assert.match(dirs.data.reply, /EN:/, "template directions still include English titles");
  const picked = dirs.data.choices[0].value;
  const done = await call("/api/research/chat", { method: "POST", cookie, body: { q: picked, lang: "ar", project_id: projectId } });
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  assert.equal(done.data.stage, "done");
  const got = await call(`/api/research/project?project=${projectId}`, { cookie });
  assert.equal(got.data.project.ai_steps.directions.source, "template");
  assert.ok(got.data.project.ai_calls <= 3, "still within 3-call budget");
  const page = await fetchPage(`/research?project=${projectId}`, cookie);
  assert.equal(page.status, 200, "workspace page renders after quota failure");
});
