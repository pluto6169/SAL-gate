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
  currentPath?: string;
}

export const NAV_LINKS: Array<{ href: string; label: string }> = [
  { href: "/rag", label: "المساعد" },
  { href: "/glossary", label: "القاموس" },
  { href: "/tree", label: "الشجرة" },
  { href: "/atlas", label: "الأطلس" },
  { href: "/sources", label: "المكتبة" },
  { href: "/lingua", label: "Lingua" },
  { href: "/search", label: "البحث" }
];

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
  user = null,
  currentPath = "/"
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
      <nav class="header-nav" aria-label="التنقل الرئيسي">
        ${NAV_LINKS.map(
          (link) =>
            `<a class="nav-link" href="${link.href}"${currentPath === link.href ? ' aria-current="page"' : ""}>${escapeHtml(link.label)}</a>`
        ).join("\n        ")}
        ${user
          ? `<a class="nav-link" href="/account"${currentPath === "/account" ? ' aria-current="page"' : ""}>مساحة العمل</a><span class="nav-user muted">${escapeHtml(user.display_name)}</span>`
          : `<a class="nav-link" href="/login">دخول</a>`}
      </nav>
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

// ---------------------------------------------------------------------------
// Knowledge tree: public root list and single-concept navigation
// ---------------------------------------------------------------------------

export interface TreeConceptRow {
  public_id: string;
  canonical_url: string;
  label: string;
  page_title: string;
  children: Array<{ public_id: string; canonical_url: string; label: string; page_title: string }>;
  parents: Array<{ public_id: string; canonical_url: string; label: string; page_title: string }>;
  breadcrumb: Array<{ public_id: string; canonical_url: string; label: string; page_title: string }>; // root -> ... -> this concept
  total_descendants: number;
}

export interface TreeListEntry {
  public_id: string;
  canonical_url: string;
  label: string;
  page_title: string;
  child_count: number;
  descendant_count: number;
}

export function renderTreeHomePage(origin: string, roots: TreeListEntry[], total: number, user: { display_name: string } | null = null): string {
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">شجرة المعرفة</span></nav>`);
  parts.push(`      <h1>شجرة المعرفة</h1>`);
  parts.push(`      <p class="muted">الجذور هي المفاهيم التي ليس لها أب. ${roots.length} جذر من ${total} مفهوم منشور. اذهب إلى أي مفهوم ثم تابع نزولًا إلى أبنائه.</p>`);
  if (!roots.length) {
    parts.push(`      <div class="empty-box">لا توجد مفاهيم منشورة بعد.</div>`);
  } else {
    parts.push(`      <h2>الجذور</h2>`);
    parts.push(`      <ul class="tree-root-list">`);
    for (const root of roots) {
      parts.push(
        `        <li><a href="/tree/${encodeURIComponent(root.public_id)}">${escapeHtml(root.label || root.page_title)}</a> <span class="badge">${escapeHtml(root.public_id)}</span> <span class="muted">${root.child_count} ابنًا · ${root.descendant_count} مفهومًا تحته</span> · <a href="${escapeHtml(root.canonical_url)}">صفحة المفهوم</a></li>`
      );
    }
    parts.push(`      </ul>`);
  }
  return document({
    title: "شجرة المعرفة — SAL Gate",
    description: "جذور شجرة المعرفة في SAL Gate مع روابط تصفّح بين المفاهيم.",
    canonical: `${origin}/tree`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    currentPath: "/tree"
  });
}

export function renderTreeConceptPage(origin: string, concept: TreeConceptRow, user: { display_name: string } | null = null): string {
  const labelOf = (item: { label: string; page_title: string }) => item.label || item.page_title;
  const title = labelOf(concept);
  const parts: string[] = [];
    const breadcrumb = concept.breadcrumb
    .map((step, index) =>
      index === concept.breadcrumb.length - 1
        ? `<span class="muted" aria-current="location">${escapeHtml(labelOf(step))}</span>`
        : `<a href="/tree/${encodeURIComponent(step.public_id)}">${escapeHtml(labelOf(step))}</a>`
    )
    .join(" <span class=\"crumb-sep\" aria-hidden=\"true\">/</span> ");
  parts.push(`      <nav class="crumbs" aria-label="مسار الشجرة">أنت هنا: <a href="/">الرئيسية</a> / <a href="/tree">شجرة المعرفة</a>${breadcrumb ? ` / ${breadcrumb}` : ""}</nav>`);
  parts.push(`      <h1>${escapeHtml(title)}</h1>`);
  parts.push(`      <p class="muted"><span class="badge">${escapeHtml(concept.public_id)}</span> ${concept.total_descendants} مفهوم تحته في الشجرة.</p>`);

  parts.push(`      <section class="section">`);
  parts.push(`        <h2>الأبناء المباشرون</h2>`);
  if (!concept.children.length) {
    parts.push(`        <p class="muted">هذا المفهوم آخر الشجرة — ليس له أبناء.</p>`);
  } else {
    parts.push(`        <ul class="tree-children">`);
    for (const child of concept.children) {
      parts.push(`          <li><a href="/tree/${encodeURIComponent(child.public_id)}">${escapeHtml(labelOf(child))}</a> <span class="badge">${escapeHtml(child.public_id)}</span></li>`);
    }
    parts.push(`        </ul>`);
  }
  parts.push(`      </section>`);

  if (concept.parents.length) {
    parts.push(`      <section class="section">`);
    parts.push(`        <h2>الآباء</h2>`);
    parts.push(`        <ul class="tree-children">`);
    for (const parent of concept.parents) {
      parts.push(`          <li><a href="/tree/${encodeURIComponent(parent.public_id)}">${escapeHtml(labelOf(parent))}</a> <span class="badge">${escapeHtml(parent.public_id)}</span></li>`);
    }
    parts.push(`        </ul>`);
    parts.push(`      </section>`);
  }

  parts.push(`      <p><a href="${escapeHtml(concept.canonical_url)}">صفحة المفهوم الكاملة والاستشهاد</a> · <a href="/tree">كل الجذور</a></p>`);
  return document({
    title: `${title} — الشجرة — SAL Gate`,
    description: `مفهوم ${title} في شجرة SAL Gate: أبناؤه وآباؤه ومساره.`,
    canonical: `${origin}/tree/${encodeURIComponent(concept.public_id)}`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    currentPath: "/tree"
  });
}

export function renderRobots(origin: string): string {
  return `User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${origin}/sitemap.xml
`;
}

// ---------------------------------------------------------------------------
// Glossary: alphabetical index of published concepts
// ---------------------------------------------------------------------------

export interface GlossaryEntry {
  letter: string;
  label: string;
  lang: Language;
  public_id: string;
  canonical_url: string;
  page_title: string;
}

export interface GlossaryPage {
  lang: Language; // page language, ar by default around an Arabic index
  filterLang: Language | null;
  letter: string;
  letters: string[];
  entries: GlossaryEntry[];
  total: number;
  page: number;
  perPage: number;
  pages: number;
  counts: Record<string, number>;
  strippedLetters: string[]; // letters cut off by pagination
}

export function renderGlossaryPage(origin: string, input: GlossaryPage, user: { display_name: string } | null = null): string {
  const pager = (page: number) => {
    const params = new URLSearchParams();
    if (input.filterLang) params.set("lang", input.filterLang);
    if (input.letter) params.set("letter", input.letter);
    if (page > 1) params.set("page", String(page));
    const query = params.toString();
    return `/glossary${query ? `?${query}` : ""}`;
  };
  const langParam = input.filterLang ? `&lang=${input.filterLang}` : "";

  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">القاموس</span></nav>`);
  parts.push(`      <h1>القاموس</h1>`);
  parts.push(
    `      <p class="muted">فهرس أبجدي لكل المفاهيم المنشورة — ${input.total} مفهوم.${input.filterLang ? ` يظهر مفهومات فيها تسمية ${escapeHtml(LANGUAGE_NAMES[input.filterLang])} فقط.` : ""}</p>`
  );
  parts.push(
    `      <form class="atlas-controls" method="get" action="/glossary" role="search">
        <label for="glossary-lang">لغة الفهرس</label>
        <select id="glossary-lang" name="lang" onchange="this.form.submit()">
          <option value=""${!input.filterLang ? " selected" : ""}>العربية (الكل)</option>
          <option value="ar"${input.filterLang === "ar" ? " selected" : ""}>العربية</option>
          <option value="en"${input.filterLang === "en" ? " selected" : ""}>English</option>
          <option value="fr"${input.filterLang === "fr" ? " selected" : ""}>Français</option>
        </select>
        <noscript><button type="submit">تطبيق</button></noscript>
      </form>`
  );

  // Letter strip: first letter (after normalization) of every entry's display label.
  if (input.letters.length) {
    const current = input.letter || null;
          const stripLinks = input.letters
      .map((letter) => {
        const params = new URLSearchParams();
        if (input.filterLang) params.set("lang", input.filterLang);
        params.set("letter", letter);
        const label = escapeHtml(letter);
        const count = input.counts[letter];
        const badge = count !== undefined ? ` <span class="badge">${count}</span>` : "";
        const inner = current === letter ? `<strong>${label}</strong>${badge}` : `<a href="/glossary?${params.toString()}">${label}</a>${badge}`;
        return `<li data-letter="${escapeHtml(letter)}">${inner}</li>`;
      })
      .join("");
    parts.push(
      `      <nav class="letter-strip" aria-label="حروف القاموس"><ul class="letter-list">${stripLinks}` +
        (current ? `<li><a href="/glossary${input.filterLang ? `?lang=${input.filterLang}` : ""}">كل الحروف</a></li>` : "") +
        `</ul></nav>`
    );
    void langParam;
  }

  parts.push(`      <h2>${escapeHtml(input.letter || "كل المفاهيم")}</h2>`);
  if (!input.entries.length) {
    parts.push(`      <div class="empty-box">لا توجد مفاهيم منشورة بهذا الحرف حاليًا.</div>`);
  } else {
    parts.push(`      <ul class="glossary-list">`);
    for (const entry of input.entries) {
  const note = entry.lang !== "ar" && !input.filterLang ? ` <span class="badge lang-note" lang="${entry.lang}">${escapeHtml(LANGUAGE_NAMES[entry.lang])}</span>` : "";
      parts.push(
        `        <li><a href="${escapeHtml(entry.canonical_url)}" lang="${entry.lang}">${escapeHtml(entry.label)}</a><span class="badge">${escapeHtml(entry.public_id)}</span>${note}</li>`
      );
    }
    parts.push(`      </ul>`);
  }

  if (input.pages > 1) {
    const items: string[] = [];
    if (input.page > 1) items.push(`<a href="${pager(input.page - 1)}">السابق</a>`);
    for (let n = 1; n <= input.pages; n += 1) {
      items.push(n === input.page ? `<strong aria-current="page">${n}</strong>` : `<a href="${pager(n)}">${n}</a>`);
    }
    if (input.page < input.pages) items.push(`<a href="${pager(input.page + 1)}">التالي</a>`);
    parts.push(`      <nav class="pager" aria-label="صفحات القاموس">${items.join("<span class=\"pager-sep\" aria-hidden=\"true\"> · </span>")}</nav>`);
  }
  if (input.strippedLetters.length) {
    parts.push(`      <p class="muted">حروف إضافية في صفحات لاحقة: ${input.strippedLetters.map((l) => escapeHtml(l)).join("، ")}.</p>`);
  }

  return document({
    title: "القاموس — SAL Gate",
    description: "فهرس أبجدي لكل المفاهيم المنشورة في SAL Gate مع روابط لصفحاتها.",
    canonical: `${origin}/glossary`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    currentPath: "/glossary"
  });
}

// ---------------------------------------------------------------------------
// Library: approved sources and the concepts citing them
// ---------------------------------------------------------------------------

export const SOURCE_TYPE_AR: Record<string, string> = {
  book: "كتاب",
  journal_article: "مقال دورية",
  report: "تقرير",
  standard: "معيار",
  thesis: "رسالة جامعية",
  website: "موقع إلكتروني",
  dataset: "بيانات",
  other: "أخرى"
};

export interface SourceListEntry {
  public_id: string;
  title: string;
  author: string | null;
  publisher: string | null;
  year: number | null;
  source_type: string;
  concept_count: number;
}

export function renderSourcesPage(origin: string, sources: SourceListEntry[], total: number, user: { display_name: string } | null = null): string {
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">المكتبة</span></nav>`);
  parts.push(`      <h1>المكتبة — المصادر المعتمدة</h1>`);
  parts.push(`      <p class="muted">${total} مصدر معتمد تُستشهد به المفاهيم المنشورة. افتح أي مصدر لترى المفاهيم المرتبطة به.</p>`);
  if (!sources.length) {
    parts.push(`      <div class="empty-box">لا توجد مصادر معتمدة مرتبطة بمفاهيم منشورة بعد.</div>`);
  } else {
    parts.push(`      <h2>كل المصادر</h2>`);
    parts.push(`      <ul class="source-cards">`);
    for (const source of sources) {
      const type = SOURCE_TYPE_AR[source.source_type] ?? source.source_type;
      const meta = [
        escapeHtml(type),
        source.year ? escapeHtml(source.year) : null,
        source.author ? escapeHtml(source.author) : null
      ]
        .filter(Boolean)
        .join(" · ");
      parts.push(
        `        <li class="scheme-card"><a href="/sources/${encodeURIComponent(source.public_id)}">${escapeHtml(source.title)}</a><span class="badge">${escapeHtml(source.public_id)}</span><div class="sub">${meta} · ${source.concept_count} مفهوم</div></li>`
      );
    }
    parts.push(`      </ul>`);
  }
  return document({
    title: "المكتبة — SAL Gate",
    description: "المصادر المعتمدة في SAL Gate وعدد المفاهيم التي تستشهد بها.",
    canonical: `${origin}/sources`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    currentPath: "/sources"
  });
}

export interface SourceDetail {
  public_id: string;
  title: string;
  author: string | null;
  publisher: string | null;
  year: number | null;
  source_type: string;
  identifier: string | null;
  url: string | null;
  access_note: string | null;
  license: string | null;
  concepts: Array<{ public_id: string; canonical_url: string; label: string; page_title: string }>;
}

export function renderSourcePage(origin: string, source: SourceDetail, user: { display_name: string } | null = null): string {
  const type = SOURCE_TYPE_AR[source.source_type] ?? source.source_type;
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">الرئيسية</a> / <a href="/sources">المكتبة</a> / <span class="muted">${escapeHtml(source.title)}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(source.title)}</h1>`);
  const meta: string[] = [escapeHtml(type)];
  if (source.year) meta.push(escapeHtml(source.year));
  if (source.author) meta.push(`المؤلف: ${escapeHtml(source.author)}`);
  if (source.publisher) meta.push(`الناشر: ${escapeHtml(source.publisher)}`);
  if (source.license) meta.push(`الترخيص: ${escapeHtml(source.license)}`);
  if (source.identifier) meta.push(`المعرّف: <span dir="ltr">${escapeHtml(source.identifier)}</span>`);
  parts.push(`      <p class="muted">${meta.join(" · ")}</p>`);
  if (source.url) {
    parts.push(`      <p><a href="${escapeHtml(source.url)}" rel="nofollow noopener">رابط المصدر الخارجي</a></p>`);
  }
  if (source.access_note) {
    parts.push(`      <p class="muted">${escapeHtml(source.access_note)}</p>`);
  }
  parts.push(`      <section class="section">`);
  parts.push(`        <h2>المفاهيم التي تستشهد بهذا المصدر</h2>`);
  if (!source.concepts.length) {
    parts.push(`        <p class="muted">لا توجد مفاهيم منشورة تستشهد بهذا المصدر حاليًا.</p>`);
  } else {
    parts.push(`        <ul class="concept-list">`);
    for (const concept of source.concepts) {
      parts.push(`          <li><a href="${escapeHtml(concept.canonical_url)}">${escapeHtml(concept.label || concept.page_title)}</a> <span class="badge">${escapeHtml(concept.public_id)}</span></li>`);
    }
    parts.push(`        </ul>`);
  }
  parts.push(`      </section>`);
  return document({
    title: `${source.title} — SAL Gate`,
    description: `مصدر معتمد في SAL Gate: ${source.title}. المفاهيم المستشهدة به: ${source.concepts.length}.`,
    canonical: `${origin}/sources/${encodeURIComponent(source.public_id)}`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    currentPath: "/sources"
  });
}

// ---------------------------------------------------------------------------
// Lingua: preferred labels side by side in the three languages
// ---------------------------------------------------------------------------

export interface LinguaRow {
  public_id: string;
  canonical_url: string;
  ar: string | null;
  en: string | null;
  fr: string | null;
  complete: boolean;
}

export function renderLinguaPage(
  origin: string,
  input: { rows: LinguaRow[]; total: number; missingOnly: boolean; page: number; pages: number; counts: { complete: number; incomplete: number } },
  user: { display_name: string } | null = null
): string {
  const pager = (page: number) => {
    const params = new URLSearchParams();
    if (input.missingOnly) params.set("missing", "1");
    if (page > 1) params.set("page", String(page));
    const query = params.toString();
    return `/lingua${query ? `?${query}` : ""}`;
  };
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">Lingua</span></nav>`);
  parts.push(`      <h1>Lingua — المصطلحات بين اللغات</h1>`);
  parts.push(
    `      <p class="muted">التسمية المفضلة لكل مفهوم بالعربية والإنجليزية والفرنسية معًا. مكتملة الترجمة: ${input.counts.complete} · ناقصة الترجمة: ${input.counts.incomplete} من ${input.total} مفهوم.</p>`
  );
  parts.push(`      <section class="section">`);
  parts.push(`        <h2>عرض</h2>`);
  parts.push(
    `        <p><a href="/lingua"${!input.missingOnly ? ' aria-current="page"' : ""}>كل المفاهيم</a> · <a href="/lingua?missing=1"${input.missingOnly ? ' aria-current="page"' : ""}>مفاهيم ناقصة الترجمة فقط</a></p>`
  );
  parts.push(`      </section>`);
  parts.push(`      <section class="section">`);
  parts.push(`        <h2>جدول التسميات</h2>`);
  if (!input.rows.length) {
    parts.push(`        <div class="empty-box">لا توجد مفاهيم مطابقة حاليًا.</div>`);
  } else {
    parts.push(`        <div class="table-wrap"><table class="lingua-table">`);
    parts.push(`          <thead><tr><th scope="col">المفهوم</th><th scope="col" lang="ar">العربية</th><th scope="col" lang="en">English</th><th scope="col" lang="fr">Français</th></tr></thead>`);
    parts.push(`          <tbody>`);
    for (const row of input.rows) {
      const arCell = row.ar ? `<span lang="ar" dir="rtl">${escapeHtml(row.ar)}</span>` : `<span class="missing-label" lang="ar">— ناقص</span>`;
      const enCell = row.en ? `<span lang="en" dir="ltr">${escapeHtml(row.en)}</span>` : `<span class="missing-label">— missing</span>`;
      const frCell = row.fr ? `<span lang="fr" dir="ltr">${escapeHtml(row.fr)}</span>` : `<span class="missing-label">— manquant</span>`;
      const titleLink = row.ar ? `<a href="${escapeHtml(row.canonical_url)}" lang="ar">${escapeHtml(row.ar)}</a>` : `<a href="${escapeHtml(row.canonical_url)}">${escapeHtml(row.public_id)}</a>`;
      const status = row.complete ? `<span class="badge">مكتمل</span>` : `<span class="badge badge-missing">ناقص</span>`;
      parts.push(`            <tr><td>${titleLink} <span class="badge">${escapeHtml(row.public_id)}</span>${status}</td><td>${arCell}</td><td>${enCell}</td><td>${frCell}</td></tr>`);
    }
    parts.push(`          </tbody></table></div>`);
  }
  parts.push(`      </section>`);
  if (input.pages > 1) {
    const items: string[] = [];
    if (input.page > 1) items.push(`<a href="${pager(input.page - 1)}">السابق</a>`);
    for (let n = 1; n <= input.pages; n += 1) {
      items.push(n === input.page ? `<strong aria-current="page">${n}</strong>` : `<a href="${pager(n)}">${n}</a>`);
    }
    if (input.page < input.pages) items.push(`<a href="${pager(input.page + 1)}">التالي</a>`);
    parts.push(`      <nav class="pager" aria-label="صفحات Lingua">${items.join("<span class=\"pager-sep\" aria-hidden=\"true\"> · </span>")}</nav>`);
  }
  return document({
    title: "Lingua — SAL Gate",
    description: "التسميات المفضلة لكل مفهوم بالعربية والإنجليزية والفرنسية في SAL Gate.",
    canonical: `${origin}/lingua`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    currentPath: "/lingua"
  });
}

// ---------------------------------------------------------------------------
// Product portal (home) and the browsing pages
// ---------------------------------------------------------------------------

export interface PortalCounts {
  concepts: number;
  sources: number;
  schemes: number;
}

export function renderPortalPage(
  origin: string,
  counts: PortalCounts,
  user: { display_name: string } | null = null
): string {
  const cards: Array<{ href: string | null; title: string; description: string; badge: string | null }> = [
    {
      href: "/search",
      title: "البحث",
      description: "ابحث في التسميات والتعريفات والوسوم المعتمدة بالعربية والإنجليزية والفرنسية، مع تصحيح الخطأ القريب.",
      badge: null
    },
    {
      href: "/glossary",
      title: "القاموس",
      description: `فهرس أبجدي لكل المفاهيم المنشورة — ${counts.concepts} مفهوم حتى الآن. ابدأ من الحرف أو صفِّ حسب اللغة.`,
      badge: null
    },
    {
      href: "/tree",
      title: "شجرة المعرفة",
      description: `تنقّل بين المفاهيم من الجذور حتى آخر الشجرة — ${counts.schemes} خطة معرفة.`,
      badge: null
    },
    {
      href: "/atlas",
      title: "الأطلس",
      description: "خريطة تفاعلية للعلاقات بين المفاهيم، مع لوحة ألوان لكل نوع علاقة وبديل نصي كامل.",
      badge: null
    },
    {
      href: "/sources",
      title: "المكتبة",
      description: `المصادر المعتمدة التي تدعم المفاهيم — ${counts.sources} مصدر. افتح أي مصدر لترى المفاهيم التي يستشهد بها.`,
      badge: null
    },
    {
      href: "/lingua",
      title: "Lingua",
      description: "التسمية المفضلة لكل مفهوم بالعربية والإنجليزية والفرنسية جنبًا إلى جنب، مع فلتر للمفاهيم ناقصة الترجمة.",
      badge: null
    },
    {
      href: null,
      title: "الاستشهاد",
      description: "رابط دائم ومعرّف نسخة لكل مفهوم، مع صيغتي استشهاد جاهزتين للنسخ في أسفل صفحة أي مفهوم — ابحث عن المفهوم ثم افتح صفحته.",
      badge: "من صفحة المفهوم"
    },
    {
      href: "/rag",
      title: "المساعد",
      description: "اسأل سؤالك بالعربية أو الإنجليزية، وخذ إجابة قصيرة من المحتوى المعتمد فقط بمصادر مرقّمة وروابط دائمة. لو الصياغة غير متاحة يعرض المقاطع نفسها.",
      badge: null
    },
    {
      href: null,
      title: "Research / Compass",
      description: "مساحة بحث وتأمل فوق المفاهيم والمصادر — لم تُبنَ بعد.",
      badge: "قريبًا"
    }
  ];

  const body: string[] = [];
  body.push(`      <h1>SAL Gate — بوابة المعرفة</h1>`);
  body.push(
    `      <p class="muted">مفاهيم موثّقة في علوم المكتبات والمعلومات بالعربية والإنجليزية والفرنسية. المحتوى المعروض منشور ومعتمد فقط، والمسودات لا تظهر.</p>`
  );
  body.push(
    `      <form class="search-form" method="get" action="/search" role="search">
        <div class="search-box">
          <label class="field"><span>كلمة البحث</span>
            <input name="q" type="search" minlength="2" maxlength="120" placeholder="مثال: فهرسة، أرشيف، مكتبة" aria-label="كلمة البحث">
          </label>
          <label class="field"><span>لغة البحث</span>
            <select name="lang" aria-label="لغة البحث">
              <option value="">كل اللغات</option>
              <option value="ar">العربية</option>
              <option value="en">English</option>
              <option value="fr">Français</option>
            </select>
          </label>
          <button type="submit">بحث</button>
        </div>
      </form>`
  );
  body.push(`      <h2 id="portal">منتجات المنصة</h2>`);
  body.push(`      <ul class="portal-grid">`);
  for (const card of cards) {
    const badge = card.badge ? ` <span class="badge badge-soon">${escapeHtml(card.badge)}</span>` : "";
    if (card.href) {
      body.push(
        `        <li class="portal-card"><h3><a href="${card.href}">${escapeHtml(card.title)}</a>${badge}</h3><p>${escapeHtml(card.description)}</p></li>`
      );
    } else {
      body.push(
        `        <li class="portal-card portal-card-soon" aria-disabled="true"><h3>${escapeHtml(card.title)}${badge}</h3><p>${escapeHtml(card.description)}</p></li>`
      );
    }
  }
  body.push(`      </ul>`);

  return document({
    title: "SAL Gate — بوابة المعرفة",
    description: "بوابة SAL Gate: بحث وقاموس وشجرة معرفة وأطلس ومكتبة وLingua واستشهاد، بمحتوى موثّق بالعربية والإنجليزية والفرنسية.",
    canonical: `${origin}/`,
    robots: "index, follow",
    ogType: "website",
    body: body.join("\n"),
    user,
    currentPath: "/"
  });
}

// ---------------------------------------------------------------------------
// RAG assistant: question page with citations and plain-chunk fallback
// ---------------------------------------------------------------------------

export interface RagPageSource {
  n: number;
  public_id: string;
  canonical_url: string;
  title: string;
  lang: string;
  kind: string;
  text: string;
}

export interface RagPageResult {
  status: "generated" | "fallback" | "no_evidence" | "invalid";
  answer: string | null;
  sources: RagPageSource[];
  error?: string;
}

function ragSourcesHtml(sources: RagPageSource[]): string {
  if (!sources.length) return "";
  const items = sources.map((s) => {
    const dir = s.lang === "ar" ? "rtl" : "ltr";
    return `        <li class="rag-source"><span class="badge">[${s.n}]</span> <a href="${escapeHtml(s.canonical_url)}">${escapeHtml(s.title)}</a> <span class="badge">${escapeHtml(s.public_id)}</span> <span class="muted">${escapeHtml(s.kind)}</span><p lang="${escapeHtml(s.lang)}" dir="${dir}">${escapeHtml(s.text)}</p></li>`;
  }).join("\n");
  return `      <section class="section">
        <h2>المقاطع المعتمدة المستخدمة</h2>
        <ol class="rag-source-list">
${items}
        </ol>
      </section>`;
}

export function renderRagPage(
  origin: string,
  input: { question: string; result: RagPageResult | null; user?: { display_name: string } | null }
): string {
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">المساعد</span></nav>`);
  parts.push(`      <h1>مساعد SAL Gate</h1>`);
  parts.push(`      <p class="muted">اسأل بالعربية أو الإنجليزية أو الفرنسية. يجيب المساعد من المحتوى المنشور والمعتمد فقط، مع مصادر مرقّمة. لو الصياغة غير متاحة مؤقتًا يعرض المقاطع نفسها كما هي. سؤالك لا يُحفظ.</p>`);
  parts.push(
    `      <form class="search-form" method="post" action="/rag" role="search">
        <div class="search-box">
          <label class="field"><span>سؤالك</span>
            <input name="q" type="text" value="${escapeHtml(input.question)}" maxlength="300" placeholder="مثال: ما تعريف الفهرسة الموضوعية؟" aria-label="سؤالك" required>
          </label>
          <button type="submit">اسأل المساعد</button>
        </div>
      </form>`
  );

  const result = input.result;
  if (result?.status === "invalid") {
    parts.push(`      <div class="error-box" role="alert"><strong>السؤال غير صالح</strong><span>${escapeHtml(result.error ?? "اكتب سؤالًا واضحًا.")}</span></div>`);
  } else if (result?.status === "no_evidence") {
    parts.push(`      <section class="section" aria-live="polite">
        <h2>الإجابة</h2>
        <div class="empty-box">مالقيتش في المحتوى المعتمد معلومة كافية تجاوب على السؤال ده. جرّب كلمة تانية من <a href="/search">البحث</a> أو <a href="/glossary">القاموس</a>.</div>
      </section>`);
  } else if (result?.status === "generated" && result.answer) {
    parts.push(`      <section class="section" aria-live="polite">
        <h2>الإجابة</h2>
        <p class="rag-answer">${escapeHtml(result.answer)}</p>
      </section>`);
    parts.push(ragSourcesHtml(result.sources));
  } else if (result?.status === "fallback") {
    parts.push(`      <div class="error-box" role="status"><strong>الصياغة غير متاحة مؤقتًا</strong><span>نعرض لك المقاطع المعتمدة نفسها بمصادرها من غير صياغة. افتح الرابط الدائم لكل مقطع لقراءة الصفحة كاملة.</span></div>`);
    parts.push(ragSourcesHtml(result.sources));
  }

  return document({
    title: "المساعد — SAL Gate",
    description: "مساعد SAL Gate: أجوبة قصيرة من المحتوى المنشور والمعتمد فقط، بمصادر مرقّمة وروابط دائمة.",
    canonical: `${origin}/rag`,
    robots: "noindex, follow",
    ogType: "website",
    body: parts.join("\n"),
    user: input.user ?? null,
    currentPath: "/rag"
  });
}
