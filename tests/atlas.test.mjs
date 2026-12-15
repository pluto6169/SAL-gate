import test from "node:test";
import assert from "node:assert/strict";
import {
  atlasGroupLabel,
  atlasMatches,
  atlasTypeRank,
  atlasUrl,
  normalizeAtlasText,
  wrapAtlasLabel,
} from "../worker/src/lib/atlas-model.ts";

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
    body: body === undefined ? undefined : JSON.stringify(body),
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
  return { status: response.status, html: await response.text() };
}

async function createAgent(suffix) {
  const agent = await call("/api/admin/agents", {
    method: "POST",
    body: { display_name: `Atlas Reviewer ${suffix}`, agent_type: "person" },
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
        body: { reviewer_agent_id: reviewerId },
      })
    ).status,
    200
  );
  assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200);
}

// Published concept with an Arabic label and definition, plus an optional English pair.
async function createConcept(agentId, suffix, slugSuffix, english = false) {
  const concept = await call("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `atlas-${slugSuffix}-${suffix}`,
      page_title: `Atlas ${slugSuffix}`,
      scope: "general",
      concept_class: "field",
    },
  });
  assert.equal(concept.status, 201);
  const conceptId = concept.data.id;
  const arTitle = `أطلس ${slugSuffix} ${suffix}`;
  const enTitle = `Atlas ${slugSuffix} ${suffix}`;

  const label = await call(`/api/admin/concepts/${conceptId}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: arTitle },
  });
  assert.equal(label.status, 201);
  await publishItem("labels", label.data.id, agentId);

  if (english) {
    const enLabel = await call(`/api/admin/concepts/${conceptId}/labels`, {
      method: "POST",
      body: { lang: "en", label_type: "preferred", text: enTitle },
    });
    assert.equal(enLabel.status, 201);
    await publishItem("labels", enLabel.data.id, agentId);
  }

  const statement = await call(`/api/admin/concepts/${conceptId}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: `تعريف أطلس ${slugSuffix} ${suffix}`,
      responsible_agent_id: agentId,
    },
  });
  assert.equal(statement.status, 201);
  await publishItem("statements", statement.data.id, agentId);

  assert.equal((await call(`/api/admin/concepts/${conceptId}/publish`, { method: "POST" })).status, 200);
  return { id: conceptId, publicId: concept.data.public_id, title: arTitle, titleEn: enTitle };
}

async function createRelation(fromPublicId, toPublicId, type, extra = {}) {
  const relation = await call("/api/admin/relations", {
    method: "POST",
    body: {
      from_public_id: fromPublicId,
      to_public_id: toPublicId,
      relation_type: type,
      status: "approved",
      ...extra,
    },
  });
  assert.equal(relation.status, 201, `relation ${type}`);
  return relation.data.id;
}

// ---------------------------------------------------------------------------
// Deterministic pure-helper checks (no server, fixed inputs)
// ---------------------------------------------------------------------------

test("atlas search matcher folds Arabic letters, case and codes", () => {
  assert.equal(normalizeAtlasText("  الفهرسة  "), "الفهرسه");
  assert.ok(atlasMatches("الفهرسه", ["الفهرسة"], "SAL-CON-000059"), "ة/ه and diacritics are folded");
  assert.ok(atlasMatches("اطلس", ["أطلس"], "SAL-CON-000001"), "alef forms are folded");
  assert.ok(atlasMatches("arch", ["Archiving"], "SAL-CON-000002"), "English is case-insensitive");
  assert.ok(atlasMatches("sal-con-000003", ["Any title"], "SAL-CON-000003"), "code matches");
  assert.ok(atlasMatches("   ", ["Anything"], "SAL-CON-000004"), "empty query matches everything");
  assert.equal(atlasMatches("zzz", ["الفهرسة"], "SAL-CON-000059"), false);
});

test("atlas label wrapping keeps every character and never adds an ellipsis", () => {
  assert.deepEqual(wrapAtlasLabel("الفهرسة", 18), ["الفهرسة"]);
  const long = "استرجاع المعلومات في المكتبات الرقمية الحديثة";
  const lines = wrapAtlasLabel(long, 18);
  assert.ok(lines.length > 1, "long titles wrap");
  assert.equal(lines.join(" "), long, "no word or character is dropped");
  assert.ok(lines.every((line) => [...line].length <= 18), "every wrapped line fits the limit");
  assert.ok(lines.every((line) => !line.includes("…")), "no ellipsis truncation");
  const token = "Supercalifragilisticexpialidocious";
  assert.equal(wrapAtlasLabel(token, 10).join(""), token, "a very long token is split, not cut");
});

test("atlas URL builder is stable and keeps permanent focus links", () => {
  assert.equal(atlasUrl({}), "/atlas");
  assert.equal(atlasUrl({ focus: "SAL-CON-000001" }), "/atlas?focus=SAL-CON-000001");
  assert.equal(atlasUrl({ focus: "SAL-CON-000001", lang: "ar" }), "/atlas?focus=SAL-CON-000001");
  assert.equal(atlasUrl({ focus: "SAL-CON-000001", lang: "en" }), "/atlas?focus=SAL-CON-000001&lang=en");
  assert.equal(
    atlasUrl({ focus: "SAL-CON-000001", group: "related", lang: "fr" }),
    "/atlas?focus=SAL-CON-000001&group=related&lang=fr"
  );
  const more = atlasUrl({ focus: "SAL-CON-000001", more: true, q: "  فهرسة " });
  assert.ok(more.startsWith("/atlas?focus=SAL-CON-000001&more=1&q="));
  assert.equal(new URLSearchParams(more.split("?")[1]).get("q"), "فهرسة");
});

test("atlas group labels are localized and custom types keep their own label", () => {
  assert.equal(atlasGroupLabel("broader", "ar"), "أعم");
  assert.equal(atlasGroupLabel("broader", "en"), "Broader");
  assert.equal(atlasGroupLabel("broader", "fr"), "Plus général");
  assert.equal(atlasGroupLabel("related", "en"), "Related");
  assert.equal(atlasGroupLabel("depends_on", "en", "يعتمد على"), "يعتمد على");
  assert.equal(atlasGroupLabel("depends_on", "en", ""), "depends_on");
  assert.ok(atlasTypeRank("broader") < atlasTypeRank("related"));
  assert.ok(atlasTypeRank("related") < atlasTypeRank("depends_on"));
});

// ---------------------------------------------------------------------------
// Server-rendered behavior (local test server with a fixed seed + created rows)
// ---------------------------------------------------------------------------

test("atlas page renders one simple map, groups, one search form and view tabs", { skip }, async () => {
  const page = await fetchPage("/atlas");
  assert.equal(page.status, 200);
  assert.match(page.html, /<html lang="ar" dir="rtl" data-theme="(?:dark|light)">/);
  assert.ok(page.html.includes("<h1>أطلس المفاهيم</h1>"));
  assert.ok(page.html.includes("data-atlas"), "atlas app root present");
  assert.ok(page.html.includes("data-atlas-svg"), "the SVG map must be in the HTML");
  assert.ok(page.html.includes("data-atlas-legend"), "the colour legend must be in the HTML");
  assert.match(page.html, /stroke="var\(--rel-[a-z-]+\)"/, "relation colours come from tokens");
  assert.ok(page.html.includes('data-atlas-view-panel="list"'), "text list panel present");
  assert.ok(page.html.includes('data-atlas-view-panel="map"'), "map panel present");
  assert.ok(
    page.html.indexOf('data-atlas-view-panel="list"') < page.html.indexOf('data-atlas-view-panel="map"'),
    "the list comes before the map in DOM order (mobile starts with the list)"
  );
  assert.ok(page.html.includes('data-atlas-search-form'), "search form present without JS");
  assert.match(page.html, /<input[^>]*name="q"[^>]*data-atlas-search/);
  assert.ok(page.html.includes("data-atlas-count"), "result count line present");
  assert.ok(page.html.includes("data-atlas-view-tabs"), "view tabs present");
  assert.ok(!page.html.includes("data-atlas-zoom"), "no pan/zoom toolbar in the simple atlas");
  assert.ok(!page.html.includes("atlas-toolbar"), "no old zoom toolbar");
  assert.ok(!page.html.includes("cytoscape"), "atlas does not load Cytoscape");
  assert.ok(page.html.includes("/atlas.js"), "the small atlas script must be loaded");
  assert.ok(page.html.includes('href="/atlas"'), "the header must link to the atlas");
  const script = await fetch(`${baseUrl}/atlas.js`);
  assert.equal(script.status, 200);
  const js = await script.text();
  assert.ok(js.includes("max-width: 720px"), "mobile breakpoint chooses the list first");
  assert.ok(js.includes("mobile.matches ? \"list\" : \"map\""), "list on mobile, map on desktop");
  assert.ok(!/addEventListener\(\s*"wheel"|pointerdown|pinch/i.test(js), "no drag/zoom handlers in atlas.js");
});

test("atlas focus shows grouped one-hop neighbours, full titles, breadcrumb, back and open links", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "hub");
  const first = await createConcept(agentId, suffix, "first");
  const second = await createConcept(agentId, suffix, "second");
  const third = await createConcept(agentId, suffix, "third");

  await createRelation(hub.publicId, first.publicId, "broader");
  await createRelation(hub.publicId, second.publicId, "related");
  await createRelation(third.publicId, hub.publicId, "part_of");

  const page = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.equal(page.status, 200);
  assert.ok(page.html.includes(`data-focus-id="${hub.publicId}"`), "focus is kept in a permanent URL");
  assert.ok(page.html.includes('data-shown="3"'), "three neighbours shown");
  assert.ok(page.html.includes('data-atlas-group="broader"'));
  assert.ok(page.html.includes('data-atlas-group="related"'));
  assert.ok(page.html.includes('data-atlas-group="part_of"'));
  assert.ok(page.html.includes('data-edge-type="broader"'));
  assert.ok(page.html.includes('data-edge-type="related"'));
  assert.ok(page.html.includes('data-edge-type="part_of"'));
  assert.ok(page.html.includes('stroke-dasharray="2 6"'), "each type keeps its own line shape");

  // Full titles in the readable list (no truncation), and the map text uses wrapped full words.
  for (const neighbour of [first, second, third]) {
    assert.ok(
      page.html.includes(`<a class="atlas-item-title" href="/c/${neighbour.publicId}">${neighbour.title}</a>`),
      `full title in the list: ${neighbour.title}`
    );
  }
  const svgStart = page.html.indexOf('<svg class="atlas-svg"');
  const svg = page.html.slice(svgStart, page.html.indexOf("</svg>", svgStart));
  assert.ok(svg.length > 0, "map SVG present");
  assert.ok(!svg.includes("…"), "map labels are never truncated with an ellipsis");
  const anchorStart = svg.indexOf(`data-node-id="${first.publicId}"`);
  const anchorHtml = svg.slice(anchorStart, svg.indexOf("</a>", anchorStart));
  const mapLines = [...anchorHtml.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map((match) => match[1]);
  assert.equal(mapLines.join(" "), first.title, "wrapped map label keeps the full title");

  // Navigation: breadcrumb, clear back button, open concept link.
  assert.ok(page.html.includes(`href="/atlas" class="button-quiet atlas-back"`) || /class="button-quiet atlas-back" href="\/atlas"/.test(page.html), "back to atlas link");
  assert.ok(page.html.includes("رجوع إلى الأطلس"));
  assert.ok(page.html.includes(`class="button-primary atlas-open" href="/c/${hub.publicId}"`), "open the concept link");
  assert.ok(page.html.includes("افتح المفهوم"));
  assert.ok(page.html.includes(`<span class="muted">${hub.title}</span>`), "breadcrumb carries the focus title");
  assert.ok(page.html.includes("عرض 3 من أصل 3"), "summary says how many neighbours are shown");
});

test("atlas groups cap visible nodes, offer show more, a group view and back", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "caphub");
  const leaves = [];
  for (let i = 0; i < 6; i += 1) {
    const leaf = await createConcept(agentId, suffix, `cap${i}`);
    await createRelation(hub.publicId, leaf.publicId, "related");
    leaves.push(leaf);
  }

  const page = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.equal(page.status, 200);
  assert.ok(page.html.includes('data-shown="4"'), "one group is capped at four nodes on the map");
  assert.equal([...page.html.matchAll(/data-node-item/g)].length, 4, "four list items shown");
  assert.ok(page.html.includes("عرض المزيد (2)"), "show-more link counts the hidden neighbours");
  assert.ok(page.html.includes(`group=related`), "show-more opens the group view");
  const mapPanel = page.html.slice(page.html.indexOf('data-atlas-view-panel="map"'));
  assert.ok(mapPanel.includes("عرض المزيد على الخريطة"), "the map panel (desktop default) also offers show more");
  assert.ok(mapPanel.includes("more=1"), "map show-more raises the map cap");

  const more = await fetchPage(`/atlas?focus=${hub.publicId}&more=1`);
  assert.ok(more.html.includes('data-shown="6"'), "show more on the map raises the cap");
  assert.equal([...more.html.matchAll(/data-node-item/g)].length, 6, "all six list items shown");
  assert.ok(!more.html.includes("عرض المزيد (2)"), "no leftover show-more link after expanding");

  const group = await fetchPage(`/atlas?focus=${hub.publicId}&group=related`);
  assert.equal(group.status, 200);
  assert.ok(group.html.includes('data-shown="6"'), "group view lists the whole group");
  assert.equal([...group.html.matchAll(/data-atlas-group=/g)].length, 1, "only the selected group is shown");
  assert.ok(group.html.includes('<span class="muted">مرتبط</span>'), "breadcrumb carries the group label");
  assert.ok(group.html.includes("رجوع إلى أطلس المفهوم"), "group view has a clear back button");
  assert.ok(group.html.includes(`href="/atlas?focus=${hub.publicId}"`) || group.html.includes(`href="/atlas?focus=${hub.publicId}&amp;`), "back returns to the concept atlas");
  for (const leaf of leaves) {
    assert.ok(group.html.includes(`href="/c/${leaf.publicId}"`), `group lists the concept link: ${leaf.publicId}`);
    assert.ok(group.html.includes(`href="/atlas?focus=${leaf.publicId}"`), `group can make the concept a focus`);
  }
});

test("atlas search filters, highlights, counts results and works as a plain GET form", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "searchhub");
  const alpha = await createConcept(agentId, suffix, "alpha");
  const beta = await createConcept(agentId, suffix, "beta");
  const gamma = await createConcept(agentId, suffix, "gamma");
  await createRelation(hub.publicId, alpha.publicId, "related");
  await createRelation(hub.publicId, beta.publicId, "related");
  await createRelation(hub.publicId, gamma.publicId, "related");

  const byTitle = await fetchPage(`/atlas?focus=${hub.publicId}&q=${encodeURIComponent(alpha.title)}`);
  assert.equal(byTitle.status, 200);
  assert.ok(byTitle.html.includes("عدد النتائج: 1"), "result count in the page");
  assert.equal([...byTitle.html.matchAll(/data-node-item/g)].length, 1, "only the matching list item is rendered");
  assert.ok(byTitle.html.includes(`class="atlas-node is-hit"`), "matching map node is highlighted");
  assert.ok(byTitle.html.includes(`data-node-id="${alpha.publicId}"`));
  assert.ok(!byTitle.html.includes(beta.title), "non-matching neighbour is filtered out without JS");
  assert.ok(byTitle.html.includes(`value="${alpha.title}"`), "the form keeps the query");
  assert.match(byTitle.html, /data-atlas-clear(?![^>]*hidden)/, "clear-search link is shown");

  const byCode = await fetchPage(`/atlas?focus=${hub.publicId}&q=${alpha.publicId}`);
  assert.ok(byCode.html.includes("عدد النتائج: 1"), "search also matches the SAL-CON code");

  const zero = await fetchPage(`/atlas?focus=${hub.publicId}&q=zzznomatch${suffix}`);
  assert.ok(zero.html.includes("عدد النتائج: 0"), "zero result count");
  assert.ok(zero.html.includes("لا نتائج مطابقة في هذه الخريطة."), "zero result message");
  assert.ok(!/data-atlas-zero[^>]*hidden/.test(zero.html), "zero message is visible");
  assert.equal([...zero.html.matchAll(/data-node-item/g)].length, 0);

  // From the bare /atlas page the same query picks the focus concept.
  const jump = await fetchPage(`/atlas?q=${encodeURIComponent(beta.title)}`);
  assert.equal(jump.status, 200);
  assert.ok(jump.html.includes(`data-focus-id="${beta.publicId}"`), "search from /atlas focuses the matching concept");
  assert.ok(jump.html.includes(`<a class="button-primary atlas-open" href="/c/${beta.publicId}"`), "and offers its concept page");
});

test("atlas keeps permanent focus links and renders in ar/en/fr", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "langhub", true);
  const neighbour = await createConcept(agentId, suffix, "neighbour", true);
  const neighbour2 = await createConcept(agentId, suffix, "neighbour2", true);
  await createRelation(hub.publicId, neighbour.publicId, "related");
  await createRelation(hub.publicId, neighbour2.publicId, "broader");

  for (const lang of ["ar", "en", "fr"]) {
    const page = await fetchPage(`/atlas?focus=${hub.publicId}${lang === "ar" ? "" : `&lang=${lang}`}`);
    assert.equal(page.status, 200);
    assert.match(page.html, new RegExp(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}" data-theme="(?:dark|light)">`));
    assert.ok(page.html.includes(`data-focus-id="${hub.publicId}"`), `${lang}: permanent focus link kept`);
    assert.ok(page.html.includes("data-atlas-search"), `${lang}: search form present`);
    assert.ok(page.html.includes("data-atlas-view-panel=\"list\""), `${lang}: list present`);
  }
  const en = await fetchPage(`/atlas?focus=${hub.publicId}&lang=en`);
  assert.ok(en.html.includes("<h1>Concept atlas</h1>"));
  assert.ok(en.html.includes("Search the map"));
  assert.ok(en.html.includes("Open the concept"));
  assert.ok(en.html.includes("Groups"));
  assert.ok(en.html.includes("Related"));
  assert.ok(en.html.includes("Broader"));
  assert.ok(en.html.includes(hub.titleEn), "English page uses the English label");
  const fr = await fetchPage(`/atlas?focus=${hub.publicId}&lang=fr`);
  assert.ok(fr.html.includes("<h1>Atlas des concepts</h1>"));
  assert.ok(fr.html.includes("Rechercher dans la carte"));
  assert.ok(fr.html.includes("Ouvrir le concept"));
  assert.ok(fr.html.includes("Groupes"));
  assert.ok(fr.html.includes("Associé"));
  assert.ok(fr.html.includes("Plus général"));
});

test("custom relation colour is stored, used in the simple atlas and rejects base types", { skip }, async () => {
  const suffix = Date.now().toString(36);
  const agentId = await createAgent(suffix);
  const hub = await createConcept(agentId, suffix, "colhub");
  const leaf = await createConcept(agentId, suffix, "colleaf");
  const customCode = `depends_on_${suffix}`;

  await createRelation(hub.publicId, leaf.publicId, customCode, {
    relation_label: "يعتمد على",
    relation_color: "#5b8def",
  });

  const types = await call("/api/admin/relation-types");
  assert.equal(types.status, 200);
  const stored = (types.data.items ?? []).find((type) => type.code === customCode);
  assert.ok(stored, "custom type must be listed");
  assert.equal(stored.color, "#5b8def");

  const page = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.ok(page.html.includes(customCode), "custom group must render");
  assert.ok(page.html.includes("يعتمد على"), "custom label is shown");
  assert.ok(page.html.includes("#5b8def"), "custom colour is used in the atlas");

  const base = await call("/api/admin/relation-types/broader", { method: "PATCH", body: { color: "#123456" } });
  assert.equal(base.status, 400, "base types keep fixed colours");

  const tooLight = await call(`/api/admin/relation-types/${customCode}`, { method: "PATCH", body: { color: "#f5f5f5" } });
  assert.equal(tooLight.status, 200);
  const lightPage = await fetchPage(`/atlas?focus=${hub.publicId}`);
  assert.ok(!lightPage.html.includes("#f5f5f5"), "too-light colour is replaced by the nearest project colour");
});
