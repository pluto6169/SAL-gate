"use strict";

const app = document.getElementById("app");
const THEME_KEY = "sal-theme";

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* private mode */ }
  try { document.cookie = THEME_KEY + "=" + next + "; Path=/; Max-Age=31536000; SameSite=Lax"; } catch (e) { /* private mode */ }
  const toggle = document.getElementById("theme-toggle");
  const iconBox = document.getElementById("theme-icon");
  const label = document.getElementById("theme-label");
  // Sprite icons are inline SVG <use>; swap the referenced symbol.
  if (iconBox) {
    const use = iconBox.querySelector("use");
    if (use) use.setAttribute("href", next === "dark" ? "#i-sun" : "#i-moon");
    else iconBox.textContent = next === "dark" ? "\u2600" : "\u263E";
  }
  if (label && toggle) {
    const text = next === "dark"
      ? toggle.getAttribute("data-theme-dark")
      : toggle.getAttribute("data-theme-light");
    if (text) label.textContent = text;
  }
  if (toggle) toggle.setAttribute("aria-pressed", next === "light" ? "true" : "false");
}

function activeTheme() {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function initializeCopyButtons() {
  const buttons = document.querySelectorAll(".copy-button");
  buttons.forEach((button) => {
    button.addEventListener("click", async () => {
      const text = button.getAttribute("data-copy") ?? "";
      const done = button.getAttribute("data-copied") ?? "تم النسخ";
      const fallback = () => {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.className = "copy-fallback";
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand("copy");
        area.remove();
        return ok;
      };
      let copied = false;
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          copied = true;
        } catch {
          copied = false;
        }
      }
      if (!copied) copied = fallback();
      const original = button.innerHTML;
      if (!copied) {
        button.textContent = button.getAttribute("data-failed") ?? original;
        window.setTimeout(() => {
          button.innerHTML = original;
        }, 2000);
        return;
      }
      button.textContent = done;
      button.classList.add("copied");
      window.setTimeout(() => {
        button.innerHTML = original;
        button.classList.remove("copied");
      }, 2000);
    });
  });
}

function initializeTheme() {
  // Server cookie is authoritative (rendered as data-theme with no flash);
  // fall back to localStorage, then the server-rendered dataset value (dark).
  let fromCookie = null;
  try {
    const m = document.cookie.match(/(?:^|;\s*)sal-theme=(dark|light)(?:;|$)/);
    fromCookie = m ? m[1] : null;
  } catch (e) { fromCookie = null; }
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) { saved = null; }
  applyTheme(fromCookie || (saved === "light" || saved === "dark" ? saved : activeTheme()));
}

function initializeMobileDrawer() {
  const button = document.getElementById("nav-menu-button");
  const drawer = document.getElementById("mobile-drawer");
  if (!button || !drawer) return;
  const setOpen = (open) => {
    drawer.classList.toggle("open", open);
    button.setAttribute("aria-expanded", open ? "true" : "false");
  };
  button.addEventListener("click", () => setOpen(!drawer.classList.contains("open")));
  drawer.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drawer.classList.contains("open")) {
      setOpen(false);
      button.focus();
    }
  });
  const wide = window.matchMedia("(min-width: 1181px)");
  const onChange = (event) => { if (event.matches) setOpen(false); };
  if (wide.addEventListener) wide.addEventListener("change", onChange);
}

function initializeNavGroups() {
  const nav = document.querySelector(".sg-nav");
  if (!nav) return;
  const groups = Array.from(nav.querySelectorAll(".sg-nav-group"));
  const close = (group, refocus) => {
    const btn = group.querySelector(".sg-nav-toggle");
    const menu = group.querySelector(".sg-nav-menu");
    if (!btn || !menu || menu.hidden) return;
    menu.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    group.classList.remove("open");
    if (refocus) btn.focus();
  };
  const closeAll = (except) => {
    groups.forEach((group) => { if (group !== except) close(group, false); });
  };
  groups.forEach((group) => {
    const btn = group.querySelector(".sg-nav-toggle");
    const menu = group.querySelector(".sg-nav-menu");
    if (!btn || !menu) return;
    const open = () => {
      closeAll(group);
      menu.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      group.classList.add("open");
    };
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (menu.hidden) open(); else close(group, false);
    });
    btn.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        open();
        const first = menu.querySelector("a");
        if (first) first.focus();
      } else if (event.key === "Escape") {
        close(group, true);
      }
    });
    menu.addEventListener("keydown", (event) => {
      const links = Array.from(menu.querySelectorAll("a"));
      if (event.key === "Escape") {
        event.preventDefault();
        close(group, true);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const index = links.indexOf(document.activeElement);
        const next = event.key === "ArrowDown" ? (index + 1) % links.length : (index - 1 + links.length) % links.length;
        if (links[next]) links[next].focus();
      }
    });
  });
  document.addEventListener("click", (event) => {
    if (!nav.contains(event.target)) closeAll();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") groups.forEach((group) => close(group, false));
  });
}

const themeToggle = document.getElementById("theme-toggle");
if (themeToggle) {
  // Single listener (app-b.js no longer binds its own toggle handler).
  themeToggle.addEventListener("click", () => {
    applyTheme(activeTheme() === "light" ? "dark" : "light");
  });
}

function markResultsPage(query) {
  let robots = document.head.querySelector('meta[name="robots"]');
  if (!robots) {
    robots = document.createElement("meta");
    robots.setAttribute("name", "robots");
    document.head.appendChild(robots);
  }
  robots.setAttribute("content", "noindex, follow");

  const link = document.head.querySelector('link[rel="canonical"]');
  if (link) link.href = `${location.origin}/`;

  document.title = `نتائج البحث عن «${query}» — SAL Gate`;
}

async function requestJson(url) {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  const raw = await response.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  return { ok: response.ok, status: response.status, data };
}

function renderHome() {
  app.innerHTML = `
    <h1>ابحث في مفاهيم SAL Gate</h1>
    <p class="muted">
      بحث في التسميات والتعريفات والوسوم المعتمدة بالعربية والإنجليزية والفرنسية.
    </p>
    <div class="hero-note">
      المحتوى المعروض منشور ومعتمد فقط. المسودات ومسودات الذكاء الاصطناعي لا تظهر.
    </div>
    <form class="search-form" id="search-form" role="search">
      <div class="search-box">
        <input id="search-input" name="q" type="search" required minlength="2"
               placeholder="مثال: فهرسة، أرشيف، مكتبة" aria-label="كلمة البحث">
        <select id="search-lang" name="lang" aria-label="لغة البحث">
          <option value="">كل اللغات</option>
          <option value="ar">العربية</option>
          <option value="en">English</option>
          <option value="fr">Français</option>
        </select>
        <button type="submit">بحث</button>
      </div>
    </form>
    <div id="results" aria-live="polite"></div>`;

  const form = document.getElementById("search-form");
  const input = document.getElementById("search-input");
  const langSelect = document.getElementById("search-lang");
  const results = document.getElementById("results");

  const params = new URLSearchParams(location.search);
  const initial = params.get("q");
  const initialLang = ["ar", "en", "fr"].includes(params.get("lang") ?? "")
    ? params.get("lang")
    : "";
  langSelect.value = initialLang;
  if (initial) {
    input.value = initial;
    markResultsPage(initial);
    runSearch(initial, results, initialLang);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (query.length < 2) {
      results.innerHTML = `<div class="empty-box">اكتب حرفين على الأقل.</div>`;
      return;
    }
    const lang = langSelect.value;
    const url = new URL(location.href);
    url.searchParams.set("q", query);
    if (lang) url.searchParams.set("lang", lang);
    else url.searchParams.delete("lang");
    history.replaceState(null, "", url);
    markResultsPage(query);
    runSearch(query, results, lang);
  });
}

async function runSearch(query, container, lang = "") {
  container.innerHTML = `<p class="muted">جارٍ البحث…</p>`;
  const langParam = lang ? `&lang=${encodeURIComponent(lang)}` : "";
  try {
    const { ok, data } = await requestJson(
      `/api/search?q=${encodeURIComponent(query)}${langParam}`
    );
    if (!ok) {
      const message = data?.error?.message ?? "تعذر تنفيذ البحث.";
      container.innerHTML = `<div class="error-box" role="alert">
        <strong>البحث لم ينجح</strong><span>${escapeHtml(message)}</span></div>`;
      return;
    }
    const items = data.items ?? [];
    const suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
    const didYouMean = suggestions.length
      ? `<div class="did-you-mean" role="status"><span class="muted">هل تقصد:</span> ${suggestions.map((suggestion) => `<a class="suggestion-link" href="/search?q=${encodeURIComponent(suggestion)}${lang ? `&lang=${encodeURIComponent(lang)}` : ""}">${escapeHtml(suggestion)}</a>`).join("")}</div>`
      : "";
    if (!items.length) {
      container.innerHTML = `${didYouMean}<div class="empty-box">لا توجد نتائج مطابقة. جرّب كلمة أخرى.</div>`;
      return;
    }
    container.innerHTML = `
      ${didYouMean}
      <p class="muted">${items.length} نتيجة</p>
      <ul class="result-list">
        ${items.map((item) => `
          <li class="result">
            <a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a>
            <span class="badge">${escapeHtml(item.public_id)}</span>
            ${item.exact === false ? `<span class="badge">تقريبي</span>` : ""}
            <p>${escapeHtml(item.excerpt)}</p>
          </li>`).join("")}
      </ul>`;
  } catch {
    container.innerHTML = `<div class="error-box" role="alert">
      <strong>لا يوجد اتصال بالخادم</strong>
      <span>تعذر الوصول إلى واجهة البحث. تأكد أن خدمة API تعمل، ثم أعد المحاولة.</span>
    </div>`;
  }
}

function boot() {
  initializeTheme();
  initializeMobileDrawer();
  initializeNavGroups();
  initializeCopyButtons();
  // The home page, product pages, concept, scheme and tree pages are all
  // rendered on the server. app.js only adds theme and copy behaviour.
}

boot();
