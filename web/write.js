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
    footnoteSeq: 0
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
      refreshReferences();
      updateWordCount();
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
          refreshReferences();
          updateWordCount();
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
        refreshReferences();
        updateWordCount();
        state.lastSaved = JSON.stringify(collectPayload());
        state.dirty = false;
        if (result.data.exists) app.setAttribute("data-has-draft", "1");
        setStatus(result.data.exists ? (S.loaded || "") : (S.saved || ""), "saved");
      })
      .catch(function () {
        state.ready = true;
        refreshReferences();
        updateWordCount();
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

  // ---- word count and references ------------------------------------------
  function updateWordCount() {
    if (!wordEl) return;
    var text = editor.textContent || "";
    var count = 0;
    try {
      var words = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu);
      count = words ? words.length : 0;
    } catch (e) {
      count = text.split(/\s+/).filter(Boolean).length;
    }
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
          refreshReferences();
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

        var delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "write-btn write-btn-small write-btn-danger";
        delBtn.textContent = S.remove || "";
        delBtn.addEventListener("click", function () { removeSource(source.id); });

        actions.appendChild(pageLabel);
        actions.appendChild(citeBtn);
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
    renderSources();
    refreshReferences();
    updateWordCount();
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
    refreshReferences();
    updateWordCount();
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
      refreshReferences();
      updateWordCount();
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

  // ---- wiring -------------------------------------------------------------
  editor.addEventListener("input", function () {
    refreshReferences();
    updateWordCount();
    scheduleSave();
  });
  document.addEventListener("selectionchange", saveSelection);
  editor.addEventListener("keyup", saveSelection);
  editor.addEventListener("mouseup", saveSelection);

  if (titleInput) {
    titleInput.addEventListener("input", function () { scheduleSave(); });
  }
  if (docLangSel) {
    docLangSel.addEventListener("change", function () {
      state.docLang = M.LANGS.indexOf(docLangSel.value) !== -1 ? docLangSel.value : "ar";
      applyDocLang();
      refreshCitationTexts();
      renderSources();
      refreshReferences();
      scheduleSave();
    });
  }
  if (styleSel) {
    styleSel.addEventListener("change", function () {
      state.citationStyle = M.STYLES.indexOf(styleSel.value) !== -1 ? styleSel.value : "apa";
      refreshCitationTexts();
      renderSources();
      refreshReferences();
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
      renderSources();
      refreshReferences();
      scheduleSave();
      setSourceStatus(S.sourceAdded || "", "ok");
      if (titleInput) titleInput.focus();
    });
  }
  if (fetchDoiBtn) fetchDoiBtn.addEventListener("click", fetchCrossref);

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
      refreshReferences();
      updateWordCount();
      scheduleSave();
    });
    observer.observe(editor, { childList: true, subtree: true, characterData: true });
  }

  // ---- start --------------------------------------------------------------
  if (docLangSel) docLangSel.value = state.docLang;
  if (styleSel) styleSel.value = state.citationStyle;
  applyDocLang();
  renderSources();
  refreshReferences();
  updateWordCount();
  loadDraft();
})();
