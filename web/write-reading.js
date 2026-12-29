/* «محرّر البحث» reading list + PDF helpers (pure, no DOM, no network).
   PDF files never leave the browser: this module only validates metadata and
   builds HTML; IndexedDB blob storage lives in write.js, PDF rendering in
   write-pdf.js. */
(function (global) {
  "use strict";

  var MAX_PDF_BYTES = 50 * 1024 * 1024;
  var MAX_PDF_NAME = 200;
  var PDF_ID_RE = /^pdf-[A-Za-z0-9_-]{4,40}$/;
  var SOURCE_ID_RE = /^src-[A-Za-z0-9_-]{2,40}$/;
  var STYLES = ["apa", "mla", "bibtex", "arabic"];

  function clean(value, max) {
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max || 500) : "";
  }
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function normLang(lang) { return lang === "en" || lang === "fr" ? lang : "ar"; }
  function tr(lang, ar, en, fr) { return lang === "en" ? en : lang === "fr" ? fr : ar; }

  function isPdfId(value) { return typeof value === "string" && PDF_ID_RE.test(value); }

  // Map a pdf.js / storage error to one of three honest states.
  function classifyPdfError(error) {
    var raw = "";
    if (error && typeof error === "object") {
      raw = String(error.name || "") + " " + String(error.message || "") + " " + String(error.code || "");
    } else {
      raw = String(error || "");
    }
    var low = raw.toLowerCase();
    if (/password|encrypt|needs password|passwordexception/.test(low)) return "encrypted";
    if (/missing_pdf|missing pdf|no blob|not found/.test(low)) return "missing";
    return "corrupt";
  }

  function validatePdfFile(file) {
    if (!file || typeof file !== "object") return { ok: false, code: "type" };
    var name = clean(file.name, MAX_PDF_NAME);
    var type = String(file.type || "").toLowerCase();
    var looksPdf = /\.pdf$/i.test(name) || type === "application/pdf";
    if (!looksPdf) return { ok: false, code: "type" };
    var size = Number(file.size);
    if (!Number.isFinite(size) || size <= 0) return { ok: false, code: "empty" };
    if (size > MAX_PDF_BYTES) return { ok: false, code: "too_large" };
    return { ok: true };
  }

  function makeReadingSource(input, existingIds, makeId) {
    input = input || {};
    var M = global.SAL_WRITE || {};
    var kind = input.kind === "pdf" ? "pdf" : "link";
    var pdfId = kind === "pdf" && isPdfId(input.pdfId) ? input.pdfId : "";
    if (kind === "pdf" && !pdfId) return { ok: false, code: "bad_pdf" };
    var pdfName = kind === "pdf" ? clean(input.pdfName, MAX_PDF_NAME) : "";
    var title = clean(input.title, 500);
    var url = clean(input.url, 1000);
    if (kind === "pdf") {
      if (!pdfName && !title) return { ok: false, code: "missing" };
      if (!title) title = pdfName.replace(/\.pdf$/i, "");
      url = url || "";
    } else {
      if (!url && !title) return { ok: false, code: "missing" };
      if (!title) title = url;
    }
    var baseInput = {
      id: input.id,
      authors: input.authors,
      year: input.year,
      title: title,
      publisher: input.publisher,
      page: input.page,
      url: url,
      doi: input.doi
    };
    if (typeof M.makeSource === "function") {
      var made = M.makeSource(baseInput, existingIds || [], makeId);
      if (!made || !made.ok) return made || { ok: false, code: "missing" };
      var source = made.source;
      source.kind = kind;
      source.read = input.read === true;
      source.pdfId = pdfId;
      source.pdfName = pdfName;
      return { ok: true, source: source };
    }
    return { ok: false, code: "model_missing" };
  }

  // Keep reading fields when a saved draft is loaded or repaired.
  function normalizeSource(raw, existingIds, makeId) {
    if (!raw || typeof raw !== "object") return null;
    var kind = raw.kind === "pdf" && isPdfId(raw.pdfId) ? "pdf" : raw.kind === "link" ? "link" : "manual";
    var base = {
      id: SOURCE_ID_RE.test(String(raw.id || "")) ? raw.id : undefined,
      authors: raw.authors,
      year: raw.year,
      title: raw.title,
      publisher: raw.publisher,
      page: raw.page,
      url: raw.url,
      doi: raw.doi
    };
    var M = global.SAL_WRITE || {};
    if (typeof M.makeSource !== "function") return null;
    var made = M.makeSource(base, existingIds || [], makeId);
    if (!made || !made.ok) return null;
    var source = made.source;
    source.kind = kind;
    source.read = raw.read === true;
    source.pdfId = kind === "pdf" ? raw.pdfId : "";
    source.pdfName = kind === "pdf" ? clean(raw.pdfName, MAX_PDF_NAME) : "";
    return source;
  }

  function toggleRead(source) {
    if (!source || typeof source !== "object") return source;
    var copy = {};
    for (var key in source) if (Object.prototype.hasOwnProperty.call(source, key)) copy[key] = source[key];
    copy.read = !source.read;
    return copy;
  }

  function addSource(list, source) {
    var out = Array.isArray(list) ? list.slice() : [];
    if (!source || !source.id) return out;
    for (var i = 0; i < out.length; i++) {
      if (out[i] && out[i].id === source.id) { out[i] = source; return out; }
    }
    out.push(source);
    return out.length > 100 ? out.slice(0, 100) : out;
  }

  function removeSource(list, id) {
    return (Array.isArray(list) ? list : []).filter(function (item) { return item && item.id !== id; });
  }

  function readingSources(sources) {
    return (Array.isArray(sources) ? sources : []).filter(function (s) {
      return s && (s.kind === "pdf" || s.kind === "link");
    });
  }

  function quoteCitation(source, style, lang, page) {
    var M = global.SAL_WRITE || {};
    var st = STYLES.indexOf(style) === -1 ? "apa" : style;
    if (typeof M.formatInText === "function") return M.formatInText(source, st, lang, page);
    var authors = Array.isArray(source && source.authors) ? source.authors.join(", ") : "";
    var who = authors || clean(source && source.title, 80) || tr(lang, "بلا مؤلف", "No author", "Sans auteur");
    var pg = clean(page, 40);
    return "(" + who + (pg ? ", " + tr(lang, "ص. ", "p. ", "p. ") + pg : "") + ")";
  }

  // Quote HTML inserted into the draft: a highlighted .w-quote span tied to the
  // source + PDF page, followed by the existing .w-cite citation chip.
  function buildQuoteHtml(input) {
    input = input || {};
    var source = input.source || {};
    var sid = clean(source.id || input.sourceId, 48);
    if (!SOURCE_ID_RE.test(sid)) return { ok: false, code: "bad_source" };
    var text = clean(input.text, 4000);
    if (!text) return { ok: false, code: "empty" };
    var page = clean(String(input.page == null ? "" : input.page), 40) || "1";
    var style = STYLES.indexOf(input.style) === -1 ? "apa" : input.style;
    var quoteId = clean(input.quoteId, 40).replace(/[^A-Za-z0-9_-]/g, "");
    if (!/^[A-Za-z0-9_-]{2,40}$/.test(quoteId)) quoteId = "q" + Date.now().toString(36);
    var citation = quoteCitation(source, style, normLang(input.lang), page);
    var html = '<p><span class="w-quote" id="wq-' + quoteId + '" data-quote-id="' + quoteId
      + '" data-source-id="' + esc(sid) + '" data-page="' + esc(page) + '">' + esc(text)
      + '</span> <span class="w-cite" contenteditable="false" data-source-id="' + esc(sid)
      + '" data-style="' + style + '" data-page="' + esc(page) + '">' + esc(citation) + '</span></p>';
    return { ok: true, html: html, quoteId: quoteId, citation: citation };
  }

  global.SAL_WRITE_READING = {
    MAX_PDF_BYTES: MAX_PDF_BYTES,
    isPdfId: isPdfId,
    classifyPdfError: classifyPdfError,
    validatePdfFile: validatePdfFile,
    makeReadingSource: makeReadingSource,
    normalizeSource: normalizeSource,
    toggleRead: toggleRead,
    addSource: addSource,
    removeSource: removeSource,
    readingSources: readingSources,
    quoteCitation: quoteCitation,
    buildQuoteHtml: buildQuoteHtml
  };
})(typeof window !== "undefined" ? window : this);
