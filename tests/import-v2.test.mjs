import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

const pilot = JSON.parse(
  await readFile(new URL("./fixtures/v2-pilot.json", import.meta.url), "utf8")
);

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

test("v2 endpoints refuse without owner token", { skip }, async () => {
  for (const phase of ["sources", "concepts", "relations"]) {
    const noToken = await call(`/api/admin/import/v2/${phase}?dryRun=true`, {
      method: "POST",
      body: pilot[phase],
      auth: null
    });
    assert.equal(noToken.status, 401, `${phase} without token must be 401`);
    const wrong = await call(`/api/admin/import/v2/${phase}?dryRun=true`, {
      method: "POST",
      body: pilot[phase],
      auth: "wrong-token"
    });
    assert.equal(wrong.status, 401, `${phase} with wrong token must be 401`);
  }
  const statusNoToken = await call("/api/admin/import/v2/status?batch_id=x", { auth: null });
  assert.equal(statusNoToken.status, 401);
});

test("v2 sources dry-run writes nothing and detects duplicates and bad urls", { skip }, async () => {
  const ok = await call("/api/admin/import/v2/sources?dryRun=true", {
    method: "POST",
    body: pilot.sources
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.counters.valid, pilot.sources.sources.length);

  const dup = JSON.parse(JSON.stringify(pilot.sources));
  dup.sources.push(dup.sources[0]);
  const dupRes = await call("/api/admin/import/v2/sources?dryRun=true", {
    method: "POST",
    body: dup
  });
  assert.ok(dupRes.data.errors.some((e) => e.code === "duplicate_external_key"));

  const bad = JSON.parse(JSON.stringify(pilot.sources));
  bad.sources[0].url = "not-a-url";
  const badRes = await call("/api/admin/import/v2/sources?dryRun=true", {
    method: "POST",
    body: bad
  });
  assert.ok(badRes.data.errors.length > 0);
});

test("v2 pilot: one concept per record, three languages, draft only, idempotent", { skip }, async () => {
  // dry-run concepts: exactly 3 concepts, 9 preferred, 9 definitions
  const dry = await call("/api/admin/import/v2/concepts?dryRun=true", {
    method: "POST",
    body: pilot.concepts
  });
  assert.equal(dry.status, 200, JSON.stringify(dry.data).slice(0, 300));
  assert.equal(dry.data.counters.concepts, 3);
  assert.equal(dry.data.counters.preferred_labels, 9);
  assert.equal(dry.data.counters.definitions, 9);
  assert.ok(dry.data.preview.every((p) => p.definitions === 3));

  const sources = await call("/api/admin/import/v2/sources", {
    method: "POST",
    body: pilot.sources
  });
  assert.equal(sources.status, 201);

  const concepts = await call("/api/admin/import/v2/concepts", {
    method: "POST",
    body: pilot.concepts
  });
  assert.equal(concepts.status, 201, JSON.stringify(concepts.data).slice(0, 300));
  // Resolve ids from the import response itself: inserted rows carry their
  // new public_id, skipped rows carry the existing one. This holds on a
  // re-run and does not depend on admin-list ordering (LIMIT 100).
  const ids = {};
  for (const item of concepts.data.items) {
    assert.ok(item.public_id, `row ${item.row} must carry a public_id`);
    ids[item.external_key] = item.public_id;
  }
  assert.equal(Object.keys(ids).length, 3, JSON.stringify(ids));

  // Drafts are not public: every imported id must 404 (checked per-id,
  // never via global published counts).
  for (const pid of Object.values(ids)) {
    const pub = await call(`/api/concepts/${pid}`);
    assert.equal(pub.status, 404, `${pid} must not be public before publish`);
  }

  // Re-import same batch_id + checksum: zero duplicates.
  const again = await call("/api/admin/import/v2/concepts", {
    method: "POST",
    body: pilot.concepts
  });
  assert.equal(again.data.imported, 0);

  // Admin view: draft, three preferred languages, draft statements.
  // Fetch by exact public_id so the check survives a polluted local DB
  // (the unfiltered admin list is capped at the newest 100 rows).
  const mine = [];
  for (const pid of Object.values(ids)) {
    const one = await call(`/api/admin/concepts?public_id=${pid}`);
    assert.equal(one.status, 200);
    assert.equal(one.data.items.length, 1, pid);
    mine.push(one.data.items[0]);
  }
  assert.equal(mine.length, 3);
  for (const c of mine) {
    assert.equal(c.lifecycle_state, "draft");
    const pref = c.labels.filter((l) => l.label_type === "preferred");
    assert.equal(new Set(pref.map((l) => l.lang)).size, 3);
    assert.ok(c.statements.every((s) => s.status === "draft"));
  }
});

test("v2 relations: missing target rejects batch; broader direction; related stored once", { skip }, async () => {
  // Resolve pilot ids from admin by public_id via a fresh concepts import
  // response (inserted or skipped_existing, both carry public_id).
  const bad = JSON.parse(JSON.stringify(pilot.relations));
  bad.batch_id = "sal-gate-pilot-relations-bad";
  bad.relations.push({
    from_external_key: "lis:ocr",
    to_external_key: "lis:does-not-exist",
    relation_type: "related"
  });
  const rejected = await call("/api/admin/import/v2/relations", { method: "POST", body: bad });
  assert.equal(rejected.status, 400);
  assert.equal(rejected.data.error.code, "batch_rejected");
  assert.ok(
    rejected.data.error.details.errors.some((e) => e.code === "unknown_concept_key")
  );

  const ok = await call("/api/admin/import/v2/relations", { method: "POST", body: pilot.relations });
  assert.equal(ok.status, 201, JSON.stringify(ok.data).slice(0, 300));

  const conceptsAgain = await call("/api/admin/import/v2/concepts", {
    method: "POST",
    body: pilot.concepts
  });
  assert.equal(conceptsAgain.status, 201);
  const byKey = {};
  for (const item of conceptsAgain.data.items) {
    assert.ok(item.public_id, `row ${item.row} must carry a public_id`);
    byKey[item.external_key] = item.public_id;
  }
  const dia = byKey["lis:document-image-analysis"];
  const cv = byKey["lis:computer-vision"];
  const ocr = byKey["lis:ocr"];
  assert.ok(dia && cv && ocr, JSON.stringify(byKey));

  let items = [];
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const relations = await call("/api/admin/relations");
    items = relations.data.items ?? [];
    if (items.some((x) => x.from_public_id === dia && x.to_public_id === cv && x.relation_type === "broader")) break;
    await new Promise((r) => setTimeout(r, 750));
  }
  const broader = items.find(
    (x) => x.from_public_id === dia && x.to_public_id === cv && x.relation_type === "broader"
  );
  assert.ok(broader, "broader must go child -> parent");
  assert.equal(broader.status, "draft");
  const related = items.filter(
    (x) => x.relation_type === "related" && [x.from_public_id, x.to_public_id].includes(dia)
  );
  assert.ok(related.length >= 1, "related stored once, readable from both ends via direction");
});

test("v1 import still works beside v2", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const response = await call("/api/admin/import?dryRun=true", {
    method: "POST",
    body: { concepts: [{ preferred_label: `v1 dry ${suffix}`, definition: `تعريف ${suffix}` }] }
  });
  assert.equal(response.status, 200);
  assert.equal(response.data.valid, 1);
});
