import test from "node:test";
import assert from "node:assert/strict";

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
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

async function createAgent(suffix) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Search Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201, "agent create");
  return agent.data.id;
}

async function createPublishedConcept(agentId, suffix, slugSuffix, labelText) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `search-${slugSuffix}-${suffix}`,
      page_title: `صفحة ${labelText}`,
      scope: "general",
      concept_class: "process"
    }
  });
  assert.equal(concept.status, 201, "concept create");

  const label = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: labelText }
  });
  assert.equal(label.status, 201, "label create");

  const statement = await call(`/api/admin/concepts/${concept.data.id}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف ${labelText} في علوم المعلومات`,
      responsible_agent_id: agentId
    }
  });
  assert.equal(statement.status, 201, "statement create");

  for (const [kind, id] of [
    ["labels", label.data.id],
    ["statements", statement.data.id]
  ]) {
    const submitted = await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" });
    assert.equal(submitted.status, 200, `${kind} submit`);
    const approved = await call(`/api/admin/${kind}/${id}/approve`, {
      method: "POST",
      body: { reviewer_agent_id: agentId }
    });
    assert.equal(approved.status, 200, `${kind} approve`);
    const published = await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" });
    assert.equal(published.status, 200, `${kind} publish`);
  }

  const publishedConcept = await call(`/api/admin/concepts/${concept.data.id}/publish`, {
    method: "POST"
  });
  assert.equal(publishedConcept.status, 200, "concept publish");

  return {
    publicId: concept.data.public_id,
    conceptId: concept.data.id
  };
}

test("search finds normalized Arabic and hides drafts", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);

  const classification = await createPublishedConcept(
    agentId,
    suffix,
    "t1",
    `فهرسة ${suffix}`
  );
  const archive = await createPublishedConcept(agentId, suffix, "t2", `أرشيف ${suffix}`);
  const library = await createPublishedConcept(agentId, suffix, "t3", `مكتبة ${suffix}`);

  // Ta marbuta and ha are the same for search.
  const taMarbuta = await call(`/api/search?q=${encodeURIComponent("فهرسه")}&lang=ar`);
  assert.equal(taMarbuta.status, 200);
  assert.ok(
    taMarbuta.data.items.some((item) => item.public_id === classification.publicId),
    "فهرسه should find فهرسة"
  );

  // Hamza alef and bare alef are the same for search.
  const hamza = await call(`/api/search?q=${encodeURIComponent("ارشيف")}&lang=ar`);
  assert.equal(hamza.status, 200);
  assert.ok(
    hamza.data.items.some((item) => item.public_id === archive.publicId),
    "ارشيف should find أرشيف"
  );

  // Ha and ta marbuta match in both directions.
  const ha = await call(`/api/search?q=${encodeURIComponent("مكتبه")}&lang=ar`);
  assert.equal(ha.status, 200);
  assert.ok(
    ha.data.items.some((item) => item.public_id === library.publicId),
    "مكتبه should find مكتبة"
  );

  // A draft concept with the same word must never appear.
  const draft = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `draft-${suffix}`,
      page_title: "مسودة غير منشورة",
      scope: "general",
      concept_class: "process"
    }
  });
  assert.equal(draft.status, 201);
  const draftLabel = await call(`/api/admin/concepts/${draft.data.id}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: `مكتبة مسودة ${suffix}` }
  });
  assert.equal(draftLabel.status, 201);

  const draftSearch = await call(`/api/search?q=${encodeURIComponent("مكتبه")}&lang=ar`);
  assert.equal(draftSearch.status, 200);
  assert.ok(
    draftSearch.data.items.every((item) => item.public_id !== draft.data.public_id),
    "a draft concept must not appear in search"
  );

  // A pending tag must not appear either.
  const tag = await call(`/api/admin/concepts/${library.conceptId}/tags`, {
    method: "POST",
    body: { lang: "ar", text: `وسم بحث ${suffix}` }
  });
  assert.equal(tag.status, 201);
  const tagSearch = await call(`/api/search?q=${encodeURIComponent(`وسم بحث ${suffix}`)}`);
  assert.equal(tagSearch.status, 200);
  assert.ok(
    tagSearch.data.items.every((item) => item.public_id !== library.publicId),
    "a pending tag must not appear in search"
  );
});

test("search rejects short and unsafe queries without a 500", { skip }, async () => {
  const short = await call("/api/search?q=%D9%81");
  assert.equal(short.status, 400);
  assert.equal(short.data.error.code, "query_too_short");

  const empty = await call("/api/search?q=");
  assert.equal(empty.status, 400);

  const symbols = await call(`/api/search?q=${encodeURIComponent('"*() : -')}`);
  assert.equal(symbols.status, 400);
  assert.equal(symbols.data.error.code, "invalid_query");

  const mixed = await call(`/api/search?q=${encodeURIComponent('مكتبة "')}`);
  assert.ok([200, 400].includes(mixed.status), "mixed query must not fail with 500");
  assert.notEqual(mixed.status, 500);

  const badLang = await call(`/api/search?q=${encodeURIComponent("مكتبه")}&lang=de`);
  assert.equal(badLang.status, 400);
  assert.equal(badLang.data.error.code, "invalid_language");

  const clamped = await call(`/api/search?q=${encodeURIComponent("مكتبه")}&limit=999`);
  assert.equal(clamped.status, 200);
  assert.ok(clamped.data.limit <= 50);
  assert.ok(clamped.data.items.length <= 50);
});
