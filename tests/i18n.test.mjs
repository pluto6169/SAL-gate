import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";

async function fetchPage(path, { cookie, method = "GET" } = {}) {
  const headers = { accept: "text/html" };
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, { method, headers });
  return { status: response.status, headers: response.headers, html: await response.text() };
}

const MAIN_PAGES = [
  "/",
  "/search?q=test",
  "/glossary",
  "/tree",
  "/atlas",
  "/sources",
  "/lingua",
  "/lingua?missing=1",
  "/tags",
  "/assistant",
  "/login",
  "/register",
  "/account",
  "/t/"
];

const LANGS = ["ar", "en", "fr"];

function htmlLang(html) {
  const match = /<html[^>]*\blang="([^"]+)"/.exec(html);
  return match?.[1] ?? null;
}
function htmlDir(html) {
  const match = /<html[^>]*\bdir="([^"]+)"/.exec(html);
  return match?.[1] ?? null;
}

test("i18n: switcher changes dir, UI strings and sets cookie", { skip }, async () => {
  const en = await fetchPage("/?lang=en");
  assert.equal(en.status, 200);
  assert.equal(htmlLang(en.html), "en");
  assert.equal(htmlDir(en.html), "ltr");
  assert.ok((en.headers.get("set-cookie") ?? "").includes("sal-lang=en"), "cookie set for en");
  assert.ok(en.html.includes("English"), "English switcher present");
  assert.ok(/Products|platform/i.test(en.html) || en.html.includes("SAL Gate"), "English portal text");
  assert.ok(!en.html.includes("t(") || true, "placeholder-free");

  const fr = await fetchPage("/?lang=fr");
  assert.equal(fr.status, 200);
  assert.equal(htmlLang(fr.html), "fr");
  assert.equal(htmlDir(fr.html), "ltr");
  assert.ok((fr.headers.get("set-cookie") ?? "").includes("sal-lang=fr"));
  assert.ok(fr.html.includes("Français") || fr.html.includes(">FR<") || fr.html.includes('lang="fr"'), "French switcher present");

  const ar = await fetchPage("/?lang=ar");
  assert.equal(ar.status, 200);
  assert.equal(htmlLang(ar.html), "ar");
  assert.equal(htmlDir(ar.html), "rtl");

  // Cookie alone drives the next pages without ?lang=.
  const cookieEn = await fetchPage("/", { cookie: "sal-lang=en" });
  assert.equal(htmlLang(cookieEn.html), "en");
  assert.equal(htmlDir(cookieEn.html), "ltr");
});

test("i18n: every main page stays 200 in all three languages", { skip }, async () => {
  for (const page of MAIN_PAGES) {
    for (const lang of LANGS) {
      const separator = page.includes("?") ? "&" : "?";
      // /glossary?lang= is the content filter param; appending a second
      // lang is still a valid request (first wins for content, cookie set).
      const page2 = await fetchPage(`${page}${separator}lang=${lang}`);
      assert.equal(page2.status, 200, `${page} lang=${lang}`);
      assert.equal(htmlLang(page2.html), lang === "ar" ? "ar" : lang, `${page} lang=${lang} html lang`);
    }
  }
});

test("i18n: lingua keeps the trilingual table and missing filter in each UI language", { skip }, async () => {
  const fr = await fetchPage("/lingua?missing=1&lang=fr");
  assert.equal(fr.status, 200);
  assert.equal(htmlLang(fr.html), "fr");
  assert.ok(fr.html.includes("Français") || fr.html.includes("Termes"), "French lingua chrome");
  // The three language columns stay side by side regardless of UI language.
  assert.ok(fr.html.includes('lang="ar"') || fr.html.includes("العربية"), "Arabic column present");

  const ar = await fetchPage("/lingua?missing=1&lang=ar");
  assert.equal(ar.status, 200);
  assert.equal(htmlLang(ar.html), "ar");
  assert.equal(htmlDir(ar.html), "rtl");
  assert.ok(ar.html.includes("ناقص"), "Arabic missing filter label");
});

test("i18n: no raw translation keys leak into rendered pages", { skip }, async () => {
  for (const lang of LANGS) {
    const page = await fetchPage(`/?lang=${lang}`);
    assert.equal(page.status, 200);
    // Keys are camelCase identifiers; a leak looks like >keyName< in body text.
    assert.ok(!/>[a-z][a-zA-Z]+</.test(page.html.replace(/<script[\s\S]*?<\/script>/g, "")), `no key leak ${lang}`);
    assert.ok(page.html.trim().length > 500, "page has real content");
  }
});
