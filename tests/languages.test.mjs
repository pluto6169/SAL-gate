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

async function fetchPage(path) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { accept: "text/html" } });
  const html = await response.text();
  return { status: response.status, headers: response.headers, html };
}

async function createAgent(suffix) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Lang Reviewer ${suffix}`, agent_type: "person" }
  });
  assert.equal(agent.status, 201);
  return agent.data.id;
}

async function publishItem(kind, id, reviewerId) {
  assert.equal((await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" })).status, 200);
  assert.equal(
    (
      await call(`/api/admin/${kind}/${id}/approve`, {
        method: "POST",
        body: { reviewer_agent_id: reviewerId }
      })
    ).status,
    200
  );
  assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200);
}

// Creates a published concept with one preferred label and one definition
// per language in `langs`. Each language text contains a unique suffix.
async function createConcept(agentId, suffix, langs) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `lang-${suffix}`,
      page_title: `Multilingual ${suffix}`,
      scope: "general",
      concept_class: "field"
    }
  });
  assert.equal(concept.status, 201);
  const conceptId = concept.data.id;
  const titles = {};

  for (const [index, lang] of langs.entries()) {
    const title =
      lang === "ar"
        ? `مفهوم متعدد اللغات ${suffix}`
        : lang === "fr"
          ? `Concept multilingue ${suffix}`
          : `Multilingual${suffix} concept`;
    const definition =
      lang === "ar"
        ? `تعريف عربي منشور ${suffix} لا يجب أن يظهر كترجمة.`
        : lang === "fr"
          ? `Définition française publiée ${suffix}.`
          : `Published English definition ${suffix}.`;
    titles[lang] = title;

    const label = await call(`/api/admin/concepts/${conceptId}/labels`, {
      method: "POST",
      body: { lang, label_type: "preferred", text: title }
    });
    assert.equal(label.status, 201);

    const statement = await call(`/api/admin/concepts/${conceptId}/statements`, {
      method: "POST",
      body: {
        lang,
        statement_type: "definition",
        authorship_type: "original",
        text: definition,
        responsible_agent_id: agentId
      }
    });
    assert.equal(statement.status, 201);

    await publishItem("labels", label.data.id, agentId);
    await publishItem("statements", statement.data.id, agentId);
    void index;
  }

  assert.equal((await call(`/api/admin/concepts/${conceptId}/publish`, { method: "POST" })).status, 200);
  return { publicId: concept.data.public_id, titles, suffix };
}

test("Arabic-only concept is shown in its Arabic block on a French request", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const created = await createConcept(agentId, suffix, ["ar"]);

  const page = await fetchPage(`/c/${created.publicId}?lang=fr`);
  assert.equal(page.status, 200);
  assert.match(page.html, /<html lang="fr" dir="ltr" data-theme="(?:dark|light)">/);
  // Living Library: every available language is a pv-lang-block marked with
  // its own lang/dir, and the page title falls back to the Arabic label.
  // There is no hreflang/canonical and no "unavailable language" notice.
  assert.ok(page.html.includes('class="pv-lang-block" lang="ar" dir="rtl"'), "Arabic block keeps its language marker");
  assert.ok(page.html.includes(`تعريف عربي منشور ${suffix}`), "Arabic definition shown inside the Arabic block");
  assert.ok(page.html.includes(created.titles.ar), "title falls back to the Arabic label");
  assert.ok(!page.html.includes('class="pv-lang-block" lang="fr"'), "no French block is invented");
  assert.ok(!page.html.includes('hreflang="fr"'), "no French hreflang when French is missing");
  assert.ok(page.html.includes("?lang=ar"), "language switcher links to Arabic");
});

test("available languages get hreflang, a language bar and a self canonical", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const created = await createConcept(agentId, suffix, ["ar", "en"]);

  const french = await fetchPage(`/c/${created.publicId}?lang=fr`);
  assert.equal(french.status, 200);
  assert.ok(!french.html.includes('class="pv-lang-block" lang="fr"'), "no French block when French is missing");
  assert.ok(!french.html.includes('hreflang="fr"'));

  const english = await fetchPage(`/c/${created.publicId}?lang=en`);
  assert.equal(english.status, 200);
  assert.match(english.html, /<html lang="en" dir="ltr" data-theme="(?:dark|light)">/);
  assert.ok(english.html.includes(`id="pv-concept-title">${created.titles.en}`), "h1 uses the English label on the English page");
  assert.ok(english.html.includes(`Published English definition ${suffix}.`));
  assert.ok(english.html.includes('class="pv-lang-block" lang="ar" dir="rtl"'), "Arabic block marked on the English page");
  assert.ok(english.html.includes('class="pv-langs"'), "language switcher present");
  assert.match(english.html, /application\/ld\+json/, "JSON-LD DefinedTerm carries identity");
  assert.ok(english.html.includes(`"identifier":"${created.publicId}"`));

  const arabic = await fetchPage(`/c/${created.publicId}`);
  assert.match(arabic.html, /<html lang="ar" dir="rtl" data-theme="(?:dark|light)">/);
  assert.ok(arabic.html.includes(`id="pv-concept-title">${created.titles.ar}`));
  assert.ok(arabic.html.includes(`تعريف عربي منشور ${suffix}`));

  const withCookie = await fetch(`${baseUrl}/c/${created.publicId}?lang=en`);
  assert.match(withCookie.headers.get("set-cookie") ?? "", /sal-lang=en/);
});

test("concept identity is generated on the server (JSON-LD url and identifier)", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const created = await createConcept(agentId, suffix, ["ar"]);

  const page = await fetchPage(`/c/${created.publicId}`);
  assert.equal(page.status, 200);
  // The permanent identity is the JSON-LD DefinedTerm url + identifier,
  // server-rendered, plus the SAL Gate citation generator on the page.
  assert.match(page.html, /application\/ld\+json/);
  assert.ok(page.html.includes("data-pv-cite"), "citation generator present");
  assert.ok(page.html.includes("data-pv-copy"), "copy button present without JS");
  assert.ok(!page.html.includes("الاستشهاد بالمفهوم"), "old citation section name removed");
  assert.ok(page.html.includes(created.publicId), "citation carries the concept code");
  assert.ok(page.html.includes(`"identifier":"${created.publicId}"`), "JSON-LD must carry the public id");
  assert.ok(page.html.includes(`/c/${created.publicId}`), "JSON-LD url must carry the permanent path");
  assert.ok(page.html.includes("data-pv-save"), "save action present");
  assert.ok(!page.html.includes("download="), "public pages must not offer downloads");
});

test("search honours the language filter and defaults to all languages", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const created = await createConcept(agentId, suffix, ["ar", "en"]);
  const query = `Multilingual${suffix}`;

  const english = await call(`/api/search?q=${query}&lang=en`);
  assert.equal(english.status, 200);
  assert.ok(
    english.data.items.some((item) => item.public_id === created.publicId),
    "English search must find the English label"
  );

  const all = await call(`/api/search?q=${query}`);
  assert.equal(all.status, 200);
  assert.ok(
    all.data.items.some((item) => item.public_id === created.publicId),
    "search without lang must cover all languages"
  );

  const arabic = await call(`/api/search?q=${query}&lang=ar`);
  assert.equal(arabic.status, 200);
  assert.ok(
    !arabic.data.items.some((item) => item.public_id === created.publicId),
    "Arabic-only search must not return an English-only match"
  );

  const invalid = await call(`/api/search?q=${query}&lang=de`);
  assert.equal(invalid.status, 400);
});
