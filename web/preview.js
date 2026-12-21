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

  // --- living motion: reveal, threads, counters, parallax, reading ink ---
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var smallScreen = window.matchMedia("(max-width: 640px)").matches;
  document.body.classList.add("pv-ready");
  if (!reduceMotion && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add("pv-anim-in");
        if (en.target.classList.contains("pv-thread")) en.target.classList.add("is-drawn");
        io.unobserve(en.target);
      });
    }, { threshold: 0.12 });
    var revealEls = document.querySelectorAll(".pv-card, .pv-featured, .pv-desk, .pv-scrap, .pv-thread");
    Array.prototype.forEach.call(revealEls, function (el, idx) {
      if (el.classList.contains("pv-thread")) { io.observe(el); return; }
      el.classList.add("pv-reveal");
      el.style.setProperty("--pv-delay", ((idx % 6) * 70) + "ms");
      io.observe(el);
    });
  }
  // Counters: count up once when visible.
  if (!reduceMotion && "IntersectionObserver" in window) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        cio.unobserve(en.target);
        var el = en.target, target = parseInt(el.textContent.replace(/[^0-9]/g, ""), 10);
        if (!isFinite(target) || target <= 0) return;
        if (target <= 1) { el.textContent = String(target); return; }
        var t0 = null;
        function step(ts) {
          if (!t0) t0 = ts;
          var k = Math.min(1, (ts - t0) / 1100);
          el.textContent = String(Math.round(target * (1 - Math.pow(1 - k, 3))));
          if (k < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    }, { threshold: 0.4 });
    document.querySelectorAll(".pv-stats dd, .pv-core-num, .pv-band dd[data-count]").forEach(function (dd) { cio.observe(dd); });
  }
  // Parallax: max 8px, desktop only, rAF-throttled transform only.
  if (!reduceMotion && !smallScreen && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var bgItems = document.querySelectorAll(".pv-bg-item");
    var px = 0, py = 0, rafPending = false;
    function applyParallax() {
      rafPending = false;
      bgItems.forEach(function (el) {
        var d = parseFloat(el.style.getPropertyValue("--pv-depth") || "0.5");
        el.style.translate = (px * 8 * d).toFixed(1) + "px " + (py * 8 * d).toFixed(1) + "px";
      });
    }
    document.addEventListener("mousemove", function (e) {
      px = (e.clientX / window.innerWidth - 0.5) * 2;
      py = (e.clientY / window.innerHeight - 0.5) * 2;
      if (!rafPending) { rafPending = true; requestAnimationFrame(applyParallax); }
    }, { passive: true });
  }
  var relItems = document.querySelectorAll(".pv-relations li");
  if (relItems.length && !reduceMotion) {
    var litAt = 0;
    var litTimer = setInterval(function () {
      relItems.forEach(function (li, i) { li.classList.toggle("pv-lit", i <= litAt); });
      litAt += 1;
      if (litAt >= relItems.length) clearInterval(litTimer);
    }, 450);
  }

  // --- Discovery Desk ---
  var q = document.getElementById("pv-q");
  var list = document.getElementById("pv-results");
  var live = document.getElementById("pv-results-live");
  var zero = document.getElementById("pv-zero");
  var form = document.getElementById("pv-search-form");
  // Reading progress bar + lit relation trail (concept pages).
  var progBar = document.querySelector(".pv-progress i");
  if (progBar && !reduceMotion) {
    var ticking = false;
    function updProg() {
      ticking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var k = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progBar.style.transform = "scaleX(" + k + ")";
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(updProg); }
    }, { passive: true });
    updProg();
  }
  if (!q || !list || !form) return;

  var langFilter = "all";
  var stateFilter = "all";
  var typeFilter = "all";
  var lastData = { items: [], sources: [], tags: [] };
  var RECENT_KEY = "sal-recent-queries";
  var activeIndex = -1;
  var currentItems = [];
  var timer = null;
  var submitted = false;
  var langQ = (new URLSearchParams(location.search).get("lang") || "ar");
  var ZERO_TEXT = {
    ar: { title: "لا نتائج مطابقة لهذا الاستعلام في المحتوى المنشور.", hint: "جرّب كلمة أقصر، أو تحقق من الإملاء، أو تصفّح المفاهيم المقترحة أدناه." },
    en: { title: "No matching results in the published content for this query.", hint: "Try a shorter word, check the spelling, or browse the suggested concepts below." },
    fr: { title: "Aucun résultat dans le contenu publié pour cette recherche.", hint: "Essayez un mot plus court, vérifiez l’orthographe, ou parcourez les concepts suggérés ci-dessous." }
  };
  function ensureZero() {
    if (!zero || zero.childElementCount) return;
    var copy = ZERO_TEXT[langQ] || ZERO_TEXT.ar;
    var wrap = document.createElement("div");
    var p1 = document.createElement("p"); p1.textContent = copy.title;
    var p2 = document.createElement("p"); p2.className = "pv-hint"; p2.textContent = copy.hint;
    var sug = document.createElement("p"); sug.id = "pv-suggestions"; sug.className = "pv-suggestions";
    wrap.appendChild(p1); wrap.appendChild(p2); wrap.appendChild(sug);
    zero.appendChild(wrap);
  }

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
  document.querySelectorAll("[data-pv-type]").forEach(function (b) {
    b.addEventListener("click", function () { typeFilter = b.getAttribute("data-pv-type") || "all"; setPressed("type", typeFilter); renderFiltered(); });
  });

  function recentRead() {
    try { var a = JSON.parse(sessionStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(a) ? a.filter(function (x) { return typeof x === "string" && x.trim(); }).slice(0, 3) : []; } catch (e) { return []; }
  }
  function recentSave(value) {
    var v = String(value || "").trim();
    if (v.length < 2) return;
    var items = recentRead().filter(function (x) { return x !== v; });
    items.unshift(v);
    try { sessionStorage.setItem(RECENT_KEY, JSON.stringify(items.slice(0, 3))); } catch (e) {}
    renderRecent();
  }
  function renderRecent() {
    var host = document.getElementById("pv-recent-queries");
    if (!host) return;
    var items = recentRead();
    host.innerHTML = "";
    host.hidden = items.length === 0;
    if (!items.length) return;
    var label = document.createElement("span"); label.className = "pv-recent-label";
    label.textContent = langQ === "en" ? "Recent searches:" : langQ === "fr" ? "Recherches récentes :" : "آخر عمليات البحث:";
    host.appendChild(label);
    items.forEach(function (v) {
      var b = document.createElement("button"); b.type = "button"; b.className = "pv-chip pv-recent-chip"; b.setAttribute("data-pv-recent-query", v); b.textContent = v;
      b.addEventListener("click", function () { q.value = v; submitted = true; runSearch(); q.focus(); });
      host.appendChild(b);
    });
    var clear = document.createElement("button"); clear.type = "button"; clear.className = "pv-chip pv-recent-clear"; clear.setAttribute("data-pv-recent-clear", "");
    clear.textContent = langQ === "en" ? "Clear" : langQ === "fr" ? "Effacer" : "مسح";
    clear.addEventListener("click", function () { try { sessionStorage.removeItem(RECENT_KEY); } catch (e) {} renderRecent(); });
    host.appendChild(clear);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function titleFor(item) {
    if (item.kind === "source") return item.title || item.public_id;
    if (item.kind === "tag") return item.text || item.slug;
    if (langFilter === "en") return item.en || item.ar || item.fr || item.public_id;
    if (langFilter === "fr") return item.fr || item.ar || item.en || item.public_id;
    return item.ar || item.en || item.fr || item.public_id;
  }

  function reasonText(item) {
    var r = item.reason || (item.kind === "source" ? "source" : item.kind === "tag" ? "tag" : "definition");
    var mt = item.matched_text || item.title || item.text || "";
    var ml = item.matched_lang || item.lang || "";
    var prefix = langQ === "en" ? "Match:" : langQ === "fr" ? "Correspondance :" : "سبب المطابقة:";
    var map = {
      name: langQ === "en" ? "preferred label" : langQ === "fr" ? "libellé préféré" : "التسمية المفضلة",
      alt: langQ === "en" ? "alternative label" : langQ === "fr" ? "libellé alternatif" : "تسمية بديلة",
      definition: langQ === "en" ? "definition text" : langQ === "fr" ? "texte de la définition" : "نص التعريف",
      tag: langQ === "en" ? "tag" : langQ === "fr" ? "mot-clé" : "وسم",
      relation: langQ === "en" ? "related concept" : langQ === "fr" ? "concept lié" : "علاقة",
      source: langQ === "en" ? "source title" : langQ === "fr" ? "titre de la source" : "عنوان المصدر",
      code: langQ === "en" ? "concept code" : langQ === "fr" ? "code du concept" : "رمز المفهوم",
      close: langQ === "en" ? "close spelling" : langQ === "fr" ? "orthographe proche" : "تشابه إملائي"
    };
    var base = map[r] || map.definition;
    if ((r === "name" || r === "alt") && ml && langQ && ml !== langQ) {
      base = langQ === "en" ? "foreign title" : langQ === "fr" ? "titre étranger" : "عنوان أجنبي";
    }
    var extra = mt && r !== "code" && r !== "definition" ? " «" + mt + "»" : "";
    return prefix + " " + base + extra;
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
      var isSource = item.kind === "source" || item.matched_type === "source";
      var isTag = item.kind === "tag" || item.matched_type === "tag";
      var kind = isSource
        ? '<span class="pv-result-kind is-source">' + (langQ === "en" ? "Source" : langQ === "fr" ? "Source" : "مصدر") + "</span>"
        : isTag
          ? '<span class="pv-result-kind is-tag">' + (langQ === "en" ? "Tag" : langQ === "fr" ? "Mot-clé" : "وسم") + "</span>"
          : isAlt
            ? '<span class="pv-result-kind is-alt">' + (langQ === "en" ? "Alternative label" : langQ === "fr" ? "Libellé alternatif" : "تسمية بديلة") + "</span>"
            : '<span class="pv-result-kind is-doc">' + (langQ === "en" ? "Documented concept" : langQ === "fr" ? "Concept documenté" : "مفهوم موثق") + "</span>";
      var state = (!item.lifecycle_state || item.lifecycle_state === "published")
        ? '<span class="pv-state is-published">' + (langQ === "en" ? "Published" : langQ === "fr" ? "Publié" : "منشور") + "</span>"
        : '<span class="pv-state is-draft">' + (langQ === "en" ? "Draft" : langQ === "fr" ? "Brouillon" : "مسودة") + "</span>";
      var suffix = langQ && langQ !== "ar" ? "?lang=" + langQ : "";
      var prod = location.pathname !== "/preview/" && location.pathname !== "/preview";
      var href = item.canonical_url ? item.canonical_url + suffix : (prod ? "/c/" : "/preview/c/") + esc(item.public_id) + suffix;
      var metaId = isSource || isTag ? (item.public_id || item.slug || "") : item.public_id;
      li.innerHTML = '<a tabindex="-1" href="' + href + '">' +
        "<strong>" + esc(titleFor(item)) + "</strong> " + kind + " " + (isSource || isTag ? "" : state) +
        (isSource || isTag ? '<div class="pv-meta">' + esc(item.year != null ? item.year : (item.count != null ? item.count : "")) + "</div>" : '<div class="pv-trilingual" lang="en" dir="ltr">' + esc(item.en || "") + " · " + esc(item.fr || "") + "</div>") +
        (isAlt ? '<div class="pv-meta">' + esc(item.matched_text || "") + " (" + esc(item.matched_lang || "") + ")</div>" : "") +
        '<div class="pv-match-reason" data-match-reason>' + esc(reasonText(item)) + "</div>" +
        '<div class="pv-meta">' + esc(metaId) + "</div></a>";
      li.addEventListener("mouseenter", function () { setActive(i); });
      list.appendChild(li);
    });
    q.setAttribute("aria-expanded", items.length ? "true" : "false");
    if (live) live.textContent = items.length
      ? items.length + (langQ === "en" ? " results" : langQ === "fr" ? " résultats" : " نتيجة")
      : "";
    var deskStart = document.getElementById("pv-desk-start");
    var searched = submitted && q.value.trim().length >= 2;
    if (deskStart) deskStart.hidden = searched || items.length > 0;
    if (zero) {
      zero.hidden = !(searched && items.length === 0);
      if (!zero.hidden) ensureZero();
    }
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

  function renderFiltered() {
    var out = [];
    (lastData.items || []).forEach(function (it) { if (typeFilter === "all" || typeFilter === "concept") out.push(it); });
    (lastData.sources || []).forEach(function (it) { if (typeFilter === "all" || typeFilter === "source") out.push({ kind: "source", public_id: it.public_id, title: it.title, canonical_url: it.href, year: it.year, reason: "source", matched_text: it.title }); });
    (lastData.tags || []).forEach(function (it) { if (typeFilter === "all" || typeFilter === "tag") out.push({ kind: "tag", slug: it.slug, text: it.text, canonical_url: it.href, count: it.count, reason: "tag", matched_text: it.text }); });
    render(out);
  }

  function renderSuggestions(sug) {
    var host = document.getElementById("pv-suggestions");
    if (!host) return;
    host.innerHTML = "";
    if (!sug || !sug.length) return;
    var label = langQ === "en" ? "Did you mean" : langQ === "fr" ? "Vouliez-vous dire" : "هل تقصد";
    var prod2 = location.pathname.indexOf("/preview") !== 0;
    host.textContent = label + ": ";
    sug.forEach(function (s2, i) {
      var a = document.createElement("a");
      var suffix = langQ && langQ !== "ar" ? "?lang=" + langQ : "";
      a.href = (s2.canonical_url || (prod2 ? "/c/" : "/preview/c/") + s2.public_id) + suffix;
      a.textContent = (langQ === "en" ? (s2.en || s2.ar) : (s2.ar || s2.en)) || s2.public_id;
      host.appendChild(a);
      if (i < sug.length - 1) host.appendChild(document.createTextNode(" · "));
    });
  }
  document.querySelectorAll("[data-pv-example]").forEach(function (b) {
    b.addEventListener("click", function () { q.value = b.getAttribute("data-pv-example") || ""; submitted = true; recentSave(q.value); runSearch(); q.focus(); });
  });

  function runSearch() {
    var value = q.value.trim();
    if (value.length < 2) { lastData = { items: [], sources: [], tags: [] }; render([]); return; }
    var params = new URLSearchParams({ q: value });
    if (langFilter !== "all") params.set("lang", langFilter);
    if (stateFilter !== "all") params.set("state", stateFilter);
    fetch((location.pathname.startsWith("/preview/") ? "/api/preview/search?" : "/api/search?") + params.toString(), { headers: { accept: "application/json" } })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        lastData = { items: (data && data.items) || [], sources: (data && data.sources) || [], tags: (data && data.tags) || [] };
        renderFiltered();
        renderSuggestions(data && data.suggestions);
      })
      .catch(function () { lastData = { items: [], sources: [], tags: [] }; render([]); });
  }
  renderRecent();

  q.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (currentItems.length) setActive(Math.min(currentItems.length - 1, activeIndex + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(Math.max(0, activeIndex - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && currentItems[activeIndex]) {
      e.preventDefault();
      recentSave(q.value);
      var suffix2 = langQ && langQ !== "ar" ? "?lang=" + langQ : "";
      var chosen = currentItems[activeIndex];
      location.href = chosen.kind === "source" || chosen.kind === "tag" ? (chosen.canonical_url || "/") + suffix2 : (chosen.canonical_url ? chosen.canonical_url : (location.pathname.startsWith("/preview/") ? "/preview/c/" : "/c/") + chosen.public_id) + suffix2;
    } else if (e.key === "Escape") {
      list.innerHTML = "";
      if (zero) zero.hidden = true;
      q.setAttribute("aria-expanded", "false");
      q.removeAttribute("aria-activedescendant");
      activeIndex = -1;
    }
  });

  q.addEventListener("input", function () {
    submitted = false;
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
      recentSave(q.value);
      var suffix = langQ && langQ !== "ar" ? "?lang=" + langQ : "";
      var chosen = currentItems[activeIndex];
      location.href = chosen.kind === "source" || chosen.kind === "tag" ? (chosen.canonical_url || "/") + suffix : (chosen.canonical_url ? chosen.canonical_url : (location.pathname.startsWith("/preview/") ? "/preview/c/" : "/c/") + chosen.public_id) + suffix;
    } else if (q.value.trim().length >= 2) {
      e.preventDefault();
      submitted = true;
      recentSave(q.value);
      runSearch();
    }
  });

  // Initial query from ?q= (shared links / no-JS GET fallback landing).
  var initial = new URLSearchParams(location.search).get("q");
  if (initial) { q.value = initial; submitted = true; recentSave(initial); runSearch(); }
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
    if (!items.length) { if (bar.dataset.readingOnly) bar.hidden = false; else bar.hidden = true; return; }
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
  function syncSharedBar() {
    var barEl = document.getElementById("trail-bar");
    var readingWrap = document.getElementById("pv-reading");
    if (!barEl || !readingWrap) return;
    var hasTrail = readTrail().length > 0;
    var readKeys = "sal-reading-list";
    var n = 0;
    try { var a = JSON.parse(sessionStorage.getItem(readKeys) || "[]"); n = Array.isArray(a) ? a.length : 0; } catch (e) {}
    barEl.hidden = !(hasTrail || n > 0);
    readingWrap.hidden = !(n > 0);
    barEl.dataset.readingOnly = n > 0 ? "1" : "";
  }
  window.__salSyncSharedBar = syncSharedBar;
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

// --- reading list (sessionStorage only; never sent to the server) ---
(function () {
  var KEY = "sal-reading-list";
  var langQ = (new URLSearchParams(location.search).get("lang") || "ar");
  var L = {
    remove: langQ === "en" ? "Remove" : langQ === "fr" ? "Retirer" : "حذف",
    saved: langQ === "en" ? "Saved to your list ✓" : langQ === "fr" ? "Enregistré ✓" : "محفوظ في قائمتي ✓",
    save: langQ === "en" ? "Save to my list" : langQ === "fr" ? "Ajouter à ma liste" : "احفظ في قائمتي",
    none: langQ === "en" ? "No concepts saved this session." : langQ === "fr" ? "Aucun concept enregistré." : "لا مفاهيم محفوظة في هذه الجلسة."
  };
  function read() { try { var a = JSON.parse(sessionStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a.filter(function (x) { return x && x.id && x.title; }) : []; } catch (e) { return []; } }
  function write(items) { try { sessionStorage.setItem(KEY, JSON.stringify(items.slice(0, 50))); } catch (e) {} }
  function esc2(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var wrap = document.getElementById("pv-reading");
  var toggle = document.getElementById("pv-reading-toggle");
  var panel = document.getElementById("pv-reading-panel");
  var ul = document.getElementById("pv-reading-items");
  var empty = document.getElementById("pv-reading-empty");
  var clearBtn = document.getElementById("pv-reading-clear");
  var countEl = document.getElementById("pv-reading-count");
  var note = document.getElementById("pv-reading-note");
  function renderList() {
    var items = read();
    if (wrap) wrap.hidden = false;
    if (countEl) countEl.textContent = String(items.length);
    if (note) note.textContent = items.length ? (items.length + (langQ === "en" ? " saved this session" : langQ === "fr" ? " enregistrés" : " مفاهيم محفوظة في هذه الجلسة (sessionStorage فقط، لا تُرسل للسيرفر)")) : "";
    if (!ul) return;
    ul.innerHTML = "";
    items.forEach(function (it) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = it.url; a.textContent = it.title;
      var rm = document.createElement("button");
      rm.type = "button"; rm.className = "pv-btn-ghost pv-reading-remove"; rm.textContent = L.remove;
      rm.setAttribute("aria-label", L.remove + ": " + it.title);
      rm.addEventListener("click", function () { write(read().filter(function (x) { return x.id !== it.id; })); renderList(); syncSaveButtons(); syncShared(); });
      li.appendChild(a); li.appendChild(document.createTextNode(" ")); li.appendChild(rm);
      ul.appendChild(li);
    });
    if (empty) empty.hidden = items.length > 0;
  }
  function syncSaveButtons() {
    var ids = read().map(function (x) { return x.id; });
    document.querySelectorAll("[data-pv-save]").forEach(function (b) {
      var on = ids.indexOf(b.getAttribute("data-pv-id")) >= 0;
      b.textContent = on ? L.saved : L.save;
      b.setAttribute("aria-pressed", String(on));
    });
  }
  document.querySelectorAll("[data-pv-save]").forEach(function (b) {
    b.addEventListener("click", function () {
      var id = b.getAttribute("data-pv-id"), title = b.getAttribute("data-pv-title") || id || "";
      var url = b.getAttribute("data-pv-url") || ("/c/" + id);
      var items = read();
      var has = items.some(function (x) { return x.id === id; });
      if (has) write(items.filter(function (x) { return x.id !== id; }));
      else { items.push({ id: id, title: title, url: url }); write(items); }
      renderList(); syncSaveButtons(); syncShared();
      if (panel && !has) { panel.hidden = false; if (toggle) toggle.setAttribute("aria-expanded", "true"); var f0 = panel.querySelector("a, button"); if (f0) f0.focus(); }
    });
  });
  function closePanel(refocus) {
    if (!panel) return;
    panel.hidden = true;
    if (toggle) toggle.setAttribute("aria-expanded", "false");
    if (refocus && toggle) toggle.focus();
  }
  if (toggle && panel) toggle.addEventListener("click", function () {
    var open = panel.hidden;
    if (!open) { closePanel(false); return; }
    renderList();
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    var first = panel.querySelector("a, button");
    if (first) first.focus();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && panel && !panel.hidden) { e.preventDefault(); closePanel(true); }
  });
  if (clearBtn) clearBtn.addEventListener("click", function () { write([]); renderList(); syncSaveButtons(); syncShared(); });
  function syncShared() { if (window.__salSyncSharedBar) window.__salSyncSharedBar(); }
  renderList(); syncSaveButtons(); syncShared();

  // --- discover a related concept ---
  document.querySelectorAll("[data-pv-discover]").forEach(function (b) {
    b.addEventListener("click", function () {
      var from = b.getAttribute("data-pv-from") || "";
      var prod = location.pathname.indexOf("/preview") !== 0;
      var base = prod ? "/api/discover" : "/api/preview/discover";
      fetch(base + "?from=" + encodeURIComponent(from) + "&lang=" + langQ, { headers: { accept: "application/json" } })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (d && d.concept && d.concept.href) location.href = d.concept.href; })
        .catch(function () {});
    });
  });

  // --- citation formats: tabs + copy (progressive enhancement; without JS all formats stay visible) ---
  document.querySelectorAll("[data-pv-cite]").forEach(function (widget) {
    var tabs = Array.prototype.slice.call(widget.querySelectorAll("[data-pv-cite-tab]"));
    var panels = Array.prototype.slice.call(widget.querySelectorAll("[data-pv-cite-panel]"));
    function activate(id) {
      tabs.forEach(function (t) {
        var on = t.getAttribute("data-pv-cite-tab") === id;
        t.setAttribute("aria-selected", String(on));
        t.setAttribute("tabindex", on ? "0" : "-1");
      });
      panels.forEach(function (p) {
        p.classList.toggle("is-active", p.getAttribute("data-pv-cite-panel") === id);
      });
    }
    tabs.forEach(function (tab, idx) {
      tab.addEventListener("click", function () { activate(tab.getAttribute("data-pv-cite-tab")); });
      tab.addEventListener("keydown", function (e) {
        var next = null;
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          var step = (e.key === "ArrowRight") === (doc.dir === "rtl") ? -1 : 1;
          next = tabs[(idx + step + tabs.length) % tabs.length];
        } else if (e.key === "Home") next = tabs[0];
        else if (e.key === "End") next = tabs[tabs.length - 1];
        if (!next) return;
        e.preventDefault();
        activate(next.getAttribute("data-pv-cite-tab"));
        next.focus();
      });
    });
    widget.querySelectorAll("[data-pv-copy]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var panel = btn.closest ? btn.closest("[data-pv-cite-panel]") : null;
        var textEl = panel ? panel.querySelector(".pv-cite-text") : null;
        var text = textEl ? textEl.textContent : "";
        var done = btn.getAttribute("data-pv-copied") || "تم نسخ الاستشهاد. راجع الصيغة والبيانات قبل الإدراج النهائي.";
        var failed = btn.getAttribute("data-pv-failed") || done;
        var status = panel ? panel.querySelector(".pv-cite-done") : null;
        var original = btn.textContent;
        function finish(ok) {
          btn.textContent = ok ? done : failed;
          btn.classList.toggle("is-copied", ok);
          if (status) { status.hidden = !ok; status.textContent = ok ? done : ""; }
          window.setTimeout(function () {
            btn.textContent = original;
            btn.classList.remove("is-copied");
            if (status) status.hidden = true;
          }, 2000);
        }
        function fallback() {
          var area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "");
          area.className = "pv-cite-fallback";
          document.body.appendChild(area);
          area.select();
          var ok = false;
          try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
          area.remove();
          return ok;
        }
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(function () { finish(true); }, function () { finish(fallback()); });
        } else {
          finish(fallback());
        }
      });
    });
    // Only enhance to tabs after handlers are wired; without JS all formats stay visible.
    widget.classList.add("is-tabs");
    if (tabs.length) activate(tabs[0].getAttribute("data-pv-cite-tab"));
  });

  // --- used-by reference list ---
  var refHost = document.getElementById("pv-ref-list");
  document.querySelectorAll("[data-pv-ref]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      if (!refHost) return;
      var ref = a.getAttribute("data-pv-ref") || "";
      var prod = location.pathname.indexOf("/preview") !== 0;
      var base = prod ? "/api/source-concepts" : "/api/preview/source-concepts";
      refHost.hidden = false;
      refHost.innerHTML = (langQ === "en" ? "Loading…" : langQ === "fr" ? "Chargement…" : "جارٍ التحميل…");
      fetch(base + "?ref=" + encodeURIComponent(ref) + "&lang=" + langQ, { headers: { accept: "application/json" } })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d || !d.source) { refHost.innerHTML = esc2(L.none); return; }
          var head = d.source.label + " · " + d.source.public_id + " — " + (langQ === "en" ? "concepts using this reference" : langQ === "fr" ? "concepts utilisant cette référence" : "مفاهيم تستخدم هذا المرجع") + " (" + (d.items || []).length + ")";
          var html = "<p><strong>" + esc2(head) + "</strong></p>";
          if (d.source.title) html += "<p class=\"pv-hint\">" + esc2(d.source.title) + "</p>";
          html += "<ul class=\"pv-ref-concepts\">" + (d.items || []).map(function (it) {
            var t2 = langQ === "en" ? (it.en || it.ar) : (it.ar || it.en) || it.public_id;
            return "<li><a href=\"" + esc2(it.href || "#") + "\">" + esc2(t2) + "</a> <span class=\"pv-meta\">" + esc2(it.public_id) + "</span></li>";
          }).join("") + "</ul>";
          refHost.innerHTML = html;
          refHost.scrollIntoView({ block: "nearest" });
        })
        .catch(function () { refHost.innerHTML = esc2(L.none); });
    });
  });
})();


// --- concept page: copy-link + side-index scroll spy (progressive enhancement) ---
(function () {
  // Copy permanent link. No JS: the cite section still shows the URL text.
  document.querySelectorAll("[data-pv-copy-link]").forEach(function (b) {
    b.addEventListener("click", function () {
      var url = b.getAttribute("data-pv-url") || location.href;
      var done = b.parentNode ? b.parentNode.querySelector("[data-pv-copy-done]") : null;
      function show() { if (done) { done.hidden = false; setTimeout(function () { done.hidden = true; }, 2200); } }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(show, show);
      } else {
        var ta = document.createElement("textarea");
        ta.value = url; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); } catch (e) {}
        document.body.removeChild(ta); show();
      }
    });
  });
  // Scroll spy for the side index. Links are plain anchors without JS.
  var toc = document.querySelector("[data-pv-toc]");
  if (!toc || !("IntersectionObserver" in window)) return;
  var links = Array.prototype.slice.call(toc.querySelectorAll("[data-pv-toc-link]"));
  var byId = {};
  links.forEach(function (a) { byId[a.getAttribute("data-pv-toc-link")] = a; });
  var visible = {};
  function paint() {
    var current = "";
    links.forEach(function (a) {
      var id = a.getAttribute("data-pv-toc-link");
      if (visible[id]) current = id;
    });
    links.forEach(function (a) {
      var on = a.getAttribute("data-pv-toc-link") === current;
      a.classList.toggle("is-current", on);
      if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { visible[en.target.id] = en.isIntersecting; });
    paint();
  }, { rootMargin: "-12% 0px -70% 0px", threshold: 0 });
  links.forEach(function (a) {
    var el = document.getElementById(a.getAttribute("data-pv-toc-link"));
    if (el) io.observe(el);
  });
  paint();
})();

// --- research page: copy citation text and copy the full search link ---
(function () {
  function copyWithFallback(text, finish) {
    function fallback() {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      area.remove();
      finish(ok);
    }
    if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { finish(true); }, fallback);
    } else {
      fallback();
    }
  }
  document.querySelectorAll("[data-research-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var row = btn.closest ? btn.closest("[data-research-cite-row]") : null;
      var textEl = row ? row.querySelector(".pv-research-cite-text") : null;
      var text = textEl ? textEl.textContent || "" : "";
      var done = btn.getAttribute("data-copied") || "Copied";
      var failed = btn.getAttribute("data-failed") || done;
      var status = row ? row.querySelector(".pv-research-copy-done") : null;
      var original = btn.textContent;
      copyWithFallback(text, function (ok) {
        btn.textContent = ok ? done : failed;
        btn.classList.toggle("is-copied", ok);
        if (status) { status.hidden = !ok; status.textContent = ok ? done : ""; }
        window.setTimeout(function () {
          btn.textContent = original;
          btn.classList.remove("is-copied");
          if (status) status.hidden = true;
        }, 2000);
      });
    });
  });
  document.querySelectorAll("[data-research-share], [data-compass-share]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var share = btn.getAttribute("data-share-url") || location.href;
      var done = btn.getAttribute("data-copied") || "Copied";
      var failed = btn.getAttribute("data-failed") || done;
      var host = btn.parentNode;
      var status = host ? host.querySelector(".pv-research-copy-done") : null;
      var original = btn.textContent;
      copyWithFallback(share, function (ok) {
        btn.textContent = ok ? done : failed;
        if (status) { status.hidden = !ok; status.textContent = ok ? done : ""; }
        window.setTimeout(function () {
          btn.textContent = original;
          if (status) status.hidden = true;
        }, 2200);
      });
    });
  });
})();


// --- compass page: local step progress (localStorage only, no account) ---
(function () {
  var root = document.querySelector("[data-compass]");
  if (!root) return;
  var key = root.getAttribute("data-compass-key") || "path";
  var storageKey = "sal-compass:v1:" + key;
  var steps = Array.prototype.slice.call(root.querySelectorAll("[data-compass-step-id]"));
  var total = steps.length;
  var bar = root.parentNode ? root.parentNode.querySelector("[data-compass-bar]") : null;
  var doneText = root.parentNode ? root.parentNode.querySelector("[data-compass-progress-done]") : null;
  var totalText = root.parentNode ? root.parentNode.querySelector("[data-compass-progress-total]") : null;
  if (totalText) totalText.textContent = String(total);
  function read() {
    try {
      var raw = window.localStorage.getItem(storageKey);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }
  function write(list) {
    try { window.localStorage.setItem(storageKey, JSON.stringify(list)); } catch (e) {}
  }
  function paint() {
    var done = read();
    var count = 0;
    steps.forEach(function (sec) {
      var id = sec.getAttribute("data-compass-step-id") || "";
      var on = done.indexOf(id) !== -1;
      if (on) count += 1;
      sec.classList.toggle("is-done", on);
      var btn = sec.querySelector("[data-compass-done]");
      if (btn) {
        btn.setAttribute("aria-pressed", on ? "true" : "false");
        btn.textContent = on ? (btn.getAttribute("data-done-label") || "Done") : (btn.getAttribute("data-todo-label") || "Mark done");
      }
    });
    if (doneText) doneText.textContent = String(count);
    if (bar) bar.style.width = total ? Math.round((count / total) * 100) + "%" : "0%";
  }
  root.querySelectorAll("[data-compass-done]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-compass-done") || "";
      if (!id) return;
      var done = read();
      var idx = done.indexOf(id);
      if (idx === -1) done.push(id); else done.splice(idx, 1);
      write(done);
      paint();
    });
  });
  var reset = root.parentNode ? root.parentNode.querySelector("[data-compass-reset]") : null;
  if (reset) reset.addEventListener("click", function () {
    try { window.localStorage.removeItem(storageKey); } catch (e) {}
    paint();
  });
  paint();
})();

// --- glossary: instant filter over the displayed page only (progressive) ---
// Without JS the search form submits to /search and the filter form submits
// to /glossary with all state in the URL. With JS we only re-filter the
// cards already on screen — no reload, no full dataset in the browser.
(function () {
  var form = document.querySelector("[data-glossary-search-form]");
  var input = document.querySelector("[data-glossary-search-input]");
  var count = document.querySelector("[data-glossary-count]");
  var empty = document.querySelector("[data-glossary-empty]");
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-glossary-card]"));
  if (!form || !input || !cards.length) return;
  var norm = function (t) {
    return String(t || "").normalize("NFKC")
      .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647")
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/\s+/g, " ").trim().toLowerCase();
  };
  var template = count ? count.textContent : "";
  var digits = template.replace(/\S+/g, function (tok) { return /^\d/.test(tok) ? "\u0001" : tok; });
  function paint() {
    var needle = norm(input.value);
    var shown = 0;
    cards.forEach(function (card) {
      var hay = norm(card.getAttribute("data-search-text") || card.textContent || "");
      var show = !needle || hay.indexOf(needle) !== -1;
      card.hidden = !show;
      if (show) shown += 1;
    });
    if (count) count.textContent = digits.replace("\u0001", String(shown));
    if (empty) empty.hidden = shown !== 0;
  }
  input.addEventListener("input", paint);
  // Only paint when the field already carries a server-rendered query or
  // the user types: on first load the counter must keep showing the total
  // result count, not the size of this page of cards.
  if (input.value) paint();
  // Mobile filter drawer: toggle, close button, Escape and focus return.
  var toggle = document.querySelector("[data-glossary-filter-toggle]");
  var panel = document.getElementById("glossary-filters");
  if (toggle && panel) {
    var closeBtn = document.querySelector("[data-glossary-filter-close]");
    var lastFocus = null;
    var setOpen = function (open) {
      panel.classList.toggle("is-open", open);
      document.body.classList.toggle("glossary-drawer-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        lastFocus = document.activeElement;
        var first = panel.querySelector("select, input:not([type='hidden']), button[type='submit']");
        if (first && first.focus) first.focus();
      } else if (lastFocus && lastFocus.focus) {
        lastFocus.focus();
      } else {
        toggle.focus();
      }
    };
    toggle.addEventListener("click", function () {
      setOpen(!panel.classList.contains("is-open"));
    });
    if (closeBtn) closeBtn.addEventListener("click", function () { setOpen(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && panel.classList.contains("is-open")) {
        e.preventDefault();
        setOpen(false);
      }
    });
    // Leaving the mobile breakpoint closes the drawer instead of leaving it
    // stuck open with an aria-expanded state on a hidden toggle.
    var mq = window.matchMedia("(max-width: 640px)");
    var onChange = function (ev) { if (!ev.matches && panel.classList.contains("is-open")) setOpen(false); };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }
})();
// --- search page: autocomplete from /api/search-suggest (progressive) ---
// Without JS the form submits a normal GET to /search. With JS, after two
// characters we fetch snapshot suggestions, keep them in a listbox, and
// drive keyboard (arrows + Enter) and touch selection. No D1 is touched.
(function () {
  var input = document.querySelector("[data-search-input]");
  var list = document.getElementById("search-suggest-list");
  var langSel = document.querySelector("[data-search-lang]");
  if (!input || !list) return;
  var items = [];
  var active = -1;
  var timer = null;
  var seq = 0;
  function close() {
    list.hidden = true;
    list.innerHTML = "";
    items = [];
    active = -1;
    input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-expanded", "false");
  }
  function paint() {
    list.innerHTML = "";
    items.forEach(function (item, i) {
      var li = document.createElement("li");
      li.className = "search-suggest-item" + (i === active ? " is-active" : "");
      li.id = "search-suggest-" + i;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", i === active ? "true" : "false");
      li.dataset.text = item.text;
      li.dataset.url = item.canonical_url || "";
      var name = document.createElement("span");
      name.textContent = item.text;
      li.appendChild(name);
      if (item.public_id) {
        var code = document.createElement("span");
        code.className = "badge";
        code.setAttribute("dir", "ltr");
        code.textContent = item.public_id;
        li.appendChild(code);
      }
      var kind = document.createElement("span");
      kind.className = "search-suggest-kind";
      kind.textContent = item.kind || "";
      li.appendChild(kind);
      li.addEventListener("mousedown", function (ev) { ev.preventDefault(); choose(i); });
      li.addEventListener("touchend", function (ev) { ev.preventDefault(); choose(i); }, { passive: false });
      list.appendChild(li);
    });
    if (!items.length) { close(); return; }
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    if (active >= 0) input.setAttribute("aria-activedescendant", "search-suggest-" + active);
    else input.removeAttribute("aria-activedescendant");
  }
  function choose(i) {
    var item = items[i];
    if (!item) return;
    if (item.canonical_url) { window.location.href = item.canonical_url; return; }
    input.value = item.text;
    close();
    var form = input.closest("form");
    if (form) form.submit();
  }
  function fetchSuggestions() {
    var q = input.value.trim();
    if (q.length < 2) { close(); return; }
    var my = ++seq;
    var lang = langSel && langSel.value ? langSel.value : "";
    var url = "/api/search-suggest?q=" + encodeURIComponent(q) + (lang ? "&lang=" + encodeURIComponent(lang) : "");
    fetch(url, { headers: { accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (my !== seq || !data) return;
        items = Array.isArray(data.items) ? data.items : [];
        active = -1;
        paint();
      })
      .catch(function () { if (my === seq) close(); });
  }
  input.addEventListener("input", function () {
    if (timer) clearTimeout(timer);
    timer = setTimeout(fetchSuggestions, 140);
  });
  input.addEventListener("keydown", function (ev) {
    if (list.hidden || !items.length) return;
    if (ev.key === "ArrowDown") { ev.preventDefault(); active = Math.min(items.length - 1, active + 1); paint(); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); active = Math.max(-1, active - 1); paint(); }
    else if (ev.key === "Enter" && active >= 0) { ev.preventDefault(); choose(active); }
    else if (ev.key === "Escape") { close(); }
  });
  input.addEventListener("blur", function () { setTimeout(close, 120); });
  if (langSel) langSel.addEventListener("change", fetchSuggestions);
})();
// --- lingua: instant filter over the displayed rows only (progressive) ---
// Same pattern as the library: without JS the search form submits to
// /search and the missing filter submits to /lingua?missing=1.
(function () {
  var form = document.querySelector("[data-lingua-search-form]");
  var input = document.querySelector("[data-lingua-search-input]");
  var count = document.querySelector("[data-lingua-count]");
  var empty = document.querySelector("[data-lingua-empty]");
  var rows = Array.prototype.slice.call(document.querySelectorAll("[data-lingua-row]"));
  if (!form || !input || !rows.length) return;
  var norm = function (t) {
    return String(t || "").normalize("NFKC")
      .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
      .replace(/[\u0649]/g, "\u064A").replace(/[\u0629]/g, "\u0647")
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/\s+/g, " ").trim().toLowerCase();
  };
  var template = count ? count.textContent : "";
  var digits = template.replace(/\S+/g, function (tok) { return /^\d/.test(tok) ? "\u0001" : tok; });
  function paint() {
    var needle = norm(input.value);
    var shown = 0;
    var seen = {};
    rows.forEach(function (row) {
      var hay = norm(row.getAttribute("data-search-text") || row.textContent || "");
      var show = !needle || hay.indexOf(needle) !== -1;
      row.hidden = !show;
      if (show) {
        var key = row.getAttribute("data-search-text") || "";
        if (!seen[key]) { seen[key] = true; shown += 1; }
      }
    });
    if (count) count.textContent = digits.replace("\u0001", String(shown));
    if (empty) empty.hidden = shown !== 0;
  }
  input.addEventListener("input", paint);
  if (input.value) paint();
})();
// --- library: instant filter over the displayed page only (progressive) ---
// Same pattern as the glossary: without JS the search form submits to
// /search and the filter form submits to /sources with all state in the URL.
(function () {
  var form = document.querySelector("[data-library-search-form]");
  var input = document.querySelector("[data-library-search-input]");
  var count = document.querySelector("[data-library-count]");
  var empty = document.querySelector("[data-library-empty]");
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-library-card]"));
  if (!form || !input || !cards.length) return;
  var norm = function (t) {
    return String(t || "").normalize("NFKC")
      .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647")
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/\s+/g, " ").trim().toLowerCase();
  };
  var template = count ? count.textContent : "";
  var digits = template.replace(/\S+/g, function (tok) { return /^\d/.test(tok) ? "\u0001" : tok; });
  function paint() {
    var needle = norm(input.value);
    var shown = 0;
    cards.forEach(function (card) {
      var hay = norm(card.getAttribute("data-search-text") || card.textContent || "");
      var show = !needle || hay.indexOf(needle) !== -1;
      card.hidden = !show;
      if (show) shown += 1;
    });
    if (count) count.textContent = digits.replace("\u0001", String(shown));
    if (empty) empty.hidden = shown !== 0;
  }
  input.addEventListener("input", paint);
  if (input.value) paint();
  var toggle = document.querySelector("[data-library-filter-toggle]");
  var panel = document.getElementById("library-filters");
  if (toggle && panel) {
    toggle.addEventListener("click", function () {
      var open = panel.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
})();
// --- knowledge tree: expand/collapse, in-page search, focus, keyboard ----
// Without JS the search form submits to /search; the server renders the
// first two levels expanded with plain links, so the page stays usable.
(function () {
  var wrap = document.querySelector("[data-tree-wrap]");
  if (!wrap) return;

  var items = wrap.querySelectorAll("[data-tree-item]");
  if (!items.length) return;
  var byId = {};
  var order = [];
  items.forEach(function (li) {
    var id = li.getAttribute("data-tree-item");
    byId[id] = li;
    order.push(li);
  });

  var norm = function (t) {
    return String(t || "").normalize("NFKC")
      .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647")
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/\s+/g, " ").trim().toLowerCase();
  };

  var STORAGE_KEY = "sal-tree-expanded";
  var expandedSet = null;
  try {
    var raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) expandedSet = new Set(JSON.parse(raw));
  } catch (e) {}
  var userTouched = expandedSet !== null;
  if (!userTouched) expandedSet = new Set();

  function groupFor(li) {
    return li.querySelector(":scope > ul.tree-group");
  }
  function toggleBtnFor(li) {
    return li.querySelector(":scope > .tree-row > [data-tree-toggle]");
  }
  function isExpanded(li) {
    var g = groupFor(li);
    return !!(g && !g.hidden);
  }
  function paint(li, open) {
    var g = groupFor(li);
    var btn = toggleBtnFor(li);
    if (g) g.hidden = !open;
    if (btn) {
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.textContent = open ? "\u25BE" : "\u25B8";
    }
    if (li.hasAttribute("aria-expanded")) li.setAttribute("aria-expanded", open ? "true" : "false");
  }
  function setExpanded(li, open, save) {
    paint(li, open);
    var id = li.getAttribute("data-tree-item");
    if (save) {
      if (open) expandedSet.add(id); else expandedSet.delete(id);
      userTouched = true;
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...expandedSet])); } catch (e) {}
    }
  }
  function ancestors(li) {
    var out = [];
    var el = li.parentElement;
    while (el && el !== wrap) {
      if (el.matches && el.matches("[data-tree-item]")) out.unshift(el);
      el = el.parentElement;
    }
    return out;
  }
  function expandPathTo(li) {
    ancestors(li).forEach(function (a) { setExpanded(a, true, true); });
  }
  function visibleItems() {
    return order.filter(function (li) {
      var el = li;
      while (el && el !== wrap) {
        if (el.hidden) return false;
        el = el.parentElement;
      }
      return true;
    });
  }

  // Initial state: server default is two levels open. A stored session
  // state (from earlier toggles in this tab) wins over the default.
  if (userTouched) {
    items.forEach(function (li) {
      if (groupFor(li)) paint(li, expandedSet.has(li.getAttribute("data-tree-item")));
    });
  } else {
    items.forEach(function (li) {
      if (groupFor(li)) {
        var open = isExpanded(li);
        if (open) expandedSet.add(li.getAttribute("data-tree-item"));
      }
    });
  }

  // Toggle buttons.
  wrap.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-tree-toggle]") : null;
    if (btn) {
      var li = byId[btn.getAttribute("data-tree-node")];
      if (li) setExpanded(li, !isExpanded(li), true);
      return;
    }
    var more = e.target.closest ? e.target.closest("[data-tree-more]") : null;
    if (more) {
      var parent = byId[more.getAttribute("data-tree-node")];
      if (parent) {
        var group = groupFor(parent);
        if (group) {
          group.querySelectorAll("li.tree-more-row").forEach(function (r) { r.remove(); });
          setExpanded(parent, true, true);
        }
      }
    }
  });

  document.querySelector("[data-tree-expand-all]")?.addEventListener("click", function () {
    items.forEach(function (li) { if (groupFor(li)) setExpanded(li, true, true); });
  });
  document.querySelector("[data-tree-collapse-all]")?.addEventListener("click", function () {
    items.forEach(function (li) { if (groupFor(li)) setExpanded(li, false, true); });
  });

  // In-page search: expands paths, highlights matches, counts results.
  var input = document.querySelector("[data-tree-search-input]");
  var countEl = document.querySelector("[data-tree-count]");
  var emptyEl = document.querySelector("[data-tree-empty]");
  var countTemplate = countEl ? (countEl.textContent || "") : "";
  // The server leaves the counter empty; the JS supplies the wording by
  // language from the document lang (kept pattern-simple per the glossary).
  var langQ = document.documentElement.lang || "ar";
  var words = {
    ar: function (n) { return n + " \u0646\u062A\u064A\u062C\u0629"; },
    en: function (n) { return n + (n === 1 ? " result" : " results"); },
    fr: function (n) { return n + (n === 1 ? " r\u00E9sultat" : " r\u00E9sultats"); }
  }[langQ] || function (n) { return n + " \u0646\u062A\u064A\u062C\u0629"; };

  function clearSearchPaint() {
    items.forEach(function (li) {
      li.classList.remove("is-match", "is-dim");
      li.hidden = false;
    });
    order.forEach(function (li) { li.querySelectorAll("li.tree-more-row").forEach(function (r) { r.hidden = false; }); });
  }
  function runSearch() {
    var needle = norm(input ? input.value : "");
    if (!needle) {
      clearSearchPaint();
      if (countEl) countEl.textContent = "";
      if (emptyEl) emptyEl.hidden = true;
      return;
    }
    var matches = [];
    items.forEach(function (li) {
      var hay = norm(li.getAttribute("data-search-text") || "");
      if (hay.indexOf(needle) !== -1) matches.push(li);
    });
    var keep = new Set();
    matches.forEach(function (li) {
      keep.add(li);
      ancestors(li).forEach(function (a) { keep.add(a); });
    });
    items.forEach(function (li) {
      var show = keep.has(li);
      li.hidden = !show;
      li.classList.toggle("is-match", show && matches.indexOf(li) !== -1);
      li.classList.toggle("is-dim", show && matches.indexOf(li) === -1);
    });
    matches.forEach(expandPathTo);
    if (countEl) countEl.textContent = words(matches.length);
    if (emptyEl) emptyEl.hidden = matches.length !== 0;
  }
  if (input) input.addEventListener("input", runSearch);

  // Focus: mark current, expand its path, keep it visible, show its card.
  function focusNode(id, scroll) {
    if (!id || !byId[id]) return;
    items.forEach(function (li) {
      var on = li.getAttribute("data-tree-item") === id;
      li.classList.toggle("is-current", on);
      li.setAttribute("aria-selected", on ? "true" : "false");
      if (on) li.setAttribute("aria-current", "true"); else li.removeAttribute("aria-current");
    });
    expandPathTo(byId[id]);
    var cardHost = byId[id].querySelector(":scope > .tree-card");
    if (cardHost) cardHost.hidden = false;
    if (scroll) byId[id].scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function readFocus() {
    try { return new URLSearchParams(location.search).get("focus"); } catch (e) { return null; }
  }
  var focusId = readFocus() || (wrap.querySelector(".tree-item.is-current") || {}).getAttribute?.("data-tree-item");
  if (focusId) focusNode(focusId, true);

  wrap.addEventListener("click", function (e) {
    var link = e.target.closest ? e.target.closest("[data-tree-link]") : null;
    if (!link) return;
    var id = link.getAttribute("data-tree-link");
    focusNode(id, false);
    try {
      var u = new URL(location.href);
      u.searchParams.set("focus", id);
      history.replaceState(null, "", u.toString());
    } catch (err) {}
  });

  // Keyboard: arrows move, Enter opens the concept page.
  function focusItem(li) {
    var row = li.querySelector(":scope > .tree-row");
    var btn = toggleBtnFor(li);
    var target = btn || row.querySelector("a.tree-label") || row;
    if (target && target.focus) target.focus();
    return target;
  }
  wrap.addEventListener("keydown", function (e) {
    var li = e.target.closest ? e.target.closest("[data-tree-item]") : null;
    if (!li) return;
    var vis = visibleItems();
    var idx = vis.indexOf(li);
    if (idx === -1) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (vis[idx + 1]) focusItem(vis[idx + 1]);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (vis[idx - 1]) focusItem(vis[idx - 1]);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (!isExpanded(li) && groupFor(li)) setExpanded(li, true, true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (isExpanded(li)) setExpanded(li, false, true);
      else { var anc = ancestors(li); if (anc.length) focusItem(anc[anc.length - 1]); }
    } else if (e.key === "Home") {
      e.preventDefault(); if (vis[0]) focusItem(vis[0]);
    } else if (e.key === "End") {
      e.preventDefault(); var last = vis[vis.length - 1]; if (last) focusItem(last);
    } else if (e.key === "Enter") {
      var a = li.querySelector(":scope > .tree-row a.tree-label");
      if (a) { e.preventDefault(); location.href = a.getAttribute("href"); }
    }
  });
})();

// --- P1: TrustBadge + CitationPopover (keyboard, RTL, Esc/outside, copy toast) ---
(function () {
  function closeAll(except) {
    document.querySelectorAll(".pv-pop").forEach(function (p) {
      if (p === except || p.hidden) return;
      p.hidden = true;
      var tr = document.querySelector('[aria-controls="' + p.id + '"]');
      if (tr) tr.setAttribute("aria-expanded", "false");
    });
  }
  function openPanel(panel, trigger) {
    var willOpen = panel.hidden;
    closeAll(panel);
    panel.hidden = !willOpen;
    trigger.setAttribute("aria-expanded", String(willOpen));
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { var ok = document.execCommand("copy"); document.body.removeChild(ta); ok ? resolve() : reject(); } catch (err) { document.body.removeChild(ta); reject(err); }
    });
  }
  function toast(msg) {
    var el = document.getElementById("pv-toast");
    if (!el) {
      el = document.createElement("div"); el.id = "pv-toast"; el.className = "pv-toast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(el._timer);
    el._timer = setTimeout(function () { el.classList.remove("is-visible"); }, 1800);
  }
  document.addEventListener("click", function (e) {
    var target = e.target;
    var trigger = target.closest ? target.closest("[data-pv-trust-trigger],[data-pv-cite-open]") : null;
    if (trigger) {
      e.preventDefault();
      var panel = document.getElementById(trigger.getAttribute("aria-controls") || "");
      if (panel) openPanel(panel, trigger);
      return;
    }
    var closeBtn = target.closest ? target.closest("[data-pv-pop-close]") : null;
    if (closeBtn) {
      var owner = closeBtn.closest(".pv-pop");
      if (owner) {
        owner.hidden = true;
        var tr = document.querySelector('[aria-controls="' + owner.id + '"]');
        if (tr) { tr.setAttribute("aria-expanded", "false"); tr.focus(); }
      }
      return;
    }
    var copyBtn = target.closest ? target.closest("[data-pv-cite-copy]") : null;
    if (copyBtn) {
      var row = copyBtn.closest(".pv-cite-pop-row");
      var textEl = row ? row.querySelector("[data-cite-text]") : null;
      var text = textEl ? textEl.textContent || "" : "";
      copyText(text).then(function () {
        toast(copyBtn.getAttribute("data-pv-copied") || "تم نسخ الاستشهاد. راجع الصيغة والبيانات قبل الإدراج النهائي.");
      }, function () {
        toast(copyBtn.getAttribute("data-pv-failed") || "انسخ يدويًا");
      });
      return;
    }
    if (!(target.closest && (target.closest(".pv-pop") || target.closest(".pv-trust-badge-wrap") || target.closest(".pv-cite-pop-wrap")))) closeAll();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var open = document.querySelector(".pv-pop:not([hidden])");
    if (!open) return;
    open.hidden = true;
    var tr = document.querySelector('[aria-controls="' + open.id + '"]');
    if (tr) { tr.setAttribute("aria-expanded", "false"); tr.focus(); }
  });
})();
