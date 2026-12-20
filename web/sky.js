// SAL Gate — real sky layer (vanilla, no libraries, no network).
// Draws the actual sky above Alexandria (31.2 N, 29.9 E) at the visitor's
// current moment, using the local catalogue in /sky-data.js:
//   - 4,500 brightest stars (HYG v3.8, mag <= 6) transformed from RA/Dec to
//     horizontal coordinates with the real sidereal time (GMST + longitude)
//     and the observer's latitude. The sky turns at the true diurnal rate.
//   - Star size/brightness follow magnitude; colour tint follows B-V index.
//   - 88 constellation stick figures, IAU boundaries + light shading for the
//     12 zodiac constellations, names in ar/en/fr.
//   - Soft pointer / touch / gyro parallax, scroll response, background drag.
//   - Hover a named star for its name, constellation and magnitude.
// Respects prefers-reduced-motion (one static frame at the current moment),
// pauses while the tab is hidden, ~30 fps and fewer stars on small screens.
// Decorative: aria-hidden canvas, never blocks reading or input.

(function () {
  "use strict";
  var doc = document.documentElement;
  var data = window.SAL_SKY;
  if (!doc || !document.body || !data || !data.stars) return;
  var canvas = document.getElementById("sg-motion-canvas");
  var ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
  if (!ctx) return;

  var RAD = Math.PI / 180;
  var LAT = (data.obs && data.obs.lat ? data.obs.lat : 31.2) * RAD;
  var LON = data.obs && typeof data.obs.lon === "number" ? data.obs.lon : 29.9;
  var sinLat = Math.sin(LAT), cosLat = Math.cos(LAT);
  var CAM_AZ = 180 * RAD;   // face south from Alexandria
  var CAM_ALT = 35 * RAD;
  var FOV_TAN = Math.tan(50 * RAD); // ~100 deg vertical field of view
  var ROT = 15.041 / 3600;  // deg per second of sidereal advance

  var mqReduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var mqCompact = window.matchMedia ? window.matchMedia("(max-width: 760px)") : { matches: false };
  var mqFine = window.matchMedia ? window.matchMedia("(hover: hover) and (pointer: fine)") : { matches: false };
  var reduce = !!mqReduce.matches;

  var W = 0, H = 0, DPR = 1, FOCAL = 1, cx = 0, cy = 0;
  var B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
  var B64I = {};
  for (var bi = 0; bi < B64.length; bi++) B64I[B64.charAt(bi)] = bi;
  function dec(s, i, n) {
    var v = 0;
    for (var k = 0; k < n; k++) v = v * 64 + B64I[s.charAt(i + k)];
    return v;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function vec(raDeg, decDeg) {
    var ra = raDeg * RAD, de = decDeg * RAD, cd = Math.cos(de);
    return [cd * Math.cos(ra), cd * Math.sin(ra), Math.sin(de)];
  }

  // --- decode stars -------------------------------------------------------
  var stars = [], names = data.names || [["", "", "", ""]];
  var limitMag = mqCompact.matches ? 5.1 : 6.0;
  (function decodeStars() {
    // 13-char chunk: ra, dec, mag, colour index, name index, constellation index
    var s = data.stars, chunk = 13;
    for (var i = 0; i + chunk <= s.length; i += chunk) {
      var mag = dec(s, i + 6, 2) / 10 - 2;
      if (mag > limitMag) continue;
      var ra = dec(s, i, 3) / 100, de = dec(s, i + 3, 3) / 100 - 90;
      var v = vec(ra, de);
      var ciIdx = dec(s, i + 8, 1);
      var bv = (ciIdx / 44) * 2.4 - 0.3;
      var ni = dec(s, i + 9, 2);
      var b = 6.0001 - mag;
      stars.push({
        x: v[0], y: v[1], z: v[2], mag: mag,
        temp: bv < 0.15 ? 0 : bv < 0.95 ? 1 : 2,
        r: clamp(0.36 + b * 0.24, 0.36, 2.3),
        a: clamp(0.26 + b * 0.115, 0.24, 0.92),
        halo: mag < 1.7,
        ni: ni,
        tw: 0.5 + ((i * 7) % 10) * 0.12,
        ph: ((i * 13) % 628) / 100
      });
    }
  })();
  var desktopStarCount = stars.length;

  // --- decode constellations ---------------------------------------------
  function decodeLines(str) {
    var out = [];
    var parts = str.split("/");
    for (var p = 0; p < parts.length; p++) {
      var poly = parts[p], pts = [];
      for (var i = 0; i + 4 <= poly.length; i += 4) {
        pts.push(vec(dec(poly, i, 2) / 10, dec(poly, i + 2, 2) / 10 - 90));
      }
      if (pts.length > 1) out.push(pts);
    }
    return out;
  }
  var cons = [], consByAbbr = {};
  (function decodeCons() {
    var list = data.cons || [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var cv = vec(c[4], c[5]);
      var item = { abbr: c[0], names: [c[1], c[2], c[3]], v: cv, lines: decodeLines(c[6]) };
      cons.push(item);
      consByAbbr[c[0]] = item;
    }
  })();
  var zod = [];
  (function decodeZod() {
    var list = data.zod || [];
    for (var i = 0; i < list.length; i++) {
      var rings = list[i][1].split("/"), polys = [];
      for (var r = 0; r < rings.length; r++) {
        var pts = [];
        for (var k = 0; k + 4 <= rings[r].length; k += 4) {
          pts.push(vec(dec(rings[r], k, 2) / 10, dec(rings[r], k + 2, 2) / 10 - 90));
        }
        if (pts.length > 2) polys.push(pts);
      }
      if (polys.length) zod.push({ abbr: list[i][0], polys: polys });
    }
  })();

  // --- language / palette -------------------------------------------------
  var lang = (doc.getAttribute("lang") || "ar").slice(0, 2);
  if (lang !== "en" && lang !== "fr") lang = "ar";
  var LANG_IDX = lang === "en" ? 1 : lang === "fr" ? 2 : 0;
  var LANG_IDX2 = lang === "en" ? 2 : 1; // fallback for constellation names
  var palette = { text: "", accent: "", sea: "", muted: "" };
  var light = doc.getAttribute("data-theme") === "light";

  function readPalette() {
    var cs = getComputedStyle(doc);
    palette.text = cs.getPropertyValue("--text").trim();
    palette.accent = cs.getPropertyValue("--accent-text").trim() || cs.getPropertyValue("--accent").trim();
    palette.sea = cs.getPropertyValue("--sea-text").trim() || cs.getPropertyValue("--sea").trim();
    palette.muted = cs.getPropertyValue("--text-muted").trim();
    light = doc.getAttribute("data-theme") === "light";
  }
  function starColor(temp) {
    return temp === 0 ? palette.sea : temp === 2 ? palette.accent : palette.text;
  }

  // --- camera / state -----------------------------------------------------
  var px = 0, py = 0, tx = 0, ty = 0;      // smoothed + target parallax (-1..1)
  var scrollK = 0;
  var dragYaw = 0, dragPitch = 0, tYaw = 0, tPitch = 0, dragging = false;
  var pointer = { x: 0, y: 0, on: false };
  var hover = null, hoverStar = null;
  var tip = null, tipTitle = null, tipSub = null;
  var raf = 0, lastTs = 0, running = false;
  var visibleNamed = []; // on-screen named stars for hover hit-testing
  var uid = (Math.random() * 1e9) | 0;

  function resize() {
    W = window.innerWidth || doc.clientWidth || 1;
    H = window.innerHeight || doc.clientHeight || 1;
    var compact = mqCompact.matches;
    DPR = Math.min(window.devicePixelRatio || 1, compact ? 1.25 : 1.5);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    FOCAL = 0.5 * H / FOV_TAN;
    cx = W / 2;
    cy = H / 2;
  }

  function siderealDeg(nowMs) {
    var jd = nowMs / 86400000 + 2440587.5;
    var gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0);
    return ((gmst + LON) % 360 + 360) % 360;
  }

  // Project the sky at time nowMs. still=true disables twinkle and motion.
  function draw(nowMs, still) {
    if (!W || !H) return;
    var t = nowMs / 1000;
    var lst = siderealDeg(nowMs) * RAD;
    var sinL = Math.sin(lst), cosL = Math.cos(lst);

    // Equatorial (X,Y,Z) -> local horizon (E,N,U) -> camera basis
    var az = CAM_AZ + px * 6.5 * RAD + dragYaw * RAD;
    var alt = CAM_ALT - py * 4 * RAD + dragPitch * RAD + (scrollK - 0.5) * 7 * RAD;
    var sinAz = Math.sin(az), cosAz = Math.cos(az), sinAl = Math.sin(alt), cosAl = Math.cos(alt);
    // forward, right (west when facing south), up
    var fx = cosAl * sinAz, fy = cosAl * cosAz, fz = sinAl;
    var rx = cosAz, ry = -sinAz, rz = 0;
    var ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;

    // combined matrix: equatorial -> camera (right, up, forward)
    // E = X sinL - Y cosL ; N = Z cosLat - (X cosL + Y sinL) sinLat ; U = Z sinLat + (X cosL + Y sinL) cosLat
    var e1 = sinL, e2 = -cosL, e3 = 0;
    var n1 = -cosL * sinLat, n2 = -sinL * sinLat, n3 = cosLat;
    var u1 = cosL * cosLat, u2 = sinL * cosLat, u3 = sinLat;
    var m11 = e1 * rx + n1 * ry + u1 * rz, m12 = e2 * rx + n2 * ry + u2 * rz, m13 = e3 * rx + n3 * ry + u3 * rz;
    var m21 = e1 * ux + n1 * uy + u1 * uz, m22 = e2 * ux + n2 * uy + u2 * uz, m23 = e3 * ux + n3 * uy + u3 * uz;
    var m31 = e1 * fx + n1 * fy + u1 * fz, m32 = e2 * fx + n2 * fy + u2 * fz, m33 = e3 * fx + n3 * fy + u3 * fz;

    ctx.clearRect(0, 0, W, H);

    // soft horizon veil at the bottom (above Alexandria)
    // horizon (altitude 0) projects on the vertical centre line at this y
    var horizonY = cy + FOCAL * Math.tan(alt);
    if (horizonY < H * 1.3) {
      var grd = ctx.createLinearGradient(0, Math.max(0, horizonY - H * 0.28), 0, Math.min(H, horizonY + H * 0.05));
      grd.addColorStop(0, "transparent");
      grd.addColorStop(0.75, hexA(palette.accent, light ? 0.05 : 0.07));
      grd.addColorStop(1, hexA(palette.sea, light ? 0.07 : 0.12));
      ctx.fillStyle = grd;
      ctx.fillRect(0, Math.max(0, horizonY - H * 0.28), W, H - Math.max(0, horizonY - H * 0.28));
    }

    // project helper inline for speed
    function project(v, out) {
      var zc = v[0] * m31 + v[1] * m32 + v[2] * m33;
      if (zc < 0.14) return false;
      var xc = v[0] * m11 + v[1] * m12 + v[2] * m13;
      var yc = v[0] * m21 + v[1] * m22 + v[2] * m23;
      var inv = FOCAL / zc;
      out[0] = cx + xc * inv;
      out[1] = cy - yc * inv;
      // altitude check (for horizon fade): U = v dot (u1,u2,u3)
      out[2] = v[0] * u1 + v[1] * u2 + v[2] * u3;
      return true;
    }
    var pA = [0, 0, 0], pB = [0, 0, 0];

    // --- zodiac boundaries + light shading ---
    ctx.lineWidth = 0.7;
    for (var zi = 0; zi < zod.length; zi++) {
      var zPolys = zod[zi].polys, allOk = true;
      for (var zp = 0; zp < zPolys.length && allOk; zp++) {
        var ring = zPolys[zp];
        for (var zk = 0; zk < ring.length; zk++) {
          if (!project(ring[zk], pA) || pA[1] < -80 || pA[1] > H + 80 || pA[0] < -160 || pA[0] > W + 160) { allOk = false; break; }
        }
      }
      if (!allOk) continue;
      ctx.beginPath();
      for (var zp2 = 0; zp2 < zPolys.length; zp2++) {
        var ring2 = zPolys[zp2];
        for (var zk2 = 0; zk2 < ring2.length; zk2++) {
          project(ring2[zk2], pA);
          if (zk2 === 0) ctx.moveTo(pA[0], pA[1]); else ctx.lineTo(pA[0], pA[1]);
        }
        ctx.closePath();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = hexA(palette.accent, light ? 0.03 : 0.02);
      ctx.fill();
      ctx.strokeStyle = hexA(palette.accent, light ? 0.16 : 0.095);
      ctx.stroke();
    }

    // --- constellation stick figures ---
    // light: slightly stronger ink-gold lines on the pale day-sky wash; dark unchanged.
    ctx.strokeStyle = hexA(palette.accent, light ? 0.3 : 0.17);
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (var ci = 0; ci < cons.length; ci++) {
      var lines = cons[ci].lines;
      for (var li = 0; li < lines.length; li++) {
        var poly = lines[li], started = false;
        for (var vi = 0; vi < poly.length; vi++) {
          if (project(poly[vi], pA) && pA[2] > -0.02) {
            if (!started) { ctx.moveTo(pA[0], pA[1]); started = true; }
            else ctx.lineTo(pA[0], pA[1]);
          } else {
            started = false;
          }
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.stroke();

    // --- stars ---
    // light: deep ink/sea/gold stars at higher alpha and a touch larger so they stay
    // clear on the paper palette; dark values are unchanged.
    var dim = light ? 0.9 : 1;
    var onScreenHalo = [];
    visibleNamed.length = 0;
    var i, st;
    for (i = 0; i < stars.length; i++) {
      st = stars[i];
      var zc = st.x * m31 + st.y * m32 + st.z * m33;
      if (zc < 0.14) continue;
      var inv = FOCAL / zc;
      var sx = cx + (st.x * m11 + st.y * m12 + st.z * m13) * inv;
      var sy = cy - (st.x * m21 + st.y * m22 + st.z * m23) * inv;
      if (sx < -6 || sx > W + 6 || sy < -6 || sy > H + 6) continue;
      var altv = st.x * u1 + st.y * u2 + st.z * u3; // sin(altitude)
      if (altv < -0.015) continue;
      var fade = altv < 0.18 ? clamp((altv + 0.015) / 0.195, 0, 1) : 1;
      var a = st.a * dim * (0.28 + 0.72 * fade);
      if (!still && !light) a *= 0.86 + 0.14 * Math.sin(t * st.tw + st.ph);
      var r = st.r * (mqCompact.matches ? 0.92 : 1) * (light ? 1.12 : 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = starColor(st.temp);
      if (r < 0.7) {
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, 6.2832);
        ctx.fill();
      }
      if (st.halo) onScreenHalo.push(sx, sy, r, a);
      if (st.ni > 0) visibleNamed.push(sx, sy, st.ni, i);
    }
    // soft halo around the brightest stars
    for (i = 0; i < onScreenHalo.length; i += 4) {
      var hx = onScreenHalo[i], hy = onScreenHalo[i + 1], hr = onScreenHalo[i + 2], ha = onScreenHalo[i + 3];
      ctx.globalAlpha = Math.min(0.22, ha * 0.24) * (light ? 0.9 : 1);
      ctx.fillStyle = light ? palette.sea : palette.text;
      ctx.beginPath();
      ctx.arc(hx, hy, hr * 2.7, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // --- constellation names (faint) ---
    var labelFont = '500 10px "IBM Plex Sans Arabic", "Inter", system-ui, sans-serif';
    var starFont = '500 10.5px "IBM Plex Sans Arabic", "Inter", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = labelFont;
    ctx.fillStyle = light ? palette.muted : palette.accent;
    for (i = 0; i < cons.length; i++) {
      var co = cons[i];
      if (!project(co.v, pA) || pA[2] < 0.02) continue;
      if (pA[0] < 24 || pA[0] > W - 24 || pA[1] < 20 || pA[1] > H - 16) continue;
      var nm = co.names[LANG_IDX] || co.names[LANG_IDX2] || co.abbr;
      ctx.globalAlpha = light ? 0.52 : 0.34;
      ctx.fillText(nm, pA[0], pA[1]);
    }

    // --- permanent names for the brightest stars (calm, low contrast) ---
    ctx.font = starFont;
    ctx.fillStyle = light ? palette.muted : palette.text;
    for (i = 0; i < visibleNamed.length; i += 4) {
      st = stars[visibleNamed[i + 3]];
      if (st.mag > 1.55) continue;
      var snx = visibleNamed[i], sny = visibleNamed[i + 1];
      if (snx < 26 || snx > W - 26 || sny < 18 || sny > H - 18) continue;
      var nEntry = names[visibleNamed[i + 2]];
      var sName = nEntry ? nEntry[LANG_IDX] || nEntry[1] : "";
      if (!sName) continue;
      ctx.globalAlpha = light ? 0.64 : 0.46;
      ctx.fillText(sName, snx, sny - st.r - 9);
    }

    // --- hover ring on the nearest named star ---
    if (hoverStar && !still) {
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(hoverStar.sx, hoverStar.sy, hoverStar.r + 5, 0, 6.2832);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // hex/rgb token -> rgba string with alpha
  function hexA(color, alpha) {
    if (!color) return "rgba(0,0,0," + alpha + ")";
    var m = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (m) {
      var h = m[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
    }
    var r = color.match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (r) return "rgba(" + r[1] + "," + r[2] + "," + r[3] + "," + alpha + ")";
    return color;
  }

  // --- hover tooltip ------------------------------------------------------
  function ensureTip() {
    if (tip) return;
    tip = document.createElement("div");
    tip.className = "sg-sky-tip";
    tip.setAttribute("aria-hidden", "true");
    tipTitle = document.createElement("strong");
    tipSub = document.createElement("span");
    tip.appendChild(tipTitle);
    tip.appendChild(tipSub);
    document.body.appendChild(tip);
  }
  function magLabel(mag) {
    var v = (Math.round(mag * 10) / 10).toFixed(1);
    return lang === "ar" ? "القدر " + v : "mag " + v;
  }
  var MAG_AR = ["", "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];
  function updateHover() {
    if (reduce || !pointer.on || !mqFine.matches) { clearHover(); return; }
    var best = -1, bestD = 30 * 30;
    for (var i = 0; i < visibleNamed.length; i += 4) {
      var dx = visibleNamed[i] - pointer.x, dy = visibleNamed[i + 1] - pointer.y;
      var d2 = dx * dx + dy * dy;
      if (d2 < bestD) { bestD = d2; best = i; }
    }
    if (best < 0) { clearHover(); return; }
    var ni = visibleNamed[best + 2];
    var st = stars[visibleNamed[best + 3]];
    var entry = names[ni];
    if (!entry) { clearHover(); return; }
    ensureTip();
    var nm = entry[LANG_IDX] || entry[1] || entry[0];
    var conAbbr = entry[3];
    var con = consByAbbr[conAbbr];
    var conName = con ? (con.names[LANG_IDX] || con.names[LANG_IDX2] || conAbbr) : "";
    if (tipTitle.textContent !== nm) tipTitle.textContent = nm;
    var sub = conName + " · " + magLabel(st.mag);
    if (tipSub.textContent !== sub) tipSub.textContent = sub;
    tip.style.left = clamp(visibleNamed[best] + 12, 8, W - 190) + "px";
    tip.style.top = clamp(visibleNamed[best + 1] - 14, 8, H - 52) + "px";
    tip.classList.add("is-on");
    hoverStar = { sx: visibleNamed[best], sy: visibleNamed[best + 1], r: st.r };
    if (hover !== ni) {
      hover = ni;
      doc.style.setProperty("--sg-sky-pick", String(uid + ni));
    }
  }
  function clearHover() {
    if (tip) tip.classList.remove("is-on");
    hoverStar = null;
    hover = null;
  }

  // --- loop ---------------------------------------------------------------
  function frame(ts) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = ts - lastTs;
    if (mqCompact.matches && dt < 30) return; // ~30 fps on small screens
    lastTs = ts;
    px += (tx - px) * 0.07;
    py += (ty - py) * 0.07;
    dragYaw += (tYaw - dragYaw) * 0.12;
    dragPitch += (tPitch - dragPitch) * 0.12;
    doc.style.setProperty("--sg-px", px.toFixed(3));
    doc.style.setProperty("--sg-py", py.toFixed(3));
    draw(Date.now(), false);
    if (pointer.on) updateHover();
  }

  function start() {
    if (reduce || running) return;
    if (document.hidden) { doc.classList.add("sg-paused"); return; }
    doc.classList.remove("sg-paused");
    running = true;
    lastTs = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function redrawStill() {
    px = 0; py = 0; dragYaw = 0; dragPitch = 0; scrollK = 0;
    draw(Date.now(), true);
  }

  // --- boot ---------------------------------------------------------------
  readPalette();
  resize();
  if (reduce) redrawStill(); else start();

  window.addEventListener("pointermove", function (e) {
    if (reduce) return;
    tx = clamp((e.clientX / W - 0.5) * 2, -1, 1);
    ty = clamp((e.clientY / H - 0.5) * 2, -1, 1);
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.on = e.pointerType !== "touch";
    if (dragging) {
      tYaw = clamp(dragBaseYaw + (dragStartX - e.clientX) * 0.14, -26, 26);
      tPitch = clamp(dragBasePitch + (e.clientY - dragStartY) * 0.1, -14, 14);
    } else if (e.pointerType === "touch") {
      pointer.on = false;
    }
  }, { passive: true });

  // drag the empty background to look around (never intercepts content)
  var dragStartX = 0, dragStartY = 0, dragBaseYaw = 0, dragBasePitch = 0;
  window.addEventListener("pointerdown", function (e) {
    if (reduce || e.pointerType === "touch") return;
    if (e.button !== 0) return;
    var tgt = e.target;
    if (tgt !== document.body && tgt !== doc) return;
    dragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragBaseYaw = tYaw;
    dragBasePitch = tPitch;
    doc.classList.add("sg-sky-dragging");
  }, { passive: true });
  function endDrag() {
    if (!dragging) return;
    dragging = false;
    doc.classList.remove("sg-sky-dragging");
  }
  window.addEventListener("pointerup", endDrag, { passive: true });
  window.addEventListener("pointercancel", endDrag, { passive: true });
  window.addEventListener("blur", endDrag);
  doc.addEventListener("mouseleave", function () {
    if (reduce) return;
    pointer.on = false;
    tx = 0; ty = 0;
    clearHover();
  });

  window.addEventListener("deviceorientation", function (e) {
    if (reduce || mqFine.matches || typeof e.gamma !== "number") return;
    tx = clamp(e.gamma / 35, -1, 1);
    ty = clamp(((e.beta || 45) - 45) / 35, -1, 1);
  }, { passive: true });

  var sTick = false;
  window.addEventListener("scroll", function () {
    if (sTick) return;
    sTick = true;
    requestAnimationFrame(function () {
      sTick = false;
      if (reduce) return;
      var max = doc.scrollHeight - window.innerHeight;
      scrollK = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
      doc.style.setProperty("--sg-scroll", scrollK.toFixed(3));
    });
  }, { passive: true });

  var rTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(rTimer);
    rTimer = setTimeout(function () {
      resize();
      if (reduce) redrawStill();
    }, 140);
  }, { passive: true });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stop();
      doc.classList.add("sg-paused");
      clearHover();
    } else {
      doc.classList.remove("sg-paused");
      if (reduce) redrawStill(); else start();
    }
  });

  var onReduce = function (e) {
    reduce = !!e.matches;
    if (reduce) { stop(); clearHover(); redrawStill(); } else { start(); }
  };
  if (mqReduce.addEventListener) mqReduce.addEventListener("change", onReduce);
  else if (mqReduce.addListener) mqReduce.addListener(onReduce);

  if (window.MutationObserver) {
    new MutationObserver(function () {
      readPalette();
      if (reduce) redrawStill();
    }).observe(doc, { attributes: true, attributeFilter: ["data-theme"] });
  }

  // Small public hook so QA/tests can read what the sky is showing.
  window.SAL_SKY_VIEW = {
    stars: function () { return stars.length; },
    allStars: function () { return desktopStarCount; },
    observer: { lat: data.obs.lat, lon: data.obs.lon },
    lang: function () { return lang; },
    lst: function () { return siderealDeg(Date.now()); },
    state: function () { return { running: running, reduce: reduce, hover: hover }; }
  };
})();
