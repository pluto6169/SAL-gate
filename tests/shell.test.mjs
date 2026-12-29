import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");
const LANGS = ["ar", "en", "fr"];

async function fetchPage(pathname, init = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" }, ...init });
  return { status: res.status, html: await res.text() };
}

const OLD_SHELL_CLASSES = new Set([
  "pv-header", "pv-footer", "site-header", "site-footer",
  "header-inner", "header-nav", "header-actions", "footer-inner", "footer-col",
  "footer-desc", "footer-rights", "pv-brand", "pv-langs", "pv-theme",
  "pv-head-actions", "pv-logo", "pv-logo-sm", "lang-switcher", "lang-switch-current",
  "nav-menu-button", "mobile-drawer", "nav-link", "nav-user", "brand", "brand-text",
  "brand-mark", "theme-toggle", "palette-open", "drawer-langs"
]);

function classTokens(html) {
  const tokens = [];
  for (const m of html.matchAll(/class="([^"]*)"/g)) {
    for (const t of m[1].split(/\s+/)) if (t) tokens.push(t);
  }
  return tokens;
}

async function sampleLinks() {
  const glossary = await fetchPage("/glossary");
  const concept = /href="(\/c\/SAL-CON-[0-9]{6})"/.exec(glossary.html)?.[1] ?? "/c/SAL-CON-999999";
  const sources = await fetchPage("/sources");
  const source = /href="(\/sources\/SAL-SRC-[0-9]{6})"/.exec(sources.html)?.[1] ?? "/sources/SAL-SRC-999999";
  return { concept, source };
}

test("one shell: every public route has one header and one footer", { skip }, async () => {
  const { concept, source } = await sampleLinks();
  const routes = [
    ["/", 200, null],
    ["/glossary", 200, "/glossary"],
    ["/tree", 200, "/tree"],
    ["/atlas", 200, "/atlas"],
    ["/sources", 200, "/sources"],
    ["/library", 200, "/sources"],
    ["/search?q=test", 200, "/search"],
    ["/assistant", 200, "/assistant"],
    ["/rag", 200, "/assistant"],
    ["/lingua", 200, "/lingua"],
    ["/tags", 200, "/tags"],
    [concept, concept.includes("999999") ? 404 : 200, "/glossary"],
    [source, source.includes("999999") ? 404 : 200, "/sources"],
    ["/preview", 200, null],
    ["/definitely-not-a-page", 404, null]
  ];
  for (const [pathname, status, active] of routes) {
    for (const lang of LANGS) {
      const url = `${pathname}${pathname.includes("?") ? "&" : "?"}lang=${lang}`;
      const page = await fetchPage(url);
      assert.equal(page.status, status, `${pathname} lang=${lang} status`);
      assert.equal((page.html.match(/<header\b/g) ?? []).length, 1, `${pathname} lang=${lang} one <header>`);
      assert.equal((page.html.match(/<\/header>/g) ?? []).length, 1, `${pathname} lang=${lang} close header`);
      assert.equal((page.html.match(/<footer\b/g) ?? []).length, 1, `${pathname} lang=${lang} one <footer>`);
      assert.equal((page.html.match(/<\/footer>/g) ?? []).length, 1, `${pathname} lang=${lang} close footer`);
      assert.equal((page.html.match(/<header class="sg-header">/g) ?? []).length, 1, `${pathname} one shell header`);
      assert.equal((page.html.match(/<footer class="sg-footer">/g) ?? []).length, 1, `${pathname} one shell footer`);
      // active section (header nav + mobile drawer both mark it).
      const activeHrefs = new Set();
      for (const m of page.html.matchAll(/<a class="sg-nav-link" href="([^"]+)" aria-current="page">/g)) {
        activeHrefs.add(m[1]);
      }
      if (active) {
        assert.deepEqual([...activeHrefs], [active], `${pathname} lang=${lang} active nav`);
      } else {
        assert.equal(activeHrefs.size, 0, `${pathname} lang=${lang} no active nav`);
      }
      // language switcher + current language
      assert.match(page.html, /<span class="sg-lang"/, `${pathname} language switcher`);
      assert.match(page.html, /class="sg-lang-current" aria-current="true" lang="(ar|en|fr)"/, `${pathname} current language`);
      assert.match(page.html, /href="\?lang=(ar|en|fr)"/, `${pathname} language links`);
      // theme toggle
      assert.match(page.html, /id="theme-toggle"/, `${pathname} theme toggle`);
      assert.match(page.html, /data-theme-dark=/, `${pathname} theme labels`);
      assert.match(page.html, /<html lang="(ar|en|fr)" dir="(rtl|ltr)" data-theme="(dark|light)">/, `${pathname} html lang/dir/theme`);
      // no old shell classes in any markup
      for (const token of classTokens(page.html)) {
        assert.ok(!OLD_SHELL_CLASSES.has(token), `${pathname} lang=${lang} old shell class ${token}`);
      }
    }
  }
});

test("shell: language, dir and theme follow the request", { skip }, async () => {
  const en = await fetchPage("/glossary?lang=en");
  assert.match(en.html, /<html lang="en" dir="ltr" data-theme="dark">/);
  assert.match(en.html, /<span class="sg-lang-current" aria-current="true" lang="en"/);
  assert.match(en.html, /aria-label="Skip to content"|class="sg-skip"[^>]*>Skip to content</);
  assert.match(en.html, /aria-current="page">Glossary</);
  const fr = await fetchPage("/atlas?lang=fr");
  assert.match(fr.html, /<html lang="fr" dir="ltr" data-theme="dark">/);
  assert.match(fr.html, /aria-current="page">Atlas</);
  const ar = await fetchPage("/lingua?lang=ar");
  assert.match(ar.html, /<html lang="ar" dir="rtl" data-theme="dark">/);
  assert.match(ar.html, /aria-current="page">اللغات</);
  const light = await fetchPage("/", { headers: { cookie: "sal-theme=light" } });
  assert.match(light.html, /<html lang="ar" dir="rtl" data-theme="light">/);
  assert.match(light.html, /id="theme-toggle"[^>]*aria-pressed="true"/);
  assert.match(light.html, /id="theme-label">فاتح</);
  assert.equal(light.html.match(/data-theme="(dark|light)"/g)?.length, 1, "one data-theme on html");
});

test("shell: skip link, Ctrl+K search button and mobile menu are in the header", { skip }, async () => {
  const home = await fetchPage("/");
  assert.match(home.html, /<a class="sg-skip" href="#main">/);
  assert.match(home.html, /<main id="main" tabindex="-1">/);
  assert.match(home.html, /id="palette-open"[^>]*aria-controls="palette"/);
  assert.match(home.html, /<kbd>Ctrl\+K<\/kbd>/);
  assert.match(home.html, /id="palette-backdrop"/);
  assert.match(home.html, /id="nav-menu-button"[^>]*aria-controls="mobile-drawer"/);
  assert.match(home.html, /id="mobile-drawer"/);
  assert.match(home.html, /aria-label="التنقل الرئيسي"/);
  const order = ["/search", "/glossary", "/tree", "/atlas", "/sources", "/lingua", "/tags", "/assistant"];
  const nav = /<nav class="sg-nav"[\s\S]*?<\/nav>/.exec(home.html)?.[0] ?? "";
  const groups = [...nav.matchAll(/data-nav-group="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(groups, ["search", "glossary", "explore", "reference", "write"], "five nav groups");
  const hrefs = [...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  for (const href of order) assert.ok(hrefs.includes(href), `nav links ${href}`);
  assert.ok(!nav.includes('href="/rag"'), "nav has no old /rag link");
  const footer = /<footer class="sg-footer">[\s\S]*?<\/footer>/.exec(home.html)?.[0] ?? "";
  for (const href of order) {
    assert.ok(footer.includes(`href="${href}"`), `footer links ${href}`);
  }
  assert.match(footer, /href="\/admin\/"/, "footer editor entry");
  assert.match(footer, /<h3>المنتجات<\/h3>/);
  assert.match(footer, /<h3>استكشف<\/h3>/);
  assert.match(footer, /sal-gate-emblem\.png/);
  assert.match(footer, /class="sg-footer-rights"/);
});

test("shell: old shell CSS is removed and shell.css is local", { skip }, async () => {
  const styles = readFileSync(path.join(webDir, "styles.css"), "utf8");
  const previewCss = readFileSync(path.join(webDir, "preview.css"), "utf8");
  const stylesB = readFileSync(path.join(webDir, "styles-b.css"), "utf8");
  for (const dead of [".site-header", ".site-footer", ".header-inner", ".header-nav", ".header-actions", ".footer-inner", ".footer-col", ".footer-rights", ".mobile-drawer", ".nav-menu-button", ".lang-switcher", ".theme-toggle"]) {
    assert.ok(!styles.includes(dead), `styles.css no ${dead}`);
  }
  for (const dead of [".pv-header", ".pv-footer", ".pv-brand", ".pv-logo", ".pv-langs", ".pv-theme", ".pv-badge", ".pv-head-actions", ".skip-link"]) {
    assert.ok(!previewCss.includes(dead), `preview.css no ${dead}`);
  }
  for (const dead of [".palette-open", ".trail-bar", ".header-actions", ".theme-toggle", ".drawer-langs"]) {
    assert.ok(!stylesB.includes(dead), `styles-b.css no ${dead}`);
  }
  const shellCss = readFileSync(path.join(webDir, "shell.css"), "utf8");
  assert.match(shellCss, /\.sg-header\b/);
  assert.match(shellCss, /\.sg-footer\b/);
  assert.match(shellCss, /:focus-visible/);
  assert.doesNotMatch(shellCss, /#[0-9a-fA-F]{3,8}\b/, "tokens only, no literal colours");
  const home = await fetchPage("/");
  assert.match(home.html, /href="\/shell\.css"/);
  assert.doesNotMatch(home.html, /cdn\.|unpkg|jsdelivr|fonts\.googleapis/i);
  const res = await fetch(`${baseUrl}/shell.css`);
  assert.equal(res.status, 200);
  await res.text();
});

test("shell: real sky layer is local, packed under budget and wired everywhere", { skip }, async () => {
  const home = await fetchPage("/");
  assert.match(home.html, /<script src="\/sky-data\.js" defer><\/script>/);
  assert.match(home.html, /<script src="\/sky\.js" defer><\/script>/);
  assert.ok(!/<script[^>]+src="https?:\/\//i.test(home.html), "no external scripts in the shell");
  const dataRes = await fetch(`${baseUrl}/sky-data.js`);
  assert.equal(dataRes.status, 200);
  const dataJs = await dataRes.text();
  assert.ok(Buffer.byteLength(dataJs, "utf8") < 150 * 1024, "sky-data.js under 150 KB uncompressed");
  assert.match(dataJs, /HYG Database/, "HYG attribution in the data file");
  assert.match(dataJs, /CC BY-SA 4\.0/, "licence named in the data file");
  const skyRes = await fetch(`${baseUrl}/sky.js`);
  assert.equal(skyRes.status, 200);
  const skyJs = await skyRes.text();
  assert.ok(!/https?:\/\//.test(skyJs), "sky.js makes no external requests");
  assert.match(skyJs, /siderealDeg/, "sky.js computes real sidereal time");
  assert.match(skyJs, /prefers-reduced-motion/, "sky.js respects reduced motion");
  assert.match(skyJs, /visibilitychange/, "sky.js pauses on hidden tab");
  const sky = new Function("window", `${dataJs}; return window.SAL_SKY;`)({});
  assert.equal(sky.obs.lat, 31.2, "Alexandria latitude");
  assert.equal(sky.obs.lon, 29.9, "Alexandria longitude");
  assert.ok(sky.starCount >= 2500 && sky.starCount <= 5000, "thousands of real stars, capped at 5000");
  assert.equal(sky.cons.length, 88, "88 constellation stick figures");
  assert.equal(sky.zod.length, 12, "12 zodiac boundaries");
  assert.ok(sky.names.some((n) => n[0] === "Sirius" && /الشعرى/.test(n[1])), "Arabic star names present");
  assert.ok(sky.names.some((n) => n[0] === "Canopus" && n[2] === "Canopée"), "French star names present");
  const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
  const dec = (s, i, n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 64 + B64.indexOf(s[i + k]); return v; };
  const first = sky.stars.slice(0, 11);
  assert.ok(Math.abs(dec(first, 0, 3) / 100 - 101.29) < 0.05, "packed RA decodes to Sirius (deg)");
  assert.ok(Math.abs(dec(first, 3, 3) / 100 - 90 + 16.72) < 0.05, "packed Dec decodes to Sirius");
  assert.equal(sky.names[dec(first, 9, 2)][0], "Sirius", "brightest star is Sirius");
  for (const pathname of ["/glossary", "/assistant", "/atlas", "/library"]) {
    const page = await fetchPage(pathname);
    assert.match(page.html, /\/sky\.js/, `${pathname} loads the sky layer`);
  }
});

test("shell: admin page uses the document emblem and shared tokens", { skip }, () => {
  const admin = readFileSync(path.join(webDir, "admin", "index.html"), "utf8");
  assert.match(admin, /class="sg-header"/);
  assert.match(admin, /sal-gate-emblem\.png/);
  assert.match(admin, /href="\.\.\/shell\.css"/);
  assert.doesNotMatch(admin, /class="site-header"/);
  assert.doesNotMatch(admin, /class="brand-mark"/);
});
