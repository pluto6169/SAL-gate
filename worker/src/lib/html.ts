import type { PublicConcept } from "../routes/concepts";
import type { SchemeRow, SchemeSummary, TreeNode } from "../routes/schemes";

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

function formatArabicDate(value: string | null): string {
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
  lang?: string;
  dir?: string;
  user?: { display_name: string } | null;
}

export function document({
  title,
  description,
  canonical,
  robots,
  ogType,
  body,
  ogTitle,
  extraHead = "",
  lang = "ar",
  dir = "rtl",
  user = null
}: ChromeOptions): string {
  const safeTitle = escapeHtml(title);
  const safeOgTitle = escapeHtml(ogTitle ?? title);
  const safeDescription = escapeHtml(description);
  const safeCanonical = escapeHtml(canonical);

  return `<!doctype html>
<html lang="${escapeHtml(lang)}" dir="${escapeHtml(dir)}">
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
      <a class="nav-link" href="/atlas">الأطلس</a>
      ${user
        ? `<a class="nav-link" href="/account">مساحة العمل</a><span class="nav-user muted">${escapeHtml(user.display_name)}</span>`
        : `<a class="nav-link" href="/login">دخول</a>`}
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

export type Language = "ar" | "en" | "fr";

export const LANGUAGE_DIR: Record<Language, "rtl" | "ltr"> = {
  ar: "rtl",
  en: "ltr",
  fr: "ltr"
};

export const LANGUAGE_NAMES: Record<Language, string> = {
  ar: "العربية",
  en: "English",
  fr: "Français"
};

const AR_LANGUAGE_NAMES: Record<Language, string> = {
  ar: "العربية",
  en: "الإنجليزية",
  fr: "الفرنسية"
};

interface UiStrings {
  dir: "rtl" | "ltr";
  home: string;
  alternativeLabels: string;
  definition: string;
  scopeNote: string;
  extraNotes: string;
  relations: string;
  tags: string;
  sources: string;
  placement: string;
  primary: string;
  cite: string;
  plain: string;
  apa: string;
  copy: string;
  copied: string;
  copyFailed: string;
  inArabic: string;
  permalink: string;
  updated: string;
  version: string;
  noDefinition: string;
  noVersion: string;
  languageBar: string;
  unavailableTitle: string;
  openAvailable: string;
}

const UI: Record<Language, UiStrings> = {
  ar: {
    dir: "rtl",
    home: "الرئيسية",
    alternativeLabels: "تسميات أخرى",
    definition: "التعريف",
    scopeNote: "ملاحظة النطاق",
    extraNotes: "ملاحظات إضافية",
    relations: "العلاقات",
    tags: "الوسوم",
    sources: "المصادر",
    placement: "موضعه في الشجرة",
    primary: "الموضع الأساسي",
    cite: "استشهد بهذا المفهوم",
    plain: "استشهاد نصي",
    apa: "APA (مبسّط)",
    copy: "نسخ",
    copied: "تم النسخ",
    copyFailed: "تعذّر النسخ",
    inArabic: "بالعربية",
    permalink: "الرابط الدائم",
    updated: "آخر تحديث",
    version: "معرّف النسخة",
    noDefinition: "لا يوجد تعريف بهذه اللغة بعد.",
    noVersion: "غير متاح",
    languageBar: "اللغات المتاحة",
    unavailableTitle: "هذا المفهوم غير متاح بهذه اللغة",
    openAvailable: "افتح النسخة المتاحة"
  },
  en: {
    dir: "ltr",
    home: "Home",
    alternativeLabels: "Alternative labels",
    definition: "Definition",
    scopeNote: "Scope note",
    extraNotes: "Additional notes",
    relations: "Relations",
    tags: "Tags",
    sources: "Sources",
    placement: "In the knowledge tree",
    primary: "Primary placement",
    cite: "Cite this concept",
    plain: "Plain citation",
    apa: "APA (short)",
    copy: "Copy",
    copied: "Copied",
    copyFailed: "Copy failed",
    inArabic: "in Arabic",
    permalink: "Permanent link",
    updated: "Last updated",
    version: "Version identifier",
    noDefinition: "No definition in this language yet.",
    noVersion: "Not available",
    languageBar: "Available languages",
    unavailableTitle: "This concept is not available in this language",
    openAvailable: "Open an available version"
  },
  fr: {
    dir: "ltr",
    home: "Accueil",
    alternativeLabels: "Étiquettes alternatives",
    definition: "Définition",
    scopeNote: "Note de portée",
    extraNotes: "Notes complémentaires",
    relations: "Relations",
    tags: "Mots-clés",
    sources: "Sources",
    placement: "Dans l'arbre des connaissances",
    primary: "Emplacement principal",
    cite: "Citer ce concept",
    plain: "Citation simple",
    apa: "APA (abrégé)",
    copy: "Copier",
    copied: "Copié",
    copyFailed: "Échec de la copie",
    inArabic: "en arabe",
    permalink: "Lien permanent",
    updated: "Dernière mise à jour",
    version: "Identifiant de version",
    noDefinition: "Pas encore de définition dans cette langue.",
    noVersion: "Non disponible",
    languageBar: "Langues disponibles",
    unavailableTitle: "Ce concept n'est pas disponible dans cette langue",
    openAvailable: "Ouvrir une version disponible"
  }
};

const MONTH_NAMES: Record<Language, string[]> = {
  ar: [
    "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
  ],
  en: [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ],
  fr: [
    "janvier", "février", "mars", "avril", "mai", "juin",
    "juillet", "août", "septembre", "octobre", "novembre", "décembre"
  ]
};

export function localizedDate(value: string, lang: Language): string {
  const iso = /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0];
  if (!iso) return value;
  const [year, month, day] = iso.split("-").map(Number);
  const index = (month ?? 1) - 1;
  const name = MONTH_NAMES[lang][index] ?? "";
  return `${day} ${name} ${year}`;
}

function languageBar(concept: PublicConcept, lang: Language, languages: Language[]): string {
  const items = languages.map((code) => {
    if (code === lang) {
      return `<span class="lang-current" aria-current="true">${escapeHtml(LANGUAGE_NAMES[code])}</span>`;
    }
    return `<a href="/c/${encodeURIComponent(concept.public_id)}?lang=${code}" hreflang="${code}" lang="${code}">${escapeHtml(LANGUAGE_NAMES[code])}</a>`;
  });
  return `      <nav class="lang-bar" aria-label="${escapeHtml(UI[lang].languageBar)}">${items.join("<span class=\"lang-sep\" aria-hidden=\"true\">·</span>")}</nav>`;
}

export function renderConceptPage(
  concept: PublicConcept,
  origin: string,
  lang: Language = "ar",
  languages: Language[] = [lang],
  workspace: { user: { display_name: string } | null; favorited: boolean; collections: Array<{ id: number; name: string }> } = { user: null, favorited: false, collections: [] }
): string {
  const ui = UI[lang];
  const canonical = absoluteUrl(concept.canonical_url, origin);
  const canonicalWithLang = lang === "ar" ? canonical : `${canonical}?lang=${lang}`;
  const definitions = concept.statements.filter(
    (item) => item.statement_type === "definition" && item.lang === lang
  );
  const scopeNotes = concept.statements.filter(
    (item) => item.statement_type === "scope_note" && item.lang === lang
  );
  const otherStatements = concept.statements.filter(
    (item) => !["definition", "scope_note"].includes(item.statement_type) && item.lang === lang
  );
  const preferred = concept.labels.find(
    (item) => item.label_type === "preferred" && item.lang === lang
  );
  const title = preferred?.text ?? concept.page_title;
  const alternativeLabels = concept.labels.filter(
    (item) => item.label_type !== "preferred" && item.lang === lang
  );
  const tags = concept.tags.filter((item) => item.lang === lang);
  const description = (definitions[0]?.text ?? `${title} — SAL Gate.`).slice(0, 200);
  const updated = localizedDate(concept.updated_at, lang);
  const version = concept.version_identifier ?? ui.noVersion;
  const year = /^\d{4}/.exec(concept.updated_at)?.[0] ?? "";
  const plainCitation =
    lang === "ar"
      ? `${title} — SAL Gate. الرابط الدائم: ${canonical}. آخر تحديث: ${updated}. معرّف النسخة: ${version}.`
      : lang === "fr"
        ? `${title} — SAL Gate. Lien permanent : ${canonical}. Dernière mise à jour : ${updated}. Version : ${version}.`
        : `${title} — SAL Gate. Permanent link: ${canonical}. Last updated: ${updated}. Version: ${version}.`;
  const apaCitation = `${title}. (${year}). SAL Gate. ${canonical}`;
  const alternateLinks = languages
    .map(
      (code) =>
        `    <link rel="alternate" hreflang="${code}" href="${escapeHtml(
          code === "ar" ? canonical : `${canonical}?lang=${code}`
        )}">`
    )
    .join("\n");
  const extraHead = `${alternateLinks}
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(canonical)}">`;

  const parts: string[] = [];
  parts.push(
    `      <nav class="crumbs"><a href="/">${escapeHtml(ui.home)}</a> / <span class="muted">${escapeHtml(concept.public_id)}</span></nav>`
  );
  parts.push(languageBar(concept, lang, languages));
  parts.push(`      <h1>${escapeHtml(title)}</h1>`);
  parts.push(`      <p class="muted">${escapeHtml(concept.class)} · ${escapeHtml(concept.scope)}</p>`);

  if (alternativeLabels.length) {
    parts.push(
      renderChips(
        alternativeLabels.map(
          (label) => `${escapeHtml(label.text)} — ${escapeHtml(label.label_type)}`
        ),
        "label-chip"
      )
    );
  }

  parts.push(`      <section class="section">`);
  parts.push(`        <h2>${escapeHtml(ui.definition)}</h2>`);
  parts.push(
    definitions.length
      ? definitions
          .map((statement) => `        <p class="definition">${escapeHtml(statement.text)}</p>`)
          .join("\n")
      : `        <p class="muted">${escapeHtml(ui.noDefinition)}</p>`
  );
  for (const statement of scopeNotes) {
    parts.push(
      `        <div class="scope-note"><strong>${escapeHtml(ui.scopeNote)}: </strong>${escapeHtml(statement.text)}</div>`
    );
  }
  parts.push(`      </section>`);

  if (otherStatements.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>${escapeHtml(ui.extraNotes)}</h2>`);
    for (const statement of otherStatements) {
      parts.push(`        <div class="scope-note">${escapeHtml(statement.text)}</div>`);
    }
    parts.push(`      </section>`);
  }

  if (concept.relations.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>${escapeHtml(ui.relations)}</h2>`);
    parts.push(`        <ul class="relation-list">`);
    for (const relation of concept.relations) {
      const localized = relation.titles.find((item) => item.lang === lang);
      const title =
        localized?.text ?? relation.titles.find((item) => item.lang === "ar")?.text ?? relation.page_title;
      const note =
        !localized && lang !== "ar"
          ? ` <span class="badge lang-note" lang="ar">${escapeHtml(ui.inArabic)}</span>`
          : "";
      parts.push(
        `          <li><span class="badge">${escapeHtml(relation.type)}</span> <a href="${escapeHtml(
          relation.canonical_url
        )}"${localized ? "" : ' lang="ar" dir="rtl"'}>${escapeHtml(title)}</a>${note}</li>`
      );
    }
    parts.push(`        </ul>`);
    parts.push(`      </section>`);
  }

  if (tags.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>${escapeHtml(ui.tags)}</h2>`);
    parts.push(
      renderChips(
        tags.map((tag) => `${escapeHtml(tag.text)} · ${tag.reuse_count}`),
        "tag-chip"
      )
    );
    parts.push(`      </section>`);
  }

  if (concept.sources.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>${escapeHtml(ui.sources)}</h2>`);
    parts.push(`        <ul class="source-list">`);
    for (const source of concept.sources) {
      const author = source.author ? ` — ${escapeHtml(source.author)}` : "";
      const year = source.year ? ` (${escapeHtml(source.year)})` : "";
      const license = source.license ? ` · ${escapeHtml(source.license)}` : "";
      const sourceNote =
        lang !== "ar"
          ? ` <span class="badge lang-note" lang="ar">${escapeHtml(ui.inArabic)}</span>`
          : "";
      parts.push(
        `          <li><span lang="ar" dir="rtl">${escapeHtml(source.title)}</span>${sourceNote}${author}${year}${license}</li>`
      );
    }
    parts.push(`        </ul>`);
    parts.push(`      </section>`);
  }

  if (concept.placements.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>${escapeHtml(ui.placement)}</h2>`);
    parts.push(`        <ul class="placement-list">`);
    for (const placement of concept.placements) {
      const pathLinks = placement.path
        .map(
          (step) =>
            `<a href="/t/${encodeURIComponent(placement.scheme_code)}/${encodeURIComponent(step.slug)}">${escapeHtml(step.node_label)}</a>`
        )
        .join(' <span class="crumb-sep">/</span> ');
      parts.push(
        `          <li><a href="/t/${encodeURIComponent(placement.scheme_code)}">${escapeHtml(placement.scheme_title)}</a>: ${pathLinks}${
          placement.is_primary ? ` <span class="badge">${escapeHtml(ui.primary)}</span>` : ""
        }</li>`
      );
    }
    parts.push(`        </ul>`);
    parts.push(`      </section>`);
  }

  parts.push(`      <div class="citation">`);
  parts.push(
    `        <div>${escapeHtml(ui.permalink)}: <code>${escapeHtml(concept.canonical_url)}</code></div>`
  );
  parts.push(`        <div>${escapeHtml(ui.updated)}: ${escapeHtml(updated)}</div>`);
  parts.push(`        <div>${escapeHtml(ui.version)}: ${escapeHtml(version)}</div>`);
  parts.push(`      </div>`);

  if (workspace.user) {
    const collectionOptions = workspace.collections
      .map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`)
      .join("");
    parts.push(`      <section class="section workspace-actions" aria-label="مساحة العمل">`);
    parts.push(`        <h2>مساحة العمل</h2>`);
    parts.push(
      `        <form class="inline-action" method="post" action="/api/workspace/favorites" data-workspace-form>
          <input type="hidden" name="concept_public_id" value="${escapeHtml(concept.public_id)}">
          <button class="button-quiet" type="submit"${workspace.favorited ? " disabled" : ""}>${workspace.favorited ? "في مفضلتي" : "احفظ في مفضلتي"}</button>
        </form>`
    );
    parts.push(
      `        <form class="account-form" method="post" action="/api/workspace/notes" data-workspace-form>
          <input type="hidden" name="concept_public_id" value="${escapeHtml(concept.public_id)}">
          <label class="field"><span>ملاحظة</span><textarea name="body" rows="3" maxlength="5000" required></textarea></label>
          <button class="button-quiet" type="submit">أضف ملاحظة</button>
        </form>`
    );
    if (workspace.collections.length) {
      parts.push(
        `        <form class="inline-action" method="post" action="/api/workspace/collections" data-collection-form data-concept="${escapeHtml(concept.public_id)}">
          <label class="field"><span>أضف إلى مجموعة</span><select name="collection_id" data-collection-select>${collectionOptions}</select></label>
          <button class="button-quiet" type="submit">أضف إلى المجموعة</button>
        </form>`
      );
    }
    parts.push(`        <div class="message" data-workspace-message role="status" aria-live="polite"></div>`);
    parts.push(`      </section>`);
  }

  parts.push(`      <section class="section cite-section">`);
  parts.push(`        <h2>${escapeHtml(ui.cite)}</h2>`);
  for (const [label, text] of [
    [ui.plain, plainCitation],
    [ui.apa, apaCitation]
  ] as const) {
    parts.push(`        <div class="cite-block">`);
    parts.push(`          <div class="cite-head">`);
    parts.push(`            <strong>${escapeHtml(label)}</strong>`);
    parts.push(
      `            <button class="copy-button" type="button" data-copy="${escapeHtml(text)}" data-copied="${escapeHtml(ui.copied)}" data-failed="${escapeHtml(ui.copyFailed)}">${escapeHtml(ui.copy)}</button>`
    );
    parts.push(`          </div>`);
    parts.push(`          <p class="cite-text">${escapeHtml(text)}</p>`);
    parts.push(`        </div>`);
  }
  parts.push(`      </section>`);

  return document({
    title: `${title} — SAL Gate`,
    description,
    canonical: canonicalWithLang,
    robots: "index, follow",
    ogType: "article",
    ogTitle: title,
    body: parts.join("\n"),
    lang,
    dir: LANGUAGE_DIR[lang],
    extraHead,
    user: workspace.user
  });
}

export function renderConceptLanguageUnavailable(
  concept: PublicConcept,
  origin: string,
  requested: Language,
  languages: Language[]
): string {
  const ui = UI[requested];
  const allArabicNames = languages.map((code) => AR_LANGUAGE_NAMES[code]);
  const joined =
    allArabicNames.length > 1
      ? `${allArabicNames.slice(0, -1).join("، ")} و${allArabicNames[allArabicNames.length - 1]}`
      : allArabicNames[0] ?? "العربية";
  const message = `هذا المفهوم متاح ${joined} فقط حالياً.`;
  const links = languages
    .filter((code) => code !== requested)
    .map(
      (code) =>
        `<li><a href="/c/${encodeURIComponent(concept.public_id)}?lang=${code}" hreflang="${code}" lang="${code}">${escapeHtml(LANGUAGE_NAMES[code])}</a></li>`
    )
    .join("");
  const canonical = `${absoluteUrl(concept.canonical_url, origin)}?lang=${requested}`;

  const body = [
    `      <nav class="crumbs"><a href="/">${escapeHtml(ui.home)}</a> / <span class="muted">${escapeHtml(concept.public_id)}</span></nav>`,
    languageBar(concept, requested, languages),
    `      <h1>${escapeHtml(ui.unavailableTitle)}</h1>`,
    `      <div class="error-box" role="alert">`,
    `        <strong lang="ar" dir="rtl">${escapeHtml(message)}</strong>`,
    `        <span>${escapeHtml(ui.openAvailable)}:</span>`,
    `        <ul class="lang-links">${links}</ul>`,
    `      </div>`
  ].join("\n");

  return document({
    title: `${ui.unavailableTitle} — SAL Gate`,
    description: `${concept.page_title} — SAL Gate`,
    canonical,
    robots: "noindex, follow",
    ogType: "article",
    body,
    lang: requested,
    dir: LANGUAGE_DIR[requested]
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

function renderTreeNodes(nodes: TreeNode[], schemeCode: string, depth: number): string {
  if (!nodes.length) return `<p class="muted">لا توجد عقد منشورة في هذه الخطة بعد.</p>`;

  const items = nodes.map((node) => {
    const link = `<a href="/t/${encodeURIComponent(schemeCode)}/${encodeURIComponent(node.slug)}">${escapeHtml(node.node_label)}</a>`;
    const count = `<span class="badge">${node.concept_count}</span>`;
    if (!node.children.length) {
      return `<li class="tree-leaf">${link} ${count}</li>`;
    }
    return `<li><details class="tree-branch"${depth === 0 ? " open" : ""}><summary>${link} ${count}</summary><ul class="tree-list">${renderTreeNodes(node.children, schemeCode, depth + 1)}</ul></details></li>`;
  });

  return `<ul class="tree-list">${items.join("")}</ul>`;
}

export function renderSchemeListPage(
  schemes: SchemeSummary[],
  origin: string,
  notFound = false
): string {
  const body = [
    `      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">خطط المعرفة</span></nav>`,
    `      <h1>خطط المعرفة</h1>`,
    `      <p class="muted">تصنيفات ومواضيع مرتبة في شجرة. كل رابط يفتح عقدة ومفاهيمها.</p>`
  ];

  if (notFound) {
    body.push(`      <div class="error-box" role="alert">
        <strong>الخطة غير موجودة</strong>
        <span>الرابط غير صحيح أو أن الخطة حُذفت. اختر خطة من القائمة.</span>
      </div>`);
  }

  if (!schemes.length) {
    body.push(`      <div class="empty-box">لا توجد خطط معرفة متاحة بعد.</div>`);
  } else {
    body.push(`      <ul class="scheme-list">`);
    for (const scheme of schemes) {
      body.push(
        `        <li class="scheme-card"><a href="/t/${encodeURIComponent(scheme.code)}">${escapeHtml(scheme.title)}</a>
          <div class="sub">${escapeHtml(scheme.description ?? scheme.scheme_type)} · ${scheme.node_count} عقدة · ${scheme.concept_count} مفهوم منشور</div></li>`
      );
    }
    body.push(`      </ul>`);
  }

  return document({
    title: "خطط المعرفة — SAL Gate",
    description: "خطط المعرفة في SAL Gate: تصنيفات شجرية لمفاهيم المكتبات والمعلومات.",
    canonical: `${origin}/t/`,
    robots: "index, follow",
    ogType: "website",
    body: body.join("\n")
  });
}

export function renderSchemePage(
  scheme: SchemeRow,
  tree: TreeNode[],
  origin: string,
  notFound = false
): string {
  const body = [
    `      <nav class="crumbs"><a href="/">الرئيسية</a> / <a href="/t/">خطط المعرفة</a> / <span class="muted">${escapeHtml(scheme.title)}</span></nav>`,
    `      <h1>${escapeHtml(scheme.title)}</h1>`,
    `      <p class="muted">${escapeHtml(scheme.scheme_type)} · ${escapeHtml(scheme.scope)}${scheme.description ? ` — ${escapeHtml(scheme.description)}` : ""}</p>`
  ];

  if (notFound) {
    body.push(`      <div class="error-box" role="alert">
        <strong>العقدة غير موجودة</strong>
        <span>هذه العقدة غير موجودة في الخطة. الشجرة الكاملة في الأسفل.</span>
      </div>`);
  }

  body.push(`      <div class="tree-wrap">${renderTreeNodes(tree, scheme.code, 0)}</div>`);

  return document({
    title: `${scheme.title} — SAL Gate`,
    description: scheme.description ?? `شجرة ${scheme.title} في SAL Gate.`,
    canonical: `${origin}/t/${encodeURIComponent(scheme.code)}`,
    robots: "index, follow",
    ogType: "website",
    body: body.join("\n")
  });
}

export function renderNodePage(
  scheme: SchemeRow,
  node: { slug: string; node_label: string; notation: string | null },
  path: Array<{ slug: string; node_label: string }>,
  children: TreeNode[],
  concepts: Array<{ public_id: string; page_title: string }>,
  stats: { node_count: number; concept_count: number },
  origin: string
): string {
  const schemeHref = `/t/${encodeURIComponent(scheme.code)}`;
  const breadcrumbParts = [
    `<a href="/">الرئيسية</a>`,
    `<a href="/t/">خطط المعرفة</a>`,
    `<a href="${schemeHref}">${escapeHtml(scheme.title)}</a>`
  ];
  path.slice(0, -1).forEach((step) => {
    breadcrumbParts.push(
      `<a href="${schemeHref}/${encodeURIComponent(step.slug)}">${escapeHtml(step.node_label)}</a>`
    );
  });
  breadcrumbParts.push(`<span class="muted">${escapeHtml(node.node_label)}</span>`);

  const body: string[] = [
    `      <nav class="crumbs">${breadcrumbParts.join(" / ")}</nav>`,
    `      <h1>${escapeHtml(node.node_label)}</h1>`,
    `      <p class="muted">${escapeHtml(scheme.title)} · ${concepts.length} مفهوم منشور${node.notation ? ` · ${escapeHtml(node.notation)}` : ""}</p>`
  ];

  body.push(`      <section class="section">`);
  body.push(`        <h2>المفاهيم في هذه العقدة</h2>`);
  if (!concepts.length) {
    body.push(`        <p class="muted">لا توجد مفاهيم منشورة في هذه العقدة.</p>`);
  } else {
    body.push(`        <ul class="concept-list">`);
    for (const concept of concepts) {
      body.push(
        `          <li><a href="/c/${encodeURIComponent(concept.public_id)}">${escapeHtml(concept.page_title)}</a></li>`
      );
    }
    body.push(`        </ul>`);
  }
  body.push(`      </section>`);

  if (children.length) {
    body.push(`      <section class="section">`);
    body.push(`        <h2>العقد الفرعية</h2>`);
    body.push(`        <ul class="child-list">`);
    for (const child of children) {
      body.push(
        `          <li><a href="${schemeHref}/${encodeURIComponent(child.slug)}">${escapeHtml(child.node_label)}</a> <span class="badge">${child.concept_count}</span></li>`
      );
    }
    body.push(`        </ul>`);
    body.push(`      </section>`);
  }

  body.push(
    `      <p class="muted"><a href="${schemeHref}">عرض الشجرة الكاملة</a> · ${stats.node_count} عقدة · ${stats.concept_count} مفهوم منشور في الخطة</p>`
  );

  return document({
    title: `${node.node_label} — ${scheme.title} — SAL Gate`,
    description: `عقدة ${node.node_label} في ${scheme.title}: ${concepts.length} مفهوم منشور.`,
    canonical: `${origin}${schemeHref}/${encodeURIComponent(node.slug)}`,
    robots: "index, follow",
    ogType: "website",
    body: body.join("\n")
  });
}

export function renderSearchResultsPage(
  origin: string,
  input: {
    query: string;
    lang: string | null;
    items: Array<{
      public_id: string;
      canonical_url: string;
      page_title: string;
      matched: string;
      lang: string;
      excerpt: string;
      distance: number | null;
      exact: boolean;
    }>;
    suggestions: string[];
    error?: string;
  },
  user: { display_name: string } | null = null
): string {
  const query = input.query;
  const langParam = input.lang ? `&lang=${encodeURIComponent(input.lang)}` : "";
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">نتائج البحث</span></nav>`);
  parts.push(`      <h1>نتائج البحث عن «${escapeHtml(query)}»</h1>`);
  parts.push(
    `      <form class="search-form" method="get" action="/search" role="search">
        <div class="search-box">
          <input name="q" type="search" value="${escapeHtml(query)}" minlength="2" maxlength="120" placeholder="مثال: فهرسة، أرشيف، مكتبة" aria-label="كلمة البحث" />
          <select name="lang" aria-label="لغة البحث">
            <option value=""${!input.lang ? " selected" : ""}>كل اللغات</option>
            <option value="ar"${input.lang === "ar" ? " selected" : ""}>العربية</option>
            <option value="en"${input.lang === "en" ? " selected" : ""}>English</option>
            <option value="fr"${input.lang === "fr" ? " selected" : ""}>Français</option>
          </select>
          <button type="submit">بحث</button>
        </div>
      </form>`
  );
  if (input.error) {
    parts.push(
      `      <div class="error-box" role="alert"><strong>البحث لم ينجح</strong><span>${escapeHtml(input.error)}</span></div>`
    );
  } else {
    if (input.suggestions.length) {
      const links = input.suggestions
        .map((suggestion) => `<a class="suggestion-link" href="/search?q=${encodeURIComponent(suggestion)}${langParam}">${escapeHtml(suggestion)}</a>`)
        .join("");
      parts.push(`      <div class="did-you-mean" role="status"><span class="muted">هل تقصد:</span> ${links}</div>`);
    }
    parts.push(`      <p class="muted">${input.items.length} نتيجة</p>`);
    if (!input.items.length) {
      parts.push(`      <div class="empty-box">لا توجد نتائج مطابقة حاليًا. جرّب كلمة أخرى أو تحقق من الإملاء.</div>`);
    } else {
      parts.push(`      <ul class="result-list">`);
      for (const item of input.items) {
        const badge = item.exact ? "" : `<span class="badge">تقريبي</span>`;
        parts.push(`        <li class="result"><a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a><span class="badge">${escapeHtml(item.public_id)}</span>${badge}<p>${escapeHtml(item.excerpt)}</p></li>`);
      }
      parts.push(`      </ul>`);
    }
  }
  return document_gen_search(origin, parts, input, user);
}

function document_gen_search(
  origin: string,
  parts: string[],
  input: { query: string; lang: string | null },
  user: { display_name: string } | null
): string {
  const langParam = input.lang ? `&lang=${encodeURIComponent(input.lang)}` : "";
  return document({
    title: `نتائج البحث عن «${escapeHtml(input.query)}» — SAL Gate`,
    description: "نتائج بحث SAL Gate في المفاهيم المنشورة والمعتمدة فقط.",
    canonical: `${origin}/search?q=${encodeURIComponent(input.query)}${langParam}`,
    robots: "noindex, follow",
    ogType: "website",
    body: parts.join("\n"),
    user
  });
}

export function renderRobots(origin: string): string {
  return `User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${origin}/sitemap.xml
`;
}
