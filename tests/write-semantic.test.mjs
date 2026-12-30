import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const skip = process.env.SKIP_API_TESTS === "1";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

function loadSemantic() {
  let fetchCalls = 0;
  const sandbox = {
    window: {},
    Date,
    Math,
    setTimeout,
    clearTimeout,
    fetch: () => { fetchCalls += 1; throw new Error("search must never use fetch"); },
    XMLHttpRequest: function () { throw new Error("search must never use XHR"); }
  };
  vm.runInNewContext(read("web/write-semantic.js"), sandbox, { filename: "write-semantic.js" });
  return { S: sandbox.window.SAL_WRITE_SEMANTIC, fetchCalls: () => fetchCalls };
}

function arabicDraft(html, title = "مسودة") {
  return {
    uiLang: "ar",
    draft: {
      title,
      docLang: "ar",
      html,
      sources: [],
      analyses: null
    },
    snapshots: []
  };
}

test("semantic normalization: Arabic tashkeel, hamza, ta marbuta, ya, tatweel and Arabic/Hindi digits", () => {
  const { S } = loadSemantic();
  assert.equal(S.normalize("كَتَبَ أَحْمَدُ إِلَى آلِ ١٢٣ ـــ"), "كتب احمد الي ال 123");
  assert.equal(S.normalize("إِنَّ الْفِهْرِسَةَ"), "ان الفهرسه");
  assert.equal(S.normalize("مُؤَسَّسَةٌ"), "موسسه");
  assert.equal(S.normalize("مكتبة"), "مكتبه");
  assert.equal(S.normalize("مستشفى"), "مستشفي");
  assert.equal(S.normalize("٠١٢٣٤٥٦٧٨٩"), "0123456789");
  assert.equal(S.normalize("۰۱۲۳۴۵۶۷۸۹"), "0123456789");
  assert.equal(S.normalize("  أَبْجَد   هَوَّزْ  "), "ابجد هوز");
  assert.equal(S.normalizeLatin("  Café   ÉTUDE  "), "cafe etude");
  assert.equal(S.normalizeLatin("Méthode d’évaluation"), "methode d evaluation");
  assert.equal(S.normalize("لِلْفَهَارِسِ"), "للفهارس");
});

test("semantic roots and hand-written synonyms in Arabic, English and French", () => {
  const { S } = loadSemantic();
  assert.equal(S.stemArabic("الفهارس"), "فهارس");
  assert.equal(S.stemArabic("للمكتبات"), "مكتب");
  assert.equal(S.stemArabic("والكشاف"), "كشاف");
  assert.equal(S.stemArabic("المكتبة"), "مكتب");
  assert.equal(S.stemArabic("كتاب"), "كتاب");
  assert.equal(S.stemArabic("كشاف"), "كشاف");
  assert.equal(S.stemLatin("classifications").startsWith("class"), true);
  assert.equal(S.stemLatin("recherches"), "cherch");

  const docs = S.collectDocuments(arabicDraft(
    "<p>هذا مصدر مهم عن المكتبة الرقمية.</p><p>في الفصل الثاني نتحدث عن الفهرس والتصنيف والمنهج.</p>",
    "دراسة"
  ));
  const idx = S.buildIndex(docs);
  const byTerm = (q) => S.search(idx, q).results.map((r) => r.snippet);

  assert.ok(S.search(idx, "مرجع").total > 0, "مرجع finds مصدر through synonyms");
  assert.match(S.search(idx, "مرجع").results[0].snippet, /مصدر/);
  assert.ok(S.search(idx, "كشاف").total > 0, "كشاف finds الفهرس through synonyms");
  assert.match(S.search(idx, "كشاف").results[0].snippet, /الفهرس/);
  assert.ok(S.search(idx, "تبويب").total > 0, "تبويب finds التصنيف through synonyms");
  assert.match(S.search(idx, "تبويب").results[0].snippet, /التصنيف/);
  assert.ok(S.search(idx, "طريقة").total > 0, "طريقة finds المنهج through synonyms");
  assert.match(S.search(idx, "طريقة").results[0].snippet, /المنهج/);
  assert.ok(byTerm("الفهارس").some((t) => /الفهرس/.test(t)), "plural/index root reaches الفهرس");

  const multi = S.collectDocuments({
    uiLang: "en",
    draft: {
      title: "Research methods and sources", docLang: "en",
      html: "<p>This study uses a qualitative approach and one main reference.</p><p>La méthode de recherche et les références bibliographiques.</p>",
      sources: [], analyses: null
    },
    snapshots: []
  });
  const multiIdx = S.buildIndex(multi);
  assert.ok(S.search(multiIdx, "study").total > 0, "English synonym research/study works");
  assert.ok(S.search(multiIdx, "references").total > 0, "French/English reference synonym works");
  assert.ok(S.search(multiIdx, "méthodes").total > 0, "French accented méthode/méthode works");
  assert.ok(S.search(multiIdx, "approches").total > 0, "French approach/approche synonym works");
});

test("semantic three match levels: typo, phrase, all words and BM25 ranking with title/heading boost", () => {
  const { S } = loadSemantic();
  const docs = S.collectDocuments(arabicDraft(
    "<h1>مقدمة في الفهرس</h1><p>المكتبات تستخدم الفهرس والكشاف. هذا النص يشرح التصنيف في المكتبة الرقمية.</p>",
    "مسودة"
  ));
  const idx = S.buildIndex(docs);
  const typo = S.search(idx, "الفهرص");
  assert.ok(typo.total > 0, "one-letter typo finds الفهرس");
  assert.equal(typo.results[0].matchKind, "fuzzy");
  assert.match(typo.results[0].snippet, /الفهرس/);

  const phrase = S.search(idx, "الفهرس والكشاف");
  assert.equal(phrase.results[0].matchKind, "phrase");
  assert.match(phrase.results[0].snippet, /الفهرس والكشاف/);

  const words = S.search(idx, "المكتبات التصنيف");
  assert.equal(words.total, 1);
  assert.equal(words.results[0].matchKind, "all");

  const phraseVsWords = S.buildIndex(S.collectDocuments(arabicDraft(
    "<p>هذا شرح المكتبة الرقمية.</p>",
    "نص"
  )));
  assert.equal(S.search(phraseVsWords, "شرح المكتبة").results[0].matchKind, "phrase");

  // BM25: a short doc with the term beats a much longer doc with one mention.
  const bm25Docs = S.collectDocuments({
    uiLang: "ar",
    draft: { title: "نص طويل", docLang: "ar", html: "<p>مكتبة " + "كلمة ".repeat(220) + "</p>", sources: [], analyses: null },
    snapshots: [
      { id: "snap-a", name: "قصير", createdAt: "2026-12-29T10:00:00Z", content: { title: "قصير", docLang: "ar", html: "<p>مكتبة قصيرة</p>" } },
      { id: "snap-b", name: "عنوان مكتبة", createdAt: "2026-12-29T09:00:00Z", content: { title: "عنوان مكتبة", docLang: "ar", html: "<p>" + "كلمة ".repeat(80) + "</p>" } }
    ]
  });
  const bm25Idx = S.buildIndex(bm25Docs);
  const ranked = S.search(bm25Idx, "مكتبة");
  assert.ok(ranked.results.length >= 3);
  const first = ranked.results[0];
  assert.ok(first.docId === "snap:snap-a" || first.docId === "snap:snap-b", "short/title snapshot ranks above the long draft, first=" + first.docId);
  const longDraft = ranked.results.find((r) => r.docId === "draft");
  assert.ok(longDraft && ranked.results.indexOf(longDraft) === ranked.results.length - 1, "long draft ranks last");
  assert.ok(ranked.results[0].score >= ranked.results[1].score);
  assert.ok(S.search(bm25Idx, "مكتبة").results.some((r) => r.docId === "snap:snap-a"));

  // Heading boost: same term in a heading is preferred over body-only.
  const headingIdx = S.buildIndex(S.collectDocuments({
    uiLang: "ar",
    draft: { title: "مسودة", docLang: "ar", html: "<h1>الفهرس</h1><p>نص قصير</p>", sources: [], analyses: null },
    snapshots: [{ id: "snap-c", name: "بدون عنوان", createdAt: "2026-12-29T10:00:00Z", content: { title: "بدون", docLang: "ar", html: "<p>الفهرس</p>" } }]
  }));
  const headingRanked = S.search(headingIdx, "الفهرس");
  assert.equal(headingRanked.results[0].docId, "draft", "heading occurrence beats plain body occurrence");
});

test("semantic auto-index rebuild after edit, snapshots, reading list, analysis and filters", () => {
  const { S } = loadSemantic();
  const before = S.collectDocuments(arabicDraft("<p>نص قديم عن المكتبة.</p>", "قديم"));
  const idxBefore = S.buildIndex(before);
  assert.equal(S.search(idxBefore, "الببليوغرافيا").total, 0);

  const after = S.collectDocuments(arabicDraft("<p>نص جديد فيه الببليوغرافيا الوصفية.</p>", "جديد"));
  const idxAfter = S.buildIndex(after);
  assert.ok(S.search(idxAfter, "الببليوجرافيا").total > 0, "rebuilt index finds the edited word even with a small spelling difference");

  const docs = S.collectDocuments({
    uiLang: "ar",
    draft: {
      title: "مسودة",
      docLang: "ar",
      html: "<p>نص المسودة الحالي عن الفهرسة.</p>",
      sources: [
        { id: "src-a1", title: "مرجع في الفهرس", authors: ["أحمد"], kind: "link", url: "https://example.org", read: true },
        { id: "src-a2", title: "منهج البحث العلمي", authors: ["سارة"], kind: "manual", publisher: "دار", year: "2020" }
      ],
      analyses: {
        swot: { strengths: ["تنظيم مصادر المعلومات"], weaknesses: [], opportunities: [], threats: [] },
        fishbone: { problem: "ضعف الفهرس", branches: [{ id: "b1", title: "قصور التصنيف", items: ["غياب التبويب"] }] },
        scamper: { substitute: [], combine: [], adapt: [], modify: [], otherUse: [], eliminate: [], reverse: [] }
      }
    },
    snapshots: [
      { id: "snap-old", name: "نسخة ديسمبر", createdAt: "2026-12-01T10:00:00Z", content: { title: "قديم", docLang: "ar", html: "<p>التبويب في المكتبة الرقمية القديمة</p>" } },
      { id: "snap-new", name: "نسخة جديدة", createdAt: "2026-12-30T10:00:00Z", content: { title: "جديد", docLang: "fr", html: "<p>La classification des sources</p>" } }
    ]
  });
  const idx = S.buildIndex(docs);

  const snap = S.search(idx, "الرقمية");
  assert.equal(snap.results[0].group, "snapshots");
  assert.equal(snap.results[0].meta.snapshotId, "snap-old");
  assert.ok(snap.results[0].position > 0);
  assert.ok(snap.results[0].highlightEnd > snap.results[0].highlightStart, "snapshot result has a highlighted match");

  const reading = S.search(idx, "البحث العلمي");
  assert.ok(reading.results.length > 0);
  assert.equal(reading.results[0].group, "reading");
  assert.equal(reading.results[0].meta.sourceId, "src-a2");
  assert.equal(S.search(idx, "مرجع").groups.reading.some((r) => r.meta.sourceId === "src-a1"), true);

  const analysis = S.search(idx, "مصادر");
  assert.ok(analysis.groups.analysis.some((r) => r.docId === "analysis:swot"));
  assert.ok(S.search(idx, "التبويب").groups.analysis.some((r) => r.docId === "analysis:fishbone"));

  const recentSnapshot = S.search(idx, "classification", { place: "snapshots", snapshotDate: "2026-12-30" });
  assert.equal(recentSnapshot.total, 1);
  assert.equal(recentSnapshot.results[0].meta.snapshotId, "snap-new");
  const oldSnapshot = S.search(idx, "الرقمية", { place: "snapshots", snapshotDate: "2026-12-30" });
  assert.equal(oldSnapshot.total, 0, "snapshot date filter excludes older snapshots");
  const oldIncluded = S.search(idx, "الرقمية", { place: "snapshots", snapshotDate: "2026-11-01" });
  assert.equal(oldIncluded.total, 1);
  assert.equal(S.search(idx, "classification", { lang: "fr" }).total, 1);
  assert.equal(S.search(idx, "classification", { lang: "ar" }).total, 0);
  assert.equal(S.search(idx, "الرقمية", { place: "draft" }).total, 0);
  assert.ok(S.search(idx, "الفهرسة", { place: "draft" }).total >= 1);
});

test("semantic edge cases: empty, large 256KB chunked index, English/French, tables and zero fetch", () => {
  const { S, fetchCalls } = loadSemantic();

  const emptyIdx = S.buildIndex(S.collectDocuments(arabicDraft("", "")));
  assert.equal(S.search(emptyIdx, "أي شيء").total, 0);
  assert.equal(S.search(emptyIdx, "").results.length, 0);
  assert.equal(S.search(null, "مكتبة").total, 0);
  const noHit = S.search(emptyIdx, "مكتبه");
  assert.ok(Array.isArray(noHit.suggestions), "no-results always returns a suggestions array");

  const tableText = S.extractText("<table><tr><th>مصدر</th><th>مرجع</th></tr><tr><td>فهرس</td><td>كشاف</td></tr></table>");
  assert.match(tableText, /مصدر/);
  assert.match(tableText, /مرجع/);
  assert.doesNotMatch(tableText, /مصدرمرجع/, "table cells never merge into one word");
  const tableIdx = S.buildIndex(S.collectDocuments(arabicDraft("<table><tr><td>مصدر</td><td>مرجع</td></tr><tr><td>فهرس</td><td>كشاف</td></tr></table>")));
  assert.ok(S.search(tableIdx, "مصدر").total > 0);
  assert.ok(S.search(tableIdx, "كشاف").total > 0);

  const latinIdx = S.buildIndex(S.collectDocuments({
    uiLang: "fr",
    draft: {
      title: "Research", docLang: "en",
      html: "<p>The classification of library sources uses a clear method.</p><p>La recherche Scientifique utilise une méthode claire d’évaluation.</p>",
      sources: [], analyses: null
    },
    snapshots: []
  }));
  assert.ok(S.search(latinIdx, "Classify").total >= 0, "fuzzy/English query never throws");
  assert.ok(S.search(latinIdx, "classification").total > 0);
  assert.ok(S.search(latinIdx, "methodes").total > 0, "French methodes reaches méthode");
  assert.ok(S.search(latinIdx, "recherche").total > 0);

  // Large 256KB draft: chunked builder finishes in more than one step, progress advances, target still found.
  const filler = "كلمة نص طويل في المسودة ".repeat(10000);
  const target = "الهدف الفريد في آخر المسودة الكبيرة";
  const bigHtml = "<p>" + filler + target + "</p>";
  assert.ok(Buffer.byteLength(bigHtml, "utf8") >= 250 * 1024, "test draft is near the 256KB limit");
  const bigDocs = S.collectDocuments(arabicDraft(bigHtml, "مسودة كبيرة"));
  const builder = S.createBuilder(bigDocs);
  let steps = 0;
  let sawProgress = 0;
  while (!builder.step(1)) {
    steps += 1;
    sawProgress = Math.max(sawProgress, builder.progress());
    assert.ok(steps < 5000, "large index must not hang");
  }
  assert.ok(steps > 1, "large draft is indexed in chunks, not one blocking call");
  assert.ok(sawProgress > 0 && sawProgress < 1, "progress advances during chunked indexing");
  const bigIdx = builder.index;
  const bigHit = S.search(bigIdx, "الفريد");
  assert.equal(bigHit.total, 1);
  assert.ok(bigHit.results[0].position > 200000);
  assert.equal(bigHit.results[0].matchKind, "all");

  // No network calls happened anywhere during collect/build/search/suggest.
  assert.equal(fetchCalls(), 0, "semantic module makes zero network calls");
  const moduleSource = read("web/write-semantic.js");
  assert.doesNotMatch(moduleSource, /\bfetch\s*\(|XMLHttpRequest/);
  assert.match(moduleSource, /SAL_WRITE_SEMANTIC/);
});

test("semantic UI wiring: keyboard shortcuts, offline cache, RTL/mobile and search block without network", () => {
  const js = read("web/write.js");
  const css = read("web/write.css");
  const sw = read("web/write-sw.js");
  const page = read("worker/src/routes/write.ts");
  const semanticBlockStart = js.indexOf("// ---- local semantic search");
  const semanticBlockEnd = js.indexOf("// Ctrl/Cmd+Shift+F opens local semantic search");
  assert.ok(semanticBlockStart > 0 && semanticBlockEnd > semanticBlockStart);
  const semanticBlock = js.slice(semanticBlockStart, semanticBlockEnd);
  assert.doesNotMatch(semanticBlock, /\bfetch\s*\(|XMLHttpRequest/, "search UI code makes no network request");

  assert.match(js, /Ctrl\/Cmd\+Shift\+F opens local semantic search/);
  assert.match(js, /event\.shiftKey/);
  assert.match(js, /openSemanticSearch\(\)/);
  assert.match(js, /findPanel\.hidden = false/);
  assert.match(js, /ArrowDown/);
  assert.match(js, /ArrowUp/);
  assert.match(js, /event\.key === "Escape"/);
  assert.match(js, /function scheduleSemanticIndex/);
  assert.match(js, /scheduleSemanticIndex\(900\)/);
  assert.match(js, /scheduleSemanticIndex\(650\)/);
  assert.match(js, /requestIdleCallback|setTimeout\(step, 0\)/);
  assert.match(js, /SEM_DB = "sal-write-semantic-v1"/);
  assert.match(js, /idbPutSemanticIndex/);
  assert.match(js, /SEM_RECENT_KEY/);
  assert.match(js, /slice\(0, 8\)/);
  assert.match(js, /function goToDraftResult/);
  assert.match(js, /function openSnapshotSearchResult/);
  assert.match(js, /function wrapFirstTextMatch/);
  assert.match(js, /function runSemanticSearch/);
  assert.match(js, /function loadComments\(\) \{[\s\S]*?!state\.online \|\| navigator\.onLine === false/);
  assert.match(js, /function loadShares\(\) \{[\s\S]*?!state\.online \|\| navigator\.onLine === false/);

  assert.match(css, /\.write-semantic-panel/);
  assert.match(css, /\.write-semantic-result/);
  assert.match(css, /\.write-semantic-snippet mark/);
  assert.match(css, /@media \(max-width: 480px\)/);
  assert.match(css, /\.write-semantic-panel input\[type="search"\]/);

  assert.match(sw, /\/write-semantic\.js/);
  assert.match(page, /\/write-semantic\.js/);
  assert.match(page, /write-semantic-panel/);
  assert.match(page, /semanticTitle:/);
  assert.match(page, /write-semantic\.js.*defer.*write\.js/s);
});

test("semantic page rendering: panel present in ar/en/fr with RTL/LTR, strings and noindex editor", { skip }, async () => {
  for (const [pathname, lang, dir, title] of [
    ["/write", "ar", "rtl", "البحث الدلالي المحلي"],
    ["/en/write", "en", "ltr", "Local semantic search"],
    ["/fr/write", "fr", "ltr", "Recherche sémantique locale"]
  ]) {
    const res = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" } });
    assert.equal(res.status, 200, pathname);
    const html = await res.text();
    assert.match(html, new RegExp(`<html[^>]*lang="${lang}"[^>]*dir="${dir}"|<html[^>]*dir="${dir}"[^>]*lang="${lang}"`));
    assert.match(html, /id="write-semantic-panel"/);
    assert.match(html, new RegExp(title));
    assert.match(html, /src="\/write-semantic\.js" defer/);
    assert.match(html, /id="write-semantic-input"/);
    assert.match(html, /id="write-semantic-place"/);
    assert.match(html, /id="write-semantic-lang"/);
    assert.match(html, /id="write-semantic-date"/);
    assert.match(html, /data-offline-version="2026-12-30-search-2"/);
    assert.match(html, /noindex, nofollow/);
  }
});
