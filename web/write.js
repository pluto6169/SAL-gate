/* «محرّر البحث» / Research editor: DOM-only editor, source library, automatic
   references and private D1 autosave. No external library, no AI meter. */
(function () {
  "use strict";

  var configEl = document.getElementById("write-config");
  var app = document.getElementById("write-app");
  var editor = document.getElementById("write-editor");
  var M = window.SAL_WRITE;
  if (!configEl || !app || !editor || !M) return;

  var cfg = {};
  try { cfg = JSON.parse(configEl.textContent || "{}"); } catch (e) { cfg = {}; }
  var S = cfg.strings || {};
  var titleInput = document.getElementById("write-title");
  var docLangSel = document.getElementById("write-doclang");
  var styleSel = document.getElementById("write-style");
  var wordEl = document.getElementById("write-wordcount");
  var statusEl = document.getElementById("write-status");
  var refsList = document.getElementById("write-refs-list");
  var sourceForm = document.getElementById("write-source-form");
  var sourceList = document.getElementById("write-source-list");
  var sourcesEmpty = document.getElementById("write-sources-empty");
  var sourceStatus = document.getElementById("write-source-status");
  var doiInput = document.getElementById("write-doi");
  var fetchDoiBtn = document.getElementById("write-fetch-doi");
  var urlInput = document.getElementById("write-url");
  var authorInput = document.getElementById("write-author");
  var yearInput = document.getElementById("write-year");
  var pageInput = document.getElementById("write-source-page");
  var sourceTitleInput = document.getElementById("write-source-title");
  var publisherInput = document.getElementById("write-publisher");
  var deleteBtn = document.getElementById("write-delete");
  var deleteDialog = document.getElementById("write-delete-dialog");
  var deleteCancel = document.getElementById("write-delete-cancel");
  var deleteConfirm = document.getElementById("write-delete-confirm");
  var toolbar = document.querySelector(".write-toolbar");
  var reportBody = document.getElementById("write-report-body");
  var exportBtn = document.getElementById("write-export-docx");
  var includeReportInput = document.getElementById("write-include-report");
  var exportStatus = document.getElementById("write-export-status");
  var H = window.SAL_WRITE_HYPATIA;
  var hypatiaList = document.getElementById("write-hypatia-list");
  var hypatiaOutline = document.getElementById("write-hypatia-outline");
  var hypatiaEmpty = document.getElementById("write-hypatia-empty");
  var hypatiaUndoBtn = document.getElementById("write-hypatia-undo");
  var hypatiaStatus = document.getElementById("write-hypatia-status");
  var F = window.SAL_WRITE_FOCUS;
  var focusDraftEl = document.getElementById("write-focus-draft");
  var focusTodayEl = document.getElementById("write-focus-today");
  var focusTotalEl = document.getElementById("write-focus-total");
  var focusWordsEl = document.getElementById("write-focus-words");
  var focusSourcesEl = document.getElementById("write-focus-sources");
  var focusQuotedEl = document.getElementById("write-focus-quoted");
  var focusBadgesEl = document.getElementById("write-focus-badges");
  var focusBadgesEmpty = document.getElementById("write-focus-badges-empty");
  var focusStatusEl = document.getElementById("write-focus-status");
  var focusIdle = document.getElementById("write-focus-idle");
  var focusStillBtn = document.getElementById("write-focus-still-here");
  var csrfMeta = document.querySelector('meta[name="sal-csrf"]');
  var csrf = csrfMeta ? csrfMeta.getAttribute("content") || "" : "";

  var state = {
    signedIn: app.getAttribute("data-signed-in") === "1",
    docLang: M.LANGS.indexOf(cfg.docLang) !== -1 ? cfg.docLang : "ar",
    citationStyle: "apa",
    sources: [],
    savedRange: null,
    lastSaved: "",
    dirty: false,
    saving: false,
    pending: false,
    ready: false,
    timer: null,
    footnoteSeq: 0,
    hypatiaSuggestions: [],
    hypatiaUndoStack: [],
    lastQuoteReport: null,
    focus: null,
    focusStats: { quoteCount: 0, words: 0, sources: 0, citedSources: 0, quotedWords: 0 },
    focusInterval: null,
    focusLastPersistClock: 0
  };

  function idGen() {
    return "src-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function setStatus(text, kind) {
    if (!statusEl) return;
    statusEl.textContent = text || "";
    statusEl.setAttribute("data-state", kind || "");
  }

  function setSourceStatus(text, kind) {
    if (!sourceStatus) return;
    sourceStatus.textContent = text || "";
    sourceStatus.setAttribute("data-kind", kind || "");
  }

  function applyDocLang() {
    editor.setAttribute("dir", state.docLang === "ar" ? "rtl" : "ltr");
    editor.setAttribute("lang", state.docLang);
  }

  var BLOCK_TAGS = { P: 1, H1: 1, H2: 1, H3: 1, LI: 1, UL: 1, OL: 1, BLOCKQUOTE: 1, SECTION: 1 };
  function researchText(node) {
    if (!node) return "";
    if (node.nodeType === 3) return node.nodeValue || "";
    if (node.nodeType !== 1) return "";
    var tag = node.tagName;
    if (node.classList && (node.classList.contains("w-cite") || node.classList.contains("w-footnotes"))) return " ";
    if (tag === "SUP" && node.classList.contains("w-fn-ref")) return " ";
    var inner = "";
    for (var i = 0; i < node.childNodes.length; i++) inner += researchText(node.childNodes[i]);
    return BLOCK_TAGS[tag] ? " " + inner + " " : inner;
  }

  function formatTemplate(text, key, value) {
    return String(text || "").replace("{" + key + "}", String(value));
  }

  function setExportStatus(text, kind) {
    if (!exportStatus) return;
    exportStatus.textContent = text || "";
    exportStatus.setAttribute("data-kind", kind || "");
  }

  function collectPayload() {
    return {
      title: (titleInput && titleInput.value ? titleInput.value : "").trim().slice(0, 200),
      docLang: state.docLang,
      citationStyle: state.citationStyle,
      html: editor.innerHTML,
      sources: state.sources
    };
  }

  // ---- autosave -----------------------------------------------------------
  function scheduleSave() {
    if (!state.ready) return;
    if (!state.signedIn) {
      setStatus(S.guestStatus || "", "guest");
      return;
    }
    state.dirty = true;
    setStatus(S.unsaved || "", "dirty");
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(function () {
      state.timer = null;
      saveNow();
    }, 800);
  }

  function saveNow() {
    if (!state.signedIn) { setStatus(S.guestStatus || "", "guest"); return; }
    if (state.saving) { state.pending = true; return; }
    var payload = collectPayload();
    var json = JSON.stringify(payload);
    if (json === state.lastSaved) {
      state.dirty = false;
      setStatus(S.saved || "", "saved");
      return;
    }
    state.saving = true;
    state.pending = false;
    setStatus(S.saving || "", "saving");
    fetch("/api/write/draft", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-csrf-token": csrf, accept: "application/json" },
      body: json
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { res: res, data: data };
      });
    }).then(function (result) {
      state.saving = false;
      if (result.res.status === 401) {
        state.signedIn = false;
        app.setAttribute("data-signed-in", "0");
        setStatus(S.sessionExpired || "", "error");
        return;
      }
      if (!result.res.ok) {
        var code = result.data && result.data.error && result.data.error.code;
        setStatus(code === "draft_too_large" ? (S.limitError || "") : (S.saveError || ""), "error");
        return;
      }
      state.lastSaved = json;
      state.dirty = false;
      setStatus(S.saved || "", "saved");
      if (result.data && result.data.updated_at) app.setAttribute("data-saved-at", result.data.updated_at);
      if (state.pending) {
        state.pending = false;
        saveNow();
      }
    }).catch(function () {
      state.saving = false;
      setStatus(S.saveError || "", "error");
    });
  }

  function loadDraft() {
    if (!state.signedIn) {
      state.ready = true;
      refreshAnalysis();
      setStatus(S.guestStatus || "", "guest");
      return;
    }
    fetch("/api/write/draft", { credentials: "same-origin", headers: { accept: "application/json" } })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return { res: res, data: data };
        });
      })
      .then(function (result) {
        if (!result.res.ok || !result.data || !result.data.draft) {
          state.ready = true;
          refreshAnalysis();
          setStatus(S.loadError || "", "error");
          return;
        }
        var d = result.data.draft;
        if (titleInput) titleInput.value = typeof d.title === "string" ? d.title : "";
        state.docLang = M.LANGS.indexOf(d.docLang) !== -1 ? d.docLang : (cfg.docLang || "ar");
        state.citationStyle = M.STYLES.indexOf(d.citationStyle) !== -1 ? d.citationStyle : "apa";
        if (docLangSel) docLangSel.value = state.docLang;
        if (styleSel) styleSel.value = state.citationStyle;
        editor.innerHTML = d.html ? sanitizeClientHtml(String(d.html)) : "";
        state.sources = Array.isArray(d.sources) ? d.sources.map(normalizeClientSource).filter(Boolean) : [];
        applyDocLang();
        state.ready = true;
        renderSources();
        refreshAnalysis();
        state.lastSaved = JSON.stringify(collectPayload());
        state.dirty = false;
        if (result.data.exists) app.setAttribute("data-has-draft", "1");
        setStatus(result.data.exists ? (S.loaded || "") : (S.saved || ""), "saved");
      })
      .catch(function () {
        state.ready = true;
        refreshAnalysis();
        setStatus(S.loadError || "", "error");
      });
  }

  // ---- client-side sanitizer (defense in depth; the worker sanitizes too) --
  var ALLOWED_TAGS = {
    H1: 1, H2: 1, H3: 1, P: 1, BR: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1,
    STRONG: 1, EM: 1, B: 1, I: 1, MARK: 1, SUP: 1, A: 1, SPAN: 1, SECTION: 1
  };

  function sanitizeClientHtml(html) {
    var template = document.createElement("template");
    template.innerHTML = String(html || "");
    function cleanNode(node) {
      if (node.nodeType === 3) return document.createTextNode(node.nodeValue || "");
      if (node.nodeType !== 1) return null;
      var tag = node.tagName;
      if (!ALLOWED_TAGS[tag]) {
        var frag = document.createDocumentFragment();
        for (var j = 0; j < node.childNodes.length; j++) {
          var unwrapped = cleanNode(node.childNodes[j]);
          if (unwrapped) frag.appendChild(unwrapped);
        }
        return frag;
      }
      var el = document.createElement(tag.toLowerCase());
      if (tag === "A") {
        var href = node.getAttribute("href") || "";
        var safe = M.safeHttp(href) || (/^#w-fn(?:ref)?-\d{1,3}$/.test(href) ? href : "");
        if (safe) {
          el.setAttribute("href", safe);
          if (/^https?:\/\//i.test(safe)) {
            el.setAttribute("target", "_blank");
            el.setAttribute("rel", "noopener noreferrer");
          }
        }
        var anchorId = node.getAttribute("id") || "";
        if (/^w-fnref-\d{1,3}$/.test(anchorId)) el.setAttribute("id", anchorId);
      } else if (tag === "SPAN" && node.classList.contains("w-cite")) {
        el.className = "w-cite";
        var sid = node.getAttribute("data-source-id") || "";
        if (/^src-[A-Za-z0-9_-]{2,40}$/.test(sid)) el.setAttribute("data-source-id", sid);
        var st = node.getAttribute("data-style") || "";
        if (M.STYLES.indexOf(st) !== -1) el.setAttribute("data-style", st);
        var pg = node.getAttribute("data-page") || "";
        if (pg) el.setAttribute("data-page", pg.slice(0, 40));
        el.setAttribute("contenteditable", "false");
      } else if (tag === "SPAN" && node.classList.contains("w-quote")) {
        el.className = "w-quote";
        var qsid = node.getAttribute("data-source-id") || "";
        if (/^src-[A-Za-z0-9_-]{2,40}$/.test(qsid)) el.setAttribute("data-source-id", qsid);
        var qid = node.getAttribute("data-quote-id") || "";
        if (/^[A-Za-z0-9_-]{2,40}$/.test(qid)) el.setAttribute("data-quote-id", qid);
        var qdom = node.getAttribute("id") || "";
        if (/^wq-[A-Za-z0-9_-]{2,40}$/.test(qdom)) el.setAttribute("id", qdom);
        var qpg = node.getAttribute("data-page") || "";
        if (qpg) el.setAttribute("data-page", qpg.slice(0, 40));
      } else if (tag === "SUP" && node.classList.contains("w-fn-ref")) {
        el.className = "w-fn-ref";
        var fn = node.getAttribute("data-fn") || "";
        if (/^\d{1,3}$/.test(fn)) el.setAttribute("data-fn", fn);
      } else if (tag === "SECTION" && node.classList.contains("w-footnotes")) {
        el.className = "w-footnotes";
        el.setAttribute("data-w-footnotes", "");
      } else if (tag === "OL" && node.hasAttribute("data-w-fn-list")) {
        el.setAttribute("data-w-fn-list", "");
      } else if (tag === "LI") {
        var id = node.getAttribute("id") || "";
        if (/^w-fn-\d{1,3}$/.test(id)) el.setAttribute("id", id);
      }
      for (var i = 0; i < node.childNodes.length; i++) {
        var child = cleanNode(node.childNodes[i]);
        if (child) el.appendChild(child);
      }
      return el;
    }
    var root = document.createElement("div");
    for (var k = 0; k < template.content.childNodes.length; k++) {
      var cleaned = cleanNode(template.content.childNodes[k]);
      if (cleaned) root.appendChild(cleaned);
    }
    return root.innerHTML;
  }

  function normalizeClientSource(raw) {
    if (!raw || typeof raw !== "object") return null;
    var made = M.makeSource({
      id: raw.id, authors: raw.authors, year: raw.year, title: raw.title,
      publisher: raw.publisher, page: raw.page, url: raw.url, doi: raw.doi
    }, [], idGen);
    return made.ok ? made.source : null;
  }

  // ---- word count, references and citation report -------------------------
  function updateWordCount() {
    if (!wordEl) return;
    var count = M.countWordsText(researchText(editor));
    wordEl.textContent = count + " " + (S.words || "");
  }

  function sourceById(id) {
    for (var i = 0; i < state.sources.length; i++) {
      if (state.sources[i].id === id) return state.sources[i];
    }
    return null;
  }

  function refreshReferences() {
    if (!refsList) return;
    var citedIds = M.uniqueCitedIds(editor.innerHTML);
    var cited = [];
    for (var i = 0; i < citedIds.length; i++) {
      var s = sourceById(citedIds[i]);
      if (s) cited.push(s);
    }
    var sorted = M.sortSources(cited, state.docLang);
    refsList.innerHTML = "";
    if (!sorted.length) {
      var empty = document.createElement("p");
      empty.className = "write-empty";
      empty.textContent = S.refsEmpty || "";
      refsList.appendChild(empty);
      return;
    }
    var ol = document.createElement("ol");
    ol.className = "write-ref-list";
    for (var j = 0; j < sorted.length; j++) {
      var li = document.createElement("li");
      li.setAttribute("data-ref-id", sorted[j].id);
      if (state.citationStyle === "bibtex") {
        var pre = document.createElement("pre");
        pre.className = "write-bibtex";
        pre.textContent = M.formatReference(sorted[j], "bibtex", state.docLang);
        li.appendChild(pre);
      } else {
        var span = document.createElement("span");
        span.setAttribute("dir", "auto");
        span.textContent = M.formatReference(sorted[j], state.citationStyle, state.docLang);
        li.appendChild(span);
      }
      ol.appendChild(li);
    }
    refsList.appendChild(ol);
  }

  function refreshCitationTexts() {
    var cites = editor.querySelectorAll(".w-cite");
    var changed = false;
    for (var i = 0; i < cites.length; i++) {
      var cite = cites[i];
      var sid = cite.getAttribute("data-source-id") || "";
      var source = sourceById(sid);
      if (!source) continue;
      var pg = cite.getAttribute("data-page") || "";
      var text = M.formatInText(source, state.citationStyle, state.docLang, pg);
      if (cite.textContent !== text) { cite.textContent = text; changed = true; }
      if (cite.getAttribute("data-style") !== state.citationStyle) {
        cite.setAttribute("data-style", state.citationStyle);
      }
    }
    return changed;
  }

  // ---- citation report (marked quotes only; not plagiarism detection) -----
  function ensureQuoteIds() {
    var quotes = editor.querySelectorAll(".w-quote");
    for (var i = 0; i < quotes.length; i++) {
      var q = quotes[i];
      var qid = (q.getAttribute("data-quote-id") || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
      if (!qid && /^wq-/.test(q.id || "")) qid = q.id.slice(3).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
      if (!qid) qid = "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (q.getAttribute("data-quote-id") !== qid) q.setAttribute("data-quote-id", qid);
      if (q.id !== "wq-" + qid) q.id = "wq-" + qid;
    }
  }

  function clientReport() {
    ensureQuoteIds();
    var quotes = editor.querySelectorAll(".w-quote");
    var segments = [];
    for (var i = 0; i < quotes.length; i++) {
      var q = quotes[i];
      segments.push({
        quoteId: q.getAttribute("data-quote-id") || "",
        sourceId: q.getAttribute("data-source-id") || "",
        page: q.getAttribute("data-page") || "",
        text: q.textContent || ""
      });
    }
    return M.buildCitationReport({
      totalWords: M.countWordsText(researchText(editor)),
      segments: segments,
      sources: state.sources,
      lang: state.docLang
    });
  }

  function quoteJumpLink(quoteId) {
    var a = document.createElement("a");
    a.className = "write-jump";
    a.setAttribute("href", "#wq-" + quoteId);
    a.setAttribute("data-quote-jump", "wq-" + quoteId);
    a.textContent = S.reportJump || "";
    return a;
  }

  function renderQuoteReport() {
    if (!reportBody) return;
    var report = clientReport();
    state.lastQuoteReport = report;
    reportBody.innerHTML = "";
    var summary = document.createElement("dl");
    summary.className = "write-report-summary";
    function addMetric(label, value, quoteId) {
      var wrap = document.createElement("div");
      wrap.className = "write-report-metric";
      var dt = document.createElement("dt");
      dt.textContent = label || "";
      var dd = document.createElement("dd");
      dd.textContent = value || "";
      if (quoteId) {
        dd.appendChild(document.createTextNode(" "));
        dd.appendChild(quoteJumpLink(quoteId));
      }
      wrap.appendChild(dt);
      wrap.appendChild(dd);
      summary.appendChild(wrap);
    }
    addMetric(S.reportTotalWords, String(report.totalWords));
    addMetric(S.reportQuoteWords, report.quoteWords + " " + (S.words || ""));
    addMetric(S.reportRatio, M.formatPercent(report.quotePercent));
    addMetric(S.reportSegments, String(report.segments.length));
    if (report.longest) {
      addMetric(
        S.reportLongest,
        report.longest.words + " " + (S.words || "") + " — " + report.longest.sourceLabel + (report.longest.page ? (state.docLang === "ar" ? "، ص. " : ", p. ") + report.longest.page : ""),
        report.longest.quoteId
      );
    }
    reportBody.appendChild(summary);

    if (report.warnings.length) {
      var warnList = document.createElement("ul");
      warnList.className = "write-report-warnings";
      warnList.setAttribute("role", "note");
      for (var w = 0; w < report.warnings.length; w++) {
        var warning = report.warnings[w];
        var li = document.createElement("li");
        var text = warning.code === "overall_ratio"
          ? formatTemplate(S.reportWarningOverall, "p", M.formatPercent(warning.percent))
          : formatTemplate(S.reportWarningLong, "w", warning.words);
        li.appendChild(document.createTextNode(text));
        if (warning.code === "long_quote" && warning.quoteId) {
          li.appendChild(document.createTextNode(" "));
          li.appendChild(quoteJumpLink(warning.quoteId));
        }
        warnList.appendChild(li);
      }
      reportBody.appendChild(warnList);
    }

    if (!report.sources.length) {
      var empty = document.createElement("p");
      empty.className = "write-empty";
      empty.textContent = S.reportEmpty || "";
      reportBody.appendChild(empty);
      return;
    }
    var wrapTable = document.createElement("div");
    wrapTable.className = "write-report-table-wrap";
    var table = document.createElement("table");
    table.className = "write-report-table";
    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    var headers = [S.reportSourceCol, S.reportQuotesCol, S.reportWordsCol, S.reportPercentCol, S.reportPagesCol];
    for (var h = 0; h < headers.length; h++) {
      var th = document.createElement("th");
      th.setAttribute("scope", "col");
      th.textContent = headers[h] || "";
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    var tbody = document.createElement("tbody");
    for (var r = 0; r < report.sources.length; r++) {
      var row = report.sources[r];
      var tr = document.createElement("tr");
      tr.setAttribute("data-source-id", row.sourceId);
      var values = [
        row.label,
        String(row.quoteCount),
        String(row.words),
        M.formatPercent(row.percent),
        row.pages.length ? row.pages.join(state.docLang === "ar" ? "، " : ", ") : "—"
      ];
      for (var c = 0; c < values.length; c++) {
        var td = document.createElement("td");
        td.textContent = values[c];
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrapTable.appendChild(table);
    reportBody.appendChild(wrapTable);
  }

  // ---- deterministic Hypatia suggestions (rules only, no model) -----------
  function hypatiaStoreKey() {
    return "sal-write-hypatia-dismissed-v1:" + (cfg.lang || "ar") + ":" + (state.signedIn ? "in" : "guest");
  }
  function loadHypatiaDismissed() {
    try {
      var raw = window.localStorage.getItem(hypatiaStoreKey());
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(function (id) { return typeof id === "string"; }).slice(0, 200) : [];
    } catch (e) { return []; }
  }
  function saveHypatiaDismissed(list) {
    try { window.localStorage.setItem(hypatiaStoreKey(), JSON.stringify(list.slice(0, 200))); } catch (e) { /* storage unavailable */ }
  }
  function setHypatiaStatus(text, kind) {
    if (!hypatiaStatus) return;
    hypatiaStatus.textContent = text || "";
    hypatiaStatus.setAttribute("data-kind", kind || "");
  }
  function renderHypatiaOutline(outline) {
    if (!hypatiaOutline) return;
    hypatiaOutline.innerHTML = "";
    var items = Array.isArray(outline) ? outline : [];
    hypatiaOutline.hidden = items.length === 0;
    for (var i = 0; i < items.length; i++) {
      var li = document.createElement("li");
      li.className = "write-hypatia-outline-item write-hypatia-level-" + (items[i].level || 1);
      var label = document.createElement("span");
      label.textContent = items[i].text || "";
      var count = document.createElement("span");
      count.className = "write-hypatia-outline-words";
      count.textContent = items[i].words + " " + (S.words || "");
      li.appendChild(label);
      li.appendChild(count);
      hypatiaOutline.appendChild(li);
    }
  }
  function renderHypatia() {
    if (!hypatiaList || !H) return;
    var result = H.buildHypatiaSuggestions({
      lang: state.docLang,
      html: editor.innerHTML,
      sources: state.sources,
      dismissed: loadHypatiaDismissed()
    });
    state.hypatiaSuggestions = result.suggestions || [];
    renderHypatiaOutline(result.outline || []);
    hypatiaList.innerHTML = "";
    if (hypatiaEmpty) hypatiaEmpty.hidden = state.hypatiaSuggestions.length > 0;
    for (var i = 0; i < state.hypatiaSuggestions.length; i++) {
      (function (suggestion) {
        var card = document.createElement("article");
        card.className = "write-hypatia-card";
        card.setAttribute("data-hypatia-id", suggestion.id);
        card.setAttribute("data-hypatia-rule", suggestion.rule);
        var title = document.createElement("p");
        title.className = "write-hypatia-card-title";
        title.dir = "auto";
        title.textContent = suggestion.title || "";
        var reason = document.createElement("p");
        reason.className = "write-hypatia-card-reason";
        reason.dir = "auto";
        reason.textContent = suggestion.reason || "";
        var effect = document.createElement("p");
        effect.className = "write-hypatia-card-effect";
        effect.dir = "auto";
        effect.textContent = suggestion.effect || "";
        var actions = document.createElement("div");
        actions.className = "write-hypatia-card-actions";
        var acceptBtn = document.createElement("button");
        acceptBtn.type = "button";
        acceptBtn.className = "write-btn write-btn-small write-btn-primary";
        acceptBtn.setAttribute("data-hypatia-action", "accept");
        acceptBtn.setAttribute("data-hypatia-id", suggestion.id);
        acceptBtn.textContent = S.hypatiaAccept || "";
        var rejectBtn = document.createElement("button");
        rejectBtn.type = "button";
        rejectBtn.className = "write-btn write-btn-small";
        rejectBtn.setAttribute("data-hypatia-action", "reject");
        rejectBtn.setAttribute("data-hypatia-id", suggestion.id);
        rejectBtn.textContent = S.hypatiaReject || "";
        actions.appendChild(acceptBtn);
        actions.appendChild(rejectBtn);
        card.appendChild(title);
        card.appendChild(reason);
        card.appendChild(effect);
        card.appendChild(actions);
        hypatiaList.appendChild(card);
      })(state.hypatiaSuggestions[i]);
    }
    if (hypatiaUndoBtn) hypatiaUndoBtn.hidden = state.hypatiaUndoStack.length === 0;
  }
  function findHypatiaSuggestion(id) {
    for (var i = 0; i < state.hypatiaSuggestions.length; i++) {
      if (state.hypatiaSuggestions[i].id === id) return state.hypatiaSuggestions[i];
    }
    return null;
  }
  function acceptHypatia(id) {
    var suggestion = findHypatiaSuggestion(id);
    if (!suggestion || !H) return;
    var before = editor.innerHTML;
    var after = H.applyHypatiaAccept(before, suggestion);
    if (suggestion.action && suggestion.action.type === "focus_sources") {
      setHypatiaStatus(S.hypatiaFocusSources || "", "note");
      editor.focus();
      var focusTarget = sourceTitleInput || doiInput || authorInput;
      if (focusTarget) { focusTarget.focus(); try { focusTarget.scrollIntoView({ block: "center" }); } catch (e) { /* ignore */ } }
      return;
    }
    if (after === before) {
      setHypatiaStatus(S.hypatiaFocusSources || "", "note");
      return;
    }
    if (state.hypatiaUndoStack.length >= 10) state.hypatiaUndoStack.shift();
    state.hypatiaUndoStack.push(before);
    editor.innerHTML = after;
    refreshCitationTexts();
    refreshAnalysis();
    scheduleSave();
    setHypatiaStatus(S.hypatiaAccepted || "", "ok");
  }
  function rejectHypatia(id) {
    var dismissed = loadHypatiaDismissed();
    if (dismissed.indexOf(id) === -1) dismissed.push(id);
    saveHypatiaDismissed(dismissed);
    renderHypatia();
    setHypatiaStatus(S.hypatiaRejected || "", "note");
  }
  function undoHypatia() {
    if (!state.hypatiaUndoStack.length) return;
    var previous = state.hypatiaUndoStack.pop();
    editor.innerHTML = previous;
    refreshCitationTexts();
    refreshAnalysis();
    scheduleSave();
    setHypatiaStatus(S.hypatiaUndoDone || "", "note");
  }

  // ---- research focus timer, idle question and badges (local only) --------
  var FOCUS_KEY = "sal-write-focus-v1";
  var BADGE_STRINGS = {
    "first-quote": "badgeFirstQuote",
    "first-500-words": "badgeFirst500Words",
    "first-1000-words": "badgeFirst1000Words",
    "first-5-sources": "badgeFirst5Sources",
    "first-10-sources": "badgeFirst10Sources",
    "first-export": "badgeFirstExport",
    "three-days": "badgeThreeDays",
    "first-hour": "badgeFirstHour"
  };
  function dayKey() {
    var d = new Date();
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function focusDraftKey() {
    return (cfg.lang || "ar") + ":" + (state.signedIn ? "in" : "guest");
  }
  function readFocusStore() {
    try {
      var raw = window.localStorage.getItem(FOCUS_KEY);
      var data = raw ? JSON.parse(raw) : null;
      return data && typeof data === "object" ? data : {};
    } catch (e) { return {}; }
  }
  function writeFocusStore(data) {
    try { window.localStorage.setItem(FOCUS_KEY, JSON.stringify(data)); } catch (e) { /* storage unavailable */ }
  }
  function focusClockNow() { return Date.now() / 1000; }
  function flushFocus() {
    if (!state.focus || !F) return;
    var data = readFocusStore();
    var drafts = data.drafts && typeof data.drafts === "object" ? data.drafts : {};
    drafts[focusDraftKey()] = Math.floor(state.focus.draftSeconds);
    var snap = F.snapshot(state.focus);
    writeFocusStore({
      version: 1,
      drafts: drafts,
      day: snap.day,
      todaySeconds: snap.todaySeconds,
      totalSeconds: snap.totalSeconds,
      activeDays: snap.activeDays,
      badges: snap.badges,
      exported: snap.exported
    });
    state.focusLastPersistClock = state.focus.clock || 0;
  }
  function setFocusStatus(text, kind) {
    if (!focusStatusEl) return;
    focusStatusEl.textContent = text || "";
    focusStatusEl.setAttribute("data-kind", kind || "");
  }
  function badgeLabel(id) { return S[BADGE_STRINGS[id] || ""] || id; }
  function renderFocusTimes() {
    if (!state.focus || !F) return;
    if (focusDraftEl) focusDraftEl.textContent = F.formatClock(state.focus.draftSeconds);
    if (focusTodayEl) focusTodayEl.textContent = F.formatClock(state.focus.todaySeconds);
    if (focusTotalEl) focusTotalEl.textContent = F.formatClock(state.focus.totalSeconds);
  }
  function renderFocusIdle() {
    if (!focusIdle || !state.focus) return;
    focusIdle.hidden = !(state.focus.promptVisible && !document.hidden);
  }
  function renderFocusBadges() {
    if (!focusBadgesEl || !state.focus || !F) return;
    focusBadgesEl.innerHTML = "";
    var earned = state.focus.badges || [];
    var ids = F.BADGE_IDS || [];
    for (var i = 0; i < ids.length; i++) {
      if (earned.indexOf(ids[i]) === -1) continue;
      var li = document.createElement("li");
      li.className = "write-focus-badge";
      li.setAttribute("data-badge-id", ids[i]);
      li.textContent = badgeLabel(ids[i]);
      focusBadgesEl.appendChild(li);
    }
    if (focusBadgesEmpty) focusBadgesEmpty.hidden = earned.length > 0;
  }
  function announceBadges(ids) {
    if (!ids || !ids.length) return;
    var labels = [];
    for (var i = 0; i < ids.length; i++) labels.push(badgeLabel(ids[i]));
    setFocusStatus(formatTemplate(S.focusBadgeUnlocked || "{b}", "b", labels.join(" · ")), "ok");
  }
  function evaluateFocusBadges() {
    if (!state.focus || !F) return;
    var result = F.evaluateBadges(state.focus, state.focusStats);
    state.focus = result.state;
    if (result.newBadges.length) {
      renderFocusBadges();
      announceBadges(result.newBadges);
      flushFocus();
    }
  }
  function updateFocusEffort() {
    if (!state.focus || !F) return;
    var words = M.countWordsText(researchText(editor));
    var citeCount = editor.querySelectorAll(".w-cite").length + editor.querySelectorAll(".w-quote").length;
    var sourceIds = {};
    var cites = editor.querySelectorAll(".w-cite[data-source-id], .w-quote[data-source-id]");
    for (var i = 0; i < cites.length; i++) {
      var sid = cites[i].getAttribute("data-source-id") || "";
      if (sid && sourceById(sid)) sourceIds[sid] = true;
    }
    var citedCount = Object.keys(sourceIds).length;
    var quotedWords = state.lastQuoteReport ? state.lastQuoteReport.quoteWords : 0;
    state.focusStats = {
      quoteCount: citeCount,
      words: words,
      sources: state.sources.length,
      citedSources: citedCount,
      quotedWords: quotedWords
    };
    if (focusWordsEl) focusWordsEl.textContent = String(words);
    if (focusSourcesEl) focusSourcesEl.textContent = state.sources.length + " · " + citedCount;
    if (focusQuotedEl) focusQuotedEl.textContent = String(quotedWords);
    evaluateFocusBadges();
    renderFocusBadges();
  }
  function recordFocusActivity() {
    if (!state.focus || !F) return;
    var wasPrompt = Boolean(state.focus.promptVisible);
    state.focus = F.recordActivity(state.focus, { now: focusClockNow(), hidden: document.hidden, day: dayKey() });
    if (wasPrompt) {
      renderFocusIdle();
      renderFocusTimes();
      if (focusIdle && focusIdle.contains(document.activeElement)) editor.focus();
    }
  }
  function focusTick() {
    if (!state.focus || !F) return;
    var wasOpen = Boolean(state.focus.sessionOpen);
    state.focus = F.tick(state.focus, { now: focusClockNow(), hidden: document.hidden, day: dayKey() });
    evaluateFocusBadges();
    renderFocusTimes();
    renderFocusIdle();
    if (F.sessionClosedBy(state.focus, wasOpen)) flushFocus();
    else if (!document.hidden && (state.focus.clock || 0) - state.focusLastPersistClock >= 15) flushFocus();
  }
  function recordFocusExport() {
    if (!state.focus || !F) return;
    recordFocusActivity();
    state.focus = F.recordExport(state.focus);
    evaluateFocusBadges();
    renderFocusBadges();
    flushFocus();
  }
  function initFocus() {
    if (!F) return;
    var data = readFocusStore();
    var drafts = data.drafts && typeof data.drafts === "object" ? data.drafts : {};
    state.focus = F.createState({
      day: data.day || dayKey(),
      draftSeconds: drafts[focusDraftKey()] || 0,
      todaySeconds: data.todaySeconds,
      totalSeconds: data.totalSeconds,
      activeDays: data.activeDays,
      badges: data.badges,
      exported: data.exported
    });
    state.focus = F.tick(state.focus, { now: focusClockNow(), hidden: document.hidden, day: dayKey() });
    state.focusLastPersistClock = state.focus.clock || 0;
    renderFocusTimes();
    renderFocusBadges();
    renderFocusIdle();
    if (!state.focusInterval) state.focusInterval = setInterval(focusTick, 1000);
    document.addEventListener("visibilitychange", function () {
      if (!state.focus || !F) return;
      if (document.hidden) {
        state.focus = F.tick(state.focus, { now: focusClockNow(), hidden: true, day: dayKey() });
        renderFocusIdle();
        flushFocus();
      } else {
        state.focus = F.tick(state.focus, { now: focusClockNow(), hidden: false, day: dayKey() });
        renderFocusIdle();
      }
    });
    window.addEventListener("pagehide", flushFocus);
  }

  function refreshAnalysis() {
    refreshReferences();
    updateWordCount();
    renderQuoteReport();
    renderHypatia();
    updateFocusEffort();
  }

  // ---- source library rendering -------------------------------------------
  function renderSources() {
    if (!sourceList) return;
    sourceList.innerHTML = "";
    if (sourcesEmpty) sourcesEmpty.hidden = state.sources.length > 0;
    for (var i = 0; i < state.sources.length; i++) {
      (function (source) {
        var li = document.createElement("li");
        li.className = "write-source-item";
        li.setAttribute("data-source-id", source.id);

        var ref = document.createElement("div");
        ref.className = "write-source-ref";
        ref.setAttribute("dir", "auto");
        if (state.citationStyle === "bibtex") {
          var pre = document.createElement("pre");
          pre.className = "write-bibtex";
          pre.textContent = M.formatReference(source, "bibtex", state.docLang);
          ref.appendChild(pre);
        } else {
          ref.textContent = M.formatReference(source, state.citationStyle, state.docLang);
        }

        var actions = document.createElement("div");
        actions.className = "write-source-actions";

        var pageLabel = document.createElement("label");
        pageLabel.className = "write-cite-page";
        var pageSpan = document.createElement("span");
        pageSpan.textContent = S.citePage || "";
        var pageField = document.createElement("input");
        pageField.type = "text";
        pageField.value = source.page || "";
        pageField.setAttribute("dir", "ltr");
        pageField.setAttribute("inputmode", "numeric");
        pageField.setAttribute("aria-label", S.citePage || "");
        pageField.addEventListener("change", function () {
          source.page = M.clean(pageField.value, 40);
          pageField.value = source.page;
          refreshAnalysis();
          scheduleSave();
        });
        pageLabel.appendChild(pageSpan);
        pageLabel.appendChild(pageField);

        var citeBtn = document.createElement("button");
        citeBtn.type = "button";
        citeBtn.className = "write-btn write-btn-small";
        citeBtn.textContent = S.cite || "";
        citeBtn.addEventListener("click", function () {
          source.page = M.clean(pageField.value, 40);
          pageField.value = source.page;
          renderSources();
          refreshReferences();
          scheduleSave();
          insertCitation(source.id, source.page);
        });

        var markBtn = document.createElement("button");
        markBtn.type = "button";
        markBtn.className = "write-btn write-btn-small";
        markBtn.textContent = S.markQuote || "";
        markBtn.setAttribute("aria-label", S.markQuote || "");
        markBtn.addEventListener("click", function () {
          source.page = M.clean(pageField.value, 40);
          pageField.value = source.page;
          renderSources();
          refreshReferences();
          renderQuoteReport();
          scheduleSave();
          markSelectionAsQuote(source.id, source.page);
        });

        var delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "write-btn write-btn-small write-btn-danger";
        delBtn.textContent = S.remove || "";
        delBtn.addEventListener("click", function () { removeSource(source.id); });

        actions.appendChild(pageLabel);
        actions.appendChild(citeBtn);
        actions.appendChild(markBtn);
        actions.appendChild(delBtn);
        li.appendChild(ref);
        li.appendChild(actions);
        sourceList.appendChild(li);
      })(state.sources[i]);
    }
  }

  function removeSource(id) {
    state.sources = state.sources.filter(function (s) { return s.id !== id; });
    var cites = editor.querySelectorAll('.w-cite[data-source-id="' + id + '"]');
    for (var i = 0; i < cites.length; i++) {
      if (cites[i].parentNode) cites[i].parentNode.removeChild(cites[i]);
    }
    var quotes = editor.querySelectorAll('.w-quote[data-source-id="' + id + '"]');
    for (var j = 0; j < quotes.length; j++) {
      var quote = quotes[j];
      var parent = quote.parentNode;
      if (!parent) continue;
      while (quote.firstChild) parent.insertBefore(quote.firstChild, quote);
      parent.removeChild(quote);
    }
    renderSources();
    refreshAnalysis();
    scheduleSave();
  }

  // ---- selection and insertion --------------------------------------------
  function selectionInsideEditor() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    var range = sel.getRangeAt(0);
    return editor.contains(range.commonAncestorContainer) ? range : null;
  }

  function saveSelection() {
    var range = selectionInsideEditor();
    if (range) state.savedRange = range.cloneRange();
  }

  function restoreSelection() {
    editor.focus();
    var sel = window.getSelection();
    if (!sel) return null;
    var range = null;
    if (state.savedRange && editor.contains(state.savedRange.commonAncestorContainer)) {
      range = state.savedRange.cloneRange();
    } else {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    sel.removeAllRanges();
    sel.addRange(range);
    return range;
  }

  function setCaretAfter(node) {
    var sel = window.getSelection();
    if (!sel) return;
    var range = document.createRange();
    range.setStartAfter(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    state.savedRange = range.cloneRange();
  }

  function insertNodeAtCaret(node, withSpace) {
    restoreSelection();
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    var range = sel.getRangeAt(0);
    range.deleteContents();
    range.insertNode(node);
    var endNode = node;
    if (withSpace) {
      var space = document.createTextNode(" ");
      if (node.parentNode) node.parentNode.insertBefore(space, node.nextSibling);
      endNode = space;
    }
    setCaretAfter(endNode);
  }

  function notifyEditorChanged() {
    recordFocusActivity();
    refreshAnalysis();
    scheduleSave();
  }

  function insertCitation(sourceId, page) {
    var source = sourceById(sourceId);
    if (!source) { setSourceStatus(S.citeNoSource || "", "error"); return; }
    var pg = M.clean(page, 40);
    var span = document.createElement("span");
    span.className = "w-cite";
    span.setAttribute("contenteditable", "false");
    span.setAttribute("data-source-id", source.id);
    span.setAttribute("data-style", state.citationStyle);
    span.setAttribute("data-page", pg);
    span.textContent = M.formatInText(source, state.citationStyle, state.docLang, pg);
    span.title = S.cite || "";
    insertNodeAtCaret(span, true);
    notifyEditorChanged();
  }

  function closestQuoteAncestor(node) {
    var current = node && node.nodeType === 3 ? node.parentNode : node;
    while (current && current !== editor) {
      if (current.nodeType === 1 && current.classList && current.classList.contains("w-quote")) return current;
      current = current.parentNode;
    }
    return null;
  }

  function markSelectionAsQuote(sourceId, page) {
    var source = sourceById(sourceId);
    if (!source) { setSourceStatus(S.citeNoSource || "", "error"); return; }
    var range = selectionInsideEditor();
    if (!range || range.collapsed) {
      range = state.savedRange && editor.contains(state.savedRange.commonAncestorContainer)
        ? state.savedRange.cloneRange()
        : null;
    }
    if (!range || range.collapsed || !String(range.toString()).trim()) {
      setSourceStatus(S.quoteSelectFirst || "", "error");
      return;
    }
    if (closestQuoteAncestor(range.commonAncestorContainer)) {
      setSourceStatus(S.quoteAlreadyMarked || "", "note");
      return;
    }
    var pg = M.clean(page, 40);
    var quoteId = "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var span = document.createElement("span");
    span.className = "w-quote";
    span.id = "wq-" + quoteId;
    span.setAttribute("data-quote-id", quoteId);
    span.setAttribute("data-source-id", source.id);
    span.setAttribute("data-page", pg);
    editor.focus();
    var sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(range);
    try {
      range.surroundContents(span);
    } catch (e) {
      try {
        var frag = range.extractContents();
        span.appendChild(frag);
        range.insertNode(span);
      } catch (e2) {
        setSourceStatus(S.quoteSelectFirst || "", "error");
        return;
      }
    }
    var parent = span.parentNode;
    if (!parent) return;
    var spaceBefore = document.createTextNode(" ");
    parent.insertBefore(spaceBefore, span.nextSibling);
    var cite = document.createElement("span");
    cite.className = "w-cite";
    cite.setAttribute("contenteditable", "false");
    cite.setAttribute("data-source-id", source.id);
    cite.setAttribute("data-style", state.citationStyle);
    cite.setAttribute("data-page", pg);
    cite.textContent = M.formatInText(source, state.citationStyle, state.docLang, pg);
    cite.title = S.cite || "";
    parent.insertBefore(cite, spaceBefore.nextSibling);
    var tail = document.createTextNode(" ");
    parent.insertBefore(tail, cite.nextSibling);
    setCaretAfter(tail);
    notifyEditorChanged();
    setSourceStatus(S.quoteMarked || "", "ok");
  }

  function exec(cmd, value) {
    editor.focus();
    restoreSelection();
    try { document.execCommand(cmd, false, value === undefined ? null : value); } catch (e) { /* ignore */ }
    notifyEditorChanged();
  }

  function closestTag(node, tagName) {
    var current = node && node.nodeType === 3 ? node.parentNode : node;
    while (current && current !== editor) {
      if (current.nodeType === 1 && current.tagName === tagName) return current;
      current = current.parentNode;
    }
    return null;
  }

  function toggleMark() {
    editor.focus();
    var range = restoreSelection();
    var sel = window.getSelection();
    if (!range || !sel) return;
    var existing = closestTag(range.commonAncestorContainer, "MARK");
    if (existing && existing.parentNode) {
      var parent = existing.parentNode;
      while (existing.firstChild) parent.insertBefore(existing.firstChild, existing);
      parent.removeChild(existing);
      notifyEditorChanged();
      return;
    }
    var mark = document.createElement("mark");
    if (range.collapsed) {
      mark.appendChild(document.createTextNode("\u200B"));
      range.insertNode(mark);
      var caret = document.createRange();
      caret.setStart(mark.firstChild, 1);
      caret.collapse(true);
      sel.removeAllRanges();
      sel.addRange(caret);
      state.savedRange = caret.cloneRange();
    } else {
      var frag = range.extractContents();
      mark.appendChild(frag);
      range.insertNode(mark);
      var next = document.createRange();
      next.selectNodeContents(mark);
      sel.removeAllRanges();
      sel.addRange(next);
      state.savedRange = next.cloneRange();
    }
    notifyEditorChanged();
  }

  function insertLink() {
    editor.focus();
    var range = restoreSelection();
    if (!range) return;
    var raw = window.prompt(S.promptLink || "", "");
    if (raw === null) return;
    var href = M.safeHttp(raw);
    if (!href) {
      setStatus(S.promptLink || "", "error");
      return;
    }
    var a = document.createElement("a");
    a.setAttribute("href", href);
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
    if (!range.collapsed) {
      var frag = range.extractContents();
      a.appendChild(frag);
      range.insertNode(a);
    } else {
      a.textContent = href;
      range.insertNode(a);
    }
    setCaretAfter(a);
    notifyEditorChanged();
  }

  function addFootnote() {
    editor.focus();
    var range = restoreSelection();
    if (!range) return;
    var text = window.prompt(S.promptFootnote || "", "");
    if (text === null) return;
    var max = 0;
    var markers = editor.querySelectorAll("sup.w-fn-ref[data-fn]");
    for (var i = 0; i < markers.length; i++) {
      var n = parseInt(markers[i].getAttribute("data-fn") || "0", 10);
      if (n > max) max = n;
    }
    var num = max + 1;
    var sup = document.createElement("sup");
    sup.className = "w-fn-ref";
    sup.setAttribute("data-fn", String(num));
    var anchor = document.createElement("a");
    anchor.setAttribute("href", "#w-fn-" + num);
    anchor.setAttribute("id", "w-fnref-" + num);
    anchor.textContent = String(num);
    sup.appendChild(anchor);
    insertNodeAtCaret(sup, false);
    var after = document.createTextNode(" ");
    if (sup.parentNode) sup.parentNode.insertBefore(after, sup.nextSibling);

    var section = editor.querySelector("[data-w-footnotes]");
    if (!section) {
      section = document.createElement("section");
      section.className = "w-footnotes";
      section.setAttribute("data-w-footnotes", "");
      var heading = document.createElement("h2");
      heading.textContent = S.footnoteHeading || "";
      var list = document.createElement("ol");
      list.setAttribute("data-w-fn-list", "");
      section.appendChild(heading);
      section.appendChild(list);
      editor.appendChild(section);
    }
    var fnList = section.querySelector("[data-w-fn-list]");
    if (!fnList) {
      fnList = document.createElement("ol");
      fnList.setAttribute("data-w-fn-list", "");
      section.appendChild(fnList);
    }
    var li = document.createElement("li");
    li.setAttribute("id", "w-fn-" + num);
    li.textContent = M.clean(text, 1000) || "…";
    fnList.appendChild(li);
    setCaretAfter(after);
    notifyEditorChanged();
  }

  function handleCommand(cmd) {
    if (cmd === "p" || cmd === "h1" || cmd === "h2" || cmd === "h3") {
      exec("formatBlock", cmd);
      return;
    }
    if (cmd === "blockquote") { exec("formatBlock", "blockquote"); return; }
    if (cmd === "ul") { exec("insertUnorderedList"); return; }
    if (cmd === "ol") { exec("insertOrderedList"); return; }
    if (cmd === "bold") { exec("bold"); return; }
    if (cmd === "italic") { exec("italic"); return; }
    if (cmd === "mark") { toggleMark(); return; }
    if (cmd === "link") { insertLink(); return; }
    if (cmd === "footnote") { addFootnote(); return; }
    if (cmd === "undo") { exec("undo"); return; }
    if (cmd === "redo") { exec("redo"); return; }
  }

  // ---- DOI lookup from Crossref -------------------------------------------
  function fetchCrossref() {
    if (!state.signedIn) {
      setSourceStatus(S.guestFetch || "", "error");
      return;
    }
    var rawDoi = doiInput ? doiInput.value.trim() : "";
    var doi = M.normDoi(rawDoi);
    if (!doi) {
      setSourceStatus(S.sourceBadDoi || "", "error");
      return;
    }
    setSourceStatus(S.fetchingDoi || "", "note");
    if (fetchDoiBtn) fetchDoiBtn.disabled = true;
    fetch("/api/write/crossref", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-csrf-token": csrf, accept: "application/json" },
      body: JSON.stringify({ doi: doi })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { res: res, data: data };
      });
    }).then(function (result) {
      if (result.res.status === 401) {
        setSourceStatus(S.guestFetch || "", "error");
        return;
      }
      if (!result.res.ok) {
        var code = result.data && result.data.error && result.data.error.code;
        setSourceStatus(code === "invalid_doi" ? (S.sourceBadDoi || "") : (S.crossrefError || ""), "error");
        return;
      }
      var data = result.data || {};
      var src = data.source || {};
      // Populate exactly what Crossref confirmed; everything else stays empty.
      if (doiInput) doiInput.value = src.doi || doi;
      if (urlInput) urlInput.value = src.url || "";
      if (authorInput) authorInput.value = Array.isArray(src.authors) ? src.authors.join("; ") : "";
      if (yearInput) yearInput.value = src.year || "";
      if (sourceTitleInput) sourceTitleInput.value = src.title || "";
      if (publisherInput) publisherInput.value = src.publisher || "";
      if (pageInput) pageInput.value = src.page || "";
      setSourceStatus(data.found ? (S.crossrefFound || "") : (S.crossrefNotFound || ""), data.found ? "ok" : "note");
    }).catch(function () {
      setSourceStatus(S.crossrefError || "", "error");
    }).then(function () {
      if (fetchDoiBtn) fetchDoiBtn.disabled = false;
    });
  }

  // ---- delete draft -------------------------------------------------------
  function doDelete() {
    if (!state.signedIn) {
      setStatus(S.deletedGuest || "", "error");
      return;
    }
    fetch("/api/write/draft", {
      method: "DELETE",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-csrf-token": csrf, accept: "application/json" },
      body: "{}"
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { res: res, data: data };
      });
    }).then(function (result) {
      if (result.res.status === 401) {
        setStatus(S.sessionExpired || "", "error");
        return;
      }
      if (!result.res.ok) {
        setStatus(S.saveError || "", "error");
        return;
      }
      if (state.timer) clearTimeout(state.timer);
      state.sources = [];
      state.dirty = false;
      state.lastSaved = "";
      if (titleInput) titleInput.value = "";
      editor.innerHTML = "";
      app.setAttribute("data-has-draft", "0");
      renderSources();
      refreshAnalysis();
      setStatus(S.deleted || "", "saved");
    }).catch(function () {
      setStatus(S.saveError || "", "error");
    });
  }

  function openDeleteDialog() {
    if (!state.signedIn) {
      setStatus(S.deletedGuest || "", "error");
      return;
    }
    if (deleteDialog && typeof deleteDialog.showModal === "function") {
      try { deleteDialog.showModal(); return; } catch (e) { /* fall through */ }
    }
    if (window.confirm(S.deleteBody || "")) doDelete();
  }

  // ---- Word export (one button, stateless worker response) -----------------
  function downloadFilename(header) {
    var star = /filename\*=UTF-8''([^;]+)/i.exec(header || "");
    if (star) {
      try { return decodeURIComponent(star[1].trim().replace(/^"|"$/g, "")); } catch (e) { /* fall through */ }
    }
    var plain = /filename="?([^";]+)"?/i.exec(header || "");
    return plain ? plain[1].trim() : "";
  }

  var exporting = false;
  function exportDocx() {
    if (exporting) return;
    exporting = true;
    if (exportBtn) exportBtn.disabled = true;
    setExportStatus(S.exporting || "", "note");
    var payload = collectPayload();
    payload.includeReport = includeReportInput ? Boolean(includeReportInput.checked) : true;
    var headers = { "content-type": "application/json", accept: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
    if (csrf) headers["x-csrf-token"] = csrf;
    fetch("/api/write/export", {
      method: "POST",
      credentials: "same-origin",
      headers: headers,
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function () {
          throw new Error("export_failed");
        });
      }
      return res.blob().then(function (blob) {
        return { blob: blob, filename: downloadFilename(res.headers.get("content-disposition") || "") };
      });
    }).then(function (result) {
      var url = URL.createObjectURL(result.blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = result.filename || "SAL-Gate-research-draft.docx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      setExportStatus(S.exported || "", "ok");
      recordFocusExport();
    }).catch(function () {
      setExportStatus(S.exportError || "", "error");
    }).then(function () {
      exporting = false;
      if (exportBtn) exportBtn.disabled = false;
    });
  }

  // ---- wiring -------------------------------------------------------------
  editor.addEventListener("input", function () {
    recordFocusActivity();
    refreshAnalysis();
    scheduleSave();
  });
  document.addEventListener("selectionchange", saveSelection);
  editor.addEventListener("keyup", function () { saveSelection(); recordFocusActivity(); });
  editor.addEventListener("mouseup", function () { saveSelection(); recordFocusActivity(); });
  editor.addEventListener("pointerdown", function () { recordFocusActivity(); });

  if (titleInput) {
    titleInput.addEventListener("input", function () { recordFocusActivity(); scheduleSave(); });
  }
  if (docLangSel) {
    docLangSel.addEventListener("change", function () {
      state.docLang = M.LANGS.indexOf(docLangSel.value) !== -1 ? docLangSel.value : "ar";
      applyDocLang();
      refreshCitationTexts();
      renderSources();
      refreshAnalysis();
      scheduleSave();
    });
  }
  if (styleSel) {
    styleSel.addEventListener("change", function () {
      state.citationStyle = M.STYLES.indexOf(styleSel.value) !== -1 ? styleSel.value : "apa";
      refreshCitationTexts();
      renderSources();
      refreshAnalysis();
      scheduleSave();
    });
  }

  if (toolbar) {
    toolbar.addEventListener("mousedown", function (event) {
      if (event.target && event.target.closest && event.target.closest(".write-tool")) event.preventDefault();
    });
    toolbar.addEventListener("click", function (event) {
      var btn = event.target && event.target.closest ? event.target.closest("button[data-cmd]") : null;
      if (!btn) return;
      handleCommand(btn.getAttribute("data-cmd") || "");
    });
  }

  editor.addEventListener("keydown", function (event) {
    if ((event.ctrlKey || event.metaKey) && (event.key === "s" || event.key === "S")) {
      event.preventDefault();
      if (state.timer) { clearTimeout(state.timer); state.timer = null; }
      saveNow();
    }
  });

  if (sourceForm) {
    sourceForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var existingIds = state.sources.map(function (s) { return s.id; });
      var made = M.makeSource({
        authors: authorInput ? authorInput.value : "",
        year: yearInput ? yearInput.value : "",
        title: sourceTitleInput ? sourceTitleInput.value : "",
        publisher: publisherInput ? publisherInput.value : "",
        page: pageInput ? pageInput.value : "",
        url: urlInput ? urlInput.value : "",
        doi: doiInput ? doiInput.value : ""
      }, existingIds, idGen);
      if (!made.ok) {
        var msg = made.code === "bad_url" ? S.sourceBadUrl : made.code === "bad_doi" ? S.sourceBadDoi : S.sourceMissing;
        setSourceStatus(msg || "", "error");
        return;
      }
      state.sources.push(made.source);
      sourceForm.reset();
      recordFocusActivity();
      renderSources();
      refreshAnalysis();
      scheduleSave();
      setSourceStatus(S.sourceAdded || "", "ok");
      if (titleInput) titleInput.focus();
    });
  }
  if (fetchDoiBtn) fetchDoiBtn.addEventListener("click", fetchCrossref);
  if (exportBtn) exportBtn.addEventListener("click", exportDocx);
  if (focusStillBtn) {
    focusStillBtn.addEventListener("click", function () {
      if (!state.focus || !F) return;
      state.focus = F.stillHere(state.focus, { now: focusClockNow(), hidden: document.hidden, day: dayKey() });
      renderFocusIdle();
      renderFocusTimes();
      setFocusStatus(S.focusResumed || "", "ok");
      editor.focus();
    });
  }
  if (hypatiaList) {
    hypatiaList.addEventListener("click", function (event) {
      var btn = event.target && event.target.closest ? event.target.closest("button[data-hypatia-action]") : null;
      if (!btn) return;
      var action = btn.getAttribute("data-hypatia-action") || "";
      var id = btn.getAttribute("data-hypatia-id") || "";
      if (action === "accept") acceptHypatia(id);
      else if (action === "reject") rejectHypatia(id);
    });
  }
  if (hypatiaUndoBtn) hypatiaUndoBtn.addEventListener("click", undoHypatia);
  if (reportBody) {
    reportBody.addEventListener("click", function (event) {
      var link = event.target && event.target.closest ? event.target.closest("a[data-quote-jump]") : null;
      if (!link) return;
      event.preventDefault();
      var target = document.getElementById(link.getAttribute("data-quote-jump") || "");
      if (!target) return;
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      try { target.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }); } catch (e) { target.scrollIntoView(); }
      editor.focus();
      var range = document.createRange();
      range.selectNodeContents(target);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(range); state.savedRange = range.cloneRange(); }
    });
  }

  if (deleteBtn) deleteBtn.addEventListener("click", openDeleteDialog);
  if (deleteCancel && deleteDialog) {
    deleteCancel.addEventListener("click", function () { if (deleteDialog.close) deleteDialog.close(); });
  }
  if (deleteConfirm) {
    deleteConfirm.addEventListener("click", function () {
      if (deleteDialog && deleteDialog.close) deleteDialog.close();
      doDelete();
    });
  }

  window.addEventListener("beforeunload", flushFocus);
  window.addEventListener("beforeunload", function () {
    if (!state.signedIn || !state.dirty || state.saving) return;
    try {
      fetch("/api/write/draft", {
        method: "PUT",
        credentials: "same-origin",
        keepalive: true,
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify(collectPayload())
      }).catch(function () {});
    } catch (e) { /* page is leaving */ }
  });

  var observer = null;
  if (typeof MutationObserver !== "undefined") {
    observer = new MutationObserver(function () {
      if (!state.ready) return;
      refreshAnalysis();
      scheduleSave();
    });
    observer.observe(editor, { childList: true, subtree: true, characterData: true });
  }

  // ---- start --------------------------------------------------------------
  if (docLangSel) docLangSel.value = state.docLang;
  if (styleSel) styleSel.value = state.citationStyle;
  applyDocLang();
  initFocus();
  renderSources();
  refreshAnalysis();
  loadDraft();
})();
