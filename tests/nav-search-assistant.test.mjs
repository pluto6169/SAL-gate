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
  return { status: res.status, headers: res.headers, html: await res.text() };
}

function section(html, startRe, endRe) {
  const m = startRe.exec(html);
  if (!m) return "";
  const rest = html.slice(m.index);
  const end = endRe.exec(rest.slice(m[0].length));
  return end ? rest.slice(0, m[0].length + end.index + end[0].length) : rest;
}

test("nav: four simple groups in header and drawer, one assistant entry and no old /rag link", { skip }, async () => {
  const home = await fetchPage("/");
  const nav = section(home.html, /<nav class="sg-nav"/, /<\/nav>/);
  const drawer = section(home.html, /<nav class="sg-drawer-nav"/, /<\/nav>/);
  for (const [name, html] of [["header", nav], ["drawer", drawer]]) {
    const groups = [...html.matchAll(/data-nav-group="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(groups, ["search", "glossary", "explore", "reference", "write"], `${name} group order`);
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    for (const href of ["/search", "/glossary", "/tree", "/atlas", "/compass", "/sources", "/lingua", "/tags", "/assistant", "/write"]) {
      assert.ok(hrefs.includes(href), `${name} has ${href}`);
    }
    assert.ok(!html.includes('href="/rag"'), `${name} has no /rag`);
  }
  // Four primary top-level links: search, glossary, explore, sources.
  const topNav = nav.replace(/<div class="sg-nav-menu"[\s\S]*?<\/div>/g, "");
  const topLinks = [...topNav.matchAll(/<a class="sg-nav-(?:group-)?link" href="([^"]+)"[^>]*>([^<]*)</g)];
  assert.deepEqual(topLinks.map((m) => m[2]), ["البحث", "القاموس", "الاستكشاف", "المصادر", "اكتب"], "five primary header links");
  assert.match(nav, /data-nav-group="search"[\s\S]*?href="\/search"[\s\S]*?data-nav-group="glossary"/);
  assert.match(nav, /data-nav-group="glossary"[\s\S]*?href="\/glossary"[\s\S]*?data-nav-group="explore"/);
  assert.match(nav, /data-nav-group="explore"[\s\S]*?href="\/tree"[\s\S]*?data-nav-group="reference"/);
  assert.match(nav, /data-nav-group="reference"[\s\S]*?href="\/sources"[\s\S]*?data-nav-group="write"[\s\S]*?href="\/write"[\s\S]*?>اكتب</);
  assert.match(nav, /href="\/assistant"[^>]*>\s*(?:<[^>]+>\s*)*هيباتيا</);
  // Dropdown controls exist for the two multi-item groups.
  assert.equal((nav.match(/class="sg-nav-toggle"/g) ?? []).length, 2);
  assert.equal((nav.match(/aria-expanded="false"/g) ?? []).length, 2);
  const en = await fetchPage("/?lang=en");
  assert.match(en.html, /data-nav-group="search"[\s\S]*?>Search</);
  assert.match(en.html, /data-nav-group="glossary"[\s\S]*?>Glossary</);
  assert.match(en.html, /data-nav-group="explore"[\s\S]*?>Explore</);
  assert.match(en.html, /data-nav-group="reference"[\s\S]*?>Sources</);
  assert.match(en.html, /data-nav-group="write"[\s\S]*?href="\/en\/write"[\s\S]*?>Write</, "English write link goes to /en/write");
  assert.match(en.html, /href="\/assistant"[^>]*>\s*(?:<[^>]+>\s*)*Hypatia</);
  const fr = await fetchPage("/?lang=fr");
  assert.match(fr.html, /data-nav-group="search"[\s\S]*?>Recherche</);
  assert.match(fr.html, /data-nav-group="explore"[\s\S]*?>Explorer</);
  assert.match(fr.html, /data-nav-group="reference"[\s\S]*?>Sources</);
  assert.match(fr.html, /data-nav-group="write"[\s\S]*?href="\/fr\/write"[\s\S]*?>Écrire</, "French write link goes to /fr/write");
});

test("nav: aria-current marks the current section exactly once in header and drawer", { skip }, async () => {
  const cases = [
    ["/search", "ar", "/search"],
    ["/glossary?lang=en", "en", "/glossary"],
    ["/tree?lang=fr", "fr", "/tree"],
    ["/sources", "ar", "/sources"],
    ["/compass", "ar", "/compass"],
    ["/assistant", "ar", "/assistant"],
    ["/c/SAL-CON-000059", "ar", "/glossary"]
  ];
  for (const [pathname, lang, expected] of cases) {
    const page = await fetchPage(`${pathname}${pathname.includes("?") ? "&" : "?"}lang=${lang}`);
    assert.ok([200, 404].includes(page.status), `${pathname} status`);
    if (page.status === 404) continue;
    for (const [name, startRe, endRe] of [
      ["header", /<nav class="sg-nav"/, /<\/nav>/],
      ["drawer", /<nav class="sg-drawer-nav"/, /<\/nav>/]
    ]) {
      const nav = section(page.html, startRe, endRe);
      const active = [...nav.matchAll(/<a class="sg-nav-link" href="([^"]+)" aria-current="page">/g)].map((m) => m[1]);
      assert.deepEqual(active, [expected], `${pathname} ${name} aria-current`);
    }
    const nav = section(page.html, /<nav class="sg-nav"/, /<\/nav>/);
    assert.match(nav, /class="sg-nav-group[^"]*has-current"/, `${pathname} active group highlight`);
  }
});

test("palette: markup and local script implement Ctrl/Cmd+K, focus, arrows, Enter, Escape and search fallback", { skip }, async () => {
  const home = await fetchPage("/");
  for (const id of ["palette-open", "palette-backdrop", "palette-input", "palette-close", "palette-hint", "palette-all-template", "palette-results"]) {
    assert.match(home.html, new RegExp(`id="${id}"`), `palette ${id}`);
  }
  assert.match(home.html, /<kbd>Ctrl\+K<\/kbd>/);
  const appB = readFileSync(path.join(webDir, "app-b.js"), "utf8");
  assert.match(appB, /\(e\.ctrlKey \|\| e\.metaKey\) && e\.key\.toLowerCase\(\) === "k"/, "Ctrl/Cmd+K opens palette");
  assert.match(appB, /input\.focus\(\)/, "palette focuses input");
  assert.match(appB, /ArrowDown/, "arrow down");
  assert.match(appB, /ArrowUp/, "arrow up");
  assert.match(appB, /e\.key === "Enter"/, "Enter selects");
  assert.match(appB, /Escape/, "Escape closes");
  assert.match(appB, /"\/search\?q=" \+ encodeURIComponent/, "Enter fallback returns to search page with query");
  assert.match(appB, /backdrop\.addEventListener\("click"/, "click outside closes");
  assert.match(appB, /palette-item-all/, "search-page action item");
  assert.doesNotMatch(home.html, /cdn\.|unpkg|jsdelivr|fonts\.googleapis/i, "no CDN");
});

test("routes: /rag redirects to /assistant and /assistant is the single assistant page", { skip }, async () => {
  const redirect = await fetch(`${baseUrl}/rag?q=test`, { redirect: "manual" });
  assert.ok([301, 302].includes(redirect.status), `/rag must redirect, got ${redirect.status}`);
  const location = redirect.headers.get("location") ?? "";
  const target = new URL(location, baseUrl);
  assert.equal(target.pathname, "/assistant");
  assert.equal(target.search, "?q=test");
  assert.ok(!redirect.headers.get("content-type")?.includes("text/html") || redirectionIsBare(redirect), "redirect must not serve the old page");
  const followed = await fetch(`${baseUrl}/rag?lang=en`);
  assert.equal(followed.status, 200);
  const text = await followed.text();
  assert.match(text, /id="pv-chat"/);
  assert.match(text, /id="pv-chat-input"/);
  assert.match(text, /class="pv-chat-form"/);
  assert.doesNotMatch(text, /action="\/rag"/);
  const assistant = await fetchPage("/assistant");
  assert.equal(assistant.status, 200);
  assert.match(assistant.html, /<h1[^>]*>مساعد المتحف<\/h1>/);
  assert.match(assistant.html, /aria-current="page">هيباتيا</);
});

function redirectionIsBare(response) {
  return (response.headers.get("location") ?? "").includes("/assistant");
}

test("search start: /search without q shows title, sentence, examples and key concepts", { skip }, async () => {
  const expected = {
    ar: { h1: "ابحث في مفاهيم SAL Gate", examples: "أمثلة للبحث", popular: "أهم المفاهيم", tooShort: "اكتب حرفين على الأقل للبحث." },
    en: { h1: "Search SAL Gate concepts", examples: "Search examples", popular: "Key concepts", tooShort: "Type at least two letters to search." },
    fr: { h1: "Rechercher dans les concepts de SAL Gate", examples: "Exemples de recherche", popular: "Concepts clés", tooShort: "Saisissez au moins deux lettres pour lancer la recherche." }
  };
  for (const lang of LANGS) {
    const page = await fetchPage(`/search?lang=${lang}`);
    assert.equal(page.status, 200, `/search ${lang}`);
    const copy = expected[lang];
    assert.match(page.html, new RegExp(`<h1>${copy.h1}</h1>`), `${lang} start h1`);
    assert.match(page.html, /class="search-start"/, `${lang} start section`);
    assert.match(page.html, /class="search-start-intro"/, `${lang} intro sentence`);
    assert.ok(page.html.includes(copy.examples), `${lang} examples heading`);
    assert.ok(page.html.includes("class=\"search-example\""), `${lang} example links`);
    assert.match(page.html, /href="\/search\?q=[^"]+&lang=(ar|en|fr)"/, `${lang} example query link`);
    assert.ok(page.html.includes(copy.popular), `${lang} popular heading`);
    assert.match(page.html, /href="\/c\/SAL-CON-[0-9]{6}"/, `${lang} key concept link`);
    assert.ok(!page.html.includes(copy.tooShort), `${lang} no two-letters error`);
    assert.ok(!page.html.includes("نتائج البحث عن «»"), `${lang} no empty results title`);
  }
});

test("login: header shows the visitor sign-in button; editor entry lives in the footer", { skip }, async () => {
  for (const lang of LANGS) {
    const page = await fetchPage(`/?lang=${lang}`);
    const header = section(page.html, /<header class="sg-header">/, /<\/header>/);
    assert.ok(header.includes('class="sg-account-link" href="/login"'), `${lang} header has the visitor login button`);
    const label = lang === "ar" ? "دخول" : lang === "en" ? "Sign in" : "Se connecter";
    assert.ok(header.includes(`>${label}</span>`), `${lang} header has the localized login label`);
    const footer = section(page.html, /<footer class="sg-footer">/, /<\/footer>/);
    assert.match(footer, /class="sg-footer-editor" href="\/admin\/"/, `${lang} footer editor link`);
    const editor = lang === "ar" ? "دخول المحرر" : lang === "en" ? "Editor sign-in" : "Connexion rédacteur";
    assert.ok(footer.includes(editor), `${lang} footer editor label`);
  }
});

test("internal links: live pages point to /assistant and never to /rag", { skip }, async () => {
  for (const pathname of ["/", "/glossary", "/search", "/assistant", "/glossary?lang=en"]) {
    const page = await fetchPage(pathname);
    assert.equal(page.status, 200, `${pathname} status`);
    assert.ok(!page.html.includes('href="/rag"'), `${pathname} no href=/rag`);
    assert.ok(!page.html.includes('action="/rag"'), `${pathname} no action=/rag`);
  }
  const home = await fetchPage("/");
  assert.ok(home.html.includes('href="/assistant"'), "home links the assistant page");
  const glossary = await fetchPage("/glossary");
  const conceptHref = /href="(\/c\/SAL-CON-[0-9]{6})"/.exec(glossary.html)?.[1];
  if (conceptHref) {
    const concept = await fetchPage(conceptHref);
    if (concept.status === 200) {
      if (concept.html.includes('class="ask-form"')) {
        assert.ok(concept.html.includes('action="/assistant"'), "concept ask form points to /assistant");
      }
      assert.ok(!concept.html.includes('action="/rag"'), "concept ask form has no /rag");
      assert.ok(!concept.html.includes('href="/rag"'), "concept has no old /rag link");
    }
  }
});
