// Living Library — one presentation layer, two modes sharing one shell.
//
//  - PRODUCTION mode (homePage/conceptPage in routes/living.ts, routes /
//    and /c/<id>): published content ONLY. Lifecycle_state='published' AND
//    labels approved+published, statements approved+published and never
//    ai_draft, relations approved between published concepts. Drafts never
//    appear. Warraq explains that the museum is still being prepared.
//  - PREVIEW mode (this file, routes /preview/, /preview/c/<id>): the
//    sandbox where imported drafts are shown with a clear draft badge.
//    noindex, never linked from production navigation. Read-only.
//  - Both modes read D1 read-only; numbers come from real rows only.
//    Search never mixes an assistant answer into documented results.

import { normalizeArabic } from "../lib/arabic";
import { escapeHtml } from "../lib/html";
import { LANGUAGE_DIR, isLanguage, languageCookieHeader, siteLanguage, siteTheme, type Language } from "../lib/i18n";
import type { Env } from "../types";

export type Row = Record<string, unknown>;
const LANGS: Language[] = ["ar", "en", "fr"];

export const STR: Record<string, Record<Language, string>> = {
  badge: { ar: "نموذج معاينة", en: "Preview prototype", fr: "Prototype d’aperçu" },
  tagline: {
    ar: "كل معرفة تقود إلى اكتشاف جديد",
    en: "Every piece of knowledge leads to another discovery",
    fr: "Chaque savoir mène à une nouvelle découverte"
  },
  heroTitle: {
    ar: "مكتبة المعرفة الحية",
    en: "Alexandria: The Living Library",
    fr: "Alexandrie : la bibliothèque vivante"
  },
  heroText: {
    ar: "قاموس ثلاثي اللغة في علوم المكتبات والمعلومات. ابحث بالتسمية المعتمدة أو البديلة، وتتبّع العلاقات بين المفاهيم ومصادرها.",
    en: "A trilingual dictionary of library and information science. Search by preferred or alternative labels, and follow relations and sources.",
    fr: "Un dictionnaire trilingue des sciences de l’information. Cherchez par libellé préféré ou alternatif, puis suivez relations et sources."
  },
  deskTitle: {
    ar: "مكتب الاكتشاف",
    en: "The Discovery Desk",
    fr: "Le bureau de découverte"
  },
  deskHint: {
    ar: "اكتب بالعربية أو الإنجليزية أو الفرنسية. الأسهم للأعلى والأسفل للتنقل، وEnter للفتح.",
    en: "Type in Arabic, English or French. Arrow keys move, Enter opens.",
    fr: "Tapez en arabe, en anglais ou en français. Les flèches naviguent, Entrée ouvre."
  },
  searchPh: {
    ar: "ابحث عن مفهوم أو تسمية بديلة…",
    en: "Search a concept or an alternative label…",
    fr: "Rechercher un concept ou un libellé alternatif…"
  },
  filterAll: { ar: "كل اللغات", en: "All languages", fr: "Toutes les langues" },
  stateAll: { ar: "الكل", en: "All", fr: "Tout" },
  statePublished: { ar: "منشور", en: "Published", fr: "Published" },
  stateDraft: { ar: "مسودة", en: "Draft", fr: "Brouillon" },
  documented: { ar: "مفهوم موثق", en: "Documented concept", fr: "Concept documenté" },
  altLabel: { ar: "تسمية بديلة", en: "Alternative label", fr: "Libellé alternatif" },
  preferredLabel: { ar: "تسمية معتمدة", en: "Preferred label", fr: "Libellé préféré" },
  noResults: {
    ar: "لا نتائج مطابقة في المعجم حتى الآن.",
    en: "No matching results in the dictionary yet.",
    fr: "Aucun résultat dans le dictionnaire pour le moment."
  },
  warraqPathTitle: {
    ar: "يبدو أنك تبحث في بداية الطريق. جرّب هذا المسار:",
    en: "You seem to be at the start of the road. Try this path:",
    fr: "Vous semblez au début du chemin. Essayez ce parcours :"
  },
  featured: { ar: "قطعة معرفية مختارة", en: "Featured knowledge piece", fr: "Pièce de connaissance choisie" },
  gates: { ar: "بوابات موضوعية", en: "Thematic gates", fr: "Portails thématiques" },
  products: { ar: "منتجات SAL Gate", en: "SAL Gate products", fr: "Produits SAL Gate" },
  mapTitle: { ar: "خريطة المعرفة", en: "Knowledge map", fr: "Carte des connaissances" },
  mapText: {
    ar: "فروع مباشرة من المفهوم الجذري في الشجرة، من علاقات «أعم» الحقيقية.",
    en: "Direct branches from the root concept, from real broader relations.",
    fr: "Branches directes du concept racine, issues de vraies relations hiérarchiques."
  },
  latest: { ar: "أحدث المفاهيم", en: "Latest concepts", fr: "Concepts récents" },
  sourcesTitle: { ar: "مراجع منتقاة من القاعدة", en: "Selected sources from the database", fr: "Sources sélectionnées" },
  countsConcepts: { ar: "مفهوم", en: "concepts", fr: "concepts" },
  countsPublished: { ar: "منشور", en: "published", fr: "publiés" },
  countsDraft: { ar: "مسودة معروضة هنا بشارة واضحة", en: "drafts, badged here", fr: "brouillons, signalés ici" },
  countsSources: { ar: "مصدر", en: "sources", fr: "sources" },
  countsRelations: { ar: "علاقة", en: "relations", fr: "relations" },
  trailLabel: { ar: "مسار الزائر في المتحف:", en: "Visitor trail in the museum:", fr: "Parcours du visiteur :" },
  trailClear: { ar: "مسح", en: "Clear", fr: "Effacer" },
  ctrlKChip: { ar: "Ctrl+K", en: "Ctrl+K", fr: "Ctrl+K" },
  heroBadge: {
    ar: "خدمة معرفية مرجعية · محتوى منشور",
    en: "Reference knowledge service · published content",
    fr: "Service de connaissances de référence · contenu publié"
  },
  catalogueEyebrow: {
    ar: "مكتبة المعرفة الحية · الإسكندرية",
    en: "The Living Library · Alexandria",
    fr: "La bibliothèque vivante · Alexandrie"
  },
  hallsTitle: { ar: "قاعات المتحف", en: "Museum halls", fr: "Salles du musée" },
  warraqCaption: { ar: "وَرّاق — دليل المتحف", en: "Warraq — museum guide", fr: "Warraq — guide du musée" },
  plateCaption: {
    ar: "لوحة 01 — ساحل الإسكندرية · خطوط العلاقات",
    en: "Plate 01 — Alexandria coast · relation lines",
    fr: "Planche 01 — Côte d’Alexandrie · lignes de relations"
  },
  statPub: { ar: "مفهوم منشور", en: "Published concepts", fr: "Concepts publiés" },
  statReview: { ar: "قيد المراجعة", en: "In review", fr: "En relecture" },
  statRel: { ar: "علاقة معتمدة", en: "Approved relations", fr: "Relations approuvées" },
  statStmt: { ar: "عبارة موثقة", en: "Documented statements", fr: "Énoncés documentés" },
  scopeRow: { ar: "النطاق", en: "Scope", fr: "Portée" },
  citeBlock: { ar: "الاستشهاد بالمفهوم", en: "Cite this concept", fr: "Citer ce concept" },
  coreLine: {
    ar: "نواة المتحف: {published} مفهوم منشور · {review} قيد المراجعة",
    en: "Museum core: {published} published · {review} in review",
    fr: "Noyau du musée : {published} publiés · {review} en relecture"
  },
  aiDraftBadge: {
    ar: "مسودة آلية · تحت المراجعة",
    en: "Machine draft · under review",
    fr: "Brouillon automatique · en relecture"
  },
  coreA: { ar: "نواة المتحف:", en: "Museum core:", fr: "Noyau du musée :" },
  coreB: { ar: "مفهوم منشور ·", en: "published ·", fr: "publiés ·" },
  coreC: { ar: "قيد المراجعة", en: "in review", fr: "en relecture" },
  coreNote: {
    ar: "المحتوى المستورد منشور كما هو — مسودات آلية بانتظار المراجعة البشرية، وتُصحَّح من لوحة الإدارة.",
    en: "Imported content is published as-is — machine drafts awaiting human review, corrected from the admin panel.",
    fr: "Le contenu importé est publié tel quel — brouillons automatiques en attente de relecture humaine, corrigés depuis l'administration."
  },
  zeroNote: {
    ar: "ما زلنا نجهّز هذه القاعة — نواة المتحف المنشورة تبقى مفتوحة، وبقيتها بين أيدي المراجعين.",
    en: "This hall is still being prepared — the published museum core stays open, and the rest is with the reviewers.",
    fr: "Cette salle est encore en préparation — le noyau publié reste ouvert, le reste est entre les mains des relecteurs."
  },
  linguaNote: {
    ar: "ملاحظة Lingua: التسميات المتعددة تُستخدم للربط المعرفي، وقد يختلف التكافؤ اللغوي عن التطابق المفاهيمي.",
    en: "Lingua note: multiple labels serve knowledge linking, and linguistic equivalence may differ from conceptual identity.",
    fr: "Note Lingua : les libellés multiples servent l’interconnexion, et l’équivalence linguistique peut différer de l’identité conceptuelle."
  },
  colTree: { ar: "SAL Tree · مسارات المفاهيم", en: "SAL Tree · Concept paths", fr: "SAL Tree · Parcours des concepts" },
  colGlossary: { ar: "SAL Glossary · بطاقة المفهوم", en: "SAL Glossary · Concept card", fr: "SAL Glossary · Fiche du concept" },
  colAtlas: { ar: "SAL Atlas · شبكة العلاقات", en: "SAL Atlas · Relation network", fr: "SAL Atlas · Réseau des relations" },
  statusPublished: { ar: "منشور ومعتمد", en: "Published & approved", fr: "Publié et approuvé" },
  reviewPending: {
    ar: "بيانات المراجعة والعلاقات ستظهر هنا بعد اعتماد المحتوى.",
    en: "Review data and relations will appear here once the content is approved.",
    fr: "Les données de relecture et les relations paraîtront ici une fois le contenu approuvé."
  },
  museumPreparing: {
    ar: "هذا المفهوم غير متاح حاليًا — جرّب البحث في مكتب الاكتشاف.",
    en: "This concept is not available right now — try the discovery desk search.",
    fr: "Ce concept n'est pas disponible pour le moment — essayez la recherche."
  },
  welcomeTitle: { ar: "أهلًا بك في المكتبة الحية", en: "Welcome to the living library", fr: "Bienvenue dans la bibliothèque vivante" },
  welcomeText: {
    ar: "أنا وَرّاق، حارس الفهرس. اكتب اسم مصطلح في مكتب الاكتشاف، وسأرشدك إلى التسميات البديلة والعلاقات والمصادر.",
    en: "I am Warraq, keeper of the catalogue. Type a term at the Discovery Desk and I will guide you to alternative labels, relations and sources.",
    fr: "Je suis Warraq, gardien du catalogue. Tapez un terme au bureau de découverte : je vous guiderai vers libellés alternatifs, relations et sources."
  },
  close: { ar: "إغلاق", en: "Close", fr: "Fermer" },
  backHome: { ar: "العودة للإنتاج", en: "Back to production", fr: "Retour à la production" },
  previewNote: {
    ar: "نموذج تصميم فقط — لا يغيّر الموقع المنشور، ولا يُفهرس في محركات البحث.",
    en: "Design prototype only — it does not change the published site and is not indexed.",
    fr: "Prototype de design uniquement — ne modifie pas le site publié, non indexé."
  },
  definitions: { ar: "التعريفات", en: "Definitions", fr: "Définitions" },
  labels: { ar: "التسميات", en: "Labels", fr: "Libellés" },
  relations: { ar: "العلاقات", en: "Relations", fr: "Relations" },
  sources: { ar: "المصادر والاستشهادات", en: "Sources and citations", fr: "Sources et citations" },
  identifiers: { ar: "المعرّفات الخارجية", en: "External identifiers", fr: "Identifiants externes" },
  maturity: { ar: "النضج التحريري", en: "Editorial maturity", fr: "Maturité éditoriale" },
  notFound: { ar: "المفهوم غير موجود في المعاينة.", en: "This concept is not in the preview.", fr: "Ce concept n’existe pas dans l’aperçu." },
  footnote: {
    ar: "هامش الاستشهاد",
    en: "Citation footnote",
    fr: "Note de citation"
  },
  openConcept: { ar: "افتح المفهوم", en: "Open concept", fr: "Ouvrir le concept" },
  themeLabel: { ar: "الوضع الليلي/النهاري", en: "Dark/light mode", fr: "Mode sombre/clair" }
};

export function s(lang: Language, key: string): string {
  return STR[key]?.[lang] ?? STR[key]?.ar ?? key;
}

export function esc(value: unknown): string {
  return escapeHtml(value ?? "");
}

export function html(body: string, status = 200, headers: Record<string, string> = {}, mode: "preview" | "prod" = "preview"): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, max-age=30",
      vary: "Cookie",
      ...(mode === "preview" ? { "x-robots-tag": "noindex, nofollow" } : {}),
      ...headers
    }
  });
}

export function methodNotAllowed(): Response {
  return new Response("Use GET.", {
    status: 405,
    headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" }
  });
}

const THEME_SCRIPT = `<script>try{var __c=document.cookie.match(/(?:^|;\\s*)sal-theme=(dark|light)/);if(__c)document.documentElement.dataset.theme=__c[1]}catch(e){}</script>`;

export function warraqSvg(state: "welcome" | "zero" | "path" = "welcome"): string {
  // Warraq redrawn: a paper scribe, thin ink lines on palette tokens only.
  // Papyrus sheet body with faint ruled lines, a folded paper turban,
  // calm dot eyes, a reed pen and one gold ink drop. No robe, no red,
  // no cartoon shading. Three small states reuse the same figure:
  // welcome (raised pen + gold drop), zero (pen lowered, soft shrug
  // line), path (pen pointing along a dotted trail to a small seal).
  const eyeY = 34;
  const pen = state === "zero"
    ? '<path d="M78 96l10 18-6 3z" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round"/><path d="M84 112l3 8" stroke="var(--text)" stroke-width="1.8" stroke-linecap="round"/>'
    : state === "path"
      ? '<path d="M76 92l16-10 4 7z" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round"/><path d="M84 84c8-6 16-9 24-10" fill="none" stroke="var(--accent-text)" stroke-width="1.6" stroke-dasharray="1 6" stroke-linecap="round"/>'
      : '<path d="M80 66l8 22-6 3z" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round"/><path d="M86 82l3 9" stroke="var(--text)" stroke-width="1.8" stroke-linecap="round"/><circle cx="90" cy="102" r="2.4" fill="var(--accent)" stroke="none"/><path d="M90 96v3" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round"/>';
  const trail = state === "path"
    ? '<circle cx="106" cy="70" r="5" fill="none" stroke="var(--accent)" stroke-width="1.6"/><path d="m106 67 1.4 2.4 2.6.3-2 1.7.6 2.6-2.6-1.4-2.6 1.4.6-2.6-2-1.7 2.6-.3z" fill="var(--accent)" opacity=".8"/>'
    : "";
  const shrug = state === "zero"
    ? '<path d="M38 78c6 4 12 5 18 2M54 82c5 1 10 0 14-3" fill="none" stroke="var(--text-muted)" stroke-width="1.5" stroke-linecap="round"/>'
    : "";
  return `<svg class="warraq warraq-${esc(state)}" viewBox="0 0 120 140" role="img" aria-label="Warraq" focusable="false">
    <path d="M60 10c9 0 15 7 15 16 0 3-.6 6-1.8 8H47.8C46.4 32 45.8 29 45.8 26c0-9 6.2-16 14.2-16Z" fill="var(--surface-3)" stroke="var(--accent)" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M45.8 26c4-6 9-9 14.2-9s10.2 3 14.2 9c-4.4-2-9-3-14.2-3s-9.8 1-14.2 3Z" fill="var(--surface)" stroke="var(--accent-text)" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="53.5" cy="${eyeY}" r="1.7" fill="var(--text)"/><circle cx="66.5" cy="${eyeY}" r="1.7" fill="var(--text)"/>
    <path d="M56 44c2.4 1.8 5.6 1.8 8 0" fill="none" stroke="var(--text-muted)" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M38 60c-5 22-7 44-6 66 8 5 48 5 56 0 1-22-1-44-6-66-12-8-32-8-44 0Z" fill="var(--surface-2)" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M48 78h24M46 90h28M48 102h20M52 114h16" stroke="var(--text-faint)" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M60 62v8" stroke="var(--border-strong)" stroke-width="1.6" stroke-linecap="round"/>
    ${pen}${trail}${shrug}
    <path d="M30 128c9 5 19 7 30 5 11 2 21 0 30-5" fill="none" stroke="var(--accent-text)" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;
}

// Hand-drawn thin-line background motifs (transparent, palette vars only).
// Six motifs at most; the layer is aria-hidden and sits behind opaque cards,
// so pieces only peek out in the margins and gaps — never behind body text.
export function bgLayer(): string {
  const wrap = (cls: string, inner: string) =>
    `<svg class="pv-bg-svg ${cls}" viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
  const lighthouse = wrap("pv-bg-lighthouse",
    `<path d="M88 178 96 84h8l8 94"/><path d="M92 84h16l-2-14H94Z"/><path d="M100 70V52"/><path d="M92 52h16l4 10H88Z"/><path d="M100 40v4M76 58l10 2M124 58l-10 2M84 44l7 5M116 44l-7 5"/><path d="M96 110h8M94 136h12M92 160h16"/><path d="M52 184c10-7 20 3 30-3s18 2 28-3 20 2 30-2 14 4 20 1"/><circle cx="100" cy="57" r="2.4" fill="currentColor" stroke="none"/>`);
  const scroll = wrap("pv-bg-scroll",
    `<path d="M34 58h132M34 58v84h132M166 58v84"/><ellipse cx="34" cy="100" rx="10" ry="42"/><ellipse cx="166" cy="100" rx="10" ry="42"/><path d="M58 82h84M58 100h96M58 118h72"/><path d="M58 70h40"/>`);
  const card = wrap("pv-bg-card",
    `<rect x="42" y="52" width="116" height="96" rx="8"/><path d="M42 74h116"/><path d="M84 52v22"/><path d="M58 96h84M58 112h64M58 128h78"/><circle cx="146" cy="134" r="7"/><path d="m143 134 2 2 4-4"/>`);
  const seal = wrap("pv-bg-seal",
    `<circle cx="100" cy="92" r="52"/><circle cx="100" cy="92" r="40"/><path d="m100 66 7 16 17 2-12 12 3 17-15-8-15 8 3-17-12-12 17-2Z"/><path d="M78 138l-8 34 18-10 12 12 4-30M122 138l8 34-18-10-12 12-4-30"/><circle cx="100" cy="58" r="1.6" fill="currentColor" stroke="none"/><circle cx="134" cy="92" r="1.6" fill="currentColor" stroke="none"/><circle cx="100" cy="126" r="1.6" fill="currentColor" stroke="none"/><circle cx="66" cy="92" r="1.6" fill="currentColor" stroke="none"/>`);
  const coast = wrap("pv-bg-coast",
    `<path d="M18 140C44 96 60 84 92 66s58-16 90-4"/><path d="M18 158c30-30 52-38 84-50s56-12 80-6"/><path d="M30 174c34-22 58-26 88-32 26-5 44-4 62 2"/><circle cx="76" cy="96" r="4"/><circle cx="128" cy="72" r="4"/><path d="M162 48v24M150 60h24"/><path d="m162 44-4 8h8Z" fill="currentColor" stroke="none"/>`);
  const ink = wrap("pv-bg-ink",
    `<path d="M100 34c18 26 30 42 30 60a30 30 0 1 1-60 0c0-18 12-34 30-60Z"/><path d="M88 96c-2 10 3 18 12 21"/><circle cx="148" cy="128" r="3"/><circle cx="56" cy="140" r="2.2"/><circle cx="138" cy="64" r="2"/>`);
  return `<div class="pv-bg" aria-hidden="true">`
    + `<span class="pv-bg-item pv-bg-i1" style="--pv-depth:.9">${lighthouse}</span>`
    + `<span class="pv-bg-item pv-bg-i2" style="--pv-depth:.5">${scroll}</span>`
    + `<span class="pv-bg-item pv-bg-i3" style="--pv-depth:.7">${card}</span>`
    + `<span class="pv-bg-item pv-bg-i4" style="--pv-depth:.4">${seal}</span>`
    + `<span class="pv-bg-item pv-bg-i5" style="--pv-depth:.6">${coast}</span>`
    + `<span class="pv-bg-item pv-bg-i6" style="--pv-depth:1">${ink}</span>`
    + `</div>`;
}
export const INK_RULE_HTML = `<svg class="pv-ink-rule" viewBox="0 0 420 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength="100" d="M2 6C110 2 260 9 418 4"/></svg>`;
export const THREAD_HTML = `<div class="pv-thread" aria-hidden="true"><svg viewBox="0 0 600 24" preserveAspectRatio="none" focusable="false"><path pathLength="100" d="M2 12C120 3 240 21 360 10S540 16 598 11"/></svg></div>`;

export function shell(lang: Language, theme: string, title: string, body: string, extraScript = "", mode: "preview" | "prod" = "preview", extraHead = ""): string {
  const isAr = lang === "ar";
  return `<!doctype html>
<html lang="${esc(lang)}" dir="${esc(LANGUAGE_DIR[lang])}" data-theme="${esc(theme)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · SAL Gate</title>
${mode === "preview" ? `<meta name="robots" content="noindex, nofollow">` : ""}
<meta name="description" content="${esc(s(lang, "heroText"))}">
<link rel="icon" href="/brand/sal-gate-emblem.png" type="image/png">
<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png">
<link rel="shortcut icon" type="image/png" href="/brand/sal-gate-emblem.png">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/fonts.css">
<link rel="stylesheet" href="/preview.css">
<link rel="preload" href="/fonts/ibm-plex-arabic-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/amiri-400.woff2" as="font" type="font/woff2" crossorigin>
${THEME_SCRIPT}
${extraHead}
</head>
<body>
<div class="pv-progress" aria-hidden="true"><i></i></div>
<a class="skip-link" href="#main">${esc(isAr ? "تخطَّ إلى المحتوى" : "Skip to content")}</a>
<div class="pv-trail" id="trail-bar" hidden>
  <span class="pv-trail-label">${esc(s(lang, "trailLabel"))}</span>
  <span class="pv-trail-items" id="trail-items"></span>
  <button class="pv-trail-clear" id="trail-clear" type="button">${esc(s(lang, "trailClear"))}</button>
</div>
<header class="pv-header">
  <div class="pv-header-inner">
    <a class="pv-brand" href="${mode === "prod" ? "/" : "/preview/"}${lang === "ar" ? "" : "?lang=" + lang}">
      <img class="pv-logo" src="/brand/sal-gate-emblem.png" alt="" width="44" height="44">
      <span><strong>SAL Gate</strong><small>${esc(s(lang, "heroTitle"))}</small></span>
    </a>
    ${mode === "preview" ? `<span class="pv-badge">${esc(s(lang, "badge"))}</span>` : `<span class="pv-badge is-prod">${esc(s(lang, "statusPublished"))}</span>`}
    <nav class="pv-head-actions" aria-label="${esc(s(lang, "products"))}">
      <span class="pv-langs" role="group" aria-label="${esc(lang === "ar" ? "اللغة" : "Language")}">
        ${LANGS.map((c) => c === lang
          ? `<span aria-current="true" lang="${c}">${c.toUpperCase()}</span>`
          : `<a href="?lang=${c}" lang="${c}">${c.toUpperCase()}</a>`).join("")}
      </span>
      <button type="button" class="pv-theme" id="pv-theme" aria-label="${esc(s(lang, "themeLabel"))}">◐</button>
      ${mode === "prod" ? "" : `<a class="pv-back" href="/">${esc(s(lang, "backHome"))}</a>`}
    </nav>
  </div>
</header>
<main id="main" tabindex="-1">
${body}
</main>
<footer class="pv-footer">
  ${mode === "preview" ? `<p>${esc(s(lang, "previewNote"))}</p>` : `<p>${esc(s(lang, "coreNote"))}</p>`}
  <p><img class="pv-logo-sm" src="/brand/sal-gate-logo.png" alt="SAL Gate" height="40"> <span>SAL Gate — ${esc(s(lang, "tagline"))}</span></p>
</footer>
<div class="pv-palette-backdrop" id="pv-palette-backdrop" hidden>
  <div class="pv-palette" role="dialog" aria-modal="true" aria-label="${esc(lang === "ar" ? "بحث سريع" : "Quick search")}">
    <input id="pv-palette-input" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(s(lang, "searchPh"))}" aria-label="${esc(s(lang, "searchPh"))}">
    <ul class="pv-palette-results" id="pv-palette-results" role="listbox" aria-label="${esc(s(lang, "documented"))}"></ul>
    <p class="pv-palette-empty" id="pv-palette-empty" hidden>${esc(s(lang, "noResults"))}</p>
    <button type="button" class="pv-btn-ghost" id="pv-palette-close">${esc(s(lang, "close"))}</button>
  </div>
</div>
<script src="/preview.js" defer></script>
${extraScript}
</body>
</html>`;
}

export async function all<T extends Row>(env: Env, sql: string, ...binds: unknown[]): Promise<T[]> {
  const res = await env.DB.prepare(sql).bind(...binds).all<T>();
  return res.results;
}

export async function one<T extends Row>(env: Env, sql: string, ...binds: unknown[]): Promise<T | null> {
  return env.DB.prepare(sql).bind(...binds).first<T>();
}

function prefLabel(conceptId: number | null, labels: Row[] | undefined, lang: string): string {
  const found = (labels ?? []).find((l) => String(l.concept_id) === String(conceptId) && l.lang === lang && l.label_type === "preferred");
  return found ? String(found.text) : "";
}

export function stateBadge(lang: Language, lifecycle: string): string {
  if (lifecycle === "published") return `<span class="pv-state is-published">${esc(lang === "ar" ? "منشور" : lang === "fr" ? "Publié" : "Published")}</span>`;
  return `<span class="pv-state is-draft">${esc(s(lang, "stateDraft"))}</span>`;
}

export const GATE_DEFS = [
  { key: "cataloguing", ext: "lis:cataloguing", label: { ar: "التنظيم والفهرسة", en: "Organization & cataloguing", fr: "Organisation et catalogage" } },
  { key: "standards", ext: "lis:marc21", label: { ar: "معايير الوصف الببليوجرافي", en: "Bibliographic standards", fr: "Normes bibliographiques" } },
  { key: "retrieval", ext: "lis:information-retrieval", label: { ar: "استرجاع المعلومات والبحث", en: "Information retrieval", fr: "Recherche d’information" } },
  { key: "knowledge", ext: "lis:library-information-science", label: { ar: "علم المكتبات والمعلومات", en: "Library & information science", fr: "Sciences des bibliothèques" } }
];

export const PRODUCTS = [
  { href: "/glossary", ar: "القاموس", en: "Glossary", fr: "Glossaire", icon: "ق", desc: { ar: "بطاقة المفهوم والتسميات البديلة", en: "Concept entry and alternative labels", fr: "Fiche du concept et libellés alternatifs" } },
  { href: "/tree", ar: "الشجرة", en: "Tree", fr: "Arbre", icon: "ش", desc: { ar: "مسارات أعم/أخص من الجذر", en: "Broader/narrower paths from the root", fr: "Parcours depuis la racine" } },
  { href: "/atlas", ar: "الأطلس", en: "Atlas", fr: "Atlas", icon: "ع", desc: { ar: "شبكة العلاقات بين المفاهيم", en: "The network of relations between concepts", fr: "Le réseau des relations entre concepts" } },
  { href: "/sources", ar: "المكتبة", en: "Library", fr: "Bibliothèque", icon: "م", desc: { ar: "المصادر والاستشهادات", en: "Sources and citations", fr: "Sources et citations" } },
  { href: "/lingua", ar: "Lingua", en: "Lingua", fr: "Lingua", icon: "L", desc: { ar: "التسميات عبر اللغات الثلاث", en: "Labels across the three languages", fr: "Libellés dans les trois langues" } },
  { href: "/search", ar: "البحث", en: "Search", fr: "Recherche", icon: "ب", desc: { ar: "بالتسمية المعتمدة أو البديلة", en: "By preferred or alternative label", fr: "Par libellé préféré ou alternatif" } },
  { href: "/rag", ar: "المساعد", en: "Assistant", fr: "Assistant", icon: "س", desc: { ar: "يجيب من المصادر الموثقة في المعجم", en: "Answers from the documented sources", fr: "Répond depuis les sources documentées" } },
  { href: "/tags", ar: "الوسوم", en: "Tags", fr: "Mots-clés", icon: "و", desc: { ar: "مفاتيح موضوعية تجمع المفاهيم", en: "Theme keys gathering concepts", fr: "Clés thématiques reliant les concepts" } }
];

// Small relation diagram for a catalogue entry: the concept as the
// centre node, up to five real neighbours as satellites, lines coloured
// by relation type (fixed relation colours, unchanged across themes).
export function relationSketch(lang: Language, selfLabel: string, links: Array<{ href: string; label: string; type: string }>): string {
  if (!links.length) return "";
  const pts: Array<[number, number]> = [[78, 34], [8, 62], [148, 62], [78, 98], [122, 30]];
  return `<div class="pv-rel-sketch" role="img" aria-label="${esc(s(lang, "relations"))}">
    <svg viewBox="0 0 156 124" aria-hidden="true" focusable="false">
      ${links.map((l, i) => {
        const [x, y] = pts[i % pts.length] ?? [78, 62];
        return `<line x1="78" y1="62" x2="${x}" y2="${y}" stroke="var(--rel-${esc(l.type)})" stroke-width="1.3" opacity=".75"/>`;
      }).join("")}
      <circle cx="78" cy="62" r="7" fill="var(--accent-fill)"/>
      ${links.map((l, i) => {
        const [x, y] = pts[i % pts.length] ?? [78, 62];
        return `<circle cx="${x}" cy="${y}" r="4" fill="none" stroke="var(--rel-${esc(l.type)})" stroke-width="1.6"/>`;
      }).join("")}
    </svg>
    <p class="pv-rel-sketch-cap">${esc(selfLabel)}</p>
  </div>`;
}

export function coastPlate(lang: Language, notes: Array<{ href: string; label: string; meta: string }>): string {
  return `<aside class="pv-plate" aria-label="${esc(s(lang, "plateCaption"))}">
    <svg class="pv-plate-svg" viewBox="0 0 400 210" fill="none" aria-hidden="true" focusable="false">
      <path d="M-6 118C70 78 150 138 222 102S340 64 406 88" stroke="var(--accent)" stroke-width="1.1" opacity=".7"/>
      <path d="M-6 142C76 108 160 160 238 124S348 90 406 110" stroke="var(--accent-text)" stroke-width="1" opacity=".45"/>
      <path d="M-6 164C90 136 176 180 256 146S352 118 406 132" stroke="var(--text-faint)" stroke-width="1" opacity=".5"/>
      <path d="M96 96v44M292 74v40" stroke="var(--accent-text)" stroke-width="1" stroke-dasharray="2 4"/>
      <circle cx="96" cy="144" r="3.4" fill="var(--accent)"/>
      <circle cx="292" cy="118" r="3.4" fill="var(--accent)"/>
      <circle cx="286" cy="72" r="2.2" fill="var(--accent-text)"/>
    </svg>
    <ul class="pv-plate-notes">
      ${notes.map((n) => `<li><a href="${esc(n.href)}">${esc(n.label)}</a><span class="pv-meta">${esc(n.meta)}</span></li>`).join("")}
    </ul>
    <p class="pv-plate-cap">${esc(s(lang, "plateCaption"))}</p>
  </aside>`;
}

export async function previewHomePage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const lang: Language = siteLanguage(request, url);
  const theme = siteTheme(request);
  const headers: Record<string, string> = {};
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);

  const statsRow = await one<Row>(env, `
    SELECT
      (SELECT COUNT(*) FROM concepts) AS total,
      (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS published,
      (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'draft') AS draft,
      (SELECT COUNT(*) FROM sources) AS sources,
      (SELECT COUNT(*) FROM relations WHERE status = 'draft') AS relations_draft,
      (SELECT COUNT(*) FROM statements) AS statements,
      (SELECT COUNT(*) FROM relations WHERE relation_type = 'broader' AND status = 'draft') AS broader`);
  const featured = await one<Row>(env, `
    SELECT c.id, c.public_id, c.lifecycle_state, c.canonical_url,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred') AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'fr' AND label_type = 'preferred') AS fr,
      (SELECT text FROM statements WHERE concept_id = c.id AND lang = 'ar' AND statement_type = 'definition' LIMIT 1) AS def_ar,
      (SELECT COUNT(*) FROM relations r WHERE (r.from_concept_id = c.id OR r.to_concept_id = c.id) AND r.status = 'draft') AS rel_count
    FROM concepts c JOIN concept_identifiers i ON i.concept_id = c.id
    WHERE i.external_key = 'lis:library-information-science'`);
  const latest = await all<Row>(env, `
    SELECT c.public_id, c.lifecycle_state,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred') AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'fr' AND label_type = 'preferred') AS fr
    FROM concepts c ORDER BY c.id DESC LIMIT 8`);
  const sources = await all<Row>(env, `SELECT public_id, title, year, source_type, url FROM sources ORDER BY id DESC LIMIT 6`);

  // Knowledge map: direct narrower branches of the root concept.
  let mapNodes: Row[] = [];
  if (featured) {
    mapNodes = await all<Row>(env, `
      SELECT c.public_id, c.lifecycle_state,
        (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar,
        (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred') AS en
      FROM relations r JOIN concepts c ON c.id = r.from_concept_id
      WHERE r.to_concept_id = ? AND r.relation_type = 'broader' AND r.status = 'draft'
      ORDER BY c.public_id LIMIT 12`, featured.id);
  }

  // Thematic gates resolve to real concepts by external key.
  const gateRows: Array<{ def: (typeof GATE_DEFS)[number]; row: Row | null }> = [];
  for (const def of GATE_DEFS) {
    const row = await one<Row>(env, `
      SELECT c.public_id, c.lifecycle_state,
        (SELECT COUNT(*) FROM relations r WHERE (r.from_concept_id = c.id OR r.to_concept_id = c.id) AND r.status = 'draft') AS rel_count,
        (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar
      FROM concepts c JOIN concept_identifiers i ON i.concept_id = c.id WHERE i.external_key = ?`, def.ext);
    gateRows.push({ def, row });
  }

  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;
  const title = (row: Row | null) => (row ? String(row[lang] ?? row.ar ?? row.public_id ?? "") : "");

  const desk = `<section class="pv-desk" aria-labelledby="pv-desk-title">
    <h2 id="pv-desk-title">${esc(s(lang, "deskTitle"))}</h2>
    <p class="pv-hint">${esc(s(lang, "deskHint"))}</p>
    <form class="pv-search-form" id="pv-search-form" role="search" action="/preview/" method="get">
      <label class="visually-hidden" for="pv-q">${esc(s(lang, "deskTitle"))}</label>
      <input id="pv-q" name="q" type="search" autocomplete="off" spellcheck="false"
        placeholder="${esc(s(lang, "searchPh"))}" aria-describedby="pv-hint pv-results-live"
        role="combobox" aria-expanded="false" aria-controls="pv-results" aria-haspopup="listbox" aria-autocomplete="list">
      <input type="hidden" name="lang" value="${esc(lang)}">
      <button type="submit" class="pv-btn">${esc(s(lang, "stateAll") === "الكل" ? "ابحث" : "Search")}</button>
    </form>
    <div class="pv-filters" role="group" aria-label="${esc(s(lang, "deskTitle"))} — ${esc(s(lang, "labels"))}">
      ${["ar", "en", "fr", "all"].map((c) => `<button type="button" class="pv-chip" data-pv-lang="${c}" aria-pressed="${c === "all"}">${c === "all" ? esc(s(lang, "filterAll")) : c.toUpperCase()}</button>`).join("")}
      <span class="pv-chip-sep" aria-hidden="true">·</span>
      ${["all", "published", "draft"].map((c) => `<button type="button" class="pv-chip" data-pv-state="${c}" aria-pressed="${c === "all"}">${c === "all" ? esc(s(lang, "stateAll")) : c === "published" ? esc(s(lang, "statePublished")) : esc(s(lang, "stateDraft"))}</button>`).join("")}
    </div>
    <p id="pv-results-live" class="visually-hidden" role="status"></p>
    <ul class="pv-results" id="pv-results" role="listbox" aria-label="${esc(s(lang, "documented"))}"></ul>
    <div class="pv-zero" id="pv-zero" data-state="zero" hidden>
      ${warraqSvg("zero")}
      <div>
        <p>${esc(s(lang, "noResults"))}</p>
        <p>${esc(s(lang, "warraqPathTitle"))}</p>
        <ol class="pv-path">
          <li><a href="/preview/c/SAL-CON-000059${langSuffix}">الفهرسة</a></li>
          <li><a href="/preview/c/SAL-CON-000083${langSuffix}">MARC 21</a></li>
          <li><a href="/preview/c/SAL-CON-000300${langSuffix}">BIBFRAME</a></li>
          <li><a href="/preview/c/SAL-CON-000124${langSuffix}">Linked Data</a></li>
          <li><a href="/preview/c/SAL-CON-000123${langSuffix}">Semantic Web</a></li>
        </ol>
      </div>
    </div>
    <p class="pv-separation">${esc(s(lang, "documented"))} ≠ ${esc(s(lang, "altLabel"))} ≠ ${lang === "ar" ? "إجابة المساعد" : "assistant answer"}</p>
  </section>`;

  const statsStrip = `<dl class="pv-band" aria-label="${esc(s(lang, "countsConcepts"))}">
    <div><dd data-count>${esc(statsRow?.published ?? 0)}</dd><dt>${esc(s(lang, "statPub"))}</dt></div>
    <div><dd>${esc(statsRow?.draft ?? 0)}</dd><dt>${esc(s(lang, "statReview"))}</dt></div>
    <div><dd data-count>${esc(statsRow?.relations_draft ?? 0)}</dd><dt>${esc(s(lang, "statRel"))}</dt></div>
    <div><dd data-count>${esc(statsRow?.statements ?? 0)}</dd><dt>${esc(s(lang, "statStmt"))}</dt></div>
  </dl>`;

  const gateNotes = gateRows.filter((g) => g.row).slice(0, 2).map((g) => ({
    href: `/preview/c/${String(g.row!.public_id)}${langSuffix}`,
    label: String(g.row!.ar ?? g.row!.public_id),
    meta: String(g.row!.public_id)
  }));

  const heroWide = `<section class="pv-hero" aria-labelledby="pv-hero-title">
    <div class="pv-hero-grid">
      <div class="pv-hero-text">
        <p class="pv-eyebrow">${esc(s(lang, "catalogueEyebrow"))}</p>
        <h1 id="pv-hero-title">${esc(s(lang, "tagline"))}</h1>
        <p class="pv-dek">${esc(s(lang, "heroText"))}</p>
        <p class="pv-hero-cta"><a class="pv-btn" href="#pv-desk-title">${esc(s(lang, "deskTitle"))}</a></p>
      </div>
      ${coastPlate(lang, gateNotes)}
    </div>
    <aside class="pv-warraq-note" id="pv-welcome" hidden>
      <div class="pv-warraq-fig">${warraqSvg()}</div>
      <div>
        <p class="pv-warraq-cap">${esc(s(lang, "warraqCaption"))}</p>
        <h2>${esc(s(lang, "welcomeTitle"))}</h2>
        <p>${esc(s(lang, "welcomeText"))}</p>
        <button type="button" class="pv-btn-ghost" id="pv-welcome-close">${esc(s(lang, "close"))}</button>
      </div>
    </aside>
    ${statsStrip}
  </section>`;

  const featuredHtml = featured ? `<section class="pv-featured" aria-labelledby="pv-feat-title">
    <p class="pv-kicker">${esc(s(lang, "featured"))}</p>
    <h2 id="pv-feat-title">${esc(title(featured))} ${stateBadge(lang, String(featured.lifecycle_state))}</h2>
    <p class="pv-trilingual" lang="en" dir="ltr">${esc(featured.en ?? "")} · <span lang="fr">${esc(featured.fr ?? "")}</span></p>
    ${featured.def_ar ? `<p class="pv-cat-lede">${esc(featured.def_ar)}</p>` : ""}
    <p><a class="pv-btn" href="/preview/c/${esc(featured.public_id)}${langSuffix}">${esc(s(lang, "openConcept"))} · ${esc(featured.public_id)}</a>
    <span class="pv-meta">${esc(featured.rel_count ?? 0)} ${esc(s(lang, "countsRelations"))}</span></p>
  </section>` : "";

  const gatesHtml = `<section aria-labelledby="pv-gates-title">
    <p class="pv-sec-label">${esc(s(lang, "gates"))}</p>
    <h2 id="pv-gates-title" class="pv-section-title">${esc(s(lang, "gates"))}</h2>
    <ul class="pv-hairlist">${gateRows.filter((g) => g.row).map((g) => `<li><a class="pv-row" href="/preview/c/${esc(g.row!.public_id)}${langSuffix}">
        <span class="pv-row-num">${esc(g.def.key.slice(0, 2).toUpperCase())}</span>
        <span class="pv-row-main"><span class="pv-row-name">${esc(g.def.label[lang])}</span>
        <span class="pv-row-desc">${esc(g.row!.ar ?? g.row!.public_id)}</span></span>
        <span class="pv-meta">${esc(g.row!.public_id)} · ${esc(g.row!.rel_count)} ${esc(s(lang, "countsRelations"))}</span>
      </a></li>`).join("")}</ul>
  </section>`;

  const productsHtml = `<section aria-labelledby="pv-prod-title">
    <p class="pv-sec-label">${esc(s(lang, "hallsTitle"))}</p>
    <h2 id="pv-prod-title" class="pv-section-title">${esc(s(lang, "products"))}</h2>
    <nav class="pv-index" aria-label="${esc(s(lang, "products"))}">
      ${PRODUCTS.map((p, i) => `<a class="pv-index-row" href="${p.href}${langSuffix}"><span class="pv-index-num">${String(i + 1).padStart(2, "0")}</span><span class="pv-index-main"><span class="pv-index-name">${esc(p[lang])}</span><span class="pv-index-desc">${esc(p.desc[lang])}</span></span><span class="pv-index-arrow" aria-hidden="true">←</span></a>`).join("")}
    </nav>
  </section>`;

  const mapHtml = mapNodes.length ? `<section class="pv-card" aria-labelledby="pv-map-title">
    <h2 id="pv-map-title" class="pv-section-title">${esc(s(lang, "mapTitle"))}</h2>
    <p class="pv-hint">${esc(s(lang, "mapText"))} (${esc(statsRow?.broader ?? 0)} ${esc(s(lang, "countsRelations"))} broader)</p>
    <svg class="pv-map" viewBox="0 0 800 360" role="img" aria-label="${esc(s(lang, "mapTitle"))}">
      ${mapNodes.map((n, i) => {
        const angle = (i / Math.max(mapNodes.length, 1)) * Math.PI * 2 - Math.PI / 2;
        const x = 400 + Math.cos(angle) * 270;
        const y = 180 + Math.sin(angle) * 118;
        return `<line x1="400" y1="180" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--accent)" stroke-width="1.4" opacity=".55" class="pv-map-edge"/>
        <a href="/preview/c/${esc(n.public_id)}${langSuffix}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="var(--surface-3)" stroke="var(--accent)" stroke-width="2" class="pv-map-node"/>
        <text x="${x.toFixed(1)}" y="${(y - 12).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="13">${esc(String(n[lang] ?? n.ar ?? n.public_id))}</text></a>`;
      }).join("")}
      <circle cx="400" cy="180" r="14" fill="var(--accent-fill)"/>
      <text x="400" y="168" text-anchor="middle" fill="var(--text)" font-size="14">${esc(featured ? title(featured) : "")}</text>
    </svg>
  </section>` : "";

  const latestHtml = `<section aria-labelledby="pv-latest-title">
    <p class="pv-sec-label">${esc(s(lang, "latest"))}</p>
    <h2 id="pv-latest-title" class="pv-section-title">${esc(s(lang, "latest"))}</h2>
    <ul class="pv-hairlist">${latest.map((c) => `<li><a class="pv-row" href="/preview/c/${esc(c.public_id)}${langSuffix}"><span class="pv-row-main"><span class="pv-row-name">${esc(title(c))}</span><span class="pv-row-desc" lang="en" dir="ltr">${esc(c.en ?? "")}</span></span><span class="pv-meta">${esc(c.public_id)}</span> ${stateBadge(lang, String(c.lifecycle_state))}</a></li>`).join("")}</ul>
  </section>`;

  const sourcesHtml = `<section aria-labelledby="pv-src-title">
    <p class="pv-sec-label">${esc(s(lang, "sourcesTitle"))}</p>
    <h2 id="pv-src-title" class="pv-section-title">${esc(s(lang, "sourcesTitle"))}</h2>
    <ul class="pv-source-list pv-hairlist">${sources.map((src) => `<li class="pv-source-card"><strong>${esc(src.title)}</strong> <span class="pv-meta">${esc(src.public_id)}${src.year ? " · " + esc(src.year) : ""} · ${esc(src.source_type)}</span> ${src.url ? `<a href="${esc(src.url)}" rel="noopener" target="_blank">${esc(String(src.url).replace(/^https?:\/\//, "").slice(0, 56))}</a>` : ""}</li>`).join("")}</ul>
  </section>`;

  const body = `<div class="pv-wrap pv-home">
    ${bgLayer()}
    ${heroWide}
    ${THREAD_HTML}
    ${desk}
    ${featuredHtml}
    ${gatesHtml}
    ${productsHtml}
    ${mapHtml}
    ${latestHtml}
    ${sourcesHtml}
  </div>`;

  const response = html(shell(lang, theme, s(lang, "heroTitle"), body), 200, headers);
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function previewSearchApi(env: Env, url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim();
  const langParam = url.searchParams.get("lang");
  const stateParam = url.searchParams.get("state");
  if (q.length < 2) {
    return new Response(JSON.stringify({ items: [], query: q }), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" }
    });
  }
  const norm = normalizeArabic(q).replace(/[%_]/g, "");
  const like = `%${norm}%`;
  const clauses = ["l.text_normalized LIKE ?"];
  const binds: unknown[] = [like];
  if (isLanguage(langParam)) { clauses.push("l.lang = ?"); binds.push(langParam); }
  if (stateParam === "published" || stateParam === "draft") { clauses.push("c.lifecycle_state = ?"); binds.push(stateParam); }

  const items = await all<Row>(env, `
    SELECT DISTINCT c.public_id, c.lifecycle_state,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred') AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'fr' AND label_type = 'preferred') AS fr,
      m.lang AS matched_lang, m.text AS matched_text, m.label_type AS matched_type
    FROM concepts c JOIN labels m ON m.concept_id = c.id
    WHERE m.text_normalized LIKE ? ${isLanguage(langParam) ? "AND m.lang = ?" : ""}
      ${stateParam === "published" || stateParam === "draft" ? "AND c.lifecycle_state = ?" : ""}
    ORDER BY (m.label_type = 'preferred') DESC, c.public_id LIMIT 12`,
    like, ...(isLanguage(langParam) ? [langParam] : []), ...(stateParam === "published" || stateParam === "draft" ? [stateParam] : []));

  return new Response(JSON.stringify({ query: q, items }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" }
  });
}

export async function previewConceptPage(request: Request, env: Env, url: URL, publicId: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const lang: Language = siteLanguage(request, url);
  const theme = siteTheme(request);
  const headers: Record<string, string> = {};
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;

  const concept = /^SAL-CON-[0-9]{6}$/.test(publicId)
    ? await one<Row>(env, `SELECT id, public_id, canonical_url, page_title, concept_class, lifecycle_state, scope, updated_at FROM concepts WHERE public_id = ?`, publicId)
    : null;

  if (!concept) {
    const body = `<div class="pv-wrap"><section class="pv-card pv-notfound">${warraqSvg("path")}<h1>${esc(s(lang, "notFound"))}</h1><p><a class="pv-btn" href="/preview/${lang === "ar" ? "" : "?lang=" + lang}">${esc(s(lang, "deskTitle"))}</a></p></section></div>`;
    const response = html(shell(lang, theme, s(lang, "notFound"), body), 404, headers);
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  const labels = await all<Row>(env, `SELECT lang, label_type, text FROM labels WHERE concept_id = ? ORDER BY lang, label_type, text`, concept.id);
  const statements = await all<Row>(env, `
    SELECT s.id, s.lang, s.statement_type, s.authorship_type, s.text, s.status
    FROM statements s WHERE s.concept_id = ?
    ORDER BY CASE s.lang WHEN 'ar' THEN 0 WHEN 'en' THEN 1 ELSE 2 END, s.statement_type, s.id`, concept.id);
  const editorial = await one<Row>(env, `SELECT terminological_status, translation_review_status, classification_review_status, source_release FROM concept_editorial_metadata WHERE concept_id = ?`, concept.id);
  const identifiers = await all<Row>(env, `SELECT scheme, identifier, external_key FROM concept_identifiers WHERE concept_id = ?`, concept.id);
  const relations = await all<Row>(env, `
    SELECT r.relation_type, r.status,
      CASE WHEN r.from_concept_id = ? THEN 'outgoing' ELSE 'incoming' END AS direction,
      other.public_id AS other_id, other.lifecycle_state AS other_state,
      (SELECT text FROM labels WHERE concept_id = other.id AND lang = 'ar' AND label_type = 'preferred') AS other_ar,
      (SELECT text FROM labels WHERE concept_id = other.id AND lang = 'en' AND label_type = 'preferred') AS other_en
    FROM relations r
    JOIN concepts other ON other.id = CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END
    WHERE r.from_concept_id = ? OR r.to_concept_id = ?
    ORDER BY r.relation_type, other.public_id LIMIT 200`, concept.id, concept.id, concept.id, concept.id);

  // Evidence footnotes: number sources in order of first appearance.
  const evidence = statements.length ? await all<Row>(env, `
    SELECT se.statement_id, se.locator, se.evidence_type, se.evidence_role,
      src.public_id AS src_id, src.title AS src_title, src.year AS src_year
    FROM statement_evidence se JOIN sources src ON src.id = se.source_id
    WHERE se.statement_id IN (${statements.map(() => "?").join(",")})
    ORDER BY se.id`, ...statements.map((st) => st.id)) : [];
  const footnoteIndex = new Map<string, number>();
  const footnotes: Row[] = [];
  for (const ev of evidence) {
    const key = String(ev.src_id);
    if (!footnoteIndex.has(key)) { footnoteIndex.set(key, footnotes.length + 1); footnotes.push(ev); }
  }
  const marksFor = (statementId: unknown) => evidence
    .filter((e) => String(e.statement_id) === String(statementId))
    .map((e) => footnoteIndex.get(String(e.src_id)))
    .filter(Boolean) as number[];

  const titleText = prefLabel(Number(concept.id), labels, lang) || prefLabel(Number(concept.id), labels, "ar") || String(concept.page_title);
  const byLang = (rows: Row[], field: string) => LANGS.filter((l) => rows.some((r) => r.lang === l)).map((l) => rows.filter((r) => r.lang === l));

  const labelsByLang = byLang(labels, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-lang-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}">
      <h3>${esc(l.toUpperCase())}</h3>
      <ul>${rows.map((r) => `<li><span class="pv-label-type">${esc(String(r.label_type) === "preferred" ? s(lang, "preferredLabel") : s(lang, "altLabel"))}</span> ${esc(r.text)}</li>`).join("")}</ul>
    </section>`;
  }).join("");

  const stmtsByLang = byLang(statements, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-lang-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}">
      <h3>${esc(l.toUpperCase())}</h3>
      ${rows.map((r) => `<p class="pv-statement">${esc(r.text)}
        <span class="pv-meta">${esc(r.statement_type)} · ${esc(r.authorship_type)} · ${esc(r.status)}</span>
        ${marksFor(r.id).map((n) => `<sup><a href="#fn-${n}" id="fnref-${n}-${esc(r.id)}">[${n}]</a></sup>`).join(" ")}
      </p>`).join("")}
    </section>`;
  }).join("");

  const relationsHtml = relations.length ? `<div class="pv-cat-rel">
    ${relationSketch(lang, titleText, relations.slice(0, 5).map((r) => ({ href: `/preview/c/${String(r.other_id)}${langSuffix}`, label: String(r[lang] === "ar" ? r.other_ar : r.other_en ?? r.other_ar ?? r.other_id), type: String(r.relation_type) })))}
    <ul class="pv-relations">
    ${relations.map((r) => `<li><span class="pv-rel-type pv-rel-${esc(r.relation_type)}">${esc(r.relation_type)}</span>
      <a href="/preview/c/${esc(r.other_id)}${langSuffix}">${esc(String(r[lang] === "ar" ? r.other_ar : r.other_en ?? r.other_ar ?? r.other_id))}</a>
      <span class="pv-meta">${esc(r.other_id)}</span> ${stateBadge(lang, String(r.other_state))}
      <span class="pv-meta">${esc(s(lang, "stateDraft"))}: ${esc(r.status)}</span></li>`).join("")}
    </ul>
  </div>` : `<p class="pv-hint">—</p>`;

  const footnotesHtml = footnotes.length ? `<ol class="pv-footnotes manuscript-margin">
    ${footnotes.map((f, i) => `<li id="fn-${i + 1}"><a href="#fnref-${i + 1}-${esc(statements[0]?.id ?? "")}">↑</a>
      <strong>${esc(f.src_title)}</strong> <span class="pv-meta">${esc(f.src_id)}${f.src_year ? " · " + esc(f.src_year) : ""} · ${esc(f.evidence_type)} · ${esc(f.evidence_role)}</span>
      ${f.locator ? `<span class="pv-locator">${esc(f.locator)}</span>` : ""}</li>`).join("")}
  </ol>` : "";

  const body = `<div class="pv-wrap pv-page-in pv-concept">
    <p class="pv-crumb"><a href="/preview/${lang === "ar" ? "" : "?lang=" + lang}">${esc(s(lang, "deskTitle"))}</a> / <span>${esc(concept.public_id)}</span></p>
    <header class="pv-concept-head">
      <h1>${esc(titleText)}</h1>
      <p class="pv-meta">${esc(concept.public_id)} · ${esc(concept.concept_class)} · ${esc(concept.scope)} · ${stateBadge(lang, String(concept.lifecycle_state))}</p>
      <p class="pv-trilingual">
        ${LANGS.map((l) => `<span lang="${l}">${esc(prefLabel(Number(concept.id), labels, l))}</span>`).filter((x) => !x.includes("></span>")).join(" · ")}
      </p>
    </header>

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "labels"))}</span><div class="pv-cat-val">${labelsByLang}</div></div>

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "definitions"))}</span><div class="pv-cat-val pv-cat-lede-wrap">${stmtsByLang}</div></div>

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "scopeRow"))}</span><div class="pv-cat-val"><p class="pv-cat-scope">${esc(concept.scope ?? "—")}</p>${editorial ? `<p class="pv-meta">${esc(s(lang, "maturity"))}: ${esc(editorial.terminological_status)} · ${esc(editorial.translation_review_status)} · ${esc(editorial.classification_review_status)}${editorial.source_release ? " · " + esc(editorial.source_release) : ""}</p>` : ""}</div></div>

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "relations"))} (${relations.length})</span><div class="pv-cat-val">${relationsHtml}</div></div>

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "sources"))} (${footnotes.length})</span><div class="pv-cat-val">
      <p class="pv-hint">${esc(s(lang, "citeBlock"))} · ${esc(concept.canonical_url ?? "")} · ${esc(concept.updated_at ?? "")}</p>
      ${footnotesHtml || `<p class="pv-hint">—</p>`}
    </div></div>

    ${identifiers.length ? `<div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "identifiers"))}</span><div class="pv-cat-val"><ul class="pv-ids">${identifiers.map((i) => `<li><code dir="ltr">${esc(i.external_key)}</code> <span class="pv-meta">${esc(i.scheme)}:${esc(i.identifier)}</span></li>`).join("")}</ul></div></div>` : ""}
  </div>`;

  const response = html(shell(lang, theme, `${titleText} — ${concept.public_id}`, body), 200, headers);
  return request.method === "HEAD" ? new Response(null, response) : response;
}
