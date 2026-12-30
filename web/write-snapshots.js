/* Saved draft snapshots: pure model, limits, paragraph diff and plain-text
   export. No DOM, no network, no library, no AI. Loaded before write.js. */
(function (global) {
  "use strict";

  var MAX_SNAPSHOTS = 20;
  var MAX_SNAPSHOT_BYTES = 128 * 1024;
  var MAX_TOTAL_BYTES = 1024 * 1024;
  var AUTO_INTERVAL_MS = 10 * 60 * 1000;
  var MAX_NAME = 80;
  var SNAP_ID_RE = /^snap-[A-Za-z0-9_-]{4,40}$/;
  var IMG_ID_RE = /^img-[A-Za-z0-9_-]{4,40}$/;
  var LANGS = ["ar", "en", "fr"];
  var STYLES = ["apa", "mla", "bibtex", "arabic"];

  function byteLength(text) {
    var s = String(text || "");
    if (typeof TextEncoder !== "undefined") {
      try { return new TextEncoder().encode(s).length; } catch (e) { /* fallback */ }
    }
    try { return unescape(encodeURIComponent(s)).length; } catch (e2) { return s.length; }
  }

  function clean(value, max) {
    if (typeof value !== "string") return "";
    return value
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max);
  }

  function cloneJson(value, fallback) {
    try { return JSON.parse(JSON.stringify(value)); } catch (e) { return fallback; }
  }

  function emptySnapshots() {
    return [];
  }

  function normalizeIso(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    var ms = Date.parse(value);
    if (!isFinite(ms)) return "";
    return new Date(ms).toISOString();
  }

  function normalizeContent(raw) {
    var r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    var docLang = LANGS.indexOf(r.docLang) !== -1 ? r.docLang : "ar";
    var citationStyle = STYLES.indexOf(r.citationStyle) !== -1 ? r.citationStyle : "apa";
    var sources = Array.isArray(r.sources) ? cloneJson(r.sources, []) : [];
    var analyses = r.analyses && typeof r.analyses === "object" && !Array.isArray(r.analyses)
      ? cloneJson(r.analyses, null)
      : null;
    return {
      title: clean(r.title, 200),
      docLang: docLang,
      citationStyle: citationStyle,
      html: typeof r.html === "string" ? r.html : "",
      sources: Array.isArray(sources) ? sources : [],
      analyses: analyses || undefined
    };
  }

  function imageIdsFromHtml(html) {
    var ids = [];
    var seen = {};
    var re = /data-image-id\s*=\s*["']([^"']+)["']/gi;
    var m;
    while ((m = re.exec(String(html || "")))) {
      var id = m[1];
      if (IMG_ID_RE.test(id) && !seen[id]) { seen[id] = true; ids.push(id); }
    }
    return ids;
  }

  function decodeEntities(text) {
    return String(text || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, function (_, n) { try { return String.fromCharCode(Number(n)); } catch (e) { return " "; } })
      .replace(/&#x([0-9a-f]+);/gi, function (_, n) { try { return String.fromCharCode(parseInt(n, 16)); } catch (e) { return " "; } });
  }

  function htmlToParagraphs(html) {
    var s = String(html || "");
    s = s.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ");
    s = s.replace(/<br\s*\/?>/gi, "\n");
    s = s.replace(/<hr\s*\/?>/gi, "\n");
    s = s.replace(/<\/(?:p|h1|h2|h3|li|blockquote|figcaption|tr|td|th|div|section|figure|ul|ol|table|thead|tbody)>/gi, "\n");
    s = s.replace(/<(?:p|h1|h2|h3|li|blockquote|figcaption|tr|td|th|div|section|figure|ul|ol|table|thead|tbody|img)[^>]*>/gi, "\n");
    s = s.replace(/<[^>]+>/g, " ");
    s = decodeEntities(s);
    var out = [];
    var lines = s.split(/\n+/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/\s+/g, " ").trim();
      if (line) out.push(line);
    }
    return out;
  }

  function countWordsFromHtml(html) {
    var paras = htmlToParagraphs(html);
    var count = 0;
    for (var i = 0; i < paras.length; i++) {
      var tokens = paras[i].split(/\s+/);
      for (var j = 0; j < tokens.length; j++) {
        if (/[\p{L}\p{N}]/u.test(tokens[j])) count += 1;
      }
    }
    return count;
  }

  function htmlToText(html) {
    return htmlToParagraphs(html).join("\n");
  }

  function normalizeSnapshot(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var id = typeof raw.id === "string" && SNAP_ID_RE.test(raw.id) ? raw.id : "";
    var createdAt = normalizeIso(raw.createdAt);
    if (!id || !createdAt) return null;
    var content = normalizeContent(raw.content);
    var images = [];
    var seen = {};
    if (Array.isArray(raw.images)) {
      for (var i = 0; i < raw.images.length && images.length < 60; i++) {
        var img = typeof raw.images[i] === "string" ? raw.images[i] : "";
        if (IMG_ID_RE.test(img) && !seen[img]) { seen[img] = true; images.push(img); }
      }
    }
    var seq = Math.round(Number(raw.seq));
    if (!isFinite(seq) || seq < 1) seq = 1;
    var words = Math.round(Number(raw.words));
    if (!isFinite(words) || words < 0) words = countWordsFromHtml(content.html);
    return {
      id: id,
      createdAt: createdAt,
      name: clean(raw.name, MAX_NAME),
      auto: raw.auto === true,
      seq: Math.min(100000, seq),
      words: Math.min(1000000, words),
      images: images,
      content: content
    };
  }

  function sortNewest(list) {
    return list.slice().sort(function (a, b) {
      var ta = Date.parse(a.createdAt) || 0;
      var tb = Date.parse(b.createdAt) || 0;
      if (tb !== ta) return tb - ta;
      return (b.seq || 0) - (a.seq || 0);
    });
  }

  function normalizeSnapshots(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    var seen = {};
    for (var i = 0; i < raw.length; i++) {
      var snap = normalizeSnapshot(raw[i]);
      if (!snap || seen[snap.id]) continue;
      seen[snap.id] = true;
      out.push(snap);
    }
    return sortNewest(out);
  }

  function makeSnapshot(draft, options) {
    var opts = options || {};
    var content = normalizeContent(draft || {});
    var now = opts.createdAt ? normalizeIso(opts.createdAt) : new Date().toISOString();
    var images = imageIdsFromHtml(content.html);
    return {
      id: opts.id && SNAP_ID_RE.test(opts.id) ? opts.id : "snap-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      createdAt: now || new Date().toISOString(),
      name: clean(opts.name, MAX_NAME),
      auto: opts.auto === true,
      seq: Math.max(1, Math.round(Number(opts.seq) || 1)),
      words: countWordsFromHtml(content.html),
      images: images,
      content: content
    };
  }

  function snapshotSize(snap) {
    return byteLength(JSON.stringify(snap));
  }

  function totalSize(list) {
    var bytes = 0;
    var arr = Array.isArray(list) ? list : [];
    for (var i = 0; i < arr.length; i++) bytes += snapshotSize(arr[i]);
    return bytes;
  }

  function nextSeq(list) {
    var max = 0;
    var arr = Array.isArray(list) ? list : [];
    for (var i = 0; i < arr.length; i++) {
      var seq = Number(arr[i] && arr[i].seq) || 0;
      if (seq > max) max = seq;
    }
    return Math.max(arr.length + 1, max + 1);
  }

  function lastUnnamedIndex(list, minIndex) {
    for (var i = list.length - 1; i >= (minIndex || 0); i--) {
      if (!list[i].name) return i;
    }
    return -1;
  }

  // Adds a snapshot newest-first. The limit is 20; the oldest unnamed
  // snapshots are removed first, and user-named snapshots are never removed.
  function addSnapshot(list, snap) {
    var current = Array.isArray(list) ? list.slice() : [];
    if (!snap || typeof snap !== "object") return { ok: false, code: "invalid", list: current };
    var normalized = normalizeSnapshot(snap);
    if (!normalized) return { ok: false, code: "invalid", list: current };
    if (snapshotSize(normalized) > MAX_SNAPSHOT_BYTES) {
      return { ok: false, code: "snapshot_too_large", list: current };
    }
    var next = [normalized].concat(sortNewest(current));
    var removed = 0;
    while (next.length > MAX_SNAPSHOTS) {
      var idx = lastUnnamedIndex(next);
      if (idx <= 0) return { ok: false, code: "snapshot_limit_named", list: current };
      next.splice(idx, 1);
      removed += 1;
    }
    while (totalSize(next) > MAX_TOTAL_BYTES) {
      var idx2 = lastUnnamedIndex(next, 1);
      if (idx2 === -1) return { ok: false, code: "snapshot_total_limit", list: current };
      next.splice(idx2, 1);
      removed += 1;
    }
    return { ok: true, list: next, removed: removed };
  }

  function renameSnapshot(list, id, name) {
    var arr = Array.isArray(list) ? list.slice() : [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].id === id) {
        var copy = cloneJson(arr[i], arr[i]);
        copy.name = clean(name, MAX_NAME);
        arr[i] = copy;
        return arr;
      }
    }
    return arr;
  }

  function removeSnapshot(list, id) {
    return (Array.isArray(list) ? list : []).filter(function (s) { return s.id !== id; });
  }

  function displayName(snap, template) {
    if (snap && snap.name) return snap.name;
    var text = htmlToText(snap && snap.content ? snap.content.html : "").replace(/\s+/g, " ").trim();
    if (text) {
      var chars = Array.from ? Array.from(text) : text.split("");
      return chars.slice(0, 40).join("");
    }
    var tpl = template || "Snapshot {n}";
    return tpl.replace("{n}", String(snap && snap.seq ? snap.seq : 1));
  }

  function signature(draft) {
    var content = normalizeContent(draft || {});
    return JSON.stringify({
      title: content.title,
      docLang: content.docLang,
      citationStyle: content.citationStyle,
      html: content.html,
      sources: content.sources,
      analyses: content.analyses || null
    });
  }

  function shouldAutoSnapshot(lastSignature, currentSignature, lastAutoAt, now) {
    if (!currentSignature) return false;
    if (lastSignature === currentSignature) return false;
    var t = Number(now) || Date.now();
    var prev = Number(lastAutoAt) || 0;
    if (prev > 0 && t - prev < AUTO_INTERVAL_MS) return false;
    return true;
  }

  // Paragraph-level diff: oldest snapshot paragraphs vs current paragraphs.
  function diffHtml(oldHtml, currentHtml) {
    var a = htmlToParagraphs(oldHtml);
    var b = htmlToParagraphs(currentHtml);
    var n = a.length;
    var m = b.length;
    var dp = [];
    var i;
    var j;
    for (i = 0; i <= n; i++) {
      dp.push(new Array(m + 1).fill(0));
    }
    for (i = n - 1; i >= 0; i--) {
      for (j = m - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var entries = [];
    var added = 0;
    var removed = 0;
    var unchanged = 0;
    i = 0;
    j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) {
        entries.push({ type: "same", text: a[i] });
        unchanged += 1;
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        entries.push({ type: "removed", text: a[i] });
        removed += 1;
        i += 1;
      } else {
        entries.push({ type: "added", text: b[j] });
        added += 1;
        j += 1;
      }
    }
    while (i < n) { entries.push({ type: "removed", text: a[i] }); removed += 1; i += 1; }
    while (j < m) { entries.push({ type: "added", text: b[j] }); added += 1; j += 1; }
    return { entries: entries, added: added, removed: removed, unchanged: unchanged };
  }

  function plainTextExport(snap) {
    var c = snap && snap.content ? snap.content : {};
    var lines = [];
    if (c.title) lines.push(c.title, "");
    var body = htmlToText(c.html);
    if (body) lines.push(body);
    return lines.join("\n") + "\n";
  }

  global.SAL_WRITE_SNAPSHOTS = {
    MAX_SNAPSHOTS: MAX_SNAPSHOTS,
    MAX_SNAPSHOT_BYTES: MAX_SNAPSHOT_BYTES,
    MAX_TOTAL_BYTES: MAX_TOTAL_BYTES,
    AUTO_INTERVAL_MS: AUTO_INTERVAL_MS,
    MAX_NAME: MAX_NAME,
    SNAP_ID_RE: SNAP_ID_RE,
    IMG_ID_RE: IMG_ID_RE,
    byteLength: byteLength,
    clean: clean,
    normalizeIso: normalizeIso,
    emptySnapshots: emptySnapshots,
    normalizeSnapshot: normalizeSnapshot,
    normalizeSnapshots: normalizeSnapshots,
    sortNewest: sortNewest,
    makeSnapshot: makeSnapshot,
    snapshotSize: snapshotSize,
    totalSize: totalSize,
    nextSeq: nextSeq,
    addSnapshot: addSnapshot,
    renameSnapshot: renameSnapshot,
    removeSnapshot: removeSnapshot,
    displayName: displayName,
    signature: signature,
    shouldAutoSnapshot: shouldAutoSnapshot,
    htmlToParagraphs: htmlToParagraphs,
    htmlToText: htmlToText,
    countWordsFromHtml: countWordsFromHtml,
    imageIdsFromHtml: imageIdsFromHtml,
    diffHtml: diffHtml,
    plainTextExport: plainTextExport
  };
})(typeof window !== "undefined" ? window : this);
