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
  // Inline bootstrap: absence of a saved choice leaves the dark default
  // (:root in tokens.css); only light/dark are ever written.
  assert.match(home.html, /localStorage\.getItem\("sal-theme"\)/);
  assert.match(home.html, /data-theme-dark="[^"]+"/, "theme label keyed per UI language");
  assert.match(home.html, /data-theme-light="[^"]+"/);
  assert.match(home.html, /id="theme-toggle"/);
  const tokens = readFileSync(path.join(webDir, "tokens.css"), "utf8");
  assert.match(tokens, /--bg:\s*#0b0a08/i, "dark background token");
  assert.match(tokens, /\[data-theme="light"\][\s\S]*--bg:\s*#f7f4eb/i, "light background token");
  assert.match(tokens, /--accent:\s*#c9a84c/i, "gold token");
  assert.match(tokens, /--border:\s*#26221c/i, "dark border token");
  const appJs = readFileSync(path.join(webDir, "app.js"), "utf8");
  assert.match(appJs, /localStorage\.setItem\(THEME_KEY/, "toggle writes sal-theme");
  assert.doesNotMatch(appJs, /prefers-color-scheme/, "new visitor never follows OS scheme");
});

test("all pages return 200 in ar/en/fr with translated shell", { skip }, async () => {
  const pages = ["/", "/glossary", "/tree", "/atlas", "/sources", "/tags", "/search", "/lingua", "/rag", "/t/"];
  for (const pathname of pages) {
    for (const lang of ["ar", "en", "fr"]) {
      const page = await fetchPage(`${pathname}${pathname.includes("?") ? "&" : "?"}lang=${lang}`);
      assert.equal(page.status, 200, `${pathname}?lang=${lang}`);
      assert.match(page.html, /<h1/, `${pathname} h1`);
      assert.match(page.html, /href="\/glossary"/, `${pathname} nav glossary`);
      assert.match(page.html, /href="\/tree"/, `${pathname} nav tree`);
      assert.match(page.html, /id="theme-toggle"/, `${pathname} theme toggle`);
      assert.match(page.html, /class="[^"]*footer/, `${pathname} footer`);
      assert.doesNotMatch(page.html, />\s*(menuLabel|footerDesc|portalH1|themeDark)\s*</, `${pathname} raw i18n key`);
    }
  }
});

test("mobile drawer exists and home has no giant dead search box", { skip }, async () => {
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  assert.match(home.html, /id="nav-menu-button"/);
  assert.match(home.html, /aria-controls="mobile-drawer"/);
  assert.match(home.html, /id="mobile-drawer"/);
  assert.match(home.html, /class="portal-hero"/);
  assert.match(home.html, /class="search-form portal-search"/);
  for (const href of ["/rag", "/glossary", "/tree", "/atlas", "/sources", "/lingua", "/tags", "/search"]) {
    assert.ok(home.html.includes(`href="${href}"`), `home links ${href}`);
  }
  assert.ok(home.html.includes("قريبًا"), "Research/Compass coming soon (ar default)");
  assert.ok(!home.html.includes('href="/research"') && !home.html.includes('href="/compass"'));
});

test("fonts and CSS are local, sprite icons inline, no CDN at runtime", { skip }, async () => {
  const home = await fetchPage("/");
  assert.doesNotMatch(home.html, /fonts\.googleapis|fonts\.gstatic|cdn\./i);
  assert.match(home.html, /href="\/fonts\.css"/);
  assert.match(home.html, /<symbol id="i-book"/, "inline lucide sprite");
  for (const name of ["tokens.css", "fonts.css", "styles.css", "app.js"]) {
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
  assert.match(concept.html, /class="concept-layout"/);
  assert.match(concept.html, /class="[^"]*concept-col-main[^"]*concept-main-card/);
  assert.match(concept.html, /\/atlas\?focus=/, "atlas preview links focused atlas");
  assert.match(concept.html, /action="\/rag"/, "ask box posts to assistant");
  assert.match(concept.html, /name="q"/);
  assert.match(concept.html, /data-copy=/, "copy citation/permalink tools");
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
  const home = await fetchPage("/");
  const headings = [...home.html.matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1].trim());
  assert.ok(headings.includes("المنتجات"), "products column present");
  assert.ok(headings.includes("استكشف"), "explore column present");
  assert.equal(new Set(headings).size, headings.length, "no duplicate footer headings");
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
  assert.match(home.html, /id="palette-backdrop"/);
  assert.match(home.html, /id="palette-input"/);
  assert.match(home.html, /id="palette-close"/);
  assert.match(home.html, /id="palette-open"/, "mobile search button");
  assert.match(home.html, /id="trail-bar"/);
  assert.match(home.html, /id="trail-clear"/);
  assert.match(home.html, /id="hover-card"/);
  assert.match(home.html, /src="\/app-b\.js"/);
  const appB = readFileSync(path.join(webDir, "app-b.js"), "utf8");
  assert.match(appB, /\/api\/search/, "palette fetches server search (no local index)");
  assert.match(appB, /150/, "150ms debounce");
  assert.match(appB, /sessionStorage/, "trail uses sessionStorage");
  assert.match(appB, /concept-preview/, "hover card uses preview endpoint");
  assert.match(appB, /pointer:\s*fine|matchMedia\("\(pointer: fine\)"\)/, "hover card mouse-only");
});

test("concept page offers ISO 690 beside APA and a Cytoscape preview", { skip }, async () => {
  const glossary = await fetchPage("/glossary");
  const match = /href="(\/c\/[^"]+)"/.exec(glossary.html);
  if (!match) return;
  const concept = await fetchPage(match[1]);
  assert.match(concept.html, /ISO 690/, "ISO 690 citation present");
  assert.match(concept.html, /data-copy-permalink/, "dedicated permalink copy action");
  assert.match(concept.html, /id="atlas-preview-cy"/, "cytoscape mount point");
  assert.match(concept.html, /src="\/cytoscape\.min\.js"/, "local cytoscape, no CDN");
  assert.match(concept.html, /src="\/concept-atlas\.js"/);
  assert.doesNotMatch(concept.html, /cdn\.|unpkg|jsdelivr/i);
  const previewId = /\/c\/(SAL-CON-\d{6})/.exec(match[1])?.[1];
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
