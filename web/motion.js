// SAL Gate — living motion layer (vanilla, progressive enhancement).
// The real-sky background and its parallax live in /sky.js; this file adds:
// - Cards: pointer-following gold halo (border ring) + touch/focus fallback.
// - One-time calm scroll reveal for sections/cards.
// - Press ripple at the pointer/touch point.
// Respects prefers-reduced-motion (no halos, no ripple, content always shown).
// No external libraries, no network requests, no layout reads in a loop.

(function () {
  "use strict";
  var doc = document.documentElement;
  if (!doc || !document.body) return;

  var mqReduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var reduce = !!mqReduce.matches;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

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

  var onReduce = function (e) {
    reduce = !!e.matches;
    if (reduce) cleanupPointerGlow();
    else initGlows();
  };
  if (mqReduce.addEventListener) mqReduce.addEventListener("change", onReduce);
  else if (mqReduce.addListener) mqReduce.addListener(onReduce);
})();
