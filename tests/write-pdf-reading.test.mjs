import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import { sanitizeDraftHtml, normalizeDraft, normalizeSource } from "../worker/src/lib/write.ts";
import { buildDocx } from "../worker/src/lib/write-export.ts";
import { CONCEPT_ALIASES, conceptAliasTarget, conceptAliasPath } from "../worker/src/lib/concept-alias.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const webDir = path.join(repoRoot, "web");
const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const skip = process.env.SKIP_API_TESTS === "1";

function loadReading() {
  const sandbox = { window: {}, URL, Intl, Math, Date, console };
  vm.runInNewContext(readFileSync(path.join(webDir, "write-model.js"), "utf8"), sandbox, { filename: "write-model.js" });
  vm.runInNewContext(readFileSync(path.join(webDir, "write-reading.js"), "utf8"), sandbox, { filename: "write-reading.js" });
  return { M: sandbox.window.SAL_WRITE, R: sandbox.window.SAL_WRITE_READING };
}

function readZipStore(buf) {
  const files = {};
  const names = [];
  let pos = 0;
  while (pos + 30 <= buf.length && buf.readUInt32LE(pos) === 0x04034b50) {
    const method = buf.readUInt16LE(pos + 8);
    const size = buf.readUInt32LE(pos + 18);
    const nameLen = buf.readUInt16LE(pos + 26);
    const extraLen = buf.readUInt16LE(pos + 28);
    assert.equal(method, 0, "docx entries use STORE compression");
    const name = buf.subarray(pos + 30, pos + 30 + nameLen).toString("utf8");
    const start = pos + 30 + nameLen + extraLen;
    files[name] = buf.subarray(start, start + size).toString("utf8");
    names.push(name);
    pos = start + size;
  }
  return { files, names };
}

function walkTextFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".wrangler", ".git", ".tmp-nut", "vendor"].includes(entry.name)) continue;
      walkTextFiles(full, out);
    } else if (/\.(ts|js|mjs|json|css|html|md|webmanifest|xml|txt)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test("cleanup: old marry-guide brand files are removed, no references remain, Hypatia images stay", () => {
  const removed = ["web/brand/marry-" + "guide.webp", "web/brand/marry-" + "guide-2x.webp"];
  for (const rel of removed) assert.equal(existsSync(path.join(repoRoot, rel)), false, `${rel} must be deleted`);
  assert.ok(existsSync(path.join(repoRoot, "web/brand/hypatia.png")), "Hypatia PNG stays");
  assert.ok(existsSync(path.join(repoRoot, "web/brand/hypatia.webp")), "Hypatia WebP stays");

  const needle = "marry-" + "guide";
  const selfPath = fileURLToPath(import.meta.url);
  const roots = ["web", "worker/src", "worker/db", "docs", "tests"].map((r) => path.join(repoRoot, r));
  const files = [];
  for (const root of roots) if (existsSync(root)) walkTextFiles(root, files);
  for (const rel of ["README.md", "worker/wrangler.toml", "worker/package.json"]) {
    const full = path.join(repoRoot, rel);
    if (existsSync(full) && statSync(full).isFile()) files.push(full);
  }
  const hits = [];
  for (const file of files) {
    if (file === selfPath) continue;
    const text = readFileSync(file, "utf8").toLowerCase();
    if (text.includes(needle)) hits.push(path.relative(repoRoot, file));
  }
  assert.deepEqual(hits, [], "no source/doc/manifest references the removed marry-guide files");
});

test("concept aliases: merged IDs map to surviving concepts in ar/en/fr and docs register them", () => {
  const expected = {
    "SAL-CON-000001": "SAL-CON-000062",
    "SAL-CON-000100": "SAL-CON-000302",
    "SAL-CON-000359": "SAL-CON-000250",
    "SAL-CON-000780": "SAL-CON-000232"
  };
  assert.deepEqual(JSON.parse(JSON.stringify(CONCEPT_ALIASES)), expected);
  for (const [oldId, newId] of Object.entries(expected)) {
    assert.equal(conceptAliasTarget(oldId), newId);
    assert.equal(conceptAliasTarget(newId), null, "surviving concept is never redirected");
    assert.equal(conceptAliasPath(oldId, "ar"), `/c/${newId}`);
    assert.equal(conceptAliasPath(oldId, "en"), `/en/c/${newId}`);
    assert.equal(conceptAliasPath(oldId, "fr"), `/fr/c/${newId}`);
  }
  assert.equal(conceptAliasTarget("SAL-CON-999999"), null);
  const docs = readFileSync(path.join(repoRoot, "docs/COLLISIONS.md"), "utf8");
  for (const [oldId, newId] of Object.entries(expected)) {
    assert.ok(docs.includes(oldId) && docs.includes(newId), `${oldId} -> ${newId} documented`);
  }
  assert.ok(!docs.includes("أصبحت `404`"), "old 404 note is replaced by redirect documentation");
  const index = readFileSync(path.join(repoRoot, "worker/src/index.ts"), "utf8");
  assert.ok(index.includes("conceptAliasTarget"), "worker routes use the alias map");
  assert.ok(/status:\s*301/.test(index), "redirect uses HTTP 301");
  assert.ok(index.includes("301") && index.includes("/api/concepts/${aliasTarget}"), "API alias 301");
});

test("reading sources: add link/PDF, toggle read, delete, validate PDF and classify encrypted/corrupt errors", () => {
  const { R } = loadReading();
  const existing = [];
  const makeId = () => "abcd" + Math.random().toString(36).slice(2, 6);
  let made = R.makeReadingSource({ kind: "link", url: "https://example.org/paper", title: "" }, existing, makeId);
  assert.equal(made.ok, true);
  assert.equal(made.source.kind, "link");
  assert.equal(made.source.read, false);
  assert.equal(made.source.title, "https://example.org/paper");
  assert.equal(made.source.url, "https://example.org/paper");
  const linkSource = made.source;
  const badLink = R.makeReadingSource({ kind: "link", url: "javascript:alert(1)" }, existing, makeId);
  assert.equal(badLink.ok, false, "unsafe link is rejected");

  const pdf = R.makeReadingSource({ kind: "pdf", pdfId: "pdf-abcd1234", pdfName: "مذكرة.pdf", read: false }, existing, makeId);
  assert.equal(pdf.ok, true);
  assert.equal(pdf.source.kind, "pdf");
  assert.equal(pdf.source.title, "مذكرة");
  assert.equal(pdf.source.pdfId, "pdf-abcd1234");
  assert.equal(pdf.source.pdfName, "مذكرة.pdf");
  assert.equal(pdf.source.read, false);
  let listed = R.addSource(existing, pdf.source);
  assert.equal(listed.length, 1);
  listed = R.addSource(listed, linkSource);
  listed[0] = R.toggleRead(listed[0]);
  assert.equal(listed[0].read, true);
  assert.equal(R.readingSources(listed).length, 2);
  listed = R.removeSource(listed, pdf.source.id);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, linkSource.id);

  const norm = R.normalizeSource({ ...pdf.source, read: true }, [], makeId);
  assert.equal(norm.kind, "pdf");
  assert.equal(norm.read, true);
  assert.equal(norm.pdfId, "pdf-abcd1234");
  assert.equal(norm.pdfName, "مذكرة.pdf");

  assert.equal(R.validatePdfFile({ name: "a.pdf", type: "application/pdf", size: 1000 }).ok, true);
  assert.equal(R.validatePdfFile({ name: "a.txt", type: "text/plain", size: 10 }).code, "type");
  assert.equal(R.validatePdfFile({ name: "a.pdf", type: "application/pdf", size: 0 }).code, "empty");
  assert.equal(R.validatePdfFile({ name: "a.pdf", type: "application/pdf", size: R.MAX_PDF_BYTES + 1 }).code, "too_large");
  assert.equal(R.classifyPdfError({ name: "PasswordException", message: "No password given" }), "encrypted");
  assert.equal(R.classifyPdfError(new Error("InvalidPDFException: Invalid PDF structure")), "corrupt");
  assert.equal(R.classifyPdfError(new Error("missing_pdf")), "missing");
  assert.equal(R.makeReadingSource({ kind: "pdf", pdfId: "bad id", pdfName: "x.pdf" }, [], makeId).ok, false);
});

test("PDF source fields survive draft normalization and sanitizer keeps PDF quote spans", () => {
  const { R } = loadReading();
  const pdfInput = normalizeSource({
    id: "src-pdf1", authors: ["Mona Hassan"], year: "2024", title: "دليل القراءة",
    url: "", doi: "", kind: "pdf", read: true, pdfId: "pdf-reading1", pdfName: "reading-guide.pdf"
  });
  assert.equal(pdfInput.kind, "pdf");
  assert.equal(pdfInput.read, true);
  assert.equal(pdfInput.pdfId, "pdf-reading1");
  assert.equal(pdfInput.pdfName, "reading-guide.pdf");

  const normalized = normalizeDraft({
    title: "مسودة", docLang: "ar", citationStyle: "apa", html: "",
    sources: [
      { id: "src-pdf1", authors: ["Mona Hassan"], year: "2024", title: "دليل القراءة", kind: "pdf", read: true, pdfId: "pdf-reading1", pdfName: "reading-guide.pdf" },
      { id: "src-link1", authors: ["Omar Saleh"], year: "2023", title: "Web source", kind: "link", read: false, url: "https://example.org/x" },
      { id: "src-manual1", authors: ["Ali"], year: "2020", title: "Manual", kind: "manual" }
    ]
  });
  assert.equal(normalized.draft.sources.length, 3);
  const pdf = normalized.draft.sources.find((s) => s.id === "src-pdf1");
  assert.equal(pdf.kind, "pdf");
  assert.equal(pdf.read, true);
  assert.equal(pdf.pdfId, "pdf-reading1");
  const manual = normalized.draft.sources.find((s) => s.id === "src-manual1");
  assert.equal(manual.kind, "manual");
  assert.equal(manual.read, false);
  assert.equal(manual.pdfId, "");

  const book = { id: "src-pdf1", authors: ["Mona Hassan"], year: "2024", title: "دليل القراءة", url: "", doi: "" };
  const built = R.buildQuoteHtml({ source: book, page: 7, text: "النص المقتبس من صفحة PDF", style: "apa", lang: "ar", quoteId: "qtest1" });
  assert.equal(built.ok, true);
  assert.ok(built.html.includes('class="w-quote"'));
  assert.ok(built.html.includes('data-source-id="src-pdf1"'));
  assert.ok(built.html.includes('data-page="7"'));
  assert.ok(built.html.includes('class="w-cite"'));
  assert.ok(built.html.includes("النص المقتبس من صفحة PDF"));
  assert.ok(built.citation.includes("ص. 7"));
  const clean = sanitizeDraftHtml(built.html);
  assert.ok(clean.includes('class="w-quote"'), "sanitizer keeps the quote span");
  assert.ok(clean.includes('data-source-id="src-pdf1"'), "quote stays tied to its source");
  assert.ok(clean.includes('data-page="7"'), "quote keeps the page");
  assert.ok(clean.includes('class="w-cite"'), "sanitizer keeps the citation chip");
  assert.ok(clean.includes("النص المقتبس من صفحة PDF"));
  assert.equal(R.buildQuoteHtml({ source: book, page: 1, text: "   " }).ok, false);
});

test("docx export includes the PDF quote, its citation and the reference in ar/en/fr", () => {
  const { R } = loadReading();
  const cases = [
    { lang: "ar", title: "دليل القراءة الرقمية", quote: "اقتباس تجريبي من ملف PDF", expectCite: "ص. 5" },
    { lang: "en", title: "Digital reading guide", quote: "Quoted passage from a PDF file", expectCite: "p. 5" },
    { lang: "fr", title: "Guide de lecture numérique", quote: "Passage cité depuis un fichier PDF", expectCite: "p. 5" }
  ];
  for (const c of cases) {
    const source = { id: "src-pdfdoc", authors: ["Mona Hassan"], year: "2024", title: c.title, publisher: "SAL Press", url: "", doi: "", page: "" };
    const built = R.buildQuoteHtml({ source, page: 5, text: c.quote, style: "apa", lang: c.lang, quoteId: "qdoc1" });
    assert.equal(built.ok, true, `${c.lang} quote html`);
    assert.ok(built.citation.includes(c.expectCite), `${c.lang} citation carries the PDF page`);
    const html = sanitizeDraftHtml(built.html);
    const norm = normalizeDraft({
      title: c.title, docLang: c.lang, citationStyle: "apa", html,
      sources: [{ ...source, kind: "pdf", read: true, pdfId: "pdf-doc1234", pdfName: "doc.pdf" }]
    });
    assert.ok(norm, `${c.lang} draft normalizes`);
    const docx = buildDocx(norm.draft, false, new Date("2026-12-29T00:00:00Z"));
    const { files, names } = readZipStore(Buffer.from(docx.bytes));
    assert.ok(names.includes("word/document.xml"), `${c.lang} docx document.xml`);
    const xml = files["word/document.xml"];
    assert.ok(xml.includes(c.quote), `${c.lang} docx contains the quoted text`);
    assert.ok(xml.includes(c.title), `${c.lang} docx reference contains the PDF source title`);
    assert.ok(xml.includes("Mona Hassan"), `${c.lang} docx reference contains the author`);
    assert.ok(xml.includes("Bibliography"), `${c.lang} docx has the references style`);
    assert.ok(xml.includes("w:bookmarkStart") || xml.includes("w:hyperlink"), `${c.lang} docx quote has quote markup`);
  }
});

test("local PDF assets: pdf.js is vendored, lazy-loaded and never referenced from a CDN in the main page", () => {
  for (const rel of ["web/vendor/pdfjs/pdf.min.js", "web/vendor/pdfjs/pdf.worker.min.js", "web/vendor/pdfjs/LICENSE"]) {
    assert.ok(existsSync(path.join(repoRoot, rel)), `${rel} exists locally`);
  }
  assert.ok(statSync(path.join(repoRoot, "web/vendor/pdfjs/pdf.min.js")).size > 100000, "pdf.js build is present");
  const routes = readFileSync(path.join(repoRoot, "worker/src/routes/write.ts"), "utf8");
  const head = /function headStyles\(\): string \{([\s\S]*?)\n\}/.exec(routes);
  assert.ok(head, "headStyles found");
  assert.ok(head[1].includes("/write-reading.js") && head[1].includes("/write-pdf.js"), "main page loads the small reading modules");
  assert.ok(!head[1].includes("pdf.min.js"), "pdf.js is not loaded in the main page head");
  const pdfModule = readFileSync(path.join(webDir, "write-pdf.js"), "utf8");
  assert.ok(pdfModule.includes("/vendor/pdfjs/pdf.min.js"), "viewer loads the local pdf.js build");
  assert.ok(pdfModule.includes("/vendor/pdfjs/pdf.worker.min.js"), "viewer sets the local worker");
  assert.ok(!/https?:\/\//.test(pdfModule), "viewer has no external URL");
  const html = readFileSync(path.join(webDir, "write.js"), "utf8");
  assert.ok(html.includes("sal-write-pdfs-v1"), "PDF blobs live in a separate local IndexedDB");
  assert.ok(!/indexedDB\.open\(\s*["']sal-write-pdfs[\s\S]{0,400}fetch\(/.test(html), "local PDF storage does not upload");
  assert.ok(!/pdfId[\s\S]{0,80}\/api\//.test(html), "PDF bytes are not sent to the API");
  const css = readFileSync(path.join(webDir, "write.css"), "utf8");
  assert.ok(css.includes(".write-pdf-text-layer") && css.includes("is-highlighted"), "PDF selection highlight styles exist");
  assert.ok(css.includes(".write-pdf-stage") && css.includes("overflow-x: auto"), "wide zoomed pages scroll inside the panel, not the page");
  assert.ok(css.includes("@media (max-width: 480px)") && css.includes(".write-pdf-panel"), "mobile PDF panel rules exist");
  assert.ok(css.includes(".write-main { display: grid; grid-template-columns: minmax(0, 1fr)"), "main grid track can shrink on mobile");
  assert.ok(css.includes(".write-pdf-panel > * { min-width: 0; max-width: 100%; }"), "PDF panel children never widen the page");
  assert.ok(css.includes(".write-report { display: grid; grid-template-columns: minmax(0, 1fr)"), "citation report grid shrinks after a PDF quote on mobile");
});

test("write pages ar/en/fr serve the reading list, local PDF reader and quote button with localized strings", { skip }, async () => {
  const expected = [
    { href: "/write", reading: "قائمة القراءة", addPdf: "إضافة ملف PDF", quote: "اقتبس", reader: "قارئ PDF" },
    { href: "/en/write", reading: "Reading list", addPdf: "Add PDF file", quote: "Quote", reader: "PDF reader" },
    { href: "/fr/write", reading: "Liste de lecture", addPdf: "Ajouter un fichier PDF", quote: "Citer", reader: "Lecteur PDF" }
  ];
  for (const c of expected) {
    const res = await fetch(`${baseUrl}${c.href}`, { headers: { accept: "text/html" } });
    assert.equal(res.status, 200, `${c.href} status`);
    const html = await res.text();
    for (const id of ["write-reading", "write-reading-link-form", "write-reading-url", "write-reading-title", "write-reading-add-link", "write-reading-add-pdf", "write-reading-pdf-input", "write-reading-list", "write-reading-status", "write-pdf-panel", "write-pdf-prev", "write-pdf-next", "write-pdf-zoom-in", "write-pdf-zoom-out", "write-pdf-quote", "write-pdf-canvas", "write-pdf-text", "write-pdf-status"]) {
      assert.ok(html.includes(`id="${id}"`), `${c.href} has ${id}`);
    }
    for (const file of ["write-reading.js", "write-pdf.js"]) assert.ok(html.includes(`src="/${file}"`), `${c.href} loads ${file}`);
    assert.ok(html.includes(c.reading), `${c.href} reading title`);
    assert.ok(html.includes(c.addPdf), `${c.href} add PDF label`);
    assert.ok(html.includes(c.reader), `${c.href} reader title`);
    assert.ok(html.includes(c.quote), `${c.href} quote button`);
    assert.ok(!/<script[^>]+src="https?:/i.test(html), `${c.href} no external script`);
    assert.ok(!html.includes("/vendor/pdfjs/pdf.min.js"), `${c.href} does not preload pdf.js`);
    assert.ok(!/https:\/\/cdn/i.test(html), `${c.href} no CDN`);
    const cfgMatch = /<script type="application\/json" id="write-config">([\s\S]*?)<\/script>/.exec(html);
    const cfg = JSON.parse(cfgMatch[1]);
    for (const key of ["readingTitle", "readingHint", "readingAddLink", "readingAddPdf", "readingPdfEncrypted", "readingPdfCorrupt", "readingUnreadable", "readingBadgePdf", "readingBadgeLink", "readingBadLink", "pdfReaderTitle", "pdfQuote", "pdfSelectHint", "pdfStatusEncrypted", "pdfStatusCorrupt", "pdfPageOf"]) {
      assert.ok(typeof cfg.strings[key] === "string" && cfg.strings[key].length > 0, `${c.href} string ${key}`);
    }
  }
  const assets = ["/write-reading.js", "/write-pdf.js", "/write.css", "/vendor/pdfjs/pdf.min.js", "/vendor/pdfjs/pdf.worker.min.js"];
  for (const asset of assets) {
    const res = await fetch(`${baseUrl}${asset}`, { method: "GET" });
    assert.equal(res.status, 200, `${asset} is served locally`);
    assert.ok(Number(res.headers.get("content-length") || 1) >= 0);
  }
});

test("merged concept redirects: /c, /en/c, /fr/c and /api/concepts return 301 to the merged concept", { skip }, async () => {
  const cases = [
    ["/c/SAL-CON-000001", "/c/SAL-CON-000062"],
    ["/c/SAL-CON-000100", "/c/SAL-CON-000302"],
    ["/c/SAL-CON-000359", "/c/SAL-CON-000250"],
    ["/c/SAL-CON-000780", "/c/SAL-CON-000232"],
    ["/en/c/SAL-CON-000001", "/en/c/SAL-CON-000062"],
    ["/en/c/SAL-CON-000100", "/en/c/SAL-CON-000302"],
    ["/fr/c/SAL-CON-000359", "/fr/c/SAL-CON-000250"],
    ["/fr/c/SAL-CON-000780", "/fr/c/SAL-CON-000232"],
    ["/api/concepts/SAL-CON-000001", "/api/concepts/SAL-CON-000062"],
    ["/api/concepts/SAL-CON-000100", "/api/concepts/SAL-CON-000302"],
    ["/api/concepts/SAL-CON-000359", "/api/concepts/SAL-CON-000250"],
    ["/api/concepts/SAL-CON-000780", "/api/concepts/SAL-CON-000232"]
  ];
  for (const [from, to] of cases) {
    const res = await fetch(`${baseUrl}${from}`, { redirect: "manual" });
    assert.equal(res.status, 301, `${from} returns 301`);
    const location = res.headers.get("location") || "";
    assert.ok(location.endsWith(to), `${from} redirects to ${to} (got ${location})`);
    await res.body?.cancel?.();
  }
  const withQuery = await fetch(`${baseUrl}/c/SAL-CON-000001?lang=en&x=1`, { redirect: "manual" });
  assert.equal(withQuery.status, 301);
  const queryLoc = withQuery.headers.get("location") || "";
  assert.ok(queryLoc.includes("/c/SAL-CON-000062") && queryLoc.includes("lang=en") && queryLoc.includes("x=1"), "query string is preserved");
  await withQuery.body?.cancel?.();
  const survivor = await fetch(`${baseUrl}/c/SAL-CON-000062`, { redirect: "manual" });
  assert.notEqual(survivor.status, 301, "the surviving concept is not redirected");
  await survivor.body?.cancel?.();
  const unknown = await fetch(`${baseUrl}/api/concepts/SAL-CON-999999`, { redirect: "manual" });
  assert.notEqual(unknown.status, 301, "unknown IDs are not redirected");
  await unknown.body?.cancel?.();
});
