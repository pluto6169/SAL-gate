/* «نوت» / Nut — knowledge sky of SAL Gate.
   Loads /nut-data.js on demand (only on the /nut page), decodes the real stars
   already present in /sky-data.js, and draws the real sky with the mapped
   published concepts: constellations = big concepts, stars = sub-concepts,
   lines = approved SAL Gate relations. No external libraries. */
(function () {
  "use strict";

  var lang = (document.documentElement.lang || "ar").toLowerCase().slice(0, 2);
  if (lang !== "ar" && lang !== "en" && lang !== "fr") lang = "ar";
  var dir = (document.documentElement.dir || (lang === "ar" ? "rtl" : "ltr")).toLowerCase() === "ltr" ? "ltr" : "rtl";
  var langIdx = lang === "en" ? 1 : lang === "fr" ? 2 : 0;
  var langSuffix = lang === "ar" ? "" : "?lang=" + lang;
  var B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
  var REL_COLOR_VAR = {
    broader: "--rel-broader", narrower: "--rel-narrower", related: "--rel-related",
    "part-of": "--rel-part-of", "used-in": "--rel-used-in", use: "--rel-used-in", "used-for": "--rel-used-in",
    supports: "--rel-supports", precedes: "--rel-precedes", "exact-match": "--rel-exact-match",
    "close-match": "--rel-close-match", "translation-of": "--rel-translation-of"
  };

  function t(ar, en, fr) { return lang === "en" ? en : lang === "fr" ? fr : ar; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;";
    });
  }
  function relLabel(type) {
    var k = String(type || "").toLowerCase();
    var m = {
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
    var r = m[k];
    return r ? t(r[0], r[1], r[2]) : type;
  }
  function relColorVar(type) {
    var k = String(type || "").toLowerCase().replace(/_/g, "-");
    return REL_COLOR_VAR[k] || "--rel-default";
  }
  function hrefFor(id) { return "/c/" + encodeURIComponent(id) + langSuffix; }
  function nameOf(n, idx) { return (n && (n[idx] || n[0])) || ""; }
  function dec64(s) {
    var v = 0;
    for (var i = 0; i < s.length; i++) v = v * 64 + B64.indexOf(s.charAt(i));
    return v;
  }

  function decodeSky() {
    var S = window.SAL_SKY;
    if (!S || !S.stars) return null;
    var s = S.stars, chunk = 13, out = [];
    for (var i = 0; i + chunk <= s.length; i += chunk) {
      var c = s.slice(i, i + chunk);
      out.push({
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

  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/[ىئ]/g, "ي")
      .replace(/\s+/g, " ").trim();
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
      bg: v("--bg", "#0b0d12"),
      surface: v("--surface", "#15120e"),
      relBroader: v("--rel-broader", "#b79cff"),
      relRelated: v("--rel-related", "#f5e6a8"),
      relUse: v("--rel-used-in", "#6fe3ee"),
      relDefault: v("--rel-default", "#a89f8e"),
      font: cs.fontFamily || "sans-serif"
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
  // Light theme: deep ink / sea / warm-gold stars that stay clear on the pale
  // day-sky ground (the dark palette above is unchanged).
  function lightStarColor(ci) {
    var b = (Math.max(0, Math.min(44, ci)) / 44) * 2.4 - 0.3;
    if (b < 0.0) return "#1d4d68";
    if (b < 0.3) return "#22415a";
    if (b < 0.65) return "#36332c";
    if (b < 1.0) return "#6b4e00";
    if (b < 1.4) return "#7c4a10";
    return "#8a3a12";
  }
  function hexToRgba(hex, alpha) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return "rgba(0,0,0," + alpha + ")";
    var h = m[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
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
    var cons = data.cons || [];
    var sky = window.SAL_SKY || null;
    var skyStars = decodeSky() || [];
    var canvas = document.getElementById("nut-map");
    var wrap = document.getElementById("nut-map-wrap");
    var tip = document.getElementById("nut-tip");
    var loading = document.getElementById("nut-map-loading");
    var detail = document.getElementById("nut-detail");
    var backBtn = document.getElementById("nut-back");
    var viewTitle = document.querySelector("[data-nut-view-title]");
    var viewHint = document.getElementById("nut-map-hint");
    var searchInput = document.getElementById("nut-search");
    var resultsEl = document.getElementById("nut-results");
    var statusEl = document.getElementById("nut-search-status");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    if (loading) loading.hidden = true;

    var overviewTitle = viewTitle ? viewTitle.textContent : "";
    var overviewHint = viewHint ? viewHint.textContent : "";
    var selected = -1;
    var hover = null;
    var hits = [];
    var W = 0, H = 0, dpr = 1;
    var layout = null; // last detail layout for labels
    var realConIndex = {};
    if (sky && sky.cons) {
      for (var ri = 0; ri < sky.cons.length; ri++) realConIndex[sky.cons[ri][0]] = ri;
    }

    function realConName(con) { return nameOf(con.cn, langIdx); }
    function realStarName(skyStar) {
      if (!sky || !sky.names || !skyStar) return "";
      var nm = sky.names[skyStar.ni];
      if (!nm) return "";
      // SAL_SKY.names entries are [en, ar, fr, constellationAbbr].
      return lang === "ar" ? (nm[1] || nm[0] || "") : lang === "fr" ? (nm[2] || nm[0] || "") : (nm[0] || "");
    }

    // ---------- drawing helpers ----------
    function resize() {
      var rect = wrap ? wrap.getBoundingClientRect() : canvas.getBoundingClientRect();
      W = Math.max(200, Math.round(rect.width));
      var cssH = Math.round(W / 2);
      var cssRect = canvas.getBoundingClientRect();
      var targetH = cssRect.height > 20 ? Math.round(cssRect.height) : cssH;
      H = Math.max(120, targetH);
      dpr = Math.min(3, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawLabel(text, x, y, color, font, align) {
      ctx.font = font;
      ctx.textAlign = align || (dir === "rtl" ? "right" : "left");
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = isLight ? colors.surface : colors.bg;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    }

    var colors = cssColors();

    function projOverview(ra, dec) {
      var pad = 8;
      return {
        x: pad + (1 - ((ra % 360) + 360) % 360 / 360) * (W - 2 * pad),
        y: pad + (90 - dec) / 180 * (H - 2 * pad)
      };
    }

    function wrappedLine(x1, y1, x2, y2) {
      var dx = x2 - x1;
      ctx.beginPath();
      if (dx > W / 2) { ctx.moveTo(x1, y1); ctx.lineTo(x2 - W, y2); ctx.moveTo(x1 + W, y1); ctx.lineTo(x2, y2); }
      else if (dx < -W / 2) { ctx.moveTo(x1, y1); ctx.lineTo(x2 + W, y2); ctx.moveTo(x1 - W, y1); ctx.lineTo(x2, y2); }
      else { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
      ctx.stroke();
    }

    function drawGlow(x, y, r, color, alpha) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
      if (isLight) {
        // soft ink halo of the star's own colour on the light map
        g.addColorStop(0, hexToRgba(color, 0.45));
        g.addColorStop(0.35, hexToRgba(color, 0));
        ctx.globalAlpha = alpha * 0.3;
      } else {
        g.addColorStop(0, color);
        g.addColorStop(0.35, "rgba(255,255,255,0)");
        ctx.globalAlpha = alpha * 0.35;
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawStarDot(x, y, r, color, alpha, glow) {
      if (glow) drawGlow(x, y, r, color, alpha);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawRing(x, y, r) {
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.4, r * 0.26), 0, Math.PI * 2);
      ctx.fill();
    }

    function drawOverview() {
      colors = cssColors();
      ctx.clearRect(0, 0, W, H);
      // faint graticule
      ctx.strokeStyle = colors.border;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = 0; gx <= 12; gx++) { var x = gx / 12 * W; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (var gy = 0; gy <= 6; gy++) { var y = gy / 6 * H; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      ctx.globalAlpha = 1;

      hits = [];
      var pts = [];
      var conPts = [];
      var i, j;
      for (i = 0; i < cons.length; i++) {
        var con = cons[i];
        var cp = projOverview(con.ra, con.dec);
        conPts.push(cp);
        var arr = [];
        for (j = 0; j < con.stars.length; j++) {
          var st = con.stars[j];
          var ss = skyStars[st.sky];
          arr.push(ss ? projOverview(ss.ra, ss.dec) : { x: cp.x, y: cp.y });
        }
        pts.push(arr);
      }
      // relation lines
      for (i = 0; i < cons.length; i++) {
        var c1 = cons[i];
        for (j = 0; j < c1.edges.length; j++) {
          var e = c1.edges[j];
          var a = e[0] === -1 ? conPts[i] : pts[i][e[0]];
          var b = e[1] === -1 ? conPts[i] : pts[i][e[1]];
          if (!a || !b) continue;
          ctx.globalAlpha = isLight ? 0.42 : 0.34;
          ctx.lineWidth = isLight ? 1.15 : 1;
          ctx.strokeStyle = relColor(e[2], colors);
          wrappedLine(a.x, a.y, b.x, b.y);
        }
      }
      ctx.globalAlpha = 1;
      // stars
      for (i = 0; i < cons.length; i++) {
        var c2 = cons[i];
        for (j = 0; j < c2.stars.length; j++) {
          var s2 = c2.stars[j];
          var p2 = pts[i][j];
          if (!p2) continue;
          var ss2 = skyStars[s2.sky];
          var imp = s2.imp || 0;
          var r2 = (1.1 + Math.min(3.4, Math.sqrt(imp) * 0.7)) * (isLight ? 1.15 : 1);
          var alpha = isLight ? 0.78 + Math.min(0.22, imp * 0.03) : 0.52 + Math.min(0.48, imp * 0.035);
          var sc2 = ss2 ? (isLight ? lightStarColor(ss2.ci) : starColor(ss2.ci)) : colors.text;
          drawStarDot(p2.x, p2.y, r2, sc2, alpha, imp >= 8);
          hits.push({ kind: "star", con: i, star: j, x: p2.x, y: p2.y, r: Math.max(9, r2 + 6), prefer: r2 });
        }
      }
      // constellation rings + labels
      for (i = 0; i < cons.length; i++) {
        var c3 = cons[i];
        var cp3 = conPts[i];
        var cr = 4 + Math.min(5.5, Math.sqrt(c3.stars.length) * 0.85);
        drawRing(cp3.x, cp3.y, cr);
        hits.push({ kind: "con", con: i, x: cp3.x, y: cp3.y, r: Math.max(13, cr + 7), prefer: cr });
        if (i < (W < 480 ? 8 : 26) || i === selected) {
          var lx = Math.max(46, Math.min(W - 46, cp3.x));
          var ly = cp3.y + cr + 10 < H - 6 ? cp3.y + cr + 10 : cp3.y - cr - 10;
          var align = dir === "rtl" ? "right" : "left";
          var tx = align === "right" ? lx + Math.min(48, W / 8) : lx - Math.min(48, W / 8);
          drawLabel(nameOf(c3.n, langIdx), tx, ly, colors.accent, "600 11px " + colors.font, align);
        }
      }
    }

    // ---------- detail view ----------
    function unwrapRa(ra, center) {
      var d = (ra - center) % 360;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      return d;
    }
    function relDeg(ra, dec, con) {
      var k = Math.cos(con.dec * Math.PI / 180);
      return { x: unwrapRa(ra, con.ra) * k, y: dec - con.dec };
    }

    function drawDetail() {
      var con = cons[selected];
      if (!con) return;
      colors = cssColors();
      ctx.clearRect(0, 0, W, H);
      hits = [];
      var i, j;
      var k = Math.cos(con.dec * Math.PI / 180);
      var rels = [{ x: 0, y: 0 }];
      var minx = 0, maxx = 0, miny = 0, maxy = 0;
      for (j = 0; j < con.stars.length; j++) {
        var ss = skyStars[con.stars[j].sky];
        var r = ss ? relDeg(ss.ra, ss.dec, con) : { x: 0, y: 0 };
        rels.push(r);
        if (r.x < minx) minx = r.x; if (r.x > maxx) maxx = r.x;
        if (r.y < miny) miny = r.y; if (r.y > maxy) maxy = r.y;
      }
      // real constellation stick figure can extend the bounds; compute its extent too
      var skyCon = realConIndex[con.abbr] !== undefined && sky ? sky.cons[realConIndex[con.abbr]] : null;
      var segs = [];
      if (skyCon && skyCon[6]) {
        var polys = String(skyCon[6]).split("/");
        for (i = 0; i < polys.length; i++) {
          var poly = polys[i], line = [];
          for (var q = 0; q + 4 <= poly.length; q += 4) {
            var ra = dec64(poly.slice(q, q + 2)) / 10;
            var dc = dec64(poly.slice(q + 2, q + 4)) / 10 - 90;
            var rr = relDeg(ra, dc, con);
            line.push(rr);
            if (rr.x < minx) minx = rr.x; if (rr.x > maxx) maxx = rr.x;
            if (rr.y < miny) miny = rr.y; if (rr.y > maxy) maxy = rr.y;
          }
          if (line.length > 1) segs.push(line);
        }
      }
      var bw = Math.max(maxx - minx, 0.0001), bh = Math.max(maxy - miny, 0.0001);
      var padX = Math.min(44, W * 0.1), padY = Math.min(34, H * 0.14);
      var scale = Math.min((W - 2 * padX) / bw, (H - 2 * padY) / bh);
      if (!isFinite(scale) || scale <= 0) scale = 1;
      var mx = (minx + maxx) / 2, my = (miny + maxy) / 2;
      function proj(p) { return { x: W / 2 + (p.x - mx) * scale, y: H / 2 - (p.y - my) * scale }; }
      var conPt = proj({ x: 0, y: 0 });
      var starPts = [];
      for (j = 0; j < con.stars.length; j++) starPts.push(proj(rels[j + 1]));

      // real IAU stick figure, faint
      if (segs.length) {
        ctx.strokeStyle = colors.muted;
        ctx.globalAlpha = isLight ? 0.36 : 0.28;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        for (i = 0; i < segs.length; i++) {
          ctx.beginPath();
          for (j = 0; j < segs[i].length; j++) {
            var pp = proj(segs[i][j]);
            if (j === 0) ctx.moveTo(pp.x, pp.y); else ctx.lineTo(pp.x, pp.y);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }

      // relation lines (approved SAL Gate relations)
      for (i = 0; i < con.edges.length; i++) {
        var e = con.edges[i];
        var a = e[0] === -1 ? conPt : starPts[e[0]];
        var b = e[1] === -1 ? conPt : starPts[e[1]];
        if (!a || !b) continue;
        var isBroader = e[2] === "broader" || e[2] === "narrower";
        ctx.globalAlpha = isLight ? (isBroader ? 0.72 : 0.56) : (isBroader ? 0.62 : 0.48);
        ctx.lineWidth = isLight ? (isBroader ? 1.8 : 1.25) : (isBroader ? 1.5 : 1.1);
        ctx.strokeStyle = relColor(e[2], colors);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // stars (most important on top), labels for the brightest concepts
      var order = [];
      for (j = 0; j < con.stars.length; j++) order.push(j);
      order.sort(function (x, y) { return (con.stars[x].imp || 0) - (con.stars[y].imp || 0); });
      var labelSet = {};
      for (var n = order.length - 1; n >= Math.max(0, order.length - 9); n--) labelSet[order[n]] = true;

      for (var oi = 0; oi < order.length; oi++) {
        var idx = order[oi];
        var st = con.stars[idx];
        var sp = starPts[idx];
        var ss2 = skyStars[st.sky];
        var imp = st.imp || 0;
        var rs = (2.3 + Math.min(5.2, Math.sqrt(imp + (st.out || 0)) * 0.55)) * (isLight ? 1.12 : 1);
        var sc3 = ss2 ? (isLight ? lightStarColor(ss2.ci) : starColor(ss2.ci)) : colors.text;
        drawStarDot(sp.x, sp.y, rs, sc3, isLight ? 1 : 0.95, imp >= 6);
        hits.push({ kind: "star", con: selected, star: idx, x: sp.x, y: sp.y, r: Math.max(10, rs + 6), prefer: rs });
        if (labelSet[idx]) {
          var rtl = dir === "rtl";
          var off = rs + 7;
          var tx = rtl ? sp.x - off : sp.x + off;
          if (tx < 30 || tx > W - 30) tx = rtl ? sp.x + off : sp.x - off;
          var ty = sp.y - 8 + (oi % 2 ? 11 : 0);
          ty = Math.max(10, Math.min(H - 10, ty));
          drawLabel(nameOf(st.n, langIdx), tx, ty, colors.text, "11px " + colors.font, rtl ? (tx < sp.x ? "right" : "left") : (tx > sp.x ? "left" : "right"));
        }
      }
      // constellation centre marker + label
      drawRing(conPt.x, conPt.y, 5.5);
      hits.push({ kind: "con", con: selected, x: conPt.x, y: conPt.y, r: 14, prefer: 5 });
      var rtl2 = dir === "rtl";
      var clx = rtl2 ? conPt.x - 10 : conPt.x + 10;
      if (clx < 50 || clx > W - 50) clx = rtl2 ? conPt.x + 10 : conPt.x - 10;
      var cly = Math.max(22, Math.min(H - 22, conPt.y - 26));
      drawLabel(nameOf(con.n, langIdx), clx, cly, colors.accent, "700 13px " + colors.font, rtl2 ? (clx < conPt.x ? "right" : "left") : (clx > conPt.x ? "left" : "right"));
      drawLabel(realConName(con), clx, cly + 15, colors.muted, "11px " + colors.font, rtl2 ? (clx < conPt.x ? "right" : "left") : (clx > conPt.x ? "left" : "right"));
      layout = { conPt: conPt, starPts: starPts };
    }

    function draw() {
      if (!cons.length || !W || !H) return;
      if (selected >= 0) drawDetail(); else drawOverview();
    }

    function resizeAndDraw() { resize(); draw(); }

    // ---------- hit testing / tooltip ----------
    function hitAt(px, py) {
      var best = null, bestNorm = Infinity;
      for (var i = 0; i < hits.length; i++) {
        var h = hits[i];
        var d = Math.sqrt((h.x - px) * (h.x - px) + (h.y - py) * (h.y - py));
        if (d <= h.r) {
          var normD = d / h.r - (h.kind === "star" ? 0.15 : 0);
          if (normD < bestNorm) { bestNorm = normD; best = h; }
        }
      }
      return best;
    }

    function tipHtml(h) {
      var con = cons[h.con];
      if (!con) return "";
      if (h.kind === "star") {
        var st = con.stars[h.star];
        var ss = skyStars[st.sky];
        var rsn = realStarName(ss);
        var layer = [rsn, realConName(con) + " (" + con.abbr + ")"].filter(Boolean).join(" · ");
        var line = (lang === "en" ? (st.imp + (st.imp === 1 ? " approved relation" : " approved relations")) : lang === "fr" ? (st.imp + " relation" + (st.imp > 1 ? "s" : "") + " approuvée" + (st.imp > 1 ? "s" : "")) : (st.imp + " علاقة معتمدة"));
        return "<strong dir=\"auto\">" + esc(nameOf(st.n, langIdx)) + "</strong><span dir=\"auto\">" + esc(layer) + "</span><span>" + esc(st.id) + " · " + esc(line) + "</span>";
      }
      var c = cons[h.con];
      return "<strong dir=\"auto\">" + esc(nameOf(c.n, langIdx)) + "</strong><span dir=\"auto\">" + esc(realConName(c) + " (" + c.abbr + ")") + "</span><span>" + esc(c.id) + " · " + c.stars.length + " " + esc(t("نجمة", "stars", "étoiles")) + " · " + c.edges.length + " " + esc(t("علاقة داخلية", "inside relations", "relations internes")) + "</span>";
    }

    function showTip(h, px, py) {
      if (!tip) return;
      tip.innerHTML = tipHtml(h);
      tip.hidden = false;
      var tw = tip.offsetWidth, th = tip.offsetHeight;
      var x = px + 12, y = py + 12;
      if (x + tw > W - 4) x = px - tw - 12;
      if (x < 4) x = 4;
      if (y + th > H + 24) y = py - th - 10;
      if (y < 4) y = 4;
      tip.style.left = Math.round(x) + "px";
      tip.style.top = Math.round(y) + "px";
    }
    function hideTip() { hover = null; if (tip) tip.hidden = true; if (canvas) canvas.style.cursor = "crosshair"; }

    function localPoint(ev) {
      var rect = canvas.getBoundingClientRect();
      return { x: (ev.clientX - rect.left) * (W / rect.width), y: (ev.clientY - rect.top) * (H / rect.height) };
    }

    canvas.addEventListener("mousemove", function (ev) {
      var p = localPoint(ev);
      var h = hitAt(p.x, p.y);
      hover = h;
      if (h) { showTip(h, p.x, p.y); canvas.style.cursor = "pointer"; }
      else { hideTip(); }
    });
    canvas.addEventListener("mouseleave", hideTip);
    canvas.addEventListener("click", function (ev) {
      var p = localPoint(ev);
      var h = hitAt(p.x, p.y);
      if (!h) return;
      if (h.kind === "star") {
        var st = cons[h.con].stars[h.star];
        window.location.href = hrefFor(st.id);
      } else if (selected < 0) {
        selectCon(h.con, false);
      } else {
        window.location.href = hrefFor(cons[h.con].id);
      }
    });
    canvas.addEventListener("keydown", function (ev) {
      if (!cons.length) return;
      var key = ev.key;
      if (key === "ArrowRight" || key === "ArrowLeft") {
        ev.preventDefault();
        var step = key === "ArrowRight" ? 1 : -1;
        if (dir === "rtl") step = -step;
        if (selected < 0) selectCon(0, false);
        else selectCon((selected + step + cons.length) % cons.length, false);
      } else if (key === "Enter" && selected >= 0) {
        ev.preventDefault();
        window.location.href = hrefFor(cons[selected].id);
      } else if (key === "Escape" && selected >= 0) {
        ev.preventDefault();
        backToOverview();
      }
    });

    // ---------- detail panel ----------
    function renderDetail(i) {
      if (!detail) return;
      var con = cons[i];
      var cname = nameOf(con.n, langIdx);
      var rn = realConName(con);
      var impUnit = t("علاقة معتمدة", "approved relations", "relations approuvées");
      var descUnit = t("مفهوم في شجرته", "concepts in its tree", "concepts dans son arbre");
      var extUnit = t("علاقة خارج البرج", "relations outside the constellation", "relations hors constellation");
      var starsSorted = con.stars.slice().sort(function (a, b) { return (b.imp || 0) - (a.imp || 0) || (b.out || 0) - (a.out || 0) || a.id.localeCompare(b.id); });
      var list = starsSorted.map(function (st) {
        var ss = skyStars[st.sky];
        var rsn = realStarName(ss);
        var layer = [rsn, rn + " (" + con.abbr + ")"].filter(Boolean).join(" · ");
        var lines = (st.out || 0) + " " + t("خط في البرج", "lines in constellation", "lignes dans la constellation");
        return "<li><a href=\"" + esc(hrefFor(st.id)) + "\" dir=\"auto\">" + esc(nameOf(st.n, langIdx)) + "</a>" +
          "<span class=\"nut-star-meta\" dir=\"auto\">" + esc(layer) + " · " + esc(st.imp + " " + impUnit) + " · " + esc(lines) + "</span></li>";
      }).join("");
      detail.innerHTML =
        "<h2 id=\"nut-detail-title\">" + esc(t("تفاصيل البرج", "Constellation details", "Détails de la constellation")) + "</h2>" +
        "<p class=\"nut-detail-head\"><a href=\"" + esc(hrefFor(con.id)) + "\" dir=\"auto\">" + esc(cname) + "</a></p>" +
        "<p class=\"nut-detail-real\" dir=\"auto\">" + esc(t("البرج الفلكي الحقيقي:", "Real constellation:", "Constellation réelle :")) + " " + esc(rn + " (" + con.abbr + ")") + "</p>" +
        "<a class=\"nut-detail-cta\" href=\"" + esc(hrefFor(con.id)) + "\">" + esc(t("افتح صفحة المفهوم", "Open the concept page", "Ouvrir la fiche du concept")) + "</a>" +
        "<ul class=\"nut-detail-stats\">" +
          "<li>" + esc(con.id) + "</li>" +
          "<li><strong>" + esc(String(con.imp || 0)) + "</strong> " + esc(impUnit) + "</li>" +
          "<li><strong>" + esc(String(con.desc || 0)) + "</strong> " + esc(descUnit) + "</li>" +
          "<li><strong>" + esc(String(con.external || 0)) + "</strong> " + esc(extUnit) + "</li>" +
        "</ul>" +
        "<h3>" + esc(t("النجوم في هذا البرج (" + con.stars.length + ")", "Stars in this constellation (" + con.stars.length + ")", "Étoiles de cette constellation (" + con.stars.length + ")")) + "</h3>" +
        "<ul class=\"nut-star-list\">" + list + "</ul>" +
        "<p class=\"nut-detail-note\">" + esc(t(
          "لمعان النجم يعبّر عن عدد علاقات المفهوم المعتمدة، والأهم أخذ أسطع نجوم البرج. الخط الذهبي علاقة «أعم/أخص» معتمدة، والفاتح «ذات صلة»، والبنفسجي «يستخدم/يُستخدم لـ». الخطوط الباهتة المتقطعة هي شكل البرج الفلكي الحقيقي (IAU) للاستدلال فقط.",
          "Star brightness shows the concept’s approved relation count, and the most important concept gets the brightest star. Gold lines are approved broader/narrower relations, pale lines are related, violet lines are uses/used-for. Faint dashed lines are the real IAU constellation shape, for orientation only.",
          "L’éclat d’une étoile exprime le nombre de relations approuvées du concept, et le concept le plus important reçoit l’étoile la plus brillante. Les lignes dorées sont les relations plus large/plus étroit approuvées, les pâles les relations liées, les violettes utilise/utilisé pour. Les lignes pointillées pâles sont la forme réelle de la constellation (UAI), à titre indicatif."
        )) + "</p>";
    }

    function selectCon(i, scroll) {
      if (i < 0 || i >= cons.length) return;
      selected = i;
      hideTip();
      renderDetail(i);
      if (backBtn) backBtn.hidden = false;
      if (viewTitle) viewTitle.textContent = nameOf(cons[i].n, langIdx) + " · " + realConName(cons[i]);
      if (viewHint) viewHint.textContent = t(
        "اضغط نجمة لفتح صفحة المفهوم مباشرة، أو الحلقة الذهبية لفتح صفحة المفهوم الكبير. اسحب القائمة الجانبية لقراءة النجوم والعلاقات.",
        "Click a star to open its concept page directly, or the gold ring to open the big concept page. Read the stars and relations in the side panel.",
        "Cliquez une étoile pour ouvrir directement la fiche du concept, ou l’anneau doré pour ouvrir la fiche du grand concept. Lisez les étoiles et relations dans le panneau latéral."
      );
      if (canvas) canvas.setAttribute("aria-label", nameOf(cons[i].n, langIdx) + " — " + realConName(cons[i]) + " (" + cons[i].abbr + "), " + cons[i].stars.length + " " + t("نجمة", "stars", "étoiles"));
      resizeAndDraw();
      if (scroll && wrap && wrap.scrollIntoView) {
        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        try { wrap.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" }); } catch (e) { wrap.scrollIntoView(); }
      }
    }

    function backToOverview() {
      selected = -1;
      hideTip();
      if (backBtn) backBtn.hidden = true;
      if (viewTitle) viewTitle.textContent = overviewTitle;
      if (viewHint) viewHint.textContent = overviewHint;
      if (detail) {
        detail.innerHTML = "<h2 id=\"nut-detail-title\">" + esc(t("تفاصيل البرج", "Constellation details", "Détails de la constellation")) + "</h2>" +
          "<p class=\"nut-detail-hint\" id=\"nut-detail-hint\">" + esc(t(
            "اضغط حلقة برج في الخريطة أو زر «اعرض في الخريطة» أمام أي برج في القائمة لعرض نجومه وعلاقاته، مع رابط صفحة المفهوم الكبير.",
            "Click a constellation ring on the map, or the “Show on map” button next to a constellation in the list, to see its stars and relations, with a link to the big concept page.",
            "Cliquez un anneau de constellation sur la carte, ou le bouton « Afficher sur la carte » à côté d’une constellation dans la liste, pour voir ses étoiles et relations, avec un lien vers la fiche du grand concept."
          )) + "</p>";
      }
      if (canvas) canvas.setAttribute("aria-label", t("خريطة السماء: أبراج فلكية حقيقية تحمل مفاهيم SAL Gate المنشورة", "Sky map: real constellations carrying published SAL Gate concepts", "Carte du ciel : constellations réelles portant les concepts publiés de SAL Gate"));
      resizeAndDraw();
    }
    if (backBtn) backBtn.addEventListener("click", backToOverview);

    // ---------- data-driven "show on map" buttons ----------
    document.addEventListener("click", function (ev) {
      var target = ev.target;
      if (!target || !target.closest) return;
      var btn = target.closest("[data-con-show]");
      if (!btn) return;
      ev.preventDefault();
      var i = parseInt(btn.getAttribute("data-con-show"), 10);
      if (!isNaN(i)) selectCon(i, true);
    });

    // ---------- search ----------
    var searchIndex = [];
    (function buildIndex() {
      var i, j;
      for (i = 0; i < cons.length; i++) {
        var con = cons[i];
        var realNames = "";
        for (j = 0; j < con.stars.length; j++) {
          var nm = sky && sky.names ? sky.names[skyStars[con.stars[j].sky] ? skyStars[con.stars[j].sky].ni : 0] : null;
          if (nm) realNames += " " + nm[0] + " " + nm[1] + " " + nm[2];
        }
        searchIndex.push({
          kind: "con", id: con.id, con: i, names: con.n, real: con.cn, weight: 100000 + con.stars.length,
          hay: norm([con.id, con.n.join(" "), con.cn.join(" "), realNames].join(" "))
        });
        for (j = 0; j < con.stars.length; j++) {
          var st = con.stars[j];
          var ss = skyStars[st.sky];
          var sn = ss && sky && sky.names ? sky.names[ss.ni] : null;
          var real = sn ? [sn[1] || sn[0], sn[0] || sn[1], sn[2] || sn[0]] : ["", "", ""];
          searchIndex.push({
            kind: "star", id: st.id, con: i, star: j, names: st.n, real: real, weight: st.imp || 0,
            hay: norm([st.id, st.n.join(" "), real.join(" "), con.n.join(" "), con.cn.join(" ")].join(" "))
          });
        }
      }
    })();

    function runSearch(q) {
      if (!resultsEl) return;
      var query = norm(q);
      if (query.length < 2) {
        resultsEl.innerHTML = "";
        if (statusEl) statusEl.textContent = "";
        return;
      }
      var parts = query.split(" ");
      var found = [];
      for (var i = 0; i < searchIndex.length; i++) {
        var e = searchIndex[i];
        var ok = true;
        for (var k = 0; k < parts.length; k++) {
          if (parts[k] && e.hay.indexOf(parts[k]) === -1) { ok = false; break; }
        }
        if (ok) found.push(e);
      }
      found.sort(function (a, b) { return b.weight - a.weight || a.id.localeCompare(b.id); });
      var top = found.slice(0, 14);
      if (!top.length) {
        resultsEl.innerHTML = "";
        if (statusEl) statusEl.textContent = t("لا نتائج مطابقة. جرّب اسمًا آخر أو معرّف SAL-CON.", "No matching results. Try another name or a SAL-CON identifier.", "Aucun résultat. Essayez un autre nom ou un identifiant SAL-CON.");
        return;
      }
      if (statusEl) statusEl.textContent = found.length + " " + t("نتيجة", "results", "résultats");
      resultsEl.innerHTML = top.map(function (e) {
        var con = cons[e.con];
        var rn = e.real && (e.real[0] || e.real[1] || e.real[2]) ? nameOf(e.real, langIdx) : "";
        var layer = [rn, realConName(con) + " (" + con.abbr + ")"].filter(Boolean).join(" · ");
        var btn = e.kind === "con" ? " <button type=\"button\" class=\"nut-res-show\" data-con-show=\"" + e.con + "\">" + esc(t("اعرض في الخريطة", "Show on map", "Afficher sur la carte")) + "</button>" : "";
        return "<li><a href=\"" + esc(hrefFor(e.id)) + "\" dir=\"auto\">" + esc(nameOf(e.names, langIdx)) + "</a>" +
          "<span class=\"nut-res-meta\" dir=\"auto\">" + esc(layer + " · " + e.id) + "</span>" + btn + "</li>";
      }).join("");
    }
    if (searchInput) {
      searchInput.addEventListener("input", function () { runSearch(searchInput.value); });
    }

    // ---------- resize + theme ----------
    if (window.ResizeObserver && wrap) {
      var ro = new ResizeObserver(function () { resizeAndDraw(); });
      ro.observe(wrap);
    } else {
      window.addEventListener("resize", resizeAndDraw);
    }
    window.addEventListener("resize", resizeAndDraw);
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { resizeAndDraw(); });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }

    resizeAndDraw();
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
