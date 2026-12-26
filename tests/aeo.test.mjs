import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const skip = process.env.SKIP_API_TESTS === "1";
const SITE = "https://sal-gate-api.mohammedtarek882.workers.dev";
const LANGS = ["ar", "en", "fr"];

function localized(basePath, lang) {
  return lang === "ar" ? basePath : `/${lang}${basePath}`;
}

function decodeHtml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'");
}

function visibleText(value) {
  return decodeHtml(value.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

function wordCount(value) {
  return value.split(/\s+/).filter(Boolean).length;
}

function ldNodes(html) {
  const nodes = [];
  for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    const parsed = JSON.parse(match[1]);
    for (const node of Array.isArray(parsed) ? parsed : [parsed]) {
      assert.equal(node["@context"], "https://schema.org", "JSON-LD node has schema.org context");
      nodes.push(node);
    }
  }
  return nodes;
}

function typesOf(nodes) {
  const types = new Set();
  for (const node of nodes) {
    for (const type of Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]]) types.add(type);
  }
  return types;
}

function nodeOf(nodes, type) {
  return nodes.find((node) =>
    Array.isArray(node["@type"]) ? node["@type"].includes(type) : node["@type"] === type
  );
}

function h1Of(html) {
  return visibleText(/<h1>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "");
}

function directOf(html) {
  const inner = /<p[^>]*class="[^"]*\baeo-direct\b[^"]*"[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
  return visibleText(inner.replace(/<strong>[\s\S]*?<\/strong>/g, ""));
}

function assertHreflang(html, basePath) {
  for (const lang of LANGS) {
    const href = `${SITE}${localized(basePath, lang)}`;
    assert.ok(html.includes(`<link rel="alternate" hreflang="${lang}" href="${href}">`), `${basePath} needs hreflang=${lang} ${href}`);
  }
  assert.ok(html.includes(`<link rel="alternate" hreflang="x-default" href="${SITE}${basePath}">`), `${basePath} needs x-default`);
}

test("aeo: about page answers in the first 50 words in all three languages", { skip }, async () => {
  for (const lang of LANGS) {
    const res = await fetch(`${baseUrl}${localized("/about", lang)}`, { headers: { accept: "text/html" } });
    assert.equal(res.status, 200, `/about (${lang}) status`);
    assert.match(res.headers.get("content-language") ?? "", new RegExp(`^${lang}`), `/about (${lang}) content-language`);
    const html = await res.text();
    assert.ok(html.includes(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"`), `/about (${lang}) html lang/dir`);
    assert.ok(html.includes(`<link rel="canonical" href="${SITE}${localized("/about", lang)}">`), `/about (${lang}) canonical`);
    assertHreflang(html, "/about");
    const h1 = h1Of(html);
    assert.ok(h1.length > 5, `/about (${lang}) has an h1`);
    const direct = directOf(html);
    assert.ok(direct.length > 20, `/about (${lang}) has a direct answer`);
    const words = wordCount(direct);
    assert.ok(words <= 50, `/about (${lang}) direct answer must be within the first 50 words (has ${words})`);
    const nodes = ldNodes(html);
    const types = typesOf(nodes);
    for (const type of ["Organization", "WebSite", "WebPage", "BreadcrumbList"]) {
      assert.ok(types.has(type), `/about (${lang}) JSON-LD ${type}`);
    }
    const page = nodeOf(nodes, "WebPage");
    assert.equal(page.inLanguage, lang, `/about (${lang}) WebPage language`);
    assert.equal(page.url, `${SITE}${localized("/about", lang)}`, `/about (${lang}) WebPage url`);
    const crumbs = nodeOf(nodes, "BreadcrumbList");
    assert.equal(crumbs.itemListElement.at(-1).name, h1, `/about (${lang}) breadcrumb ends with h1`);
    assert.ok(!/قريبًا\s*(?:<|\.|!|$)|coming soon|bientôt disponible/i.test(html), `/about (${lang}) no placeholder`);
  }
});

test("aeo: ten public FAQ pages with direct 40-60 word answers, matching FAQPage and sources", { skip }, async () => {
  const indexHtml = await (await fetch(`${baseUrl}/faq`)).text();
  const slugs = [...new Set([...indexHtml.matchAll(/href="\/faq\/([a-z0-9-]+)"/g)].map((m) => m[1]))];
  assert.equal(slugs.length, 10, "FAQ index lists exactly 10 questions");

  for (const lang of LANGS) {
    const idxRes = await fetch(`${baseUrl}${localized("/faq", lang)}`);
    assert.equal(idxRes.status, 200, `/faq (${lang}) status`);
    const idxHtml = await idxRes.text();
    assertHreflang(idxHtml, "/faq");
    const types = typesOf(ldNodes(idxHtml));
    for (const type of ["Organization", "WebSite", "WebPage", "BreadcrumbList"]) {
      assert.ok(types.has(type), `/faq (${lang}) JSON-LD ${type}`);
    }
    for (const slug of slugs) {
      assert.ok(idxHtml.includes(`href="${localized(`/faq/${slug}`, lang)}"`), `/faq (${lang}) links to ${slug}`);
    }
  }

  for (const slug of slugs) {
    const basePath = `/faq/${slug}`;
    for (const lang of LANGS) {
      const res = await fetch(`${baseUrl}${localized(basePath, lang)}`, { headers: { accept: "text/html" } });
      assert.equal(res.status, 200, `${basePath} (${lang}) status`);
      assert.match(res.headers.get("content-language") ?? "", new RegExp(`^${lang}`), `${basePath} (${lang}) content-language`);
      const html = await res.text();
      assert.ok(html.includes(`<link rel="canonical" href="${SITE}${localized(basePath, lang)}">`), `${basePath} (${lang}) canonical`);
      assertHreflang(html, basePath);
      const h1 = h1Of(html);
      const direct = directOf(html);
      const words = wordCount(direct);
      assert.ok(words >= 40 && words <= 60, `${basePath} (${lang}) direct answer has ${words} words; expected 40-60`);
      assert.ok(html.indexOf("aeo-direct") < html.indexOf("sg-guide-section"), `${basePath} (${lang}) direct answer comes first`);
      assert.ok(html.includes('class="source-list"'), `${basePath} (${lang}) lists sources`);
      assert.ok(html.includes('href="/sources/SAL-SRC-'), `${basePath} (${lang}) links a real source record`);
      assert.ok(html.includes(`href="${localized("/concepts/", lang)}SAL-CON-`), `${basePath} (${lang}) links published concepts`);
      assert.ok(!/قريبًا\s*(?:<|\.|!|$)|coming soon|bientôt disponible/i.test(html), `${basePath} (${lang}) no placeholder`);

      const nodes = ldNodes(html);
      const types = typesOf(nodes);
      for (const type of ["Organization", "WebSite", "WebPage", "BreadcrumbList", "FAQPage"]) {
        assert.ok(types.has(type), `${basePath} (${lang}) JSON-LD ${type}`);
      }
      const faq = nodeOf(nodes, "FAQPage");
      assert.equal(faq.inLanguage, lang, `${basePath} (${lang}) FAQPage language`);
      assert.equal(faq.mainEntity.length, 1, `${basePath} (${lang}) one visible question`);
      assert.equal(faq.mainEntity[0].name, h1, `${basePath} (${lang}) FAQ question matches visible h1`);
      assert.equal(faq.mainEntity[0].acceptedAnswer.text, direct, `${basePath} (${lang}) FAQ answer matches visible direct answer`);
      const page = nodeOf(nodes, "WebPage");
      assert.equal(page.inLanguage, lang, `${basePath} (${lang}) WebPage language`);
      const crumbs = nodeOf(nodes, "BreadcrumbList");
      assert.equal(crumbs.itemListElement.at(-1).name, h1, `${basePath} (${lang}) breadcrumb ends with h1`);
    }
  }
});

test("aeo: at least 40 public concept pages have trilingual HTML, DefinedTerm JSON-LD, relations, sources and nearby links", { skip }, async () => {
  const indexHtml = await (await fetch(`${baseUrl}/concepts`)).text();
  const ids = [...new Set([...indexHtml.matchAll(/href="\/concepts\/(SAL-CON-[0-9]{6})"/g)].map((m) => m[1]))].sort();
  assert.ok(ids.length >= 40, `expected at least 40 public concept pages, found ${ids.length}`);

  for (const lang of LANGS) {
    const idxRes = await fetch(`${baseUrl}${localized("/concepts", lang)}`);
    assert.equal(idxRes.status, 200, `/concepts (${lang}) status`);
    const idxHtml = await idxRes.text();
    assertHreflang(idxHtml, "/concepts");
    const types = typesOf(ldNodes(idxHtml));
    for (const type of ["Organization", "WebSite", "WebPage", "BreadcrumbList"]) {
      assert.ok(types.has(type), `/concepts (${lang}) JSON-LD ${type}`);
    }
    for (const id of ids) {
      assert.ok(idxHtml.includes(`href="${localized(`/concepts/${id}`, lang)}"`), `/concepts (${lang}) links ${id}`);
    }
  }

  for (const id of ids) {
    const basePath = `/concepts/${id}`;
    for (const lang of LANGS) {
      const res = await fetch(`${baseUrl}${localized(basePath, lang)}`, { headers: { accept: "text/html" } });
      assert.equal(res.status, 200, `${basePath} (${lang}) status`);
      assert.match(res.headers.get("content-language") ?? "", new RegExp(`^${lang}`), `${basePath} (${lang}) content-language`);
      const html = await res.text();
      assert.ok(html.includes(`<link rel="canonical" href="${SITE}${localized(basePath, lang)}">`), `${basePath} (${lang}) canonical`);
      assertHreflang(html, basePath);
      const h1 = h1Of(html);
      assert.ok(h1.length > 0, `${basePath} (${lang}) h1`);
      const definition = visibleText(/<p class="definition">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "");
      assert.ok(definition.length > 10, `${basePath} (${lang}) visible definition`);
      assert.ok(html.includes('class="relation-list'), `${basePath} (${lang}) relations section`);
      assert.ok(html.includes('href="/c/SAL-CON-') || html.includes(`href="${localized("/concepts/", lang)}SAL-CON-`), `${basePath} (${lang}) relation links`);
      assert.ok(html.includes('class="source-list"'), `${basePath} (${lang}) sources section`);
      assert.ok(html.includes('href="/sources/SAL-SRC-'), `${basePath} (${lang}) source record link`);
      assert.ok(!/قريبًا\s*(?:<|\.|!|$)|coming soon|bientôt disponible/i.test(html), `${basePath} (${lang}) no placeholder`);

      const nodes = ldNodes(html);
      const types = typesOf(nodes);
      for (const type of ["Organization", "WebSite", "WebPage", "BreadcrumbList", "DefinedTerm"]) {
        assert.ok(types.has(type), `${basePath} (${lang}) JSON-LD ${type}`);
      }
      const term = nodeOf(nodes, "DefinedTerm");
      assert.equal(term.termCode, id, `${basePath} (${lang}) DefinedTerm termCode`);
      assert.equal(term.name, h1, `${basePath} (${lang}) DefinedTerm name matches h1`);
      assert.equal(term.description, definition, `${basePath} (${lang}) DefinedTerm description matches visible definition`);
      assert.equal(term.inLanguage, lang, `${basePath} (${lang}) DefinedTerm language`);
      assert.equal(term["@type"], "DefinedTerm", `${basePath} (${lang}) DefinedTerm type`);
      const page = nodeOf(nodes, "WebPage");
      assert.equal(page.inLanguage, lang, `${basePath} (${lang}) WebPage language`);
      assert.equal(page.url, `${SITE}${localized(basePath, lang)}`, `${basePath} (${lang}) WebPage url`);
      assert.ok(page.about && page.about["@id"] === `${SITE}${localized(basePath, lang)}#term`, `${basePath} (${lang}) WebPage about DefinedTerm`);
      const crumbs = nodeOf(nodes, "BreadcrumbList");
      assert.equal(crumbs.itemListElement.at(-1).name, h1, `${basePath} (${lang}) breadcrumb ends with h1`);
    }
  }
});

test("aeo: sitemap includes every new path, robots allows AI bots, and llms.txt lists 20 links and free access", { skip }, async () => {
  const sitemap = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
  const mapOrigin = sitemap.includes(`<loc>${baseUrl}/</loc>`) ? baseUrl : SITE;
  const indexHtml = await (await fetch(`${baseUrl}/concepts`)).text();
  const ids = [...new Set([...indexHtml.matchAll(/href="\/concepts\/(SAL-CON-[0-9]{6})"/g)].map((m) => m[1]))];
  const faqIndex = await (await fetch(`${baseUrl}/faq`)).text();
  const slugs = [...new Set([...faqIndex.matchAll(/href="\/faq\/([a-z0-9-]+)"/g)].map((m) => m[1]))];
  const basePaths = ["/about", "/faq", "/concepts", ...slugs.map((s) => `/faq/${s}`), ...ids.map((id) => `/concepts/${id}`)];
  for (const basePath of basePaths) {
    for (const lang of LANGS) {
      const loc = `${mapOrigin}${localized(basePath, lang)}`;
      assert.ok(sitemap.includes(`<loc>${loc}</loc>`), `sitemap needs ${loc}`);
      assert.ok(sitemap.includes(`hreflang="${lang}" href="${loc}"`), `sitemap alternate ${lang} for ${basePath}`);
    }
    assert.ok(sitemap.includes(`hreflang="x-default" href="${mapOrigin}${basePath}"`), `sitemap x-default for ${basePath}`);
  }

  const robotsRes = await fetch(`${baseUrl}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  const robots = await robotsRes.text();
  for (const bot of ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended", "CCBot"]) {
    assert.ok(robots.includes(`User-agent: ${bot}`), `robots.txt must name ${bot}`);
  }
  assert.ok(robots.includes("Allow: /"), "robots.txt allows crawling");
  assert.ok(robots.includes("Disallow: /admin/"), "robots.txt keeps admin private");
  assert.ok(robots.includes(`Sitemap: ${baseUrl}/sitemap.xml`) || robots.includes(`Sitemap: ${SITE}/sitemap.xml`), "robots.txt has Sitemap");

  const llmsRes = await fetch(`${baseUrl}/llms.txt`);
  assert.equal(llmsRes.status, 200, "llms.txt status");
  const llms = await llmsRes.text();
  assert.ok(llms.includes("SAL Gate"), "llms.txt names SAL Gate");
  assert.ok(llms.includes(SITE), "llms.txt has the site URL");
  assert.ok(llms.includes("مجانية بالكامل"), "llms.txt states the platform is completely free");
  assert.ok(llms.includes("اللغات"), "llms.txt lists languages");
  assert.ok(llms.includes("/guide/arabic-research-assistant") && llms.includes("/glossary"), "llms.txt keeps core links");
  assert.ok(llms.includes("/about") && llms.includes("/concepts") && llms.includes("/faq/"), "llms.txt links the new public pages");
  const topSection = /## أهم 20 رابطًا\n([\s\S]*?)\n## /.exec(llms)?.[1] ?? "";
  const topLinks = topSection.split("\n").filter((line) => line.startsWith("- ["));
  assert.equal(topLinks.length, 20, `llms.txt top links must be 20, found ${topLinks.length}`);
  for (const line of topLinks) assert.match(line, /^- \[[^\]]+\]\([^)]+\)(: | — ).+$/, "each top link has a one-line description");
});
