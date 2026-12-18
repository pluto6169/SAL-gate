"use strict";
/* Round B: Ctrl+K palette, hover preview cards, session trail.
   Server data only: palette fetches /api/search (150 ms debounce, no local index). */

(function () {
  const $ = (s, r) => (r || document).querySelector(s);

  /* ---------- theme: cookie is the source of truth, mirror to localStorage ---------- */
  function currentTheme() {
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
  }
  function syncThemeStorage() {
    try { localStorage.setItem("sal-theme", currentTheme()); } catch (e) {}
  }
  function setThemeCookie(theme) {
    document.cookie = "sal-theme=" + theme + "; Path=/; Max-Age=31536000; SameSite=Lax";
  }

  /* ---------- Ctrl+K palette ---------- */
  const backdrop = $("#palette-backdrop");
  const input = $("#palette-input");
  const resultsEl = $("#palette-results");
  const emptyEl = $("#palette-empty");
  const openBtn = $("#palette-open");
  const hintEl = $("#palette-hint");
  let paletteOpen = false;
  let activeIndex = -1;
  let debounceTimer = null;
  let lastFocus = null;
  let paletteType = "all";
  let paletteLast = { items: [], sources: [], tags: [] };
  const PALETTE_RECENT_KEY = "sal-recent-queries";

  function recentRead() {
    try { const a = JSON.parse(sessionStorage.getItem(PALETTE_RECENT_KEY) || "[]"); return Array.isArray(a) ? a.filter((x) => typeof x === "string" && x.trim()).slice(0, 3) : []; } catch (e) { return []; }
  }
  function recentSave(value) {
    const v = String(value || "").trim();
    if (v.length < 2) return;
    const items = recentRead().filter((x) => x !== v);
    items.unshift(v);
    try { sessionStorage.setItem(PALETTE_RECENT_KEY, JSON.stringify(items.slice(0, 3))); } catch (e) {}
    renderPaletteRecent();
  }
  function renderPaletteRecent() {
    const host = $("#palette-recent");
    if (!host) return;
    const items = recentRead();
    host.innerHTML = "";
    host.hidden = items.length === 0;
    if (!items.length) return;
    const lang = (document.documentElement.lang || "ar").slice(0, 2);
    const label = document.createElement("span"); label.className = "pv-recent-label";
    label.textContent = lang === "en" ? "Recent searches:" : lang === "fr" ? "Recherches récentes :" : "آخر عمليات البحث:";
    host.appendChild(label);
    items.forEach((v) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "pv-chip pv-recent-chip"; b.textContent = v;
      b.addEventListener("click", () => { input.value = v; runPaletteSearch(v); input.focus(); });
      host.appendChild(b);
    });
    const clear = document.createElement("button"); clear.type = "button"; clear.className = "pv-chip pv-recent-clear";
    clear.textContent = lang === "en" ? "Clear" : lang === "fr" ? "Effacer" : "مسح";
    clear.addEventListener("click", () => { try { sessionStorage.removeItem(PALETTE_RECENT_KEY); } catch (e) {} renderPaletteRecent(); });
    host.appendChild(clear);
  }

  const KIND_LABELS = {
    label: "paletteLabel2",
    statement: "paletteConcept",
    tag: "paletteTag"
  };
  // Server fallback: palette* strings are rendered into the empty-state text;
  // category labels here default to Arabic and are overridden by data attrs if present.
  function paletteKindOf(item) {
    if (item.kind === "source" || item.reason === "source") return "source";
    if (item.kind === "tag" || item.reason === "tag") return "tag";
    if (item.reason === "alt") return "label";
    if (/MARC|RDA|BIBFRAME/i.test(item.page_title || "") && item.reason === "name") return "standard";
    return "concept";
  }
  function kindLabel(item) {
    const kind = typeof item === "string" ? item : paletteKindOf(item);
    const el = document.querySelector("[data-palette-kind='" + kind + "']");
    if (el && el.textContent.trim()) return el.textContent.trim();
    return { concept: "مفهوم", label: "تسمية بديلة", standard: "معيار", source: "مصدر", tag: "وسم" }[kind] || kind;
  }

  function allLabel(query) {
    const lang = (document.documentElement.lang || "ar").slice(0, 2);
    if (lang === "en") return "Search for “" + query + "” on the search page";
    if (lang === "fr") return "Rechercher « " + query + " » sur la page de recherche";
    return "ابحث عن «" + query + "» في صفحة البحث";
  }

  function reasonLabel(item) {
    const lang = (document.documentElement.lang || "ar").slice(0, 2);
    const r = item.reason || (item.kind === "source" ? "source" : item.kind === "tag" ? "tag" : "definition");
    const ml = item.matched_lang || item.lang || "";
    const map = {
      name: lang === "en" ? "preferred label" : lang === "fr" ? "libellé préféré" : "التسمية المفضلة",
      alt: lang === "en" ? "alternative label" : lang === "fr" ? "libellé alternatif" : "تسمية بديلة",
      definition: lang === "en" ? "definition text" : lang === "fr" ? "texte de la définition" : "نص التعريف",
      tag: lang === "en" ? "tag" : lang === "fr" ? "mot-clé" : "وسم",
      source: lang === "en" ? "source title" : lang === "fr" ? "titre de la source" : "عنوان المصدر",
      code: lang === "en" ? "concept code" : lang === "fr" ? "code du concept" : "رمز المفهوم",
      close: lang === "en" ? "close spelling" : lang === "fr" ? "orthographe proche" : "تشابه إملائي"
    };
    let base = map[r] || map.definition;
    if ((r === "name" || r === "alt") && ml && lang && ml !== lang) base = lang === "en" ? "foreign title" : lang === "fr" ? "titre étranger" : "عنوان أجنبي";
    const prefix = lang === "en" ? "Match:" : lang === "fr" ? "Correspondance :" : "سبب المطابقة:";
    return prefix + " " + base;
  }

  function filteredPalette() {
    const out = [];
    (paletteLast.items || []).forEach((it) => { if (paletteType === "all" || paletteType === "concept") out.push({ ...it, kind: "concept" }); });
    (paletteLast.sources || []).forEach((it) => { if (paletteType === "all" || paletteType === "source") out.push({ kind: "source", public_id: it.public_id, page_title: it.title, canonical_url: it.href, excerpt: [it.author, it.year].filter(Boolean).join(" · "), reason: "source", matched: "source" }); });
    (paletteLast.tags || []).forEach((it) => { if (paletteType === "all" || paletteType === "tag") out.push({ kind: "tag", public_id: it.slug, page_title: it.text, canonical_url: it.href, excerpt: it.count + (langWord("concepts")), reason: "tag", matched: "tag" }); });
    return out.slice(0, 12);
  }
  function langWord(kind) {
    const lang = (document.documentElement.lang || "ar").slice(0, 2);
    if (kind === "concepts") return lang === "en" ? " concepts" : lang === "fr" ? " concepts" : " مفهوم";
    return "";
  }

  function renderResults(items, query) {
    resultsEl.innerHTML = "";
    const q = (query || "").trim();
    activeIndex = -1;
    if (!q) {
      emptyEl.hidden = true;
      if (hintEl) hintEl.hidden = false;
      input.removeAttribute("aria-activedescendant");
      renderPaletteRecent();
      return;
    }
    if (hintEl) hintEl.hidden = true;
    emptyEl.hidden = items.length > 0;
    const options = items.map((item) => ({ type: "item", item }));
    options.push({ type: "all", href: "/search?q=" + encodeURIComponent(q), label: allLabel(q) });
    activeIndex = 0;
    options.forEach((opt, i) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.id = "palette-opt-" + i;
      li.className = "palette-item" + (opt.type === "all" ? " palette-item-all" : "") + (i === activeIndex ? " is-active" : "");
      li.setAttribute("aria-selected", i === activeIndex ? "true" : "false");
      const a = document.createElement("a");
      if (opt.type === "all") {
        a.href = opt.href;
        a.textContent = opt.label;
        li.appendChild(a);
      } else {
        const item = opt.item;
        a.href = item.canonical_url || ("/c/" + encodeURIComponent(item.public_id || ""));
        a.textContent = item.page_title || item.public_id || "";
        const badge = document.createElement("span");
        badge.className = "badge";
        badge.textContent = kindLabel(item);
        li.appendChild(a); li.appendChild(badge);
        if (item.excerpt) {
          const p = document.createElement("span");
          p.className = "palette-excerpt muted";
          p.textContent = String(item.excerpt).replace(/[«»…]/g, "").slice(0, 90);
          li.appendChild(p);
        }
        const why = document.createElement("span");
        why.className = "palette-reason";
        why.setAttribute("data-match-reason", "");
        why.textContent = reasonLabel(item);
        li.appendChild(why);
      }
      li.addEventListener("click", () => { recentSave(q); location.href = a.href; });
      resultsEl.appendChild(li);
    });
    input.setAttribute("aria-activedescendant", "palette-opt-" + activeIndex);
  }

  async function runPaletteSearch(q) {
    const query = (q || "").trim();
    if (!query) { renderResults([], ""); return; }
    if (query.length < 2) { renderResults([], query); return; }
    try {
      const res = await fetch("/api/search?q=" + encodeURIComponent(query), { headers: { accept: "application/json" } });
      const data = await res.json().catch(() => ({}));
      paletteLast = { items: Array.isArray(data.items) ? data.items : [], sources: Array.isArray(data.sources) ? data.sources : [], tags: Array.isArray(data.tags) ? data.tags : [] };
      renderResults(filteredPalette(), query);
      recentSave(query);
    } catch (e) {
      paletteLast = { items: [], sources: [], tags: [] };
      renderResults([], query);
    }
  }

  function openPalette() {
    if (!backdrop) return;
    lastFocus = document.activeElement;
    backdrop.hidden = false;
    paletteOpen = true;
    if (input) { input.value = ""; input.focus(); }
    paletteLast = { items: [], sources: [], tags: [] };
    renderResults([], "");
    renderPaletteRecent();
  }
  function closePalette() {
    if (!backdrop) return;
    backdrop.hidden = true;
    paletteOpen = false;
    clearTimeout(debounceTimer);
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  if (backdrop && input) {
    document.querySelectorAll("[data-palette-type]").forEach((b) => {
      b.addEventListener("click", () => {
        paletteType = b.getAttribute("data-palette-type") || "all";
        document.querySelectorAll("[data-palette-type]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        if (input.value.trim().length >= 2) renderResults(filteredPalette(), input.value);
      });
    });
    renderPaletteRecent();
    if (openBtn) openBtn.addEventListener("click", openPalette);
    const closeBtn = $("#palette-close");
    if (closeBtn) closeBtn.addEventListener("click", closePalette);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closePalette(); });
    input.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      if (!input.value.trim()) { renderResults([], ""); return; }
      debounceTimer = setTimeout(() => runPaletteSearch(input.value), 150);
    });
    input.addEventListener("keydown", (e) => {
      const items = resultsEl.querySelectorAll(".palette-item");
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!items.length) return;
        activeIndex = e.key === "ArrowDown"
          ? Math.min(activeIndex + 1, items.length - 1)
          : Math.max(activeIndex - 1, 0);
        items.forEach((li, i) => {
          li.classList.toggle("is-active", i === activeIndex);
          li.setAttribute("aria-selected", i === activeIndex ? "true" : "false");
        });
        input.setAttribute("aria-activedescendant", "palette-opt-" + activeIndex);
      } else if (e.key === "Enter") {
        const current = resultsEl.querySelector(".palette-item.is-active a");
        const query = input.value.trim();
        if (current) { e.preventDefault(); recentSave(query); location.href = current.href; }
        else if (query) { e.preventDefault(); recentSave(query); location.href = "/search?q=" + encodeURIComponent(query); }
      } else if (e.key === "Escape") {
        closePalette();
      }
    });
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (paletteOpen) closePalette(); else openPalette();
      }
      if (e.key === "Escape" && paletteOpen) closePalette();
    });
  }

  /* ---------- hover preview cards (mouse only, 300 ms) ---------- */
  const hoverCard = $("#hover-card");
  let hoverTimer = null;
  let hoverTarget = null;
  const previewCache = new Map();

  function conceptIdFromHref(href) {
    if (!href) return null;
    try {
      const u = new URL(href, location.origin);
      const m = u.pathname.match(/^\/c\/(SAL-CON-\d{6})\/?$/);
      return m ? m[1] : null;
    } catch (e) { return null; }
  }

  function hideHover() {
    clearTimeout(hoverTimer);
    hoverTimer = null;
    hoverTarget = null;
    if (hoverCard) hoverCard.hidden = true;
  }

  async function fetchPreview(id) {
    if (previewCache.has(id)) return previewCache.get(id);
    try {
      const res = await fetch("/api/concept-preview/" + encodeURIComponent(id), { headers: { accept: "application/json" } });
      if (!res.ok) return null;
      const concept = await res.json();
      const out = {
        id,
        title: concept.title || concept.page_title || id,
        definition: concept.definition || "",
        state: concept.status || "",
        url: concept.canonical_url || ("/c/" + id)
      };
      previewCache.set(id, out);
      return out;
    } catch (e) { return null; }
  }

  function showHover(link, data) {
    if (!hoverCard || !data) return;
    hoverCard.innerHTML = "";
    const a = document.createElement("a");
    a.href = data.url;
    a.className = "hover-card-title";
    a.textContent = data.title;
    hoverCard.appendChild(a);
    if (data.definition) {
      const p = document.createElement("p");
      p.className = "hover-card-def";
      p.textContent = String(data.definition).slice(0, 220);
      hoverCard.appendChild(p);
    }
    if (data.state) {
      const b = document.createElement("span");
      b.className = "badge";
      b.textContent = data.state;
      hoverCard.appendChild(b);
    }
    const r = link.getBoundingClientRect();
    hoverCard.hidden = false;
    const w = hoverCard.offsetWidth || 300;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    hoverCard.style.left = left + "px";
    hoverCard.style.top = (r.bottom + window.scrollY + 8) + "px";
  }

  const finePointer = window.matchMedia("(pointer: fine)").matches;
  if (hoverCard && finePointer) {
    document.addEventListener("mouseover", (e) => {
      const link = e.target.closest ? e.target.closest('a[href*="/c/SAL-CON-"]') : null;
      if (!link) return;
      const id = conceptIdFromHref(link.getAttribute("href"));
      if (!id || link === hoverTarget) return;
      hoverTarget = link;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(async () => {
        const data = await fetchPreview(id);
        if (hoverTarget === link && data) showHover(link, data);
      }, 300);
    });
    document.addEventListener("mouseout", (e) => {
      const link = e.target.closest ? e.target.closest('a[href*="/c/SAL-CON-"]') : null;
      if (link && link === hoverTarget) {
        // hide when leaving the link (and not entering the card)
        setTimeout(() => {
          if (hoverCard.hidden) return;
          if (!hoverCard.contains(document.activeElement)) hideHover();
        }, 60);
      }
    });
    hoverCard.addEventListener("mouseleave", hideHover);
    document.addEventListener("scroll", hideHover, { passive: true });
  }
  // Touch: never show hover cards.
  document.addEventListener("touchstart", hideHover, { passive: true });

  /* ---------- session trail ---------- */
  const TRAIL_KEY = "sal-trail";
  function readTrail() {
    try {
      const raw = sessionStorage.getItem(TRAIL_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((x) => x && x.id && x.title) : [];
    } catch (e) { return []; }
  }
  function writeTrail(items) {
    try { sessionStorage.setItem(TRAIL_KEY, JSON.stringify(items.slice(0, 8))); } catch (e) {}
  }
  function renderTrail() {
    const bar = $("#trail-bar");
    const box = $("#trail-items");
    if (!bar || !box) return;
    const items = readTrail();
    if (!items.length) { bar.hidden = true; return; }
    bar.hidden = false;
    box.innerHTML = "";
    items.forEach((item) => {
      const a = document.createElement("a");
      a.href = item.url || ("/c/" + encodeURIComponent(item.id));
      a.textContent = item.title;
      a.className = "trail-link";
      box.appendChild(a);
    });
  }
  function recordTrail() {
    const h1 = document.querySelector("h1");
    const m = location.pathname.match(/^\/c\/(SAL-CON-\d{6})\/?$/);
    if (!m || !h1) return;
    const title = h1.textContent.trim();
    if (!title) return;
    const items = readTrail().filter((x) => x.id !== m[1]);
    items.unshift({ id: m[1], title, url: location.pathname });
    writeTrail(items);
  }
  const clearBtn = $("#trail-clear");
  if (clearBtn) clearBtn.addEventListener("click", () => {
    try { sessionStorage.removeItem(TRAIL_KEY); } catch (e) {}
    renderTrail();
  });
  recordTrail();
  renderTrail();

  /* theme toggle: owned by app.js (applyTheme writes cookie + localStorage) */
})();
