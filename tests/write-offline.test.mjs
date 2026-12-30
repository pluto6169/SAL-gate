import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const webDir = path.join(repoRoot, "web");
const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const skip = process.env.SKIP_API_TESTS === "1";

function loadOffline() {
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
  vm.runInNewContext(readFileSync(path.join(webDir, "write-offline.js"), "utf8"), sandbox, { filename: "write-offline.js" });
  return sandbox.window.SAL_WRITE_OFFLINE;
}

function sampleDraft(html = "<p>مسودة أوفلاين</p>") {
  return {
    title: "مسودة بدون نت",
    docLang: "ar",
    citationStyle: "apa",
    html,
    sources: [{ id: "src-link1", authors: ["أحمد"], year: "2024", title: "مصدر", url: "https://example.org", kind: "link", read: true, pdfId: "", pdfName: "" }],
    analyses: { swot: { strengths: ["قوة"], weaknesses: [], opportunities: [], threats: [] } }
  };
}

test("offline model: local keys, records, conflict rule and queue status", () => {
  const O = loadOffline();
  assert.equal(O.localKey(false, ""), "sal-write-local-draft-v1:guest");
  assert.equal(O.localKey(true, 42), "sal-write-local-draft-v1:user:42");
  assert.equal(O.draftKey(true, 7), "user:7");
  assert.ok(O.LOCAL_KEYS.includes("sal-write-analyses-v1") && O.LOCAL_KEYS.includes("sal-write-snapshots-v1"));
  assert.deepEqual(Array.from(O.LOCAL_DBS), ["sal-write-images-v1", "sal-write-pdfs-v1", "sal-write-snapshots-v1"]);

  const draft = sampleDraft();
  const rec = O.makeRecord(draft, { key: O.draftKey(true, 42), baseUpdatedAt: "2026-01-01T00:00:00.000Z", pending: true, queuedAt: 123, conflict: false });
  assert.equal(rec.version, 1);
  assert.equal(rec.pending, true);
  assert.equal(rec.baseUpdatedAt, "2026-01-01T00:00:00.000Z");
  const round = O.parseRecord(O.serializeRecord(rec));
  assert.equal(round.key, "user:42");
  assert.equal(round.draft.html, draft.html);
  assert.equal(round.pending, true);
  assert.equal(O.parseRecord("{broken"), null);
  assert.equal(O.parseRecord(""), null);
  assert.equal(O.makeRecord(null, {}), null);
  assert.equal(O.normalizeRecord({ draft: [], pending: true }), null);
  assert.ok(O.byteLength("مرحبا") > 0);
  assert.ok(O.MAX_LOCAL_BYTES >= 1024 * 1024);

  const base = O.signature(draft);
  const localDraft = sampleDraft("<p>كلام المستخدم الجديد</p>");
  const localSig = O.signature(localDraft);
  assert.notEqual(base, localSig);
  // No server draft yet: no conflict, the queued draft is simply created.
  assert.equal(O.hasConflict({ exists: false, baseUpdatedAt: "", serverUpdatedAt: "", queuedSignature: localSig, serverSignature: base }), false);
  // Server unchanged since the queue base: no conflict.
  assert.equal(O.hasConflict({ exists: true, baseUpdatedAt: "t1", serverUpdatedAt: "t1", queuedSignature: localSig, serverSignature: base }), false);
  // Server changed to the same text: no conflict.
  assert.equal(O.hasConflict({ exists: true, baseUpdatedAt: "t1", serverUpdatedAt: "t2", queuedSignature: localSig, serverSignature: localSig }), false);
  // Server is newer and different: conflict, so user words are kept in a snapshot.
  assert.equal(O.hasConflict({ exists: true, baseUpdatedAt: "t1", serverUpdatedAt: "t2", queuedSignature: localSig, serverSignature: base }), true);

  assert.equal(O.statusCode({ online: false, signedIn: true, queued: true, conflict: null }), "offline");
  assert.equal(O.statusCode({ online: true, signedIn: true, queued: true, syncing: true }), "syncing");
  assert.equal(O.statusCode({ online: true, signedIn: true, queued: true }), "syncing");
  assert.equal(O.statusCode({ online: true, signedIn: true, queued: false }), "synced");
  assert.equal(O.statusCode({ online: true, signedIn: true, conflict: { name: "x" } }), "conflict");
  assert.equal(O.statusCode({ online: true, signedIn: false }), "guest");
  assert.equal(O.statusCode({ online: false, signedIn: false }), "offline");
  assert.equal(O.isEditorPath("/write"), true);
  assert.equal(O.isEditorPath("/en/write"), true);
  assert.equal(O.isEditorPath("/fr/write/"), true);
  assert.equal(O.isEditorPath("/concepts/write"), false);
  assert.equal(O.isEditorPath("/api/write/draft"), false);
  assert.equal(O.isEditorPath("/ext/write"), false);
});

test("service worker: editor-only scope, network-first, versioned cache, safe activation", () => {
  const sw = readFileSync(path.join(webDir, "write-sw.js"), "utf8");
  assert.match(sw, /\.get\("v"\)/);
  assert.match(sw, /var CACHE_PREFIX = "write-editor-"/);
  assert.match(sw, /var CACHE_NAME = CACHE_PREFIX \+ VERSION/);
  assert.match(sw, /var ASSET_CACHE = CACHE_PREFIX \+ "assets-" \+ VERSION/);
  assert.match(sw, /function isEditorPage\(pathname\) \{\s*return \/\^\\\/\(\?:\(\?:en\|fr\)\\\/\)\?write\\\/\?\$\/\.test\(pathname\);/);
  assert.ok(sw.includes('if (request.mode === "navigate")'), "handles navigation separately");
  assert.ok(sw.includes("if (!isEditorPage(path)) return;"), "non-editor pages are not intercepted");
  assert.ok(sw.includes('if (path === "/write-sw.js") return;'), "the worker file is not cached");
  assert.ok(sw.includes("if (isCachedAsset(path)) {"), "only allowlisted assets are handled");
  const assets = /var CORE_ASSETS = \[([\s\S]*?)\];/.exec(sw)?.[1] ?? "";
  for (const forbidden of ["/api", "/ext", "/_worker.js", "/c/", "concept"]) {
    assert.ok(!assets.includes(`"${forbidden}`), `core asset allowlist excludes ${forbidden}`);
  }
  assert.ok(!/https?:\/\//i.test(sw.replace(/url\.origin/g, "")), "no external URL or CDN in the worker");
  assert.ok(!/workers\.ai|openai|anthropic|cdn\./i.test(sw), "no AI or CDN in the worker");
  assert.ok(sw.includes('"/vendor/pdfjs/pdf.min.js"') && sw.includes('"/vendor/pdfjs/pdf.worker.min.js"') && sw.includes('"/vendor/pdfjs/standard_fonts/"'), "pdf.js assets are allowlisted on demand");

  const cachePut = sw.indexOf("async function cachePut");
  const networkFirst = sw.indexOf("async function networkFirst");
  const fetchLine = sw.indexOf("await fetch(request, { cache: \"no-store\" })", networkFirst);
  const putLine = sw.indexOf("await cachePut(key, response);", networkFirst);
  assert.ok(cachePut > -1 && networkFirst > cachePut && fetchLine > networkFirst && putLine > fetchLine, "network-first: fetch first, then cache fallback/update");
  assert.ok(sw.indexOf("var attempts = isNavigation ? 2 : 1;", networkFirst) > networkFirst, "a navigation retries once before using cached HTML");
  assert.ok(sw.indexOf("cacheMatch(key)") > fetchLine, "cache is used as fallback after a network failure");
  assert.ok(sw.indexOf('cache: "no-store"') > -1, "HTML and assets bypass the HTTP cache when fetched");

  const install = sw.indexOf('self.addEventListener("install"');
  const activate = sw.indexOf('self.addEventListener("activate"');
  const precache = sw.indexOf("Promise.all(CORE_ASSETS.map", install);
  const skipWaiting = sw.indexOf("await self.skipWaiting()", install);
  assert.ok(install > -1 && precache > install && skipWaiting > precache, "install precaches first, then skipWaiting");
  assert.ok(activate > install, "activate listener present");
  const cleanup = sw.indexOf("keys.filter", activate);
  const claim = sw.indexOf("await self.clients.claim()", activate);
  assert.ok(cleanup > activate && claim > cleanup, "activate deletes stale editor caches, then claims clients");
  assert.ok(sw.slice(activate, claim).includes("name.indexOf(CACHE_PREFIX) === 0"), "only its own write-editor caches are deleted");
  assert.ok(sw.slice(activate, claim).includes("name !== CACHE_NAME && name !== ASSET_CACHE"), "current version caches are kept");

  assert.ok(sw.includes('if (url.origin !== self.location.origin) return;'), "cross-origin requests are untouched");
  assert.ok(sw.includes("if (!request || request.method !== \"GET\") return;"), "non-GET requests (API saves, auth) are never handled");
  assert.ok(sw.includes("self.addEventListener(\"message\""), "warm message caches the current page after registration");
});

test("editor script and CSS: offline UI, queue, conflict snapshot, clear data, PDF message, RTL mobile", () => {
  const js = readFileSync(path.join(webDir, "write.js"), "utf8");
  assert.ok(js.includes("var OF = window.SAL_WRITE_OFFLINE;"), "offline helper is used");
  assert.ok(js.includes('navigator.serviceWorker.register("/write-sw.js?v=" + encodeURIComponent(version)'), "registers versioned worker");
  assert.ok(js.includes('scope: "/"') && js.includes('updateViaCache: "none"'), "worker registration options are safe");
  assert.ok(js.includes('postMessage({ type: "warm", url: location.href })'), "warms current editor page after registration");
  assert.ok(js.includes("window.addEventListener(\"online\"") && js.includes("window.addEventListener(\"offline\""), "connection status listens to online/offline events");
  assert.ok(js.includes("navigator.onLine"), "uses navigator.onLine without a library");
  assert.ok(js.includes("function syncQueuedDraft") && js.includes("function queueLocalDraftPayload"), "offline save queue exists");
  assert.ok(js.includes("function resolveConflictUseMine") && js.includes("function resolveConflictUseServer"), "conflict choice buttons exist");
  assert.ok(js.includes("S.offlineConflictName") && js.includes("SN.addSnapshot(state.snapshots, snap)"), "conflict keeps user words as a named snapshot");
  assert.ok(js.includes("function clearLocalEditorData") && js.includes("OF.LOCAL_DBS.map(deleteEditorDb)"), "clear device data removes local DBs");
  assert.ok(js.includes("window.localStorage.removeItem") && js.includes("OF.LOCAL_KEYS.indexOf(key) !== -1"), "clear device data removes local keys");
  assert.ok(js.includes("S.offlinePdfOffline"), "PDF reader has an offline unavailable message");
  assert.ok(!/workers\.ai|openai|anthropic|cdn\.jsdelivr|unpkg\.com|cdnjs/i.test(js), "no AI, library CDN in the editor script");
  assert.ok(!/<script[^>]+src=["']https?:/i.test(js), "no external script");

  const ts = readFileSync(path.join(repoRoot, "worker", "src", "routes", "write.ts"), "utf8");
  const keys = ["offlineTitle", "offlineHint", "offlineStatusOnline", "offlineStatusOffline", "offlineStatusSyncing", "offlineStatusSynced", "offlineStatusGuestOnline", "offlineStatusConflict", "offlineQueueText", "offlineConflictName", "offlineConflictText", "offlineUseMine", "offlineUseServer", "offlineClear", "offlineClearHint", "offlineClearTitle", "offlineClearBody", "offlineClearConfirm", "offlineClearStatus", "offlinePdfOffline", "offlineSaveFailed"];
  for (const key of keys) {
    const count = (ts.match(new RegExp(`\\b${key}:`, "g")) ?? []).length;
    assert.equal(count, 3, `${key} exists in Arabic, English and French`);
  }
  assert.ok(ts.includes('offlineStatusOffline: "غير متصل، شغلك محفوظ على جهازك"'), "Arabic offline status text is exact");
  assert.ok(ts.includes('offlineStatusSyncing: "جارٍ المزامنة…"') && ts.includes('offlineStatusSynced: "متزامن"'), "syncing and synced texts are exact");
  assert.ok(ts.includes('offlineClear: "امسح بيانات المحرر من الجهاز"'), "clear device button text is exact");
  assert.ok(ts.includes("const WRITE_OFFLINE_VERSION = "), "offline version constant exists");
  assert.ok(ts.includes('script src="/write-offline.js"'), "offline helper loads before the editor script");
  for (const id of ["write-offline-bar", "write-offline-status", "write-offline", "write-offline-queue-text", "write-offline-conflict", "write-offline-conflict-text", "write-offline-use-mine", "write-offline-use-server", "write-offline-clear", "write-offline-clear-status", "write-offline-clear-dialog", "write-offline-clear-title", "write-offline-clear-cancel", "write-offline-clear-confirm"]) {
    assert.ok(ts.includes(`id="${id}"`), `page markup has ${id}`);
  }
  assert.ok(ts.includes('data-offline-version="${esc(WRITE_OFFLINE_VERSION)}"'), "page exposes offline version");
  assert.ok(ts.includes('userId: user ? String(user.id) : ""') && ts.includes("offlineVersion: WRITE_OFFLINE_VERSION"), "config passes user id and offline version");
  assert.ok(ts.includes('offlineClearHint') && ts.includes("بيمسح النسخ المحلية بس"), "clear hint says local copies only");

  const css = readFileSync(path.join(webDir, "write.css"), "utf8");
  assert.ok(css.includes(".write-offline-bar") && css.includes('.write-offline-bar[data-state="conflict"]'), "offline status bar styles");
  assert.ok(css.includes(".write-offline-conflict") && css.includes(".write-offline-actions { display: flex; flex-wrap: wrap;"), "conflict panel wraps on small screens");
  assert.ok(/@media \(max-width: 480px\) \{[\s\S]*?\.write-offline-actions \.write-btn \{ flex: 1 1 auto; \}/.test(css), "mobile 390 actions fill the width without horizontal scroll");
  assert.ok(/@media \(max-width: 480px\) \{[\s\S]*?\.write-main, \.write-library, \.write-reading, \.write-analysis, \.write-pdf-panel, \.write-offline, \.write-snapshots \{ padding: \.8rem; \}/.test(css), "offline panel gets mobile padding");
  assert.ok(css.includes("overflow-wrap: anywhere") || css.includes("overflow-wrap:anywhere"), "offline text wraps long words");
});

test("offline pages and API: markup, localized strings, versions, draft round trip", async () => {
  if (skip) return;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `offline-${suffix}@example.com`;
  const reg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ email, display_name: "كاتب أوفلاين", password: "secret-password-123" })
  });
  assert.equal(reg.status, 201, "register offline test user");
  const setCookie = reg.headers.get("set-cookie") ?? reg.headers.getSetCookie?.()?.[0] ?? "";
  const cookieMatch = /sal-session=([^;]+)/.exec(setCookie);
  assert.ok(cookieMatch, "session cookie");
  const cookie = `sal-session=${cookieMatch[1]}`;
  const strings = ["offlineTitle", "offlineHint", "offlineStatusOffline", "offlineStatusSyncing", "offlineStatusSynced", "offlineQueueText", "offlineConflictText", "offlineUseMine", "offlineUseServer", "offlineClear", "offlineClearHint", "offlineClearBody", "offlineClearConfirm", "offlineClearStatus", "offlinePdfOffline", "offlineSaveFailed"];
  let version = "";
  for (const p of ["/write", "/en/write", "/fr/write"]) {
    const res = await fetch(`${baseUrl}${p}`, { headers: { accept: "text/html", cookie } });
    assert.equal(res.status, 200, `${p} loads`);
    const html = await res.text();
    assert.ok(html.includes('id="write-offline-bar"') && html.includes('id="write-offline-clear"'), `${p} has offline UI`);
    assert.ok(html.includes('id="write-offline-clear-dialog"'), `${p} has clear confirmation dialog`);
    assert.ok(html.includes('src="/write-offline.js"'), `${p} loads offline helper`);
    assert.ok(!/<script[^>]+src="https?:/i.test(html), `${p} has no external script`);
    const cfgMatch = /<script type="application\/json" id="write-config">([\s\S]*?)<\/script>/.exec(html);
    assert.ok(cfgMatch, `${p} config block`);
    const cfg = JSON.parse(cfgMatch[1]);
    for (const key of strings) {
      assert.ok(typeof cfg.strings[key] === "string" && cfg.strings[key].length > 0, `${p} string ${key}`);
    }
    assert.match(cfg.userId, /^\d+$/, `${p} passes signed-in user id`);
    assert.ok(typeof cfg.offlineVersion === "string" && cfg.offlineVersion.length > 4, `${p} offline version config`);
    version = cfg.offlineVersion;
    assert.ok(html.includes(`data-offline-version="${version}"`), `${p} exposes version for tests`);
    const sw = await fetch(`${baseUrl}/write-sw.js?v=${encodeURIComponent(version)}`);
    assert.equal(sw.status, 200, `${p} worker script is served`);
    const swText = await sw.text();
    assert.ok(swText.includes("write-editor-") && swText.includes("skipWaiting"), `${p} worker script is the editor worker`);
  }

  // Signed-in draft saved online then read back (the offline queue uses the same endpoint).
  const page = await fetch(`${baseUrl}/write`, { headers: { accept: "text/html", cookie } });
  const csrf = /<meta name="sal-csrf" content="([^"]+)"/.exec(await page.text())?.[1];
  assert.ok(csrf, "csrf token");
  const draft = sampleDraft(`<p>نص اتكتب أوفلاين ${suffix}</p>`);
  const put = await fetch(`${baseUrl}/api/write/draft`, {
    method: "PUT",
    headers: { "content-type": "application/json", accept: "application/json", cookie, "x-csrf-token": csrf },
    body: JSON.stringify(draft)
  });
  assert.equal(put.status, 200, "save draft payload");
  const saved = await put.json();
  assert.ok(saved.updated_at, "server returns updated_at for conflict base");
  const got = await (await fetch(`${baseUrl}/api/write/draft`, { headers: { accept: "application/json", cookie } })).json();
  assert.equal(got.exists, true);
  assert.ok(got.draft.html.includes(`نص اتكتب أوفلاين ${suffix}`), "offline content reaches the server");
  assert.equal(got.draft.title, draft.title);
});
