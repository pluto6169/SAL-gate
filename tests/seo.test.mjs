import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";
const SITE = "https://sal-gate-api.mohammedtarek882.workers.dev";

const NEW_GUIDES = [
  "/guide/research-assistant",
  "/guide/arabic-databases",
  "/guide/arabic-scientific-research",
  "/guide/research-methodology",
  "/guide/source-management-citations",
  "/guide/researcher-tools"
];

const PAGES = [
  "/", "/glossary", "/library", "/sources", "/research", "/assistant",
  "/search", "/compass", "/atlas", "/tree", "/tags", "/lingua", "/nut",
  "/guide/arabic-research-assistant",
  "/guide/arabic-research-sources",
  "/guide/apa-citation",
  ...NEW_GUIDES
];

function localized(path, lang) {
  if (lang === "ar") return path;
  if (NEW_GUIDES.includes(path)) return `/${lang}${path}`;
  return `${path}?lang=${lang}`;
}

function canonicalFor(path, lang) {
  return lang === "ar" ? `${SITE}${path}` : `${SITE}${localized(path, lang)}`;
}

function escapeRe(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function one(html, re, message) {
  const matches = html.match(re);
  assert.ok(matches && matches.length === 1, message);
  return matches[0];
}

function ldTypes(html) {
  const types = new Set();
  for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    const data = JSON.parse(match[1]);
    for (const node of Array.isArray(data) ? data : [data]) {
      for (const type of Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]]) {
        types.add(type);
      }
    }
  }
  return types;
}

test("seo: every public page has manual trilingual metadata, social cards and structured data", { skip }, async () => {
  for (const path of PAGES) {
    for (const lang of ["ar", "en", "fr"]) {
      const res = await fetch(`${baseUrl}${localized(path, lang)}`, { headers: { accept: "text/html" } });
      assert.equal(res.status, 200, `${path} (${lang}) must render`);
      const html = await res.text();
      const expectedCanonical = canonicalFor(path, lang);
      one(html, new RegExp(`<link rel="canonical" href="${escapeRe(expectedCanonical)}">`), `${path} (${lang}) canonical`);
      for (const hreflang of ["ar", "en", "fr", "x-default"]) {
        assert.ok(html.includes(`hreflang="${hreflang}"`), `${path} (${lang}) needs hreflang=${hreflang}`);
      }
      assert.ok(html.includes('property="og:image"'), `${path} (${lang}) needs og:image`);
      assert.ok(html.includes(`${SITE}/brand/sal-gate-square.png`), `${path} (${lang}) needs the local Arabic share image`);
      assert.ok(html.includes('name="twitter:card" content="summary_large_image"'), `${path} (${lang}) needs a Twitter card`);
      assert.ok(html.includes(`property="og:locale" content="${lang}"`), `${path} (${lang}) needs its own locale`);
      assert.ok(html.includes('name="description" content="'), `${path} (${lang}) needs a manual description`);
      assert.ok(!/قريبًا\s*(?:<|\.|!|$)|coming soon|bientôt disponible/i.test(html), `${path} (${lang}) must not show unfinished work`);
      const types = ldTypes(html);
      for (const type of ["Organization", "WebSite", "SoftwareApplication"]) {
        assert.ok(types.has(type), `${path} (${lang}) needs JSON-LD ${type}`);
      }
      if (path === "/") assert.ok(html.includes("SearchAction"), "home needs WebSite SearchAction");
      if (path === "/glossary") assert.ok(types.has("CollectionPage"), "glossary needs CollectionPage");
      if (path === "/sources") assert.ok(types.has("Dataset"), "sources needs Dataset");
    }
  }
});

test("seo: Arabic guides are complete articles in all three languages", { skip }, async () => {
  for (const path of PAGES.filter((p) => p.startsWith("/guide/"))) {
    const res = await fetch(`${baseUrl}${path}`, { headers: { accept: "text/html" } });
    assert.equal(res.status, 200);
    const html = await res.text();
    const main = html.match(/<article class="sg-guide">([\s\S]*?)<\/article>/);
    assert.ok(main, `${path} needs a real article element`);
    const arabicWords = (main[1].match(/[\u0600-\u06FF]+/g) ?? []).length;
    assert.ok(arabicWords >= 500 && arabicWords <= 800, `${path} Arabic guide has ${arabicWords} words; expected 500-800`);
    assert.ok((main[1].match(/<h2/g) ?? []).length >= 4, `${path} needs real sections`);
    for (const link of ["/glossary", "/sources", "/assistant", "/search", "/research"]) {
      assert.ok(html.includes(`href="${link}"`), `${path} needs an internal link to ${link}`);
    }
    const en = await (await fetch(`${baseUrl}${path}?lang=en`)).text();
    const fr = await (await fetch(`${baseUrl}${path}?lang=fr`)).text();
    assert.ok(en.includes("<article class=\"sg-guide\">"));
    assert.ok(fr.includes("<article class=\"sg-guide\">"));
    assert.ok(!en.includes("قريبًا") && !fr.includes("قريبًا"));
  }
});

test("seo: sitemap, robots and llms files expose the same public surface", { skip }, async () => {
  const sitemap = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
  assert.match(sitemap, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);
  for (const path of PAGES) {
    assert.ok(sitemap.includes(`<loc>${SITE}${path}</loc>`) || sitemap.includes(`<loc>${baseUrl}${path}</loc>`), `sitemap needs ${path}`);
    for (const lang of ["ar", "en", "fr", "x-default"]) {
      assert.ok(sitemap.includes(`hreflang="${lang}"`), `sitemap needs hreflang=${lang}`);
    }
  }
  assert.match(sitemap, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  const robots = await (await fetch(`${baseUrl}/robots.txt`)).text();
  assert.ok(robots.includes(`Sitemap: ${baseUrl}/sitemap.xml`) || robots.includes(`Sitemap: ${SITE}/sitemap.xml`));
  for (const file of ["/llms.txt", "/llms-full.txt"]) {
    const res = await fetch(`${baseUrl}${file}`);
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.ok(body.includes(SITE));
    assert.ok(body.includes("/guide/arabic-research-assistant"));
    assert.ok(body.includes("/glossary"));
    assert.ok(body.includes("SAL Gate"));
  }
});

test("seo: deep guides use prefix paths, mutual hreflang, social cards and home links", { skip }, async () => {
  const home = await (await fetch(`${baseUrl}/`)).text();
  const homeEn = await (await fetch(`${baseUrl}/?lang=en`)).text();
  const homeFr = await (await fetch(`${baseUrl}/?lang=fr`)).text();
  const sitemap = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
  const mapOrigin = sitemap.includes(`<loc>${baseUrl}/</loc>`) ? baseUrl : SITE;
  for (const path of NEW_GUIDES) {
    assert.ok(home.includes(`href="${path}"`), `Arabic home must link to ${path}`);
    assert.ok(homeEn.includes(`href="/en${path}"`), `English home must link to /en${path}`);
    assert.ok(homeFr.includes(`href="/fr${path}"`), `French home must link to /fr${path}`);
    assert.ok(sitemap.includes(`<loc>${mapOrigin}/en${path}</loc>`), `sitemap needs /en${path}`);
    assert.ok(sitemap.includes(`<loc>${mapOrigin}/fr${path}</loc>`), `sitemap needs /fr${path}`);
    for (const lang of ["ar", "en", "fr"]) {
      const res = await fetch(`${baseUrl}${localized(path, lang)}`, { headers: { accept: "text/html" } });
      assert.equal(res.status, 200, `${localized(path, lang)} must render`);
      assert.match(res.headers.get("content-language") ?? "", new RegExp(`^${lang}`), `${path} content-language ${lang}`);
      const html = await res.text();
      assert.ok(html.includes(`<article class="sg-guide">`), `${path} (${lang}) needs a real article`);
      assert.ok(html.includes(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"`), `${path} (${lang}) html lang/dir`);
      for (const [alt, href] of [
        ["ar", `${SITE}${path}`],
        ["en", `${SITE}/en${path}`],
        ["fr", `${SITE}/fr${path}`],
        ["x-default", `${SITE}${path}`]
      ]) {
        one(html, new RegExp(`<link rel="alternate" hreflang="${alt}" href="${escapeRe(href)}">`), `${path} (${lang}) hreflang=${alt}`);
      }
      assert.ok(html.includes(`property="og:title" content="`), `${path} (${lang}) og:title`);
      assert.ok(html.includes(`property="og:description" content="`), `${path} (${lang}) og:description`);
      assert.ok(html.includes(`property="og:url" content="${canonicalFor(path, lang)}"`), `${path} (${lang}) og:url`);
      assert.ok(html.includes('property="og:type" content="article"'), `${path} (${lang}) og:type article`);
      assert.ok(html.includes('name="twitter:title"'), `${path} (${lang}) twitter:title`);
      assert.ok(!/قريبًا\s*(?:<|\.|!|$)|coming soon|bientôt disponible/i.test(html), `${path} (${lang}) must not show unfinished work`);
    }
    const ar = await (await fetch(`${baseUrl}${path}`)).text();
    assert.ok(ar.includes(`<link rel="alternate" hreflang="en" href="${SITE}/en${path}">`), `${path} reciprocal hreflang en`);
    assert.ok(ar.includes(`<link rel="alternate" hreflang="fr" href="${SITE}/fr${path}">`), `${path} reciprocal hreflang fr`);
    for (const link of ["/assistant", "/research", "/glossary", "/library", "/sources", "/nut"]) {
      assert.ok(ar.includes(`href="${link}"`), `${path} must link to ${link}`);
    }
  }
  for (const path of NEW_GUIDES) {
    const xmlAlt = (lang, href) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${mapOrigin}${href}"/>`;
    assert.ok(sitemap.includes(xmlAlt("ar", path)), `sitemap alternate ar for ${path}`);
    assert.ok(sitemap.includes(xmlAlt("en", `/en${path}`)), `sitemap alternate en for ${path}`);
    assert.ok(sitemap.includes(xmlAlt("fr", `/fr${path}`)), `sitemap alternate fr for ${path}`);
    assert.ok(sitemap.includes(xmlAlt("x-default", path)), `sitemap alternate x-default for ${path}`);
  }
});
