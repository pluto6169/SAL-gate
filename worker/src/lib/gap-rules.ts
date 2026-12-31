// Pure, data-only rules for Gap Radar. No AI, no external calls.
// All numbers come from rows passed in from D1 (or from the sitemap snapshot).

import { normalizeArabic } from "./arabic.ts";

export interface GapConceptRow {
  id: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
  updated_at?: string;
}

export interface GapTextRow {
  concept_id: number;
  lang: string;
  text: string;
}

export interface LanguageMissing {
  lang: string;
  missing: string[];
}

export interface LanguageGapItem {
  concept_id: number;
  public_id: string;
  canonical_url: string;
  title: string;
  impact: number;
  missing_count: number;
  missing_label_count: number;
  missing_definition_count: number;
  missing: LanguageMissing[];
}

export const GAP_LANGS = ["ar", "en", "fr"] as const;

export function computeLanguageGaps(
  concepts: GapConceptRow[],
  labels: GapTextRow[],
  definitions: GapTextRow[]
): LanguageGapItem[] {
  const labelSet = new Set<string>();
  for (const row of labels) {
    if (row.text && row.text.trim()) labelSet.add(`${row.concept_id}:${row.lang}`);
  }
  const defSet = new Set<string>();
  for (const row of definitions) {
    if (row.text && row.text.trim()) defSet.add(`${row.concept_id}:${row.lang}`);
  }
  const out: LanguageGapItem[] = [];
  for (const concept of concepts) {
    const missing: LanguageMissing[] = [];
    let missingLabels = 0;
    let missingDefs = 0;
    for (const lang of GAP_LANGS) {
      const items: string[] = [];
      if (!labelSet.has(`${concept.id}:${lang}`)) {
        items.push("label");
        missingLabels += 1;
      }
      if (!defSet.has(`${concept.id}:${lang}`)) {
        items.push("definition");
        missingDefs += 1;
      }
      if (items.length) missing.push({ lang, missing: items });
    }
    if (!missing.length) continue;
    out.push({
      concept_id: concept.id,
      public_id: concept.public_id,
      canonical_url: concept.canonical_url || `/c/${concept.public_id}`,
      title: concept.page_title,
      impact: missingLabels + missingDefs,
      missing_count: missing.length,
      missing_label_count: missingLabels,
      missing_definition_count: missingDefs,
      missing,
    });
  }
  return out.sort((a, b) => b.impact - a.impact || a.public_id.localeCompare(b.public_id));
}

export interface RelationEdgeRow {
  from_concept_id: number;
  to_concept_id: number;
  relation_type?: string;
}

export interface RelationConceptItem {
  concept_id: number;
  public_id: string;
  canonical_url: string;
  title: string;
  impact: number;
  degree: number;
}

export interface RelationComponentItem {
  id: string;
  impact: number;
  size: number;
  edges: number;
  members: Array<{ concept_id: number; public_id: string; canonical_url: string; title: string }>;
}

export interface RelationGapResult {
  orphans: RelationConceptItem[];
  isolated: RelationConceptItem[];
  components: RelationComponentItem[];
  degreeById: Record<number, number>;
}

export function computeRelationGaps(
  concepts: GapConceptRow[],
  edges: RelationEdgeRow[]
): RelationGapResult {
  const byId = new Map<number, GapConceptRow>();
  for (const c of concepts) byId.set(c.id, c);
  const degree = new Map<number, number>();
  for (const c of concepts) degree.set(c.id, 0);
  const adjacency = new Map<number, Set<number>>();
  for (const c of concepts) adjacency.set(c.id, new Set<number>());
  const validEdges: Array<{ from: number; to: number }> = [];
  for (const edge of edges) {
    if (!byId.has(edge.from_concept_id) || !byId.has(edge.to_concept_id)) continue;
    if (edge.from_concept_id === edge.to_concept_id) continue;
    validEdges.push({ from: edge.from_concept_id, to: edge.to_concept_id });
    degree.set(edge.from_concept_id, (degree.get(edge.from_concept_id) ?? 0) + 1);
    degree.set(edge.to_concept_id, (degree.get(edge.to_concept_id) ?? 0) + 1);
    adjacency.get(edge.from_concept_id)!.add(edge.to_concept_id);
    adjacency.get(edge.to_concept_id)!.add(edge.from_concept_id);
  }
  const itemFor = (c: GapConceptRow, deg: number): RelationConceptItem => ({
    concept_id: c.id,
    public_id: c.public_id,
    canonical_url: c.canonical_url || `/c/${c.public_id}`,
    title: c.page_title,
    impact: 1,
    degree: deg,
  });
  const orphans: RelationConceptItem[] = [];
  const isolated: RelationConceptItem[] = [];
  for (const c of concepts) {
    const deg = degree.get(c.id) ?? 0;
    if (deg === 0) orphans.push(itemFor(c, 0));
    else if (deg === 1) isolated.push(itemFor(c, 1));
  }
  orphans.sort((a, b) => a.public_id.localeCompare(b.public_id));
  isolated.sort((a, b) => a.public_id.localeCompare(b.public_id));

  const seen = new Set<number>();
  const components: RelationComponentItem[] = [];
  for (const start of concepts) {
    if (seen.has(start.id)) continue;
    const stack = [start.id];
    const members: number[] = [];
    seen.add(start.id);
    while (stack.length) {
      const id = stack.pop()!;
      members.push(id);
      for (const next of adjacency.get(id) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    if (members.length < 2) continue;
    const memberSet = new Set(members);
    let edgeCount = 0;
    for (const edge of validEdges) {
      if (memberSet.has(edge.from) && memberSet.has(edge.to)) edgeCount += 1;
    }
    const memberItems = members
      .map((id) => byId.get(id)!)
      .filter(Boolean)
      .map((c) => ({ concept_id: c.id, public_id: c.public_id, canonical_url: c.canonical_url || `/c/${c.public_id}`, title: c.page_title }))
      .sort((a, b) => a.public_id.localeCompare(b.public_id));
    components.push({
      id: "component:" + memberItems[0]!.public_id,
      impact: members.length,
      size: members.length,
      edges: edgeCount,
      members: memberItems,
    });
  }
  components.sort((a, b) => b.size - a.size || a.id.localeCompare(b.id));
  // The largest connected component is the main graph; the report lists
  // separate connected groups (size >= 2) that are not the main component.
  const separate = components.length > 1 ? components.slice(1) : [];
  return { orphans, isolated, components: separate, degreeById: Object.fromEntries(degree) };
}

export function compareSitemapSets(
  publishedIds: string[],
  sitemapIds: string[]
): { missing: string[]; stale: string[] } {
  const published = new Set(publishedIds);
  const sitemap = new Set(sitemapIds);
  const missing = [...published].filter((id) => !sitemap.has(id)).sort();
  const stale = [...sitemap].filter((id) => !published.has(id)).sort();
  return { missing, stale };
}

export interface NearestConceptLabelRow {
  concept_id: number;
  public_id: string;
  canonical_url: string;
  title: string;
  lang: string;
  text: string;
}

export interface NearestConceptResult {
  concept_id: number;
  public_id: string;
  canonical_url: string;
  title: string;
  matched_label: string;
  lang: string;
  similarity: number;
}

export function levenshtein(a: string, b: string): number {
  const s = Array.from(a);
  const t = Array.from(b);
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  let prev = new Array<number>(t.length + 1);
  let cur = new Array<number>(t.length + 1);
  for (let j = 0; j <= t.length; j += 1) prev[j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    cur[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    const swap = prev;
    prev = cur;
    cur = swap;
  }
  return prev[t.length]!;
}

function labelScore(queryNorm: string, queryTokens: string[], labelNorm: string): number {
  if (!queryNorm || !labelNorm) return 0;
  if (labelNorm === queryNorm) return 1;
  if (labelNorm.length >= 3 && (labelNorm.includes(queryNorm) || queryNorm.includes(labelNorm))) return 0.9;
  const labelTokens = labelNorm.split(" ").filter(Boolean);
  let overlap = 0;
  for (const token of queryTokens) {
    if (labelTokens.some((word) => word === token || (token.length >= 3 && word.startsWith(token)) || (word.length >= 3 && token.length >= 3 && token.startsWith(word)))) {
      overlap += 1;
    }
  }
  let best = 0;
  if (overlap > 0) {
    const denom = Math.max(queryTokens.length, labelTokens.length, 1);
    best = 0.5 + 0.35 * (overlap / denom);
  }
  const maxLen = Math.max(Array.from(queryNorm).length, Array.from(labelNorm).length, 1);
  const sim = 1 - levenshtein(queryNorm, labelNorm) / maxLen;
  if (sim >= 0.62) best = Math.max(best, Math.min(0.85, sim));
  return best;
}

export function nearestConcept(
  queryNorm: string,
  labelRows: NearestConceptLabelRow[]
): NearestConceptResult | null {
  const q = normalizeArabic(queryNorm);
  if (!q) return null;
  const queryTokens = q.split(" ").filter(Boolean);
  let best: NearestConceptResult | null = null;
  for (const row of labelRows) {
    const norm = normalizeArabic(row.text);
    const score = labelScore(q, queryTokens, norm);
    if (score <= 0) continue;
    if (!best || score > best.similarity || (score === best.similarity && row.public_id.localeCompare(best.public_id) < 0)) {
      best = {
        concept_id: row.concept_id,
        public_id: row.public_id,
        canonical_url: row.canonical_url || `/c/${row.public_id}`,
        title: row.title,
        matched_label: row.text,
        lang: row.lang,
        similarity: Math.round(score * 100) / 100,
      };
    }
  }
  if (!best || best.similarity < 0.33) return null;
  return best;
}

// Remove anything that looks like personal data (email, URL, long digit
// runs) before a zero-result query is stored. No IP, user id or session id.
export function sanitizeZeroQuery(raw: string): { query_display: string; query_normalized: string } | null {
  let text = String(raw || "").trim();
  if (!text) return null;
  text = text
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, " ")
    .replace(/https?:\/\/\S+|www\.\S+/gi, " ")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  const display = Array.from(text).slice(0, 120).join("");
  const normalized = normalizeArabic(display).slice(0, 120).trim();
  if (!normalized || normalized.replace(/ /g, "").length < 2) return null;
  return { query_display: display, query_normalized: normalized };
}

export function csvEscape(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
