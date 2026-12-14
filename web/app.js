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
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  document.getElementById("theme-icon").textContent = theme === "dark" ? "☾" : "☀";
  document.getElementById("theme-label").textContent = theme === "dark" ? "داكن" : "فاتح";
}

function initializeTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const preferred =
    saved ?? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  applyTheme(preferred);
}

document.getElementById("theme-toggle").addEventListener("click", () => {
  const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
  applyTheme(current === "light" ? "dark" : "light");
});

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
        <button type="submit">بحث</button>
      </div>
    </form>
    <div id="results" aria-live="polite"></div>`;

  const form = document.getElementById("search-form");
  const input = document.getElementById("search-input");
  const results = document.getElementById("results");

  const params = new URLSearchParams(location.search);
  const initial = params.get("q");
  if (initial) {
    input.value = initial;
    markResultsPage(initial);
    runSearch(initial, results);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (query.length < 2) {
      results.innerHTML = `<div class="empty-box">اكتب حرفين على الأقل.</div>`;
      return;
    }
    const url = new URL(location.href);
    url.searchParams.set("q", query);
    history.replaceState(null, "", url);
    markResultsPage(query);
    runSearch(query, results);
  });
}

async function runSearch(query, container) {
  container.innerHTML = `<p class="muted">جارٍ البحث…</p>`;
  try {
    const { ok, data } = await requestJson(
      `/api/search?q=${encodeURIComponent(query)}&lang=ar`
    );
    if (!ok) {
      const message = data?.error?.message ?? "تعذر تنفيذ البحث.";
      container.innerHTML = `<div class="error-box" role="alert">
        <strong>البحث لم ينجح</strong><span>${escapeHtml(message)}</span></div>`;
      return;
    }
    const items = data.items ?? [];
    if (!items.length) {
      container.innerHTML = `<div class="empty-box">لا توجد نتائج مطابقة. جرّب كلمة أخرى.</div>`;
      return;
    }
    container.innerHTML = `
      <p class="muted">${items.length} نتيجة</p>
      <ul class="result-list">
        ${items.map((item) => `
          <li class="result">
            <a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a>
            <span class="badge">${escapeHtml(item.public_id)}</span>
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
  // Concept, scheme and tree pages are rendered on the server.
  if (location.pathname !== "/") return;
  renderHome();
}

boot();
