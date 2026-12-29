/* Local PDF reader for «محرّر البحث». pdf.js is copied into /vendor/pdfjs and
   loaded lazily on the first PDF open; nothing is fetched from a CDN and the
   PDF bytes stay in the browser (IndexedDB -> ArrayBuffer -> pdf.js). */
(function (global) {
  "use strict";

  var pdfjsPromise = null;
  var PDF_SCRIPT = "/vendor/pdfjs/pdf.min.js";
  var PDF_WORKER = "/vendor/pdfjs/pdf.worker.min.js";
  var PDF_FONTS = "/vendor/pdfjs/standard_fonts/";

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-sal-pdfjs="1"]');
      if (existing) {
        if (global.pdfjsLib) return resolve();
        existing.addEventListener("load", function () { resolve(); });
        existing.addEventListener("error", function () { reject(new Error("pdfjs_load_failed")); });
        return;
      }
      var script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.setAttribute("data-sal-pdfjs", "1");
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error("pdfjs_load_failed")); };
      document.head.appendChild(script);
    });
  }

  function loadPdfJs() {
    if (global.pdfjsLib) {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
      return Promise.resolve(global.pdfjsLib);
    }
    if (!pdfjsPromise) {
      pdfjsPromise = loadScript(PDF_SCRIPT).then(function () {
        if (!global.pdfjsLib) throw new Error("pdfjs_missing");
        global.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
        return global.pdfjsLib;
      }).catch(function (error) {
        pdfjsPromise = null;
        throw error;
      });
    }
    return pdfjsPromise;
  }

  function createViewer(opts) {
    opts = opts || {};
    var canvas = opts.canvas;
    var textLayer = opts.textLayer;
    var stage = opts.stage;
    var lib = null;
    var doc = null;
    var page = null;
    var pageNum = 1;
    var pages = 0;
    var zoom = 100;
    var renderTask = null;
    var renderSeq = 0;
    var currentViewport = null;
    var selection = null;

    function notifyPage() {
      if (typeof opts.onPage === "function") {
        opts.onPage({ page: pageNum, pages: pages, zoom: zoom });
      }
    }
    function baseWidth() {
      var width = stage && stage.clientWidth ? stage.clientWidth : 640;
      return Math.max(180, Math.min(900, width - 2));
    }
    function clearSelection() {
      selection = null;
      if (textLayer) {
        var marked = textLayer.querySelectorAll(".is-highlighted");
        for (var i = 0; i < marked.length; i++) marked[i].classList.remove("is-highlighted");
      }
      if (typeof opts.onSelection === "function") opts.onSelection(null);
    }
    function highlightRange(range) {
      if (!textLayer) return;
      var spans = textLayer.querySelectorAll("span");
      for (var i = 0; i < spans.length; i++) {
        var span = spans[i];
        try {
          if (range.intersectsNode(span)) span.classList.add("is-highlighted");
        } catch (e) { /* detached node */ }
      }
    }
    function captureSelection() {
      var sel = global.getSelection && global.getSelection();
      if (!sel || sel.rangeCount === 0 || !textLayer) return null;
      var range = sel.getRangeAt(0);
      if (!range || range.collapsed) return null;
      var root = range.commonAncestorContainer;
      if (!(root === textLayer || (root && textLayer.contains(root)))) return null;
      var text = String(range.toString() || "").replace(/\s+/g, " ").trim();
      if (!text) return null;
      var old = textLayer.querySelectorAll(".is-highlighted");
      for (var i = 0; i < old.length; i++) old[i].classList.remove("is-highlighted");
      highlightRange(range);
      selection = { text: text.slice(0, 4000), page: pageNum };
      if (typeof opts.onSelection === "function") opts.onSelection(selection);
      return selection;
    }
    function getSelection() {
      return selection ? { text: selection.text, page: selection.page } : null;
    }

    function renderPage() {
      if (!doc) return Promise.resolve();
      var seq = ++renderSeq;
      if (renderTask) { try { renderTask.cancel(); } catch (e) { /* already done */ } renderTask = null; }
      clearSelection();
      if (typeof opts.onStatus === "function") opts.onStatus("loading");
      return doc.getPage(pageNum).then(function (loadedPage) {
        if (seq !== renderSeq) return null;
        page = loadedPage;
        var unit = page.getViewport({ scale: 1 });
        var scale = (baseWidth() * (zoom / 100)) / unit.width;
        var viewport = page.getViewport({ scale: scale });
        currentViewport = viewport;
        var dpr = Math.min(2, global.devicePixelRatio || 1);
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = Math.floor(viewport.width) + "px";
        canvas.style.height = Math.floor(viewport.height) + "px";
        textLayer.style.width = Math.floor(viewport.width) + "px";
        textLayer.style.height = Math.floor(viewport.height) + "px";
        textLayer.style.setProperty("--scale-factor", String(viewport.scale));
        textLayer.innerHTML = "";
        var ctx = canvas.getContext("2d");
        renderTask = page.render({
          canvasContext: ctx,
          viewport: viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null
        });
        return renderTask.promise.then(function () {
          if (seq !== renderSeq) return null;
          renderTask = null;
          return page.getTextContent();
        }).then(function (textContent) {
          if (!textContent || seq !== renderSeq) return null;
          return lib.renderTextLayer({
            textContentSource: textContent,
            container: textLayer,
            viewport: viewport,
            textDivs: []
          }).promise;
        });
      }).then(function () {
        if (seq !== renderSeq) return;
        notifyPage();
        if (typeof opts.onStatus === "function") opts.onStatus("ready");
      }).catch(function (error) {
        if (seq !== renderSeq) return;
        if (error && (error.name === "RenderingCancelledException" || /cancelled/i.test(String(error.message || "")))) return;
        throw error;
      });
    }

    function open(blob) {
      destroy();
      return loadPdfJs().then(function (loaded) {
        lib = loaded;
        return blob.arrayBuffer();
      }).then(function (buffer) {
        return lib.getDocument({
          data: new Uint8Array(buffer),
          standardFontDataUrl: PDF_FONTS,
          isEvalSupported: false
        }).promise;
      }).then(function (loadedDoc) {
        doc = loadedDoc;
        pages = doc.numPages || 0;
        pageNum = 1;
        zoom = 100;
        if (!pages) throw new Error("invalid_pdf");
        return renderPage();
      }).then(function () {
        return { pages: pages, page: pageNum, zoom: zoom };
      });
    }

    function goTo(next) {
      if (!doc) return Promise.resolve();
      var n = Math.max(1, Math.min(pages, Math.round(Number(next) || 1)));
      if (n === pageNum) return Promise.resolve();
      pageNum = n;
      return renderPage();
    }
    function prev() { return goTo(pageNum - 1); }
    function next() { return goTo(pageNum + 1); }
    function setZoom(value) {
      if (!doc) return Promise.resolve();
      var z = Math.max(50, Math.min(300, Math.round(Number(value) || 100)));
      if (z === zoom) return Promise.resolve();
      zoom = z;
      return renderPage();
    }
    function zoomIn() { return setZoom(zoom + 25); }
    function zoomOut() { return setZoom(zoom - 25); }
    function refit() {
      if (!doc || !pages) return Promise.resolve();
      return renderPage();
    }
    function destroy() {
      renderSeq++;
      if (renderTask) { try { renderTask.cancel(); } catch (e) { /* ignore */ } renderTask = null; }
      if (doc && typeof doc.destroy === "function") { try { doc.destroy(); } catch (e) { /* ignore */ } }
      if (doc && typeof doc.cleanup === "function") { try { doc.cleanup(); } catch (e) { /* ignore */ } }
      doc = null; page = null; pages = 0; pageNum = 1; zoom = 100; currentViewport = null;
      clearSelection();
      if (canvas) { canvas.width = 0; canvas.height = 0; canvas.style.width = ""; canvas.style.height = ""; }
      if (textLayer) textLayer.innerHTML = "";
    }

    return {
      open: open,
      prev: prev,
      next: next,
      goTo: goTo,
      zoomIn: zoomIn,
      zoomOut: zoomOut,
      setZoom: setZoom,
      refit: refit,
      captureSelection: captureSelection,
      getSelection: getSelection,
      clearSelection: clearSelection,
      destroy: destroy,
      getPage: function () { return pageNum; },
      getPages: function () { return pages; },
      getZoom: function () { return zoom; }
    };
  }

  global.SAL_WRITE_PDF = {
    loadPdfJs: loadPdfJs,
    createViewer: createViewer
  };
})(typeof window !== "undefined" ? window : this);
