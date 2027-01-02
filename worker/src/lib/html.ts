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
import { icon, shellPage } from "./shell";
import { conceptCitationPopoverHtml, resourceCitationPopoverHtml, trustBadgeHtml, type TrustState } from "./components";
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
  user?: { display_name: string; csrf_token?: string } | null;
  currentPath?: string;
  theme?: Theme;
  extraScripts?: string;
}

export { NAV_LINKS } from "./shell";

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
  return shellPage({
    title,
    description,
    canonical,
    robots,
    ogType,
    ogTitle,
    body: `    <div class="container pv-wrap pv-page-in" id="app">\n${body}\n    </div>`,
    extraHead,
    lang,
    dir,
    user,
    currentPath,
    theme,
    extraScripts,
    mode: "prod"
  });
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
  citationCopied: string;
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
    plain: "استشهاد نصي", apa: "APA (مبسّط)", copy: "نسخ", copied: "تم النسخ", citationCopied: "تم نسخ الاستشهاد. راجع الصيغة والبيانات قبل الإدراج النهائي.", copyFailed: "تعذّر النسخ",
    inArabic: "بالعربية", permalink: "الرابط الدائم", updated: "آخر تحديث", version: "معرّف النسخة",
    noDefinition: "لا يوجد تعريف بهذه اللغة بعد.", noVersion: "غير متاح", languageBar: "اللغات المتاحة",
    unavailableTitle: "هذا المفهوم غير متاح بهذه اللغة", openAvailable: "افتح النسخة المتاحة"
  },
  en: {
    dir: "ltr", home: "Home", alternativeLabels: "Alternative labels", definition: "Definition",
    scopeNote: "Scope note", extraNotes: "Additional notes", relations: "Relations", tags: "Tags",
    sources: "Sources", placement: "In the knowledge tree", primary: "Primary placement",
    cite: "Cite this concept", plain: "Plain citation", apa: "APA (short)", copy: "Copy",
    copied: "Copied", citationCopied: "Citation copied. Verify formatting and metadata before final submission.", copyFailed: "Copy failed", inArabic: "in Arabic", permalink: "Permanent link",
    updated: "Last updated", version: "Version identifier", noDefinition: "No definition in this language yet.",
    noVersion: "Not available", languageBar: "Available languages",
    unavailableTitle: "This concept is not available in this language", openAvailable: "Open an available version"
  },
  fr: {
    dir: "ltr", home: "Accueil", alternativeLabels: "Étiquettes alternatives", definition: "Définition",
    scopeNote: "Note de portée", extraNotes: "Notes complémentaires", relations: "Relations", tags: "Mots-clés",
    sources: "Sources", placement: "Dans l'arbre des connaissances", primary: "Emplacement principal",
    cite: "Citer ce concept", plain: "Citation simple", apa: "APA (abrégé)", copy: "Copier",
    copied: "Copié", citationCopied: "Citation copiée. Vérifiez le format et les métadonnées avant insertion finale.", copyFailed: "Échec de la copie", inArabic: "en arabe", permalink: "Lien permanent",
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
  workspace: { user: { display_name: string; csrf_token?: string } | null; favorited: boolean; collections: Array<{ id: number; name: string }> } = { user: null, favorited: false, collections: [] }, theme: Theme = "dark"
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
  const accessed = localizedDate(new Date().toISOString(), lang);
  const plainCitation =
    lang === "ar"
      ? `SAL Gate. ${title} (${concept.public_id}). متاح عبر الرابط الثابت: ${canonical} (تاريخ الوصول: ${accessed}).`
      : lang === "fr"
        ? `SAL Gate. ${title} (${concept.public_id}). Disponible via le lien permanent : ${canonical} (consulté le ${accessed}).`
        : `SAL Gate. ${title} (${concept.public_id}). Available at permalink: ${canonical} (accessed ${accessed}).`;
  const apaCitation = `${title}. (${year}). SAL Gate. ${canonical}`;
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

  // Linked tags (every tag of this concept) with links to their tag pages.
  // The earlier language-filtered chip block above is removed from here:
  // this single linked block is the concept page's tags section.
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
                `            <button class="copy-button" type="button" data-copy="${escapeHtml(text)}" data-copied="${escapeHtml(ui.citationCopied)}" data-failed="${escapeHtml(ui.copyFailed)}">${icon("i-copy")} ${escapeHtml(ui.copy)}</button>`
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
    `        <form class="ask-form" method="get" action="/assistant" role="search">
          <label class="field"><span>${escapeHtml(t(lang, "askQuestion"))}</span><textarea name="q" rows="3" maxlength="600" required></textarea></label>
          <button class="button-primary" type="submit">${escapeHtml(t(lang, "askAssistantShort"))}</button>
        </form>`
  );
  helpCol.push(`        </section>`);

  // ----- workspace (below the card, full width of the main column) -----
  const workspaceHtml: string[] = [];
  const conceptPath = `/c/${encodeURIComponent(concept.public_id)}${lang === "ar" ? "" : `?lang=${lang}`}`;
  const loginHref = `/login?next=${encodeURIComponent(conceptPath)}`;
  if (workspace.user) {
    const collectionOptions = workspace.collections
      .map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`)
      .join("");
    const wsLangQuery = lang === "ar" ? "" : `?lang=${lang}`;
    workspaceHtml.push(`      <section class="section workspace-actions" aria-label="${escapeHtml(t(lang, "workspaceArea"))}" data-workspace-concept="${escapeHtml(concept.public_id)}">`);
    workspaceHtml.push(`        <h2>${escapeHtml(t(lang, "workspaceHeading"))}</h2>`);
    workspaceHtml.push(
      `        <form class="inline-action" method="post" action="/api/workspace/favorites" data-workspace-form data-favorite-form>
          <input type="hidden" name="concept_public_id" value="${escapeHtml(concept.public_id)}">
          <button class="button-quiet" type="submit" data-save-button data-saved-label="${escapeHtml(t(lang, "savedFavorite"))}"${workspace.favorited ? " disabled" : ""}>${workspace.favorited ? escapeHtml(t(lang, "savedFavorite")) : escapeHtml(t(lang, "saveFavorite"))}</button>
        </form>`
    );
    workspaceHtml.push(
      `        <form class="account-form" method="post" action="/api/workspace/notes" data-workspace-form>
          <input type="hidden" name="concept_public_id" value="${escapeHtml(concept.public_id)}">
          <label class="field"><span>${escapeHtml(t(lang, "noteLabel"))}</span><textarea name="body" rows="3" maxlength="5000" required></textarea></label>
          <button class="button-quiet" type="submit">${escapeHtml(t(lang, "addNote"))}</button>
        </form>`
    );
    workspaceHtml.push(
      `        <form class="inline-action" method="post" action="/api/workspace/collections" data-collection-form data-concept="${escapeHtml(concept.public_id)}">
          <label class="field"><span>${escapeHtml(t(lang, "addToCollection"))}</span><select name="collection_id" data-collection-select${workspace.collections.length ? "" : " disabled"}><option value="">${escapeHtml(t(lang, "chooseCollection"))}</option>${collectionOptions}</select></label>
          <button class="button-quiet" type="submit" data-collection-submit${workspace.collections.length ? "" : " disabled"}>${escapeHtml(t(lang, "addToCollectionButton"))}</button>
        </form>
        <p class="muted" data-collection-empty${workspace.collections.length ? " hidden" : ""}><a href="/account${wsLangQuery}">${escapeHtml(t(lang, "noCollectionsForConcept"))}</a></p>`
    );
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
    workspaceHtml.push(`      <section class="section workspace-actions" aria-label="${escapeHtml(t(lang, "workspaceArea"))}" data-workspace-concept="${escapeHtml(concept.public_id)}">`);
    workspaceHtml.push(`        <h2>${escapeHtml(t(lang, "workspaceHeading"))}</h2>`);
    workspaceHtml.push(`        <p><a class="button-primary" href="${loginHref}" data-save-login>${escapeHtml(t(lang, "saveFavorite"))}</a></p>`);
    workspaceHtml.push(`        <p class="muted"><a href="${loginHref}">${escapeHtml(t(lang, "loginToSaveFavorite"))}</a></p>`);
    workspaceHtml.push(`        <h3>${escapeHtml(t(lang, "addTagHeading"))}</h3>`);
    workspaceHtml.push(`        <p class="muted"><a href="${loginHref}">${escapeHtml(t(lang, "tagLoginRequired"))}</a></p>`);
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
  entries: Array<{ public_id: string; updated_at: string; loc?: string; alternates?: Array<{ hreflang: string; href: string }> }>,
  origin: string, theme: Theme = "dark"
): string {
  void theme;
  const urls = entries
    .map((entry) => {
      const loc = escapeHtml(entry.loc ?? `${origin}/c/${entry.public_id}`);
      const lastmod = entry.updated_at ? entry.updated_at.slice(0, 10) : "";
      const links = entry.alternates?.map((a) => `    <xhtml:link rel="alternate" hreflang="${escapeHtml(a.hreflang)}" href="${escapeHtml(a.href)}"/>`).join("\n") ?? "";
      const inner = [
        `    <loc>${loc}</loc>`,
        lastmod ? `    <lastmod>${escapeHtml(lastmod)}</lastmod>` : "",
        links
      ].filter(Boolean).join("\n");
      return `  <url>\n${inner}\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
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
      reason?: string;
      concept_class?: string | null;
      sources?: Array<{ public_id: string; title: string }>;
    }>;
    suggestions: string[];
    error?: string;
    startTypes?: string[];
    startSources?: Array<{ public_id: string; title: string }>;
    typeFilter?: string | null;
    sourceFilter?: string | null;
    typeOptions?: string[];
    sourceOptions?: Array<{ public_id: string; title: string }>;
    totalBeforeFilter?: number;
    tag?: { slug: string; text: string } | null;
    tags?: Array<{ slug: string; text: string; lang: string }>;
    popular?: Array<{ public_id: string; canonical_url: string; page_title: string }>;
  },
  user: { display_name: string } | null = null,
  lang: Language = "ar", theme: Theme = "dark"
): string {
  const query = input.query;
  const isStart = !query.trim() && !input.error && !input.tag && !input.typeFilter && !input.sourceFilter;
  const reasonLabel = (reason: string | undefined): string => {
    switch (reason) {
      case "name": return t(lang, "searchMatchedName");
      case "alt": return t(lang, "searchMatchedAlt");
      case "definition": return t(lang, "searchMatchedDefinition");
      case "tag": return t(lang, "searchMatchedTag");
      case "relation": return t(lang, "searchMatchedRelation");
      case "source": return t(lang, "searchMatchedSource");
      case "code": return t(lang, "searchMatchedCode");
      case "close": return t(lang, "searchMatchedClose");
      default: return t(lang, "searchMatchedDefinition");
    }
  };
  const langParam = input.lang ? `&lang=${encodeURIComponent(input.lang)}` : "";
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, isStart ? "searchStartTitle" : "searchResultsCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, isStart ? "searchStartTitle" : "searchResultsTitle", { q: query }))}</h1>`);
  parts.push(
    `      <form class="search-form search-suggest-form" method="get" action="/search" role="search">
        <div class="search-box search-suggest-box">
          <input id="search-q" name="q" type="search" value="${escapeHtml(query)}" maxlength="120" placeholder="${escapeHtml(t(lang, "searchPlaceholder"))}" aria-label="${escapeHtml(t(lang, "searchWord"))}" autocomplete="off" aria-expanded="false" aria-controls="search-suggest-list" data-search-input />
          <ul id="search-suggest-list" class="search-suggest-list" role="listbox" aria-label="${escapeHtml(t(lang, "searchSuggestListLabel"))}" hidden></ul>
          <select name="lang" data-search-lang aria-label="${escapeHtml(t(lang, "searchLangLabel"))}">
            <option value=""${!input.lang ? " selected" : ""}>${escapeHtml(t(lang, "allLanguages"))}</option>
            <option value="ar"${input.lang === "ar" ? " selected" : ""}>العربية</option>
            <option value="en"${input.lang === "en" ? " selected" : ""}>English</option>
            <option value="fr"${input.lang === "fr" ? " selected" : ""}>Français</option>
          </select>
          <button type="submit">${escapeHtml(t(lang, "search"))}</button>
        </div>
      </form>`
  );
  const typeOptions = input.typeOptions ?? [];
  const sourceOptions = input.sourceOptions ?? [];
  if (!isStart) {
    if (typeOptions.length || sourceOptions.length) {
      const typeOpts = typeOptions.map((tp) => `<option value="${escapeHtml(tp)}"${input.typeFilter === tp ? " selected" : ""}>${escapeHtml(glossaryTypeLabel(lang, tp))}</option>`).join("");
      const srcOpts = sourceOptions.map((s) => `<option value="${escapeHtml(s.public_id)}"${input.sourceFilter === s.public_id ? " selected" : ""}>${escapeHtml(s.title)}</option>`).join("");
      parts.push(`      <form class="search-form search-filters-form" method="get" action="/search" role="search">
        <div class="search-box">
          <label class="field"><span>${escapeHtml(t(lang, "searchTypeFilter"))}</span>
            <select name="type" aria-label="${escapeHtml(t(lang, "searchTypeFilter"))}">
              <option value="">${escapeHtml(t(lang, "searchAllTypes"))}</option>
              ${typeOpts}
            </select>
          </label>
          <label class="field"><span>${escapeHtml(t(lang, "searchSourceFilter"))}</span>
            <select name="src" aria-label="${escapeHtml(t(lang, "searchSourceFilter"))}">
              <option value="">${escapeHtml(t(lang, "searchAllSources"))}</option>
              ${srcOpts}
            </select>
          </label>
          <input type="hidden" name="q" value="${escapeHtml(query)}">
          ${input.lang ? `<input type="hidden" name="lang" value="${escapeHtml(input.lang)}">` : ""}
          <button type="submit">${escapeHtml(t(lang, "apply"))}</button>
        </div>
      </form>`);
      if (input.typeFilter || input.sourceFilter) {
        const clearParams = new URLSearchParams();
        if (query) clearParams.set("q", query);
        if (input.lang) clearParams.set("lang", input.lang);
        const clearQs = clearParams.toString();
        parts.push(`      <p class="muted"><a href="/search${clearQs ? `?${escapeHtml(clearQs)}` : ""}">${escapeHtml(t(lang, "searchClearFilters"))}</a></p>`);
      }
    }
  }
  if (!isStart && input.tags && input.tags.length) {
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
  if (isStart) {
    const examples = lang === "en"
      ? ["cataloguing", "library", "archive", "classification"]
      : lang === "fr"
        ? ["catalogage", "bibliothèque", "archives", "classification"]
        : ["فهرسة", "مكتبة", "أرشيف", "تصنيف"];
    const exampleLinks = examples
      .map((word) => `<a class="search-example" href="/search?q=${encodeURIComponent(word)}&lang=${escapeHtml(lang)}">${escapeHtml(word)}</a>`)
      .join("");
    const popularHtml = (input.popular ?? []).length
      ? `<h2>${escapeHtml(t(lang, "searchStartPopular"))}</h2>
      <ul class="pv-results pv-list-reset search-start-popular">
${(input.popular ?? []).map((item) => `        <li class="pv-result-card"><a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a> <span class="badge">${escapeHtml(item.public_id)}</span></li>`).join("\n")}
      </ul>`
      : "";
    const typesHtml = (input.startTypes ?? []).length
      ? `<h2>${escapeHtml(t(lang, "searchStartTypes"))}</h2><div class="search-start-types">${(input.startTypes ?? []).map((tp) => `<a class="search-example" href="/search?type=${encodeURIComponent(tp)}&lang=${escapeHtml(lang)}">${escapeHtml(glossaryTypeLabel(lang, tp))}</a>`).join("")}</div>`
      : "";
    const sourcesHtml = (input.startSources ?? []).length
      ? `<h2>${escapeHtml(t(lang, "searchStartSources"))}</h2><div class="search-start-sources">${(input.startSources ?? []).map((s) => `<a class="search-example" href="/sources/${encodeURIComponent(s.public_id)}">${escapeHtml(s.title)}</a>`).join("")}</div>`
      : "";
    parts.push(`      <section class="search-start">
        <p class="search-start-intro">${escapeHtml(t(lang, "searchStartIntro"))}</p>
        <h2>${escapeHtml(t(lang, "searchStartExamples"))}</h2>
        <div class="search-example-list">${exampleLinks}</div>
        ${popularHtml}
        ${typesHtml}
        ${sourcesHtml}
      </section>`);
  } else if (input.error) {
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
    parts.push(`      <p class="muted search-results-count" role="status" aria-live="polite">${escapeHtml(t(lang, "resultsCount", { count: input.items.length }))}</p>`);
    if (!input.items.length) {
      parts.push(`      <div class="empty-box">${escapeHtml(t(lang, "noResults"))}</div>`);
    } else {
      parts.push(`      <ul class="pv-results pv-list-reset">`);
      for (const item of input.items) {
        const badge = item.exact ? "" : `<span class="badge">${escapeHtml(t(lang, "approximate"))}</span>`;
        const reason = ` <span class="badge search-match-reason" data-search-reason="${escapeHtml(item.reason ?? "definition")}">${escapeHtml(reasonLabel(item.reason))}</span>`;
        const typeBadge = item.concept_class ? ` <span class="badge search-type-badge">${escapeHtml(glossaryTypeLabel(lang, item.concept_class))}</span>` : "";
        const excerpt = item.excerpt ? `<p class="search-excerpt">${escapeHtml(item.excerpt)}</p>` : "";
        parts.push(`        <li class="pv-result-card"><a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a><span class="badge">${escapeHtml(item.public_id)}</span>${typeBadge}${reason}${badge}${excerpt}</li>`);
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
  const isStart = !input.query.trim();
  return document({
    title: `${t(lang, isStart ? "searchStartTitle" : "searchResultsTitle", { q: input.query })} — SAL Gate`,
    description: t(lang, "searchPageDesc"),
    canonical: isStart ? `${origin}/search` : `${origin}/search?q=${encodeURIComponent(input.query)}${langParam}`,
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

export interface TreeNodeRow {
  public_id: string;
  canonical_url: string;
  label: string;
  page_title: string;
  concept_class: string | null;
  relation_count: number;
  child_count: number;
  descendant_count: number;
  search_text: string;
  extra_children: number;
  children: TreeNodeRow[];
}

export interface TreeNodeEntry extends TreeNodeRow {}

function treeNodeHtml(lang: Language, node: TreeNodeRow, depth: number, focus: string): string {
  const isFocus = focus !== "" && node.public_id === focus;
  const hasKids = node.children.length > 0 || node.extra_children > 0;
  const expanded = depth < 2 ? "true" : "false";
  const ariaCurrent = isFocus ? ` aria-current="true"` : "";
  const currentMark = isFocus
    ? ` <span class="badge tree-current-word">${escapeHtml(t(lang, "treeCurrentWord"))}</span>`
    : "";
  const typeChip = node.concept_class
    ? `<span class="pv-latest-chip pv-latest-type tree-type">${escapeHtml(glossaryTypeLabel(lang, node.concept_class))}</span>`
    : "";
  const countText = `${node.child_count} ${escapeHtml(t(lang, "childrenWord"))} · ${node.descendant_count} ${escapeHtml(t(lang, "underWord"))}`;
  const toggle = hasKids
    ? `<button type="button" class="tree-toggle" data-tree-toggle data-tree-node="${escapeHtml(node.public_id)}" aria-expanded="${expanded}" aria-label="${escapeHtml(t(lang, expanded === "true" ? "treeCollapseWord" : "treeExpandWord"))}" aria-controls="tree-group-${escapeHtml(node.public_id)}">${expanded === "true" ? "▾" : "▸"}</button>`
    : `<span class="tree-spacer" aria-hidden="true"></span>`;
  const labelHtml = escapeHtml(node.label || node.page_title);
  const labelLink = `<a class="tree-label" href="/tree/${encodeURIComponent(node.public_id)}" data-tree-link="${escapeHtml(node.public_id)}">${labelHtml}</a>`;
  const relCount = `<span class="badge tree-rel-count">${node.relation_count} ${escapeHtml(t(lang, "glossaryRelationsWord"))}</span>`;
  const conceptLink = `<a class="tree-concept-link" href="${escapeHtml(node.canonical_url)}">${escapeHtml(t(lang, "conceptPageLink"))}</a>`;
  const card = isFocus
    ? `<div class="tree-card" data-tree-card="${escapeHtml(node.public_id)}"><strong>${labelHtml}</strong> <span class="badge">${escapeHtml(node.public_id)}</span>${typeChip} ${relCount} <a href="${escapeHtml(node.canonical_url)}">${escapeHtml(t(lang, "conceptPageLink"))}</a></div>`
    : "";
  const liParts: string[] = [];
  liParts.push(`<li class="tree-item${isFocus ? " is-current" : ""}" data-tree-item="${escapeHtml(node.public_id)}" data-search-text="${escapeHtml(node.search_text || node.public_id)}" id="tree-node-${escapeHtml(node.public_id)}" role="treeitem" aria-selected="${isFocus ? "true" : "false"}"${hasKids ? ` aria-expanded="${expanded}"` : ""}${ariaCurrent}>`);
  liParts.push(`<div class="tree-row">${toggle}${labelLink}<span class="badge">${escapeHtml(node.public_id)}</span>${currentMark}<span class="tree-meta">${typeChip}<span class="muted tree-count">${countText}</span>${relCount}${conceptLink}</span></div>`);
  if (isFocus) liParts.push(card);
  if (hasKids) {
    const groupHidden = depth < 2 ? "" : " hidden";
    liParts.push(`<ul class="tree-group" id="tree-group-${escapeHtml(node.public_id)}" role="group"${groupHidden}>`);
    for (const child of node.children) liParts.push(treeNodeHtml(lang, child, depth + 1, focus));
    if (node.extra_children > 0) {
      liParts.push(`<li class="tree-more-row"><button type="button" class="pv-btn-ghost tree-more" data-tree-more data-tree-node="${escapeHtml(node.public_id)}">${escapeHtml(t(lang, "treeShowMore", { count: node.extra_children }))}</button></li>`);
    }
    liParts.push(`</ul>`);
  }
  liParts.push(`</li>`);
  return liParts.join("\n");
}

export function renderTreeHomePage(
  origin: string,
  groups: { primary: TreeNodeEntry[]; lone: TreeNodeEntry[] },
  total: number,
  user: { display_name: string } | null = null,
  lang: Language = "ar",
  theme: Theme = "dark",
  focus = ""
): string {
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "treeCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "treeTitle"))}</h1>`);
  const rootCount = groups.primary.length + groups.lone.length;
  parts.push(`<p class="muted">${escapeHtml(t(lang, "treeDesc", { roots: rootCount, total }))}</p>`);
  if (!rootCount) {
    parts.push(emptyStateHtml(lang, "emptyTreePage"));
  } else {
    parts.push(
      `      <form class="pv-filters-form tree-search-form" method="get" action="/search" role="search" data-tree-search-form>
        <label for="tree-q">${escapeHtml(t(lang, "treeSearchLabel"))}</label>
        <input id="tree-q" name="q" type="search" value="" maxlength="120" placeholder="${escapeHtml(t(lang, "glossarySearchPlaceholder"))}" data-tree-search-input autocomplete="off" />
        <button type="submit">${escapeHtml(t(lang, "search"))}</button>
        <input type="hidden" name="lang" value="${escapeHtml(lang)}" />
      </form>`
    );
    parts.push(`      <p class="tree-toolbar"><button type="button" class="pv-btn-ghost" data-tree-expand-all>${escapeHtml(t(lang, "treeExpandAll"))}</button> <button type="button" class="pv-btn-ghost" data-tree-collapse-all>${escapeHtml(t(lang, "treeCollapseAll"))}</button> <span class="muted" data-tree-count role="status" aria-live="polite"></span></p>`);
    parts.push(`      <p class="muted tree-empty" data-tree-empty hidden>${escapeHtml(t(lang, "treeNoResults"))}</p>`);
    parts.push(`      <div class="tree-wrap" data-tree-wrap>`);
    if (groups.primary.length) {
      parts.push(`      <h2>${escapeHtml(t(lang, "rootsHeading"))}</h2>`);
      parts.push(`      <ul class="tree-list" role="tree" aria-label="${escapeHtml(t(lang, "treeTitle"))}" data-tree-root="primary">`);
      for (const root of groups.primary) parts.push(treeNodeHtml(lang, root, 0, focus));
      parts.push(`      </ul>`);
    }
    if (groups.lone.length) {
      parts.push(`      <h2>${escapeHtml(t(lang, "treeOtherRootsHeading"))}</h2>`);
      parts.push(`      <p class="muted">${escapeHtml(t(lang, "treeLoneRootNote"))}</p>`);
      parts.push(`      <ul class="tree-list" role="tree" aria-label="${escapeHtml(t(lang, "treeOtherRootsHeading"))}" data-tree-root="lone">`);
      for (const root of groups.lone) parts.push(treeNodeHtml(lang, root, 0, focus));
      parts.push(`      </ul>`);
    }
    parts.push(`      </div>`);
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
Disallow: /write/share/
Disallow: /en/write/share/
Disallow: /fr/write/share/

User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ClaudeBot
User-agent: PerplexityBot
User-agent: Google-Extended
User-agent: CCBot
Allow: /
Disallow: /admin/
Disallow: /write/share/
Disallow: /en/write/share/
Disallow: /fr/write/share/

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
  conceptClass?: string | null;
  excerpt?: string;
  relationCount?: number;
  updatedAt?: string | null;
  matchedAlt?: string | null;
  searchText?: string;
  trustState?: TrustState;
  sourceCount?: number;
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
  q?: string;
  type?: string;
  src?: string;
  tag?: string;
  tagLabel?: string;
  tags?: Array<{ slug: string; text: string; lang: string; count: number }>;
  sort?: string;
  types?: string[];
  sources?: Array<{ id: string; title: string; count: number }>;
  resultCount?: number;
  /** Issue #8: review state, thematic gate and display density. */
  review?: string;
  gate?: string;
  view?: string;
  gates?: Array<{ value: string; label: string }>;
}

function glossaryTypeLabel(lang: Language, value: unknown): string {
  const key = String(value ?? "").toLowerCase();
  const map: Record<string, Record<Language, string>> = {
    concept: { ar: "مفهوم", en: "Concept", fr: "Concept" },
    process: { ar: "عملية", en: "Process", fr: "Processus" },
    field: { ar: "مجال", en: "Field", fr: "Domaine" },
    discipline: { ar: "تخصص", en: "Discipline", fr: "Discipline" },
    standard: { ar: "معيار", en: "Standard", fr: "Norme" },
    tool: { ar: "أداة", en: "Tool", fr: "Outil" },
    method: { ar: "منهج", en: "Method", fr: "Méthode" },
    organization: { ar: "مؤسسة", en: "Organization", fr: "Organisation" }
  };
  return map[key]?.[lang] ?? (lang === "ar" ? "مفهوم" : String(value ?? ""));
}

export function renderGlossaryPage(origin: string, input: GlossaryPage, user: { display_name: string } | null = null, lang: Language = "ar", theme: Theme = "dark"): string {
  const q = input.q ?? "";
  const type = input.type ?? "";
  const src = input.src ?? "";
  const sort = input.sort ?? "alpha";
  const types = input.types ?? [];
  const sources = input.sources ?? [];
  const resultCount = input.resultCount ?? input.entries.length;
  const review = input.review ?? "";
  const gate = input.gate ?? "";
  const compact = input.view === "compact";
  const gates = input.gates ?? [];
  const buildQuery = (targetPage: number, overrides: Record<string, string> = {}) => {
    const params = new URLSearchParams();
    const val = (k: string, cur: string): string => (k in overrides ? overrides[k] ?? "" : cur);
    if (val("q", q)) params.set("q", val("q", q));
    if (val("type", type)) params.set("type", val("type", type));
    if (val("src", src)) params.set("src", val("src", src));
    if (val("tag", input.tag ?? "")) params.set("tag", val("tag", input.tag ?? ""));
    if (val("review", review)) params.set("review", val("review", review));
    if (val("gate", gate)) params.set("gate", val("gate", gate));
    if (val("sort", sort) && val("sort", sort) !== "alpha") params.set("sort", val("sort", sort));
    if (input.filterLang) params.set("lang", input.filterLang);
    if (val("letter", input.letter)) params.set("letter", val("letter", input.letter));
    if (val("view", compact ? "compact" : "") && val("view", compact ? "compact" : "") === "compact") params.set("view", "compact");
    if (targetPage > 1) params.set("page", String(targetPage));
    const query = params.toString();
    return `/glossary${query ? `?${query}` : ""}`;
  };
  const pager = (page: number) => buildQuery(page);
  const hasFilters = Boolean(q || type || src || input.tag || input.letter || review || gate || compact);

  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "glossaryCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "glossaryTitle"))}</h1>`);
  parts.push(
    `      <p class="muted">${escapeHtml(t(lang, "glossaryDesc", { total: input.total }))}${input.filterLang ? escapeHtml(t(lang, "glossaryDescFiltered", { lang: LANGUAGE_NAMES[input.filterLang] })) : ""}</p>`
  );

  // In-page search: with JS it filters the displayed cards only; without JS
  // the same form goes to /search (progressive enhancement, see preview.js).
  parts.push(
    `      <form class="pv-filters-form glossary-search-form" method="get" action="/search" role="search" data-glossary-search-form>
        <label for="glossary-q">${escapeHtml(t(lang, "glossarySearchLabel"))}</label>
        <input id="glossary-q" name="q" type="search" value="${escapeHtml(q)}" maxlength="120" placeholder="${escapeHtml(t(lang, "glossarySearchPlaceholder"))}" data-glossary-search-input autocomplete="off" />
        <button type="submit">${escapeHtml(t(lang, "search"))}</button>
        <input type="hidden" name="lang" value="${escapeHtml(lang)}" data-glossary-lang />
      </form>`
  );

  // Filters + sort: a plain GET form to /glossary (shareable URL state).
  // On mobile this panel sits behind the "Filter" toggle (CSS/JS).
  const typeOptions = types.map((tp) => `<option value="${escapeHtml(tp)}"${type === tp ? " selected" : ""}>${escapeHtml(glossaryTypeLabel(lang, tp))}</option>`).join("");
  const sourceOptions = sources.map((so) => `<option value="${escapeHtml(so.id)}"${src === so.id ? " selected" : ""}>${escapeHtml(so.title)} (${so.count})</option>`).join("");
  const tagOptions = (input.tags ?? []).map((tg) => `<option value="${escapeHtml(tg.slug)}"${(input.tag ?? "") === tg.slug ? " selected" : ""}>${escapeHtml(tg.text)} (${tg.count})</option>`).join("");
  const activeTagBadge = input.tag ? ` <span class="badge">${escapeHtml(t(lang, "tagsTitle"))}: ${escapeHtml(input.tagLabel ?? decodeURIComponent(input.tag))}</span>` : "";
  const gateOptions = gates.map((g) => `<option value="${escapeHtml(g.value)}"${gate === g.value ? " selected" : ""}>${escapeHtml(g.label)}</option>`).join("");
  parts.push(
    `      <button type="button" class="pv-btn-ghost glossary-filter-toggle" data-glossary-filter-toggle aria-expanded="false" aria-controls="glossary-filters">${escapeHtml(t(lang, "glossaryFiltersToggle"))}</button>
      <form class="pv-filters-form glossary-filters-form" id="glossary-filters" method="get" action="/glossary" role="search" aria-label="${escapeHtml(t(lang, "glossaryFiltersToggle"))}" data-glossary-filters-form>
        <div class="glossary-filters-head"><strong>${escapeHtml(t(lang, "glossaryFiltersToggle"))}</strong><button type="button" class="pv-btn-ghost glossary-filters-close" data-glossary-filter-close aria-label="${escapeHtml(t(lang, "glossaryFiltersClose"))}">×</button></div>
        <input type="hidden" name="q" value="${escapeHtml(q)}" />
        <label for="glossary-type">${escapeHtml(t(lang, "glossaryFilterType"))}</label>
        <select id="glossary-type" name="type">
          <option value=""${!type ? " selected" : ""}>${escapeHtml(t(lang, "glossaryAllTypes"))}</option>
          ${typeOptions}
        </select>
        <label for="glossary-src">${escapeHtml(t(lang, "glossaryFilterSource"))}</label>
        <select id="glossary-src" name="src">
          <option value=""${!src ? " selected" : ""}>${escapeHtml(t(lang, "glossaryAllSources"))}</option>
          ${sourceOptions}
        </select>
        <label for="glossary-tag">${escapeHtml(t(lang, "tagsTitle"))}</label>
        <select id="glossary-tag" name="tag" data-glossary-tag>
          <option value=""${!input.tag ? " selected" : ""}>${escapeHtml(t(lang, "tagsKindAll"))}</option>
          ${tagOptions}
        </select>${activeTagBadge}
        <label for="glossary-lang-select">${escapeHtml(t(lang, "glossaryFilterLang"))}</label>
        <select id="glossary-lang-select" name="lang">
          <option value=""${!input.filterLang ? " selected" : ""}>${escapeHtml(t(lang, "arabicAll"))}</option>
          <option value="ar"${input.filterLang === "ar" ? " selected" : ""}>العربية</option>
          <option value="en"${input.filterLang === "en" ? " selected" : ""}>English</option>
          <option value="fr"${input.filterLang === "fr" ? " selected" : ""}>Français</option>
        </select>
        <label for="glossary-review">${escapeHtml(t(lang, "glossaryFilterReview"))}</label>
        <select id="glossary-review" name="review">
          <option value=""${!review ? " selected" : ""}>${escapeHtml(t(lang, "glossaryAllReviews"))}</option>
          <option value="verified"${review === "verified" ? " selected" : ""}>${escapeHtml(t(lang, "glossaryReviewVerified"))}</option>
          <option value="needs_evidence"${review === "needs_evidence" ? " selected" : ""}>${escapeHtml(t(lang, "glossaryReviewNeedsEvidence"))}</option>
          <option value="unverified"${review === "unverified" ? " selected" : ""}>${escapeHtml(t(lang, "glossaryReviewUnverified"))}</option>
          <option value="excluded"${review === "excluded" ? " selected" : ""}>${escapeHtml(t(lang, "glossaryReviewExcluded"))}</option>
        </select>
        <label for="glossary-gate">${escapeHtml(t(lang, "glossaryFilterGate"))}</label>
        <select id="glossary-gate" name="gate">
          <option value=""${!gate ? " selected" : ""}>${escapeHtml(t(lang, "glossaryAllGates"))}</option>
          ${gateOptions}
        </select>
        <label for="glossary-sort">${escapeHtml(t(lang, "glossarySort"))}</label>
        <select id="glossary-sort" name="sort">
          <option value="alpha"${sort === "alpha" ? " selected" : ""}>${escapeHtml(t(lang, "glossarySortAlpha"))}</option>
          <option value="newest"${sort === "newest" ? " selected" : ""}>${escapeHtml(t(lang, "glossarySortNewest"))}</option>
          <option value="relations"${sort === "relations" ? " selected" : ""}>${escapeHtml(t(lang, "glossarySortRelations"))}</option>
        </select>
        ${input.letter ? `<input type="hidden" name="letter" value="${escapeHtml(input.letter)}" />` : ""}
        ${compact ? `<input type="hidden" name="view" value="compact" />` : ""}
        <button type="submit">${escapeHtml(t(lang, "apply"))}</button>
        ${hasFilters ? `<a href="/glossary">${escapeHtml(t(lang, "glossaryClearFilters"))}</a>` : ""}
      </form>`
  );

  // Letter strip: first letter (after normalization) of every entry's display label.
  if (input.letters.length) {
    const current = input.letter || null;
    const stripLinks = input.letters
      .map((letter) => {
        const href = buildQuery(1, { letter });
        const label = escapeHtml(letter);
        const count = input.counts[letter];
        const badge = count !== undefined ? ` <span class="badge">${count}</span>` : "";
        const letterLabel = escapeHtml(t(lang, "glossaryLetterLink", { letter }));
        const inner = current === letter
          ? `<strong aria-current="true" aria-label="${letterLabel}">${label}</strong>${badge}`
          : `<a href="${escapeHtml(href)}" aria-label="${letterLabel}">${label}</a>${badge}`;
        return `<li data-letter="${escapeHtml(letter)}">${inner}</li>`;
      })
      .join("");
    parts.push(
      `      <nav class="letter-strip" aria-label="${escapeHtml(t(lang, "letterStripLabel"))}"><ul class="letter-list">${stripLinks}` +
        (current ? `<li><a href="${escapeHtml(buildQuery(1, { letter: "" }))}">${escapeHtml(t(lang, "allLetters"))}</a></li>` : "") +
        `</ul></nav>`
    );
  }

  parts.push(
    `      <div class="glossary-toolbar">
        <p class="muted glossary-results-count" role="status" aria-live="polite" data-glossary-count>${escapeHtml(t(lang, "glossaryResultsCount", { count: resultCount }))}</p>
        <nav class="glossary-view-toggle" aria-label="${escapeHtml(t(lang, "glossaryViewLabel"))}" data-glossary-view-toggle>
          <a href="${escapeHtml(buildQuery(input.page, { view: "detailed" }))}" aria-current="${compact ? "false" : "true"}" data-glossary-view-link="detailed">${escapeHtml(t(lang, "glossaryViewDetailed"))}</a>
          <a href="${escapeHtml(buildQuery(input.page, { view: "compact" }))}" aria-current="${compact ? "true" : "false"}" data-glossary-view-link="compact">${escapeHtml(t(lang, "glossaryViewCompact"))}</a>
        </nav>
      </div>`
  );
  parts.push(`      <h2>${escapeHtml(input.letter || t(lang, "allConcepts"))}</h2>`);
  if (!input.entries.length) {
    parts.push(`      <div class="empty-box empty-state" role="status" data-glossary-empty><strong>${escapeHtml(t(lang, "glossaryNoResults"))}</strong></div>`);
  } else {
    parts.push(`      <ul class="pv-latest-grid glossary-grid pv-list-reset ${compact ? "is-compact" : "is-detailed"}" data-glossary-results data-glossary-view="${compact ? "compact" : "detailed"}">`);
    for (const entry of input.entries) {
      const note = entry.lang !== "ar" && !input.filterLang && entry.lang !== lang ? ` <span class="badge lang-note" lang="${entry.lang}">${escapeHtml(LANGUAGE_NAMES[entry.lang])}</span>` : "";
      const altNote = entry.matchedAlt ? ` <span class="badge glossary-alt-note" data-glossary-alt>${escapeHtml(t(lang, "glossaryMatchedAlt", { label: entry.matchedAlt }))}</span>` : "";
      const excerpt = entry.excerpt ? ` <span class="pv-latest-alt glossary-excerpt">${escapeHtml(entry.excerpt)}</span>` : "";
      const relCount = entry.relationCount ?? 0;
      parts.push(
        `        <li data-glossary-card data-search-text="${escapeHtml(entry.searchText ?? entry.label)}"><a class="pv-latest-card glossary-card" href="${escapeHtml(entry.canonical_url)}" lang="${entry.lang}">
          <span class="pv-latest-name">${escapeHtml(entry.label)}</span>${note}${altNote}${excerpt}
          <span class="pv-latest-meta"><span class="pv-latest-chip pv-latest-type">${escapeHtml(glossaryTypeLabel(lang, entry.conceptClass))}</span><span class="pv-latest-id">${escapeHtml(entry.public_id)}</span><span class="badge glossary-rel-count">${relCount} ${escapeHtml(t(lang, "glossaryRelationsWord"))}</span></span>
        </a><span class="pv-card-tools">${trustBadgeHtml(lang, { state: entry.trustState ?? "unverified", updatedAt: entry.updatedAt, sourceCount: entry.sourceCount ?? 0 })}${conceptCitationPopoverHtml({ lang, title: entry.label, id: entry.public_id, url: new URL(entry.canonical_url, origin).href, updatedAt: entry.updatedAt })}</span></li>`
      );
    }
    parts.push(`      </ul>`);
    parts.push(`      <div class="empty-box empty-state" role="status" data-glossary-empty hidden><strong>${escapeHtml(t(lang, "glossaryNoResults"))}</strong></div>`);
  }

  if (input.pages > 1) {
    const items: string[] = [];
    if (input.page > 1) items.push(`<a href="${escapeHtml(pager(input.page - 1))}">${escapeHtml(t(lang, "previous"))}</a>`);
    for (let n = 1; n <= input.pages; n += 1) {
      items.push(n === input.page ? `<strong aria-current="page">${n}</strong>` : `<a href="${escapeHtml(pager(n))}">${n}</a>`);
    }
    if (input.page < input.pages) items.push(`<a href="${escapeHtml(pager(input.page + 1))}">${escapeHtml(t(lang, "next"))}</a>`);
    parts.push(`      <nav class="pager" aria-label="${escapeHtml(t(lang, "pagerGlossaryLabel"))}">${items.join("<span class=\"pager-sep\" aria-hidden=\"true\"> · </span>")}<span class="glossary-page-of"> · ${escapeHtml(t(lang, "glossaryPageOf", { page: input.page, pages: input.pages }))}</span></nav>`);
  } else if (resultCount > 0) {
    parts.push(`      <p class="muted glossary-page-of">${escapeHtml(t(lang, "glossaryPageOf", { page: input.page, pages: input.pages }))}</p>`);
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

/** Localized label for a source_type code (fallback: the raw code). */
export function sourceTypeLabel(lang: Language, value: unknown): string {
  const key = String(value ?? "").toLowerCase();
  const map: Record<string, Record<Language, string>> = {
    book: { ar: "كتاب", en: "Book", fr: "Livre" },
    journal_article: { ar: "مقال دورية", en: "Journal article", fr: "Article de revue" },
    report: { ar: "تقرير", en: "Report", fr: "Rapport" },
    standard: { ar: "معيار", en: "Standard", fr: "Norme" },
    thesis: { ar: "رسالة جامعية", en: "Thesis", fr: "Thèse" },
    website: { ar: "موقع إلكتروني", en: "Website", fr: "Site web" },
    dataset: { ar: "بيانات", en: "Dataset", fr: "Jeu de données" },
    other: { ar: "أخرى", en: "Other", fr: "Autre" }
  };
  return map[key]?.[lang] ?? (lang === "ar" ? SOURCE_TYPE_AR[key] ?? String(value ?? "") : String(value ?? ""));
}

export interface SourceListEntry {
  public_id: string;
  title: string;
  author: string | null;
  publisher: string | null;
  year: number | null;
  source_type: string;
  concept_count: number;
  /** Languages of the citing concepts' labels that carry this source. */
  langs?: Language[];
  /** "partial" / "full" only when the source data actually says so. */
  completeness?: "partial" | "full" | null;
  search_text?: string;
}

export interface LibraryPageInput {
  sources: SourceListEntry[];
  total: number;
  resultCount: number;
  q: string;
  type: string;
  year: string;
  author: string;
  sort: string;
  page: number;
  pages: number;
  /** Option values present in the data (never empty filters). */
  types: string[];
  years: number[];
  authors: string[];
  langs: Language[];
  filterLang: Language | null;
  path?: "/sources" | "/library";
}

export function renderSourcesPage(origin: string, input: LibraryPageInput, user: { display_name: string } | null = null, lang: Language = "ar", theme: Theme = "dark"): string {
  const { q, type, year, author, sort, filterLang } = input;
  const buildQuery = (targetPage: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (type) params.set("type", type);
    if (year) params.set("year", year);
    if (author) params.set("author", author);
    if (filterLang) params.set("lang", filterLang);
    if (sort && sort !== "concepts") params.set("sort", sort);
    if (targetPage > 1) params.set("page", String(targetPage));
    const query = params.toString();
    return `/sources${query ? `?${query}` : ""}`;
  };
  const hasFilters = Boolean(type || year || author || filterLang);
  const authorOf = (s: SourceListEntry) => s.author || s.publisher || "";

  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "libraryCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "libraryTitle"))}</h1>`);
  parts.push(`<p class="muted">${escapeHtml(t(lang, "libraryDesc", { total: input.total }))}</p>`);

  if (!input.total) {
    parts.push(emptyStateHtml(lang, "emptySources2"));
  } else {
    // In-page search: with JS it filters the displayed cards only; without JS
    // the same form goes to /search in the current scope language.
    parts.push(
      `      <form class="pv-filters-form library-search-form" method="get" action="/search" role="search" data-library-search-form>
        <label for="library-q">${escapeHtml(t(lang, "librarySearchLabel"))}</label>
        <input id="library-q" name="q" type="search" value="${escapeHtml(q)}" maxlength="120" placeholder="${escapeHtml(t(lang, "librarySearchPlaceholder"))}" data-library-search-input autocomplete="off" />
        <button type="submit">${escapeHtml(t(lang, "search"))}</button>
        <input type="hidden" name="lang" value="${escapeHtml(lang)}" data-library-lang />
      </form>`
    );

    // Filters + sort: a plain GET form (all state in the URL). On mobile this
    // panel sits behind the "Filter" toggle, like the glossary.
    const typeOptions = input.types.map((tp) => `<option value="${escapeHtml(tp)}"${type === tp ? " selected" : ""}>${escapeHtml(sourceTypeLabel(lang, tp))}</option>`).join("");
    const yearOptions = input.years.map((y) => `<option value="${y}"${year === String(y) ? " selected" : ""}>${y}</option>`).join("");
    const authorOptions = input.authors.map((a) => `<option value="${escapeHtml(a)}"${author === a ? " selected" : ""}>${escapeHtml(a)}</option>`).join("");
    const langOptions = input.langs.map((l) => `<option value="${l}"${filterLang === l ? " selected" : ""}>${escapeHtml(LANGUAGE_NAMES[l])}</option>`).join("");
    parts.push(
      `      <button type="button" class="pv-btn-ghost library-filter-toggle" data-library-filter-toggle aria-expanded="false" aria-controls="library-filters">${escapeHtml(t(lang, "glossaryFiltersToggle"))}</button>
      <form class="pv-filters-form library-filters-form" id="library-filters" method="get" action="/sources" role="search" data-library-filters-form>
        <input type="hidden" name="q" value="${escapeHtml(q)}" />
        <label for="library-type">${escapeHtml(t(lang, "libraryFilterType"))}</label>
        <select id="library-type" name="type">
          <option value=""${!type ? " selected" : ""}>${escapeHtml(t(lang, "libraryAllTypes"))}</option>
          ${typeOptions}
        </select>
        <label for="library-year">${escapeHtml(t(lang, "libraryFilterYear"))}</label>
        <select id="library-year" name="year">
          <option value=""${!year ? " selected" : ""}>${escapeHtml(t(lang, "libraryAllYears"))}</option>
          ${yearOptions}
        </select>
        <label for="library-author">${escapeHtml(t(lang, "libraryFilterAuthor"))}</label>
        <select id="library-author" name="author">
          <option value=""${!author ? " selected" : ""}>${escapeHtml(t(lang, "libraryAllAuthors"))}</option>
          ${authorOptions}
        </select>
        <label for="library-lang-select">${escapeHtml(t(lang, "libraryFilterLang"))}</label>
        <select id="library-lang-select" name="lang">
          <option value=""${!filterLang ? " selected" : ""}>${escapeHtml(t(lang, "arabicAll"))}</option>
          ${langOptions}
        </select>
        <label for="library-sort">${escapeHtml(t(lang, "glossarySort"))}</label>
        <select id="library-sort" name="sort">
          <option value="concepts"${sort === "concepts" ? " selected" : ""}>${escapeHtml(t(lang, "librarySortConcepts"))}</option>
          <option value="alpha"${sort === "alpha" ? " selected" : ""}>${escapeHtml(t(lang, "glossarySortAlpha"))}</option>
          <option value="newest"${sort === "newest" ? " selected" : ""}>${escapeHtml(t(lang, "glossarySortNewest"))}</option>
        </select>
        <button type="submit">${escapeHtml(t(lang, "apply"))}</button>
        ${hasFilters || q ? `<a href="/sources">${escapeHtml(t(lang, "glossaryClearFilters"))}</a>` : ""}
      </form>`
    );

    parts.push(`      <p class="muted library-results-count" role="status" data-library-count>${escapeHtml(t(lang, "libraryResultsCount", { count: input.resultCount }))}</p>`);
    if (!input.sources.length) {
      parts.push(`      <div class="empty-box empty-state" role="status" data-library-empty><strong>${escapeHtml(t(lang, "libraryNoResults"))}</strong></div>`);
    } else {
      parts.push(`      <h2>${escapeHtml(t(lang, "allSources"))}</h2>`);
      parts.push(`      <ul class="pv-grid pv-list-reset library-grid" data-library-results>`);
      for (const source of input.sources) {
        const typeLabel = sourceTypeLabel(lang, source.source_type);
        const byline = authorOf(source);
        const meta = [
          escapeHtml(typeLabel),
          source.year ? escapeHtml(source.year) : null,
          byline ? escapeHtml(byline) : null
        ]
          .filter(Boolean)
          .join(" · ");
        const completeness = source.completeness === "partial"
          ? ` <span class="badge badge-soft library-partial-badge">${escapeHtml(t(lang, "partialSourceBadge"))}</span>`
          : source.completeness === "full"
            ? ` <span class="badge library-full-badge">${escapeHtml(t(lang, "fullSourceBadge"))}</span>`
            : "";
        const langBadges = (source.langs ?? [])
          .map((l) => ` <span class="badge library-lang-badge" lang="${l}">${escapeHtml(LANGUAGE_NAMES[l])}</span>`)
          .join("");
        const searchText = source.search_text ?? [source.title, source.author ?? "", source.publisher ?? "", source.public_id, typeLabel].join(" ");
        parts.push(
          `        <li class="pv-card library-card" data-library-card data-search-text="${escapeHtml(searchText)}"><strong><a href="/sources/${encodeURIComponent(source.public_id)}">${escapeHtml(source.title)}</a></strong> <span class="badge">${escapeHtml(source.public_id)}</span>${completeness}<span class="pv-meta">${meta}</span><span class="pv-meta">${langBadges ? `${escapeHtml(t(lang, "libraryFilterLang"))}:${langBadges}` : ""}</span><span class="pv-meta"><a class="library-count" href="/glossary?src=${encodeURIComponent(source.public_id)}">${source.concept_count} ${escapeHtml(t(lang, "conceptsWord"))}</a></span><span class="pv-card-tools">${resourceCitationPopoverHtml({ lang, title: source.title, author: source.author, publisher: source.publisher, year: source.year, sourceType: source.source_type, url: new URL(`/sources/${encodeURIComponent(source.public_id)}`, origin).href })}</span></li>`
        );
      }
      parts.push(`      </ul>`);
    }

    if (input.pages > 1) {
      const items: string[] = [];
      if (input.page > 1) items.push(`<a href="${escapeHtml(buildQuery(input.page - 1))}">${escapeHtml(t(lang, "previous"))}</a>`);
      items.push(`<span class="library-page-of">${escapeHtml(t(lang, "libraryPageOf", { page: input.page, pages: input.pages }))}</span>`);
      if (input.page < input.pages) items.push(`<a href="${escapeHtml(buildQuery(input.page + 1))}">${escapeHtml(t(lang, "next"))}</a>`);
      parts.push(`      <nav class="pager" aria-label="${escapeHtml(t(lang, "libraryPagerLabel"))}">${items.join("<span class=\"pager-sep\" aria-hidden=\"true\"> · </span>")}</nav>`);
    } else if (input.total) {
      parts.push(`      <p class="muted library-page-of">${escapeHtml(t(lang, "libraryPageOf", { page: input.page, pages: input.pages }))}</p>`);
    }
  }
  const currentPath = input.path === "/library" ? "/library" : "/sources";
  return document({
    title: `${t(lang, "libraryTitle")} — SAL Gate`,
    description: t(lang, "libraryDesc", { total: input.total }),
    canonical: `${origin}${currentPath}`,
    robots: "index, follow",
    ogType: "website",
    body: parts.join("\n"),
    user,
    lang,
    currentPath,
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
  concepts: Array<{ public_id: string; canonical_url: string; label: string; page_title: string; locators?: string[] }>;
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
  parts.push(`      <p class="muted source-citing-count">${source.concepts.length} ${escapeHtml(t(lang, "conceptsWord"))}</p>`);
  parts.push(`      <p class="pv-source-cite-row">${resourceCitationPopoverHtml({ lang, title: source.title, author: source.author, publisher: source.publisher, year: source.year, sourceType: source.source_type, identifier: source.identifier, url: new URL(`/sources/${encodeURIComponent(source.public_id)}`, origin).href })}</p>`);
  parts.push(`      <section class="pv-scrap pv-section-pad">`);
  parts.push(`        <h2>${escapeHtml(t(lang, "citingConcepts"))}</h2>`);
  if (!source.concepts.length) {
    parts.push(`        <p class="muted">${escapeHtml(t(lang, "noCitingConcepts"))}</p>`);
  } else {
    parts.push(`        <ul class="pv-grid pv-list-reset source-citations">`);
    for (const concept of source.concepts) {
      const locators = (concept.locators ?? []).filter(Boolean);
      const locatorHtml = locators.length
        ? ` <span class="pv-locator">${escapeHtml(t(lang, "citationPosition"))}: ${escapeHtml(locators.join(" · "))}</span>`
        : "";
      parts.push(`          <li><a href="${escapeHtml(concept.canonical_url)}">${escapeHtml(concept.label || concept.page_title)}</a> <span class="badge">${escapeHtml(concept.public_id)}</span>${locatorHtml}</li>`);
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
  translationReviewed: boolean;
  origin: "ai" | "human" | "mixed" | "unspecified";
  search_text?: string;
}

export function renderLinguaPage(
  origin: string,
  input: {
    rows: LinguaRow[];
    total: number;
    missingOnly: boolean;
    query: string;
    resultCount: number;
    page: number;
    pages: number;
    counts: { complete: number; incomplete: number };
    firstIncompleteUrl: string | null;
  },
  user: { display_name: string } | null = null,
  lang: Language = "ar", theme: Theme = "dark"
): string {
  const withLang = (path: string) => `${path}${path.includes("?") ? "&" : "?"}lang=${encodeURIComponent(lang)}`;
  const pager = (page: number) => {
    const params = new URLSearchParams();
    if (input.query) params.set("q", input.query);
    if (input.missingOnly) params.set("missing", "1");
    if (page > 1) params.set("page", String(page));
    const query = params.toString();
    return withLang(`/lingua${query ? `?${query}` : ""}`);
  };
  const originKey = (row: LinguaRow) => row.origin === "ai" ? "linguaOriginAi" : row.origin === "human" ? "linguaOriginHuman" : row.origin === "mixed" ? "linguaOriginMixed" : "linguaOriginUnspecified";
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "linguaCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "linguaH1"))}</h1>`);
  parts.push(
    `<p class="muted lingua-lead">${escapeHtml(t(lang, "linguaDesc", { complete: input.counts.complete, incomplete: input.counts.incomplete, total: input.total }))}</p>`
  );
  parts.push(`      <section class="pv-scrap pv-section-pad lingua-truth-panel" aria-labelledby="lingua-labels-heading">`);
  parts.push(`        <h2 id="lingua-labels-heading">${escapeHtml(t(lang, "linguaLabelsHeading"))}</h2>`);
  parts.push(`        <p class="muted lingua-truth-note">${escapeHtml(t(lang, "linguaLabelCoverageNote"))}</p>`);
  parts.push(`        <p class="pv-trust lingua-trust" role="group" aria-label="${escapeHtml(t(lang, "linguaLabelsHeading"))}"><span class="pv-trust-chip is-published">${escapeHtml(t(lang, "completeBadge"))}: ${input.counts.complete}</span><span class="pv-trust-chip is-unspecified">${escapeHtml(t(lang, "incompleteBadge"))}: ${input.counts.incomplete}</span></p>`);
  if (input.counts.incomplete > 0 && input.firstIncompleteUrl) {
    parts.push(`        <p><a class="pv-btn" href="${escapeHtml(input.firstIncompleteUrl)}">${escapeHtml(t(lang, "linguaMissingCta"))}</a></p>`);
  }
  parts.push(`      </section>`);
  parts.push(`      <section class="pv-scrap pv-section-pad lingua-truth-panel" aria-labelledby="lingua-review-heading">`);
  parts.push(`        <h2 id="lingua-review-heading">${escapeHtml(t(lang, "linguaReviewHeading"))}</h2>`);
  parts.push(`        <p class="muted lingua-truth-note">${escapeHtml(t(lang, "linguaReviewNote"))}</p>`);
  parts.push(`        <p class="pv-trust lingua-trust" role="group" aria-label="${escapeHtml(t(lang, "linguaReviewHeading"))}"><span class="pv-trust-chip is-notreviewed">${escapeHtml(t(lang, "linguaReviewChipNotReviewed"))}</span></p>`);
  parts.push(`      </section>`);
  parts.push(`      <section class="pv-scrap pv-section-pad">`);
  parts.push(`        <h2>${escapeHtml(t(lang, "viewHeading"))}</h2>`);
  parts.push(
    `        <form class="pv-filters-form lingua-search-form" method="get" action="/search" role="search" data-lingua-search-form>`
  );
  parts.push(`          <label for="lingua-q">${escapeHtml(t(lang, "linguaSearchLabel"))}</label>`);
  parts.push(`          <input id="lingua-q" name="q" type="search" value="${escapeHtml(input.query)}" maxlength="120" placeholder="${escapeHtml(t(lang, "linguaSearchPlaceholder"))}" data-lingua-search-input autocomplete="off" />`);
  parts.push(`          <button type="submit" class="pv-btn">${escapeHtml(t(lang, "linguaSearchSubmit"))}</button>`);
  parts.push(`          <input type="hidden" name="lang" value="${escapeHtml(lang)}" data-lingua-lang />`);
  parts.push(`        </form>`);
  parts.push(
    `        <p class="lingua-view-links"><a href="${escapeHtml(withLang("/lingua"))}"${!input.missingOnly ? ' aria-current="page"' : ""}>${escapeHtml(t(lang, "allConceptsLink"))}</a> · <a href="${escapeHtml(withLang("/lingua?missing=1"))}"${input.missingOnly ? ' aria-current="page"' : ""}>${escapeHtml(t(lang, "missingOnlyLink"))}</a></p>`
  );
  parts.push(`      </section>`);
  parts.push(`      <section class="pv-scrap pv-section-pad">`);
  parts.push(`        <h2>${escapeHtml(t(lang, "labelsTableHeading"))}</h2>`);
  parts.push(`        <p class="muted lingua-results-count" role="status" data-lingua-count>${escapeHtml(t(lang, "linguaResultsCount", { count: input.resultCount }))}</p>`);
  if (!input.rows.length) {
    parts.push(`        <div class="empty-box" role="status" data-lingua-empty><strong>${escapeHtml(t(lang, "linguaNoResults"))}</strong></div>`);
  } else {
    parts.push(`        <p class="muted lingua-mobile-hint">${escapeHtml(t(lang, "linguaMobileHint"))}</p>`);
    parts.push(`      <div class="pv-scrap lingua-table-scroll"><div class="pv-table-wrap"><table class="lingua-table">`);
    parts.push(`          <thead><tr><th scope="col">${escapeHtml(t(lang, "conceptColumn"))}</th><th scope="col" lang="ar">العربية</th><th scope="col" lang="en">English</th><th scope="col" lang="fr">Français</th><th scope="col">${escapeHtml(t(lang, "linguaLabelsHeading"))}</th><th scope="col">${escapeHtml(t(lang, "linguaReviewHeading"))}</th><th scope="col">${escapeHtml(t(lang, "linguaOriginHeading"))}</th></tr></thead>`);
    parts.push(`          <tbody>`);
    for (const row of input.rows) {
      const arCell = row.ar ? `<span lang="ar" dir="rtl">${escapeHtml(row.ar)}</span>` : `<span class="missing-label" lang="ar">${escapeHtml(t(lang, "missingAr"))}</span>`;
      const enCell = row.en ? `<span lang="en" dir="ltr">${escapeHtml(row.en)}</span>` : `<span class="missing-label">${escapeHtml(t(lang, "missingEn"))}</span>`;
      const frCell = row.fr ? `<span lang="fr" dir="ltr">${escapeHtml(row.fr)}</span>` : `<span class="missing-label">${escapeHtml(t(lang, "missingFr"))}</span>`;
      const titleLink = row.ar ? `<a href="${escapeHtml(row.canonical_url)}" lang="ar">${escapeHtml(row.ar)}</a>` : `<a href="${escapeHtml(row.canonical_url)}">${escapeHtml(row.public_id)}</a>`;
      const status = row.complete ? `<span class="badge">${escapeHtml(t(lang, "completeBadge"))}</span>` : `<span class="badge badge-missing">${escapeHtml(t(lang, "incompleteBadge"))}</span>`;
      const reviewChip = `<span class="pv-trust-chip ${row.translationReviewed ? "is-reviewed" : "is-notreviewed"}">${escapeHtml(t(lang, row.translationReviewed ? "linguaReviewChipReviewed" : "linguaReviewChipNotReviewed"))}</span>`;
      const originChip = `<span class="pv-trust-chip ${row.origin === "ai" ? "is-ai" : row.origin === "human" ? "is-human" : row.origin === "mixed" ? "is-mixed" : "is-unspecified"}">${escapeHtml(t(lang, originKey(row)))}</span>`;
      const searchText = row.search_text ?? [row.public_id, row.ar ?? "", row.en ?? "", row.fr ?? ""].join(" ");
      parts.push(`            <tr class="lingua-desktop-row" data-lingua-row data-search-text="${escapeHtml(searchText)}"><td>${titleLink} <span class="badge">${escapeHtml(row.public_id)}</span></td><td>${arCell}</td><td>${enCell}</td><td>${frCell}</td><td>${status}</td><td>${reviewChip}</td><td>${originChip}</td></tr>`);
      parts.push(`            <tr class="lingua-card-row" data-lingua-row data-search-text="${escapeHtml(searchText)}"><td><strong><a href="${escapeHtml(row.canonical_url)}">${escapeHtml(row.ar || row.public_id)}</a></strong> <span class="badge">${escapeHtml(row.public_id)}</span><span class="pv-meta">${escapeHtml(t(lang, "linguaLabelsHeading"))}: ${status} ${reviewChip} ${originChip}</span><span class="pv-meta"><span lang="ar">العربية: ${arCell}</span></span><span class="pv-meta"><span lang="en">English: ${enCell}</span></span><span class="pv-meta"><span lang="fr">Français: ${frCell}</span></span></td></tr>`);
    }
    parts.push(`          </tbody></table></div></div>`);
  }
  parts.push(`      </section>`);
  if (input.pages > 1) {
    const items: string[] = [];
    if (input.page > 1) items.push(`<a href="${escapeHtml(pager(input.page - 1))}">${escapeHtml(t(lang, "previous"))}</a>`);
    items.push(`<span class="lingua-page-of">${escapeHtml(t(lang, "linguaPageOf", { page: input.page, pages: input.pages }))}</span>`);
    if (input.page < input.pages) items.push(`<a href="${escapeHtml(pager(input.page + 1))}">${escapeHtml(t(lang, "next"))}</a>`);
    parts.push(`      <nav class="pager" aria-label="${escapeHtml(t(lang, "linguaPagerLabel"))}">${items.join("<span class=\"pager-sep\" aria-hidden=\"true\"> · </span>")}</nav>`);
  } else if (input.resultCount) {
    parts.push(`      <p class="muted lingua-page-of">${escapeHtml(t(lang, "linguaPageOf", { page: input.page, pages: input.pages }))}</p>`);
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
    { href: "/compass", title: keyOr("cardCompassTitle"), description: keyOr("cardCompassDesc"), badge: null, iconName: "i-compass", count: null, rel: "var(--rel-related)" },
    { href: "/assistant", title: keyOr("cardRagTitle"), description: keyOr("cardRagDesc"), badge: null, iconName: "i-sparkles", count: null, rel: "var(--rel-default)" }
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
  kind?: string;
}

export interface TagsPageInput {
  tags: TagListEntry[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
  q: string;
  kind: string;
  sort: string;
  resultCount: number;
}

export function tagKindLabel(lang: Language, kind: string | undefined): string {
  if (kind === "scope") return t(lang, "tagsKindScope");
  if (kind === "class") return t(lang, "tagsKindClass");
  return t(lang, "tagsKindFree");
}

export function renderTagsPage(
  origin: string,
  tagsOrInput: TagListEntry[] | TagsPageInput,
  user: { display_name: string } | null = null,
  lang: Language = "ar", theme: Theme = "dark"
): string {
  const input: TagsPageInput = Array.isArray(tagsOrInput)
    ? { tags: tagsOrInput, total: tagsOrInput.length, page: 1, pages: 1, perPage: tagsOrInput.length || 1, q: "", kind: "", sort: "alpha", resultCount: tagsOrInput.length }
    : tagsOrInput;
  const tags = input.tags;
  const kindLabel = (k: string | undefined) => escapeHtml(tagKindLabel(lang, k));
  const kindOptions = ["", "free", "scope", "class"]
    .map((k) => `<option value="${k}"${input.kind === k ? " selected" : ""}>${k ? kindLabel(k) : escapeHtml(t(lang, "tagsKindAll"))}</option>`)
    .join("");
  const sortOptions = ["alpha", "count"]
    .map((k) => `<option value="${k}"${input.sort === k ? " selected" : ""}>${escapeHtml(t(lang, k === "count" ? "tagsSortCount" : "tagsSortAlpha"))}</option>`)
    .join("");
  const tagsQuery = (targetPage: number, overrides: Record<string, string> = {}) => {
    const params = new URLSearchParams();
    const val = (k: string, cur: string): string => (k in overrides ? overrides[k] ?? "" : cur);
    if (val("q", input.q)) params.set("q", val("q", input.q));
    if (val("kind", input.kind)) params.set("kind", val("kind", input.kind));
    if (val("sort", input.sort) && val("sort", input.sort) !== "alpha") params.set("sort", val("sort", input.sort));
    if (targetPage > 1) params.set("page", String(targetPage));
    const query = params.toString();
    return `/tags${query ? `?${query}` : ""}`;
  };
  const parts: string[] = [];
  parts.push(`      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "tagsCrumb"))}</span></nav>`);
  parts.push(`      <h1>${escapeHtml(t(lang, "tagsTitle"))}</h1>`);
  parts.push(`      <p class="muted">${escapeHtml(t(lang, "tagsDesc"))}</p>`);
  parts.push(
    `      <form class="pv-filters-form" method="get" action="/tags" role="search" data-tags-filters-form>
        <label for="tags-q">${escapeHtml(t(lang, "tagsSearchLabel"))}</label>
        <input id="tags-q" name="q" type="search" value="${escapeHtml(input.q)}" maxlength="120" placeholder="${escapeHtml(t(lang, "tagsSearchPlaceholder"))}" data-tags-search-input autocomplete="off" />
        <label for="tags-kind">${escapeHtml(t(lang, "tagsKindLabel"))}</label>
        <select id="tags-kind" name="kind" data-tags-kind>${kindOptions}</select>
        <label for="tags-sort">${escapeHtml(t(lang, "tagsSortLabel"))}</label>
        <select id="tags-sort" name="sort" data-tags-sort>${sortOptions}</select>
        <button type="submit">${escapeHtml(t(lang, "search"))}</button>
      </form>`
  );
  parts.push(`      <p class="muted glossary-results-count" role="status" data-tags-count>${escapeHtml(t(lang, "tagsResultsCount", { count: input.resultCount }))}</p>`);
  if (!tags.length) {
    parts.push(`      <div class="empty-box empty-state" role="status"><strong>${escapeHtml(t(lang, "tagsNoResults"))}</strong></div>`);
  } else {
    parts.push(`      <ul class="pv-tags pv-list-reset" data-tags-results>`);
    for (const tag of tags) {
      const researchHref = `/research?q=${encodeURIComponent(tag.text)}&amp;tag=${encodeURIComponent(tag.slug)}${lang === "ar" ? "" : `&amp;lang=${lang}`}`;
      parts.push(
        `        <li data-tag-kind="${escapeHtml(tag.kind ?? "free")}"><a href="/tags/${escapeHtml(tag.slug)}" lang="${escapeHtml(tag.lang)}">${escapeHtml(tag.text)}</a> <span class="badge">${tag.conceptCount} ${escapeHtml(t(lang, "tagsConceptsWord"))}</span> <span class="badge badge-soft">${kindLabel(tag.kind)}</span> <a class="pv-research-link" href="${researchHref}" data-tag-research>${escapeHtml(t(lang, "researchTagLink"))}</a></li>`
      );
    }
    parts.push(`      </ul>`);
  }
  if (input.pages > 1) {
    const items: string[] = [];
    if (input.page > 1) items.push(`<a href="${escapeHtml(tagsQuery(input.page - 1))}">${escapeHtml(t(lang, "previous"))}</a>`);
    for (let n = 1; n <= input.pages; n += 1) {
      items.push(n === input.page ? `<strong aria-current="page">${n}</strong>` : `<a href="${escapeHtml(tagsQuery(n))}">${n}</a>`);
    }
    if (input.page < input.pages) items.push(`<a href="${escapeHtml(tagsQuery(input.page + 1))}">${escapeHtml(t(lang, "next"))}</a>`);
    parts.push(`      <nav class="pager" aria-label="${escapeHtml(t(lang, "pagerGlossaryLabel"))}">${items.join("<span class=\"pager-sep\" aria-hidden=\"true\"> · </span>")}<span class="glossary-page-of"> · ${escapeHtml(t(lang, "tagsPageOf", { page: input.page, pages: input.pages }))}</span></nav>`);
  } else if (input.resultCount > 0) {
    parts.push(`      <p class="muted glossary-page-of">${escapeHtml(t(lang, "tagsPageOf", { page: input.page, pages: input.pages }))}</p>`);
  }
  parts.push(`      <p class="muted">${escapeHtml(t(lang, "tagsReseedNote"))}</p>`);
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
  lang?: string;
  excerpt?: string;
  conceptClass?: string | null;
  relationCount?: number;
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
  parts.push(`      <p class="muted"><span class="badge badge-soft">${escapeHtml(tagKindLabel(lang, tag.kind))}</span> <span class="badge">${concepts.length} ${escapeHtml(t(lang, "tagsConceptsWord"))}</span></p>`);
  const tagResearchHref = `/research?q=${encodeURIComponent(tag.text)}&amp;tag=${encodeURIComponent(tag.slug)}${lang === "ar" ? "" : `&amp;lang=${lang}`}`;
  parts.push(`      <p class="pv-research-cta"><a class="pv-btn" href="${tagResearchHref}" data-tag-research>${escapeHtml(t(lang, "researchTagLink"))} ←</a></p>`);
  parts.push(`      <section class="pv-scrap pv-section-pad">`);
  parts.push(`        <h2>${escapeHtml(t(lang, "tagConceptsHeading"))}</h2>`);
  if (!concepts.length) {
    parts.push(`        <p class="muted">${escapeHtml(t(lang, "noTagConcepts"))}</p>`);
  } else {
    parts.push(`        <ul class="pv-latest-grid glossary-grid pv-list-reset" data-glossary-results>`);
    for (const concept of concepts) {
      const excerpt = concept.excerpt ? ` <span class="pv-latest-alt glossary-excerpt">${escapeHtml(concept.excerpt)}</span>` : "";
      const typeBadge = concept.conceptClass ? `<span class="pv-latest-chip pv-latest-type">${escapeHtml(concept.conceptClass)}</span>` : "";
      const relCount = concept.relationCount ? `<span class="badge glossary-rel-count">${concept.relationCount} ${escapeHtml(t(lang, "glossaryRelationsWord"))}</span>` : "";
      parts.push(
        `          <li data-glossary-card><a class="pv-latest-card glossary-card" href="${escapeHtml(concept.canonical_url)}"${concept.lang ? ` lang="${escapeHtml(concept.lang)}"` : ""}><span class="pv-latest-name">${escapeHtml(concept.label || concept.page_title)}</span>${excerpt}<span class="pv-latest-meta">${typeBadge}<span class="pv-latest-id">${escapeHtml(concept.public_id)}</span>${relCount}</span></a></li>`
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
  trust_state?: string;
  trust_label?: string;
}

export interface RagPageResult {
  status: "generated" | "fallback" | "no_evidence" | "invalid";
  answer: string | null;
  sources: RagPageSource[];
  error?: string;
  warning?: string | null;
}

function ragSourcesHtml(sources: RagPageSource[], lang: Language = "ar"): string {
  if (!sources.length) return "";
  const items = sources.map((s) => {
    const dir = s.lang === "ar" ? "rtl" : "ltr";
    const trust = s.trust_label ? ` <span class="badge" data-trust-state="${escapeHtml(s.trust_state ?? "unverified")}">${escapeHtml(s.trust_label)}</span>` : "";
    return `        <li class="rag-source"><span class="badge">[${s.n}]</span> <a href="${escapeHtml(s.canonical_url)}">${escapeHtml(s.title)}</a> <span class="badge">${escapeHtml(s.public_id)}</span> <span class="muted">${escapeHtml(s.kind)}</span>${trust}<p lang="${escapeHtml(s.lang)}" dir="${dir}">${escapeHtml(s.text)}</p></li>`;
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
    `      <form class="search-form" method="post" action="/assistant" role="search">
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
    const documentedBadge = lang === "en" ? "<span class=\"pv-result-kind is-doc\">Trust states by passage</span>" : lang === "fr" ? "<span class=\"pv-result-kind is-doc\">États de confiance par passage</span>" : "<span class=\"pv-result-kind is-doc\">حالة الثقة لكل مقطع</span>";
    parts.push(`      <section class="pv-scrap pv-section-pad" aria-live="polite">
        <h2>${escapeHtml(t(lang, "answerHeading"))} ${assistantBadge}</h2>
        ${result.warning ? `<p class="pv-chat-warning" role="note">${escapeHtml(result.warning)}</p>` : ""}
        <p class="rag-answer">${escapeHtml(result.answer)}</p>
      </section>`);
    parts.push(ragSourcesHtml(result.sources, lang).replace(/<h2>([^<]*)<\/h2>/, `<h2>$1 ${documentedBadge}</h2>`));
  } else if (result?.status === "fallback") {
    // Free quota ended or model unavailable: show the retrieved passages and
    // their sources directly, without an error box or an outage message.
    parts.push(`      <section class="pv-scrap pv-section-pad" aria-live="polite">
        <h2>${escapeHtml(t(lang, "ragFallbackNotice"))}</h2>
        <p class="muted">${escapeHtml(t(lang, "ragFallbackNoticeText"))}</p>
      </section>`);
    parts.push(ragSourcesHtml(result.sources, lang));
  }

  return document({
    title: `${t(lang, "ragCrumb")} — SAL Gate`,
    description: t(lang, "ragPageDesc"),
    canonical: `${origin}/assistant`,
    robots: "noindex, follow",
    ogType: "website",
    body: parts.join("\n"),
    user: input.user ?? null,
    lang,
    currentPath: "/assistant",
    theme,
  });
}
