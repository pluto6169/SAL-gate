// Living Library preview interactions (vanilla JS, progressive enhancement).
// - Warraq welcome on first visit only (sessionStorage flag).
// - Discovery Desk: debounced live search against /api/preview/search with
//   documented vs alternative-label separation, keyboard navigation
//   (ArrowUp/Down, Enter, Escape) and zero-result guidance (Warraq path).
// - Theme toggle reuses the sal-theme cookie of the production site.
// Everything degrades gracefully without JS: the form submits to /preview/.

(function () {
  "use strict";
  var doc = document.documentElement;

  // --- theme ---
  var themeBtn = document.getElementById("pv-theme");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var next = doc.dataset.theme === "light" ? "dark" : "light";
      doc.dataset.theme = next;
      try { localStorage.setItem("sal-theme", next); } catch (e) {}
      document.cookie = "sal-theme=" + next + "; Path=/; Max-Age=31536000; SameSite=Lax";
    });
  }

  // --- Warraq welcome (first visit in this session) ---
  var welcome = document.getElementById("pv-welcome");
  if (welcome) {
    var seen = false;
    try { seen = sessionStorage.getItem("pv-warraq-seen") === "1"; } catch (e) {}
    if (!seen) {
      welcome.hidden = false;
      var close = document.getElementById("pv-welcome-close");
      if (close) close.addEventListener("click", function () {
        welcome.hidden = true;
        try { sessionStorage.setItem("pv-warraq-seen", "1"); } catch (e) {}
      });
      try { sessionStorage.setItem("pv-warraq-seen", "1"); } catch (e) {}
    }
  }

  // --- gentle reveal on scroll ---
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduceMotion && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("pv-anim-in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll(".pv-card, .pv-featured").forEach(function (el) { io.observe(el); });
  }

  // --- Discovery Desk ---
  var q = document.getElementById("pv-q");
  var list = document.getElementById("pv-results");
  var live = document.getElementById("pv-results-live");
  var zero = document.getElementById("pv-zero");
  var form = document.getElementById("pv-search-form");
  if (!q || !list || !form) return;

  var langFilter = "all";
  var stateFilter = "all";
  var activeIndex = -1;
  var currentItems = [];
  var timer = null;
  var langQ = (new URLSearchParams(location.search).get("lang") || "ar");

  function setPressed(attr, value) {
    document.querySelectorAll("[data-pv-" + attr + "]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-pv-" + attr) === value));
    });
  }
  document.querySelectorAll("[data-pv-lang]").forEach(function (b) {
    b.addEventListener("click", function () { langFilter = b.getAttribute("data-pv-lang"); setPressed("lang", langFilter); runSearch(); });
  });
  document.querySelectorAll("[data-pv-state]").forEach(function (b) {
    b.addEventListener("click", function () { stateFilter = b.getAttribute("data-pv-state"); setPressed("state", stateFilter); runSearch(); });
  });

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function titleFor(item) {
    if (langFilter === "en") return item.en || item.ar || item.fr || item.public_id;
    if (langFilter === "fr") return item.fr || item.ar || item.en || item.public_id;
    return item.ar || item.en || item.fr || item.public_id;
  }

  function render(items) {
    currentItems = items;
    activeIndex = items.length ? 0 : -1;
    list.innerHTML = "";
    items.forEach(function (item, i) {
      var li = document.createElement("li");
      li.setAttribute("role", "option");
      li.id = "pv-opt-" + i;
      if (i === activeIndex) li.classList.add("pv-active");
      var isAlt = item.matched_type && item.matched_type !== "preferred";
      var kind = isAlt
        ? '<span class="pv-result-kind is-alt">' + (langQ === "en" ? "Alternative label" : langQ === "fr" ? "Libellé alternatif" : "تسمية بديلة") + "</span>"
        : '<span class="pv-result-kind">' + (langQ === "en" ? "Documented concept" : langQ === "fr" ? "Concept documenté" : "مفهوم موثق") + "</span>";
      var state = (!item.lifecycle_state || item.lifecycle_state === "published")
        ? '<span class="pv-state is-published">' + (langQ === "en" ? "Published" : langQ === "fr" ? "Publié" : "منشور") + "</span>"
        : '<span class="pv-state is-draft">' + (langQ === "en" ? "Draft" : langQ === "fr" ? "Brouillon" : "مسودة") + "</span>";
      var suffix = langQ && langQ !== "ar" ? "?lang=" + langQ : "";
      var prod = location.pathname !== "/preview/" && location.pathname !== "/preview";
      var href = item.canonical_url ? item.canonical_url + suffix : (prod ? "/c/" : "/preview/c/") + esc(item.public_id) + suffix;
      li.innerHTML = '<a tabindex="-1" href="' + href + '">' +
        "<strong>" + esc(titleFor(item)) + "</strong> " + kind + " " + state +
        '<div class="pv-trilingual" lang="en" dir="ltr">' + esc(item.en || "") + " · " + esc(item.fr || "") + "</div>" +
        (isAlt ? '<div class="pv-meta">' + esc(item.matched_text || "") + " (" + esc(item.matched_lang || "") + ")</div>" : "") +
        '<div class="pv-meta">' + esc(item.public_id) + "</div></a>";
      li.addEventListener("mouseenter", function () { setActive(i); });
      list.appendChild(li);
    });
    q.setAttribute("aria-expanded", items.length ? "true" : "false");
    if (live) live.textContent = items.length
      ? items.length + (langQ === "en" ? " results" : langQ === "fr" ? " résultats" : " نتيجة")
      : "";
    if (zero) zero.hidden = items.length > 0;
  }

  function setActive(i) {
    activeIndex = i;
    Array.prototype.forEach.call(list.children, function (li, idx) {
      li.classList.toggle("pv-active", idx === i);
      li.setAttribute("aria-selected", String(idx === i));
    });
    if (i >= 0) q.setAttribute("aria-activedescendant", "pv-opt-" + i);
    else q.removeAttribute("aria-activedescendant");
  }

  function runSearch() {
    var value = q.value.trim();
    if (value.length < 2) { render([]); return; }
    var params = new URLSearchParams({ q: value });
    if (langFilter !== "all") params.set("lang", langFilter);
    if (stateFilter !== "all") params.set("state", stateFilter);
    fetch((location.pathname.startsWith("/preview/") ? "/api/preview/search?" : "/api/search?") + params.toString(), { headers: { accept: "application/json" } })
      .then(function (r) { return r.json(); })
      .then(function (data) { render((data && data.items) || []); })
      .catch(function () { render([]); });
  }

  q.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (currentItems.length) setActive(Math.min(currentItems.length - 1, activeIndex + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(Math.max(0, activeIndex - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && currentItems[activeIndex]) {
      e.preventDefault();
      var suffix2 = langQ && langQ !== "ar" ? "?lang=" + langQ : "";
      location.href = (location.pathname.startsWith("/preview/") ? "/preview/c/" : "/c/") + currentItems[activeIndex].public_id + suffix2;
    } else if (e.key === "Escape") {
      list.innerHTML = "";
      q.setAttribute("aria-expanded", "false");
      q.removeAttribute("aria-activedescendant");
      activeIndex = -1;
    }
  });

  q.addEventListener("input", function () {
    if (timer) clearTimeout(timer);
    timer = setTimeout(runSearch, 180);
  });

  list.addEventListener("click", function (e) {
    var a = e.target.closest("a");
    if (a) { /* default navigation */ }
  });

  form.addEventListener("submit", function (e) {
    // With JS and an active option, Enter opens it; otherwise fall back to
    // the live results (no page reload needed for the prototype).
    if (activeIndex >= 0 && currentItems[activeIndex]) {
      e.preventDefault();
      var suffix = langQ && langQ !== "ar" ? "?lang=" + langQ : "";
      location.href = (location.pathname.startsWith("/preview/") ? "/preview/c/" : "/c/") + currentItems[activeIndex].public_id + suffix;
    } else if (q.value.trim().length >= 2) {
      e.preventDefault();
      runSearch();
    }
  });

  // Initial query from ?q= (shared links / no-JS GET fallback landing).
  var initial = new URLSearchParams(location.search).get("q");
  if (initial) { q.value = initial; runSearch(); }
})();

// --- visitor trail (sal-trail) + Ctrl+K palette ---
(function () {
  var TRAIL_KEY = "sal-trail";
  function readTrail() { try { var a = JSON.parse(sessionStorage.getItem(TRAIL_KEY) || "[]"); return Array.isArray(a) ? a.filter(function (x) { return x && x.id && x.title; }) : []; } catch (e) { return []; } }
  function writeTrail(items) { try { sessionStorage.setItem(TRAIL_KEY, JSON.stringify(items.slice(0, 8))); } catch (e) {} }
  var bar = document.getElementById("trail-bar"), box = document.getElementById("trail-items");
  function renderTrail() {
    if (!bar || !box) return;
    var items = readTrail();
    if (!items.length) { bar.hidden = true; return; }
    bar.hidden = false; box.innerHTML = "";
    items.forEach(function (item, i) {
      var a = document.createElement("a");
      a.href = item.url || ("/c/" + encodeURIComponent(item.id));
      a.textContent = item.title;
      if (i === items.length - 1) a.setAttribute("aria-current", "true");
      box.appendChild(a);
    });
  }
  var clearBtn = document.getElementById("trail-clear");
  if (clearBtn) clearBtn.addEventListener("click", function () { try { sessionStorage.removeItem(TRAIL_KEY); } catch (e) {} renderTrail(); });
  var h1 = document.querySelector("h1");
  var m = location.pathname.match(/^\/c\/(SAL-CON-\d{6})\/?$/);
  if (m && h1) {
    var items = readTrail().filter(function (x) { return x.id !== m[1]; });
    items.push({ id: m[1], title: h1.textContent.trim(), url: location.pathname });
    writeTrail(items);
  }
  renderTrail();

  var backdrop = document.getElementById("pv-palette-backdrop");
  var pinput = document.getElementById("pv-palette-input");
  var pres = document.getElementById("pv-palette-results");
  var pempty = document.getElementById("pv-palette-empty");
  var pclose = document.getElementById("pv-palette-close");
  var prod = location.pathname.indexOf("/preview") !== 0;
  function psearch(q) {
    if (!backdrop || q.trim().length < 2) { if (pres) pres.innerHTML = ""; return Promise.resolve(); }
    var params = new URLSearchParams({ q: q.trim() });
    return fetch((prod ? "/api/search?" : "/api/preview/search?") + params.toString(), { headers: { accept: "application/json" } })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var items = (data && data.items) || [];
        pres.innerHTML = "";
        items.slice(0, 8).forEach(function (it, i) {
          var li = document.createElement("li");
          var a = document.createElement("a");
          var title = it.ar || it.en || it.fr || it.public_id;
          var href = it.canonical_url || ((prod ? "/c/" : "/preview/c/") + it.public_id);
          a.href = href; a.textContent = title;
          li.appendChild(a); pres.appendChild(li);
        });
        if (pempty) pempty.hidden = items.length > 0;
      }).catch(function () { pres.innerHTML = ""; });
  }
  function openPalette() { if (!backdrop) return; backdrop.hidden = false; if (pinput) { pinput.value = ""; pinput.focus(); } }
  function closePalette() { if (backdrop) backdrop.hidden = true; }
  if (pinput) {
    var pt = null;
    pinput.addEventListener("input", function () { clearTimeout(pt); pt = setTimeout(function () { psearch(pinput.value); }, 150); });
  }
  if (pclose) pclose.addEventListener("click", closePalette);
  if (backdrop) backdrop.addEventListener("click", function (e) { if (e.target === backdrop) closePalette(); });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (backdrop && backdrop.hidden) openPalette(); else closePalette(); }
    if (e.key === "Escape") closePalette();
  });
})();
