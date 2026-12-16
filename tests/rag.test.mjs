// RAG assistant tests. These never call the live Workers AI model: they use
// the local fake binding injected via RAG_FAKE_AI in worker/.dev.vars
// (mode "ok" for the main suite; mode "fail" is tested by restarting the
// server with RAG_FAKE_AI=fail and re-running this file — then the
// generation assertions fall back to plain chunks, not an error).
//
// The server must be started with RAG_FAKE_AI=ok (default in .dev.vars).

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

async function publishConcept({ label, definition, extraStatement } = {}) {
  const suffix = unique("rag");

  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `RAG Tester ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201, `agent: ${JSON.stringify(agent.data)}`);
  const agentId = agent.data.id;

  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `rag-${suffix}`,
      page_title: label,
      scope: "general",
      concept_class: "field"
    }
  });
  assert.equal(concept.status, 201, `concept: ${JSON.stringify(concept.data)}`);
  const conceptId = concept.data.id;

  const labelRes = await call(`/api/admin/concepts/${conceptId}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: label }
  });
  assert.equal(labelRes.status, 201, `label: ${JSON.stringify(labelRes.data)}`);
  assert.equal((await call(`/api/admin/labels/${labelRes.data.id}/submit`, { method: "POST" })).status, 200);
  assert.equal((await call(`/api/admin/labels/${labelRes.data.id}/approve`, { method: "POST", body: { reviewer_agent_id: agentId } })).status, 200);
  assert.equal((await call(`/api/admin/labels/${labelRes.data.id}/publish`, { method: "POST" })).status, 200);

  const defRes = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: definition,
      responsible_agent_id: agentId
    }
  });
  assert.equal(defRes.status, 201, `statement: ${JSON.stringify(defRes.data)}`);
  assert.equal((await call(`/api/admin/statements/${defRes.data.id}/submit`, { method: "POST" })).status, 200);
  assert.equal((await call(`/api/admin/statements/${defRes.data.id}/approve`, { method: "POST", body: { reviewer_agent_id: agentId } })).status, 200);
  assert.equal((await call(`/api/admin/statements/${defRes.data.id}/publish`, { method: "POST" })).status, 200);

  if (extraStatement) {
    const extra = await call(`/api/admin/concepts/${conceptId}/statements`, {
      method: "POST",
      body: {
        lang: "ar",
        statement_type: "definition",
        authorship_type: extraStatement.authorship_type,
        text: extraStatement.text,
        responsible_agent_id: agentId
      }
    });
    assert.equal(extra.status, 201, `extra statement: ${JSON.stringify(extra.data)}`);
    // ai_draft rows stay unpublished drafts: the index must exclude them
    // by authorship AND by published_at being null.
    if (extraStatement.authorship_type !== "ai_draft") {
      assert.equal((await call(`/api/admin/statements/${extra.data.id}/submit`, { method: "POST" })).status, 200);
      assert.equal((await call(`/api/admin/statements/${extra.data.id}/approve`, { method: "POST", body: { reviewer_agent_id: agentId } })).status, 200);
      assert.equal((await call(`/api/admin/statements/${extra.data.id}/publish`, { method: "POST" })).status, 200);
    }
  }

  const published = await call(`/api/admin/concepts/${conceptId}/publish`, { method: "POST" });
  assert.equal(published.status, 200, `concept publish: ${JSON.stringify(published.data)}`);
  return concept.data;
}

async function reindex() {
  const res = await call("/api/admin/rag/reindex", { method: "POST", body: {} });
  assert.equal(res.status, 200, `reindex: ${res.raw}`);
  return res.data;
}

async function ask(question) {
  const res = await call("/api/assistant", { method: "POST", body: { q: question, mode: "navigate", lang: "ar", turn: 0 }, auth: null });
  const raw = res.raw;
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { res, data, text: raw };
}

test("rag redirects to the assistant and the assistant page ships a chat form", { skip }, async () => {
  const redirect = await fetch(`${baseUrl}/rag?q=test`, { redirect: "manual" });
  assert.ok([301, 302].includes(redirect.status), "/rag redirects");
  const location = new URL(redirect.headers.get("location") ?? "", baseUrl);
  assert.equal(location.pathname, "/assistant");
  assert.equal(location.search, "?q=test");
  await redirect.text();
  const res = await fetch(`${baseUrl}/rag`);
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.match(text, /<h1[^>]*>مساعد المتحف<\/h1>/);
  assert.match(text, /id="pv-chat"/);
  assert.match(text, /id="pv-chat-input"/);
  assert.match(text, /class="pv-chat-form"/);
  assert.doesNotMatch(text, /action="\/rag"/);
});

test("approved concept is indexed and answered with sources", { skip }, async () => {
  // Keep digits in the marker: stripping them left a constant marker, so
  // older runs' concepts filled the candidate cap before this run's concept.
  const marker = `فهرسة${unique("موضوعية").replace(/[^\p{L}\p{N}]/gu, "")}`;
  const concept = await publishConcept({
    label: "الفهرسة الموضوعية",
    definition: `${marker} هي عملية تحليل محتوى الوثيقة واستخراج الموضوعات التي تناقشها لتمثيلها بمصطلحات مضبوطة.`
  });
  const stats = await reindex();
  assert.ok(stats.indexed >= 1, `indexed: ${JSON.stringify(stats)}`);

  const { res, data } = await ask(`${marker} ما هي؟`);
  assert.equal(res.status, 200);
  assert.equal(data?.ok, true, `assistant ok: ${JSON.stringify(data)}`);
  const hits = data?.hits ?? [];
  assert.ok(hits.some((h) => h.url.includes(`/c/${concept.public_id}`)), "must link the concept page");
  if (data?.status === "generated") {
    assert.match(String(data.answer ?? ""), /\[\d+\]/, "answer must cite a source number");
  }
});

test("ai_draft content never appears in the answer", { skip }, async () => {
  const secret = `سر مسودة لا يظهر أبدًا ${unique("كلمة")}`;
  const markerLabel = `مفهوم${unique("مسودة").replace(/[^\p{L}]/gu, "")}`;
  await publishConcept({
    label: markerLabel,
    definition: "تعريف معتمد عادي للمفهوم هذا حتى يظهر في النتائج.",
    extraStatement: { text: secret, authorship_type: "ai_draft" }
  });
  await reindex();
  const { res, data } = await ask(markerLabel);
  assert.equal(res.status, 200);
  assert.ok(!JSON.stringify(data).includes(secret), "ai_draft secret must not leak into the answer");
});

test("far question returns the no-evidence message", { skip }, async () => {
  const marker = `zxqw${unique("far").replace(/[^a-z]/gi, "")}`;
  await publishConcept({
    label: "علم المكتبات",
    definition: "علم المكتبات يدرس تنظيم المعلومات والمكتبات وخدمات المستفيدين."
  });
  await reindex();
  const { res, data } = await ask(`${marker} vkjh plmn`);
  assert.equal(res.status, 200);
  assert.ok(["no_evidence", "direct"].includes(data?.status), `far question status: ${JSON.stringify(data)}`);
  if (data?.status === "no_evidence") assert.equal(data.answer, null);
});

test("over-long question is rejected with a clear error", { skip }, async () => {
  const long = "word ".repeat(60);
  const { res, data } = await ask(long);
  assert.equal(res.status, 400);
  assert.equal(data?.status, "invalid");
  assert.match(String(data?.error ?? ""), /طويل|كحد أقصى/);
});

test("admin rag endpoints require the owner token", { skip }, async () => {
  const res = await fetch(`${baseUrl}/api/admin/rag/reindex`, { method: "POST" });
  assert.equal(res.status, 401);
  await res.text();
});
