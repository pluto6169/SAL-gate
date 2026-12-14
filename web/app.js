"use strict";

const app = document.getElementById("app");
const CONCEPT_PATH = /^\/c\/(SAL-CON-[0-9]{6})\/?$/;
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

function showError(title, message) {
  app.innerHTML = `
    <div class="error-box" role="alert">
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(message)}</span>
    </div>`;
}

function setMetaTag(attribute, key, content) {
  let tag = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function setCanonical(href) {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  link.href = href;
}

function updateConceptMeta(concept) {
  const absolute = new URL(concept.canonical_url, location.origin).href;
  const definition = (concept.statements ?? []).find(
    (item) => item.statement_type === "definition"
  )?.text;
  const description = definition ?? `مفهوم ${concept.page_title} في SAL Gate.`;

  document.title = `${concept.page_title} — SAL Gate`;
  setCanonical(absolute);
  setMetaTag("name", "description", description.slice(0, 200));
  setMetaTag("property", "og:title", concept.page_title);
  setMetaTag("property", "og:description", description.slice(0, 200));
  setMetaTag("property", "og:url", absolute);
  setMetaTag("property", "og:type", "article");
  setMetaTag("property", "og:site_name", "SAL Gate");
}

function resetMeta() {
  document.title = "SAL Gate — بوابة المعرفة";
  setCanonical(`${location.origin}/`);
  setMetaTag("name", "description", "SAL Gate — بوابة معرفية أكاديمية متعددة اللغات.");
  setMetaTag("property", "og:title", "SAL Gate — بوابة المعرفة");
  setMetaTag("property", "og:description", "بوابة معرفية أكاديمية متعددة اللغات في علوم المكتبات والمعلومات.");
  setMetaTag("property", "og:url", `${location.origin}/`);
  setMetaTag("property", "og:type", "website");
  setMetaTag("property", "og:site_name", "SAL Gate");
}

function formatDate(value) {
  if (!value) return "غير متاح";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "غير متاح";
  return new Intl.DateTimeFormat("ar", { dateStyle: "long" }).format(date);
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
  resetMeta();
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

function renderStatement(statement) {
  return `<p class="definition">${escapeHtml(statement.text)}</p>`;
}

async function renderConcept(publicId) {
  app.innerHTML = `<p class="muted">جارٍ تحميل المفهوم…</p>`;
  let payload;
  try {
    payload = await requestJson(`/api/concepts/${encodeURIComponent(publicId)}`);
  } catch {
    showError(
      "لا يوجد اتصال بالخادم",
      "تعذر الوصول إلى بيانات المفهوم. تأكد أن خدمة API تعمل، ثم أعد المحاولة."
    );
    return;
  }

  if (!payload.ok || !payload.data?.concept) {
    if (payload.status === 404) {
      showError("المفهوم غير موجود", "هذا المفهوم غير منشور أو أن الرابط غير صحيح.");
    } else {
      showError("تعذر تحميل المفهوم", payload.data?.error?.message ?? "حدث خطأ غير متوقع.");
    }
    return;
  }

  const concept = payload.data.concept;
  updateConceptMeta(concept);
  const labels = concept.labels ?? [];
  const statements = concept.statements ?? [];
  const definitions = statements.filter((item) => item.statement_type === "definition");
  const scopeNotes = statements.filter((item) => item.statement_type === "scope_note");
  const otherStatements = statements.filter(
    (item) => !["definition", "scope_note"].includes(item.statement_type)
  );
  const alternativeLabels = labels.filter((item) => item.label_type !== "preferred");
  const relations = concept.relations ?? [];
  const sources = concept.sources ?? [];

  app.innerHTML = `
    <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">${escapeHtml(concept.public_id)}</span></nav>
    <h1>${escapeHtml(concept.page_title)}</h1>
    <p class="muted">${escapeHtml(concept.class)} · ${escapeHtml(concept.scope)}</p>

    ${alternativeLabels.length ? `
      <ul class="labels" aria-label="تسميات أخرى">
        ${alternativeLabels.map((label) => `
          <li class="label-chip">${escapeHtml(label.text)} — ${escapeHtml(label.lang)} (${escapeHtml(label.label_type)})</li>
        `).join("")}
      </ul>` : ""}

    <section class="section">
      <h2>التعريف</h2>
      ${definitions.length
        ? definitions.map(renderStatement).join("")
        : `<p class="muted">لا يوجد تعريف منشور لهذا المفهوم بعد.</p>`}
      ${scopeNotes.map((statement) => `
        <div class="scope-note"><strong>ملاحظة النطاق: </strong>${escapeHtml(statement.text)}</div>
      `).join("")}
    </section>

    ${otherStatements.length ? `
      <section class="section">
        <h2>ملاحظات إضافية</h2>
        ${otherStatements.map((statement) => `
          <div class="scope-note">${escapeHtml(statement.text)}</div>
        `).join("")}
      </section>` : ""}

    ${relations.length ? `
      <section class="section">
        <h2>العلاقات</h2>
        <ul class="relation-list">
          ${relations.map((relation) => `
            <li>
              <span class="badge">${escapeHtml(relation.type)}</span>
              <a href="${escapeHtml(relation.canonical_url)}">${escapeHtml(relation.page_title)}</a>
            </li>`).join("")}
        </ul>
      </section>` : ""}

    ${(concept.tags ?? []).length ? `
      <section class="section">
        <h2>الوسوم</h2>
        <ul class="labels">
          ${concept.tags.map((tag) => `
            <li class="tag-chip">${escapeHtml(tag.text)} · ${tag.reuse_count}</li>
          `).join("")}
        </ul>
      </section>` : ""}

    ${sources.length ? `
      <section class="section">
        <h2>المصادر</h2>
        <ul class="source-list">
          ${sources.map((source) => `
            <li>
              ${escapeHtml(source.title)}
              ${source.author ? ` — ${escapeHtml(source.author)}` : ""}
              ${source.year ? ` (${escapeHtml(source.year)})` : ""}
              ${source.license ? ` · ${escapeHtml(source.license)}` : ""}
            </li>`).join("")}
        </ul>
      </section>` : ""}

    <div class="citation">
      <div>الرابط الدائم: <code>${escapeHtml(concept.canonical_url)}</code></div>
      <div>آخر تحديث: ${escapeHtml(formatDate(concept.updated_at))}</div>
      <div>معرّف النسخة: ${escapeHtml(concept.version_identifier ?? "غير متاح")}</div>
    </div>`;
}

function boot() {
  initializeTheme();
  const match = location.pathname.match(CONCEPT_PATH);
  if (match) {
    renderConcept(match[1]);
  } else {
    renderHome();
  }
}

boot();
