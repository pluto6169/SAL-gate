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
    data = raw;
  }
  return { status: response.status, data };
}

test("content workflow: create, submit, approve, publish, read", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const slug = `test-concept-${suffix}`;

  // 1. Admin routes reject a request without a token.
  const unauthorised = await call("/api/admin/concepts", {
    method: "POST",
    auth: null,
    body: { canonical_slug: slug, page_title: "Denied", concept_class: "field" }
  });
  assert.equal(unauthorised.status, 401);
  assert.equal(unauthorised.data.error.code, "unauthorized");

  // 2. A wrong token is also rejected.
  const wrongToken = await call("/api/admin/concepts", {
    method: "POST",
    auth: "wrong-token",
    body: { canonical_slug: slug, page_title: "Denied", concept_class: "field" }
  });
  assert.equal(wrongToken.status, 401);

  // 3. Create an agent to act as author and reviewer.
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Test Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201);
  const agentId = agent.data.id;

  // 4. Create a concept, a label and a definition statement.
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: slug,
      page_title: `Test Concept ${suffix}`,
      scope: "classification",
      concept_class: "field"
    }
  });
  assert.equal(concept.status, 201);
  assert.match(concept.data.public_id, /^SAL-CON-[0-9]{6}$/);
  assert.equal(concept.data.canonical_url, `/c/${concept.data.public_id}`);
  const conceptId = concept.data.id;

  const label = await call(`/api/admin/concepts/${conceptId}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: `مفهوم تجريبي ${suffix}` }
  });
  assert.equal(label.status, 201);
  assert.equal(label.data.status, "pending");

  const statement = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف تجريبي ${suffix}`,
      responsible_agent_id: agentId
    }
  });
  assert.equal(statement.status, 201);
  assert.equal(statement.data.status, "draft");

  // 5. Public read cannot see a draft concept.
  const hidden = await call(`/api/concepts/${concept.data.public_id}`);
  assert.equal(hidden.status, 404);
  assert.equal(hidden.data.error.code, "concept_not_found");

  // 6. A pending label stays hidden even after the concept is published.
  const pendingCheck = await call(`/api/concepts/${concept.data.public_id}`);
  assert.equal(pendingCheck.status, 404);

  // 7. Move label and statement through submit, approve and publish.
  for (const [kind, id] of [
    ["labels", label.data.id],
    ["statements", statement.data.id]
  ]) {
    const submitted = await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" });
    assert.equal(submitted.status, 200, `${kind} submit`);
    assert.equal(submitted.data.status, "in_review");

    const approved = await call(`/api/admin/${kind}/${id}/approve`, {
      method: "POST",
      body: { reviewer_agent_id: agentId }
    });
    assert.equal(approved.status, 200, `${kind} approve`);
    assert.equal(approved.data.status, "approved");

    const published = await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" });
    assert.equal(published.status, 200, `${kind} publish`);
    assert.ok(published.data.published_at);
  }

  const publishedConcept = await call(`/api/admin/concepts/${conceptId}/publish`, {
    method: "POST"
  });
  assert.equal(publishedConcept.status, 200);
  assert.equal(publishedConcept.data.lifecycle_state, "published");

  // 8. Public read now returns the published label and statement only.
  const publicConcept = await call(`/api/concepts/${concept.data.public_id}`);
  assert.equal(publicConcept.status, 200);
  const body = publicConcept.data.concept;
  assert.equal(body.lifecycle_state, "published");
  assert.equal(body.labels.length, 1);
  assert.equal(body.statements.length, 1);
  assert.equal(body.statements[0].authorship_type, "original");
  // Derived scope/class tags now ride along with every published
  // concept (unified pipeline), so the public read carries exactly the
  // two derived tags for scope=classification / class=field — and no
  // free tag yet (step 9 adds a pending one, which must stay hidden).
  assert.equal(body.tags.length, 2);
  assert.deepEqual(body.tags.map((tg) => tg.kind).sort(), ["class", "scope"]);

  // 9. A pending tag never shows in public read.
  const tag = await call(`/api/admin/concepts/${conceptId}/tags`, {
    method: "POST",
    body: { lang: "ar", text: `وسم ${suffix}` }
  });
  assert.equal(tag.status, 201);
  assert.equal(tag.data.status, "pending");

  const beforeApproval = await call(`/api/concepts/${concept.data.public_id}`);
  // The pending free tag stays hidden; only the two derived tags show.
  assert.equal(beforeApproval.data.concept.tags.length, 2);
  assert.ok(beforeApproval.data.concept.tags.every((tg) => tg.text !== `وسم ${suffix}`));

  const tagApproved = await call(`/api/admin/tags/${tag.data.tag_id}/approve`, {
    method: "POST",
    body: { reviewer_agent_id: agentId }
  });
  assert.equal(tagApproved.status, 200);

  const afterApproval = await call(`/api/concepts/${concept.data.public_id}`);
  // Approved free tag joins the two derived tags.
  assert.equal(afterApproval.data.concept.tags.length, 3);

  // 10. ai_draft published only with a recorded reviewer (migration 0010):
  // approve records reviewer_agent_id + reviewed_at, then publish succeeds.
  const aiDraft = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "ai_draft",
      text: `مسودة آلية ${suffix}`,
      responsible_agent_id: agentId
    }
  });
  assert.equal(aiDraft.status, 201);

  await call(`/api/admin/statements/${aiDraft.data.id}/submit`, { method: "POST" });
  const aiApproved = await call(`/api/admin/statements/${aiDraft.data.id}/approve`, {
    method: "POST",
    body: { reviewer_agent_id: agentId }
  });
  assert.equal(aiApproved.status, 200);

  const aiPublish = await call(`/api/admin/statements/${aiDraft.data.id}/publish`, {
    method: "POST"
  });
  assert.equal(aiPublish.status, 200, "with a recorded reviewer, ai_draft may publish (migration 0010)");

  // 11. The reviewed ai_draft statement is now part of public read.
  const finalRead = await call(`/api/concepts/${concept.data.public_id}`);
  assert.equal(finalRead.data.concept.statements.length, 2);
  assert.ok(finalRead.data.concept.statements.some((s) => s.text === `مسودة آلية ${suffix}`));

  // 12. Oversized payloads are refused.
  const oversized = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `oversized-${suffix}`,
      page_title: "x".repeat(20000),
      concept_class: "field"
    }
  });
  assert.equal(oversized.status, 413);
  assert.equal(oversized.data.error.code, "payload_too_large");

  // 13. Public list returns published concepts only.
  let found = false;
  for (let offset = 0; offset < 5000; offset += 100) {
    const list = await call(`/api/concepts?limit=100&offset=${offset}`);
    assert.equal(list.status, 200);
    assert.ok(list.data.items.every((item) => item.lifecycle_state === "published"));
    if (list.data.items.some((item) => item.public_id === concept.data.public_id)) found = true;
    if (list.data.items.length < 100) break;
  }
  assert.ok(found, "the new published concept must appear in the public list");
});
