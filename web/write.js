/* «محرّر البحث» / Research editor: DOM-only editor, source library, automatic
   references and private D1 autosave. No external library, no AI meter. */
(function () {
  "use strict";

  var configEl = document.getElementById("write-config");
  var app = document.getElementById("write-app");
  var editor = document.getElementById("write-editor");
  var M = window.SAL_WRITE;
  var P = window.SAL_WRITE_PAGES;
  var IM = window.SAL_WRITE_IMAGE;
  var TM = window.SAL_WRITE_TABLE;
  var RD = window.SAL_WRITE_READING;
  var PDFV = window.SAL_WRITE_PDF;
  var A = window.SAL_WRITE_ANALYSIS;
  var SN = window.SAL_WRITE_SNAPSHOTS;
  var OF = window.SAL_WRITE_OFFLINE;
  var SEM = window.SAL_WRITE_SEMANTIC;
  var GAP = window.SAL_WRITE_GAP;
  if (!configEl || !app || !editor || !M) return;

  var cfg = {};
  try { cfg = JSON.parse(configEl.textContent || "{}"); } catch (e) { cfg = {}; }
  var S = cfg.strings || {};
  var titleInput = document.getElementById("write-title");
  var docLangSel = document.getElementById("write-doclang");
  var styleSel = document.getElementById("write-style");
  var wordEl = document.getElementById("write-wordcount");
  var charEl = document.getElementById("write-charcount");
  var pageEl = document.getElementById("write-pagecount");
  var statusEl = document.getElementById("write-status");
  var fontSel = document.getElementById("write-font");
  var sizeSel = document.getElementById("write-size");
  var colorInput = document.getElementById("write-color");
  var bgInput = document.getElementById("write-bg");
  var lineSel = document.getElementById("write-line");
  var beforeInput = document.getElementById("write-before");
  var afterInput = document.getElementById("write-after");
  var imageInput = document.getElementById("write-image-input");
  var imagePanel = document.getElementById("write-image-panel");
  var imageWidthInput = document.getElementById("write-image-width");
  var imageUnitSel = document.getElementById("write-image-unit");
  var imageCaptionInput = document.getElementById("write-image-caption");
  var imageAltInput = document.getElementById("write-image-alt");
  var tablePanel = document.getElementById("write-table-panel");
  var tableRowsInput = document.getElementById("write-table-rows");
  var tableColsInput = document.getElementById("write-table-cols");
  var tableHeaderInput = document.getElementById("write-table-header");
  var tableInsertBtn = document.getElementById("write-table-insert");
  var tableTools = document.getElementById("write-table-tools");
  var tableHeaderColorInput = document.getElementById("write-table-header-color");
  var findPanel = document.getElementById("write-find-panel");
  var findInput = document.getElementById("write-find");
  var replaceInput = document.getElementById("write-replace");
  var replaceAllBtn = document.getElementById("write-replace-all");
  var findCloseBtn = document.getElementById("write-find-close");
  var findStatusEl = document.getElementById("write-find-status");
  var paperEl = document.querySelector(".write-paper");
  var refsList = document.getElementById("write-refs-list");
  var sourceForm = document.getElementById("write-source-form");
  var sourceList = document.getElementById("write-source-list");
  var sourcesEmpty = document.getElementById("write-sources-empty");
  var sourceStatus = document.getElementById("write-source-status");
  var readingForm = document.getElementById("write-reading-link-form");
  var readingUrlInput = document.getElementById("write-reading-url");
  var readingTitleInput = document.getElementById("write-reading-title");
  var readingList = document.getElementById("write-reading-list");
  var readingEmpty = document.getElementById("write-reading-empty");
  var readingStatusEl = document.getElementById("write-reading-status");
  var readingPdfBtn = document.getElementById("write-reading-add-pdf");
  var readingPdfInput = document.getElementById("write-reading-pdf-input");
  var pdfPanel = document.getElementById("write-pdf-panel");
  var pdfSourceEl = document.getElementById("write-pdf-source");
  var pdfStatusEl = document.getElementById("write-pdf-status");
  var pdfStage = document.getElementById("write-pdf-stage");
  var pdfCanvas = document.getElementById("write-pdf-canvas");
  var pdfText = document.getElementById("write-pdf-text");
  var pdfPrevBtn = document.getElementById("write-pdf-prev");
  var pdfNextBtn = document.getElementById("write-pdf-next");
  var pdfZoomOutBtn = document.getElementById("write-pdf-zoom-out");
  var pdfZoomInBtn = document.getElementById("write-pdf-zoom-in");
  var pdfZoomLabel = document.getElementById("write-pdf-zoomlabel");
  var pdfPageInfo = document.getElementById("write-pdf-pageinfo");
  var pdfQuoteBtn = document.getElementById("write-pdf-quote");
  var pdfCloseBtn = document.getElementById("write-pdf-close");
  var analysisPanel = document.getElementById("write-analysis-panel");
  var analysisTabs = document.querySelectorAll("[data-analysis-tab]");
  var analysisInsertBtn = document.getElementById("write-analysis-insert");
  var analysisStatusEl = document.getElementById("write-analysis-status");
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
  var snapshotForm = document.getElementById("write-snapshot-form");
  var snapshotNameInput = document.getElementById("write-snapshot-name");
  var snapshotList = document.getElementById("write-snapshot-list");
  var snapshotEmpty = document.getElementById("write-snapshot-empty");
  var snapshotStatusEl = document.getElementById("write-snapshot-status");
  var snapshotPreview = document.getElementById("write-snapshot-preview");
  var snapshotPreviewTitle = document.getElementById("write-snapshot-preview-title");
  var snapshotPreviewMeta = document.getElementById("write-snapshot-preview-meta");
  var snapshotPreviewBody = document.getElementById("write-snapshot-preview-body");
  var snapshotPreviewClose = document.getElementById("write-snapshot-preview-close");
  var snapshotCompareBtn = document.getElementById("write-snapshot-compare");
  var snapshotCompareBox = document.getElementById("write-snapshot-compare-box");
  var snapshotCompareSummary = document.getElementById("write-snapshot-compare-summary");
  var snapshotCompareEmpty = document.getElementById("write-snapshot-compare-empty");
  var snapshotCompareList = document.getElementById("write-snapshot-compare-list");
  var snapshotRestoreDialog = document.getElementById("write-snapshot-restore-dialog");
  var snapshotRestoreBody = document.getElementById("write-snapshot-restore-body");
  var snapshotRestoreCancel = document.getElementById("write-snapshot-restore-cancel");
  var snapshotRestoreConfirm = document.getElementById("write-snapshot-restore-confirm");
  var snapshotDeleteDialog = document.getElementById("write-snapshot-delete-dialog");
  var snapshotDeleteBody = document.getElementById("write-snapshot-delete-body");
  var snapshotDeleteCancel = document.getElementById("write-snapshot-delete-cancel");
  var snapshotDeleteConfirm = document.getElementById("write-snapshot-delete-confirm");
  var offlineBar = document.getElementById("write-offline-bar");
  var offlineStatusEl = document.getElementById("write-offline-status");
  var offlineQueueText = document.getElementById("write-offline-queue-text");
  var offlineConflictBox = document.getElementById("write-offline-conflict");
  var offlineConflictText = document.getElementById("write-offline-conflict-text");
  var offlineUseMineBtn = document.getElementById("write-offline-use-mine");
  var offlineUseServerBtn = document.getElementById("write-offline-use-server");
  var offlineClearBtn = document.getElementById("write-offline-clear");
  var offlineClearStatus = document.getElementById("write-offline-clear-status");
  var offlineClearDialog = document.getElementById("write-offline-clear-dialog");
  var offlineClearCancel = document.getElementById("write-offline-clear-cancel");
  var offlineClearConfirm = document.getElementById("write-offline-clear-confirm");
  var permissionBar = document.getElementById("write-permission-bar");
  var permissionTextEl = document.getElementById("write-permission-text");
  var sharedConflictBox = document.getElementById("write-shared-conflict");
  var sharedConflictText = document.getElementById("write-shared-conflict-text");
  var sharedConflictRefresh = document.getElementById("write-shared-conflict-refresh");
  var commentsEmpty = document.getElementById("write-comment-empty");
  var commentList = document.getElementById("write-comment-list");
  var commentCompose = document.getElementById("write-comment-compose");
  var commentReadonly = document.getElementById("write-comment-readonly");
  var commentQuoteInput = document.getElementById("write-comment-quote");
  var commentCaptureBtn = document.getElementById("write-comment-capture");
  var commentBodyInput = document.getElementById("write-comment-body");
  var commentAddBtn = document.getElementById("write-comment-add");
  var commentStatusEl = document.getElementById("write-comment-status");
  var shareForm = document.getElementById("write-share-form");
  var sharePermissionSel = document.getElementById("write-share-permission");
  var shareExpiryInput = document.getElementById("write-share-expiry");
  var shareCreateBtn = document.getElementById("write-share-create");
  var shareStatusEl = document.getElementById("write-share-status");
  var shareLinkBox = document.getElementById("write-share-link-box");
  var shareLinkInput = document.getElementById("write-share-link");
  var shareCopyBtn = document.getElementById("write-share-copy");
  var shareListEl = document.getElementById("write-share-list");
  var shareEmptyEl = document.getElementById("write-share-empty");
  var shareLogEl = document.getElementById("write-share-log");
  var shareLogEmptyEl = document.getElementById("write-share-log-empty");
  var semanticPanel = document.getElementById("write-semantic-panel");
  var semanticCloseBtn = document.getElementById("write-semantic-close");
  var semanticInput = document.getElementById("write-semantic-input");
  var semanticRunBtn = document.getElementById("write-semantic-run");
  var semanticPlaceSel = document.getElementById("write-semantic-place");
  var semanticLangSel = document.getElementById("write-semantic-lang");
  var semanticDateInput = document.getElementById("write-semantic-date");
  var semanticProgress = document.getElementById("write-semantic-progress");
  var semanticProgressBar = document.getElementById("write-semantic-progressbar");
  var semanticProgressText = document.getElementById("write-semantic-progress-text");
  var semanticRecent = document.getElementById("write-semantic-recent");
  var semanticRecentList = document.getElementById("write-semantic-recent-list");
  var semanticStatusEl = document.getElementById("write-semantic-status");
  var semanticResultsEl = document.getElementById("write-semantic-results");
  var semanticSuggestions = document.getElementById("write-semantic-suggestions");
  var semanticSuggestionList = document.getElementById("write-semantic-suggestion-list");
  var gapPanel = document.getElementById("write-gap-panel");
  var gapOpenBtn = document.getElementById("write-gap-open");
  var gapCloseBtn = document.getElementById("write-gap-close");
  var gapSummaryEl = document.getElementById("write-gap-summary");
  var gapListEl = document.getElementById("write-gap-list");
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
    focusLastPersistClock: 0,
    selectedFigureId: null,
    tableCell: null,
    imageUrls: {},
    pageLayout: null,
    pdfViewer: null,
    pdfSourceId: "",
    pdfSelection: null,
    pdfErrors: {},
    analysisTab: "swot",
    analyses: A ? A.emptyAnalyses() : null,
    snapshots: SN ? SN.emptySnapshots() : [],
    snapshotPreviewId: "",
    snapshotBusy: false,
    snapshotPendingRestore: "",
    snapshotPendingDelete: "",
    snapshotImageUrls: [],
    autoSignature: "",
    autoLastAt: 0,
    autoInterval: null,
    saveWaiters: [],
    online: navigator.onLine !== false,
    queued: false,
    syncing: false,
    conflict: null,
    serverUpdatedAt: "",
    syncRetryInterval: null,
    isShared: Boolean(cfg.isShared && cfg.shared && cfg.shared.token),
    shared: cfg.shared || null,
    permission: cfg.permission || "guest",
    canEdit: cfg.canEdit !== false,
    canComment: cfg.canComment === true,
    canExport: cfg.canExport === true,
    canShare: cfg.canShare === true,
    canDelete: cfg.canDelete === true,
    comments: [],
    commentQuote: "",
    commentAnchor: null,
    applyingRemote: false,
    sharedPollTimer: null,
    shareBusy: false,
    semanticIndex: null,
    semanticBuilding: false,
    semanticBuildTimer: null,
    semanticJob: 0,
    semanticResults: [],
    semanticActive: -1,
    semanticRecent: [],
    semanticLastFocus: null,
    gapResult: null,
    gapTimer: null,
    gapLastFocus: null
  };
  var IMG_DB = "sal-write-images-v1";
  var IMG_STORE = "images";
  var imageDbPromise = null;
  var PDF_DB = "sal-write-pdfs-v1";
  var PDF_STORE = "pdfs";
  var pdfDbPromise = null;
  var ANALYSIS_LOCAL_KEY = "sal-write-analyses-v1";
  var SNAP_DB = "sal-write-snapshots-v1";
  var SNAP_STORE = "snapshots";
  var SNAP_LOCAL_KEY = "sal-write-snapshots-v1";
  var SNAP_GUEST_ID = "guest";
  var snapDbPromise = null;
  var SEM_DB = "sal-write-semantic-v1";
  var SEM_STORE = "index";
  var SEM_RECENT_KEY = "sal-write-semantic-recent-v1";
  var semDbPromise = null;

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

  var BLOCK_TAGS = { P: 1, H1: 1, H2: 1, H3: 1, LI: 1, UL: 1, OL: 1, BLOCKQUOTE: 1, SECTION: 1, DIV: 1, FIGCAPTION: 1, TABLE: 1, THEAD: 1, TBODY: 1, TR: 1, TD: 1, TH: 1 };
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

  function serializableHtml() {
    var clone = editor.cloneNode(true);
    var imgs = clone.querySelectorAll("img");
    for (var i = 0; i < imgs.length; i++) {
      imgs[i].removeAttribute("src");
      imgs[i].removeAttribute("loading");
      imgs[i].removeAttribute("draggable");
    }
    var figs = clone.querySelectorAll("figure");
    for (var j = 0; j < figs.length; j++) {
      figs[j].removeAttribute("style");
      if (figs[j].className && figs[j].className !== "write-figure") figs[j].className = "write-figure";
      figs[j].removeAttribute("contenteditable");
      figs[j].removeAttribute("data-missing-text");
    }
    var tables = clone.querySelectorAll("table");
    for (var t = 0; t < tables.length; t++) {
      tables[t].removeAttribute("style");
      var cells = tables[t].querySelectorAll("th");
      for (var c = 0; c < cells.length; c++) cells[c].removeAttribute("style");
    }
    var styled = clone.querySelectorAll("[style]");
    for (var s = 0; s < styled.length; s++) styled[s].removeAttribute("style");
    var editable = clone.querySelectorAll("[contenteditable]");
    for (var e = 0; e < editable.length; e++) editable[e].removeAttribute("contenteditable");
    return clone.innerHTML;
  }

  function collectPayload() {
    return {
      title: (titleInput && titleInput.value ? titleInput.value : "").trim().slice(0, 200),
      docLang: state.docLang,
      citationStyle: state.citationStyle,
      html: serializableHtml(),
      sources: state.sources,
      analyses: state.analyses,
      snapshots: state.snapshots
    };
  }

  // ---- autosave (server + local offline queue) -----------------------------
  function scheduleSave() {
    if (!state.ready) return;
    if (state.applyingRemote) return;
    if (state.isShared && !state.canEdit) return;
    if (SEM) scheduleSemanticIndex(900);
    if (GAP) scheduleGapScan(700);
    if (!state.signedIn) {
      if (state.timer) clearTimeout(state.timer);
      state.timer = setTimeout(function () {
        state.timer = null;
        if (!state.ready) return;
        var ok = persistGuestDraft(collectPayload());
        if (!ok) setStatus(S.offlineSaveFailed || S.saveError || "", "error");
        else setStatus(state.online ? (S.guestStatus || "") : (S.offlineStatusOffline || S.guestStatus || ""), state.online ? "guest" : "offline");
        updateOfflineUi();
      }, 500);
      return;
    }
    state.dirty = true;
    setStatus(state.online ? (S.unsaved || "") : (S.offlineStatusOffline || ""), state.online ? "dirty" : "offline");
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(function () {
      state.timer = null;
      saveNow();
    }, 800);
  }

  function resolveSaveWaiters(ok) {
    var waiters = state.saveWaiters || [];
    state.saveWaiters = [];
    for (var i = 0; i < waiters.length; i++) {
      try { waiters[i](ok); } catch (e) { /* ignore */ }
    }
  }

  function saveNow() {
    if (state.isShared) return saveSharedNow();
    if (!state.signedIn) {
      if (state.ready) persistGuestDraft(collectPayload());
      setStatus(state.online ? (S.guestStatus || "") : (S.offlineStatusOffline || S.guestStatus || ""), state.online ? "guest" : "offline");
      updateOfflineUi();
      return Promise.resolve(true);
    }
    if (state.conflict) {
      var conflictPayload = collectPayload();
      var queuedConflict = queueLocalDraftPayload(conflictPayload, { baseUpdatedAt: state.serverUpdatedAt, conflict: true, conflictInfo: state.conflict });
      state.lastSaved = JSON.stringify(conflictPayload);
      state.dirty = false;
      updateOfflineUi();
      resolveSaveWaiters(queuedConflict);
      return Promise.resolve(queuedConflict);
    }
    if (state.saving) {
      state.pending = true;
      return new Promise(function (resolve) { state.saveWaiters.push(resolve); });
    }
    var payload = collectPayload();
    var json = JSON.stringify(payload);
    if (json === state.lastSaved && !state.queued) {
      state.dirty = false;
      setStatus(S.saved || "", "saved");
      resolveSaveWaiters(true);
      return Promise.resolve(true);
    }
    if (!state.online || navigator.onLine === false) {
      var okOffline = queueLocalDraftPayload(payload, { baseUpdatedAt: state.serverUpdatedAt, conflict: false });
      if (!okOffline) {
        setStatus(S.offlineSaveFailed || S.saveError || "", "error");
        resolveSaveWaiters(false);
        return Promise.resolve(false);
      }
      state.lastSaved = json;
      state.dirty = false;
      setStatus(S.offlineStatusOffline || "", "offline");
      updateOfflineUi();
      resolveSaveWaiters(true);
      return Promise.resolve(true);
    }
    if (state.queued) {
      var queuedOk = queueLocalDraftPayload(payload, { baseUpdatedAt: state.serverUpdatedAt, conflict: false });
      if (!queuedOk) {
        setStatus(S.offlineSaveFailed || S.saveError || "", "error");
        resolveSaveWaiters(false);
        return Promise.resolve(false);
      }
      state.lastSaved = json;
      state.dirty = false;
      return syncQueuedDraft().then(function (ok) { resolveSaveWaiters(ok); return ok; });
    }
    state.saving = true;
    state.pending = false;
    setStatus(S.saving || "", "saving");
    return putDraftPayload(payload).then(function (result) {
      state.saving = false;
      if (result.res.status === 401) {
        state.signedIn = false;
        app.setAttribute("data-signed-in", "0");
        setStatus(S.sessionExpired || "", "error");
        resolveSaveWaiters(false);
        return false;
      }
      if (!result.res.ok) {
        var code = result.data && result.data.error && result.data.error.code;
        setStatus(code === "draft_too_large" ? (S.limitError || "") : (S.saveError || ""), "error");
        if (SN && typeof code === "string" && code.indexOf("snapshot_") === 0) {
          setSnapshotStatus(code === "snapshot_limit_named" ? (S.snapshotLimitNamed || "") : (S.snapshotTooLarge || ""), "error");
        }
        resolveSaveWaiters(false);
        return false;
      }
      state.online = true;
      state.serverUpdatedAt = result.data && result.data.updated_at ? result.data.updated_at : state.serverUpdatedAt;
      state.lastSaved = json;
      state.dirty = false;
      state.queued = false;
      state.conflict = null;
      writeLocalRecord(payload, { pending: false, baseUpdatedAt: state.serverUpdatedAt });
      setStatus(S.saved || "", "saved");
      if (result.data && result.data.updated_at) app.setAttribute("data-saved-at", result.data.updated_at);
      updateOfflineUi();
      if (state.pending) {
        state.pending = false;
        saveNow().then(function (ok) { resolveSaveWaiters(ok); });
        return true;
      }
      resolveSaveWaiters(true);
      return true;
    }).catch(function () {
      state.saving = false;
      state.online = false;
      var okQueue = queueLocalDraftPayload(payload, { baseUpdatedAt: state.serverUpdatedAt, conflict: false });
      if (okQueue) {
        state.lastSaved = json;
        state.dirty = false;
        setStatus(S.offlineStatusOffline || "", "offline");
      } else {
        setStatus(S.offlineSaveFailed || S.saveError || "", "error");
      }
      updateOfflineUi();
      resolveSaveWaiters(okQueue);
      return okQueue;
    });
  }

  function loadDraft() {
    state.online = navigator.onLine !== false;
    if (state.isShared) { loadSharedDraft(); return; }
    if (!state.signedIn) {
      var rec = readLocalRecord();
      var local = rec && rec.draft ? rec.draft : null;
      if (local) {
        applyDraftContent(local, false);
        if (A) {
          var localAnalyses = loadLocalAnalyses();
          if (localAnalyses) {
            state.analyses = A.ensureFishboneBranches(localAnalyses);
            renderAnalysisPanel();
            refreshAnalysis();
          }
        }
        state.lastSaved = JSON.stringify(collectPayload());
        state.dirty = false;
        state.queued = false;
        state.conflict = null;
        setStatus(state.online ? (S.guestStatus || "") : (S.offlineStatusOffline || S.guestStatus || ""), state.online ? "guest" : "offline");
      } else {
        if (A) state.analyses = loadLocalAnalyses() || A.ensureFishboneBranches(A.emptyAnalyses());
        applyDocLang();
        renderSources();
        renderAnalysisPanel();
        state.ready = true;
        refreshAnalysis();
        setStatus(state.online ? (S.guestStatus || "") : (S.offlineStatusOffline || S.guestStatus || ""), state.online ? "guest" : "offline");
      }
      updateOfflineUi();
      if (SN) {
        loadGuestSnapshots().then(function (list) {
          var fromLocal = rec && rec.draft && Array.isArray(rec.draft.snapshots) ? rec.draft.snapshots : [];
          var source = list && list.length ? list : fromLocal;
          state.snapshots = SN.normalizeSnapshots(source || []);
          renderSnapshots();
          state.autoSignature = SN.signature(currentDraftContent());
          state.autoLastAt = Date.now();
        });
      }
      return;
    }
    if (!state.online) { loadLocalDraftFallback(); return; }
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
        state.online = true;
        var rec = readLocalRecord();
        var serverDraft = result.data.draft;
        state.serverUpdatedAt = result.data.updated_at || "";
        applyDraftContent(serverDraft, true);
        if (!result.data.exists) {
          // The API returns an empty Arabic draft when no draft exists yet;
          // keep the editor page language for a brand new draft.
          state.docLang = M.LANGS.indexOf(cfg.docLang) !== -1 ? cfg.docLang : "ar";
          state.citationStyle = "apa";
          if (docLangSel) docLangSel.value = state.docLang;
          if (styleSel) styleSel.value = state.citationStyle;
          applyDocLang();
          renderSources();
          renderAnalysisPanel();
          renderSnapshots();
          refreshAnalysis();
        }
        state.lastSaved = JSON.stringify(collectPayload());
        state.dirty = false;
        if (result.data.exists) app.setAttribute("data-has-draft", "1");
        if (rec && rec.pending && rec.draft) {
          // Show the user's queued offline work, then sync it or detect a conflict.
          applyDraftContent(rec.draft, true);
          state.serverUpdatedAt = rec.baseUpdatedAt || state.serverUpdatedAt;
          state.queued = true;
          state.conflict = null;
          state.lastSaved = JSON.stringify(collectPayload());
          state.dirty = false;
          renderSnapshots();
          updateOfflineUi();
          setStatus(S.offlineStatusSyncing || "", "saving");
          syncQueuedDraft(result.data);
        } else {
          state.queued = false;
          state.conflict = null;
          writeLocalRecord(collectPayload(), { pending: false, baseUpdatedAt: state.serverUpdatedAt });
          updateOfflineUi();
          setStatus(result.data.exists ? (S.loaded || "") : (S.saved || ""), "saved");
        }
      })
      .catch(function () {
        loadLocalDraftFallback();
      });
  }

  function loadLocalDraftFallback() {
    state.online = false;
    var rec = readLocalRecord();
    if (rec && rec.draft) {
      applyDraftContent(rec.draft, true);
      state.serverUpdatedAt = rec.baseUpdatedAt || "";
      state.queued = rec.pending === true;
      state.conflict = null;
      state.lastSaved = JSON.stringify(rec.draft);
      state.dirty = false;
      if (SN) {
        state.snapshots = SN.normalizeSnapshots(rec.draft.snapshots || []);
        renderSnapshots();
      }
      setStatus(S.offlineStatusOffline || "", "offline");
    } else {
      state.ready = true;
      applyDocLang();
      renderSources();
      renderAnalysisPanel();
      renderSnapshots();
      refreshAnalysis();
      setStatus(S.offlineStatusOffline || "", "offline");
    }
    updateOfflineUi();
  }

  // ---- client-side sanitizer (defense in depth; the worker sanitizes too) --
  var ALLOWED_TAGS = {
    H1: 1, H2: 1, H3: 1, P: 1, BR: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1, DIV: 1, HR: 1,
    STRONG: 1, EM: 1, B: 1, I: 1, U: 1, S: 1, STRIKE: 1, SUB: 1, MARK: 1, SUP: 1,
    A: 1, SPAN: 1, SECTION: 1, FIGURE: 1, FIGCAPTION: 1, IMG: 1,
    TABLE: 1, THEAD: 1, TBODY: 1, TFOOT: 1, TR: 1, TH: 1, TD: 1
  };
  var BLOCK_ATTR_TAGS = { P: 1, H1: 1, H2: 1, H3: 1, LI: 1, BLOCKQUOTE: 1, DIV: 1, FIGCAPTION: 1 };
  var IMG_ID_RE = /^img-[A-Za-z0-9_-]{4,40}$/;
  var HEX_RE = /^#[0-9a-fA-F]{6}$/;
  var FONT_RE = /^(Arial|Simplified Arabic|Calibri|Times New Roman)$/;

  function copyBlockAttrs(el, node) {
    var align = node.getAttribute("data-align") || "";
    if (["left", "center", "right", "justify"].indexOf(align) !== -1) el.setAttribute("data-align", align);
    var dir = node.getAttribute("data-dir") || "";
    if (dir === "rtl" || dir === "ltr") el.setAttribute("data-dir", dir);
    var line = node.getAttribute("data-line") || "";
    if (["1", "1.5", "2"].indexOf(line) !== -1) el.setAttribute("data-line", line);
    var before = Number(node.getAttribute("data-before"));
    if (Number.isFinite(before) && before > 0 && before <= 144) el.setAttribute("data-before", String(Math.round(before)));
    var after = Number(node.getAttribute("data-after"));
    if (Number.isFinite(after) && after > 0 && after <= 144) el.setAttribute("data-after", String(Math.round(after)));
  }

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
        var href = (node.getAttribute("href") || "").trim();
        var safe = M.safeHttp(href) || (/^#(?:[A-Za-z][A-Za-z0-9_-]{0,60})?$/.test(href) ? href : "");
        if (!safe && /^\/(?!\/)[^\s"'<>]{0,300}$/.test(href)) safe = href;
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
      } else if (tag === "SPAN") {
        var fmtCount = 0;
        var font = node.getAttribute("data-font") || "";
        if (FONT_RE.test(font)) { el.setAttribute("data-font", font); fmtCount += 1; }
        var size = Number(node.getAttribute("data-size"));
        if (Number.isFinite(size) && size >= 10 && size <= 24) { el.setAttribute("data-size", String(Math.round(size))); fmtCount += 1; }
        var color = node.getAttribute("data-color") || "";
        if (HEX_RE.test(color)) { el.setAttribute("data-color", color.toLowerCase()); fmtCount += 1; }
        var bg = node.getAttribute("data-bg") || "";
        if (HEX_RE.test(bg)) { el.setAttribute("data-bg", bg.toLowerCase()); fmtCount += 1; }
        if (node.getAttribute("data-underline") === "1") { el.setAttribute("data-underline", "1"); fmtCount += 1; }
        if (node.getAttribute("data-strike") === "1") { el.setAttribute("data-strike", "1"); fmtCount += 1; }
        var valign = node.getAttribute("data-valign") || "";
        if (valign === "sup" || valign === "sub") { el.setAttribute("data-valign", valign); fmtCount += 1; }
        if (fmtCount > 0) el.className = "w-fmt";
      } else if (tag === "SUP" && node.classList.contains("w-fn-ref")) {
        el.className = "w-fn-ref";
        var fn = node.getAttribute("data-fn") || "";
        if (/^\d{1,3}$/.test(fn)) el.setAttribute("data-fn", fn);
      } else if (tag === "SECTION" && node.classList.contains("w-footnotes")) {
        el.className = "w-footnotes";
        el.setAttribute("data-w-footnotes", "");
      } else if (tag === "OL") {
        if (node.hasAttribute("data-w-fn-list")) el.setAttribute("data-w-fn-list", "");
        var start = Number(node.getAttribute("start"));
        if (Number.isFinite(start) && start > 1 && start <= 1000) el.setAttribute("start", String(Math.round(start)));
      } else if (tag === "LI") {
        var id = node.getAttribute("id") || "";
        if (/^w-fn-\d{1,3}$/.test(id)) el.setAttribute("id", id);
        copyBlockAttrs(el, node);
      } else if (tag === "DIV") {
        if (node.classList.contains("write-page-break") || node.getAttribute("data-page-break") === "1") {
          el.className = "write-page-break";
          el.setAttribute("data-page-break", "1");
          el.setAttribute("contenteditable", "false");
        } else {
          copyBlockAttrs(el, node);
        }
      } else if (BLOCK_ATTR_TAGS[tag]) {
        copyBlockAttrs(el, node);
      } else if (tag === "FIGURE") {
        var figId = node.getAttribute("data-image-id") || "";
        if (IMG_ID_RE.test(figId)) {
          el.className = "write-figure";
          el.setAttribute("data-image-id", figId);
          var align = node.getAttribute("data-align") || "";
          if (["left", "center", "right"].indexOf(align) !== -1) el.setAttribute("data-align", align);
          var unit = node.getAttribute("data-width-unit") === "px" ? "px" : "pct";
          el.setAttribute("data-width-unit", unit);
          var width = Number(node.getAttribute("data-width"));
          if (!Number.isFinite(width)) width = unit === "px" ? 400 : 100;
          width = unit === "px" ? Math.min(1400, Math.max(40, width)) : Math.min(100, Math.max(10, width));
          el.setAttribute("data-width", String(Math.round(width)));
        }
      } else if (tag === "IMG") {
        var imgId = node.getAttribute("data-image-id") || "";
        if (IMG_ID_RE.test(imgId)) {
          el.setAttribute("data-image-id", imgId);
          el.setAttribute("alt", (node.getAttribute("alt") || "").slice(0, 500));
        }
      } else if (tag === "TABLE") {
        el.className = "write-table";
        el.setAttribute("data-border", node.getAttribute("data-border") === "0" ? "0" : "1");
        var hbg = node.getAttribute("data-header-bg") || "";
        if (HEX_RE.test(hbg)) el.setAttribute("data-header-bg", hbg.toLowerCase());
        var tdir = node.getAttribute("data-dir") || "";
        if (tdir === "rtl" || tdir === "ltr") el.setAttribute("data-dir", tdir);
        var tanalysis = node.getAttribute("data-analysis") || "";
        if (["swot", "fishbone", "scamper"].indexOf(tanalysis) !== -1) el.setAttribute("data-analysis", tanalysis);
      } else if (tag === "TD" || tag === "TH") {
        var colspan = Number(node.getAttribute("colspan"));
        if (Number.isFinite(colspan) && colspan > 1 && colspan <= 12) el.setAttribute("colspan", String(Math.round(colspan)));
        var calign = node.getAttribute("data-align") || "";
        if (["left", "center", "right", "justify"].indexOf(calign) !== -1) el.setAttribute("data-align", calign);
        var cdir = node.getAttribute("data-dir") || "";
        if (cdir === "rtl" || cdir === "ltr") el.setAttribute("data-dir", cdir);
        var cbg = node.getAttribute("data-bg") || "";
        if (HEX_RE.test(cbg)) el.setAttribute("data-bg", cbg.toLowerCase());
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
    if (RD && typeof RD.normalizeSource === "function") return RD.normalizeSource(raw, [], idGen);
    var made = M.makeSource({
      id: raw.id, authors: raw.authors, year: raw.year, title: raw.title,
      publisher: raw.publisher, page: raw.page, url: raw.url, doi: raw.doi
    }, [], idGen);
    if (!made.ok) return null;
    var src = made.source;
    src.kind = raw.kind === "pdf" || raw.kind === "link" ? raw.kind : "manual";
    src.read = raw.read === true;
    src.pdfId = src.kind === "pdf" ? String(raw.pdfId || "") : "";
    src.pdfName = src.kind === "pdf" ? String(raw.pdfName || "").slice(0, 200) : "";
    return src;
  }

  // ---- word count, page layout, references and citation report ------------
  function pageBlocks() {
    var out = [];
    var kids = editor.children;
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      if (el.classList && el.classList.contains("write-page-break")) {
        out.push({ "break": true, height: 0 });
        continue;
      }
      var rect = el.getBoundingClientRect();
      var cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
      var mt = cs ? parseFloat(cs.marginTop) || 0 : 0;
      var mb = cs ? parseFloat(cs.marginBottom) || 0 : 0;
      out.push({ height: rect.height + mt + mb });
    }
    return out;
  }

  function cursorPage(layoutResult) {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return 1;
    var node = sel.anchorNode;
    if (!node || !editor.contains(node)) return 1;
    var top = node.nodeType === 1 ? node : node.parentElement;
    while (top && top.parentElement !== editor) top = top.parentElement;
    if (!top) return 1;
    var idx = Array.prototype.indexOf.call(editor.children, top);
    if (idx === -1) return 1;
    if (top.classList && top.classList.contains("write-page-break")) {
      return layoutResult.starts[idx] || 1;
    }
    var range = sel.getRangeAt(0);
    var rect = range.getBoundingClientRect();
    var blockRect = top.getBoundingClientRect();
    var localTop = rect && rect.height > 0 ? rect.top - blockRect.top : 0;
    if (!(localTop >= 0)) localTop = 0;
    return P.pageAtOffset(layoutResult, idx, localTop, P.CONTENT_HEIGHT_PX);
  }

  function updatePagination(words, chars) {
    var layoutResult = P ? P.layout(pageBlocks(), P.CONTENT_HEIGHT_PX) : { pages: 1, starts: [] };
    state.pageLayout = layoutResult;
    var page = P ? cursorPage(layoutResult) : 1;
    var summary = { words: words, chars: chars, page: page, pages: layoutResult.pages };
    if (pageEl) {
      pageEl.textContent = P ? P.formatPageStatus(summary, { pageOf: S.pageOf || "Page {p} of {n}" }) : String(page);
    }
    return summary;
  }

  function updateWordCount() {
    var text = researchText(editor);
    var count = M.countWordsText(text);
    var chars = P ? P.countChars(text) : text.replace(/\s+/g, "").length;
    if (wordEl) wordEl.textContent = count + " " + (S.words || "");
    if (charEl) charEl.textContent = chars + " " + (S.chars || "");
    updatePagination(count, chars);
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
    hydrateImages();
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
    hydrateImages();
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
    if (GAP) scheduleGapScan(800);
    if (!sourceList) { renderReadingList(); return; }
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
    renderReadingList();
  }

  function removeSource(id) {
    var removedSource = sourceById(id);
    state.sources = state.sources.filter(function (s) { return s.id !== id; });
    if (removedSource && removedSource.kind === "pdf" && removedSource.pdfId) {
      if (state.pdfSourceId === id) closePdfPanel();
      delete state.pdfErrors[id];
      var stillUsed = state.sources.some(function (s) { return s && s.pdfId === removedSource.pdfId; });
      if (!stillUsed) deletePdfBlob(removedSource.pdfId).catch(function () {});
    } else {
      delete state.pdfErrors[id];
    }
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

  // ---- reading list + local PDF reader (IndexedDB only, never uploaded) ---
  function setReadingStatus(text, kind) {
    if (!readingStatusEl) return;
    readingStatusEl.textContent = text || "";
    readingStatusEl.setAttribute("data-kind", kind || "");
  }
  function setPdfStatus(text, kind) {
    if (!pdfStatusEl) return;
    pdfStatusEl.textContent = text || "";
    pdfStatusEl.setAttribute("data-kind", kind || "");
  }
  function openPdfDb() {
    if (pdfDbPromise) return pdfDbPromise;
    pdfDbPromise = new Promise(function (resolve, reject) {
      try {
        if (!window.indexedDB) { reject(new Error("no_indexeddb")); return; }
        var req = window.indexedDB.open(PDF_DB, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(PDF_STORE)) db.createObjectStore(PDF_STORE, { keyPath: "id" });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error("pdf_db_open")); };
      } catch (e) { reject(e); }
    }).catch(function (error) { pdfDbPromise = null; throw error; });
    return pdfDbPromise;
  }
  function putPdfBlob(id, blob, name) {
    return openPdfDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(PDF_STORE, "readwrite");
        tx.objectStore(PDF_STORE).put({ id: id, blob: blob, name: String(name || "").slice(0, 200), savedAt: Date.now() });
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error("pdf_db_put")); };
        tx.onabort = function () { reject(tx.error || new Error("pdf_db_abort")); };
      });
    });
  }
  function getPdfBlob(id) {
    return openPdfDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(PDF_STORE, "readonly");
        var req = tx.objectStore(PDF_STORE).get(id);
        req.onsuccess = function () {
          var record = req.result;
          resolve(record && record.blob ? record.blob : null);
        };
        req.onerror = function () { reject(req.error || new Error("pdf_db_get")); };
      });
    });
  }
  function deletePdfBlob(id) {
    return openPdfDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(PDF_STORE, "readwrite");
        tx.objectStore(PDF_STORE).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error("pdf_db_delete")); };
      });
    });
  }

  function renderReadingList() {
    if (!readingList) return;
    var items = RD ? RD.readingSources(state.sources) : [];
    readingList.innerHTML = "";
    if (readingEmpty) readingEmpty.hidden = items.length > 0;
    for (var i = 0; i < items.length; i++) {
      (function (source) {
        var li = document.createElement("li");
        li.className = "write-reading-item";
        li.setAttribute("data-source-id", source.id);
        li.setAttribute("data-kind", source.kind);
        li.setAttribute("data-read", source.read ? "1" : "0");

        var head = document.createElement("div");
        head.className = "write-reading-item-head";
        var title = document.createElement("strong");
        title.className = "write-reading-item-title";
        title.setAttribute("dir", "auto");
        title.textContent = source.title || source.pdfName || source.url || (S.unknownSource || "");
        var badge = document.createElement("span");
        badge.className = "write-reading-badge";
        badge.textContent = source.kind === "pdf" ? (S.readingBadgePdf || "PDF") : (S.readingBadgeLink || "Link");
        head.appendChild(title);
        head.appendChild(badge);

        var errorKind = state.pdfErrors[source.id] || "";
        if (errorKind) {
          var err = document.createElement("span");
          err.className = "write-reading-unreadable";
          err.textContent = S.readingUnreadable || "";
          head.appendChild(err);
        }

        var actions = document.createElement("div");
        actions.className = "write-reading-actions";
        if (source.kind === "pdf") {
          var openBtn = document.createElement("button");
          openBtn.type = "button";
          openBtn.className = "write-btn write-btn-small";
          openBtn.textContent = S.readingOpenPdf || "";
          openBtn.addEventListener("click", function () { openPdfSource(source.id); });
          actions.appendChild(openBtn);
        } else if (source.url) {
          var link = document.createElement("a");
          link.className = "write-btn write-btn-small";
          link.href = source.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = S.readingOpenLink || "";
          actions.appendChild(link);
        }
        var readBtn = document.createElement("button");
        readBtn.type = "button";
        readBtn.className = "write-btn write-btn-small write-read-toggle";
        readBtn.setAttribute("aria-pressed", source.read ? "true" : "false");
        readBtn.setAttribute("aria-label", source.read ? (S.readingMarkUnreadLabel || "") : (S.readingMarkReadLabel || ""));
        readBtn.textContent = source.read ? (S.readingMarkRead || "") : (S.readingMarkUnread || "");
        readBtn.addEventListener("click", function () {
          state.sources = state.sources.map(function (s) { return s && s.id === source.id ? RD.toggleRead(s) : s; });
          renderSources();
          refreshAnalysis();
          scheduleSave();
        });
        var delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "write-btn write-btn-small write-btn-danger";
        delBtn.textContent = S.remove || "";
        delBtn.addEventListener("click", function () { removeSource(source.id); });
        actions.appendChild(readBtn);
        actions.appendChild(delBtn);
        li.appendChild(head);
        li.appendChild(actions);
        readingList.appendChild(li);
      })(items[i]);
    }
  }

  function handleReadingPdfFile(file) {
    if (!RD) return;
    var valid = RD.validatePdfFile(file);
    if (!valid.ok) {
      setReadingStatus(valid.code === "too_large" ? (S.readingPdfTooLarge || "") : valid.code === "empty" ? (S.readingPdfEmpty || "") : (S.readingPdfType || ""), "error");
      return;
    }
    var pdfId = "pdf-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var existingIds = state.sources.map(function (s) { return s.id; });
    var made = RD.makeReadingSource({
      kind: "pdf", pdfId: pdfId, pdfName: file.name,
      title: String(file.name || "").replace(/\.pdf$/i, ""), read: false
    }, existingIds, idGen);
    if (!made.ok) { setReadingStatus(S.readingPdfLoadError || "", "error"); return; }
    setReadingStatus(S.pdfLoading || "", "");
    putPdfBlob(pdfId, file, file.name).then(function () {
      state.sources.push(made.source);
      renderSources();
      refreshAnalysis();
      scheduleSave();
      setReadingStatus(S.readingAddedPdf || "", "ok");
      openPdfSource(made.source.id);
    }).catch(function () {
      setReadingStatus(S.readingPdfLoadError || "", "error");
    });
  }

  function ensurePdfViewer() {
    if (!PDFV || !RD) return null;
    if (state.pdfViewer) return state.pdfViewer;
    if (!pdfCanvas || !pdfText || !pdfStage) return null;
    state.pdfViewer = PDFV.createViewer({
      canvas: pdfCanvas,
      textLayer: pdfText,
      stage: pdfStage,
      onPage: function (info) {
        if (pdfPageInfo) pdfPageInfo.textContent = (S.pdfPageOf || "{p} / {n}").replace("{p}", String(info.page)).replace("{n}", String(info.pages));
        if (pdfZoomLabel) pdfZoomLabel.textContent = info.zoom + "%";
        if (pdfPrevBtn) pdfPrevBtn.disabled = info.page <= 1;
        if (pdfNextBtn) pdfNextBtn.disabled = info.page >= info.pages;
      },
      onSelection: function (sel) {
        state.pdfSelection = sel && state.pdfSourceId ? { text: sel.text, page: sel.page, sourceId: state.pdfSourceId } : null;
        if (pdfQuoteBtn) pdfQuoteBtn.disabled = !state.pdfSelection;
      },
      onStatus: function (status) {
        if (status === "loading") setPdfStatus(S.pdfLoading || "", "");
        else if (status === "ready") setPdfStatus(S.pdfReady || "", "ok");
      }
    });
    if (typeof window.ResizeObserver !== "undefined" && !state.pdfResizeObserver) {
      var refitTimer = null;
      state.pdfResizeObserver = new window.ResizeObserver(function () {
        if (refitTimer) clearTimeout(refitTimer);
        refitTimer = setTimeout(function () {
          if (!state.pdfSourceId || !state.pdfViewer || state.pdfViewer.getPages() < 1) return;
          try {
            var pending = state.pdfViewer.refit();
            if (pending && typeof pending.catch === "function") pending.catch(function () {});
          } catch (e) { /* page not ready */ }
        }, 140);
      });
      state.pdfResizeObserver.observe(pdfStage);
    }
    return state.pdfViewer;
  }

  function closePdfPanel() {
    state.pdfSourceId = "";
    state.pdfSelection = null;
    if (state.pdfViewer) { try { state.pdfViewer.destroy(); } catch (e) { /* ignore */ } }
    if (pdfPanel) pdfPanel.hidden = true;
    if (pdfQuoteBtn) pdfQuoteBtn.disabled = true;
    if (pdfStatusEl) pdfStatusEl.textContent = "";
  }

  function pdfErrorMessage(kind) {
    if (kind === "encrypted") return S.pdfStatusEncrypted || "";
    if (kind === "missing") return S.pdfStatusMissing || "";
    if (kind === "corrupt") return S.pdfStatusCorrupt || "";
    return S.pdfStatusError || "";
  }

  function openPdfSource(id) {
    var source = sourceById(id);
    if (!source || source.kind !== "pdf") return;
    var viewer = ensurePdfViewer();
    if (!viewer || !RD) { setReadingStatus((!state.online || navigator.onLine === false) ? (S.offlinePdfOffline || S.readingPdfLoadError || "") : (S.readingPdfLoadError || ""), "error"); return; }
    state.pdfSourceId = source.id;
    state.pdfSelection = null;
    delete state.pdfErrors[source.id];
    if (pdfQuoteBtn) pdfQuoteBtn.disabled = true;
    if (pdfPanel) pdfPanel.hidden = false;
    if (pdfSourceEl) pdfSourceEl.textContent = (S.pdfSourceLabel || "") + ": " + (source.title || source.pdfName || "");
    if (pdfPageInfo) pdfPageInfo.textContent = "…";
    setPdfStatus(S.pdfLoading || "", "");
    try { if (pdfPanel && pdfPanel.scrollIntoView) pdfPanel.scrollIntoView({ block: "nearest" }); } catch (e) { /* older browsers */ }
    getPdfBlob(source.pdfId).then(function (blob) {
      if (!blob) {
        var missing = new Error("missing_pdf");
        missing.code = "missing_pdf";
        throw missing;
      }
      return viewer.open(blob);
    }).then(function () {
      if (state.pdfSourceId !== source.id) return;
      state.pdfErrors[source.id] = "";
      renderReadingList();
      setPdfStatus(S.pdfReady || "", "ok");
    }).catch(function (error) {
      if (state.pdfSourceId !== source.id) return;
      var kind = RD.classifyPdfError(error);
      state.pdfErrors[source.id] = kind;
      var offlineNow = !state.online || navigator.onLine === false;
      var msg = (offlineNow && kind !== "encrypted" && kind !== "corrupt") ? (S.offlinePdfOffline || pdfErrorMessage(kind)) : pdfErrorMessage(kind);
      setPdfStatus(msg, "error");
      setReadingStatus(msg, "error");
      if (pdfPageInfo) pdfPageInfo.textContent = "—";
      renderReadingList();
    });
  }

  function pdfStep(fn) {
    var viewer = state.pdfViewer;
    if (!viewer || !state.pdfSourceId) return;
    var source = sourceById(state.pdfSourceId);
    setPdfStatus(S.pdfLoading || "", "");
    Promise.resolve().then(function () { return fn(viewer); }).then(function () {
      if (state.pdfSourceId) setPdfStatus(S.pdfReady || "", "ok");
    }).catch(function (error) {
      if (!state.pdfSourceId) return;
      var kind = RD ? RD.classifyPdfError(error) : "corrupt";
      if (kind === "missing" || kind === "encrypted") {
        var msg = pdfErrorMessage(kind);
        setPdfStatus(msg, "error");
        if (source) { state.pdfErrors[source.id] = kind; renderReadingList(); }
      } else {
        setPdfStatus(S.pdfStatusError || "", "error");
      }
    });
  }

  function insertPdfQuote() {
    if (!RD) return;
    var selection = state.pdfSelection;
    if (!selection || !selection.text) { setPdfStatus(S.pdfQuoteEmpty || "", "error"); return; }
    var source = sourceById(selection.sourceId);
    if (!source) { setPdfStatus(S.pdfQuoteEmpty || "", "error"); return; }
    var quoteId = "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var built = RD.buildQuoteHtml({
      source: source, text: selection.text, page: selection.page,
      style: state.citationStyle, lang: state.docLang, quoteId: quoteId
    });
    if (!built.ok) { setPdfStatus(S.pdfQuoteEmpty || "", "error"); return; }
    var wrap = document.createElement("div");
    wrap.innerHTML = built.html;
    var node = wrap.firstElementChild;
    if (!node) { setPdfStatus(S.pdfQuoteEmpty || "", "error"); return; }
    editor.appendChild(node);
    notifyEditorChanged();
    setPdfStatus(S.pdfQuoteInserted || "", "ok");
    try { node.scrollIntoView({ block: "center" }); } catch (e) { /* older browsers */ }
  }

  function initReadingUi() {
    if (readingForm) {
      readingForm.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!RD) return;
        var existingIds = state.sources.map(function (s) { return s.id; });
        var made = RD.makeReadingSource({
          kind: "link",
          url: readingUrlInput ? readingUrlInput.value : "",
          title: readingTitleInput ? readingTitleInput.value : "",
          read: false
        }, existingIds, idGen);
        if (!made.ok) {
          setReadingStatus(made.code === "bad_url" ? (S.promptLink || S.readingBadLink || "") : (S.readingBadLink || S.promptLink || ""), "error");
          return;
        }
        state.sources.push(made.source);
        if (readingUrlInput) readingUrlInput.value = "";
        if (readingTitleInput) readingTitleInput.value = "";
        renderSources();
        refreshAnalysis();
        scheduleSave();
        setReadingStatus(S.readingAddedLink || "", "ok");
      });
    }
    if (readingPdfBtn && readingPdfInput) {
      readingPdfBtn.addEventListener("click", function () { readingPdfInput.click(); });
      readingPdfInput.addEventListener("change", function () {
        var file = readingPdfInput.files && readingPdfInput.files[0];
        readingPdfInput.value = "";
        if (file) handleReadingPdfFile(file);
      });
    }
    if (pdfCloseBtn) pdfCloseBtn.addEventListener("click", closePdfPanel);
    if (pdfPrevBtn) pdfPrevBtn.addEventListener("click", function () { pdfStep(function (v) { return v.prev(); }); });
    if (pdfNextBtn) pdfNextBtn.addEventListener("click", function () { pdfStep(function (v) { return v.next(); }); });
    if (pdfZoomOutBtn) pdfZoomOutBtn.addEventListener("click", function () { pdfStep(function (v) { return v.zoomOut(); }); });
    if (pdfZoomInBtn) pdfZoomInBtn.addEventListener("click", function () { pdfStep(function (v) { return v.zoomIn(); }); });
    if (pdfQuoteBtn) pdfQuoteBtn.addEventListener("click", insertPdfQuote);
    if (pdfText) {
      var capture = function () { if (state.pdfViewer) state.pdfViewer.captureSelection(); };
      pdfText.addEventListener("mouseup", capture);
      pdfText.addEventListener("touchend", capture);
      pdfText.addEventListener("keyup", capture);
    }
  }

  // ---- analysis tools: SWOT, Fishbone, SCAMPER (no AI, user-written only) --
  function loadLocalAnalyses() {
    if (!A) return null;
    try {
      var raw = window.localStorage.getItem(ANALYSIS_LOCAL_KEY);
      if (!raw) return null;
      return A.normalizeAnalyses(JSON.parse(raw));
    } catch (e) { return null; }
  }
  function saveLocalAnalyses() {
    if (!A || state.signedIn || !state.analyses) return;
    try { window.localStorage.setItem(ANALYSIS_LOCAL_KEY, JSON.stringify(state.analyses)); } catch (e) { /* storage unavailable */ }
  }
  function scheduleAnalysisSave() {
    if (!A) return;
    if (state.signedIn) scheduleSave();
    else saveLocalAnalyses();
  }
  function setAnalysisStatus(text, kind) {
    if (!analysisStatusEl) return;
    analysisStatusEl.textContent = text || "";
    analysisStatusEl.setAttribute("data-kind", kind || "");
  }

  function analysisFormat() {
    var align = "";
    var block = null;
    if (state.savedRange && editor.contains(state.savedRange.startContainer)) {
      block = closestEditorBlock(state.savedRange.startContainer);
    }
    if (block) {
      var explicit = block.getAttribute("data-align") || "";
      if (["left", "center", "right", "justify"].indexOf(explicit) !== -1) align = explicit;
    }
    if (!align && block && window.getComputedStyle) {
      var cs = window.getComputedStyle(block);
      var ta = cs ? cs.textAlign : "";
      if (ta === "start") ta = state.docLang === "ar" ? "right" : "left";
      if (ta === "end") ta = state.docLang === "ar" ? "left" : "right";
      if (["left", "center", "right", "justify"].indexOf(ta) !== -1) align = ta;
    }
    if (!align) align = state.docLang === "ar" ? "right" : "left";
    return {
      font: fontSel ? fontSel.value : "",
      size: sizeSel ? sizeSel.value : "",
      color: colorInput ? colorInput.value : "",
      align: align,
      dir: state.docLang === "ar" ? "rtl" : "ltr"
    };
  }

  function makeAnalysisItemList(target, items, label) {
    var list = document.createElement("ul");
    list.className = "write-analysis-items";
    if (!items || !items.length) {
      var empty = document.createElement("p");
      empty.className = "write-analysis-empty";
      empty.textContent = S.analysisNoItems || "";
      list.appendChild(empty);
      return list;
    }
    for (var i = 0; i < items.length; i++) {
      (function (index) {
        var li = document.createElement("li");
        li.className = "write-analysis-item";
        li.setAttribute("data-item-index", String(index));
        var input = document.createElement("input");
        input.type = "text";
        input.className = "write-analysis-item-input";
        input.maxLength = 500;
        input.setAttribute("dir", "auto");
        input.value = items[index];
        input.setAttribute("aria-label", label + " " + (index + 1));
        input.addEventListener("input", function () {
          state.analyses = A.setItem(state.analyses, target, index, input.value);
          scheduleAnalysisSave();
        });
        var actions = document.createElement("div");
        actions.className = "write-analysis-item-actions";
        var up = document.createElement("button");
        up.type = "button";
        up.className = "write-btn write-btn-small write-analysis-icon";
        up.textContent = "↑";
        up.setAttribute("aria-label", S.analysisMoveUp || "");
        up.disabled = index === 0;
        up.addEventListener("click", function () {
          state.analyses = A.moveItem(state.analyses, target, index, -1);
          scheduleAnalysisSave();
          renderAnalysisPanel();
        });
        var down = document.createElement("button");
        down.type = "button";
        down.className = "write-btn write-btn-small write-analysis-icon";
        down.textContent = "↓";
        down.setAttribute("aria-label", S.analysisMoveDown || "");
        down.disabled = index === items.length - 1;
        down.addEventListener("click", function () {
          state.analyses = A.moveItem(state.analyses, target, index, 1);
          scheduleAnalysisSave();
          renderAnalysisPanel();
        });
        var del = document.createElement("button");
        del.type = "button";
        del.className = "write-btn write-btn-small write-btn-danger write-analysis-icon";
        del.textContent = "×";
        del.setAttribute("aria-label", S.analysisRemoveItem || "");
        del.addEventListener("click", function () {
          state.analyses = A.removeItem(state.analyses, target, index);
          scheduleAnalysisSave();
          renderAnalysisPanel();
        });
        actions.appendChild(up);
        actions.appendChild(down);
        actions.appendChild(del);
        li.appendChild(input);
        li.appendChild(actions);
        list.appendChild(li);
      })(i);
    }
    return list;
  }

  function makeAnalysisAddForm(target, label) {
    var row = document.createElement("div");
    row.className = "write-analysis-add";
    var input = document.createElement("input");
    input.type = "text";
    input.className = "write-analysis-add-input";
    input.maxLength = 500;
    input.setAttribute("dir", "auto");
    input.placeholder = S.analysisItemPlaceholder || "";
    input.setAttribute("aria-label", (S.analysisAddItem || "") + ": " + label);
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "write-btn write-btn-small";
    btn.textContent = S.analysisAddItem || "";
    function add() {
      var value = input.value.trim();
      if (!value) { setAnalysisStatus(S.analysisEmptyItem || "", "error"); input.focus(); return; }
      state.analyses = A.addItem(state.analyses, target, value);
      setAnalysisStatus("", "");
      scheduleAnalysisSave();
      renderAnalysisPanel();
    }
    btn.addEventListener("click", add);
    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") { event.preventDefault(); add(); }
    });
    row.appendChild(input);
    row.appendChild(btn);
    return row;
  }

  function makeAnalysisBlock(target, label, items, removeAction) {
    var block = document.createElement("div");
    block.className = "write-analysis-block";
    var head = document.createElement("div");
    head.className = "write-analysis-block-head";
    var h = document.createElement("h3");
    h.textContent = label;
    head.appendChild(h);
    if (removeAction) {
      var rm = document.createElement("button");
      rm.type = "button";
      rm.className = "write-btn write-btn-small write-btn-danger write-analysis-remove-branch";
      rm.textContent = S.analysisRemoveBranch || "";
      rm.setAttribute("aria-label", S.analysisRemoveBranch || "");
      rm.addEventListener("click", removeAction);
      head.appendChild(rm);
    }
    block.appendChild(head);
    block.appendChild(makeAnalysisItemList(target, items, label));
    block.appendChild(makeAnalysisAddForm(target, label));
    return block;
  }

  function makeFishboneBranch(branch, index, total) {
    var target = { tool: "fishbone", branchId: branch.id };
    var label = A.branchLabel(branch, state.docLang, index);
    var card = document.createElement("div");
    card.className = "write-fishbone-branch write-analysis-branch write-analysis-block";
    card.setAttribute("data-branch-id", branch.id);
    var head = document.createElement("div");
    head.className = "write-analysis-block-head";
    var title = document.createElement("input");
    title.type = "text";
    title.className = "write-analysis-branch-title";
    title.maxLength = 80;
    title.setAttribute("dir", "auto");
    title.value = branch.title || "";
    title.placeholder = label;
    title.setAttribute("aria-label", (S.analysisBranchName || "") + " " + (index + 1));
    title.addEventListener("input", function () {
      state.analyses = A.setBranchTitle(state.analyses, branch.id, title.value);
      scheduleAnalysisSave();
    });
    head.appendChild(title);
    if (total > A.MIN_BRANCHES) {
      var rm = document.createElement("button");
      rm.type = "button";
      rm.className = "write-btn write-btn-small write-btn-danger write-analysis-remove-branch";
      rm.textContent = S.analysisRemoveBranch || "";
      rm.setAttribute("aria-label", S.analysisRemoveBranch || "");
      rm.addEventListener("click", function () {
        state.analyses = A.removeBranch(state.analyses, branch.id);
        scheduleAnalysisSave();
        renderAnalysisPanel();
      });
      head.appendChild(rm);
    }
    card.appendChild(head);
    card.appendChild(makeAnalysisItemList(target, branch.items, label));
    card.appendChild(makeAnalysisAddForm(target, label));
    return card;
  }

  function renderAnalysisPanel() {
    if (!analysisPanel || !A || !state.analyses) return;
    state.analyses = A.ensureFishboneBranches(state.analyses);
    if (A.ANALYSIS_KINDS.indexOf(state.analysisTab) === -1) state.analysisTab = "swot";
    for (var t = 0; t < analysisTabs.length; t++) {
      var tab = analysisTabs[t];
      var selected = tab.getAttribute("data-analysis-tab") === state.analysisTab;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.tabIndex = selected ? 0 : -1;
    }
    analysisPanel.setAttribute("aria-labelledby", "write-analysis-tab-" + state.analysisTab);
    analysisPanel.innerHTML = "";
    var L = A.labels(state.docLang);
    if (state.analysisTab === "swot") {
      var grid = document.createElement("div");
      grid.className = "write-swot-grid";
      for (var i = 0; i < A.SWOT_KEYS.length; i++) {
        var key = A.SWOT_KEYS[i];
        grid.appendChild(makeAnalysisBlock({ tool: "swot", key: key }, L.swot[key], state.analyses.swot[key]));
      }
      analysisPanel.appendChild(grid);
    } else if (state.analysisTab === "fishbone") {
      var diagram = document.createElement("div");
      diagram.className = "write-fishbone-diagram";
      var head = document.createElement("div");
      head.className = "write-fishbone-head";
      var lbl = document.createElement("strong");
      lbl.textContent = L.problem;
      var problem = document.createElement("input");
      problem.type = "text";
      problem.className = "write-analysis-problem";
      problem.maxLength = 500;
      problem.setAttribute("dir", "auto");
      problem.value = state.analyses.fishbone.problem || "";
      problem.placeholder = S.analysisProblemPlaceholder || "";
      problem.setAttribute("aria-label", L.problem);
      problem.addEventListener("input", function () {
        state.analyses = A.setProblem(state.analyses, problem.value);
        scheduleAnalysisSave();
      });
      head.appendChild(lbl);
      head.appendChild(problem);
      var spine = document.createElement("div");
      spine.className = "write-fishbone-spine";
      spine.setAttribute("aria-hidden", "true");
      var branches = document.createElement("div");
      branches.className = "write-fishbone-branches";
      var list = state.analyses.fishbone.branches || [];
      for (var b = 0; b < list.length; b++) branches.appendChild(makeFishboneBranch(list[b], b, list.length));
      diagram.appendChild(head);
      diagram.appendChild(spine);
      diagram.appendChild(branches);
      analysisPanel.appendChild(diagram);
      var branchActions = document.createElement("div");
      branchActions.className = "write-analysis-branch-actions";
      var addBranch = document.createElement("button");
      addBranch.type = "button";
      addBranch.className = "write-btn write-btn-small";
      addBranch.id = "write-analysis-add-branch";
      addBranch.textContent = S.analysisAddBranch || "";
      addBranch.disabled = list.length >= A.MAX_BRANCHES;
      addBranch.addEventListener("click", function () {
        state.analyses = A.addBranch(state.analyses);
        scheduleAnalysisSave();
        renderAnalysisPanel();
      });
      branchActions.appendChild(addBranch);
      if (list.length >= A.MAX_BRANCHES) {
        var maxNote = document.createElement("span");
        maxNote.className = "write-hint";
        maxNote.textContent = S.analysisMaxBranches || "";
        branchActions.appendChild(maxNote);
      }
      analysisPanel.appendChild(branchActions);
    } else {
      var listWrap = document.createElement("div");
      listWrap.className = "write-scamper-list";
      for (var s = 0; s < A.SCAMPER_KEYS.length; s++) {
        var skey = A.SCAMPER_KEYS[s];
        listWrap.appendChild(makeAnalysisBlock({ tool: "scamper", key: skey }, L.scamper[skey], state.analyses.scamper[skey]));
      }
      analysisPanel.appendChild(listWrap);
    }
    if (analysisInsertBtn) analysisInsertBtn.disabled = false;
  }

  function insertAnalysisIntoDraft() {
    if (!A || !state.analyses) return;
    var html = A.buildInsertHtml(state.analysisTab, state.analyses, state.docLang, analysisFormat());
    if (!html) { setAnalysisStatus(S.analysisInsertError || "", "error"); return; }
    var wrap = document.createElement("div");
    wrap.innerHTML = html;
    var nodes = Array.prototype.slice.call(wrap.childNodes);
    if (!nodes.length) { setAnalysisStatus(S.analysisInsertError || "", "error"); return; }
    editor.focus();
    var range = restoreSelection();
    if (!range) return;
    var anchor = null;
    var cur = range.startContainer;
    if (cur && cur !== editor) {
      var top = cur.nodeType === 3 ? cur.parentNode : cur;
      while (top && top.parentNode && top.parentNode !== editor) top = top.parentNode;
      if (top && top.parentNode === editor) anchor = top;
    }
    var parent = anchor ? anchor.parentNode : editor;
    var ref = anchor ? anchor.nextSibling : null;
    for (var i = 0; i < nodes.length; i++) parent.insertBefore(nodes[i], ref);
    var last = nodes[nodes.length - 1];
    if (last) {
      var after = document.createRange();
      after.setStartAfter(last);
      after.collapse(true);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(after); state.savedRange = after.cloneRange(); }
      try { last.scrollIntoView({ block: "nearest" }); } catch (e) { /* older browsers */ }
    }
    notifyEditorChanged();
    setAnalysisStatus(S.analysisInserted || "", "ok");
  }

  function initAnalysisUi() {
    for (var i = 0; i < analysisTabs.length; i++) {
      (function (tab) {
        tab.addEventListener("click", function () {
          var kind = tab.getAttribute("data-analysis-tab") || "swot";
          if (A && A.ANALYSIS_KINDS.indexOf(kind) !== -1) state.analysisTab = kind;
          setAnalysisStatus("", "");
          renderAnalysisPanel();
        });
      })(analysisTabs[i]);
    }
    if (analysisInsertBtn) analysisInsertBtn.addEventListener("click", insertAnalysisIntoDraft);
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

  // ---- local images (IndexedDB): never sent to storage --------------------
  function openImageDb() {
    if (imageDbPromise) return imageDbPromise;
    imageDbPromise = new Promise(function (resolve, reject) {
      try {
        if (!window.indexedDB) { reject(new Error("no_indexeddb")); return; }
        var req = window.indexedDB.open(IMG_DB, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(IMG_STORE)) db.createObjectStore(IMG_STORE, { keyPath: "id" });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error("idb_error")); };
      } catch (e) { reject(e); }
    });
    return imageDbPromise;
  }
  function idbPutImage(rec) {
    return openImageDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IMG_STORE, "readwrite");
        tx.objectStore(IMG_STORE).put(rec);
        tx.oncomplete = function () { resolve(rec); };
        tx.onerror = function () { reject(tx.error || new Error("idb_error")); };
        tx.onabort = function () { reject(tx.error || new Error("idb_abort")); };
      });
    });
  }
  function idbGetImage(id) {
    return openImageDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IMG_STORE, "readonly");
        var req = tx.objectStore(IMG_STORE).get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error || new Error("idb_error")); };
      });
    });
  }
  function idbDeleteImage(id) {
    return openImageDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(IMG_STORE, "readwrite");
        tx.objectStore(IMG_STORE).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    }).catch(function () {});
  }
  function figureById(id) {
    var figs = editor.querySelectorAll("figure[data-image-id]");
    for (var i = 0; i < figs.length; i++) {
      if (figs[i].getAttribute("data-image-id") === id) return figs[i];
    }
    return null;
  }
  function applyFigureStyle(fig) {
    if (!fig) return;
    var unit = fig.getAttribute("data-width-unit") === "px" ? "px" : "pct";
    var raw = Number(fig.getAttribute("data-width"));
    if (!isFinite(raw)) raw = unit === "px" ? 400 : 100;
    var width = unit === "px" ? Math.min(1400, Math.max(40, raw)) : Math.min(100, Math.max(10, raw));
    fig.style.width = width + (unit === "px" ? "px" : "%");
    fig.style.maxWidth = "100%";
    fig.setAttribute("contenteditable", "false");
  }
  function applyTableStyles(table) {
    if (!table) return;
    var bg = table.getAttribute("data-header-bg") || "#d9e2f3";
    var ths = table.querySelectorAll("th");
    for (var i = 0; i < ths.length; i++) ths[i].style.backgroundColor = bg;
  }
  function markFigureMissing(fig, img) {
    if (!fig) return;
    fig.classList.add("is-missing");
    fig.setAttribute("data-missing-text", S.imageMissingHint || "");
    if (img) img.removeAttribute("src");
  }
  function syncFmtStyle(el) {
    if (!el || !el.style) return;
    var font = el.getAttribute("data-font") || "";
    if (font) el.style.fontFamily = '"' + font + '", Arial, sans-serif';
    var size = Number(el.getAttribute("data-size"));
    if (size >= 10 && size <= 24) el.style.fontSize = size + "pt";
    var color = el.getAttribute("data-color") || "";
    if (/^#[0-9a-fA-F]{6}$/.test(color)) el.style.color = color;
    var bg = el.getAttribute("data-bg") || "";
    if (/^#[0-9a-fA-F]{6}$/.test(bg)) el.style.backgroundColor = bg;
  }
  function syncBlockStyle(el) {
    if (!el || !el.style) return;
    var align = el.getAttribute("data-align") || "";
    if (["left", "center", "right", "justify"].indexOf(align) !== -1) el.style.textAlign = align;
    var before = Number(el.getAttribute("data-before"));
    if (Number.isFinite(before) && before > 0) el.style.marginTop = Math.min(144, before) + "px";
    var after = Number(el.getAttribute("data-after"));
    if (Number.isFinite(after) && after > 0) el.style.marginBottom = Math.min(144, after) + "px";
  }
  function applyFormatStyles() {
    var spans = editor.querySelectorAll("span.w-fmt");
    for (var i = 0; i < spans.length; i++) syncFmtStyle(spans[i]);
    var dirBlocks = editor.querySelectorAll("[data-dir]");
    for (var d = 0; d < dirBlocks.length; d++) {
      var dir = dirBlocks[d].getAttribute("data-dir");
      if (dir === "rtl" || dir === "ltr") dirBlocks[d].style.direction = dir;
    }
    var aligned = editor.querySelectorAll("[data-align], [data-before], [data-after]");
    for (var a = 0; a < aligned.length; a++) syncBlockStyle(aligned[a]);
  }
  function hydrateImages() {
    applyFormatStyles();
    var figs = editor.querySelectorAll("figure[data-image-id]");
    for (var i = 0; i < figs.length; i++) {
      (function (fig) {
        var id = fig.getAttribute("data-image-id") || "";
        var img = fig.querySelector("img[data-image-id]");
        applyFigureStyle(fig);
        fig.classList.remove("is-missing");
        fig.removeAttribute("data-missing-text");
        if (!id || !IMG_ID_RE.test(id)) { markFigureMissing(fig, img); return; }
        idbGetImage(id).then(function (rec) {
          if (!editor.contains(fig)) return;
          if (!rec || !rec.blob) { markFigureMissing(fig, img); return; }
          if (state.imageUrls[id]) { try { URL.revokeObjectURL(state.imageUrls[id]); } catch (e) { /* ignore */ } }
          var url = URL.createObjectURL(rec.blob);
          state.imageUrls[id] = url;
          if (img) img.src = url;
          fig.classList.remove("is-missing");
          fig.removeAttribute("data-missing-text");
          if (state.ready) updateWordCount();
        }).catch(function () { markFigureMissing(fig, img); });
      })(figs[i]);
    }
    var tables = editor.querySelectorAll("table.write-table");
    for (var t = 0; t < tables.length; t++) applyTableStyles(tables[t]);
  }
  function loadImageSource(file) {
    if (window.createImageBitmap) return window.createImageBitmap(file);
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("image_decode")); };
      img.src = url;
    });
  }
  function canvasBlob(canvas, type, quality) {
    return new Promise(function (resolve) {
      if (!canvas.toBlob) { resolve(null); return; }
      canvas.toBlob(function (blob) { resolve(blob || null); }, type, quality);
    });
  }
  function compressImage(file) {
    return loadImageSource(file).then(function (source) {
      var w = source.width || source.naturalWidth || 1;
      var h = source.height || source.naturalHeight || 1;
      var target = IM.targetSize(w, h);
      var originalMime = IM.typeAllowed(file.type) ? file.type : "image/png";
      var candidates = [
        { type: originalMime, scale: 1, quality: 0.92 },
        { type: "image/webp", scale: 1, quality: 0.82 },
        { type: "image/jpeg", scale: 0.75, quality: 0.78 }
      ];
      var canvas = document.createElement("canvas");
      var ctx = canvas.getContext("2d");
      function tryNext(index) {
        if (index >= candidates.length) return Promise.reject(new Error("too_large"));
        var c = candidates[index];
        var cw = Math.max(1, Math.round(target.width * c.scale));
        var ch = Math.max(1, Math.round(target.height * c.scale));
        canvas.width = cw;
        canvas.height = ch;
        if (ctx) { ctx.clearRect(0, 0, cw, ch); ctx.drawImage(source, 0, 0, cw, ch); }
        return canvasBlob(canvas, c.type, c.quality).then(function (blob) {
          if (blob && blob.size > 0 && blob.size <= IM.MAX_OUTPUT_BYTES) {
            return { blob: blob, mime: c.type, width: cw, height: ch };
          }
          return tryNext(index + 1);
        });
      }
      return tryNext(0).then(function (result) {
        if (source.close) source.close();
        return result;
      }, function (err) {
        if (source.close) source.close();
        throw err;
      });
    });
  }
  function altFromFilename(name) {
    var base = String(name || "").replace(/\.[A-Za-z0-9]{2,5}$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
    return base || S.imageAlt || "Image";
  }
  function makeFigureElement(id, alt, dims, blob) {
    var fig = document.createElement("figure");
    fig.className = "write-figure";
    fig.setAttribute("data-image-id", id);
    fig.setAttribute("data-width-unit", "pct");
    fig.setAttribute("data-width", "100");
    fig.setAttribute("data-align", "center");
    fig.setAttribute("contenteditable", "false");
    var img = document.createElement("img");
    img.setAttribute("data-image-id", id);
    img.setAttribute("alt", alt || "");
    img.setAttribute("draggable", "false");
    if (blob) {
      if (state.imageUrls[id]) { try { URL.revokeObjectURL(state.imageUrls[id]); } catch (e) { /* ignore */ } }
      state.imageUrls[id] = URL.createObjectURL(blob);
      img.src = state.imageUrls[id];
    }
    var cap = document.createElement("figcaption");
    fig.appendChild(img);
    fig.appendChild(cap);
    applyFigureStyle(fig);
    return fig;
  }
  function insertOneImage(file) {
    var check = IM.validateImage({ type: file.type, size: file.size });
    if (!check.ok) {
      setStatus(check.code === "too_large" ? (S.imageTooLarge || "") : (S.imageType || ""), "error");
      return Promise.resolve();
    }
    return compressImage(file).then(function (result) {
      var id = "img-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      var rec = { id: id, blob: result.blob, mime: result.mime, width: result.width, height: result.height, createdAt: Date.now() };
      return idbPutImage(rec).then(function () {
        var fig = makeFigureElement(id, altFromFilename(file.name), result, result.blob);
        insertBlockNode(fig);
        selectFigure(id);
        notifyEditorChanged();
        setStatus(S.imageInserted || "", "ok");
      });
    }).catch(function (err) {
      var code = err && err.message;
      setStatus(code === "too_large" ? (S.imageTooLarge || "") : (S.imageType || S.saveError || ""), "error");
    });
  }
  function insertImageFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    var chain = Promise.resolve();
    for (var i = 0; i < list.length; i++) {
      (function (file) { chain = chain.then(function () { return insertOneImage(file); }); })(list[i]);
    }
    return chain;
  }
  function closestEditorBlock(node) {
    var cur = node && node.nodeType === 3 ? node.parentNode : node;
    while (cur && cur !== editor) {
      if (cur.nodeType === 1 && ["P", "H1", "H2", "H3", "LI", "BLOCKQUOTE", "DIV", "FIGCAPTION"].indexOf(cur.tagName) !== -1) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  function insertBlockNode(node) {
    editor.focus();
    var range = restoreSelection();
    if (!range) return;
    var block = closestEditorBlock(range.startContainer);
    if (block && editor.contains(block) && block.parentNode) {
      block.parentNode.insertBefore(node, block.nextSibling);
    } else if (range.startContainer.nodeType === 1 && (range.startContainer.tagName === "TD" || range.startContainer.tagName === "TH")) {
      range.startContainer.appendChild(node);
    } else {
      var top = range.startContainer;
      while (top && top.parentNode && top.parentNode !== editor) top = top.parentNode;
      if (top && top.parentNode === editor) editor.insertBefore(node, top.nextSibling);
      else editor.appendChild(node);
    }
    var after = document.createRange();
    after.setStartAfter(node);
    after.collapse(true);
    var sel = window.getSelection();
    if (sel) { sel.removeAllRanges(); sel.addRange(after); state.savedRange = after.cloneRange(); }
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

  // ---- Word-like formatting: blocks, inline spans, lists ---------------
  function blocksInRange(range) {
    var blocks = [];
    if (!range) return blocks;
    var kids = editor.children;
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      if (el.classList && el.classList.contains("write-page-break")) continue;
      try { if (range.intersectsNode(el)) blocks.push(el); } catch (e) { /* ignore */ }
    }
    if (!blocks.length) {
      var b = closestEditorBlock(range.commonAncestorContainer);
      if (b && editor.contains(b)) blocks.push(b);
    }
    return blocks;
  }
  function applyBlockAttr(name, value) {
    editor.focus();
    var range = restoreSelection();
    if (!range) return;
    var blocks = blocksInRange(range);
    for (var i = 0; i < blocks.length; i++) {
      if (value === null || value === "") {
        blocks[i].removeAttribute(name);
        if (name === "data-align") blocks[i].style.textAlign = "";
        if (name === "data-before") blocks[i].style.marginTop = "";
        if (name === "data-after") blocks[i].style.marginBottom = "";
      } else {
        blocks[i].setAttribute(name, value);
        if (name === "data-dir") blocks[i].style.direction = value;
        syncBlockStyle(blocks[i]);
      }
    }
    notifyEditorChanged();
  }
  function closestFmtSpan(node) {
    var cur = node && node.nodeType === 3 ? node.parentNode : node;
    while (cur && cur !== editor) {
      if (cur.nodeType === 1 && cur.tagName === "SPAN" && cur.classList.contains("w-fmt")) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  function setFmtAttrs(span, attrs) {
    var any = false;
    for (var key in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, key)) continue;
      if (attrs[key] === null || attrs[key] === "") span.removeAttribute(key);
      else span.setAttribute(key, attrs[key]);
    }
    span.className = "w-fmt";
    return any;
  }
  function applyInline(attrs) {
    editor.focus();
    var range = restoreSelection();
    if (!range) return;
    var existing = closestFmtSpan(range.commonAncestorContainer);
    var selectedText = String(range.toString());
    if (existing && (range.collapsed || existing.textContent === selectedText)) {
      setFmtAttrs(existing, attrs);
      syncFmtStyle(existing);
      notifyEditorChanged();
      return;
    }
    if (range.collapsed) {
      var span = document.createElement("span");
      span.className = "w-fmt";
      setFmtAttrs(span, attrs);
      syncFmtStyle(span);
      span.appendChild(document.createTextNode("\u200B"));
      range.insertNode(span);
      var caret = document.createRange();
      caret.setStart(span.firstChild, 1);
      caret.collapse(true);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(caret); state.savedRange = caret.cloneRange(); }
    } else {
      var frag = range.extractContents();
      var wrap = document.createElement("span");
      wrap.className = "w-fmt";
      setFmtAttrs(wrap, attrs);
      syncFmtStyle(wrap);
      wrap.appendChild(frag);
      range.insertNode(wrap);
      var nextRange = document.createRange();
      nextRange.selectNodeContents(wrap);
      var sel2 = window.getSelection();
      if (sel2) { sel2.removeAllRanges(); sel2.addRange(nextRange); state.savedRange = nextRange.cloneRange(); }
    }
    notifyEditorChanged();
  }
  function clearFormat() {
    editor.focus();
    var range = restoreSelection();
    if (!range) return;
    try { document.execCommand("removeFormat", false, null); } catch (e) { /* ignore */ }
    var selected = blocksInRange(range);
    for (var i = 0; i < selected.length; i++) {
      selected[i].removeAttribute("data-align");
      selected[i].removeAttribute("data-dir");
      selected[i].removeAttribute("data-line");
      selected[i].removeAttribute("data-before");
      selected[i].removeAttribute("data-after");
    }
    var spans = editor.querySelectorAll("span.w-fmt");
    for (var j = spans.length - 1; j >= 0; j--) {
      var span = spans[j];
      try { if (!range.intersectsNode(span)) continue; } catch (e) { continue; }
      var parent = span.parentNode;
      while (span.firstChild) parent.insertBefore(span.firstChild, span);
      parent.removeChild(span);
    }
    applyFormatStyles();
    notifyEditorChanged();
  }
  function restartNumbering() {
    editor.focus();
    var range = restoreSelection();
    if (!range) return;
    var li = null;
    var cur = range.startContainer.nodeType === 3 ? range.startContainer.parentNode : range.startContainer;
    while (cur && cur !== editor) { if (cur.nodeType === 1 && cur.tagName === "LI") { li = cur; break; } cur = cur.parentNode; }
    if (!li || !li.parentNode || li.parentNode.tagName !== "OL") return;
    var ol = li.parentNode;
    var next = li.nextElementSibling;
    if (!next && next !== null) { /* no following item */ }
    if (!next) {
      notifyEditorChanged();
      return;
    }
    var newOl = document.createElement("ol");
    newOl.setAttribute("start", "1");
    while (next) {
      var move = next;
      next = next.nextElementSibling;
      newOl.appendChild(move);
    }
    ol.parentNode.insertBefore(newOl, ol.nextSibling);
    notifyEditorChanged();
  }

  // ---- tables ---------------------------------------------------------------
  function closestCell(node) {
    var cur = node && node.nodeType === 3 ? node.parentNode : node;
    while (cur && cur !== editor) {
      if (cur.nodeType === 1 && (cur.tagName === "TD" || cur.tagName === "TH")) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  function closestTable(node) {
    var cur = node && node.nodeType === 3 ? node.parentNode : node;
    while (cur && cur !== editor) {
      if (cur.nodeType === 1 && cur.tagName === "TABLE") return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  function activeCellFromSelection() {
    var sel = window.getSelection();
    if (sel && sel.rangeCount && editor.contains(sel.anchorNode)) return closestCell(sel.anchorNode);
    return null;
  }
  function makeCell(tagName) {
    var cell = document.createElement(tagName);
    cell.appendChild(document.createElement("br"));
    return cell;
  }
  function insertTableFromPanel() {
    var rows = tableRowsInput ? Number(tableRowsInput.value) : 3;
    var cols = tableColsInput ? Number(tableColsInput.value) : 3;
    var header = tableHeaderInput ? Boolean(tableHeaderInput.checked) : true;
    var model = TM.createTable(rows, cols, header);
    var table = document.createElement("table");
    table.className = "write-table";
    table.setAttribute("data-border", "1");
    table.setAttribute("data-header-bg", "#d9e2f3");
    table.setAttribute("data-dir", state.docLang === "ar" ? "rtl" : "ltr");
    var head = document.createElement("thead");
    var body = document.createElement("tbody");
    for (var r = 0; r < model.rows.length; r++) {
      var tr = document.createElement("tr");
      for (var c = 0; c < model.rows[r].length; c++) {
        var isHead = model.header && r === 0;
        tr.appendChild(makeCell(isHead ? "th" : "td"));
      }
      if (model.header && r === 0) head.appendChild(tr);
      else body.appendChild(tr);
    }
    if (head.firstChild) table.appendChild(head);
    table.appendChild(body);
    applyTableStyles(table);
    insertBlockNode(table);
    var firstCell = table.querySelector("th, td");
    state.tableCell = firstCell;
    if (firstCell) {
      var rng = document.createRange();
      rng.selectNodeContents(firstCell);
      rng.collapse(true);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(rng); state.savedRange = rng.cloneRange(); }
    }
    if (tablePanel) tablePanel.hidden = true;
    updateTableTools();
    notifyEditorChanged();
    setStatus(S.tableInserted || "", "ok");
  }
  function replaceCellTag(cell, tagName) {
    var next = document.createElement(tagName);
    var attrs = cell.attributes;
    for (var i = 0; i < attrs.length; i++) {
      if (attrs[i].name !== "style") next.setAttribute(attrs[i].name, attrs[i].value);
    }
    while (cell.firstChild) next.appendChild(cell.firstChild);
    cell.parentNode.replaceChild(next, cell);
    if (state.tableCell === cell) state.tableCell = next;
    return next;
  }
  function tableCommand(cmd) {
    var cell = activeCellFromSelection() || (state.tableCell && editor.contains(state.tableCell) ? state.tableCell : null);
    if (!cell) return;
    state.tableCell = cell;
    var row = cell.parentNode;
    var table = closestTable(cell);
    if (!row || !table) return;
    var rows = table.querySelectorAll("tr");
    var cellIndex = Array.prototype.indexOf.call(row.children, cell);
    if (cmd === "add-row") {
      var newRow = document.createElement("tr");
      var count = row.children.length;
      var inHead = row.parentNode && row.parentNode.tagName === "THEAD";
      for (var i = 0; i < count; i++) newRow.appendChild(makeCell("td"));
      if (inHead) {
        var tbody = table.querySelector("tbody");
        if (!tbody) { tbody = document.createElement("tbody"); table.appendChild(tbody); }
        tbody.insertBefore(newRow, tbody.firstChild);
      } else {
        row.parentNode.insertBefore(newRow, row.nextSibling);
      }
    } else if (cmd === "add-col") {
      var allRows = table.querySelectorAll("tr");
      for (var r = 0; r < allRows.length; r++) {
        var tr = allRows[r];
        var isHead = tr.children.length && tr.children[0].tagName === "TH";
        var newCell = makeCell(isHead ? "th" : "td");
        var ref = tr.children[Math.min(cellIndex + 1, tr.children.length - 1)];
        if (ref && ref !== tr.children[cellIndex]) tr.insertBefore(newCell, ref);
        else if (tr.children[cellIndex]) tr.insertBefore(newCell, tr.children[cellIndex].nextSibling);
        else tr.appendChild(newCell);
        if (!isHead) { newCell.setAttribute("data-align", cell.getAttribute("data-align") || ""); }
      }
      applyTableStyles(table);
    } else if (cmd === "del-row") {
      if (rows.length > 1) {
        row.parentNode.removeChild(row);
        var nextCell = table.querySelector("td, th");
        state.tableCell = nextCell || null;
      }
    } else if (cmd === "del-col") {
      var maxCols = 0;
      for (var rc = 0; rc < rows.length; rc++) maxCols = Math.max(maxCols, rows[rc].children.length);
      if (maxCols > 1) {
        for (var rc2 = 0; rc2 < rows.length; rc2++) {
          if (rows[rc2].children[cellIndex]) rows[rc2].removeChild(rows[rc2].children[cellIndex]);
        }
        state.tableCell = table.querySelector("td, th") || null;
      }
    } else if (cmd === "toggle-header") {
      var firstRow = table.querySelector("tr");
      if (firstRow) {
        var makeHeader = firstRow.children.length && firstRow.children[0].tagName !== "TH";
        var kids = Array.prototype.slice.call(firstRow.children);
        for (var k = 0; k < kids.length; k++) replaceCellTag(kids[k], makeHeader ? "th" : "td");
        applyTableStyles(table);
      }
    } else if (cmd === "merge") {
      var nextCell = cell.nextElementSibling;
      if (nextCell && nextCell.tagName !== "TD" && nextCell.tagName !== "TH") nextCell = null;
      if (nextCell) {
        var mergedText = ((cell.textContent || "").trim() + " " + (nextCell.textContent || "").trim()).trim();
        cell.textContent = mergedText;
        var leftSpan = Number(cell.getAttribute("colspan")) || 1;
        var rightSpan = Number(nextCell.getAttribute("colspan")) || 1;
        cell.setAttribute("colspan", String(leftSpan + rightSpan));
        nextCell.parentNode.removeChild(nextCell);
      }
    } else if (cmd === "borders") {
      table.setAttribute("data-border", table.getAttribute("data-border") === "0" ? "1" : "0");
    } else if (cmd === "align-left" || cmd === "align-center" || cmd === "align-right") {
      cell.setAttribute("data-align", cmd.slice(6));
    } else if (cmd === "dir-rtl" || cmd === "dir-ltr") {
      cell.setAttribute("data-dir", cmd.slice(4));
    }
    updateTableTools();
    notifyEditorChanged();
  }
  function updateTableTools() {
    var cell = activeCellFromSelection();
    if (!cell && state.tableCell && editor.contains(state.tableCell)) cell = state.tableCell;
    if (cell) {
      state.tableCell = cell;
      if (tableTools) tableTools.hidden = false;
      var table = closestTable(cell);
      if (tableHeaderColorInput && table) {
        var bg = table.getAttribute("data-header-bg") || "#d9e2f3";
        if (/^#[0-9a-fA-F]{6}$/.test(bg)) tableHeaderColorInput.value = bg;
      }
    } else {
      state.tableCell = null;
      if (tableTools) tableTools.hidden = true;
    }
  }

  // ---- selected image controls ----------------------------------------------
  function selectFigure(id) {
    state.selectedFigureId = id || null;
    renderImagePanel();
  }
  function renderImagePanel() {
    if (!imagePanel) return;
    var fig = state.selectedFigureId ? figureById(state.selectedFigureId) : null;
    if (!fig) {
      state.selectedFigureId = null;
      imagePanel.hidden = true;
      return;
    }
    imagePanel.hidden = false;
    var unit = fig.getAttribute("data-width-unit") === "px" ? "px" : "pct";
    if (imageUnitSel) imageUnitSel.value = unit;
    if (imageWidthInput) imageWidthInput.value = fig.getAttribute("data-width") || (unit === "px" ? "400" : "100");
    if (imageCaptionInput) {
      var cap = fig.querySelector("figcaption");
      imageCaptionInput.value = cap ? (cap.textContent || "") : "";
    }
    if (imageAltInput) {
      var img = fig.querySelector("img");
      imageAltInput.value = img ? (img.getAttribute("alt") || "") : "";
    }
  }
  function applySelectedFigure(attrs) {
    var fig = state.selectedFigureId ? figureById(state.selectedFigureId) : null;
    if (!fig) return;
    for (var key in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, key)) continue;
      fig.setAttribute(key, attrs[key]);
    }
    applyFigureStyle(fig);
    notifyEditorChanged();
  }
  function updateSelectedFigureText(kind, value) {
    var fig = state.selectedFigureId ? figureById(state.selectedFigureId) : null;
    if (!fig) return;
    if (kind === "alt") {
      var img = fig.querySelector("img");
      if (img) img.setAttribute("alt", String(value || "").slice(0, 500));
    } else if (kind === "caption") {
      var cap = fig.querySelector("figcaption");
      if (!cap) { cap = document.createElement("figcaption"); fig.appendChild(cap); }
      cap.textContent = String(value || "").slice(0, 500);
    }
    notifyEditorChanged();
  }
  function deleteSelectedFigure() {
    var fig = state.selectedFigureId ? figureById(state.selectedFigureId) : null;
    if (!fig) return;
    var id = fig.getAttribute("data-image-id") || "";
    if (fig.parentNode) fig.parentNode.removeChild(fig);
    state.selectedFigureId = null;
    renderImagePanel();
    if (id && !editor.querySelector('figure[data-image-id="' + id + '"], img[data-image-id="' + id + '"]')) {
      if (state.imageUrls[id]) { try { URL.revokeObjectURL(state.imageUrls[id]); } catch (e) { /* ignore */ } delete state.imageUrls[id]; }
      idbDeleteImage(id);
    }
    notifyEditorChanged();
  }

  function escapeRegExp(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  function replaceAllInEditor() {
    var find = findInput ? findInput.value : "";
    var replace = replaceInput ? replaceInput.value : "";
    if (!find) { if (findStatusEl) findStatusEl.textContent = S.findNoMatch || ""; return; }
    var re = new RegExp(escapeRegExp(find), "gi");
    var count = 0;
    var walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var parent = node.parentElement;
      if (!parent) continue;
      if (parent.closest && parent.closest(".w-cite, .w-footnotes")) continue;
      var text = node.nodeValue || "";
      re.lastIndex = 0;
      if (!re.test(text)) continue;
      re.lastIndex = 0;
      var matches = text.match(re);
      if (!matches) continue;
      count += matches.length;
      node.nodeValue = text.replace(re, function () { return replace; });
    }
    if (count > 0) {
      notifyEditorChanged();
      if (findStatusEl) findStatusEl.textContent = formatTemplate(S.findReplaced || "{n}", "n", count);
    } else if (findStatusEl) {
      findStatusEl.textContent = S.findNoMatch || "";
    }
  }
  function duplicateSelection() {
    editor.focus();
    var range = restoreSelection();
    if (!range) return;
    var block = closestEditorBlock(range.startContainer);
    var clone = null;
    if (block && block.parentNode) {
      clone = block.cloneNode(true);
      block.parentNode.insertBefore(clone, block.nextSibling);
    } else if (!range.collapsed) {
      clone = document.createElement("p");
      clone.appendChild(range.cloneContents());
      range.insertNode(clone);
    }
    if (clone) {
      var rng = document.createRange();
      rng.setStartAfter(clone);
      rng.collapse(true);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(rng); state.savedRange = rng.cloneRange(); }
      notifyEditorChanged();
    }
  }
  function copySelection() {
    var sel = window.getSelection();
    var text = sel ? String(sel.toString()) : "";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { setStatus(S.copied || "", "ok"); }, function () { setStatus(S.pasteFailed || "", "error"); });
    } else {
      try { document.execCommand("copy", false, null); setStatus(S.copied || "", "ok"); } catch (e) { setStatus(S.pasteFailed || "", "error"); }
    }
  }
  function pasteFromClipboard() {
    if (!navigator.clipboard || !navigator.clipboard.readText) { setStatus(S.pasteFailed || "", "error"); return; }
    navigator.clipboard.readText().then(function (text) {
      editor.focus();
      restoreSelection();
      try { document.execCommand("insertText", false, text); } catch (e) { /* ignore */ }
      notifyEditorChanged();
    }, function () { setStatus(S.pasteFailed || "", "error"); });
  }
  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var raw = String(reader.result || "");
        resolve(raw.indexOf(",") !== -1 ? raw.slice(raw.indexOf(",") + 1) : raw);
      };
      reader.onerror = function () { reject(reader.error || new Error("read_error")); };
      reader.readAsDataURL(blob);
    });
  }
  function collectExportImages() {
    var nodes = editor.querySelectorAll("figure[data-image-id], img[data-image-id]");
    var ids = [];
    var seen = {};
    for (var i = 0; i < nodes.length; i++) {
      var id = nodes[i].getAttribute("data-image-id") || "";
      if (IMG_ID_RE.test(id) && !seen[id]) { seen[id] = true; ids.push(id); }
    }
    var images = [];
    var chain = Promise.resolve();
    ids.forEach(function (id) {
      chain = chain.then(function () {
        return idbGetImage(id).then(function (rec) {
          if (!rec || !rec.blob) return null;
          return blobToBase64(rec.blob).then(function (data) {
            images.push({ id: id, mime: rec.mime || rec.blob.type, data: data, width: rec.width || 400, height: rec.height || 300 });
          });
        }).catch(function () { /* missing image: worker writes a clear line */ });
      });
    });
    return chain.then(function () { return images; });
  }

  function handleCommand(cmd) {
    if (cmd === "p" || cmd === "h1" || cmd === "h2" || cmd === "h3") {
      exec("formatBlock", cmd);
      return;
    }
    if (cmd === "blockquote") { exec("formatBlock", "blockquote"); return; }
    if (cmd === "ul") { exec("insertUnorderedList"); return; }
    if (cmd === "ol") { exec("insertOrderedList"); return; }
    if (cmd === "list-restart") { restartNumbering(); return; }
    if (cmd === "bold") { exec("bold"); return; }
    if (cmd === "italic") { exec("italic"); return; }
    if (cmd === "underline") { exec("underline"); return; }
    if (cmd === "strike") { exec("strikeThrough"); return; }
    if (cmd === "sup") { exec("superscript"); return; }
    if (cmd === "sub") { exec("subscript"); return; }
    if (cmd === "mark") { toggleMark(); return; }
    if (cmd === "clear-format") { clearFormat(); return; }
    if (cmd === "link") { insertLink(); return; }
    if (cmd === "footnote") { addFootnote(); return; }
    if (cmd === "align-left") { applyBlockAttr("data-align", "left"); return; }
    if (cmd === "align-center") { applyBlockAttr("data-align", "center"); return; }
    if (cmd === "align-right") { applyBlockAttr("data-align", "right"); return; }
    if (cmd === "align-justify") { applyBlockAttr("data-align", "justify"); return; }
    if (cmd === "dir-rtl") { applyBlockAttr("data-dir", "rtl"); return; }
    if (cmd === "dir-ltr") { applyBlockAttr("data-dir", "ltr"); return; }
    if (cmd === "hr") {
      var hr = document.createElement("hr");
      insertBlockNode(hr);
      notifyEditorChanged();
      return;
    }
    if (cmd === "page-break") {
      var brk = document.createElement("div");
      brk.className = "write-page-break";
      brk.setAttribute("data-page-break", "1");
      brk.setAttribute("contenteditable", "false");
      var after = document.createElement("p");
      after.appendChild(document.createElement("br"));
      editor.focus();
      restoreSelection();
      var block = closestEditorBlock(state.savedRange ? state.savedRange.startContainer : null);
      if (block && block.parentNode && editor.contains(block)) {
        block.parentNode.insertBefore(brk, block.nextSibling);
        block.parentNode.insertBefore(after, brk.nextSibling);
      } else {
        editor.appendChild(brk);
        editor.appendChild(after);
      }
      var rng = document.createRange();
      rng.setStart(after, 0);
      rng.collapse(true);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(rng); state.savedRange = rng.cloneRange(); }
      notifyEditorChanged();
      return;
    }
    if (cmd === "image") { if (imageInput) imageInput.click(); return; }
    if (cmd === "table") {
      if (tablePanel) tablePanel.hidden = !tablePanel.hidden;
      return;
    }
    if (cmd === "find") {
      if (findPanel) findPanel.hidden = !findPanel.hidden;
      if (findPanel && !findPanel.hidden && findInput) findInput.focus();
      return;
    }
    if (cmd === "print") { window.print(); return; }
    if (cmd === "select-all") {
      editor.focus();
      var all = document.createRange();
      all.selectNodeContents(editor);
      var selAll = window.getSelection();
      if (selAll) { selAll.removeAllRanges(); selAll.addRange(all); state.savedRange = all.cloneRange(); }
      return;
    }
    if (cmd === "duplicate") { duplicateSelection(); return; }
    if (cmd === "copy") { copySelection(); return; }
    if (cmd === "paste") { pasteFromClipboard(); return; }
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
      state.queued = false;
      state.conflict = null;
      state.serverUpdatedAt = "";
      removeLocalRecord();
      updateOfflineUi();
      state.lastSaved = "";
      if (titleInput) titleInput.value = "";
      editor.innerHTML = "";
      if (A) state.analyses = A.ensureFishboneBranches(A.emptyAnalyses());
      state.snapshots = [];
      closeSnapshotPreview();
      app.setAttribute("data-has-draft", "0");
      renderSources();
      renderAnalysisPanel();
      renderSnapshots();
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

  // ---- offline work: local draft, sync queue, conflicts, device data -------
  function localKeyName() {
    return OF ? OF.localKey(state.signedIn, cfg.userId || "") : "";
  }

  function readLocalRecord() {
    if (!OF) return null;
    try {
      var raw = window.localStorage.getItem(localKeyName());
      return OF.parseRecord(raw);
    } catch (e) { return null; }
  }

  function writeLocalRecord(payload, opts) {
    if (!OF) return false;
    var options = opts || {};
    var rec = OF.makeRecord(payload, {
      key: OF.draftKey(state.signedIn, cfg.userId || ""),
      baseUpdatedAt: options.baseUpdatedAt !== undefined ? options.baseUpdatedAt : state.serverUpdatedAt,
      pending: options.pending === true,
      queuedAt: options.queuedAt || Date.now(),
      conflict: options.conflict === true
    });
    if (!rec) return false;
    var raw = OF.serializeRecord(rec);
    if (OF.byteLength(raw) > OF.MAX_LOCAL_BYTES) return false;
    try {
      window.localStorage.setItem(localKeyName(), raw);
      return true;
    } catch (e) { return false; }
  }

  function removeLocalRecord() {
    try { window.localStorage.removeItem(localKeyName()); } catch (e) { /* storage unavailable */ }
  }

  function persistGuestDraft(payload) {
    return writeLocalRecord(payload || collectPayload(), { pending: false, baseUpdatedAt: "" });
  }

  function queueLocalDraftPayload(payload, opts) {
    if (!OF) return false;
    var options = opts || {};
    var ok = writeLocalRecord(payload, {
      baseUpdatedAt: options.baseUpdatedAt !== undefined ? options.baseUpdatedAt : state.serverUpdatedAt,
      pending: true,
      queuedAt: Date.now(),
      conflict: options.conflict === true
    });
    if (!ok) return false;
    state.queued = true;
    state.conflict = options.conflict ? (options.conflictInfo || state.conflict) : null;
    return true;
  }

  function putDraftPayload(payload) {
    return fetch("/api/write/draft", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-csrf-token": csrf, accept: "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { res: res, data: data };
      });
    });
  }

  function applyDraftContent(d, withSnapshots) {
    if (!d) return;
    if (titleInput) titleInput.value = typeof d.title === "string" ? d.title : "";
    state.docLang = M.LANGS.indexOf(d.docLang) !== -1 ? d.docLang : (cfg.docLang || "ar");
    state.citationStyle = M.STYLES.indexOf(d.citationStyle) !== -1 ? d.citationStyle : "apa";
    if (docLangSel) docLangSel.value = state.docLang;
    if (styleSel) styleSel.value = state.citationStyle;
    editor.innerHTML = d.html ? sanitizeClientHtml(String(d.html)) : "";
    state.sources = Array.isArray(d.sources) ? d.sources.map(normalizeClientSource).filter(Boolean) : [];
    if (A) state.analyses = A.ensureFishboneBranches(A.normalizeAnalyses(d.analyses));
    if (SN && withSnapshots) state.snapshots = SN.normalizeSnapshots(d.snapshots);
    applyDocLang();
    hydrateImages();
    state.ready = true;
    renderSources();
    renderAnalysisPanel();
    renderSnapshots();
    refreshAnalysis();
    if (SN) {
      state.autoSignature = SN.signature(currentDraftContent());
      state.autoLastAt = Date.now();
    }
    if (SEM) scheduleSemanticIndex(650);
    if (GAP) scheduleGapScan(700);
  }

  function updateOfflineUi() {
    if (!offlineBar && !offlineStatusEl) return;
    var code = OF
      ? OF.statusCode({ online: state.online, signedIn: state.signedIn, syncing: state.syncing, queued: state.queued, conflict: state.conflict })
      : (state.online ? "synced" : "offline");
    var labels = {
      conflict: S.offlineStatusConflict || "",
      offline: S.offlineStatusOffline || "",
      syncing: S.offlineStatusSyncing || "",
      synced: S.offlineStatusSynced || "",
      guest: state.online ? (S.offlineStatusGuestOnline || "") : (S.offlineStatusOffline || "")
    };
    if (offlineBar) {
      offlineBar.setAttribute("data-state", code);
      offlineBar.setAttribute("data-queued", state.queued ? "1" : "0");
    }
    if (offlineStatusEl) offlineStatusEl.textContent = labels[code] || S.offlineStatusOnline || "";
    if (offlineQueueText) offlineQueueText.hidden = !(state.signedIn && state.queued && !state.conflict);
    if (offlineConflictBox) offlineConflictBox.hidden = !state.conflict;
    if (offlineConflictText && state.conflict) {
      offlineConflictText.textContent = formatTemplate(S.offlineConflictText || "{name}", "name", state.conflict.name || "");
    }
  }

  function handleSyncConflict(rec, data) {
    var queuedPayload = JSON.parse(JSON.stringify(rec.draft));
    var conflictName = S.offlineConflictName || "Offline work copy";
    if (SN) {
      var existing = null;
      for (var i = 0; i < state.snapshots.length; i++) {
        if (state.snapshots[i].name === conflictName) { existing = state.snapshots[i]; break; }
      }
      if (!existing) {
        var snap = SN.makeSnapshot({
          title: queuedPayload.title,
          docLang: queuedPayload.docLang,
          citationStyle: queuedPayload.citationStyle,
          html: queuedPayload.html,
          sources: queuedPayload.sources,
          analyses: queuedPayload.analyses
        }, { seq: SN.nextSeq(state.snapshots), name: conflictName, auto: true });
        var added = SN.addSnapshot(state.snapshots, snap);
        if (added.ok) state.snapshots = added.list;
      }
      queuedPayload.snapshots = state.snapshots;
    }
    state.conflict = {
      serverDraft: data.draft,
      serverUpdatedAt: data.updated_at || "",
      exists: data.exists === true,
      name: conflictName,
      queuedDraft: queuedPayload,
      baseUpdatedAt: rec.baseUpdatedAt || ""
    };
    state.queued = true;
    state.syncing = false;
    state.online = navigator.onLine !== false;
    state.serverUpdatedAt = data.updated_at || state.serverUpdatedAt;
    writeLocalRecord(queuedPayload, { pending: true, baseUpdatedAt: rec.baseUpdatedAt || "", queuedAt: rec.queuedAt, conflict: true });
    state.lastSaved = JSON.stringify(queuedPayload);
    state.dirty = false;
    renderSnapshots();
    updateOfflineUi();
  }

  function syncQueuedDraft(serverData) {
    if (!state.signedIn || !OF || state.syncing) return Promise.resolve(false);
    if (state.conflict) { updateOfflineUi(); return Promise.resolve(false); }
    var rec = readLocalRecord();
    if (!rec || !rec.pending || !rec.draft) {
      state.queued = false;
      updateOfflineUi();
      return Promise.resolve(false);
    }
    state.syncing = true;
    state.queued = true;
    updateOfflineUi();
    var proceed;
    if (serverData && serverData.draft) {
      proceed = Promise.resolve({ res: { ok: true, status: 200 }, data: serverData });
    } else {
      proceed = fetch("/api/write/draft", { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return { res: res, data: data };
        });
      });
    }
    return proceed.then(function (result) {
      if (!result.res.ok || !result.data || !result.data.draft) throw new Error("sync_get_failed");
      var data = result.data;
      var queuedPayload = rec.draft;
      var baseAt = rec.baseUpdatedAt || state.serverUpdatedAt || "";
      if (OF.hasConflict({
        exists: data.exists === true,
        baseUpdatedAt: baseAt,
        serverUpdatedAt: data.updated_at || "",
        queuedSignature: OF.signature(queuedPayload),
        serverSignature: OF.signature(data.draft)
      })) {
        state.syncing = false;
        handleSyncConflict(rec, data);
        return false;
      }
      return putDraftPayload(queuedPayload).then(function (putResult) {
        state.syncing = false;
        if (putResult.res.status === 401) {
          state.signedIn = false;
          app.setAttribute("data-signed-in", "0");
          setStatus(S.sessionExpired || "", "error");
          updateOfflineUi();
          return false;
        }
        if (!putResult.res.ok) {
          var code = putResult.data && putResult.data.error && putResult.data.error.code;
          setStatus(code === "draft_too_large" ? (S.limitError || "") : (S.saveError || ""), "error");
          updateOfflineUi();
          return false;
        }
        state.online = true;
        state.serverUpdatedAt = putResult.data && putResult.data.updated_at ? putResult.data.updated_at : state.serverUpdatedAt;
        state.queued = false;
        state.conflict = null;
        var json = JSON.stringify(queuedPayload);
        state.lastSaved = json;
        state.dirty = false;
        writeLocalRecord(queuedPayload, { pending: false, baseUpdatedAt: state.serverUpdatedAt });
        if (putResult.data && putResult.data.updated_at) app.setAttribute("data-saved-at", putResult.data.updated_at);
        setStatus(S.saved || "", "saved");
        var currentJson = JSON.stringify(collectPayload());
        if (currentJson !== json) {
          state.dirty = true;
          queueLocalDraftPayload(collectPayload(), { baseUpdatedAt: state.serverUpdatedAt, conflict: false });
          scheduleSave();
        }
        updateOfflineUi();
        return true;
      });
    }).catch(function () {
      state.syncing = false;
      state.online = false;
      updateOfflineUi();
      return false;
    });
  }

  function resolveConflictUseMine() {
    if (!state.conflict || !OF || state.syncing) return;
    var payload = state.conflict.queuedDraft ? JSON.parse(JSON.stringify(state.conflict.queuedDraft)) : collectPayload();
    payload.snapshots = state.snapshots;
    state.syncing = true;
    updateOfflineUi();
    putDraftPayload(payload).then(function (result) {
      state.syncing = false;
      if (result.res.status === 401) {
        state.signedIn = false;
        app.setAttribute("data-signed-in", "0");
        setStatus(S.sessionExpired || "", "error");
        updateOfflineUi();
        return;
      }
      if (!result.res.ok) {
        var code = result.data && result.data.error && result.data.error.code;
        setStatus(code === "draft_too_large" ? (S.limitError || "") : (S.saveError || ""), "error");
        updateOfflineUi();
        return;
      }
      state.online = true;
      state.conflict = null;
      state.queued = false;
      state.serverUpdatedAt = result.data && result.data.updated_at ? result.data.updated_at : state.serverUpdatedAt;
      state.lastSaved = JSON.stringify(payload);
      state.dirty = false;
      writeLocalRecord(payload, { pending: false, baseUpdatedAt: state.serverUpdatedAt });
      setStatus(S.saved || "", "saved");
      updateOfflineUi();
      if (JSON.stringify(collectPayload()) !== state.lastSaved) scheduleSave();
    }).catch(function () {
      state.syncing = false;
      state.online = false;
      updateOfflineUi();
      setStatus(S.offlineStatusOffline || "", "offline");
    });
  }

  function resolveConflictUseServer() {
    if (!state.conflict) return;
    var chosen = state.conflict;
    var keepSnapshots = state.snapshots.slice();
    state.conflict = null;
    state.queued = false;
    state.syncing = false;
    state.dirty = false;
    state.online = navigator.onLine !== false;
    state.serverUpdatedAt = chosen.serverUpdatedAt || "";
    applyDraftContent(chosen.serverDraft, false);
    if (SN) {
      state.snapshots = SN.normalizeSnapshots((chosen.serverDraft.snapshots || []).concat(keepSnapshots));
      renderSnapshots();
    }
    state.lastSaved = JSON.stringify(collectPayload());
    writeLocalRecord(collectPayload(), { pending: false, baseUpdatedAt: state.serverUpdatedAt });
    setStatus(S.offlineStatusSynced || "", "saved");
    updateOfflineUi();
  }

  function openOfflineClearDialog() {
    if (!OF) return;
    if (!showSnapshotDialog(offlineClearDialog)) {
      if (window.confirm(S.offlineClearBody || "")) clearLocalEditorData();
    }
  }

  function deleteEditorDb(name) {
    return new Promise(function (resolve) {
      try {
        if (!window.indexedDB) { resolve(); return; }
        var req = window.indexedDB.deleteDatabase(name);
        var done = false;
        function finish() { if (!done) { done = true; resolve(); } }
        req.onsuccess = finish;
        req.onerror = finish;
        req.onblocked = finish;
        setTimeout(finish, 1000);
      } catch (e) { resolve(); }
    });
  }

  function clearLocalEditorData() {
    if (!OF) return Promise.resolve(false);
    try {
      var remove = [];
      for (var i = 0; i < window.localStorage.length; i++) {
        var key = window.localStorage.key(i);
        if (key && (key.indexOf(OF.LOCAL_PREFIX) === 0 || OF.LOCAL_KEYS.indexOf(key) !== -1)) remove.push(key);
      }
      for (var r = 0; r < remove.length; r++) window.localStorage.removeItem(remove[r]);
    } catch (e) { /* storage unavailable */ }
    removeLocalRecord();
    state.queued = false;
    state.conflict = null;
    state.syncing = false;
    state.dirty = false;
    closeSnapshotPreview();
    closePdfPanel();
    if (!state.signedIn) {
      state.snapshots = [];
      if (A) {
        state.analyses = A.ensureFishboneBranches(A.emptyAnalyses());
        renderAnalysisPanel();
      }
      renderSnapshots();
    } else {
      renderSnapshots();
    }
    closeAllLocalDbs();
    return Promise.all(OF.LOCAL_DBS.map(deleteEditorDb)).then(function () {
      imageDbPromise = null;
      pdfDbPromise = null;
      snapDbPromise = null;
      state.pdfErrors = {};
      for (var id in state.imageUrls) { try { URL.revokeObjectURL(state.imageUrls[id]); } catch (e) { /* ignore */ } }
      state.imageUrls = {};
      var figs = editor.querySelectorAll("figure[data-image-id]");
      for (var f = 0; f < figs.length; f++) markFigureMissing(figs[f], figs[f].querySelector("img"));
      state.lastSaved = JSON.stringify(collectPayload());
      if (offlineClearStatus) offlineClearStatus.textContent = S.offlineClearStatus || "";
      updateOfflineUi();
      return true;
    });
  }

  function closeAllLocalDbs() {
    [imageDbPromise, pdfDbPromise, snapDbPromise].forEach(function (promise) {
      if (!promise) return;
      try { promise.then(function (db) { try { if (db && db.close) db.close(); } catch (e) { /* ignore */ } }); } catch (e) { /* ignore */ }
    });
  }

  function registerOfflineWorker() {
    if (!("serviceWorker" in navigator)) return;
    try {
      var version = cfg.offlineVersion || "1";
      navigator.serviceWorker.register("/write-sw.js?v=" + encodeURIComponent(version), { scope: "/", updateViaCache: "none" }).then(function () {
        return navigator.serviceWorker.ready;
      }).then(function (reg) {
        var worker = reg.active || navigator.serviceWorker.controller;
        if (worker) worker.postMessage({ type: "warm", url: location.href });
      }).catch(function () { /* page still works when the worker is not available */ });
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        var worker = navigator.serviceWorker.controller;
        if (worker) worker.postMessage({ type: "warm", url: location.href });
      });
    } catch (e) { /* page still works without service worker support */ }
  }

  function initOfflineUi() {
    if (!OF || state.isShared) return;
    updateOfflineUi();
    if (offlineUseMineBtn) offlineUseMineBtn.addEventListener("click", resolveConflictUseMine);
    if (offlineUseServerBtn) offlineUseServerBtn.addEventListener("click", resolveConflictUseServer);
    if (offlineClearBtn) offlineClearBtn.addEventListener("click", openOfflineClearDialog);
    if (offlineClearCancel) offlineClearCancel.addEventListener("click", function () { closeSnapshotDialog(offlineClearDialog); });
    if (offlineClearConfirm) offlineClearConfirm.addEventListener("click", function () {
      closeSnapshotDialog(offlineClearDialog);
      clearLocalEditorData();
    });
    window.addEventListener("online", function () {
      state.online = true;
      updateOfflineUi();
      if (state.signedIn && state.queued && !state.conflict) syncQueuedDraft();
      else if (state.signedIn && state.dirty && !state.conflict) saveNow();
      else if (state.signedIn && !state.conflict) setStatus(S.saved || "", "saved");
      else if (!state.signedIn) setStatus(S.guestStatus || "", "guest");
    });
    window.addEventListener("offline", function () {
      state.online = false;
      if (state.ready) {
        var payload = collectPayload();
        var json = JSON.stringify(payload);
        if (state.signedIn) {
          if (!state.conflict && (state.queued || state.dirty || json !== state.lastSaved)) {
            if (queueLocalDraftPayload(payload, { baseUpdatedAt: state.serverUpdatedAt, conflict: false })) {
              state.lastSaved = json;
              state.dirty = false;
            }
          } else if (!state.conflict) {
            writeLocalRecord(payload, { pending: false, baseUpdatedAt: state.serverUpdatedAt });
          }
        } else {
          persistGuestDraft(payload);
        }
        setStatus(S.offlineStatusOffline || "", "offline");
      }
      updateOfflineUi();
    });
    if (!state.syncRetryInterval) {
      state.syncRetryInterval = setInterval(function () {
        if (!OF || !state.signedIn || !state.ready || state.syncing || state.conflict || !state.queued) return;
        if (navigator.onLine === false) return;
        state.online = true;
        syncQueuedDraft();
      }, 5000);
    }
    registerOfflineWorker();
  }

  // ---- saved snapshots (manual + automatic copies inside draft JSON) ------
  function setSnapshotStatus(text, kind) {
    if (!snapshotStatusEl) return;
    snapshotStatusEl.textContent = text || "";
    snapshotStatusEl.setAttribute("data-kind", kind || "");
  }

  function formatSnapshotDate(iso) {
    try {
      var loc = state.docLang === "ar" ? "ar" : state.docLang === "fr" ? "fr" : "en";
      return new Date(iso).toLocaleString(loc, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (e) { return iso || ""; }
  }

  function formatSnapshotWords(n) {
    return String(S.snapshotWords || "{n}").replace("{n}", String(n || 0));
  }

  function snapshotById(id) {
    for (var i = 0; i < state.snapshots.length; i++) {
      if (state.snapshots[i].id === id) return state.snapshots[i];
    }
    return null;
  }

  function snapshotDisplayName(snap) {
    return SN ? SN.displayName(snap, S.snapshotAutoName || "Snapshot {n}") : "";
  }

  function snapshotErrorMessage(code) {
    if (code === "snapshot_too_large" || code === "snapshot_total_limit" || code === "persist") return S.snapshotTooLarge || "";
    if (code === "snapshot_limit_named") return S.snapshotLimitNamed || "";
    return S.saveError || "";
  }

  function currentDraftContent() {
    var p = collectPayload();
    return {
      title: p.title,
      docLang: p.docLang,
      citationStyle: p.citationStyle,
      html: p.html,
      sources: p.sources,
      analyses: p.analyses
    };
  }

  function openSnapshotDb() {
    if (snapDbPromise) return snapDbPromise;
    snapDbPromise = new Promise(function (resolve, reject) {
      try {
        if (!window.indexedDB) { reject(new Error("no_indexeddb")); return; }
        var req = window.indexedDB.open(SNAP_DB, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(SNAP_STORE)) db.createObjectStore(SNAP_STORE, { keyPath: "key" });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error("idb_error")); };
      } catch (e) { reject(e); }
    });
    return snapDbPromise;
  }
  function idbGetGuestSnapshots() {
    return openSnapshotDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(SNAP_STORE, "readonly");
        var req = tx.objectStore(SNAP_STORE).get(SNAP_GUEST_ID);
        req.onsuccess = function () { resolve(req.result && Array.isArray(req.result.list) ? req.result.list : null); };
        req.onerror = function () { reject(req.error || new Error("idb_error")); };
      });
    });
  }
  function idbPutGuestSnapshots(list) {
    return openSnapshotDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(SNAP_STORE, "readwrite");
        tx.objectStore(SNAP_STORE).put({ key: SNAP_GUEST_ID, list: list });
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error || new Error("idb_error")); };
        tx.onabort = function () { reject(tx.error || new Error("idb_abort")); };
      });
    });
  }
  function readLocalSnapshots() {
    try {
      var raw = window.localStorage.getItem(SNAP_LOCAL_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }
  function loadGuestSnapshots() {
    return idbGetGuestSnapshots().then(function (list) {
      if (list && list.length) return list;
      return readLocalSnapshots();
    }).catch(function () { return readLocalSnapshots(); });
  }
  function saveGuestSnapshots() {
    var raw = JSON.stringify(state.snapshots);
    var lsOk = true;
    try { window.localStorage.setItem(SNAP_LOCAL_KEY, raw); } catch (e) { lsOk = false; }
    return idbPutGuestSnapshots(state.snapshots).then(function () { return true; }).catch(function () { return lsOk; });
  }
  function persistSnapshots() {
    return state.signedIn ? saveNow() : saveGuestSnapshots();
  }

  function makeSnapshotButton(label, action, id, className, ariaLabel) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = className || "write-btn write-btn-small";
    btn.textContent = label || "";
    btn.setAttribute("data-snapshot-action", action);
    btn.setAttribute("data-snapshot-id", id);
    if (ariaLabel) btn.setAttribute("aria-label", ariaLabel);
    return btn;
  }

  function renderSnapshots() {
    if (!SN || !snapshotList) return;
    if (state.snapshotPreviewId && !snapshotById(state.snapshotPreviewId)) closeSnapshotPreview();
    snapshotList.innerHTML = "";
    if (snapshotEmpty) snapshotEmpty.hidden = state.snapshots.length > 0;
    for (var i = 0; i < state.snapshots.length; i++) {
      (function (snap) {
        var display = snapshotDisplayName(snap);
        var li = document.createElement("li");
        li.className = "write-snapshot-item";
        li.setAttribute("data-snapshot-id", snap.id);
        if (snap.auto) li.setAttribute("data-snapshot-auto", "1");
        var head = document.createElement("div");
        head.className = "write-snapshot-head";
        var title = document.createElement("strong");
        title.className = "write-snapshot-title";
        title.textContent = display;
        title.setAttribute("dir", "auto");
        var meta = document.createElement("span");
        meta.className = "write-snapshot-meta";
        meta.textContent = formatSnapshotDate(snap.createdAt) + " · " + formatSnapshotWords(snap.words);
        head.appendChild(title);
        head.appendChild(meta);
        li.appendChild(head);

        var renameRow = document.createElement("div");
        renameRow.className = "write-snapshot-rename-row";
        var renameInput = document.createElement("input");
        renameInput.type = "text";
        renameInput.className = "write-snapshot-rename-input";
        renameInput.maxLength = 80;
        renameInput.value = snap.name || "";
        renameInput.setAttribute("dir", "auto");
        renameInput.setAttribute("placeholder", S.snapshotNameLabel || "");
        renameInput.setAttribute("aria-label", String(S.snapshotNameAria || "").replace("{name}", display));
        var renameBtn = makeSnapshotButton(S.snapshotRename || "", "rename", snap.id);
        renameRow.appendChild(renameInput);
        renameRow.appendChild(renameBtn);
        li.appendChild(renameRow);

        var actions = document.createElement("div");
        actions.className = "write-snapshot-actions";
        actions.appendChild(makeSnapshotButton(S.snapshotPreview || "", "preview", snap.id, "write-btn write-btn-small", String(S.snapshotPreviewAria || "").replace("{name}", display)));
        actions.appendChild(makeSnapshotButton(S.snapshotCompare || "", "compare", snap.id));
        actions.appendChild(makeSnapshotButton(S.snapshotRestore || "", "restore", snap.id));
        actions.appendChild(makeSnapshotButton(S.snapshotDownloadDocx || "", "docx", snap.id));
        actions.appendChild(makeSnapshotButton(S.snapshotDownloadText || "", "text", snap.id));
        actions.appendChild(makeSnapshotButton(S.snapshotDelete || "", "delete", snap.id, "write-btn write-btn-small write-btn-danger"));
        li.appendChild(actions);
        snapshotList.appendChild(li);
      })(state.snapshots[i]);
    }
    if (state.snapshotPreviewId) {
      var current = snapshotById(state.snapshotPreviewId);
      if (current && snapshotPreviewMeta) {
        snapshotPreviewMeta.textContent = snapshotDisplayName(current) + " · " + formatSnapshotDate(current.createdAt) + " · " + formatSnapshotWords(current.words);
      }
    }
  }

  function revokeSnapshotPreviewUrls() {
    if (SEM) scheduleSemanticIndex(900);
    for (var i = 0; i < state.snapshotImageUrls.length; i++) {
      try { URL.revokeObjectURL(state.snapshotImageUrls[i]); } catch (e) { /* ignore */ }
    }
    state.snapshotImageUrls = [];
  }

  function hydrateSnapshotPreview(root) {
    var fmtSpans = root.querySelectorAll("span.w-fmt");
    for (var i = 0; i < fmtSpans.length; i++) syncFmtStyle(fmtSpans[i]);
    var dirNodes = root.querySelectorAll("[data-dir]");
    for (var d = 0; d < dirNodes.length; d++) {
      var dir = dirNodes[d].getAttribute("data-dir");
      if (dir === "rtl" || dir === "ltr") dirNodes[d].style.direction = dir;
    }
    var aligned = root.querySelectorAll("[data-align], [data-before], [data-after]");
    for (var a = 0; a < aligned.length; a++) syncBlockStyle(aligned[a]);
    var figs = root.querySelectorAll("figure[data-image-id]");
    for (var f = 0; f < figs.length; f++) {
      (function (fig) {
        applyFigureStyle(fig);
        fig.classList.remove("is-missing");
        var id = fig.getAttribute("data-image-id") || "";
        var img = fig.querySelector("img");
        if (!id || !IMG_ID_RE.test(id)) { markFigureMissing(fig, img); return; }
        idbGetImage(id).then(function (rec) {
          if (!snapshotPreviewBody || !snapshotPreviewBody.contains(fig)) return;
          if (!rec || !rec.blob) { markFigureMissing(fig, img); return; }
          var url = URL.createObjectURL(rec.blob);
          state.snapshotImageUrls.push(url);
          if (img) img.src = url;
          fig.classList.remove("is-missing");
          fig.removeAttribute("data-missing-text");
        }).catch(function () { markFigureMissing(fig, img); });
      })(figs[f]);
    }
  }

  function openSnapshotPreview(id) {
    var snap = snapshotById(id);
    if (!snap || !SN || !snapshotPreview) return;
    state.snapshotPreviewId = id;
    revokeSnapshotPreviewUrls();
    snapshotPreview.hidden = false;
    if (snapshotPreviewTitle) snapshotPreviewTitle.textContent = S.snapshotPreviewTitle || "";
    if (snapshotPreviewMeta) snapshotPreviewMeta.textContent = snapshotDisplayName(snap) + " · " + formatSnapshotDate(snap.createdAt) + " · " + formatSnapshotWords(snap.words);
    if (snapshotPreviewBody) {
      snapshotPreviewBody.innerHTML = "";
      if (snap.content.title) {
        var docTitle = document.createElement("p");
        docTitle.className = "write-snapshot-doc-title";
        docTitle.textContent = snap.content.title;
        snapshotPreviewBody.appendChild(docTitle);
      }
      var wrap = document.createElement("div");
      wrap.className = "write-snapshot-rendered";
      wrap.setAttribute("dir", snap.content.docLang === "ar" ? "rtl" : "ltr");
      wrap.setAttribute("lang", snap.content.docLang || state.docLang);
      wrap.innerHTML = snap.content.html ? sanitizeClientHtml(String(snap.content.html)) : "";
      snapshotPreviewBody.appendChild(wrap);
      hydrateSnapshotPreview(wrap);
    }
    if (snapshotCompareBox) snapshotCompareBox.hidden = true;
    if (snapshotCompareList) snapshotCompareList.innerHTML = "";
    if (snapshotCompareSummary) snapshotCompareSummary.textContent = "";
    if (snapshotCompareEmpty) snapshotCompareEmpty.hidden = true;
  }

  function closeSnapshotPreview() {
    state.snapshotPreviewId = "";
    revokeSnapshotPreviewUrls();
    if (snapshotPreview) snapshotPreview.hidden = true;
    if (snapshotPreviewBody) snapshotPreviewBody.innerHTML = "";
    if (snapshotCompareBox) snapshotCompareBox.hidden = true;
    if (snapshotCompareList) snapshotCompareList.innerHTML = "";
  }

  function runSnapshotCompare() {
    var snap = snapshotById(state.snapshotPreviewId);
    if (!snap || !SN || !snapshotCompareBox || !snapshotCompareList) return;
    var current = currentDraftContent();
    var diff = SN.diffHtml(snap.content.html || "", current.html || "");
    snapshotCompareBox.hidden = false;
    if (snapshotCompareSummary) {
      snapshotCompareSummary.textContent = String(S.snapshotCompareSummary || "{added} · {removed}")
        .replace("{added}", String(diff.added))
        .replace("{removed}", String(diff.removed));
    }
    if (snapshotCompareEmpty) snapshotCompareEmpty.hidden = diff.added + diff.removed > 0;
    snapshotCompareList.innerHTML = "";
    for (var i = 0; i < diff.entries.length; i++) {
      var entry = diff.entries[i];
      var li = document.createElement("li");
      li.className = "write-snapshot-diff write-snapshot-diff-" + entry.type;
      li.setAttribute("data-diff-type", entry.type);
      var tag = document.createElement("span");
      tag.className = "write-snapshot-diff-tag";
      tag.textContent = entry.type === "added" ? (S.snapshotAdded || "") : entry.type === "removed" ? (S.snapshotRemoved || "") : (S.snapshotUnchanged || "");
      var text = document.createElement("span");
      text.className = "write-snapshot-diff-text";
      text.setAttribute("dir", "auto");
      text.textContent = entry.text;
      li.appendChild(tag);
      li.appendChild(text);
      snapshotCompareList.appendChild(li);
    }
  }

  function triggerBlobDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function safeSnapshotFileBase(snap) {
    var base = snap.content.title || snapshotDisplayName(snap) || "snapshot";
    return String(base).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "snapshot";
  }

  function collectSnapshotImages(ids) {
    var images = [];
    var chain = Promise.resolve();
    var list = Array.isArray(ids) ? ids : [];
    list.forEach(function (id) {
      chain = chain.then(function () {
        return idbGetImage(id).then(function (rec) {
          if (!rec || !rec.blob) return null;
          return blobToBase64(rec.blob).then(function (data) {
            images.push({ id: id, mime: rec.mime || rec.blob.type, data: data, width: rec.width || 400, height: rec.height || 300 });
          });
        }).catch(function () { /* missing image stays a clear line in docx */ });
      });
    });
    return chain.then(function () { return images; });
  }

  var snapshotExporting = false;
  function downloadSnapshotDocx(id) {
    var snap = snapshotById(id);
    if (!snap || snapshotExporting) return;
    snapshotExporting = true;
    setSnapshotStatus(S.exporting || "", "note");
    var headers = { "content-type": "application/json", accept: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
    if (csrf) headers["x-csrf-token"] = csrf;
    collectSnapshotImages(snap.images || []).then(function (images) {
      var payload = {
        title: snap.content.title || snapshotDisplayName(snap),
        docLang: snap.content.docLang,
        citationStyle: snap.content.citationStyle,
        html: snap.content.html,
        sources: snap.content.sources,
        analyses: snap.content.analyses,
        includeReport: false,
        images: images
      };
      return fetch("/api/write/export", {
        method: "POST",
        credentials: "same-origin",
        headers: headers,
        body: JSON.stringify(payload)
      });
    }).then(function (res) {
      if (!res.ok) throw new Error("export_failed");
      return res.blob().then(function (blob) {
        return { blob: blob, filename: downloadFilename(res.headers.get("content-disposition") || "") || (safeSnapshotFileBase(snap) + ".docx") };
      });
    }).then(function (result) {
      triggerBlobDownload(result.blob, result.filename);
      setSnapshotStatus(S.exported || "", "ok");
    }).catch(function () {
      setSnapshotStatus(S.exportError || "", "error");
    }).then(function () {
      snapshotExporting = false;
    });
  }

  function downloadSnapshotText(id) {
    var snap = snapshotById(id);
    if (!snap || !SN) return;
    var blob = new Blob([SN.plainTextExport(snap)], { type: "text/plain;charset=utf-8" });
    triggerBlobDownload(blob, safeSnapshotFileBase(snap) + ".txt");
  }

  function createSnapshot(options) {
    if (!SN || state.snapshotBusy) return Promise.resolve(null);
    var opts = options || {};
    var content = currentDraftContent();
    var snap = SN.makeSnapshot(content, {
      seq: SN.nextSeq(state.snapshots),
      name: opts.name || "",
      auto: opts.auto === true
    });
    var before = state.snapshots;
    var result = SN.addSnapshot(before, snap);
    if (!result.ok) {
      setSnapshotStatus(snapshotErrorMessage(result.code), "error");
      return Promise.resolve(null);
    }
    state.snapshots = result.list;
    renderSnapshots();
    state.snapshotBusy = true;
    return persistSnapshots().then(function (ok) {
      state.snapshotBusy = false;
      if (!ok) {
        state.snapshots = before;
        renderSnapshots();
        setSnapshotStatus(snapshotErrorMessage("persist"), "error");
        return null;
      }
      state.autoSignature = SN.signature(content);
      state.autoLastAt = Date.now();
      if (opts.auto) {
        setSnapshotStatus(S.snapshotAutoDone || "", "ok");
      } else {
        if (snapshotNameInput) snapshotNameInput.value = "";
        setSnapshotStatus(S.snapshotSaved || "", "ok");
      }
      return snap;
    }).catch(function () {
      state.snapshotBusy = false;
      state.snapshots = before;
      renderSnapshots();
      setSnapshotStatus(snapshotErrorMessage("persist"), "error");
      return null;
    });
  }

  function renameSnapshotAction(id, value) {
    if (!SN) return;
    var before = state.snapshots;
    state.snapshots = SN.renameSnapshot(before, id, value);
    renderSnapshots();
    persistSnapshots().then(function (ok) {
      if (!ok) {
        state.snapshots = before;
        renderSnapshots();
        setSnapshotStatus(S.saveError || "", "error");
        return;
      }
      setSnapshotStatus(S.snapshotSaved || "", "ok");
    }).catch(function () {
      state.snapshots = before;
      renderSnapshots();
      setSnapshotStatus(S.saveError || "", "error");
    });
  }

  function showSnapshotDialog(dialog) {
    if (dialog && typeof dialog.showModal === "function") {
      try { dialog.showModal(); return true; } catch (e) { /* fall through */ }
    }
    return false;
  }
  function closeSnapshotDialog(dialog) {
    if (dialog && dialog.close) { try { dialog.close(); } catch (e) { /* ignore */ } }
  }

  function openSnapshotRestoreDialog(id) {
    var snap = snapshotById(id);
    if (!snap) return;
    state.snapshotPendingRestore = id;
    if (snapshotRestoreBody) {
      snapshotRestoreBody.textContent = String(S.snapshotRestoreBody || "{name}").replace("{name}", snapshotDisplayName(snap));
    }
    if (!showSnapshotDialog(snapshotRestoreDialog)) {
      if (window.confirm(snapshotRestoreBody ? snapshotRestoreBody.textContent : "")) restoreSnapshot(id);
    }
  }

  function openSnapshotDeleteDialog(id) {
    var snap = snapshotById(id);
    if (!snap) return;
    state.snapshotPendingDelete = id;
    if (snapshotDeleteBody) {
      snapshotDeleteBody.textContent = String(S.snapshotDeleteBody || "{name}").replace("{name}", snapshotDisplayName(snap));
    }
    if (!showSnapshotDialog(snapshotDeleteDialog)) {
      if (window.confirm(snapshotDeleteBody ? snapshotDeleteBody.textContent : "")) deleteSnapshot(id);
    }
  }

  function deleteSnapshot(id) {
    if (!SN) return;
    var before = state.snapshots;
    state.snapshots = SN.removeSnapshot(before, id);
    if (state.snapshotPreviewId === id) closeSnapshotPreview();
    renderSnapshots();
    persistSnapshots().then(function (ok) {
      if (!ok) {
        state.snapshots = before;
        renderSnapshots();
        setSnapshotStatus(S.saveError || "", "error");
        return;
      }
      setSnapshotStatus(S.snapshotDeleted || "", "ok");
    }).catch(function () {
      state.snapshots = before;
      renderSnapshots();
      setSnapshotStatus(S.saveError || "", "error");
    });
  }

  function applySnapshotContent(content) {
    var c = content || {};
    if (titleInput) titleInput.value = typeof c.title === "string" ? c.title : "";
    state.docLang = M.LANGS.indexOf(c.docLang) !== -1 ? c.docLang : (cfg.docLang || "ar");
    state.citationStyle = M.STYLES.indexOf(c.citationStyle) !== -1 ? c.citationStyle : "apa";
    if (docLangSel) docLangSel.value = state.docLang;
    if (styleSel) styleSel.value = state.citationStyle;
    editor.innerHTML = c.html ? sanitizeClientHtml(String(c.html)) : "";
    state.sources = Array.isArray(c.sources) ? c.sources.map(normalizeClientSource).filter(Boolean) : [];
    if (A) state.analyses = A.ensureFishboneBranches(A.normalizeAnalyses(c.analyses));
    applyDocLang();
    hydrateImages();
    renderSources();
    renderAnalysisPanel();
    refreshAnalysis();
    if (!state.signedIn && A) saveLocalAnalyses();
  }

  function restoreSnapshot(id) {
    var snap = snapshotById(id);
    if (!snap || !SN || state.snapshotBusy) return Promise.resolve(false);
    state.snapshotBusy = true;
    var before = state.snapshots;
    var content = currentDraftContent();
    var autoSnap = SN.makeSnapshot(content, { seq: SN.nextSeq(before), auto: true });
    var added = SN.addSnapshot(before, autoSnap);
    if (!added.ok) {
      state.snapshotBusy = false;
      setSnapshotStatus(snapshotErrorMessage(added.code), "error");
      return Promise.resolve(false);
    }
    state.snapshots = added.list;
    renderSnapshots();
    return persistSnapshots().then(function (ok) {
      if (!ok) {
        state.snapshots = before;
        renderSnapshots();
        state.snapshotBusy = false;
        setSnapshotStatus(S.snapshotRestoreFailed || "", "error");
        return false;
      }
      applySnapshotContent(snap.content);
      state.autoSignature = SN.signature(currentDraftContent());
      state.autoLastAt = Date.now();
      closeSnapshotPreview();
      if (state.signedIn) {
        if (state.timer) { clearTimeout(state.timer); state.timer = null; }
        saveNow();
      }
      state.snapshotBusy = false;
      setSnapshotStatus(S.snapshotRestoreDone || "", "ok");
      return true;
    }).catch(function () {
      state.snapshots = before;
      renderSnapshots();
      state.snapshotBusy = false;
      setSnapshotStatus(S.snapshotRestoreFailed || "", "error");
      return false;
    });
  }

  function snapshotAutoTick() {
    if (!SN || !state.ready || state.snapshotBusy) return;
    var content = currentDraftContent();
    var sig = SN.signature(content);
    var now = Date.now();
    if (!SN.shouldAutoSnapshot(state.autoSignature, sig, state.autoLastAt, now)) return;
    state.autoLastAt = now;
    var snap = SN.makeSnapshot(content, { seq: SN.nextSeq(state.snapshots), auto: true });
    var before = state.snapshots;
    var result = SN.addSnapshot(before, snap);
    if (!result.ok) {
      setSnapshotStatus(S.snapshotAutoFailed || "", "error");
      return;
    }
    state.snapshots = result.list;
    renderSnapshots();
    state.snapshotBusy = true;
    persistSnapshots().then(function (ok) {
      state.snapshotBusy = false;
      if (!ok) {
        state.snapshots = before;
        renderSnapshots();
        setSnapshotStatus(S.snapshotAutoFailed || "", "error");
        return;
      }
      state.autoSignature = sig;
      setSnapshotStatus(S.snapshotAutoDone || "", "ok");
    }).catch(function () {
      state.snapshotBusy = false;
      state.snapshots = before;
      renderSnapshots();
      setSnapshotStatus(S.snapshotAutoFailed || "", "error");
    });
  }

  function initSnapshotUi() {
    if (!SN) return;
    if (snapshotForm) {
      snapshotForm.addEventListener("submit", function (event) {
        event.preventDefault();
        createSnapshot({ name: snapshotNameInput ? snapshotNameInput.value : "", auto: false });
      });
    }
    if (snapshotList) {
      snapshotList.addEventListener("click", function (event) {
        var btn = event.target && event.target.closest ? event.target.closest("button[data-snapshot-action]") : null;
        if (!btn) return;
        var action = btn.getAttribute("data-snapshot-action") || "";
        var id = btn.getAttribute("data-snapshot-id") || "";
        if (action === "preview") openSnapshotPreview(id);
        else if (action === "compare") { openSnapshotPreview(id); runSnapshotCompare(); }
        else if (action === "restore") openSnapshotRestoreDialog(id);
        else if (action === "docx") downloadSnapshotDocx(id);
        else if (action === "text") downloadSnapshotText(id);
        else if (action === "delete") openSnapshotDeleteDialog(id);
        else if (action === "rename") {
          var item = btn.closest ? btn.closest(".write-snapshot-item") : null;
          var input = item ? item.querySelector(".write-snapshot-rename-input") : null;
          renameSnapshotAction(id, input ? input.value : "");
        }
      });
      snapshotList.addEventListener("keydown", function (event) {
        if (event.key !== "Enter") return;
        var target = event.target;
        if (!target || !target.classList || !target.classList.contains("write-snapshot-rename-input")) return;
        event.preventDefault();
        var item = target.closest(".write-snapshot-item");
        var btn = item ? item.querySelector('button[data-snapshot-action="rename"]') : null;
        if (btn) btn.click();
      });
    }
    if (snapshotPreviewClose) snapshotPreviewClose.addEventListener("click", closeSnapshotPreview);
    if (snapshotCompareBtn) snapshotCompareBtn.addEventListener("click", runSnapshotCompare);
    if (snapshotRestoreCancel) snapshotRestoreCancel.addEventListener("click", function () { closeSnapshotDialog(snapshotRestoreDialog); });
    if (snapshotRestoreConfirm) {
      snapshotRestoreConfirm.addEventListener("click", function () {
        var id = state.snapshotPendingRestore;
        state.snapshotPendingRestore = "";
        closeSnapshotDialog(snapshotRestoreDialog);
        if (id) restoreSnapshot(id);
      });
    }
    if (snapshotDeleteCancel) snapshotDeleteCancel.addEventListener("click", function () { closeSnapshotDialog(snapshotDeleteDialog); });
    if (snapshotDeleteConfirm) {
      snapshotDeleteConfirm.addEventListener("click", function () {
        var id = state.snapshotPendingDelete;
        state.snapshotPendingDelete = "";
        closeSnapshotDialog(snapshotDeleteDialog);
        if (id) deleteSnapshot(id);
      });
    }
    renderSnapshots();
    if (!state.autoInterval) state.autoInterval = setInterval(snapshotAutoTick, SN.AUTO_INTERVAL_MS);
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
    collectExportImages().then(function (images) {
      payload.images = images;
      return fetch("/api/write/export", {
        method: "POST",
        credentials: "same-origin",
        headers: headers,
        body: JSON.stringify(payload)
      });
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
  document.addEventListener("selectionchange", function () {
    saveSelection();
    captureCommentSelection();
    if (state.ready) updateWordCount();
  });
  editor.addEventListener("keyup", function () { saveSelection(); recordFocusActivity(); updateTableTools(); });
  editor.addEventListener("mouseup", function () { saveSelection(); recordFocusActivity(); });
  editor.addEventListener("pointerdown", function () { recordFocusActivity(); });
  editor.addEventListener("click", function (event) {
    var fig = event.target && event.target.closest ? event.target.closest("figure.write-figure") : null;
    if (fig) {
      selectFigure(fig.getAttribute("data-image-id") || "");
    } else if (state.selectedFigureId) {
      state.selectedFigureId = null;
      renderImagePanel();
    }
    updateTableTools();
  });
  editor.addEventListener("paste", function (event) {
    var cd = event.clipboardData;
    if (!cd || !cd.items) return;
    var files = [];
    for (var i = 0; i < cd.items.length; i++) {
      var item = cd.items[i];
      if (item && item.kind === "file" && /^image\//i.test(item.type)) {
        var f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length) {
      event.preventDefault();
      insertImageFiles(files);
    }
  });
  editor.addEventListener("dragover", function (event) {
    if (event.dataTransfer && event.dataTransfer.types && Array.prototype.indexOf.call(event.dataTransfer.types, "Files") !== -1) {
      event.preventDefault();
    }
  });
  editor.addEventListener("drop", function (event) {
    var dt = event.dataTransfer;
    if (!dt || !dt.files || !dt.files.length) return;
    var files = [];
    for (var i = 0; i < dt.files.length; i++) {
      if (/^image\//i.test(dt.files[i].type)) files.push(dt.files[i]);
    }
    if (!files.length) return;
    event.preventDefault();
    try {
      var range = document.caretRangeFromPoint ? document.caretRangeFromPoint(event.clientX, event.clientY) : null;
      if (range && editor.contains(range.commonAncestorContainer)) state.savedRange = range.cloneRange();
    } catch (e) { /* ignore */ }
    insertImageFiles(files);
  });
  if (imageInput) {
    imageInput.addEventListener("change", function () {
      if (imageInput.files && imageInput.files.length) insertImageFiles(imageInput.files);
      imageInput.value = "";
    });
  }
  if (imagePanel) {
    imagePanel.addEventListener("mousedown", function (event) {
      if (event.target && event.target.closest && event.target.closest("button")) event.preventDefault();
    });
    imagePanel.addEventListener("click", function (event) {
      var btn = event.target && event.target.closest ? event.target.closest("button") : null;
      if (!btn) return;
      var align = btn.getAttribute("data-image-align");
      if (align) { applySelectedFigure({ "data-align": align }); return; }
      if (btn.getAttribute("data-image-cmd") === "delete") deleteSelectedFigure();
    });
  }
  function applyImageWidthFromPanel() {
    if (!state.selectedFigureId) return;
    var unit = imageUnitSel && imageUnitSel.value === "px" ? "px" : "pct";
    var raw = imageWidthInput ? Number(imageWidthInput.value) : (unit === "px" ? 400 : 100);
    if (!isFinite(raw)) raw = unit === "px" ? 400 : 100;
    raw = unit === "px" ? Math.min(1400, Math.max(40, raw)) : Math.min(100, Math.max(10, raw));
    if (imageWidthInput) imageWidthInput.value = String(Math.round(raw));
    applySelectedFigure({ "data-width-unit": unit, "data-width": String(Math.round(raw)) });
  }
  if (imageWidthInput) imageWidthInput.addEventListener("change", applyImageWidthFromPanel);
  if (imageUnitSel) imageUnitSel.addEventListener("change", applyImageWidthFromPanel);
  if (imageCaptionInput) imageCaptionInput.addEventListener("input", function () { updateSelectedFigureText("caption", imageCaptionInput.value); });
  if (imageAltInput) imageAltInput.addEventListener("input", function () { updateSelectedFigureText("alt", imageAltInput.value); });
  if (tablePanel) {
    tablePanel.addEventListener("mousedown", function (event) {
      if (event.target && event.target.closest && event.target.closest("button")) event.preventDefault();
    });
  }
  if (tableTools) {
    tableTools.addEventListener("mousedown", function (event) {
      if (event.target && event.target.closest && event.target.closest("button")) event.preventDefault();
    });
    tableTools.addEventListener("click", function (event) {
      var btn = event.target && event.target.closest ? event.target.closest("button[data-table-cmd]") : null;
      if (!btn) return;
      tableCommand(btn.getAttribute("data-table-cmd") || "");
    });
  }
  if (tableHeaderColorInput) {
    tableHeaderColorInput.addEventListener("change", function () {
      var cell = activeCellFromSelection() || state.tableCell;
      var table = cell ? closestTable(cell) : null;
      if (!table) return;
      var color = tableHeaderColorInput.value || "#d9e2f3";
      table.setAttribute("data-header-bg", color);
      applyTableStyles(table);
      notifyEditorChanged();
    });
  }
  if (tableInsertBtn) tableInsertBtn.addEventListener("click", insertTableFromPanel);
  if (fontSel) {
    fontSel.addEventListener("change", function () { applyInline({ "data-font": fontSel.value }); });
  }
  if (sizeSel) {
    sizeSel.addEventListener("change", function () { applyInline({ "data-size": sizeSel.value }); });
  }
  if (colorInput) {
    colorInput.addEventListener("change", function () { applyInline({ "data-color": colorInput.value }); });
  }
  if (bgInput) {
    bgInput.addEventListener("change", function () { applyInline({ "data-bg": bgInput.value }); });
  }
  if (lineSel) {
    lineSel.addEventListener("change", function () { applyBlockAttr("data-line", lineSel.value); });
  }
  if (beforeInput) {
    beforeInput.addEventListener("change", function () {
      var v = Number(beforeInput.value);
      applyBlockAttr("data-before", v > 0 ? String(Math.min(144, Math.round(v))) : "");
    });
  }
  if (afterInput) {
    afterInput.addEventListener("change", function () {
      var v = Number(afterInput.value);
      applyBlockAttr("data-after", v > 0 ? String(Math.min(144, Math.round(v))) : "");
    });
  }
  if (replaceAllBtn) replaceAllBtn.addEventListener("click", replaceAllInEditor);
  if (findCloseBtn) findCloseBtn.addEventListener("click", function () { if (findPanel) findPanel.hidden = true; editor.focus(); });
  if (findInput) {
    findInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") { event.preventDefault(); replaceAllInEditor(); }
    });
  }
  window.addEventListener("resize", function () { if (state.ready) updateWordCount(); });

  if (titleInput) {
    titleInput.addEventListener("input", function () { recordFocusActivity(); scheduleSave(); });
  }
  if (docLangSel) {
    docLangSel.addEventListener("change", function () {
      state.docLang = M.LANGS.indexOf(docLangSel.value) !== -1 ? docLangSel.value : "ar";
      applyDocLang();
      refreshCitationTexts();
      renderSources();
      renderAnalysisPanel();
      renderSnapshots();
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
    if (!state.ready) return;
    try {
      if (state.isShared) {
        if (state.canEdit && (state.dirty || state.saving)) saveSharedNow();
        return;
      }
      var payload = collectPayload();
      var json = JSON.stringify(payload);
      if (!state.signedIn) { persistGuestDraft(payload); return; }
      if (state.conflict) {
        queueLocalDraftPayload(payload, { baseUpdatedAt: state.serverUpdatedAt, conflict: true, conflictInfo: state.conflict });
        return;
      }
      if (state.dirty || state.queued || json !== state.lastSaved) {
        queueLocalDraftPayload(payload, { baseUpdatedAt: state.serverUpdatedAt, conflict: false });
        if (state.online && state.dirty && !state.saving) {
          fetch("/api/write/draft", {
            method: "PUT",
            credentials: "same-origin",
            keepalive: true,
            headers: { "content-type": "application/json", "x-csrf-token": csrf },
            body: json
          }).catch(function () {});
        }
      }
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

  // ---- collaboration, permissions, comments and owner sharing -------------
  function formatAll(text, values) {
    var out = String(text || "");
    Object.keys(values).forEach(function (key) {
      out = out.split("{" + key + "}").join(String(values[key]));
    });
    return out;
  }

  function localeTag() {
    return cfg.lang === "en" ? "en-GB" : cfg.lang === "fr" ? "fr-FR" : "ar-EG";
  }

  function formatWhen(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    try {
      return d.toLocaleString(localeTag(), { dateStyle: "medium", timeStyle: "short" });
    } catch (e) {
      return d.toISOString().slice(0, 16).replace("T", " ");
    }
  }

  function formatDay(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    try {
      return d.toLocaleDateString(localeTag(), { dateStyle: "medium" });
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  }

  function sharePath(token) {
    return cfg.lang === "ar" ? "/write/share/" + encodeURIComponent(token) : "/" + cfg.lang + "/write/share/" + encodeURIComponent(token);
  }

  function setCommentStatus(text, kind) {
    if (!commentStatusEl) return;
    commentStatusEl.textContent = text || "";
    commentStatusEl.setAttribute("data-kind", kind || "");
  }

  function setShareStatus(text, kind) {
    if (!shareStatusEl) return;
    shareStatusEl.textContent = text || "";
    shareStatusEl.setAttribute("data-kind", kind || "");
  }

  function applyPermissionMode() {
    if (!state.canEdit) {
      editor.setAttribute("contenteditable", "false");
      editor.setAttribute("aria-readonly", "true");
      app.classList.add("write-readonly");
      if (titleInput) titleInput.readOnly = true;
      if (docLangSel) docLangSel.disabled = true;
      if (styleSel) styleSel.disabled = true;
    } else {
      editor.setAttribute("contenteditable", "true");
      editor.removeAttribute("aria-readonly");
      app.classList.remove("write-readonly");
    }
    if (permissionBar) permissionBar.hidden = false;
    if (permissionTextEl) {
      var isOwner = !state.isShared && state.signedIn;
      permissionTextEl.textContent = isOwner
        ? (S.permissionOwner || "")
        : state.isShared
          ? (state.permission === "read" ? (S.permissionRead || "") : state.permission === "comment" ? (S.permissionComment || "") : (S.permissionEdit || ""))
          : (S.permissionGuest || "");
    }
    if (commentCompose) commentCompose.hidden = !state.canComment;
    if (commentReadonly) commentReadonly.hidden = state.canComment;
  }

  // Read-only users must not change the editor, even with browser shortcuts.
  editor.addEventListener("beforeinput", function (event) {
    if (!state.canEdit) event.preventDefault();
  });

  function showSharedConflict(name) {
    if (!sharedConflictBox || !sharedConflictText) return;
    sharedConflictText.textContent = formatAll(S.sharedConflictText || "{name}", { name: name || "" });
    sharedConflictBox.hidden = false;
  }

  function hideSharedConflict() {
    if (sharedConflictBox) sharedConflictBox.hidden = true;
  }

  function sharedRequest(path, options) {
    var opts = options || {};
    var headers = { accept: "application/json" };
    if (opts.body) {
      headers["content-type"] = "application/json";
      if (csrf) headers["x-csrf-token"] = csrf;
    }
    return fetch(path, {
      method: opts.method || "GET",
      credentials: "same-origin",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { res: res, data: data };
      });
    });
  }

  function sharedBasePath() {
    return "/api/write/share/" + encodeURIComponent(state.shared ? state.shared.token : "");
  }

  function applySharedState(data, withDraft) {
    if (!data) return;
    state.applyingRemote = true;
    if (withDraft && data.draft) {
      applyDraftContent(data.draft, true);
      state.docLang = M.LANGS.indexOf(cfg.lang) !== -1 && !data.exists ? cfg.lang : state.docLang;
    }
    state.serverUpdatedAt = data.updated_at || state.serverUpdatedAt || "";
    state.comments = Array.isArray(data.comments) ? data.comments : [];
    renderComments();
    state.lastSaved = JSON.stringify(collectPayload());
    state.dirty = false;
    state.queued = false;
    state.conflict = null;
    updateOfflineUi();
    window.setTimeout(function () { state.applyingRemote = false; }, 0);
  }

  function loadSharedDraft() {
    state.online = navigator.onLine !== false;
    sharedRequest(sharedBasePath()).then(function (result) {
      if (!result.res.ok || !result.data || !result.data.draft) {
        state.ready = true;
        refreshAnalysis();
        setStatus(result.res.status === 410 || result.res.status === 404 ? (S.sharedNotFoundTitle || S.loadError || "") : (S.loadError || ""), "error");
        return;
      }
      state.online = true;
      applySharedState(result.data, true);
      setStatus(S.loaded || "", "saved");
      startSharedPoll();
    }).catch(function () {
      state.online = false;
      state.ready = true;
      setStatus(S.offlineStatusOffline || S.saveError || "", "offline");
    });
  }

  function saveSharedNow() {
    if (!state.isShared) return Promise.resolve(true);
    if (!state.canEdit) {
      state.dirty = false;
      return Promise.resolve(true);
    }
    if (state.saving) {
      state.pending = true;
      return new Promise(function (resolve) { state.saveWaiters.push(resolve); });
    }
    var payload = collectPayload();
    var json = JSON.stringify(payload);
    if (json === state.lastSaved) {
      state.dirty = false;
      setStatus(S.saved || "", "saved");
      resolveSaveWaiters(true);
      return Promise.resolve(true);
    }
    state.saving = true;
    state.pending = false;
    setStatus(S.saving || "", "saving");
    var body = JSON.parse(json);
    body.base_updated_at = state.serverUpdatedAt || "";
    body.csrf_token = csrf;
    return sharedRequest(sharedBasePath(), { method: "PUT", body: body }).then(function (result) {
      state.saving = false;
      if (result.res.status === 403) {
        setStatus(S.permissionRead || S.saveError || "", "error");
        resolveSaveWaiters(false);
        return false;
      }
      if (result.res.status === 409 && result.data && result.data.conflict) {
        // The server kept this side's words in a named Snapshot inside data.draft.
        applySharedState(result.data, true);
        setStatus(S.saved || "", "saved");
        showSharedConflict(result.data.snapshot_name || "");
        resolveSaveWaiters(true);
        if (state.pending) {
          state.pending = false;
          saveSharedNow().then(function (ok) { resolveSaveWaiters(ok); });
        }
        return true;
      }
      if (!result.res.ok) {
        setStatus(S.saveError || "", "error");
        resolveSaveWaiters(false);
        return false;
      }
      state.online = true;
      if (result.data && result.data.updated_at) {
        state.serverUpdatedAt = result.data.updated_at;
        app.setAttribute("data-saved-at", result.data.updated_at);
      }
      if (result.data && Array.isArray(result.data.comments)) {
        state.comments = result.data.comments;
        renderComments();
      }
      state.lastSaved = json;
      state.dirty = false;
      setStatus(S.saved || "", "saved");
      resolveSaveWaiters(true);
      if (state.pending) {
        state.pending = false;
        saveSharedNow().then(function (ok) { resolveSaveWaiters(ok); });
      }
      return true;
    }).catch(function () {
      state.saving = false;
      state.online = false;
      setStatus(S.offlineStatusOffline || S.saveError || "", "offline");
      resolveSaveWaiters(false);
      return false;
    });
  }

  function refreshSharedFromServer() {
    var localChanged = state.dirty || JSON.stringify(collectPayload()) !== state.lastSaved;
    var wait = state.canEdit && localChanged ? saveSharedNow() : Promise.resolve(true);
    wait.then(function () {
      return sharedRequest(sharedBasePath());
    }).then(function (result) {
      if (!result.res.ok || !result.data || !result.data.draft) return;
      applySharedState(result.data, true);
      hideSharedConflict();
      setStatus(S.loaded || "", "saved");
    }).catch(function () {});
  }

  function startSharedPoll() {
    if (state.sharedPollTimer) window.clearInterval(state.sharedPollTimer);
    state.sharedPollTimer = window.setInterval(function () {
      if (!state.isShared || document.hidden || state.saving) return;
      sharedRequest(sharedBasePath()).then(function (result) {
        if (!result.res.ok || !result.data || !result.data.draft) return;
        var data = result.data;
        if (data.updated_at && data.updated_at !== state.serverUpdatedAt) {
          var localChanged = state.dirty || JSON.stringify(collectPayload()) !== state.lastSaved;
          if (!localChanged && !state.saving) {
            applySharedState(data, true);
            setStatus(S.saved || "", "saved");
          } else if (state.canEdit) {
            // Let the next save hit the server conflict path so words become a Snapshot.
            showSharedConflict(S.offlineConflictName || S.sharedRefresh || "Snapshot");
            scheduleSave();
          }
        } else if (Array.isArray(data.comments)) {
          state.comments = data.comments;
          renderComments();
        }
      }).catch(function () {});
    }, 5000);
  }

  // ---- comments ------------------------------------------------------------
  function currentEditorPlainText() {
    var raw = editor.innerText || editor.textContent || "";
    return String(raw).replace(/\s+/g, " ").trim();
  }

  function selectionAnchor(range) {
    if (!range || range.collapsed) return null;
    try {
      var pre = document.createRange();
      pre.selectNodeContents(editor);
      pre.setEnd(range.startContainer, range.startOffset);
      var start = pre.toString().length;
      pre.setEnd(range.endContainer, range.endOffset);
      var end = pre.toString().length;
      if (end < start) { var swap = start; start = end; end = swap; }
      return { start: Math.max(0, start), end: Math.max(start, end) };
    } catch (e) {
      return null;
    }
  }

  function captureCommentSelection() {
    if (!state.canComment) return;
    var range = selectionInsideEditor();
    if (!range || range.collapsed) return;
    var text = String(range.toString() || "").replace(/\s+/g, " ").trim();
    if (!text) return;
    state.savedRange = range.cloneRange();
    state.commentQuote = text.slice(0, 500);
    state.commentAnchor = selectionAnchor(range);
    if (commentQuoteInput && document.activeElement !== commentQuoteInput) commentQuoteInput.value = state.commentQuote;
  }

  function quoteChanged(quote) {
    var q = String(quote || "").replace(/\s+/g, " ").trim();
    if (!q) return false;
    return currentEditorPlainText().indexOf(q) === -1;
  }

  function commentNode(comment, isReply, replies) {
    var li = document.createElement("li");
    li.className = "write-comment" + (comment.resolved ? " is-resolved" : "") + (isReply ? " write-comment-reply" : "");
    li.setAttribute("data-comment-id", String(comment.id));
    var head = document.createElement("div");
    head.className = "write-comment-head";
    var who = document.createElement("strong");
    who.textContent = comment.author_name || "";
    head.appendChild(who);
    var when = document.createElement("time");
    when.setAttribute("datetime", comment.created_at || "");
    when.textContent = " · " + formatWhen(comment.created_at);
    head.appendChild(when);
    if (comment.resolved) {
      var done = document.createElement("span");
      done.className = "write-comment-badge write-comment-badge-ok";
      done.textContent = S.commentResolved || "";
      head.appendChild(done);
    }
    li.appendChild(head);
    if (comment.quote) {
      var quoteWrap = document.createElement("div");
      quoteWrap.className = "write-comment-quote";
      var q = document.createElement("blockquote");
      q.textContent = comment.quote;
      quoteWrap.appendChild(q);
      if (quoteChanged(comment.quote)) {
        var changed = document.createElement("span");
        changed.className = "write-comment-badge write-comment-badge-warn";
        changed.textContent = S.commentQuoteChanged || "";
        quoteWrap.appendChild(changed);
      }
      li.appendChild(quoteWrap);
    }
    var body = document.createElement("p");
    body.className = "write-comment-body";
    body.textContent = comment.body || "";
    li.appendChild(body);
    var actions = document.createElement("div");
    actions.className = "write-comment-actions";
    if (state.canComment && !isReply) {
      var replyBtn = document.createElement("button");
      replyBtn.type = "button";
      replyBtn.className = "write-btn write-btn-small";
      replyBtn.textContent = S.commentReply || "";
      replyBtn.addEventListener("click", function () {
        var existing = li.querySelector(".write-reply-form");
        if (existing) { existing.remove(); replyBtn.setAttribute("aria-expanded", "false"); return; }
        replyBtn.setAttribute("aria-expanded", "true");
        var form = document.createElement("div");
        form.className = "write-reply-form";
        var ta = document.createElement("textarea");
        ta.rows = 2;
        ta.maxLength = 2000;
        ta.placeholder = S.commentReplyPlaceholder || "";
        ta.setAttribute("aria-label", S.commentReplyPlaceholder || (S.commentReply || ""));
        var send = document.createElement("button");
        send.type = "button";
        send.className = "write-btn write-btn-small write-btn-primary";
        send.textContent = S.commentReplySend || "";
        send.addEventListener("click", function () { submitReply(comment.id, ta.value, send); });
        form.appendChild(ta);
        form.appendChild(send);
        li.appendChild(form);
        ta.focus();
      });
      actions.appendChild(replyBtn);
    }
    if (comment.can_resolve && (state.canComment || state.canShare)) {
      var resolveBtn = document.createElement("button");
      resolveBtn.type = "button";
      resolveBtn.className = "write-btn write-btn-small";
      resolveBtn.textContent = comment.resolved ? (S.commentReopen || "") : (S.commentResolve || "");
      resolveBtn.addEventListener("click", function () { resolveCommentApi(comment.id, !comment.resolved, resolveBtn); });
      actions.appendChild(resolveBtn);
    }
    if (actions.childNodes.length) li.appendChild(actions);
    if (!isReply && replies && replies.length) {
      var sub = document.createElement("ul");
      sub.className = "write-comment-replies";
      replies.forEach(function (reply) { sub.appendChild(commentNode(reply, true, null)); });
      li.appendChild(sub);
    }
    return li;
  }

  function renderComments() {
    if (!commentList) return;
    commentList.textContent = "";
    var list = Array.isArray(state.comments) ? state.comments : [];
    if (commentsEmpty) commentsEmpty.hidden = list.length > 0;
    var byParent = {};
    list.forEach(function (c) {
      if (c && c.parent_id) {
        var key = String(c.parent_id);
        if (!byParent[key]) byParent[key] = [];
        byParent[key].push(c);
      }
    });
    list.forEach(function (c) {
      if (!c || c.parent_id) return;
      commentList.appendChild(commentNode(c, false, byParent[String(c.id)] || []));
    });
  }

  function commentsEndpoint() {
    return state.isShared ? sharedBasePath() + "/comments" : "/api/write/comments";
  }

  function commentsResolveEndpoint(id) {
    return state.isShared ? sharedBasePath() + "/comments/" + encodeURIComponent(String(id)) + "/resolve" : "/api/write/comments/" + encodeURIComponent(String(id)) + "/resolve";
  }

  function loadComments() {
    if (!state.signedIn || !commentList || !state.online || navigator.onLine === false) return;
    sharedRequest(commentsEndpoint()).then(function (result) {
      if (!result.res.ok || !result.data) return;
      state.comments = Array.isArray(result.data.comments) ? result.data.comments : [];
      renderComments();
    }).catch(function () {});
  }

  function addComment() {
    if (!state.canComment) return;
    var body = commentBodyInput ? String(commentBodyInput.value || "").trim() : "";
    if (!body) {
      setCommentStatus(S.commentError || "", "error");
      if (commentBodyInput) commentBodyInput.focus();
      return;
    }
    var payload = {
      body: body,
      quote: state.commentQuote || "",
      anchor: state.commentAnchor || null,
      csrf_token: csrf
    };
    if (commentAddBtn) commentAddBtn.disabled = true;
    sharedRequest(commentsEndpoint(), { method: "POST", body: payload }).then(function (result) {
      if (commentAddBtn) commentAddBtn.disabled = false;
      if (!result.res.ok || !result.data || !result.data.ok) {
        setCommentStatus(S.commentError || "", "error");
        return;
      }
      state.comments = Array.isArray(result.data.comments) ? result.data.comments : state.comments;
      renderComments();
      if (commentBodyInput) commentBodyInput.value = "";
      if (commentQuoteInput) commentQuoteInput.value = "";
      state.commentQuote = "";
      state.commentAnchor = null;
      setCommentStatus(S.commentAdded || "", "ok");
    }).catch(function () {
      if (commentAddBtn) commentAddBtn.disabled = false;
      setCommentStatus(S.commentError || "", "error");
    });
  }

  function submitReply(parentId, text, button) {
    var body = String(text || "").trim();
    if (!body) return;
    if (button) button.disabled = true;
    sharedRequest(commentsEndpoint(), {
      method: "POST",
      body: { body: body, parent_id: parentId, csrf_token: csrf }
    }).then(function (result) {
      if (button) button.disabled = false;
      if (!result.res.ok || !result.data || !result.data.ok) {
        setCommentStatus(S.commentReplyError || S.commentError || "", "error");
        return;
      }
      state.comments = Array.isArray(result.data.comments) ? result.data.comments : state.comments;
      renderComments();
      setCommentStatus(S.commentReplyAdded || "", "ok");
    }).catch(function () {
      if (button) button.disabled = false;
      setCommentStatus(S.commentReplyError || S.commentError || "", "error");
    });
  }

  function resolveCommentApi(id, resolved, button) {
    if (button) button.disabled = true;
    sharedRequest(commentsResolveEndpoint(id), {
      method: "POST",
      body: { resolved: resolved, csrf_token: csrf }
    }).then(function (result) {
      if (button) button.disabled = false;
      if (!result.res.ok || !result.data || !result.data.ok) {
        setCommentStatus(S.commentResolveError || "", "error");
        return;
      }
      state.comments = Array.isArray(result.data.comments) ? result.data.comments : state.comments;
      renderComments();
      setCommentStatus(S.commentResolvedDone || "", "ok");
    }).catch(function () {
      if (button) button.disabled = false;
      setCommentStatus(S.commentResolveError || "", "error");
    });
  }

  // ---- owner sharing UI ----------------------------------------------------
  function permissionLabel(permission) {
    return permission === "read" ? (S.sharePermRead || "") : permission === "comment" ? (S.sharePermComment || "") : (S.sharePermEdit || "");
  }

  function actionLabel(action) {
    if (action === "open") return S.shareLogOpen || "";
    if (action === "edit") return S.shareLogEdit || "";
    if (action === "comment") return S.shareLogComment || "";
    if (action === "resolve") return S.shareLogResolve || "";
    return action || "";
  }

  function renderShares(data) {
    if (!shareListEl) return;
    var shares = data && Array.isArray(data.shares) ? data.shares : [];
    var log = data && Array.isArray(data.log) ? data.log : [];
    shareListEl.textContent = "";
    if (shareEmptyEl) shareEmptyEl.hidden = shares.length > 0;
    shares.forEach(function (share) {
      var li = document.createElement("li");
      li.className = "write-share-item";
      li.setAttribute("data-share-id", String(share.id));
      var info = document.createElement("div");
      info.className = "write-share-info";
      var perm = document.createElement("strong");
      perm.textContent = permissionLabel(share.permission);
      info.appendChild(perm);
      var lines = document.createElement("span");
      lines.className = "write-share-meta";
      var expiry = share.expires_at ? formatAll(S.sharedExpires || "{date}", { date: formatDay(share.expires_at) }) : (S.sharedNoExpiry || "");
      var last = share.last_access_at
        ? formatAll(S.shareLastAccess || "{date}", { date: formatWhen(share.last_access_at) }) + (share.last_access_name ? " · " + share.last_access_name : "")
        : (S.shareUnopened || S.shareNever || "");
      lines.textContent = expiry + " · " + last;
      info.appendChild(lines);
      li.appendChild(info);
      var revoke = document.createElement("button");
      revoke.type = "button";
      revoke.className = "write-btn write-btn-small write-btn-danger";
      revoke.textContent = S.shareRevoke || "";
      revoke.addEventListener("click", function () { revokeShare(share.id, revoke); });
      li.appendChild(revoke);
      shareListEl.appendChild(li);
    });
    if (shareLogEl) {
      shareLogEl.textContent = "";
      if (shareLogEmptyEl) shareLogEmptyEl.hidden = log.length > 0;
      log.forEach(function (entry) {
        var li = document.createElement("li");
        li.className = "write-share-log-item";
        li.textContent = formatAll(S.shareLogLine || "{name} · {action} · {at}", {
          name: entry.user_name || "",
          action: actionLabel(entry.action),
          at: formatWhen(entry.at)
        });
        shareLogEl.appendChild(li);
      });
    }
  }

  function loadShares() {
    if (!state.canShare || !state.online || navigator.onLine === false) return Promise.resolve();
    return sharedRequest("/api/write/shares").then(function (result) {
      if (!result.res.ok || !result.data) return;
      renderShares(result.data);
    }).catch(function () {});
  }

  function createShare() {
    if (!state.canShare || state.shareBusy) return;
    var permission = sharePermissionSel ? sharePermissionSel.value : "read";
    var expiry = shareExpiryInput && shareExpiryInput.value ? shareExpiryInput.value : null;
    state.shareBusy = true;
    if (shareCreateBtn) shareCreateBtn.disabled = true;
    sharedRequest("/api/write/shares", {
      method: "POST",
      body: { permission: permission, expires_at: expiry, csrf_token: csrf }
    }).then(function (result) {
      state.shareBusy = false;
      if (shareCreateBtn) shareCreateBtn.disabled = false;
      if (!result.res.ok || !result.data || !result.data.ok || !result.data.token) {
        setShareStatus(S.shareCreateError || "", "error");
        return;
      }
      var url = window.location.origin + sharePath(result.data.token);
      if (shareLinkInput) shareLinkInput.value = url;
      if (shareLinkBox) shareLinkBox.hidden = false;
      if (shareExpiryInput) shareExpiryInput.value = "";
      setShareStatus(S.shareCreated || "", "ok");
      loadShares();
    }).catch(function () {
      state.shareBusy = false;
      if (shareCreateBtn) shareCreateBtn.disabled = false;
      setShareStatus(S.shareCreateError || "", "error");
    });
  }

  function revokeShare(id, button) {
    if (!state.canShare) return;
    if (button) button.disabled = true;
    sharedRequest("/api/write/shares/" + encodeURIComponent(String(id)) + "/revoke", {
      method: "POST",
      body: { csrf_token: csrf }
    }).then(function (result) {
      if (button) button.disabled = false;
      if (!result.res.ok || !result.data || !result.data.ok) {
        setShareStatus(S.shareRevokeError || "", "error");
        return;
      }
      setShareStatus(S.shareRevoked || "", "ok");
      loadShares();
    }).catch(function () {
      if (button) button.disabled = false;
      setShareStatus(S.shareRevokeError || "", "error");
    });
  }

  function copyShareLink() {
    if (!shareLinkInput || !shareLinkInput.value) return;
    var value = shareLinkInput.value;
    function done() { setShareStatus(S.shareCopied || "", "ok"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(done).catch(function () {
        shareLinkInput.select();
        try { document.execCommand("copy"); done(); } catch (e) { /* select only */ }
      });
    } else {
      shareLinkInput.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* select only */ }
    }
  }

  function initCollabUi() {
    if (sharedConflictRefresh) sharedConflictRefresh.addEventListener("click", refreshSharedFromServer);
    if (commentCaptureBtn) {
      commentCaptureBtn.addEventListener("click", function () {
        if (!state.commentQuote) captureCommentSelection();
        if (!state.commentQuote) {
          setCommentStatus(S.commentNoSelection || "", "error");
          return;
        }
        if (commentQuoteInput) commentQuoteInput.value = state.commentQuote;
        setCommentStatus(S.commentCaptureDone || "", "ok");
        if (commentBodyInput) commentBodyInput.focus();
      });
    }
    if (commentAddBtn) commentAddBtn.addEventListener("click", addComment);
    if (commentBodyInput) {
      commentBodyInput.addEventListener("keydown", function (event) {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); addComment(); }
      });
    }
    if (shareForm) {
      shareForm.addEventListener("submit", function (event) { event.preventDefault(); createShare(); });
    }
    if (shareCopyBtn) shareCopyBtn.addEventListener("click", copyShareLink);
    if (state.canShare) loadShares();
    if (state.signedIn && commentList && !state.isShared) loadComments();
  }

  // ---- local semantic search (IndexedDB index, offline, no network) -------
  function semanticKey() {
    if (state.isShared && state.shared) return "shared:" + (cfg.userId || "g") + ":" + String(state.shared.shareId || state.shared.token || "");
    return state.signedIn ? "user:" + (cfg.userId || "0") : "guest";
  }

  function openSemanticDb() {
    if (semDbPromise) return semDbPromise;
    semDbPromise = new Promise(function (resolve, reject) {
      try {
        if (!window.indexedDB) { reject(new Error("no_indexeddb")); return; }
        var req = window.indexedDB.open(SEM_DB, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(SEM_STORE)) db.createObjectStore(SEM_STORE, { keyPath: "key" });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error("semantic_db_open")); };
      } catch (e) { reject(e); }
    }).catch(function (error) { semDbPromise = null; throw error; });
    return semDbPromise;
  }

  function idbGetSemanticIndex(key) {
    return openSemanticDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(SEM_STORE, "readonly");
        var req = tx.objectStore(SEM_STORE).get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error || new Error("semantic_db_get")); };
      });
    });
  }

  function idbPutSemanticIndex(record) {
    return openSemanticDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(SEM_STORE, "readwrite");
        tx.objectStore(SEM_STORE).put(record);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error || new Error("semantic_db_put")); };
        tx.onabort = function () { reject(tx.error || new Error("semantic_db_abort")); };
      });
    });
  }

  function loadSemanticRecent() {
    try {
      var raw = window.localStorage ? window.localStorage.getItem(SEM_RECENT_KEY) : "";
      var list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) list = [];
      state.semanticRecent = list.filter(function (x) { return typeof x === "string" && x.trim(); }).map(function (x) { return x.trim(); }).slice(0, 8);
    } catch (e) { state.semanticRecent = []; }
  }

  function saveSemanticRecent() {
    try {
      if (window.localStorage) window.localStorage.setItem(SEM_RECENT_KEY, JSON.stringify(state.semanticRecent.slice(0, 8)));
    } catch (e) { /* localStorage is optional */ }
  }

  function addSemanticRecent(query) {
    var q = String(query || "").trim();
    if (!q) return;
    var low = q.toLowerCase();
    state.semanticRecent = [q].concat(state.semanticRecent.filter(function (x) { return x.toLowerCase() !== low; })).slice(0, 8);
    saveSemanticRecent();
    renderSemanticRecent();
  }

  function renderSemanticRecent() {
    if (!semanticRecent || !semanticRecentList) return;
    semanticRecentList.textContent = "";
    if (!state.semanticRecent.length) { semanticRecent.hidden = true; return; }
    semanticRecent.hidden = false;
    state.semanticRecent.forEach(function (query) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "write-semantic-chip";
      chip.textContent = query;
      chip.addEventListener("click", function () {
        if (semanticInput) semanticInput.value = query;
        runSemanticSearch(false);
      });
      semanticRecentList.appendChild(chip);
    });
  }

  function setSemanticStatus(text, kind) {
    if (!semanticStatusEl) return;
    semanticStatusEl.textContent = text || "";
    semanticStatusEl.setAttribute("data-kind", kind || "");
  }

  function updateSemanticProgress(value, visible) {
    if (!semanticProgress) return;
    semanticProgress.hidden = !visible;
    var pct = Math.max(0, Math.min(100, Math.round((Number(value) || 0) * 100)));
    if (semanticProgressBar) semanticProgressBar.value = pct;
    if (semanticProgressText) semanticProgressText.textContent = formatAll(S.semanticIndexing || "{n}%", { n: pct });
  }

  function collectSemanticDocs() {
    if (!SEM) return [];
    return SEM.collectDocuments({
      uiLang: cfg.lang,
      draft: {
        title: titleInput ? titleInput.value : "",
        html: editor ? editor.innerHTML : "",
        sources: state.sources || [],
        analyses: state.analyses || null,
        docLang: state.docLang
      },
      snapshots: state.snapshots || []
    });
  }

  function scheduleSemanticIndex(delay) {
    if (!SEM) return;
    if (state.semanticBuildTimer) window.clearTimeout(state.semanticBuildTimer);
    state.semanticJob += 1;
    state.semanticBuilding = false;
    var wait = typeof delay === "number" ? delay : 900;
    state.semanticBuildTimer = window.setTimeout(function () {
      state.semanticBuildTimer = null;
      if (!state.ready) { scheduleSemanticIndex(300); return; }
      startSemanticBuild();
    }, wait);
  }

  function startSemanticBuild() {
    if (!SEM || !state.ready) return;
    if (state.semanticBuildTimer) { window.clearTimeout(state.semanticBuildTimer); state.semanticBuildTimer = null; }
    var job = ++state.semanticJob;
    var builder = SEM.createBuilder(collectSemanticDocs());
    state.semanticBuilding = true;
    updateSemanticProgress(builder.progress(), true);
    function step() {
      if (job !== state.semanticJob) return;
      var done = builder.step(8);
      updateSemanticProgress(builder.progress(), !done);
      if (!done) { window.setTimeout(step, 0); return; }
      if (job !== state.semanticJob) return;
      state.semanticBuilding = false;
      state.semanticIndex = builder.index;
      updateSemanticProgress(1, false);
      try {
        idbPutSemanticIndex({ key: semanticKey(), savedAt: Date.now(), docCount: builder.index.docs.length, index: builder.index }).catch(function () {});
      } catch (e) { /* IndexedDB is best effort; memory index still works */ }
      if (semanticPanel && !semanticPanel.hidden && semanticInput && semanticInput.value.trim()) {
        runSemanticSearch(false);
      } else if (semanticPanel && !semanticPanel.hidden) {
        setSemanticStatus(S.semanticIndexReady || "", "ok");
      }
    }
    step();
  }

  function loadSemanticCache() {
    if (!SEM) return;
    idbGetSemanticIndex(semanticKey()).then(function (record) {
      if (!record || !record.index || !Array.isArray(record.index.docs) || !record.index.postings) return;
      if (state.semanticIndex || state.semanticBuilding) return;
      state.semanticIndex = record.index;
      if (semanticPanel && !semanticPanel.hidden && semanticInput && semanticInput.value.trim()) runSemanticSearch(false);
    }).catch(function () {});
  }

  function semanticGroupLabel(group) {
    if (group === "draft") return S.semanticGroupDraft || "";
    if (group === "snapshots") return S.semanticGroupSnapshots || "";
    if (group === "reading") return S.semanticGroupReading || "";
    if (group === "analysis") return S.semanticGroupAnalysis || "";
    return "";
  }

  function semanticKindLabel(kind) {
    if (kind === "phrase") return S.semanticMatchPhrase || "";
    if (kind === "fuzzy") return S.semanticMatchFuzzy || "";
    return S.semanticMatchAll || "";
  }

  function semanticMetaText(result) {
    if (result.group === "snapshots") {
      return result.date ? formatAll(S.semanticSnapshotMeta || "{date}", { date: formatWhen(result.date) }) : (S.semanticGroupSnapshots || "");
    }
    if (result.group === "reading") return S.semanticSourceMeta || "";
    if (result.group === "analysis") return (result.meta && result.meta.analysisLabel) || S.semanticAnalysisMeta || "";
    if (result.group === "draft") {
      var langLabel = result.lang === "en" ? (S.semanticLangEn || "") : result.lang === "fr" ? (S.semanticLangFr || "") : (S.semanticLangAr || "");
      return langLabel;
    }
    return "";
  }

  function makeSemanticResultNode(result, index) {
    var node = document.createElement("div");
    node.className = "write-semantic-result";
    node.setAttribute("role", "option");
    node.setAttribute("tabindex", "-1");
    node.setAttribute("aria-selected", "false");
    node.setAttribute("data-index", String(index));
    node.setAttribute("data-group", result.group || "");
    var head = document.createElement("div");
    head.className = "write-semantic-result-head";
    var title = document.createElement("strong");
    title.className = "write-semantic-result-title";
    title.textContent = result.title || S.semanticResultTitleFallback || "";
    head.appendChild(title);
    var kind = document.createElement("span");
    kind.className = "write-semantic-result-kind";
    kind.textContent = semanticKindLabel(result.matchKind);
    head.appendChild(kind);
    var pos = document.createElement("span");
    pos.className = "write-semantic-result-pos";
    pos.textContent = formatAll(S.semanticPosition || "{n}", { n: result.position });
    head.appendChild(pos);
    node.appendChild(head);

    var snippet = document.createElement("span");
    snippet.className = "write-semantic-snippet";
    var text = String(result.snippet || "");
    var hs = Math.max(0, Math.min(text.length, Number(result.highlightStart) || 0));
    var he = Math.max(hs, Math.min(text.length, Number(result.highlightEnd) || 0));
    if (he > hs) {
      snippet.appendChild(document.createTextNode(text.slice(0, hs)));
      var mark = document.createElement("mark");
      mark.textContent = text.slice(hs, he);
      snippet.appendChild(mark);
      snippet.appendChild(document.createTextNode(text.slice(he)));
    } else {
      snippet.textContent = text;
    }
    node.appendChild(snippet);

    var meta = document.createElement("div");
    meta.className = "write-semantic-result-meta";
    var metaText = document.createElement("span");
    metaText.textContent = semanticMetaText(result);
    meta.appendChild(metaText);
    var action = document.createElement("button");
    action.type = "button";
    action.className = "write-semantic-result-action";
    action.textContent = result.group === "draft" ? (S.semanticGoTo || "") : result.group === "snapshots" ? (S.semanticOpenSnapshot || "") : (S.semanticGoSection || "");
    action.addEventListener("click", function (event) {
      event.stopPropagation();
      activateSemanticResult(result);
    });
    meta.appendChild(action);
    node.appendChild(meta);
    node.addEventListener("click", function () { activateSemanticResult(result); });
    return node;
  }

  function setSemanticActive(index, focus) {
    if (!semanticResultsEl) return;
    var nodes = semanticResultsEl.querySelectorAll(".write-semantic-result");
    for (var i = 0; i < nodes.length; i++) {
      var isActive = i === index;
      nodes[i].classList.toggle("is-active", isActive);
      nodes[i].setAttribute("aria-selected", isActive ? "true" : "false");
      nodes[i].setAttribute("tabindex", isActive ? "0" : "-1");
    }
    state.semanticActive = index;
    if (focus && nodes[index]) {
      try { nodes[index].focus(); } catch (e) { /* ignore */ }
      try { nodes[index].scrollIntoView({ block: "nearest" }); } catch (e2) { /* ignore */ }
    }
  }

  function renderSemanticResults(result) {
    if (!semanticResultsEl) return;
    semanticResultsEl.textContent = "";
    if (semanticSuggestionList) semanticSuggestionList.textContent = "";
    if (semanticSuggestions) semanticSuggestions.hidden = true;
    state.semanticResults = [];
    state.semanticActive = -1;
    if (!result || !result.total) {
      setSemanticStatus(S.semanticNoResults || "", "");
      var empty = document.createElement("div");
      empty.className = "write-semantic-empty";
      var strong = document.createElement("strong");
      strong.textContent = S.semanticNoResults || "";
      empty.appendChild(strong);
      var hint = document.createElement("p");
      hint.textContent = S.semanticNoResultsHint || "";
      empty.appendChild(hint);
      semanticResultsEl.appendChild(empty);
      if (result && result.suggestions && result.suggestions.length && semanticSuggestions && semanticSuggestionList) {
        semanticSuggestions.hidden = false;
        result.suggestions.forEach(function (suggestion) {
          var chip = document.createElement("button");
          chip.type = "button";
          chip.className = "write-semantic-chip";
          chip.textContent = suggestion.term;
          var kindLabel = suggestion.kind === "synonym" ? (S.semanticSuggestSynonym || "") : (S.semanticSuggestSimilar || "");
          chip.setAttribute("aria-label", suggestion.term + " — " + kindLabel);
          chip.title = kindLabel;
          chip.addEventListener("click", function () {
            if (semanticInput) semanticInput.value = suggestion.term;
            runSemanticSearch(true);
          });
          semanticSuggestionList.appendChild(chip);
        });
      }
      return;
    }
    setSemanticStatus(formatAll(S.semanticResultsCount || "{n}", { n: result.total }), "ok");
    var order = ["draft", "snapshots", "reading", "analysis"];
    var flatIndex = 0;
    order.forEach(function (group) {
      var list = result.groups[group] || [];
      if (!list.length) return;
      var section = document.createElement("section");
      section.className = "write-semantic-group";
      section.setAttribute("data-group", group);
      var heading = document.createElement("h3");
      heading.className = "write-semantic-group-title";
      heading.textContent = semanticGroupLabel(group);
      section.appendChild(heading);
      var ul = document.createElement("ul");
      ul.className = "write-semantic-group-list";
      list.forEach(function (r) {
        var li = document.createElement("li");
        var item = makeSemanticResultNode(r, flatIndex);
        state.semanticResults.push(r);
        flatIndex += 1;
        li.appendChild(item);
        ul.appendChild(li);
      });
      section.appendChild(ul);
      semanticResultsEl.appendChild(section);
    });
  }

  function runSemanticSearch(recordRecent) {
    if (!SEM || !semanticInput) return;
    var query = semanticInput.value.trim();
    if (recordRecent) addSemanticRecent(query);
    if (!query) {
      state.semanticResults = [];
      if (semanticResultsEl) semanticResultsEl.textContent = "";
      if (semanticSuggestions) semanticSuggestions.hidden = true;
      setSemanticStatus("", "");
      return;
    }
    if (!state.semanticIndex) {
      setSemanticStatus(formatAll(S.semanticIndexing || "{n}%", { n: semanticProgressBar ? Math.round(semanticProgressBar.value || 0) : 0 }), "saving");
      if (!state.semanticBuilding) scheduleSemanticIndex(0);
      return;
    }
    var options = {
      place: semanticPlaceSel ? semanticPlaceSel.value : "all",
      lang: semanticLangSel ? semanticLangSel.value : "all",
      snapshotDate: semanticDateInput ? semanticDateInput.value : ""
    };
    var result;
    try {
      result = SEM.search(state.semanticIndex, query, options);
    } catch (e) {
      setSemanticStatus(S.semanticIndexError || "", "error");
      return;
    }
    renderSemanticResults(result);
  }

  function openSemanticSearch() {
    if (!semanticPanel) return;
    if (gapPanel) gapPanel.hidden = true;
    state.semanticLastFocus = document.activeElement;
    semanticPanel.hidden = false;
    renderSemanticRecent();
    if (semanticInput) { try { semanticInput.focus(); semanticInput.select(); } catch (e) { /* ignore */ } }
    if (!state.semanticIndex && !state.semanticBuilding) scheduleSemanticIndex(0);
    if (state.semanticIndex && semanticInput && semanticInput.value.trim()) runSemanticSearch(false);
    else if (semanticStatusEl && !semanticStatusEl.textContent) setSemanticStatus(S.semanticKeyboardHint || "", "");
  }

  function closeSemanticSearch() {
    if (semanticPanel) semanticPanel.hidden = true;
    state.semanticActive = -1;
    var target = state.semanticLastFocus;
    if (target && document.contains && document.contains(target) && target.focus) {
      try { target.focus(); return; } catch (e) { /* fall through */ }
    }
    if (editor) { try { editor.focus(); } catch (e2) { /* ignore */ } }
  }

  function textMapForRoot(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    var starts = [];
    var joined = "";
    var node;
    while ((node = walker.nextNode())) {
      var val = node.nodeValue || "";
      if (!val) continue;
      nodes.push(node);
      starts.push(joined.length);
      joined += val;
    }
    return { nodes: nodes, starts: starts, joined: joined };
  }

  function rangeFromTextMap(map, start, end) {
    if (!map || !map.nodes.length) return null;
    function locate(pos, isEnd) {
      for (var i = 0; i < map.nodes.length; i++) {
        var s = map.starts[i];
        var len = (map.nodes[i].nodeValue || "").length;
        if (pos < s + len || (isEnd && pos === s + len && pos > s)) {
          return { node: map.nodes[i], offset: Math.max(0, Math.min(len, pos - s)) };
        }
      }
      var last = map.nodes.length - 1;
      return { node: map.nodes[last], offset: (map.nodes[last].nodeValue || "").length };
    }
    var a = locate(start, false);
    var b = locate(end, true);
    if (!a || !b) return null;
    var range = document.createRange();
    try { range.setStart(a.node, a.offset); range.setEnd(b.node, b.offset); } catch (e) { return null; }
    return range;
  }

  function goToDraftResult(result) {
    var needle = result.matchText || "";
    closeSemanticSearch();
    if (result.sourceField === "title") {
      if (!titleInput) return false;
      titleInput.focus();
      var titleValue = titleInput.value || "";
      var tIdx = needle ? titleValue.toLowerCase().indexOf(needle.toLowerCase()) : -1;
      try { if (tIdx >= 0) titleInput.setSelectionRange(tIdx, tIdx + needle.length); } catch (e) { /* ignore */ }
      try { titleInput.scrollIntoView({ block: "center" }); } catch (e2) { /* ignore */ }
      return tIdx >= 0;
    }
    var candidates = [];
    if (needle) candidates.push(needle);
    if (needle) {
      var firstWord = needle.split(/\s+/)[0];
      if (firstWord && firstWord !== needle) candidates.push(firstWord);
    }
    if (!candidates.length) return false;
    var map = textMapForRoot(editor);
    var range = null;
    for (var i = 0; i < candidates.length; i++) {
      var idx = map.joined.indexOf(candidates[i]);
      if (idx < 0) idx = map.joined.toLowerCase().indexOf(candidates[i].toLowerCase());
      if (idx >= 0) {
        range = rangeFromTextMap(map, idx, idx + candidates[i].length);
        if (range) break;
      }
    }
    if (!range) { try { editor.focus(); } catch (e3) { /* ignore */ } return false; }
    editor.focus();
    var sel = window.getSelection();
    if (sel) { sel.removeAllRanges(); sel.addRange(range); }
    state.savedRange = range.cloneRange();
    try {
      var targetEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      if (targetEl && targetEl.scrollIntoView) targetEl.scrollIntoView({ block: "center" });
    } catch (e4) { /* ignore */ }
    return true;
  }

  function unwrapSearchMarks(root) {
    if (!root) return;
    var marks = root.querySelectorAll("mark.write-search-temp-hit");
    for (var i = 0; i < marks.length; i++) {
      var mark = marks[i];
      var parent = mark.parentNode;
      if (!parent) continue;
      parent.replaceChild(document.createTextNode(mark.textContent || ""), mark);
      if (parent.normalize) parent.normalize();
    }
  }

  function wrapFirstTextMatch(root, needle) {
    if (!root || !needle) return null;
    unwrapSearchMarks(root);
    var candidates = [needle];
    var firstWord = needle.split(/\s+/)[0];
    if (firstWord && firstWord !== needle) candidates.push(firstWord);
    var map = textMapForRoot(root);
    var lowJoined = map.joined.toLowerCase();
    for (var c = 0; c < candidates.length; c++) {
      var text = candidates[c];
      if (!text) continue;
      var idx = map.joined.indexOf(text);
      var len = text.length;
      if (idx < 0) { idx = lowJoined.indexOf(text.toLowerCase()); len = text.length; }
      if (idx < 0) continue;
      var range = rangeFromTextMap(map, idx, idx + len);
      if (!range || range.startContainer !== range.endContainer || range.startContainer.nodeType !== 3) continue;
      var node = range.startContainer;
      var start = range.startOffset;
      var end = range.endOffset;
      if (end <= start) continue;
      var target = node.splitText(start);
      var after = target.splitText(end - start);
      var mark = document.createElement("mark");
      mark.className = "write-search-temp-hit";
      mark.textContent = target.nodeValue || "";
      target.parentNode.replaceChild(mark, target);
      void after;
      return mark;
    }
    return null;
  }

  function openSnapshotSearchResult(result) {
    var id = result.meta && result.meta.snapshotId ? String(result.meta.snapshotId) : "";
    if (!id && result.docId && result.docId.indexOf("snap:") === 0) id = result.docId.slice(5);
    if (!id || !SN || !snapshotPreview) return false;
    closeSemanticSearch();
    openSnapshotPreview(id);
    var mark = wrapFirstTextMatch(snapshotPreviewBody, result.matchText || result.snippet || "");
    try {
      if (mark && mark.scrollIntoView) mark.scrollIntoView({ block: "center" });
      else if (mark && mark.parentElement && mark.parentElement.scrollIntoView) mark.parentElement.scrollIntoView({ block: "center" });
      else if (snapshotPreview.scrollIntoView) snapshotPreview.scrollIntoView({ block: "start" });
    } catch (e) { /* ignore */ }
    return true;
  }

  function goToReadingResult(result) {
    closeSemanticSearch();
    var target = null;
    var sourceId = result.meta && result.meta.sourceId ? String(result.meta.sourceId) : "";
    if (sourceId && readingList) {
      var items = readingList.querySelectorAll("[data-source-id]");
      for (var i = 0; i < items.length; i++) {
        if (items[i].getAttribute("data-source-id") === sourceId) { target = items[i]; break; }
      }
    }
    if (!target) target = document.getElementById("write-reading");
    if (target && target.scrollIntoView) { try { target.scrollIntoView({ block: "center" }); } catch (e) { /* ignore */ } }
  }

  function goToAnalysisResult(result) {
    closeSemanticSearch();
    var key = result.meta && result.meta.analysisKey ? String(result.meta.analysisKey) : "";
    if (analysisPanel && key) {
      var tab = analysisPanel.querySelector('[data-analysis-tab="' + key + '"]');
      if (tab && tab.click) { try { tab.click(); } catch (e) { /* ignore */ } }
    }
    if (analysisPanel && analysisPanel.scrollIntoView) { try { analysisPanel.scrollIntoView({ block: "center" }); } catch (e2) { /* ignore */ } }
  }

  function activateSemanticResult(result) {
    if (!result) return;
    if (result.group === "draft") { goToDraftResult(result); return; }
    if (result.group === "snapshots") { openSnapshotSearchResult(result); return; }
    if (result.group === "reading") { goToReadingResult(result); return; }
    if (result.group === "analysis") { goToAnalysisResult(result); return; }
    closeSemanticSearch();
  }

  function initSemanticUi() {
    if (!SEM) return;
    loadSemanticRecent();
    renderSemanticRecent();
    loadSemanticCache();
    if (semanticCloseBtn) semanticCloseBtn.addEventListener("click", closeSemanticSearch);
    if (semanticRunBtn) semanticRunBtn.addEventListener("click", function () { runSemanticSearch(true); });
    if (semanticInput) {
      semanticInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") { event.preventDefault(); runSemanticSearch(true); }
      });
    }
    if (semanticPlaceSel) semanticPlaceSel.addEventListener("change", function () { if (semanticInput && semanticInput.value.trim()) runSemanticSearch(false); });
    if (semanticLangSel) semanticLangSel.addEventListener("change", function () { if (semanticInput && semanticInput.value.trim()) runSemanticSearch(false); });
    if (semanticDateInput) semanticDateInput.addEventListener("change", function () { if (semanticInput && semanticInput.value.trim()) runSemanticSearch(false); });
    if (semanticPanel) {
      semanticPanel.addEventListener("keydown", function (event) {
        if (event.key === "Escape") { event.preventDefault(); closeSemanticSearch(); return; }
        var target = event.target;
        var resultEl = target && target.closest ? target.closest(".write-semantic-result") : null;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          if (!resultEl && target !== semanticInput && target !== semanticPanel) return;
          var nodes = semanticResultsEl ? semanticResultsEl.querySelectorAll(".write-semantic-result") : [];
          if (!nodes.length) return;
          event.preventDefault();
          var dir = event.key === "ArrowDown" ? 1 : -1;
          var next = state.semanticActive < 0 ? (dir > 0 ? 0 : nodes.length - 1) : Math.max(0, Math.min(nodes.length - 1, state.semanticActive + dir));
          setSemanticActive(next, true);
          return;
        }
        if (event.key === "Enter" && resultEl) {
          event.preventDefault();
          var idx = Number(resultEl.getAttribute("data-index"));
          if (state.semanticResults[idx]) activateSemanticResult(state.semanticResults[idx]);
        }
      });
    }
    scheduleSemanticIndex(500);
  }

  // Ctrl/Cmd+Shift+F opens local semantic search; plain Ctrl/Cmd+F inside the
  // editor keeps opening the existing text find panel unchanged.
  document.addEventListener("keydown", function (event) {
    var mod = event.ctrlKey || event.metaKey;
    if (!mod || event.altKey) return;
    var key = (event.key || "").toLowerCase();
    if (key !== "f") return;
    if (event.shiftKey) {
      event.preventDefault();
      openSemanticSearch();
      return;
    }
    var active = document.activeElement;
    if (editor && (active === editor || (active && editor.contains(active)))) {
      event.preventDefault();
      if (findPanel) findPanel.hidden = false;
      if (findInput) { findInput.focus(); if (findInput.select) findInput.select(); }
    }
  });

  // ---- local draft gap radar (offline, local rules only) -----------------
  function scheduleGapScan(delay) {
    if (!GAP) return;
    if (state.gapTimer) window.clearTimeout(state.gapTimer);
    var wait = typeof delay === "number" ? delay : 700;
    state.gapTimer = window.setTimeout(function () {
      state.gapTimer = null;
      if (!state.ready) { scheduleGapScan(300); return; }
      runGapScan();
      if (gapPanel && !gapPanel.hidden) renderGapPanel();
    }, wait);
  }

  function runGapScan() {
    if (!GAP) return null;
    if (!state.ready) return state.gapResult;
    try {
      state.gapResult = GAP.analyze({
        html: editor ? editor.innerHTML : "",
        title: titleInput ? titleInput.value : "",
        sources: state.sources || [],
        lang: cfg.lang
      });
    } catch (error) {
      state.gapResult = { gaps: [], totals: { total: 0, byType: {} }, textStats: { words: 0, headings: 0, sentences: 0, sources: 0 } };
    }
    return state.gapResult;
  }

  function renderGapPanel() {
    if (!GAP || !gapListEl) return;
    var result = state.gapResult || runGapScan() || { gaps: [], totals: { total: 0, byType: {} }, textStats: { words: 0, headings: 0, sentences: 0, sources: 0 } };
    var gaps = result.gaps || [];
    gapListEl.textContent = "";
    if (gapSummaryEl) {
      gapSummaryEl.textContent = formatAll(S.gapSummary || "{n}", {
        n: gaps.length,
        sources: result.textStats ? result.textStats.sources : 0,
        words: result.textStats ? result.textStats.words : 0
      });
    }
    if (result.textStats && result.textStats.words === 0 && (!result.textStats.sources)) {
      var empty = document.createElement("p");
      empty.className = "write-gap-empty";
      empty.textContent = S.gapEmpty || "";
      gapListEl.appendChild(empty);
      return;
    }
    if (!gaps.length) {
      var none = document.createElement("p");
      none.className = "write-gap-empty";
      none.textContent = S.gapNoGaps || "";
      gapListEl.appendChild(none);
      return;
    }
    gaps.forEach(function (gap) {
      var item = document.createElement("div");
      item.className = "write-gap-item";
      item.setAttribute("data-gap-type", gap.type);
      if (gap.subtype) item.setAttribute("data-gap-subtype", gap.subtype);
      var desc = document.createElement("p");
      desc.className = "write-gap-desc";
      desc.textContent = GAP.describe(gap, cfg.lang);
      item.appendChild(desc);
      var meta = document.createElement("div");
      meta.className = "write-gap-meta";
      var loc = document.createElement("span");
      loc.className = "write-gap-loc";
      loc.textContent = GAP.locationText(gap, cfg.lang);
      meta.appendChild(loc);
      var go = document.createElement("button");
      go.type = "button";
      go.className = "write-semantic-result-action";
      go.textContent = S.gapGoTo || "";
      go.addEventListener("click", function (event) {
        event.stopPropagation();
        goToGapItem(gap);
      });
      meta.appendChild(go);
      item.appendChild(meta);
      gapListEl.appendChild(item);
    });
  }

  function openGapRadar() {
    if (!gapPanel || !GAP) return;
    if (semanticPanel) semanticPanel.hidden = true;
    state.gapLastFocus = document.activeElement;
    gapPanel.hidden = false;
    runGapScan();
    renderGapPanel();
    if (gapCloseBtn) { try { gapCloseBtn.focus(); } catch (e) { /* ignore */ } }
  }

  function closeGapRadar() {
    if (gapPanel) gapPanel.hidden = true;
    var target = state.gapLastFocus;
    if (target && document.contains && document.contains(target) && target.focus) {
      try { target.focus(); return; } catch (e) { /* fall through */ }
    }
    if (editor) { try { editor.focus(); } catch (e2) { /* ignore */ } }
  }

  function goToGapItem(gap) {
    if (!gap) return;
    closeGapRadar();
    if (gap.place === "reading" || gap.type === "source_not_mentioned" || gap.type === "duplicate_reference" || gap.type === "no_references") {
      goToReadingResult({ group: "reading", meta: { sourceId: gap.sourceId || "" } });
      return;
    }
    goToDraftResult({ group: "draft", matchText: gap.matchText || "", sourceField: "body" });
  }

  function initGapUi() {
    if (!GAP) return;
    if (gapOpenBtn) gapOpenBtn.addEventListener("click", openGapRadar);
    if (gapCloseBtn) gapCloseBtn.addEventListener("click", closeGapRadar);
    if (gapPanel) {
      gapPanel.addEventListener("keydown", function (event) {
        if (event.key === "Escape") { event.preventDefault(); closeGapRadar(); }
      });
    }
    scheduleGapScan(800);
  }

  // ---- start --------------------------------------------------------------
  if (docLangSel) docLangSel.value = state.docLang;
  if (styleSel) styleSel.value = state.citationStyle;
  if (A) state.analyses = A.ensureFishboneBranches(state.analyses || A.emptyAnalyses());
  applyDocLang();
  initFocus();
  initReadingUi();
  initAnalysisUi();
  initSnapshotUi();
  initOfflineUi();
  initCollabUi();
  initSemanticUi();
  initGapUi();
  applyPermissionMode();
  renderSources();
  renderAnalysisPanel();
  refreshAnalysis();
  loadDraft();
})();
