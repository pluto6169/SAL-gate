/* Local semantic search for the research editor. Pure and offline:
   no network, no model, no library. Indexes the current draft, snapshots,
   sources/reading list and analysis notes in IndexedDB (the UI persists the
   index), with Arabic normalization, light roots, a small hand-written
   synonym dictionary, fuzzy matching and a simplified BM25 ranking. */
(function (global) {
  "use strict";

  var CHUNK_CHARS = 8192;
  var K1 = 1.2;
  var B = 0.75;
  var MAX_RESULTS = 40;
  var MAX_SUGGESTIONS = 6;

  var TOKEN_RE;
  try {
    TOKEN_RE = new RegExp("[\\p{L}\\p{M}\\p{N}]+", "gu");
  } catch (e) {
    TOKEN_RE = /[A-Za-z0-9\u0600-\u06FF]+/g;
  }

  // Hand-written local synonym groups: Arabic first, plus small English/French
  // groups for multilingual drafts. Normalization is applied when the lookup is
  // built, so "فهرسة" / "الفهرس" / "فهارس" all reach the same group.
  var SYNONYM_GROUPS = [
    ["مصدر", "مصادر", "مرجع", "مراجع"],
    ["فهرس", "فهارس", "فهرسة", "كشاف", "كشافات"],
    ["تصنيف", "تصنيفات", "تبويب", "تبويبات"],
    ["منهج", "مناهج", "طريقة", "طرق"],
    ["بحث", "أبحاث", "دراسة", "دراسات"],
    ["مكتبة", "مكتبات", "خزانة", "خزائن"],
    ["معلومة", "معلومات", "بيان", "بيانات"],
    ["هدف", "أهداف", "غاية", "غايات"],
    ["نتيجة", "نتائج", "حاصل", "حواصل"],
    ["سؤال", "أسئلة", "استفسار", "استفسارات"],
    ["source", "sources", "reference", "references", "référence", "références"],
    ["index", "indexes", "indices", "catalog", "catalogue", "catalogues"],
    ["classification", "classifications", "taxonomy", "taxonomie"],
    ["method", "methods", "approach", "approaches", "méthode", "méthodes", "approche", "approches"],
    ["research", "study", "studies", "recherche", "étude", "études"]
  ];

  var AR_DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  var AR_DIGIT_RE = /[\u0660-\u0669\u06F0-\u06F9]/g;
  var LATIN_SPECIAL_RE = /[œæßøł]/g;
  var LATIN_MAP = {
    "é": "e", "è": "e", "ê": "e", "ë": "e", "ē": "e", "ĕ": "e", "ė": "e", "ę": "e", "ě": "e",
    "à": "a", "á": "a", "â": "a", "ä": "a", "ã": "a", "å": "a", "ā": "a",
    "î": "i", "ï": "i", "í": "i", "ì": "i", "ī": "i",
    "ô": "o", "ö": "o", "ó": "o", "ò": "o", "õ": "o", "ō": "o",
    "ù": "u", "ú": "u", "û": "u", "ü": "u", "ū": "u",
    "ç": "c", "ñ": "n", "ÿ": "y", "ý": "y",
    "œ": "oe", "æ": "ae", "ß": "ss", "ø": "o", "ł": "l"
  };

  function digitValue(ch) {
    var code = ch.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06F0 && code <= 0x06F9) return String(code - 0x06F0);
    return ch;
  }

  function normalizeBase(input) {
    var s = String(input == null ? "" : input).toLowerCase();
    s = s.replace(AR_DIACRITICS_RE, "");
    s = s.replace(AR_DIGIT_RE, digitValue);
    s = s.replace(/[\u0623\u0625\u0622\u0671\u0672\u0673]/g, "ا");
    s = s.replace(/\u0629/g, "ه").replace(/\u0649/g, "ي");
    s = s.replace(/\u0624/g, "و").replace(/\u0626/g, "ي").replace(/\u0621/g, "");
    s = s.replace(LATIN_SPECIAL_RE, function (ch) { return LATIN_MAP[ch] || ch; });
    s = s.replace(/[\u00c0-\u024f\u1e00-\u1eff]/g, function (ch) {
      if (LATIN_MAP[ch]) return LATIN_MAP[ch];
      try { return ch.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) { return ch; }
    });
    s = s.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, "");
    return s;
  }

  function normalize(input) {
    return normalizeBase(input).replace(/\s+/g, " ").trim();
  }

  function normalizeLatin(input) {
    return normalizeBase(input).replace(/[^a-z0-9]+/g, " ").trim();
  }

  function isArabicToken(token) {
    return /[\u0600-\u06FF]/.test(token);
  }

  var AR_PREFIXES = ["وال", "فال", "بال", "كال", "لل", "ال", "و", "ف", "ب", "ك", "ل"];
  var AR_SUFFIXES = ["يات", "ات", "ون", "ين", "ان", "ها", "هم", "هن", "كم", "كن", "نا", "يه", "ه", "ي", "ك"];

  function stemArabic(token) {
    var t = normalizeBase(token);
    if (!t || t.length < 3) return t;
    // Definite article and common attached prepositions/conjunctions, including لام الجر.
    for (var p = 0; p < AR_PREFIXES.length; p++) {
      var prefix = AR_PREFIXES[p];
      if (t.indexOf(prefix) !== 0) continue;
      var rest = t.slice(prefix.length);
      if (rest.length < 3) continue;
      // One-letter و/ف/ب/ك are too often root letters (فهارس، كشاف); only strip them on longer words.
      if (prefix.length === 1 && prefix !== "ل" && t.length < 6) continue;
      if (prefix.length === 1 && prefix === "ل" && t.length < 5) continue;
      if (prefix.length === 2 && t.length < 5) continue;
      t = rest;
      break;
    }
    // Common sound plurals and possessive/pronoun suffixes; one or two light passes.
    for (var pass = 0; pass < 2; pass++) {
      var changed = false;
      for (var i = 0; i < AR_SUFFIXES.length; i++) {
        var suffix = AR_SUFFIXES[i];
        if (t.length - suffix.length < 3) continue;
        if (t.slice(t.length - suffix.length) !== suffix) continue;
        t = t.slice(0, t.length - suffix.length);
        changed = true;
        break;
      }
      if (!changed) break;
    }
    return t;
  }

  var LATIN_PREFIXES = ["contre", "trans", "inter", "anti", "post", "sous", "over", "under", "pre", "dis", "re", "un", "in", "im", "sub", "sur"];
  var LATIN_SUFFIXES = ["ements", "ement", "ations", "ation", "itions", "ition", "iques", "ique", "istes", "iste", "ismes", "isme", "ables", "able", "ibles", "ible", "ments", "ment", "tions", "tion", "sions", "sion", "ing", "ed", "es", "er", "ez", "ons", "ent", "ant", "re", "ir", "e", "s"];

  function stemLatin(token) {
    var t = normalizeBase(token).replace(/[^a-z0-9]/g, "");
    if (!t || t.length <= 3) return t;
    for (var p = 0; p < LATIN_PREFIXES.length; p++) {
      var prefix = LATIN_PREFIXES[p];
      if (t.indexOf(prefix) !== 0) continue;
      if (t.length - prefix.length < 4) continue;
      t = t.slice(prefix.length);
      break;
    }
    for (var pass = 0; pass < 2; pass++) {
      var changed = false;
      for (var i = 0; i < LATIN_SUFFIXES.length; i++) {
        var suffix = LATIN_SUFFIXES[i];
        if (t.length - suffix.length < 3) continue;
        if (t.slice(t.length - suffix.length) !== suffix) continue;
        t = t.slice(0, t.length - suffix.length);
        changed = true;
        break;
      }
      if (!changed) break;
    }
    return t;
  }

  function stemToken(norm) {
    var t = String(norm || "");
    if (!t) return "";
    if (isArabicToken(t)) return stemArabic(t);
    if (/[a-z]/.test(t)) return stemLatin(t);
    return t;
  }

  function tokenize(text) {
    var src = String(text == null ? "" : text);
    var out = [];
    var re = new RegExp(TOKEN_RE.source, TOKEN_RE.flags);
    var m;
    while ((m = re.exec(src))) {
      var raw = m[0];
      var norm = normalizeBase(raw);
      if (!norm) continue;
      var stem = stemToken(norm);
      out.push({ raw: raw, norm: norm, stem: stem, start: m.index, end: m.index + raw.length });
    }
    return out;
  }

  // ---- HTML to plain text (tables, headings, blocks) -----------------------
  function decodeEntities(text) {
    return String(text || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, "\"")
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
        try { return String.fromCodePoint(parseInt(hex, 16)); } catch (e) { return ""; }
      })
      .replace(/&#(\d+);/g, function (_, dec) {
        try { return String.fromCodePoint(parseInt(dec, 10)); } catch (e) { return ""; }
      });
  }

  function extractHtml(html) {
    var src = String(html == null ? "" : html);
    src = src.replace(/<!--[\s\S]*?-->/g, " ");
    src = src.replace(/<(script|style|template)[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
    var out = "";
    var headings = [];
    var headingStart = -1;
    var pendingBreak = false;
    var pendingSpace = false;
    var tagRe = /<\/?[a-zA-Z][^>]*>|[^<]+/g;
    var m;
    function ensureBreak() {
      if (pendingBreak) {
        if (out && !/\n$/.test(out)) out += "\n";
        pendingBreak = false;
        pendingSpace = false;
      }
    }
    function ensureSpace() {
      if (pendingSpace) {
        if (out && !/[ \n]$/.test(out)) out += " ";
        pendingSpace = false;
      }
    }
    while ((m = tagRe.exec(src))) {
      var chunk = m[0];
      if (!chunk) continue;
      if (chunk.charAt(0) === "<") {
        var tagMatch = /^<\/?\s*([a-zA-Z0-9]+)/.exec(chunk);
        if (!tagMatch) continue;
        var tag = tagMatch[1].toLowerCase();
        var closing = /^<\//.test(chunk);
        if (tag === "br") { pendingBreak = true; continue; }
        if (tag === "td" || tag === "th") { if (closing) pendingSpace = true; continue; }
        var isHeading = /^h[1-6]$/.test(tag);
        var isBlock = /^(p|div|section|article|h[1-6]|li|ul|ol|blockquote|tr|table|thead|tbody|figure|figcaption|pre|hr)$/.test(tag);
        if (isHeading) {
          if (!closing) {
            ensureBreak();
            headingStart = out.length;
          } else {
            ensureBreak();
            var headingEnd = out.replace(/[ \t]+$/, "").length;
            var headingText = out.slice(headingStart, headingEnd).trim();
            if (headingText) headings.push({ start: headingStart, end: headingEnd, text: headingText });
            headingStart = -1;
            pendingBreak = true;
          }
          continue;
        }
        if (isBlock) pendingBreak = true;
        continue;
      }
      var decoded = decodeEntities(chunk).replace(/[\t\r\n\f]+/g, " ").replace(/\u00a0/g, " ");
      if (!decoded || !decoded.trim()) { if (decoded) pendingSpace = true; continue; }
      ensureBreak();
      ensureSpace();
      if (!out || /\n$/.test(out)) decoded = decoded.replace(/^ +/, "");
      if (/ $/.test(out) && /^ /.test(decoded)) decoded = decoded.replace(/^ +/, "");
      decoded = decoded.replace(/ {2,}/g, " ");
      out += decoded;
    }
    // Trim only the ends so heading offsets stay valid; clamp heading ends to the text.
    var rawOut = out;
    var leading = 0;
    while (leading < rawOut.length && /\s/.test(rawOut.charAt(leading))) leading++;
    out = rawOut.trim();
    var adjusted = headings.map(function (h) {
      return { start: Math.max(0, h.start - leading), end: Math.min(out.length, Math.max(0, h.end - leading)), text: h.text };
    }).filter(function (h) { return h.end > h.start; });
    return { text: out, headings: adjusted };
  }

  function extractText(html) {
    return extractHtml(html).text;
  }

  // ---- synonyms and normalization lookup -----------------------------------
  var SYN_GROUPS = SYNONYM_GROUPS.map(function (group) {
    return group.map(function (word) {
      var norm = normalize(word);
      return { raw: word, norm: norm, stem: stemToken(norm) };
    });
  });
  var SYN_BY_NORM = {};
  var SYN_BY_STEM = {};
  SYN_GROUPS.forEach(function (group, index) {
    group.forEach(function (entry) {
      if (entry.norm && SYN_BY_NORM[entry.norm] === undefined) SYN_BY_NORM[entry.norm] = index;
      if (entry.stem && SYN_BY_STEM[entry.stem] === undefined) SYN_BY_STEM[entry.stem] = index;
    });
  });

  function synonymGroupFor(token) {
    if (SYN_BY_NORM[token.norm] !== undefined) return SYN_GROUPS[SYN_BY_NORM[token.norm]];
    if (token.stem && SYN_BY_STEM[token.stem] !== undefined) return SYN_GROUPS[SYN_BY_STEM[token.stem]];
    return null;
  }

  function buildTokenVariants(token) {
    var out = [];
    var seen = {};
    function add(key, weight, kind) {
      if (!key || seen[key]) return;
      seen[key] = true;
      out.push({ key: key, weight: weight, kind: kind });
    }
    add("n:" + token.norm, 1, "exact");
    if (token.stem) add("s:" + token.stem, token.stem === token.norm ? 0.94 : 0.88, "stem");
    var group = synonymGroupFor(token);
    if (group) {
      group.forEach(function (entry) {
        if (!entry.norm || entry.norm === token.norm) return;
        add("n:" + entry.norm, 0.78, "synonym");
        if (entry.stem) add("s:" + entry.stem, 0.72, "synonym");
      });
    }
    return out;
  }

  // ---- language detection --------------------------------------------------
  function detectLang(text, fallback) {
    var s = String(text || "");
    var ar = (s.match(/[\u0600-\u06FF]/g) || []).length;
    var lat = (s.match(/[A-Za-z\u00c0-\u024f]/g) || []).length;
    if (ar > 0 && ar >= lat * 0.6) return "ar";
    var low = normalizeBase(s);
    if (/\b(le|la|les|des|une|dans|pour|avec|sur|est|sont|recherche|etude|source|methode)\b/.test(low)) return "fr";
    if (lat > 0) return "en";
    return fallback === "en" || fallback === "fr" || fallback === "ar" ? fallback : "ar";
  }

  // ---- collect documents for the index -------------------------------------
  var ANALYSIS_LABELS = {
    ar: {
      swot: "تحليل SWOT", fishbone: "عظمة السمكة", scamper: "سكامبر SCAMPER",
      strengths: "نقاط القوة", weaknesses: "نقاط الضعف", opportunities: "الفرص", threats: "التهديدات",
      problem: "المشكلة", branches: "الأسباب والفروع", substitute: "الاستبدال", combine: "الدمج",
      adapt: "التكييف", modify: "التعديل", otherUse: "استخدام آخر", eliminate: "الحذف", reverse: "العكس"
    },
    en: {
      swot: "SWOT analysis", fishbone: "Fishbone", scamper: "SCAMPER",
      strengths: "Strengths", weaknesses: "Weaknesses", opportunities: "Opportunities", threats: "Threats",
      problem: "Problem", branches: "Branches and causes", substitute: "Substitute", combine: "Combine",
      adapt: "Adapt", modify: "Modify", otherUse: "Other use", eliminate: "Eliminate", reverse: "Reverse"
    },
    fr: {
      swot: "Analyse SWOT", fishbone: "Arête de poisson", scamper: "SCAMPER",
      strengths: "Forces", weaknesses: "Faiblesses", opportunities: "Opportunités", threats: "Menaces",
      problem: "Problème", branches: "Branches et causes", substitute: "Substituer", combine: "Combiner",
      adapt: "Adapter", modify: "Modifier", otherUse: "Autre usage", eliminate: "Éliminer", reverse: "Inverser"
    }
  };

  function cleanText(value) {
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  }

  function collectDocuments(input) {
    input = input || {};
    var draft = input.draft || {};
    var uiLang = input.uiLang === "en" || input.uiLang === "fr" ? input.uiLang : "ar";
    var labels = ANALYSIS_LABELS[uiLang] || ANALYSIS_LABELS.ar;
    var docs = [];

    var draftHtml = extractHtml(draft.html || "");
    docs.push({
      id: "draft",
      group: "draft",
      title: cleanText(draft.title),
      text: draftHtml.text,
      headings: draftHtml.headings,
      lang: draft.docLang === "en" || draft.docLang === "fr" ? draft.docLang : (draft.docLang === "ar" ? "ar" : detectLang(draft.title + " " + draftHtml.text, "ar")),
      date: "",
      meta: {}
    });

    (Array.isArray(input.snapshots) ? input.snapshots : []).forEach(function (snap) {
      if (!snap || typeof snap !== "object") return;
      var content = snap.content && typeof snap.content === "object" ? snap.content : {};
      var info = extractHtml(content.html || "");
      var snapTitle = cleanText(snap.name) || cleanText(content.title) || ("Snapshot " + String(snap.id || ""));
      var titleText = snapTitle + (content.title && cleanText(content.title) ? " — " + cleanText(content.title) : "");
      docs.push({
        id: "snap:" + String(snap.id || snapTitle),
        group: "snapshots",
        title: titleText,
        text: info.text,
        headings: info.headings,
        lang: content.docLang === "en" || content.docLang === "fr" || content.docLang === "ar" ? content.docLang : detectLang(titleText + " " + info.text, uiLang),
        date: snap.createdAt || "",
        meta: { snapshotId: String(snap.id || ""), snapshotName: snapTitle, createdAt: snap.createdAt || "", auto: snap.auto === true }
      });
    });

    (Array.isArray(draft.sources) ? draft.sources : []).forEach(function (src, index) {
      if (!src || typeof src !== "object") return;
      var title = cleanText(src.title) || cleanText(src.pdfName) || cleanText(src.url) || ("Source " + (index + 1));
      var parts = [];
      var authors = Array.isArray(src.authors) ? src.authors.join(", ") : cleanText(src.authors);
      if (cleanText(authors)) parts.push("Authors: " + cleanText(authors));
      if (cleanText(src.publisher)) parts.push("Publisher: " + cleanText(src.publisher));
      if (cleanText(src.year)) parts.push("Year: " + cleanText(src.year));
      if (cleanText(src.page)) parts.push("Page: " + cleanText(src.page));
      if (cleanText(src.url)) parts.push("URL: " + cleanText(src.url));
      if (cleanText(src.doi)) parts.push("DOI: " + cleanText(src.doi));
      if (cleanText(src.pdfName)) parts.push("PDF: " + cleanText(src.pdfName));
      if (src.read === true) parts.push("Read");
      var text = parts.join("\n");
      var isReading = src.kind === "pdf" || src.kind === "link";
      docs.push({
        id: "source:" + String(src.id || index),
        group: "reading",
        title: title,
        text: text,
        headings: [],
        lang: detectLang(title + " " + authors + " " + text, uiLang),
        date: "",
        meta: { sourceId: String(src.id || ""), kind: src.kind || "manual", isReading: isReading, read: src.read === true }
      });
    });

    var analyses = draft.analyses && typeof draft.analyses === "object" ? draft.analyses : null;
    if (analyses) {
      var swot = analyses.swot && typeof analyses.swot === "object" ? analyses.swot : {};
      var swotKeys = ["strengths", "weaknesses", "opportunities", "threats"];
      var swotLines = [];
      swotKeys.forEach(function (key) {
        var list = Array.isArray(swot[key]) ? swot[key] : [];
        list.forEach(function (item) {
          var clean = cleanText(item);
          if (clean) swotLines.push(labels[key] + ": " + clean);
        });
      });
      if (swotLines.length) {
        docs.push({
          id: "analysis:swot", group: "analysis", title: labels.swot,
          text: swotLines.join("\n"), headings: [],
          lang: detectLang(swotLines.join(" "), draft.docLang || uiLang), date: "",
          meta: { analysisKey: "swot", analysisLabel: labels.swot }
        });
      }
      var fish = analyses.fishbone && typeof analyses.fishbone === "object" ? analyses.fishbone : {};
      var fishLines = [];
      if (cleanText(fish.problem)) fishLines.push(labels.problem + ": " + cleanText(fish.problem));
      (Array.isArray(fish.branches) ? fish.branches : []).forEach(function (branch) {
        if (!branch || typeof branch !== "object") return;
        var bTitle = cleanText(branch.title);
        var bItems = (Array.isArray(branch.items) ? branch.items : []).map(cleanText).filter(Boolean);
        if (bTitle) fishLines.push(bTitle + (bItems.length ? ": " + bItems.join("، ") : ""));
        else bItems.forEach(function (item) { fishLines.push(item); });
      });
      if (fishLines.length) {
        docs.push({
          id: "analysis:fishbone", group: "analysis", title: labels.fishbone,
          text: fishLines.join("\n"), headings: [],
          lang: detectLang(fishLines.join(" "), draft.docLang || uiLang), date: "",
          meta: { analysisKey: "fishbone", analysisLabel: labels.fishbone }
        });
      }
      var scamper = analyses.scamper && typeof analyses.scamper === "object" ? analyses.scamper : {};
      var scamperKeys = ["substitute", "combine", "adapt", "modify", "otherUse", "eliminate", "reverse"];
      var scamperLines = [];
      scamperKeys.forEach(function (key) {
        var list = Array.isArray(scamper[key]) ? scamper[key] : [];
        list.forEach(function (item) {
          var clean = cleanText(item);
          if (clean) scamperLines.push(labels[key] + ": " + clean);
        });
      });
      if (scamperLines.length) {
        docs.push({
          id: "analysis:scamper", group: "analysis", title: labels.scamper,
          text: scamperLines.join("\n"), headings: [],
          lang: detectLang(scamperLines.join(" "), draft.docLang || uiLang), date: "",
          meta: { analysisKey: "scamper", analysisLabel: labels.scamper }
        });
      }
    }
    return docs;
  }

  // ---- incremental chunked index builder -----------------------------------
  function normalizeDoc(doc, index) {
    doc = doc && typeof doc === "object" ? doc : {};
    return {
      id: String(doc.id || ("doc-" + (index + 1))),
      group: typeof doc.group === "string" && doc.group ? doc.group : "draft",
      title: String(doc.title == null ? "" : doc.title),
      text: String(doc.text == null ? "" : doc.text),
      headings: Array.isArray(doc.headings) ? doc.headings : [],
      lang: doc.lang === "en" || doc.lang === "fr" || doc.lang === "ar" ? doc.lang : detectLang(doc.title + " " + doc.text, "ar"),
      date: doc.date ? String(doc.date) : "",
      meta: doc.meta && typeof doc.meta === "object" ? doc.meta : {}
    };
  }

  function tokenInHeadings(headings, start, end) {
    if (!headings || !headings.length) return false;
    for (var i = 0; i < headings.length; i++) {
      var h = headings[i];
      if (!h) continue;
      if (start >= h.start && start < h.end) return true;
      if (end > h.start && end <= h.end) return true;
    }
    return false;
  }

  function createBuilder(documents) {
    var list = (Array.isArray(documents) ? documents : []).map(normalizeDoc);
    var postings = {};
    var normDf = {};
    var builtDocs = [];
    var totalLen = 0;
    var totalChars = 0;
    list.forEach(function (d) { totalChars += d.text.length + d.title.length; });

    var docCursor = 0;
    var phase = list.length ? "start" : "done";
    var charPos = 0;
    var processedChars = 0;
    var acc = null;
    var indexObj = null;
    var finished = list.length === 0;
    if (finished) indexObj = { version: 1, docs: [], postings: {}, vocab: [], N: 0, avgLen: 1, k1: K1, b: B };

    function addToken(token, source) {
      acc.length += 1;
      acc.normSet[token.norm] = true;
      if (token.stem && token.stem !== token.norm) acc.normSet[token.stem] = true;
      var keys = ["n:" + token.norm];
      if (token.stem && token.stem !== token.norm) keys.push("s:" + token.stem);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        var entry = acc.terms[key];
        if (!entry) entry = acc.terms[key] = { tf: 0, heading: false };
        entry.tf += 1;
        if (source && source.heading) entry.heading = true;
      }
    }

    function beginDoc() {
      var d = list[docCursor];
      acc = { terms: {}, titleKeys: {}, length: 0, normSet: {}, phraseNorms: [] };
      var titleTokens = tokenize(d.title);
      for (var i = 0; i < titleTokens.length; i++) {
        var tok = titleTokens[i];
        addToken(tok, { heading: false });
        acc.titleKeys["n:" + tok.norm] = true;
        if (tok.stem && tok.stem !== tok.norm) acc.titleKeys["s:" + tok.stem] = true;
        acc.phraseNorms.push(tok.norm);
      }
      processedChars += d.title.length;
      charPos = 0;
      phase = d.text.length ? "body" : "finish";
    }

    function finishDoc() {
      var d = list[docCursor];
      var docIndex = builtDocs.length;
      var keys = Object.keys(acc.terms);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        var e = acc.terms[key];
        if (!postings[key]) postings[key] = [];
        postings[key].push({
          d: docIndex,
          tf: e.tf,
          title: Object.prototype.hasOwnProperty.call(acc.titleKeys, key),
          heading: e.heading === true
        });
      }
      builtDocs.push({
        id: d.id, group: d.group, title: d.title, text: d.text,
        headings: d.headings, lang: d.lang, date: d.date, meta: d.meta,
        phraseText: acc.phraseNorms.join(" "), length: acc.length
      });
      totalLen += acc.length;
      var normKeys = Object.keys(acc.normSet);
      for (var n = 0; n < normKeys.length; n++) {
        var norm = normKeys[n];
        normDf[norm] = (normDf[norm] || 0) + 1;
      }
      docCursor += 1;
      acc = null;
      phase = docCursor < list.length ? "start" : "done";
      if (phase === "done") {
        var N = builtDocs.length;
        indexObj = {
          version: 1,
          docs: builtDocs,
          postings: postings,
          vocab: Object.keys(normDf).sort(),
          N: N,
          avgLen: N ? totalLen / N : 1,
          k1: K1,
          b: B
        };
        finished = true;
      }
    }

    function processUnit() {
      if (finished) return;
      if (phase === "start") { beginDoc(); return; }
      if (phase === "finish") { finishDoc(); return; }
      var d = list[docCursor];
      var end = Math.min(d.text.length, charPos + CHUNK_CHARS);
      if (end < d.text.length) {
        var space = d.text.lastIndexOf(" ", end);
        var nl = d.text.lastIndexOf("\n", end);
        var cut = Math.max(space, nl);
        if (cut > charPos + 256) end = cut + 1;
      }
      var slice = d.text.slice(charPos, end);
      var tokens = tokenize(slice);
      for (var i = 0; i < tokens.length; i++) {
        var tok = tokens[i];
        var globalStart = charPos + tok.start;
        var globalEnd = charPos + tok.end;
        addToken(tok, { heading: tokenInHeadings(d.headings, globalStart, globalEnd) });
        acc.phraseNorms.push(tok.norm);
      }
      processedChars += slice.length;
      charPos = end;
      if (charPos >= d.text.length) phase = "finish";
    }

    var api = {
      step: function (budgetMs) {
        if (finished) return true;
        var start = Date.now();
        var budget = typeof budgetMs === "number" && budgetMs > 0 ? budgetMs : 8;
        do {
          processUnit();
          if (finished) return true;
        } while (Date.now() - start < budget);
        return false;
      },
      progress: function () {
        if (finished) return 1;
        if (!totalChars) return 0;
        return Math.max(0, Math.min(0.99, processedChars / totalChars));
      },
      isDone: function () { return finished; }
    };
    Object.defineProperty(api, "index", { get: function () { return indexObj; } });
    return api;
  }

  function buildIndex(documents) {
    var builder = createBuilder(documents);
    while (!builder.step(1000)) { /* finish in this thread for tests / small data */ }
    return builder.index;
  }

  // ---- fuzzy matching helpers ----------------------------------------------
  function maxEditDistance(length) {
    if (length <= 3) return 0;
    if (length <= 5) return 1;
    return 2;
  }

  function editDistanceWithin(a, b, maxDist) {
    var la = a.length;
    var lb = b.length;
    if (Math.abs(la - lb) > maxDist) return maxDist + 1;
    if (a === b) return 0;
    if (!la) return lb;
    if (!lb) return la;
    var prev = new Array(lb + 1);
    var curr = new Array(lb + 1);
    for (var j = 0; j <= lb; j++) prev[j] = j;
    for (var i = 1; i <= la; i++) {
      curr[0] = i;
      var rowMin = i;
      for (var k = 1; k <= lb; k++) {
        var cost = a.charCodeAt(i - 1) === b.charCodeAt(k - 1) ? 0 : 1;
        var val = Math.min(prev[k] + 1, curr[k - 1] + 1, prev[k - 1] + cost);
        curr[k] = val;
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > maxDist) return maxDist + 1;
      var swap = prev; prev = curr; curr = swap;
    }
    return prev[lb];
  }

  function fuzzyCandidates(norm, index, maxDist, limit) {
    var vocab = index && Array.isArray(index.vocab) ? index.vocab : [];
    var postings = index && index.postings ? index.postings : {};
    if (!norm || maxDist <= 0) return [];
    var out = [];
    for (var i = 0; i < vocab.length; i++) {
      var word = vocab[i];
      if (!word || word === norm) continue;
      if (Math.abs(word.length - norm.length) > maxDist) continue;
      var dist = editDistanceWithin(norm, word, maxDist);
      if (dist > maxDist) continue;
      var list = postings["n:" + word];
      out.push({ word: word, dist: dist, df: list ? list.length : 0 });
    }
    out.sort(function (a, b) {
      if (a.dist !== b.dist) return a.dist - b.dist;
      if (b.df !== a.df) return b.df - a.df;
      return a.word < b.word ? -1 : a.word > b.word ? 1 : 0;
    });
    return out.slice(0, limit || 8);
  }

  // ---- snippet --------------------------------------------------------------
  function makeSnippet(text, start, end, sourceField) {
    var radius = 75;
    var len = text.length;
    var a = Math.max(0, start - radius);
    if (a > 0) {
      var sp = text.indexOf(" ", a);
      if (sp !== -1 && sp < start) a = sp + 1;
    }
    var b = Math.min(len, end + radius);
    if (b < len) {
      var sp2 = text.lastIndexOf(" ", b);
      if (sp2 !== -1 && sp2 > end) b = sp2;
    }
    var prefix = a > 0 ? "…" : "";
    var suffix = b < len ? "…" : "";
    var core = text.slice(a, b);
    return {
      snippet: prefix + core + suffix,
      highlightStart: prefix.length + (start - a),
      highlightEnd: prefix.length + (end - a),
      matchText: text.slice(start, end),
      position: start + 1,
      sourceField: sourceField
    };
  }

  function findPhraseSpan(text, phraseNorms) {
    var spans = tokenize(text);
    if (!spans.length || phraseNorms.length > spans.length) return null;
    for (var i = 0; i + phraseNorms.length <= spans.length; i++) {
      var ok = true;
      for (var j = 0; j < phraseNorms.length; j++) {
        if (spans[i + j].norm !== phraseNorms[j]) { ok = false; break; }
      }
      if (ok) return { start: spans[i].start, end: spans[i + phraseNorms.length - 1].end };
    }
    return null;
  }

  function findWordSpan(text, keys) {
    var spans = tokenize(text);
    for (var i = 0; i < spans.length; i++) {
      var s = spans[i];
      if (keys["n:" + s.norm]) return { start: s.start, end: s.end };
      if (s.stem && s.stem !== s.norm && keys["s:" + s.stem]) return { start: s.start, end: s.end };
    }
    return null;
  }

  function buildSnippet(doc, phraseNorms, keys) {
    var span = null;
    if (phraseNorms && phraseNorms.length > 1) span = findPhraseSpan(doc.text, phraseNorms);
    if (!span) span = findWordSpan(doc.text, keys);
    if (span) return makeSnippet(doc.text, span.start, span.end, "body");
    if (doc.title) {
      if (phraseNorms && phraseNorms.length > 1) span = findPhraseSpan(doc.title, phraseNorms);
      if (!span) span = findWordSpan(doc.title, keys);
      if (span) return makeSnippet(doc.title, span.start, span.end, "title");
    }
    var text = doc.text || doc.title || "";
    return {
      snippet: text.slice(0, 160),
      highlightStart: 0,
      highlightEnd: 0,
      matchText: "",
      position: 1,
      sourceField: "body"
    };
  }

  // ---- suggestions ----------------------------------------------------------
  function collectSuggestions(index, queryTokens, plans) {
    var out = [];
    var seen = {};
    function add(term, kind) {
      var clean = String(term || "").trim();
      var key = normalize(clean);
      if (!clean || !key || seen[key]) return;
      seen[key] = true;
      out.push({ term: clean, kind: kind });
    }
    (queryTokens || []).forEach(function (token) {
      var group = synonymGroupFor(token);
      if (group) {
        group.forEach(function (entry) {
          if (entry.norm !== token.norm) add(entry.raw, "synonym");
        });
      }
    });
    (plans || []).forEach(function (plan) {
      if (!plan || !plan.token) return;
      var maxDist = maxEditDistance(plan.token.norm.length);
      var candidates = fuzzyCandidates(plan.token.norm, index, maxDist, 5);
      candidates.forEach(function (c) { add(c.word, "similar"); });
    });
    // If the query is short or completely unknown, also look one letter wider.
    if (out.length < 3 && queryTokens && queryTokens.length) {
      queryTokens.forEach(function (token) {
        if (SYN_BY_NORM[token.norm] !== undefined || SYN_BY_STEM[token.stem] !== undefined) return;
        var wider = fuzzyCandidates(token.norm, index, Math.min(2, Math.max(1, maxEditDistance(token.norm.length))), 4);
        wider.forEach(function (c) { add(c.word, "similar"); });
      });
    }
    return out.slice(0, MAX_SUGGESTIONS);
  }

  function emptyGroups() {
    return { draft: [], snapshots: [], reading: [], analysis: [] };
  }

  function groupOrder(group) {
    if (group === "draft") return 0;
    if (group === "snapshots") return 1;
    if (group === "reading") return 2;
    if (group === "analysis") return 3;
    return 4;
  }

  function matchKindRank(kind) {
    return kind === "phrase" ? 0 : kind === "all" ? 1 : 2;
  }

  // ---- search ---------------------------------------------------------------
  function search(index, query, options) {
    options = options || {};
    var queryText = String(query == null ? "" : query);
    var tokens = tokenize(queryText);
    var groupsEmpty = emptyGroups();
    if (!index || !Array.isArray(index.docs) || !index.docs.length || !tokens.length) {
      return { query: queryText, tokens: [], results: [], groups: groupsEmpty, suggestions: [], total: 0 };
    }
    var postings = index.postings || {};
    var plans = [];
    var unmatched = false;
    for (var t = 0; t < tokens.length; t++) {
      var token = tokens[t];
      var variants = buildTokenVariants(token);
      var available = variants.filter(function (v) { return Array.isArray(postings[v.key]) && postings[v.key].length > 0; });
      var fuzzy = false;
      if (!available.length) {
        fuzzy = true;
        var maxDist = maxEditDistance(token.norm.length);
        var candidates = fuzzyCandidates(token.norm, index, maxDist, 8);
        var fseen = {};
        available = [];
        candidates.forEach(function (c) {
          var weight = Math.max(0.38, 0.6 - (c.dist - 1) * 0.12);
          var candidatesKeys = ["n:" + c.word, "s:" + c.word];
          var st = stemToken(c.word);
          if (st && st !== c.word) candidatesKeys.push("s:" + st);
          candidatesKeys.forEach(function (key, keyIndex) {
            if (fseen[key]) return;
            var w = Math.max(0.34, weight - keyIndex * 0.04);
            fseen[key] = true;
            available.push({ key: key, weight: w, kind: "fuzzy" });
          });
        });
        available = available.filter(function (v) { return Array.isArray(postings[v.key]) && postings[v.key].length > 0; });
      }
      if (!available.length) unmatched = true;
      plans.push({ token: token, variants: available, fuzzy: fuzzy });
    }
    if (unmatched) {
      return {
        query: queryText, tokens: tokens.map(function (x) { return x.norm; }),
        results: [], groups: groupsEmpty,
        suggestions: collectSuggestions(index, tokens, plans), total: 0
      };
    }

    var N = index.N || index.docs.length;
    var avgLen = index.avgLen || 1;
    var k1 = index.k1 || K1;
    var b = index.b || B;
    var docData = {};
    for (var pi = 0; pi < plans.length; pi++) {
      var plan = plans[pi];
      var perDoc = {};
      for (var vi = 0; vi < plan.variants.length; vi++) {
        var variant = plan.variants[vi];
        var list = postings[variant.key] || [];
        var df = list.length;
        if (!df) continue;
        var idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        for (var li = 0; li < list.length; li++) {
          var entry = list[li];
          var doc = index.docs[entry.d];
          if (!doc) continue;
          var dl = doc.length || 1;
          var tfNorm = (entry.tf * (k1 + 1)) / (entry.tf + k1 * (1 - b + b * dl / avgLen));
          var boost = 1 + (entry.title ? 1.5 : 0) + (entry.heading ? 0.8 : 0);
          var contrib = variant.weight * idf * tfNorm * boost;
          var existing = perDoc[entry.d];
          if (!existing || contrib > existing.best) {
            existing = perDoc[entry.d] = { best: contrib, keys: existing ? existing.keys : {} };
          }
          existing.keys[variant.key] = true;
        }
      }
      Object.keys(perDoc).forEach(function (docIdx) {
        var rec = docData[docIdx];
        if (!rec) rec = docData[docIdx] = { score: 0, count: 0, keys: {}, fuzzy: false };
        rec.score += perDoc[docIdx].best;
        rec.count += 1;
        Object.keys(perDoc[docIdx].keys).forEach(function (key) { rec.keys[key] = true; });
        if (plan.fuzzy) rec.fuzzy = true;
      });
    }

    var phraseNorms = tokens.map(function (x) { return x.norm; });
    var phraseText = phraseNorms.join(" ");
    var placeFilter = typeof options.place === "string" && options.place ? options.place : "all";
    var langFilter = typeof options.lang === "string" && options.lang ? options.lang : "all";
    var snapshotDate = typeof options.snapshotDate === "string" ? options.snapshotDate.trim() : "";
    var dateFloor = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(snapshotDate)) {
      var parsedDate = new Date(snapshotDate + "T00:00:00.000Z");
      if (isFinite(parsedDate.getTime())) dateFloor = parsedDate.getTime();
    }

    var results = [];
    Object.keys(docData).forEach(function (docIdx) {
      var rec = docData[docIdx];
      if (rec.count < plans.length) return;
      var doc = index.docs[Number(docIdx)];
      if (!doc) return;
      if (placeFilter !== "all" && doc.group !== placeFilter) return;
      if (langFilter !== "all" && doc.lang !== langFilter) return;
      if (doc.group === "snapshots" && dateFloor !== null) {
        var ts = Date.parse(doc.date || "");
        if (!isFinite(ts) || ts < dateFloor) return;
      }
      var phraseFound = tokens.length > 1 && (" " + (doc.phraseText || "") + " ").indexOf(" " + phraseText + " ") !== -1;
      var matchKind = phraseFound ? "phrase" : (rec.fuzzy ? "fuzzy" : "all");
      var score = rec.score;
      if (phraseFound) score += 100;
      else if (rec.fuzzy) score *= 0.65;
      var snippetInfo = buildSnippet(doc, phraseFound ? phraseNorms : null, rec.keys);
      results.push({
        docId: doc.id,
        group: doc.group,
        title: doc.title,
        lang: doc.lang,
        date: doc.date || "",
        meta: doc.meta || {},
        snippet: snippetInfo.snippet,
        highlightStart: snippetInfo.highlightStart,
        highlightEnd: snippetInfo.highlightEnd,
        matchText: snippetInfo.matchText,
        position: snippetInfo.position,
        sourceField: snippetInfo.sourceField,
        matchKind: matchKind,
        score: Math.round(score * 1000) / 1000
      });
    });

    results.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var kr = matchKindRank(a.matchKind) - matchKindRank(b.matchKind);
      if (kr !== 0) return kr;
      var go = groupOrder(a.group) - groupOrder(b.group);
      if (go !== 0) return go;
      var da = Date.parse(a.date || "") || 0;
      var db = Date.parse(b.date || "") || 0;
      if (db !== da) return db - da;
      return a.docId < b.docId ? -1 : a.docId > b.docId ? 1 : 0;
    });
    if (results.length > MAX_RESULTS) results = results.slice(0, MAX_RESULTS);
    var groups = emptyGroups();
    results.forEach(function (r) {
      if (!groups[r.group]) groups[r.group] = [];
      groups[r.group].push(r);
    });
    var suggestions = results.length ? [] : collectSuggestions(index, tokens, plans);
    return {
      query: queryText,
      tokens: phraseNorms,
      results: results,
      groups: groups,
      suggestions: suggestions,
      total: results.length
    };
  }

  global.SAL_WRITE_SEMANTIC = {
    normalize: normalize,
    normalizeBase: normalizeBase,
    normalizeArabic: normalizeBase,
    normalizeLatin: normalizeLatin,
    stemArabic: stemArabic,
    stemLatin: stemLatin,
    stemToken: stemToken,
    tokenize: tokenize,
    extractText: extractText,
    extractHtml: extractHtml,
    collectDocuments: collectDocuments,
    createBuilder: createBuilder,
    buildIndex: buildIndex,
    search: search,
    suggest: function (index, query) {
      var tokens = tokenize(query || "");
      if (!tokens.length || !index) return [];
      var plans = tokens.map(function (token) { return { token: token }; });
      return collectSuggestions(index, tokens, plans);
    },
    maxEditDistance: maxEditDistance,
    SYNONYM_GROUPS: SYNONYM_GROUPS
  };
})(typeof window !== "undefined" ? window : this);
