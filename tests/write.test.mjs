import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import {
  WRITE_MAX_BYTES,
  extractCrossrefWork,
  normalizeDraft,
  sanitizeDraftHtml
} from "../worker/src/lib/write.ts";
import {
  buildCitationReport,
  contentDispositionFor,
  docxFileName,
  formatReference
} from "../worker/src/lib/write-export.ts";

const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const skip = process.env.SKIP_API_TESTS === "1";
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");
const LANGS = ["ar", "en", "fr"];

function localized(basePath, lang) {
  return lang === "ar" ? basePath : `/${lang}${basePath}`;
}

function loadModel() {
  const sandbox = { window: {}, URL, Intl };
  vm.runInNewContext(readFileSync(path.join(webDir, "write-model.js"), "utf8"), sandbox, { filename: "write-model.js" });
  return sandbox.window.SAL_WRITE;
}

function loadHypatia() {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(path.join(webDir, "write-hypatia.js"), "utf8"), sandbox, { filename: "write-hypatia.js" });
  return sandbox.window.SAL_WRITE_HYPATIA;
}

function loadFocus(limits) {
  const sandbox = { window: {} };
  if (limits) sandbox.window.SAL_WRITE_FOCUS_LIMITS = limits;
  vm.runInNewContext(readFileSync(path.join(webDir, "write-focus.js"), "utf8"), sandbox, { filename: "write-focus.js" });
  return sandbox.window.SAL_WRITE_FOCUS;
}

async function call(pathname, { method = "GET", body, cookie, headers: extraHeaders = {}, redirect = "follow" } = {}) {
  const headers = { accept: "application/json", ...extraHeaders };
  if (body !== undefined && !headers["content-type"]) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    redirect,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { status: response.status, data, raw, headers: response.headers };
}

async function fetchPage(pathname, cookie) {
  const headers = { accept: "text/html" };
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${pathname}`, { headers });
  return { status: response.status, html: await response.text(), headers: response.headers };
}

function sessionCookieFrom(headers) {
  const setCookie = headers.get("set-cookie") ?? headers.getSetCookie?.()?.[0] ?? "";
  const match = /sal-session=([^;]+)/.exec(setCookie);
  return match ? `sal-session=${match[1]}` : null;
}

function csrfFromHtml(html) {
  const meta = /<meta name="sal-csrf" content="([^"]+)"/.exec(html);
  if (meta?.[1]) return meta[1];
  const input = /name="csrf_token" value="([^"]+)"/.exec(html);
  return input?.[1] ?? null;
}

async function registerUser(suffix, name = "كاتب اختبار") {
  const email = `write-${suffix}@example.com`;
  const res = await call("/api/auth/register", {
    method: "POST",
    body: { email, display_name: name, password: "secret-password-123" }
  });
  assert.equal(res.status, 201, `register ${email}: ${JSON.stringify(res.data)}`);
  const cookie = sessionCookieFrom(res.headers);
  assert.ok(cookie, "register returns a session cookie");
  const page = await fetchPage("/write", cookie);
  assert.equal(page.status, 200);
  const csrf = csrfFromHtml(page.html);
  assert.ok(csrf, "signed-in /write page exposes the CSRF meta");
  return { email, cookie, csrf };
}

function sampleSource(overrides = {}) {
  return {
    id: "src-a1",
    authors: ["أحمد علي"],
    year: "2021",
    title: "الفهرسة الوصفية في المكتبات الرقمية",
    publisher: "دار المعرفة",
    page: "12",
    url: "",
    doi: "",
    ...overrides
  };
}

test("write model: APA/MLA/BibTeX/Arabic formats, no-author placeholder and alphabetical references", () => {
  const M = loadModel();
  const source = {
    id: "src-a1", authors: ["أحمد علي"], year: "2021",
    title: "الفهرسة الوصفية في المكتبات الرقمية", publisher: "دار المعرفة",
    page: "12", url: "", doi: ""
  };
  const apa = M.formatReference(source, "apa", "ar");
  assert.match(apa, /أحمد علي \(2021\)\. الفهرسة الوصفية في المكتبات الرقمية\. دار المعرفة\./);
  assert.equal(M.formatInText(source, "apa", "ar", "12"), "(أحمد علي، 2021، ص. 12)");
  assert.equal(M.formatInText(source, "apa", "en", "12"), "(أحمد علي, 2021, p. 12)");
  assert.equal(M.formatInText(source, "mla", "en", "12"), "(أحمد علي 12)");
  assert.equal(M.formatInText(source, "arabic", "ar", "12"), "(أحمد علي، 2021، ص 12)");
  assert.match(M.formatInText(source, "bibtex", "ar"), /^\\cite\{/);
  assert.match(M.formatReference(source, "mla", "en"), /"[^"]+\.?"/);
  assert.match(M.formatReference(source, "bibtex", "ar"), /@misc\{/);
  assert.match(M.formatReference(source, "arabic", "en"), /«الفهرسة الوصفية/);

  const anonymous = M.makeSource({ url: "https://example.org/report" }, [], () => "anon01");
  assert.equal(anonymous.ok, true);
  const apaMissing = M.formatReference(anonymous.source, "apa", "ar");
  assert.ok(apaMissing.includes("بلا مؤلف"), "missing author is shown as بلا مؤلف");
  assert.ok(apaMissing.includes("د.ت."), "missing year is not invented");
  assert.ok(apaMissing.includes("بلا عنوان"), "missing title is marked, not invented");
  assert.ok(apaMissing.includes("بلا ناشر"), "missing publisher is marked, not invented");
  assert.ok(apaMissing.includes("https://example.org/report"));
  const bibMissing = M.formatReference(anonymous.source, "bibtex", "en");
  assert.ok(!/year\s*=/.test(bibMissing), "BibTeX omits a year that does not exist");
  assert.ok(/url\s*=\s*\{https:\/\/example\.org\/report\}/.test(bibMissing));

  const byDoi = M.makeSource({ doi: "https://doi.org/10.5555/write.000001", title: "T" }, [], () => "doi01");
  assert.equal(byDoi.ok, true);
  assert.equal(byDoi.source.doi, "10.5555/write.000001");
  assert.equal(byDoi.source.url, "https://doi.org/10.5555/write.000001");
  assert.equal(M.makeSource({ title: "x", url: "javascript:alert(1)" }, [], () => "bad01").ok, false);
  assert.equal(M.makeSource({ title: "x", doi: "not-a-doi" }, [], () => "bad02").ok, false);
  assert.equal(M.makeSource({ authors: ["Only author"], year: "2020" }, [], () => "bad03").ok, false);

  const sorted = M.sortSources([
    { id: "src-z", authors: ["Zayed"], year: "2020", title: "Z" },
    { id: "src-n", authors: [], year: "2019", title: "N" },
    { id: "src-a", authors: ["Ali"], year: "2021", title: "A" }
  ], "en").map((s) => s.id);
  assert.deepEqual(sorted, ["src-a", "src-n", "src-z"], "reference order is alphabetical by author line");
  assert.deepEqual(Array.from(M.uniqueCitedIds('<span data-source-id="src-a"></span><span data-source-id="src-b"></span><span data-source-id="src-a"></span>')), ["src-a", "src-b"]);
});

test("write sanitizer: keeps editor markup and strips scripts, event handlers and unsafe links", () => {
  const dirty = [
    '<h1 onclick="window.x=1">عنوان</h1>',
    '<p>نص <script>alert(1)</script><strong>عريض</strong> <em>مائل</em> <mark>مهم</mark></p>',
    '<a href="javascript:alert(1)">سيء</a>',
    '<a href="/c/SAL-CON-000001">داخلي</a>',
    '<a href="#nope">مرساة</a>',
    '<a href="//evil.example/x">نسبي</a>',
    '<a href="https://example.org/a" onmouseover="alert(2)">رابط</a>',
    '<img src=x onerror="alert(3)">',
    '<blockquote>اقتباس</blockquote><ul><li>عنصر</li></ul><ol><li>مرقم</li></ol>',
    '<span class="w-cite evil" data-source-id="src-abc" data-style="apa" data-page="4" onclick="x">(أحمد، 2021، ص. 4)</span>',
    '<sup class="w-fn-ref" data-fn="1"><a href="#w-fn-1" id="w-fnref-1">1</a></sup>',
    '<section class="w-footnotes" data-w-footnotes=""><h2>الحواشي</h2><ol data-w-fn-list=""><li id="w-fn-1">نص الحاشية</li></ol></section>',
    '<iframe src="https://evil.example"></iframe>'
  ].join("");
  const clean = sanitizeDraftHtml(dirty);
  assert.ok(!/<script/i.test(clean), "no script tag");
  assert.ok(!/onclick|onmouseover|onerror/i.test(clean), "no inline event handlers");
  assert.ok(!/javascript:/i.test(clean), "no javascript: URL");
  assert.ok(!/<img|<iframe/i.test(clean), "no img or iframe");
  assert.ok(clean.includes("<h1>عنوان</h1>"));
  assert.ok(clean.includes("<strong>عريض</strong>"));
  assert.ok(clean.includes("<em>مائل</em>"));
  assert.ok(clean.includes("<mark>مهم</mark>"));
  assert.ok(clean.includes('<a href="https://example.org/a" target="_blank" rel="noopener noreferrer">رابط</a>'));
  assert.ok(clean.includes('<a href="/c/SAL-CON-000001">داخلي</a>'), "internal relative link kept");
  assert.ok(clean.includes('<a href="#nope">مرساة</a>'), "fragment link kept");
  assert.ok(!/evil\.example/.test(clean), "protocol-relative link stripped");
  assert.ok(clean.includes("<blockquote>اقتباس</blockquote>"));
  assert.ok(clean.includes('<span class="w-cite" data-source-id="src-abc" data-style="apa" data-page="4">'));
  assert.ok(clean.includes('<sup class="w-fn-ref" data-fn="1"><a href="#w-fn-1" id="w-fnref-1">1</a></sup>'));
  assert.ok(clean.includes('<section class="w-footnotes" data-w-footnotes="">'));
  assert.ok(clean.includes('<li id="w-fn-1">نص الحاشية</li>'));

  const normalized = normalizeDraft({
    title: "  t  ", docLang: "xx", citationStyle: "bad",
    html: "<p>ok</p><script>x()</script>",
    sources: [{ id: "bad id", authors: "A; B; ; A", url: "ftp://x", doi: "https://doi.org/10.1000/xyz" }, null, "x"]
  });
  assert.ok(normalized);
  assert.equal(normalized.draft.docLang, "ar");
  assert.equal(normalized.draft.citationStyle, "apa");
  assert.equal(normalized.draft.html, "<p>ok</p>");
  assert.equal(normalized.draft.sources.length, 1);
  assert.equal(normalized.draft.sources[0].id, "src-1");
  assert.deepEqual(Array.from(normalized.draft.sources[0].authors), ["A", "B"]);
  assert.equal(normalized.draft.sources[0].url, "");
  assert.equal(normalized.draft.sources[0].doi, "10.1000/xyz");

  const full = extractCrossrefWork({
    message: {
      DOI: "10.5555/write.000001",
      title: ["Metadata Workflows"],
      author: [{ given: "Mona", family: "Hassan" }, { given: "Omar", family: "Saleh" }],
      issued: { "date-parts": [[2023]] },
      publisher: "Library Press",
      "container-title": ["Journal of Library Systems"],
      page: "15-32",
      URL: "https://doi.org/10.5555/write.000001"
    }
  }, "10.5555/write.000001");
  assert.equal(full.title, "Metadata Workflows");
  assert.deepEqual(Array.from(full.authors), ["Mona Hassan", "Omar Saleh"]);
  assert.equal(full.year, "2023");
  assert.equal(full.publisher, "Library Press");
  assert.equal(full.page, "15-32");
  const partial = extractCrossrefWork({ message: { DOI: "10.5555/write.partial", title: ["Title only"] } }, "10.5555/write.partial");
  assert.equal(partial.title, "Title only");
  assert.deepEqual(Array.from(partial.authors), []);
  assert.equal(partial.year, "");
  assert.equal(partial.publisher, "");
  assert.equal(partial.page, "");
  assert.equal(partial.url, "https://doi.org/10.5555/write.partial");
});

test("write pages: /write and /write/terms in three languages are noindex, RTL/LTR and library-driven", { skip }, async () => {
  const expectedDir = { ar: "rtl", en: "ltr", fr: "ltr" };
  for (const lang of LANGS) {
    const writePath = localized("/write", lang);
    const page = await fetchPage(writePath);
    assert.equal(page.status, 200, `${writePath} status`);
    assert.match(page.html, new RegExp(`<html[^>]*lang="${lang}"[^>]*dir="${expectedDir[lang]}"`), `${writePath} html dir`);
    assert.match(page.html, /<meta name="robots" content="noindex, nofollow">/, `${writePath} meta noindex`);
    assert.match(page.headers.get("x-robots-tag") ?? "", /noindex/, `${writePath} header noindex`);
    assert.ok((page.headers.get("cache-control") ?? "").includes("no-store"), `${writePath} no-store`);
    assert.ok(page.html.includes('id="write-editor"'), `${writePath} editor root`);
    assert.match(page.html, /id="write-editor"[^>]*contenteditable="true"[^>]*role="textbox"/, `${writePath} contenteditable textbox`);
    assert.match(page.html, new RegExp(`id="write-editor"[^>]*dir="${expectedDir[lang]}"`), `${writePath} editor direction`);
    for (const cmd of ["p", "h1", "h2", "h3", "ul", "ol", "blockquote", "bold", "italic", "mark", "link", "footnote"]) {
      assert.ok(page.html.includes(`data-cmd="${cmd}"`), `${writePath} toolbar command ${cmd}`);
    }
    for (const field of ["doi", "url", "author", "year", "title", "publisher", "page"]) {
      assert.ok(page.html.includes(`name="${field}"`), `${writePath} source field ${field}`);
    }
    assert.ok(page.html.includes('id="write-fetch-doi"'), `${writePath} Crossref lookup button`);
    assert.ok(page.html.includes('id="write-references"'), `${writePath} automatic reference list`);
    assert.ok(page.html.includes('id="write-delete"'), `${writePath} permanent delete button`);
    assert.ok(page.html.includes('id="write-source-list"'), `${writePath} source library`);
    assert.ok(page.html.includes('href="/write/terms"') || page.html.includes(`href="${localized("/write/terms", lang)}"`), `${writePath} privacy link`);
    assert.ok(page.html.includes('href="/write.css"'), `${writePath} local stylesheet`);
    assert.ok(page.html.includes('src="/write.js"') && page.html.includes('src="/write-model.js"'), `${writePath} local scripts`);
    assert.ok(!/<script[^>]+src="https?:/i.test(page.html), `${writePath} no external script`);
    assert.ok(!/https:\/\/cdn/i.test(page.html), `${writePath} no CDN`);
    const cfgMatch = /<script type="application\/json" id="write-config">([\s\S]*?)<\/script>/.exec(page.html);
    assert.ok(cfgMatch, `${writePath} config block`);
    const cfg = JSON.parse(cfgMatch[1]);
    assert.equal(cfg.lang, lang);
    assert.equal(cfg.docLang, lang);
    assert.equal(cfg.limit, WRITE_MAX_BYTES);
    assert.equal(cfg.signedIn, false);
    assert.ok(cfg.strings && cfg.strings.refsTitle, `${writePath} localized strings`);
    assert.ok(!/id="[^"]*ai[-_ ]?(score|meter)/i.test(page.html), "no AI meter in the editor");

    const termsPath = `${writePath}/terms`;
    const terms = await fetchPage(termsPath);
    assert.equal(terms.status, 200, `${termsPath} status`);
    assert.match(terms.html, new RegExp(`<html[^>]*lang="${lang}"[^>]*dir="${expectedDir[lang]}"`), `${termsPath} html dir`);
    assert.match(terms.html, /<meta name="robots" content="noindex, nofollow">/, `${termsPath} meta noindex`);
    assert.match(terms.headers.get("x-robots-tag") ?? "", /noindex/, `${termsPath} header noindex`);
    assert.ok((terms.headers.get("cache-control") ?? "").includes("no-store"), `${termsPath} no-store`);
    assert.match(terms.html, /<h1>/);
    assert.equal((terms.html.match(/<section class="write-terms"|<article class="write-terms"/) ?? []).length, 1);
    assert.equal((terms.html.match(/<li>/g) ?? []).length >= 4, true, `${termsPath} has the four privacy points`);
    assert.ok(terms.html.includes('href="/write"') || terms.html.includes(`href="${localized("/write", lang)}"`), `${termsPath} back link`);
    assert.ok(!terms.html.includes('id="write-editor"'), `${termsPath} is not an editor`);
  }

  const redirects = [
    ["/write?lang=en", "/en/write"],
    ["/write?lang=fr", "/fr/write"],
    ["/en/write?lang=ar", "/write"],
    ["/fr/write?lang=en", "/en/write"],
    ["/write/terms?lang=en", "/en/write/terms"],
    ["/fr/write/terms?lang=ar", "/write/terms"]
  ];
  for (const [from, to] of redirects) {
    const res = await call(from, { redirect: "manual" });
    assert.equal(res.status, 301, `${from} redirects 301`);
    assert.ok((res.headers.get("location") ?? "").endsWith(to), `${from} -> ${to}`);
  }

  const sitemap = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
  const llms = await (await fetch(`${baseUrl}/llms.txt`)).text();
  const robots = await (await fetch(`${baseUrl}/robots.txt`)).text();
  assert.ok(!/\/write(?:\/|\?|<|\s|$)/.test(sitemap), "editor pages never enter sitemap.xml");
  assert.ok(!/\/write(?:\/|\?|\s|$)/.test(llms), "editor pages never enter llms.txt");
  for (const blocked of ["/write/share/", "/en/write/share/", "/fr/write/share/"]) {
    assert.ok(robots.includes(`Disallow: ${blocked}`), `robots.txt blocks ${blocked}`);
  }
  const robotsWithoutShares = robots
    .split(/\r?\n/)
    .filter((line) => !/^Disallow: \/(?:(?:en|fr)\/)?write\/share\/$/.test(line.trim()))
    .join("\n");
  assert.ok(!/\/write(?:\/|\?|\s|$)/.test(robotsWithoutShares), "editor pages are not advertised in robots.txt except the share disallow lines");
});

test("write draft API: session only, CSRF, sanitized autosave, user isolation, size limit and permanent delete", { skip }, async () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const alice = await registerUser(`${suffix}a`, "أليس");
  const bob = await registerUser(`${suffix}b`, "بوب");

  const anon = await call("/api/write/draft");
  assert.equal(anon.status, 401, "draft API requires a session");
  const initial = await call("/api/write/draft", { cookie: alice.cookie });
  assert.equal(initial.status, 200);
  assert.equal(initial.data.exists, false);
  assert.equal(initial.data.draft.title, "");
  assert.equal(initial.data.limit_bytes, WRITE_MAX_BYTES);
  assert.ok((initial.headers.get("cache-control") ?? "").includes("no-store"));
  const initialHead = await fetch(`${baseUrl}/api/write/draft`, { method: "HEAD", headers: { cookie: alice.cookie } });
  assert.ok([200, 401].includes(initialHead.status));

  const noCsrf = await call("/api/write/draft", {
    method: "PUT", cookie: alice.cookie,
    body: { title: "بدون توكن", docLang: "ar", citationStyle: "apa", html: "", sources: [] }
  });
  assert.equal(noCsrf.status, 403, "PUT requires CSRF");

  const payload = {
    title: "مسودة سرية",
    docLang: "ar",
    citationStyle: "apa",
    html: '<h1>عنوان</h1><p>نص <mark>مهم</mark><script>window.x=1</script></p><span class="w-cite" data-source-id="src-a1" data-style="apa" data-page="12">(أحمد علي، 2021، ص. 12)</span>',
    sources: [sampleSource()]
  };
  const saved = await call("/api/write/draft", {
    method: "PUT", cookie: alice.cookie, headers: { "x-csrf-token": alice.csrf }, body: payload
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.saved, true);
  assert.equal(saved.data.exists, true);
  assert.ok(saved.data.size_bytes > 0 && saved.data.size_bytes <= WRITE_MAX_BYTES);
  assert.ok(!/<script/i.test(saved.data.draft.html), "server strips scripts");
  assert.ok(saved.data.draft.html.includes("<mark>مهم</mark>"));
  assert.equal(saved.data.draft.sources.length, 1);
  assert.equal(saved.data.draft.sources[0].id, "src-a1");
  assert.equal(saved.data.draft.sources[0].authors[0], "أحمد علي");

  const loaded = await call("/api/write/draft", { cookie: alice.cookie });
  assert.equal(loaded.status, 200);
  assert.equal(loaded.data.exists, true);
  assert.equal(loaded.data.draft.title, "مسودة سرية");
  assert.ok(loaded.data.draft.html.includes('class="w-cite"'));
  assert.equal(loaded.data.draft.sources[0].page, "12");
  assert.ok((loaded.headers.get("cache-control") ?? "").includes("no-store"));

  const bobLoad = await call("/api/write/draft", { cookie: bob.cookie });
  assert.equal(bobLoad.status, 200);
  assert.equal(bobLoad.data.exists, false, "another user cannot see Alice's draft");

  const updated = await call("/api/write/draft", {
    method: "PUT", cookie: alice.cookie, headers: { "x-csrf-token": alice.csrf },
    body: { ...payload, title: "عنوان محدث", citationStyle: "mla" }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.draft.title, "عنوان محدث");
  assert.equal(updated.data.draft.citationStyle, "mla");

  const tooBigHtml = `<p>${"a".repeat(WRITE_MAX_BYTES + 1000)}</p>`;
  const tooBig = await call("/api/write/draft", {
    method: "PUT", cookie: alice.cookie, headers: { "x-csrf-token": alice.csrf },
    body: { title: "كبير", docLang: "ar", citationStyle: "apa", html: tooBigHtml, sources: [] }
  });
  assert.equal(tooBig.status, 413, "oversized draft is rejected");
  assert.equal(tooBig.data.error.code, "draft_too_large");
  const afterBig = await call("/api/write/draft", { cookie: alice.cookie });
  assert.equal(afterBig.data.draft.title, "عنوان محدث", "failed oversized save does not overwrite the draft");

  const deleteNoCsrf = await call("/api/write/draft", { method: "DELETE", cookie: alice.cookie, body: {} });
  assert.equal(deleteNoCsrf.status, 403);
  const deleted = await call("/api/write/draft", {
    method: "DELETE", cookie: alice.cookie, headers: { "x-csrf-token": alice.csrf }, body: {}
  });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.deleted, true);
  const afterDelete = await call("/api/write/draft", { cookie: alice.cookie });
  assert.equal(afterDelete.data.exists, false);
  assert.equal(afterDelete.data.draft.html, "");

  const marker = `PRIVATE-DRAFT-${suffix}`;
  const savedMarker = await call("/api/write/draft", {
    method: "PUT", cookie: bob.cookie, headers: { "x-csrf-token": bob.csrf },
    body: { ...payload, title: marker, html: `<p>${marker}</p>`, sources: [] }
  });
  assert.equal(savedMarker.status, 200);
  for (const publicPath of ["/sitemap.xml", "/llms.txt", "/robots.txt"]) {
    const text = await (await fetch(`${baseUrl}${publicPath}`)).text();
    assert.ok(!text.includes(marker), `${publicPath} never contains draft content`);
    const publicText = publicPath === "/robots.txt"
      ? text.split(/\r?\n/).filter((line) => !/^Disallow: \/(?:(?:en|fr)\/)?write\/share\/$/.test(line.trim())).join("\n")
      : text;
    assert.ok(!/\/write(?:\/|\?|<|\s|$)/.test(publicText), `${publicPath} never advertises /write outside the required share disallow lines`);
  }
});

test("write Crossref API: session + CSRF, confirmed fields only, missing fields stay empty", { skip }, async () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const user = await registerUser(`${suffix}c`, "باحث");
  const anon = await call("/api/write/crossref", { method: "POST", body: { doi: "10.5555/write.000001" } });
  assert.equal(anon.status, 401);
  const noCsrf = await call("/api/write/crossref", { method: "POST", cookie: user.cookie, body: { doi: "10.5555/write.000001" } });
  assert.equal(noCsrf.status, 403);
  const bad = await call("/api/write/crossref", {
    method: "POST", cookie: user.cookie, headers: { "x-csrf-token": user.csrf }, body: { doi: "not-a-doi" }
  });
  assert.equal(bad.status, 400);
  assert.equal(bad.data.error.code, "invalid_doi");

  const full = await call("/api/write/crossref", {
    method: "POST", cookie: user.cookie, headers: { "x-csrf-token": user.csrf },
    body: { doi: "https://doi.org/10.5555/write.000001" }
  });
  assert.equal(full.status, 200, JSON.stringify(full.data));
  assert.equal(full.data.found, true);
  assert.equal(full.data.source.doi, "10.5555/write.000001");
  assert.equal(full.data.source.title, "Metadata Workflows in Academic Libraries: Test Fixture");
  assert.deepEqual(Array.from(full.data.source.authors), ["Mona Hassan", "Omar Saleh"]);
  assert.equal(full.data.source.year, "2023");
  assert.equal(full.data.source.publisher, "Library Press");
  assert.equal(full.data.source.page, "15-32");
  assert.equal(full.data.source.url, "https://doi.org/10.5555/write.000001");

  const partial = await call("/api/write/crossref", {
    method: "POST", cookie: user.cookie, headers: { "x-csrf-token": user.csrf },
    body: { doi: "10.5555/write.partial" }
  });
  assert.equal(partial.status, 200);
  assert.equal(partial.data.found, true);
  assert.equal(partial.data.source.title, "Unconfirmed Author Study: Test Fixture");
  assert.deepEqual(Array.from(partial.data.source.authors), [], "unconfirmed author stays empty");
  assert.equal(partial.data.source.year, "", "unconfirmed year stays empty");
  assert.equal(partial.data.source.publisher, "", "unconfirmed publisher stays empty");
  assert.equal(partial.data.source.page, "", "unconfirmed page stays empty");
  assert.equal(partial.data.source.url, "https://doi.org/10.5555/write.partial");

  const unknown = await call("/api/write/crossref", {
    method: "POST", cookie: user.cookie, headers: { "x-csrf-token": user.csrf },
    body: { doi: "10.5555/write.unknown" }
  });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.data.found, false);
  assert.equal(unknown.data.source.title, "");
  assert.deepEqual(Array.from(unknown.data.source.authors), []);
  assert.equal(unknown.data.source.year, "");
  assert.equal(unknown.data.source.publisher, "");
  assert.equal(unknown.data.source.page, "");
  assert.equal(unknown.data.source.url, "https://doi.org/10.5555/write.unknown");
});

// ---------- piece 2: citation report + Word export ---------------------------

function readZipStore(buf) {
  const files = {};
  let pos = 0;
  while (pos + 30 <= buf.length && buf.readUInt32LE(pos) === 0x04034b50) {
    const flags = buf.readUInt16LE(pos + 6);
    const method = buf.readUInt16LE(pos + 8);
    const size = buf.readUInt32LE(pos + 18);
    const nameLen = buf.readUInt16LE(pos + 26);
    const extraLen = buf.readUInt16LE(pos + 28);
    assert.equal(method, 0, "docx entries use STORE compression");
    assert.ok(flags & 0x0800, "docx entries set UTF-8 flag");
    const name = buf.subarray(pos + 30, pos + 30 + nameLen).toString("utf8");
    const start = pos + 30 + nameLen + extraLen;
    files[name] = buf.subarray(start, start + size).toString("utf8");
    pos = start + size;
  }
  return files;
}

function assertXmlWellFormed(xml, label) {
  const stack = [];
  const tokenRe = /<[^>]+>/g;
  let match;
  while ((match = tokenRe.exec(xml))) {
    const token = match[0];
    if (token.startsWith("<?") || token.startsWith("<!")) continue;
    const inner = token.slice(1, -1).trim();
    const closing = inner.startsWith("/");
    const selfClosing = inner.endsWith("/");
    const name = (closing ? inner.slice(1) : inner).split(/\s+/)[0];
    assert.ok(name, `${label}: empty XML tag`);
    if (closing) {
      const open = stack.pop();
      assert.equal(open, name, `${label}: mismatched closing tag </${name}> (open ${open})`);
    } else if (!selfClosing) {
      stack.push(name);
    }
  }
  assert.equal(stack.length, 0, `${label}: unclosed tags ${stack.join(",")}`);
}

test("write citation report: marked quotes only, per-source table, 20% and 100-word warnings", () => {
  const M = loadModel();
  const sourceA = sampleSource({ id: "src-a1", authors: ["أحمد علي"], year: "2021", title: "الفهرسة الوصفية" });
  const sourceB = sampleSource({
    id: "src-b2",
    authors: ["سارة محمد"],
    year: "2020",
    title: "إدارة المعرفة",
    publisher: "دار النشر",
    page: "4"
  });
  const longQuote = Array.from({ length: 105 }, (_, i) => `كلمة${i + 1}`).join(" ");
  const html = `<h1>عنوان</h1><p>مقدمة قصيرة</p>`
    + `<p><span class="w-quote" id="wq-q1" data-quote-id="q1" data-source-id="src-a1" data-page="12">${longQuote}</span>`
    + `<span class="w-cite" data-source-id="src-a1" data-style="apa" data-page="12">(أحمد علي، 2021، ص. 12)</span></p>`
    + `<p><span class="w-quote" id="wq-q2" data-quote-id="q2" data-source-id="src-b2" data-page="4">خمس كلمات مقتبسة هنا</span></p>`
    + `<p>خاتمة قصيرة</p>`
    + `<section class="w-footnotes" data-w-footnotes=""><h2>الحواشي</h2><ol data-w-fn-list=""><li id="w-fn-1">حاشية لا تدخل في عدد الكلمات</li></ol></section>`;
  const report = buildCitationReport({ html, sources: [sourceA, sourceB], docLang: "ar" });
  assert.equal(report.totalWords, 114, "body words exclude citations, footnotes and quote markers");
  assert.equal(report.quoteWords, 109);
  assert.equal(report.quotePercent, 95.6);
  assert.equal(report.segments.length, 2);
  assert.equal(report.longest.quoteId, "q1");
  assert.equal(report.longest.words, 105);
  assert.equal(report.sources.length, 2);
  const rowA = report.sources.find((row) => row.sourceId === "src-a1");
  const rowB = report.sources.find((row) => row.sourceId === "src-b2");
  assert.deepEqual(JSON.parse(JSON.stringify(rowA)), {
    sourceId: "src-a1", label: "أحمد علي (2021)", quoteCount: 1, words: 105, percent: 92.1, pages: ["12"]
  });
  assert.deepEqual(JSON.parse(JSON.stringify(rowB)), {
    sourceId: "src-b2", label: "سارة محمد (2020)", quoteCount: 1, words: 4, percent: 3.5, pages: ["4"]
  });
  assert.deepEqual(report.warnings.map((w) => w.code), ["overall_ratio", "long_quote"]);
  assert.equal(report.warnings[0].percent, 95.6);
  assert.equal(report.warnings[1].words, 105);
  assert.equal(report.warnings[1].anchor, "q_q1");
  assert.deepEqual(JSON.parse(JSON.stringify(report.thresholds)), { percent: 20, words: 100 });

  // Client model must produce the same numbers as the worker.
  const client = M.buildCitationReport({
    totalWords: 114,
    sources: [sourceA, sourceB],
    lang: "ar",
    segments: [
      { quoteId: "q1", sourceId: "src-a1", page: "12", text: longQuote },
      { quoteId: "q2", sourceId: "src-b2", page: "4", text: "خمس كلمات مقتبسة هنا" }
    ]
  });
  assert.deepEqual(JSON.parse(JSON.stringify(client)), JSON.parse(JSON.stringify(report)), "client and worker reports match");

  // Exact thresholds do not warn; 20% and 100 words are the limit.
  const edge = buildCitationReport({
    html: `<p>${Array.from({ length: 100 }, () => "كلمة").join(" ")}</p>`,
    sources: [sourceA],
    docLang: "ar"
  });
  assert.equal(edge.totalWords, 100);
  assert.equal(edge.quotePercent, 0);
  assert.equal(edge.warnings.length, 0);
  const borderline = M.buildCitationReport({
    totalWords: 100,
    sources: [sourceA],
    lang: "ar",
    segments: [{ quoteId: "q1", sourceId: "src-a1", page: "1", text: Array.from({ length: 20 }, () => "word").join(" ") }]
  });
  assert.equal(borderline.quotePercent, 20);
  assert.equal(borderline.warnings.length, 0, "exactly 20% is allowed");
  const longEdge = buildCitationReport({
    html: `<p>${Array.from({ length: 100 }, () => "word").join(" ")}</p><p><span class="w-quote" data-quote-id="q9" data-source-id="src-a1">${Array.from({ length: 101 }, () => "word").join(" ")}</span></p>`,
    sources: [sourceA],
    docLang: "en"
  });
  assert.equal(longEdge.quotePercent, 50.2);
  assert.deepEqual(longEdge.warnings.map((w) => w.code), ["overall_ratio", "long_quote"]);
  assert.ok(!buildCitationReport({
    html: `<p>${Array.from({ length: 100 }, () => "word").join(" ")}</p><p><span class="w-quote" data-quote-id="q9" data-source-id="src-a1">${Array.from({ length: 100 }, () => "word").join(" ")}</span></p>`,
    sources: [sourceA],
    docLang: "en"
  }).warnings.some((w) => w.code === "long_quote"), "exactly 100 words is allowed");

  // Worker reference formatting matches the editor model in all styles.
  for (const style of ["apa", "mla", "bibtex", "arabic"]) {
    assert.equal(formatReference(sourceA, style, "ar"), M.formatReference(sourceA, style, "ar"), `reference parity ${style}`);
  }
});

test("write pages expose Word export, optional report checkbox and citation report in three languages", { skip }, async () => {
  for (const lang of LANGS) {
    const writePath = localized("/write", lang);
    const page = await fetchPage(writePath);
    assert.equal(page.status, 200);
    for (const id of ["write-export", "write-export-docx", "write-include-report", "write-export-status", "write-quote-report", "write-report-body"]) {
      assert.ok(page.html.includes(`id="${id}"`), `${writePath} has ${id}`);
    }
    assert.match(page.html, /id="write-include-report" type="checkbox" checked/, `${writePath} report checkbox is optional and checked`);
    assert.ok(page.html.includes('id="write-quote-report"') && /data-write-report/.test(page.html), `${writePath} report section`);
    const cfgMatch = /<script type="application\/json" id="write-config">([\s\S]*?)<\/script>/.exec(page.html);
    const cfg = JSON.parse(cfgMatch[1]);
    for (const key of ["markQuote", "reportDisclaimer", "reportTitle", "reportWarningOverall", "reportWarningLong", "reportJump", "exportButton", "exportIncludeReport", "exportError"]) {
      assert.ok(typeof cfg.strings[key] === "string" && cfg.strings[key].length > 0, `${writePath} string ${key}`);
    }
    assert.ok(page.html.includes(cfg.strings.reportDisclaimer.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")), `${writePath} disclaimer is in the page`);
    assert.ok(!/<script[^>]+src="https?:/i.test(page.html), `${writePath} still has no external scripts/CDN`);
  }
});
test("write Word export: valid OOXML .docx with styles, lists, footnotes, TOC, RTL, references, report and filename", { skip }, async () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const sourceA = sampleSource({ id: "src-a1", authors: ["أحمد علي"], year: "2021", title: "الفهرسة الوصفية", page: "12" });
  const sourceB = sampleSource({
    id: "src-b2",
    authors: ["سارة محمد"],
    year: "2020",
    title: "إدارة المعرفة",
    publisher: "دار النشر",
    page: "4"
  });
  const longQuote = Array.from({ length: 105 }, (_, i) => `كلمة${i + 1}`).join(" ");
  const html = `<h1>عنوان رئيسي</h1>`
    + `<p>مقدمة مع <strong>عريض</strong> و<em>مائل</em> و<mark>تمييز</mark> و<a href="https://example.org/ref">رابط خارجي</a>.<sup class="w-fn-ref" data-fn="1"><a href="#w-fn-1" id="w-fnref-1">1</a></sup></p>`
    + `<h2>عنوان فرعي</h2><h3>عنوان ثالث</h3>`
    + `<blockquote>اقتباس حرفي قصير</blockquote>`
    + `<ul><li>عنصر أول</li><li>عنصر ثاني</li></ul>`
    + `<ol><li>خطوة أولى</li><li>خطوة ثانية</li></ol>`
    + `<p>نص مقتبس: <span class="w-quote" id="wq-q1" data-quote-id="q1" data-source-id="src-a1" data-page="12">${longQuote}</span>`
    + `<span class="w-cite" data-source-id="src-a1" data-style="apa" data-page="12">(أحمد علي، 2021، ص. 12)</span> واقتباس آخر `
    + `<span class="w-cite" data-source-id="src-b2" data-style="apa" data-page="4">(سارة محمد، 2020، ص. 4)</span>.</p>`
    + `<p>English paragraph inside the Arabic draft.</p>`
    + `<p><script>alert("xss")</script>نص بعد سكربت محذوف</p>`
    + `<section class="w-footnotes" data-w-footnotes=""><h2>الحواشي</h2><ol data-w-fn-list=""><li id="w-fn-1">نص الحاشية الأولى</li></ol></section>`;
  const title = `مسودة البحث النهائي ${suffix}`;
  const payload = { title, docLang: "ar", citationStyle: "apa", html, sources: [sourceB, sourceA], includeReport: true };

  const res = await fetch(`${baseUrl}/api/write/export`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
    body: JSON.stringify(payload)
  });
  assert.equal(res.status, 200, "guest export is stateless and works without a session");
  assert.equal(res.headers.get("content-type"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  assert.ok((res.headers.get("cache-control") ?? "").includes("no-store"), "export is not cached");
  assert.match(res.headers.get("x-robots-tag") ?? "", /noindex/);
  const cd = res.headers.get("content-disposition") ?? "";
  assert.ok(cd.includes('filename="SAL-Gate-research-draft.docx"'), "ASCII filename fallback");
  assert.ok(cd.includes(`filename*=UTF-8''${encodeURIComponent(`${title}.docx`)}`), "filename comes from the draft title");
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.equal(Number(res.headers.get("content-length")), bytes.length);
  assert.equal(bytes.subarray(0, 4).toString("hex"), "504b0304", "PK zip signature");

  const files = readZipStore(bytes);
  for (const name of ["[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "docProps/app.xml", "word/document.xml", "word/styles.xml", "word/settings.xml", "word/numbering.xml", "word/footnotes.xml", "word/_rels/document.xml.rels"]) {
    assert.ok(files[name], `docx has ${name}`);
    assertXmlWellFormed(files[name], name);
  }
  const doc = files["word/document.xml"];
  const styles = files["word/styles.xml"];
  const numbering = files["word/numbering.xml"];
  const footnotes = files["word/footnotes.xml"];
  const rels = files["word/_rels/document.xml.rels"];
  const settings = files["word/settings.xml"];

  // TOC field at the top, followed by a page break.
  assert.ok(doc.includes('TOC \\o "1-3" \\h \\z \\u'), "TOC field");
  assert.ok(doc.includes('<w:fldChar w:fldCharType="begin" w:dirty="true"/>'), "TOC asks Word to update");
  assert.ok(settings.includes('<w:updateFields w:val="true"/>'), "fields update on open");
  assert.ok(doc.indexOf("جدول المحتويات") < doc.indexOf("عنوان رئيسي"), "TOC is before the body");

  // Styles and preserved blocks.
  for (const level of [1, 2, 3]) {
    assert.ok(styles.includes(`w:styleId="Heading${level}"`), `Heading${level} style defined`);
    assert.ok(styles.includes(`w:val="heading ${level}"`), `built-in Heading${level} name`);
    assert.ok(doc.includes(`<w:pStyle w:val="Heading${level}"/>`), `document uses Heading${level}`);
  }
  assert.ok(styles.includes('w:outlineLvl w:val="0"') && styles.includes('w:outlineLvl w:val="2"'), "heading outline levels");
  assert.ok(doc.includes('<w:pStyle w:val="Quote"/>'), "blockquote preserved");
  assert.ok(doc.includes('<w:numId w:val="1"/>'), "bulleted list uses numbering");
  assert.ok(doc.includes('<w:numId w:val="2"/>'), "numbered list uses numbering");
  assert.ok(numbering.includes('w:numFmt w:val="bullet"') && numbering.includes('w:numFmt w:val="decimal"'), "numbering definitions");
  assert.ok(doc.includes('<w:highlight w:val="yellow"/>'), "highlight preserved");
  assert.ok(doc.includes("<w:b/>") && doc.includes("<w:i/>"), "bold and italic preserved");
  assert.ok(doc.includes("<w:hyperlink") && rels.includes('Target="https://example.org/ref"') && rels.includes('TargetMode="External"'), "external link preserved as hyperlink relationship");
  assert.ok(doc.includes('<w:bookmarkStart w:id="') && doc.includes('w:name="q_q1"'), "marked quote has a bookmark");
  assert.ok(styles.includes('w:ascii="Arial"') && styles.includes('w:cs="Arial"'), "Arial is set for Arabic/complex script in styles");
  assert.ok(doc.includes('w:cs="Arial"'), "runs declare the complex-script font");

  // Real Word footnotes.
  assert.ok(doc.includes('<w:footnoteReference w:id="1"/>'), "footnote marker in document");
  assert.ok(footnotes.includes('<w:footnote w:id="1">') && footnotes.includes("نص الحاشية الأولى"), "real Word footnote content");
  assert.ok(footnotes.includes('w:type="separator"') && footnotes.includes('w:type="continuationSeparator"'), "footnote separators");

  // Arabic RTL, English paragraph LTR.
  assert.ok(doc.includes("<w:bidi/>") && doc.includes("<w:rtl/>") && doc.includes("<w:cs/>"), "Arabic paragraphs and runs carry bidi/rtl/cs");
  const englishParagraph = /<w:p>(?:(?!<\/w:p>)[\s\S])*English paragraph inside the Arabic draft\.[\s\S]*?<\/w:p>/.exec(doc);
  assert.ok(englishParagraph, "English paragraph exists");
  assert.ok(!englishParagraph[0].includes("<w:bidi/>"), "English paragraph stays LTR");

  // References are alphabetical by author (أحمد before سارة).
  assert.ok(doc.includes("قائمة المراجع"), "references heading");
  const refStart = doc.indexOf("قائمة المراجع");
  const refSection = doc.slice(refStart);
  assert.ok(refSection.includes("أحمد علي") && refSection.includes("سارة محمد"), "references contain cited sources");
  assert.ok(refSection.indexOf("أحمد علي") < refSection.indexOf("سارة محمد"), "references are alphabetical");
  assert.ok(!doc.includes("alert(") && !doc.includes("<script"), "scripts are stripped from the exported docx");

  // Optional citation report page with table, disclaimer, warnings and internal link.
  assert.ok(doc.includes("تقرير الاقتباس"), "report page title");
  assert.ok(doc.includes("النسب دي مبنية على المقاطع اللي المستخدم وسمها كمقتبسة، مش كشف سرقة آلي."), "report disclaimer");
  assert.ok(doc.includes("<w:tbl>") && doc.includes("<w:bidiVisual/>"), "RTL source table");
  for (const heading of ["المصدر", "عدد الاقتباسات", "عدد الكلمات", "النسبة", "الصفحات المستخدمة"]) {
    assert.ok(doc.includes(heading), `report table heading ${heading}`);
  }
  assert.ok(doc.includes("أعلى من الحد المعقول (20%)"), "overall ratio warning");
  assert.ok(doc.includes("أعلى من 100 كلمة"), "long quote warning");
  assert.ok(doc.includes('w:anchor="q_q1"'), "internal hyperlink to the long quote bookmark");

  // Optional page can be left out; English-only drafts stay LTR.
  const enHtml = `<h1>English Heading</h1><p>Plain English text with <strong>bold</strong> and <a href="https://example.org/x">a link</a>.</p>`
    + `<p><span class="w-quote" data-quote-id="q7" data-source-id="src-e1" data-page="3">A short quoted English passage.</span></p>`;
  const enPayload = {
    title: "English Research",
    docLang: "en",
    citationStyle: "apa",
    html: enHtml,
    sources: [{ id: "src-e1", authors: ["Zainab Hassan"], year: "2019", title: "Library Systems", publisher: "SAL Press", page: "3", url: "", doi: "" }],
    includeReport: false
  };
  const enRes = await fetch(`${baseUrl}/api/write/export`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(enPayload)
  });
  assert.equal(enRes.status, 200);
  const enFiles = readZipStore(Buffer.from(await enRes.arrayBuffer()));
  const enDoc = enFiles["word/document.xml"];
  assertXmlWellFormed(enDoc, "English document.xml");
  assert.ok(enDoc.includes("References"), "English references heading");
  assert.ok(!enDoc.includes("Citation report"), "report page is optional");
  assert.ok(!enDoc.includes("تقرير الاقتباس"), "report page omitted when unchecked");
  assert.ok(!enDoc.includes("<w:tbl>"), "no report table when unchecked");
  assert.ok(!enDoc.includes("<w:bidi/>") && !enDoc.includes("<w:rtl/>"), "English document stays LTR");
  assert.ok(enDoc.includes('<w:jc w:val="left"/>'), "English paragraphs align left");
  assert.ok(docxFileName("  مسودة: البحث/النهائي  ") === "مسودة البحث النهائي.docx", "filename sanitizer");
  assert.ok(contentDispositionFor("").includes('filename="SAL-Gate-research-draft.docx"'), "empty title fallback");

  const bad = await call("/api/write/export", { method: "POST", body: [] });
  assert.equal(bad.status, 400);
  const wrongMethod = await call("/api/write/export");
  assert.equal(wrongMethod.status, 405);
  const tooBig = await call("/api/write/export", { method: "POST", body: { title: "x", html: `<p>${"a".repeat(WRITE_MAX_BYTES + 20000)}</p>` } });
  assert.equal(tooBig.status, 413);
});

// ---- piece 3: deterministic Hypatia suggestions (rules only, no model) ----

test("write Hypatia rules: empty draft, long paragraph, sources, quotes, conclusion, duplicates, balance and accept/reject", () => {
  const H = loadHypatia();
  const srcA = sampleSource({ id: "src-a1", authors: ["أحمد علي"], year: "2021", title: "الفهرسة الوصفية" });
  const srcB = sampleSource({ id: "src-b2", authors: ["سارة محمد"], year: "2020", title: "إدارة المعرفة", publisher: "دار النشر", page: "4" });
  const words = (stem, n) => Array.from({ length: n }, (_, i) => `${stem}${i + 1}`).join(" ");
  const byRule = (result, rule) => result.suggestions.filter((s) => s.rule === rule);

  // Empty draft: no invented suggestions.
  const emptyAr = H.buildHypatiaSuggestions({ lang: "ar", html: "", sources: [] });
  assert.equal(emptyAr.suggestions.length, 0, "empty Arabic draft has no suggestions");
  assert.equal(emptyAr.outline.length, 0);
  assert.equal(H.buildHypatiaSuggestions({ lang: "en", html: "<p>  </p>", sources: [] }).suggestions.length, 0, "blank paragraph is empty");

  // Missing intro and conclusion in all three languages, localized.
  const simple = `<h2>Body section</h2><p>${words("word", 12)}</p>`;
  const enMissing = H.buildHypatiaSuggestions({ lang: "en", html: simple, sources: [] });
  const enIntro = byRule(enMissing, "missing_intro")[0];
  const enConclusion = byRule(enMissing, "missing_conclusion")[0];
  assert.ok(enIntro && enConclusion, "English missing intro and conclusion");
  assert.match(enIntro.title, /introduction/i);
  assert.match(enConclusion.title, /conclusion/i);
  assert.match(enConclusion.reason, /14/);
  const frMissing = H.buildHypatiaSuggestions({ lang: "fr", html: `<h2>Section</h2><p>${words("mot", 12)}</p>`, sources: [] });
  assert.match(byRule(frMissing, "missing_intro")[0].title, /introduction/i);
  assert.match(byRule(frMissing, "missing_conclusion")[0].title, /conclusion/i);
  assert.equal(enMissing.outline.length, 1);
  assert.equal(enMissing.outline[0].text, "Body section");
  assert.equal(enMissing.outline[0].words, 12);

  // Missing conclusion accept inserts the localized heading at the end.
  const missingAccept = H.applyHypatiaAccept(simple, enConclusion);
  assert.match(missingAccept, /<h2>Conclusion<\/h2><p><\/p>$/);

  // Long paragraph: actual word count in the card and a real split on accept.
  const longHtml = `<h2>المقدمة</h2><p>${words("كلمة", 125)}</p><h2>الخاتمة</h2><p>${words("خاتمة", 22)}</p>`;
  const longResult = H.buildHypatiaSuggestions({ lang: "ar", html: longHtml, sources: [srcA] });
  const longCard = byRule(longResult, "long_paragraph")[0];
  assert.ok(longCard, "long paragraph rule fires");
  assert.ok(longCard.title.includes("125") && longCard.title.includes("120"), "card shows the actual count and limit");
  assert.ok(longCard.reason.includes("125"));
  const longAccepted = H.applyHypatiaAccept(longHtml, longCard);
  assert.equal((longAccepted.match(/<p>/g) || []).length, 3, "long paragraph is split into two paragraphs");
  assert.equal(H.parseDraft(longAccepted).blocks.filter((b) => b.type !== "footnotes").reduce((n, b) => n + b.words, 0), 149, "split keeps every word including headings");

  // Unused sources: count and first actual source, accept inserts a citation at the end.
  const docWithSources = `<h2>المقدمة</h2><p>${words("نص", 12)}</p><h2>الخاتمة</h2><p>${words("خلاصة", 22)}</p>`;
  const unusedResult = H.buildHypatiaSuggestions({ lang: "ar", html: docWithSources, sources: [srcA, srcB] });
  const unusedCard = byRule(unusedResult, "unused_source")[0];
  assert.ok(unusedCard, "unused source rule fires");
  assert.ok(unusedCard.title.includes("2") && unusedCard.title.includes("أحمد علي (2021)"), "uses the actual count and first source");
  assert.ok(unusedCard.reason.includes("2") && unusedCard.reason.includes("0"), "reason shows total and used counts");
  const unusedAccepted = H.applyHypatiaAccept(docWithSources, unusedCard);
  assert.ok(/<span class="w-cite"[^>]*data-source-id="src-a1"/.test(unusedAccepted), "accept inserts a real citation of the first unused source");
  assert.equal(unusedResult.stats.unusedSources, 2);

  // Section without a source: accept adds the real citation inside the section.
  const sectionCard = byRule(unusedResult, "section_without_source")[0];
  assert.ok(sectionCard && sectionCard.reason.includes("0"), "section without source fires with 0 citations");
  const sectionAccepted = H.applyHypatiaAccept(docWithSources, sectionCard);
  assert.match(sectionAccepted, /<p>[^<]*<span class="w-cite"[^>]*data-source-id="src-a1"/, "citation is inserted inside the section paragraph");

  // Quote without source: accept links it to a real library source and adds a citation.
  const quoteNoSourceHtml = `<h2>المقدمة</h2><p><span class="w-quote" id="wq-q1" data-quote-id="q1">نص مقتبس من مصدر ما هنا</span></p><h2>الخاتمة</h2><p>${words("خلاصة", 22)}</p>`;
  const quoteNoSourceResult = H.buildHypatiaSuggestions({ lang: "ar", html: quoteNoSourceHtml, sources: [srcA] });
  const quoteNoSourceCard = byRule(quoteNoSourceResult, "quote_without_source")[0];
  assert.ok(quoteNoSourceCard, "quote without source rule fires");
  assert.ok(quoteNoSourceCard.title.includes("أحمد علي (2021)"), "card names the real source");
  assert.equal(quoteNoSourceResult.stats.unlinkedQuotes, 1);
  const quoteLinked = H.applyHypatiaAccept(quoteNoSourceHtml, quoteNoSourceCard);
  assert.ok(quoteLinked.includes('data-quote-id="q1" data-source-id="src-a1"'), "quote gets the source link");
  assert.ok(/<\/span> <span class="w-cite"[^>]*data-source-id="src-a1"/.test(quoteLinked), "citation is added after the quote");

  // Quote without commentary: accept inserts an empty paragraph after it.
  const quoteWithSourceHtml = `<h2>المقدمة</h2><p><span class="w-quote" id="wq-q2" data-quote-id="q2" data-source-id="src-a1">نص مقتبس مربوط بمصدر هنا</span></p><h2>الخاتمة</h2><p>${words("خلاصة", 22)}</p>`;
  const quoteCommentResult = H.buildHypatiaSuggestions({ lang: "ar", html: quoteWithSourceHtml, sources: [srcA] });
  const quoteCommentCard = byRule(quoteCommentResult, "quote_without_comment")[0];
  assert.ok(quoteCommentCard, "quote without commentary rule fires");
  const quoteCommentAccepted = H.applyHypatiaAccept(quoteWithSourceHtml, quoteCommentCard);
  assert.ok(quoteCommentAccepted.includes("</span></p><p></p>"), "empty paragraph is inserted after the quote");

  // Incomplete conclusion: actual count and accept adds an empty paragraph.
  const shortConclusionHtml = `<h2>المقدمة</h2><p>${words("نص", 12)}</p><h2>الخاتمة</h2><p>ثلاث كلمات فقط</p>`;
  const shortConclusionResult = H.buildHypatiaSuggestions({ lang: "ar", html: shortConclusionHtml, sources: [srcA] });
  const shortConclusionCard = byRule(shortConclusionResult, "short_conclusion")[0];
  assert.ok(shortConclusionCard && shortConclusionCard.title.includes("3"), "short conclusion shows actual words");
  assert.ok(H.applyHypatiaAccept(shortConclusionHtml, shortConclusionCard).endsWith("</p><p></p>"));

  // Heading without content: research question derived from the real heading, accept inserts it.
  const gapHtml = `<h2>المقدمة</h2><h2>الخاتمة</h2><p>${words("خلاصة", 22)}</p>`;
  const gapResult = H.buildHypatiaSuggestions({ lang: "ar", html: gapHtml, sources: [srcA] });
  const gapCard = gapResult.suggestions.find((s) => s.rule === "research_question" && s.title.includes("المقدمة") && s.reason.includes("0"));
  assert.ok(gapCard, "empty heading yields a gap question");
  const gapAccepted = H.applyHypatiaAccept(gapHtml, gapCard);
  assert.match(gapAccepted, /<h2>المقدمة<\/h2><p>[^<]*المقدمة[^<]*<\/p><h2>الخاتمة<\/h2>/, "question is inserted after the empty heading");

  // Duplicate headings: accept removes only the duplicate heading.
  const dupHtml = `<h2>المقدمة</h2><p>${words("نص", 10)}</p><h2>المقدمة</h2><p>${words("نص", 10)}</p><h2>الخاتمة</h2><p>${words("خلاصة", 22)}</p>`;
  const dupResult = H.buildHypatiaSuggestions({ lang: "ar", html: dupHtml, sources: [srcA] });
  const dupCard = byRule(dupResult, "duplicate_heading")[0];
  assert.ok(dupCard, "duplicate heading rule fires");
  const dupAccepted = H.applyHypatiaAccept(dupHtml, dupCard);
  assert.equal((dupAccepted.match(/<h2>المقدمة<\/h2>/g) || []).length, 1, "one duplicate heading is removed");
  assert.equal((dupAccepted.match(/<p>/g) || []).length, 3, "content under the duplicate heading stays");

  // Short section: merge suggestion and accept removes its heading only.
  const mergeHtml = `<h2>المقدمة</h2><p>${words("نص", 20)}</p><h2>قسم قصير</h2><p>${words("فكرة", 4)}</p><h2>الخاتمة</h2><p>${words("خلاصة", 22)}</p>`;
  const mergeResult = H.buildHypatiaSuggestions({ lang: "ar", html: mergeHtml, sources: [srcA] });
  const mergeCard = byRule(mergeResult, "merge_short_section")[0];
  assert.ok(mergeCard && mergeCard.title.includes("4"), "short section shows its real word count");
  const mergeAccepted = H.applyHypatiaAccept(mergeHtml, mergeCard);
  assert.ok(!mergeAccepted.includes("قسم قصير"), "heading removed");
  assert.ok(mergeAccepted.includes("فكرة1 فكرة2"), "content stays");

  // Unbalanced sections: accept inserts a balance question at the end of the largest section.
  const unbalHtml = `<h2>المقدمة</h2><p>${words("نص", 10)}</p><h2>قسم وسط</h2><p>${words("وسط", 10)}</p><h2>الخاتمة</h2><p>${words("خلاصة", 80)}</p>`;
  const unbalResult = H.buildHypatiaSuggestions({ lang: "ar", html: unbalHtml, sources: [srcA] });
  const unbalCard = byRule(unbalResult, "unbalanced_sections")[0];
  assert.ok(unbalCard && unbalCard.title.includes("80") && unbalCard.title.includes("10"), "shows actual largest and smallest counts");
  const unbalAccepted = H.applyHypatiaAccept(unbalHtml, unbalCard);
  assert.ok(unbalAccepted.includes("إيه اللي ينفع يتنقل من قسم «الخاتمة»"), "balance question inserted");

  // Reject: dismissed suggestion stays hidden, other suggestions remain.
  const dismissed = [longCard.id];
  const afterReject = H.buildHypatiaSuggestions({ lang: "ar", html: longHtml, sources: [srcA], dismissed });
  assert.ok(!afterReject.suggestions.some((s) => s.id === longCard.id), "rejected suggestion does not return");
  assert.ok(afterReject.suggestions.some((s) => s.rule === "section_without_source"), "other suggestions still appear");
});

test("write pages expose the deterministic Hypatia panel in three languages with the rules-only disclaimer", { skip }, async () => {
  for (const lang of LANGS) {
    const writePath = localized("/write", lang);
    const page = await fetchPage(writePath);
    assert.equal(page.status, 200);
    for (const id of ["write-hypatia", "write-hypatia-list", "write-hypatia-outline", "write-hypatia-empty", "write-hypatia-undo", "write-hypatia-status"]) {
      assert.ok(page.html.includes(`id="${id}"`), `${writePath} has ${id}`);
    }
    assert.ok(page.html.includes('src="/write-hypatia.js"'), `${writePath} loads the local Hypatia rules script`);
    assert.ok(!/<script[^>]+src="https?:/i.test(page.html), `${writePath} has no external script`);
    const cfgMatch = /<script type="application\/json" id="write-config">([\s\S]*?)<\/script>/.exec(page.html);
    const cfg = JSON.parse(cfgMatch[1]);
    for (const key of ["hypatiaTitle", "hypatiaLede", "hypatiaDisclaimer", "hypatiaAccept", "hypatiaReject", "hypatiaUndo", "hypatiaEmpty", "hypatiaAccepted", "hypatiaRejected"]) {
      assert.ok(typeof cfg.strings[key] === "string" && cfg.strings[key].length > 0, `${writePath} string ${key}`);
    }
    const escapedDisclaimer = cfg.strings.hypatiaDisclaimer.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    assert.ok(page.html.includes(escapedDisclaimer), `${writePath} disclaimer is rendered in the panel`);
    if (lang === "ar") {
      assert.ok(cfg.strings.hypatiaDisclaimer.includes("مش ذكاء اصطناعي ولا موديل") && cfg.strings.hypatiaDisclaimer.includes("بتختلق مصادر"));
    } else if (lang === "en") {
      assert.match(cfg.strings.hypatiaDisclaimer, /not artificial intelligence or a model/i);
    } else {
      assert.match(cfg.strings.hypatiaDisclaimer, /pas de l’intelligence artificielle ni un modèle/i);
    }
    assert.ok(!/id="[^"]*ai[-_ ]?(score|meter)/i.test(page.html), `${writePath} has no AI meter`);
  }
});

test("write Hypatia stays deterministic: no model, no external API and no network call in the rules file", () => {
  const repoRoot = path.join(webDir, "..");
  const files = ["web/write-hypatia.js", "web/write.js", "worker/src/routes/write.ts", "worker/src/lib/write.ts", "worker/src/lib/write-export.ts"];
  for (const rel of files) {
    const src = readFileSync(path.join(repoRoot, rel), "utf8");
    assert.ok(!/workers-ai|@cf\/|api\.openai|anthropic|generativelanguage|gemini|AI\.run|openai\.com|huggingface/i.test(src), `${rel} has no model/AI reference`);
  }
  const hypatia = readFileSync(path.join(webDir, "write-hypatia.js"), "utf8");
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|import\s*\(/i.test(hypatia), "Hypatia rules file makes no network call");
  assert.ok(!/https?:\/\//i.test(hypatia), "Hypatia rules file has no external URL");
  const writeSource = readFileSync(path.join(webDir, "write.js"), "utf8");
  const fetchTargets = Array.from(writeSource.matchAll(/fetch\(\s*["']([^"']+)["']/g), (m) => m[1]);
  for (const target of fetchTargets) {
    assert.ok(target.startsWith("/api/write/"), `write.js only calls local write endpoints, saw ${target}`);
  }
  const routes = readFileSync(path.join(repoRoot, "worker/src/routes/write.ts"), "utf8");
  assert.ok(!/\bfetch\s*\(/.test(routes), "worker write routes make no direct external fetch");
});

// ---- piece 4: real research timer, idle question and effort badges --------

test("write focus timer: aggregation, idle prompt and close at last activity, hidden tab, still-here, day rollover", () => {
  const F = loadFocus();
  const day = "2026-12-28";

  // No activity yet: editor open time is not counted.
  let s = F.createState({ day });
  s = F.tick(s, { now: 0, day });
  s = F.tick(s, { now: 60, day });
  assert.equal(s.draftSeconds, 0, "open time without activity is not counted");
  assert.equal(s.todaySeconds, 0);
  assert.equal(s.totalSeconds, 0);

  // Real activity starts a session and visible seconds accumulate.
  s = F.recordActivity(s, { now: 60, day });
  s = F.tick(s, { now: 70, day });
  assert.equal(s.draftSeconds, 10);
  assert.equal(s.todaySeconds, 10);
  assert.equal(s.totalSeconds, 10);
  assert.deepEqual(Array.from(s.activeDays), [day]);

  // Idle prompt at exactly 300 visible seconds, close at 420.
  let p = F.createState({ day });
  p = F.tick(p, { now: 0, day });
  p = F.recordActivity(p, { now: 0, day });
  p = F.tick(p, { now: 299, day });
  assert.equal(p.promptVisible, false, "no prompt at 299 seconds");
  p = F.tick(p, { now: 300, day });
  assert.equal(p.promptVisible, true, "prompt appears at exactly 300 seconds");
  assert.equal(p.sessionOpen, true);
  p = F.tick(p, { now: 419, day });
  assert.equal(p.promptVisible, true);
  assert.equal(p.sessionOpen, true, "still open before the 120 extra seconds");

  // Close at last activity: activity at t=10, prompt at 310, close at 430.
  let c = F.createState({ day });
  c = F.tick(c, { now: 0, day });
  c = F.recordActivity(c, { now: 0, day });
  c = F.tick(c, { now: 10, day });
  c = F.recordActivity(c, { now: 10, day });
  c = F.tick(c, { now: 310, day });
  assert.equal(c.promptVisible, true);
  assert.equal(c.draftSeconds, 310);
  c = F.tick(c, { now: 430, day });
  assert.equal(c.sessionOpen, false, "session closes after 120 extra seconds");
  assert.equal(c.promptVisible, false);
  assert.equal(c.draftSeconds, 10, "closed session counts only up to the last real activity");
  assert.equal(c.todaySeconds, 10);
  assert.equal(c.totalSeconds, 10);
  assert.equal(c.closedSessions, 1);

  // The prompt does not repeat after the session is closed.
  c = F.tick(c, { now: 600, day });
  assert.equal(c.promptVisible, false, "no repeated prompt without new activity");
  assert.equal(c.closedSessions, 1, "one closed session only");
  assert.equal(c.draftSeconds, 10, "closed time stays stopped");

  // New activity starts a new session and adds to the same totals.
  c = F.recordActivity(c, { now: 600, day });
  c = F.tick(c, { now: 605, day });
  assert.equal(c.sessionOpen, true);
  assert.equal(c.draftSeconds, 15);
  assert.equal(c.totalSeconds, 15);
  assert.equal(c.closedSessions, 1);

  // Still here resets the idle count from that moment.
  let h = F.createState({ day });
  h = F.tick(h, { now: 0, day });
  h = F.recordActivity(h, { now: 0, day });
  h = F.tick(h, { now: 300, day });
  assert.equal(h.promptVisible, true);
  h = F.stillHere(h, { now: 350, day });
  assert.equal(h.promptVisible, false, "still-here hides the prompt");
  assert.equal(h.sessionOpen, true);
  h = F.tick(h, { now: 360, day });
  assert.equal(h.draftSeconds, 360, "counting continues from the confirmation moment");
  assert.equal(h.promptVisible, false);

  // Hidden tab: no accumulation and no prompt while hidden.
  let v = F.createState({ day });
  v = F.tick(v, { now: 0, day });
  v = F.recordActivity(v, { now: 0, day });
  v = F.tick(v, { now: 10, day });
  assert.equal(v.draftSeconds, 10);
  v = F.tick(v, { now: 500, hidden: true, day });
  assert.equal(v.draftSeconds, 10, "hidden tick does not add time");
  assert.equal(v.promptVisible, false, "no idle prompt while hidden");
  v = F.tick(v, { now: 501, hidden: false, day });
  assert.equal(v.draftSeconds, 10, "hidden gap is not added on return");
  assert.equal(v.promptVisible, false, "hidden gap does not count toward idle");
  v = F.tick(v, { now: 511, hidden: false, day });
  assert.equal(v.draftSeconds, 20, "counting resumes after returning");

  // Day rollover resets today's time only, and adds the new active day.
  let d = F.createState({ day: "2026-12-27" });
  d = F.tick(d, { now: 0, day: "2026-12-27" });
  d = F.recordActivity(d, { now: 0, day: "2026-12-27" });
  d = F.tick(d, { now: 30, day: "2026-12-27" });
  assert.equal(d.todaySeconds, 30);
  d = F.tick(d, { now: 30, day: "2026-12-28" });
  assert.equal(d.day, "2026-12-28");
  assert.equal(d.todaySeconds, 0, "today resets on a new day");
  assert.equal(d.totalSeconds, 30, "total keeps across days");
  d = F.tick(d, { now: 35, day: "2026-12-28" });
  assert.equal(d.todaySeconds, 5);
  assert.equal(d.totalSeconds, 35);
  assert.ok(d.activeDays.includes("2026-12-27") && d.activeDays.includes("2026-12-28"));
});

test("write focus badges: exact thresholds, unlock once, formatClock and no network call", () => {
  const F = loadFocus();
  const day = "2026-12-28";
  function none() { return F.createState({ day }); }
  function unlock(stats, init) {
    return F.evaluateBadges(F.createState({ day, ...(init || {}) }), stats || {}).newBadges;
  }
  assert.equal(F.BADGE_IDS.length, 8, "eight factual badges");

  assert.deepEqual(Array.from(unlock({ quoteCount: 0, words: 499, sources: 4, activeDays: 2, totalSeconds: 3599 }, { activeDays: ["d1", "d2"] })), [], "below every threshold earns nothing");
  assert.deepEqual(Array.from(unlock({ quoteCount: 1 })), ["first-quote"], "first quote threshold");
  assert.deepEqual(Array.from(unlock({ words: 500 })), ["first-500-words"], "500 words threshold");
  assert.deepEqual(Array.from(unlock({ words: 1000 })), ["first-500-words", "first-1000-words"], "1000 words threshold");
  assert.deepEqual(Array.from(unlock({ sources: 5 })), ["first-5-sources"], "5 sources threshold");
  assert.deepEqual(Array.from(unlock({ sources: 10 })), ["first-5-sources", "first-10-sources"], "10 sources threshold");
  assert.deepEqual(Array.from(unlock({}, { exported: true })), ["first-export"], "first docx export threshold");
  assert.deepEqual(Array.from(unlock({}, { activeDays: ["d1", "d2"] })), [], "two active days is not enough");
  assert.deepEqual(Array.from(unlock({}, { activeDays: ["d1", "d2", "d3"] })), ["three-days"], "three active days threshold");
  assert.deepEqual(Array.from(unlock({}, { totalSeconds: 3599 })), [], "below one hour earns nothing");
  assert.deepEqual(Array.from(unlock({}, { totalSeconds: 3600 })), ["first-hour"], "one hour threshold");

  // Exported flag helper also unlocks the export badge.
  const exportedState = F.recordExport(none());
  assert.deepEqual(Array.from(F.evaluateBadges(exportedState, {}).newBadges), ["first-export"]);

  // Each badge unlocks once, even when the same stats are evaluated again.
  const first = F.evaluateBadges(none(), { quoteCount: 1 });
  assert.deepEqual(Array.from(first.newBadges), ["first-quote"]);
  const again = F.evaluateBadges(first.state, { quoteCount: 1 });
  assert.deepEqual(Array.from(again.newBadges), [], "a badge is never announced twice");
  assert.deepEqual(Array.from(again.state.badges), ["first-quote"]);

  // All eight badges at their exact thresholds in one pass.
  const all = F.evaluateBadges(
    F.createState({ day, activeDays: ["d1", "d2", "d3"], totalSeconds: 3600, exported: true }),
    { quoteCount: 1, words: 1000, sources: 10 }
  );
  assert.deepEqual(Array.from(all.state.badges).sort(), Array.from(F.BADGE_IDS).sort());

  // Local time formatting.
  assert.equal(F.formatClock(0), "00:00");
  assert.equal(F.formatClock(59), "00:59");
  assert.equal(F.formatClock(60), "01:00");
  assert.equal(F.formatClock(3599), "59:59");
  assert.equal(F.formatClock(3600), "1:00:00");
  assert.equal(F.formatClock(3661), "1:01:01");
  assert.equal(F.formatClock(-5), "00:00");

  // Test hook shortens limits internally without changing production defaults.
  assert.equal(F.limits.promptSeconds, 300);
  assert.equal(F.limits.closeSeconds, 420);
  const short = loadFocus({ promptSeconds: 2, closeSeconds: 4 });
  assert.equal(short.limits.promptSeconds, 2);
  assert.equal(short.limits.closeSeconds, 4);

  // The timer logic itself has no network or model call.
  const src = readFileSync(path.join(webDir, "write-focus.js"), "utf8");
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|import\s*\(/i.test(src), "focus timer makes no network call");
  assert.ok(!/https?:\/\//i.test(src), "focus timer has no external URL");
  assert.ok(!/workers-ai|@cf\/|api\.openai|anthropic|generativelanguage|gemini|AI\.run|openai\.com|huggingface/i.test(src), "focus timer has no model reference");
});

test("write Hypatia source wording: zero, one and plural in three languages", () => {
  const H = loadHypatia();
  assert.equal(H.unusedSourcesText("ar", 0, "أحمد"), "", "zero sources has no unused card");

  const arOne = H.unusedSourcesText("ar", 1, "أحمد علي (2021)");
  assert.match(arOne, /عندك مصدر واحد مش مستخدم/);
  assert.ok(!arOne.includes("1 مصادر"), "singular Arabic is fixed");
  const arMany = H.unusedSourcesText("ar", 3, "أحمد علي (2021)");
  assert.match(arMany, /3 مصادر مش مستخدمة/);

  const enOne = H.unusedSourcesText("en", 1, "Ahmed Ali (2021)");
  assert.match(enOne, /You have 1 source not used/);
  assert.ok(!enOne.includes("1 sources"), "singular English is fixed");
  assert.match(H.unusedSourcesText("en", 3, "Ahmed Ali (2021)"), /3 sources not used/);

  const frOne = H.unusedSourcesText("fr", 1, "Ahmed Ali (2021)");
  assert.match(frOne, /Vous avez 1 source non utilisée/);
  assert.ok(!frOne.includes("1 sources"), "singular French is fixed");
  assert.match(H.unusedSourcesText("fr", 3, "Ahmed Ali (2021)"), /3 sources non utilisées/);

  // The suggestion card itself uses the singular wording for exactly one source.
  const words = (stem, n) => Array.from({ length: n }, (_, i) => `${stem}${i + 1}`).join(" ");
  const html = `<h2>المقدمة</h2><p>${words("نص", 12)}</p><h2>الخاتمة</h2><p>${words("خلاصة", 22)}</p>`;
  const res = H.buildHypatiaSuggestions({ lang: "ar", html, sources: [sampleSource({ id: "src-only" })] });
  const card = res.suggestions.find((s) => s.rule === "unused_source");
  assert.ok(card, "one unused source still produces a card");
  assert.match(card.title, /مصدر واحد/);
  assert.ok(!card.title.includes("1 مصادر"));
});

test("write pages expose the focus timer, idle question and localized badges in three languages", { skip }, async () => {
  const expected = {
    ar: { title: "لسه موجود؟", button: "لسه موجود", idle: "وقت الخمول", hidden: "التبويب المخفي" },
    en: { title: "Still there?", button: "Still there", idle: "idle time", hidden: "hidden-tab time" },
    fr: { title: "Toujours là ?", button: "Toujours là", idle: "temps d’inactivité", hidden: "onglet masqué" }
  };
  for (const lang of LANGS) {
    const writePath = localized("/write", lang);
    const page = await fetchPage(writePath);
    assert.equal(page.status, 200);
    for (const id of ["write-focus", "write-focus-draft", "write-focus-today", "write-focus-total", "write-focus-words", "write-focus-sources", "write-focus-quoted", "write-focus-badges", "write-focus-badges-empty", "write-focus-status", "write-focus-idle", "write-focus-still-here"]) {
      assert.ok(page.html.includes(`id="${id}"`), `${writePath} has ${id}`);
    }
    assert.ok(page.html.includes('src="/write-focus.js"'), `${writePath} loads the local focus timer script`);
    assert.ok(!/<script[^>]+src="https?:/i.test(page.html), `${writePath} has no external script`);
    assert.ok(!/https:\/\/cdn/i.test(page.html), `${writePath} has no CDN`);
    const cfgMatch = /<script type="application\/json" id="write-config">([\s\S]*?)<\/script>/.exec(page.html);
    const cfg = JSON.parse(cfgMatch[1]);
    for (const key of ["focusTitle", "focusDraftTime", "focusTodayTime", "focusTotalTime", "focusDisclaimer", "focusEffortTitle", "focusMetricWords", "focusMetricSources", "focusMetricQuoted", "focusBadgesTitle", "focusBadgesEmpty", "focusBadgeUnlocked", "focusIdleTitle", "focusIdleBody", "focusStillHere", "focusResumed", "badgeFirstQuote", "badgeFirst500Words", "badgeFirst1000Words", "badgeFirst5Sources", "badgeFirst10Sources", "badgeFirstExport", "badgeThreeDays", "badgeFirstHour"]) {
      assert.ok(typeof cfg.strings[key] === "string" && cfg.strings[key].length > 0, `${writePath} string ${key}`);
    }
    assert.equal(cfg.strings.focusIdleTitle, expected[lang].title, `${writePath} idle question`);
    assert.equal(cfg.strings.focusStillHere, expected[lang].button, `${writePath} still-here button`);
    assert.ok(cfg.strings.focusDisclaimer.includes(expected[lang].idle), `${writePath} idle-time disclaimer`);
    assert.ok(cfg.strings.focusDisclaimer.includes(expected[lang].hidden), `${writePath} hidden-tab disclaimer`);
    const escapedDisclaimer = cfg.strings.focusDisclaimer.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    assert.ok(page.html.includes(escapedDisclaimer), `${writePath} focus disclaimer is rendered`);
    assert.ok(page.html.includes(cfg.strings.focusIdleTitle.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")), `${writePath} idle question is rendered`);
    assert.ok(!/id="[^"]*ai[-_ ]?(score|meter)/i.test(page.html), `${writePath} has no AI meter`);
  }
});
