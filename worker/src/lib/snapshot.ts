// Public read snapshot: the static copy of published museum content.
//
// D1 stays the write/edit database (admin, import, publish, review).
// Public reads use this JSON instead. It is built by one export
// (scripts/export-snapshot.mjs) and stored in Cloudflare KV
// (namespace SAL_SNAPSHOT). The build reads D1 once; normal page
// traffic reads no D1 rows at all.
//
// Shape: versioned JSON. One KV value holds at most 25 MiB, so a large
// snapshot is split into parts: `catalogue:0`, `catalogue:1`, ... with an
// index at `catalogue` ({"parts": N}). The previous snapshot lives under
// the `catalogue_prev` prefix in the same layout. Reads fetch the whole
// snapshot once per isolate (60s cache in memory, plus edge cache on the
// pages), so KV read operations stay far below the free daily limit.

import { setSnapshotFingerprint } from "./public-cache";

export type Lang = "ar" | "en" | "fr";

export interface SnapshotLabel { lang: string; type: string; text: string; text_normalized?: string }
export interface SnapshotStatement { id: number; lang: string; type: string; text: string; authorship: string; text_normalized?: string; reviewed_at?: string | null; responsible_agent?: string | null; reviewer_agent_type?: string | null }
export interface SnapshotRelation { type: string; direction: "outgoing" | "incoming"; other_id: string; other_url: string }
export interface SnapshotSourceRef { source_id: string; title: string; year: number | null; source_type: string; locator: string | null; author?: string | null; publisher?: string | null; license?: string | null; access_note?: string | null; identifier?: string | null; url?: string | null }
export interface SnapshotEvidence { statement_id: number; locator: string | null; evidence_type: string; evidence_role: string; sources: SnapshotSourceRef[] }
export interface SnapshotIdentifier { scheme: string; identifier: string; external_key: string | null }
export interface SnapshotTagRef { id: string; label: string; lang?: string; text?: string; text_normalized?: string; reuse_count?: number; kind?: string }
export interface SnapshotEditorial { terminological_status: string | null; translation_review_status: string | null; classification_review_status: string | null; source_release: string | null }
export interface SnapshotConcept {
  id: number;
  public_id: string;
  canonical_url: string;
  canonical_slug?: string;
  publication_date?: string | null;
  version_identifier?: string | null;
  page_title: string;
  concept_class: string | null;
  scope: string | null;
  updated_at: string | null;
  labels: SnapshotLabel[];
  statements: SnapshotStatement[];
  relations: SnapshotRelation[];
  identifiers: SnapshotIdentifier[];
  evidence: SnapshotEvidence[];
  tags?: SnapshotTagRef[];
  editorial?: SnapshotEditorial | null;
}
export interface SnapshotSource {
  public_id: string; title: string; author: string | null; publisher: string | null;
  year: number | null; source_type: string; identifier: string | null; url: string | null;
  access_note: string | null; license: string | null;
}
export interface SnapshotStats {
  concepts_published: number; concepts_draft: number; labels_published: number;
  statements_published: number; statements_ai_draft_published: number;
  relations_approved: number; relations_draft: number; sources: number;
}
export interface Snapshot {
  format: "sal-catalogue-snapshot";
  version: 1;
  built_at: string;
  stats: SnapshotStats;
  featured_id: string;
  latest_ids: string[];
  home_sources: Array<{ title: string; year: number | null; source_type: string; url: string | null }>;
  gates: Array<{ ext: string; public_id: string; rel_count: number; ar: string }>;
  concepts: SnapshotConcept[];
  relations: Array<{ from_id: string; to_id: string; type: string }>;
  sources: SnapshotSource[];
  used_by: Record<string, number>;
  relation_types: Array<{ code: string; label: string; vocabulary: string; color: string | null }>;
  schemes: Array<{ code: string; title: string }>;
  tags: Array<{ id: string; label: string; concept_count: number; lang?: string; text?: string; text_normalized?: string; kind?: string }>;
  tag_concepts: Array<{ tag_id: string; public_id: string; canonical_url: string }>;
  placements: Array<{ concept_id: number; scheme_id: number; public_id: string; node_id?: number; is_primary?: boolean; sort_order?: number }>;
  scheme_nodes: Array<{ id: number; scheme_id: number; code: string | null; title: string | null; parent_id: number | null; slug?: string; node_label?: string; notation?: string | null; sort_order?: number }>;
  schemes_full?: Array<{ id: number; code: string; title: string; language: string | null; scope: string; scheme_type: string; description: string | null }>;
}

export const SNAPSHOT_KEY = "catalogue";
export const SNAPSHOT_FALLBACK_KEY = "catalogue_prev";
export const BUILD_STATUS_KEY = "build_status";
/** Max bytes per KV value part (KV limit is 25 MiB; stay below it). */
export const SNAPSHOT_PART_BYTES = 8 * 1024 * 1024;

export interface SnapshotIndex { parts: number }

/** Split a JSON body into KV parts and the index value that points to them. */
export function splitSnapshotBody(body: string): { index: string; parts: string[] } {
  const enc = new TextEncoder();
  const bytes = enc.encode(body);
  if (bytes.byteLength <= SNAPSHOT_PART_BYTES) {
    return { index: body, parts: [body] };
  }
  const parts: string[] = [];
  let start = 0;
  while (start < bytes.byteLength) {
    let end = Math.min(start + SNAPSHOT_PART_BYTES, bytes.byteLength);
    // Do not split a multi-byte UTF-8 sequence: back up to a lead byte.
    while (end > start && end < bytes.byteLength && (bytes[end]! & 0xc0) === 0x80) end -= 1;
    parts.push(new TextDecoder().decode(bytes.subarray(start, end)));
    start = end;
  }
  return { index: JSON.stringify({ parts: parts.length } satisfies SnapshotIndex), parts };
}

async function readPrefixed(kv: KVNamespace, prefix: string): Promise<Snapshot | null> {
  const indexText = await kv.get(prefix);
  if (!indexText) return null;
  let body = indexText;
  let parsedIndex: Partial<SnapshotIndex> | null = null;
  try { parsedIndex = JSON.parse(indexText) as Partial<SnapshotIndex>; } catch { /* single-part layout */ }
  if (parsedIndex && typeof parsedIndex.parts === "number" && parsedIndex.parts > 0) {
    const chunks: string[] = [];
    for (let i = 0; i < parsedIndex.parts; i++) {
      const part = await kv.get(`${prefix}:${i}`);
      if (part === null) throw new Error(`snapshot part missing: ${prefix}:${i}`);
      chunks.push(part);
    }
    body = chunks.join("");
  }
  const snapshot = JSON.parse(body) as Snapshot;
  if (snapshot?.format !== "sal-catalogue-snapshot") return null;
  return snapshot;
}

/** One internal retry for a failed KV snapshot read (network/KV hiccup or
 *  a missing part); a missing snapshot (null) is not an error. */
async function readPrefixedWithRetry(kv: KVNamespace, prefix: string): Promise<Snapshot | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await readPrefixed(kv, prefix);
    } catch (error) {
      if (attempt === 1) {
        console.error("snapshot read failed", prefix, error instanceof Error ? error.message : String(error));
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  }
  return null;
}

/** Store a snapshot body under a prefix, replacing any older parts. */
export async function storePrefixed(kv: KVNamespace, prefix: string, body: string): Promise<void> {
  const { index, parts } = splitSnapshotBody(body);
  for (let i = 0; i < parts.length; i++) {
    await kv.put(`${prefix}:${i}`, parts[i]!);
  }
  await kv.put(prefix, index);
}

async function readRawPrefixed(kv: KVNamespace, prefix: string): Promise<string | null> {
  try {
    const indexText = await kv.get(prefix);
    if (!indexText) return null;
    try {
      const parsed = JSON.parse(indexText) as Partial<SnapshotIndex>;
      if (parsed && typeof parsed.parts === "number" && parsed.parts > 0) {
        const chunks: string[] = [];
        for (let i = 0; i < parsed.parts; i++) {
          const part = await kv.get(`${prefix}:${i}`);
          if (part === null) return null;
          chunks.push(part);
        }
        return chunks.join("");
      }
    } catch { /* single-part layout */ }
    return indexText;
  } catch {
    return null;
  }
}

let memory: Promise<Snapshot | null> | null = null;
let memoryAt = 0;
let lastGood: Snapshot | null = null;
const CACHE_TTL_MS = 60_000;

/** Load the snapshot once per isolate; null means no snapshot yet.
 *  A null result is rechecked after a minute so the first export after
 *  deploy is picked up without a redeploy. A found snapshot is also
 *  reloaded after a minute so a rebuild lands without a redeploy.
 *
 *  Memory note (Workers Free has a 128 MB limit): the production snapshot
 *  is ~15.5 MB of JSON across two 8 MB KV parts. Loading `catalogue` and
 *  `catalogue_prev` together and parsing both peaked over the limit and
 *  killed cold isolates (Cloudflare 1102). Read the current snapshot only;
 *  the fallback is read ONLY when the current one is missing or empty.
 *  Keep the last good parsed snapshot if a reload fails. */
export function loadSnapshot(kv: KVNamespace | undefined): Promise<Snapshot | null> {
  if (!kv) return Promise.resolve(null);
  if (!memory || Date.now() - memoryAt > CACHE_TTL_MS) {
    memoryAt = Date.now();
    memory = (async () => {
      try {
        const current = await readPrefixedWithRetry(kv, SNAPSHOT_KEY);
        // An empty catalogue snapshot (e.g. a rebuild that raced ahead of the
        // first published concept) must not blank public pages while a good
        // previous snapshot exists: keep serving the fallback until a
        // non-empty build lands. A truly empty museum still returns current.
        const usable = current && (current.concepts?.length ?? 0) > 0;
        if (usable) {
          lastGood = current;
          setSnapshotFingerprint(current.built_at ?? "");
          return current;
        }
        let fallback: Snapshot | null = null;
        try {
          fallback = await readPrefixedWithRetry(kv, SNAPSHOT_FALLBACK_KEY);
        } catch { /* fallback is optional */ }
        const snapshot = (fallback && (fallback.concepts?.length ?? 0) > 0 ? fallback : null) ?? fallback ?? current ?? lastGood;
        if (snapshot) lastGood = snapshot;
        setSnapshotFingerprint(snapshot?.built_at ?? "");
        return snapshot;
      } catch (error) {
        console.error("snapshot load failed", error instanceof Error ? error.message : String(error));
        if (lastGood) {
          setSnapshotFingerprint(lastGood.built_at ?? "");
          return lastGood;
        }
        return null;
      }
    })();
  }
  return memory;
}

export { readRawPrefixed };

export function resetSnapshotCache(): void {
  memory = null;
  memoryAt = 0;
}

/** Refresh the public-cache fingerprint from the tiny `build_status` KV
 *  value instead of parsing the whole snapshot. Called before the cache
 *  lookup; keeps rebuilt pages from being served stale without paying the
 *  full snapshot CPU cost on every request. */
export async function refreshSnapshotFingerprint(kv: KVNamespace | undefined): Promise<void> {
  if (!kv) return;
  try {
    const raw = await kv.get(BUILD_STATUS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { built_at?: unknown };
    if (typeof parsed.built_at === "string" && parsed.built_at) setSnapshotFingerprint(parsed.built_at);
  } catch {
    // Fingerprint is an optimisation; a miss must never fail a request.
  }
}
