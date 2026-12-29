/* «محرّر البحث» / Research editor: pure image helpers. Images stay in the
   browser (IndexedDB). This file only validates, scales and describes them;
   it never reads or sends data over the network. */
(function (global) {
  "use strict";

  var MAX_INPUT_BYTES = 8 * 1024 * 1024;
  var MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
  var MAX_WIDTH = 1400;
  var MAX_HEIGHT = 1400;
  var TYPES = ["image/jpeg", "image/png", "image/webp"];
  var EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  var ALIGNS = ["left", "center", "right"];
  var IMAGE_ID_RE = /^img-[A-Za-z0-9_-]{4,40}$/;

  function typeAllowed(type) {
    return TYPES.indexOf(String(type || "").toLowerCase()) !== -1;
  }

  function extensionFor(type) {
    return EXT[String(type || "").toLowerCase()] || "png";
  }

  // Returns { ok, code } where code is "" | "empty" | "type" | "too_large".
  function validateImage(meta) {
    meta = meta || {};
    if (!meta.type && !meta.size) return { ok: false, code: "empty" };
    if (!typeAllowed(meta.type)) return { ok: false, code: "type" };
    var size = Number(meta.size) || 0;
    if (size <= 0) return { ok: false, code: "empty" };
    if (size > MAX_INPUT_BYTES) return { ok: false, code: "too_large" };
    return { ok: true, code: "" };
  }

  function targetSize(width, height) {
    var w = Math.max(1, Number(width) || 1);
    var h = Math.max(1, Number(height) || 1);
    var scale = Math.min(1, MAX_WIDTH / w, MAX_HEIGHT / h);
    return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
  }

  // editor state: { present, type, size, alt, width, height } -> status code.
  function imageStatus(state) {
    state = state || {};
    if (!state.present) return "missing";
    var check = validateImage({ type: state.type, size: state.size });
    if (!check.ok) return check.code === "too_large" ? "too_large" : "invalid";
    if (!String(state.alt || "").trim()) return "needs_alt";
    var w = Number(state.width) || 0;
    var h = Number(state.height) || 0;
    if (w > MAX_WIDTH || h > MAX_HEIGHT) return "will_resize";
    return "ok";
  }

  function normalizeFigure(input) {
    input = input || {};
    var id = String(input.id || "").trim();
    if (!IMAGE_ID_RE.test(id)) return null;
    var unit = input.unit === "px" ? "px" : "pct";
    var raw = Number(input.width);
    if (!isFinite(raw)) raw = 100;
    var width = unit === "px" ? Math.round(Math.min(MAX_WIDTH, Math.max(40, raw))) : Math.round(Math.min(100, Math.max(10, raw)));
    var align = ALIGNS.indexOf(input.align) !== -1 ? input.align : "center";
    return {
      id: id,
      unit: unit,
      width: width,
      align: align,
      alt: String(input.alt || "").replace(/\s+/g, " ").trim().slice(0, 500),
      caption: String(input.caption || "").replace(/\s+/g, " ").trim().slice(0, 500)
    };
  }

  global.SAL_WRITE_IMAGE = {
    MAX_INPUT_BYTES: MAX_INPUT_BYTES,
    MAX_OUTPUT_BYTES: MAX_OUTPUT_BYTES,
    MAX_WIDTH: MAX_WIDTH,
    MAX_HEIGHT: MAX_HEIGHT,
    TYPES: TYPES,
    ALIGNS: ALIGNS,
    typeAllowed: typeAllowed,
    extensionFor: extensionFor,
    validateImage: validateImage,
    targetSize: targetSize,
    imageStatus: imageStatus,
    normalizeFigure: normalizeFigure,
    IMAGE_ID_RE: IMAGE_ID_RE
  };
})(typeof window !== "undefined" ? window : this);
