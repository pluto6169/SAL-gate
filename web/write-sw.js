/* Service worker for the research editor only (/write, /en/write, /fr/write).
   It never handles concept pages, /ext, /_worker.js or /api requests. HTML and
   editor assets are network-first with a versioned cache fallback, so a new
   deployment replaces the old cache after install + activate. */
(function () {
  "use strict";
  var params = new URL(self.location.href).searchParams;
  var VERSION = params.get("v") || "dev";
  var CACHE_PREFIX = "write-editor-";
  var CACHE_NAME = CACHE_PREFIX + VERSION;
  var ASSET_CACHE = CACHE_PREFIX + "assets-" + VERSION;
  var PDF_SCRIPT = "/vendor/pdfjs/pdf.min.js";
  var PDF_WORKER = "/vendor/pdfjs/pdf.worker.min.js";
  var PDF_FONTS_PREFIX = "/vendor/pdfjs/standard_fonts/";

  var CORE_ASSETS = [
    "/write.css",
    "/write-offline.js",
    "/write-model.js",
    "/write-pages.js",
    "/write-image.js",
    "/write-table.js",
    "/write-reading.js",
    "/write-analysis.js",
    "/write-snapshots.js",
    "/write-pdf.js",
    "/write-hypatia.js",
    "/write-focus.js",
    "/write-semantic.js",
    "/write-gap.js",
    "/write.js",
    "/tokens.css",
    "/fonts.css",
    "/styles.css",
    "/styles-b.css",
    "/preview.css",
    "/shell.css",
    "/motion.css",
    "/fonts/amiri-400.woff2",
    "/fonts/amiri-700.woff2",
    "/fonts/ibm-plex-arabic-bold.woff2",
    "/fonts/ibm-plex-arabic-medium.woff2",
    "/fonts/ibm-plex-arabic-regular.woff2",
    "/fonts/ibm-plex-arabic-semibold.woff2",
    "/fonts/inter-400.woff2",
    "/fonts/inter-600.woff2",
    "/app.js",
    "/app-b.js",
    "/preview.js",
    "/assistant.js",
    "/motion.js",
    "/sky-data.js",
    "/sky.js",
    "/brand/sal-gate-emblem.png",
    "/favicon.svg"
  ];

  function isEditorPage(pathname) {
    return /^\/(?:(?:en|fr)\/)?write\/?$/.test(pathname);
  }

  function isCachedAsset(pathname) {
    if (CORE_ASSETS.indexOf(pathname) !== -1) return true;
    if (pathname === PDF_SCRIPT || pathname === PDF_WORKER) return true;
    if (pathname.indexOf(PDF_FONTS_PREFIX) === 0 && pathname.indexOf("..") === -1) return true;
    return false;
  }

  // Cache keys ignore query strings so /write?lang=x and /write share one copy.
  function cacheKeyFor(url) {
    return url.origin + url.pathname;
  }

  function isPdfAssetKey(key) {
    return String(key).indexOf("/vendor/pdfjs/") !== -1;
  }

  async function cachePut(key, response) {
    if (!response || !response.ok) return;
    try {
      var cache = await caches.open(isPdfAssetKey(key) ? ASSET_CACHE : CACHE_NAME);
      await cache.put(key, response.clone());
    } catch (error) {
      /* storage is best effort: the page still works online */
    }
  }

  async function networkFirst(request, key, isNavigation) {
    // A navigation gets one quick retry on a network failure or 5xx before the
    // cached HTML fallback. This covers a dropped keep-alive connection during
    // a new deployment, so the fresh HTML still appears on the first reload.
    var attempts = isNavigation ? 2 : 1;
    for (var attempt = 0; attempt < attempts; attempt += 1) {
      try {
        var response = await fetch(request, { cache: "no-store" });
        if (isNavigation && attempt === 0 && !response.ok && response.status >= 500) {
          await new Promise(function (resolve) { setTimeout(resolve, 120); });
          continue;
        }
        if (isNavigation && !response.ok) {
          var stale = await cacheMatch(key);
          if (stale) return stale;
        }
        if (response && response.ok) await cachePut(key, response);
        return response;
      } catch (error) {
        if (isNavigation && attempt === 0) {
          await new Promise(function (resolve) { setTimeout(resolve, 120); });
          continue;
        }
        var cached = await cacheMatch(key);
        if (cached) return cached;
        if (isNavigation) {
          return new Response(
            "<!doctype html><html lang=\"ar\" dir=\"rtl\"><meta charset=\"utf-8\"><title>غير متصل</title><body><main><h1>المحرر غير متاح بدون اتصال</h1><p>افتح صفحة المحرر مرة واحدة وانت متصل بالإنترنت، وبعدها تشتغل بدون اتصال.</p></main></body></html>",
            { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
          );
        }
        return new Response("", { status: 503, statusText: "offline" });
      }
    }
    var last = await cacheMatch(key);
    if (last) return last;
    return new Response("", { status: 503, statusText: "offline" });
  }

  async function openFor(key) {
    return caches.open(isPdfAssetKey(key) ? ASSET_CACHE : CACHE_NAME);
  }

  async function cacheMatch(key) {
    try {
      var cache = await openFor(key);
      var hit = await cache.match(key);
      if (hit) return hit;
      var url = new URL(key);
      // Tolerate a trailing slash difference on editor pages (/write vs /write/).
      if (isEditorPage(url.pathname)) {
        var alt = url.pathname.endsWith("/") ? url.pathname.slice(0, -1) : url.pathname + "/";
        if (alt === "/") alt = "";
        var second = await cache.match(url.origin + alt);
        if (second) return second;
      }
    } catch (error) {
      /* ignore cache errors */
    }
    return null;
  }

  async function warmPage(rawUrl) {
    var url;
    try { url = new URL(rawUrl); } catch (error) { return; }
    if (url.origin !== self.location.origin || !isEditorPage(url.pathname)) return;
    var key = cacheKeyFor(url);
    try {
      var response = await fetch(key, { credentials: "same-origin", cache: "no-store" });
      if (response && response.ok) await cachePut(key, response);
    } catch (error) {
      /* offline at warm time: keep the current cached copy */
    }
  }

  self.addEventListener("install", function (event) {
    event.waitUntil((async function () {
      // Precache core editor assets first, then skipWaiting so the new worker
      // only takes over after the new versioned cache is ready.
      var cache = await caches.open(CACHE_NAME);
      await Promise.all(CORE_ASSETS.map(async function (asset) {
        try {
          var res = await fetch(asset, { cache: "no-store" });
          if (res && res.ok) await cache.put(asset, res);
        } catch (error) {
          /* one missing optional asset must not block the worker */
        }
      }));
      await self.skipWaiting();
    })());
  });

  self.addEventListener("activate", function (event) {
    event.waitUntil((async function () {
      // Only delete caches owned by this editor worker. Concept pages, API
      // responses and the rest of the site are never cached or deleted here.
      var keys = await caches.keys();
      await Promise.all(keys.filter(function (name) {
        return name.indexOf(CACHE_PREFIX) === 0 && name !== CACHE_NAME && name !== ASSET_CACHE;
      }).map(function (name) { return caches.delete(name); }));
      await self.clients.claim();
    })());
  });

  self.addEventListener("message", function (event) {
    var data = event.data || {};
    if (data.type === "warm" && typeof data.url === "string") {
      event.waitUntil(warmPage(data.url));
    }
  });

  self.addEventListener("fetch", function (event) {
    var request = event.request;
    if (!request || request.method !== "GET") return;
    var url;
    try { url = new URL(request.url); } catch (error) { return; }
    if (url.origin !== self.location.origin) return;

    var path = url.pathname;
    if (request.mode === "navigate") {
      // Only editor pages. Concept pages, admin, /ext and the rest of the site
      // are left to the browser/network untouched.
      if (!isEditorPage(path)) return;
      event.respondWith(networkFirst(request, cacheKeyFor(url), true));
      return;
    }
    if (request.destination === "document") return;
    if (path === "/write-sw.js") return;
    // Share pages are private links: the editor worker never caches them.
    if (/^\/(?:(?:en|fr)\/)?write\/share(?:\/|$)/.test(path)) return;
    if (isCachedAsset(path)) {
      event.respondWith(networkFirst(request, cacheKeyFor(url), false));
      return;
    }
    // /api/*, /ext/*, /_worker.js, /c/* and every other path are not handled.
  });
})();
