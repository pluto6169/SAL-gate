// SAL Gate — living motion layer (vanilla, progressive enhancement).
// - Ambient canvas: knowledge constellation + papyrus threads + dust stars,
//   with soft pointer / touch / gyro parallax and scroll response.
// - Cards: pointer-following halo (border ring) + touch/focus fallback.
// - One-time calm scroll reveal for sections/cards.
// - Press ripple at the pointer/touch point.
// Respects prefers-reduced-motion (static scene, no loops, no tracking),
// pauses when the tab is hidden, caps DPR and frame rate on small screens.
// No external libraries, no network requests, no layout reads in the loop.

(function () {
  "use strict";
  var doc = document.documentElement;
  if (!doc || !document.body) return;

  var mqReduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var mqCompact = window.matchMedia ? window.matchMedia("(max-width: 760px)") : { matches: false };
  var mqFine = window.matchMedia ? window.matchMedia("(hover: hover) and (pointer: fine)") : { matches: false };
  var reduce = !!mqReduce.matches;

  var canvas = document.getElementById("sg-motion-canvas");
  var ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
  var W = 0, H = 0, DPR = 1, nodes = [], stars = [];
  var raf = 0, lastTs = 0, running = false;
  var px = 0, py = 0, tx = 0, ty = 0;
  var scrollK = 0;
  var pointer = { x: 0, y: 0, on: false };
  var palette = { gold: "", sea: "" };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function wrap(v, max) { return ((v % max) + max) % max; }

  function readPalette() {
    var cs = getComputedStyle(doc);
    palette.gold = cs.getPropertyValue("--accent").trim();
    palette.sea = cs.getPropertyValue("--sea").trim();
  }

  function seed() {
    var small = mqCompact.matches;
    var count = small ? 18 : 52;
    var starCount = small ? 10 : 28;
    nodes = [];
    stars = [];
    var i, z;
    for (i = 0; i < count; i++) {
      z = rnd(0.35, 1);
      nodes.push({
        x: rnd(0, W), y: rnd(0, H), z: z,
        r: rnd(1.2, 2.4) * (0.7 + z * 0.5),
        vx: rnd(-0.05, 0.05), vy: rnd(-0.04, 0.04),
        ph: rnd(0, 6.283), kind: i % 4 === 0 ? 1 : 0
      });
    }
    for (i = 0; i < starCount; i++) {
      stars.push({ x: rnd(0, W), y: rnd(0, H), z: rnd(0.2, 1), r: rnd(0.5, 1.4), ph: rnd(0, 6.283), sp: rnd(0.4, 1.2) });
    }
  }

  function resize() {
    if (!canvas || !ctx) return;
    W = window.innerWidth || doc.clientWidth || 1;
    H = window.innerHeight || doc.clientHeight || 1;
    DPR = Math.min(window.devicePixelRatio || 1, mqCompact.matches ? 1.25 : 1.5);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    seed();
    draw(0, true);
  }

  function draw(ts, still) {
    if (!ctx || !W || !H) return;
    var t = still ? 0 : ts / 1000;
    var small = mqCompact.matches;
    var maxDist = small ? 118 : 158;
    var drift = still ? 0 : 1;
    var parX = px * 14;
    var parY = py * 14;
    var i, j, x, y;

    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1;

    // 1) thin papyrus threads drifting across the ground
    ctx.strokeStyle = palette.gold;
    var curves = small ? 2 : 3;
    for (i = 0; i < curves; i++) {
      ctx.globalAlpha = i === 0 ? 0.1 : 0.06;
      ctx.beginPath();
      var baseY = H * (0.26 + i * 0.24) + (scrollK - 0.5) * (i + 1) * 14 + parY * (0.25 + i * 0.1);
      for (x = -40; x <= W + 40; x += 36) {
        y = baseY + Math.sin(x * 0.0045 + t * 0.18 + i * 1.7) * (12 + i * 5) + Math.cos(x * 0.002 + t * 0.11 + i) * 8;
        if (x === -40) ctx.moveTo(x + parX * (0.2 + i * 0.1), y);
        else ctx.lineTo(x + parX * (0.2 + i * 0.1), y);
      }
      ctx.stroke();
    }

    // 2) scrolling dust stars
    ctx.fillStyle = palette.gold;
    for (i = 0; i < stars.length; i++) {
      var st = stars[i];
      var sx = wrap(st.x + parX * st.z * 1.4, W);
      var sy = wrap(st.y + drift * Math.sin(t * 0.25 * st.sp + st.ph) * 6 - scrollK * H * 0.06 * st.z + parY * st.z, H);
      var tw = still ? 0.5 : 0.32 + 0.28 * Math.sin(t * 0.8 * st.sp + st.ph);
      ctx.globalAlpha = Math.max(0.08, tw * 0.5);
      ctx.beginPath();
      ctx.arc(sx, sy, st.r, 0, 6.2832);
      ctx.fill();
    }

    // node positions: slow drift + depth parallax + scroll wrap
    var pos = [];
    for (i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      pos.push({
        x: wrap(n.x + drift * Math.sin(t * 0.22 + n.ph) * 18 + n.vx * t * 6 + parX * n.z * 1.6, W),
        y: wrap(n.y + drift * Math.cos(t * 0.18 + n.ph * 1.3) * 14 + n.vy * t * 6 - scrollK * H * 0.09 * n.z + parY * n.z * 1.6, H),
        z: n.z, n: n
      });
    }

    // 3) knowledge network lines between close nodes
    for (i = 0; i < pos.length; i++) {
      for (j = i + 1; j < pos.length; j++) {
        var dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y;
        var d2 = dx * dx + dy * dy;
        if (d2 > maxDist * maxDist) continue;
        var d = Math.sqrt(d2);
        var al = 1 - d / maxDist;
        ctx.globalAlpha = al * al * 0.2 * (0.55 + 0.45 * Math.min(pos[i].z, pos[j].z));
        ctx.strokeStyle = (pos[i].n.kind && pos[j].n.kind) ? palette.sea : palette.gold;
        ctx.beginPath();
        ctx.moveTo(pos[i].x, pos[i].y);
        ctx.lineTo(pos[j].x, pos[j].y);
        ctx.stroke();
      }
    }

    // 4) pointer / touch link threads
    if (!still && pointer.on) {
      var pr = small ? 96 : 150;
      for (i = 0; i < pos.length; i++) {
        var pdx = pos[i].x - pointer.x, pdy = pos[i].y - pointer.y;
        var pd2 = pdx * pdx + pdy * pdy;
        if (pd2 >= pr * pr) continue;
        var pd = Math.sqrt(pd2);
        ctx.globalAlpha = (1 - pd / pr) * 0.34;
        ctx.strokeStyle = palette.sea;
        ctx.beginPath();
        ctx.moveTo(pointer.x, pointer.y);
        ctx.lineTo(pos[i].x, pos[i].y);
        ctx.stroke();
      }
    }

    // 5) nodes + soft pulse rings
    for (i = 0; i < pos.length; i++) {
      var pt = pos[i], nd = pt.n;
      var pulse = still ? 0 : Math.sin(t * 0.9 + nd.ph) * 0.5 + 0.5;
      ctx.strokeStyle = nd.kind ? palette.sea : palette.gold;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.globalAlpha = 0.3 + nd.z * 0.32;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, nd.r, 0, 6.2832);
      ctx.fill();
      if (!still && nd.kind && pulse > 0.55) {
        ctx.globalAlpha = (pulse - 0.55) * 0.35;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, nd.r + 4 + pulse * 6, 0, 6.2832);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function frame(ts) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = ts - lastTs;
    if (mqCompact.matches && dt < 30) return; // ~30fps on small screens
    lastTs = ts;
    px += (tx - px) * 0.08;
    py += (ty - py) * 0.08;
    doc.style.setProperty("--sg-px", px.toFixed(3));
    doc.style.setProperty("--sg-py", py.toFixed(3));
    draw(ts, false);
  }

  function start() {
    if (reduce || running || !ctx) return;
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

  if (canvas && ctx) {
    readPalette();
    resize();
    if (reduce) draw(0, true); else start();

    window.addEventListener("pointermove", function (e) {
      if (reduce) return;
      tx = clamp((e.clientX / W - 0.5) * 2, -1, 1);
      ty = clamp((e.clientY / H - 0.5) * 2, -1, 1);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.on = true;
    }, { passive: true });
    window.addEventListener("pointerdown", function (e) {
      if (reduce || e.pointerType !== "touch") return;
      tx = clamp((e.clientX / W - 0.5) * 2, -1, 1);
      ty = clamp((e.clientY / H - 0.5) * 2, -1, 1);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.on = true;
    }, { passive: true });
    var release = function (e) { if (e.pointerType === "touch") pointer.on = false; };
    window.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("pointercancel", release, { passive: true });
    doc.addEventListener("mouseleave", function () { pointer.on = false; tx = 0; ty = 0; });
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
        var max = doc.scrollHeight - window.innerHeight;
        scrollK = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
        doc.style.setProperty("--sg-scroll", scrollK.toFixed(3));
        if (reduce) draw(0, true);
      });
    }, { passive: true });

    var rTimer = 0;
    window.addEventListener("resize", function () {
      clearTimeout(rTimer);
      rTimer = setTimeout(resize, 140);
    }, { passive: true });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        stop();
        doc.classList.add("sg-paused");
      } else {
        doc.classList.remove("sg-paused");
        if (reduce) draw(0, true); else start();
      }
    });

    var onReduce = function (e) {
      reduce = !!e.matches;
      if (reduce) { stop(); draw(0, true); } else { start(); }
      if (reduce) cleanupPointerGlow();
    };
    if (mqReduce.addEventListener) mqReduce.addEventListener("change", onReduce);
    else if (mqReduce.addListener) mqReduce.addListener(onReduce);

    if (window.MutationObserver) {
      new MutationObserver(function () {
        readPalette();
        if (reduce) draw(0, true);
      }).observe(doc, { attributes: true, attributeFilter: ["data-theme"] });
    }
  }

  // --- cards: pointer-following border halo, touch/focus fallback ---
  var CARD_SEL = ".pv-latest-card, .pv-index-row, .pv-scrap, .pv-card, .pv-chat, .pv-result-card, .pv-source-card, .pv-compass-step, .pv-research-item, .pv-cite-block, .pv-cite-widget, .pv-def-block, .glossary-card, .library-card, .lingua-card-row, .gate-card, .portal-card, .tree-card, .tree-row, .scheme-card, .concept-main-card, .pv-tags > li, .pv-plate, .pv-featured, .pv-desk, .pv-assistant-hero";
  var SKIP_SEL = ".atlas-app, .atlas-cy, #cy, .pv-bg";
  var hoverCard = null, hoverRect = null, touchCard = null, touchTimer = 0;

  function glowCard(target) {
    if (!target || !target.closest) return null;
    var card = target.closest(CARD_SEL);
    if (!card || card.closest(SKIP_SEL)) return null;
    return card;
  }
  function ensureGlow(card) {
    if (!card || card.hasAttribute("data-sg-glow")) return;
    card.setAttribute("data-sg-glow", "");
    var g = document.createElement("span");
    g.className = "sg-glow";
    g.setAttribute("aria-hidden", "true");
    card.insertBefore(g, card.firstChild);
  }
  function setGlowAt(card, rect, cx, cy) {
    if (!rect || !rect.width || !rect.height) return;
    card.style.setProperty("--sg-mx", clamp(((cx - rect.left) / rect.width) * 100, 0, 100).toFixed(1) + "%");
    card.style.setProperty("--sg-my", clamp(((cy - rect.top) / rect.height) * 100, 0, 100).toFixed(1) + "%");
  }
  function cleanupPointerGlow() {
    if (hoverCard) hoverCard.classList.remove("is-glowing");
    if (touchCard) touchCard.classList.remove("is-glowing");
    hoverCard = null; hoverRect = null; touchCard = null;
  }

  function initGlows() {
    if (reduce) return;
    var list = document.querySelectorAll(CARD_SEL);
    for (var i = 0; i < list.length; i++) {
      if (!list[i].closest(SKIP_SEL)) ensureGlow(list[i]);
    }
  }

  document.addEventListener("pointerover", function (e) {
    if (reduce || e.pointerType === "touch") return;
    var card = glowCard(e.target);
    if (!card) return;
    ensureGlow(card);
    if (card !== hoverCard) {
      if (hoverCard) hoverCard.classList.remove("is-glowing");
      hoverCard = card;
      hoverRect = card.getBoundingClientRect();
    }
    setGlowAt(card, hoverRect, e.clientX, e.clientY);
    card.classList.add("is-glowing");
  }, { passive: true });

  document.addEventListener("pointermove", function (e) {
    if (reduce) return;
    if (e.pointerType === "touch") {
      if (touchCard) setGlowAt(touchCard, touchCard.getBoundingClientRect(), e.clientX, e.clientY);
      return;
    }
    if (hoverCard) setGlowAt(hoverCard, hoverRect, e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener("pointerout", function (e) {
    if (!hoverCard) return;
    var card = glowCard(e.target);
    if (card !== hoverCard) return;
    if (e.relatedTarget && hoverCard.contains(e.relatedTarget)) return;
    if (!hoverCard.contains(document.activeElement)) hoverCard.classList.remove("is-glowing");
    hoverCard = null;
    hoverRect = null;
  }, { passive: true });

  document.addEventListener("pointerdown", function (e) {
    if (reduce || e.pointerType !== "touch") return;
    var card = glowCard(e.target);
    if (!card) return;
    ensureGlow(card);
    setGlowAt(card, card.getBoundingClientRect(), e.clientX, e.clientY);
    card.classList.add("is-glowing");
    touchCard = card;
    clearTimeout(touchTimer);
    touchTimer = setTimeout(function () {
      if (touchCard) touchCard.classList.remove("is-glowing");
      touchCard = null;
    }, 900);
  }, { passive: true });
  document.addEventListener("pointerup", function (e) {
    if (e.pointerType !== "touch" || !touchCard) return;
    clearTimeout(touchTimer);
    var card = touchCard;
    touchTimer = setTimeout(function () {
      if (!card.contains(document.activeElement) && card !== hoverCard) card.classList.remove("is-glowing");
      if (touchCard === card) touchCard = null;
    }, 420);
  }, { passive: true });
  document.addEventListener("pointercancel", function () {
    if (touchCard) touchCard.classList.remove("is-glowing");
    touchCard = null;
  }, { passive: true });

  document.addEventListener("focusin", function (e) {
    if (reduce) return;
    var card = glowCard(e.target);
    if (!card) return;
    ensureGlow(card);
    card.style.setProperty("--sg-mx", "50%");
    card.style.setProperty("--sg-my", "0%");
    card.classList.add("is-glowing");
  });
  document.addEventListener("focusout", function (e) {
    var card = e.target && e.target.closest ? e.target.closest(CARD_SEL) : null;
    if (!card || reduce) return;
    setTimeout(function () {
      if (!card.contains(document.activeElement) && card !== hoverCard && card !== touchCard) {
        card.classList.remove("is-glowing");
      }
    }, 0);
  });
  window.addEventListener("scroll", function () { hoverRect = null; }, { passive: true });

  // --- one-time calm scroll reveal for sections and card grids ---
  function initReveal() {
    if (reduce || !("IntersectionObserver" in window)) return;
    var els = document.querySelectorAll(
      ".pv-wrap > section, .pv-wrap > .pv-cat-row, .glossary-grid > *, .library-grid > *, " +
      ".pv-latest-grid > *, .pv-index-row, .pv-result-card, .pv-compass-step, .pv-research-item, " +
      ".pv-source-card, .lingua-card-row, .gate-card, .portal-card, .tree-card, .scheme-card, " +
      ".pv-assistant-page > .pv-assistant-hero, .pv-assistant-page > .pv-chat, .pv-assistant-page > .pv-assistant-info, " +
      ".pv-def-block, .pv-cite-widget, .search-start"
    );
    if (!els.length) return;
    var pending = [];
    function show(el) {
      el.classList.add("is-in");
      io.unobserve(el);
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) show(en.target);
      });
    }, { threshold: 0.04, rootMargin: "0px 0px -4% 0px" });
    Array.prototype.forEach.call(els, function (el, i) {
      if (el.closest(SKIP_SEL)) return;
      if (el.classList.contains("pv-reveal") || el.classList.contains("pv-featured") || el.classList.contains("pv-desk")) return;
      if (el.classList.contains("pv-thread")) return;
      el.classList.add("sg-reveal");
      el.style.setProperty("--sg-d", ((i % 5) * 55) + "ms");
      pending.push(el);
      io.observe(el);
    });
    // Safety sweep: fast jumps (End key, scrollbar drag, anchor links) still
    // reveal everything that has reached or passed the viewport.
    var sweepTick = false;
    function sweep() {
      sweepTick = false;
      if (!pending.length) return;
      var limit = window.innerHeight * 0.94;
      pending = pending.filter(function (el) {
        if (el.classList.contains("is-in")) return false;
        if (el.getBoundingClientRect().top < limit) { show(el); return false; }
        return true;
      });
    }
    window.addEventListener("scroll", function () {
      if (sweepTick) return;
      sweepTick = true;
      requestAnimationFrame(sweep);
    }, { passive: true });
    sweep();
  }

  // --- press ripple at the pointer/touch point ---
  document.addEventListener("pointerdown", function (e) {
    if (reduce) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    var t = e.target && e.target.closest ? e.target.closest("a, button, summary, [role='button'], .pv-chip, .pv-cite-tab") : null;
    if (!t || t.disabled) return;
    if (t.closest(SKIP_SEL)) return;
    var r = document.createElement("span");
    r.className = "sg-tap";
    r.setAttribute("aria-hidden", "true");
    r.style.left = e.clientX + "px";
    r.style.top = e.clientY + "px";
    document.body.appendChild(r);
    setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 520);
  }, { passive: true });

  initGlows();
  initReveal();
})();
