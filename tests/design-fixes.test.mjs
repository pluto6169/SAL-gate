import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

async function fetchPage(pathname) {
  const res = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" } });
  return { status: res.status, html: await res.text() };
}

async function firstConceptWith(pattern, accept = null) {
  // Seed first: SAL-CON-900001 ships with a relation and renders in all
  // three languages. Glossary scans race other suites' rebuilds, so they
  // only run after every seed id has been tried.
  const pools = [
    ["SAL-CON-900001"],
    ["SAL-CON-900002", "SAL-CON-900003"],
  ];
  let fallbackPage = null;
  const probe = async (id) => {
    const url = id.startsWith("/") ? id : `/c/${id}`;
    const page = await fetchPage(url);
    if (page.status !== 200) return null;
    if (!fallbackPage) fallbackPage = { id: url, page };
    return { id: url, page };
  };
  for (const pool of pools) {
    for (const id of pool) {
      const hit = await probe(id);
      if (!hit) continue;
      if (!pattern.test(hit.page.html)) continue;
      if (!accept || (await accept(hit.id, hit.page))) return hit;
    }
  }
  const glossary = await fetchPage("/glossary");
  const ids = [...new Set([...glossary.html.matchAll(/href="(\/c\/SAL-CON-[0-9]{6})"/g)].map((m) => m[1]))];
  for (const id of ids.slice(0, 40)) {
    const hit = await probe(id);
    if (!hit) continue;
    if (!pattern.test(hit.page.html)) continue;
    if (!accept || (await accept(hit.id, hit.page))) return hit;
  }
  return fallbackPage;
}
test("design: links use theme tokens for link, visited, hover/active/focus (no browser blue/purple)", () => {
  const tokens = readFileSync(path.join(webDir, "tokens.css"), "utf8");
  const styles = readFileSync(path.join(webDir, "styles.css"), "utf8");
  const shell = readFileSync(path.join(webDir, "shell.css"), "utf8");
  const preview = readFileSync(path.join(webDir, "preview.css"), "utf8");
  const dark = /:root\s*\{[\s\S]*?--link-visited:\s*var\(--sea-text\)[\s\S]*?--link-hover:\s*var\(--accent-text\)[\s\S]*?--link-focus:\s*var\(--accent-text\)/.test(tokens);
  const lightBlock = tokens.slice(tokens.indexOf(':root[data-theme="light"]'));
  const light = /--link:\s*var\(--accent-text\)[\s\S]*?--link-visited:\s*var\(--sea-text\)[\s\S]*?--link-hover:\s*var\(--accent-text\)[\s\S]*?--link-active:\s*var\(--accent-text\)[\s\S]*?--link-focus:\s*var\(--accent-text\)/.test(lightBlock);
  assert.ok(dark, "dark theme link tokens exist");
  assert.ok(light, "light theme link tokens exist");
  assert.match(styles, /:where\(a, a:visited\)\s*\{\s*color:\s*var\(--link\)/, "base and visited links use --link");
  assert.match(styles, /:where\(a:visited\)\s*\{\s*color:\s*var\(--link-visited\)/, "visited links use --link-visited");
  assert.match(styles, /:where\(a:hover, a:active, a:focus-visible\)\s*\{[^}]*color:\s*var\(--link-hover\)/, "hover/active/focus links use --link-hover");
  assert.match(styles, /:where\(a:visited:hover, a:visited:focus-visible\)\s*\{[^}]*color:\s*var\(--link-focus\)/, "visited hover/focus uses --link-focus");
  for (const [name, css] of [["styles.css", styles], ["shell.css", shell], ["preview.css", preview]]) {
    assert.doesNotMatch(css, /#0000ee|#551a8b|\bcolor\s*:\s*(blue|purple|indigo)\b/i, `${name}: no browser link colours`);
  }
});

test("design: latest concepts is a readable 3/2/1 card grid with inline new chip and type under title", { skip }, async () => {
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  const section = /<section aria-labelledby="pv-latest-title">[\s\S]*?<\/section>/.exec(home.html)?.[0] ?? "";
  assert.ok(section.includes('class="pv-latest-grid"'), "latest uses the card grid");
  assert.ok(section.includes('class="pv-latest-card"'), "latest has card links");
  assert.match(section, /class="pv-latest-head"><span class="pv-latest-name">[^<]+<\/span><span class="pv-latest-chip is-new">/, "new chip is attached inline to the title");
  assert.match(section, /class="pv-latest-meta"><span class="pv-latest-chip pv-latest-type">/, "type chip sits below the title, in the meta row");
  assert.ok(!section.includes('class="pv-row"'), "latest no longer uses the narrow hairline row layout");
  assert.ok(!/<span class="pv-latest-chip is-new">\s*<\/span>/.test(section), "new chip stays next to the title, not alone");
  const css = readFileSync(path.join(webDir, "preview.css"), "utf8");
  assert.match(css, /\.pv-latest-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/, "desktop: three columns");
  assert.match(css, /@media \(max-width: 1000px\)\s*\{\s*\.pv-latest-grid\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/, "tablet: two columns");
  assert.match(css, /@media \(max-width: 640px\)\s*\{\s*\.pv-latest-grid\s*\{\s*grid-template-columns:\s*1fr/, "mobile: one column");
  assert.match(css, /\.pv-latest-name\s*\{[^}]*min-width:\s*0[^}]*overflow-wrap:\s*anywhere/, "titles wrap normally and never break word-by-word");
  assert.doesNotMatch(css, /\.pv-latest-name\s*\{[^}]*word-break:\s*break-all/, "no forced break-all on card titles");
});

test("design: Arabic concept and home show localized labels, not raw definition/ai_draft/relation/source enums", { skip }, async () => {
  const found = await firstConceptWith(/class="pv-rel-group"/, async (id, page) => {
    const en = await fetchPage(`${id}${id.includes("?") ? "&" : "?"}lang=en`);
    return en.status === 200 && en.html.includes("Definition") && page.html.includes("class=\"pv-rel-group\"");
  });
  assert.ok(found, "at least one concept is published");
  const { id, page: concept } = found;
  assert.equal(concept.status, 200);
  for (const html of [concept.html, (await fetchPage("/")).html]) {
    assert.doesNotMatch(html, />\s*(definition|scope_note|ai_draft)\s*·\s*(ai_draft|original|human)\s*</, "no raw statement/authorship meta");
    assert.doesNotMatch(html, /<(?:span|p)[^>]*>\s*(broader|narrower|related|exact_match|close_match|part_of|used_in|supports|precedes|translation_of)\s*</, "no raw relation type tags");
    assert.doesNotMatch(html, /<span class="pv-meta">[^<]*\b(standard|dataset|report|book|journal_article|website)\b/, "no raw source type in meta");
  }
  assert.ok(concept.html.includes("تحرير بشري") || concept.html.includes("مسودة آلية"), "authorship is localized");
  assert.ok(concept.html.includes("ذات صلة") || concept.html.includes("أعم") || concept.html.includes("أخص"), "relation group headings are localized");
  assert.ok(concept.html.includes("مجال") || concept.html.includes("مفهوم"), "concept class is localized");
  const en = await fetchPage(`${id}${id.includes("?") ? "&" : "?"}lang=en`);
  assert.ok(en.html.includes("Definition"), "English page uses the word Definition");
  assert.ok(en.html.includes("Related") || en.html.includes("Broader") || en.html.includes("Narrower"), "English relation headings");
  assert.doesNotMatch(en.html, /definition\s*·\s*ai_draft|scope_note\s*·/);
});

test("design: definition comes first and larger, labels after, relations grouped with show more", { skip }, async () => {
  // The snapshot rebuilds as other suites publish, so a probe can land on
  // a moment-before-definition page. Retry the probe a few times instead
  // of accepting that transient page (the assertions below are unchanged).
  let found = null;
  for (let attempt = 0; attempt < 12 && !found; attempt += 1) {
    const hit = await firstConceptWith(/class="pv-def"[\s\S]*class="pv-rel-group"/, (_id, page) =>
      page.html.includes("التسميات والمقابلات") &&
      page.html.includes('class="pv-cat-row pv-cite-row"') &&
      page.html.includes('id="pv-concept-title"') &&
      page.html.includes('class="pv-rel-group"')
    );
    // firstConceptWith also returns a fallback page, and the snapshot can
    // rebuild between the probe and the assertions below: only accept a
    // page that still satisfies every marker used here.
    if (
      hit &&
      /class="pv-def"[\s\S]*class="pv-rel-group"/.test(hit.page.html) &&
      hit.page.html.includes("التسميات والمقابلات") &&
      hit.page.html.includes('class="pv-cat-row pv-cite-row"') &&
      hit.page.html.includes('id="pv-concept-title"') &&
      hit.page.html.includes('class="pv-rel-group"')
    ) found = hit;
    if (!found) await new Promise((r) => setTimeout(r, 1000));
  }
  assert.ok(found, "a concept with a definition and relations is published");
  const { id, page: concept } = found;
  assert.equal(concept.status, 200);
  const defPos = concept.html.indexOf('class="pv-def"');
  const labelsPos = concept.html.indexOf("التسميات والمقابلات");
  const citePos = concept.html.indexOf('class="pv-cat-row pv-cite-row"');
  assert.ok(defPos > 0, "definition section exists");
  assert.ok(labelsPos > defPos, "labels section comes after the definition");
  assert.ok(citePos > labelsPos, "citation row comes after the labels section");
  assert.ok(concept.html.includes('class="pv-definition"'), "definition uses its own reading style");
  const h1Pos = concept.html.indexOf('id="pv-concept-title"');
  assert.ok(h1Pos > 0 && h1Pos < defPos, "title is above the definition");
  const css = readFileSync(path.join(webDir, "preview.css"), "utf8");
  assert.match(css, /\.pv-definition\s*\{[^}]*font-family:\s*var\(--font-display\)[^}]*font-size:\s*var\(--text-2xl\)/, "definition uses fixed Amiri display style at one size");
  assert.match(css, /\.pv-page-in\s*\{[^}]*display:\s*block/, "concept page no longer adds grid gaps between every line");
  assert.match(css, /\.pv-rel-group\b/, "relations are grouped");
  assert.match(css, /\.pv-rel-more\s*>\s*summary\b/, "show more is styled");
  assert.match(concept.html, /class="pv-rel-group"/, "concept page renders grouped relations");
  assert.match(concept.html, /class="pv-rel-heading"/, "each relation group has a heading");
});
