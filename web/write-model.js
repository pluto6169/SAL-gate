/* «محرّر البحث» / Research editor model: pure citation and source helpers.
   No DOM, no network, no libraries. Mirrors the Nut APA logic: missing fields
   are shown as honest placeholders (no author -> «بلا مؤلف») and are never
   guessed. APA, MLA, BibTeX and Arabic simplified formats share the single
   source record. */
(function (global) {
  "use strict";

  var LANGS = ["ar", "en", "fr"];
  var STYLES = ["apa", "mla", "bibtex", "arabic"];
  var WORDS = {
    ar: { noAuthor: "بلا مؤلف", noYear: "د.ت.", noTitle: "بلا عنوان", noPublisher: "بلا ناشر", p: "ص.", and: "و", etAl: "وآخرون", unknownSource: "مصدر غير معروف" },
    en: { noAuthor: "No author", noYear: "n.d.", noTitle: "No title", noPublisher: "No publisher", p: "p.", and: "&", etAl: "et al.", unknownSource: "Unknown source" },
    fr: { noAuthor: "Sans auteur", noYear: "s. d.", noTitle: "Sans titre", noPublisher: "Sans éditeur", p: "p.", and: "et", etAl: "et al.", unknownSource: "Source inconnue" }
  };

  function tr(lang, ar, en, fr) { return lang === "en" ? en : lang === "fr" ? fr : ar; }
  function normLang(lang) { return lang === "en" || lang === "fr" ? lang : "ar"; }
  function clean(value, max) {
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max || 500) : "";
  }
  function normDoi(value) {
    var raw = clean(value, 300);
    if (!raw) return "";
    raw = raw.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "").trim();
    return /^10\.\d{4,9}\/\S+$/.test(raw) ? raw : "";
  }
  function safeHttp(value) {
    var raw = clean(value, 1000);
    if (!raw) return "";
    try {
      var u = new URL(raw);
      return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
    } catch (e) {
      return "";
    }
  }
  function authorsOf(source) {
    source = source || {};
    var list = Array.isArray(source.authors) ? source.authors : typeof source.authors === "string" ? source.authors.split(/[;؛\n]/) : [];
    var out = [];
    for (var i = 0; i < list.length && out.length < 12; i++) {
      var name = clean(list[i], 200);
      if (name && out.indexOf(name) === -1) out.push(name);
    }
    return out;
  }
  function linkOf(source) {
    var doi = normDoi(source && source.doi);
    if (doi) return "https://doi.org/" + doi;
    return safeHttp(source && source.url);
  }

  function makeSource(input, existingIds, makeId) {
    input = input || {};
    var authors = authorsOf(input);
    var title = clean(input.title, 500);
    var publisher = clean(input.publisher, 300);
    var page = clean(input.page, 40);
    var year = clean(input.year, 20);
    var rawUrl = clean(input.url, 1000);
    var url = "";
    if (rawUrl) {
      url = safeHttp(rawUrl);
      if (!url) return { ok: false, code: "bad_url" };
    }
    var rawDoi = clean(input.doi, 300);
    var doi = "";
    if (rawDoi) {
      doi = normDoi(rawDoi);
      if (!doi) return { ok: false, code: "bad_doi" };
    }
    if (!title && !url && !doi) return { ok: false, code: "missing" };
    if (doi && !url) url = "https://doi.org/" + doi;
    var id = clean(input.id, 48);
    var used = existingIds || [];
    if (!/^src-[A-Za-z0-9_-]{2,40}$/.test(id) || used.indexOf(id) !== -1) {
      var generated = "";
      for (var attempt = 0; attempt < 5; attempt++) {
        generated = "src-" + (typeof makeId === "function" ? makeId() : Math.random().toString(36).slice(2, 10));
        if (used.indexOf(generated) === -1) break;
      }
      id = generated;
    }
    return {
      ok: true,
      source: { id: id, authors: authors, year: year, title: title, publisher: publisher, page: page, url: url, doi: doi }
    };
  }

  function authorLine(source, lang) {
    var authors = authorsOf(source);
    return authors.length ? authors.join(", ") : WORDS[normLang(lang)].noAuthor;
  }
  function authorShort(source, lang) {
    var l = normLang(lang);
    var authors = authorsOf(source);
    if (!authors.length) return WORDS[l].noAuthor;
    if (authors.length === 1) return authors[0];
    if (authors.length === 2) return authors[0] + " " + WORDS[l].and + " " + authors[1];
    return authors[0] + " " + WORDS[l].etAl;
  }
  function yearLine(source, lang) { return clean(source && source.year, 20) || WORDS[normLang(lang)].noYear; }
  function titleLine(source, lang) { return clean(source && source.title, 500) || WORDS[normLang(lang)].noTitle; }
  function publisherLine(source, lang) { return clean(source && source.publisher, 300) || WORDS[normLang(lang)].noPublisher; }

  function citationKey(source) {
    source = source || {};
    var authors = authorsOf(source);
    var seed = authors.length ? authors[0] : (clean(source.title, 80) || clean(source.id, 40) || "source");
    var ascii = seed.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16);
    if (!ascii) {
      var sid = clean(source.id, 40).replace(/[^A-Za-z0-9]+/g, "");
      ascii = "source" + (sid ? sid.replace(/^src/, "") : "");
    }
    var year = clean(source.year, 20).replace(/[^0-9A-Za-z]/g, "") || "nd";
    return ascii + "_" + year;
  }

  function formatReference(source, style, lang) {
    source = source || {};
    style = STYLES.indexOf(style) === -1 ? "apa" : style;
    var l = style === "arabic" ? "ar" : normLang(lang);
    var authors = authorLine(source, l);
    var year = yearLine(source, l);
    var title = titleLine(source, l);
    var publisher = publisherLine(source, l);
    var link = linkOf(source);
    var page = clean(source.page, 40);
    if (style === "mla") {
      var open = l === "en" ? '"' : "«";
      var close = l === "en" ? '"' : "»";
      return authors + ". " + open + title + "." + close + " " + publisher + ", " + year + "." + (link ? " " + link + "." : "");
    }
    if (style === "bibtex") {
      var lines = ["@misc{" + citationKey(source) + ","];
      var realAuthors = authorsOf(source);
      if (realAuthors.length) lines.push("  author = {" + realAuthors.join(" and ") + "},");
      if (clean(source.title, 500)) lines.push("  title = {" + clean(source.title, 500) + "},");
      if (clean(source.year, 20)) lines.push("  year = {" + clean(source.year, 20) + "},");
      if (clean(source.publisher, 300)) lines.push("  publisher = {" + clean(source.publisher, 300) + "},");
      if (source.doi && normDoi(source.doi)) lines.push("  doi = {" + normDoi(source.doi) + "},");
      if (source.url && safeHttp(source.url)) lines.push("  url = {" + safeHttp(source.url) + "},");
      lines.push("}");
      return lines.join("\n");
    }
    if (style === "arabic") {
      return authors + " (" + year + "). «" + title + "». " + publisher + (page ? "، ص. " + page : "") + (link ? "، " + link : "") + ".";
    }
    return authors + " (" + year + "). " + title + ". " + publisher + "." + (link ? " " + link : "");
  }

  function formatInText(source, style, lang, page) {
    source = source || {};
    style = STYLES.indexOf(style) === -1 ? "apa" : style;
    var l = style === "arabic" ? "ar" : normLang(lang);
    var w = WORDS[l];
    var authors = authorShort(source, l);
    var year = yearLine(source, l);
    var pg = clean(page, 40);
    if (style === "bibtex") return "\\cite{" + citationKey(source) + "}";
    if (style === "mla") {
      if (l === "ar") return "(" + authors + (pg ? " ص. " + pg : "") + ")";
      return "(" + authors + (pg ? " " + pg : "") + ")";
    }
    if (style === "arabic") {
      return "(" + authors + "، " + year + (pg ? "، ص " + pg : "") + ")";
    }
    if (l === "ar") return "(" + authors + "، " + year + (pg ? "، ص. " + pg : "") + ")";
    return "(" + authors + ", " + year + (pg ? ", " + w.p + " " + pg : "") + ")";
  }

  function sortSources(sources, lang) {
    var l = normLang(lang);
    var list = Array.isArray(sources) ? sources.slice() : [];
    var collator;
    try { collator = new Intl.Collator(l, { numeric: true, sensitivity: "base" }); } catch (e) { collator = null; }
    function cmp(a, b) {
      var ak = authorLine(a, l) + "\u0000" + yearLine(a, l) + "\u0000" + titleLine(a, l) + "\u0000" + clean(a.id, 48);
      var bk = authorLine(b, l) + "\u0000" + yearLine(b, l) + "\u0000" + titleLine(b, l) + "\u0000" + clean(b.id, 48);
      return collator ? collator.compare(ak, bk) : ak < bk ? -1 : ak > bk ? 1 : 0;
    }
    return list.sort(cmp);
  }

  function uniqueCitedIds(html) {
    var out = [];
    var seen = {};
    if (typeof html !== "string") return out;
    var re = /data-source-id="([^"]+)"/g;
    var m;
    while ((m = re.exec(html))) {
      var id = m[1];
      if (id && !seen[id]) { seen[id] = true; out.push(id); }
    }
    return out;
  }

  // Citation report: counts only passages the user marked as quoted. It is not
  // an automatic plagiarism detector and never estimates beyond marked text.
  var QUOTE_PERCENT_THRESHOLD = 20;
  var QUOTE_WORDS_THRESHOLD = 100;
  function countWordsText(text) {
    if (typeof text !== "string" || !text) return 0;
    var words;
    try { words = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu); }
    catch (e) { words = text.split(/\s+/).filter(Boolean); }
    return words ? words.length : 0;
  }
  function round1(value) { return Math.round(value * 10) / 10; }
  function formatPercent(value) {
    var num = Number(value) || 0;
    return (Math.round(num * 10) / 10 === Math.round(num) ? String(Math.round(num)) : num.toFixed(1)) + "%";
  }
  function reportSourceLabel(source, lang) {
    var l = normLang(lang);
    var authors = authorsOf(source);
    if (authors.length) {
      var year = clean(source && source.year, 20);
      return authors.join(", ") + (year ? " (" + year + ")" : "");
    }
    return titleLine(source, l);
  }
  function reportAnchor(quoteId, index, used) {
    var raw = String(quoteId || "").replace(/[^A-Za-z0-9_]/g, "_").replace(/^_+/, "");
    if (!raw) raw = "q" + (index + 1);
    raw = ("q_" + raw).slice(0, 38);
    var anchor = raw;
    var n = 2;
    while (used[anchor]) { anchor = raw.slice(0, 35) + "_" + n; n += 1; }
    used[anchor] = true;
    return anchor;
  }
  function buildCitationReport(input) {
    input = input || {};
    var lang = normLang(input.lang);
    var l = lang;
    var totalWords = Math.max(0, Number(input.totalWords) || 0);
    var sourceList = Array.isArray(input.sources) ? input.sources : [];
    var byId = {};
    for (var s = 0; s < sourceList.length; s++) byId[sourceList[s].id] = sourceList[s];
    var rawSegments = Array.isArray(input.segments) ? input.segments : [];
    var usedAnchors = {};
    var segments = [];
    for (var i = 0; i < rawSegments.length; i++) {
      var raw = rawSegments[i] || {};
      var quoteId = clean(raw.quoteId, 40).replace(/[^A-Za-z0-9_-]/g, "") || ("q" + (i + 1));
      var sourceId = clean(raw.sourceId, 48);
      var source = byId[sourceId];
      var text = typeof raw.text === "string" ? raw.text : "";
      segments.push({
        quoteId: quoteId,
        anchor: reportAnchor(quoteId, i, usedAnchors),
        sourceId: sourceId,
        sourceLabel: source ? reportSourceLabel(source, l) : WORDS[l].unknownSource,
        words: typeof raw.words === "number" ? Math.max(0, raw.words) : countWordsText(text),
        page: clean(raw.page, 40),
        preview: clean(text, 80)
      });
    }
    var quoteWords = 0;
    var longest = null;
    var rowMap = {};
    var rowOrder = [];
    for (var j = 0; j < segments.length; j++) {
      var seg = segments[j];
      quoteWords += seg.words;
      if (!longest || seg.words > longest.words) longest = seg;
      var row = rowMap[seg.sourceId];
      if (!row) {
        row = { sourceId: seg.sourceId, label: seg.sourceLabel, quoteCount: 0, words: 0, pages: [], pageSeen: {} };
        rowMap[seg.sourceId] = row;
        rowOrder.push(seg.sourceId);
      }
      row.quoteCount += 1;
      row.words += seg.words;
      if (seg.page && !row.pageSeen[seg.page]) { row.pageSeen[seg.page] = true; row.pages.push(seg.page); }
    }
    var quotePercent = totalWords > 0 ? round1(quoteWords / totalWords * 100) : 0;
    var collator;
    try { collator = new Intl.Collator(l, { numeric: true, sensitivity: "base" }); } catch (e) { collator = null; }
    function cmp(a, b) { return collator ? collator.compare(a, b) : a < b ? -1 : a > b ? 1 : 0; }
    var rows = [];
    for (var r = 0; r < rowOrder.length; r++) {
      var item = rowMap[rowOrder[r]];
      rows.push({
        sourceId: item.sourceId,
        label: item.label,
        quoteCount: item.quoteCount,
        words: item.words,
        percent: totalWords > 0 ? round1(item.words / totalWords * 100) : 0,
        pages: item.pages.slice().sort(cmp)
      });
    }
    rows.sort(function (a, b) { return cmp(a.label, b.label); });
    var warnings = [];
    if (quotePercent > QUOTE_PERCENT_THRESHOLD) warnings.push({ code: "overall_ratio", percent: quotePercent });
    for (var k = 0; k < segments.length; k++) {
      if (segments[k].words > QUOTE_WORDS_THRESHOLD) {
        warnings.push({ code: "long_quote", quoteId: segments[k].quoteId, anchor: segments[k].anchor, sourceId: segments[k].sourceId, words: segments[k].words });
      }
    }
    return {
      totalWords: totalWords,
      quoteWords: quoteWords,
      quotePercent: quotePercent,
      longest: longest,
      segments: segments,
      sources: rows,
      warnings: warnings,
      thresholds: { percent: QUOTE_PERCENT_THRESHOLD, words: QUOTE_WORDS_THRESHOLD }
    };
  }

  global.SAL_WRITE = {
    LANGS: LANGS,
    STYLES: STYLES,
    WORDS: WORDS,
    tr: tr,
    clean: clean,
    normDoi: normDoi,
    safeHttp: safeHttp,
    authorsOf: authorsOf,
    linkOf: linkOf,
    makeSource: makeSource,
    authorLine: authorLine,
    authorShort: authorShort,
    citationKey: citationKey,
    formatReference: formatReference,
    formatInText: formatInText,
    sortSources: sortSources,
    uniqueCitedIds: uniqueCitedIds,
    countWordsText: countWordsText,
    formatPercent: formatPercent,
    reportSourceLabel: reportSourceLabel,
    buildCitationReport: buildCitationReport
  };
})(typeof window !== "undefined" ? window : this);
