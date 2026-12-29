/* «محرّر البحث» / Research editor: pure page layout, word and character
   counting. No DOM, no network, no libraries. The browser glue measures the
   real block heights and passes them here, so page numbers come from layout
   (A4 width, 25.4mm margins, 12pt) instead of a words/500 guess. */
(function (global) {
  "use strict";

  // A4 at 96 CSS px/inch: 210mm x 297mm; 1in = 25.4mm = 96px.
  var PAGE_WIDTH_PX = 794;
  var PAGE_HEIGHT_PX = 1123;
  var MARGIN_PX = 96;
  var CONTENT_WIDTH_PX = PAGE_WIDTH_PX - MARGIN_PX * 2; // 602
  var CONTENT_HEIGHT_PX = PAGE_HEIGHT_PX - MARGIN_PX * 2; // 931
  var DEFAULT_FONT_PX = 16; // 12pt
  var FONTS = ["Arial", "Simplified Arabic", "Calibri", "Times New Roman"];
  var SIZES = [10, 11, 12, 14, 16, 18, 20, 22, 24];

  function clampNumber(value, min, max, fallback) {
    var n = Number(value);
    if (!isFinite(n)) n = fallback;
    return Math.min(max, Math.max(min, n));
  }

  function countChars(text) {
    if (typeof text !== "string" || !text) return 0;
    return text.replace(/\s+/g, "").length;
  }

  // blocks: [{ height: number, break?: boolean }] in document order.
  // A break block forces the next block to start on a new page and counts as
  // its own page boundary (like a manual Word page break).
  function layout(blocks, contentHeight) {
    var limit = Number(contentHeight) > 0 ? Number(contentHeight) : CONTENT_HEIGHT_PX;
    var page = 1;
    var y = 0;
    var starts = [];
    var list = Array.isArray(blocks) ? blocks : [];
    for (var i = 0; i < list.length; i++) {
      var block = list[i] || {};
      if (block["break"]) {
        starts.push(page);
        page += 1;
        y = 0;
        continue;
      }
      var h = Number(block.height);
      if (!isFinite(h) || h < 0) h = 0;
      if (h > 0 && y > 0.5 && y + h > limit + 0.5) {
        page += 1;
        y = 0;
      }
      starts.push(page);
      y += h;
      while (y > limit + 0.5) {
        page += 1;
        y -= limit;
      }
    }
    return { pages: Math.max(1, page), starts: starts };
  }

  // Page number of a point inside a block that started at starts[blockIndex].
  // localTop is the offset in px from the block's top to the caret.
  function pageAtOffset(layoutResult, blockIndex, localTop, contentHeight) {
    var limit = Number(contentHeight) > 0 ? Number(contentHeight) : CONTENT_HEIGHT_PX;
    var starts = layoutResult && Array.isArray(layoutResult.starts) ? layoutResult.starts : [];
    var base = blockIndex >= 0 && blockIndex < starts.length ? starts[blockIndex] : 1;
    var offset = Number(localTop);
    if (!isFinite(offset) || offset < 0) offset = 0;
    var extra = Math.floor(offset / limit);
    var page = base + extra;
    var total = layoutResult && layoutResult.pages ? layoutResult.pages : 1;
    return Math.max(1, Math.min(page, Math.max(1, total)));
  }

  function summarize(input) {
    var words = Math.max(0, Math.floor(Number(input && input.words) || 0));
    var chars = Math.max(0, Math.floor(Number(input && input.chars) || 0));
    var layoutResult = layout(input && input.blocks, input && input.contentHeight);
    var page = clampNumber(input && input.page, 1, layoutResult.pages, 1);
    return { words: words, chars: chars, page: Math.floor(page), pages: layoutResult.pages };
  }

  function formatPageStatus(summary, labels) {
    var l = labels || {};
    var page = summary && summary.page ? summary.page : 1;
    var pages = summary && summary.pages ? summary.pages : 1;
    var template = l.pageOf || "Page {p} of {n}";
    return template.replace("{p}", String(page)).replace("{n}", String(pages));
  }

  global.SAL_WRITE_PAGES = {
    PAGE_WIDTH_PX: PAGE_WIDTH_PX,
    PAGE_HEIGHT_PX: PAGE_HEIGHT_PX,
    MARGIN_PX: MARGIN_PX,
    CONTENT_WIDTH_PX: CONTENT_WIDTH_PX,
    CONTENT_HEIGHT_PX: CONTENT_HEIGHT_PX,
    DEFAULT_FONT_PX: DEFAULT_FONT_PX,
    FONTS: FONTS,
    SIZES: SIZES,
    countChars: countChars,
    layout: layout,
    pageAtOffset: pageAtOffset,
    summarize: summarize,
    formatPageStatus: formatPageStatus
  };
})(typeof window !== "undefined" ? window : this);
