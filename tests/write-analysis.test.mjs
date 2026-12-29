import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import { sanitizeDraftHtml, normalizeDraft, normalizeAnalyses } from "../worker/src/lib/write.ts";
import { buildDocx } from "../worker/src/lib/write-export.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const webDir = path.join(repoRoot, "web");
const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const skip = process.env.SKIP_API_TESTS === "1";

function loadAnalysis() {
  const sandbox = { window: {}, URL, Math, Date };
  vm.runInNewContext(readFileSync(path.join(webDir, "write-analysis.js"), "utf8"), sandbox, { filename: "write-analysis.js" });
  return sandbox.window.SAL_WRITE_ANALYSIS;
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

function count(xml, needle) {
  return xml.split(needle).length - 1;
}

function sampleAnalyses(A) {
  let a = A.emptyAnalyses();
  a = A.addItem(a, { tool: "swot", key: "strengths" }, "خبرة الفريق في الفهرسة");
  a = A.addItem(a, { tool: "swot", key: "strengths" }, "مصادر مرجعية قوية");
  a = A.addItem(a, { tool: "swot", key: "weaknesses" }, "ضعف البيانات الوصفية");
  a = A.addItem(a, { tool: "swot", key: "opportunities" }, "رقمنة المجموعات");
  a = A.addItem(a, { tool: "swot", key: "threats" }, "تغير المعايير");
  a = A.setProblem(a, "بطء إدخال البيانات");
  a = A.ensureFishboneBranches(a);
  a = A.setBranchTitle(a, "people", "البشر");
  a = A.addItem(a, { tool: "fishbone", branchId: "people" }, "نقص التدريب");
  a = A.addItem(a, { tool: "fishbone", branchId: "process" }, "خطوات يدوية");
  a = A.addBranch(a);
  a = A.addItem(a, { tool: "fishbone", branchId: "environment" }, "ضغط الوقت");
  a = A.addItem(a, { tool: "scamper", key: "substitute" }, "نموذج إدخال بديل");
  a = A.addItem(a, { tool: "scamper", key: "combine" }, "دمج الفهرسة والمراجعة");
  a = A.addItem(a, { tool: "scamper", key: "adapt" }, "تكييف نموذج MARC");
  a = A.addItem(a, { tool: "scamper", key: "modify" }, "تكبير خطوة المراجعة");
  a = A.addItem(a, { tool: "scamper", key: "otherUse" }, "استخدام السجل في التدريب");
  a = A.addItem(a, { tool: "scamper", key: "eliminate" }, "إلغاء النسخ المكرر");
  a = A.addItem(a, { tool: "scamper", key: "reverse" }, "البدء من المستخدم");
  return a;
}

test("analysis model: empty state has no fake data; add, reorder, remove and normalize items", () => {
  const A = loadAnalysis();
  const empty = A.emptyAnalyses();
  for (const key of A.SWOT_KEYS) assert.deepEqual(Array.from(empty.swot[key]), []);
  for (const key of A.SCAMPER_KEYS) assert.deepEqual(Array.from(empty.scamper[key]), []);
  assert.equal(empty.fishbone.problem, "");
  assert.equal(empty.fishbone.branches.length, 0);
  const normalizedEmpty = A.normalizeAnalyses({});
  assert.deepEqual(JSON.parse(JSON.stringify(normalizedEmpty)), JSON.parse(JSON.stringify(empty)), "missing analyses normalize to empty, not invented content");
  const defaults = A.ensureFishboneBranches(A.emptyAnalyses());
  assert.deepEqual(Array.from(defaults.fishbone.branches.map((b) => b.id)), ["people", "process", "technology", "data"]);
  assert.ok(defaults.fishbone.branches.every((b) => b.items.length === 0 && b.title === ""), "default branches carry no fake items or titles");
  const serverEmpty = normalizeAnalyses(undefined);
  assert.equal(serverEmpty.swot.strengths.length, 0);
  assert.equal(serverEmpty.fishbone.branches.length, 0);

  let a = A.emptyAnalyses();
  a = A.addItem(a, { tool: "swot", key: "strengths" }, "أول بند");
  a = A.addItem(a, { tool: "swot", key: "strengths" }, "ثاني بند");
  a = A.addItem(a, { tool: "swot", key: "strengths" }, "تالت بند");
  a = A.addItem(a, { tool: "swot", key: "strengths" }, "أول بند");
  a = A.addItem(a, { tool: "swot", key: "strengths" }, "   ");
  assert.deepEqual(Array.from(a.swot.strengths), ["أول بند", "ثاني بند", "تالت بند"], "duplicates and empty text are ignored");
  a = A.moveItem(a, { tool: "swot", key: "strengths" }, 0, 1);
  assert.deepEqual(Array.from(a.swot.strengths), ["ثاني بند", "أول بند", "تالت بند"], "move down reorders");
  a = A.moveItem(a, { tool: "swot", key: "strengths" }, 2, -1);
  assert.deepEqual(Array.from(a.swot.strengths), ["ثاني بند", "تالت بند", "أول بند"], "move up reorders");
  a = A.moveItem(a, { tool: "swot", key: "strengths" }, 0, -1);
  assert.deepEqual(Array.from(a.swot.strengths), ["ثاني بند", "تالت بند", "أول بند"], "moving the first item up is a no-op");
  a = A.removeItem(a, { tool: "swot", key: "strengths" }, 1);
  assert.deepEqual(Array.from(a.swot.strengths), ["ثاني بند", "أول بند"], "remove deletes the chosen item");
  a = A.setItem(a, { tool: "swot", key: "strengths" }, 0, "بند معدل");
  assert.equal(a.swot.strengths[0], "بند معدل", "in-place edit updates the item");
});

test("analysis model: Fishbone keeps 4 to 6 branches and SCAMPER/SWOT keep empty cells empty", () => {
  const A = loadAnalysis();
  let a = A.ensureFishboneBranches(A.emptyAnalyses());
  assert.equal(a.fishbone.branches.length, 4);
  a = A.addBranch(a);
  assert.equal(a.fishbone.branches.length, 5);
  assert.equal(a.fishbone.branches[4].id, "environment");
  a = A.addBranch(a);
  assert.equal(a.fishbone.branches.length, 6);
  assert.equal(a.fishbone.branches[5].id, "policy");
  a = A.addBranch(a);
  assert.equal(a.fishbone.branches.length, 6, "never more than 6 branches");
  a = A.removeBranch(a, "policy");
  assert.equal(a.fishbone.branches.length, 5);
  a = A.removeBranch(a, "environment");
  assert.equal(a.fishbone.branches.length, 4);
  a = A.removeBranch(a, "data");
  assert.equal(a.fishbone.branches.length, 4, "never fewer than 4 branches");
  a = A.setProblem(a, "مشكلة <script>alert(1)</script>");
  const html = A.buildFishboneHtml(a, "ar", { font: "Calibri", size: 14, color: "#aa0000", align: "center", dir: "rtl" });
  assert.ok(html.includes("&lt;script&gt;") && !html.includes("<script>"), "user text is escaped in inserted HTML");
  const emptySwot = A.buildSwotHtml(A.emptyAnalyses(), "ar", { dir: "rtl" });
  assert.equal(count(emptySwot, "<td"), 4, "2x2 grid cells exist even when empty");
  for (const key of A.SWOT_KEYS) {
    const L = A.labels("ar");
    assert.ok(emptySwot.includes(L.swot[key]), `SWOT cell label ${key}`);
  }
  assert.ok(!/Lorem|fake|AI generated/i.test(emptySwot), "no fake analysis text");
  const emptyScamper = A.buildScamperHtml(A.emptyAnalyses(), "ar", { dir: "rtl" });
  assert.equal(count(emptyScamper, "<tr>"), 7, "7 SCAMPER rows even when empty");
  assert.ok(!/نموذج جاهز/.test(emptyScamper));
});

test("analysis insertion HTML: SWOT 2x2, Fishbone branches/items and SCAMPER 7 rows in ar/en/fr with chosen style", () => {
  const A = loadAnalysis();
  const a = sampleAnalyses(A);
  const expected = {
    ar: { swot: "تحليل SWOT", fishbone: "تحليل Fishbone", scamper: "تحليل SCAMPER", problem: "بطء إدخال البيانات", branch: "البشر", items: "نقص التدريب" },
    en: { swot: "SWOT analysis", fishbone: "Fishbone analysis", scamper: "SCAMPER analysis", problem: "بطء إدخال البيانات", branch: "البشر", items: "نقص التدريب" },
    fr: { swot: "Analyse SWOT", fishbone: "Analyse Fishbone", scamper: "Analyse SCAMPER", problem: "بطء إدخال البيانات", branch: "البشر", items: "نقص التدريب" }
  };
  for (const lang of ["ar", "en", "fr"]) {
    const fmt = { font: "Calibri", size: 14, color: "#aa0000", align: "center", dir: lang === "ar" ? "rtl" : "ltr" };
    const swot = A.buildSwotHtml(a, lang, fmt);
    assert.ok(swot.includes(`<h2>`), `${lang} SWOT heading`);
    assert.ok(swot.includes(expected[lang].swot), `${lang} SWOT localized heading`);
    assert.ok(swot.includes('data-analysis="swot"') && swot.includes("data-dir=\"" + fmt.dir + "\""));
    assert.equal(count(swot, "<tr>"), 2, `${lang} SWOT has 2 rows`);
    assert.equal(count(swot, "<td"), 4, `${lang} SWOT has 4 cells`);
    assert.ok(swot.includes('data-align="center"') && swot.includes('data-font="Calibri"') && swot.includes('data-size="14"') && swot.includes('data-color="#aa0000"'), `${lang} SWOT keeps chosen font/color/alignment`);
    assert.ok(swot.includes("خبرة الفريق في الفهرسة") && swot.includes("مصادر مرجعية قوية") && swot.includes("رقمنة المجموعات") && swot.includes("تغير المعايير"));

    const fish = A.buildFishboneHtml(a, lang, fmt);
    assert.ok(fish.includes(expected[lang].fishbone), `${lang} Fishbone localized heading`);
    assert.ok(fish.includes('data-analysis="fishbone"'));
    assert.ok(fish.includes(expected[lang].problem) && fish.includes("البشر") && fish.includes("نقص التدريب") && fish.includes("خطوات يدوية") && fish.includes("ضغط الوقت"), `${lang} Fishbone problem, branches and items`);
    assert.equal(count(fish, "<tr>"), 6, `${lang} Fishbone has 1 header row + 5 branches`);
    assert.ok(fish.includes("<thead>") && count(fish, "<th ") === 2, `${lang} Fishbone has branch/items columns`);
    assert.ok(fish.includes(A.branchLabel({ id: "technology", title: "" }, lang, 2)), `${lang} default branch label localized`);

    const scamper = A.buildScamperHtml(a, lang, fmt);
    assert.ok(scamper.includes(expected[lang].scamper), `${lang} SCAMPER localized heading`);
    assert.ok(scamper.includes('data-analysis="scamper"'));
    assert.equal(count(scamper, "<tr>"), 7, `${lang} SCAMPER has 7 rows`);
    assert.equal(count(scamper, "<td"), 14, `${lang} SCAMPER has 2 cells per row`);
    for (const key of A.SCAMPER_KEYS) assert.ok(scamper.includes(A.labels(lang).scamper[key]), `${lang} SCAMPER label ${key}`);
    assert.ok(scamper.includes("نموذج إدخال بديل") && scamper.includes("إلغاء النسخ المكرر"));

    const joined = swot + fish + scamper;
    const clean = sanitizeDraftHtml(joined);
    assert.ok(clean.includes('data-analysis="swot"') && clean.includes('data-analysis="fishbone"') && clean.includes('data-analysis="scamper"'), `${lang} sanitizer keeps analysis table markers`);
    assert.ok(clean.includes('class="w-fmt"') && clean.includes('data-font="Calibri"') && clean.includes('data-color="#aa0000"'), `${lang} sanitizer keeps the chosen run style`);
    assert.ok(clean.includes('data-align="center"') && clean.includes('data-dir="' + fmt.dir + '"'), `${lang} sanitizer keeps alignment and direction`);
  }
});

test("analysis docx export: real w:tbl for SWOT 2x2, Fishbone branch/items and SCAMPER 7 rows, RTL and chosen style", () => {
  const A = loadAnalysis();
  const a = sampleAnalyses(A);
  for (const lang of ["ar", "en", "fr"]) {
    const fmt = { font: "Calibri", size: 14, color: "#aa0000", align: "center", dir: lang === "ar" ? "rtl" : "ltr" };
    const html = sanitizeDraftHtml(
      A.buildSwotHtml(a, lang, fmt) + A.buildFishboneHtml(a, lang, fmt) + A.buildScamperHtml(a, lang, fmt)
    );
    const norm = normalizeDraft({ title: `تحليل ${lang}`, docLang: lang, citationStyle: "apa", html, sources: [], analyses: a });
    assert.ok(norm, `${lang} draft normalizes`);
    assert.equal(norm.draft.analyses.swot.strengths.length, 2, `${lang} SWOT items persist in draft JSON`);
    assert.equal(norm.draft.analyses.fishbone.branches.length, 5, `${lang} Fishbone branches persist in draft JSON`);
    assert.equal(norm.draft.analyses.scamper.reverse.length, 1, `${lang} SCAMPER items persist in draft JSON`);
    const docx = buildDocx(norm.draft, false, new Date("2026-12-29T00:00:00Z"));
    const { files } = readZipStore(Buffer.from(docx.bytes));
    const xml = files["word/document.xml"] || "";
    assert.equal(count(xml, "<w:tbl>"), 3, `${lang} docx has three real tables (SWOT, Fishbone, SCAMPER)`);
    // Split tables in document order: SWOT, Fishbone, SCAMPER (heading paragraphs do not contain w:tbl).
    const tbls = xml.split("<w:tbl>").slice(1).map((part) => part.split("</w:tbl>")[0]);
    assert.equal(tbls.length, 3);
    assert.equal(count(tbls[0], "<w:tr>"), 2, `${lang} SWOT w:tbl has 2 rows`);
    assert.equal(count(tbls[0], "<w:tc>"), 4, `${lang} SWOT w:tbl has 2x2 cells`);
    assert.ok(tbls[0].includes("خبرة الفريق في الفهرسة") && tbls[0].includes("ضعف البيانات الوصفية") && tbls[0].includes("رقمنة المجموعات") && tbls[0].includes("تغير المعايير"));
    assert.equal(count(tbls[1], "<w:tr>"), 6, `${lang} Fishbone w:tbl has 1 header + 5 branch rows`);
    assert.equal(count(tbls[1], "<w:tc>"), 12, `${lang} Fishbone w:tbl has 2 columns`);
    assert.ok(tbls[1].includes("بطء إدخال البيانات") || xml.includes("بطء إدخال البيانات"), `${lang} Fishbone problem in docx`);
    assert.ok(tbls[1].includes("البشر") && tbls[1].includes("نقص التدريب") && tbls[1].includes("خطوات يدوية") && tbls[1].includes("ضغط الوقت"));
    assert.equal(count(tbls[2], "<w:tr>"), 7, `${lang} SCAMPER w:tbl has 7 rows`);
    assert.equal(count(tbls[2], "<w:tc>"), 14, `${lang} SCAMPER w:tbl has 2 columns`);
    assert.ok(tbls[2].includes("نموذج إدخال بديل") && tbls[2].includes("البدء من المستخدم"));
    assert.ok(tbls[0].includes('w:ascii="Calibri"') && tbls[0].includes('w:val="AA0000"') && tbls[0].includes('<w:jc w:val="center"/>'), `${lang} docx table cells use chosen font, color and alignment`);
    if (lang === "ar") {
      assert.equal(count(tbls[0], "<w:bidiVisual/>"), 1, "SWOT table is RTL");
      assert.equal(count(tbls[1], "<w:bidiVisual/>"), 1, "Fishbone table is RTL");
      assert.equal(count(tbls[2], "<w:bidiVisual/>"), 1, "SCAMPER table is RTL");
      assert.ok(tbls[0].includes("<w:bidi/>") && tbls[0].includes("<w:rtl/>"), "Arabic runs are RTL");
    } else {
      assert.ok(!tbls[0].includes("<w:bidiVisual/>"), `${lang} table is LTR`);
    }
  }
});

test("analysis UI assets: local script only, no AI/CDN/library, mobile Fishbone stacks vertically and print tables fit A4", () => {
  for (const rel of ["web/write-analysis.js"]) assert.ok(existsSync(path.join(repoRoot, rel)), `${rel} exists`);
  const analysis = readFileSync(path.join(webDir, "write-analysis.js"), "utf8");
  assert.ok(!/fetch\s*\(|XMLHttpRequest|https?:\/\//.test(analysis), "analysis module has no network code");
  assert.ok(!/Workers AI|env\.AI|@cf\//.test(analysis), "analysis module does not call AI");
  const routes = readFileSync(path.join(repoRoot, "worker/src/routes/write.ts"), "utf8");
  assert.ok(routes.includes('src="/write-analysis.js"'), "editor page loads the analysis module locally");
  const head = /function headStyles\(\): string \{([\s\S]*?)\n\}/.exec(routes);
  assert.ok(head && !/https?:/i.test(head[1]), "no external script in editor head");
  const css = readFileSync(path.join(webDir, "write.css"), "utf8");
  assert.ok(css.includes(".write-swot-grid") && css.includes("grid-template-columns: repeat(2, minmax(0, 1fr))"), "SWOT is a 2x2 grid on screen");
  assert.ok(css.includes(".write-fishbone-diagram") && css.includes(".write-fishbone-branches"), "Fishbone diagram styles exist");
  assert.ok(/@media \(max-width: 600px\) \{[\s\S]*?\.write-fishbone-branches \{ grid-template-columns: minmax\(0, 1fr\); \}/.test(css), "Fishbone branches stack vertically on mobile");
  assert.ok(css.includes(".write-editor table.write-table { width: 100% !important; max-width: 100% !important; table-layout: fixed; border-collapse: collapse; }"), "print CSS fits analysis tables inside the page");
  assert.ok(css.includes("overflow-wrap: anywhere; word-break: break-word;"), "print CSS wraps long cell text");
});

test("analysis pages and draft API in ar/en/fr: panel markup, localization, save, reopen and docx export tables", { skip }, async () => {
  const pages = [
    { href: "/write", title: "أدوات التحليل", insert: "أدرج في النص" },
    { href: "/en/write", title: "Analysis tools", insert: "Insert into text" },
    { href: "/fr/write", title: "Outils d’analyse", insert: "Insérer dans le texte" }
  ];
  for (const page of pages) {
    const res = await fetch(`${baseUrl}${page.href}`, { headers: { accept: "text/html" } });
    assert.equal(res.status, 200, `${page.href} status`);
    const html = await res.text();
    for (const id of ["write-analysis", "write-analysis-heading", "write-analysis-tab-swot", "write-analysis-tab-fishbone", "write-analysis-tab-scamper", "write-analysis-panel", "write-analysis-insert", "write-analysis-status"]) {
      assert.ok(html.includes(`id="${id}"`), `${page.href} has ${id}`);
    }
    assert.ok(html.includes('src="/write-analysis.js"'), `${page.href} loads write-analysis.js`);
    assert.ok(html.includes(page.title), `${page.href} localized title`);
    assert.ok(html.includes(page.insert), `${page.href} localized insert button`);
    assert.ok(!/<script[^>]+src="https?:/i.test(html), `${page.href} has no external script`);
    assert.ok(!/https:\/\/cdn/i.test(html), `${page.href} has no CDN`);
    const cfgMatch = /<script type="application\/json" id="write-config">([\s\S]*?)<\/script>/.exec(html);
    const cfg = JSON.parse(cfgMatch[1]);
    for (const key of ["analysisTitle", "analysisHint", "analysisTabSwot", "analysisTabFishbone", "analysisTabScamper", "analysisAddItem", "analysisInsert", "analysisInserted", "analysisNoItems", "analysisAddBranch", "analysisRemoveBranch", "analysisEmptyItem"]) {
      assert.ok(typeof cfg.strings[key] === "string" && cfg.strings[key].length > 0, `${page.href} string ${key}`);
    }
  }

  // Real draft API roundtrip: create, save, reopen and export.
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `analysis-${suffix}@example.com`;
  const reg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ email, display_name: "محلل اختبار", password: "secret-password-123" })
  });
  assert.equal(reg.status, 201, "register analysis user");
  const setCookie = reg.headers.get("set-cookie") ?? reg.headers.getSetCookie?.()?.[0] ?? "";
  const cookieMatch = /sal-session=([^;]+)/.exec(setCookie);
  assert.ok(cookieMatch, "session cookie");
  const cookie = `sal-session=${cookieMatch[1]}`;
  const page = await fetch(`${baseUrl}/write`, { headers: { accept: "text/html", cookie } });
  const pageHtml = await page.text();
  const csrf = /<meta name="sal-csrf" content="([^"]+)"/.exec(pageHtml)?.[1];
  assert.ok(csrf, "csrf token");

  const A = loadAnalysis();
  const a = sampleAnalyses(A);
  // Invalid input is sanitized/capped on the server; empty fields stay empty.
  const dirty = JSON.parse(JSON.stringify(a));
  dirty.swot.strengths.push("   ");
  dirty.fishbone.branches.push({ id: "x1", title: "فرع زائد", items: ["بند"] }, { id: "x2", title: "زائد 2", items: ["بند"] }, { id: "x3", title: "زائد 3", items: ["بند"] });
  const fmt = { font: "Times New Roman", size: 16, color: "#0055aa", align: "right", dir: "rtl" };
  const html = sanitizeDraftHtml(A.buildSwotHtml(a, "ar", fmt) + A.buildFishboneHtml(a, "ar", fmt) + A.buildScamperHtml(a, "ar", fmt));
  const payload = { title: "مسودة أدوات التحليل", docLang: "ar", citationStyle: "apa", html, sources: [], analyses: dirty };
  const save = await fetch(`${baseUrl}/api/write/draft`, {
    method: "PUT",
    headers: { "content-type": "application/json", accept: "application/json", cookie, "x-csrf-token": csrf },
    body: JSON.stringify(payload)
  });
  assert.equal(save.status, 200, "save draft with analyses");
  const saved = await save.json();
  assert.equal(saved.draft.analyses.swot.strengths.length, 2, "blank SWOT item dropped");
  assert.deepEqual(Array.from(saved.draft.analyses.scamper.substitute), ["نموذج إدخال بديل"]);
  assert.equal(saved.draft.analyses.fishbone.branches.length, 6, "Fishbone branches capped at 6");
  assert.equal(saved.draft.analyses.fishbone.problem, "بطء إدخال البيانات");

  const reopened = await fetch(`${baseUrl}/api/write/draft`, { headers: { accept: "application/json", cookie } });
  assert.equal(reopened.status, 200);
  const loaded = await reopened.json();
  assert.equal(loaded.exists, true);
  assert.equal(loaded.draft.title, "مسودة أدوات التحليل");
  assert.equal(loaded.draft.analyses.swot.strengths[0], "خبرة الفريق في الفهرسة");
  assert.equal(loaded.draft.analyses.swot.threats[0], "تغير المعايير");
  assert.equal(loaded.draft.analyses.fishbone.branches.length, 6);
  assert.equal(loaded.draft.analyses.fishbone.branches.find((b) => b.id === "people").items[0], "نقص التدريب");
  assert.equal(loaded.draft.analyses.scamper.reverse[0], "البدء من المستخدم");
  assert.ok(loaded.draft.html.includes('data-analysis="swot"') && loaded.draft.html.includes('data-analysis="fishbone"') && loaded.draft.html.includes('data-analysis="scamper"'));

  const exp = await fetch(`${baseUrl}/api/write/export`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
    body: JSON.stringify({ title: payload.title, docLang: "ar", citationStyle: "apa", html, sources: [], includeReport: false })
  });
  assert.equal(exp.status, 200, "export docx with analysis tables");
  const bytes = Buffer.from(await exp.arrayBuffer());
  const { files } = readZipStore(bytes);
  const xml = files["word/document.xml"] || "";
  assert.equal(count(xml, "<w:tbl>"), 3, "exported API docx has 3 real w:tbl tables");
  assert.ok(xml.includes("خبرة الفريق في الفهرسة") && xml.includes("نقص التدريب") && xml.includes("نموذج إدخال بديل"));
  assert.ok(xml.includes('<w:bidiVisual/>'));
});
