// P0 regressions (issues #1, #2, #3):
// - home first load has no empty-state / unpublished text and no raw {q} template;
// - home counters equal /api/stats from the same snapshot;
// - header has four primary links, labels are unified (هيباتيا، اللغات), and
//   the editor sign-in link lives only in the footer.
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

function section(html, startRe, endRe) {
  const m = startRe.exec(html);
  if (!m) return "";
  const rest = html.slice(m.index);
  const end = endRe.exec(rest.slice(m[0].length));
  return end ? rest.slice(0, m[0].length + end.index + end[0].length) : rest;
}

test("p0 #1: home first load hides empty states and starts with search + 4 suggestions", { skip }, async () => {
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  assert.doesNotMatch(home.html, /لا نتائج مطابقة لهذا الاستعلام/, "no empty-result message in initial HTML");
  assert.doesNotMatch(home.html, /لم يُنشر/, "no unpublished-concept message in initial HTML");
  assert.match(home.html, /<div class="pv-zero" id="pv-zero" hidden><\/div>/, "zero block is empty and hidden");
  const desk = section(home.html, /<div class="pv-desk-start"[^>]*>/, /<\/div>/);
  const suggestions = [...desk.matchAll(/data-pv-(?:start\b|example=)/g)];
  assert.equal(suggestions.length, 4, "exactly four ready suggestions");
  assert.doesNotMatch(desk, /<ol|<h3|أو جرّب/, "no extra list or hint in the start block");
  const js = readFileSync(path.join(webDir, "preview.js"), "utf8");
  assert.match(js, /submitted = false;/, "typing resets the submitted flag");
  assert.match(js, /var searched = submitted && q\.value\.trim\(\)\.length >= 2;/, "empty state waits for a real submit");
  assert.match(js, /zero\.hidden = !\(searched && items\.length === 0\);/, "zero block hidden before submit");
});

test("p0 #2: no raw {q} in DOM and home counters equal /api/stats", { skip }, async () => {
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  assert.ok(!home.html.includes("{q}"), "home DOM has no raw {q} template");
  const palette = section(home.html, /<div class="pv-palette-backdrop"/, /<\/div>\s*<\/div>/);
  assert.ok(palette.length > 0, "palette exists");
  assert.ok(!palette.includes("{q}"), "palette has no {q}");
  const appB = readFileSync(path.join(webDir, "app-b.js"), "utf8");
  assert.ok(!appB.includes("{q}"), "palette script builds the label without raw {q}");

  // Other suites rebuild the catalogue snapshot asynchronously. Retry a few
  // times when a rebuild lands between the page request and the API request.
  let declared = {};
  let stats = {};
  let homeHtml = home.html;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const statsRes = await fetch(`${baseUrl}/api/stats`);
    assert.equal(statsRes.status, 200);
    stats = await statsRes.json();
    if (attempt > 0) homeHtml = (await fetchPage("/")).html;
    declared = {};
    for (const m of homeHtml.matchAll(/<dd[^>]*data-stat="([^"]+)"[^>]*>(\d+)<\/dd>/g)) {
      declared[m[1]] = Number(m[2]);
    }
    if (declared.concepts_published === stats.concepts_published
      && declared.relations_approved === stats.relations_approved
      && declared.statements_published === stats.statements_published
      && declared.sources_published === stats.sources_published) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.equal(declared.concepts_published, stats.concepts_published, "concepts counter matches API");
  assert.equal(declared.relations_approved, stats.relations_approved, "relations counter matches API");
  assert.equal(declared.statements_published, stats.statements_published, "statements counter matches API");
  assert.equal(typeof stats.sources_published, "number", "API exposes sources_published");
  assert.equal(declared.sources_published, stats.sources_published, "sources counter matches API");
});

test("p0 #3: header has five primary links including Write, labels are unified, editor link is footer-only", { skip }, async () => {
  for (const pathname of ["/", "/glossary", "/search", "/assistant"]) {
    const page = await fetchPage(pathname);
    assert.equal(page.status, 200, `${pathname} status`);
    const header = section(page.html, /<header class="sg-header">/, /<\/header>/);
    const footer = section(page.html, /<footer class="sg-footer">/, /<\/footer>/);
    const nav = section(header, /<nav class="sg-nav"/, /<\/nav>/);
    const topNav = nav.replace(/<div class="sg-nav-menu"[\s\S]*?<\/div>/g, "");
    const topLinks = [...topNav.matchAll(/<a class="sg-nav-(?:group-)?link" href="([^"]+)"[^>]*>([^<]*)</g)];
    assert.deepEqual(topLinks.map((m) => m[2]), ["البحث", "القاموس", "الاستكشاف", "المصادر", "اكتب"], `${pathname} five header links`);
    assert.match(nav, /data-nav-group="write"[\s\S]*?href="\/write"[\s\S]*?>اكتب</, `${pathname} write editor link in header`);
    assert.ok(!header.includes("دخول المحرر"), `${pathname} no editor link in header`);
    assert.ok(!header.includes('href="/admin/"'), `${pathname} no admin link in header`);
    assert.match(footer, /class="sg-footer-editor" href="\/admin\/">دخول المحرر</, `${pathname} editor link in footer`);
    assert.match(header, /href="\/assistant"[^>]*>\s*(?:<[^>]+>\s*)*هيباتيا</, `${pathname} assistant label is هيباتيا`);
    assert.match(header, /href="\/lingua"[^>]*>\s*(?:<[^>]+>\s*)*اللغات</, `${pathname} languages label is اللغات`);
    assert.ok(!header.includes(">المساعد<"), `${pathname} no old assistant label`);
    assert.ok(!header.includes(">Lingua<"), `${pathname} no old Lingua label`);
  }
  const assistant = await fetchPage("/assistant");
  assert.match(assistant.html, /<title>[^<]*هيباتيا/, "assistant page title uses هيباتيا");
  const lingua = await fetchPage("/lingua");
  assert.match(lingua.html, /<h1[^>]*>اللغات/, "languages page heading uses اللغات");
});
