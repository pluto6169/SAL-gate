// One shell for every public page: header, footer, skip link, palette,
// floating assistant and shared metadata. All page generators call
// shellPage() (directly or through document()/shell()); no page builds
// its own header or footer.

import {
  LANGUAGE_DIR,
  LANGUAGE_NAMES,
  t,
  type Language,
  type Theme,
  type UiKey
} from "./i18n";
import { NEW_GUIDE_LINKS, pathForLang, SEO_ROUTES, seoCopy, seoHead } from "./seo";

export interface ShellOptions {
  title: string;
  description?: string;
  canonical?: string;
  robots?: string;
  ogType?: string;
  ogTitle?: string;
  body: string;
  extraHead?: string;
  lang?: Language;
  dir?: "rtl" | "ltr";
  user?: { display_name: string; csrf_token?: string } | null;
  currentPath?: string;
  theme?: Theme | string;
  extraScripts?: string;
  mode?: "preview" | "prod";
}

export interface NavItem { href: string; key: UiKey; icon: string }
export interface NavGroup { id: string; key: UiKey; items: NavItem[] }

// Four primary top-level links: search, glossary, explore, sources.
// Hypatia (assistant) lives inside Explore, and the editor sign-in lives only
// in the footer.
export const NAV_GROUPS: NavGroup[] = [
  { id: "search", key: "navSearch", items: [
    { href: "/search", key: "navSearch", icon: "i-search" }
  ] },
  { id: "glossary", key: "navGlossary", items: [
    { href: "/glossary", key: "navGlossary", icon: "i-book" }
  ] },
  { id: "explore", key: "navGroupExplore", items: [
    { href: "/tree", key: "navTree", icon: "i-network" },
    { href: "/atlas", key: "navAtlas", icon: "i-globe" },
    { href: "/nut", key: "navNut", icon: "i-star" },
    { href: "/compass", key: "navCompass", icon: "i-compass" },
    { href: "/assistant", key: "navAssistant", icon: "i-sparkles" },
    { href: "/research", key: "navResearch", icon: "i-search" }
  ] },
  { id: "reference", key: "navGroupReference", items: [
    { href: "/sources", key: "navLibrary", icon: "i-library" },
    { href: "/lingua", key: "navLingua", icon: "i-languages" },
    { href: "/tags", key: "navTags", icon: "i-tags" }
  ] },
  { id: "write", key: "navWrite", items: [
    { href: "/write", key: "navWrite", icon: "i-edit" }
  ] }
];
export const NAV_LINKS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

const THEME_SCRIPT = `<script>try{var __c=document.cookie.match(/(?:^|;\\s*)sal-theme=(dark|light)/);var __t=__c?__c[1]:(localStorage.getItem("sal-theme")==="light"||localStorage.getItem("sal-theme")==="dark"?localStorage.getItem("sal-theme"):document.documentElement.dataset.theme);if(__t==="light"||__t==="dark"){document.documentElement.dataset.theme=__t}}catch(e){}</script>`;

const ICON_SPRITE = `<svg class="sprite-box" aria-hidden="true" focusable="false"><defs>
<symbol id="i-book" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></symbol>
<symbol id="i-network" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="16" y="16" width="6" height="6" rx="1"/><path d="M12 8v4"/><path d="M5 16v-2a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2"/></symbol>
<symbol id="i-globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></symbol>
<symbol id="i-library" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/></symbol>
<symbol id="i-tags" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1" fill="currentColor"/></symbol>
<symbol id="i-languages" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></symbol>
<symbol id="i-star" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5 14.7 9l6.8.5-5.2 4.4 1.6 6.6L12 17l-5.9 3.5 1.6-6.6L2.5 9.5 9.3 9z"/></symbol>
<symbol id="i-compass" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-3.54 8.48-4.94 1.99 1.99-4.94z"/></symbol>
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
<symbol id="i-edit" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></symbol>
</defs></svg>`;

export function icon(name: string, cls = "icon"): string {
  return `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#${name}"/></svg>`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&#039;";
    }
  });
}

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}

// Which nav item is the current section for a path.
export function activeHref(currentPath: string): string | null {
  const path = (currentPath || "/").split(/[?#]/)[0]!.replace(/\/+$/, "") || "/";
  if (path === "/") return null;
  if (path === "/glossary" || path.startsWith("/glossary/") || path.startsWith("/c/") || path.startsWith("/preview/c/")) return "/glossary";
  if (path === "/tree" || path.startsWith("/tree/") || path === "/t" || path.startsWith("/t/")) return "/tree";
  if (path === "/atlas" || path.startsWith("/atlas/")) return "/atlas";
  if (path === "/nut" || path.startsWith("/nut/")) return "/nut";
  if (path === "/sources" || path.startsWith("/sources/") || path === "/library" || path.startsWith("/library/")) return "/sources";
  if (path === "/lingua" || path.startsWith("/lingua/")) return "/lingua";
  if (path === "/tags" || path.startsWith("/tags/")) return "/tags";
  if (path === "/compass" || path.startsWith("/compass/")) return "/compass";
  if (path === "/research" || path.startsWith("/research/")) return "/research";
  if (path === "/search" || path.startsWith("/search/")) return "/search";
  if (path === "/rag" || path.startsWith("/rag/") || path === "/assistant" || path.startsWith("/assistant/")) return "/assistant";
  if (/^\/(?:(?:en|fr)\/)?write(?:\/|$)/.test(path)) return "/write";
  return null;
}

function navHref(link: NavItem, lang: Language): string {
  if (link.href === "/write" && lang !== "ar") return `/${lang}/write`;
  return link.href;
}

function navLinkHtml(link: NavItem, lang: Language, active: string | null, withIcon: boolean): string {
  const current = active === link.href;
  return `<a class="sg-nav-link" href="${navHref(link, lang)}"${current ? ' aria-current="page"' : ""}>${withIcon ? icon(link.icon) + " " : ""}${escapeHtml(t(lang, link.key))}</a>`;
}

const CHEVRON_SVG = `<svg class="sg-chev" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function desktopNavHtml(lang: Language, active: string | null): string {
  return NAV_GROUPS.map((group) => {
    const main = group.items[0]!;
    const groupActive = group.items.some((item) => item.href === active);
    if (group.items.length === 1) {
      const current = active === main.href;
      return `<div class="sg-nav-group sg-nav-group-single${current ? " has-current" : ""}" data-nav-group="${group.id}"><a class="sg-nav-link" href="${navHref(main, lang)}"${current ? ' aria-current="page"' : ""}>${escapeHtml(t(lang, group.key))}</a></div>`;
    }
    const menuId = `sg-nav-menu-${group.id}`;
    const links = group.items.map((item) => navLinkHtml(item, lang, active, false)).join("");
    const groupLabel = escapeHtml(t(lang, group.key));
    return `<div class="sg-nav-group${groupActive ? " has-current" : ""}" data-nav-group="${group.id}">`
      + `<a class="sg-nav-group-link" href="${navHref(main, lang)}">${groupLabel}</a>`
      + `<button class="sg-nav-toggle" type="button" aria-expanded="false" aria-controls="${menuId}" aria-label="${escapeHtml(t(lang, "navOpenGroup", { group: t(lang, group.key) }))}">${CHEVRON_SVG}</button>`
      + `<div class="sg-nav-menu" id="${menuId}" hidden>${links}</div>`
      + `</div>`;
  }).join("\n      ");
}

function drawerNavHtml(lang: Language, active: string | null): string {
  return NAV_GROUPS.map((group) => {
    if (group.items.length === 1) {
      return `<div class="sg-drawer-group" data-nav-group="${group.id}">${navLinkHtml(group.items[0]!, lang, active, true)}</div>`;
    }
    const main = group.items[0]!;
    const links = group.items.map((item) => navLinkHtml(item, lang, active, true)).join("\n        ");
    return `<div class="sg-drawer-group" data-nav-group="${group.id}">`
      + `<a class="sg-drawer-group-link" href="${main.href}">${escapeHtml(t(lang, group.key))}</a>`
      + `<div class="sg-drawer-links">\n        ${links}\n      </div>`
      + `</div>`;
  }).join("\n      ");
}

function langSwitcherHtml(lang: Language): string {
  return `<span class="sg-lang" role="group" aria-label="${escapeHtml(t(lang, "siteLanguage"))}">${(["ar", "en", "fr"] as Language[]).map((code) => code === lang
    ? `<span class="sg-lang-current" aria-current="true" lang="${code}" title="${escapeHtml(LANGUAGE_NAMES[code])}">${code.toUpperCase()}</span>`
    : `<a href="?lang=${code}" lang="${code}" title="${escapeHtml(LANGUAGE_NAMES[code])}" aria-label="${escapeHtml(LANGUAGE_NAMES[code])}">${code.toUpperCase()}</a>`).join("")}</span>`;
}

function accountNavHtml(lang: Language, user: { display_name: string; csrf_token?: string } | null): string {
  if (user) {
    const csrf = user.csrf_token ?? "";
    return `<a class="sg-account-link sg-workspace-link" href="/account">${icon("i-book")}<span>${escapeHtml(t(lang, "workspaceLinkText"))}</span></a>`
      + `<a class="sg-account-link" href="/account">${icon("i-user")}<span>${escapeHtml(t(lang, "accountLinkText"))}</span></a>`
      + `<form class="sg-logout-form" method="post" action="/logout">`
      + `<input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">`
      + `<button class="sg-logout-btn" type="submit">${escapeHtml(t(lang, "logoutButtonText"))}</button>`
      + `</form>`;
  }
  return `<a class="sg-account-link" href="/login">${icon("i-user")}<span>${escapeHtml(t(lang, "login"))}</span></a>`;
}

export function shellPage(options: ShellOptions): string {
  const lang: Language = options.lang ?? "ar";
  const theme: Theme = options.theme === "light" ? "light" : "dark";
  const dir = options.dir ?? LANGUAGE_DIR[lang];
  const mode = options.mode ?? "prod";
  const currentPath = options.currentPath ?? "/";
  const active = activeHref(currentPath);
  const user = options.user ?? null;
  const seoPath = currentPath.split("?")[0]!.replace(/\/+$/, "") || "/";
  const seoKey = SEO_ROUTES[seoPath];
  const seo = seoKey ? seoCopy(seoKey, lang) : null;
  const title = seo?.title ?? options.title ?? "SAL Gate";
  const fullTitle = /SAL Gate/.test(title) ? title : `${title} · SAL Gate`;
  const description = seo?.description ?? options.description ?? t(lang, "footerText");
  const robots = options.robots ?? (mode === "preview" ? "noindex, nofollow" : "");
  const ogTitle = options.ogTitle ?? title;
  const isAr = lang === "ar";
  const seoExtra = mode === "preview" ? "" : seoHead(seoPath, lang);

  return `<!doctype html>
<html lang="${escapeHtml(lang)}" dir="${escapeHtml(dir)}" data-theme="${escapeHtml(theme)}">
<head>
<meta charset="utf-8">
<meta name="google-site-verification" content="GOUpKbDeUYu9urt1c28kaqT3odIgsBGxANyP5t3UfQE" />
<meta name="google-site-verification" content="GOUpKbDeUY9urt1c28kaqT3odIgsBGxANyP5t3UfQE" />
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(fullTitle)}</title>
${user?.csrf_token ? `<meta name="sal-csrf" content="${escapeHtml(user.csrf_token)}">` : ""}
<meta name="description" content="${escapeHtml(description)}">
${robots ? `<meta name="robots" content="${escapeHtml(robots)}">` : ""}
${seoExtra}
${!seoExtra ? `${options.canonical ? `<link rel="canonical" href="${escapeHtml(options.canonical)}">` : ""}
<meta property="og:site_name" content="SAL Gate">
${options.ogType ? `<meta property="og:type" content="${escapeHtml(options.ogType)}">
<meta property="og:title" content="${escapeHtml(ogTitle)}">
<meta property="og:description" content="${escapeHtml(description)}">
${options.canonical ? `<meta property="og:url" content="${escapeHtml(options.canonical)}">` : ""}` : ""}` : ""}
<link rel="icon" href="/brand/sal-gate-emblem.png" type="image/png">
<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png">
<link rel="shortcut icon" type="image/png" href="/brand/sal-gate-emblem.png">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/fonts.css">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/styles-b.css">
<link rel="stylesheet" href="/preview.css">
<link rel="stylesheet" href="/shell.css">
<link rel="stylesheet" href="/motion.css">
<link rel="preload" href="/fonts/ibm-plex-arabic-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/amiri-400.woff2" as="font" type="font/woff2" crossorigin>
${options.extraHead ?? ""}
${THEME_SCRIPT}
</head>
<body>
${ICON_SPRITE}
<div class="pv-progress" aria-hidden="true"><i></i></div>
<div class="sg-motion" id="sg-motion" aria-hidden="true">
<canvas class="sg-motion-canvas" id="sg-motion-canvas"></canvas>
<div class="sg-motion-decor">
<svg class="sg-orn sg-orn-scroll" viewBox="0 0 140 90" fill="none" stroke="currentColor" stroke-width="1" focusable="false"><path d="M14 18c18-8 94-8 112 0v46c-18 8-94 8-112 0z" opacity=".55"/><path d="M14 18c-7 0-7 11 0 11M126 18c7 0 7 11 0 11M14 64c-7 0-7-11 0-11M126 64c7 0 7-11 0-11" opacity=".8"/><path d="M24 30h92M24 40h68M24 50h84" opacity=".4"/><path class="sg-orn-shimmer" d="M24 30h92" stroke-width="1.4"/></svg>
<svg class="sg-orn sg-orn-celestial" viewBox="0 0 140 140" fill="none" stroke="currentColor" stroke-width="1" focusable="false"><g class="sg-orn-spin"><circle cx="70" cy="70" r="46" opacity=".5"/><circle cx="70" cy="70" r="60" stroke-dasharray="2 9" opacity=".75"/><path d="M70 8v14M70 118v14M8 70h14M118 70h14" opacity=".7"/><circle cx="70" cy="10" r="2.6" fill="currentColor" stroke="none"/><path d="M70 44c14 0 26 12 26 26" opacity=".55"/></g><circle cx="70" cy="70" r="3" fill="currentColor" stroke="none" opacity=".8"/></svg>
<svg class="sg-orn sg-orn-columns" viewBox="0 0 150 120" fill="none" stroke="currentColor" stroke-width="1" focusable="false"><g class="sg-orn-sway"><path d="M10 26h130M18 32h114M18 96h114M10 102h130" opacity=".65"/><path d="M30 32v64M46 32v64M70 32v64M86 32v64M110 32v64M126 32v64" opacity=".55"/><path d="M26 40h24M62 40h32M102 40h30M26 88h24M62 88h32M102 88h30" opacity=".5"/><path d="M38 20v6M78 20v6M118 20v6" opacity=".6"/></g></svg>
<svg class="sg-orn sg-orn-nodes" viewBox="0 0 150 130" fill="none" stroke="currentColor" stroke-width="1" focusable="false"><path d="M22 96 58 62 92 78 122 34M58 62 72 24M92 78 118 104" opacity=".55"/><g fill="currentColor" stroke="none"><circle cx="22" cy="96" r="3"/><circle cx="58" cy="62" r="4"/><circle cx="92" cy="78" r="2.6"/><circle cx="122" cy="34" r="3.4"/><circle cx="72" cy="24" r="2.2"/><circle cx="118" cy="104" r="2.8"/></g></svg>
</div>
</div>
<a class="sg-skip" href="#main">${escapeHtml(t(lang, "skip"))}</a>
<header class="sg-header">
  <div class="sg-header-inner">
    <button class="sg-menu-btn" id="nav-menu-button" type="button" aria-expanded="false" aria-controls="mobile-drawer" aria-label="${escapeHtml(t(lang, "menuLabel"))}">${icon("i-menu")}<span>${escapeHtml(t(lang, "menuLabel"))}</span></button>
    <a class="sg-brand" href="/" aria-label="${escapeHtml(t(lang, "brandHomeLabel"))}">
      <img class="sg-brand-logo" src="/brand/sal-gate-emblem.png" alt="" width="40" height="40">
      <span class="sg-brand-text"><strong>SAL Gate</strong><small>${escapeHtml(t(lang, "brandSub"))}</small></span>
    </a>
    <nav class="sg-nav" aria-label="${escapeHtml(t(lang, "navMain"))}">
      ${desktopNavHtml(lang, active)}
    </nav>
    <div class="sg-actions">
      ${accountNavHtml(lang, user)}
      ${langSwitcherHtml(lang)}
      <button class="sg-search" id="palette-open" type="button" aria-haspopup="dialog" aria-controls="palette" aria-label="${escapeHtml(t(lang, "searchOpen"))}">${icon("i-search")}<span class="sg-search-label">${escapeHtml(t(lang, "searchOpen"))}</span><kbd>${escapeHtml(t(lang, "searchHint"))}</kbd></button>
      <button class="sg-theme" id="theme-toggle" type="button" aria-label="${escapeHtml(t(lang, "themeToggle"))}" aria-pressed="${theme === "light" ? "true" : "false"}" data-theme-dark="${escapeHtml(t(lang, "themeDark"))}" data-theme-light="${escapeHtml(t(lang, "themeLight"))}">
        <span id="theme-icon" aria-hidden="true">${icon(theme === "light" ? "i-moon" : "i-sun")}</span>
        <span class="sg-theme-label" id="theme-label">${escapeHtml(theme === "light" ? t(lang, "themeLight") : t(lang, "themeDark"))}</span>
      </button>
    </div>
  </div>
  <div class="sg-drawer" id="mobile-drawer">
    <div class="sg-drawer-langs">${langSwitcherHtml(lang)}</div>
    <nav class="sg-drawer-nav" aria-label="${escapeHtml(t(lang, "navMain"))}">
      ${drawerNavHtml(lang, active)}
    </nav>
    <div class="sg-drawer-account">${accountNavHtml(lang, user)}</div>
  </div>
</header>
<div class="pv-trail" id="trail-bar" hidden>
  <span class="pv-trail-label">${escapeHtml(t(lang, "trailLabel"))}</span>
  <span class="pv-trail-items" id="trail-items"></span>
  <button class="pv-trail-clear" id="trail-clear" type="button">${escapeHtml(t(lang, "trailClear"))}</button>
  <span class="pv-trail-sep" aria-hidden="true">·</span>
<div class="pv-reading" id="pv-reading" hidden>
  <button type="button" class="pv-reading-toggle" id="pv-reading-toggle" aria-expanded="false" aria-controls="pv-reading-panel">▤ ${escapeHtml(tr(lang, "قائمتي", "My list", "Ma liste"))} <span class="pv-reading-count" id="pv-reading-count">0</span></button>
  <div class="pv-reading-panel" id="pv-reading-panel" hidden>
    <p class="pv-reading-head"><strong>${escapeHtml(tr(lang, "قائمتي للقراءة", "Reading list", "Liste de lecture"))}</strong> <span class="pv-meta" id="pv-reading-note"></span></p>
    <ul class="pv-reading-items" id="pv-reading-items"></ul>
    <p class="pv-hint" id="pv-reading-empty">${escapeHtml(tr(lang, "لا مفاهيم محفوظة في هذه الجلسة.", "No concepts saved this session.", "Aucun concept enregistré dans cette session."))}</p>
    <button type="button" class="pv-btn-ghost" id="pv-reading-clear">${escapeHtml(tr(lang, "امسح القائمة", "Clear list", "Vider la liste"))}</button>
  </div>
</div>
</div>
<main id="main" tabindex="-1">
${options.body}
</main>
<footer class="sg-footer">
  <div class="sg-footer-inner">
    <div class="sg-footer-brand">
      <a class="sg-brand" href="/" aria-label="${escapeHtml(t(lang, "brandHomeLabel"))}">
        <img class="sg-brand-logo" src="/brand/sal-gate-emblem.png" alt="" width="40" height="40">
        <span class="sg-brand-text"><strong>SAL Gate</strong><small>${escapeHtml(t(lang, "brandSub"))}</small></span>
      </a>
      <p class="sg-footer-source">${escapeHtml(t(lang, "footerText"))}</p>
    </div>
    <nav class="sg-footer-col" aria-label="${escapeHtml(t(lang, "footerProducts"))}">
      <h3>${escapeHtml(t(lang, "footerProducts"))}</h3>
      <ul>
        ${NAV_LINKS.slice(0, 4).map((link) => `<li><a href="${link.href}">${escapeHtml(t(lang, link.key))}</a></li>`).join("\n        ")}
      </ul>
    </nav>
    <nav class="sg-footer-col" aria-label="${escapeHtml(t(lang, "footerExplore"))}">
      <h3>${escapeHtml(t(lang, "footerExplore"))}</h3>
      <ul>
        ${NAV_LINKS.slice(4).map((link) => `<li><a href="${link.href}">${escapeHtml(t(lang, link.key))}</a></li>`).join("\n        ")}
      </ul>
    </nav>
    <nav class="sg-footer-col" aria-label="${escapeHtml(lang === "ar" ? "أدلة الباحث" : lang === "fr" ? "Guides du chercheur" : "Researcher guides")}">
      <h3>${escapeHtml(lang === "ar" ? "أدلة الباحث" : lang === "fr" ? "Guides du chercheur" : "Researcher guides")}</h3>
      <ul>
        ${NEW_GUIDE_LINKS.map((link) => `<li><a href="${pathForLang(link.path, lang)}">${escapeHtml(link.label[lang] ?? link.label.ar)}</a></li>`).join("\n        ")}
      </ul>
    </nav>
  </div>
        <p class="sg-footer-rights">${escapeHtml(t(lang, "footerRights"))} <span class="sg-footer-sep" aria-hidden="true">·</span> <a class="sg-footer-editor" href="/suggest">${escapeHtml(tr(lang, "اقترح مصطلحًا", "Suggest a term", "Proposer un terme"))}</a> <span class="sg-footer-sep" aria-hidden="true">·</span> <a class="sg-footer-editor" href="/review">${escapeHtml(tr(lang, "لوحة المراجعين", "Reviewers", "Révision"))}</a> <span class="sg-footer-sep" aria-hidden="true">·</span> <a class="sg-footer-editor" href="/admin/">${escapeHtml(t(lang, "navEditorLogin"))}</a></p>
</footer>
<div class="pv-palette-backdrop" id="palette-backdrop" hidden>
  <div class="pv-palette" id="palette" role="dialog" aria-modal="true" aria-label="${escapeHtml(t(lang, "paletteLabel"))}">
    <div class="palette-head">
      <label class="visually-hidden" for="palette-input">${escapeHtml(t(lang, "paletteLabel"))}</label>
      <input class="pv-palette-input" id="palette-input" type="search" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(t(lang, "palettePlaceholder"))}">
      <button class="pv-palette-close" id="palette-close" type="button" aria-label="${escapeHtml(t(lang, "paletteClose"))}">${icon("i-x")}</button>
    </div>
    <p class="pv-palette-hint" id="palette-hint">${escapeHtml(t(lang, "paletteStartHint"))}</p>
    <div class="pv-palette-filters" role="group" aria-label="${escapeHtml(tr(lang, "نوع النتيجة", "Result type", "Type de résultat"))}">
      <button type="button" class="pv-chip" data-palette-type="all" aria-pressed="true">${escapeHtml(tr(lang, "الكل", "All", "Tout"))}</button>
      <button type="button" class="pv-chip" data-palette-type="concept" aria-pressed="false">${escapeHtml(tr(lang, "مفهوم", "Concept", "Concept"))}</button>
      <button type="button" class="pv-chip" data-palette-type="source" aria-pressed="false">${escapeHtml(tr(lang, "مصدر", "Source", "Source"))}</button>
      <button type="button" class="pv-chip" data-palette-type="tag" aria-pressed="false">${escapeHtml(tr(lang, "وسم", "Tag", "Mot-clé"))}</button>
    </div>
    <div class="pv-palette-recent" id="palette-recent" hidden></div>
    <span id="palette-all-template" hidden></span>
    <span data-palette-kind="concept" hidden>${escapeHtml(t(lang, "paletteConcept"))}</span><span data-palette-kind="label" hidden>${escapeHtml(t(lang, "paletteLabel2"))}</span><span data-palette-kind="standard" hidden>${escapeHtml(t(lang, "paletteStandard"))}</span><span data-palette-kind="source" hidden>${escapeHtml(t(lang, "paletteSource"))}</span><span data-palette-kind="tag" hidden>${escapeHtml(t(lang, "paletteTag"))}</span>
    <ul class="pv-palette-results" id="palette-results" role="listbox" aria-label="${escapeHtml(t(lang, "paletteLabel"))}"></ul>
    <p class="pv-palette-empty" id="palette-empty" hidden>${escapeHtml(t(lang, "paletteNoResults"))}</p>
  </div>
</div>
<div class="hover-card" id="hover-card" hidden role="tooltip"></div>
<button type="button" class="pv-ask-fab" id="pv-ask-fab" aria-expanded="false" aria-controls="pv-chat-panel">${escapeHtml(isAr ? "اسأل" : lang === "fr" ? "Demander" : "Ask")}</button>
<div class="pv-chat-panel" id="pv-chat-panel" hidden role="dialog" aria-modal="false" aria-label="${escapeHtml(isAr ? "مساعد المتحف" : lang === "fr" ? "Assistant du musée" : "Museum assistant")}">
  <div class="pv-chat-modes" role="group" aria-label="${escapeHtml(isAr ? "وضع المساعد" : lang === "fr" ? "Mode de l’assistant" : "Assistant mode")}">
    <button type="button" class="pv-chat-mode is-on" data-mode="navigate" aria-pressed="true">${escapeHtml(isAr ? "تنقل وبحث" : lang === "fr" ? "Navigation et recherche" : "Navigate & search")}</button>
    <button type="button" class="pv-chat-mode" data-mode="think" aria-pressed="false">${escapeHtml(isAr ? "ساعدني أفكر" : lang === "fr" ? "Aidez-moi à réfléchir" : "Help me think")}</button>
    <button type="button" class="pv-chat-mode" data-mode="research" aria-pressed="false">${escapeHtml(isAr ? "البحث العلمي" : lang === "fr" ? "Recherche scientifique" : "Research")}</button>
    <button type="button" class="pv-chat-close" id="pv-chat-close" aria-label="${escapeHtml(tr(lang, "إغلاق", "Close", "Fermer"))}">×</button>
  </div>
  <div class="pv-chat-log" id="pv-chat-log" role="log" aria-live="polite"></div>
  <p class="pv-chat-typing" id="pv-chat-typing" hidden>${escapeHtml(isAr ? "جارٍ الكتابة…" : lang === "fr" ? "Écriture…" : "Writing…")}</p>
  <form class="pv-chat-form" id="pv-chat-form">
    <label class="pv-sr" for="pv-chat-input">${escapeHtml(isAr ? "سؤالك للمساعد" : lang === "fr" ? "Votre question pour l’assistant" : "Your question for the assistant")}</label>
    <input id="pv-chat-input" class="pv-chat-input" type="text" autocomplete="off" maxlength="300" placeholder="${escapeHtml(isAr ? "اسأل عن مفهوم أو اطلب إرشادًا…" : lang === "fr" ? "Posez une question sur un concept…" : "Ask about a concept…")}">
    <button type="submit" class="pv-btn" id="pv-chat-send">${escapeHtml(isAr ? "اسأل" : lang === "fr" ? "Demander" : "Ask")}</button>
    <button type="button" class="pv-btn-ghost" id="pv-chat-stop" hidden>${escapeHtml(isAr ? "إيقاف" : lang === "fr" ? "Arrêter" : "Stop")}</button>
  </form>
  <p class="pv-chat-counter" id="pv-chat-counter"></p>
  <p class="pv-chat-note">${escapeHtml(tr(lang, "مسودة آلية — بانتظار المراجعة العلمية البشرية.", "Automated draft — pending human scholarly review.", "Brouillon automatisé — en attente de révision scientifique humaine."))}</p>
</div>
<script src="/app.js"></script>
<script src="/app-b.js"></script>
<script src="/preview.js" defer></script>
<script src="/assistant.js" defer></script>
<script src="/motion.js" defer></script>
<script src="/sky-data.js" defer></script>
<script src="/sky.js" defer></script>${options.extraScripts ?? ""}
</body>
</html>`;
}
