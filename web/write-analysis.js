/* «محرّر البحث» analysis tools: SWOT, Fishbone and SCAMPER.
   Pure data + HTML builder; no DOM, no network, no AI. Empty fields stay empty. */
(function (global) {
  "use strict";

  var SWOT_KEYS = ["strengths", "weaknesses", "opportunities", "threats"];
  var SCAMPER_KEYS = ["substitute", "combine", "adapt", "modify", "otherUse", "eliminate", "reverse"];
  var DEFAULT_BRANCH_IDS = ["people", "process", "technology", "data"];
  var OPTIONAL_BRANCH_IDS = ["environment", "policy"];
  var ANALYSIS_KINDS = ["swot", "fishbone", "scamper"];
  var FONTS = ["Arial", "Simplified Arabic", "Calibri", "Times New Roman"];
  var ALIGNS = ["left", "center", "right", "justify"];
  var MAX_ITEMS = 40;
  var MAX_ITEM_LEN = 500;
  var MAX_BRANCHES = 6;
  var MIN_BRANCHES = 4;

  var LABELS = {
    ar: {
      tools: { swot: "تحليل SWOT", fishbone: "تحليل Fishbone", scamper: "تحليل SCAMPER" },
      problem: "المشكلة الرئيسية",
      problemShort: "المشكلة",
      swot: { strengths: "القوة", weaknesses: "الضعف", opportunities: "الفرص", threats: "التهديدات" },
      scamper: { substitute: "بدّل", combine: "اجمع", adapt: "عدّل", modify: "كبّر/صغّر", otherUse: "استخدم بشكل تاني", eliminate: "اشيل", reverse: "اعكس" },
      branches: { people: "بشر", process: "عمليات", technology: "تقنية", data: "بيانات", environment: "بيئة", policy: "سياسات" },
      branchFallback: "فرع",
      branchHeader: "الفرع",
      itemsHeader: "البنود"
    },
    en: {
      tools: { swot: "SWOT analysis", fishbone: "Fishbone analysis", scamper: "SCAMPER analysis" },
      problem: "Main problem",
      problemShort: "Problem",
      swot: { strengths: "Strengths", weaknesses: "Weaknesses", opportunities: "Opportunities", threats: "Threats" },
      scamper: { substitute: "Substitute", combine: "Combine", adapt: "Adapt", modify: "Modify", otherUse: "Put to another use", eliminate: "Eliminate", reverse: "Reverse" },
      branches: { people: "People", process: "Process", technology: "Technology", data: "Data", environment: "Environment", policy: "Policies" },
      branchFallback: "Branch",
      branchHeader: "Branch",
      itemsHeader: "Items"
    },
    fr: {
      tools: { swot: "Analyse SWOT", fishbone: "Analyse Fishbone", scamper: "Analyse SCAMPER" },
      problem: "Problème principal",
      problemShort: "Problème",
      swot: { strengths: "Forces", weaknesses: "Faiblesses", opportunities: "Opportunités", threats: "Menaces" },
      scamper: { substitute: "Remplacer", combine: "Combiner", adapt: "Adapter", modify: "Modifier", otherUse: "Autre usage", eliminate: "Éliminer", reverse: "Inverser" },
      branches: { people: "Personnes", process: "Processus", technology: "Technologie", data: "Données", environment: "Environnement", policy: "Politiques" },
      branchFallback: "Branche",
      branchHeader: "Branche",
      itemsHeader: "Éléments"
    }
  };

  function normLang(lang) { return lang === "en" || lang === "fr" ? lang : "ar"; }
  function labels(lang) { return LABELS[normLang(lang)]; }
  function clean(value, max) {
    return typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max || 500) : "";
  }
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function clone(value) {
    try { return JSON.parse(JSON.stringify(value)); } catch (e) { return null; }
  }
  function newList(keys) {
    var out = {};
    for (var i = 0; i < keys.length; i++) out[keys[i]] = [];
    return out;
  }
  function emptyAnalyses() {
    return { swot: newList(SWOT_KEYS), fishbone: { problem: "", branches: [] }, scamper: newList(SCAMPER_KEYS) };
  }
  function newBranch(id, title) {
    return { id: id, title: title || "", items: [] };
  }
  function normalizeItemList(raw) {
    var out = [];
    if (!Array.isArray(raw)) return out;
    for (var i = 0; i < raw.length && out.length < MAX_ITEMS; i++) {
      var text = clean(raw[i], MAX_ITEM_LEN);
      if (text) out.push(text);
    }
    return out;
  }
  function normalizeAnalyses(raw) {
    var out = emptyAnalyses();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
    if (raw.swot && typeof raw.swot === "object") {
      for (var i = 0; i < SWOT_KEYS.length; i++) out.swot[SWOT_KEYS[i]] = normalizeItemList(raw.swot[SWOT_KEYS[i]]);
    }
    if (raw.scamper && typeof raw.scamper === "object") {
      for (var j = 0; j < SCAMPER_KEYS.length; j++) out.scamper[SCAMPER_KEYS[j]] = normalizeItemList(raw.scamper[SCAMPER_KEYS[j]]);
    }
    if (raw.fishbone && typeof raw.fishbone === "object") {
      out.fishbone.problem = clean(raw.fishbone.problem, MAX_ITEM_LEN);
      if (Array.isArray(raw.fishbone.branches)) {
        var used = {};
        for (var b = 0; b < raw.fishbone.branches.length && out.fishbone.branches.length < MAX_BRANCHES; b++) {
          var source = raw.fishbone.branches[b];
          if (!source || typeof source !== "object") continue;
          var id = clean(source.id, 20).replace(/[^A-Za-z0-9_-]/g, "");
          if (!id || used[id]) id = "b" + (out.fishbone.branches.length + 1);
          if (used[id]) continue;
          used[id] = true;
          out.fishbone.branches.push({
            id: id,
            title: clean(source.title, 80),
            items: normalizeItemList(source.items)
          });
        }
      }
    }
    return out;
  }
  function ensureFishboneBranches(analyses) {
    var out = analyses && typeof analyses === "object" ? analyses : emptyAnalyses();
    if (!out.fishbone || !Array.isArray(out.fishbone.branches) || out.fishbone.branches.length === 0) {
      out.fishbone = out.fishbone && typeof out.fishbone === "object" ? out.fishbone : { problem: "", branches: [] };
      out.fishbone.branches = DEFAULT_BRANCH_IDS.map(function (id) { return newBranch(id, ""); });
    }
    return out;
  }
  function branchLabel(branch, lang, index) {
    var L = labels(lang);
    var custom = clean(branch && branch.title, 80);
    if (custom) return custom;
    var id = branch && branch.id ? String(branch.id) : "";
    if (L.branches[id]) return L.branches[id];
    return L.branchFallback + " " + ((Number(index) || 0) + 1);
  }

  // Resolve a target list inside a (cloned) analyses object.
  function resolveList(obj, target) {
    if (!obj || !target) return null;
    if (target.tool === "swot" && obj.swot && SWOT_KEYS.indexOf(target.key) !== -1) return obj.swot[target.key];
    if (target.tool === "scamper" && obj.scamper && SCAMPER_KEYS.indexOf(target.key) !== -1) return obj.scamper[target.key];
    if (target.tool === "fishbone" && obj.fishbone && Array.isArray(obj.fishbone.branches)) {
      for (var i = 0; i < obj.fishbone.branches.length; i++) {
        if (obj.fishbone.branches[i] && obj.fishbone.branches[i].id === target.branchId) return obj.fishbone.branches[i].items;
      }
    }
    return null;
  }
  function withClone(analyses, mutate) {
    var copy = clone(normalizeAnalyses(analyses)) || emptyAnalyses();
    mutate(copy);
    return copy;
  }
  function addItem(analyses, target, text) {
    var value = clean(text, MAX_ITEM_LEN);
    if (!value) return analyses;
    return withClone(analyses, function (copy) {
      var list = resolveList(copy, target);
      if (!list) return;
      var exists = false;
      for (var i = 0; i < list.length; i++) if (list[i] === value) { exists = true; break; }
      if (!exists && list.length < MAX_ITEMS) list.push(value);
    });
  }
  function setItem(analyses, target, index, text) {
    return withClone(analyses, function (copy) {
      var list = resolveList(copy, target);
      if (!list || index < 0 || index >= list.length) return;
      list[index] = clean(text, MAX_ITEM_LEN);
    });
  }
  function removeItem(analyses, target, index) {
    return withClone(analyses, function (copy) {
      var list = resolveList(copy, target);
      if (!list || index < 0 || index >= list.length) return;
      list.splice(index, 1);
    });
  }
  function moveItem(analyses, target, index, delta) {
    return withClone(analyses, function (copy) {
      var list = resolveList(copy, target);
      if (!list) return;
      var next = index + delta;
      if (index < 0 || index >= list.length || next < 0 || next >= list.length) return;
      var tmp = list[index];
      list[index] = list[next];
      list[next] = tmp;
    });
  }
  function setProblem(analyses, text) {
    return withClone(analyses, function (copy) { copy.fishbone.problem = clean(text, MAX_ITEM_LEN); });
  }
  function setBranchTitle(analyses, branchId, text) {
    return withClone(analyses, function (copy) {
      for (var i = 0; i < copy.fishbone.branches.length; i++) {
        if (copy.fishbone.branches[i].id === branchId) copy.fishbone.branches[i].title = clean(text, 80);
      }
    });
  }
  function nextBranchId(analyses) {
    var used = {};
    var branches = analyses && analyses.fishbone && Array.isArray(analyses.fishbone.branches) ? analyses.fishbone.branches : [];
    for (var i = 0; i < branches.length; i++) if (branches[i] && branches[i].id) used[branches[i].id] = true;
    for (var j = 0; j < OPTIONAL_BRANCH_IDS.length; j++) if (!used[OPTIONAL_BRANCH_IDS[j]]) return OPTIONAL_BRANCH_IDS[j];
    for (var n = 5; n <= MAX_BRANCHES; n++) if (!used["b" + n]) return "b" + n;
    return "";
  }
  function addBranch(analyses) {
    return withClone(analyses, function (copy) {
      if (copy.fishbone.branches.length >= MAX_BRANCHES) return;
      var id = nextBranchId(copy);
      if (id) copy.fishbone.branches.push(newBranch(id, ""));
    });
  }
  function removeBranch(analyses, branchId) {
    return withClone(analyses, function (copy) {
      if (copy.fishbone.branches.length <= MIN_BRANCHES) return;
      copy.fishbone.branches = copy.fishbone.branches.filter(function (b) { return b && b.id !== branchId; });
    });
  }

  function normalizeFormat(fmt, lang) {
    fmt = fmt && typeof fmt === "object" ? fmt : {};
    var font = clean(fmt.font, 30);
    if (FONTS.indexOf(font) === -1) font = "";
    var sizeRaw = Number(fmt.size);
    var size = Number.isFinite(sizeRaw) && sizeRaw >= 10 && sizeRaw <= 24 ? String(Math.round(sizeRaw)) : "";
    var color = /^#[0-9a-fA-F]{6}$/.test(String(fmt.color || "")) ? String(fmt.color).toLowerCase() : "";
    var align = ALIGNS.indexOf(fmt.align) !== -1 ? fmt.align : "";
    var dir = fmt.dir === "rtl" || fmt.dir === "ltr" ? fmt.dir : normLang(lang) === "ar" ? "rtl" : "ltr";
    if (!align) align = dir === "rtl" ? "right" : "left";
    return { font: font, size: size, color: color, align: align, dir: dir };
  }
  function fmtAttrs(f) {
    var attrs = [];
    if (f.font) attrs.push('data-font="' + esc(f.font) + '"');
    if (f.size) attrs.push('data-size="' + esc(f.size) + '"');
    if (f.color) attrs.push('data-color="' + esc(f.color) + '"');
    return attrs.join(" ");
  }
  function styled(text, f) {
    var value = String(text == null ? "" : text);
    if (!value) return "";
    var attrs = fmtAttrs(f);
    if (!attrs) return esc(value);
    return '<span class="w-fmt" ' + attrs + ">" + esc(value) + "</span>";
  }
  function labelHtml(text, f) {
    return "<strong>" + styled(text, f) + "</strong>";
  }
  function itemsHtml(items, f) {
    var out = "";
    var list = Array.isArray(items) ? items : [];
    for (var i = 0; i < list.length; i++) {
      var text = clean(list[i], MAX_ITEM_LEN);
      if (!text) continue;
      out += "<p>• " + styled(text, f) + "</p>";
    }
    return out;
  }
  function cellAttrs(f, extra) {
    return ' data-align="' + f.align + '" data-dir="' + f.dir + '"' + (extra || "");
  }
  function tableOpen(kind, f) {
    return '<table class="write-table" data-border="1" data-header-bg="#d9e2f3" data-dir="' + f.dir + '" data-analysis="' + kind + '">';
  }
  function headingHtml(kind, lang, f) {
    var title = labels(lang).tools[kind];
    return "<h2>" + (fmtAttrs(f) ? styled(title, f) : esc(title)) + "</h2>";
  }

  function buildSwotHtml(analyses, lang, fmt) {
    var data = normalizeAnalyses(analyses);
    var L = labels(lang);
    var f = normalizeFormat(fmt, lang);
    var cells = [
      { label: L.swot.strengths, items: data.swot.strengths },
      { label: L.swot.weaknesses, items: data.swot.weaknesses },
      { label: L.swot.opportunities, items: data.swot.opportunities },
      { label: L.swot.threats, items: data.swot.threats }
    ];
    var html = headingHtml("swot", lang, f) + tableOpen("swot", f) + "<tbody>";
    for (var r = 0; r < 2; r++) {
      html += "<tr>";
      for (var c = 0; c < 2; c++) {
        var cell = cells[r * 2 + c];
        html += "<td" + cellAttrs(f) + "><p>" + labelHtml(cell.label, f) + "</p>" + itemsHtml(cell.items, f) + "</td>";
      }
      html += "</tr>";
    }
    html += "</tbody></table>";
    return html;
  }

  function buildScamperHtml(analyses, lang, fmt) {
    var data = normalizeAnalyses(analyses);
    var L = labels(lang);
    var f = normalizeFormat(fmt, lang);
    var html = headingHtml("scamper", lang, f) + tableOpen("scamper", f) + "<tbody>";
    for (var i = 0; i < SCAMPER_KEYS.length; i++) {
      var key = SCAMPER_KEYS[i];
      html += "<tr><td" + cellAttrs(f) + "><p>" + labelHtml(L.scamper[key], f) + "</p></td>"
        + "<td" + cellAttrs(f) + ">" + itemsHtml(data.scamper[key], f) + "</td></tr>";
    }
    html += "</tbody></table>";
    return html;
  }

  function buildFishboneHtml(analyses, lang, fmt) {
    var data = ensureFishboneBranches(normalizeAnalyses(analyses));
    var L = labels(lang);
    var f = normalizeFormat(fmt, lang);
    var html = headingHtml("fishbone", lang, f);
    var problem = clean(data.fishbone.problem, MAX_ITEM_LEN);
    if (problem) {
      html += '<p data-align="' + f.align + '" data-dir="' + f.dir + '">' + labelHtml(L.problemShort + ":", f) + " " + styled(problem, f) + "</p>";
    }
    html += tableOpen("fishbone", f) + "<thead><tr>"
      + "<th" + cellAttrs(f) + ">" + styled(L.branchHeader, f) + "</th>"
      + "<th" + cellAttrs(f) + ">" + styled(L.itemsHeader, f) + "</th>"
      + "</tr></thead><tbody>";
    for (var i = 0; i < data.fishbone.branches.length; i++) {
      var branch = data.fishbone.branches[i];
      html += "<tr><td" + cellAttrs(f) + "><p>" + labelHtml(branchLabel(branch, lang, i), f) + "</p></td>"
        + "<td" + cellAttrs(f) + ">" + itemsHtml(branch.items, f) + "</td></tr>";
    }
    html += "</tbody></table>";
    return html;
  }

  function buildInsertHtml(kind, analyses, lang, fmt) {
    if (kind === "fishbone") return buildFishboneHtml(analyses, lang, fmt);
    if (kind === "scamper") return buildScamperHtml(analyses, lang, fmt);
    if (kind === "swot") return buildSwotHtml(analyses, lang, fmt);
    return "";
  }

  global.SAL_WRITE_ANALYSIS = {
    SWOT_KEYS: SWOT_KEYS,
    SCAMPER_KEYS: SCAMPER_KEYS,
    DEFAULT_BRANCH_IDS: DEFAULT_BRANCH_IDS,
    OPTIONAL_BRANCH_IDS: OPTIONAL_BRANCH_IDS,
    ANALYSIS_KINDS: ANALYSIS_KINDS,
    MAX_BRANCHES: MAX_BRANCHES,
    MIN_BRANCHES: MIN_BRANCHES,
    MAX_ITEMS: MAX_ITEMS,
    labels: labels,
    clean: clean,
    newBranch: newBranch,
    emptyAnalyses: emptyAnalyses,
    normalizeAnalyses: normalizeAnalyses,
    ensureFishboneBranches: ensureFishboneBranches,
    branchLabel: branchLabel,
    addItem: addItem,
    setItem: setItem,
    removeItem: removeItem,
    moveItem: moveItem,
    setProblem: setProblem,
    setBranchTitle: setBranchTitle,
    nextBranchId: nextBranchId,
    addBranch: addBranch,
    removeBranch: removeBranch,
    normalizeFormat: normalizeFormat,
    buildSwotHtml: buildSwotHtml,
    buildFishboneHtml: buildFishboneHtml,
    buildScamperHtml: buildScamperHtml,
    buildInsertHtml: buildInsertHtml,
    labelsForTest: LABELS
  };
})(typeof window !== "undefined" ? window : this);
