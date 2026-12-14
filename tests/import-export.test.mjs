import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

async function call(path, { method = "GET", body, auth = token, contentType } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) {
    headers["content-type"] = contentType ?? "application/json";
  }
  if (auth) headers.authorization = `Bearer ${auth}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
  });
  const raw = await response.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = raw;
  }
  return { status: response.status, data, headers: response.headers };
}

async function titleExists(title) {
  const response = await call("/api/admin/concepts");
  assert.equal(response.status, 200);
  return response.data.items.some((item) => item.page_title === title);
}

const HEADER =
  "preferred_label,alternative_labels,definition,scope_note,tags,source_title,source_year,source_type,source_author,source_license,source_locator";

function csvRow(label, definition) {
  return `${label},,${definition},,وسم ${label},كتاب الاستيراد,2020,book,مؤلف الاستيراد,,ص. 10`;
}

function csv(rows) {
  return [HEADER, ...rows].join("\r\n");
}

test("dry run reports without writing", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const firstTitle = `تجربة أولى ${suffix}`;
  const secondTitle = `تجربة ثانية ${suffix}`;

  const body = csv([
    csvRow(firstTitle, `تعريف أول ${suffix}`),
    csvRow(secondTitle, `تعريف ثاني ${suffix}`)
  ]);

  const response = await call("/api/admin/import?dryRun=true", {
    method: "POST",
    body,
    contentType: "text/csv"
  });

  assert.equal(response.status, 200);
  assert.equal(response.data.dryRun, true);
  assert.equal(response.data.total, 2);
  assert.equal(response.data.valid, 2);
  assert.deepEqual(response.data.errors, []);
  assert.equal(await titleExists(firstTitle), false, "dry run must not write concepts");
  assert.equal(await titleExists(secondTitle), false, "dry run must not write concepts");
});

test("one bad row rejects the whole file", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const goodTitle = `سليمة ${suffix}`;

  const body = csv([
    csvRow(goodTitle, `تعريف سليم ${suffix}`),
    `${`بدون تعريف ${suffix}`},,,,وسم,كتاب,2020,book,,,`
  ]);

  const response = await call("/api/admin/import", {
    method: "POST",
    body,
    contentType: "text/csv"
  });

  assert.equal(response.status, 400);
  assert.equal(response.data.error.code, "import_rejected");
  const errors = response.data.error.details.errors;
  assert.equal(errors.length, 1);
  assert.equal(errors[0].row, 3);
  assert.match(errors[0].message, /التعريف مطلوب/);
  assert.equal(await titleExists(goodTitle), false, "a rejected file must not write anything");
});

test("a duplicate preferred label is refused with a clear reason", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const label = `مكررة ${suffix}`;

  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Import Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201);

  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `import-dup-${suffix}`,
      page_title: label,
      scope: "general",
      concept_class: "process"
    }
  });
  assert.equal(concept.status, 201);

  const createdLabel = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: label }
  });
  assert.equal(createdLabel.status, 201);

  const response = await call("/api/admin/import?dryRun=true", {
    method: "POST",
    body: csv([csvRow(label, `تعريف ${suffix}`)]),
    contentType: "text/csv"
  });

  assert.equal(response.status, 200);
  assert.equal(response.data.valid, 0);
  assert.equal(response.data.invalid, 1);
  assert.match(response.data.errors[0].message, /موجودة بالفعل/);
});

test("ten rows import as drafts with sequential public ids", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const rows = Array.from({ length: 10 }, (_, index) =>
    csvRow(`استيراد ${suffix} رقم ${index + 1}`, `تعريف الاستيراد ${suffix} رقم ${index + 1}`)
  );

  const response = await call("/api/admin/import", {
    method: "POST",
    body: csv(rows),
    contentType: "text/csv"
  });

  assert.equal(response.status, 201);
  assert.equal(response.data.imported, 10);
  const ids = response.data.items.map((item) => item.public_id);
  assert.equal(new Set(ids).size, 10, "public ids must be unique");

  const numbers = ids.map((id) => Number(id.slice("SAL-CON-".length)));
  assert.deepEqual(
    numbers,
    Array.from({ length: 10 }, (_, index) => numbers[0] + index),
    "public ids must be sequential"
  );

  const list = await call("/api/admin/concepts");
  assert.equal(list.status, 200);
  const imported = list.data.items.filter((item) => ids.includes(item.public_id));
  assert.equal(imported.length, 10);
  for (const item of imported) {
    assert.equal(item.lifecycle_state, "draft");
    assert.ok(item.labels.some((label) => label.label_type === "preferred"));
    assert.ok(item.statements.some((statement) => statement.statement_type === "definition"));
    assert.ok(item.statements.every((statement) => statement.status === "draft"));
  }
});

test("import enforces the row limit", { skip }, async () => {
  const concepts = Array.from({ length: 1001 }, (_, index) => ({
    preferred_label: `حد ${index}`,
    definition: `تعريف ${index}`
  }));

  const response = await call("/api/admin/import?dryRun=true", {
    method: "POST",
    body: { concepts }
  });

  assert.equal(response.status, 400);
  assert.equal(response.data.error.code, "too_many_rows");
});

test("export needs the token and returns a file", { skip }, async () => {
  const withoutToken = await call("/api/admin/export?format=json", { auth: null });
  assert.equal(withoutToken.status, 401);

  const wrongToken = await call("/api/admin/export?format=json", { auth: "wrong-token" });
  assert.equal(wrongToken.status, 401);

  const json = await call("/api/admin/export?format=json");
  assert.equal(json.status, 200);
  assert.match(json.headers.get("content-disposition") ?? "", /attachment; filename="sal-gate-export-/);
  assert.match(json.headers.get("content-type") ?? "", /^application\/json/);
  assert.ok(json.data.tables.concepts.length >= 1);
  assert.ok(Array.isArray(json.data.tables.labels));
  assert.ok(Array.isArray(json.data.tables.revisions));

  const csvExport = await fetch(`${baseUrl}/api/admin/export?format=csv`, {
    headers: { authorization: `Bearer ${token}` }
  });
  const csvText = await csvExport.text();
  assert.equal(csvExport.status, 200);
  assert.match(csvExport.headers.get("content-type") ?? "", /^text\/csv/);
  assert.match(csvExport.headers.get("content-disposition") ?? "", /attachment; filename="sal-gate-export-/);
  assert.match(csvText.split("\r\n")[0] ?? "", /^preferred_label,/);

  const badFormat = await call("/api/admin/export?format=xml");
  assert.equal(badFormat.status, 400);
});
