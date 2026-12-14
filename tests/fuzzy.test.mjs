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
  return { status: response.status, data, raw };
}

async function createAgent(suffix) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Fuzzy Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201, "agent create");
  return agent.data.id;
}

async function createPublishedConcept(agentId, suffix, slugSuffix, labelLang, labelText) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `fuzzy-${slugSuffix}-${suffix}`,
      page_title: `صفحة ${labelText}`,
      scope: "general",
      concept_class: "process"
    }
  });
  assert.equal(concept.status, 201, "concept create");

  const label = await call(`/api/admin/concepts/${concept.data.id}/labels`, {
    method: "POST",
    body: { lang: labelLang, label_type: "preferred", text: labelText }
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

  return { publicId: concept.data.public_id, conceptId: concept.data.id };
}

async function search(query, lang) {
  const started = Date.now();
  const result = await call(
    `/api/search?q=${encodeURIComponent(query)}${lang ? `&lang=${lang}` : ""}`
  );
  return { ...result, elapsedMs: Date.now() - started };
}

function assertNoDuplicates(items) {
  const ids = items.map((item) => item.public_id);
  assert.equal(new Set(ids).size, ids.length, "no duplicate public_id in results");
}

test("fuzzy finds one-letter typo, missing letter, diacritics and English typo", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);

  const inventoryWord = `مخزون${suffix}`;
  const inventory = await createPublishedConcept(agentId, suffix, "inv", "ar", inventoryWord);
  const archivingWord = `أرشفة${suffix}`;
  const archiving = await createPublishedConcept(agentId, suffix, "arch", "ar", archivingWord);
  const catalogWord = `Catalog${suffix}`;
  const catalog = await createPublishedConcept(agentId, suffix, "cat", "en", catalogWord);

  // One wrong letter: س -> ك in مخزون.
  const typo = await search(inventoryWord.replace("ون", "وك"));
  assert.equal(typo.status, 200);
  assert.ok(Array.isArray(typo.data.suggestions), "suggestions is an array");
  assert.ok(typo.data.suggestions.length <= 3, "at most 3 suggestions");
  assert.ok(
    typo.data.items.some((item) => item.public_id === inventory.publicId),
    "one-letter typo should find the concept"
  );
  assert.ok(
    typo.data.suggestions.some((s) => s.includes(inventoryWord)),
    `typo query should suggest the correct word, got ${JSON.stringify(typo.data.suggestions)}`
  );
  assertNoDuplicates(typo.data.items);

  // One missing letter: أرشفة without the ش.
  const missing = await search(`أرفة${suffix}`);
  assert.equal(missing.status, 200);
  assert.ok(
    missing.data.items.some((item) => item.public_id === archiving.publicId),
    "missing-letter query should find the concept"
  );
  assert.ok(
    missing.data.suggestions.some((s) => s.includes(archivingWord)),
    "missing-letter query should suggest the correct word"
  );
  assertNoDuplicates(missing.data.items);

  // Arabic diacritics (tashkeel) are stripped by normalization.
  const vocalized = `مَخْزُون${suffix}`;
  const diacritics = await search(vocalized);
  assert.equal(diacritics.status, 200);
  assert.ok(
    diacritics.data.items.some((item) => item.public_id === inventory.publicId),
    "vocalized query should find the concept"
  );
  assertNoDuplicates(diacritics.data.items);

  // English typo: transposed letters in Catalog.
  const englishTypo = await search(catalogWord.replace("tal", "tla"), "en");
  assert.equal(englishTypo.status, 200);
  assert.ok(
    englishTypo.data.items.some((item) => item.public_id === catalog.publicId),
    "English typo should find the concept"
  );
  assert.ok(
    englishTypo.data.suggestions.some((s) => s.includes(catalogWord)),
    "English typo should suggest the correct word"
  );
  assertNoDuplicates(englishTypo.data.items);
});

test("fuzzy gives no absurd suggestions and respects the time budget", { skip }, async () => {
  const suffix = Date.now().toString(36);

  const distant = await search(`zxqv${suffix}999`);
  assert.equal(distant.status, 200);
  assert.deepEqual(distant.data.suggestions, [], "distant gibberish gets no suggestions");
  assertNoDuplicates(distant.data.items);

  // The fuzzy layer has a 150ms budget; the whole local request (exact +
  // fuzzy) must stay well under a generous ceiling, never hang.
  const timed = await search(`مخزوك${suffix}`);
  assert.equal(timed.status, 200);
  assert.ok(
    timed.elapsedMs < 2000,
    `fuzzy search took ${timed.elapsedMs}ms, expected under 2000ms`
  );
});

test("fuzzy layer rejects long queries and the SSR page shows did-you-mean", { skip }, async () => {
  const long = await search("كلمة".repeat(40));
  assert.equal(long.status, 400);
  assert.equal(long.data.error.code, "query_too_long");

  const manyWords = await search("واحد اثنان ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة");
  assert.equal(manyWords.status, 400);
  assert.equal(manyWords.data.error.code, "query_too_long");

  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const word = `مفهرس${suffix}`;
  const concept = await createPublishedConcept(agentId, suffix, "ssr", "ar", word);

  const typoQuery = word.replace("هر", "هز");
  const response = await fetch(`${baseUrl}/search?q=${encodeURIComponent(typoQuery)}`, {
    headers: { accept: "text/html" }
  });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.includes("هل تقصد"), "SSR page must contain the did-you-mean strip");
  assert.ok(
    html.includes(`/search?q=${encodeURIComponent(word)}`),
    "SSR suggestion must link to a corrected search"
  );
  assert.ok(html.includes(concept.publicId) || html.includes("تقريبي"), "SSR page shows results");
});
