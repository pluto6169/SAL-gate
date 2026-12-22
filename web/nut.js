/* «نوت» / Nut — floating celestial map of SAL Gate knowledge.
   Full-viewport sky: drag to pan, wheel or pinch to zoom, rotate with
   Shift+drag / right-drag / Shift+wheel / two-finger twist. Click or tap any
   star, constellation, relation line, zodiac or named real star for a floating
   info panel. Loads /nut-data.js on demand and reads the local sky dataset
   already exposed by /sky-data.js. No external libraries, no network calls. */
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

    function panelHtml(hit) {
      if (!hit) return "";
      if (hit.kind === "star") return starPanelHtml(hit.con, hit.star);
      if (hit.kind === "con") return conPanelHtml(hit.con);
      if (hit.kind === "edge") return edgePanelHtml(hit.con, hit.edge);
      if (hit.kind === "zodiac") return zodiacPanelHtml(hit.z);
      if (hit.kind === "named") return namedPanelHtml(hit.named);
      return "";
    }

    function openPanel(hit) {
      if (!panel || !panelBody) return;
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
      panel.hidden = true;
      if (panelBody) panelBody.innerHTML = "";
      selected = null;
      requestDraw();
    }
    if (panelClose) panelClose.addEventListener("click", function (ev) { ev.preventDefault(); closePanel(); });
    document.addEventListener("pointerdown", function (ev) {
      if (!panel || panel.hidden) return;
      if (panel.contains(ev.target) || ev.target === canvas) return;
      closePanel();
    }, true);
    document.addEventListener("keydown", function (ev) {
      if (!panel || panel.hidden) return;
      if (ev.key === "Escape") { closePanel(); }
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
