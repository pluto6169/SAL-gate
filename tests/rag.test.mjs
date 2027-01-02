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

async function reindex(body = {}) {
  let last = null;
  for (let i = 0; i < 200; i += 1) {
    const res = await call("/api/admin/rag/reindex", { method: "POST", body: i === 0 ? body : {} });
    assert.equal(res.status, 200, `reindex: ${res.raw}`);
    assert.equal(res.data?.ok, true, `reindex ok: ${res.raw}`);
    last = res.data;
    if (last.status === "complete" || last.status === "paused" || last.status === "failed") break;
  }
  return last;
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
  assert.ok(stats.indexed_total >= 1, `indexed: ${JSON.stringify(stats)}`);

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

test("reindex status reports progress, remaining and coverage and is admin-only", { skip }, async () => {
  const done = await reindex({ action: "start", force: false });
  assert.equal(done.status, "complete", `status: ${JSON.stringify(done)}`);
  assert.equal(done.pending, 0, "no pending chunks after a complete reindex");
  assert.equal(done.failed_total, 0, "no failed chunks after a complete reindex");
  assert.ok(done.eligible_total >= 1, "eligible chunks are counted");
  assert.equal(done.indexed_valid, done.eligible_total - done.pending - done.blocked, "index coverage matches eligible minus pending and blocked");
  assert.equal(done.batch_size, 20);
  assert.ok(done.chunks_per_call <= 200);

  const status = await call("/api/admin/rag/reindex", { method: "GET" });
  assert.equal(status.status, 200, `status: ${status.raw}`);
  assert.equal(status.data?.ok, true);
  assert.equal(status.data.status, "complete");
  assert.equal(status.data.pending, 0);

  const anon = await fetch(`${baseUrl}/api/admin/rag/reindex`, { method: "GET" });
  assert.equal(anon.status, 401);
  await anon.text();
});

test("a failed embedding batch is recorded with the real error and resumes from the same cursor", { skip }, async () => {
  const suffix = unique("resume").replace(/[^a-zA-Z0-9]/g, "");
  const label = `فهرسةاستئناف${suffix} [[ai-fail-twice]]`;
  const concept = await publishConcept({
    label,
    definition: "تعريف معتمد لاختبار استئناف دفعة الفهرسة بعد فشل مؤقت."
  });
  const first = await call("/api/admin/rag/reindex", { method: "POST", body: { action: "start", force: false } });
  assert.equal(first.status, 200, `first: ${first.raw}`);
  assert.equal(first.data?.status, "paused", `expected paused: ${first.raw}`);
  assert.ok(first.data?.failed_total >= 1, `failed counted: ${first.raw}`);
  assert.ok((first.data?.failures ?? []).some((f) => f.chunk_kind === "label" && /3040|Capacity/i.test(f.error)), `real error stored: ${first.raw}`);
  assert.match(String(first.data?.last_error ?? ""), /3040|Capacity/i);
  assert.ok(first.data?.pending >= 1, "failed chunk stays pending");

  const second = await reindex();
  assert.equal(second.status, "complete", `resumed: ${JSON.stringify(second)}`);
  assert.equal(second.failed_total, 0);
  assert.equal(second.failures.length, 0);
  assert.equal(second.pending, 0);

  const token = label.split(" ")[0];
  const { res, data } = await ask(token);
  assert.equal(res.status, 200);
  assert.ok((data?.hits ?? []).some((h) => h.id === concept.public_id), "resumed chunk is searchable");
});

test("visitor RAG returns chunks with sources when AI is unavailable, without 503 or error", { skip }, async () => {
  const suffix = unique("quota").replace(/[^a-zA-Z0-9]/g, "");
  const token = `فهرسةحصه${suffix}`;
  const concept = await publishConcept({
    label: token,
    definition: "تعريف معتمد لاختبار الرجوع إلى المقاطع عند انتهاء حصة Workers AI."
  });
  const done = await reindex({ action: "start", force: false });
  assert.equal(done.status, "complete", `reindex: ${JSON.stringify(done)}`);

  const { res, data } = await ask(`${token} [[ai-fail]]`);
  assert.equal(res.status, 200, `assistant: ${res.status}`);
  assert.equal(data?.ok, true, `ok: ${JSON.stringify(data)}`);
  assert.equal(data?.status, "direct", `fallback status: ${JSON.stringify(data)}`);
  assert.ok((data?.hits ?? []).some((h) => h.id === concept.public_id), "grounded hit returned");
  assert.ok(Array.isArray(data?.sources) && data.sources.length > 0, "chunk sources returned");
  assert.ok(
    data.sources.some((s) => s.public_id === concept.public_id && String(s.text ?? "").includes(token)),
    `chunk text + source returned: ${JSON.stringify(data?.sources)}`
  );
  assert.ok(!JSON.stringify(data).includes("ai_unavailable"), "no AI outage error leaked");
  assert.equal(data?.answer, null, "no invented answer when AI is unavailable");

  const thinkRes = await call("/api/assistant", {
    method: "POST",
    body: { q: `${token} [[ai-fail]]`, mode: "think", lang: "ar", turn: 0 },
    auth: null
  });
  assert.equal(thinkRes.status, 200, `think: ${thinkRes.raw}`);
  assert.equal(thinkRes.data?.ok, true);
  assert.notEqual(thinkRes.data?.status, "busy");
  assert.ok((thinkRes.data?.hits ?? []).some((h) => h.id === concept.public_id), "think fallback keeps grounded hits");
});

test("admin rag endpoints require the owner token", { skip }, async () => {
  const res = await fetch(`${baseUrl}/api/admin/rag/reindex`, { method: "POST" });
  assert.equal(res.status, 401);
  await res.text();
});
