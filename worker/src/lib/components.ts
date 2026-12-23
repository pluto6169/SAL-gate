// Shared P1 presentation components: TrustBadge (#4) and CitationPopover (#5).
// Pure HTML strings; preview.js wires keyboard, Esc, outside-click and copy.

import {
  buildPopoverCitations,
  buildResourcePopoverCitations,
  type CitationInput,
  type ResourceCitationInput
} from "./citation.ts";

export type UiLang = "ar" | "en" | "fr";

export type TrustState = "verified" | "needs_evidence" | "unverified" | "excluded";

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

/** Derive the trust badge from the gates available in snapshot data.
 *  A human review alone is NOT verified: it becomes needs_evidence until an
 *  exact evidence locator, complete source and allowed rights also exist.
 *  Verified is only returned when the caller passes allGates=true (D1 trust
 *  evaluation), so snapshot pages never overclaim. */
export function deriveTrustState(
  statements: Array<{ authorship_type?: unknown; reviewed_at?: unknown; reviewer_agent_type?: unknown }>,
  opts: { allGates?: boolean; excluded?: boolean } = {}
): TrustState {
  if (opts.excluded) return "excluded";
  if (opts.allGates) return "verified";
  const humanReviewed = statements.some(
    (r) => Boolean(r.reviewed_at) && String(r.reviewer_agent_type ?? "") === "person"
  );
  return humanReviewed ? "needs_evidence" : "unverified";
}

const TRUST_TEXT: Record<UiLang, Record<TrustState, { label: string; desc: string }>> = {
  ar: {
    verified: { label: "موثّق", desc: "استوفى البوابات الست: مفهوم منشور، مراجعة بشرية مسجلة، دليل دقيق بموضع، مصدر مكتمل، حقوق مسموحة، وفهرس متزامن." },
    needs_evidence: { label: "قيد المراجعة — يحتاج دليلًا", desc: "راجعه بشري، لكن الدليل الدقيق غير مكتمل. لم يُعدّ موثّقًا بعد." },
    unverified: { label: "غير مؤكد — لم يُراجَع بشريًا", desc: "بيان منشور لم يستوفِ بوابات الثقة. لم يُراجَع بشريًا بعد ولا يُعتمد عليه كدليل نهائي." },
    excluded: { label: "مستبعد", desc: "مفهوم غير منشور أو ملغى؛ ممنوع استخدامه في إجابات هيباتيا." }
  },
  en: {
    verified: { label: "Verified", desc: "Meets all six gates: published concept, recorded human review, exact located evidence, complete source, allowed rights and synced index." },
    needs_evidence: { label: "Under review — needs evidence", desc: "Human-reviewed, but exact evidence is incomplete. Not verified yet." },
    unverified: { label: "Unverified — not human-reviewed", desc: "Published statement that does not meet the trust gates. Not human-reviewed and not final evidence." },
    excluded: { label: "Excluded", desc: "Unpublished or deprecated concept; never used in Hypatia answers." }
  },
  fr: {
    verified: { label: "Vérifié", desc: "Satisfait aux six portes : concept publié, révision humaine enregistrée, preuve exacte localisée, source complète, droits autorisés et index synchronisé." },
    needs_evidence: { label: "En révision — preuve requise", desc: "Relu par un humain, mais la preuve exacte est incomplète. Pas encore vérifié." },
    unverified: { label: "Non vérifié — pas de relecture humaine", desc: "Énoncé publié qui ne satisfait pas aux portes de confiance. Non relu par un humain et non probant." },
    excluded: { label: "Exclu", desc: "Concept non publié ou obsolète ; jamais utilisé dans les réponses d'Hypatie." }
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
    : state === "excluded"
      ? `<circle cx="12" cy="12" r="9.2"/><path d="M6.5 6.5l11 11"/>`
      : state === "needs_evidence"
        ? `<circle cx="12" cy="12" r="9.2"/><path d="M9.5 9a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1.9-1.1 1.7"/><circle cx="12" cy="17" r=".8" fill="currentColor" stroke="none"/>`
        : `<circle cx="12" cy="12" r="9.2"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.5" r=".8" fill="currentColor" stroke="none"/>`;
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
