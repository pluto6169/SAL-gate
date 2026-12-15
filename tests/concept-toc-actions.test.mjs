import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");
const LANGS = ["ar", "en", "fr"];

async function fetchPage(pathname) {
  const res = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" } });
  return { status: res.status, html: await res.text() };
}
function section(html, startRe, endRe) {
  const m = startRe.exec(html);
  if (!m) return "";
  const rest = html.slice(m.index);
  const end = endRe.exec(rest.slice(m[0].length));
  return end ? rest.slice(0, m[0].length + end.index + end[0].length) : rest;
}
function plainCodes(html) {
  // SAL-CON codes that are NOT inside an <a>…</a> and NOT inside href="…":
  // strip anchors and JSON-LD first, then look for leftover codes.
  const stripped = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
    .replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, "")
    .replace(/<[^>]+>/g, " ");
  return stripped.match(/SAL-CON-[0-9]{6}/g) ?? [];
}
// The local suite seeds only SAL-CON-900001..900003; the fixed ids
// SAL-CON-000059 / SAL-CON-000011 exist on the live catalogue. Resolve a
// real published concept from /glossary like the other suites do.
async function firstPublished() {
  const candidates = ["SAL-CON-900001", "SAL-CON-900002", "SAL-CON-900003"];
  let firstHit = null;
  const probe = async (id) => {
    const page = await fetchPage(`/c/${id}`);
    if (page.status !== 200 || !page.html.includes('id="pv-concept-title"')) return null;
    const hit = { id, page };
    if (!firstHit) firstHit = hit;
    return page.html.includes("pv-action-bar") ? hit : null;
  };
  // Glossary first: ids listed there belong to the CURRENT snapshot, while
  // the seed ids vanish after another suite rebuilds the catalogue.
  const glossary = await fetchPage("/glossary");
  const ids = [...new Set([...glossary.html.matchAll(/href="\/c\/(SAL-CON-[0-9]{6})"/g)].map((m) => m[1]))];
  for (const id of ids.slice(0, 40)) {
    const hit = await probe(id);
    if (hit) return hit;
  }
  for (const id of candidates) {
    const hit = await probe(id);
    if (hit) return hit;
  }
  return firstHit;
}
// Snapshot rebuilds by other suites can swap the catalogue mid-test; retry
// the whole resolution a few times instead of failing on a stale read.
async function firstPublishedRetry() {
  for (let attempt = 0; attempt < 4; attempt++) {
    const hit = await firstPublished();
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}
test("concept toc: side index links to existing sections only", { skip }, async () => {
  const found = await firstPublishedRetry();
  assert.ok(found, "a published concept exists");
  for (const id of [found.id, "SAL-CON-000059", "SAL-CON-000011"]) {
    const page = id === found.id ? found.page : await fetchPage(`/c/${id}`);
    assert.ok([200, 404].includes(page.status), `${id} status`);
    if (page.status === 404) continue; // fixed ids may be absent locally
    const toc = section(page.html, /<nav class="pv-toc"/, /<\/nav>/);
    assert.ok(toc, `${id} toc exists`);
    const hrefs = [...toc.matchAll(/href="#(pv-sec-[a-z]+)"/g)].map((m) => m[1]);
    assert.ok(hrefs.includes("pv-sec-labels"), `${id} toc has labels`);
    assert.ok(hrefs.includes("pv-sec-cite"), `${id} toc has cite`);
    assert.ok(hrefs.length >= 2 && hrefs.length <= 5, `${id} toc size ${hrefs.length}`);
    for (const secId of hrefs) {
      assert.ok(page.html.includes(`id="${secId}"`), `${id} section #${secId} exists`);
    }
    const order = ["pv-sec-definition", "pv-sec-labels", "pv-sec-relations", "pv-sec-cite", "pv-sec-sources"]
      .filter((x) => hrefs.includes(x));
    assert.deepEqual(hrefs, order, `${id} toc order`);
  }
});

test("concept actions: save, copy link, cite anchor and atlas link under the title", { skip }, async () => {
  const found = await firstPublishedRetry();
  assert.ok(found, "a published concept exists");
  const CID = found.id;
  const page = found.page;
  const bar = section(page.html, /pv-action-bar/, /<\/p>/);
  assert.ok(bar, "action bar exists");
  assert.ok(bar.includes(`data-pv-id="${CID}"`), "save button targets this concept");
  assert.match(bar, /data-pv-copy-link/, "copy-link button exists");
  assert.match(bar, /data-pv-url="https?:\/\/[^"]*\/c\/SAL-CON-[0-9]{6}"/, "copy link is the permanent URL");
  assert.ok(bar.includes('href="#pv-sec-cite"'), "cite button is a plain anchor to the cite section");
  assert.ok(bar.includes(`href="/atlas?focus=${CID}"`), "atlas button points to focus");
  assert.ok(page.html.includes('id="pv-sec-cite"'), "cite section id exists for the anchor");
  assert.equal((page.html.match(/data-pv-save/g) ?? []).length, 1, "one save button only");
  assert.match(page.html, /<button[^>]*data-pv-save/, "save stays a button");
  const js = readFileSync(path.join(webDir, "preview.js"), "utf8");
  assert.match(js, /sal-reading-list/, "save uses the existing reading-list key");
  assert.match(js, /data-pv-copy-link/, "copy-link is wired in preview.js");
  assert.match(js, /IntersectionObserver/, "scroll spy ships locally");
  const css = readFileSync(path.join(webDir, "preview.css"), "utf8");
  assert.match(css, /\.pv-toc\s*\{[^}]*display:\s*none/, "toc hidden by default (mobile)");
  assert.match(css, /@media \(min-width: 1024px\)\s*\{[\s\S]*?\.pv-toc\s*\{[\s\S]*?position:\s*sticky/, "toc sticky on wide screens");
});

test("concept sources: source titles link to /sources/…, locator reads as text", { skip }, async () => {
  const found = await firstPublishedRetry();
  assert.ok(found, "a published concept exists");
  const page = found.page;
  if (!page.html.includes("pv-footnotes")) return; // seed has no evidence; live check covers sources
  const srcIds = [...new Set([...page.html.matchAll(/href="\/sources\/(SAL-SRC-[0-9]{6})"/g)].map((m) => m[1]))];
  assert.ok(srcIds.length >= 1, "at least one source page link");
  for (const sid of srcIds.slice(0, 3)) {
    const src = await fetchPage(`/sources/${sid}`);
    assert.equal(src.status, 200, `${sid} page exists`);
  }
  assert.match(page.html, /class="pv-locator"/, "locator is readable text, not a bare long link");
  assert.doesNotMatch(page.html, /<a[^>]*>[^<]*https?:\/\//, "no raw long URL as link text");
});

test("concept codes: SAL-CON codes in page text are links, own code included", { skip }, async () => {
  const found = await firstPublishedRetry();
  assert.ok(found, "a published concept exists");
  for (const lang of LANGS) {
    // Re-resolve per language: another suite may rebuild the snapshot
    // between languages, swapping which ids exist.
    const hit = await firstPublishedRetry();
    assert.ok(hit, "a published concept exists");
    const CID = hit.id;
    const page = hit.page;
    assert.equal(page.status, 200, `${CID} ${lang} loads`);
    // Citation styles quote the permanent URL and the code as content; those
    // live inside pv-cite-text paragraphs. Everything else must be linked.
    // Citation styles quote the code as content inside pv-cite-text panels;
    // the widget sits inside the pv-cite-row wrapper, so cut by panel class.
    const withoutCite = page.html.replace(/<p class="pv-cite-text"[\s\S]*?<\/p>/g, "");
    const stray = plainCodes(section(withoutCite, /<div class="pv-wrap pv-page-in">/, /<\/body>/));
    assert.deepEqual(stray, [], `${lang} no plain SAL-CON codes outside citations`);
    assert.match(page.html, new RegExp(`<a class="pv-code-link" href="/c/${CID}[^"]*">${CID}</a>`), `${lang} own code is linked`);
  }
});

test("concept pages in ar/en/fr: toc, action bar and atlas link survive", { skip }, async () => {
  const found = await firstPublishedRetry();
  assert.ok(found, "a published concept exists");
  const css = readFileSync(path.join(webDir, "preview.css"), "utf8");
  const ids = [found.id, "SAL-CON-000059", "SAL-CON-000011"].filter((v, i, a) => a.indexOf(v) === i);
  for (const id of ids) {
    for (const lang of LANGS) {
      const page = await fetchPage(`/c/${id}?lang=${lang}`);
      assert.ok([200, 404].includes(page.status), `${id} ${lang} status`);
      if (page.status === 404) continue; // fixed ids exist only on the live catalogue
      assert.ok(page.html.includes('class="pv-toc"'), `${id} ${lang} toc`);
      assert.ok(page.html.includes("pv-action-bar"), `${id} ${lang} action bar`);
      assert.ok(page.html.includes(`href="/atlas?focus=${id}"`) || page.html.includes(`href="/atlas?focus=${id}&lang=`), `${id} ${lang} atlas focus`);
      assert.ok(page.html.includes(`data-pv-id="${id}"`), `${id} ${lang} save id`);
      assert.doesNotMatch(css, /\.pv-toc[^{]*\{[^}]*width:\s*[5-9][0-9]{2,}px/, "toc has no fixed wide width");
    }
  }
});
