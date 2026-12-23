// Glossary filters for /glossary (issue #8): review state, thematic gate
// ("البوابة" — the four portal gates from the home page, resolved by the real
// concept identifier) and the display density (detailed / compact).
// Pure helpers shared by the route, the precomputed glossary view and tests.

export const GLOSSARY_GATE_EXT: Record<string, string> = {
  cataloguing: "lis:cataloguing",
  standards: "lis:marc21",
  retrieval: "lis:information-retrieval",
  knowledge: "lis:library-information-science"
};

export const GLOSSARY_GATE_KEYS = Object.keys(GLOSSARY_GATE_EXT);

export const GLOSSARY_REVIEW_STATES = ["verified", "needs_evidence", "unverified", "excluded"] as const;

export type GlossaryReviewState = (typeof GLOSSARY_REVIEW_STATES)[number];
export type GlossaryViewMode = "detailed" | "compact";

export interface GlossaryFilters {
  review: GlossaryReviewState | "";
  gate: string;
  view: GlossaryViewMode;
}

/** Read the shareable filter state from the URL; unknown values are ignored. */
export function parseGlossaryFilters(params: URLSearchParams): GlossaryFilters {
  const reviewRaw = (params.get("review") ?? "").trim();
  const review = (GLOSSARY_REVIEW_STATES as readonly string[]).includes(reviewRaw)
    ? (reviewRaw as GlossaryReviewState)
    : "";
  const gateRaw = (params.get("gate") ?? "").trim();
  const gate = Object.prototype.hasOwnProperty.call(GLOSSARY_GATE_EXT, gateRaw) ? gateRaw : "";
  const view: GlossaryViewMode = (params.get("view") ?? "").trim() === "compact" ? "compact" : "detailed";
  return { review, gate, view };
}

/** Gate keys for a concept, from its real external identifiers. */
export function gateKeysForIdentifiers(
  identifiers: Array<{ external_key?: string | null; identifier?: string | null }> | undefined | null
): string[] {
  if (!identifiers?.length) return [];
  const out: string[] = [];
  for (const [key, ext] of Object.entries(GLOSSARY_GATE_EXT)) {
    if (identifiers.some((id) => id.external_key === ext || id.identifier === ext)) out.push(key);
  }
  return out;
}

export interface FilterableGlossaryEntry {
  trustState?: string | null;
  gateKeys?: string[] | null;
}

/** True when one entry passes the active review/gate filters. */
export function entryMatchesGlossaryFilters(entry: FilterableGlossaryEntry, filters: Pick<GlossaryFilters, "review" | "gate">): boolean {
  if (filters.review) {
    const state = entry.trustState ?? "unverified";
    if (state !== filters.review) return false;
  }
  if (filters.gate) {
    const keys = entry.gateKeys ?? [];
    if (!keys.includes(filters.gate)) return false;
  }
  return true;
}
