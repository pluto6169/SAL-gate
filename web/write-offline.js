/* Offline helper model for the research editor (pure, no DOM, no network).
   localStorage holds the local draft/queue record; images, PDFs and guest
   snapshots stay in IndexedDB. The service worker is /write-sw.js. */
(function (global) {
  "use strict";

  var LOCAL_PREFIX = "sal-write-local-draft-v1:";
  var LOCAL_KEYS = [
    "sal-write-analyses-v1",
    "sal-write-snapshots-v1",
    "sal-write-focus-v1",
    "sal-write-offline-legacy-v1"
  ];
  var LOCAL_DBS = ["sal-write-images-v1", "sal-write-pdfs-v1", "sal-write-snapshots-v1"];
  var MAX_LOCAL_BYTES = 3 * 1024 * 1024;

  function cleanText(value, max) {
    if (typeof value !== "string") return "";
    return value.replace(/\s+/g, " ").trim().slice(0, max || 200);
  }

  function draftKey(signedIn, userId) {
    if (!signedIn) return "guest";
    return "user:" + String(userId || "signed");
  }

  function localKey(signedIn, userId) {
    return LOCAL_PREFIX + draftKey(signedIn, userId);
  }

  function byteLength(text) {
    var s = String(text || "");
    if (typeof TextEncoder !== "undefined") {
      try { return new TextEncoder().encode(s).length; } catch (e) { /* fallback */ }
    }
    try { return unescape(encodeURIComponent(s)).length; } catch (e2) { return s.length; }
  }

  function clone(value) {
    try { return JSON.parse(JSON.stringify(value)); } catch (e) { return null; }
  }

  function signature(draft) {
    var d = draft && typeof draft === "object" ? draft : {};
    return JSON.stringify({
      title: cleanText(d.title, 200),
      docLang: d.docLang === "en" || d.docLang === "fr" ? d.docLang : "ar",
      citationStyle: d.citationStyle || "apa",
      html: typeof d.html === "string" ? d.html : "",
      sources: Array.isArray(d.sources) ? d.sources : [],
      analyses: d.analyses || null
    });
  }

  function makeRecord(payload, options) {
    var opts = options || {};
    var draft = clone(payload);
    if (!draft || typeof draft !== "object") return null;
    return {
      version: 1,
      key: typeof opts.key === "string" ? opts.key : "guest",
      draft: draft,
      baseUpdatedAt: typeof opts.baseUpdatedAt === "string" ? opts.baseUpdatedAt : "",
      pending: opts.pending === true,
      queuedAt: Number(opts.queuedAt) || Date.now(),
      savedAt: Date.now(),
      conflict: opts.conflict === true
    };
  }

  function normalizeRecord(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (!raw.draft || typeof raw.draft !== "object" || Array.isArray(raw.draft)) return null;
    return {
      version: 1,
      key: typeof raw.key === "string" ? raw.key : "guest",
      draft: raw.draft,
      baseUpdatedAt: typeof raw.baseUpdatedAt === "string" ? raw.baseUpdatedAt : "",
      pending: raw.pending === true,
      queuedAt: Number(raw.queuedAt) || Date.now(),
      savedAt: Number(raw.savedAt) || Date.now(),
      conflict: raw.conflict === true
    };
  }

  function parseRecord(text) {
    if (typeof text !== "string" || !text) return null;
    try { return normalizeRecord(JSON.parse(text)); } catch (e) { return null; }
  }

  function serializeRecord(record) {
    return JSON.stringify(record);
  }

  // Conflict means the server copy changed since the base the queue started
  // from, and it differs from the queued local work.
  function hasConflict(input) {
    var i = input || {};
    if (!i.exists) return false;
    if (i.queuedSignature === i.serverSignature) return false;
    if (i.baseUpdatedAt && i.serverUpdatedAt && i.baseUpdatedAt === i.serverUpdatedAt) return false;
    return true;
  }

  function statusCode(input) {
    var i = input || {};
    if (i.conflict) return "conflict";
    if (i.online === false) return "offline";
    if (i.syncing || (i.queued && i.signedIn)) return "syncing";
    if (i.signedIn) return "synced";
    return "guest";
  }

  function isEditorPath(pathname) {
    return /^\/(?:(?:en|fr)\/)?write\/?$/.test(String(pathname || ""));
  }

  function shouldQueue(errorOrStatus) {
    if (typeof errorOrStatus === "string") return errorOrStatus === "network" || errorOrStatus === "offline" || errorOrStatus === "server";
    return true;
  }

  global.SAL_WRITE_OFFLINE = {
    LOCAL_PREFIX: LOCAL_PREFIX,
    LOCAL_KEYS: LOCAL_KEYS,
    LOCAL_DBS: LOCAL_DBS,
    MAX_LOCAL_BYTES: MAX_LOCAL_BYTES,
    draftKey: draftKey,
    localKey: localKey,
    byteLength: byteLength,
    signature: signature,
    makeRecord: makeRecord,
    normalizeRecord: normalizeRecord,
    parseRecord: parseRecord,
    serializeRecord: serializeRecord,
    hasConflict: hasConflict,
    statusCode: statusCode,
    isEditorPath: isEditorPath,
    shouldQueue: shouldQueue
  };
})(typeof window !== "undefined" ? window : this);
