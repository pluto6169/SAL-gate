import type { PublicConcept } from "../routes/concepts";
import type { SchemeRow, SchemeSummary, TreeNode } from "../routes/schemes";
import {
  LANGUAGE_DIR,
  LANGUAGE_NAMES,
  isLanguage,
  languageNameInArabic,
  localizedDate,
  t,
  type Language,
  type Theme,
  type UiKey
} from "./i18n";
export type { Language };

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

const THEME_SCRIPT = `<script>try{var __c=document.cookie.match(/(?:^|;\s*)sal-theme=(dark|light)/);var __t=__c?__c[1]:(localStorage.getItem("sal-theme")==="light"||localStorage.getItem("sal-theme")==="dark"?localStorage.getItem("sal-theme"):document.documentElement.dataset.theme);if(__t==="light"||__t==="dark"){document.documentElement.dataset.theme=__t}}catch(e){}</script>`;
// The server already writes the correct data-theme from the sal-theme cookie
// (see siteTheme in i18n.ts); the inline script above stays only as a safety
// net for statically served pages. No light flash: HTML arrives correct.

const ICON_SPRITE = `<svg class="sprite-box" aria-hidden="true" focusable="false"><defs>
<symbol id="i-book" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></symbol>
<symbol id="i-network" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="16" y="16" width="6" height="6" rx="1"/><path d="M12 8v4"/><path d="M5 16v-2a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2"/></symbol>
<symbol id="i-globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></symbol>
<symbol id="i-library" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/></symbol>
<symbol id="i-tags" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1" fill="currentColor"/></symbol>
<symbol id="i-languages" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></symbol>
<symbol id="i-sparkles" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></symbol>
<symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></symbol>
<symbol id="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></symbol>
<symbol id="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></symbol>
<symbol id="i-menu" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></symbol>
<symbol id="i-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></symbol>
<symbol id="i-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></symbol>
<symbol id="i-link" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></symbol>
<symbol id="i-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></symbol>
<symbol id="i-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></symbol>
<symbol id="i-user" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></symbol>
<symbol id="i-quote" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></symbol>
</defs></svg>`;

function icon(name: string, cls = "icon"): string {
  return `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#${name}"/></svg>`;
}

interface ChromeOptions {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  ogType: string;
  body: string;
  ogTitle?: string;
  extraHead?: string;
  lang?: Language;
  dir?: "rtl" | "ltr";
  user?: { display_name: string } | null;
  currentPath?: string;
  theme?: Theme;
  extraScripts?: string;
}

export const NAV_LINKS: Array<{ href: string; key: UiKey; icon: string }> = [
  { href: "/rag", key: "navAssistant", icon: "i-sparkles" },
  { href: "/glossary", key: "navGlossary", icon: "i-book" },
  { href: "/tree", key: "navTree", icon: "i-network" },
  { href: "/atlas", key: "navAtlas", icon: "i-globe" },
  { href: "/sources", key: "navLibrary", icon: "i-library" },
  { href: "/lingua", key: "navLingua", icon: "i-languages" },
  { href: "/tags", key: "navTags", icon: "i-tags" },
  { href: "/search", key: "navSearch", icon: "i-search" }
];

function navLinkHtml(link: { href: string; key: UiKey; icon: string }, lang: Language, currentPath: string, withIcon: boolean): string {
  const current = currentPath === link.href || (currentPath.startsWith("/tags/") && link.href === "/tags") || (currentPath.startsWith("/t") && link.href === "/tree");
  return `<a class="nav-link" href="${link.href}"${current ? ' aria-current="page"' : ""}>${withIcon ? icon(link.icon) + " " : ""}${escapeHtml(t(lang, link.key))}</a>`;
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
  dir,
  user = null,
  currentPath = "/",
  theme = "dark",
  extraScripts = ""
}: ChromeOptions): string {
  const effectiveDir = dir ?? LANGUAGE_DIR[lang];
  const safeTitle = escapeHtml(title);
  const safeOgTitle = escapeHtml(ogTitle ?? title);
  const safeDescription = escapeHtml(description);
  const safeCanonical = escapeHtml(canonical);

  return `<!doctype html>
<html lang="${escapeHtml(lang)}" dir="${escapeHtml(effectiveDir)}" data-theme="${escapeHtml(theme)}">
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
  <link rel="icon" href="/brand/sal-gate-emblem.png" type="image/png">
  <link rel="apple-touch-icon" href="/brand/apple-touch-icon.png">
  <link rel="shortcut icon" type="image/png" href="/brand/sal-gate-emblem.png">
  <link rel="stylesheet" href="/tokens.css">
  <link rel="stylesheet" href="/fonts.css">
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/styles-b.css">
  <link rel="stylesheet" href="/preview.css">
  <link rel="preload" href="/fonts/ibm-plex-arabic-regular.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/amiri-400.woff2" as="font" type="font/woff2" crossorigin>
  ${extraHead}
  ${THEME_SCRIPT}
</head>
<body>
  ${ICON_SPRITE}
  <div class="pv-progress" aria-hidden="true"><i></i></div>
  <a class="skip-link" href="#main">${escapeHtml(t(lang, "skip"))}</a>

  <header class="site-header">
    <div class="header-inner">
      <button class="nav-menu-button" id="nav-menu-button" type="button" aria-expanded="false" aria-controls="mobile-drawer" aria-label="${escapeHtml(t(lang, "menuLabel"))}">${icon("i-menu")}<span>${escapeHtml(t(lang, "menuLabel"))}</span></button>
      <a class="brand" href="/" aria-label="${escapeHtml(t(lang, "brandHomeLabel"))}">
        <img class="brand-logo" src="/brand/sal-gate-emblem.png" alt="" width="40" height="40">
        <span class="brand-text">
          <strong>SAL Gate</strong>
          <small>${escapeHtml(t(lang, "brandSub"))}</small>
        </span>
      </a>
      <nav class="header-nav" aria-label="${escapeHtml(t(lang, "navMain"))}">
        ${NAV_LINKS.map((link) => navLinkHtml(link, lang, currentPath, false)).join("\n        ")}
        ${user
          ? `<a class="nav-link" href="/account"${currentPath === "/account" ? ' aria-current="page"' : ""}>${escapeHtml(t(lang, "navWorkspace"))}</a><span class="nav-user muted">${escapeHtml(user.display_name)}</span>`
          : `<a class="nav-link" href="/login">${escapeHtml(t(lang, "login"))}</a>`}
      </nav>
      <span class="header-actions">
        <span class="lang-switcher" role="group" aria-label="${escapeHtml(t(lang, "siteLanguage"))}">${["ar", "en", "fr"].map((code) => code === lang ? `<span class="lang-switch-current" aria-current="true" lang="${code}">${escapeHtml(LANGUAGE_NAMES[code as Language])}</span>` : `<a href="?lang=${code}" lang="${code}">${escapeHtml(LANGUAGE_NAMES[code as Language])}</a>`).join("")}</span>
        <button class="palette-open" id="palette-open" type="button" aria-haspopup="dialog" aria-controls="palette" aria-label="${escapeHtml(t(lang, "searchOpen"))}">${icon("i-search")}<span class="palette-open-label">${escapeHtml(t(lang, "searchOpen"))}</span><kbd>${escapeHtml(t(lang, "searchHint"))}</kbd></button>
        <button class="theme-toggle" id="theme-toggle" type="button" aria-label="${escapeHtml(t(lang, "themeToggle"))}" aria-pressed="${theme === "light" ? "true" : "false"}" data-theme-dark="${escapeHtml(t(lang, "themeDark"))}" data-theme-light="${escapeHtml(t(lang, "themeLight"))}">
          <span id="theme-icon" aria-hidden="true">${icon(theme === "light" ? "i-moon" : "i-sun")}</span>
          <span class="theme-label" id="theme-label">${escapeHtml(theme === "light" ? t(lang, "themeLight") : t(lang, "themeDark"))}</span>
        </button>
      </span>
    </div>
    <div class="mobile-drawer" id="mobile-drawer">
      <div class="drawer-langs" role="group" aria-label="${escapeHtml(t(lang, "siteLanguage"))}">${["ar", "en", "fr"].map((code) => code === lang ? `<span class="lang-switch-current" aria-current="true" lang="${code}">${escapeHtml(LANGUAGE_NAMES[code as Language])}</span>` : `<a href="?lang=${code}" lang="${code}">${escapeHtml(LANGUAGE_NAMES[code as Language])}</a>`).join("")}</div>
      <nav aria-label="${escapeHtml(t(lang, "navMain"))}">
        ${NAV_LINKS.map((link) => navLinkHtml(link, lang, currentPath, true)).join("\n        ")}
        ${user
          ? `<a class="nav-link" href="/account"${currentPath === "/account" ? ' aria-current="page"' : ""}>${icon("i-user")} ${escapeHtml(t(lang, "navWorkspace"))}</a><span class="nav-user muted">${escapeHtml(user.display_name)}</span>`
          : `<a class="nav-link" href="/login">${icon("i-user")} ${escapeHtml(t(lang, "login"))}</a>`}
      </nav>
    </div>
  </header>

  <main id="main" tabindex="-1">
    <div class="container pv-wrap pv-page-in" id="app">
${body}
    </div>
  </main>

  <footer class="site-footer">
    <div class="footer-inner">
      <div>
        <a class="brand" href="/" aria-label="${escapeHtml(t(lang, "brandHomeLabel"))}">
          <img class="brand-logo" src="/brand/sal-gate-emblem.png" alt="" width="40" height="40">
          <span class="brand-text"><strong>SAL Gate</strong><small>${escapeHtml(t(lang, "brandSub"))}</small></span>
        </a>
        <p class="footer-desc">${escapeHtml(t(lang, "footerDesc"))}</p>
      </div>
      <nav class="footer-col" aria-label="${escapeHtml(t(lang, "footerProducts"))}">
        <h3>${escapeHtml(t(lang, "footerProducts"))}</h3>
        <ul>
          ${NAV_LINKS.slice(0, 4).map((link) => `<li><a href="${link.href}">${escapeHtml(t(lang, link.key))}</a></li>`).join("\n          ")}
        </ul>
      </nav>
      <nav class="footer-col" aria-label="${escapeHtml(t(lang, "footerExplore"))}">
        <h3>${escapeHtml(t(lang, "footerExplore"))}</h3>
        <ul>
          ${NAV_LINKS.slice(4).map((link) => `<li><a href="${link.href}">${escapeHtml(t(lang, link.key))}</a></li>`).join("\n          ")}
        </ul>
      </nav>
    </div>
    <p class="footer-rights">${escapeHtml(t(lang, "footerRights"))}</p>
  </footer>

  <div class="pv-trail" id="trail-bar" hidden>
    <span class="pv-trail-label">${escapeHtml(t(lang, "trailLabel"))}</span>
    <span class="pv-trail-items" id="trail-items"></span>
    <button class="pv-trail-clear" id="trail-clear" type="button">${escapeHtml(t(lang, "trailClear"))}</button>
  </div>
  <div class="pv-palette-backdrop" id="palette-backdrop" hidden>
    <div class="pv-palette" id="palette" role="dialog" aria-modal="true" aria-label="${escapeHtml(t(lang, "paletteLabel"))}">
      <div class="palette-head">
        <label class="visually-hidden" for="palette-input">${escapeHtml(t(lang, "paletteLabel"))}</label>
        <input class="pv-palette-input" id="palette-input" type="search" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(t(lang, "palettePlaceholder"))}">
        <button class="pv-palette-close" id="palette-close" type="button" aria-label="${escapeHtml(t(lang, "paletteClose"))}">${icon("i-x")}</button>
      </div>
      <span data-palette-kind="concept" hidden>${escapeHtml(t(lang, "paletteConcept"))}</span><span data-palette-kind="label" hidden>${escapeHtml(t(lang, "paletteLabel2"))}</span><span data-palette-kind="standard" hidden>${escapeHtml(t(lang, "paletteStandard"))}</span><span data-palette-kind="source" hidden>${escapeHtml(t(lang, "paletteSource"))}</span><span data-palette-kind="tag" hidden>${escapeHtml(t(lang, "paletteTag"))}</span>
      <ul class="pv-palette-results" id="palette-results" role="listbox" aria-label="${escapeHtml(t(lang, "paletteLabel"))}"></ul>
      <p class="pv-palette-empty" id="palette-empty" hidden>${escapeHtml(t(lang, "paletteNoResults"))}</p>
    </div>
  </div>
  <div class="hover-card" id="hover-card" hidden role="tooltip"></div>
  <script src="/app.js"></script>
  <script src="/app-b.js"></script>
  <script src="/preview.js" defer></script>${extraScripts}
</body>
</html>`;
}

function emptyStateHtml(lang: Language, textKey: UiKey): string {
  return `      <div class="empty-box empty-state" role="status"><span class="empty-state-icon" aria-hidden="true">${icon("i-book", "icon icon-lg")}</span><strong>${escapeHtml(t(lang, "emptyStateTitle"))}</strong><span>${escapeHtml(t(lang, textKey))}</span></div>`;
}

function renderChips(items: string[], className: string): string {
  return `<ul class="labels">${items
    .map((item) => `<li class="${className}">${item}</li>`)
    .join("")}</ul>`;
}

// UI strings live in ./i18n (one dictionary, Arabic fallback). The concept
// page keeps its richer local field names built on top of t().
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

const CONCEPT_UI: Record<Language, UiStrings> = {
  ar: {
    dir: "rtl", home: "الرئيسية", alternativeLabels: "تسميات أخرى", definition: "التعريف",
    scopeNote: "ملاحظة النطاق", extraNotes: "ملاحظات إضافية", relations: "العلاقات", tags: "الوسوم",
    sources: "المصادر", placement: "موضعه في الشجرة", primary: "الموضع الأساسي", cite: "استشهد بهذا المفهوم",
    plain: "استشهاد نصي", apa: "APA (مبسّط)", copy: "نسخ", copied: "تم النسخ", copyFailed: "تعذّر النسخ",
    inArabic: "بالعربية", permalink: "الرابط الدائم", updated: "آخر تحديث", version: "معرّف النسخة",
    noDefinition: "لا يوجد تعريف بهذه اللغة بعد.", noVersion: "غير متاح", languageBar: "اللغات المتاحة",
    unavailableTitle: "هذا المفهوم غير متاح بهذه اللغة", openAvailable: "افتح النسخة المتاحة"
  },
  en: {
    dir: "ltr", home: "Home", alternativeLabels: "Alternative labels", definition: "Definition",
    scopeNote: "Scope note", extraNotes: "Additional notes", relations: "Relations", tags: "Tags",
    sources: "Sources", placement: "In the knowledge tree", primary: "Primary placement",
    cite: "Cite this concept", plain: "Plain citation", apa: "APA (short)", copy: "Copy",
    copied: "Copied", copyFailed: "Copy failed", inArabic: "in Arabic", permalink: "Permanent link",
    updated: "Last updated", version: "Version identifier", noDefinition: "No definition in this language yet.",
    noVersion: "Not available", languageBar: "Available languages",
    unavailableTitle: "This concept is not available in this language", openAvailable: "Open an available version"
  },
  fr: {
    dir: "ltr", home: "Accueil", alternativeLabels: "Étiquettes alternatives", definition: "Définition",
    scopeNote: "Note de portée", extraNotes: "Notes complémentaires", relations: "Relations", tags: "Mots-clés",
    sources: "Sources", placement: "Dans l'arbre des connaissances", primary: "Emplacement principal",
    cite: "Citer ce concept", plain: "Citation simple", apa: "APA (abrégé)", copy: "Copier",
    copied: "Copié", copyFailed: "Échec de la copie", inArabic: "en arabe", permalink: "Lien permanent",
    updated: "Dernière mise à jour", version: "Identifiant de version",
    noDefinition: "Pas encore de définition dans cette langue.", noVersion: "Non disponible",
    languageBar: "Langues disponibles", unavailableTitle: "Ce concept n'est pas disponible dans cette langue",
    openAvailable: "Ouvrir une version disponible"
  }
};

const UI: Record<Language, UiStrings> = CONCEPT_UI;

function languageBar(concept: PublicConcept, lang: Language, languages: Language[]): string {
  const items = languages.map((code) => {
    if (code === lang) {
      return `<span class="lang-current" aria-current="true">${escapeHtml(LANGUAGE_NAMES[code])}</span>`;
    }
    return `<a href="/c/${encodeURIComponent(concept.public_id)}?lang=${code}" hreflang="${code}" lang="${code}">${escapeHtml(LANGUAGE_NAMES[code])}</a>`;
  });
  return `      <nav class="lang-bar" aria-label="${escapeHtml(UI[lang].languageBar)}">${items.join("<span class=\"lang-sep\" aria-hidden=\"true\">·</span>")}</nav>`;
}

export interface FeaturedConcept {
  public_id: string;
  canonical_url: string;
  title: string;
  labels: Array<{ lang: string; text: string }>;
  excerpt: string;
  relation_count: number;
  updated_at?: string;
  neighbor_titles?: Array<{ type: string; title: string; canonical_url: string }>;
}

export function renderConceptPage(
  concept: PublicConcept,
  origin: string,
  lang: Language = "ar",
  languages: Language[] = [lang],
  workspace: { user: { display_name: string } | null; favorited: boolean; collections: Array<{ id: number; name: string }> } = { user: null, favorited: false, collections: [] }, theme: Theme = "dark"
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
  const foreignLabels = concept.labels.filter(
    (item) => item.label_type === "preferred" && item.lang !== lang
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
  const accessed = localizedDate(new Date().toISOString(), lang);
  const iso690Citation =
    lang === "ar"
      ? `${title}. بوابة SAL Gate. ${year}. [متاح على: ${canonical}]. [تم الاطلاع في: ${accessed}].`
      : lang === "fr"
        ? `${title}. Portail SAL Gate. ${year}. [Disponible sur : ${canonical}]. [Consulté le : ${accessed}].`
        : `${title}. SAL Gate portal. ${year}. [Available at: ${canonical}]. [Accessed: ${accessed}].`;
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

  const authorshipKey = (value: string): UiKey | null => {
    switch (value) {
      case "original": return "authorshipOriginal";
      case "quoted": return "authorshipQuoted";
      case "adapted": return "authorshipAdapted";
      case "synthesized": return "authorshipSynthesized";
      case "translation": return "authorshipTranslation";
      case "ai_draft": return "authorshipAiDraft";
      default: return null;
    }
  };
  const definitionMeta = (statement: PublicConcept["statements"][number]): string => {
    const bits: string[] = [];
    const key = authorshipKey(statement.authorship_type);
    if (key) bits.push(`<span class="badge">${escapeHtml(t(lang, key))}</span>`);
    if (statement.status === "approved") bits.push(`<span class="badge">${escapeHtml(t(lang, "definitionApproved"))}</span>`);
    else if (statement.status) bits.push(`<span class="badge badge-soft">${escapeHtml(statement.status)}</span>`);
    if (statement.reviewed_at) bits.push(`<span>${escapeHtml(t(lang, "reviewedAt"))} ${escapeHtml(localizedDate(statement.reviewed_at, lang))}</span>`);
    if (statement.responsible_agent) bits.push(`<span>${escapeHtml(t(lang, "editorWord"))}: ${escapeHtml(statement.responsible_agent)}</span>`);
    return bits.length ? `        <div class="definition-meta">${bits.join("")}</div>` : "";
  };

  // ----- main column (museum card) -----
  const main: string[] = [];
  main.push(`      <h1>${escapeHtml(title)}</h1>`);
  main.push(`      <p class="muted"><span class="badge">${escapeHtml(concept.public_id)}</span> ${escapeHtml(concept.class)} · ${escapeHtml(concept.scope)}</p>`);
  if (alternativeLabels.length) {
    main.push(
      renderChips(
        alternativeLabels.map(
          (label) => `${escapeHtml(label.text)} — ${escapeHtml(label.label_type)}`
        ),
        "label-chip"
      )
    );
  }
  if (foreignLabels.length) {
    main.push(`      <section class="pv-scrap pv-section-pad">`);
    main.push(`        <h2>${escapeHtml(t(lang, "foreignEquivalents"))}</h2>`);
    main.push(`        <ul class="foreign-labels">`);
    for (const label of foreignLabels) {
      main.push(
        `          <li><span lang="${escapeHtml(label.lang)}" dir="${escapeHtml(LANGUAGE_DIR[label.lang as Language] ?? "ltr")}">${escapeHtml(label.text)}</span> <span class="badge">${escapeHtml(LANGUAGE_NAMES[label.lang as Language] ?? label.lang)}</span></li>`
      );
    }
    main.push(`        </ul>`);
    main.push(`      </section>`);
  }

  main.push(`      <section class="pv-scrap pv-section-pad">`);
  main.push(`        <h2>${escapeHtml(ui.definition)}</h2>`);
  main.push(
    definitions.length
      ? definitions
          .map((statement) => `        <p class="definition">${escapeHtml(statement.text)}</p>\n${definitionMeta(statement)}`)
          .join("\n")
      : `        <p class="muted">${escapeHtml(ui.noDefinition)}</p>`
  );
  for (const statement of scopeNotes) {
    main.push(
      `        <div class="scope-note"><strong>${escapeHtml(ui.scopeNote)}: </strong>${escapeHtml(statement.text)}</div>`
    );
  }
  main.push(`      </section>`);

  if (otherStatements.length) {
    main.push(`      <section class="pv-scrap pv-section-pad">`);
    main.push(`        <h2>${escapeHtml(ui.extraNotes)}</h2>`);
    for (const statement of otherStatements) {
      main.push(`        <div class="scope-note">${escapeHtml(statement.text)}</div>`);
    }
    main.push(`      </section>`);
  }

  if (concept.sources.length) {
    main.push(`      <section class="pv-scrap pv-section-pad">`);
    main.push(`        <h2>${escapeHtml(ui.sources)}</h2>`);
    main.push(`        <ul class="source-list">`);
    for (const source of concept.sources) {
      const author = source.author ? ` — ${escapeHtml(source.author)}` : "";
      const sourceYear = source.year ? ` (${escapeHtml(source.year)})` : "";
      const license = source.license ? ` · ${escapeHtml(source.license)}` : "";
      const sourceNote =
        lang !== "ar"
          ? ` <span class="badge lang-note" lang="ar">${escapeHtml(ui.inArabic)}</span>`
          : "";
      main.push(
        `          <li><span lang="ar" dir="rtl">${escapeHtml(source.title)}</span>${sourceNote}${author}${sourceYear}${license}</li>`
      );
    }
    main.push(`        </ul>`);
    main.push(`      </section>`);
  }

  if (concept.relations.length) {
    main.push(`      <section class="pv-scrap pv-section-pad">`);
    main.push(`        <h2>${escapeHtml(ui.relations)}</h2>`);
    main.push(`        <ul class="relation-list">`);
    for (const relation of concept.relations) {
      const localized = relation.titles.find((item) => item.lang === lang);
      const relTitle =
        localized?.text ?? relation.titles.find((item) => item.lang === "ar")?.text ?? relation.page_title;
      const note =
        !localized && lang !== "ar"
          ? ` <span class="badge lang-note" lang="ar">${escapeHtml(ui.inArabic)}</span>`
          : "";
      main.push(
        `          <li><span class="badge">${escapeHtml(relation.type)}</span> <a href="${escapeHtml(
          relation.canonical_url
        )}"${localized ? "" : ' lang="ar" dir="rtl"'}>${escapeHtml(relTitle)}</a>${note}</li>`
      );
    }
    main.push(`        </ul>`);
    main.push(`      </section>`);
  }

  if (tags.length) {
    main.push(`      <section class="pv-scrap pv-section-pad">`);
    main.push(`        <h2>${escapeHtml(ui.tags)}</h2>`);
    main.push(
      renderChips(
        tags.map((tag) => `${escapeHtml(tag.text)} · ${tag.reuse_count}`),
        "tag-chip"
      )
    );
    main.push(`      </section>`);
  }

  // Linked tags (approved only) with links to their tag pages.
  if (concept.tags.length) {
    const tagLinks = concept.tags
      .map(
        (tag) =>
          `<li><a href="/tags/${encodeURIComponent(tag.text_normalized)}" lang="${escapeHtml(tag.lang)}">${escapeHtml(tag.text)}</a> <span class="badge">${tag.reuse_count}</span></li>`
      )
      .join("\n");
    main.push(`      <section class="section tag-links">`);
    main.push(`        <h2>${escapeHtml(ui.tags)}</h2>`);
    main.push(`        <ul class="tag-chip-links">`);
    main.push(`          ${tagLinks}`);
    main.push(`        </ul>`);
    main.push(`      </section>`);
  }

  main.push(`      <div class="citation tool-row">`);
  main.push(
    `        <div>${escapeHtml(ui.permalink)}: <code>${escapeHtml(concept.canonical_url)}</code></div>`
  );
  main.push(`        <div>${escapeHtml(ui.updated)}: ${escapeHtml(updated)}</div>`);
  main.push(`        <div>${escapeHtml(ui.version)}: ${escapeHtml(version)}</div>`);
  main.push(
    `        <button class="copy-button" type="button" data-copy-permalink="1" data-copy="${escapeHtml(canonical)}" data-copied="${escapeHtml(ui.copied)}" data-failed="${escapeHtml(ui.copyFailed)}">${icon("i-link")} ${escapeHtml(t(lang, "copyPermalink"))}</button>`
  );
  main.push(`      </div>`);

  main.push(`      <section class="section cite-section">`);
  main.push(`        <h2>${escapeHtml(ui.cite)}</h2>`);
  for (const [label, text] of [
    [ui.plain, plainCitation],
    [ui.apa, apaCitation],
    [t(lang, "iso690"), iso690Citation]
  ] as const) {
    main.push(`        <div class="cite-block">`);
    main.push(`          <div class="cite-head">`);
    main.push(`            <strong>${escapeHtml(label)}</strong>`);
    main.push(
      `            <button class="copy-button" type="button" data-copy="${escapeHtml(text)}" data-copied="${escapeHtml(ui.copied)}" data-failed="${escapeHtml(ui.copyFailed)}">${icon("i-copy")} ${escapeHtml(ui.copy)}</button>`
    );
    main.push(`          </div>`);
    main.push(`          <p class="cite-text">${escapeHtml(text)}</p>`);
    main.push(`        </div>`);
  }
  main.push(`      </section>`);

  // ----- tree-context column (start side) -----
  const treeCol: string[] = [];
  treeCol.push(`        <section class="side-panel" aria-label="${escapeHtml(t(lang, "treeContext"))}">`);
  treeCol.push(`        <h2>${icon("i-network")} ${escapeHtml(t(lang, "treeContext"))} — ${escapeHtml(ui.placement)}</h2>`);
  if (concept.placements.length) {
    treeCol.push(`        <ul class="placement-list">`);
    for (const placement of concept.placements) {
      const steps = placement.path
        .map(
          (step) =>
            `<a href="/t/${encodeURIComponent(placement.scheme_code)}/${encodeURIComponent(step.slug)}">${escapeHtml(step.node_label)}</a>`
        )
        .join(' <span class="crumb-sep">/</span> ');
      treeCol.push(
        `          <li><a href="/t/${encodeURIComponent(placement.scheme_code)}">${escapeHtml(placement.scheme_title)}</a><div class="placement-path">${steps}${placement.is_primary ? ` <span class="badge">${escapeHtml(ui.primary)}</span>` : ""}<span class="you-here">— ${escapeHtml(t(lang, "youAreHere2"))}: ${escapeHtml(title)}</span></div></li>`
      );
    }
    treeCol.push(`        </ul>`);
  } else {
    treeCol.push(`        <p class="side-panel-note">${escapeHtml(t(lang, "noSchemes"))}</p>`);
  }
  const treeChildren = concept.treeChildren ?? [];
  if (treeChildren.length) {
    treeCol.push(`        <details class="placement-children" open>`);
    treeCol.push(`          <summary>${escapeHtml(t(lang, "childNodes2"))} (${treeChildren.length})</summary>`);
    treeCol.push(`          <ul class="pv-grid pv-list-reset">`);
    for (const child of treeChildren) {
      treeCol.push(
        `            <li><a href="${escapeHtml(child.canonical_url)}">${escapeHtml(child.label || child.page_title)}</a></li>`
      );
    }
    treeCol.push(`          </ul>`);
    treeCol.push(`        </details>`);
  }
  treeCol.push(`        </section>`);

  // ----- assistant column (end side): atlas preview + ask -----
  const helpCol: string[] = [];
  helpCol.push(`        <section class="side-panel" aria-label="${escapeHtml(t(lang, "atlasPreview"))}">`);
  helpCol.push(`        <h2>${icon("i-globe")} ${escapeHtml(t(lang, "atlasPreview"))}</h2>`);
  const previewNodes = [
    { id: concept.public_id, label: title, focus: true },
    ...concept.relations.slice(0, 39).map((r) => ({
      id: r.public_id,
      label: r.titles.find((x) => x.lang === lang)?.text ?? r.titles.find((x) => x.lang === "ar")?.text ?? r.page_title,
      type: r.type
    }))
  ].filter((n, i, arr) => arr.findIndex((x) => x.id === n.id) === i).slice(0, 40);
  const previewEdges = concept.relations.slice(0, 39)
    .filter((r) => previewNodes.some((n) => n.id === r.public_id))
    .map((r, i) => ({ id: `e${i}`, source: concept.public_id, target: r.public_id, type: r.type }));
  const previewJson = escapeHtml(JSON.stringify({ nodes: previewNodes, edges: previewEdges }));
  helpCol.push(`        <div class="atlas-preview-box">`);
  helpCol.push(`          <div class="atlas-cy" id="atlas-preview-cy" data-preview='${previewJson}' role="img" aria-label="${escapeHtml(t(lang, "atlasPreview"))}: ${escapeHtml(title)}"></div>`);
  helpCol.push(`          <p class="atlas-preview-title">${escapeHtml(title)}</p>`);
  helpCol.push(`          <p><a href="/atlas?focus=${encodeURIComponent(concept.public_id)}">${escapeHtml(t(lang, "atlasOpenFull"))} ${icon("i-arrow")}</a></p>`);
  helpCol.push(`        </div>`);
  helpCol.push(`        </section>`);
  helpCol.push(`        <section class="side-panel" aria-label="${escapeHtml(t(lang, "askAssistantShort"))}">`);
  helpCol.push(`        <h2>${icon("i-sparkles")} ${escapeHtml(t(lang, "askAssistantShort"))}</h2>`);
  helpCol.push(
    `        <form class="ask-form" method="get" action="/rag" role="search">
          <label class="field"><span>${escapeHtml(t(lang, "askQuestion"))}</span><textarea name="q" rows="3" maxlength="600" required></textarea></label>
          <button class="button-primary" type="submit">${escapeHtml(t(lang, "askAssistantShort"))}</button>
        </form>`
  );
  helpCol.push(`        </section>`);

  // ----- workspace (below the card, full width of the main column) -----
  const workspaceHtml: string[] = [];
  if (workspace.user) {
    const collectionOptions = workspace.collections
      .map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`)
      .join("");
    workspaceHtml.push(`      <section class="section workspace-actions" aria-label="${escapeHtml(t(lang, "workspaceArea"))}">`);
    workspaceHtml.push(`        <h2>${escapeHtml(t(lang, "workspaceHeading"))}</h2>`);
    workspaceHtml.push(
      `        <form class="inline-action" method="post" action="/api/workspace/favorites" data-workspace-form>
          <input type="hidden" name="concept_public_id" value="${escapeHtml(concept.public_id)}">
          <button class="button-quiet" type="submit"${workspace.favorited ? " disabled" : ""}>${workspace.favorited ? escapeHtml(t(lang, "savedFavorite")) : escapeHtml(t(lang, "saveFavorite"))}</button>
        </form>`
    );
    workspaceHtml.push(
      `        <form class="account-form" method="post" action="/api/workspace/notes" data-workspace-form>
          <input type="hidden" name="concept_public_id" value="${escapeHtml(concept.public_id)}">
          <label class="field"><span>${escapeHtml(t(lang, "noteLabel"))}</span><textarea name="body" rows="3" maxlength="5000" required></textarea></label>
          <button class="button-quiet" type="submit">${escapeHtml(t(lang, "addNote"))}</button>
        </form>`
    );
    if (workspace.collections.length) {
      workspaceHtml.push(
        `        <form class="inline-action" method="post" action="/api/workspace/collections" data-collection-form data-concept="${escapeHtml(concept.public_id)}">
          <label class="field"><span>أضف إلى مجموعة</span><select name="collection_id" data-collection-select>${collectionOptions}</select></label>
          <button class="button-quiet" type="submit">أضف إلى المجموعة</button>
        </form>`
      );
    }
    workspaceHtml.push(
      `        <form class="account-form" method="post" action="/api/workspace/concepts/${escapeHtml(concept.public_id)}/tags" data-workspace-form data-tag-form>
          <h3>${escapeHtml(t(lang, "addTagHeading"))}</h3>
          <p class="muted">${escapeHtml(t(lang, "tagPendingMsg"))}</p>
          <label class="field"><span>${escapeHtml(t(lang, "tagTextLabel"))}</span><input name="text" type="text" maxlength="80" required></label>
          <label class="field"><span>${escapeHtml(t(lang, "tagLangLabel"))}</span>
            <select name="lang">
              <option value="ar"${lang === "ar" ? " selected" : ""}>العربية</option>
              <option value="en"${lang === "en" ? " selected" : ""}>English</option>
              <option value="fr"${lang === "fr" ? " selected" : ""}>Français</option>
            </select>
          </label>
          <button class="button-quiet" type="submit">${escapeHtml(t(lang, "addTagButton"))}</button>
        </form>`
    );
    workspaceHtml.push(`        <div class="message" data-workspace-message role="status" aria-live="polite"></div>`);
    workspaceHtml.push(`      </section>`);
  } else {
    workspaceHtml.push(`      <section class="section workspace-actions">`);
    workspaceHtml.push(`        <h3>${escapeHtml(t(lang, "addTagHeading"))}</h3>`);
    workspaceHtml.push(`        <p class="muted"><a href="/login">${escapeHtml(t(lang, "tagLoginRequired"))}</a></p>`);
    workspaceHtml.push(`      </section>`);
  }

  const body = [
    `      <nav class="crumbs"><a href="/">${escapeHtml(ui.home)}</a> / <span class="muted">${escapeHtml(concept.public_id)}</span></nav>`,
    languageBar(concept, lang, languages),
    `      <div class="concept-layout">`,
    `        <div class="concept-col concept-col-side">${treeCol.join("\n")}`,
    `        </div>`,
    `        <div class="concept-col concept-col-main concept-main-card">`,
    main.join("\n"),
    `        </div>`,
    `        <div class="concept-col concept-col-side">${helpCol.join("\n")}`,
    `        </div>`,
    `      </div>`,
    workspaceHtml.join("\n")
  ].join("\n");

  return document({
    title: `${title} — SAL Gate`,
    description,
    canonical: canonicalWithLang,
    robots: "index, follow",
    ogType: "article",
    ogTitle: title,
    body,
    lang,
    dir: LANGUAGE_DIR[lang],
    extraHead,
    user: workspace.user,
    extraScripts: `\n  <script src="/cytoscape.min.js" defer></script>\n  <script src="/concept-atlas.js" defer></script>`
  });
}

export function renderConceptLanguageUnavailable(
  concept: PublicConcept,
  origin: string,
  requested: Language,
  languages: Language[], theme: Theme = "dark"
): string {
  const ui = UI[requested];
  const allArabicNames = languages.map((code) => languageNameInArabic(code));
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

export function renderNotFoundPage(origin: string, lang: Language = "ar", theme: Theme = "dark"): string {
  return document({
    title: t(lang, "notFoundTitle"),
    description: t(lang, "notFoundDesc"),
    canonical: `${origin}/`,
    robots: "noindex, follow",
    ogType: "website",
    body: `      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a></nav>
      <h1>${escapeHtml(t(lang, "notFoundHeading"))}</h1>
      <div class="error-box" role="alert">
        <strong>${escapeHtml(t(lang, "notFoundStrong"))}</strong>
        <span>${escapeHtml(t(lang, "notFoundText"))}</span>
      </div>
      <p><a href="/search">${escapeHtml(t(lang, "backToSearch"))}</a></p>`,
    lang,
    currentPath: "",
    theme,
  });
}

export function renderSitemap(
  entries: Array<{ public_id: string; updated_at: string }>,
  origin: string, theme: Theme = "dark"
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

function renderTreeNodes(nodes: TreeNode[], schemeCode: string, depth: number, lang: Language = "ar"): string {
  if (!nodes.length) return `<p class="muted">${escapeHtml(t(lang, "emptyTree"))}</p>`;
  // (unchanged)

  const items = nodes.map((node) => {
    const link = `<a href="/t/${encodeURIComponent(schemeCode)}/${encodeURIComponent(node.slug)}">${escapeHtml(node.node_label)}</a>`;
    const count = `<span class="badge">${node.concept_count}</span>`;
    if (!node.children.length) {
      return `<li class="tree-leaf">${link} ${count}</li>`;
    }
    return `<li><details class="tree-branch"${depth === 0 ? " open" : ""}><summary>${link} ${count}</summary><ul class="tree-list">${renderTreeNodes(node.children, schemeCode, depth + 1, lang)}</ul></details></li>`;
  });

  return `<ul class="tree-list">${items.join("")}</ul>`;
}

export function renderSchemeListPage(
  schemes: SchemeSummary[],
  origin: string,
  notFound = false,
  lang: Language = "ar",
  user: { display_name: string } | null = null, theme: Theme = "dark"
): string {
  const body = [
    `      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "schemesCrumb"))}</span></nav>`,
    `      <h1>${escapeHtml(t(lang, "schemesTitle"))}</h1>`,
    `      <p class="muted">${escapeHtml(t(lang, "schemesDesc"))}</p>`
  ];

  if (notFound) {
    body.push(`      <div class="error-box" role="alert">
        <strong>${escapeHtml(t(lang, "schemeNotFoundStrong"))}</strong>
        <span>${escapeHtml(t(lang, "schemeNotFoundText"))}</span>
      </div>`);
  }

  if (!schemes.length) {
    body.push(emptyStateHtml(lang, "noSchemes"));
  } else {
    body.push(`      <ul class="scheme-list">`);
    for (const scheme of schemes) {
      body.push(
        `        <li class="scheme-card"><a href="/t/${encodeURIComponent(scheme.code)}">${escapeHtml(scheme.title)}</a>
          <div class="sub">${escapeHtml(scheme.description ?? scheme.scheme_type)} · ${scheme.node_count} ${escapeHtml(t(lang, "nodesWord"))} · ${scheme.concept_count} ${escapeHtml(t(lang, "publishedConceptsWord"))}</div></li>`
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
    body: body.join("\n"),
    lang,
    user,
    currentPath: "/t",
    theme,
  });
}

export function renderSchemePage(
  scheme: SchemeRow,
  tree: TreeNode[],
  origin: string,
  notFound = false,
  lang: Language = "ar",
  user: { display_name: string } | null = null, theme: Theme = "dark"
): string {
  const body = [
    `      <nav class="crumbs"><a href="/">الرئيسية</a> / <a href="/t/">${escapeHtml(t(lang, "schemesCrumb"))}</a> / <span class="muted">${escapeHtml(scheme.title)}</span></nav>`,
    `      <h1>${escapeHtml(scheme.title)}</h1>`,
    `      <p class="muted">${escapeHtml(scheme.scheme_type)} · ${escapeHtml(scheme.scope)}${scheme.description ? ` — ${escapeHtml(scheme.description)}` : ""}</p>`
  ];

  if (notFound) {
    body.push(`      <div class="error-box" role="alert">
        <strong>${escapeHtml(t(lang, "nodeNotFoundStrong"))}</strong>
        <span>${escapeHtml(t(lang, "nodeNotFoundText"))}</span>
      </div>`);
  }

  body.push(`      <div class="tree-wrap">${renderTreeNodes(tree, scheme.code, 0, lang)}</div>`);

  return document({
    title: `${scheme.title} — SAL Gate`,
    description: scheme.description ?? `شجرة ${scheme.title} في SAL Gate.`,
    canonical: `${origin}/t/${encodeURIComponent(scheme.code)}`,
    robots: "index, follow",
    ogType: "website",
    body: body.join("\n"),
    lang,
    user,
    currentPath: "/t",
    theme,
  });
}

export function renderNodePage(
  scheme: SchemeRow,
  node: { slug: string; node_label: string; notation: string | null },
  path: Array<{ slug: string; node_label: string }>,
  children: TreeNode[],
  concepts: Array<{ public_id: string; page_title: string }>,
  stats: { node_count: number; concept_count: number },
  origin: string,
  lang: Language = "ar",
  user: { display_name: string } | null = null, theme: Theme = "dark"
): string {
  const schemeHref = `/t/${encodeURIComponent(scheme.code)}`;
  const breadcrumbParts = [
    `<a href="/">${escapeHtml(t(lang, "home"))}</a>`,
    `<a href="/t/">${escapeHtml(t(lang, "schemesCrumb"))}</a>`,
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
    `      <p class="muted">${escapeHtml(scheme.title)} · ${concepts.length} ${escapeHtml(t(lang, "publishedConceptsWord"))}${node.notation ? ` · ${escapeHtml(node.notation)}` : ""}</p>`
  ];

  body.push(`      <section class="pv-scrap pv-section-pad">`);
  body.push(`        <h2>${escapeHtml(t(lang, "conceptsInNode"))}</h2>`);
  if (!concepts.length) {
    body.push(`        <p class="muted">${escapeHtml(t(lang, "noConceptsInNode"))}</p>`);
  } else {
    body.push(`        <ul class="pv-grid pv-list-reset">`);
    for (const concept of concepts) {
      body.push(
        `          <li><a href="/c/${encodeURIComponent(concept.public_id)}">${escapeHtml(concept.page_title)}</a></li>`
      );
    }
    body.push(`        </ul>`);
  }
  body.push(`      </section>`);

  if (children.length) {
    body.push(`      <section class="pv-scrap pv-section-pad">`);
    body.push(`        <h2>${escapeHtml(t(lang, "childNodes"))}</h2>`);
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
    `      <p class="muted"><a href="${schemeHref}">${escapeHtml(t(lang, "viewFullTree"))}</a> · ${stats.node_count} ${escapeHtml(t(lang, "nodesWord"))} · ${stats.concept_count} ${escapeHtml(t(lang, "publishedConceptsWord"))} ${escapeHtml(t(lang, "nodeStatsSuffix"))}</p>`
  );

  return document({
    title: `${node.node_label} — ${scheme.title} — SAL Gate`,
    description: `عقدة ${node.node_label} في ${scheme.title}: ${concepts.length} مفهوم منشور.`,
    canonical: `${origin}${schemeHref}/${encodeURIComponent(node.slug)}`,
    robots: "index, follow",
    ogType: "website",
    body: body.join("\n"),
    lang,
    user,
    currentPath: "/t",
    theme,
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
    tag?: { slug: string; text: string } | null;
    tags?: Array<{ slug: string; text: string; lang: string }>;
  },
  user: { display_name: string } | null = null,
  lang: Language = "ar", theme: Theme = "dark"
): string {
  const query = input.query;
  const langParam = input.lang ? `&lang=${encodeURIComponent(input.lang)}` : "";
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "searchResultsCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "searchResultsTitle", { q: query }))}</h1>`);
  parts.push(
    `      <form class="search-form" method="get" action="/search" role="search">
        <div class="search-box">
          <input name="q" type="search" value="${escapeHtml(query)}" minlength="2" maxlength="120" placeholder="${escapeHtml(t(lang, "searchPlaceholder"))}" aria-label="${escapeHtml(t(lang, "searchWord"))}" />
          <select name="lang" aria-label="${escapeHtml(t(lang, "searchLangLabel"))}">
            <option value=""${!input.lang ? " selected" : ""}>${escapeHtml(t(lang, "allLanguages"))}</option>
            <option value="ar"${input.lang === "ar" ? " selected" : ""}>العربية</option>
            <option value="en"${input.lang === "en" ? " selected" : ""}>English</option>
            <option value="fr"${input.lang === "fr" ? " selected" : ""}>Français</option>
          </select>
          <button type="submit">${escapeHtml(t(lang, "search"))}</button>
        </div>
      </form>`
  );
  if (input.tags && input.tags.length) {
    const tagOptions = input.tags
      .map(
        (tag) =>
          `<option value="${escapeHtml(tag.slug)}"${input.tag && input.tag.slug === tag.slug ? " selected" : ""} lang="${escapeHtml(tag.lang)}">${escapeHtml(tag.text)}</option>`
      )
      .join("");
    parts.push(
      `      <form class="search-form" method="get" action="/search" role="search">
        <div class="search-box">
          <label class="field"><span>${escapeHtml(t(lang, "tagFilterLabel"))}</span>
            <select name="tag" aria-label="${escapeHtml(t(lang, "tagFilterLabel"))}">
              <option value="">${escapeHtml(t(lang, "allTags"))}</option>
              ${tagOptions}
            </select>
          </label>
          <input type="hidden" name="q" value="${escapeHtml(query)}">
          ${input.lang ? `<input type="hidden" name="lang" value="${escapeHtml(input.lang)}">` : ""}
          <button type="submit">${escapeHtml(t(lang, "apply"))}</button>
        </div>
      </form>`
    );
  }
  if (input.error) {
    parts.push(
      `      <div class="error-box" role="alert"><strong>${escapeHtml(t(lang, "searchFailedTitle"))}</strong><span>${escapeHtml(input.error)}</span></div>`
    );
  } else {
    if (input.suggestions.length) {
      const links = input.suggestions
        .map((suggestion) => `<a class="suggestion-link" href="/search?q=${encodeURIComponent(suggestion)}${langParam}">${escapeHtml(suggestion)}</a>`)
        .join("");
      parts.push(`      <div class="did-you-mean" role="status"><span class="muted">${escapeHtml(t(lang, "didYouMean"))}</span> ${links}</div>`);
    }
    parts.push(`      <p class="muted">${escapeHtml(t(lang, "resultsCount", { count: input.items.length }))}</p>`);
    if (!input.items.length) {
      parts.push(`      <div class="empty-box">${escapeHtml(t(lang, "noResults"))}</div>`);
    } else {
      parts.push(`      <ul class="pv-results pv-list-reset">`);
      for (const item of input.items) {
        const badge = item.exact ? "" : `<span class="badge">${escapeHtml(t(lang, "approximate"))}</span>`;
        parts.push(`        <li class="pv-result-card"><a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a><span class="badge">${escapeHtml(item.public_id)}</span>${badge}<p>${escapeHtml(item.excerpt)}</p></li>`);
      }
      parts.push(`      </ul>`);
    }
  }
  return document_gen_search(origin, parts, input, user, lang);
}

function document_gen_search(
  origin: string,
  parts: string[],
  input: { query: string; lang: string | null },
  user: { display_name: string } | null,
  lang: Language = "ar",
  theme: Theme = "dark"
): string {
  const langParam = input.lang ? `&lang=${encodeURIComponent(input.lang)}` : "";
  return document({
    title: `${t(lang, "searchResultsTitle", { q: input.query })} — SAL Gate`,
    description: t(lang, "searchPageDesc"),
    canonical: `${origin}/search?q=${encodeURIComponent(input.query)}${langParam}`,
    robots: "noindex, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath: "/search",
    theme,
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

export function renderTreeHomePage(origin: string, roots: TreeListEntry[], total: number, user: { display_name: string } | null = null, lang: Language = "ar", theme: Theme = "dark"): string {
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "treeCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "treeTitle"))}</h1>`);
  parts.push(`<p class="muted">${escapeHtml(t(lang, "treeDesc", { roots: roots.length, total }))}</p>`);
  if (!roots.length) {
    parts.push(emptyStateHtml(lang, "emptyTreePage"));
  } else {
    parts.push(`      <h2>${escapeHtml(t(lang, "rootsHeading"))}</h2>`);
    parts.push(`      <ul class="pv-grid pv-list-reset">`);
    for (const root of roots) {
      parts.push(
        `        <li><a href="/tree/${encodeURIComponent(root.public_id)}">${escapeHtml(root.label || root.page_title)}</a> <span class="badge">${escapeHtml(root.public_id)}</span> <span class="muted">${root.child_count} ${escapeHtml(t(lang, "childrenWord"))} · ${root.descendant_count} ${escapeHtml(t(lang, "underWord"))}</span> · <a href="${escapeHtml(root.canonical_url)}">${escapeHtml(t(lang, "conceptPageLink"))}</a></li>`
      );
    }
    parts.push(`      </ul>`);
  }
  return document({
    title: `${t(lang, "treeTitle")} — SAL Gate`,
    description: t(lang, "treePageDesc"),
    canonical: `${origin}/tree`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath: "/tree",
    theme,
  });
}

export function renderTreeConceptPage(origin: string, concept: TreeConceptRow, user: { display_name: string } | null = null, lang: Language = "ar", theme: Theme = "dark"): string {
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
  parts.push(`      <nav class="crumbs" aria-label="${escapeHtml(t(lang, "crumbsTreeLabel"))}">${escapeHtml(t(lang, "youAreHere"))} <a href="/">${escapeHtml(t(lang, "home"))}</a> / <a href="/tree">${escapeHtml(t(lang, "treeCrumb"))}</a>${breadcrumb ? ` / ${breadcrumb}` : ""}</nav>`);
  parts.push(`      <h1>${escapeHtml(title)}</h1>`);
  parts.push(`      <p class="muted"><span class="badge">${escapeHtml(concept.public_id)}</span> ${escapeHtml(t(lang, "inTreeCount", { count: concept.total_descendants }))}</p>`);

  parts.push(`      <section class="pv-scrap pv-section-pad">`);
  parts.push(`        <h2>${escapeHtml(t(lang, "directChildren"))}</h2>`);
  if (!concept.children.length) {
    parts.push(`        <p class="muted">${escapeHtml(t(lang, "noChildren"))}</p>`);
  } else {
    parts.push(`        <ul class="pv-grid pv-list-reset">`);
    for (const child of concept.children) {
      parts.push(`          <li><a href="/tree/${encodeURIComponent(child.public_id)}">${escapeHtml(labelOf(child))}</a> <span class="badge">${escapeHtml(child.public_id)}</span></li>`);
    }
    parts.push(`        </ul>`);
  }
  parts.push(`      </section>`);

  if (concept.parents.length) {
    parts.push(`      <section class="pv-scrap pv-section-pad">`);
    parts.push(`        <h2>${escapeHtml(t(lang, "parentsHeading"))}</h2>`);
    parts.push(`        <ul class="pv-grid pv-list-reset">`);
    for (const parent of concept.parents) {
      parts.push(`          <li><a href="/tree/${encodeURIComponent(parent.public_id)}">${escapeHtml(labelOf(parent))}</a> <span class="badge">${escapeHtml(parent.public_id)}</span></li>`);
    }
    parts.push(`        </ul>`);
    parts.push(`      </section>`);
  }

  parts.push(`      <p><a href="${escapeHtml(concept.canonical_url)}">${escapeHtml(t(lang, "fullConceptPageLink"))}</a> · <a href="/tree">${escapeHtml(t(lang, "allRootsLink"))}</a></p>`);
  return document({
    title: `${title} ${t(lang, "treeAroundTitleSuffix")}`,
    description: t(lang, "treeConceptDesc", { title }),
    canonical: `${origin}/tree/${encodeURIComponent(concept.public_id)}`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath: "/tree",
    theme,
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

export function renderGlossaryPage(origin: string, input: GlossaryPage, user: { display_name: string } | null = null, lang: Language = "ar", theme: Theme = "dark"): string {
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
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "glossaryCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "glossaryTitle"))}</h1>`);
  parts.push(
    `      <p class="muted">${escapeHtml(t(lang, "glossaryDesc", { total: input.total }))}${input.filterLang ? escapeHtml(t(lang, "glossaryDescFiltered", { lang: LANGUAGE_NAMES[input.filterLang] })) : ""}</p>`
  );
  parts.push(
    `      <form class="pv-scrap pv-filters-form" method="get" action="/glossary" role="search">
        <label for="glossary-lang">${escapeHtml(t(lang, "glossaryFilterLang"))}</label>
        <select id="glossary-lang" name="lang" onchange="this.form.submit()">
          <option value=""${!input.filterLang ? " selected" : ""}>${escapeHtml(t(lang, "arabicAll"))}</option>
          <option value="ar"${input.filterLang === "ar" ? " selected" : ""}>العربية</option>
          <option value="en"${input.filterLang === "en" ? " selected" : ""}>English</option>
          <option value="fr"${input.filterLang === "fr" ? " selected" : ""}>Français</option>
        </select>
        <noscript><button type="submit">${escapeHtml(t(lang, "apply"))}</button></noscript>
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
      `      <nav class="letter-strip" aria-label="${escapeHtml(t(lang, "letterStripLabel"))}"><ul class="letter-list">${stripLinks}` +
        (current ? `<li><a href="/glossary${input.filterLang ? `?lang=${input.filterLang}` : ""}">${escapeHtml(t(lang, "allLetters"))}</a></li>` : "") +
        `</ul></nav>`
    );
    void langParam;
  }

  parts.push(`      <h2>${escapeHtml(input.letter || t(lang, "allConcepts"))}</h2>`);
  if (!input.entries.length) {
    parts.push(emptyStateHtml(lang, "emptyLetter"));
  } else {
    parts.push(`      <ul class="pv-grid pv-list-reset">`);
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
    if (input.page > 1) items.push(`<a href="${pager(input.page - 1)}">${escapeHtml(t(lang, "previous"))}</a>`);
    for (let n = 1; n <= input.pages; n += 1) {
      items.push(n === input.page ? `<strong aria-current="page">${n}</strong>` : `<a href="${pager(n)}">${n}</a>`);
    }
    if (input.page < input.pages) items.push(`<a href="${pager(input.page + 1)}">${escapeHtml(t(lang, "next"))}</a>`);
    parts.push(`      <nav class="pager" aria-label="${escapeHtml(t(lang, "pagerGlossaryLabel"))}">${items.join("<span class=\"pager-sep\" aria-hidden=\"true\"> · </span>")}</nav>`);
  }
  if (input.strippedLetters.length) {
    parts.push(`<p class="muted">${escapeHtml(t(lang, "strippedLettersNote", { letters: input.strippedLetters.map((l) => escapeHtml(l)).join("، ") }))}</p>`);
  }

  return document({
    title: `${t(lang, "glossaryTitle")} — SAL Gate`,
    description: t(lang, "glossaryPageDesc"),
    canonical: `${origin}/glossary`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath: "/glossary",
    theme,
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

export function renderSourcesPage(origin: string, sources: SourceListEntry[], total: number, user: { display_name: string } | null = null, lang: Language = "ar", theme: Theme = "dark"): string {
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "libraryCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "libraryTitle"))}</h1>`);
  parts.push(`<p class="muted">${escapeHtml(t(lang, "libraryDesc", { total }))}</p>`);
  if (!sources.length) {
    parts.push(emptyStateHtml(lang, "emptySources2"));
  } else {
    parts.push(`      <h2>${escapeHtml(t(lang, "allSources"))}</h2>`);
    parts.push(`      <ul class="pv-grid pv-list-reset">`);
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
        `        <li><a class="pv-card" href="/sources/${encodeURIComponent(source.public_id)}"><strong>${escapeHtml(source.title)}</strong><span class="pv-meta">${escapeHtml(source.public_id)}</span><span class="pv-meta">${meta} · ${source.concept_count} ${escapeHtml(t(lang, "conceptsWord"))}</span></a></li>`
      );
    }
    parts.push(`      </ul>`);
  }
  return document({
    title: `${t(lang, "libraryTitle")} — SAL Gate`,
    description: t(lang, "libraryDesc", { total }),
    canonical: `${origin}/sources`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath: "/sources",
    theme,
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

export function renderSourcePage(origin: string, source: SourceDetail, user: { display_name: string } | null = null, lang: Language = "ar", theme: Theme = "dark"): string {
  const type = SOURCE_TYPE_AR[source.source_type] ?? source.source_type;
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <a href="/sources">${escapeHtml(t(lang, "libraryCrumb"))}</a> / <span class="muted">${escapeHtml(source.title)}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(source.title)}</h1>`);
  const meta: string[] = [escapeHtml(type)];
  if (source.year) meta.push(escapeHtml(source.year));
  if (source.author) meta.push(`${escapeHtml(t(lang, "authorLabel"))}: ${escapeHtml(source.author)}`);
  if (source.publisher) meta.push(`${escapeHtml(t(lang, "publisherLabel"))}: ${escapeHtml(source.publisher)}`);
  if (source.license) meta.push(`${escapeHtml(t(lang, "licenseLabel"))}: ${escapeHtml(source.license)}`);
  if (source.identifier) meta.push(`${escapeHtml(t(lang, "identifierLabel"))}: <span dir="ltr">${escapeHtml(source.identifier)}</span>`);
  parts.push(`      <p class="muted">${meta.join(" · ")}</p>`);
  if (source.url) {
    parts.push(`      <p><a href="${escapeHtml(source.url)}" rel="nofollow noopener">${escapeHtml(t(lang, "externalSourceLink"))}</a></p>`);
  }
  if (source.access_note) {
    parts.push(`      <p class="muted">${escapeHtml(source.access_note)}</p>`);
  }
  parts.push(`      <section class="pv-scrap pv-section-pad">`);
  parts.push(`        <h2>${escapeHtml(t(lang, "citingConcepts"))}</h2>`);
  if (!source.concepts.length) {
    parts.push(`        <p class="muted">${escapeHtml(t(lang, "noCitingConcepts"))}</p>`);
  } else {
    parts.push(`        <ul class="pv-grid pv-list-reset">`);
    for (const concept of source.concepts) {
      parts.push(`          <li><a href="${escapeHtml(concept.canonical_url)}">${escapeHtml(concept.label || concept.page_title)}</a> <span class="badge">${escapeHtml(concept.public_id)}</span></li>`);
    }
    parts.push(`        </ul>`);
  }
  parts.push(`      </section>`);
  return document({
    title: `${source.title} — SAL Gate`,
    description: t(lang, "sourcePageDesc", { title: source.title, count: source.concepts.length }),
    canonical: `${origin}/sources/${encodeURIComponent(source.public_id)}`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath: "/sources",
    theme,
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
  user: { display_name: string } | null = null,
  lang: Language = "ar", theme: Theme = "dark"
): string {
  const pager = (page: number) => {
    const params = new URLSearchParams();
    if (input.missingOnly) params.set("missing", "1");
    if (page > 1) params.set("page", String(page));
    const query = params.toString();
    return `/lingua${query ? `?${query}` : ""}`;
  };
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "linguaCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "linguaH1"))}</h1>`);
  parts.push(
    `<p class="muted">${escapeHtml(t(lang, "linguaDesc", { complete: input.counts.complete, incomplete: input.counts.incomplete, total: input.total }))}</p>`
  );
  parts.push(`      <section class="pv-scrap pv-section-pad">`);
  parts.push(`        <h2>${escapeHtml(t(lang, "viewHeading"))}</h2>`);
  parts.push(
    `        <p><a href="/lingua"${!input.missingOnly ? ' aria-current="page"' : ""}>${escapeHtml(t(lang, "allConceptsLink"))}</a> · <a href="/lingua?missing=1"${input.missingOnly ? ' aria-current="page"' : ""}>${escapeHtml(t(lang, "missingOnlyLink"))}</a></p>`
  );
  parts.push(`      </section>`);
  parts.push(`      <section class="pv-scrap pv-section-pad">`);
  parts.push(`        <h2>${escapeHtml(t(lang, "labelsTableHeading"))}</h2>`);
  if (!input.rows.length) {
    parts.push(`        <div class="empty-box">${escapeHtml(t(lang, "emptyMatches"))}</div>`);
  } else {
    parts.push(`        <div class="pv-scrap pv-table-wrap"><table class="lingua-table">`);
    parts.push(`          <thead><tr><th scope="col">${escapeHtml(t(lang, "conceptColumn"))}</th><th scope="col" lang="ar">العربية</th><th scope="col" lang="en">English</th><th scope="col" lang="fr">Français</th></tr></thead>`);
    parts.push(`          <tbody>`);
    for (const row of input.rows) {
      const arCell = row.ar ? `<span lang="ar" dir="rtl">${escapeHtml(row.ar)}</span>` : `<span class="missing-label" lang="ar">${escapeHtml(t(lang, "missingAr"))}</span>`;
      const enCell = row.en ? `<span lang="en" dir="ltr">${escapeHtml(row.en)}</span>` : `<span class="missing-label">${escapeHtml(t(lang, "missingEn"))}</span>`;
      const frCell = row.fr ? `<span lang="fr" dir="ltr">${escapeHtml(row.fr)}</span>` : `<span class="missing-label">${escapeHtml(t(lang, "missingFr"))}</span>`;
      const titleLink = row.ar ? `<a href="${escapeHtml(row.canonical_url)}" lang="ar">${escapeHtml(row.ar)}</a>` : `<a href="${escapeHtml(row.canonical_url)}">${escapeHtml(row.public_id)}</a>`;
      const status = row.complete ? `<span class="badge">${escapeHtml(t(lang, "completeBadge"))}</span>` : `<span class="badge badge-missing">${escapeHtml(t(lang, "incompleteBadge"))}</span>`;
      parts.push(`            <tr><td>${titleLink} <span class="badge">${escapeHtml(row.public_id)}</span>${status}</td><td>${arCell}</td><td>${enCell}</td><td>${frCell}</td></tr>`);
    }
    parts.push(`          </tbody></table></div>`);
  }
  parts.push(`      </section>`);
  if (input.pages > 1) {
    const items: string[] = [];
    if (input.page > 1) items.push(`<a href="${pager(input.page - 1)}">${escapeHtml(t(lang, "previous"))}</a>`);
    for (let n = 1; n <= input.pages; n += 1) {
      items.push(n === input.page ? `<strong aria-current="page">${n}</strong>` : `<a href="${pager(n)}">${n}</a>`);
    }
    if (input.page < input.pages) items.push(`<a href="${pager(input.page + 1)}">${escapeHtml(t(lang, "next"))}</a>`);
    parts.push(`      <nav class="pager" aria-label="${escapeHtml(t(lang, "linguaPagerLabel"))}">${items.join("<span class=\"pager-sep\" aria-hidden=\"true\"> · </span>")}</nav>`);
  }
  return document({
    title: `${t(lang, "linguaCrumb")} — SAL Gate`,
    description: t(lang, "linguaPageDesc"),
    canonical: `${origin}/lingua`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath: "/lingua",
    theme,
  });
}

// ---------------------------------------------------------------------------
// Product portal (home) and the browsing pages
// ---------------------------------------------------------------------------

export interface PortalCounts {
  concepts: number;
  sources: number;
  schemes: number;
  tags: number;
}

export function renderPortalPage(
  origin: string,
  counts: PortalCounts,
  user: { display_name: string } | null = null,
  lang: Language = "ar",
  featured: FeaturedConcept | null = null, theme: Theme = "dark"
): string {
  const keyOr = (key: UiKey, params?: Record<string, string | number>): string =>
    t(lang, key, params);
  const gates: Array<{ title: string; description: string; href: string; iconName: string }> = [
    { title: keyOr("gateKnowledgeOrg"), description: keyOr("gateKnowledgeOrgDesc"), href: "/search?q=" + encodeURIComponent(t("ar", "gateKnowledgeOrg")), iconName: "i-library" },
    { title: keyOr("gateStandards"), description: keyOr("gateStandardsDesc"), href: "/search?q=" + encodeURIComponent("MARC RDA BIBFRAME"), iconName: "i-book" },
    { title: keyOr("gateDigital"), description: keyOr("gateDigitalDesc"), href: "/search?q=" + encodeURIComponent(t("ar", "gateDigital")), iconName: "i-globe" },
    { title: keyOr("gateRetrieval"), description: keyOr("gateRetrievalDesc"), href: "/search?q=" + encodeURIComponent(t("ar", "gateRetrieval")), iconName: "i-search" }
  ];
  const cards: Array<{ href: string | null; title: string; description: string; badge: string | null; iconName: string; count: string | null; rel: string }> = [
    { href: "/search", title: keyOr("cardSearchTitle"), description: keyOr("cardSearchDesc"), badge: null, iconName: "i-search", count: null, rel: "var(--rel-related)" },
    { href: "/glossary", title: keyOr("cardGlossaryTitle"), description: keyOr("cardGlossaryDesc", { concepts: counts.concepts }), badge: null, iconName: "i-book", count: keyOr("productsCountConcepts", { count: counts.concepts }), rel: "var(--rel-broader)" },
    { href: "/tree", title: keyOr("cardTreeTitle"), description: keyOr("cardTreeDesc", { schemes: counts.schemes }), badge: null, iconName: "i-network", count: keyOr("productsCountSchemes", { count: counts.schemes }), rel: "var(--rel-narrower)" },
    { href: "/atlas", title: keyOr("cardAtlasTitle"), description: keyOr("cardAtlasDesc"), badge: null, iconName: "i-globe", count: null, rel: "var(--rel-exact-match)" },
    { href: "/sources", title: keyOr("cardLibraryTitle"), description: keyOr("cardLibraryDesc", { sources: counts.sources }), badge: null, iconName: "i-library", count: keyOr("productsCountSources", { count: counts.sources }), rel: "var(--rel-close-match)" },
    { href: "/lingua", title: keyOr("cardLinguaTitle"), description: keyOr("cardLinguaDesc"), badge: null, iconName: "i-languages", count: null, rel: "var(--rel-translation-of)" },
    { href: "/tags", title: keyOr("cardTagsTitle"), description: keyOr("cardTagsDesc"), badge: null, iconName: "i-tags", count: keyOr("productsCountTags", { count: counts.tags }), rel: "var(--rel-part-of)" },
    { href: null, title: keyOr("cardCiteTitle"), description: keyOr("cardCiteDesc"), badge: keyOr("cardCiteBadge"), iconName: "i-quote", count: null, rel: "var(--rel-supports)" },
    { href: "/rag", title: keyOr("cardRagTitle"), description: keyOr("cardRagDesc"), badge: null, iconName: "i-sparkles", count: null, rel: "var(--rel-default)" },
    { href: null, title: keyOr("cardSoonTitle"), description: keyOr("cardSoonDesc"), badge: keyOr("cardSoonBadge"), iconName: "i-sparkles", count: null, rel: "var(--rel-default)" }
  ];

  const body: string[] = [];
  body.push(`      <section class="portal-hero">`);
  body.push(`        <h1>${escapeHtml(t(lang, "portalH1"))}</h1>`);
  body.push(`        <p class="portal-intro">${escapeHtml(t(lang, "portalIntro"))}</p>`);
  body.push(
    `        <form class="search-form portal-search" method="get" action="/search" role="search">
          <div class="search-box">
            <input name="q" type="search" minlength="2" maxlength="120" placeholder="${escapeHtml(t(lang, "searchPlaceholder"))}" aria-label="${escapeHtml(t(lang, "searchWord"))}">
            <select name="lang" aria-label="${escapeHtml(t(lang, "searchLangLabel"))}">
              <option value="">${escapeHtml(t(lang, "allLanguages"))}</option>
              <option value="ar">العربية</option>
              <option value="en">English</option>
              <option value="fr">Français</option>
            </select>
            <button type="submit">${icon("i-search")} ${escapeHtml(t(lang, "search"))}</button>
          </div>
        </form>`
  );
  body.push(`      </section>`);

  if (featured) {
    const labelsHtml = featured.labels
      .map(
        (label) =>
          `<span class="fl" lang="${escapeHtml(label.lang)}" dir="${escapeHtml(LANGUAGE_DIR[label.lang as Language] ?? "ltr")}">${escapeHtml(label.text)}</span>`
      )
      .join("");
    const neighborsHtml = (featured.neighbor_titles ?? []).slice(0, 5)
      .map((n) => `<li><span class="badge">${escapeHtml(n.type)}</span> <a href="${escapeHtml(n.canonical_url)}">${escapeHtml(n.title)}</a></li>`)
      .join("");
    body.push(`      <section class="featured-piece" aria-label="${escapeHtml(t(lang, "featuredPiece"))}">`);
    body.push(`        <div class="featured-grid">`);
    body.push(`          <div class="featured-main">`);
    body.push(`            <p class="featured-eyebrow">${icon("i-book")} ${escapeHtml(t(lang, "featuredPiece"))}</p>`);
    body.push(`            <h2 class="featured-title"><a href="${escapeHtml(featured.canonical_url)}">${escapeHtml(featured.title)}</a></h2>`);
    if (labelsHtml) body.push(`            <div class="featured-labels">${labelsHtml}</div>`);
    if (featured.excerpt) body.push(`            <p class="featured-excerpt">${escapeHtml(featured.excerpt)}</p>`);
    body.push(`            <div class="featured-meta"><a class="button-primary featured-open" href="${escapeHtml(featured.canonical_url)}">${escapeHtml(t(lang, "featuredOpen"))} ${icon("i-arrow")}</a></div>`);
    body.push(`          </div>`);
    body.push(`          <aside class="featured-details" aria-label="${escapeHtml(t(lang, "featuredDetails"))}">`);
    body.push(`            <h3>${escapeHtml(t(lang, "featuredDetails"))}</h3>`);
    body.push(`            <dl class="featured-dl">`);
    body.push(`              <div><dt>${escapeHtml(t(lang, "featuredInArabic"))}</dt><dd lang="ar" dir="rtl">${escapeHtml(featured.title)}</dd></div>`);
    body.push(`              <div><dt>${escapeHtml(t(lang, "featuredLabelsCount"))}</dt><dd>${featured.labels.length}</dd></div>`);
    body.push(`              <div><dt>${escapeHtml(t(lang, "relationsWord"))}</dt><dd>${escapeHtml(t(lang, "featuredRelationsDetail", { count: featured.relation_count }))}</dd></div>`);
    if (featured.updated_at) body.push(`              <div><dt>${escapeHtml(t(lang, "featuredUpdated"))}</dt><dd>${escapeHtml(localizedDate(featured.updated_at, lang))}</dd></div>`);
    body.push(`            </dl>`);
    if (neighborsHtml) body.push(`            <ul class="featured-neighbors">${neighborsHtml}</ul>`);
    body.push(`          </aside>`);
    body.push(`        </div>`);
    body.push(`      </section>`);
  } else {
    body.push(`      <section class="under-edit" aria-label="${escapeHtml(t(lang, "underEditTitle"))}">`);
    body.push(`        <h2>${escapeHtml(t(lang, "underEditTitle"))}</h2>`);
    body.push(`        <p>${escapeHtml(t(lang, "underEditText"))}</p>`);
    body.push(`      </section>`);
  }

  body.push(`      <h2>${escapeHtml(t(lang, "gateHeading"))}</h2>`);
  body.push(`      <ul class="gate-grid">`);
  for (const gate of gates) {
    body.push(
      `        <li class="gate-card"><h3><span class="gate-icon">${icon(gate.iconName, "icon icon-lg")}</span><a class="stretched" href="${escapeHtml(gate.href)}">${escapeHtml(gate.title)}</a></h3><p>${escapeHtml(gate.description)}</p></li>`
    );
  }
  body.push(`      </ul>`);

  body.push(`      <h2 id="portal">${escapeHtml(t(lang, "productsHeading"))}</h2>`);
  body.push(`      <ul class="portal-grid">`);
  for (const card of cards) {
    const badge = card.badge ? ` <span class="badge badge-soon">${escapeHtml(card.badge)}</span>` : "";
    const count = card.count ? `<span class="badge portal-count">${escapeHtml(card.count)}</span>` : "";
    const iconHtml = `<span class="portal-icon" style="color:${card.rel}">${icon(card.iconName, "icon icon-lg")}</span>`;
    if (card.href) {
      body.push(
        `        <li class="portal-card"><h3>${iconHtml}<a class="stretched" href="${card.href}">${escapeHtml(card.title)}</a>${badge}</h3><p>${escapeHtml(card.description)}</p>${count}</li>`
      );
    } else {
      body.push(
        `        <li class="portal-card portal-card-soon" aria-disabled="true"><h3>${iconHtml}${escapeHtml(card.title)}${badge}</h3><p>${escapeHtml(card.description)}</p>${count}</li>`
      );
    }
  }
  body.push(`      </ul>`);

  return document({
    title: t(lang, "portalH1"),
    description: t(lang, "portalDescMeta"),
    canonical: `${origin}/`,
    robots: "index, follow",
    ogType: "website",
    body: body.join("\n"),
    user,
    lang,
    currentPath: "/",
    theme,
  });
}

// ---------------------------------------------------------------------------
// Tags: every approved tag on published content, and one tag's concepts.
// Slug rule: encodeURIComponent(text_normalized) — see routes/tags.ts.
// ---------------------------------------------------------------------------

export interface TagListEntry {
  id: number;
  lang: string;
  text: string;
  textNormalized: string;
  slug: string;
  conceptCount: number;
}

export function renderTagsPage(
  origin: string,
  tags: TagListEntry[],
  user: { display_name: string } | null = null,
  lang: Language = "ar", theme: Theme = "dark"
): string {
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "tagsCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "tagsTitle"))}</h1>`);
  parts.push(`      <p class="muted">${escapeHtml(t(lang, "tagsDesc"))}</p>`);
  if (!tags.length) {
    parts.push(emptyStateHtml(lang, "emptyTags"));
  } else {
    parts.push(`      <ul class="pv-tags pv-list-reset">`);
    for (const tag of tags) {
      parts.push(
        `        <li><a href="/tags/${escapeHtml(tag.slug)}" lang="${escapeHtml(tag.lang)}">${escapeHtml(tag.text)}</a> <span class="badge">${tag.conceptCount}</span></li>`
      );
    }
    parts.push(`      </ul>`);
  }
  return document({
    title: `${t(lang, "tagsTitle")} — SAL Gate`,
    description: t(lang, "tagsPageDesc"),
    canonical: `${origin}/tags`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath: "/tags",
    theme,
  });
}

export interface TagDetailConcept {
  public_id: string;
  canonical_url: string;
  label: string;
  page_title: string;
}

export function renderTagDetailPage(
  origin: string,
  tag: TagListEntry,
  concepts: TagDetailConcept[],
  user: { display_name: string } | null = null,
  lang: Language = "ar", theme: Theme = "dark"
): string {
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <a href="/tags">${escapeHtml(t(lang, "tagsCrumb"))}</a> / <span class="muted" lang="${escapeHtml(tag.lang)}">${escapeHtml(tag.text)}</span></nav>`);
  parts.push(`      <h1 lang="${escapeHtml(tag.lang)}">${escapeHtml(tag.text)}</h1>`);
  parts.push(`      <section class="pv-scrap pv-section-pad">`);
  parts.push(`        <h2>${escapeHtml(t(lang, "tagConceptsHeading"))}</h2>`);
  if (!concepts.length) {
    parts.push(`        <p class="muted">${escapeHtml(t(lang, "noTagConcepts"))}</p>`);
  } else {
    parts.push(`        <ul class="pv-grid pv-list-reset">`);
    for (const concept of concepts) {
      parts.push(
        `          <li><a href="${escapeHtml(concept.canonical_url)}">${escapeHtml(concept.label || concept.page_title)}</a> <span class="badge">${escapeHtml(concept.public_id)}</span></li>`
      );
    }
    parts.push(`        </ul>`);
  }
  parts.push(`      </section>`);
  return document({
    title: `${tag.text} — SAL Gate`,
    description: `${tag.text} — SAL Gate`,
    canonical: `${origin}/tags/${escapeHtml(tag.slug)}`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath: "/tags",
    theme,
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

function ragSourcesHtml(sources: RagPageSource[], lang: Language = "ar"): string {
  if (!sources.length) return "";
  const items = sources.map((s) => {
    const dir = s.lang === "ar" ? "rtl" : "ltr";
    return `        <li class="rag-source"><span class="badge">[${s.n}]</span> <a href="${escapeHtml(s.canonical_url)}">${escapeHtml(s.title)}</a> <span class="badge">${escapeHtml(s.public_id)}</span> <span class="muted">${escapeHtml(s.kind)}</span><p lang="${escapeHtml(s.lang)}" dir="${dir}">${escapeHtml(s.text)}</p></li>`;
  }).join("\n");
  return `      <section class="pv-scrap pv-section-pad">
        <h2>${escapeHtml(t(lang, "usedChunks"))}</h2>
        <ol class="rag-source-list">
${items}
        </ol>
      </section>`;
}

export function renderRagPage(
  origin: string,
  input: { question: string; result: RagPageResult | null; user?: { display_name: string } | null; lang?: Language }, theme: Theme = "dark"
): string {
  const lang: Language = input.lang ?? "ar";
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "ragCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "ragH1"))}</h1>`);
  parts.push(`      <p class="muted">${escapeHtml(t(lang, "ragIntro"))}</p>`);
  parts.push(
    `      <form class="search-form" method="post" action="/rag" role="search">
        <div class="search-box">
          <label class="field"><span>${escapeHtml(t(lang, "yourQuestion"))}</span>
            <input name="q" type="text" value="${escapeHtml(input.question)}" maxlength="300" placeholder="${escapeHtml(t(lang, "ragPlaceholder"))}" aria-label="${escapeHtml(t(lang, "yourQuestion"))}" required>
          </label>
          <button type="submit">${escapeHtml(t(lang, "askAssistant"))}</button>
        </div>
      </form>`
  );

  const result = input.result;
  if (result?.status === "invalid") {
    parts.push(`      <div class="error-box" role="alert"><strong>${escapeHtml(t(lang, "invalidQuestionTitle"))}</strong><span>${escapeHtml(result.error ?? t(lang, "invalidQuestionDefault"))}</span></div>`);
  } else if (result?.status === "no_evidence") {
    parts.push(`      <section class="pv-scrap pv-section-pad" aria-live="polite">
        <h2>${escapeHtml(t(lang, "answerHeading"))}</h2>
        <div class="empty-box">${escapeHtml(t(lang, "ragNoEvidence"))}</div>
      </section>`);
  } else if (result?.status === "generated" && result.answer) {
    const assistantBadge = lang === "en" ? "<span class=\"pv-result-kind is-assistant\">Assistant answer</span>" : lang === "fr" ? "<span class=\"pv-result-kind is-assistant\">Réponse de l’assistant</span>" : "<span class=\"pv-result-kind is-assistant\">إجابة المساعد</span>";
    const documentedBadge = lang === "en" ? "<span class=\"pv-result-kind is-doc\">Documented passages</span>" : lang === "fr" ? "<span class=\"pv-result-kind is-doc\">Passages documentés</span>" : "<span class=\"pv-result-kind is-doc\">مقاطع موثّقة</span>";
    parts.push(`      <section class="pv-scrap pv-section-pad" aria-live="polite">
        <h2>${escapeHtml(t(lang, "answerHeading"))} ${assistantBadge}</h2>
        <p class="rag-answer">${escapeHtml(result.answer)}</p>
      </section>`);
    parts.push(ragSourcesHtml(result.sources, lang).replace(/<h2>([^<]*)<\/h2>/, `<h2>$1 ${documentedBadge}</h2>`));
  } else if (result?.status === "fallback") {
    parts.push(`      <div class="error-box" role="status"><strong>${escapeHtml(t(lang, "ragFallbackNotice"))}</strong><span>${escapeHtml(t(lang, "ragFallbackNoticeText"))}</span></div>`);
    parts.push(ragSourcesHtml(result.sources, lang));
  }

  return document({
    title: `${t(lang, "ragCrumb")} — SAL Gate`,
    description: t(lang, "ragPageDesc"),
    canonical: `${origin}/rag`,
    robots: "noindex, follow",
    ogType: "website",
    body: parts.join("\n"),
    user: input.user ?? null,
    lang,
    currentPath: "/rag",
    theme,
  });
}
