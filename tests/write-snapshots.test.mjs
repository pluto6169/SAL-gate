import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import { normalizeDraft, enforceSnapshots, WRITE_SNAPSHOT_MAX_BYTES } from "../worker/src/lib/write.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const webDir = path.join(repoRoot, "web");
const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const skip = process.env.SKIP_API_TESTS === "1";

function loadSnapshots() {
  const sandbox = {
    window: {},
    Date,
    Math,
    TextEncoder,
    encodeURIComponent,
    unescape,
    Array,
    JSON,
    Promise
  };
  vm.runInNewContext(readFileSync(path.join(webDir, "write-snapshots.js"), "utf8"), sandbox, { filename: "write-snapshots.js" });
  return sandbox.window.SAL_WRITE_SNAPSHOTS;
}

function readZipStore(buf) {
  const files = {};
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
    pos = start + size;
  }
  return files;
}

function sampleDraft(html = "<p>الفقرة الأولى من المسودة</p><p>الفقرة الثانية</p>") {
  return {
    title: "مسودة اختبار",
    docLang: "ar",
    citationStyle: "apa",
    html,
    sources: [
      { id: "src-link1", authors: ["أحمد علي"], year: "2021", title: "مصدر قراءة", publisher: "", page: "", url: "https://example.org/a", doi: "", kind: "link", read: true, pdfId: "", pdfName: "" }
    ],
    analyses: {
      swot: { strengths: ["قوة"], weaknesses: [], opportunities: [], threats: [] },
      fishbone: { problem: "", branches: [] },
      scamper: { substitute: [], combine: [], adapt: [], modify: [], otherUse: [], eliminate: [], reverse: [] }
    }
  };
}

function snapWithTime(S, draft, index, name = "", auto = false) {
  const createdAt = new Date(Date.UTC(2026, 0, 1, 0, index, 0)).toISOString();
  return S.makeSnapshot(draft, { id: `snap-test-${index}`, createdAt, name, auto, seq: index + 1 });
}

test("snapshot model: full copy with text, analyses, reading list, image refs; empty and named display", () => {
  const S = loadSnapshots();
  assert.deepEqual(Array.from(S.emptySnapshots()), []);
  const html = '<p>الفقرة الأولى</p><p>نص عربي طويل جدًا لاختبار الاسم التلقائي المأخوذ من أول أربعين حرفًا من المسودة الحالية</p><figure data-image-id="img-abc123"><img data-image-id="img-abc123" alt="صورة"></figure>';
  const draft = sampleDraft(html);
  const snap = S.makeSnapshot(draft, { id: "snap-first1", createdAt: "2026-01-01T10:00:00.000Z", seq: 1 });
  assert.equal(snap.id, "snap-first1");
  assert.equal(snap.content.title, "مسودة اختبار");
  assert.equal(snap.content.docLang, "ar");
  assert.equal(snap.content.citationStyle, "apa");
  assert.equal(snap.content.html, html);
  assert.equal(snap.content.sources.length, 1);
  assert.equal(snap.content.sources[0].kind, "link");
  assert.equal(snap.content.sources[0].read, true);
  assert.equal(snap.content.analyses.swot.strengths[0], "قوة");
  assert.deepEqual(Array.from(snap.images), ["img-abc123"]);
  assert.ok(snap.words > 0, "words counted");
  assert.equal(snap.name, "");
  const autoName = S.displayName(snap, "نسخة {n}");
  assert.equal(Array.from(autoName).length, 40, "automatic name is the first 40 characters of the text");
  assert.ok(autoName.startsWith("الفقرة الأولى"));
  const named = S.makeSnapshot(draft, { name: "  نسخة قبل التعديل  ", seq: 2 });
  assert.equal(S.displayName(named, "نسخة {n}"), "نسخة قبل التعديل");
  const empty = S.makeSnapshot({ title: "", docLang: "en", citationStyle: "mla", html: "", sources: [], analyses: null }, { seq: 7 });
  assert.equal(empty.words, 0);
  assert.equal(S.displayName(empty, "Snapshot {n}"), "Snapshot 7");
  assert.equal(S.plainTextExport(empty), "\n");
  const text = S.plainTextExport(snap);
  assert.ok(text.includes("مسودة اختبار") && text.includes("الفقرة الأولى") && text.includes("نص عربي طويل"));
  const parsed = normalizeDraft({ ...draft, snapshots: [snap] });
  assert.ok(parsed && parsed.draft.snapshots.length === 1);
  assert.ok(parsed.draft.snapshots[0].content.html.includes("<p>الفقرة الأولى</p>") && parsed.draft.snapshots[0].content.html.includes('data-image-id="img-abc123"'), "snapshot html survives server normalization");
  assert.equal(parsed.draft.snapshots[0].images[0], "img-abc123");
  assert.equal(parsed.draft.snapshots[0].content.analyses.swot.strengths[0], "قوة");
});

test("snapshot limits: 20 per draft, oldest unnamed removed, named snapshots kept, size errors clear", () => {
  const S = loadSnapshots();
  const draft = sampleDraft();
  let list = S.emptySnapshots();
  let lastRemoved = 0;
  for (let i = 0; i < 25; i++) {
    const res = S.addSnapshot(list, snapWithTime(S, draft, i));
    assert.equal(res.ok, true);
    list = res.list;
    lastRemoved += res.removed;
  }
  assert.equal(list.length, S.MAX_SNAPSHOTS);
  assert.equal(list[0].id, "snap-test-24", "newest first");
  assert.ok(list.every((s) => s.id !== "snap-test-0" && s.id !== "snap-test-4"), "oldest unnamed removed");
  assert.ok(lastRemoved >= 5);

  // A named oldest snapshot survives cleanup.
  let withNamed = [];
  const first = snapWithTime(S, draft, 0, "مهمة");
  withNamed = S.addSnapshot(withNamed, first).list;
  for (let i = 1; i < 24; i++) {
    const res = S.addSnapshot(withNamed, snapWithTime(S, draft, i));
    assert.equal(res.ok, true);
    withNamed = res.list;
  }
  assert.equal(withNamed.length, 20);
  assert.ok(withNamed.some((s) => s.id === "snap-test-0" && s.name === "مهمة"), "named snapshot is not removed");
  assert.ok(!withNamed.some((s) => s.id === "snap-test-1" || s.id === "snap-test-4"), "oldest unnamed removed first");

  // 20 named snapshots: a new unnamed one is refused with a clear code.
  let allNamed = [];
  for (let i = 0; i < 20; i++) {
    const res = S.addSnapshot(allNamed, snapWithTime(S, draft, i, `نسخة ${i}`));
    assert.equal(res.ok, true);
    allNamed = res.list;
  }
  assert.equal(allNamed.length, 20);
  const refused = S.addSnapshot(allNamed, snapWithTime(S, draft, 20));
  assert.equal(refused.ok, false);
  assert.equal(refused.code, "snapshot_limit_named");
  assert.equal(refused.list.length, 20);

  // A single snapshot larger than the per-snapshot limit is refused.
  const huge = S.makeSnapshot(sampleDraft(`<p>${"ن".repeat(80000)}</p>`), { seq: 1 });
  const tooBig = S.addSnapshot([], huge);
  assert.equal(tooBig.ok, false);
  assert.equal(tooBig.code, "snapshot_too_large");
  assert.ok(WRITE_SNAPSHOT_MAX_BYTES === S.MAX_SNAPSHOT_BYTES);

  // Total size limit: large named snapshots cannot grow past 1 MiB.
  const chunk = "ب".repeat(40000); // ~80 KB per snapshot in UTF-8
  let bigNamed = [];
  for (let i = 0; i < 20; i++) {
    const snap = snapWithTime(S, sampleDraft(`<p>${chunk} ${i}</p>`), i, `كبيرة ${i}`);
    const res = S.addSnapshot(bigNamed, snap);
    if (!res.ok) {
      assert.equal(res.code, "snapshot_total_limit");
      break;
    }
    bigNamed = res.list;
  }
  assert.ok(S.totalSize(bigNamed) <= S.MAX_TOTAL_BYTES, "total snapshot bytes stay inside the limit");

  // Rename, remove and sequence helpers.
  const renamed = S.renameSnapshot(withNamed, "snap-test-23", "  اسمها الجديد ");
  assert.equal(renamed.find((s) => s.id === "snap-test-23").name, "اسمها الجديد");
  const removed = S.removeSnapshot(renamed, "snap-test-23");
  assert.ok(!removed.some((s) => s.id === "snap-test-23"));
  assert.equal(S.nextSeq(withNamed), 25);

  // Server-side enforcement mirrors the pure rules.
  const serverList = [];
  for (let i = 0; i < 24; i++) {
    serverList.push({ ...S.normalizeSnapshot(snapWithTime(S, draft, i)), createdAt: new Date(Date.UTC(2026, 0, 1, 0, i, 0)).toISOString() });
  }
  const serverCheck = enforceSnapshots(serverList);
  assert.equal(serverCheck.ok, true);
  assert.equal(serverCheck.snapshots.length, 20);
  const namedServer = serverList.map((s, i) => (i === 0 ? { ...s, name: "محفوظة" } : s));
  const checkedNamed = enforceSnapshots(namedServer);
  assert.equal(checkedNamed.ok, true);
  assert.ok(checkedNamed.snapshots.some((s) => s.name === "محفوظة"), "server keeps the named snapshot");
});

test("automatic snapshot logic: only after a change and at most every 10 minutes", () => {
  const S = loadSnapshots();
  assert.equal(S.AUTO_INTERVAL_MS, 10 * 60 * 1000);
  const a = S.signature(sampleDraft("<p>نص أول</p>"));
  const b = S.signature(sampleDraft("<p>نص ثان</p>"));
  const aa = S.signature(sampleDraft("<p>نص أول</p>"));
  assert.equal(a, aa);
  assert.notEqual(a, b);
  const t0 = Date.UTC(2026, 0, 1, 10, 0, 0);
  assert.equal(S.shouldAutoSnapshot(a, a, t0, t0 + 600000), false, "no change means no snapshot");
  assert.equal(S.shouldAutoSnapshot(a, b, t0, t0 + 600000), true, "changed after 10 minutes");
  assert.equal(S.shouldAutoSnapshot(a, b, t0, t0 + 599999), false, "changed before 10 minutes");
  assert.equal(S.shouldAutoSnapshot("", b, 0, t0), true, "first change with no previous auto snapshot");
  assert.equal(S.shouldAutoSnapshot(a, "", 0, t0), false, "empty signature is ignored");
});

test("paragraph diff: added, removed and unchanged paragraphs in Arabic and English", () => {
  const S = loadSnapshots();
  const oldHtml = "<p>الفقرة الأولى</p><p>الفقرة الثانية</p><p>الفقرة الثالثة</p>";
  const newHtml = "<p>الفقرة الأولى</p><p>الفقرة الثانية المعدلة</p><p>الفقرة الثالثة</p><p>فقرة جديدة</p>";
  const diff = S.diffHtml(oldHtml, newHtml);
  assert.equal(diff.added, 2);
  assert.equal(diff.removed, 1);
  assert.equal(diff.unchanged, 2);
  const types = diff.entries.map((e) => `${e.type}:${e.text}`);
  assert.deepEqual(Array.from(types), [
    "same:الفقرة الأولى",
    "removed:الفقرة الثانية",
    "added:الفقرة الثانية المعدلة",
    "same:الفقرة الثالثة",
    "added:فقرة جديدة"
  ]);
  const emptyDiff = S.diffHtml("", "");
  assert.equal(emptyDiff.entries.length, 0);
  assert.equal(emptyDiff.added + emptyDiff.removed, 0);
  const addAll = S.diffHtml("", "<h2>عنوان</h2><p>سطر</p>");
  assert.equal(addAll.added, 2);
  assert.equal(addAll.removed, 0);
  const tableDiff = S.diffHtml('<table class="write-table"><tr><td>خلية أولى</td><td>خلية ثانية</td></tr></table>', '<table class="write-table"><tr><td>خلية أولى</td><td>خلية ثانية</td></tr><tr><td>خلية ثالثة</td><td>خلية رابعة</td></tr></table>');
  assert.equal(tableDiff.added, 2);
  assert.equal(tableDiff.removed, 0);
  assert.equal(tableDiff.unchanged, 2);
  const english = S.diffHtml("<p>Alpha</p><p>Beta</p>", "<p>Alpha</p><p>Gamma</p>");
  assert.deepEqual(Array.from(english.entries.map((e) => e.type)), ["same", "removed", "added"]);
});

test("snapshot pages and draft API in ar/en/fr: markup, scripts, storage, reopen, limits and docx export", { skip }, async () => {
  const pages = [
    { href: "/write", title: "النسخ المحفوظة", save: "حفظ نسخة" },
    { href: "/en/write", title: "Saved snapshots", save: "Save snapshot" },
    { href: "/fr/write", title: "Copies enregistrées", save: "Enregistrer une copie" }
  ];
  const stringKeys = [
    "snapshotsTitle", "snapshotsHint", "snapshotNameLabel", "snapshotSave", "snapshotEmpty",
    "snapshotAutoName", "snapshotWords", "snapshotPreview", "snapshotCompare", "snapshotRestore",
    "snapshotRestoreTitle", "snapshotRestoreBody", "snapshotRestoreConfirm", "snapshotRestoreDone",
    "snapshotRestoreFailed", "snapshotDeleteTitle", "snapshotDeleteBody", "snapshotDeleteConfirm",
    "snapshotDeleted", "snapshotSaved", "snapshotTooLarge", "snapshotLimitNamed",
    "snapshotDownloadDocx", "snapshotDownloadText", "snapshotCompareTitle", "snapshotCompareEmpty",
    "snapshotAdded", "snapshotRemoved", "snapshotUnchanged", "snapshotCompareSummary",
    "snapshotAutoDone", "snapshotAutoFailed"
  ];
  for (const page of pages) {
    const res = await fetch(`${baseUrl}${page.href}`, { headers: { accept: "text/html" } });
    assert.equal(res.status, 200, `${page.href} status`);
    const html = await res.text();
    for (const id of ["write-snapshots", "write-snapshots-heading", "write-snapshot-form", "write-snapshot-name", "write-snapshot-save", "write-snapshot-status", "write-snapshot-empty", "write-snapshot-list", "write-snapshot-preview", "write-snapshot-preview-close", "write-snapshot-compare", "write-snapshot-compare-box", "write-snapshot-compare-list", "write-snapshot-restore-dialog", "write-snapshot-restore-confirm", "write-snapshot-delete-dialog", "write-snapshot-delete-confirm"]) {
      assert.ok(html.includes(`id="${id}"`), `${page.href} has ${id}`);
    }
    assert.ok(html.includes('src="/write-snapshots.js"'), `${page.href} loads write-snapshots.js`);
    assert.ok(html.includes(page.title) && html.includes(page.save), `${page.href} localized snapshot labels`);
    assert.ok(!/<script[^>]+src="https?:/i.test(html), `${page.href} has no external script`);
    assert.ok(!/https:\/\/cdn/i.test(html), `${page.href} has no CDN`);
    const cfgMatch = /<script type="application\/json" id="write-config">([\s\S]*?)<\/script>/.exec(html);
    assert.ok(cfgMatch, `${page.href} config block`);
    const cfg = JSON.parse(cfgMatch[1]);
    for (const key of stringKeys) {
      assert.ok(typeof cfg.strings[key] === "string" && cfg.strings[key].length > 0, `${page.href} string ${key}`);
    }
    assert.equal(cfg.snapshotMaxCount, 20);
    assert.equal(cfg.snapshotMaxBytes, 128 * 1024);
  }
  const css = readFileSync(path.join(webDir, "write.css"), "utf8");
  assert.ok(css.includes(".write-snapshots") && css.includes(".write-snapshot-actions { display: flex; flex-wrap: wrap;"), "snapshot styles wrap on small screens");
  assert.ok(/@media \(max-width: 480px\) \{[\s\S]*?\.write-snapshot-actions \.write-btn \{ flex: 1 1 auto; \}/.test(css), "mobile snapshot actions fill the width without horizontal scroll");
  assert.ok(css.includes(".write-snapshot-rendered") && css.includes("table-layout: fixed"), "snapshot preview keeps tables inside the panel");
  const js = readFileSync(path.join(webDir, "write-snapshots.js"), "utf8");
  assert.ok(!/fetch\s*\(|XMLHttpRequest|https?:\/\//.test(js), "snapshot model makes no network calls");
  assert.ok(!/workers\.ai|openai|anthropic/i.test(js), "no AI in snapshot code");

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `snapshots-${suffix}@example.com`;
  const reg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ email, display_name: "كاتب النسخ", password: "secret-password-123" })
  });
  assert.equal(reg.status, 201, "register snapshot user");
  const setCookie = reg.headers.get("set-cookie") ?? reg.headers.getSetCookie?.()?.[0] ?? "";
  const cookieMatch = /sal-session=([^;]+)/.exec(setCookie);
  assert.ok(cookieMatch, "session cookie");
  const cookie = `sal-session=${cookieMatch[1]}`;
  const page = await fetch(`${baseUrl}/write`, { headers: { accept: "text/html", cookie } });
  const csrf = /<meta name="sal-csrf" content="([^"]+)"/.exec(await page.text())?.[1];
  assert.ok(csrf, "csrf token");

  const S = loadSnapshots();
  const draft = sampleDraft('<p>المسودة الحالية</p><table class="write-table" data-analysis="swot"><tr><td>قوة</td><td>ضعف</td></tr></table>');
  const snaps = [];
  for (let i = 0; i < 22; i++) {
    const content = { ...sampleDraft(`<p>نسخة رقم ${i}</p>`), analyses: i === 21 ? draft.analyses : undefined };
    if (i === 21) content.html = '<p>نسخة رقم 21 <span class="w-cite" data-source-id="src-link1" data-style="apa" data-page="3">(أحمد علي، 2021، ص. 3)</span></p><table class="write-table" data-analysis="swot"><tr><td>قوة</td><td>ضعف</td></tr></table>';
    snaps.push(S.makeSnapshot(content, {
      id: `snap-api-${i}`,
      createdAt: new Date(Date.UTC(2026, 0, 2, 0, i, 0)).toISOString(),
      name: i === 0 ? "النسخة الأولى المهمة" : (i === 20 ? "قبل التعديل" : ""),
      auto: i === 21,
      seq: i + 1
    }));
  }
  const save = await fetch(`${baseUrl}/api/write/draft`, {
    method: "PUT",
    headers: { "content-type": "application/json", accept: "application/json", cookie, "x-csrf-token": csrf },
    body: JSON.stringify({ title: "مسودة نسخ", docLang: "ar", citationStyle: "apa", html: draft.html, sources: draft.sources, analyses: draft.analyses, snapshots: snaps })
  });
  assert.equal(save.status, 200, "save draft with 22 snapshots");
  const saved = await save.json();
  assert.equal(saved.draft.snapshots.length, 20, "server keeps at most 20 snapshots");
  assert.ok(saved.draft.snapshots.some((s) => s.id === "snap-api-0" && s.name === "النسخة الأولى المهمة"), "oldest named snapshot is kept");
  assert.ok(saved.draft.snapshots.some((s) => s.id === "snap-api-20" && s.name === "قبل التعديل"), "newer named snapshot is kept");
  assert.ok(!saved.draft.snapshots.some((s) => s.id === "snap-api-1" || s.id === "snap-api-2"), "oldest unnamed snapshots are pruned");
  const newest = saved.draft.snapshots.find((s) => s.id === "snap-api-21");
  assert.ok(newest && newest.auto === true && newest.content.html.includes('data-analysis="swot"'), "snapshot keeps tables and auto flag");
  assert.equal(newest.content.sources[0].kind, "link");
  assert.equal(newest.content.sources[0].read, true);
  assert.equal(newest.content.analyses.swot.strengths[0], "قوة");
  assert.ok(saved.size_bytes > 0);

  const reopened = await (await fetch(`${baseUrl}/api/write/draft`, { headers: { accept: "application/json", cookie } })).json();
  assert.equal(reopened.exists, true);
  assert.equal(reopened.draft.snapshots.length, 20);
  assert.equal(reopened.draft.snapshots.find((s) => s.id === "snap-api-21").content.html, newest.content.html);
  assert.equal(reopened.draft.snapshots.find((s) => s.id === "snap-api-0").name, "النسخة الأولى المهمة");

  // Oversized snapshot is refused with a clear code and does not overwrite stored data.
  const tooBigSnap = S.makeSnapshot(sampleDraft(`<p>${"x".repeat(S.MAX_SNAPSHOT_BYTES + 2000)}</p>`), { id: "snap-big-1", createdAt: "2026-01-03T00:00:00.000Z", seq: 99 });
  const tooBig = await fetch(`${baseUrl}/api/write/draft`, {
    method: "PUT",
    headers: { "content-type": "application/json", accept: "application/json", cookie, "x-csrf-token": csrf },
    body: JSON.stringify({ title: "مسودة كبيرة", docLang: "ar", citationStyle: "apa", html: draft.html, sources: [], analyses: draft.analyses, snapshots: [tooBigSnap] })
  });
  assert.equal(tooBig.status, 413, "oversized snapshot rejected");
  const tooBigBody = await tooBig.json();
  assert.equal(tooBigBody.error.code, "snapshot_too_large");
  const afterTooBig = await (await fetch(`${baseUrl}/api/write/draft`, { headers: { accept: "application/json", cookie } })).json();
  assert.equal(afterTooBig.draft.title, "مسودة نسخ", "failed save keeps the previous draft and snapshots");

  // 21 named snapshots cannot be pruned without deleting named copies: refused clearly.
  const namedOnly = [];
  for (let i = 0; i < 21; i++) {
    namedOnly.push(S.makeSnapshot(sampleDraft(`<p>مسمى ${i}</p>`), { id: `snap-named-${i}`, createdAt: new Date(Date.UTC(2026, 0, 4, 0, i, 0)).toISOString(), name: `مسمى ${i}`, seq: i + 1 }));
  }
  const namedFail = await fetch(`${baseUrl}/api/write/draft`, {
    method: "PUT",
    headers: { "content-type": "application/json", accept: "application/json", cookie, "x-csrf-token": csrf },
    body: JSON.stringify({ title: "مسودة مسميات", docLang: "ar", citationStyle: "apa", html: "", sources: [], analyses: null, snapshots: namedOnly })
  });
  assert.equal(namedFail.status, 413, "named-only overflow rejected");
  assert.equal((await namedFail.json()).error.code, "snapshot_limit_named");

  // Export an old snapshot as docx via the existing stateless API.
  const exp = await fetch(`${baseUrl}/api/write/export`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
    body: JSON.stringify({ title: "نسخة قديمة", docLang: newest.content.docLang, citationStyle: newest.content.citationStyle, html: newest.content.html, sources: newest.content.sources, analyses: newest.content.analyses, includeReport: false })
  });
  assert.equal(exp.status, 200, "export snapshot docx");
  const files = readZipStore(Buffer.from(await exp.arrayBuffer()));
  const xml = files["word/document.xml"] || "";
  assert.ok(xml.includes("نسخة رقم 21") && xml.includes("قوة") && xml.includes("ضعف"), "old snapshot content is in the docx");
  assert.ok(xml.includes("<w:tbl>"), "snapshot table is exported as a real docx table");
  assert.ok(xml.includes("<w:bidiVisual/>"), "Arabic snapshot keeps RTL in docx");
  assert.ok(xml.includes("مصدر قراءة") || xml.includes("أحمد علي"), "snapshot reading source is exported with references");
});
