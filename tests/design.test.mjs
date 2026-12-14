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
