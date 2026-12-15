// Pure, import-free helpers for the simplified atlas: localized relation group
// labels, search matching (Arabic-aware), label wrapping (no truncation) and
// URL builders. Kept free of imports so Node tests can load it directly.

export type AtlasLang = "ar" | "en" | "fr";

export const ATLAS_TYPE_ORDER = [
  "broader",
  "narrower",
  "related",
  "exact_match",
  "close_match",
  "part_of",
  "used_in",
  "supports",
  "precedes",
  "translation_of",
];

export const ATLAS_BASE_TYPE_LABELS: Record<string, Record<AtlasLang, string>> = {
  broader: { ar: "أعم", en: "Broader", fr: "Plus général" },
  narrower: { ar: "أخص", en: "Narrower", fr: "Plus spécifique" },
  related: { ar: "مرتبط", en: "Related", fr: "Associé" },
  exact_match: { ar: "مطابق تام", en: "Exact match", fr: "Correspondance exacte" },
  close_match: { ar: "مطابق قريب", en: "Close match", fr: "Correspondance proche" },
  part_of: { ar: "جزء من", en: "Part of", fr: "Partie de" },
  used_in: { ar: "يُستخدم في", en: "Used in", fr: "Utilisé dans" },
  supports: { ar: "يدعم", en: "Supports", fr: "Soutient" },
  precedes: { ar: "يمهّد لـ", en: "Precedes", fr: "Précède" },
  translation_of: { ar: "ترجمة", en: "Translation of", fr: "Traduction de" },
};

/** Visible buddies per group on the map/list, and the "show more" step. */
export const ATLAS_PER_GROUP = 4;
export const ATLAS_PER_GROUP_MORE = 8;
export const ATLAS_MAX_NEIGHBOURS = 16;
export const ATLAS_MAX_NEIGHBOURS_MORE = 24;
export const ATLAS_GROUP_VIEW_MAX = 40;

export function atlasTypeRank(code: string): number {
  const index = ATLAS_TYPE_ORDER.indexOf(code);
  return index === -1 ? 99 : index;
}

/** Base relation types get a localized group name; custom types keep their stored label. */
export function atlasGroupLabel(code: string, lang: AtlasLang, fallback?: string | null): string {
  const base = ATLAS_BASE_TYPE_LABELS[code];
  if (base) return base[lang];
  const label = String(fallback ?? "").trim();
  return label || code;
}

/** Lowercase + Arabic letter/diacritic folding for lenient search. */
export function normalizeAtlasText(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

export function atlasMatches(
  query: string,
  texts: Array<string | null | undefined>,
  code: string
): boolean {
  const q = normalizeAtlasText(query);
  if (!q) return true;
  const hay = normalizeAtlasText([code, ...texts.filter(Boolean)].join(" "));
  return hay.includes(q);
}

/** Wrap a full label into readable lines. Never truncates; every character is kept. */
export function wrapAtlasLabel(text: string, maxChars = 18): string[] {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return [""];
  const lines: string[] = [];
  let line = "";
  const flush = () => {
    if (line) {
      lines.push(line);
      line = "";
    }
  };
  for (const word of clean.split(" ")) {
    const chars = [...word];
    if (chars.length > maxChars) {
      flush();
      for (let i = 0; i < chars.length; i += maxChars) {
        lines.push(chars.slice(i, i + maxChars).join(""));
      }
      continue;
    }
    const candidate = line ? `${line} ${word}` : word;
    if ([...candidate].length > maxChars) {
      flush();
      line = word;
    } else {
      line = candidate;
    }
  }
  flush();
  return lines.length ? lines : [clean];
}

export interface AtlasQueryInput {
  focus?: string;
  group?: string;
  more?: boolean;
  q?: string;
  lang?: string;
}

/** Stable /atlas URL builder. `lang` is only written when it is not Arabic. */
export function atlasUrl(params: AtlasQueryInput): string {
  const query = new URLSearchParams();
  if (params.focus) query.set("focus", params.focus);
  if (params.group) query.set("group", params.group);
  if (params.more) query.set("more", "1");
  const search = String(params.q ?? "").trim();
  if (search) query.set("q", search);
  if (params.lang && params.lang !== "ar") query.set("lang", params.lang);
  const value = query.toString();
  return `/atlas${value ? `?${value}` : ""}`;
}
