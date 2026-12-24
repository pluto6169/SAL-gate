/* «نوت» / Nut — floating celestial map of SAL Gate knowledge.
   Full-viewport sky: drag to pan, wheel or pinch to zoom, rotate with
   Shift+drag / right-drag / Shift+wheel / two-finger twist. Click or tap any
   star, constellation, relation line, zodiac or named real star for a floating
   info panel. Loads /nut-data.js on demand and reads the local sky dataset
   already exposed by /sky-data.js. No external libraries; same-origin API
   calls only for glossary and published-source search. */
(function () {
  "use strict";

  var lang = (document.documentElement.lang || "ar").toLowerCase().slice(0, 2);
  if (lang !== "ar" && lang !== "en" && lang !== "fr") lang = "ar";
  var dir = (document.documentElement.dir || (lang === "ar" ? "rtl" : "ltr")).toLowerCase() === "ltr" ? "ltr" : "rtl";
  var langIdx = lang === "en" ? 1 : lang === "fr" ? 2 : 0;
  var langSuffix = lang === "ar" ? "" : "?lang=" + lang;
  var HINT_KEY = "sal-nut-hint-seen";
  var B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
  var REL_COLOR_VAR = {
    broader: "--rel-broader", narrower: "--rel-narrower", related: "--rel-related",
    "part-of": "--rel-part-of", "used-in": "--rel-used-in", use: "--rel-used-in", "used-for": "--rel-used-in",
    supports: "--rel-supports", precedes: "--rel-precedes", "exact-match": "--rel-exact-match",
    "close-match": "--rel-close-match", "translation-of": "--rel-translation-of"
  };
  var REL_TYPE = {
    broader: ["أعم", "Broader", "Plus large"],
    narrower: ["أخص", "Narrower", "Plus étroit"],
    related: ["ذات صلة", "Related", "Lié"],
    "part-of": ["جزء من", "Part of", "Fait partie de"],
    "used-in": ["يُستخدم في", "Used in", "Utilisé dans"],
    use: ["يستخدم", "Uses", "Utilise"],
    "used-for": ["يُستخدم لـ", "Used for", "Utilisé pour"],
    supports: ["يدعم", "Supports", "Soutient"],
    precedes: ["يمهّد لـ", "Precedes", "Précède"],
    "exact-match": ["مطابق تام", "Exact match", "Correspondance exacte"],
    "close-match": ["مطابق قريب", "Close match", "Correspondance proche"],
    "translation-of": ["ترجمة", "Translation of", "Traduction de"]
  };

  var mqReduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduce = !!(mqReduce && mqReduce.matches);

  function t(ar, en, fr) { return lang === "en" ? en : lang === "fr" ? fr : ar; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;";
    });
  }
  function relLabel(type) {
    var r = REL_TYPE[String(type || "").toLowerCase().replace(/_/g, "-")];
    return r ? t(r[0], r[1], r[2]) : String(type || "");
  }
  function relColorVar(type) {
    var k = String(type || "").toLowerCase().replace(/_/g, "-");
    return REL_COLOR_VAR[k] || "--rel-default";
  }
  function relDesc(type) {
    var k = String(type || "").toLowerCase().replace(/_/g, "-");
    var m = {
      broader: ["علاقة تصنيف: الطرف الأول أعم من الطرف الثاني.", "Taxonomy relation: the first concept is broader than the second.", "Relation de taxonomie : le premier concept est plus large que le second."],
      narrower: ["علاقة تصنيف: الطرف الأول أخص من الطرف الثاني.", "Taxonomy relation: the first concept is narrower than the second.", "Relation de taxonomie : le premier concept est plus étroit que le second."],
      related: ["علاقة ذات صلة معتمدة بين المفهومين.", "An approved related relation between the two concepts.", "Relation liée approuvée entre les deux concepts."],
      use: ["علاقة استخدام معتمدة: المفهوم الأول يستخدم الثاني.", "An approved uses relation: the first concept uses the second.", "Relation d’utilisation approuvée : le premier concept utilise le second."],
      "used-for": ["علاقة استخدام معتمدة: المفهوم الأول يُستخدم لأجل الثاني.", "An approved used-for relation: the first concept is used for the second.", "Relation d’utilisation approuvée : le premier concept sert au second."],
      "used-in": ["علاقة استخدام معتمدة: المفهوم الأول يُستخدم في الثاني.", "An approved used-in relation: the first concept is used in the second.", "Relation d’utilisation approuvée : le premier concept est utilisé dans le second."],
      "part-of": ["علاقة جزء من: المفهوم الأول جزء من الثاني.", "A part-of relation: the first concept is part of the second.", "Relation partie de : le premier concept fait partie du second."],
      supports: ["علاقة دعم معتمدة بين المفهومين.", "An approved supports relation between the two concepts.", "Relation de soutien approuvée entre les deux concepts."],
      precedes: ["علاقة تمهيد معتمدة: المفهوم الأول يمهّد للثاني.", "An approved precedes relation: the first concept precedes the second.", "Relation de précédence approuvée : le premier concept précède le second."],
      "exact-match": ["علاقة مطابقة تامة بين تسميتين.", "An exact-match relation between two labels.", "Relation de correspondance exacte entre deux libellés."],
      "close-match": ["علاقة مطابقة قريبة بين تسميتين.", "A close-match relation between two labels.", "Relation de correspondance proche entre deux libellés."],
      "translation-of": ["علاقة ترجمة معتمدة بين مفهومين.", "An approved translation relation between two concepts.", "Relation de traduction approuvée entre deux concepts."]
    };
    var r = m[k];
    return r ? t(r[0], r[1], r[2]) : t("علاقة معتمدة بين مفهومين في SAL Gate.", "An approved relation between two SAL Gate concepts.", "Relation approuvée entre deux concepts SAL Gate.");
  }
  function hrefFor(id) { return "/c/" + encodeURIComponent(id) + langSuffix; }
  function nameOf(n, idx) { return (n && (n[idx] || n[0])) || ""; }
  function dec64(s) {
    var v = 0;
    for (var i = 0; i < s.length; i++) v = v * 64 + B64.indexOf(s.charAt(i));
    return v;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function normRa(a) { a = a % 360; return a < 0 ? a + 360 : a; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }

  function decodeSky() {
    var S = window.SAL_SKY;
    if (!S || !S.stars) return [];
    var s = S.stars, chunk = 13, out = [];
    for (var i = 0; i + chunk <= s.length; i += chunk) {
      var c = s.slice(i, i + chunk);
      out.push({
        ordinal: i / chunk,
        ra: dec64(c.slice(0, 3)) / 100,
        dec: dec64(c.slice(3, 6)) / 100 - 90,
        mag: dec64(c.slice(6, 8)) / 10 - 2,
        ci: dec64(c.slice(8, 9)),
        ni: dec64(c.slice(9, 11)),
        con: dec64(c.slice(11, 13))
      });
    }
    return out;
  }

  var isLight = document.documentElement.getAttribute("data-theme") === "light";

  function cssColors() {
    var cs = getComputedStyle(document.documentElement);
    function v(name, fb) { var x = cs.getPropertyValue(name); x = x ? x.trim() : ""; return x || fb; }
    isLight = document.documentElement.getAttribute("data-theme") === "light";
    return {
      accent: v("--accent", "#c9a84c"),
      text: v("--text", "#f0e8d8"),
      muted: v("--text-muted", "#a89f8e"),
      border: v("--border", "#2b251d"),
      bg: v("--bg", "#0b0a08"),
      surface: v("--surface", "#15120e"),
      relBroader: v("--rel-broader", "#b79cff"),
      relRelated: v("--rel-related", "#f5e6a8"),
      relUse: v("--rel-used-in", "#b79cff"),
      relDefault: v("--rel-default", "#a89f8e"),
      relNarrower: v("--rel-narrower", "#6fe3ee"),
      relPartOf: v("--rel-part-of", "#d76a8c"),
      seaText: v("--sea-text", "#4fa8a4"),
      accent2Text: v("--accent-2-text", "#e8a0a0"),
      font: cs.fontFamily || "sans-serif",
      displayFont: v("--font-display", "serif")
    };
  }
  function relColor(type, c) {
    var varName = relColorVar(type);
    if (varName === "--rel-broader" || varName === "--rel-narrower") return c.relBroader;
    if (varName === "--rel-related" || varName === "--rel-precedes") return c.relRelated;
    if (varName === "--rel-used-in") return c.relUse;
    return c.relDefault;
  }
  function starColor(ci) {
    var b = (Math.max(0, Math.min(44, ci)) / 44) * 2.4 - 0.3;
    if (b < 0.0) return "#a9c4ff";
    if (b < 0.3) return "#cfe0ff";
    if (b < 0.65) return "#f4f6ff";
    if (b < 1.0) return "#fff1d0";
    if (b < 1.4) return "#ffd9a0";
    return "#ffb97a";
  }
  function lightStarColor(ci) {
    var b = (Math.max(0, Math.min(44, ci)) / 44) * 2.4 - 0.3;
    if (b < 0.0) return "#1d4d68";
    if (b < 0.3) return "#22415a";
    if (b < 0.65) return "#36332c";
    if (b < 1.0) return "#6b4e00";
    if (b < 1.4) return "#7c4a10";
    return "#8a3a12";
  }

  function loadData(done, fail) {
    if (window.SAL_NUT) { done(window.SAL_NUT); return; }
    var s = document.createElement("script");
    s.src = "/nut-data.js";
    s.async = true;
    s.onload = function () { if (window.SAL_NUT) done(window.SAL_NUT); else fail(); };
    s.onerror = fail;
    document.head.appendChild(s);
  }

  function init(data) {
    var stage = document.getElementById("nut-stage");
    var canvas = document.getElementById("nut-map");
    var panel = document.getElementById("nut-panel");
    var panelBody = document.getElementById("nut-panel-body");
    var panelClose = document.getElementById("nut-panel-close");
    var hint = document.getElementById("nut-hint-toast");
    var loading = document.getElementById("nut-map-loading");
    var side = document.getElementById("nut-side");
    var sideClose = document.getElementById("nut-side-close");
    var termsBtn = document.getElementById("nut-terms-btn");
    var findInput = document.getElementById("nut-find");
    var findResults = document.getElementById("nut-find-results");
    var findStatus = document.getElementById("nut-find-status");
    var termsList = document.getElementById("nut-terms-list");
    if (!stage || !canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (loading) loading.textContent = "";

    var colors = cssColors();
    var cons = data.cons || [];
    var sky = window.SAL_SKY || null;
    var skyStars = decodeSky();
    var skyNames = (sky && sky.names) || [];
    var skyConsByAbbr = {};
    if (sky && sky.cons) {
      for (var si = 0; si < sky.cons.length; si++) {
        var sc = sky.cons[si];
        skyConsByAbbr[sc[0]] = { abbr: sc[0], names: [sc[1], sc[2], sc[3]], ra: sc[4], dec: sc[5] };
      }
    }

    // ---- build world data (equirectangular sky: x = RA 0..360, y = 90 - dec) ----
    var conWorld = [];        // {x, y}
    var conAbbrIdx = {};
    var starWorld = [];       // per constellation: [{x, y, ss, st}]
    var edgeWorld = [];       // per constellation: [{a, b, type}]
    var usedBySky = {};       // sky ordinal -> {c, s}
    var i, j;
    for (i = 0; i < cons.length; i++) {
      var con = cons[i];
      conWorld.push({ x: normRa(con.ra), y: 90 - con.dec });
      conAbbrIdx[con.abbr] = i;
    }
    for (i = 0; i < cons.length; i++) {
      var cw = conWorld[i];
      var stars = cons[i].stars || [];
      var sw = [];
      for (j = 0; j < stars.length; j++) {
        var st = stars[j];
        var ss = skyStars[st.sky];
        sw.push({ x: ss ? ss.ra : cw.x, y: ss ? 90 - ss.dec : cw.y, ss: ss || null, st: st, con: i, idx: j });
        usedBySky[st.sky] = { c: i, s: j };
      }
      starWorld.push(sw);
      var ew = [];
      var edges = cons[i].edges || [];
      for (j = 0; j < edges.length; j++) {
        var e = edges[j];
        var a = e[0] === -1 ? cw : sw[e[0]];
        var b = e[1] === -1 ? cw : sw[e[1]];
        if (!a || !b) continue;
        // keep both endpoints on the same side of the RA seam
        var bx = b.x;
        if (bx - a.x > 180) bx -= 360; else if (bx - a.x < -180) bx += 360;
        ew.push({ a: a, b: b, aIdx: e[0], bIdx: e[1], type: e[2], ax: a.x, ay: a.y, bx: bx, by: b.y });
      }
      edgeWorld.push(ew);
    }

    // named real stars not already carrying a concept
    var namedStars = [];
    for (i = 0; i < skyStars.length; i++) {
      var nss = skyStars[i];
      var nm = skyNames[nss.ni];
      if (!nm || (!nm[0] && !nm[1] && !nm[2])) continue;
      if (usedBySky[nss.ordinal]) continue;
      namedStars.push({
        x: nss.ra, y: 90 - nss.dec, mag: nss.mag, ci: nss.ci, conAbbr: nss.con,
        names: [nm[1] || nm[0] || "", nm[0] || nm[1] || "", nm[2] || nm[0] || ""],
        ordinal: nss.ordinal
      });
    }

    // 12 zodiac boundary polygons from the local sky dataset
    var zodiac = [];
    var zodiacAbbr = {};
    if (sky && sky.zod) {
      for (i = 0; i < sky.zod.length; i++) {
        var zrow = sky.zod[i];
        var rings = String(zrow[1] || "").split("/");
        var polys = [];
        var sx = 0, sy = 0, scount = 0;
        for (var r = 0; r < rings.length; r++) {
          var poly = rings[r], pts = [], prevX = null;
          for (var q = 0; q + 4 <= poly.length; q += 4) {
            var px = normRa(dec64(poly.slice(q, q + 2)) / 10);
            var py = 90 - (dec64(poly.slice(q + 2, q + 4)) / 10 - 90);
            if (prevX !== null) {
              while (px - prevX > 180) px -= 360;
              while (px - prevX < -180) px += 360;
            }
            prevX = px;
            pts.push({ x: px, y: py });
            sx += px; sy += py; scount++;
          }
          if (pts.length > 2) polys.push(pts);
        }
        var realCon = skyConsByAbbr[zrow[0]];
        var znames = realCon ? realCon.names : [zrow[0], zrow[0], zrow[0]];
        zodiac.push({
          abbr: zrow[0], polys: polys, names: znames,
          cx: scount ? sx / scount : 180, cy: scount ? sy / scount : 90
        });
        zodiacAbbr[zrow[0]] = i;
      }
    }

    // ---- camera ----
    var W = 0, H = 0, dpr = 1, compact = false;
    var cur = { x: 180, y: 90, z: 1, r: 0 };
    var target = { x: 180, y: 90, z: 1, r: 0 };
    var pc = { cx: 0, cy: 0, z: 1, cR: 1, sR: 0, x: 180, y: 90 };
    var initialized = false;
    var selected = null;
    var bgBuckets = null;

    // ---- user workspace layer (separate from the approved SAL Gate sky) ----
    var userAddBtn = document.getElementById("nut-add-item");
    var userWsBtn = document.getElementById("nut-workspace-btn");
    var WS = window.SAL_NUT_WORKSPACE || null;
    function safeStorage() { try { return window.localStorage; } catch (e) { return null; } }
    function saveLocalOnly() {
      if (!WS || !workspace) return false;
      try { WS.save(safeStorage(), workspace); return true; } catch (e) { return false; }
    }
    function persistWorkspace() {
      if (!saveLocalOnly()) return false;
      scheduleCloudPush();
      return true;
    }
    function itemById(id) { return workspace && WS ? WS.findItem(workspace, id) : null; }
    var workspace = WS ? WS.load(safeStorage()) : null;
    var conceptSearchSeq = 0;
    var conceptSearchTimer = 0;
    var autosaveTimer = 0;
    var citationReturn = null;
    var sourcesCache = null;
    var sourcesLoading = false;
    var accountState = (canvas && typeof canvas.getAttribute === "function" && canvas.getAttribute("data-nut-account")) || (stage && stage.getAttribute("data-nut-account")) || "guest";
    var csrfMeta = document.querySelector('meta[name="sal-csrf"]');
    var csrfToken = csrfMeta ? csrfMeta.content : "";
    var termsCache = null;
    var termsLoading = false;
    var dragPayload = null;
    var syncTimer = 0;
    var syncInFlight = false;
    var syncQueued = false;
    var groupLabelHits = [];
    var pendingDraftWarning = "";
    var sideTab = "terms";
    var qbState = { topic: "", place: "", angle: "", time: "", text: "" };
    var exportStatus = "";
    var toolsOpen = { qb: false, matrix: false };
    var aiState = { loading: "", status: "", suggestions: [], quota: null, notice: "", source: "", exhausted: false };
    var ITEM_TYPE_LABEL = {
      concept: ["مفهوم", "Concept", "Concept"],
      idea: ["فكرة", "Idea", "Idée"],
      question: ["سؤال", "Question", "Question"],
      source: ["مصدر", "Source", "Source"],
      note: ["ملاحظة", "Note", "Note"]
    };
    var USER_REL_LABEL = {
      related: ["مرتبط بـ", "Related to", "Lié à"],
      broader: ["أعم", "Broader", "Plus large"],
      narrower: ["أضيق", "Narrower", "Plus étroit"],
      "part-of": ["جزء من", "Part of", "Fait partie de"],
      supports: ["يدعم", "Supports", "Soutient"],
      conflicts: ["يتعارض مع", "Conflicts with", "En conflit avec"]
    };
    var USER_STATUS_LABEL = {
      documented: ["موثقة بمصدر", "Documented", "Documentée"],
      inference: ["استنتاج", "Inference", "Inférence"],
      hypothesis: ["فرضية", "Hypothesis", "Hypothèse"],
      proposed: ["مقترحة", "Proposed", "Proposée"]
    };
    function itemTypeLabel(type) { var r = ITEM_TYPE_LABEL[type]; return r ? t(r[0], r[1], r[2]) : String(type || ""); }
    function userRelLabel(type) { var r = USER_REL_LABEL[type]; return r ? t(r[0], r[1], r[2]) : String(type || ""); }
    function userStatusLabel(status) { var r = USER_STATUS_LABEL[status]; return r ? t(r[0], r[1], r[2]) : String(status || ""); }
    function userWorld(item) {
      var p = (item && item.position) || {};
      var ra = isFinite(p.ra) ? Number(p.ra) : 180;
      var dec = isFinite(p.dec) ? clamp(Number(p.dec), -89, 89) : 0;
      return { x: normRa(ra), y: 90 - dec };
    }
    function userEdgeWorld(rel) {
      var a = itemById(rel.from), b = itemById(rel.to);
      if (!a || !b) return null;
      var A = userWorld(a), B = userWorld(b);
      var bx = B.x;
      if (bx - A.x > 180) bx -= 360; else if (bx - A.x < -180) bx += 360;
      return { ax: A.x, ay: A.y, bx: bx, by: B.y };
    }
    function userEdgePath(rel) {
      var g = userEdgeWorld(rel);
      if (!g) return null;
      var off = -Math.round(((g.ax + g.bx) / 2 - pc.x) / 360) * 360;
      return { a: projPoint(g.ax + off, g.ay), b: projPoint(g.bx + off, g.by) };
    }
    function userRelColor(type) {
      if (type === "related") return colors.accent;
      if (type === "broader") return colors.relBroader;
      if (type === "narrower") return colors.relNarrower;
      if (type === "part-of") return colors.relPartOf;
      if (type === "supports") return colors.seaText;
      if (type === "conflicts") return colors.accent2Text;
      return colors.muted;
    }
    function userStatusDash(status) {
      if (status === "documented") return [];
      if (status === "inference") return [7, 4];
      if (status === "hypothesis") return [1.5, 4];
      return [10, 3, 2, 3];
    }
    function drawUserStatusGlyph(x, y, status, col) {
      ctx.save();
      ctx.setLineDash([]);
      ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (status === "documented") {
        ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
      } else if (status === "inference") {
        ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y + 3.4); ctx.lineTo(x - 4, y + 3.4); ctx.closePath(); ctx.fill();
      } else if (status === "hypothesis") {
        ctx.moveTo(x, y - 4.6); ctx.lineTo(x + 4.6, y); ctx.lineTo(x, y + 4.6); ctx.lineTo(x - 4.6, y); ctx.closePath(); ctx.stroke();
      } else {
        ctx.rect(x - 3.6, y - 3.6, 7.2, 7.2); ctx.stroke();
      }
      ctx.restore();
    }
    function wsErrorText(code) {
      var map = {
        title_required: ["اكتب عنوانًا.", "Enter a title.", "Saisissez un titre."],
        invalid_type: ["نوع غير صالح.", "Invalid type.", "Type non valide."],
        invalid_concept: ["كود المفهوم يجب أن يكون مثل SAL-CON-000000.", "Concept code must look like SAL-CON-000000.", "Le code doit ressembler à SAL-CON-000000."],
        invalid_relation_type: ["نوع علاقة غير صالح.", "Invalid relation type.", "Type de relation non valide."],
        invalid_status: ["حالة غير صالحة.", "Invalid status.", "Statut non valide."],
        same_item: ["اختر عنصرين مختلفين.", "Choose two different items.", "Choisissez deux éléments différents."],
        duplicate_relation: ["هذه العلاقة موجودة.", "This relation already exists.", "Cette relation existe déjà."],
        item_not_found: ["العنصر غير موجود.", "Item not found.", "Élément introuvable."],
        storage_unavailable: ["تعذّر الحفظ في المتصفح.", "Could not save in this browser.", "Impossible d’enregistrer dans ce navigateur."],
        save_failed: ["تعذّر الحفظ في المتصفح.", "Could not save in this browser.", "Impossible d’enregistrer dans ce navigateur."],
        group_name_required: ["اكتب اسم الكوكبة.", "Enter a constellation name.", "Saisissez un nom de constellation."],
        duplicate_group: ["توجد كوكبة بالاسم نفسه.", "A constellation with this name exists.", "Une constellation porte déjà ce nom."],
        group_not_found: ["الكوكبة غير موجودة.", "Constellation not found.", "Constellation introuvable."],
        already_in_group: ["العنصر موجود في الكوكبة.", "The item is already in the constellation.", "L’élément est déjà dans la constellation."],
        group_full: ["الكوكبة ممتلئة.", "The constellation is full.", "La constellation est pleine."]
      };
      var r = map[code] || ["تعذّر الحفظ.", "Could not save.", "Échec de l’enregistrement."];
      return t(r[0], r[1], r[2]);
    }

    function fitBase() { return Math.max(0.0001, Math.min(W / 360, H / 180)); }
    function minZoom() { return fitBase() * 0.85; }
    function maxZoom() { return fitBase() * 40; }

    function clampCam(c) {
      c.r = Math.atan2(Math.sin(c.r), Math.cos(c.r));
      var zmin = minZoom(), zmax = maxZoom();
      if (c.z < zmin) c.z = zmin; else if (c.z > zmax) c.z = zmax;
      var s = Math.abs(Math.sin(c.r)), co = Math.abs(Math.cos(c.r));
      var hw = (W * co + H * s) / (2 * c.z);
      var hh = (W * s + H * co) / (2 * c.z);
      if (hw >= 180) c.x = 180; else c.x = Math.max(hw, Math.min(360 - hw, c.x));
      if (hh >= 90) c.y = 90; else c.y = Math.max(hh, Math.min(180 - hh, c.y));
    }
    function prepProj(c) {
      pc.cx = W / 2; pc.cy = H / 2; pc.z = c.z;
      pc.cR = Math.cos(c.r); pc.sR = Math.sin(c.r);
      pc.x = c.x; pc.y = c.y;
    }
    function projPoint(wx, wy) {
      var dx = wx - pc.x, dy = wy - pc.y;
      return { x: pc.cx + (dx * pc.cR - dy * pc.sR) * pc.z, y: pc.cy + (dx * pc.sR + dy * pc.cR) * pc.z };
    }
    function projWrapped(wx, wy) {
      var dx = wx - pc.x;
      dx = dx - Math.round(dx / 360) * 360;
      var dy = wy - pc.y;
      return { x: pc.cx + (dx * pc.cR - dy * pc.sR) * pc.z, y: pc.cy + (dx * pc.sR + dy * pc.cR) * pc.z };
    }
    function worldAt(px, py, c) {
      var dx = px - W / 2, dy = py - H / 2;
      var cR = Math.cos(c.r), sR = Math.sin(c.r);
      return { x: c.x + (dx * cR + dy * sR) / c.z, y: c.y + (-dx * sR + dy * cR) / c.z };
    }
    function keepWorldAt(c, wx, wy, px, py) {
      var dx = px - W / 2, dy = py - H / 2;
      var cR = Math.cos(c.r), sR = Math.sin(c.r);
      c.x = wx - (dx * cR + dy * sR) / c.z;
      c.y = wy - (-dx * sR + dy * cR) / c.z;
    }
    function panByScreen(dx, dy) {
      var cR = Math.cos(target.r), sR = Math.sin(target.r);
      target.x -= (dx * cR + dy * sR) / target.z;
      target.y -= (-dx * sR + dy * cR) / target.z;
      clampCam(target);
      requestDraw();
    }
    function zoomAt(px, py, factor) {
      var w = worldAt(px, py, target);
      target.z = clamp(target.z * factor, minZoom(), maxZoom());
      keepWorldAt(target, w.x, w.y, px, py);
      clampCam(target);
      requestDraw();
    }

    // ---- drawing helpers ----
    function drawLabel(text, x, y, color, font, align, alpha) {
      if (!text) return;
      ctx.font = font;
      ctx.textAlign = align || (dir === "rtl" ? "right" : "left");
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = isLight ? colors.surface : colors.bg;
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      ctx.globalAlpha = 1;
    }
    function ringRadius(con) { return 4.5 + Math.min(5.5, Math.sqrt((con.stars || []).length) * 0.8); }
    function zoomRel() { return cur.z / Math.max(0.0001, fitBase()); }
    function conceptStarRadius(imp, zrel) {
      var base = (1.3 + Math.min(4.4, Math.sqrt(imp || 0) * 0.95)) * (isLight ? 1.1 : 1);
      return base * clamp(0.82 + 0.12 * Math.sqrt(zrel || 1), 0.82, 1.7);
    }

    function buildBuckets() {
      bgBuckets = [];
      var map = {};
      for (var k = 0; k < skyStars.length; k++) {
        var s = skyStars[k];
        var col = isLight ? lightStarColor(s.ci) : starColor(s.ci);
        var a = 0.26 + Math.max(0, Math.min(1, (6 - s.mag) / 6)) * 0.5;
        if (isLight) a *= 0.72;
        var lvl = Math.max(0, Math.min(3, Math.floor(a / 0.16)));
        var key = col + "|" + lvl;
        var bucket = map[key];
        if (!bucket) { bucket = map[key] = { color: col, alpha: Math.min(0.85, 0.18 + lvl * 0.16), pts: [] }; bgBuckets.push(bucket); }
        bucket.pts.push(s);
      }
    }

    function drawGraticule() {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(cur.r);
      ctx.scale(cur.z, cur.z);
      ctx.translate(-cur.x, -cur.y);
      ctx.strokeStyle = colors.border;
      ctx.globalAlpha = isLight ? 0.4 : 0.5;
      ctx.lineWidth = 1 / cur.z;
      ctx.beginPath();
      var off, g;
      for (off = -360; off <= 360; off += 360) {
        for (g = 0; g <= 360; g += 30) { ctx.moveTo(g + off, 0); ctx.lineTo(g + off, 180); }
        for (g = 0; g <= 180; g += 30) { ctx.moveTo(off, g); ctx.lineTo(off + 360, g); }
      }
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawBackgroundStars() {
      if (!bgBuckets) buildBuckets();
      prepProj(cur);
      var margin = 12;
      for (var b = 0; b < bgBuckets.length; b++) {
        var bucket = bgBuckets[b];
        var pts = bucket.pts;
        ctx.beginPath();
        for (var k = 0; k < pts.length; k++) {
          var s = pts[k];
          if (compact && s.mag > 5.0) continue;
          var dx = s.ra - pc.x;
          dx = dx - Math.round(dx / 360) * 360;
          var dy = 90 - s.dec - pc.y;
          var x = pc.cx + (dx * pc.cR - dy * pc.sR) * pc.z;
          var y = pc.cy + (dx * pc.sR + dy * pc.cR) * pc.z;
          if (x < -margin || x > W + margin || y < -margin || y > H + margin) continue;
          var sz = clamp(0.75 + (6 - s.mag) * 0.34, 0.75, 2.6);
          ctx.rect(x - sz / 2, y - sz / 2, sz, sz);
        }
        ctx.globalAlpha = bucket.alpha;
        ctx.fillStyle = bucket.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawZodiac() {
      for (var z = 0; z < zodiac.length; z++) {
        var zo = zodiac[z];
        var selZ = selected && selected.kind === "zodiac" && selected.z === z;
        for (var off = -360; off <= 360; off += 360) {
          for (var p = 0; p < zo.polys.length; p++) {
            var poly = zo.polys[p];
            ctx.beginPath();
            var anyVisible = false;
            for (var k = 0; k < poly.length; k++) {
              var pt = projPoint(poly[k].x + off, poly[k].y);
              if (pt.x > -120 && pt.x < W + 120 && pt.y > -120 && pt.y < H + 120) anyVisible = true;
              if (k === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
            }
            if (!anyVisible) continue;
            ctx.closePath();
            ctx.fillStyle = colors.accent;
            ctx.globalAlpha = selZ ? (isLight ? 0.12 : 0.09) : (isLight ? 0.055 : 0.04);
            ctx.fill();
            ctx.setLineDash(selZ ? [] : [4, 5]);
            ctx.strokeStyle = selZ ? colors.accent : colors.muted;
            ctx.globalAlpha = selZ ? 0.9 : (isLight ? 0.4 : 0.34);
            ctx.lineWidth = selZ ? 2 : 1;
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        var cp = projWrapped(zo.cx, zo.cy);
        if (cp.x > -40 && cp.x < W + 40 && cp.y > -20 && cp.y < H + 20) {
          drawLabel(nameOf(zo.names, langIdx), cp.x, cp.y, selZ ? colors.accent : colors.muted, "600 11px " + colors.font, "center", isLight ? 0.9 : 0.78);
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawNamedStars() {
      var zr = zoomRel();
      for (var k = 0; k < namedStars.length; k++) {
        var n = namedStars[k];
        var pt = projWrapped(n.x, n.y);
        if (pt.x < -20 || pt.x > W + 20 || pt.y < -20 || pt.y > H + 20) continue;
        var selN = selected && selected.kind === "named" && selected.named === k;
        var r = clamp(1.1 + (6 - n.mag) * 0.26, 1.1, 2.5) * (isLight ? 1.05 : 1);
        var col = isLight ? lightStarColor(n.ci) : starColor(n.ci);
        ctx.globalAlpha = isLight ? 0.85 : 0.8;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2); ctx.fill();
        if (n.mag < 2.2) {
          ctx.globalAlpha = isLight ? 0.22 : 0.16;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 2.4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (selN) {
          ctx.strokeStyle = colors.accent; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, r + 5, 0, Math.PI * 2); ctx.stroke();
        }
        if (selN || (n.mag < 2.6 && cur.z >= 8)) {
          drawLabel(nameOf(n.names, langIdx), pt.x + (dir === "rtl" ? -r - 4 : r + 4), pt.y - 7, colors.text, "500 10px " + colors.font, dir === "rtl" ? "right" : "left", 0.9);
        }
      }
    }

    function edgeOffset(e) {
      var mx = (e.ax + e.bx) / 2;
      var dx = mx - pc.x;
      return -Math.round(dx / 360) * 360;
    }

    function drawEdges() {
      var groups = {};
      for (var ci = 0; ci < cons.length; ci++) {
        var ew = edgeWorld[ci];
        for (var ei = 0; ei < ew.length; ei++) {
          if (selected && selected.kind === "edge" && selected.con === ci && selected.edge === ei) continue;
          var e = ew[ei];
          var off = edgeOffset(e);
          var pa = projPoint(e.ax + off, e.ay);
          var pb = projPoint(e.bx + off, e.by);
          if ((pa.x < -60 && pb.x < -60) || (pa.x > W + 60 && pb.x > W + 60)) continue;
          if ((pa.y < -60 && pb.y < -60) || (pa.y > H + 60 && pb.y > H + 60)) continue;
          var broader = e.type === "broader" || e.type === "narrower";
          var col = relColor(e.type, colors);
          var alpha = isLight ? (broader ? 0.4 : 0.27) : (broader ? 0.32 : 0.19);
          var width = isLight ? (broader ? 1.35 : 0.95) : (broader ? 1.1 : 0.82);
          var key = col + "|" + width + "|" + alpha;
          var g = groups[key];
          if (!g) { g = groups[key] = { color: col, width: width, alpha: alpha, segs: [] }; }
          g.segs.push(pa.x, pa.y, pb.x, pb.y);
        }
      }
      for (var k in groups) {
        if (!groups.hasOwnProperty(k)) continue;
        var grp = groups[k];
        ctx.beginPath();
        for (var s = 0; s < grp.segs.length; s += 4) {
          ctx.moveTo(grp.segs[s], grp.segs[s + 1]);
          ctx.lineTo(grp.segs[s + 2], grp.segs[s + 3]);
        }
        ctx.strokeStyle = grp.color;
        ctx.globalAlpha = grp.alpha;
        ctx.lineWidth = grp.width;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawConcepts() {
      var zr = zoomRel();
      // rings
      for (var i = 0; i < cons.length; i++) {
        var cp = projWrapped(conWorld[i].x, conWorld[i].y);
        if (cp.x < -40 || cp.x > W + 40 || cp.y < -40 || cp.y > H + 40) continue;
        var selC = selected && (selected.kind === "con" || selected.kind === "star" || selected.kind === "edge") && selected.con === i;
        var rr = ringRadius(cons[i]) * clamp(0.9 + 0.06 * Math.sqrt(zr), 0.9, 1.4);
        ctx.strokeStyle = colors.accent;
        ctx.globalAlpha = selC ? 1 : (isLight ? 0.88 : 0.8);
        ctx.lineWidth = selC ? 2.6 : 1.7;
        ctx.beginPath(); ctx.arc(cp.x, cp.y, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = colors.accent;
        ctx.beginPath(); ctx.arc(cp.x, cp.y, Math.max(1.4, rr * 0.26), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // concept stars
      for (var ci = 0; ci < cons.length; ci++) {
        var sw = starWorld[ci];
        var selStar = selected && selected.kind === "star" && selected.con === ci ? selected.star : -1;
        for (var sj = 0; sj < sw.length; sj++) {
          var so = sw[sj];
          var sp = projWrapped(so.x, so.y);
          if (sp.x < -24 || sp.x > W + 24 || sp.y < -24 || sp.y > H + 24) continue;
          var imp = so.st.imp || 0;
          var rs = conceptStarRadius(imp, zr);
          var col = so.ss ? (isLight ? lightStarColor(so.ss.ci) : starColor(so.ss.ci)) : colors.text;
          if (imp >= 7 || selStar === sj) {
            ctx.globalAlpha = isLight ? 0.2 : 0.16;
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.arc(sp.x, sp.y, rs * 2.2, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = isLight ? 0.92 : 0.86 + Math.min(0.14, imp * 0.02);
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(sp.x, sp.y, rs, 0, Math.PI * 2); ctx.fill();
          if (selStar === sj) {
            ctx.globalAlpha = 1;
            ctx.strokeStyle = colors.accent;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(sp.x, sp.y, rs + 5, 0, Math.PI * 2); ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;

      // labels: constellation names, collision-aware so the sky stays readable
      var order = [];
      for (i = 0; i < cons.length; i++) order.push(i);
      order.sort(function (a, b) { return (cons[b].stars || []).length - (cons[a].stars || []).length; });
      var boxes = [];
      function boxFree(x, y, w, h) {
        for (var b = 0; b < boxes.length; b++) {
          var box = boxes[b];
          if (x - w / 2 < box.x1 && x + w / 2 > box.x0 && y - h / 2 < box.y1 && y + h / 2 > box.y0) return false;
        }
        return true;
      }
      for (var oi = 0; oi < order.length; oi++) {
        i = order[oi];
        var con = cons[i];
        var cp2 = projWrapped(conWorld[i].x, conWorld[i].y);
        if (cp2.x < -60 || cp2.x > W + 60 || cp2.y < -30 || cp2.y > H + 30) continue;
        var selStar = selected && selected.kind === "star" && selected.con === i;
        var selCon = selected && (selected.kind === "con" || selected.kind === "edge") && selected.con === i;
        if (!selCon && !selStar && zr < 1.5 && oi >= 18) continue;
        var rr2 = ringRadius(con);
        var ly = cp2.y + rr2 + 11 < H - 12 ? cp2.y + rr2 + 11 : cp2.y - rr2 - 11;
        if (ly < 74 || ly > H - 10) continue;
        var ltext = nameOf(con.n, langIdx);
        ctx.font = (selCon ? "700 " : "600 ") + "12px " + colors.font;
        var tw = ctx.measureText(ltext).width + 12;
        if (!selCon && !selStar && !boxFree(cp2.x, ly, tw, 22)) continue;
        boxes.push({ x0: cp2.x - tw / 2, x1: cp2.x + tw / 2, y0: ly - 11, y1: ly + 11 });
        drawLabel(ltext, cp2.x, ly, selCon ? colors.accent : colors.text, (selCon ? "700 " : "600 ") + "12px " + colors.font, "center", isLight ? 0.95 : 0.9);
      }
      // star names: only when zoomed in (or the selected star)
      if (cur.z >= 10 || (selected && selected.kind === "star")) {
        var starBoxes = [];
        for (ci = 0; ci < cons.length; ci++) {
          var stars2 = cons[ci].stars || [];
          var topStars = {};
          var sorder = [];
          for (j = 0; j < stars2.length; j++) sorder.push(j);
          sorder.sort(function (a, b) { return (stars2[b].imp || 0) - (stars2[a].imp || 0); });
          for (j = 0; j < Math.min(sorder.length, 2); j++) topStars[sorder[j]] = true;
          for (j = 0; j < starWorld[ci].length; j++) {
            var isSel = selected && selected.kind === "star" && selected.con === ci && selected.star === j;
            if (!isSel && !(cur.z >= 10 && topStars[j])) continue;
            var sp2 = projWrapped(starWorld[ci][j].x, starWorld[ci][j].y);
            if (sp2.x < -40 || sp2.x > W + 40 || sp2.y < -20 || sp2.y > H + 20) continue;
            var rs2 = conceptStarRadius(starWorld[ci][j].st.imp || 0, zr);
            var align = dir === "rtl" ? "right" : "left";
            var tx = sp2.x + (dir === "rtl" ? -rs2 - 6 : rs2 + 6);
            var ty = sp2.y - 9;
            if (ty < 72) ty = sp2.y + 11;
            var stext = nameOf(starWorld[ci][j].st.n, langIdx);
            ctx.font = (isSel ? "700 " : "500 ") + "11px " + colors.font;
            var stw = ctx.measureText(stext).width + 8;
            var sx0 = align === "right" ? tx - stw : tx;
            var box = { x0: sx0, x1: sx0 + stw, y0: ty - 9, y1: ty + 9 };
            var free = isSel;
            if (!free) {
              free = true;
              for (var sb = 0; sb < starBoxes.length; sb++) {
                var b2 = starBoxes[sb];
                if (box.x0 < b2.x1 && box.x1 > b2.x0 && box.y0 < b2.y1 && box.y1 > b2.y0) { free = false; break; }
              }
            }
            if (!free) continue;
            starBoxes.push(box);
            drawLabel(stext, tx, ty, isSel ? colors.accent : colors.text, (isSel ? "700 " : "500 ") + "11px " + colors.font, align, 1);
          }
        }
      }
    }

    function drawSelectionEdge() {
      if (!selected || selected.kind !== "edge") return;
      var e = edgeWorld[selected.con] && edgeWorld[selected.con][selected.edge];
      if (!e) return;
      prepProj(cur);
      var off = edgeOffset(e);
      var pa = projPoint(e.ax + off, e.ay);
      var pb = projPoint(e.bx + off, e.by);
      ctx.strokeStyle = colors.accent;
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function drawUserRelations() {
      if (!workspace || !workspace.relations.length) return;
      prepProj(cur);
      for (var i = 0; i < workspace.relations.length; i++) {
        var rel = workspace.relations[i];
        var seg = userEdgePath(rel);
        if (!seg) continue;
        if ((seg.a.x < -70 && seg.b.x < -70) || (seg.a.x > W + 70 && seg.b.x > W + 70)) continue;
        if ((seg.a.y < -70 && seg.b.y < -70) || (seg.a.y > H + 70 && seg.b.y > H + 70)) continue;
        var selRel = selected && selected.kind === "user-rel" && selected.id === rel.id;
        var col = userRelColor(rel.type);
        var lw = selRel ? 3.2 : 2.2;
        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle = isLight ? colors.surface : colors.bg;
        ctx.globalAlpha = isLight ? 0.75 : 0.55;
        ctx.lineWidth = lw + 2.6;
        ctx.beginPath(); ctx.moveTo(seg.a.x, seg.a.y); ctx.lineTo(seg.b.x, seg.b.y); ctx.stroke();
        ctx.globalAlpha = selRel ? 1 : 0.92;
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.setLineDash(userStatusDash(rel.status));
        ctx.beginPath(); ctx.moveTo(seg.a.x, seg.a.y); ctx.lineTo(seg.b.x, seg.b.y); ctx.stroke();
        ctx.restore();
        var mx = (seg.a.x + seg.b.x) / 2, my = (seg.a.y + seg.b.y) / 2;
        if (mx > -12 && mx < W + 12 && my > -12 && my < H + 12) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = isLight ? colors.surface : colors.bg;
          ctx.beginPath(); ctx.arc(mx, my, 6.2, 0, Math.PI * 2); ctx.fill();
          drawUserStatusGlyph(mx, my, rel.status, col);
        }
      }
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
    }

    function drawUserItems() {
      if (!workspace || !workspace.items.length) return;
      prepProj(cur);
      var boxes = [];
      var rtl = dir === "rtl";
      for (var i = 0; i < workspace.items.length; i++) {
        var item = workspace.items[i];
        var wp = userWorld(item);
        var pt = projWrapped(wp.x, wp.y);
        if (pt.x < -60 || pt.x > W + 60 || pt.y < -40 || pt.y > H + 40) continue;
        var sel = selected && selected.kind === "user" && selected.id === item.id;
        var r = sel ? 8.2 : 6.6;
        ctx.save();
        ctx.globalAlpha = sel ? 0.28 : 0.2;
        ctx.fillStyle = colors.seaText;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 2.1, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - r); ctx.lineTo(pt.x + r, pt.y); ctx.lineTo(pt.x, pt.y + r); ctx.lineTo(pt.x - r, pt.y); ctx.closePath();
        ctx.fillStyle = colors.seaText; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = isLight ? colors.surface : colors.bg; ctx.stroke();
        ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(1.4, r * 0.28), 0, Math.PI * 2);
        ctx.fillStyle = isLight ? "#ffffff" : colors.bg; ctx.fill();
        if (sel) {
          ctx.beginPath(); ctx.arc(pt.x, pt.y, r + 5, 0, Math.PI * 2);
          ctx.strokeStyle = colors.accent; ctx.lineWidth = 2; ctx.stroke();
        }
        ctx.restore();
        var align = rtl ? "right" : "left";
        var tx = pt.x + (rtl ? -r - 6 : r + 6);
        var font = (sel ? "700 " : "600 ") + "12px " + colors.font;
        ctx.font = font;
        var tw = ctx.measureText(item.title).width + 10;
        var tries = [pt.y - 11, pt.y + 13, pt.y - 29, pt.y + 31];
        var chosen = pt.y - 11, chosenX = align === "right" ? tx - tw : tx;
        for (var a = 0; a < tries.length; a++) {
          var cy = tries[a];
          if (cy < 72 || cy > H - 10) continue;
          var x0 = align === "right" ? tx - tw : tx;
          var free = true;
          for (var b = 0; b < boxes.length; b++) {
            if (x0 < boxes[b].x1 && x0 + tw > boxes[b].x0 && cy - 9 < boxes[b].y1 && cy + 9 > boxes[b].y0) { free = false; break; }
          }
          if (free) { chosen = cy; chosenX = x0; break; }
        }
        boxes.push({ x0: chosenX, x1: chosenX + tw, y0: chosen - 9, y1: chosen + 9 });
        drawLabel(item.title, tx, chosen, sel ? colors.accent : colors.seaText, font, align, 1);
      }
    }

    function draw() {
      if (!W || !H || !ctx) return;
      colors = cssColors();
      prepProj(cur);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      drawGraticule();
      drawBackgroundStars();
      drawZodiac();
      drawEdges();
      drawNamedStars();
      drawConcepts();
      drawUserGroups();
      drawUserRelations();
      drawUserItems();
      drawSelectionEdge();
      ctx.globalAlpha = 1;
    }

    // ---- smooth animation loop ----
    var rafId = 0;
    var lastT = 0;
    function snapCur() { cur.x = target.x; cur.y = target.y; cur.z = target.z; cur.r = target.r; }
    function requestDraw() {
      if (rafId) return;
      rafId = window.requestAnimationFrame(tick);
    }
    function tick(now) {
      rafId = 0;
      if (reduce || !window.requestAnimationFrame) {
        snapCur();
        lastT = 0;
        draw();
        return;
      }
      var dt = lastT ? Math.min(50, Math.max(1, now - lastT)) : 16;
      lastT = now;
      var k = 1 - Math.exp(-dt / 85);
      var dr = target.r - cur.r;
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      cur.x += (target.x - cur.x) * k;
      cur.y += (target.y - cur.y) * k;
      cur.z += (target.z - cur.z) * k;
      cur.r += dr * k;
      var moving = Math.abs(target.x - cur.x) > 0.015 || Math.abs(target.y - cur.y) > 0.015 ||
        Math.abs(target.z - cur.z) > target.z * 0.0004 || Math.abs(dr) > 0.0004;
      if (!moving) {
        snapCur();
        lastT = 0;
        draw();
        return;
      }
      draw();
      rafId = window.requestAnimationFrame(tick);
    }

    // ---- resize ----
    function resize() {
      var rect = stage.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width || window.innerWidth || 320));
      H = Math.max(1, Math.round(rect.height || window.innerHeight || 480));
      compact = W < 760;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var pxW = Math.round(W * dpr), pxH = Math.round(H * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) { canvas.width = pxW; canvas.height = pxH; }
      if (!initialized) {
        // Start big and wide, covering the viewport, with room to pan in every direction.
        var initZ = Math.max(W / 360, H / 180) * 1.15;
        target.x = cur.x = 180; target.y = cur.y = 90;
        target.r = cur.r = 0;
        target.z = cur.z = initZ;
        clampCam(target); clampCam(cur);
        initialized = true;
      } else {
        clampCam(target); clampCam(cur);
      }
      requestDraw();
    }

    // ---- hit testing ----
    function segDist(px, py, ax, ay, bx, by) {
      var vx = bx - ax, vy = by - ay;
      var wx = px - ax, wy = py - ay;
      var len2 = vx * vx + vy * vy;
      var t0 = len2 ? clamp((wx * vx + wy * vy) / len2, 0, 1) : 0;
      return dist(px, py, ax + vx * t0, ay + vy * t0);
    }
    function pointInPoly(px, py, pts) {
      var inside = false;
      for (var a = 0, b = pts.length - 1; a < pts.length; b = a++) {
        var xi = pts[a].x, yi = pts[a].y, xj = pts[b].x, yj = pts[b].y;
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    }
    function hitTest(px, py) {
      prepProj(cur);
      var best = null, bestScore = Infinity;
      var coarse = compact || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
      var tol = coarse ? 1.5 : 1;
      var zr = zoomRel();
      var ci, sj, k;
      // user layer first: group labels, then user items, then user relation lines
      if (workspace) {
        for (k = 0; k < groupLabelHits.length; k++) {
          var gl = groupLabelHits[k];
          if (px >= gl.x0 && px <= gl.x1 && py >= gl.y0 && py <= gl.y1) return { kind: "group", id: gl.id };
        }
        var uHit = null, uScore = Infinity;
        for (k = 0; k < workspace.items.length; k++) {
          var uItem = workspace.items[k];
          var uw = userWorld(uItem);
          var up = projWrapped(uw.x, uw.y);
          if (up.x < px - 30 || up.x > px + 30 || up.y < py - 30 || up.y > py + 30) continue;
          var uR = 16 * tol;
          var ud = dist(px, py, up.x, up.y);
          if (ud <= uR) {
            var us = ud / uR - 0.3;
            if (us < uScore) { uScore = us; uHit = { kind: "user", id: uItem.id }; }
          }
        }
        if (uHit) return uHit;
        var uLineR = coarse ? 14 : 8;
        for (k = 0; k < workspace.relations.length; k++) {
          var urel = workspace.relations[k];
          var useg = userEdgePath(urel);
          if (!useg) continue;
          if ((useg.a.x < px - 40 && useg.b.x < px - 40) || (useg.a.x > px + 40 && useg.b.x > px + 40)) continue;
          if ((useg.a.y < py - 40 && useg.b.y < py - 40) || (useg.a.y > py + 40 && useg.b.y > py + 40)) continue;
          if (segDist(px, py, useg.a.x, useg.a.y, useg.b.x, useg.b.y) <= uLineR) return { kind: "user-rel", id: urel.id };
        }
      }
      // concept stars
      for (ci = 0; ci < cons.length; ci++) {
        for (sj = 0; sj < starWorld[ci].length; sj++) {
          var sp = projWrapped(starWorld[ci][sj].x, starWorld[ci][sj].y);
          if (sp.x < px - 30 || sp.x > px + 30 || sp.y < py - 30 || sp.y > py + 30) continue;
          var rs = conceptStarRadius(starWorld[ci][sj].st.imp || 0, zr);
          var R = Math.max(10, rs + 8) * tol;
          var d = dist(px, py, sp.x, sp.y);
          if (d <= R) {
            var score = d / R - 0.25;
            if (score < bestScore) { bestScore = score; best = { kind: "star", con: ci, star: sj }; }
          }
        }
      }
      // constellation rings
      for (ci = 0; ci < cons.length; ci++) {
        var cp = projWrapped(conWorld[ci].x, conWorld[ci].y);
        if (cp.x < px - 30 || cp.x > px + 30 || cp.y < py - 30 || cp.y > py + 30) continue;
        var rr = ringRadius(cons[ci]);
        var Rcon = Math.max(12, rr + 7) * tol;
        var dc = dist(px, py, cp.x, cp.y);
        if (dc <= Rcon) {
          var scoreC = dc / Rcon;
          if (scoreC < bestScore) { bestScore = scoreC; best = { kind: "con", con: ci }; }
        }
      }
      // named real stars
      for (k = 0; k < namedStars.length; k++) {
        var np = projWrapped(namedStars[k].x, namedStars[k].y);
        if (np.x < px - 24 || np.x > px + 24 || np.y < py - 24 || np.y > py + 24) continue;
        var Rn = Math.max(9, 2.5 + 7) * tol;
        var dn = dist(px, py, np.x, np.y);
        if (dn <= Rn) {
          var scoreN = dn / Rn + 0.15;
          if (scoreN < bestScore) { bestScore = scoreN; best = { kind: "named", named: k }; }
        }
      }
      // relation lines
      var lineR = (coarse ? 12 : 6) * (coarse ? 1 : 1);
      for (ci = 0; ci < cons.length; ci++) {
        var ew = edgeWorld[ci];
        for (k = 0; k < ew.length; k++) {
          var e = ew[k];
          var off = edgeOffset(e);
          var pa = projPoint(e.ax + off, e.ay);
          var pb = projPoint(e.bx + off, e.by);
          if ((pa.x < px - 40 && pb.x < px - 40) || (pa.x > px + 40 && pb.x > px + 40)) continue;
          if ((pa.y < py - 40 && pb.y < py - 40) || (pa.y > py + 40 && pb.y > py + 40)) continue;
          var dl = segDist(px, py, pa.x, pa.y, pb.x, pb.y);
          if (dl <= lineR) {
            var scoreL = dl / lineR + 0.55;
            if (scoreL < bestScore) { bestScore = scoreL; best = { kind: "edge", con: ci, edge: k }; }
          }
        }
      }
      // zodiac polygons
      if (bestScore > 1.15) {
        for (var z = 0; z < zodiac.length; z++) {
          var zo = zodiac[z];
          var hitZ = false;
          for (var oi = -360; oi <= 360 && !hitZ; oi += 360) {
            for (var p = 0; p < zo.polys.length && !hitZ; p++) {
              var poly = zo.polys[p], screenPoly = [];
              for (var q = 0; q < poly.length; q++) screenPoly.push(projPoint(poly[q].x + oi, poly[q].y));
              if (pointInPoly(px, py, screenPoly)) hitZ = true;
            }
          }
          if (hitZ) { best = { kind: "zodiac", z: z }; bestScore = 1.2; break; }
        }
      }
      return best;
    }

    // ---- camera focus + sky lookup (for the terms panel and sky search) ----
    function focusWorld(wx, wy, zfac) {
      var fit = fitBase();
      target.x = normRa(wx);
      target.y = clamp(wy, 0, 180);
      target.z = clamp(fit * (zfac || 6), minZoom(), maxZoom());
      clampCam(target);
      requestDraw();
    }
    function focusItem(item) {
      if (!item) return;
      var wp = userWorld(item);
      focusWorld(wp.x, wp.y, 7);
    }
    function skyConceptMatch(conceptId) {
      for (var ci2 = 0; ci2 < cons.length; ci2++) {
        if (cons[ci2].id === conceptId) return { kind: "con", con: ci2 };
        var sts = cons[ci2].stars || [];
        for (var sj2 = 0; sj2 < sts.length; sj2++) {
          if (sts[sj2].id === conceptId) return { kind: "star", con: ci2, star: sj2 };
        }
      }
      return null;
    }
    function focusSkyHit(hit) {
      if (!hit) return;
      if (hit.kind === "con") { var cw = conWorld[hit.con]; focusWorld(cw.x, cw.y, 5); openPanel(hit); return; }
      if (hit.kind === "star") {
        var sw = starWorld[hit.con] && starWorld[hit.con][hit.star];
        if (sw) focusWorld(sw.x, sw.y, 12);
        openPanel(hit);
      }
    }
    function findUserItemByConcept(conceptId) {
      if (!workspace || !Array.isArray(workspace.items)) return null;
      for (var i2 = 0; i2 < workspace.items.length; i2++) {
        var it = workspace.items[i2];
        if (it && it.type === "concept" && it.conceptId === conceptId) return it;
      }
      return null;
    }
    function termById(id) {
      if (!termsCache) return null;
      for (var i2 = 0; i2 < termsCache.length; i2++) if (termsCache[i2].id === id) return termsCache[i2];
      return null;
    }
    function termLabel(term) {
      if (!term) return "";
      var arr = [term.ar || term.en || term.id, term.en || term.ar || term.id, term.fr || term.en || term.ar || term.id];
      return arr[langIdx] || arr[0] || term.id;
    }
    function focusConceptId(conceptId) {
      var existing = findUserItemByConcept(conceptId);
      if (existing) { focusItem(existing); showUserItem(existing.id); return; }
      var skyHit = skyConceptMatch(conceptId);
      if (skyHit) {
        if (skyHit.kind === "con") { var cw = conWorld[skyHit.con]; focusWorld(cw.x, cw.y, 5); }
        else { var sw = starWorld[skyHit.con] && starWorld[skyHit.con][skyHit.star]; if (sw) focusWorld(sw.x, sw.y, 12); }
        openPanel(skyHit);
        return;
      }
      var term = termById(conceptId);
      if (term) addStarFromTerm(term, null);
    }
    function addStarFromTerm(term, position) {
      if (!WS || !workspace || !term || !/^SAL-CON-[0-9]{6}$/.test(term.id)) return null;
      var existing = findUserItemByConcept(term.id);
      if (existing) { focusItem(existing); showUserItem(existing.id); return existing; }
      var snapshot = JSON.stringify(workspace);
      var item;
      try {
        item = WS.addItem(workspace, { type: "concept", title: termLabel(term), description: "", conceptId: term.id, position: position });
      } catch (e) { return null; }
      if (!persistWorkspace()) {
        workspace = WS.normalize(JSON.parse(snapshot));
        notifySaveFail();
        return null;
      }
      renderTermsList();
      requestDraw();
      focusItem(item);
      showUserItem(item.id);
      return item;
    }

    // ---- account link: verified users get a server copy in D1 ----
    function syncText(key) {
      var map = {
        synced: ["محفوظ ومتزامن مع حسابك", "Saved and synced with your account", "Enregistré et synchronisé avec votre compte"],
        saving: ["جارٍ المزامنة مع حسابك…", "Syncing with your account…", "Synchronisation avec votre compte…"],
        local_fail: ["محفوظ في متصفحك فقط الآن", "Saved in your browser only right now", "Enregistré dans votre navigateur seulement pour l’instant"],
        adopted: ["تم جلب مساحة عملك من حسابك", "Your workspace was loaded from your account", "Votre espace a été chargé depuis votre compte"],
        local: ["محفوظ في متصفحك", "Saved in your browser", "Enregistré dans votre navigateur"],
        unverified: ["محفوظ في متصفحك. أكّد بريدك الإلكتروني ليتزامن مع حسابك.", "Saved in your browser. Confirm your email to sync it with your account.", "Enregistré dans votre navigateur. Confirmez votre e-mail pour le synchroniser avec votre compte."]
      };
      var r = map[key] || [key, key, key];
      return t(r[0], r[1], r[2]);
    }
    function setSyncStatus(key) {
      var msg = syncText(key);
      var els = document.querySelectorAll("[data-sync-status]");
      for (var i2 = 0; i2 < els.length; i2++) els[i2].textContent = msg;
    }
    function accountSyncLine() {
      var key = accountState === "verified" ? "synced" : accountState === "unverified" ? "unverified" : "local";
      return '<p class="nut-panel-muted nut-sync-line" data-sync-status role="status">' + esc(syncText(key)) + "</p>";
    }
    function refreshAfterExternalChange() {
      if (panel && !panel.hidden && selected) {
        if (selected.kind === "user") { if (itemById(selected.id)) showUserItem(selected.id); else closePanel(); }
        else if (selected.kind === "group") { if (WS.findGroup(workspace, selected.id)) showGroupPanel(selected.id); else closePanel(); }
        else if (selected.kind === "user-rel") {
          var exists = false;
          for (var r = 0; r < workspace.relations.length; r++) if (workspace.relations[r].id === selected.id) { exists = true; break; }
          if (exists) showPanel(userRelationPanelHtml(selected.id), selected); else closePanel();
        }
      }
      requestDraw();
    }
    function scheduleCloudPush() {
      if (accountState !== "verified" || !workspace) return;
      if (syncTimer) window.clearTimeout(syncTimer);
      syncTimer = window.setTimeout(function () { syncTimer = 0; pushCloud(); }, 1200);
    }
    function pushCloud() {
      if (accountState !== "verified" || !workspace || !window.fetch) return;
      if (syncInFlight) { syncQueued = true; return; }
      syncInFlight = true;
      setSyncStatus("saving");
      var headers = { "content-type": "application/json", accept: "application/json" };
      if (csrfToken) headers["x-csrf-token"] = csrfToken;
      window.fetch("/api/nut/workspace", {
        method: "PUT", headers: headers, credentials: "same-origin", body: JSON.stringify({ workspace: workspace })
      }).then(function (res) {
        return res.json().then(function (data) { return { ok: res.ok, data: data }; });
      }).then(function (r) {
        syncInFlight = false;
        setSyncStatus(r.ok ? "synced" : "local_fail");
        if (syncQueued) { syncQueued = false; scheduleCloudPush(); }
      }).catch(function () {
        syncInFlight = false;
        setSyncStatus("local_fail");
        if (syncQueued) { syncQueued = false; scheduleCloudPush(); }
      });
    }
    function wsHasContent(w) {
      if (!w) return false;
      if (w.items && w.items.length) return true;
      if (w.relations && w.relations.length) return true;
      if (w.groups && w.groups.length) return true;
      if (w.project && (w.project.name || w.project.description)) return true;
      if (w.draft && (w.draft.name || w.draft.text || (w.draft.citations && w.draft.citations.length))) return true;
      return false;
    }
    function initAccountSync() {
      if (accountState !== "verified" || !window.fetch) return;
      setSyncStatus("saving");
      window.fetch("/api/nut/workspace", { headers: { accept: "application/json" }, credentials: "same-origin" })
        .then(function (res) { if (!res.ok) throw new Error("http"); return res.json(); })
        .then(function (data) {
          var remote = data && data.workspace ? WS.normalize(data.workspace) : null;
          var remoteAt = data && data.updated_at ? String(data.updated_at) : "";
          var localAt = (workspace && workspace.updatedAt) || "";
          if (remote && wsHasContent(remote) && (!wsHasContent(workspace) || remoteAt > localAt)) {
            workspace = remote;
            saveLocalOnly();
            refreshAfterExternalChange();
            setSyncStatus("adopted");
          } else if (wsHasContent(workspace)) {
            pushCloud();
          } else {
            setSyncStatus("synced");
          }
        })
        .catch(function () { setSyncStatus("local_fail"); });
    }

    // ---- side panel: all published terms, drag to sky, text search in the sky ----
    function setSideOpen(open) {
      if (!side) return;
      side.classList.toggle("is-open", !!open);
      if (termsBtn) termsBtn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) loadTerms();
    }
    function setTermsStatus(msg) {
      var el = document.getElementById("nut-terms-status");
      if (el) el.textContent = msg;
    }
    function renderTermsList() {
      if (!termsList || !termsCache) return;
      var q = normalizeForSearch(findInput ? findInput.value : "");
      var rows = [], total = termsCache.length;
      for (var i2 = 0; i2 < termsCache.length; i2++) {
        var term = termsCache[i2];
        if (q) {
          var hay = normalizeForSearch([term.ar, term.en, term.fr, term.id].join(" "));
          if (hay.indexOf(q) === -1) continue;
        }
        rows.push(term);
      }
      if (q) setTermsStatus(t(rows.length + " من " + total + " مصطلحًا", rows.length + " of " + total + " terms", rows.length + " sur " + total + " termes"));
      else setTermsStatus(t(total + " مصطلحًا منشورًا", total + " published terms", total + " termes publiés"));
      var html = "", used = {};
      if (workspace && Array.isArray(workspace.items)) {
        for (var u = 0; u < workspace.items.length; u++) {
          var ui = workspace.items[u];
          if (ui && ui.type === "concept" && ui.conceptId) used[ui.conceptId] = true;
        }
      }
      for (var k = 0; k < rows.length; k++) {
        var tm = rows[k];
        html += '<li class="nut-term-row"><button type="button" class="nut-term' + (used[tm.id] ? " is-on-sky" : "") + '" draggable="true" data-term-id="' + esc(tm.id) + '" dir="auto">' +
          '<span class="nut-term-name">' + esc(termLabel(tm)) + '</span>' +
          '<code dir="ltr">' + esc(tm.id) + '</code></button></li>';
      }
      termsList.innerHTML = html;
    }
    function loadTerms() {
      if (termsCache) { renderTermsList(); if (findInput && findInput.value.trim()) renderFindResults(); return; }
      if (termsLoading) return;
      termsLoading = true;
      if (!window.fetch) { termsLoading = false; setTermsStatus(t("تعذّر تحميل المصطلحات.", "Could not load terms.", "Impossible de charger les termes.")); return; }
      window.fetch("/api/nut/terms", { headers: { accept: "application/json" } })
        .then(function (res) { if (!res.ok) throw new Error("http"); return res.json(); })
        .then(function (data) {
          termsLoading = false;
          termsCache = data && Array.isArray(data.items) ? data.items : [];
          renderTermsList();
          if (findInput && findInput.value.trim()) renderFindResults();
        })
        .catch(function () {
          termsLoading = false;
          setTermsStatus(t("تعذّر تحميل المصطلحات.", "Could not load terms.", "Impossible de charger les termes."));
        });
    }
    function renderFindResults() {
      if (!findResults || !findStatus) return;
      if (sideTab === "sources") { findResults.hidden = true; findResults.innerHTML = ""; findStatus.textContent = ""; return; }
      var q = normalizeForSearch(findInput ? findInput.value : "");
      if (!q) { findResults.hidden = true; findResults.innerHTML = ""; findStatus.textContent = ""; renderTermsList(); return; }
      var rows = [], seen = {};
      function push(kind, id, label, badge, extra) {
        var key = kind + ":" + id;
        if (seen[key]) return;
        seen[key] = true;
        rows.push({ kind: kind, id: id, label: label, badge: badge, extra: extra || "" });
      }
      if (workspace) {
        for (var i2 = 0; i2 < workspace.items.length; i2++) {
          var it = workspace.items[i2];
          if (!it || normalizeForSearch(it.title).indexOf(q) === -1) continue;
          push("user", it.id, it.title, itemTypeLabel(it.type));
        }
        for (var g = 0; g < (workspace.groups || []).length; g++) {
          var grp = workspace.groups[g];
          if (normalizeForSearch(grp.name).indexOf(q) !== -1) push("group", grp.id, grp.name, t("كوكبة", "Constellation", "Constellation"));
        }
      }
      for (var ci2 = 0; ci2 < cons.length; ci2++) {
        var con = cons[ci2];
        if (normalizeForSearch(con.n.join(" ")).indexOf(q) !== -1) push("con", con.id, nameOf(con.n, langIdx), t("مفهوم كبير", "Big concept", "Grand concept"), "con:" + ci2);
        var sts = con.stars || [];
        for (var s2 = 0; s2 < sts.length; s2++) {
          if (normalizeForSearch(sts[s2].n.join(" ")).indexOf(q) !== -1) push("star", sts[s2].id, nameOf(sts[s2].n, langIdx), t("نجم في السماء", "Star on the sky", "Étoile du ciel"), ci2 + ":" + s2);
        }
      }
      if (termsCache) {
        for (var t2 = 0; t2 < termsCache.length; t2++) {
          var tm = termsCache[t2];
          var hay = normalizeForSearch([tm.ar, tm.en, tm.fr, tm.id].join(" "));
          if (hay.indexOf(q) !== -1) push("term", tm.id, termLabel(tm), t("مصطلح في القائمة", "Term in the list", "Terme de la liste"));
        }
      }
      var shown = rows.slice(0, 40);
      findStatus.textContent = t(rows.length + " نتيجة", rows.length + (rows.length === 1 ? " result" : " results"), rows.length + " résultat" + (rows.length === 1 ? "" : "s"));
      if (!rows.length) {
        findResults.hidden = false;
        findResults.innerHTML = '<li class="nut-panel-muted">' + esc(t("لا نتائج.", "No results.", "Aucun résultat.")) + "</li>";
        renderTermsList();
        return;
      }
      var html = "";
      for (var k = 0; k < shown.length; k++) {
        var r = shown[k];
        html += '<li><button type="button" class="nut-find-row" data-find-kind="' + esc(r.kind) + '" data-find-id="' + esc(r.id) + '" data-find-extra="' + esc(r.extra) + '" dir="auto">' +
          '<span class="nut-find-label">' + esc(r.label) + '</span><span class="nut-find-kind">' + esc(r.badge) + "</span></button></li>";
      }
      if (rows.length > shown.length) html += '<li class="nut-panel-muted">' + esc(t("اعرض أقل بالبحث…", "Narrow the search…", "Affinez la recherche…")) + "</li>";
      findResults.hidden = false;
      findResults.innerHTML = html;
      renderTermsList();
    }
    function activateFindResult(kind, id, extra) {
      if (kind === "user") {
        var it = itemById(id);
        if (it) { focusItem(it); showUserItem(id); }
      } else if (kind === "group") {
        showGroupPanel(id);
      } else if (kind === "star") {
        var parts = String(extra || "").split(":");
        var con2 = Number(parts[0]), st2 = Number(parts[1]);
        if (con2 >= 0 && st2 >= 0) focusSkyHit({ kind: "star", con: con2, star: st2 });
      } else if (kind === "con") {
        var cp = String(extra || "").split(":");
        var con3 = Number(cp[1]);
        if (con3 >= 0) focusSkyHit({ kind: "con", con: con3 });
      } else if (kind === "term") {
        var term = termById(id);
        if (term) addStarFromTerm(term, null);
      }
    }
    function wireSidePanel() {
      if (termsBtn) termsBtn.addEventListener("click", function (ev) {
        ev.preventDefault();
        setSideOpen(!(side && side.classList.contains("is-open")));
      });
      if (sideClose) sideClose.addEventListener("click", function (ev) { ev.preventDefault(); setSideOpen(false); });
      if (findInput) findInput.addEventListener("input", function () { renderFindResults(); });
      if (findResults) findResults.addEventListener("click", function (ev) {
        var el = ev.target && ev.target.closest ? ev.target.closest("[data-find-kind]") : null;
        if (!el) return;
        ev.preventDefault();
        activateFindResult(el.getAttribute("data-find-kind"), el.getAttribute("data-find-id") || "", el.getAttribute("data-find-extra") || "");
      });
      if (termsList) {
        termsList.addEventListener("click", function (ev) {
          var el = ev.target && ev.target.closest ? ev.target.closest(".nut-term") : null;
          if (!el) return;
          ev.preventDefault();
          var term = termById(el.getAttribute("data-term-id") || "");
          if (term) addStarFromTerm(term, null);
        });
        termsList.addEventListener("dragstart", function (ev) {
          var el = ev.target && ev.target.closest ? ev.target.closest(".nut-term") : null;
          if (!el) return;
          var term = termById(el.getAttribute("data-term-id") || "");
          if (!term) return;
          dragPayload = { kind: "concept", id: term.id };
          try {
            ev.dataTransfer.effectAllowed = "copy";
            ev.dataTransfer.setData("text/plain", term.id);
            ev.dataTransfer.setData("application/x-nut", JSON.stringify(dragPayload));
          } catch (e) {}
        });
        termsList.addEventListener("dragend", function () { dragPayload = null; });
      }
      canvas.addEventListener("dragover", function (ev) {
        if (!dragPayload) return;
        ev.preventDefault();
        try { ev.dataTransfer.dropEffect = "copy"; } catch (e) {}
        canvas.classList.add("is-drop");
      });
      canvas.addEventListener("dragleave", function () { canvas.classList.remove("is-drop"); });
      canvas.addEventListener("drop", function (ev) {
        canvas.classList.remove("is-drop");
        var payload = dragPayload;
        try {
          var raw = ev.dataTransfer ? ev.dataTransfer.getData("application/x-nut") : "";
          if (raw) payload = JSON.parse(raw);
        } catch (e) {}
        if (!payload || payload.kind !== "concept") return;
        ev.preventDefault();
        var term = termById(payload.id);
        if (!term) return;
        ev.stopPropagation();
        var rect = canvas.getBoundingClientRect();
        var wp = worldAt(ev.clientX - rect.left, ev.clientY - rect.top, target);
        var pos = { ra: Math.round(normRa(wp.x) * 100) / 100, dec: Math.round(clamp(90 - wp.y, -89, 89) * 100) / 100 };
        dragPayload = null;
        addStarFromTerm(term, pos);
      });
    }

    // ---- side panel sources tab (drag a source to the draft) ----
    function setSideTab(tab) {
      sideTab = tab === "sources" ? "sources" : "terms";
      if (side) {
        var tabs = side.querySelectorAll("[data-side-tab]");
        for (var ti = 0; ti < tabs.length; ti++) {
          var on = tabs[ti].getAttribute("data-side-tab") === sideTab;
          tabs[ti].classList.toggle("is-active", on);
          tabs[ti].setAttribute("aria-selected", on ? "true" : "false");
        }
      }
      var termsPane = document.getElementById("nut-side-terms-pane");
      var sourcesPane = document.getElementById("nut-side-sources-pane");
      if (termsPane) termsPane.hidden = sideTab !== "terms";
      if (sourcesPane) sourcesPane.hidden = sideTab !== "sources";
      if (findResults) { findResults.hidden = true; findResults.innerHTML = ""; }
      if (findStatus) findStatus.textContent = "";
      if (sideTab === "sources") loadSourcesForSide();
      else if (findInput && findInput.value.trim()) renderFindResults();
      else renderTermsList();
    }
    function renderSourcesList() {
      var listEl = document.getElementById("nut-sources-list");
      var statusEl = document.getElementById("nut-sources-status");
      if (!listEl) return;
      if (!sourcesCache) {
        if (statusEl) statusEl.textContent = t("جارٍ تحميل المصادر…", "Loading sources…", "Chargement des sources…");
        return;
      }
      var q = normalizeForSearch(findInput ? findInput.value : "");
      var rows = [];
      for (var i = 0; i < sourcesCache.length; i++) {
        var s = sourcesCache[i];
        if (q) {
          var hay = normalizeForSearch([s.title, s.author, s.publisher, s.year, s.public_id, s.identifier, s.source_type].join(" "));
          if (hay.indexOf(q) === -1) continue;
        }
        rows.push(s);
      }
      if (statusEl) statusEl.textContent = q
        ? t(rows.length + " من " + sourcesCache.length + " مصدرًا", rows.length + " of " + sourcesCache.length + " sources", rows.length + " sur " + sourcesCache.length + " sources")
        : t(sourcesCache.length + " مصدرًا منشورًا", sourcesCache.length + " published sources", sourcesCache.length + " sources publiées");
      if (!rows.length) {
        listEl.innerHTML = '<li class="nut-panel-muted">' + esc(t("لا نتائج.", "No results.", "Aucun résultat.")) + "</li>";
        return;
      }
      var html = "";
      for (var k = 0; k < rows.length && k < 200; k++) {
        var src = rows[k];
        var meta = [src.author || src.publisher || "", src.year ? String(src.year) : ""].filter(Boolean).join(" · ");
        html += '<li class="nut-term-row"><button type="button" class="nut-term nut-source-row" draggable="true" data-source-id="' + esc(src.public_id) + '" dir="auto"><span class="nut-term-name">' + esc(src.title || src.public_id) + '</span><span class="nut-find-kind">' + esc(meta) + "</span></button></li>";
      }
      listEl.innerHTML = html;
    }
    function loadSourcesForSide() {
      if (sourcesCache) { renderSourcesList(); return; }
      if (sourcesLoading) return;
      sourcesLoading = true;
      if (!window.fetch) {
        sourcesLoading = false;
        var st0 = document.getElementById("nut-sources-status");
        if (st0) st0.textContent = t("تعذّر تحميل المصادر.", "Could not load sources.", "Impossible de charger les sources.");
        return;
      }
      window.fetch("/api/nut/sources", { headers: { accept: "application/json" } })
        .then(function (res) { if (!res.ok) throw new Error("http"); return res.json(); })
        .then(function (data) {
          sourcesLoading = false;
          sourcesCache = data && Array.isArray(data.items) ? data.items : [];
          renderSourcesList();
          populateMatrixSourceSelect();
        })
        .catch(function () {
          sourcesLoading = false;
          var st = document.getElementById("nut-sources-status");
          if (st) st.textContent = t("تعذّر تحميل المصادر.", "Could not load sources.", "Impossible de charger les sources.");
        });
    }
    function wireSideExtras() {
      if (side) side.addEventListener("click", function (ev) {
        var tab = ev.target && ev.target.closest ? ev.target.closest("[data-side-tab]") : null;
        if (!tab) return;
        ev.preventDefault();
        setSideTab(tab.getAttribute("data-side-tab"));
      });
      if (findInput) findInput.addEventListener("input", function () {
        if (sideTab === "sources") renderSourcesList();
      });
      var srcList = document.getElementById("nut-sources-list");
      if (srcList) {
        srcList.addEventListener("click", function (ev) {
          var el = ev.target && ev.target.closest ? ev.target.closest(".nut-source-row") : null;
          if (!el) return;
          ev.preventDefault();
          var src = sourceByPublicId(el.getAttribute("data-source-id"));
          if (!src || !WS || !workspace) return;
          try { WS.addSourceToDraft(workspace, src, lang, "sources"); } catch (eS) { return; }
          if (!persistWorkspace()) { notifySaveFail(); return; }
          var st = document.getElementById("nut-sources-status");
          if (st) st.textContent = t("أضيف إلى مصادر المسودة.", "Added to draft sources.", "Ajouté aux sources du brouillon.");
        });
        srcList.addEventListener("dragstart", function (ev) {
          var el = ev.target && ev.target.closest ? ev.target.closest(".nut-source-row") : null;
          if (!el) return;
          dragPayload = { kind: "source", sourceId: el.getAttribute("data-source-id") };
          try {
            ev.dataTransfer.effectAllowed = "copy";
            ev.dataTransfer.setData("application/x-nut", JSON.stringify(dragPayload));
            ev.dataTransfer.setData("text/plain", dragPayload.sourceId);
          } catch (e) {}
        });
        srcList.addEventListener("dragend", function () { dragPayload = null; });
      }
    }

    // ---- user constellations (groups) ----
    function groupMembersWorld(grp) {
      var out = [];
      if (!grp || !Array.isArray(grp.itemIds)) return out;
      for (var i2 = 0; i2 < grp.itemIds.length; i2++) {
        var it = itemById(grp.itemIds[i2]);
        if (!it) continue;
        var wp = userWorld(it);
        out.push({ x: wp.x, y: wp.y, item: it });
      }
      return out;
    }
    function drawUserGroups() {
      groupLabelHits = [];
      if (!workspace || !Array.isArray(workspace.groups) || !workspace.groups.length) return;
      prepProj(cur);
      var rtl2 = dir === "rtl";
      for (var g = 0; g < workspace.groups.length; g++) {
        var grp = workspace.groups[g];
        var pts = groupMembersWorld(grp);
        if (!pts.length) continue;
        var baseX = pts[0].x;
        var sx = 0, sy = 0;
        var proj = [];
        for (var p = 0; p < pts.length; p++) {
          var x = pts[p].x;
          while (x - baseX > 180) x -= 360;
          while (x - baseX < -180) x += 360;
          sx += x; sy += pts[p].y;
          proj.push({ x: x, y: pts[p].y });
        }
        var cxw = sx / pts.length, cyw = sy / pts.length;
        var cpt = projWrapped(cxw, cyw);
        var rad = 34;
        for (var q = 0; q < proj.length; q++) {
          var sp2 = projPoint(proj[q].x, proj[q].y);
          var dd = dist(cpt.x, cpt.y, sp2.x, sp2.y);
          if (dd + 28 > rad) rad = dd + 28;
        }
        rad = clamp(rad, 34, 260);
        var selG = selected && selected.kind === "group" && selected.id === grp.id;
        ctx.save();
        ctx.globalAlpha = selG ? 0.2 : 0.11;
        ctx.fillStyle = colors.accent;
        ctx.beginPath();
        if (ctx.ellipse) ctx.ellipse(cpt.x, cpt.y, rad, rad * 0.82, 0, 0, Math.PI * 2);
        else ctx.arc(cpt.x, cpt.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = selG ? 0.95 : 0.62;
        ctx.strokeStyle = colors.accent;
        ctx.lineWidth = selG ? 2.2 : 1.4;
        ctx.setLineDash([6, 5]);
        ctx.stroke();
        ctx.restore();
        var font = (selG ? "700 " : "600 ") + "11px " + colors.font;
        var ly = clamp(cpt.y - rad * 0.82 - 10, 70, H - 12);
        var lx = clamp(cpt.x, 60, W - 60);
        drawLabel(grp.name, lx, ly, selG ? colors.accent : colors.muted, font, "center", 0.95);
        var tw = ctx.measureText(grp.name).width;
        groupLabelHits.push({ id: grp.id, x0: lx - tw / 2 - 6, x1: lx + tw / 2 + 6, y0: ly - 11, y1: ly + 11 });
      }
    }
    function groupForItemNames(itemId) {
      var names = [];
      if (!workspace || !Array.isArray(workspace.groups)) return names;
      for (var g = 0; g < workspace.groups.length; g++) {
        if (workspace.groups[g].itemIds && workspace.groups[g].itemIds.indexOf(itemId) >= 0) names.push(workspace.groups[g]);
      }
      return names;
    }

    // ---- panel content ----
    function namesList(ar, en, fr) {
      var rows = [["AR", ar, "ar"], ["EN", en, "en"], ["FR", fr, "fr"]];
      var out = '<ul class="nut-names">';
      for (var i2 = 0; i2 < rows.length; i2++) {
        out += '<li><span class="nut-lang-tag" lang="en">' + rows[i2][0] + '</span><span class="nut-name-val" dir="auto" lang="' + rows[i2][2] + '">' + esc(rows[i2][1] || "—") + "</span></li>";
      }
      return out + "</ul>";
    }
    function realStarNames(ss) {
      if (!ss) return null;
      var nm = skyNames[ss.ni];
      if (!nm || (!nm[0] && !nm[1] && !nm[2])) return null;
      return [nm[1] || nm[0] || "", nm[0] || nm[1] || "", nm[2] || nm[0] || ""];
    }
    function section(title, inner) {
      if (!inner) return "";
      return '<section class="nut-panel-section"><h3>' + esc(title) + "</h3>" + inner + "</section>";
    }
    function relItems(items) {
      if (!items.length) return "";
      var out = '<ul class="nut-panel-list">';
      for (var k = 0; k < items.length; k++) {
        var it = items[k];
        out += '<li><span class="nut-rel-type">' + esc(it.typeLabel) + "</span>";
        if (it.href) out += '<a href="' + esc(it.href) + '" dir="auto">' + esc(it.name) + "</a>";
        else out += '<span dir="auto">' + esc(it.name) + "</span>";
        out += "</li>";
      }
      return out + "</ul>";
    }
    function cta(href, label) {
      return '<a class="nut-panel-cta" href="' + esc(href) + '">' + esc(label) + "</a>";
    }
    function endpointAt(con, idx) {
      if (idx === -1) return { id: con.id, names: con.n, isCon: true };
      var s = con.stars[idx];
      return { id: s.id, names: s.n, isCon: false };
    }

    function starPanelHtml(ci, si) {
      var con = cons[ci];
      var st = con.stars[si];
      var ss = skyStars[st.sky];
      var real = realStarNames(ss);
      var conName = nameOf(con.n, langIdx);
      var realConName = nameOf(con.cn, langIdx);
      var realName = real ? real[langIdx] : "";
      var intro = t(
        "مفهوم فرعي تابع لمفهوم «" + conName + "» ورُبط بالنجم الحقيقي " + (realName || realConName) + " في برج " + realConName + ". له " + (st.imp || 0) + " علاقة معتمدة داخل البرج و" + (st.out || 0) + " خط علاقة.",
        "A sub-concept of “" + conName + "”, mapped to the real star " + (realName || realConName) + " in the constellation " + realConName + ". It has " + (st.imp || 0) + " approved relations inside the constellation and " + (st.out || 0) + " relation lines.",
        "Sous-concept de « " + conName + " », associé à l’étoile réelle " + (realName || realConName) + " de la constellation " + realConName + ". Il compte " + (st.imp || 0) + " relations approuvées dans la constellation et " + (st.out || 0) + " lignes de relation."
      );
      var rels = [];
      var ew = edgeWorld[ci];
      for (var k = 0; k < ew.length; k++) {
        var e = ew[k];
        if (e.aIdx !== si && e.bIdx !== si) continue;
        var other = e.aIdx === si ? e.bIdx : e.aIdx;
        var ep = endpointAt(con, other);
        rels.push({ typeLabel: relLabel(e.type), name: nameOf(ep.names, langIdx), href: hrefFor(ep.id) });
      }
      var html = '<p class="nut-panel-kicker">' + esc(t("مفهوم فرعي — نجم", "Sub-concept — star", "Sous-concept — étoile")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(nameOf(st.n, langIdx)) + "</h2>" +
        '<p class="nut-panel-id">' + esc(st.id) + "</p>" +
        namesList(st.n[0], st.n[1], st.n[2]) +
        '<p class="nut-panel-desc">' + esc(intro) + "</p>";
      if (real) html += section(t("النجم الحقيقي", "Real star", "Étoile réelle"), namesList(real[0], real[1], real[2]));
      var relHtml = relItems(rels) || '<p class="nut-panel-muted">' + esc(t("لا علاقات داخل البرج.", "No relations inside the constellation.", "Aucune relation dans la constellation.")) + "</p>";
      html += section(t("علاقاته (" + rels.length + ")", "Relations (" + rels.length + ")", "Relations (" + rels.length + ")"), relHtml);
      if (st.out) html += '<p class="nut-panel-muted">' + esc(t("وله " + st.out + " علاقة معتمدة مع مفاهيم خارج هذا البرج.", "It also has " + st.out + " approved relations with concepts outside this constellation.", "Il compte aussi " + st.out + " relations approuvées avec des concepts hors de cette constellation.")) + "</p>";
      html += '<div class="nut-inline-bar">' + draftChipHtml(st.id, nameOf(st.n, langIdx), intro) + "</div>";
      html += cta(hrefFor(st.id), t("افتح صفحة المفهوم", "Open the concept page", "Ouvrir la fiche du concept"));
      return html;
    }

    function conPanelHtml(ci) {
      var con = cons[ci];
      var cname = nameOf(con.n, langIdx);
      var rn = nameOf(con.cn, langIdx);
      var stars = con.stars || [];
      var ew = edgeWorld[ci];
      var intro = t(
        "مفهوم كبير في شجرة SAL Gate رُبط بالبرج الفلكي الحقيقي " + rn + " (" + con.abbr + "). يحمل " + stars.length + " نجمة و" + (con.imp || 0) + " علاقة معتمدة، وله " + (con.external || 0) + " علاقة خارج البرج.",
        "A big concept in the SAL Gate tree, paired with the real constellation " + rn + " (" + con.abbr + "). It carries " + stars.length + " stars and " + (con.imp || 0) + " approved relations, with " + (con.external || 0) + " relations outside the constellation.",
        "Grand concept de l’arbre SAL Gate, associé à la constellation réelle " + rn + " (" + con.abbr + "). Il porte " + stars.length + " étoiles et " + (con.imp || 0) + " relations approuvées, avec " + (con.external || 0) + " relations hors constellation."
      );
      var rels = [];
      for (var k = 0; k < ew.length; k++) {
        var e = ew[k];
        var A = endpointAt(con, e.aIdx), B = endpointAt(con, e.bIdx);
        rels.push({
          typeLabel: relLabel(e.type),
          name: nameOf(A.names, langIdx) + " ↔ " + nameOf(B.names, langIdx),
          href: hrefFor(A.id)
        });
      }
      var html = '<p class="nut-panel-kicker">' + esc(t("مفهوم كبير — برج", "Big concept — constellation", "Grand concept — constellation")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(cname) + "</h2>" +
        '<p class="nut-panel-id">' + esc(con.id) + "</p>" +
        namesList(con.n[0], con.n[1], con.n[2]) +
        section(t("البرج الفلكي الحقيقي", "Real constellation", "Constellation réelle"), namesList(con.cn[0], con.cn[1], con.cn[2])) +
        '<p class="nut-panel-desc">' + esc(intro) + "</p>" +
        '<ul class="nut-panel-stats"><li><strong>' + esc(String(stars.length)) + "</strong> " + esc(t("نجمة", "stars", "étoiles")) + "</li><li><strong>" + esc(String(ew.length)) + "</strong> " + esc(t("علاقة داخلية", "inside relations", "relations internes")) + "</li><li><strong>" + esc(String(con.external || 0)) + "</strong> " + esc(t("خارج البرج", "outside", "hors constellation")) + "</li></ul>";
      var relHtml = relItems(rels) || '<p class="nut-panel-muted">' + esc(t("لا علاقات داخلية.", "No internal relations.", "Aucune relation interne.")) + "</p>";
      html += section(t("علاقاته (" + rels.length + ")", "Relations (" + rels.length + ")", "Relations (" + rels.length + ")"), relHtml);
      html += '<div class="nut-inline-bar">' + draftChipHtml(con.id, cname, intro) + "</div>";
      html += cta(hrefFor(con.id), t("افتح صفحة المفهوم", "Open the concept page", "Ouvrir la fiche du concept"));
      return html;
    }

    function edgePanelHtml(ci, ei) {
      var con = cons[ci];
      var e = edgeWorld[ci][ei];
      var A = endpointAt(con, e.aIdx), B = endpointAt(con, e.bIdx);
      var aName = nameOf(A.names, langIdx), bName = nameOf(B.names, langIdx);
      var html = '<p class="nut-panel-kicker">' + esc(t("خط علاقة", "Relation line", "Ligne de relation") + " · " + relLabel(e.type)) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(aName + " ↔ " + bName) + "</h2>" +
        '<p class="nut-panel-desc">' + esc(relDesc(e.type)) + "</p>" +
        section(t("علاقته", "Relation", "Relation"), relItems([{ typeLabel: relLabel(e.type), name: aName + " ↔ " + bName, href: hrefFor(A.id) }])) +
        section(t("الطرف الأول", "First concept", "Premier concept"), '<p class="nut-panel-muted">' + esc(A.id) + "</p>" + namesList(A.names[0], A.names[1], A.names[2])) +
        section(t("الطرف الثاني", "Second concept", "Second concept"), '<p class="nut-panel-muted">' + esc(B.id) + "</p>" + namesList(B.names[0], B.names[1], B.names[2])) +
        '<div class="nut-panel-links">' +
        cta(hrefFor(A.id), t("افتح المفهوم الأول", "Open first concept", "Ouvrir le premier concept")) +
        cta(hrefFor(B.id), t("افتح المفهوم الثاني", "Open second concept", "Ouvrir le second concept")) +
        "</div>";
      return html;
    }

    function zodiacPanelHtml(zi) {
      var zo = zodiac[zi];
      var zname = nameOf(zo.names, langIdx);
      var mappedCon = conAbbrIdx[zo.abbr] !== undefined ? conAbbrIdx[zo.abbr] : -1;
      var intro = t(
        "برج من الأبراج الاثني عشر على مسار الشمس، بحدوده الحقيقية من بيانات السماء المحلية.",
        "One of the twelve zodiac constellations on the ecliptic, drawn with its real boundary from the local sky dataset.",
        "L’une des douze constellations du zodiaque sur l’écliptique, avec sa frontière réelle issue des données locales du ciel."
      );
      var html = '<p class="nut-panel-kicker">' + esc(t("برج زودياك", "Zodiac constellation", "Constellation du zodiaque")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(zname) + "</h2>" +
        '<p class="nut-panel-id">' + esc(zo.abbr) + "</p>" +
        namesList(zo.names[0], zo.names[1], zo.names[2]) +
        '<p class="nut-panel-desc">' + esc(intro) + "</p>";
      if (mappedCon >= 0) {
        var con = cons[mappedCon];
        var rel = relItems([{ typeLabel: t("مفهوم مرتبط", "linked concept", "concept lié"), name: nameOf(con.n, langIdx) + " · " + nameOf(con.cn, langIdx), href: hrefFor(con.id) }]);
        html += section(t("علاقاته", "Relations", "Relations"), rel) +
          '<p class="nut-panel-muted">' + esc(t("يحمل هذا البرج " + con.stars.length + " نجمة و" + (con.imp || 0) + " علاقة معتمدة.", "This constellation carries " + con.stars.length + " stars and " + (con.imp || 0) + " approved relations.", "Cette constellation porte " + con.stars.length + " étoiles et " + (con.imp || 0) + " relations approuvées.")) + "</p>" +
          cta(hrefFor(con.id), t("افتح صفحة المفهوم", "Open the concept page", "Ouvrir la fiche du concept"));
      } else {
        html += '<p class="nut-panel-muted">' + esc(t("لا يوجد مفهوم SAL Gate مرتبط بهذا البرج.", "No SAL Gate concept is linked to this constellation.", "Aucun concept SAL Gate n’est lié à cette constellation.")) + "</p>";
      }
      return html;
    }

    function namedPanelHtml(ni) {
      var n = namedStars[ni];
      var realCon = skyConsByAbbr[n.conAbbr];
      var rcn = realCon ? realCon.names : [n.conAbbr, n.conAbbr, n.conAbbr];
      var intro = t(
        "نجم حقيقي مسمّى في كوكبة " + nameOf(rcn, langIdx) + "، قدره الظاهري " + n.mag + " من بيانات السماء المحلية.",
        "A real named star in the constellation " + nameOf(rcn, langIdx) + ", apparent magnitude " + n.mag + " from the local sky dataset.",
        "Une étoile réelle nommée de la constellation " + nameOf(rcn, langIdx) + ", magnitude apparente " + n.mag + " d’après les données locales du ciel."
      );
      var rels = [{ typeLabel: t("كوكبة", "constellation", "constellation"), name: nameOf(rcn, langIdx) + " (" + n.conAbbr + ")", href: "" }];
      if (zodiacAbbr[n.conAbbr] !== undefined) {
        rels.push({ typeLabel: t("برج زودياك", "zodiac", "zodiaque"), name: nameOf(zodiac[zodiacAbbr[n.conAbbr]].names, langIdx), href: "" });
      }
      var used = usedBySky[n.ordinal];
      var html = '<p class="nut-panel-kicker">' + esc(t("نجم حقيقي", "Real star", "Étoile réelle")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(nameOf(n.names, langIdx)) + "</h2>" +
        namesList(n.names[0], n.names[1], n.names[2]) +
        '<p class="nut-panel-desc">' + esc(intro) + "</p>";
      if (used) {
        var ucon = cons[used.c], ust = ucon.stars[used.s];
        rels.push({ typeLabel: t("مفهوم", "concept", "concept"), name: nameOf(ust.n, langIdx), href: hrefFor(ust.id) });
      }
      html += section(t("علاقاته", "Relations", "Relations"), relItems(rels));
      if (used) html += cta(hrefFor(ucon.stars[used.s].id), t("افتح صفحة المفهوم", "Open the concept page", "Ouvrir la fiche du concept"));
      return html;
    }

    function wsTabsHtml(active) {
      return '<div class="nut-ws-tabs" role="tablist">' +
        '<button type="button" role="tab" aria-selected="' + (active === "ws" ? "true" : "false") + '" class="nut-tab' + (active === "ws" ? " is-active" : "") + '" data-ws-act="ws-open">' + esc(t("المساحة", "Workspace", "Espace")) + "</button>" +
        '<button type="button" role="tab" aria-selected="' + (active === "draft" ? "true" : "false") + '" class="nut-tab' + (active === "draft" ? " is-active" : "") + '" data-ws-act="draft-open" data-draft-drop="auto">' + esc(t("المسودة", "Draft", "Brouillon")) + "</button>" +
        "</div>";
    }
    function draftWordLabel(n) {
      if (lang === "ar") return n + " كلمة";
      if (lang === "fr") return n + (n <= 1 ? " mot" : " mots");
      return n + (n === 1 ? " word" : " words");
    }
    function citationsListHtml(cites) {
      if (!cites || !cites.length) return '<p class="nut-panel-muted">' + esc(t("لا استشهادات بعد.", "No citations yet.", "Aucune citation pour l’instant.")) + "</p>";
      var out = '<ul class="nut-panel-list nut-cite-list">';
      for (var i = 0; i < cites.length; i++) {
        var c = cites[i];
        out += '<li class="nut-cite-row"><span class="nut-cite-title" dir="auto">' + esc(c.title || c.sourceId) + '</span><span class="nut-cite-id" dir="ltr">' + esc(c.sourceId) + "</span></li>";
      }
      return out + "</ul>";
    }
    function draftCitationsHtml(cites) {
      if (!cites || !cites.length) return '<p class="nut-panel-muted">' + esc(t("لا مصادر بعد. اسحب مصدرًا من لوحة المصادر أو أضفه هنا.", "No sources yet. Drag a source from the sources panel or add it here.", "Aucune source. Glissez une source depuis le panneau des sources ou ajoutez-la ici.")) + "</p>";
      var out = '<ul class="nut-panel-list nut-cite-list">';
      for (var i = 0; i < cites.length; i++) {
        var c = cites[i];
        out += '<li class="nut-cite-row nut-cite-apa"><span class="nut-cite-apa-text" dir="auto">' + esc(c.text || c.title || c.sourceId) + '</span>' +
          '<span class="nut-cite-id" dir="ltr">' + esc(c.sourceId) + '</span>' +
          '<button type="button" class="nut-mini-btn" data-ws-act="delete-citation" data-id="' + esc(c.id) + '" aria-label="' + esc(t("حذف المصدر", "Remove source", "Retirer la source")) + '" title="' + esc(t("حذف المصدر", "Remove source", "Retirer la source")) + '">×</button></li>';
      }
      return out + "</ul>";
    }
    function draftChipHtml(conceptId, title, description) {
      return '<button type="button" class="nut-chip nut-drag-chip" draggable="true" data-ws-act="concept-to-draft" data-concept-id="' + esc(conceptId) + '" data-title="' + esc(title) + '" data-desc="' + esc(description || "") + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>' + esc(t("اسحب أو انقر لإضافة النجم إلى المسودة", "Drag or click to add the star to the draft", "Glissez ou cliquez pour ajouter l’étoile au brouillon")) + "</button>";
    }
    function notesHtml(item) {
      var notes = typeof item.notes === "string" ? item.notes : "";
      var preview = WS && WS.renderMarkdown ? WS.renderMarkdown(notes) : "";
      return '<div class="nut-notes-box">' +
        '<textarea class="nut-notes-input" id="nut-item-notes" data-item-id="' + esc(item.id) + '" rows="4" maxlength="' + (WS ? WS.NOTE_MAX : 20000) + '" aria-label="' + esc(t("ملاحظاتي", "My notes", "Mes notes")) + '" placeholder="' + esc(t("اكتب ملاحظة…", "Write a note…", "Écrire une note…")) + '" dir="auto">' + esc(notes) + "</textarea>" +
        '<div class="nut-inline-bar">' +
        '<button type="button" class="nut-btn nut-btn-small" data-ws-act="insert-citation" data-target="item" data-id="' + esc(item.id) + '">' + esc(t("إدراج استشهاد", "Insert citation", "Insérer une citation")) + "</button>" +
        '<span class="nut-autosave" data-autosave-status role="status"></span>' +
        "</div>" +
        '<p class="nut-form-error nut-cite-warning" id="nut-item-notes-warning" role="status" hidden></p>' +
        '<div class="nut-md" id="nut-item-notes-preview" dir="auto"' + (preview ? "" : " hidden") + ">" + preview + "</div>" +
        "</div>";
    }
    function aiKindLabel(kind) {
      if (kind === "question") return t("سؤال فرعي", "Sub-question", "Sous-question");
      if (kind === "idea") return t("فكرة", "Idea", "Idée");
      if (kind === "star") return t("نجم", "Star", "Étoile");
      if (kind === "relation") return t("علاقة", "Relation", "Relation");
      if (kind === "section") return t("محور", "Section", "Section");
      return kind || "";
    }
    function aiSuggestionText(sug) {
      if (!sug) return "";
      if (sug.kind === "question" || sug.kind === "idea") return sug.text || "";
      if (sug.kind === "star") return (sug.label || sug.conceptId || "") + " (" + (sug.conceptId || "") + ")";
      if (sug.kind === "relation") return t("«" + (sug.fromTitle || sug.from) + "» ← " + (sug.relationType || "related") + " → «" + (sug.toTitle || sug.to) + "»", "\"" + (sug.fromTitle || sug.from) + "\" ← " + (sug.relationType || "related") + " → \"" + (sug.toTitle || sug.to) + "\"", "« " + (sug.fromTitle || sug.from) + " » ← " + (sug.relationType || "related") + " → « " + (sug.toTitle || sug.to) + " »");
      if (sug.kind === "section") return (sug.heading || "") + (sug.body ? "\n" + sug.body : "");
      return "";
    }
    function aiSectionHtml() {
      var items = workspace && Array.isArray(workspace.items) ? workspace.items : [];
      var busy = !!aiState.loading;
      var q = aiState.quota;
      var quotaLine = q
        ? t("حصة هيباتيا المجانية اليوم: " + q.used + " من " + q.limit + " لك (المتبقي " + q.remaining + ")", "Hypatia free quota today: " + q.used + " of " + q.limit + " for you (" + q.remaining + " left)", "Quota gratuit d’Hypatie aujourd’hui : " + q.used + " sur " + q.limit + " pour vous (" + q.remaining + " restant)")
        : t("حصة مجانية: " + 10 + " طلبات يوميًا لك، وتُعاد 00:00 UTC.", "Free quota: " + 10 + " requests per day for you, resets 00:00 UTC.", "Quota gratuit : " + 10 + " requêtes par jour pour vous, réinitialisé à 00:00 UTC.");
      var html = '<section class="nut-panel-section nut-ai-section" id="nut-ai-section" data-ai-source="' + esc(aiState.source || "") + '">' +
        '<h3>' + esc(t("هيباتيا بوضع البحث", "Hypatia in research mode", "Hypatie en mode recherche")) + "</h3>" +
        '<p class="nut-panel-muted nut-ai-notice">' + esc(t("اقتراحات فقط: راجع كل اقتراح واقبله أو ارفضه. هيباتيا لا تكتب فقرات باسمك ولا تضيف شيئًا للمسودة من تلقاء نفسها، ولا تختلق مفاهيم أو مصادر.", "Suggestions only: review each one and accept or reject it. Hypatia never writes paragraphs in your name, never adds anything to the draft by itself, and never invents concepts or sources.", "Suggestions uniquement : examinez chacune et acceptez-la ou refusez-la. Hypatie n’écrit jamais de paragraphes en votre nom, n’ajoute rien au brouillon d’elle-même et n’invente ni concepts ni sources.")) + "</p>" +
        '<div class="nut-inline-bar nut-ai-actions">' +
        '<button type="button" class="nut-btn nut-btn-small" data-ws-act="ai-suggest"' + (busy ? " disabled" : "") + '>' + esc(busy === "suggest" ? t("هيباتيا تقترح…", "Hypatia is suggesting…", "Hypatie suggère…") : t("اقتراحات بحثية", "Research suggestions", "Suggestions de recherche")) + "</button>" +
        '<button type="button" class="nut-btn nut-btn-small" data-ws-act="ai-outline"' + (busy || !items.length ? " disabled" : "") + '>' + esc(busy === "outline" ? t("تبني الهيكل…", "Building outline…", "Construction du plan…") : t("هيكل مبدئي من النجوم", "Starter outline from the stars", "Plan de départ à partir des étoiles")) + "</button>" +
        "</div>" +
        (items.length ? "" : '<p class="nut-panel-muted">' + esc(t("أضف نجمة واحدة على الأقل إلى السماء ليُقترح هيكل مبدئي من نجومك.", "Add at least one star to the sky so a starter outline can be built from your stars.", "Ajoutez au moins une étoile au ciel pour proposer un plan à partir de vos étoiles.")) + "</p>") +
        '<p class="nut-panel-muted nut-ai-quota" id="nut-ai-quota">' + esc(quotaLine) + "</p>" +
        '<p class="nut-ai-status" id="nut-ai-status" role="status">' + esc(aiState.status || "") + "</p>";
      if (aiState.suggestions && aiState.suggestions.length) {
        html += '<ul class="nut-panel-list nut-ai-list" id="nut-ai-list">';
        for (var i = 0; i < aiState.suggestions.length; i++) {
          var sug = aiState.suggestions[i];
          var bodyHtml = esc(aiSuggestionText(sug)).replace(/\n/g, "<br>");
          html += '<li class="nut-ai-suggestion"><div class="nut-ai-suggestion-head"><span class="nut-ai-kind">' + esc(aiKindLabel(sug.kind)) + '</span><span class="nut-ai-text" dir="auto">' + bodyHtml + '</span></div>' +
            '<div class="nut-inline-bar"><button type="button" class="nut-btn nut-btn-small nut-btn-primary" data-ws-act="ai-accept" data-id="' + esc(sug.id) + '">' + esc(t("قبول", "Accept", "Accepter")) + "</button>" +
            '<button type="button" class="nut-btn nut-btn-small" data-ws-act="ai-reject" data-id="' + esc(sug.id) + '">' + esc(t("رفض", "Reject", "Refuser")) + "</button></div></li>";
        }
        html += "</ul>";
      }
      html += "</section>";
      return html;
    }
    function runHypatia(action) {
      if (!WS || !workspace || aiState.loading) return;
      aiState.loading = action;
      aiState.status = t("هيباتيا تقترح…", "Hypatia is suggesting…", "Hypatie suggère…");
      if (document.getElementById("nut-draft-note")) showDraftPanel();
      var rs = WS.ensureResearch ? WS.ensureResearch(workspace) : { title: "", question: "", intro: "", conclusion: "", sections: [], ideas: [] };
      var payload = {
        action: action,
        lang: lang,
        workspace: {
          title: rs.title || "", question: rs.question || "", intro: rs.intro || "", conclusion: rs.conclusion || "",
          sections: (rs.sections || []).map(function (s) { return { heading: s.heading }; }),
          ideas: (rs.ideas || []).map(function (i) { return { text: i.text }; }),
          items: (workspace.items || []).map(function (it) { return { id: it.id, type: it.type, title: it.title, conceptId: it.conceptId || "", notes: typeof it.notes === "string" ? it.notes.slice(0, 800) : "" }; }),
          relations: (workspace.relations || []).map(function (r) { return { from: r.from, to: r.to, type: r.type }; })
        }
      };
      var fail = function (msg) {
        aiState.loading = "";
        aiState.status = msg || t("تعذّر الحصول على اقتراحات الآن. حاول مرة أخرى.", "Could not get suggestions now. Try again.", "Impossible d’obtenir des suggestions maintenant. Réessayez.");
        if (document.getElementById("nut-draft-note")) showDraftPanel();
      };
      if (!window.fetch) { fail(); return; }
      window.fetch("/api/nut/hypatia", {
        method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
        credentials: "same-origin", body: JSON.stringify(payload)
      }).then(function (res) {
        return res.json().then(function (data) { return { ok: res.ok, data: data }; });
      }).then(function (r) {
        if (!r.ok || !r.data || !r.data.ok) {
          var msg = r.data && r.data.error && r.data.error.message ? r.data.error.message : "";
          fail(msg);
          return;
        }
        var d = r.data;
        aiState.loading = "";
        aiState.suggestions = Array.isArray(d.suggestions) ? d.suggestions : [];
        aiState.quota = d.quota || null;
        aiState.source = d.source || "";
        aiState.exhausted = !!d.quota_exhausted;
        if (d.source === "fallback" && d.quota_exhausted) {
          aiState.status = t("انتهت حصة هيباتيا المجانية لهذا اليوم؛ هذه اقتراحات محلية من بياناتك الحقيقية.", "Hypatia’s free quota is used up for today; these are local suggestions from your real data.", "Le quota gratuit d’Hypatie est épuisé pour aujourd’hui ; ce sont des suggestions locales issues de vos données réelles.");
        } else if (d.source === "fallback") {
          aiState.status = t("الموديل غير متاح مؤقتًا؛ هذه اقتراحات محلية من بياناتك الحقيقية.", "The model is unavailable right now; these are local suggestions from your real data.", "Le modèle est indisponible pour le moment ; ce sont des suggestions locales issues de vos données réelles.");
        } else if (d.source === "cache") {
          aiState.status = t("اقتراحات محفوظة لنفس المسودة (بدون استهلاك حصة).", "Saved suggestions for the same draft (no quota used).", "Suggestions enregistrées pour le même brouillon (aucun quota utilisé).");
        } else {
          aiState.status = "";
        }
        if (document.getElementById("nut-draft-note")) showDraftPanel();
      }).catch(function () { fail(); });
    }
    function acceptAiSuggestion(id) {
      if (!WS || !workspace) return;
      var sug = null;
      for (var i = 0; i < aiState.suggestions.length; i++) if (aiState.suggestions[i].id === id) { sug = aiState.suggestions[i]; break; }
      if (!sug) return;
      var msg = "";
      try {
        if (sug.kind === "question") {
          var rs = WS.ensureResearch(workspace);
          var qtext = String(sug.text || "").trim();
          if (qtext && rs.question.indexOf(qtext) === -1) WS.setResearch(workspace, { question: rs.question ? rs.question + "\n• " + qtext : "• " + qtext });
          msg = t("أضيف السؤال الفرعي إلى السؤال البحثي.", "Sub-question added to the research question.", "Sous-question ajoutée à la question de recherche.");
        } else if (sug.kind === "idea") {
          WS.addResearchIdea(workspace, sug.text, null);
          msg = t("أضيفت الفكرة إلى المسودة.", "Idea added to the draft.", "Idée ajoutée au brouillon.");
        } else if (sug.kind === "star") {
          var cid = String(sug.conceptId || "").toUpperCase();
          var exists = false;
          for (var k = 0; k < workspace.items.length; k++) if (workspace.items[k].conceptId === cid) exists = true;
          if (exists) {
            msg = t("هذا النجم موجود في السماء بالفعل.", "This star is already in the sky.", "Cette étoile est déjà dans le ciel.");
          } else {
            WS.addItem(workspace, { type: "concept", title: sug.label || cid, description: "", conceptId: cid });
            msg = t("أضيف النجم إلى السماء.", "Star added to the sky.", "Étoile ajoutée au ciel.");
          }
        } else if (sug.kind === "relation") {
          WS.addRelation(workspace, { from: sug.from, to: sug.to, type: sug.relationType || "related", status: "proposed" });
          msg = t("أضيفت العلاقة بحالة «مقترحة».", "Relation added with status proposed.", "Relation ajoutée avec le statut « proposée ».");
        } else if (sug.kind === "section") {
          WS.addResearchSection(workspace, sug.heading, sug.body || "");
          msg = t("أضيف المحور إلى المسودة.", "Section added to the draft.", "Section ajoutée au brouillon.");
        }
      } catch (eA) {
        aiState.status = t("تعذّر إضافة الاقتراح.", "Could not add this suggestion.", "Impossible d’ajouter cette suggestion.");
        showDraftPanel();
        return;
      }
      aiState.suggestions = aiState.suggestions.filter(function (s) { return s.id !== id; });
      aiState.status = msg;
      if (autosaveTimer) { window.clearTimeout(autosaveTimer); autosaveTimer = 0; }
      persistWorkspace();
      showDraftPanel();
      if (typeof drawUserItems === "function") drawUserItems();
      if (typeof drawUserRelations === "function") drawUserRelations();
    }
    function exportName(ext) {
      var d = new Date();
      function pad(n) { return n < 10 ? "0" + n : String(n); }
      return "sal-nut-" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "." + ext;
    }
    function downloadBlob(filename, blob) {
      try {
        var url = "";
        if (window.URL && typeof window.URL.createObjectURL === "function") url = window.URL.createObjectURL(blob);
        if (!url) return false;
        var a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.rel = "noopener";
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        window.setTimeout(function () {
          try { if (window.URL && window.URL.revokeObjectURL) window.URL.revokeObjectURL(url); } catch (eU) {}
          if (a.parentNode) a.parentNode.removeChild(a);
        }, 1500);
        return true;
      } catch (eD) { return false; }
    }
    function downloadFile(filename, content, mime) {
      return downloadBlob(filename, new Blob([content], { type: mime || "text/plain;charset=utf-8" }));
    }
    function updateExportStatus() {
      var el = document.getElementById("nut-export-status");
      if (el) el.textContent = exportStatus;
    }
    function exportSectionHtml() {
      return '<section class="nut-panel-section nut-export-section"><h3>' + esc(t("التصدير والاستيراد", "Export and import", "Exporter et importer")) + "</h3>" +
        '<p class="nut-panel-muted">' + esc(t("كل التصدير يتم داخل متصفحك من بيانات هذه المساحة فقط. ملف JSON يعيد السماء والمسودة كما هما عند الاستيراد.", "All exports run inside your browser and use only this workspace data. The JSON file restores the sky and draft as they are when imported.", "Tout l’export se fait dans votre navigateur avec les données de cet espace uniquement. Le fichier JSON restaure le ciel et le brouillon tels quels à l’import.")) + "</p>" +
        '<div class="nut-inline-bar nut-export-actions">' +
        '<button type="button" class="nut-btn nut-btn-small" data-ws-act="export-json">' + esc(t("تنزيل JSON", "Download JSON", "Télécharger JSON")) + "</button>" +
        '<button type="button" class="nut-btn nut-btn-small" data-ws-act="export-md">' + esc(t("تنزيل ملخص Markdown", "Download Markdown summary", "Télécharger le résumé Markdown")) + "</button>" +
        '<button type="button" class="nut-btn nut-btn-small" data-ws-act="export-png">' + esc(t("تنزيل صورة السماء PNG", "Download sky image PNG", "Télécharger l’image du ciel PNG")) + "</button>" +
        '<label class="nut-btn nut-btn-small nut-import-label">' + esc(t("استيراد JSON", "Import JSON", "Importer JSON")) + '<input type="file" id="nut-import-file" accept=".json,application/json" class="nut-sr"></label>' +
        "</div>" +
        '<p class="nut-panel-muted" id="nut-export-status" role="status">' + esc(exportStatus) + "</p></section>";
    }
    function renderSkyCanvas() {
      if (!workspace) return null;
      var w = 1600, h = 1000;
      var cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      var c2 = null;
      try { c2 = cv.getContext ? cv.getContext("2d") : null; } catch (eCv) { c2 = null; }
      if (!c2) return null;
      var light = document.documentElement.getAttribute("data-theme") === "light";
      var bg = light ? "#eef1e9" : "#0b0a08";
      var fg = light ? "#36332c" : "#f0e8d8";
      var muted = light ? "#6e6455" : "#a89f8e";
      var grid = light ? "#d8d3c4" : "#221d16";
      c2.fillStyle = bg; c2.fillRect(0, 0, w, h);
      c2.strokeStyle = grid; c2.lineWidth = 1;
      for (var gx = 0; gx <= 6; gx++) { c2.beginPath(); c2.moveTo(gx * w / 6, 0); c2.lineTo(gx * w / 6, h); c2.stroke(); }
      for (var gy = 0; gy <= 4; gy++) { c2.beginPath(); c2.moveTo(0, gy * h / 4); c2.lineTo(w, gy * h / 4); c2.stroke(); }
      var items = workspace.items || [];
      var rels = workspace.relations || [];
      var groups = workspace.groups || [];
      var byId = {};
      function pt(item) {
        var p = (item && item.position) || {};
        var ra = isFinite(p.ra) ? normRa(Number(p.ra)) : 180;
        var dec = isFinite(p.dec) ? clamp(Number(p.dec), -90, 90) : 0;
        return { x: ra / 360 * w, y: (90 - dec) / 180 * h };
      }
      var i, pos = {};
      for (i = 0; i < items.length; i++) { byId[items[i].id] = items[i]; pos[items[i].id] = pt(items[i]); }
      // constellation halos around group members
      for (i = 0; i < groups.length; i++) {
        var grp = groups[i];
        var ids = Array.isArray(grp.itemIds) ? grp.itemIds : [];
        var sx = 0, sy = 0, n = 0;
        for (var m = 0; m < ids.length; m++) { var mp = pos[ids[m]]; if (!mp) continue; sx += mp.x; sy += mp.y; n++; }
        if (!n) continue;
        var cx = sx / n, cy = sy / n, rad = 34;
        for (var m2 = 0; m2 < ids.length; m2++) {
          var mp2 = pos[ids[m2]];
          if (!mp2) continue;
          var dd = Math.sqrt((mp2.x - cx) * (mp2.x - cx) + (mp2.y - cy) * (mp2.y - cy)) + 34;
          if (dd > rad) rad = dd;
        }
        rad = Math.min(rad, 320);
        c2.save();
        c2.globalAlpha = 0.14; c2.fillStyle = "#c9a84c";
        c2.beginPath(); c2.arc(cx, cy, rad, 0, Math.PI * 2); c2.fill();
        c2.globalAlpha = 0.75; c2.strokeStyle = "#c9a84c"; c2.lineWidth = 1.5;
        c2.setLineDash([6, 6]);
        c2.beginPath(); c2.arc(cx, cy, rad, 0, Math.PI * 2); c2.stroke();
        c2.setLineDash([]);
        c2.fillStyle = fg; c2.font = "bold 15px sans-serif";
        c2.fillText(String(grp.name || "").slice(0, 40), cx - rad + 8, cy - rad + 20);
        c2.restore();
      }
      // relation lines
      var relColors = { related: "#f5e6a8", broader: "#b79cff", narrower: "#6fe3ee", "part-of": "#d76a8c", supports: "#6fe3ee", conflicts: "#d76a8c" };
      for (i = 0; i < rels.length; i++) {
        var a = pos[rels[i].from], b = pos[rels[i].to];
        if (!a || !b) continue;
        c2.save();
        c2.strokeStyle = relColors[rels[i].type] || "#a89f8e";
        c2.globalAlpha = 0.85; c2.lineWidth = 2;
        c2.beginPath(); c2.moveTo(a.x, a.y); c2.lineTo(b.x, b.y); c2.stroke();
        c2.restore();
      }
      // item dots and labels
      var typeColors = { concept: "#c9a84c", idea: "#e8a0a0", question: "#6fe3ee", source: "#b79cff", note: "#f0e8d8" };
      for (i = 0; i < items.length; i++) {
        var it = items[i], pp = pos[it.id];
        if (!pp) continue;
        c2.fillStyle = typeColors[it.type] || "#c9a84c";
        c2.beginPath(); c2.arc(pp.x, pp.y, 8, 0, Math.PI * 2); c2.fill();
        c2.fillStyle = fg; c2.font = "14px sans-serif";
        c2.fillText(String(it.title || "").slice(0, 28), pp.x + 12, pp.y + 5);
      }
      for (i = 0; i < items.length; i++) {
        var it2 = items[i], p3 = pos[it2.id];
        if (!p3) continue;
        c2.strokeStyle = bg; c2.lineWidth = 2;
        c2.beginPath(); c2.arc(p3.x, p3.y, 8, 0, Math.PI * 2); c2.stroke();
      }
      var title = (workspace.project && workspace.project.name) || t("نوت — سماء المعرفة", "Nut — Sky of Knowledge", "Nut — Ciel du savoir");
      c2.fillStyle = fg; c2.font = "bold 26px sans-serif"; c2.textAlign = "start";
      c2.fillText(String(title).slice(0, 60), 24, 40);
      c2.fillStyle = muted; c2.font = "14px sans-serif";
      c2.fillText(t(items.length + " عنصرًا · " + rels.length + " علاقة", items.length + " items · " + rels.length + " relations", items.length + " éléments · " + rels.length + " relations"), 24, 66);
      return cv;
    }
    function exportSkyPng() {
      var fail = function () {
        exportStatus = t("تعذّر إنشاء الصورة. جرّب مرة أخرى.", "Could not create the image. Try again.", "Impossible de créer l’image. Réessayez.");
        updateExportStatus();
      };
      var fallback = function () {
        try {
          var bytes = WS.skyPngFallback(workspace, 960, 540);
          if (!downloadBlob(exportName("png"), new Blob([bytes], { type: "image/png" }))) { fail(); return; }
          exportStatus = t("المتصفح لا يدعم رسم Canvas؛ نُزّلت صورة PNG مبسطة من بيانات السماء.", "Canvas is not available in this browser; a simple PNG from the sky data was downloaded.", "Canvas n’est pas disponible dans ce navigateur ; une image PNG simple issue des données du ciel a été téléchargée.");
          updateExportStatus();
        } catch (eF) { fail(); }
      };
      var cv = null;
      try { cv = renderSkyCanvas(); } catch (eC) { cv = null; }
      if (!cv) { fallback(); return; }
      try {
        if (typeof cv.toBlob === "function") {
          cv.toBlob(function (blob) {
            if (!blob) { fallback(); return; }
            if (!downloadBlob(exportName("png"), blob)) { fail(); return; }
            exportStatus = t("نُزّلت صورة السماء PNG.", "Sky image PNG downloaded.", "Image du ciel PNG téléchargée.");
            updateExportStatus();
          }, "image/png");
        } else {
          fallback();
        }
      } catch (eT) { fallback(); }
    }
    // ---- thinking tools UI: question builder, literature matrix, mind map ----
    function questionBuilderHtml() {
      return '<div class="nut-form nut-qb">' +
        '<label>' + esc(t("الموضوع", "Topic", "Sujet")) + '<input id="nut-qb-topic" type="text" maxlength="240" autocomplete="off" placeholder="' + esc(t("مثال: الفهرسة الوصفية", "e.g. Descriptive cataloguing", "ex. Catalogage descriptif")) + '" value="' + esc(qbState.topic) + '"></label>' +
        '<label>' + esc(t("الفئة أو المكان", "Category or place", "Catégorie ou lieu")) + '<input id="nut-qb-place" type="text" maxlength="160" autocomplete="off" placeholder="' + esc(t("مثال: المكتبات الجامعية", "e.g. University libraries", "ex. Bibliothèques universitaires")) + '" value="' + esc(qbState.place) + '"></label>' +
        '<label>' + esc(t("الزاوية", "Angle", "Angle")) + '<input id="nut-qb-angle" type="text" maxlength="200" autocomplete="off" placeholder="' + esc(t("مثال: الذكاء الاصطناعي", "e.g. Artificial intelligence", "ex. Intelligence artificielle")) + '" value="' + esc(qbState.angle) + '"></label>' +
        '<label>' + esc(t("الزمن", "Time", "Période")) + '<input id="nut-qb-time" type="text" maxlength="120" autocomplete="off" placeholder="' + esc(t("مثال: العقد الأخير", "e.g. The last decade", "ex. La dernière décennie")) + '" value="' + esc(qbState.time) + '"></label>' +
        '<p class="nut-form-error" id="nut-qb-error" role="alert"></p>' +
        '<div class="nut-inline-bar"><button type="button" class="nut-btn nut-btn-small" data-ws-act="question-build">' + esc(t("كوّن السؤال", "Build the question", "Composer la question")) + "</button></div>" +
        '<label>' + esc(t("السؤال القابل للتعديل", "Editable question", "Question modifiable")) + '<textarea id="nut-qb-text" rows="3" maxlength="2000" dir="auto" placeholder="' + esc(t("اكتب الموضوع ثم اضغط «كوّن السؤال»، أو عدّل النص هنا.", "Write the topic, click “Build the question”, or edit the text here.", "Écrivez le sujet, cliquez sur « Composer la question », ou modifiez le texte ici.")) + '">' + esc(qbState.text) + "</textarea></label>" +
        '<div class="nut-inline-bar"><button type="button" class="nut-btn nut-btn-small nut-btn-primary" data-ws-act="question-apply">' + esc(t("ضعه كسؤال بحثي في المسودة", "Use it as the draft research question", "L’utiliser comme question de recherche")) + "</button></div>" +
        "</div>";
    }
    var MATRIX_LABEL = {
      source: ["المصدر", "Source", "Source"],
      topic: ["السؤال/الموضوع", "Question/topic", "Question/sujet"],
      method: ["المنهج", "Method", "Méthode"],
      findings: ["النتائج", "Findings", "Résultats"],
      gap: ["الفجوة", "Gap", "Lacune"],
      note: ["ملاحظة", "Note", "Note"]
    };
    function matrixFieldLabel(f) { var r = MATRIX_LABEL[f]; return r ? t(r[0], r[1], r[2]) : f; }
    function matrixSourceOptions() {
      var html = '<option value="">' + esc(t("— اختر مصدرًا —", "— Choose a source —", "— Choisir une source —")) + "</option>";
      if (!sourcesCache) return html;
      for (var i = 0; i < sourcesCache.length && i < 300; i++) {
        var s = sourcesCache[i];
        var meta = [s.author || "", s.year ? String(s.year) : ""].filter(Boolean).join(" · ");
        html += '<option value="' + esc(s.public_id) + '">' + esc(String(s.title || s.public_id).slice(0, 90) + (meta ? " — " + meta : "")) + "</option>";
      }
      return html;
    }
    function populateMatrixSourceSelect() {
      var sel = document.getElementById("nut-matrix-source");
      if (sel) sel.innerHTML = matrixSourceOptions();
    }
    function matrixRowHtml(row) {
      var html = '<div class="nut-matrix-row" data-matrix-row="' + esc(row.id) + '">';
      for (var f = 0; f < WS.MATRIX_FIELDS.length; f++) {
        var field = WS.MATRIX_FIELDS[f];
        html += '<label class="nut-matrix-cell"><span>' + esc(matrixFieldLabel(field)) + '</span><input type="text" class="nut-matrix-input" data-matrix-id="' + esc(row.id) + '" data-matrix-field="' + esc(field) + '" maxlength="' + (field === "findings" || field === "gap" ? 800 : field === "source" ? 300 : field === "topic" ? 400 : 500) + '" autocomplete="off" value="' + esc(row[field] || "") + '" dir="auto"></label>';
      }
      html += '<div class="nut-inline-bar"><button type="button" class="nut-mini-btn" data-ws-act="matrix-delete" data-id="' + esc(row.id) + '" aria-label="' + esc(t("حذف الصف", "Delete row", "Supprimer la ligne")) + '" title="' + esc(t("حذف الصف", "Delete row", "Supprimer la ligne")) + '">×</button></div></div>';
      return html;
    }
    function matrixSectionHtml() {
      var rows = workspace && Array.isArray(workspace.matrix) ? workspace.matrix : [];
      var html = '<p class="nut-panel-muted">' + esc(t("جدول بسيط للمقارنة بين المصادر: يُحفظ مع مساحة العمل ويظهر في تصدير Markdown.", "A simple table to compare sources: it saves with the workspace and appears in the Markdown export.", "Un tableau simple pour comparer les sources : il est enregistré avec l’espace et apparaît dans l’export Markdown.")) + "</p>";
      if (rows.length) {
        for (var r = 0; r < rows.length; r++) html += matrixRowHtml(rows[r]);
      } else {
        html += '<p class="nut-panel-muted">' + esc(t("لا صفوف بعد.", "No rows yet.", "Aucune ligne pour l’instant.")) + "</p>";
      }
      html += '<form class="nut-form nut-matrix-add" data-form="matrix-add">' +
        '<label>' + esc(t("أضف من مصادر SAL Gate المنشورة", "Add from published SAL Gate sources", "Ajouter depuis les sources SAL Gate publiées")) + '<select id="nut-matrix-source">' + matrixSourceOptions() + "</select></label>" +
        '<label>' + esc(t("أو اكتب اسم المصدر يدويًا", "Or write the source name manually", "Ou écrire le nom de la source manuellement")) + '<input id="nut-matrix-manual" type="text" maxlength="300" autocomplete="off"></label>' +
        '<p class="nut-form-error" id="nut-matrix-error" role="alert"></p>' +
        '<div class="nut-form-actions"><button type="submit" class="nut-btn nut-btn-small">' + esc(t("إضافة صف", "Add row", "Ajouter une ligne")) + "</button></div></form>";
      return html;
    }
    function toolsSectionHtml() {
      var rows = workspace && Array.isArray(workspace.matrix) ? workspace.matrix : [];
      return '<section class="nut-panel-section nut-tools-section"><h3>' + esc(t("أدوات التفكير", "Thinking tools", "Outils de réflexion")) + "</h3>" +
        '<details class="nut-draft-extra" id="nut-tools-qb"' + (toolsOpen.qb ? " open" : "") + '><summary>' + esc(t("منشئ السؤال البحثي", "Research question builder", "Constructeur de question de recherche")) + "</summary>" + questionBuilderHtml() + "</details>" +
        '<details class="nut-draft-extra" id="nut-tools-matrix"' + (toolsOpen.matrix ? " open" : "") + '><summary>' + esc(t("مصفوفة الأدبيات (" + rows.length + ")", "Literature matrix (" + rows.length + ")", "Matrice de littérature (" + rows.length + ")")) + "</summary>" + matrixSectionHtml() + "</details>" +
        '<div class="nut-inline-bar"><button type="button" class="nut-btn nut-btn-small" data-ws-act="show-mindmap">' + esc(t("اعرض الخريطة الذهنية", "Show the mind map", "Afficher la carte mentale")) + "</button></div></section>";
    }
    function mindMapPanelHtml() {
      var svg = WS.mindMapSvg ? WS.mindMapSvg(workspace, lang) : "";
      var summary = WS.mindMapSummary ? WS.mindMapSummary(workspace, lang) : "";
      return '<p class="nut-panel-kicker">' + esc(t("أدوات التفكير", "Thinking tools", "Outils de réflexion")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title">' + esc(t("الخريطة الذهنية", "Mind map", "Carte mentale")) + "</h2>" +
        '<p class="nut-panel-muted">' + esc(t("رسم بسيط لنجومك وعلاقاتك وكوكباتك من نفس بيانات السماء، ويظهر ملخصه في تصدير Markdown.", "A simple drawing of your stars, relations and constellations from the same sky data; its summary appears in the Markdown export.", "Un dessin simple de vos étoiles, relations et constellations à partir des mêmes données du ciel ; son résumé apparaît dans l’export Markdown.")) + "</p>" +
        '<div class="nut-mindmap" id="nut-mindmap">' + svg + "</div>" +
        '<pre class="nut-mindmap-summary" id="nut-mindmap-summary" dir="auto">' + esc(summary) + "</pre>" +
        '<div class="nut-actions"><button type="button" class="nut-btn" data-ws-act="draft-open">' + esc(t("رجوع إلى المسودة", "Back to the draft", "Retour au brouillon")) + "</button>" +
        '<button type="button" class="nut-btn nut-btn-small" data-ws-act="export-png">' + esc(t("تنزيل صورة السماء PNG", "Download sky image PNG", "Télécharger l’image du ciel PNG")) + "</button></div>" +
        '<p class="nut-panel-muted" id="nut-export-status" role="status">' + esc(exportStatus) + "</p>";
    }
    function showMindMap() {
      if (!WS || !workspace) return;
      showPanel(mindMapPanelHtml(), null);
    }
    function draftPanelHtml() {
      if (!WS || !workspace) return "";
      var d = workspace.draft || { name: "", text: "", citations: [] };
      var rs = WS.ensureResearch ? WS.ensureResearch(workspace) : { title: "", question: "", intro: "", sections: [], ideas: [], conclusion: "" };
      var cites = Array.isArray(d.citations) ? d.citations : [];
      var count = WS.draftWordCount ? WS.draftWordCount(workspace) : WS.wordCount(d.text || "");
      var warn = pendingDraftWarning || "";
      var html = wsTabsHtml("draft") +
        '<p class="nut-panel-kicker">' + esc(t("مساحة العمل", "Workspace", "Espace de travail")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(t("مسودة البحث", "Research draft", "Brouillon de recherche")) + "</h2>" +
        '<p class="nut-panel-muted nut-draft-note" id="nut-draft-note">' + esc(t("مسودتك الشخصية: ليست محتوى معتمدًا ولا موثقًا من SAL Gate، ولا تكتب هيباتيا فقرات باسمك. اسحب نجمًا أو ملاحظة أو مصدرًا إلى المحور المناسب.", "Your own draft: it is not approved or verified SAL Gate content, and Hypatia never writes paragraphs in your name. Drag a star, note or source into the right section.", "Votre brouillon personnel : ce n’est pas un contenu approuvé ni vérifié de SAL Gate, et Hypatie n’écrit jamais de paragraphes en votre nom. Glissez une étoile, une note ou une source dans la section voulue.")) + "</p>" +
        aiSectionHtml() +
        toolsSectionHtml() +
        '<div class="nut-form">' +
        '<label>' + esc(t("عنوان البحث", "Research title", "Titre de la recherche")) + '<input id="nut-draft-name" type="text" maxlength="160" autocomplete="off" value="' + esc(rs.title || d.name || "") + '" data-draft-drop="auto" placeholder="' + esc(t("عنوان المسودة", "Draft title", "Titre du brouillon")) + '"></label>' +
        '<label>' + esc(t("السؤال البحثي", "Research question", "Question de recherche")) + '<textarea id="nut-research-question" rows="2" maxlength="2000" data-draft-drop="question" dir="auto" placeholder="' + esc(t("ما السؤال الذي يجيب عنه بحثك؟", "What question does your research answer?", "Quelle question votre recherche traite-t-elle ?")) + '">' + esc(rs.question) + "</textarea></label>" +
        '<label>' + esc(t("المقدمة", "Introduction", "Introduction")) + '<textarea id="nut-research-intro" rows="3" maxlength="20000" data-draft-drop="intro" dir="auto">' + esc(rs.intro) + "</textarea></label>" +
        "</div>" +
        '<section class="nut-panel-section"><h3>' + esc(t("المحاور", "Sections", "Sections")) + '</h3><div class="nut-draft-sections">';
      for (var s = 0; s < rs.sections.length; s++) {
        var sec = rs.sections[s];
        html += '<div class="nut-draft-section" data-draft-drop="section:' + esc(sec.id) + '">' +
          '<div class="nut-inline-bar"><input class="nut-section-heading" data-section-id="' + esc(sec.id) + '" type="text" maxlength="160" value="' + esc(sec.heading) + '" aria-label="' + esc(t("عنوان المحور", "Section heading", "Titre de la section")) + '">' +
          '<button type="button" class="nut-mini-btn" data-ws-act="delete-section" data-id="' + esc(sec.id) + '" aria-label="' + esc(t("حذف المحور", "Delete section", "Supprimer la section")) + '" title="' + esc(t("حذف المحور", "Delete section", "Supprimer la section")) + '">×</button></div>' +
          '<textarea class="nut-section-body" data-section-id="' + esc(sec.id) + '" rows="2" maxlength="20000" data-draft-drop="section:' + esc(sec.id) + '" aria-label="' + esc(t("محتوى المحور", "Section body", "Contenu de la section")) + '" placeholder="' + esc(t("اكتب أو اسحب نجمًا/ملاحظة إلى هذا المحور…", "Write, or drag a star/note into this section…", "Écrivez, ou glissez une étoile/note dans cette section…")) + '" dir="auto">' + esc(sec.body) + "</textarea></div>";
      }
      html += '</div>' +
        '<form class="nut-inline-bar nut-section-add" data-form="section-add"><input id="nut-new-section-heading" type="text" maxlength="160" autocomplete="off" placeholder="' + esc(t("عنوان محور جديد", "New section heading", "Titre d’une nouvelle section")) + '"><button type="submit" class="nut-btn nut-btn-small">' + esc(t("إضافة محور", "Add section", "Ajouter une section")) + "</button></form></section>";
      html += '<section class="nut-panel-section" data-draft-drop="ideas"><h3>' + esc(t("الأفكار (" + rs.ideas.length + ")", "Ideas (" + rs.ideas.length + ")", "Idées (" + rs.ideas.length + ")")) + "</h3>";
      if (rs.ideas.length) {
        html += '<ul class="nut-panel-list">';
        for (var k = 0; k < rs.ideas.length; k++) {
          html += '<li class="nut-rel-row"><span class="nut-rel-names" dir="auto">' + esc(rs.ideas[k].text) + '</span><button type="button" class="nut-mini-btn" data-ws-act="delete-idea" data-id="' + esc(rs.ideas[k].id) + '" aria-label="' + esc(t("حذف الفكرة", "Delete idea", "Supprimer l’idée")) + '" title="' + esc(t("حذف الفكرة", "Delete idea", "Supprimer l’idée")) + '">×</button></li>';
        }
        html += "</ul>";
      } else {
        html += '<p class="nut-panel-muted">' + esc(t("لا أفكار بعد.", "No ideas yet.", "Aucune idée pour l’instant.")) + "</p>";
      }
      html += '<form class="nut-inline-bar" data-form="idea-add"><input id="nut-new-idea" type="text" maxlength="1000" autocomplete="off" placeholder="' + esc(t("فكرة جديدة", "New idea", "Nouvelle idée")) + '"><button type="submit" class="nut-btn nut-btn-small">' + esc(t("إضافة فكرة", "Add idea", "Ajouter une idée")) + "</button></form></section>";
      html += '<div class="nut-form"><label>' + esc(t("الخلاصة", "Conclusion", "Conclusion")) + '<textarea id="nut-research-conclusion" rows="3" maxlength="20000" data-draft-drop="conclusion" dir="auto">' + esc(rs.conclusion) + "</textarea></label></div>";
      html += '<section class="nut-panel-section" data-draft-drop="sources"><h3>' + esc(t("المصادر (" + cites.length + ")", "Sources (" + cites.length + ")", "Sources (" + cites.length + ")")) + "</h3>" + draftCitationsHtml(cites) +
        '<div class="nut-inline-bar"><button type="button" class="nut-btn nut-btn-small" data-ws-act="insert-citation" data-target="draft">' + esc(t("إضافة مصدر (APA)", "Add a source (APA)", "Ajouter une source (APA)")) + "</button></div></section>";
      var draftItems = Array.isArray(workspace.items) ? workspace.items : [];
      html += '<section class="nut-panel-section"><h3>' + esc(t("عناصر السماء: اسحبها إلى المحور المناسب", "Sky items: drag them into the right section", "Éléments du ciel : glissez-les dans la section voulue")) + "</h3>";
      if (draftItems.length) {
        html += '<ul class="nut-panel-list">';
        for (var di = 0; di < draftItems.length; di++) {
          var ditem = draftItems[di];
          html += '<li class="nut-rel-row"><button type="button" class="nut-term nut-drag-item" draggable="true" data-drag-item-id="' + esc(ditem.id) + '" data-ws-act="item-to-draft" data-id="' + esc(ditem.id) + '" dir="auto"><span class="nut-term-name">' + esc(ditem.title) + '</span><span class="nut-find-kind">' + esc(itemTypeLabel(ditem.type)) + "</span></button></li>";
        }
        html += "</ul>";
      } else {
        html += '<p class="nut-panel-muted">' + esc(t("أضف نجومًا من لوحة المصطلحات أولًا.", "Add stars from the terms panel first.", "Ajoutez d’abord des étoiles depuis le panneau des termes.")) + "</p>";
      }
      html += '</section>';
      html += '<details class="nut-draft-extra"><summary>' + esc(t("ملاحظات إضافية", "Extra notes", "Notes supplémentaires")) + '</summary><textarea class="nut-draft-text" id="nut-draft-text" rows="4" maxlength="' + WS.DRAFT_MAX + '" data-draft-drop="intro" aria-label="' + esc(t("ملاحظات إضافية", "Extra notes", "Notes supplémentaires")) + '" dir="auto">' + esc(d.text || "") + "</textarea></details>";
      html += '<div class="nut-inline-bar"><span class="nut-word-count" id="nut-draft-count">' + esc(draftWordLabel(count)) + '</span><span class="nut-autosave" data-autosave-status role="status"></span></div>' +
        '<p class="nut-form-error nut-cite-warning" id="nut-draft-warning" role="status"' + (warn ? "" : " hidden") + ">" + esc(warn) + "</p>";
      pendingDraftWarning = "";
      return html;
    }
    function citationPickerHtml() {
      return '<p class="nut-panel-kicker">' + esc(t("المكتبة", "Library", "Bibliothèque")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(t("إدراج استشهاد", "Insert citation", "Insérer une citation")) + "</h2>" +
        '<div class="nut-form"><label>' + esc(t("ابحث في مصادر SAL Gate المنشورة", "Search published SAL Gate sources", "Chercher dans les sources SAL Gate publiées")) + '<input id="nut-cite-search" type="search" autocomplete="off" placeholder="' + esc(t("عنوان أو مؤلف أو سنة", "Title, author or year", "Titre, auteur ou année")) + '"></label></div>' +
        '<p class="nut-form-error" id="nut-cite-warning" role="alert"></p>' +
        '<p class="nut-panel-muted" id="nut-cite-count" role="status"></p>' +
        '<p class="nut-panel-muted">' + esc(t("اضغط لإضافة المصدر إلى المسودة بصيغة APA، أو اسحبه إلى المحور المناسب.", "Click to add the source to the draft in APA, or drag it into the right section.", "Cliquez pour ajouter la source au brouillon en APA, ou glissez-la dans la section voulue.")) + '</p>' +
        '<ul class="nut-panel-list nut-cite-picker" id="nut-cite-list"></ul>' +
        '<div class="nut-actions"><button type="button" class="nut-btn" data-ws-act="cite-cancel">' + esc(t("رجوع", "Back", "Retour")) + "</button></div>";
    }
    function normalizeForSearch(v) {
      return String(v == null ? "" : v).toLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
        .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
        .replace(/\s+/g, " ").trim();
    }
    function renderCitationList() {
      var listEl = document.getElementById("nut-cite-list");
      if (!listEl || !sourcesCache) return;
      var qEl = document.getElementById("nut-cite-search");
      var q = normalizeForSearch(qEl ? qEl.value : "");
      var rows = [];
      for (var i = 0; i < sourcesCache.length; i++) {
        var s = sourcesCache[i];
        if (!q) { rows.push(s); continue; }
        var hay = normalizeForSearch([s.title, s.author, s.publisher, s.year, s.public_id, s.identifier, s.source_type].join(" "));
        if (hay.indexOf(q) !== -1) rows.push(s);
      }
      var countEl = document.getElementById("nut-cite-count");
      if (countEl) countEl.textContent = t(rows.length + " من " + sourcesCache.length + " مصدرًا", rows.length + " of " + sourcesCache.length + " sources", rows.length + " sur " + sourcesCache.length + " sources");
      if (!rows.length) {
        listEl.innerHTML = '<li class="nut-panel-muted">' + esc(t("لا نتائج.", "No results.", "Aucun résultat.")) + "</li>";
        return;
      }
      var html = "";
      for (var k = 0; k < rows.length && k < 80; k++) {
        var src = rows[k];
        var meta = [src.author || src.publisher || "", src.year ? String(src.year) : "", src.public_id].filter(Boolean).join(" · ");
        html += '<li><button type="button" class="nut-cite-option" draggable="true" data-ws-act="cite-pick" data-source-id="' + esc(src.public_id) + '" dir="auto">' +
          '<span class="nut-cite-option-title">' + esc(src.title || src.public_id) + '</span>' +
          '<span class="nut-cite-option-meta" dir="auto">' + esc(meta) + "</span></button></li>";
      }
      listEl.innerHTML = html;
    }
    function loadCitationSources() {
      if (sourcesCache) { renderCitationList(); return; }
      if (sourcesLoading) return;
      sourcesLoading = true;
      var listEl = document.getElementById("nut-cite-list");
      if (listEl) listEl.innerHTML = '<li class="nut-panel-muted">' + esc(t("جارٍ التحميل…", "Loading…", "Chargement…")) + "</li>";
      if (!window.fetch) {
        sourcesLoading = false;
        if (listEl) listEl.innerHTML = '<li class="nut-panel-muted">' + esc(t("تعذّر تحميل المصادر.", "Could not load sources.", "Impossible de charger les sources.")) + "</li>";
        return;
      }
      window.fetch("/api/nut/sources", { headers: { accept: "application/json" } })
        .then(function (res) { if (!res.ok) throw new Error("http"); return res.json(); })
        .then(function (data) {
          sourcesLoading = false;
          sourcesCache = data && Array.isArray(data.items) ? data.items : [];
          renderCitationList();
        })
        .catch(function () {
          sourcesLoading = false;
          var el = document.getElementById("nut-cite-list");
          if (el) el.innerHTML = '<li class="nut-panel-muted">' + esc(t("تعذّر تحميل المصادر.", "Could not load sources.", "Impossible de charger les sources.")) + "</li>";
        });
    }
    function missingCitationMessage(missing) {
      var map = {
        author: t("المؤلف", "author", "auteur"),
        year: t("السنة", "year", "année"),
        venue: t("الدورية/الناشر", "journal/publisher", "revue/éditeur"),
        link: t("الرابط", "link", "lien"),
        title: t("العنوان", "title", "titre")
      };
      var sep = lang === "ar" ? "، " : ", ";
      var fields = (missing || []).map(function (k) { return map[k] || k; }).join(sep);
      return t("المصدر ناقص بيانات: " + fields + ".", "Source has incomplete data: " + fields + ".", "Données manquantes : " + fields + ".");
    }
    function setAutosaveStatus(msg) {
      if (!panelBody) return;
      var els = panelBody.querySelectorAll("[data-autosave-status]");
      for (var i = 0; i < els.length; i++) els[i].textContent = msg;
    }
    function flushAutosave(silent) {
      if (!autosaveTimer) return true;
      window.clearTimeout(autosaveTimer);
      autosaveTimer = 0;
      var ok = persistWorkspace();
      if (!silent) setAutosaveStatus(ok ? t("تم الحفظ", "Saved", "Enregistré") : wsErrorText("save_failed"));
      return ok;
    }
    function scheduleAutosave() {
      setAutosaveStatus(t("جارٍ الحفظ…", "Saving…", "Enregistrement…"));
      if (autosaveTimer) window.clearTimeout(autosaveTimer);
      autosaveTimer = window.setTimeout(function () {
        autosaveTimer = 0;
        var ok = persistWorkspace();
        setAutosaveStatus(ok ? t("تم الحفظ", "Saved", "Enregistré") : wsErrorText("save_failed"));
      }, 350);
    }
    function updateDraftCount() {
      var el = document.getElementById("nut-draft-count");
      if (!el || !WS || !workspace) return;
      var count = WS.draftWordCount ? WS.draftWordCount(workspace) : WS.wordCount((workspace.draft && workspace.draft.text) || "");
      el.textContent = draftWordLabel(count);
    }
    function startCitationPicker(el) {
      if (!WS || !workspace) return;
      var targetKind = el.getAttribute("data-target") === "draft" ? "draft" : "item";
      var itemId = el.getAttribute("data-id") || "";
      var taId = targetKind === "draft" ? "nut-draft-text" : "nut-item-notes";
      var ta = document.getElementById(taId);
      var start = ta && typeof ta.selectionStart === "number" ? ta.selectionStart : (ta ? ta.value.length : 0);
      var end = ta && typeof ta.selectionEnd === "number" ? ta.selectionEnd : start;
      citationReturn = { kind: targetKind, itemId: itemId, start: start, end: end };
      flushAutosave(true);
      showPanel(citationPickerHtml(), targetKind === "item" && itemById(itemId) ? { kind: "user", id: itemId } : null);
      loadCitationSources();
    }
    function insertCitationFor(source) {
      if (!citationReturn || !WS || !workspace) return;
      var res = WS.formatSourceCitation(source, lang);
      if (!res || !res.text) return;
      var missingMsg = res.missing && res.missing.length ? missingCitationMessage(res.missing) : "";
      var target = citationReturn;
      if (target.kind === "draft") {
        try { WS.addSourceToDraft(workspace, source, lang, "sources"); } catch (eDraft) { return; }
        pendingDraftWarning = missingMsg;
        citationReturn = null;
        if (autosaveTimer) { window.clearTimeout(autosaveTimer); autosaveTimer = 0; }
        var okDraft = persistWorkspace();
        showDraftPanel();
        setAutosaveStatus(okDraft ? t("تم الحفظ", "Saved", "Enregistré") : wsErrorText("save_failed"));
        return;
      }
      var item = itemById(target.itemId);
      if (!item) { closePanel(); return; }
      var current = typeof item.notes === "string" ? item.notes : "";
      var start = clamp(target.start, 0, current.length);
      var end = clamp(target.end, start, current.length);
      var before = current.slice(0, start);
      var after = current.slice(end);
      var prefix = before && !/[\s]$/.test(before) ? " " : "";
      var suffix = after && !/^[\s]/.test(after) ? " " : "";
      var inserted = prefix + res.text + suffix;
      var newText = before + inserted + after;
      var caret = before.length + inserted.length;
      var citePayload = {
        sourceId: source.public_id,
        title: source.title || source.public_id,
        author: source.author || "",
        year: source.year == null ? "" : String(source.year),
        publisher: source.publisher || "",
        url: source.page_url || source.url || "",
        text: res.text,
        lang: lang
      };
      try {
        if (target.kind === "draft") {
          WS.setDraft(workspace, { text: newText });
          WS.addDraftCitation(workspace, citePayload);
        } else {
          WS.setItemNotes(workspace, target.itemId, newText);
          WS.addItemCitation(workspace, target.itemId, citePayload);
        }
      } catch (e) { return; }
      citationReturn = null;
      if (autosaveTimer) { window.clearTimeout(autosaveTimer); autosaveTimer = 0; }
      var ok = persistWorkspace();
      if (target.kind === "draft") {
        showDraftPanel();
        var dta = document.getElementById("nut-draft-text");
        if (dta) { try { dta.focus(); dta.setSelectionRange(caret, caret); } catch (eF) {} }
      } else {
        showUserItem(target.itemId);
        var nta = document.getElementById("nut-item-notes");
        if (nta) { try { nta.focus(); nta.setSelectionRange(caret, caret); } catch (eF2) {} }
      }
      if (missingMsg) {
        var warnEl = document.getElementById(target.kind === "draft" ? "nut-draft-warning" : "nut-item-notes-warning");
        if (warnEl) { warnEl.textContent = missingMsg; warnEl.hidden = false; }
      }
      setAutosaveStatus(ok ? t("تم الحفظ", "Saved", "Enregistré") : wsErrorText("save_failed"));
    }
    function showDraftPanel() {
      if (!WS || !workspace) return;
      showPanel(draftPanelHtml(), null);
      if (!sourcesCache && !sourcesLoading) loadSourcesForSide();
    }
    function readDragPayload(ev) {
      var payload = null;
      try {
        var raw = ev && ev.dataTransfer ? ev.dataTransfer.getData("application/x-nut") : "";
        if (raw) payload = JSON.parse(raw);
      } catch (e) {}
      return payload || dragPayload;
    }
    function sourceByPublicId(id) {
      if (!sourcesCache) return null;
      for (var i = 0; i < sourcesCache.length; i++) if (sourcesCache[i].public_id === id) return sourcesCache[i];
      return null;
    }
    function applyDraftPayload(payload, target) {
      if (!WS || !workspace || !payload) return false;
      var snapshot = JSON.stringify(workspace);
      try {
        if (payload.kind === "concept") {
          var cid = String(payload.conceptId || payload.id || "").toUpperCase();
          var term = termById(cid);
          var title = payload.title || (term ? termLabel(term) : cid);
          WS.addConceptToDraft(workspace, cid, title, target || "auto");
        } else if (payload.kind === "item") {
          var item = itemById(payload.itemId);
          if (!item) return false;
          WS.addItemToDraft(workspace, item, target || "auto");
        } else if (payload.kind === "source") {
          var src = sourceByPublicId(payload.sourceId);
          if (!src) return false;
          var res = WS.addSourceToDraft(workspace, src, lang, target || "auto");
          if (res.formatted && res.formatted.missing && res.formatted.missing.length) pendingDraftWarning = missingCitationMessage(res.formatted.missing);
        } else {
          return false;
        }
      } catch (eA) {
        workspace = WS.normalize(JSON.parse(snapshot));
        return false;
      }
      if (!persistWorkspace()) {
        workspace = WS.normalize(JSON.parse(snapshot));
        notifySaveFail();
        return false;
      }
      dragPayload = null;
      showDraftPanel();
      return true;
    }

    function userItemPanelHtml(id) {
      var item = itemById(id);
      if (!item) return "";
      var rels = [];
      for (var r = 0; r < workspace.relations.length; r++) {
        var rel = workspace.relations[r];
        if (rel.from !== item.id && rel.to !== item.id) continue;
        var A = itemById(rel.from), B = itemById(rel.to);
        rels.push({ rel: rel, a: A ? A.title : rel.from, b: B ? B.title : rel.to });
      }
      var html = '<p class="nut-panel-kicker">' + esc(itemTypeLabel(item.type)) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(item.title) + "</h2>" +
        '<p class="nut-panel-id">' + esc(item.id) + "</p>";
      if (item.description) html += '<p class="nut-panel-desc" dir="auto">' + esc(item.description) + "</p>";
      if (item.type === "concept" && item.conceptId) {
        html += section(t("المفهوم في القاموس", "Glossary concept", "Concept du glossaire"),
          '<p class="nut-panel-id">' + esc(item.conceptId) + "</p>" +
          cta(hrefFor(item.conceptId), t("افتح صفحة المفهوم", "Open the concept page", "Ouvrir la fiche du concept")));
      }
      html += section(t("ملاحظاتي", "My notes", "Mes notes"), notesHtml(item));
      var cites = Array.isArray(item.citations) ? item.citations : [];
      html += section(t("الاستشهادات (" + cites.length + ")", "Citations (" + cites.length + ")", "Citations (" + cites.length + ")"), citationsListHtml(cites));
      var relHtml;
      if (rels.length) {
        relHtml = '<ul class="nut-panel-list">';
        for (var k = 0; k < rels.length; k++) {
          var rr = rels[k];
          relHtml += '<li class="nut-rel-row">' +
            '<span class="nut-rel-type">' + esc(userRelLabel(rr.rel.type)) + "</span>" +
            '<span class="nut-rel-status is-' + esc(rr.rel.status) + '">' + esc(userStatusLabel(rr.rel.status)) + "</span>" +
            '<button type="button" class="nut-mini-btn" data-ws-act="delete-relation" data-id="' + esc(rr.rel.id) + '" aria-label="' + esc(t("حذف العلاقة", "Delete relation", "Supprimer la relation")) + '" title="' + esc(t("حذف العلاقة", "Delete relation", "Supprimer la relation")) + '">×</button>' +
            '<span class="nut-rel-names" dir="auto">' + esc(rr.a + " ↔ " + rr.b) + "</span>" +
            "</li>";
        }
        relHtml += "</ul>";
      } else {
        relHtml = '<p class="nut-panel-muted">' + esc(t("لا علاقات بعد.", "No relations yet.", "Aucune relation pour l’instant.")) + "</p>";
      }
      html += section(t("علاقاته (" + rels.length + ")", "Relations (" + rels.length + ")", "Relations (" + rels.length + ")"), relHtml);
      if (WS && Array.isArray(workspace.groups)) {
        var memberOf = groupForItemNames(item.id);
        var gHtml = "";
        if (memberOf.length) {
          gHtml += '<ul class="nut-panel-list">';
          for (var gm = 0; gm < memberOf.length; gm++) {
            gHtml += '<li class="nut-rel-row"><span class="nut-rel-names" dir="auto">' + esc(memberOf[gm].name) + '</span><button type="button" class="nut-mini-btn" data-ws-act="group-remove" data-id="' + esc(memberOf[gm].id) + '" data-item-id="' + esc(item.id) + '" aria-label="' + esc(t("إزالة من الكوكبة", "Remove from constellation", "Retirer de la constellation")) + '" title="' + esc(t("إزالة من الكوكبة", "Remove from constellation", "Retirer de la constellation")) + '">×</button></li>';
          }
          gHtml += "</ul>";
        }
        var addable = "";
        for (var ga = 0; ga < workspace.groups.length; ga++) {
          if (workspace.groups[ga].itemIds.indexOf(item.id) < 0) addable += '<option value="' + esc(workspace.groups[ga].id) + '" dir="auto">' + esc(workspace.groups[ga].name) + "</option>";
        }
        if (addable) {
          gHtml += '<div class="nut-inline-bar"><select id="nut-item-group-select" aria-label="' + esc(t("الكوكبات", "Constellations", "Constellations")) + '">' + addable + '</select><button type="button" class="nut-btn nut-btn-small" data-ws-act="item-add-group" data-item-id="' + esc(item.id) + '">' + esc(t("أضف إلى كوكبة", "Add to constellation", "Ajouter à une constellation")) + "</button></div>";
        } else if (!workspace.groups.length) {
          gHtml += '<p class="nut-panel-muted">' + esc(t("أنشئ كوكبة من المساحة ثم أضف العنصر إليها.", "Create a constellation from the workspace, then add the item to it.", "Créez une constellation depuis l’espace, puis ajoutez l’élément.")) + "</p>";
        }
        if (gHtml) html += section(t("الكوكبات", "Constellations", "Constellations"), gHtml);
      }
      html += '<div class="nut-actions">' +
        '<button type="button" class="nut-btn" data-ws-act="item-to-draft" data-id="' + esc(item.id) + '">' + esc(t("أضف إلى المسودة", "Add to draft", "Ajouter au brouillon")) + "</button>" +
        '<button type="button" class="nut-btn" data-ws-act="edit" data-id="' + esc(item.id) + '">' + esc(t("تعديل", "Edit", "Modifier")) + "</button>" +
        '<button type="button" class="nut-btn" data-ws-act="add-relation" data-id="' + esc(item.id) + '">' + esc(t("إضافة علاقة", "Add relation", "Ajouter une relation")) + "</button>" +
        '<button type="button" class="nut-btn nut-btn-danger" data-ws-act="delete" data-id="' + esc(item.id) + '">' + esc(t("حذف", "Delete", "Supprimer")) + "</button>" +
        "</div>";
      return html;
    }

    function userRelationPanelHtml(id) {
      if (!workspace) return "";
      var rel = null;
      for (var i = 0; i < workspace.relations.length; i++) if (workspace.relations[i].id === id) { rel = workspace.relations[i]; break; }
      if (!rel) return "";
      var A = itemById(rel.from), B = itemById(rel.to);
      var aName = A ? A.title : rel.from, bName = B ? B.title : rel.to;
      return '<p class="nut-panel-kicker">' + esc(t("علاقة", "Relation", "Relation") + " · " + userRelLabel(rel.type)) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(aName + " ↔ " + bName) + "</h2>" +
        '<p class="nut-panel-id">' + esc(rel.id) + "</p>" +
        '<p><span class="nut-rel-status is-' + esc(rel.status) + '">' + esc(userStatusLabel(rel.status)) + "</span></p>" +
        '<div class="nut-actions">' +
        '<button type="button" class="nut-btn nut-btn-danger" data-ws-act="delete-relation" data-id="' + esc(rel.id) + '">' + esc(t("حذف العلاقة", "Delete relation", "Supprimer la relation")) + "</button>" +
        "</div>";
    }

    function itemFormHtml(item) {
      if (!WS || !workspace) return "";
      var editing = !!item;
      var type = editing ? item.type : "concept";
      var title = editing ? item.title : "";
      var desc = editing ? item.description : "";
      var code = editing && item.conceptId ? item.conceptId : "";
      var opt = "";
      for (var i = 0; i < WS.ITEM_TYPES.length; i++) {
        var ty = WS.ITEM_TYPES[i];
        opt += '<option value="' + esc(ty) + '"' + (ty === type ? " selected" : "") + ">" + esc(itemTypeLabel(ty)) + "</option>";
      }
      return '<p class="nut-panel-kicker">' + esc(editing ? t("تعديل عنصر", "Edit item", "Modifier l’élément") : t("عنصر جديد", "New item", "Nouvel élément")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(editing ? item.title : t("أضف إلى السماء", "Add to the sky", "Ajouter au ciel")) + "</h2>" +
        '<form class="nut-form" id="nut-item-form" data-form="item" data-item-id="' + esc(editing ? item.id : "") + '">' +
        "<label>" + esc(t("النوع", "Type", "Type")) + '<select id="nut-item-type" name="type">' + opt + "</select></label>" +
        "<label>" + esc(t("العنوان", "Title", "Titre")) + '<input id="nut-item-title" name="title" type="text" maxlength="160" required autocomplete="off" value="' + esc(title) + '"></label>' +
        "<label>" + esc(t("وصف قصير", "Short description", "Description courte")) + '<textarea id="nut-item-desc" name="description" rows="3" maxlength="1000">' + esc(desc) + "</textarea></label>" +
        '<div class="nut-concept-box" id="nut-concept-fields"' + (type === "concept" ? "" : " hidden") + ">" +
        "<label>" + esc(t("كود سال للمفهوم", "Concept SAL code", "Code SAL du concept")) + '<input id="nut-item-concept" name="conceptId" type="text" autocomplete="off" dir="ltr" placeholder="SAL-CON-000000" maxlength="14" value="' + esc(code) + '"></label>' +
        "<label>" + esc(t("أو ابحث في القاموس", "Or search the glossary", "Ou chercher dans le glossaire")) + '<input id="nut-concept-search" type="search" autocomplete="off" placeholder="' + esc(t("اسم المفهوم", "Concept name", "Nom du concept")) + '"></label>' +
        '<ul class="nut-concept-results" id="nut-concept-results" aria-live="polite"></ul>' +
        "</div>" +
        '<p class="nut-form-error" id="nut-item-error" role="alert"></p>' +
        '<div class="nut-form-actions">' +
        '<button type="button" class="nut-btn" data-ws-act="cancel-form">' + esc(t("إلغاء", "Cancel", "Annuler")) + "</button>" +
        '<button type="submit" class="nut-btn nut-btn-primary">' + esc(t("حفظ", "Save", "Enregistrer")) + "</button>" +
        "</div></form>";
    }

    function relationFormHtml(fromId) {
      if (!WS || !workspace) return "";
      if (!workspace.items.length) return "";
      var from = itemById(fromId) || workspace.items[0];
      if (workspace.items.length < 2) {
        return '<p class="nut-panel-kicker">' + esc(t("علاقة جديدة", "New relation", "Nouvelle relation")) + "</p>" +
          '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(from.title) + "</h2>" +
          '<p class="nut-panel-muted">' + esc(t("أضف عنصرًا آخر أولًا.", "Add another item first.", "Ajoutez d’abord un autre élément.")) + "</p>" +
          '<div class="nut-actions">' +
          '<button type="button" class="nut-btn" data-ws-act="new-item">' + esc(t("إضافة عنصر", "Add item", "Ajouter un élément")) + "</button>" +
          '<button type="button" class="nut-btn" data-ws-act="open-item" data-id="' + esc(from.id) + '">' + esc(t("رجوع", "Back", "Retour")) + "</button>" +
          "</div>";
      }
      var fromOpts = "", toOpts = "", toSel = "";
      for (var i = 0; i < workspace.items.length; i++) {
        var it = workspace.items[i];
        fromOpts += '<option value="' + esc(it.id) + '"' + (it.id === from.id ? " selected" : "") + ">" + esc(it.title) + "</option>";
        if (it.id === from.id) continue;
        var selAttr = !toSel ? " selected" : "";
        if (selAttr) toSel = it.id;
        toOpts += '<option value="' + esc(it.id) + '"' + selAttr + ">" + esc(it.title) + "</option>";
      }
      var typeOpts = "", statusOpts = "";
      for (i = 0; i < WS.REL_TYPES.length; i++) {
        var rt = WS.REL_TYPES[i];
        typeOpts += '<option value="' + esc(rt) + '">' + esc(userRelLabel(rt)) + "</option>";
      }
      for (i = 0; i < WS.REL_STATUSES.length; i++) {
        var stt = WS.REL_STATUSES[i];
        statusOpts += '<option value="' + esc(stt) + '"' + (stt === "documented" ? " selected" : "") + ">" + esc(userStatusLabel(stt)) + "</option>";
      }
      return '<p class="nut-panel-kicker">' + esc(t("علاقة جديدة", "New relation", "Nouvelle relation")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(from.title) + "</h2>" +
        '<form class="nut-form" id="nut-relation-form" data-form="relation" data-item-id="' + esc(from.id) + '">' +
        "<label>" + esc(t("من", "From", "De")) + '<select id="nut-rel-from">' + fromOpts + "</select></label>" +
        "<label>" + esc(t("إلى", "To", "Vers")) + '<select id="nut-rel-to">' + toOpts + "</select></label>" +
        "<label>" + esc(t("نوع العلاقة", "Relation type", "Type de relation")) + '<select id="nut-rel-type">' + typeOpts + "</select></label>" +
        "<label>" + esc(t("الحالة", "Status", "Statut")) + '<select id="nut-rel-status">' + statusOpts + "</select></label>" +
        '<p class="nut-form-error" id="nut-relation-error" role="alert"></p>' +
        '<div class="nut-form-actions">' +
        '<button type="button" class="nut-btn" data-ws-act="cancel-form">' + esc(t("إلغاء", "Cancel", "Annuler")) + "</button>" +
        '<button type="submit" class="nut-btn nut-btn-primary">' + esc(t("حفظ العلاقة", "Save relation", "Enregistrer la relation")) + "</button>" +
        "</div></form>";
    }

    function groupPanelHtml(id) {
      if (!WS || !workspace) return "";
      var grp = WS.findGroup(workspace, id);
      if (!grp) return "";
      var members = [], memberIds = {}, inAny = false;
      for (var i = 0; i < grp.itemIds.length; i++) {
        var it = itemById(grp.itemIds[i]);
        if (it) { members.push(it); memberIds[it.id] = true; }
      }
      var memberHtml;
      if (members.length) {
        memberHtml = '<ul class="nut-panel-list">';
        for (var m = 0; m < members.length; m++) {
          memberHtml += '<li class="nut-rel-row"><span class="nut-rel-type">' + esc(itemTypeLabel(members[m].type)) + '</span><button type="button" class="nut-btn nut-btn-small" data-ws-act="open-item" data-id="' + esc(members[m].id) + '" dir="auto">' + esc(members[m].title) + '</button><button type="button" class="nut-mini-btn" data-ws-act="group-remove" data-id="' + esc(grp.id) + '" data-item-id="' + esc(members[m].id) + '" aria-label="' + esc(t("إزالة من الكوكبة", "Remove from constellation", "Retirer de la constellation")) + '" title="' + esc(t("إزالة من الكوكبة", "Remove from constellation", "Retirer de la constellation")) + '">×</button></li>';
        }
        memberHtml += "</ul>";
      } else {
        memberHtml = '<p class="nut-panel-muted">' + esc(t("لا عناصر بعد. أضف نجومك إلى هذه الكوكبة.", "No items yet. Add your stars to this constellation.", "Aucun élément. Ajoutez vos étoiles à cette constellation.")) + "</p>";
      }
      var opts = "";
      for (var u = 0; u < workspace.items.length; u++) {
        if (memberIds[workspace.items[u].id]) continue;
        opts += '<option value="' + esc(workspace.items[u].id) + '" dir="auto">' + esc(workspace.items[u].title) + "</option>";
      }
      var addForm = opts ? '<form class="nut-form" data-form="group-member" data-id="' + esc(grp.id) + '">' +
        "<label>" + esc(t("أضف عنصرًا من السماء", "Add a sky item", "Ajouter un élément du ciel")) + '<select id="nut-group-item-select">' + opts + "</select></label>" +
        '<div class="nut-form-actions"><button type="submit" class="nut-btn nut-btn-small">' + esc(t("أضف إلى الكوكبة", "Add to constellation", "Ajouter à la constellation")) + "</button></div></form>" : "";
      return '<p class="nut-panel-kicker">' + esc(t("كوكبة", "Constellation", "Constellation")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(grp.name) + "</h2>" +
        '<p class="nut-panel-id">' + esc(grp.id) + "</p>" +
        '<form class="nut-form" data-form="group-rename" data-id="' + esc(grp.id) + '">' +
        "<label>" + esc(t("اسم الكوكبة", "Constellation name", "Nom de la constellation")) + '<input id="nut-group-rename" type="text" maxlength="80" autocomplete="off" value="' + esc(grp.name) + '"></label>' +
        '<p class="nut-form-error" id="nut-group-rename-error" role="alert"></p>' +
        '<div class="nut-form-actions"><button type="submit" class="nut-btn nut-btn-small">' + esc(t("حفظ الاسم", "Save name", "Enregistrer le nom")) + "</button></div></form>" +
        section(t("أعضاؤها (" + members.length + ")", "Members (" + members.length + ")", "Membres (" + members.length + ")"), memberHtml) +
        addForm +
        '<div class="nut-actions">' +
        '<button type="button" class="nut-btn" data-ws-act="ws-open">' + esc(t("المساحة", "Workspace", "Espace")) + "</button>" +
        '<button type="button" class="nut-btn nut-btn-danger" data-ws-act="delete-group" data-id="' + esc(grp.id) + '">' + esc(t("حذف الكوكبة", "Delete constellation", "Supprimer la constellation")) + "</button>" +
        "</div>";
    }
    function showGroupPanel(id) {
      if (!WS || !workspace) return;
      var grp = WS.findGroup(workspace, id);
      if (!grp) { closePanel(); return; }
      showPanel(groupPanelHtml(id), { kind: "group", id: id });
    }

    function workspaceFormHtml() {
      var project = (workspace && workspace.project) || { name: "", description: "" };
      var groups = (workspace && Array.isArray(workspace.groups)) ? workspace.groups : [];
      var groupsHtml = '<section class="nut-panel-section"><h3>' + esc(t("كوكباتي (" + groups.length + ")", "My constellations (" + groups.length + ")", "Mes constellations (" + groups.length + ")")) + "</h3>";
      if (groups.length) {
        groupsHtml += '<ul class="nut-panel-list">';
        for (var gi = 0; gi < groups.length; gi++) {
          groupsHtml += '<li class="nut-rel-row"><span class="nut-rel-names" dir="auto">' + esc(groups[gi].name) + " (" + groups[gi].itemIds.length + ')</span><button type="button" class="nut-btn nut-btn-small" data-ws-act="open-group" data-id="' + esc(groups[gi].id) + '">' + esc(t("فتح", "Open", "Ouvrir")) + "</button></li>";
        }
        groupsHtml += "</ul>";
      } else {
        groupsHtml += '<p class="nut-panel-muted">' + esc(t("اجمع نجومك في كوكبة باسم خاص بك.", "Group your stars into a constellation of your own.", "Regroupez vos étoiles dans une constellation à vous.")) + "</p>";
      }
      groupsHtml += '<form class="nut-form" id="nut-group-form" data-form="group-add">' +
        "<label>" + esc(t("كوكبة جديدة: الاسم", "New constellation: name", "Nouvelle constellation : nom")) + '<input id="nut-group-name" type="text" maxlength="80" autocomplete="off" placeholder="' + esc(t("مثال: نظرية الاسترجاع", "e.g. Retrieval theory", "ex. Théorie de la recherche")) + '"></label>' +
        '<p class="nut-form-error" id="nut-group-error" role="alert"></p>' +
        '<div class="nut-form-actions"><button type="submit" class="nut-btn nut-btn-small">' + esc(t("إضافة كوكبة", "Add constellation", "Ajouter une constellation")) + "</button></div></form></section>";
      var wsItems = (workspace && Array.isArray(workspace.items)) ? workspace.items : [];
      var itemsHtml = '<section class="nut-panel-section"><h3>' + esc(t("عناصر السماء (" + wsItems.length + ")", "Sky items (" + wsItems.length + ")", "Éléments du ciel (" + wsItems.length + ")")) + "</h3>";
      if (wsItems.length) {
        itemsHtml += '<ul class="nut-panel-list">';
        for (var wi = 0; wi < wsItems.length; wi++) {
          var witem = wsItems[wi];
          itemsHtml += '<li class="nut-rel-row"><button type="button" class="nut-term nut-drag-item" draggable="true" data-drag-item-id="' + esc(witem.id) + '" data-ws-act="open-item" data-id="' + esc(witem.id) + '" dir="auto"><span class="nut-term-name">' + esc(witem.title) + '</span><span class="nut-find-kind">' + esc(itemTypeLabel(witem.type)) + "</span></button></li>";
        }
        itemsHtml += "</ul>";
      } else {
        itemsHtml += '<p class="nut-panel-muted">' + esc(t("أضف نجومًا من لوحة المصطلحات.", "Add stars from the terms panel.", "Ajoutez des étoiles depuis le panneau des termes.")) + "</p>";
      }
      itemsHtml += '<p class="nut-side-hint">' + esc(t("اسحب أي عنصر إلى المسودة أو داخل محور منها لإضافته.", "Drag any item onto the draft or into one of its sections to add it.", "Glissez un élément sur le brouillon ou dans une de ses sections pour l’ajouter.")) + "</p></section>";
      return wsTabsHtml("ws") +
        '<p class="nut-panel-kicker">' + esc(t("مساحة العمل", "Workspace", "Espace de travail")) + "</p>" +
        '<h2 id="nut-panel-title" class="nut-panel-title" dir="auto">' + esc(project.name || t("نوت", "Nut", "Nut")) + "</h2>" +
        accountSyncLine() +
        '<form class="nut-form" id="nut-workspace-form" data-form="workspace">' +
        "<label>" + esc(t("اسم مساحة العمل", "Workspace name", "Nom de l’espace")) + '<input id="nut-ws-name" type="text" maxlength="120" autocomplete="off" value="' + esc(project.name) + '"></label>' +
        "<label>" + esc(t("الوصف", "Description", "Description")) + '<textarea id="nut-ws-desc" rows="3" maxlength="500">' + esc(project.description) + "</textarea></label>" +
        '<p class="nut-form-error" id="nut-workspace-error" role="alert"></p>' +
        '<p class="nut-form-ok" id="nut-workspace-ok" role="status" hidden></p>' +
        '<div class="nut-form-actions">' +
        '<button type="button" class="nut-btn" data-ws-act="cancel-form">' + esc(t("إغلاق", "Close", "Fermer")) + "</button>" +
        '<button type="submit" class="nut-btn nut-btn-primary">' + esc(t("حفظ", "Save", "Enregistrer")) + "</button>" +
        "</div></form>" + itemsHtml + groupsHtml + exportSectionHtml();
    }

    function panelHtml(hit) {
      if (!hit) return "";
      if (hit.kind === "star") return starPanelHtml(hit.con, hit.star);
      if (hit.kind === "con") return conPanelHtml(hit.con);
      if (hit.kind === "edge") return edgePanelHtml(hit.con, hit.edge);
      if (hit.kind === "zodiac") return zodiacPanelHtml(hit.z);
      if (hit.kind === "named") return namedPanelHtml(hit.named);
      if (hit.kind === "user") return userItemPanelHtml(hit.id);
      if (hit.kind === "user-rel") return userRelationPanelHtml(hit.id);
      if (hit.kind === "group") return groupPanelHtml(hit.id);
      return "";
    }

    function openPanel(hit) {
      if (!panel || !panelBody) return;
      flushAutosave(true);
      citationReturn = null;
      var html = panelHtml(hit);
      if (!html) return;
      selected = hit;
      panelBody.innerHTML = html;
      panel.hidden = false;
      panel.scrollTop = 0;
      requestDraw();
    }
    function closePanel() {
      if (!panel || panel.hidden) return;
      flushAutosave(true);
      citationReturn = null;
      panel.hidden = true;
      if (panelBody) panelBody.innerHTML = "";
      selected = null;
      conceptSearchSeq++;
      requestDraw();
    }
    function showPanel(html, sel) {
      if (!panel || !panelBody || !html) return;
      flushAutosave(true);
      conceptSearchSeq++;
      selected = sel || null;
      panelBody.innerHTML = html;
      panel.hidden = false;
      panel.scrollTop = 0;
      requestDraw();
    }
    function showUserItem(id) {
      if (!itemById(id)) { closePanel(); return; }
      showPanel(userItemPanelHtml(id), { kind: "user", id: id });
    }
    function showItemForm(id) {
      if (!WS || !workspace) return;
      var item = id ? itemById(id) : null;
      if (id && !item) return;
      showPanel(itemFormHtml(item), item ? { kind: "user", id: item.id } : null);
    }
    function showRelationForm(fromId) {
      if (!WS || !workspace) return;
      showPanel(relationFormHtml(fromId), null);
    }
    function showWorkspace() {
      if (!WS || !workspace) return;
      showPanel(workspaceFormHtml(), null);
    }
    function setFormError(elId, msg) {
      var el = document.getElementById(elId);
      if (el) el.textContent = msg;
    }
    function notifySaveFail() {
      try { window.alert(wsErrorText("save_failed")); } catch (e) {}
    }
    if (userAddBtn) userAddBtn.addEventListener("click", function (ev) { ev.preventDefault(); showItemForm(null); });
    if (userWsBtn) userWsBtn.addEventListener("click", function (ev) { ev.preventDefault(); showWorkspace(); });
    if (panelBody) panelBody.addEventListener("click", function (ev) {
      var target = ev.target;
      var el = target && target.closest ? target.closest("[data-ws-act]") : null;
      if (!el || !panelBody.contains(el)) return;
      var act = el.getAttribute("data-ws-act");
      var id = el.getAttribute("data-id") || "";
      if (act === "pick-concept") {
        var code = el.getAttribute("data-code") || "";
        var ctitle = el.getAttribute("data-title") || "";
        var codeInput = document.getElementById("nut-item-concept");
        var titleInput = document.getElementById("nut-item-title");
        if (codeInput) codeInput.value = code;
        if (titleInput && !titleInput.value.trim() && ctitle) titleInput.value = ctitle;
        var results = document.getElementById("nut-concept-results");
        if (results) results.innerHTML = "";
        var searchInput = document.getElementById("nut-concept-search");
        if (searchInput) searchInput.value = "";
        return;
      }
      ev.preventDefault();
      if (!WS || !workspace) return;
      if (act === "ws-open") { showWorkspace(); return; }
      if (act === "draft-open") { showDraftPanel(); return; }
      if (act === "show-mindmap") { showMindMap(); return; }
      if (act === "export-json") {
        var jsonText = WS.exportJson(workspace);
        if (downloadFile(exportName("json"), jsonText, "application/json;charset=utf-8")) exportStatus = t("نُزّل ملف JSON: يعيد السماء والمسودة كما هما.", "JSON file downloaded: it restores the sky and draft as they are.", "Fichier JSON téléchargé : il restaure le ciel et le brouillon tels quels.");
        else exportStatus = t("تعذّر بدء التنزيل.", "Could not start the download.", "Impossible de lancer le téléchargement.");
        updateExportStatus();
        return;
      }
      if (act === "export-md") {
        var mdText = WS.exportMarkdown(workspace, lang);
        if (downloadFile(exportName("md"), mdText, "text/markdown;charset=utf-8")) exportStatus = t("نُزّل ملخص Markdown للمسودة.", "Markdown summary of the draft downloaded.", "Résumé Markdown du brouillon téléchargé.");
        else exportStatus = t("تعذّر بدء التنزيل.", "Could not start the download.", "Impossible de lancer le téléchargement.");
        updateExportStatus();
        return;
      }
      if (act === "export-png") { exportSkyPng(); return; }
      if (act === "question-build") {
        var qbErr = document.getElementById("nut-qb-error");
        if (qbErr) qbErr.textContent = "";
        try {
          qbState.text = WS.buildResearchQuestion({ topic: qbState.topic, place: qbState.place, angle: qbState.angle, time: qbState.time }, lang);
          var qbOut = document.getElementById("nut-qb-text");
          if (qbOut) qbOut.value = qbState.text;
        } catch (eQb) {
          if (qbErr) qbErr.textContent = t("اكتب الموضوع أولًا.", "Write the topic first.", "Écrivez d’abord le sujet.");
        }
        return;
      }
      if (act === "question-apply") {
        var qbTa = document.getElementById("nut-qb-text");
        var qbVal = String(qbTa ? qbTa.value : qbState.text).trim();
        if (!qbVal) {
          var qbErr2 = document.getElementById("nut-qb-error");
          if (qbErr2) qbErr2.textContent = t("السؤال فارغ.", "The question is empty.", "La question est vide.");
          return;
        }
        qbState.text = qbVal;
        WS.setResearch(workspace, { question: qbVal });
        persistWorkspace();
        showDraftPanel();
        return;
      }
      if (act === "matrix-delete") { WS.deleteMatrixRow(workspace, id); persistWorkspace(); showDraftPanel(); return; }
      if (act === "ai-suggest") { runHypatia("suggest"); return; }
      if (act === "ai-outline") { runHypatia("outline"); return; }
      if (act === "ai-reject") { aiState.suggestions = aiState.suggestions.filter(function (s) { return s.id !== id; }); showDraftPanel(); return; }
      if (act === "ai-accept") { acceptAiSuggestion(id); return; }
      if (act === "delete-section") { WS.deleteResearchSection(workspace, id); persistWorkspace(); showDraftPanel(); return; }
      if (act === "delete-idea") { WS.deleteResearchIdea(workspace, id); persistWorkspace(); showDraftPanel(); return; }
      if (act === "delete-citation") { WS.removeDraftCitation(workspace, id); persistWorkspace(); showDraftPanel(); return; }
      if (act === "concept-to-draft") {
        var cidD = el.getAttribute("data-concept-id") || "";
        var ctitleD = el.getAttribute("data-title") || "";
        try { WS.addConceptToDraft(workspace, cidD, ctitleD, "auto"); } catch (eCd) {}
        persistWorkspace();
        showDraftPanel();
        return;
      }
      if (act === "item-to-draft") {
        var dit = itemById(id);
        if (!dit) return;
        try { WS.addItemToDraft(workspace, dit, "auto"); } catch (eIt) {}
        persistWorkspace();
        showDraftPanel();
        return;
      }
      if (act === "open-group") { showGroupPanel(id); return; }
      if (act === "delete-group") {
        var grpDel = WS.findGroup(workspace, id);
        if (!grpDel) { closePanel(); return; }
        var msgG = t("حذف كوكبة «" + grpDel.name + "»؟ العناصر تبقى في السماء.", "Delete the constellation “" + grpDel.name + "”? The items stay on the sky.", "Supprimer la constellation « " + grpDel.name + " » ? Les éléments restent dans le ciel.");
        var okG = false;
        try { okG = window.confirm(msgG); } catch (eGc) { okG = false; }
        if (!okG) return;
        WS.deleteGroup(workspace, id);
        persistWorkspace();
        showWorkspace();
        requestDraw();
        return;
      }
      if (act === "group-remove") {
        var gItemId = el.getAttribute("data-item-id") || "";
        WS.removeGroupItem(workspace, id, gItemId);
        persistWorkspace();
        if (selected && selected.kind === "user" && selected.id === gItemId && itemById(gItemId)) showUserItem(gItemId);
        else showGroupPanel(id);
        requestDraw();
        return;
      }
      if (act === "item-add-group") {
        var gSel = document.getElementById("nut-item-group-select");
        if (gSel && gSel.value) {
          try { WS.addGroupItem(workspace, gSel.value, id); } catch (eGa) {}
          persistWorkspace();
        }
        if (itemById(id)) showUserItem(id);
        requestDraw();
        return;
      }
      if (act === "insert-citation") { startCitationPicker(el); return; }
      if (act === "cite-cancel") {
        var cr = citationReturn;
        citationReturn = null;
        if (cr && cr.kind === "draft") showDraftPanel();
        else if (cr && itemById(cr.itemId)) showUserItem(cr.itemId);
        else closePanel();
        return;
      }
      if (act === "cite-pick") {
        var sid = el.getAttribute("data-source-id") || "";
        var src = null;
        if (sourcesCache) {
          for (var si = 0; si < sourcesCache.length; si++) {
            if (sourcesCache[si].public_id === sid) { src = sourcesCache[si]; break; }
          }
        }
        if (src) insertCitationFor(src);
        return;
      }
      if (act === "edit") { showItemForm(id); return; }
      if (act === "new-item") { showItemForm(null); return; }
      if (act === "open-item") { showUserItem(id); return; }
      if (act === "add-relation") { showRelationForm(id); return; }
      if (act === "cancel-form") {
        var form = el.closest("form");
        var backId = form ? form.getAttribute("data-item-id") : "";
        if (backId && itemById(backId)) showUserItem(backId);
        else closePanel();
        return;
      }
      if (act === "delete") {
        var item = itemById(id);
        if (!item) { closePanel(); return; }
        var msg = t("حذف «" + item.title + "» وكل علاقاته؟", "Delete “" + item.title + "” and all its relations?", "Supprimer « " + item.title + " » et toutes ses relations ?");
        var ok = false;
        try { ok = window.confirm(msg); } catch (eC) { ok = false; }
        if (!ok) return;
        var snapshot = JSON.stringify(workspace);
        try { WS.deleteItem(workspace, id); } catch (eD) { return; }
        if (!persistWorkspace()) {
          workspace = WS.normalize(JSON.parse(snapshot));
          notifySaveFail();
          showUserItem(id);
          return;
        }
        closePanel();
        return;
      }
      if (act === "delete-relation") {
        var sel = selected;
        var relSnap = JSON.stringify(workspace);
        WS.deleteRelation(workspace, id);
        if (!persistWorkspace()) {
          workspace = WS.normalize(JSON.parse(relSnap));
          notifySaveFail();
        }
        if (sel && sel.kind === "user" && itemById(sel.id)) showUserItem(sel.id);
        else closePanel();
        return;
      }
    });
    if (panelBody) panelBody.addEventListener("toggle", function (ev) {
      var el = ev.target;
      if (!el || !el.id) return;
      if (el.id === "nut-tools-qb") toolsOpen.qb = !!el.open;
      else if (el.id === "nut-tools-matrix") toolsOpen.matrix = !!el.open;
    }, true);
    if (panelBody) panelBody.addEventListener("change", function (ev) {
      var el = ev.target;
      if (!el) return;
      if (el.id === "nut-import-file") {
        var file = el.files && el.files[0];
        if (!file || !WS || !workspace || !window.FileReader) return;
        var reader = new window.FileReader();
        reader.onload = function () {
          var imported = null;
          try {
            imported = WS.importJson(String(reader.result || ""));
          } catch (eImp) {
            exportStatus = t("ملف غير صالح: اختر ملف JSON صادرًا من نوت.", "Invalid file: choose a JSON file exported from Nut.", "Fichier invalide : choisissez un JSON exporté depuis Nut.");
            updateExportStatus();
            el.value = "";
            return;
          }
          var hasData = !!(workspace && (wsHasContent(workspace) || (workspace.items && workspace.items.length) || (workspace.relations && workspace.relations.length)));
          if (hasData) {
            var okImp = false;
            try { okImp = window.confirm(t("الاستيراد سيستبدل السماء والمسودة الحالية. متابعة؟", "Importing will replace the current sky and draft. Continue?", "L’import remplacera le ciel et le brouillon actuels. Continuer ?")); } catch (eIq) { okImp = false; }
            if (!okImp) { el.value = ""; return; }
          }
          workspace = imported;
          persistWorkspace();
          exportStatus = t("تم الاستيراد: " + workspace.items.length + " عنصرًا و" + workspace.relations.length + " علاقة.", "Imported: " + workspace.items.length + " items and " + workspace.relations.length + " relations.", "Importé : " + workspace.items.length + " éléments et " + workspace.relations.length + " relations.");
          showWorkspace();
          requestDraw();
          renderTermsList();
        };
        reader.readAsText(file);
        return;
      }
      if (el.id === "nut-item-type") {
        var box = document.getElementById("nut-concept-fields");
        if (box) box.hidden = el.value !== "concept";
      } else if (el.id === "nut-rel-from" && workspace) {
        var toEl = document.getElementById("nut-rel-to");
        if (toEl && toEl.value === el.value) {
          for (var i = 0; i < workspace.items.length; i++) {
            if (workspace.items[i].id !== el.value) { toEl.value = workspace.items[i].id; break; }
          }
        }
      }
    });
    if (panelBody) panelBody.addEventListener("input", function (ev) {
      var el = ev.target;
      if (!el) return;
      if (el.id === "nut-item-notes") {
        if (!WS || !workspace) return;
        try { WS.setItemNotes(workspace, el.getAttribute("data-item-id") || "", el.value); } catch (eN) { return; }
        var preview = document.getElementById("nut-item-notes-preview");
        if (preview) {
          var md = WS.renderMarkdown(el.value);
          preview.innerHTML = md;
          preview.hidden = !md;
        }
        scheduleAutosave();
        return;
      }
      if (el.id === "nut-draft-text") {
        if (!WS || !workspace) return;
        WS.setDraft(workspace, { text: el.value });
        updateDraftCount();
        scheduleAutosave();
        return;
      }
      if (el.id === "nut-draft-name") {
        if (!WS || !workspace) return;
        WS.setResearch(workspace, { title: el.value });
        WS.setDraft(workspace, { name: el.value });
        scheduleAutosave();
        return;
      }
      if (el.id === "nut-qb-topic" || el.id === "nut-qb-place" || el.id === "nut-qb-angle" || el.id === "nut-qb-time") {
        if (el.id === "nut-qb-topic") qbState.topic = el.value;
        else if (el.id === "nut-qb-place") qbState.place = el.value;
        else if (el.id === "nut-qb-angle") qbState.angle = el.value;
        else qbState.time = el.value;
        return;
      }
      if (el.id === "nut-qb-text") { qbState.text = el.value; return; }
      if (el.classList && el.classList.contains("nut-matrix-input")) {
        if (!WS || !workspace) return;
        try { WS.updateMatrixRow(workspace, el.getAttribute("data-matrix-id") || "", { [el.getAttribute("data-matrix-field") || "note"]: el.value }); } catch (eMx) { return; }
        scheduleAutosave();
        return;
      }
      if (el.id === "nut-research-question" || el.id === "nut-research-intro" || el.id === "nut-research-conclusion") {
        if (!WS || !workspace) return;
        WS.setResearch(workspace, el.id === "nut-research-question" ? { question: el.value } : el.id === "nut-research-intro" ? { intro: el.value } : { conclusion: el.value });
        updateDraftCount();
        scheduleAutosave();
        return;
      }
      if (el.classList && (el.classList.contains("nut-section-heading") || el.classList.contains("nut-section-body"))) {
        if (!WS || !workspace) return;
        var secId = el.getAttribute("data-section-id") || "";
        try {
          if (el.classList.contains("nut-section-heading")) { if (el.value.trim()) WS.updateResearchSection(workspace, secId, { heading: el.value }); }
          else WS.updateResearchSection(workspace, secId, { body: el.value });
        } catch (eSec) { return; }
        updateDraftCount();
        scheduleAutosave();
        return;
      }
      if (el.id === "nut-cite-search") {
        var warn = document.getElementById("nut-cite-warning");
        if (warn) warn.textContent = "";
        renderCitationList();
        return;
      }
      if (el.id !== "nut-concept-search") return;
      var q = String(el.value || "").trim();
      var results = document.getElementById("nut-concept-results");
      if (!results) return;
      if (conceptSearchTimer) { window.clearTimeout(conceptSearchTimer); conceptSearchTimer = 0; }
      var seq = ++conceptSearchSeq;
      if (q.length < 2) { results.innerHTML = ""; return; }
      results.innerHTML = '<li class="nut-panel-muted">' + esc(t("جارٍ البحث…", "Searching…", "Recherche…")) + "</li>";
      conceptSearchTimer = window.setTimeout(function () {
        conceptSearchTimer = 0;
        if (!WS || seq !== conceptSearchSeq) return;
        if (!window.fetch) { results.innerHTML = ""; return; }
        window.fetch("/api/search?q=" + encodeURIComponent(q) + "&lang=" + lang, { headers: { accept: "application/json" } })
          .then(function (res) { if (!res.ok) throw new Error("http"); return res.json(); })
          .then(function (data) {
            if (seq !== conceptSearchSeq) return;
            var items = (data && Array.isArray(data.items)) ? data.items : [];
            var seen = {}, html = "", count = 0;
            for (var i = 0; i < items.length && count < 6; i++) {
              var it = items[i];
              var code = it && it.public_id ? String(it.public_id) : "";
              if (!WS.CONCEPT_RE.test(code) || seen[code]) continue;
              seen[code] = true;
              var label = it.page_title || it.matched || code;
              html += '<li><button type="button" class="nut-concept-option" data-ws-act="pick-concept" data-code="' + esc(code) + '" data-title="' + esc(label) + '" dir="auto"><span>' + esc(label) + '</span> <code dir="ltr">' + esc(code) + "</code></button></li>";
              count++;
            }
            results.innerHTML = count ? html : '<li class="nut-panel-muted">' + esc(t("لا نتائج.", "No results.", "Aucun résultat.")) + "</li>";
          })
          .catch(function () {
            if (seq !== conceptSearchSeq) return;
            results.innerHTML = '<li class="nut-panel-muted">' + esc(t("تعذّر البحث.", "Search failed.", "Échec de la recherche.")) + "</li>";
          });
      }, 260);
    });
    if (panelBody) panelBody.addEventListener("submit", function (ev) {
      var form = ev.target;
      if (!form || !form.getAttribute) return;
      var kind = form.getAttribute("data-form");
      if (!kind || !WS || !workspace) return;
      ev.preventDefault();
      if (kind === "item") {
        var typeEl = form.querySelector("#nut-item-type");
        var titleEl = form.querySelector("#nut-item-title");
        var descEl = form.querySelector("#nut-item-desc");
        var codeEl = form.querySelector("#nut-item-concept");
        var itemId = form.getAttribute("data-item-id") || "";
        var payload = {
          type: typeEl ? typeEl.value : "",
          title: titleEl ? titleEl.value : "",
          description: descEl ? descEl.value : "",
          conceptId: codeEl ? codeEl.value : ""
        };
        var snapshotItem = JSON.stringify(workspace);
        var savedItem;
        try {
          savedItem = itemId ? WS.updateItem(workspace, itemId, payload) : WS.addItem(workspace, payload);
        } catch (err) {
          setFormError("nut-item-error", wsErrorText(err && err.message));
          return;
        }
        if (!persistWorkspace()) {
          workspace = WS.normalize(JSON.parse(snapshotItem));
          setFormError("nut-item-error", wsErrorText("save_failed"));
          return;
        }
        showUserItem(savedItem.id);
        return;
      }
      if (kind === "relation") {
        var fromEl = form.querySelector("#nut-rel-from");
        var toEl2 = form.querySelector("#nut-rel-to");
        var typeEl2 = form.querySelector("#nut-rel-type");
        var statusEl2 = form.querySelector("#nut-rel-status");
        var backId2 = form.getAttribute("data-item-id") || (fromEl ? fromEl.value : "");
        var payloadR = {
          from: fromEl ? fromEl.value : "",
          to: toEl2 ? toEl2.value : "",
          type: typeEl2 ? typeEl2.value : "",
          status: statusEl2 ? statusEl2.value : ""
        };
        var snapshotRel = JSON.stringify(workspace);
        try {
          WS.addRelation(workspace, payloadR);
        } catch (err2) {
          setFormError("nut-relation-error", wsErrorText(err2 && err2.message));
          return;
        }
        if (!persistWorkspace()) {
          workspace = WS.normalize(JSON.parse(snapshotRel));
          setFormError("nut-relation-error", wsErrorText("save_failed"));
          return;
        }
        if (itemById(backId2)) showUserItem(backId2);
        else closePanel();
        return;
      }
      if (kind === "workspace") {
        var nameEl = form.querySelector("#nut-ws-name");
        var descEl2 = form.querySelector("#nut-ws-desc");
        var prevProject = { name: workspace.project.name, description: workspace.project.description };
        WS.setProject(workspace, nameEl ? nameEl.value : "", descEl2 ? descEl2.value : "");
        if (!persistWorkspace()) {
          WS.setProject(workspace, prevProject.name, prevProject.description);
          setFormError("nut-workspace-error", wsErrorText("save_failed"));
          return;
        }
        setFormError("nut-workspace-error", "");
        var okEl = form.querySelector("#nut-workspace-ok");
        if (okEl) { okEl.textContent = t("تم الحفظ", "Saved", "Enregistré"); okEl.hidden = false; }
        var titleW = panelBody.querySelector("#nut-panel-title");
        if (titleW) titleW.textContent = workspace.project.name || t("نوت", "Nut", "Nut");
        return;
      }
      if (kind === "group-add") {
        var nameG = form.querySelector("#nut-group-name");
        var beforeG = JSON.stringify(workspace);
        var newGrp;
        try { newGrp = WS.addGroup(workspace, nameG ? nameG.value : ""); }
        catch (errG) { setFormError("nut-group-error", wsErrorText(errG && errG.message)); return; }
        if (!persistWorkspace()) {
          workspace = WS.normalize(JSON.parse(beforeG));
          setFormError("nut-group-error", wsErrorText("save_failed"));
          return;
        }
        showGroupPanel(newGrp.id);
        return;
      }
      if (kind === "group-rename") {
        var gIdR = form.getAttribute("data-id") || "";
        var nameR = form.querySelector("#nut-group-rename");
        var beforeR = JSON.stringify(workspace);
        try { WS.renameGroup(workspace, gIdR, nameR ? nameR.value : ""); }
        catch (errR) { setFormError("nut-group-rename-error", wsErrorText(errR && errR.message)); return; }
        if (!persistWorkspace()) {
          workspace = WS.normalize(JSON.parse(beforeR));
          setFormError("nut-group-rename-error", wsErrorText("save_failed"));
          return;
        }
        showGroupPanel(gIdR);
        return;
      }
      if (kind === "matrix-add") {
        var manEl = form.querySelector("#nut-matrix-manual");
        var selEl = form.querySelector("#nut-matrix-source");
        var manual = manEl ? String(manEl.value || "").trim() : "";
        var srcId = selEl ? String(selEl.value || "") : "";
        var newRow = null;
        try {
          if (manual) newRow = WS.addMatrixRow(workspace, { source: manual });
          else if (srcId) {
            var srcRow = sourceByPublicId(srcId);
            if (!srcRow) throw new Error("matrix_row_empty");
            newRow = WS.addMatrixRowFromSource(workspace, srcRow);
          } else throw new Error("matrix_row_empty");
        } catch (errMx) {
          setFormError("nut-matrix-error", t("اختر مصدرًا أو اكتب اسمه.", "Choose a source or write its name.", "Choisissez une source ou écrivez son nom."));
          return;
        }
        if (!persistWorkspace()) {
          WS.deleteMatrixRow(workspace, newRow.id);
          setFormError("nut-matrix-error", wsErrorText("save_failed"));
          return;
        }
        showDraftPanel();
        return;
      }
      if (kind === "group-member") {
        var gIdM = form.getAttribute("data-id") || "";
        var selM = form.querySelector("#nut-group-item-select");
        if (selM && selM.value) {
          try { WS.addGroupItem(workspace, gIdM, selM.value); } catch (eGm) {}
          persistWorkspace();
        }
        showGroupPanel(gIdM);
        return;
      }
      if (kind === "section-add") {
        var hEl = form.querySelector("#nut-new-section-heading");
        try { WS.addResearchSection(workspace, hEl ? hEl.value : ""); }
        catch (eSa) { if (hEl) hEl.focus(); return; }
        persistWorkspace();
        showDraftPanel();
        return;
      }
      if (kind === "idea-add") {
        var iEl = form.querySelector("#nut-new-idea");
        try { WS.addResearchIdea(workspace, iEl ? iEl.value : "", null); }
        catch (eIa) { if (iEl) iEl.focus(); return; }
        persistWorkspace();
        showDraftPanel();
        return;
      }
    });
    if (panelBody) panelBody.addEventListener("dragstart", function (ev) {
      var el = ev.target;
      var row = el && el.closest ? el.closest("[data-drag-item-id]") : null;
      if (row) {
        dragPayload = { kind: "item", itemId: row.getAttribute("data-drag-item-id") };
      } else {
        var chip = el && el.closest ? el.closest("[data-concept-id]") : null;
        if (chip) {
          dragPayload = { kind: "concept", conceptId: chip.getAttribute("data-concept-id"), title: chip.getAttribute("data-title") || "", description: chip.getAttribute("data-desc") || "" };
        } else {
          var cite = el && el.closest ? el.closest(".nut-cite-option") : null;
          if (!cite) return;
          dragPayload = { kind: "source", sourceId: cite.getAttribute("data-source-id") };
        }
      }
      try {
        ev.dataTransfer.effectAllowed = "copy";
        ev.dataTransfer.setData("application/x-nut", JSON.stringify(dragPayload));
        ev.dataTransfer.setData("text/plain", dragPayload.conceptId || dragPayload.itemId || dragPayload.sourceId || "");
      } catch (e) {}
    });
    function clearDropHighlights() {
      if (!panelBody) return;
      var zs = panelBody.querySelectorAll(".is-drop");
      for (var i2 = 0; i2 < zs.length; i2++) zs[i2].classList.remove("is-drop");
    }
    function dropZoneFor(ev) {
      var el = ev.target;
      var zone = el && el.closest ? el.closest("[data-draft-drop]") : null;
      if (zone) return zone;
      return panelBody && panelBody.querySelector("#nut-draft-note") ? panelBody : null;
    }
    if (panelBody) panelBody.addEventListener("dragend", function () { dragPayload = null; clearDropHighlights(); });
    if (panelBody) panelBody.addEventListener("dragover", function (ev) {
      var zone = dropZoneFor(ev);
      if (!zone) return;
      if (!readDragPayload(ev)) return;
      ev.preventDefault();
      try { ev.dataTransfer.dropEffect = "copy"; } catch (e) {}
      zone.classList.add("is-drop");
    });
    if (panelBody) panelBody.addEventListener("dragleave", function (ev) {
      var zone = ev.target && ev.target.closest ? ev.target.closest("[data-draft-drop]") : null;
      if (zone) zone.classList.remove("is-drop");
    });
    if (panelBody) panelBody.addEventListener("drop", function (ev) {
      var zone = dropZoneFor(ev);
      if (!zone) return;
      var payload = readDragPayload(ev);
      if (!payload) return;
      ev.preventDefault();
      clearDropHighlights();
      var target = zone.getAttribute ? zone.getAttribute("data-draft-drop") : null;
      applyDraftPayload(payload, target || "auto");
    });
    if (panelClose) panelClose.addEventListener("click", function (ev) { ev.preventDefault(); closePanel(); });
    document.addEventListener("pointerdown", function (ev) {
      if (!panel || panel.hidden) return;
      if (panel.contains(ev.target) || ev.target === canvas) return;
      if (userAddBtn && ev.target === userAddBtn) return;
      if (userWsBtn && ev.target === userWsBtn) return;
      if (termsBtn && ev.target === termsBtn) return;
      if (side && side.contains(ev.target)) return;
      closePanel();
    }, true);
    document.addEventListener("keydown", function (ev) {
      if (!panel || panel.hidden) return;
      if (ev.key === "Escape") { closePanel(); }
    });
    window.addEventListener("storage", function (ev) {
      if (!WS || (ev && ev.key && ev.key !== WS.STORAGE_KEY)) return;
      workspace = WS.load(safeStorage());
      if (panel && !panel.hidden && selected && selected.kind === "user") {
        if (itemById(selected.id)) showUserItem(selected.id); else closePanel();
      } else if (panel && !panel.hidden && selected && selected.kind === "user-rel") {
        var exists = false;
        for (var r = 0; r < workspace.relations.length; r++) if (workspace.relations[r].id === selected.id) { exists = true; break; }
        if (exists) showPanel(userRelationPanelHtml(selected.id), selected); else closePanel();
      }
      requestDraw();
    });
    window.addEventListener("pagehide", function () { flushAutosave(true); });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flushAutosave(true);
    });

    // ---- gestures: pan / zoom / rotate ----
    var pointers = {};
    var gesture = null;
    var rotating = null;

    function pointerList() {
      var out = [];
      for (var id in pointers) if (pointers.hasOwnProperty(id)) out.push(pointers[id]);
      return out;
    }
    function beginGesture() {
      var list = pointerList();
      if (list.length >= 2) {
        var a = list[0], b = list[1];
        gesture = {
          mode: "pinch",
          dist: Math.max(1, dist(a.x, a.y, b.x, b.y)),
          ang: Math.atan2(b.y - a.y, b.x - a.x),
          cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2
        };
      } else if (list.length === 1) {
        var p = list[0];
        gesture = { mode: "pan", lx: p.x, ly: p.y, sx: p.x, sy: p.y, moved: false, t: Date.now(), id: p.id };
      } else {
        gesture = null;
      }
    }
    canvas.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
    canvas.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType === "mouse" && (ev.button === 2 || ev.shiftKey)) {
        ev.preventDefault();
        rotating = { id: ev.pointerId, lx: ev.clientX, ly: ev.clientY };
        try { canvas.setPointerCapture(ev.pointerId); } catch (e0) {}
        return;
      }
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault();
      try { canvas.setPointerCapture(ev.pointerId); } catch (e1) {}
      pointers[ev.pointerId] = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
      beginGesture();
      canvas.classList.add("is-dragging");
    });
    canvas.addEventListener("pointermove", function (ev) {
      if (rotating && rotating.id === ev.pointerId) {
        var dxr = ev.clientX - rotating.lx;
        rotating.lx = ev.clientX; rotating.ly = ev.clientY;
        target.r += dxr * 0.005;
        clampCam(target);
        requestDraw();
        return;
      }
      var p = pointers[ev.pointerId];
      if (!p) {
        if (ev.pointerType === "mouse") {
          var rect = canvas.getBoundingClientRect();
          var hov = hitTest(ev.clientX - rect.left, ev.clientY - rect.top);
          canvas.classList.toggle("is-over", !!hov);
        }
        return;
      }
      p.x = ev.clientX; p.y = ev.clientY;
      var list = pointerList();
      if (!gesture) beginGesture();
      if (!gesture) return;
      if (gesture.mode === "pan" && list.length === 1) {
        var dx = p.x - gesture.lx, dy = p.y - gesture.ly;
        gesture.lx = p.x; gesture.ly = p.y;
        if (!gesture.moved && dist(p.x, p.y, gesture.sx, gesture.sy) > 6) gesture.moved = true;
        panByScreen(dx, dy);
      } else if (gesture.mode === "pinch" && list.length >= 2) {
        var a = list[0], b = list[1];
        var cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        var d = Math.max(1, dist(a.x, a.y, b.x, b.y));
        var ang = Math.atan2(b.y - a.y, b.x - a.x);
        var rect2 = canvas.getBoundingClientRect();
        var midX = cx - rect2.left, midY = cy - rect2.top;
        var w = worldAt(midX, midY, target);
        panByScreen(cx - gesture.cx, cy - gesture.cy);
        target.z = clamp(target.z * (d / gesture.dist), minZoom(), maxZoom());
        target.r += ang - gesture.ang;
        keepWorldAt(target, w.x, w.y, midX, midY);
        clampCam(target);
        gesture.cx = cx; gesture.cy = cy; gesture.dist = d; gesture.ang = ang;
        requestDraw();
      }
    });
    function endPointer(ev) {
      if (rotating && rotating.id === ev.pointerId) { rotating = null; return; }
      var wasPanTap = gesture && gesture.mode === "pan" && pointerList().length === 1 && !gesture.moved &&
        gesture.id === ev.pointerId && Date.now() - gesture.t < 600 && ev.type === "pointerup";
      delete pointers[ev.pointerId];
      if (!pointerList().length) canvas.classList.remove("is-dragging");
      if (wasPanTap) {
        var rect = canvas.getBoundingClientRect();
        var hit = hitTest(ev.clientX - rect.left, ev.clientY - rect.top);
        if (hit) openPanel(hit);
        else closePanel();
      }
      if (pointerList().length) beginGesture(); else gesture = null;
    }
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);
    canvas.addEventListener("pointerleave", function () { canvas.classList.remove("is-over"); });

    canvas.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      if (ev.shiftKey) {
        target.r += ev.deltaY * 0.0025;
        clampCam(target);
        requestDraw();
        return;
      }
      var rect = canvas.getBoundingClientRect();
      var unit = ev.deltaMode === 1 ? 0.03 : 0.0015;
      var factor = clamp(Math.exp(-ev.deltaY * unit), 0.55, 1.8);
      zoomAt(ev.clientX - rect.left, ev.clientY - rect.top, factor);
    }, { passive: false });

    // keyboard pan/zoom/rotate + close
    canvas.addEventListener("keydown", function (ev) {
      var step = 46;
      var handled = true;
      if (ev.key === "ArrowLeft") panByScreen(step, 0);
      else if (ev.key === "ArrowRight") panByScreen(-step, 0);
      else if (ev.key === "ArrowUp") panByScreen(0, step);
      else if (ev.key === "ArrowDown") panByScreen(0, -step);
      else if (ev.key === "+" || ev.key === "=") zoomAt(W / 2, H / 2, 1.25);
      else if (ev.key === "-" || ev.key === "_") zoomAt(W / 2, H / 2, 0.8);
      else if (ev.key === "q" || ev.key === "Q") { target.r -= 0.12; clampCam(target); requestDraw(); }
      else if (ev.key === "e" || ev.key === "E") { target.r += 0.12; clampCam(target); requestDraw(); }
      else if (ev.key === "Escape") closePanel();
      else handled = false;
      if (handled) ev.preventDefault();
    });

    // ---- first-visit hint ----
    function showHintOnce() {
      if (!hint) return;
      var seen = false;
      try { seen = window.localStorage.getItem(HINT_KEY) === "1"; } catch (e2) {}
      if (seen) return;
      try { window.localStorage.setItem(HINT_KEY, "1"); } catch (e3) {}
      hint.hidden = false;
      if (reduce) hint.classList.add("is-on");
      else window.requestAnimationFrame(function () { hint.classList.add("is-on"); });
      window.setTimeout(function () {
        hint.classList.remove("is-on");
        window.setTimeout(function () { hint.hidden = true; }, reduce ? 0 : 460);
      }, 1800);
    }

    // ---- theme + resize wiring ----
    if (window.ResizeObserver && stage) {
      var ro = new ResizeObserver(function () { resize(); });
      ro.observe(stage);
    }
    window.addEventListener("resize", resize);
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { colors = cssColors(); bgBuckets = null; requestDraw(); });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }
    if (mqReduce && mqReduce.addEventListener) {
      mqReduce.addEventListener("change", function () {
        reduce = mqReduce.matches;
        if (reduce) { snapCur(); draw(); }
      });
    }

    resize();
    draw();
    showHintOnce();
    wireSidePanel();
    wireSideExtras();
    loadTerms();
    initAccountSync();
    if (side && window.innerWidth >= 960) setSideOpen(true);
  }

  function start() {
    var loading = document.getElementById("nut-map-loading");
    loadData(init, function () {
      if (loading) loading.textContent = t("تعذّر تحميل بيانات السماء. حدّث الصفحة للمحاولة مرة أخرى.", "Could not load the sky data. Reload the page to try again.", "Impossible de charger les données du ciel. Rechargez la page pour réessayer.");
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
