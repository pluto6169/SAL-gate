// Shared P1 presentation components: TrustBadge (#4) and CitationPopover (#5).
// Pure HTML strings; preview.js wires keyboard, Esc, outside-click and copy.

import {
  buildPopoverCitations,
  buildResourcePopoverCitations,
  type CitationInput,
  type ResourceCitationInput
} from "./citation.ts";

export type UiLang = "ar" | "en" | "fr";

export type TrustState = "verified" | "draft_ai" | "partial_review";

export function escAttr(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => {
    switch (c) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case "\"": return "&quot;";
      default: return "&#39;";
    }
  });
}

export interface TrustMeta {
  state: TrustState;
  updatedAt?: string | null;
  sourceCount?: number;
}

/** Derive one of the three badge states from statement authorship + review. */
export function deriveTrustState(
  statements: Array<{ authorship_type?: unknown; reviewed_at?: unknown; reviewer_agent_type?: unknown }>
): TrustState {
  const ai = statements.some((r) => String(r.authorship_type) === "ai_draft");
  const human = statements.some((r) => String(r.authorship_type) && String(r.authorship_type) !== "ai_draft");
  const humanReviewed = statements.some(
    (r) => Boolean(r.reviewed_at) && String(r.reviewer_agent_type ?? "") === "person"
  );
  if (humanReviewed) return "verified";
  if (ai && !human) return "draft_ai";
  return "partial_review";
}

const TRUST_TEXT: Record<UiLang, Record<TrustState, { label: string; desc: string }>> = {
  ar: {
    verified: { label: "موثّق", desc: "مراجعة علمية معتمدة ومرتبطة بالمصادر." },
    draft_ai: { label: "مسودة آلية", desc: "مسودة آلية — بانتظار المراجعة العلمية البشرية." },
    partial_review: { label: "مراجعة جزئية", desc: "التعريف تحرير بشري أو مسودة آلية، والمراجعة العلمية غير مكتملة." }
  },
  en: {
    verified: { label: "Verified", desc: "Scholarly reviewed and linked to sources." },
    draft_ai: { label: "Automated draft", desc: "Automated draft — pending human scholarly review." },
    partial_review: { label: "Partial review", desc: "Human-edited or machine-draft definition; scientific review is not complete." }
  },
  fr: {
    verified: { label: "Vérifié", desc: "Révision scientifique validée et liée aux sources." },
    draft_ai: { label: "Brouillon automatisé", desc: "Brouillon automatisé — en attente de révision scientifique humaine." },
    partial_review: { label: "Relecture partielle", desc: "Définition éditée par un humain ou brouillon automatique ; relecture scientifique incomplète." }
  }
};

const TRUST_UI: Record<UiLang, {
  state: string; updated: string; sources: string; none: string; close: string; openHint: string;
}> = {
  ar: { state: "حالة الثقة", updated: "آخر تحديث", sources: "المصادر المرتبطة", none: "—", close: "إغلاق", openHint: "اعرض تفاصيل حالة الثقة" },
  en: { state: "Trust status", updated: "Last updated", sources: "Linked sources", none: "—", close: "Close", openHint: "Show trust status details" },
  fr: { state: "Statut de confiance", updated: "Dernière mise à jour", sources: "Sources liées", none: "—", close: "Fermer", openHint: "Afficher les détails du statut de confiance" }
};

let popSeq = 0;
function nextPopId(prefix: string): string {
  popSeq += 1;
  return `${prefix}-${popSeq}`;
}

function trustIcon(state: TrustState): string {
  const inner = state === "verified"
    ? `<path d="M5 12.5l4.2 4.2L19 7"/><circle cx="12" cy="12" r="9.2"/>`
    : state === "draft_ai"
      ? `<path d="M7 16.5l8.2-8.2 2.5 2.5L9.5 19H7z"/><path d="M14 5.5l1.2 2.3 2.3 1.2-2.3 1.2L14 12.5l-1.2-2.3L10.5 9l2.3-1.2z"/>`
      : `<circle cx="12" cy="12" r="9.2"/><path d="M12 2.8v18.4M12 12h9.2"/><path d="M12 2.8a9.2 9.2 0 0 1 0 18.4z" fill="currentColor" stroke="none"/>`;
  return `<svg class="pv-trust-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/** Badge + keyboard/RTL popover with review state, last update and source count. */
export function trustBadgeHtml(lang: UiLang, meta: TrustMeta): string {
  const copy = TRUST_TEXT[lang][meta.state];
  const ui = TRUST_UI[lang];
  const pid = nextPopId("pv-trust-pop");
  const updated = meta.updatedAt ? String(meta.updatedAt).slice(0, 10) : ui.none;
  const count = Number.isFinite(meta.sourceCount) ? String(meta.sourceCount) : ui.none;
  return `<span class="pv-trust-badge-wrap" data-trust-state="${escAttr(meta.state)}">
    <button type="button" class="pv-trust-badge is-${escAttr(meta.state)}" data-pv-trust-trigger aria-haspopup="dialog" aria-expanded="false" aria-controls="${pid}" aria-label="${escAttr(`${ui.openHint}: ${copy.label}`)}" title="${escAttr(copy.label)}">
      ${trustIcon(meta.state)}<span class="pv-trust-label">${escAttr(copy.label)}</span>
    </button>
    <span class="pv-pop pv-trust-pop" id="${pid}" role="dialog" aria-label="${escAttr(`${ui.state}: ${copy.label}`)}" hidden>
      <span class="pv-pop-head"><strong>${escAttr(copy.label)}</strong><button type="button" class="pv-pop-close" data-pv-pop-close aria-label="${escAttr(ui.close)}">×</button></span>
      <span class="pv-pop-row pv-pop-desc">${escAttr(copy.desc)}</span>
      <span class="pv-pop-row"><span class="pv-pop-key">${escAttr(ui.updated)}:</span> <span dir="ltr">${escAttr(updated)}</span></span>
      <span class="pv-pop-row"><span class="pv-pop-key">${escAttr(ui.sources)}:</span> <span>${escAttr(count)}</span></span>
    </span>
  </span>`;
}

const CITE_UI: Record<UiLang, { open: string; title: string; copy: string; copied: string; failed: string; close: string }> = {
  ar: { open: "استشهد", title: "نسخ الاستشهاد", copy: "انسخ", copied: "تم نسخ الاستشهاد. راجع الصيغة والبيانات قبل الإدراج النهائي.", failed: "انسخ يدويًا", close: "إغلاق" },
  en: { open: "Cite", title: "Copy citation", copy: "Copy", copied: "Citation copied. Verify formatting and metadata before final submission.", failed: "Copy manually", close: "Close" },
  fr: { open: "Citer", title: "Copier la citation", copy: "Copier", copied: "Citation copiée. Vérifiez le format et les métadonnées avant insertion finale.", failed: "Copier manuellement", close: "Fermer" }
};

function popRows(lang: UiLang, styles: Array<{ id: string; label: string; text: string }>, title: string): string {
  const ui = CITE_UI[lang];
  return styles.map((style) => `<span class="pv-cite-pop-row" data-cite-style="${escAttr(style.id)}">
      <span class="pv-cite-style">${escAttr(style.label)}</span>
      <span class="pv-cite-text" data-cite-text${style.id === "bibtex" ? ' dir="ltr"' : ""}>${escAttr(style.text)}</span>
      <button type="button" class="pv-btn-ghost pv-cite-copy" data-pv-cite-copy data-pv-copied="${escAttr(ui.copied)}" data-pv-failed="${escAttr(ui.failed)}">${escAttr(ui.copy)}</button>
    </span>`).join("");
}

function citationPopoverShell(lang: UiLang, title: string, rows: string): string {
  const ui = CITE_UI[lang];
  const pid = nextPopId("pv-cite-pop");
  return `<span class="pv-cite-pop-wrap">
    <button type="button" class="pv-btn-ghost pv-cite-open" data-pv-cite-open aria-haspopup="dialog" aria-expanded="false" aria-controls="${pid}" aria-label="${escAttr(`${ui.title}: ${title}`)}">${escAttr(ui.open)}</button>
    <span class="pv-pop pv-cite-pop" id="${pid}" role="dialog" aria-label="${escAttr(ui.title)}" hidden>
      <span class="pv-pop-head"><strong>${escAttr(ui.title)}</strong><button type="button" class="pv-pop-close" data-pv-pop-close aria-label="${escAttr(ui.close)}">×</button></span>
      ${rows}
    </span>
  </span>`;
}

export interface ConceptCiteSource {
  lang: UiLang;
  title: string;
  altTitle?: string;
  id: string;
  url: string;
  publishedAt?: string | null;
  updatedAt?: string | null;
  accessed?: string;
}

export function conceptCitationPopoverHtml(input: ConceptCiteSource): string {
  const citeInput: CitationInput = {
    lang: input.lang,
    title: input.title,
    altTitle: input.altTitle,
    id: input.id,
    url: input.url,
    publishedAt: input.publishedAt ?? null,
    updatedAt: input.updatedAt ?? null,
    accessed: input.accessed ?? new Date().toISOString().slice(0, 10)
  };
  return citationPopoverShell(input.lang, input.title, popRows(input.lang, buildPopoverCitations(citeInput), input.title));
}

export interface SourceCiteInput {
  lang: UiLang;
  title: string;
  author?: string | null;
  publisher?: string | null;
  year?: number | string | null;
  sourceType?: string | null;
  identifier?: string | null;
  url: string;
  accessed?: string;
}

function resourceKind(sourceType: unknown): ResourceCitationInput["kind"] {
  const t = String(sourceType ?? "").toLowerCase();
  if (t === "book") return "book";
  if (t === "thesis") return "thesis";
  if (t === "journal_article" || t === "article") return "paper";
  return "classification";
}

export function resourceCitationPopoverHtml(input: SourceCiteInput): string {
  const doi = /^10\.\d{4,9}\//.test(String(input.identifier ?? "")) ? String(input.identifier) : null;
  const resInput: ResourceCitationInput = {
    lang: "ar",
    kind: resourceKind(input.sourceType),
    title: input.title,
    authors: input.author ? [input.author] : [],
    year: input.year != null ? String(input.year) : null,
    venue: input.publisher ?? null,
    doi,
    url: input.url,
    accessed: input.accessed ?? new Date().toISOString().slice(0, 10)
  };
  // Generate the four popover styles in the page language too (the helper above
  // always emits Arabic; localize the labels/wording via the real language).
  const styles = buildResourcePopoverCitations({ ...resInput, lang: input.lang }).styles;
  return citationPopoverShell(input.lang, input.title, popRows(input.lang, styles, input.title));
}
