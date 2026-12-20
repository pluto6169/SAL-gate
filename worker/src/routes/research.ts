// /research — real research page fed by our published snapshot and free open
// sources (OpenAlex, Crossref, OpenLibrary, id.loc.gov LCSH, Wikidata, DOAJ,
// Library of Congress catalog). External payloads are cached in D1 for 7 days
// and served from there. The page adds result filters, citations (same six
// styles/languages as concept pages), a shareable search URL and a research
// plan built only from our own published snapshot data. No OCLC, no Dewey, no
// paid APIs, no keys. Empty and failure states are explicit.

import { normalizeArabic } from "../lib/arabic";
import { buildResourceCitations } from "../lib/citation";
import { escapeHtml as esc, document } from "../lib/html";
import { languageCookieHeader, localizedDate, siteLanguage, siteTheme, t, type Language, type Theme } from "../lib/i18n";
import { labelIn, snap } from "../lib/snapshot-read";
import { busyPage } from "./preview";
import type { Snapshot, SnapshotConcept } from "../lib/snapshot";
import type { Env } from "../types";
import { currentUser } from "../lib/accounts";
import {
  collectResearch,
  conceptSearchTopic,
  isArabicText,
  normalizeResearchText,
  researchTerms,
  similarFromConcept,
  similarFromQuery,
  similarFromTag,
  type ProviderOutcome,
  type ResearchItem,
  type ResearchOutcomes,
  type ResearchProvider,
  type SimilarItem
} from "../lib/research";

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}

function providerLabel(provider: ResearchProvider): string {
  switch (provider) {
    case "openalex": return "OpenAlex";
    case "crossref": return "Crossref";
    case "openlibrary": return "OpenLibrary";
    case "lcsh": return "id.loc.gov (LCSH)";
    case "wikidata": return "Wikidata";
    case "doaj": return "DOAJ";
    case "loc": return "Library of Congress";
  }
}

function relationLabel(lang: Language, type: string): string {
  const tpe = type.toLowerCase();
  const map: Record<string, [string, string, string]> = {
    broader: ["أعم", "Broader", "Plus large"],
    narrower: ["أخص", "Narrower", "Plus étroit"],
    related: ["ذات صلة", "Related", "Lié"],
    exact_match: ["تطابق تام", "Exact match", "Correspondance exacte"],
    close_match: ["تطابق قريب", "Close match", "Correspondance proche"],
    part_of: ["جزء من", "Part of", "Fait partie de"],
    used_in: ["مستخدم في", "Used in", "Utilisé dans"],
    supports: ["يدعم", "Supports", "Soutient"],
    precedes: ["يسبق", "Precedes", "Précède"],
    translation_of: ["ترجمة لـ", "Translation of", "Traduction de"],
    use: ["يستخدم", "Uses", "Utilise"],
    used_for: ["مستخدم لـ", "Used for", "Utilisé pour"]
  };
  const row = map[tpe];
  return row ? tr(lang, row[0], row[1], row[2]) : type;
}

function shortDate(value: string | null): string {
  if (!value) return "";
  const iso = /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0];
  return iso ?? value;
}

function fmtFetched(lang: Language, value: string | null): string {
  if (!value) return "";
  return localizedDate(shortDate(value), lang);
}

function sectionState(providers: ResearchProvider[], outcomes: ResearchOutcomes): { state: string; fetchedAt: string | null } {
  const list = providers.map((p) => outcomes[p]).filter(Boolean) as ProviderOutcome[];
  const states = list.map((o) => o.state);
  let state = "cache";
  if (states.some((s) => s === "live")) state = "live";
  else if (states.some((s) => s === "error" && !states.some((x) => x === "cache" || x === "stale"))) state = "error";
  else if (states.some((s) => s === "stale_error")) state = "stale_error";
  else if (states.some((s) => s === "stale")) state = "stale";
  const fetched = list.map((o) => o.fetchedAt).filter(Boolean).sort().pop() ?? null;
  return { state, fetchedAt: fetched };
}

function providerNotices(lang: Language, outcomes: ResearchOutcomes, retry: string): string {
  const failed = (Object.values(outcomes) as ProviderOutcome[]).filter((o) => o.state === "error" || o.state === "stale_error");
  if (!failed.length) return "";
  return `<div class="pv-research-errors" role="alert">${failed.map((o) => {
    const stale = o.state === "stale_error";
    const provider = esc(providerLabel(o.provider));
    const msg = esc(t(lang, "researchErrorProvider", { provider: providerLabel(o.provider) }));
    const staleNote = stale
      ? `<span class="pv-research-stale">${esc(t(lang, "researchStaleNotice", { date: fmtFetched(lang, o.fetchedAt) }))}</span>`
      : "";
    return `<p class="pv-research-error" data-provider-error="${esc(o.provider)}"><strong>${msg}</strong> ${staleNote} <a class="pv-btn-ghost" href="${esc(retry)}">${esc(t(lang, "researchRetry"))}</a></p>`;
  }).join("")}</div>`;
}

function dedupeItems(items: ResearchItem[]): ResearchItem[] {
  const seen = new Set<string>();
  const out: ResearchItem[] = [];
  for (const item of items) {
    // Classifications from LCSH and Wikidata are both kept even when their
    // headings coincide (two different authority links are useful).
    const key = item.kind === "classification"
      ? `${item.provider}:${item.title.trim().toLowerCase()}`
      : item.doi ? `doi:${item.doi.toLowerCase()}` : `title:${item.title.trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Result filters (year, type, language, venue + last 5 years)
// ---------------------------------------------------------------------------

type TypeBucket = "paper" | "book" | "thesis" | "unspecified";

interface FilterState {
  year: string;
  type: string;
  language: string;
  venue: string;
  recent: boolean;
}

function itemYear(item: ResearchItem): string {
  const raw = String(item.year ?? "").trim();
  const match = /(?:^|\D)(\d{4})(?:\D|$)/.exec(raw);
  if (!match) return "__none__";
  const year = Number(match[1]);
  return year >= 1400 && year <= 3000 ? match[1]! : "__none__";
}

function itemTypeBucket(item: ResearchItem): TypeBucket {
  if (item.kind === "paper" || item.kind === "book" || item.kind === "thesis") return item.kind;
  return "unspecified";
}

function itemVenueBucket(item: ResearchItem): string {
  return String(item.venue ?? "").trim() || "__none__";
}

function itemLanguageBucket(item: ResearchItem): string {
  const meta = String(item.language ?? "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for (const token of meta) {
    if (token === "ar" || token === "ara" || token === "arabic") return "ar";
    if (token === "en" || token === "eng" || token === "english") return "en";
    if (token === "fr" || token === "fre" || token === "fra" || token === "french") return "fr";
  }
  if (meta.length) return "other";
  if (isArabicText(item.title)) return "ar";
  if (/[A-Za-z]/.test(item.title)) return "en";
  return "__none__";
}

function filterOptions(items: ResearchItem[]) {
  const years = [...new Set(items.map(itemYear).filter((y) => y !== "__none__"))].sort((a, b) => Number(b) - Number(a));
  const venues = [...new Set(items.map((i) => String(i.venue ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const langs = new Set(items.map(itemLanguageBucket));
  return {
    years,
    hasNoYear: items.some((i) => itemYear(i) === "__none__"),
    venues,
    hasNoVenue: items.some((i) => itemVenueBucket(i) === "__none__"),
    hasNoType: items.some((i) => itemTypeBucket(i) === "unspecified"),
    languages: ["ar", "en", "fr", "other"].filter((l) => langs.has(l)),
    hasNoLanguage: langs.has("__none__"),
  };
}

function readFilters(url: URL, items: ResearchItem[]): FilterState {
  const opts = filterOptions(items);
  const rawYear = (url.searchParams.get("year") ?? "").trim();
  const rawType = (url.searchParams.get("type") ?? "").trim();
  const rawLanguage = (url.searchParams.get("language") ?? "").trim();
  const rawVenue = (url.searchParams.get("venue") ?? "").trim();
  let year = "";
  if (rawYear === "__none__" && opts.hasNoYear) year = "__none__";
  else if (opts.years.includes(rawYear)) year = rawYear;
  let type = "";
  if (rawType === "paper" || rawType === "book" || rawType === "thesis") type = rawType;
  else if (rawType === "unspecified" && opts.hasNoType) type = "unspecified";
  let language = "";
  if (opts.languages.includes(rawLanguage)) language = rawLanguage;
  else if (rawLanguage === "__none__" && opts.hasNoLanguage) language = "__none__";
  let venue = "";
  if (rawVenue === "__none__" && opts.hasNoVenue) venue = "__none__";
  else if (opts.venues.includes(rawVenue)) venue = rawVenue;
  return { year, type, language, venue, recent: url.searchParams.get("recent") === "5" };
}

function matchesFilters(item: ResearchItem, state: FilterState, currentYear: number): boolean {
  if (state.type && itemTypeBucket(item) !== state.type) return false;
  if (state.year && itemYear(item) !== state.year) return false;
  if (state.recent) {
    const year = itemYear(item);
    if (year === "__none__" || Number(year) < currentYear - 4) return false;
  }
  if (state.language && itemLanguageBucket(item) !== state.language) return false;
  if (state.venue && itemVenueBucket(item) !== state.venue) return false;
  return true;
}

function typeOptionLabel(lang: Language, value: string): string {
  if (value === "paper") return t(lang, "researchFilterPaper");
  if (value === "book") return t(lang, "researchFilterBook");
  if (value === "thesis") return t(lang, "researchFilterThesis");
  return t(lang, "researchFilterUnspecified");
}

function languageOptionLabel(lang: Language, value: string): string {
  if (value === "ar") return t(lang, "researchFilterLangAr");
  if (value === "en") return t(lang, "researchFilterLangEn");
  if (value === "fr") return t(lang, "researchFilterLangFr");
  if (value === "other") return t(lang, "researchFilterLangOther");
  return t(lang, "researchFilterUnspecified");
}

function option(value: string, label: string, selected: string): string {
  return `<option value="${esc(value)}"${value === selected ? " selected" : ""}>${esc(label)}</option>`;
}

// ---------------------------------------------------------------------------
// Citations on each result (same six styles as concept pages)
// ---------------------------------------------------------------------------

function citationWidget(lang: Language, item: ResearchItem): string {
  const cites = buildResourceCitations({
    lang,
    kind: item.kind,
    title: item.title,
    authors: item.authors,
    year: item.year,
    venue: item.venue,
    doi: item.doi,
    url: item.url,
  });
  const sep = lang === "ar" ? "، " : ", ";
  const missingLabels = cites.missing.map((m) => {
    if (m === "author") return t(lang, "researchCiteMissingAuthor");
    if (m === "year") return t(lang, "researchCiteMissingYear");
    if (m === "venue") return t(lang, "researchCiteMissingVenue");
    return t(lang, "researchCiteMissingLink");
  });
  const missingNote = missingLabels.length
    ? `<p class="pv-research-cite-missing" data-research-cite-missing>${esc(t(lang, "researchCiteIncomplete", { fields: missingLabels.join(sep) }))}</p>`
    : "";
  return `<details class="pv-research-cite" data-research-cite>
        <summary>${esc(t(lang, "researchCiteToggle"))}</summary>
        ${missingNote}
        <div class="pv-research-cite-rows">${cites.styles.map((st) => `<div class="pv-research-cite-row" data-research-cite-row="${st.id}">
          <p class="pv-research-cite-style">${esc(st.label)}</p>
          <p class="pv-research-cite-text"${st.id === "bibtex" ? ' dir="ltr"' : ' dir="auto"'}>${esc(st.text)}</p>
          <p class="pv-research-cite-actions"><button type="button" class="pv-btn-ghost" data-research-copy data-copied="${esc(t(lang, "researchCiteCopied"))}" data-failed="${esc(t(lang, "researchCiteCopyFailed"))}">${esc(t(lang, "researchCiteCopy"))}</button> <span class="pv-research-copy-done" role="status" hidden>${esc(t(lang, "researchCiteCopied"))}</span></p>
        </div>`).join("")}</div>
      </details>`;
}

function itemHtml(lang: Language, item: ResearchItem): string {
  const authors = item.authors.length ? `<span class="pv-research-authors" dir="auto">${esc(item.authors.join(", "))}</span>` : "";
  const year = item.year ? `<span class="pv-research-year">${esc(item.year)}</span>` : "";
  const venue = item.venue ? `<span class="pv-research-venue" dir="auto">${esc(item.venue)}</span>` : "";
  const doi = item.doi ? `<a class="pv-research-doi" href="https://doi.org/${esc(item.doi)}" target="_blank" rel="noopener">DOI: ${esc(item.doi)}</a>` : "";
  const meta = [authors, year, venue].filter(Boolean).join(" · ");
  const subjects = item.subjects?.length
    ? `<p class="pv-research-desc pv-research-subjects" dir="auto">${esc(item.subjects.slice(0, 6).join(" · "))}</p>`
    : "";
  return `<li class="pv-research-item" data-provider="${esc(item.provider)}" data-kind="${esc(item.kind)}">
        <a class="pv-research-item-title" href="${esc(item.url)}" target="_blank" rel="noopener" dir="auto">${esc(item.title)}</a>
        <p class="pv-research-meta">${meta ? meta + " · " : ""}<span class="pv-research-badge">${esc(providerLabel(item.provider))}</span>${doi ? " · " + doi : ""} <a class="pv-research-open" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(t(lang, "researchOpenExternal"))}</a></p>
        ${subjects}
        ${citationWidget(lang, item)}
      </li>`;
}

function classificationHtml(lang: Language, item: ResearchItem): string {
  const scheme = item.scheme ?? providerLabel(item.provider);
  const descAr = /[\u0600-\u06FF]/.test(item.description ?? "");
  const desc = item.description ? `<p class="pv-research-desc" lang="${descAr ? "ar" : "en"}" dir="${descAr ? "rtl" : "ltr"}">${esc(item.description)}</p>` : "";
  return `<li class="pv-research-item" data-provider="${esc(item.provider)}" data-kind="classification">
        <a class="pv-research-item-title" href="${esc(item.url)}" target="_blank" rel="noopener" dir="auto">${esc(item.title)}</a>
        <p class="pv-research-meta"><span class="pv-research-badge">${esc(scheme)}</span>${item.authority_id ? ` · <span class="pv-research-id">${esc(item.authority_id)}</span>` : ""} · <a class="pv-research-open" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(t(lang, "researchOpenExternal"))}</a></p>
        ${desc}
        ${citationWidget(lang, item)}
      </li>`;
}

function listSection(
  lang: Language,
  id: string,
  titleKey: "researchPapersTitle" | "researchBooksTitle" | "researchClassificationsTitle",
  emptyKey: "researchPapersEmpty" | "researchBooksEmpty" | "researchClassificationsEmpty",
  items: ResearchItem[],
  providers: ResearchProvider[],
  outcomes: ResearchOutcomes,
  renderItem: (lang: Language, item: ResearchItem) => string,
  noMatchText = ""
): string {
  const st = sectionState(providers, outcomes);
  const fetchedLabel = st.fetchedAt ? `<span class="pv-research-fetched">${esc(t(lang, "researchFetchedAt", { date: fmtFetched(lang, st.fetchedAt) }))}</span>` : "";
  const body = items.length
    ? `<ul class="pv-research-list">${items.map((item) => renderItem(lang, item)).join("")}</ul>`
    : `<p class="pv-research-empty" role="status">${esc(noMatchText || t(lang, emptyKey))}</p>`;
  return `<section class="pv-research-section" id="${esc(id)}" data-research-section="${esc(id)}" data-research-cache="${esc(st.state)}"${st.fetchedAt ? ` data-research-fetched="${esc(st.fetchedAt)}"` : ""}>
      <div class="pv-research-section-head"><h2>${esc(t(lang, titleKey))}</h2>${fetchedLabel}</div>
      ${body}
    </section>`;
}

function similarLabel(lang: Language, item: SimilarItem): string {
  if (item.reason_kind === "relation") return t(lang, "researchSimilarRelation", { detail: relationLabel(lang, item.reason_detail) });
  if (item.reason_kind === "tag") return t(lang, "researchSimilarTag", { detail: item.reason_detail });
  return t(lang, "researchSimilarTopic");
}

function similarHtml(lang: Language, items: SimilarItem[]): string {
  if (!items.length) return `<p class="pv-research-empty" role="status">${esc(t(lang, "researchSimilarEmpty"))}</p>`;
  return `<ul class="pv-research-similar-list">${items.map((item) => `<li class="pv-research-similar" data-similar-kind="${esc(item.reason_kind)}">
          <a href="${esc(item.url)}">${esc(item.title)}</a> <span class="pv-research-badge">${esc(similarLabel(lang, item))}</span>
          <span class="pv-research-id">${esc(item.public_id)}</span>
        </li>`).join("")}</ul>`;
}

// ---------------------------------------------------------------------------
// Suggested research plan from our own published snapshot (no AI, no network)
// ---------------------------------------------------------------------------

interface PlanEntry {
  concept: SnapshotConcept;
  title: string;
  url: string;
  definition: string;
  definitionLang: string;
}

interface PlanData {
  entries: PlanEntry[];
  questions: string[];
}

function conceptTitle(c: SnapshotConcept, lang: string): string {
  return labelIn(c, lang) || labelIn(c, "ar") || labelIn(c, "en") || c.page_title;
}

function conceptTags(c: SnapshotConcept, snapshot: Snapshot): Array<{ key: string; label: string }> {
  const out: Array<{ key: string; label: string }> = [];
  const seen = new Set<string>();
  const add = (label: string, normalized?: string) => {
    const text = label.trim();
    if (!text) return;
    const key = normalizeArabic(normalized || text).trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ key, label: text });
  };
  if (c.tags?.length) {
    for (const tg of c.tags) add(tg.text ?? tg.label ?? "", tg.text_normalized);
  } else {
    const tagById = new Map(snapshot.tags.map((tg) => [tg.id, tg]));
    for (const tc of snapshot.tag_concepts) {
      if (tc.public_id !== c.public_id) continue;
      const tg = tagById.get(tc.tag_id);
      if (tg) add(tg.text ?? tg.label ?? "", tg.text_normalized);
    }
  }
  return out;
}

function planTokens(text: string): string[] {
  return normalizeResearchText(text).split(" ").filter((token) => token.length >= 3);
}

function buildPlan(
  snapshot: Snapshot,
  topic: string,
  lang: Language,
  langSuffix: string,
  focusConcept: SnapshotConcept | null,
  tagParam: string
): PlanData {
  const terms = new Set(researchTerms(topic));
  const tagNormalized = tagParam ? normalizeArabic(decodeURIComponent(tagParam)) : "";
  const tagId = tagNormalized
    ? snapshot.tags.find((tg) => (tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")) === tagNormalized)?.id
    : undefined;
  const tagConcepts = new Set<string>();
  if (tagId) for (const tc of snapshot.tag_concepts) if (tc.tag_id === tagId) tagConcepts.add(tc.public_id);
  if (focusConcept) tagConcepts.add(focusConcept.public_id);

  const scored = snapshot.concepts.map((c) => {
    const labelTokens = c.labels.flatMap((l) => planTokens(l.text ?? ""));
    const tagList = conceptTags(c, snapshot);
    const tagTokens = tagList.flatMap((tg) => planTokens(tg.label));
    const defTokens = c.statements.filter((st) => st.type === "definition").flatMap((st) => planTokens(st.text ?? ""));
    let score = 0;
    for (const term of terms) {
      const matches = (tokens: string[]) => tokens.some((tok) => tok === term || tok.includes(term) || term.includes(tok));
      if (matches(labelTokens)) score += 5;
      if (matches(tagTokens)) score += 3;
      if (matches(defTokens)) score += 1;
    }
    if (tagConcepts.has(c.public_id)) score += 12;
    return { c, score };
  }).filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (b.c.relations?.length ?? 0) - (a.c.relations?.length ?? 0) || a.c.public_id.localeCompare(b.c.public_id))
    .slice(0, 5);

  const entries: PlanEntry[] = scored.map(({ c }) => {
    let definition = "";
    let definitionLang = "";
    for (const l of [lang, "ar", "en", "fr"]) {
      const st = c.statements.find((row) => row.type === "definition" && row.lang === l && (row.text ?? "").trim());
      if (st) { definition = String(st.text).trim(); definitionLang = l; break; }
    }
    return {
      concept: c,
      title: conceptTitle(c, lang),
      url: `${c.canonical_url || `/c/${c.public_id}`}${langSuffix}`,
      definition,
      definitionLang,
    };
  });

  const questions: string[] = [];
  const seenQ = new Set<string>();
  const pushQ = (text: string) => {
    const clean = text.trim();
    if (!clean || seenQ.has(clean) || questions.length >= 6) return;
    seenQ.add(clean);
    questions.push(clean);
  };
  const byPublic = new Map(snapshot.concepts.map((c) => [c.public_id, c]));

  // 1) Questions from real relations between published concepts.
  for (const entry of entries) {
    for (const rel of (entry.concept.relations ?? []).slice(0, 3)) {
      if (rel.other_id === entry.concept.public_id) continue;
      const other = byPublic.get(rel.other_id);
      if (!other) continue;
      pushQ(t(lang, "researchPlanQuestionRelation", {
        a: entry.title,
        b: conceptTitle(other, lang),
        relation: relationLabel(lang, rel.type),
      }));
      if (questions.length >= 4) break;
    }
    if (questions.length >= 4) break;
  }

  // 2) Questions from shared tags (or a single concept's tag).
  const tagGroups = new Map<string, { label: string; entries: PlanEntry[] }>();
  for (const entry of entries) {
    for (const tg of conceptTags(entry.concept, snapshot)) {
      const group = tagGroups.get(tg.key) ?? { label: tg.label, entries: [] };
      if (!group.entries.some((x) => x.concept.public_id === entry.concept.public_id)) group.entries.push(entry);
      tagGroups.set(tg.key, group);
    }
  }
  for (const group of tagGroups.values()) {
    if (questions.length >= 5) break;
    if (group.entries.length >= 2) {
      pushQ(t(lang, "researchPlanQuestionTag", { a: group.entries[0]!.title, b: group.entries[1]!.title, tag: group.label }));
    } else if (group.entries.length === 1) {
      pushQ(t(lang, "researchPlanQuestionTagSingle", { a: group.entries[0]!.title, tag: group.label }));
    }
  }

  // 3) Deterministic fallbacks from the matched concepts themselves.
  if (entries.length >= 2) {
    pushQ(t(lang, "researchPlanQuestionCompare", { a: entries[0]!.title, b: entries[1]!.title }));
  }
  if (entries.length && questions.length < 3) {
    pushQ(t(lang, "researchPlanQuestionDefinition", { a: entries[0]!.title }));
    pushQ(t(lang, "researchPlanQuestionDefault", { a: entries[0]!.title }));
  }
  return { entries, questions };
}

function planHtml(lang: Language, plan: PlanData): string {
  if (!plan.entries.length) {
    return `<section class="pv-research-section" id="research-plan" data-research-section="plan">
      <div class="pv-research-section-head"><h2>${esc(t(lang, "researchPlanTitle"))}</h2></div>
      <p class="pv-research-empty" role="status" data-plan-empty>${esc(t(lang, "researchPlanNoConcepts"))}</p>
    </section>`;
  }
  const definitions = plan.entries.map((entry) => {
    const def = entry.definition
      ? `<p class="pv-research-desc pv-plan-def-text" lang="${esc(entry.definitionLang)}" dir="${entry.definitionLang === "ar" ? "rtl" : "ltr"}" data-plan-definition>${esc(entry.definition)}</p>`
      : `<p class="pv-research-desc pv-plan-def-missing">${esc(t(lang, "researchPlanNoDefinition"))}</p>`;
    return `<li class="pv-plan-concept" data-plan-concept="${esc(entry.concept.public_id)}">
          <a href="${esc(entry.url)}" dir="auto">${esc(entry.title)}</a> <span class="pv-research-id">${esc(entry.concept.public_id)}</span>
          ${def}
        </li>`;
  }).join("");
  const questions = plan.questions.length
    ? `<ol class="pv-plan-questions">${plan.questions.map((q) => `<li data-plan-question>${esc(q)}</li>`).join("")}</ol>`
    : "";
  return `<section class="pv-research-section" id="research-plan" data-research-section="plan">
      <div class="pv-research-section-head"><h2>${esc(t(lang, "researchPlanTitle"))}</h2></div>
      <p class="pv-hint">${esc(t(lang, "researchPlanIntro"))}</p>
      <h3>${esc(t(lang, "researchPlanDefinitionsTitle"))}</h3>
      <ul class="pv-plan-definitions">${definitions}</ul>
      ${questions ? `<h3>${esc(t(lang, "researchPlanQuestionsTitle"))}</h3>${questions}` : ""}
    </section>`;
}

export async function researchPage(request: Request, env: Env, url: URL, ctx?: ExecutionContext): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const theme: Theme = siteTheme(request);
  const headers: Record<string, string> = { "cache-control": "private, no-store", vary: "Cookie" };
  const explicit = url.searchParams.get("lang");
  if (explicit === "ar" || explicit === "en" || explicit === "fr") headers["set-cookie"] = languageCookieHeader(lang);
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;

  const snapshot = await snap(env);
  const conceptParam = (url.searchParams.get("concept") ?? "").trim();
  const tagParamRaw = (url.searchParams.get("tag") ?? "").trim();
  const qRaw = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const force = ["1", "true", "yes"].includes((url.searchParams.get("refresh") ?? "").toLowerCase());
  const langQuery = lang === "ar" ? "" : `&lang=${lang}`;

  if (conceptParam && !snapshot) {
    const busy = busyPage(lang, theme);
    return request.method === "HEAD" ? new Response(null, busy) : busy;
  }

  // Context resolution: concept, tag, direct question, or start state.
  let mode: "concept" | "tag" | "query" | "start" = "start";
  let topic = "";
  let heading = "";
  let contextTitle = "";
  let contextHref = "";
  let contextBackLabel = "";
  let similar: SimilarItem[] = [];
  let contextError = "";
  let invalidQuery = false;
  let focusConcept: SnapshotConcept | null = null;

  if (conceptParam) {
    mode = "concept";
    const code = conceptParam.toUpperCase();
    const concept = /^SAL-CON-[0-9]{6}$/.test(code) ? snapshot?.concepts.find((c) => c.public_id === code) : undefined;
    if (!concept) {
      contextError = t(lang, "researchNotFoundConcept");
    } else {
      focusConcept = concept;
      contextTitle = labelIn(concept, lang) || labelIn(concept, "ar") || labelIn(concept, "en") || concept.page_title;
      topic = conceptSearchTopic(concept);
      heading = t(lang, "researchForConcept", { title: contextTitle });
      contextHref = `${concept.canonical_url || `/c/${concept.public_id}`}${langSuffix}`;
      contextBackLabel = t(lang, "researchOpenConcept");
      similar = similarFromConcept(snapshot as Snapshot, concept, lang, langSuffix);
    }
  } else if (tagParamRaw) {
    mode = "tag";
    const normalized = normalizeArabic(decodeURIComponent(tagParamRaw));
    const matched = snapshot?.tags.find((tg) => (tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")) === normalized);
    if (!snapshot || !normalized || !matched) {
      contextError = t(lang, "researchNotFoundTag");
    } else {
      const tagText = matched.text ?? matched.label ?? tagParamRaw;
      topic = tagText;
      heading = t(lang, "researchForTag", { tag: tagText });
      contextHref = `/tags/${encodeURIComponent(matched.text_normalized ?? normalized)}${langSuffix}`;
      contextBackLabel = t(lang, "researchOpenTag");
      similar = similarFromTag(snapshot, tagText, normalized, lang, langSuffix);
    }
  } else if (qRaw) {
    mode = "query";
    if ([...qRaw].length < 2) {
      invalidQuery = true;
    } else {
      topic = qRaw;
      similar = snapshot ? similarFromQuery(snapshot, qRaw, lang, langSuffix) : [];
    }
  }

  const outcomes: ResearchOutcomes | null = topic
    ? await collectResearch(env, topic, { force }, ctx && typeof ctx.waitUntil === "function" ? (p) => ctx.waitUntil(p) : undefined)
    : null;

  // ---- External items and filter state (before rendering so every part of
  // the page sees the same filtered set and the share URL is complete). ----
  let allExternal: ResearchItem[] = [];
  let papers: ResearchItem[] = [];
  let books: ResearchItem[] = [];
  let classifications: ResearchItem[] = [];
  let filteredPapers: ResearchItem[] = [];
  let filteredBooks: ResearchItem[] = [];
  let filteredClassifications: ResearchItem[] = [];
  let filters: FilterState = { year: "", type: "", language: "", venue: "", recent: false };
  let filterOpts = filterOptions([]);
  let filteredTotal = 0;
  let plan: PlanData | null = null;

  if (outcomes && topic && !contextError && !invalidQuery) {
    const doaj = outcomes.doaj.items;
    const loc = outcomes.loc.items;
    papers = dedupeItems([
      ...doaj.filter((i) => i.kind === "paper" || i.kind === "thesis"),
      ...outcomes.openalex.items.filter((i) => i.kind === "paper" || i.kind === "thesis"),
      ...outcomes.crossref.items.filter((i) => i.kind === "paper" || i.kind === "thesis")
    ]);
    books = dedupeItems([
      ...outcomes.openlibrary.items.filter((i) => i.kind === "book"),
      ...loc.filter((i) => i.kind === "book"),
      ...outcomes.openalex.items.filter((i) => i.kind === "book"),
      ...outcomes.crossref.items.filter((i) => i.kind === "book")
    ]);
    classifications = dedupeItems([...outcomes.lcsh.items, ...outcomes.wikidata.items]);
    allExternal = [...papers, ...books, ...classifications];
    filters = readFilters(url, allExternal);
    filterOpts = filterOptions(allExternal);
    const currentYear = new Date().getUTCFullYear();
    filteredPapers = papers.filter((item) => matchesFilters(item, filters, currentYear));
    filteredBooks = books.filter((item) => matchesFilters(item, filters, currentYear));
    filteredClassifications = classifications.filter((item) => matchesFilters(item, filters, currentYear));
    filteredTotal = filteredPapers.length + filteredBooks.length + filteredClassifications.length;
    if (snapshot) plan = buildPlan(snapshot, topic, lang, langSuffix, focusConcept, mode === "tag" ? tagParamRaw : "");
  }

  function currentParams(): URLSearchParams {
    const params = new URLSearchParams();
    if (mode === "query" && qRaw) params.set("q", qRaw);
    if (mode === "concept" && conceptParam) params.set("concept", conceptParam);
    if (mode === "tag" && tagParamRaw) params.set("tag", tagParamRaw);
    params.set("lang", lang);
    if (filters.year) params.set("year", filters.year);
    if (filters.type) params.set("type", filters.type);
    if (filters.language) params.set("language", filters.language);
    if (filters.venue) params.set("venue", filters.venue);
    if (filters.recent) params.set("recent", "5");
    return params;
  }

  function hrefWith(changes: Record<string, string | null> = {}, refresh = false): string {
    const params = currentParams();
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
    }
    if (refresh) params.set("refresh", "1");
    return `/research?${params.toString()}`;
  }

  const hasActiveFilters = Boolean(filters.year || filters.type || filters.language || filters.venue || filters.recent);
  const retry = hrefWith({}, true);
  const shareUrl = `${url.origin}/research?${currentParams().toString()}`;
  const langHidden = `<input type="hidden" name="lang" value="${esc(lang)}">`;
  const langHiddenOld = langHidden; // keep one hidden language field in search/form

  const parts: string[] = [];
  parts.push(`<nav class="crumbs"><a href="/${lang === "ar" ? "" : "?lang=" + lang}">${esc(t(lang, "home"))}</a> / <span class="muted">${esc(t(lang, "researchCrumb"))}</span>${contextTitle ? ` / <span class="muted">${esc(contextTitle)}</span>` : ""}</nav>`);
  parts.push(`<section class="pv-research-hero">`);
  parts.push(`  <h1>${esc(t(lang, "researchTitle"))}</h1>`);
  parts.push(`  <p class="pv-dek">${esc(t(lang, "researchIntro"))}</p>`);
  parts.push(`  <form class="pv-research-form" method="get" action="/research" role="search">
    <label for="research-q">${esc(t(lang, "researchSearchLabel"))}</label>
    <input id="research-q" name="q" type="search" minlength="2" maxlength="120" value="${esc(qRaw)}" placeholder="${esc(t(lang, "researchSearchPlaceholder"))}" autocomplete="off">
    ${langHiddenOld}
    <button type="submit" class="pv-btn">${esc(t(lang, "researchSearchButton"))}</button>
  </form>`);
  if (contextError) {
    parts.push(`  <div class="error-box" role="alert"><strong>${esc(contextError)}</strong></div>`);
  } else if (invalidQuery) {
    parts.push(`  <div class="error-box" role="alert"><strong>${esc(t(lang, "researchInvalid"))}</strong></div>`);
  } else if (heading) {
    parts.push(`  <div class="pv-research-context">
    <p class="pv-research-context-title"><strong>${esc(heading)}</strong>${contextHref ? ` <a class="pv-btn-ghost" href="${esc(contextHref)}">${esc(contextBackLabel)}</a>` : ""}</p>
    ${topic ? `<p class="pv-research-topic">${esc(t(lang, "researchSearchTopic", { topic }))}</p>` : ""}
  </div>`);
  }
  if (topic && !contextError && !invalidQuery) {
    parts.push(`  <div class="pv-research-share" data-research-share-section>
    <label for="research-share-url">${esc(t(lang, "researchShareLabel"))}</label>
    <div class="pv-research-share-row">
      <input id="research-share-url" class="pv-research-share-url" type="text" readonly value="${esc(shareUrl)}" data-research-share-url="${esc(shareUrl)}">
      <button type="button" class="pv-btn-ghost" data-research-share data-share-url="${esc(shareUrl)}" data-copied="${esc(t(lang, "researchShareCopied"))}" data-failed="${esc(t(lang, "researchShareCopyFailed"))}">${esc(t(lang, "researchShareCopy"))}</button>
      <span class="pv-research-copy-done" role="status" hidden>${esc(t(lang, "researchShareCopied"))}</span>
    </div>
  </div>`);
  }
  parts.push(`</section>`);

  if (mode === "start" || (!topic && !contextError && !invalidQuery)) {
    const suggestions = ["تقنيات معالجة اللغة الطبيعية في المكتبات", "التكشيف والاستخلاص", "المكتبات الرقمية", "information retrieval"];
    parts.push(`<section class="pv-research-section" data-research-section="start">
      <h2>${esc(t(lang, "researchStartTitle"))}</h2>
      <p class="pv-hint">${esc(t(lang, "researchStartIntro"))}</p>
      <p class="pv-research-cta"><a class="pv-btn" href="/assistant?mode=research${langQuery}">${esc(tr(lang, "ابدأ البحث العلمي في هيباتيا — ملف بحث كامل بمفاهيم SAL Gate ومصادر حقيقية", "Start research in Hypatia — a full research file with SAL Gate concepts and real sources", "Commencez la recherche dans Hypatie — un dossier complet avec les concepts SAL Gate et de vraies sources"))}</a></p>
      <p class="pv-research-suggest-head">${esc(t(lang, "researchStartSuggested"))}</p>
      <ul class="pv-research-chips">${suggestions.map((sg) => `<li><a class="pv-chip" href="/research?q=${encodeURIComponent(sg)}${langQuery}">${esc(sg)}</a></li>`).join("")}</ul>`);
    if (snapshot && snapshot.concepts.length) {
      const picks = [...snapshot.concepts]
        .sort((a, b) => (b.relations?.length ?? 0) - (a.relations?.length ?? 0) || a.public_id.localeCompare(b.public_id))
        .slice(0, 8);
      parts.push(`  <p class="pv-research-suggest-head">${esc(t(lang, "researchStartConcepts"))}</p>
      <ul class="pv-research-similar-list">${picks.map((c) => `<li class="pv-research-similar"><a href="/research?concept=${esc(c.public_id)}${langQuery}">${esc(labelIn(c, lang) || labelIn(c, "ar") || c.page_title)}</a> <span class="pv-research-id">${esc(c.public_id)}</span></li>`).join("")}</ul>`);
    }
    parts.push(`</section>`);
  }

  if (outcomes && topic && !contextError && !invalidQuery) {
    parts.push(providerNotices(lang, outcomes, retry));
    const fetchedDates = (Object.values(outcomes) as ProviderOutcome[]).map((o) => o.fetchedAt).filter(Boolean).sort();
    const latestFetch = fetchedDates.length ? fetchedDates[fetchedDates.length - 1]! : null;
    const liveProviders = (Object.values(outcomes) as ProviderOutcome[]).filter((o) => o.state === "live").length;

    // 1) Similar topics from our own published data.
    if (mode !== "query" || similar.length) {
      parts.push(`<section class="pv-research-section" id="research-similar" data-research-section="similar">
        <div class="pv-research-section-head"><h2>${esc(t(lang, "researchSimilarTitle"))}</h2></div>
        ${similarHtml(lang, similar)}
      </section>`);
    }

    // 2) Suggested research plan from our published snapshot.
    if (plan) parts.push(planHtml(lang, plan));

    const failedCount = (Object.values(outcomes) as ProviderOutcome[]).filter((o) => o.state === "error").length;
    if (!allExternal.length && failedCount === 0) {
      parts.push(`<div class="pv-research-section"><p class="pv-research-empty" role="status"><strong>${esc(t(lang, "researchNoExternal"))}</strong></p></div>`);
    }

    // 3) Filters (state is entirely in the URL; invalid/old values are normalised).
    if (allExternal.length) {
      const yearOpts = [`<option value=""${filters.year === "" ? " selected" : ""}>${esc(t(lang, "researchFilterAll"))}</option>`,
        ...filterOpts.years.map((y) => option(y, y, filters.year)),
        ...(filterOpts.hasNoYear ? [option("__none__", t(lang, "researchFilterUnspecified"), filters.year)] : [])].join("");
      const typeOpts = [`<option value=""${filters.type === "" ? " selected" : ""}>${esc(t(lang, "researchFilterAll"))}</option>`,
        ...["paper", "book", "thesis"].map((v) => option(v, typeOptionLabel(lang, v), filters.type)),
        ...(filterOpts.hasNoType ? [option("unspecified", typeOptionLabel(lang, "unspecified"), filters.type)] : [])].join("");
      const langOpts = [`<option value=""${filters.language === "" ? " selected" : ""}>${esc(t(lang, "researchFilterAll"))}</option>`,
        ...filterOpts.languages.map((v) => option(v, languageOptionLabel(lang, v), filters.language)),
        ...(filterOpts.hasNoLanguage ? [option("__none__", t(lang, "researchFilterUnspecified"), filters.language)] : [])].join("");
      const venueOpts = [`<option value=""${filters.venue === "" ? " selected" : ""}>${esc(t(lang, "researchFilterAll"))}</option>`,
        ...filterOpts.venues.map((v) => option(v, v, filters.venue)),
        ...(filterOpts.hasNoVenue ? [option("__none__", t(lang, "researchFilterUnspecified"), filters.venue)] : [])].join("");
      parts.push(`<section class="pv-research-section pv-research-filters" id="research-filters" data-research-section="filters">
        <div class="pv-research-section-head"><h2>${esc(t(lang, "researchFilterTitle"))}</h2><span class="pv-research-fetched" data-research-filter-summary="${esc(String(filteredTotal))}/${esc(String(allExternal.length))}">${esc(t(lang, "researchFilterSummary", { shown: String(filteredTotal), total: String(allExternal.length) }))}</span></div>
        <form class="pv-research-filter-form" method="get" action="/research">
          ${mode === "query" && qRaw ? `<input type="hidden" name="q" value="${esc(qRaw)}">` : ""}
          ${mode === "concept" && conceptParam ? `<input type="hidden" name="concept" value="${esc(conceptParam)}">` : ""}
          ${mode === "tag" && tagParamRaw ? `<input type="hidden" name="tag" value="${esc(tagParamRaw)}">` : ""}
          ${langHiddenOld}
          ${filters.recent ? `<input type="hidden" name="recent" value="5">` : ""}
          <label>${esc(t(lang, "researchFilterYear"))}<select name="year">${yearOpts}</select></label>
          <label>${esc(t(lang, "researchFilterType"))}<select name="type">${typeOpts}</select></label>
          <label>${esc(t(lang, "researchFilterLanguage"))}<select name="language">${langOpts}</select></label>
          <label>${esc(t(lang, "researchFilterVenue"))}<select name="venue">${venueOpts}</select></label>
          <button type="submit" class="pv-btn">${esc(t(lang, "researchFilterApply"))}</button>
        </form>
        <div class="pv-research-filter-actions">
          <a class="pv-btn-ghost${filters.recent ? " is-active" : ""}" href="${esc(hrefWith({ recent: "5", year: null }))}" data-research-recent${filters.recent ? ' aria-current="true"' : ""}>${esc(t(lang, "researchFilterRecent5"))}</a>
          ${hasActiveFilters ? `<a class="pv-btn-ghost" href="${esc(hrefWith({ year: null, type: null, language: null, venue: null, recent: null }))}" data-research-filter-clear>${esc(t(lang, "researchFilterClear"))}</a>` : ""}
        </div>
      </section>`);
      if (filteredTotal === 0) {
        parts.push(`<div class="pv-research-filter-empty" data-research-filter-empty><p role="status">${esc(t(lang, "researchFilterNoMatch"))}</p><a class="pv-btn-ghost" href="${esc(hrefWith({ year: null, type: null, language: null, venue: null, recent: null }))}">${esc(t(lang, "researchFilterClear"))}</a></div>`);
      }
    }

    const noMatch = allExternal.length ? t(lang, "researchFilterNoMatch") : "";
    parts.push(`<div class="pv-research-grid">`);
    parts.push(listSection(lang, "research-papers", "researchPapersTitle", "researchPapersEmpty", filteredPapers, ["doaj", "openalex", "crossref"], outcomes, itemHtml, noMatch));
    parts.push(listSection(lang, "research-books", "researchBooksTitle", "researchBooksEmpty", filteredBooks, ["openlibrary", "loc", "openalex", "crossref"], outcomes, itemHtml, noMatch));
    parts.push(listSection(lang, "research-classifications", "researchClassificationsTitle", "researchClassificationsEmpty", filteredClassifications, ["lcsh", "wikidata"], outcomes, classificationHtml, noMatch));
    parts.push(`</div>`);

    const dates = (Object.values(outcomes) as ProviderOutcome[]).map((o) => o.fetchedAt).filter(Boolean).map((v) => shortDate(String(v)));
    const uniqDates = [...new Set(dates)].sort();
    parts.push(`<section class="pv-research-foot" data-research-outcomes="${esc(JSON.stringify(Object.fromEntries(RESEARCH_ORDER.map((p) => [p, { state: outcomes[p].state, fetched_at: outcomes[p].fetchedAt, items: outcomes[p].items.length, error: outcomes[p].error }]))))}">
      <p class="pv-hint">${esc(t(lang, "researchCachedNotice"))}</p>
      ${latestFetch ? `<p class="pv-research-fetched">${esc(t(lang, "researchFetchedAt", { date: uniqDates.map((d) => localizedDate(d, lang)).join(" · ") }))} ${liveProviders ? `· <span data-research-live-count="${liveProviders}"></span>` : ""}</p>` : ""}
      <p class="pv-research-actions"><a class="pv-btn-ghost" href="${esc(retry)}">${esc(t(lang, "researchRefresh"))}</a></p>
      <p class="pv-research-note">${esc(t(lang, "researchExternalNote"))}</p>
    </section>`);
  }

  const body = `<div class="pv-wrap pv-research">\n${parts.join("\n")}\n</div>`;
  const found = await currentUser(request, env);
  const html = document({
    title: `${t(lang, "researchTitle")} — SAL Gate`,
    description: t(lang, "researchDesc"),
    canonical: `${url.origin}/research`,
    robots: "index, follow",
    ogType: "website",
    body,
    lang,
    theme,
    user: found ? found.user : null,
    currentPath: "/research"
  });
  const response = new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", ...headers } });
  return request.method === "HEAD" ? new Response(null, response) : response;
}

const RESEARCH_ORDER: ResearchProvider[] = ["openalex", "crossref", "openlibrary", "lcsh", "wikidata", "doaj", "loc"];
