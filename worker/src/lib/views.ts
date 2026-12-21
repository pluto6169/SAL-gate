// Compact read views over the public snapshot.
//
// The full snapshot is ~15.5 MB of JSON (854 concepts, 5.2k statements and
// 22k evidence source refs). Parsing it on a cold Workers Free isolate costs
// ~35-45 ms of CPU, over the 10 ms free budget, so cold requests were killed
// with Cloudflare 1102. These views are small, precomputed JSON documents
// written by the same rebuild that writes the snapshot. Routes that only need
// list/search data read one small view instead of the whole snapshot.
//
// Existing KV keys (`catalogue`, `catalogue:0..N`, `catalogue_prev`, the
// public Cache API keys) are unchanged. Views are additive keys in the same
// namespace; when a view is missing (local seed, first deploy) routes fall
// back to the full snapshot.

import { normalizeArabic } from "./arabic";
import type { Env } from "../types";
import type { Snapshot, SnapshotConcept } from "./snapshot";
import { deriveTrustState, type TrustState } from "./components";
import { gateKeysForIdentifiers } from "./glossary-filters";

export const VIEW_GLOSSARY_KEY = "catalogue_view:glossary";
export const VIEW_TAGS_KEY = "catalogue_view:tags";
export const VIEW_SEARCH_KEY = "catalogue_view:search";

export interface GlossaryViewEntry {
  public_id: string;
  canonical_url: string;
  page_title: string;
  conceptClass: string | null;
  relationCount: number;
  updatedAt: string | null;
  labels: Record<string, string>;
  definitions: Record<string, string>;
  allLabels: Array<{ lang: string; type: string; text: string; norm?: string }>;
  searchText: string;
  sourceIds: string[];
  tagNorms: string[];
  trustState?: TrustState;
  sourceCount?: number;
  /** Thematic gate keys (issue #8), from identifiers external_key lis:*. */
  gateKeys?: string[];
}

export interface GlossaryView {
  total: number;
  entries: GlossaryViewEntry[];
  types: string[];
  sources: Array<{ id: string; title: string; count: number }>;
  tags: Array<{ slug: string; text: string; lang: string; count: number }>;
}

export interface TagsView {
  tags: Snapshot["tags"];
  tagConcepts: Snapshot["tag_concepts"];
  concepts: Array<{
    public_id: string;
    canonical_url: string;
    page_title: string;
    concept_class: string | null;
    labels: Array<{ lang: string; type: string; text: string }>;
    statements: Array<{ lang: string; type: string; text: string }>;
    tags: Array<{ lang?: string; text?: string; label?: string; text_normalized?: string; kind?: string }>;
    relationCount: number;
  }>;
}

export interface SearchViewDoc {
  id: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
  concept_class: string | null;
  updated_at: string | null;
  labels: Array<{ lang: string; type: string; text: string; text_normalized?: string }>;
  statements: Array<{ id: number; lang: string; type: string; text: string; text_normalized?: string }>;
  tags: Array<{ lang?: string; text?: string; label?: string; text_normalized?: string }>;
  evidence: Array<{ sources: Array<{ source_id: string; title: string }> }>;
}

export interface SearchView {
  docs: SearchViewDoc[];
  sources?: Array<{ public_id: string; title: string; author?: string | null; year?: number | null; source_type?: string }>;
  tags?: Array<{ slug: string; text: string; lang: string; count: number }>;
}

function firstSentence(text: string): string {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const mm = clean.match(/^[\s\S]*?[.!؟?](?=\s|$)/);
  return (mm ? mm[0] : clean).trim();
}

function preferredLabels(c: SnapshotConcept): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of c.labels) {
    if (l.type === "preferred" && ["ar", "en", "fr"].includes(l.lang) && !out[l.lang]) out[l.lang] = l.text;
  }
  return out;
}

function definitions(c: SnapshotConcept): Record<string, string> {
  const out: Record<string, string> = {};
  for (const st of c.statements) {
    if (st.type !== "definition" || !["ar", "en", "fr"].includes(st.lang) || out[st.lang]) continue;
    out[st.lang] = firstSentence(st.text);
  }
  return out;
}

export function buildGlossaryView(snapshot: Snapshot): GlossaryView {
  const sourceTitle = new Map(snapshot.sources.map((s) => [s.public_id, s.title]));
  const sourceCounts = new Map<string, number>();
  const entries: GlossaryViewEntry[] = [];
  for (const c of snapshot.concepts) {
    const labels = preferredLabels(c);
    const defs = definitions(c);
    const allLabels = c.labels.map((l) => ({
      lang: l.lang,
      type: l.type,
      text: l.text
    }));
    const sourceIds: string[] = [];
    const seenSources = new Set<string>();
    for (const ev of c.evidence ?? []) {
      for (const ref of ev.sources ?? []) {
        if (!ref.source_id || seenSources.has(ref.source_id)) continue;
        seenSources.add(ref.source_id);
        sourceIds.push(ref.source_id);
        sourceCounts.set(ref.source_id, (sourceCounts.get(ref.source_id) ?? 0) + 1);
      }
    }
    const tagNorms: string[] = [];
    const seenTags = new Set<string>();
    for (const tg of c.tags ?? []) {
      const norm = tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "");
      if (!norm || seenTags.has(norm)) continue;
      seenTags.add(norm);
      tagNorms.push(norm);
    }
    entries.push({
      public_id: c.public_id,
      canonical_url: c.canonical_url,
      page_title: c.page_title,
      conceptClass: c.concept_class,
      relationCount: c.relations?.length ?? 0,
      updatedAt: c.updated_at,
      labels,
      definitions: defs,
      allLabels,
      searchText: [...c.labels.map((l) => l.text), c.public_id].join(" "),
      sourceIds,
      tagNorms,
      trustState: deriveTrustState(c.statements.map((st) => ({
        authorship_type: st.authorship,
        reviewed_at: st.reviewed_at,
        reviewer_agent_type: st.reviewer_agent_type
      }))),
      sourceCount: sourceIds.length,
      gateKeys: gateKeysForIdentifiers(c.identifiers)
    });
  }
  const types = [...new Set(snapshot.concepts.map((c) => String(c.concept_class ?? "").trim()).filter(Boolean))].sort();
  const sources = [...sourceCounts.entries()]
    .map(([id, count]) => ({ id, title: sourceTitle.get(id) ?? id, count }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, "ar"));
  const tags = snapshot.tags
    .map((tg) => ({
      slug: encodeURIComponent(tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")),
      text: tg.text ?? tg.label ?? "",
      lang: tg.lang ?? "ar",
      count: tg.concept_count ?? 0
    }))
    .filter((t) => t.text);
  return { total: snapshot.concepts.length, entries, types, sources, tags };
}

export function buildTagsView(snapshot: Snapshot): TagsView {
  return {
    tags: snapshot.tags,
    tagConcepts: snapshot.tag_concepts,
    concepts: snapshot.concepts.map((c) => ({
      public_id: c.public_id,
      canonical_url: c.canonical_url,
      page_title: c.page_title,
      concept_class: c.concept_class,
      labels: c.labels.map((l) => ({ lang: l.lang, type: l.type, text: l.text })),
      statements: c.statements
        .filter((st) => st.type === "definition")
        .map((st) => ({ lang: st.lang, type: st.type, text: st.text })),
      tags: (c.tags ?? []).map((tg) => ({
        lang: tg.lang,
        text: tg.text ?? tg.label ?? "",
        text_normalized: tg.text_normalized,
        kind: (tg as { kind?: string }).kind
      })),
      relationCount: c.relations?.length ?? 0
    }))
  };
}

export function buildSearchView(snapshot: Snapshot): SearchView {
  return {
    docs: snapshot.concepts.map((c) => {
      const sources: Array<{ source_id: string; title: string }> = [];
      const seen = new Set<string>();
      for (const ev of c.evidence ?? []) {
        for (const ref of ev.sources ?? []) {
          if (!ref.source_id || seen.has(ref.source_id)) continue;
          seen.add(ref.source_id);
          sources.push({ source_id: ref.source_id, title: ref.title });
        }
      }
      return {
        id: c.id,
        public_id: c.public_id,
        canonical_url: c.canonical_url,
        page_title: c.page_title,
        concept_class: c.concept_class,
        updated_at: c.updated_at,
        labels: c.labels.map((l) => ({
          lang: l.lang,
          type: l.type,
          text: l.text
        })),
        statements: c.statements.map((st) => ({
          id: st.id,
          lang: st.lang,
          type: st.type,
          text: (st.text ?? "").slice(0, 240)
        })),
        tags: (c.tags ?? []).map((tg) => ({
          lang: tg.lang,
          text: tg.text ?? tg.label ?? "",
          text_normalized: tg.text_normalized
        })),
        evidence: [{ sources }]
      };
    }),
    sources: snapshot.sources.map((src) => ({
      public_id: src.public_id,
      title: src.title,
      author: src.author,
      year: src.year,
      source_type: src.source_type
    })),
    tags: snapshot.tags
      .map((tg) => ({
        slug: encodeURIComponent(tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")),
        text: tg.text ?? tg.label ?? "",
        lang: tg.lang ?? "ar",
        count: tg.concept_count ?? 0
      }))
      .filter((t) => t.text)
  };
}

const VIEW_CACHE_TTL_MS = 60_000;
const viewMemory = new Map<string, { at: number; value: any }>();

async function loadView<T>(env: Env, key: string): Promise<T | null> {
  if (!env.SAL_SNAPSHOT) return null;
  const now = Date.now();
  const cached = viewMemory.get(key);
  if (cached && now - cached.at < VIEW_CACHE_TTL_MS) return cached.value as T | null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const text = await env.SAL_SNAPSHOT.get(key);
      if (!text) {
        viewMemory.set(key, { at: now, value: null });
        return null;
      }
      const value = JSON.parse(text) as T;
      viewMemory.set(key, { at: now, value });
      return value;
    } catch (error) {
      if (attempt === 1) {
        console.error("view read failed", key, error instanceof Error ? error.message : String(error));
        if (cached) return cached.value as T | null;
        return null;
      }
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
  }
  return cached ? (cached.value as T | null) : null;
}

export function resetViewCache(): void { viewMemory.clear(); }

export function loadGlossaryView(env: Env): Promise<GlossaryView | null> {
  return loadView<GlossaryView>(env, VIEW_GLOSSARY_KEY);
}
export function loadTagsView(env: Env): Promise<TagsView | null> {
  return loadView<TagsView>(env, VIEW_TAGS_KEY);
}
export function loadSearchView(env: Env): Promise<SearchView | null> {
  return loadView<SearchView>(env, VIEW_SEARCH_KEY);
}

/** Write the compact views. Best-effort: a failed view write must not fail
 *  the snapshot rebuild; routes fall back to the full snapshot. */
export async function storeViews(env: Env, snapshot: Snapshot): Promise<void> {
  if (!env.SAL_SNAPSHOT || !(snapshot.concepts?.length ?? 0)) return;
  const kv = env.SAL_SNAPSHOT;
  const writes: Array<[string, unknown]> = [
    [VIEW_GLOSSARY_KEY, buildGlossaryView(snapshot)],
    [VIEW_TAGS_KEY, buildTagsView(snapshot)],
    [VIEW_SEARCH_KEY, buildSearchView(snapshot)]
  ];
  for (const [key, value] of writes) {
    try {
      await kv.put(key, JSON.stringify(value));
    } catch {
      // Keep the rebuild successful; the route falls back to the snapshot.
    }
  }
}
