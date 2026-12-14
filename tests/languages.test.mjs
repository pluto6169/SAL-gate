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

test("Arabic-only concept shows a clear message on a French request", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const created = await createConcept(agentId, suffix, ["ar"]);

  const page = await fetchPage(`/c/${created.publicId}?lang=fr`);
  assert.equal(page.status, 200);
  assert.match(page.html, /<html lang="fr" dir="ltr" data-theme="(?:dark|light)">/);
  assert.ok(
    page.html.includes("هذا المفهوم متاح العربية فقط حالياً"),
    "Arabic-only message must be on the page"
  );
  assert.ok(page.html.includes(`href="/c/${created.publicId}?lang=ar"`), "link to Arabic must exist");
  assert.ok(
    !page.html.includes(`تعريف عربي منشور ${suffix}`),
    "Arabic definition must not be shown as a French translation"
  );
  assert.ok(!page.html.includes('hreflang="fr"'), "no French hreflang when French is missing");
  assert.ok(page.html.includes('hreflang="ar"'), "Arabic hreflang must exist");
  assert.ok(page.html.includes("noindex"), "unavailable language pages are not indexed");
});

test("available languages get hreflang, a language bar and a self canonical", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const created = await createConcept(agentId, suffix, ["ar", "en"]);

  const french = await fetchPage(`/c/${created.publicId}?lang=fr`);
  assert.ok(french.html.includes("هذا المفهوم متاح العربية والإنجليزية فقط حالياً"));
  assert.ok(!french.html.includes('hreflang="fr"'));

  const english = await fetchPage(`/c/${created.publicId}?lang=en`);
  assert.equal(english.status, 200);
  assert.match(english.html, /<html lang="en" dir="ltr" data-theme="(?:dark|light)">/);
  assert.ok(english.html.includes(`<h1>${created.titles.en}</h1>`));
  assert.ok(english.html.includes(`Published English definition ${suffix}.`));
  assert.ok(!english.html.includes(`تعريف عربي منشور ${suffix}`), "no Arabic text on the English page");
  assert.ok(english.html.includes(`<link rel="canonical" href="${baseUrl}/c/${created.publicId}?lang=en">`));
  assert.ok(english.html.includes(`hreflang="ar"`));
  assert.ok(english.html.includes(`hreflang="en"`));
  assert.ok(english.html.includes(`href="/c/${created.publicId}?lang=ar"`));
  assert.ok(english.html.includes("Available languages"));
  assert.ok(english.html.includes("Cite this concept"));

  const arabic = await fetchPage(`/c/${created.publicId}`);
  assert.match(arabic.html, /<html lang="ar" dir="rtl" data-theme="(?:dark|light)">/);
  assert.ok(arabic.html.includes(`<h1>${created.titles.ar}</h1>`));
  assert.ok(arabic.html.includes(`<link rel="canonical" href="${baseUrl}/c/${created.publicId}">`));
  assert.ok(arabic.html.includes("استشهد بهذا المفهوم"));
  assert.ok(arabic.html.includes("APA"));

  const withCookie = await fetch(`${baseUrl}/c/${created.publicId}?lang=en`);
  assert.match(withCookie.headers.get("set-cookie") ?? "", /sal-lang=en/);
});

test("citation text is generated on the server with link, date and version", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const created = await createConcept(agentId, suffix, ["ar"]);

  const page = await fetchPage(`/c/${created.publicId}`);
  const api = await call(`/api/concepts/${created.publicId}`);
  const version = api.data.concept.version_identifier ?? "غير متاح";
  const permanent = `${baseUrl}/c/${created.publicId}`;

  assert.ok(page.html.includes("الرابط الدائم"));
  assert.ok(page.html.includes(permanent), "citation must carry the permanent URL");
  assert.ok(page.html.includes("آخر تحديث"));
  assert.ok(page.html.includes(version), "citation must carry the version identifier");
  assert.ok(page.html.includes('class="copy-button"'), "copy button must be in the HTML");
  assert.ok(page.html.includes("data-copy="));
  assert.ok(page.html.includes("APA (مبسّط)"));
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
