// Multilingual assistant retrieval test: five real questions per language
// (ar / en / fr) must return evidence (published concept hit) from the same
// index, even when the concept's only definition is Arabic and the question
// matches an English or French label. Uses the local fake AI binding via
// RAG_FAKE_AI (never the live Workers AI model).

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
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { status: response.status, data, raw };
}

let counter = 0;
function unique(prefix) {
  counter += 1;
  return `${prefix}-${Date.now()}${counter}`;
}

async function publishLabel(conceptId, agentId, { lang, type = "preferred", text }) {
  const res = await call(`/api/admin/concepts/${conceptId}/labels`, {
    method: "POST",
    body: { lang, label_type: type, text }
  });
  assert.equal(res.status, 201, `label ${lang}: ${JSON.stringify(res.data)}`);
  const id = res.data.id;
  assert.equal((await call(`/api/admin/labels/${id}/submit`, { method: "POST" })).status, 200);
  assert.equal((await call(`/api/admin/labels/${id}/approve`, { method: "POST", body: { reviewer_agent_id: agentId } })).status, 200);
  assert.equal((await call(`/api/admin/labels/${id}/publish`, { method: "POST" })).status, 200);
  return id;
}

// One published concept with labels in ar/en/fr and an Arabic-only definition.
async function publishMultilingualConcept({ ar, en, fr, altEn, definition }) {
  const suffix = unique("ml");
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `ML Tester ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201, `agent: ${JSON.stringify(agent.data)}`);
  const agentId = agent.data.id;

  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: { canonical_slug: `ml-${suffix}`, page_title: en, scope: "general", concept_class: "field" }
  });
  assert.equal(concept.status, 201, `concept: ${JSON.stringify(concept.data)}`);
  const conceptId = concept.data.id;

  await publishLabel(conceptId, agentId, { lang: "ar", text: ar });
  await publishLabel(conceptId, agentId, { lang: "en", text: en });
  await publishLabel(conceptId, agentId, { lang: "fr", text: fr });
  if (altEn) await publishLabel(conceptId, agentId, { lang: "en", type: "alternative", text: altEn });

  const defRes = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    body: { lang: "ar", statement_type: "definition", authorship_type: "original", text: definition, responsible_agent_id: agentId }
  });
  assert.equal(defRes.status, 201, `statement: ${JSON.stringify(defRes.data)}`);
  const stId = defRes.data.id;
  assert.equal((await call(`/api/admin/statements/${stId}/submit`, { method: "POST" })).status, 200);
  assert.equal((await call(`/api/admin/statements/${stId}/approve`, { method: "POST", body: { reviewer_agent_id: agentId } })).status, 200);
  assert.equal((await call(`/api/admin/statements/${stId}/publish`, { method: "POST" })).status, 200);

  const published = await call(`/api/admin/concepts/${conceptId}/publish`, { method: "POST" });
  assert.equal(published.status, 200, `concept publish: ${JSON.stringify(published.data)}`);
  return concept.data;
}

async function ask(question, lang) {
  return call("/api/assistant", {
    method: "POST",
    body: { q: question, mode: "navigate", lang, turn: 0 },
    auth: null
  });
}

test("assistant-multilingual: ar/en/fr questions all find the concept from the shared label index", { skip }, async () => {
  const marker = unique("ml").replace(/[^a-z0-9]/gi, "");
  const concepts = [
    {
      ar: `فهرسة التجربة ${marker}`,
      en: `Experimental Cataloguing ${marker}`,
      fr: `Catalogage expérimental ${marker}`,
      definition: "عملية تنظيم السجلات الببليوغرافية وضبط نقاط الوصول في الفهرس."
    },
    {
      ar: `بيانات المعمل ${marker}`,
      en: `Laboratory Metadata ${marker}`,
      fr: `Métadonnées de laboratoire ${marker}`,
      definition: "بيانات وصفية تصف مجموعات البيانات العلمية وطريقة إنتاجها."
    },
    {
      ar: `استرجاع المكتبة ${marker}`,
      en: `Library Retrieval ${marker}`,
      fr: `Recherche documentaire ${marker}`,
      definition: "عملية استرجاع الوثائق من الفهرس حسب طلب المستفيد."
    },
    {
      ar: `حفظ الأرشيف ${marker}`,
      en: `Archival Preservation ${marker}`,
      fr: `Préservation archivistique ${marker}`,
      definition: "إجراءات حماية المواد الرقمية من التقادم وفقدان البيانات."
    },
    {
      ar: `حوكمة المعلومات ${marker}`,
      en: `Information Governance ${marker}`,
      fr: `Gouvernance de l'information ${marker}`,
      altEn: `Data Stewardship ${marker}`,
      definition: "سياسات تضبط جودة المعلومات وسلامتها واستخدامها في المؤسسة."
    }
  ];
  const published = [];
  for (const c of concepts) published.push(await publishMultilingualConcept(c));

  let reindex = null;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    reindex = await call("/api/admin/rag/reindex", { method: "POST", body: attempt === 0 ? { action: "start" } : {} });
    // Other test files run in parallel and may also reindex the shared local
    // DB, so only the reindex response itself is asserted here; evidence is
    // checked per question below.
    assert.equal(reindex.status, 200, `reindex: ${reindex.raw}`);
    assert.equal(reindex.data?.ok, true, `reindex ok: ${reindex.raw}`);
    if (reindex.data?.status === "complete" || reindex.data?.status === "paused" || reindex.data?.status === "failed") break;
  }

  const questions = [
    { ar: `ما هي ${concepts[0].ar}؟`, en: `What is ${concepts[0].en}?`, fr: `Qu'est-ce que le ${concepts[0].fr} ?` },
    { ar: `ما هي ${concepts[1].ar}؟`, en: `What is ${concepts[1].en}?`, fr: `Qu'est-ce que les ${concepts[1].fr} ?` },
    { ar: `ما هي ${concepts[2].ar}؟`, en: `What is ${concepts[2].en}?`, fr: `Qu'est-ce que la ${concepts[2].fr} ?` },
    { ar: `ما هي ${concepts[3].ar}؟`, en: `What is ${concepts[3].en}?`, fr: `Qu'est-ce que la ${concepts[3].fr} ?` },
    { ar: `ما هي ${concepts[4].ar}؟`, en: `What is ${concepts[4].en}?`, fr: `Qu'est-ce que la ${concepts[4].fr} ?` }
  ];

  const failures = [];
  for (const lang of ["ar", "en", "fr"]) {
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i][lang];
      const res = await ask(q, lang);
      const data = res.data;
      const hit = (data?.hits ?? []).some((h) => h.id === published[i].public_id);
      const evidence = res.status === 200 && data?.ok === true && data.status !== "no_evidence" && hit;
      if (!evidence) failures.push(`${lang} Q${i + 1} "${q}" -> status=${res.status} api=${data?.status} hits=${JSON.stringify(data?.hits)} reason=${data?.rag_reason}`);
      if (data?.status === "generated") {
        assert.match(String(data.answer ?? ""), /\[\d+\]/, `${lang} Q${i + 1}: generated answer must cite a source`);
      }
    }
  }
  assert.deepEqual(failures, [], `multilingual retrieval failures:\n${failures.join("\n")}`);

  // An alternative English label must also reach the same concept from Arabic data.
  const altRes = await ask(`What is ${concepts[4].altEn}?`, "en");
  assert.equal(altRes.status, 200);
  assert.ok(altRes.data?.status !== "no_evidence", `alternative label no_evidence: ${JSON.stringify(altRes.data)}`);
  assert.ok(
    (altRes.data?.hits ?? []).some((h) => h.id === published[4].public_id),
    `alternative label must hit the concept: ${JSON.stringify(altRes.data?.hits)}`
  );
});
