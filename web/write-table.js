/* «محرّر البحث» / Research editor: pure table model helpers. The editor uses
   the DOM for live tables; these functions describe the same operations
   (insert/edit cell, add/delete row and column, header row, merge, alignment)
   without a DOM so they can be tested directly. */
(function (global) {
  "use strict";

  var MAX_ROWS = 30;
  var MAX_COLS = 12;
  var ALIGNS = ["left", "center", "right", "justify", "auto"];

  function clampInt(value, min, max, fallback) {
    var n = Math.floor(Number(value));
    if (!isFinite(n)) n = fallback;
    return Math.min(max, Math.max(min, n));
  }

  function makeCell(text, extra) {
    var cell = { text: typeof text === "string" ? text : "", colspan: 1, rowspan: 1, align: "auto", dir: "auto" };
    if (extra) {
      if (extra.colspan) cell.colspan = clampInt(extra.colspan, 1, MAX_COLS, 1);
      if (extra.align && ALIGNS.indexOf(extra.align) !== -1) cell.align = extra.align;
      if (extra.dir === "rtl" || extra.dir === "ltr") cell.dir = extra.dir;
    }
    return cell;
  }

  function createTable(rows, cols, header) {
    var r = clampInt(rows, 1, MAX_ROWS, 3);
    var c = clampInt(cols, 1, MAX_COLS, 3);
    var body = [];
    for (var i = 0; i < r; i++) {
      var row = [];
      for (var j = 0; j < c; j++) row.push(makeCell(""));
      body.push(row);
    }
    return { header: header !== false, rows: body, borders: true, headerBg: "#d9e2f3", dir: "auto" };
  }

  function cloneModel(model) {
    return JSON.parse(JSON.stringify(model));
  }

  function setCell(model, row, col, patch) {
    var next = cloneModel(model);
    var cell = next.rows[row] && next.rows[row][col];
    if (!cell) return next;
    if (patch && typeof patch.text === "string") cell.text = patch.text.slice(0, 4000);
    if (patch && patch.align && ALIGNS.indexOf(patch.align) !== -1) cell.align = patch.align;
    if (patch && (patch.dir === "rtl" || patch.dir === "ltr" || patch.dir === "auto")) cell.dir = patch.dir;
    return next;
  }

  function addRow(model, index) {
    var next = cloneModel(model);
    var at = clampInt(index, 0, next.rows.length, next.rows.length);
    var width = next.rows[0] ? next.rows[0].length : 1;
    var row = [];
    for (var i = 0; i < width; i++) row.push(makeCell(""));
    next.rows.splice(at, 0, row);
    next.rows = next.rows.slice(0, MAX_ROWS);
    return next;
  }

  function deleteRow(model, index) {
    var next = cloneModel(model);
    if (next.rows.length <= 1) return next;
    var at = clampInt(index, 0, next.rows.length - 1, next.rows.length - 1);
    next.rows.splice(at, 1);
    return next;
  }

  function addCol(model, index) {
    var next = cloneModel(model);
    var width = next.rows[0] ? next.rows[0].length : 0;
    if (width >= MAX_COLS) return next;
    var at = clampInt(index, 0, width, width);
    for (var r = 0; r < next.rows.length; r++) next.rows[r].splice(at, 0, makeCell(""));
    return next;
  }

  function deleteCol(model, index) {
    var next = cloneModel(model);
    var width = next.rows[0] ? next.rows[0].length : 0;
    if (width <= 1) return next;
    var at = clampInt(index, 0, width - 1, width - 1);
    for (var r = 0; r < next.rows.length; r++) next.rows[r].splice(at, 1);
    return next;
  }

  // Merge a cell with the next cell in the same row (colspan).
  function mergeRight(model, row, col) {
    var next = cloneModel(model);
    var cells = next.rows[row];
    if (!cells || !cells[col] || !cells[col + 1]) return next;
    var left = cells[col];
    var right = cells[col + 1];
    left.text = [left.text, right.text].filter(Boolean).join(" ");
    left.colspan = (left.colspan || 1) + (right.colspan || 1);
    cells.splice(col + 1, 1);
    return next;
  }

  function toggleHeader(model) {
    var next = cloneModel(model);
    next.header = !next.header;
    return next;
  }

  function cellCount(model) {
    var n = 0;
    for (var r = 0; r < model.rows.length; r++) n += model.rows[r].length;
    return n;
  }

  global.SAL_WRITE_TABLE = {
    MAX_ROWS: MAX_ROWS,
    MAX_COLS: MAX_COLS,
    ALIGNS: ALIGNS,
    createTable: createTable,
    setCell: setCell,
    addRow: addRow,
    deleteRow: deleteRow,
    addCol: addCol,
    deleteCol: deleteCol,
    mergeRight: mergeRight,
    toggleHeader: toggleHeader,
    cellCount: cellCount
  };
})(typeof window !== "undefined" ? window : this);
