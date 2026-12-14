import type { PublicConcept } from "../routes/concepts";

const MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر"
];

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#039;";
    }
  });
}

export function formatArabicDate(value: string | null): string {
  if (!value) return "غير متاح";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "غير متاح";
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function absoluteUrl(canonicalUrl: string, origin: string): string {
  try {
    return new URL(canonicalUrl, origin).href;
  } catch {
    return `${origin}/`;
  }
}

const THEME_SCRIPT = `<script>try{if(localStorage.getItem("sal-theme")==="light"){document.documentElement.dataset.theme="light"}}</script>`;

interface ChromeOptions {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  ogType: string;
  body: string;
  ogTitle?: string;
  extraHead?: string;
}

function document({
  title,
  description,
  canonical,
  robots,
  ogType,
  body,
  ogTitle,
  extraHead = ""
}: ChromeOptions): string {
  const safeTitle = escapeHtml(title);
  const safeOgTitle = escapeHtml(ogTitle ?? title);
  const safeDescription = escapeHtml(description);
  const safeCanonical = escapeHtml(canonical);

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDescription}">
  <meta name="robots" content="${escapeHtml(robots)}">
  <link rel="canonical" href="${safeCanonical}">
  <meta property="og:site_name" content="SAL Gate">
  <meta property="og:type" content="${escapeHtml(ogType)}">
  <meta property="og:title" content="${safeOgTitle}">
  <meta property="og:description" content="${safeDescription}">
  <meta property="og:url" content="${safeCanonical}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/tokens.css">
  <link rel="stylesheet" href="/styles.css">
  ${extraHead}
  ${THEME_SCRIPT}
</head>
<body>
  <a class="skip-link" href="#main">تخطَّ إلى المحتوى</a>

  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="/" aria-label="SAL Gate — الرئيسية">
        <span class="brand-mark" aria-hidden="true">S</span>
        <span class="brand-text">
          <strong>SAL Gate</strong>
          <small>بوابة المعرفة</small>
        </span>
      </a>
      <button class="theme-toggle" id="theme-toggle" type="button" aria-label="تبديل الوضع الفاتح والداكن">
        <span id="theme-icon" aria-hidden="true">☾</span>
        <span id="theme-label">داكن</span>
      </button>
    </div>
  </header>

  <main id="main" tabindex="-1">
    <div class="container" id="app">
${body}
    </div>
  </main>

  <footer class="site-footer">
    <p>SAL Gate — محتوى موثّق بالعربية والإنجليزية والفرنسية.</p>
  </footer>

  <script src="/app.js"></script>
</body>
</html>`;
}

function renderChips(items: string[], className: string): string {
  return `<ul class="labels">${items
    .map((item) => `<li class="${className}">${item}</li>`)
    .join("")}</ul>`;
}

export function renderConceptPage(concept: PublicConcept, origin: string): string {
  const canonical = absoluteUrl(concept.canonical_url, origin);
  const definitions = concept.statements.filter((item) => item.statement_type === "definition");
  const scopeNotes = concept.statements.filter((item) => item.statement_type === "scope_note");
  const otherStatements = concept.statements.filter(
    (item) => !["definition", "scope_note"].includes(item.statement_type)
  );
  const alternativeLabels = concept.labels.filter((item) => item.label_type !== "preferred");
  const description = (definitions[0]?.text ?? `مفهوم ${concept.page_title} في SAL Gate.`).slice(0, 200);

  const parts: string[] = [];
  parts.push(
    `      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">${escapeHtml(concept.public_id)}</span></nav>`
  );
  parts.push(`      <h1>${escapeHtml(concept.page_title)}</h1>`);
  parts.push(`      <p class="muted">${escapeHtml(concept.class)} · ${escapeHtml(concept.scope)}</p>`);

  if (alternativeLabels.length) {
    parts.push(
      renderChips(
        alternativeLabels.map(
          (label) =>
            `${escapeHtml(label.text)} — ${escapeHtml(label.lang)} (${escapeHtml(label.label_type)})`
        ),
        "label-chip"
      )
    );
  }

  parts.push(`      <section class="section">`);
  parts.push(`        <h2>التعريف</h2>`);
  parts.push(
    definitions.length
      ? definitions
          .map((statement) => `        <p class="definition">${escapeHtml(statement.text)}</p>`)
          .join("\n")
      : `        <p class="muted">لا يوجد تعريف منشور لهذا المفهوم بعد.</p>`
  );
  for (const statement of scopeNotes) {
    parts.push(
      `        <div class="scope-note"><strong>ملاحظة النطاق: </strong>${escapeHtml(statement.text)}</div>`
    );
  }
  parts.push(`      </section>`);

  if (otherStatements.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>ملاحظات إضافية</h2>`);
    for (const statement of otherStatements) {
      parts.push(`        <div class="scope-note">${escapeHtml(statement.text)}</div>`);
    }
    parts.push(`      </section>`);
  }

  if (concept.relations.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>العلاقات</h2>`);
    parts.push(`        <ul class="relation-list">`);
    for (const relation of concept.relations) {
      parts.push(
        `          <li><span class="badge">${escapeHtml(relation.type)}</span> <a href="${escapeHtml(relation.canonical_url)}">${escapeHtml(relation.page_title)}</a></li>`
      );
    }
    parts.push(`        </ul>`);
    parts.push(`      </section>`);
  }

  if (concept.tags.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>الوسوم</h2>`);
    parts.push(
      renderChips(
        concept.tags.map((tag) => `${escapeHtml(tag.text)} · ${tag.reuse_count}`),
        "tag-chip"
      )
    );
    parts.push(`      </section>`);
  }

  if (concept.sources.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>المصادر</h2>`);
    parts.push(`        <ul class="source-list">`);
    for (const source of concept.sources) {
      const author = source.author ? ` — ${escapeHtml(source.author)}` : "";
      const year = source.year ? ` (${escapeHtml(source.year)})` : "";
      const license = source.license ? ` · ${escapeHtml(source.license)}` : "";
      parts.push(`          <li>${escapeHtml(source.title)}${author}${year}${license}</li>`);
    }
    parts.push(`        </ul>`);
    parts.push(`      </section>`);
  }

  parts.push(`      <div class="citation">`);
  parts.push(
    `        <div>الرابط الدائم: <code>${escapeHtml(concept.canonical_url)}</code></div>`
  );
  parts.push(`        <div>آخر تحديث: ${escapeHtml(formatArabicDate(concept.updated_at))}</div>`);
  parts.push(
    `        <div>معرّف النسخة: ${escapeHtml(concept.version_identifier ?? "غير متاح")}</div>`
  );
  parts.push(`      </div>`);

  return document({
    title: `${concept.page_title} — SAL Gate`,
    description,
    canonical,
    robots: "index, follow",
    ogType: "article",
    ogTitle: concept.page_title,
    body: parts.join("\n")
  });
}

export function renderNotFoundPage(origin: string): string {
  return document({
    title: "الصفحة غير موجودة — SAL Gate",
    description: "الصفحة أو المفهوم المطلوب غير موجود أو غير منشور في SAL Gate.",
    canonical: `${origin}/`,
    robots: "noindex, follow",
    ogType: "website",
    body: `      <nav class="crumbs"><a href="/">الرئيسية</a></nav>
      <h1>الصفحة غير موجودة</h1>
      <div class="error-box" role="alert">
        <strong>هذا المفهوم غير موجود</strong>
        <span>الرابط غير صحيح، أو أن المفهوم لم يُنشر بعد. يمكنك العودة إلى الصفحة الرئيسية والبحث من جديد.</span>
      </div>
      <p><a href="/">العودة إلى البحث</a></p>`
  });
}

export function renderSitemap(
  entries: Array<{ public_id: string; updated_at: string }>,
  origin: string
): string {
  const urls = entries
    .map((entry) => {
      const loc = escapeHtml(`${origin}/c/${entry.public_id}`);
      const lastmod = entry.updated_at ? entry.updated_at.slice(0, 10) : "";
      return lastmod
        ? `  <url><loc>${loc}</loc><lastmod>${escapeHtml(lastmod)}</lastmod></url>`
        : `  <url><loc>${loc}</loc></url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}${urls ? "\n" : ""}</urlset>
`;
}

export function renderRobots(origin: string): string {
  return `User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${origin}/sitemap.xml
`;
}
