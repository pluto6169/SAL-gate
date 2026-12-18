// Citation formats for a SAL Gate concept (APA 7, MLA 9, Chicago author-date,
// Harvard, IEEE, BibTeX). SAL Gate is the cited source. The year comes from
// the concept's real publication_date (falling back to updated_at); with no
// real date the output carries the language's "no date" marker.
//
// Pure functions, no imports: deterministic and testable with fixed dates.

export type CiteLang = "ar" | "en" | "fr";

export interface CitationInput {
  lang: CiteLang;
  title: string;
  /** Secondary label shown in square brackets (English label for ar/fr, Arabic label for en). */
  altTitle?: string;
  id: string;
  url: string;
  publishedAt?: string | null;
  updatedAt?: string | null;
  /** Access date as YYYY-MM-DD; defaults to today (UTC). */
  accessed?: string;
}

export interface CitationStyle {
  id: "apa" | "mla" | "chicago" | "harvard" | "ieee" | "bibtex" | "arabic";
  label: string;
  text: string;
}

const STYLE_LABELS: Record<CitationStyle["id"], string> = {
  apa: "APA 7",
  mla: "MLA 9",
  chicago: "Chicago (author-date)",
  harvard: "Harvard",
  ieee: "IEEE",
  bibtex: "BibTeX",
  arabic: "نص عربي مبسّط",
};

const MONTHS: Record<CiteLang, string[]> = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  ar: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
};

const MONTHS_SHORT: Record<CiteLang, string[]> = {
  en: ["Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.", "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec."],
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
  ar: MONTHS.ar,
};

const NO_DATE: Record<CiteLang, string> = { ar: "د.ت.", en: "n.d.", fr: "s. d." };

function yearOf(value?: string | null): string | null {
  const match = /(?:^|[^0-9])(\d{4})(?:[^0-9]|$)/.exec(String(value ?? ""));
  if (!match) return null;
  const year = Number(match[1]);
  if (year < 1400 || year > 3000) return null;
  return match[1]!;
}

/** Real year: publication_date first, then updated_at, else null. */
export function citationYear(publishedAt?: string | null, updatedAt?: string | null): string | null {
  return yearOf(publishedAt) ?? yearOf(updatedAt);
}

/** Format an ISO date (YYYY-MM-DD) in the language of the page. */
export function formatAccessed(iso: string | undefined, lang: CiteLang, short = false): string {
  const fallback = new Date().toISOString().slice(0, 10);
  const raw = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || fallback));
  const year = raw ? raw[1]! : fallback.slice(0, 4);
  const month = raw ? Number(raw[2]) : Number(fallback.slice(5, 7));
  const day = raw ? Number(raw[3]) : Number(fallback.slice(8, 10));
  const m = Math.min(12, Math.max(1, month));
  const monthName = (short ? MONTHS_SHORT : MONTHS)[lang][m - 1]!;
  if (lang === "en") return `${monthName} ${day}, ${year}`;
  return `${day} ${monthName} ${year}`;
}

export function buildCitations(input: CitationInput): CitationStyle[] {
  const lang = input.lang;
  const year = citationYear(input.publishedAt, input.updatedAt) ?? NO_DATE[lang];
  const acc = formatAccessed(input.accessed, lang, false);
  const accShort = formatAccessed(input.accessed, lang, true);
  const alt = String(input.altTitle ?? "").trim();
  const title = alt && alt !== input.title ? `${input.title} [${alt}]` : input.title;
  const id = input.id;
  const url = input.url;
  const platform = "SAL Gate";

  let apa: string;
  let mla: string;
  let chicago: string;
  let harvard: string;
  let ieee: string;
  let note: string;

  if (lang === "ar") {
    apa = `${platform}. (${year}). ${title} (${id}). استُرجع في ${acc}، من ${url}`;
    mla = `«${title}». ${platform}، ${year}، ${url}. اطُّلع عليه في ${acc}.`;
    chicago = `${platform}. ${year}. «${title}». ${id}. اطُّلع عليه في ${acc}. ${url}`;
    harvard = `${platform} (${year}) ${title}. ${id}. متاح على: ${url} (اطُّلع عليه في: ${acc}).`;
    ieee = `${platform}، «${title}»، ${id}، ${year}. [عبر الإنترنت]. متاح على: ${url}. [تاريخ الاطلاع: ${acc}].`;
    note = `تاريخ الاطلاع: ${acc}`;
  } else if (lang === "fr") {
    apa = `${platform}. (${year}). ${title} (${id}). Consulté le ${acc}, à l’adresse ${url}`;
    mla = `« ${title} ». ${platform}, ${year}, ${url}. Consulté le ${accShort}.`;
    chicago = `${platform}. ${year}. « ${title} ». ${id}. Consulté le ${acc}. ${url}`;
    harvard = `${platform} (${year}) ${title}. ${id}. Disponible sur : ${url} (Consulté le : ${acc}).`;
    ieee = `${platform}, « ${title} », ${id}, ${year}. [En ligne]. Disponible : ${url}. [Consulté le ${accShort}].`;
    note = `Consulté le ${acc}`;
  } else {
    apa = `${platform}. (${year}). ${title} (${id}). Retrieved ${acc}, from ${url}`;
    mla = `"${title}." ${platform}, ${year}, ${url}. Accessed ${accShort}.`;
    chicago = `${platform}. ${year}. "${title}." ${id}. Accessed ${acc}. ${url}`;
    harvard = `${platform} (${year}) ${title}. ${id}. Available at: ${url} (Accessed: ${acc}).`;
    ieee = `${platform}, "${title}," ${id}, ${year}. [Online]. Available: ${url}. [Accessed: ${accShort}].`;
    note = `Accessed ${acc}`;
  }

  const bibtex = [
    `@misc{salgate_${id},`,
    `  author = {{${platform}}},`,
    `  title = {${title}},`,
    `  year = {${year}},`,
    `  howpublished = {\\url{${url}}},`,
    `  note = {${note}}`,
    `}`,
  ].join("\n");

  return [
    { id: "apa", label: STYLE_LABELS.apa, text: apa },
    { id: "mla", label: STYLE_LABELS.mla, text: mla },
    { id: "chicago", label: STYLE_LABELS.chicago, text: chicago },
    { id: "harvard", label: STYLE_LABELS.harvard, text: harvard },
    { id: "ieee", label: STYLE_LABELS.ieee, text: ieee },
    { id: "bibtex", label: STYLE_LABELS.bibtex, text: bibtex },
  ];
}

// ---------------------------------------------------------------------------
// External research result citations (same six styles and languages).
// Missing metadata is marked clearly in brackets; it is never invented.
// ---------------------------------------------------------------------------

export interface ResourceCitationInput {
  lang: CiteLang;
  kind: "paper" | "book" | "thesis" | "classification";
  title: string;
  authors: string[];
  year?: string | null;
  venue?: string | null;
  doi?: string | null;
  url?: string | null;
  accessed?: string;
}

export interface ResourceCitations {
  styles: CitationStyle[];
  missing: Array<"author" | "year" | "venue" | "link">;
}

type ResourceMissingField = "author" | "year" | "venue" | "link";

const RESOURCE_MISSING: Record<ResourceMissingField, Record<CiteLang, string>> = {
  author: { ar: "[المؤلف غير متوفر]", en: "[Author not available]", fr: "[Auteur non disponible]" },
  year: { ar: "[السنة غير متوفرة]", en: "[Year not available]", fr: "[Année non disponible]" },
  venue: { ar: "[الدورية أو الناشر غير متوفر]", en: "[Journal or publisher not available]", fr: "[Revue ou éditeur non disponible]" },
  link: { ar: "[الرابط غير متوفر]", en: "[Link not available]", fr: "[Lien non disponible]" },
};

export function buildResourceCitations(input: ResourceCitationInput): ResourceCitations {
  const lang = input.lang;
  const missing: ResourceMissingField[] = [];
  const authors = input.authors.map((a) => a.trim()).filter(Boolean);
  if (!authors.length) missing.push("author");
  const rawYear = String(input.year ?? "").trim();
  if (!rawYear) missing.push("year");
  const rawVenue = String(input.venue ?? "").trim();
  if (!rawVenue) missing.push("venue");
  const rawDoi = String(input.doi ?? "").trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  const rawUrl = String(input.url ?? "").trim();
  if (!rawDoi && !rawUrl) missing.push("link");

  const authorsText = authors.length ? authors.join(", ") : RESOURCE_MISSING.author[lang]!;
  const yearText = rawYear || RESOURCE_MISSING.year[lang]!;
  const venueText = rawVenue || RESOURCE_MISSING.venue[lang]!;
  const link = rawDoi ? `https://doi.org/${rawDoi}` : rawUrl || RESOURCE_MISSING.link[lang]!;
  const title = input.title.trim();
  const acc = formatAccessed(input.accessed, lang, false);

  let apa: string;
  let mla: string;
  let chicago: string;
  let harvard: string;
  let ieee: string;
  if (lang === "ar") {
    apa = `${authorsText} (${yearText}). ${title}. ${venueText}. ${link}`;
    mla = `${authorsText}. «${title}». ${venueText}، ${yearText}. ${link}.`;
    chicago = `${authorsText}. ${yearText}. «${title}». ${venueText}. ${link}.`;
    harvard = `${authorsText} (${yearText}) «${title}». ${venueText}. متاح على: ${link} (اطُّلع عليه في: ${acc}).`;
    ieee = `${authorsText}، «${title}»، ${venueText}، ${yearText}. [عبر الإنترنت]. متاح على: ${link}. [تاريخ الاطلاع: ${acc}].`;
  } else if (lang === "fr") {
    apa = `${authorsText} (${yearText}). ${title}. ${venueText}. ${link}`;
    mla = `${authorsText}. « ${title} ». ${venueText}, ${yearText}. ${link}.`;
    chicago = `${authorsText}. ${yearText}. « ${title} ». ${venueText}. ${link}.`;
    harvard = `${authorsText} (${yearText}) ${title}. ${venueText}. Disponible sur : ${link} (Consulté le : ${acc}).`;
    ieee = `${authorsText}, « ${title} », ${venueText}, ${yearText}. [En ligne]. Disponible : ${link}. [Consulté le ${acc}].`;
  } else {
    apa = `${authorsText} (${yearText}). ${title}. ${venueText}. ${link}`;
    mla = `${authorsText}. "${title}." ${venueText}, ${yearText}. ${link}.`;
    chicago = `${authorsText}. ${yearText}. "${title}." ${venueText}. ${link}.`;
    harvard = `${authorsText} (${yearText}) ${title}. ${venueText}. Available at: ${link} (Accessed: ${acc}).`;
    ieee = `${authorsText}, "${title}," ${venueText}, ${yearText}. [Online]. Available: ${link}. [Accessed: ${acc}].`;
  }

  const missingLabelMap: Record<ResourceMissingField, Record<CiteLang, string>> = { author: { ar: "المؤلف", en: "author", fr: "auteur" }, year: { ar: "السنة", en: "year", fr: "année" }, venue: { ar: "الدورية/الناشر", en: "journal/publisher", fr: "revue/éditeur" }, link: { ar: "الرابط", en: "link", fr: "lien" } };
  const missingLabels = missing.map((m) => missingLabelMap[m][lang]);
  const slug = (authors[0] || title || "item").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 18) || "item";
  const key = `${slug}_${(rawYear || "nd").replace(/[^0-9a-z]/gi, "")}`;
  const bibLines = [
    `@${input.kind === "paper" ? "article" : input.kind === "book" ? "book" : input.kind === "thesis" ? "phdthesis" : "misc"}{${key},`,
    `  author = {${authorsText}},`,
    `  title = {${title}},`,
    `  ${input.kind === "paper" ? "journal" : input.kind === "book" ? "publisher" : "howpublished"} = {${venueText}},`,
    `  year = {${yearText}},`,
    ...(rawDoi ? [`  doi = {${rawDoi}},`] : []),
    ...(rawUrl ? [`  url = {${rawUrl}},`] : []),
    ...(missing.length ? [`  note = {Incomplete data: ${missingLabels.join(", ")}}`] : []),
    `}`,
  ];

  return {
    missing,
    styles: [
      { id: "apa", label: STYLE_LABELS.apa, text: apa },
      { id: "mla", label: STYLE_LABELS.mla, text: mla },
      { id: "chicago", label: STYLE_LABELS.chicago, text: chicago },
      { id: "harvard", label: STYLE_LABELS.harvard, text: harvard },
      { id: "ieee", label: STYLE_LABELS.ieee, text: ieee },
      { id: "bibtex", label: STYLE_LABELS.bibtex, text: bibLines.join("\n") },
    ],
  };
}

/** Arabic simplified citation for a source/resource (popover only). */
export function buildResourceArabicSimplifiedCitation(input: ResourceCitationInput): string {
  const lang = input.lang;
  const authors = input.authors.map((a) => a.trim()).filter(Boolean);
  const authorsText = authors.length ? authors.join(", ") : RESOURCE_MISSING.author[lang]!;
  const yearText = String(input.year ?? "").trim() || RESOURCE_MISSING.year[lang]!;
  const venueText = String(input.venue ?? "").trim() || RESOURCE_MISSING.venue[lang]!;
  const rawDoi = String(input.doi ?? "").trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  const link = rawDoi ? `https://doi.org/${rawDoi}` : String(input.url ?? "").trim() || RESOURCE_MISSING.link[lang]!;
  const acc = formatAccessed(input.accessed, lang, false);
  return `${authorsText}. «${input.title.trim()}». ${venueText}، ${yearText}. تاريخ الاطلاع: ${acc}. ${link}`;
}

// ---------------------------------------------------------------------------
// P1 CitationPopover: four compact formats (APA, MLA, BibTeX, Arabic
// simplified) for cards, concept pages and source pages. The six-style
// buildCitations/buildResourceCitations generators stay unchanged as the
// single source of truth; these helpers only pick and add the Arabic text.
// ---------------------------------------------------------------------------

export function buildArabicSimplifiedCitation(input: CitationInput): string {
  const lang = input.lang;
  const year = citationYear(input.publishedAt, input.updatedAt) ?? NO_DATE[lang];
  const acc = formatAccessed(input.accessed, lang, false);
  const alt = String(input.altTitle ?? "").trim();
  const title = alt && alt !== input.title ? `${input.title} [${alt}]` : input.title;
  return `SAL Gate، «${title}»، ${input.id}، ${year}. تاريخ الاطلاع: ${acc}، ${input.url}`;
}

export function buildPopoverCitations(input: CitationInput): CitationStyle[] {
  const base = buildCitations(input);
  const pick = (id: CitationStyle["id"]) => base.find((style) => style.id === id)!;
  return [
    pick("apa"),
    pick("mla"),
    pick("bibtex"),
    { id: "arabic", label: STYLE_LABELS.arabic, text: buildArabicSimplifiedCitation(input) },
  ];
}

export function buildResourcePopoverCitations(input: ResourceCitationInput): ResourceCitations {
  const base = buildResourceCitations(input);
  const pick = (id: CitationStyle["id"]) => base.styles.find((style) => style.id === id)!;
  return {
    missing: base.missing,
    styles: [
      pick("apa"),
      pick("mla"),
      pick("bibtex"),
      { id: "arabic", label: STYLE_LABELS.arabic, text: buildResourceArabicSimplifiedCitation(input) }
    ],
  };
}
