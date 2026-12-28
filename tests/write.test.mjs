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
  assert.ok(!/\/write(?:\/|\?|\s|$)/.test(robots), "editor pages are not advertised in robots.txt");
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
    assert.ok(!/\/write(?:\/|\?|<|\s|$)/.test(text), `${publicPath} never advertises /write`);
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
