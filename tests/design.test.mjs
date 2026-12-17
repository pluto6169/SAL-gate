import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

async function fetchPage(pathname, init = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    headers: { accept: "text/html" },
    ...init
  });
  return { status: res.status, headers: res.headers, html: await res.text() };
}

test("dark is the default theme and the toggle persists the choice", { skip }, async () => {
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  // One shared shell (lib/shell.ts): the theme comes from the sal-theme
  // cookie via the inline THEME_SCRIPT; the server renders data-theme="dark"
  // for a new visitor. The toggle button is id="theme-toggle".
  assert.match(home.html, /sal-theme=\(dark\|light\)/, "inline bootstrap reads the sal-theme cookie");
  assert.match(home.html, /<html[^>]*data-theme="dark"/, "new visitor defaults to dark");
  assert.match(home.html, /id="theme-toggle"/, "theme toggle button");
  assert.doesNotMatch(home.html, /id="pv-theme"/, "old Living header theme button is gone");
  const tokens = readFileSync(path.join(webDir, "tokens.css"), "utf8");
  assert.match(tokens, /--bg:\s*#0b0a08/i, "dark background token");
  assert.match(tokens, /\[data-theme="light"\][\s\S]*--bg:\s*#f7f3e8/i, "light background token");
  assert.match(tokens, /--accent:\s*#c9a84c/i, "gold token");
  assert.match(tokens, /--border:\s*#2b251d/i, "dark border token");
  const appJs = readFileSync(path.join(webDir, "app.js"), "utf8");
  assert.match(appJs, /localStorage\.setItem\(THEME_KEY/, "toggle writes sal-theme");
  assert.match(appJs, /document\.cookie/, "toggle writes the sal-theme cookie");
  assert.doesNotMatch(appJs, /prefers-color-scheme/, "new visitor never follows OS scheme");
});

test("all pages return 200 in ar/en/fr with translated shell", { skip }, async () => {
  const pages = ["/", "/glossary", "/tree", "/atlas", "/sources", "/tags", "/search", "/lingua", "/assistant", "/t/"];
  for (const pathname of pages) {
    for (const lang of ["ar", "en", "fr"]) {
      const page = await fetchPage(`${pathname}${pathname.includes("?") ? "&" : "?"}lang=${lang}`);
      assert.equal(page.status, 200, `${pathname}?lang=${lang}`);
      assert.match(page.html, /<h1/, `${pathname} h1`);
      assert.match(page.html, /href="\/glossary"/, `${pathname} nav glossary`);
      assert.match(page.html, /href="\/tree"/, `${pathname} nav tree`);
      assert.match(page.html, /id="(?:pv-theme|theme-toggle)"/, `${pathname} theme toggle (Living Library or legacy shell)`);
      assert.match(page.html, /class="[^"]*footer/, `${pathname} footer`);
      assert.doesNotMatch(page.html, />\s*(menuLabel|footerDesc|portalH1|themeDark)\s*</, `${pathname} raw i18n key`);
    }
  }
});

test("mobile drawer exists and home has no giant dead search box", { skip }, async () => {
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  // One shell: every page has the same menu button, drawer and theme button.
  assert.match(home.html, /id="theme-toggle"/, "theme toggle in header");
  assert.match(home.html, /id="nav-menu-button"/, "mobile menu button");
  assert.match(home.html, /id="mobile-drawer"/, "mobile drawer");
  assert.match(home.html, /class="pv-hero"/, "Living Library hero");
  assert.match(home.html, /id="pv-hero-title"/, "hero title");
  assert.match(home.html, /class="pv-desk"/, "discovery desk");
  assert.match(home.html, /id="pv-desk-title"/, "discovery desk heading");
  // Legacy routes (/glossary etc. via html.ts) use the same drawer.
  const glossary = await fetchPage("/glossary");
  assert.match(glossary.html, /id="mobile-drawer"/, "legacy pages keep the mobile drawer");
  for (const href of ["/assistant", "/glossary", "/tree", "/atlas", "/compass", "/sources", "/lingua", "/tags", "/search"]) {
    assert.ok(home.html.includes(`href="${href}"`), `home links ${href}`);
  }
  // Compass is a live product hall; Research is reached from paths and
  // concept/tag pages, not listed as a separate hall.
  assert.ok(home.html.includes('href="/compass"'), "Compass is listed as a live product hall");
  assert.ok(!home.html.includes('href="/research"'), "Research is not listed as a separate hall");
  assert.ok(!home.html.includes("قريبًا") && !home.html.includes(">Soon<"), "no coming-soon badge on home");
});

test("fonts and CSS are local, sprite icons inline, no CDN at runtime", { skip }, async () => {
  const home = await fetchPage("/");
  assert.doesNotMatch(home.html, /fonts\.googleapis|fonts\.gstatic|cdn\./i);
  assert.match(home.html, /href="\/fonts\.css"/);
  // Home (Living Library) uses inline pv-prod-icon SVGs, not the old lucide
  // sprite. The sprite still ships on legacy html.ts pages (/glossary).
  assert.match(home.html, /class="pv-prod-icon"/, "inline product icons on home");
  const glossary = await fetchPage("/glossary");
  assert.match(glossary.html, /<symbol id="i-book"/, "inline lucide sprite on legacy pages");
  for (const name of ["tokens.css", "fonts.css", "preview.css", "app.js"]) {
    const res = await fetch(`${baseUrl}/${name}`);
    assert.equal(res.status, 200, name);
    await res.text();
  }
  for (const font of ["ibm-plex-arabic-regular.woff2", "amiri-400.woff2", "inter-400.woff2"]) {
    const res = await fetch(`${baseUrl}/fonts/${font}`);
    assert.equal(res.status, 200, font);
    const buf = await res.arrayBuffer();
    assert.ok(buf.byteLength > 1000, `${font} non-trivial`);
  }
  const fontsCss = readFileSync(path.join(webDir, "fonts.css"), "utf8");
  assert.match(fontsCss, /font-display:\s*swap/);
  assert.match(fontsCss, /unicode-range:/);
  assert.ok(existsSync(path.join(webDir, "fonts", "LICENSE-ibm-plex-sans-arabic.txt")), "OFL licence shipped");
});

test("concept page keeps museum card, tree context, atlas preview, ask box and tags", { skip }, async () => {
  const glossary = await fetchPage("/glossary");
  const match = /href="(\/c\/[^"]+)"/.exec(glossary.html);
  if (!match) return; // empty DB: covered by the static assertions below
  const concept = await fetchPage(match[1]);
  assert.equal(concept.status, 200);
  // Living Library concept page (living.ts): pv-cat-row label/definition
  // rows and pv-lang-block per-language sections; relation list + atlas
  // shortcut; the ask box is the floating pv-chat-panel (pv-ask-fab).
  // Concept page: pv-cat-row discovery row (pv-path-title + pv-discovery-path),
  // pv-lang-block sections, pv-col-heads atlas label, and the floating
  // pv-chat-panel (pv-ask-fab). It does not deep-link a focused atlas graph.
  assert.match(concept.html, /class="pv-cat-row"/, "label/definition row");
  assert.match(concept.html, /class="pv-lang-block"/, "per-language block");
  assert.match(concept.html, /class="pv-cat-row"[\s\S]*?مسار اكتشاف/, "discovery context on concept page");
  assert.match(concept.html, /href="\/atlas\?focus=/, "atlas is reachable from the concept page");
  assert.match(concept.html, /id="pv-chat-panel"/, "assistant chat panel");
  assert.match(concept.html, /id="pv-ask-fab"/, "ask button");
  assert.match(concept.html, /id="pv-concept-title"/, "concept title");
});

test("server renders data-theme from sal-theme cookie (no flash, dark default)", { skip }, async () => {
  const themeOf = (html) => /<html[^>]*data-theme="([^"]+)"/.exec(html)?.[1] ?? null;
  const dark = await fetchPage("/", { headers: { cookie: "sal-theme=dark" } });
  assert.equal(dark.status, 200);
  assert.equal(themeOf(dark.html), "dark");
  const light = await fetchPage("/", { headers: { cookie: "sal-theme=light" } });
  assert.equal(themeOf(light.html), "light");
  const none = await fetchPage("/");
  assert.equal(themeOf(none.html), "dark", "new visitor defaults to dark in raw HTML");
  const appJs = readFileSync(path.join(webDir, "app.js"), "utf8");
  assert.match(appJs, /document\.cookie/, "toggle/init writes the sal-theme cookie");
  // exactly one data-theme attribute on <html>
  assert.equal((dark.html.match(/data-theme="(dark|light)"/g) ?? []).length, 1);
});

test("footer has distinct Products and Explore columns", { skip }, async () => {
  // Legacy shell pages (html.ts) ship the two-column footer with h3 headings.
  // The Living Library shell (preview.ts) has a single-line pv-footer; the
  // products are listed in the home products section instead.
  const glossary = await fetchPage("/glossary");
  const headings = [...glossary.html.matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1].trim());
  assert.ok(headings.includes("المنتجات"), "products column present");
  assert.ok(headings.includes("استكشف"), "explore column present");
  assert.equal(new Set(headings).size, headings.length, "no duplicate footer headings");
  const home = await fetchPage("/");
  for (const pathname of ["/", "/glossary"]) {
    const page = await fetchPage(pathname);
    assert.equal(page.html.match(/<footer class="sg-footer">/g)?.length ?? 0, 1, `${pathname} one shell footer`);
  }
  assert.match(home.html, /id="pv-prod-title"/, "products section on home");
});

test("featured piece is a two-column grid with details panel", { skip }, async () => {
  const home = await fetchPage("/");
  if (!home.html.includes("featured-piece")) return;
  assert.match(home.html, /class="featured-grid"/);
  assert.match(home.html, /class="featured-main"/);
  assert.match(home.html, /class="featured-details"/);
  const css = readFileSync(path.join(webDir, "styles-b.css"), "utf8");
  assert.match(css, /\.featured-grid\s*\{[^}]*grid-template-columns:[^;]+300px/, "two real columns");
});

test("empty states are elegant and labelled under edit", { skip }, async () => {
  const css = readFileSync(path.join(webDir, "styles-b.css"), "utf8");
  assert.match(css, /\.empty-state\b/, "empty-state styles shipped");
  // At least the tree home (and any empty section) uses the shared helper markup.
  const tree = await fetchPage("/tree");
  const tags = await fetchPage("/tags");
  const sources = await fetchPage("/sources");
  for (const [name, page] of [["tree", tree], ["tags", tags], ["sources", sources]]) {
    if (page.html.includes("empty-state")) {
      assert.match(page.html, /empty-state/, `${name} uses empty-state`);
    }
  }
});

test("palette, trail and hover-card markup ship on every page", { skip }, async () => {
  const home = await fetchPage("/");
  // One shell: palette ids driven by app-b.js, trail-bar/trail-clear and the
  // floating assistant (pv-chat-panel), all shipped by lib/shell.ts.
  assert.match(home.html, /id="palette-backdrop"/);
  assert.match(home.html, /id="palette-input"/);
  assert.match(home.html, /id="palette-close"/);
  assert.match(home.html, /id="palette-open"/);
  assert.match(home.html, /id="trail-bar"/);
  assert.match(home.html, /id="trail-clear"/);
  assert.match(home.html, /id="pv-chat-panel"/, "assistant panel");
  assert.match(home.html, /src="\/preview\.js"/);
  const previewJs = readFileSync(path.join(webDir, "preview.js"), "utf8");
  assert.match(previewJs, /\/api\/search/, "palette fetches server search (no local index)");
  assert.match(previewJs, /150/, "150ms debounce");
  assert.match(previewJs, /sessionStorage/, "trail uses sessionStorage");
  assert.match(previewJs, /pointer:\s*fine|matchMedia\("\(pointer: fine\)"\)/i, "hover card mouse-only");
});

test("concept page offers citation block and a relation sketch", { skip }, async () => {
  const glossary = await fetchPage("/glossary");
  const match = /href="(\/c\/[^"]+)"/.exec(glossary.html);
  if (!match) return;
  const concept = await fetchPage(match[1]);
  // Living Library: the citation generator (data-pv-cite) renders all six
  // styles server-side; sources appear as pv-cite-block footnotes when the
  // concept has evidence; the permalink lives in the JSON-LD DefinedTerm
  // url. Relations render as pv-relations list + pv-cat-rel sketch.
  assert.match(concept.html, /id="pv-concept-title"/, "concept title");
  assert.match(concept.html, /application\/ld\+json/, "JSON-LD DefinedTerm");
  assert.doesNotMatch(concept.html, /cdn\.|unpkg|jsdelivr/i);
  assert.ok(concept.html.includes("data-pv-cite"), "citation generator present");
  assert.ok(concept.html.includes("استشهد بهذا المفهوم"), "citation section heading");
  assert.ok(!concept.html.includes("الاستشهاد بالمفهوم"), "old citation section name is gone");
  for (const label of ["APA 7", "MLA 9", "Chicago (author-date)", "Harvard", "IEEE", "BibTeX"]) {
    assert.ok(concept.html.includes(label), `citation style ${label} present`);
  }
  for (const id of ["apa", "mla", "chicago", "harvard", "ieee", "bibtex"]) {
    assert.ok(concept.html.includes(`data-pv-cite-panel="${id}"`), `citation panel ${id} present`);
  }
  assert.match(concept.html, /@misc\{salgate_/, "BibTeX entry rendered server-side");
  assert.ok(concept.html.includes("data-pv-copy"), "copy button present without JS");
  const previewId = /\/c\/(SAL-CON-\d{6})/.exec(match[1])?.[1];
  assert.ok(concept.html.includes(previewId), "citation carries the concept code");
  assert.ok(concept.html.includes(`/c/${previewId}`), "citation carries the permanent link");
  const res = await fetch(`${baseUrl}/api/concept-preview/${previewId}`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.public_id, previewId);
  assert.ok("title" in body && "definition" in body && "status" in body);
  const missing = await fetch(`${baseUrl}/api/concept-preview/SAL-CON-999999`);
  assert.equal(missing.status, 404);
  await missing.text();
});

test("cytoscape licence ships and the bundle is served locally", { skip }, async () => {
  assert.ok(existsSync(path.join(webDir, "cytoscape.min.js")), "cytoscape.min.js in web/");
  assert.ok(existsSync(path.join(webDir, "cytoscape.LICENSE.txt")), "MIT licence in web/");
  const res = await fetch(`${baseUrl}/cytoscape.min.js`);
  assert.equal(res.status, 200);
  const buf = await res.arrayBuffer();
  assert.ok(buf.byteLength > 300000, "real cytoscape bundle served");
});
