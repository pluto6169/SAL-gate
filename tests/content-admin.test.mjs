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
    body: { display_name: `Admin Content Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201, "agent create");
  return agent.data.id;
}

async function createPublishedConcept(agentId, suffix, key, title) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `content-${key}-${suffix}`,
      page_title: title,
      scope: "classification",
      concept_class: "field"
    }
  });
  assert.equal(concept.status, 201);

  const label = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: title }
  });
  assert.equal(label.status, 201);

  const statement = await call(`/api/admin/concepts/${concept.data.id}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف ${title}`,
      responsible_agent_id: agentId
    }
  });
  assert.equal(statement.status, 201);

  for (const [kind, id] of [
    ["labels", label.data.id],
    ["statements", statement.data.id]
  ]) {
    assert.equal((await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" })).status, 200);
    assert.equal(
      (
        await call(`/api/admin/${kind}/${id}/approve`, {
          method: "POST",
          body: { reviewer_agent_id: agentId }
        })
      ).status,
      200
    );
    assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200);
  }

  const published = await call(`/api/admin/concepts/${concept.data.id}/publish`, {
    method: "POST"
  });
  assert.equal(published.status, 200);

  return {
    id: concept.data.id,
    publicId: concept.data.public_id,
    statementId: statement.data.id
  };
}

test("admin content: relations, sources, evidence, rights, licenses", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);

  const first = await createPublishedConcept(agentId, suffix, "a", `مفهوم أول ${suffix}`);
  const second = await createPublishedConcept(agentId, suffix, "b", `مفهوم ثاني ${suffix}`);

  // 1. Licenses: create, then search by code.
  const license = await call("/api/admin/licenses", {
    method: "POST",
    body: { code: `CC-BY-${suffix}`, name: "Creative Commons Attribution" }
  });
  assert.equal(license.status, 201);

  const licenseSearch = await call(`/api/admin/licenses?q=${encodeURIComponent(`CC-BY-${suffix}`)}`);
  assert.equal(licenseSearch.status, 200);
  assert.ok(licenseSearch.data.items.some((item) => item.code === `CC-BY-${suffix}`));

  // 2. Source with bibliographic fields.
  const source = await call("/api/admin/sources", {
    method: "POST",
    body: {
      title: `كتاب تجريبي ${suffix}`,
      year: 2020,
      source_type: "book",
      author_agent_id: agentId,
      license_id: license.data.id,
      identifier: `ISBN-${suffix}`,
      access_note: "Citation only"
    }
  });
  assert.equal(source.status, 201);
  assert.match(source.data.public_id, /^SAL-SRC-[0-9]{6}$/);

  // 3. Link the source to the statement as evidence.
  const evidence = await call(`/api/admin/statements/${first.statementId}/evidence`, {
    method: "POST",
    body: {
      source_id: source.data.id,
      locator: "ص. 12",
      evidence_type: "paraphrase",
      evidence_role: "supporting_evidence"
    }
  });
  assert.equal(evidence.status, 201);

  const duplicateEvidence = await call(`/api/admin/statements/${first.statementId}/evidence`, {
    method: "POST",
    body: { source_id: source.data.id, locator: "ص. 12" }
  });
  assert.equal(duplicateEvidence.status, 409);

  // 4. Rights assessment, then an update of the same use type.
  const rights = await call(`/api/admin/sources/${source.data.id}/rights`, {
    method: "POST",
    body: {
      use_type: "quotation",
      decision: "allowed",
      rationale: "الاقتباس مسموح مع الإسناد.",
      reviewer_agent_id: agentId
    }
  });
  assert.equal(rights.status, 201);

  const rightsUpdate = await call(`/api/admin/sources/${source.data.id}/rights`, {
    method: "POST",
    body: {
      use_type: "quotation",
      decision: "restricted",
      rationale: "يُقيَّد حتى مراجعة قانونية.",
      reviewer_agent_id: agentId
    }
  });
  assert.equal(rightsUpdate.status, 200);
  assert.equal(rightsUpdate.data.decision, "restricted");

  // 5. Relation with an approved SKOS type, then approve it.
  const relation = await call("/api/admin/relations", {
    method: "POST",
    body: {
      from_public_id: first.publicId,
      to_public_id: second.publicId,
      relation_type: "related",
      status: "draft"
    }
  });
  assert.equal(relation.status, 201);

  const relationApproved = await call(`/api/admin/relations/${relation.data.id}`, {
    method: "PATCH",
    body: { status: "approved" }
  });
  assert.equal(relationApproved.status, 200);
  assert.equal(relationApproved.data.status, "approved");

  // 6. The public concept shows the relation and the source.
  const publicFirst = await call(`/api/concepts/${first.publicId}`);
  assert.equal(publicFirst.status, 200);
  assert.ok(
    publicFirst.data.concept.relations.some(
      (item) => item.public_id === second.publicId && item.type === "related"
    ),
    "published relation should appear"
  );
  assert.ok(
    publicFirst.data.concept.sources.some((item) => item.title === `كتاب تجريبي ${suffix}`),
    "linked source should appear"
  );

  // 7. A custom relation type needs a label, then works.
  const customCode = `depends_on_${suffix}`;
  const badCustom = await call("/api/admin/relations", {
    method: "POST",
    body: {
      from_public_id: first.publicId,
      to_public_id: second.publicId,
      relation_type: customCode
    }
  });
  assert.equal(badCustom.status, 400);
  assert.equal(badCustom.data.error.code, "invalid_field");

  const custom = await call("/api/admin/relations", {
    method: "POST",
    body: {
      from_public_id: first.publicId,
      to_public_id: second.publicId,
      relation_type: customCode,
      relation_label: "يعتمد على",
      status: "approved"
    }
  });
  assert.equal(custom.status, 201);

  const types = await call("/api/admin/relation-types");
  assert.equal(types.status, 200);
  assert.ok(types.data.items.some((item) => item.code === customCode && item.vocabulary === "custom"));

  // 8. Soft delete removes the relation from the public page.
  const archived = await call(`/api/admin/relations/${relation.data.id}`, {
    method: "DELETE"
  });
  assert.equal(archived.status, 200);
  assert.equal(archived.data.status, "archived");

  const afterArchive = await call(`/api/concepts/${first.publicId}`);
  assert.ok(
    afterArchive.data.concept.relations.every((item) => item.type !== "related"),
    "archived relation must disappear"
  );

  // 9. Self relation is refused.
  const selfRelation = await call("/api/admin/relations", {
    method: "POST",
    body: {
      from_public_id: first.publicId,
      to_public_id: first.publicId,
      relation_type: "related"
    }
  });
  assert.equal(selfRelation.status, 400);

  // 10. Admin list exposes every state with ids.
  const adminList = await call("/api/admin/concepts");
  assert.equal(adminList.status, 200);
  const listed = adminList.data.items.find((item) => item.public_id === first.publicId);
  assert.ok(listed);
  assert.ok(listed.labels.length >= 1);
  assert.ok(listed.statements.some((statement) => statement.id === first.statementId));
});

test("admin content routes need a token", { skip }, async () => {
  const relations = await call("/api/admin/relations", { auth: null });
  assert.equal(relations.status, 401);

  const sources = await call("/api/admin/sources", { auth: "wrong" });
  assert.equal(sources.status, 401);

  const licenses = await call("/api/admin/licenses", { auth: null });
  assert.equal(licenses.status, 401);
});
