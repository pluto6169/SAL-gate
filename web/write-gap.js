/* SAL Gate — local draft gap radar for /write (ar/en/fr).
   Pure local rules over the draft HTML and the reading list. No network,
   no model, no external library. Exposes window.SAL_WRITE_GAP. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SAL_WRITE_GAP = api;
})(typeof window !== "undefined" ? window : this, function () {
  "use strict";

  var MIN_SECTION_WORDS = 6;
  var MAX_SENTENCE_WORDS = 35;
  var AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

  function decodeEntities(text) {
    return String(text || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, "\"")
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#x([0-9a-f]+);/gi, function (_m, hex) {
        try { return String.fromCodePoint(parseInt(hex, 16)); } catch (e) { return " "; }
      })
      .replace(/&#(\d+);/g, function (_m, dec) {
        try { return String.fromCodePoint(parseInt(dec, 10)); } catch (e) { return " "; }
      });
  }

  function stripTags(html) {
    return decodeEntities(
      String(html || "")
        .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
        .replace(/<\/(p|div|li|h[1-6]|tr|td|th|blockquote|section|figcaption|table|ul|ol)>/gi, " ")
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/<[^>]+>/g, " ")
    ).replace(/\s+/g, " ").trim();
  }

  function plainText(html) {
    return decodeEntities(
      String(html || "")
        .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
        .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|section|figcaption|table|ul|ol)>/gi, "\n")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
    ).replace(/[ \t\f\v\u00a0]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  }

  function normalizeText(input) {
    var text = String(input || "");
    try { text = text.normalize("NFKD"); } catch (e) { /* older engines */ }
    return text
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064a")
      .replace(/\u0629/g, "\u0647")
      .replace(AR_DIACRITICS, "")
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function countWords(text) {
    var norm = normalizeText(text);
    if (!norm) return 0;
    return norm.split(" ").filter(Boolean).length;
  }

  function truncate(text, max) {
    var arr = Array.from(String(text || "").trim());
    if (arr.length <= max) return arr.join("");
    return arr.slice(0, Math.max(1, max - 1)).join("") + "…";
  }

  function firstWords(text, n) {
    return String(text || "").trim().split(/\s+/).slice(0, n).join(" ");
  }

  function contextAround(text, index, length) {
    var start = Math.max(0, index - 45);
    var end = Math.min(text.length, index + length + 45);
    return text.slice(start, end).replace(/\s+/g, " ").trim();
  }

  function describeGap(gap, lang) {
    var l = lang === "en" || lang === "fr" ? lang : "ar";
    var p = gap.params || {};
    var keys = {
      empty_section: {
        ar: "قسم فاضٍ: العنوان «{title}» بدون نص تحته.",
        en: "Empty section: heading “{title}” has no text below it.",
        fr: "Section vide : le titre « {title} » n’a pas de texte."
      },
      short_section: {
        ar: "قسم قصير جدًا: «{title}» فيه {words} كلمة فقط (الحد الأدنى {limit}).",
        en: "Very short section: “{title}” has only {words} words (minimum {limit}).",
        fr: "Section trop courte : « {title} » contient seulement {words} mots (minimum {limit})."
      },
      long_sentence: {
        ar: "جملة طويلة جدًا: {words} كلمة (الحد {limit}).",
        en: "Very long sentence: {words} words (limit {limit}).",
        fr: "Phrase trop longue : {words} mots (limite {limit})."
      },
      no_references: {
        ar: "المسودة بدون أي مرجع في قائمة القراءة.",
        en: "The draft has no reference in the reading list.",
        fr: "Le brouillon n’a aucune référence dans la liste de lecture."
      },
      source_not_mentioned: {
        ar: "عنصر في قائمة القراءة غير مذكور في النص: «{title}».",
        en: "Reading-list item not mentioned in the text: “{title}”.",
        fr: "Élément de la liste de lecture non cité dans le texte : « {title} »."
      },
      unlinked_citation: {
        ar: "مصدر مذكور في النص وغير مربوط بقائمة القراءة: {citation}.",
        en: "Source cited in the text but not linked to the reading list: {citation}.",
        fr: "Source citée dans le texte mais absente de la liste de lecture : {citation}."
      },
      broken_internal_link: {
        ar: "رابط داخلي مكسور: {href}.",
        en: "Broken internal link: {href}.",
        fr: "Lien interne cassé : {href}."
      },
      duplicate_reference: {
        ar: "مرجع مكرر في قائمة القراءة: «{title}».",
        en: "Duplicate reference in the reading list: “{title}”.",
        fr: "Référence en double dans la liste de lecture : « {title} »."
      },
      reference_numbers_not_sequential: {
        ar: "أرقام المراجع مش متسلسلة: ظهر {actual} بدل {expected}.",
        en: "Reference numbers are not sequential: found {actual} instead of {expected}.",
        fr: "Numéros de référence non séquentiels : {actual} au lieu de {expected}."
      }
    };
    var template = (keys[gap.type] && keys[gap.type][l]) || "";
    return template.replace(/\{(\w+)\}/g, function (_m, key) {
      return p[key] === undefined || p[key] === null ? "" : String(p[key]);
    });
  }

  function locationText(gap, lang) {
    var l = lang === "en" || lang === "fr" ? lang : "ar";
    var loc = gap.location || {};
    if (gap.place === "reading") {
      var base = l === "en" ? "Reading list" : l === "fr" ? "Liste de lecture" : "قائمة القراءة";
      return loc.title ? base + " · " + truncate(loc.title, 70) : base;
    }
    if (gap.type === "broken_internal_link") {
      var prefix = l === "en" ? "Link in text" : l === "fr" ? "Lien dans le texte" : "رابط في النص";
      return prefix + " · " + truncate(loc.href || "", 70);
    }
    if (loc.snippet) {
      var prefix2 = l === "en" ? "Text" : l === "fr" ? "Texte" : "النص";
      return prefix2 + " · " + truncate(loc.snippet, 80);
    }
    return loc.heading ? truncate(loc.heading, 80) : "";
  }

  var STOP_WORDS = (function () {
    var words = ["في", "من", "على", "عن", "الى", "إلى", "على", "مع", "هذا", "هذه", "ذلك", "التي", "الذي", "the", "and", "for", "with", "from", "des", "les", "une", "dans", "pour", "avec", "sur", "est"];
    var set = {};
    for (var i = 0; i < words.length; i++) set[normalizeText(words[i])] = true;
    return set;
  })();

  function sourceTitle(src) {
    var title = String((src && (src.title || src.pdfName || src.url)) || "").trim();
    return title || "بدون عنوان";
  }

  function sourceAuthors(src) {
    if (!src) return [];
    if (Array.isArray(src.authors)) return src.authors.map(function (a) { return String(a || "").trim(); }).filter(Boolean);
    if (typeof src.authors === "string") return src.authors.split(/[;؛\n]/).map(function (a) { return a.trim(); }).filter(Boolean);
    return [];
  }

  function sourceMentionedInText(src, bodyNorm) {
    var titleNorm = normalizeText(sourceTitle(src));
    if (titleNorm && bodyNorm.indexOf(titleNorm) !== -1) return true;
    var words = titleNorm.split(" ").filter(function (w) { return w.length >= 3 && !STOP_WORDS[w] && !/^\d+$/.test(w); });
    if (words.length >= 2) {
      var hits = 0;
      for (var i = 0; i < words.length; i++) if (bodyNorm.indexOf(words[i]) !== -1) hits += 1;
      if (hits / words.length >= 0.6) return true;
    } else if (words.length === 1 && words[0].length >= 4 && bodyNorm.indexOf(words[0]) !== -1) {
      return true;
    }
    var authors = sourceAuthors(src);
    for (var j = 0; j < authors.length; j++) {
      var aNorm = normalizeText(authors[j]);
      if (!aNorm) continue;
      if (aNorm.length >= 3 && bodyNorm.indexOf(aNorm) !== -1) return true;
      var last = aNorm.split(" ").filter(Boolean).pop() || "";
      if (last.length >= 4 && bodyNorm.indexOf(last) !== -1) return true;
    }
    return false;
  }

  function citationMatchesSources(authorPart, yearPart, sources) {
    var year = String(yearPart || "").replace(/[a-z]+$/i, "");
    var aNorm = normalizeText(authorPart);
    var aTokens = aNorm.split(" ").filter(function (w) { return w.length >= 3 && !STOP_WORDS[w] && !/^\d+$/.test(w); });
    if (!aTokens.length) aTokens = aNorm.split(" ").filter(Boolean);
    for (var i = 0; i < sources.length; i++) {
      var src = sources[i] || {};
      if (String(src.year || "").trim() !== year) continue;
      var hay = normalizeText([sourceTitle(src), sourceAuthors(src).join(" "), src.publisher || ""].join(" "));
      for (var j = 0; j < aTokens.length; j++) {
        if (hay.indexOf(aTokens[j]) !== -1) return true;
      }
    }
    return false;
  }

  function isKnownInternalRoute(href) {
    var raw = String(href || "").trim();
    if (!raw || raw.charAt(0) !== "/" || raw.indexOf("//") === 0) return true; // empty handled separately
    var path = raw.split("#")[0].split("?")[0];
    if (!path) return true;
    var langMatch = /^\/(en|fr)(\/.*)?$/.exec(path);
    var base = langMatch ? (langMatch[2] || "/") : path;
    if (base === "/" || /^\/$/.test(base)) return true;
    if (/^\/(search|sources|glossary|tree|atlas|tags|t|compass|lingua|nut|write|login|register|account|suggest|review|about|faq|concepts)\/?$/.test(base)) return true;
    if (/^\/c\/SAL-CON-\d{6}\/?$/.test(base)) return true;
    if (/^\/sources\/SAL-SRC-\d{6}\/?$/.test(base)) return true;
    if (/^\/tags\/[^/]+\/?$/.test(base)) return true;
    if (/^\/t\/[^/]+\/[^/]+\/?$/.test(base)) return true;
    if (/^\/guide\/[^/]+\/?$/.test(base)) return true;
    return false;
  }

  function analyze(input) {
    var data = input || {};
    var html = String(data.html || "");
    var sources = Array.isArray(data.sources) ? data.sources.filter(Boolean) : [];
    var gaps = [];
    var seq = 0;

    function addGap(gap) {
      gap.id = gap.type + ":" + (seq++);
      gap.impact = gap.impact || 1;
      gaps.push(gap);
    }

    // ---- Sections and subheadings -----------------------------------------
    var headingMatches = [];
    var hRe = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
    var hm;
    while ((hm = hRe.exec(html))) {
      headingMatches.push({
        level: Number(hm[1]),
        raw: hm[0],
        start: hm.index,
        end: hm.index + hm[0].length,
        text: stripTags(hm[2]).trim()
      });
    }
    var headingCount = headingMatches.length;
    for (var hi = 0; hi < headingMatches.length; hi++) {
      var h = headingMatches[hi];
      if (!h.text) continue;
      var bodyEnd = hi + 1 < headingMatches.length ? headingMatches[hi + 1].start : html.length;
      var bodyText = stripTags(html.slice(h.end, bodyEnd));
      var words = countWords(bodyText);
      if (words === 0) {
        addGap({
          type: "empty_section",
          subtype: h.level >= 2 ? "empty_subheading" : "empty_section",
          impact: 2,
          place: "editor",
          matchText: h.text,
          params: { title: truncate(h.text, 60), level: h.level },
          location: { heading: h.text, snippet: h.text, level: h.level },
          after: h.end
        });
      } else if (words < MIN_SECTION_WORDS) {
        addGap({
          type: "short_section",
          subtype: "short_section",
          impact: Math.max(1, MIN_SECTION_WORDS - words),
          place: "editor",
          matchText: h.text,
          params: { title: truncate(h.text, 60), words: words, limit: MIN_SECTION_WORDS },
          location: { heading: h.text, snippet: h.text + " — " + truncate(bodyText, 60), level: h.level },
          after: h.end
        });
      }
    }

    // ---- Sentences that are too long --------------------------------------
    var fullText = plainText(html);
    var rawSentences = fullText.split(/[.!?؟؛]+|\n+/);
    var sentenceOffset = 0;
    var sentenceCount = 0;
    for (var si = 0; si < rawSentences.length; si++) {
      var sentence = rawSentences[si].replace(/\s+/g, " ").trim();
      var sIndex = fullText.indexOf(sentence, sentenceOffset);
      if (sIndex >= 0) sentenceOffset = sIndex + sentence.length;
      if (!sentence) continue;
      var sWords = countWords(sentence);
      if (!sWords) continue;
      sentenceCount += 1;
      if (sWords > MAX_SENTENCE_WORDS) {
        var anchor = firstWords(sentence, 6);
        addGap({
          type: "long_sentence",
          subtype: "long_sentence",
          impact: sWords - MAX_SENTENCE_WORDS + 1,
          place: "editor",
          matchText: anchor,
          params: { words: sWords, limit: MAX_SENTENCE_WORDS },
          location: { snippet: truncate(sentence, 100), sentence: truncate(sentence, 240) },
          after: sIndex >= 0 ? sIndex : undefined
        });
      }
    }

    // ---- References and reading list --------------------------------------
    var bodyNorm = normalizeText(fullText);

    if (countWords(fullText) > 0 && sources.length === 0) {
      addGap({
        type: "no_references",
        subtype: "no_references",
        impact: 3,
        place: "reading",
        matchText: "",
        params: {},
        location: { title: "" }
      });
    }

    var seenSourceId = {};
    for (var ri = 0; ri < sources.length; ri++) {
      var src = sources[ri];
      var st = sourceTitle(src);
      var sourceId = String((src && src.id) || "");
      if (sourceId) seenSourceId[sourceId] = true;
      if (!sourceMentionedInText(src, bodyNorm)) {
        addGap({
          type: "source_not_mentioned",
          subtype: "reading_item_not_mentioned",
          impact: 1,
          place: "reading",
          sourceId: sourceId,
          matchText: st,
          params: { title: truncate(st, 70) },
          location: { title: st, sourceId: sourceId }
        });
      }
    }

    // Duplicate reading-list entries by normalized title, URL or DOI.
    var seenTitle = {};
    var seenUrl = {};
    var seenDoi = {};
    for (var di = 0; di < sources.length; di++) {
      var dupSrc = sources[di];
      var dupTitle = sourceTitle(dupSrc);
      var titleKey = normalizeText(dupSrc && dupSrc.title ? dupSrc.title : (dupSrc && dupSrc.pdfName) || "");
      var urlKey = String((dupSrc && dupSrc.url) || "").trim().toLowerCase().replace(/\/+$/, "");
      var doiKey = String((dupSrc && dupSrc.doi) || "").trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, "");
      var duplicateOf = "";
      if (titleKey && seenTitle[titleKey]) duplicateOf = seenTitle[titleKey];
      else if (urlKey && seenUrl[urlKey]) duplicateOf = seenUrl[urlKey];
      else if (doiKey && seenDoi[doiKey]) duplicateOf = seenDoi[doiKey];
      if (duplicateOf) {
        addGap({
          type: "duplicate_reference",
          subtype: "duplicate_reference",
          impact: 1,
          place: "reading",
          sourceId: String((dupSrc && dupSrc.id) || ""),
          matchText: dupTitle,
          params: { title: truncate(dupTitle, 70), duplicate_of: truncate(duplicateOf, 70) },
          location: { title: dupTitle, sourceId: String((dupSrc && dupSrc.id) || "") }
        });
      } else {
        if (titleKey) seenTitle[titleKey] = dupTitle;
        if (urlKey) seenUrl[urlKey] = dupTitle;
        if (doiKey) seenDoi[doiKey] = dupTitle;
      }
    }

    // Sources cited in the text but not linked to the reading list.
    if (sources.length > 0) {
      var citeRe = /[\(\[（]\s*([^()\[\]\n]{2,60}?)\s*[،,;]\s*((?:19|20)\d{2}[a-z]?)\s*[\)\]）]/g;
      var cm;
      while ((cm = citeRe.exec(fullText))) {
        var citationRaw = cm[0].replace(/\s+/g, " ").trim();
        if (citationMatchesSources(cm[1], cm[2], sources)) continue;
        var cIndex = cm.index;
        addGap({
          type: "unlinked_citation",
          subtype: "author_year_citation",
          impact: 1,
          place: "editor",
          matchText: citationRaw,
          params: { citation: truncate(citationRaw, 70) },
          location: { snippet: contextAround(fullText, cIndex, cm[0].length) },
          after: cIndex
        });
      }
      var numRe = /\[(\d{1,3})\]/g;
      var nm;
      while ((nm = numRe.exec(fullText))) {
        var num = Number(nm[1]);
        if (num >= 1 && num <= sources.length) continue;
        var marker = nm[0];
        addGap({
          type: "unlinked_citation",
          subtype: "numeric_citation",
          impact: 1,
          place: "editor",
          matchText: marker,
          params: { citation: marker },
          location: { snippet: contextAround(fullText, nm.index, marker.length) },
          after: nm.index
        });
      }
    }

    // ---- Reference numbering sequence -------------------------------------
    var seqRe = /\[(\d{1,3})\]/g;
    var sm;
    var seenNums = {};
    var expected = 1;
    while ((sm = seqRe.exec(fullText))) {
      var n = Number(sm[1]);
      if (seenNums[n]) continue;
      seenNums[n] = true;
      if (n !== expected) {
        addGap({
          type: "reference_numbers_not_sequential",
          subtype: "reference_numbers",
          impact: 1,
          place: "editor",
          matchText: sm[0],
          params: { actual: n, expected: expected },
          location: { snippet: contextAround(fullText, sm.index, sm[0].length) },
          after: sm.index
        });
        break;
      }
      expected += 1;
    }
    // Also flag a missing [1] when the list starts at 2 or higher (covered above).

    // ---- Internal links ---------------------------------------------------
    var ids = {};
    var idRe = /\sid\s*=\s*["']([^"']+)["']/gi;
    var im;
    while ((im = idRe.exec(html))) ids[im[1]] = true;
    var aRe = /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
    var am;
    while ((am = aRe.exec(html))) {
      var rawHref = decodeEntities(am[1] !== undefined ? am[1] : am[2] !== undefined ? am[2] : am[3] || "").trim();
      var linkText = stripTags(am[4]).trim();
      var broken = false;
      if (!rawHref || rawHref === "#") broken = true;
      else if (rawHref.charAt(0) === "#") {
        var anchor = rawHref.slice(1);
        broken = !anchor || !ids[anchor];
      } else if (rawHref.charAt(0) === "/" && rawHref.indexOf("//") !== 0) {
        broken = !isKnownInternalRoute(rawHref);
      }
      if (!broken) continue;
      var linkContext = contextAround(fullText, Math.max(0, fullText.indexOf(linkText)), linkText.length);
      addGap({
        type: "broken_internal_link",
        subtype: "broken_link",
        impact: 1,
        place: "editor",
        matchText: linkText || rawHref,
        params: { href: truncate(rawHref || "(فارغ)", 70) },
        location: { href: rawHref, snippet: linkContext || linkText },
        after: am.index
      });
    }

    // Stable order: no_references first, then document order of the remaining gaps.
    gaps.sort(function (a, b) {
      if (a.type === "no_references" && b.type !== "no_references") return -1;
      if (b.type === "no_references" && a.type !== "no_references") return 1;
      var ao = typeof a.after === "number" ? a.after : Number.MAX_SAFE_INTEGER;
      var bo = typeof b.after === "number" ? b.after : Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
      return a.id.localeCompare(b.id);
    });

    var byType = {};
    for (var gi = 0; gi < gaps.length; gi++) {
      byType[gaps[gi].type] = (byType[gaps[gi].type] || 0) + 1;
      delete gaps[gi].after;
    }
    return {
      gaps: gaps,
      totals: { total: gaps.length, byType: byType },
      textStats: {
        words: countWords(fullText),
        headings: headingCount,
        sentences: sentenceCount,
        sources: sources.length
      }
    };
  }

  return {
    analyze: analyze,
    describe: describeGap,
    locationText: locationText,
    normalizeText: normalizeText,
    countWords: countWords,
    isKnownInternalRoute: isKnownInternalRoute,
    MIN_SECTION_WORDS: MIN_SECTION_WORDS,
    MAX_SENTENCE_WORDS: MAX_SENTENCE_WORDS
  };
});
