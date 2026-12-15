// Read helpers over the KV snapshot: the only data source for public
// pages, search and the assistant. No D1 reads here. When the snapshot
// is missing, callers fall back to the busy page (never a raw 500).

import { loadSnapshot, type Snapshot, type SnapshotConcept } from "./snapshot";

export async function snap(env: { SAL_SNAPSHOT?: KVNamespace }): Promise<Snapshot | null> {
  return loadSnapshot(env.SAL_SNAPSHOT);
}

export function conceptByPublicId(snapshot: Snapshot, publicId: string): SnapshotConcept | null {
  return snapshot.concepts.find((c) => c.public_id === publicId) ?? null;
}
export function conceptById(snapshot: Snapshot, id: number): SnapshotConcept | null {
  return snapshot.concepts.find((c) => c.id === id) ?? null;
}
export function conceptByExternalKey(snapshot: Snapshot, key: string): SnapshotConcept | null {
  return (
    snapshot.concepts.find((c) =>
      c.identifiers?.some((i) => i.external_key === key || i.identifier === key)
    ) ?? null
  );
}

export function prefLabel(concept: SnapshotConcept, lang?: string): string {
  const pick =
    (lang ? concept.labels.find((l) => l.type === "preferred" && l.lang === lang) : undefined) ??
    concept.labels.find((l) => l.type === "preferred" && l.lang === "ar") ??
    concept.labels.find((l) => l.type === "preferred" && l.lang === "en") ??
    concept.labels.find((l) => l.type === "preferred") ??
    concept.labels[0];
  return pick?.text ?? concept.page_title ?? concept.public_id;
}

export function labelIn(concept: SnapshotConcept, lang: string): string {
  return concept.labels.find((l) => l.type === "preferred" && l.lang === lang)?.text ?? "";
}

export function definitionIn(concept: SnapshotConcept, lang: string): string {
  return concept.statements.find((st) => st.type === "definition" && st.lang === lang)?.text ?? "";
}
export function anyDefinition(concept: SnapshotConcept): string {
  return (
    concept.statements.find((st) => st.type === "definition" && st.lang === "ar")?.text ??
    concept.statements.find((st) => st.type === "definition")?.text ??
    ""
  );
}

export interface SnapNeighbour {
  other_id: number;
  other_pub: string;
  other_url: string;
  rel: string;
  other_ar: string | null;
  other_en: string | null;
}

export function neighboursOfSnap(
  snapshot: Snapshot,
  concept: SnapshotConcept,
  limit = 14
): SnapNeighbour[] {
  const out: SnapNeighbour[] = [];
  for (const rel of concept.relations ?? []) {
    const other = conceptByPublicId(snapshot, rel.other_id);
    if (!other) continue;
    out.push({
      other_id: other.id,
      other_pub: other.public_id,
      other_url: other.canonical_url,
      rel: rel.type,
      other_ar: labelIn(other, "ar") || null,
      other_en: labelIn(other, "en") || null,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export interface SnapPathNode {
  publicId: string;
  label: string;
  href: string;
  rel: string;
}

export function discoveryPathSnap(
  snapshot: Snapshot,
  start: SnapshotConcept,
  opts: { lang: string; base: string; langSuffix: string },
  maxSteps = 4
): SnapPathNode[] {
  const seen = new Set<string>([start.public_id]);
  const nodes: SnapPathNode[] = [
    {
      publicId: start.public_id,
      label: prefLabel(start, opts.lang),
      href: `${start.canonical_url ?? `${opts.base}c/${start.public_id}`}${opts.langSuffix}`,
      rel: "start",
    },
  ];
  let cur = start;
  for (let step = 0; step < maxSteps && nodes.length < 5; step++) {
    const ns = neighboursOfSnap(snapshot, cur, 20).filter((n) => !seen.has(n.other_pub));
    if (!ns.length) break;
    const pick =
      ns.find((n) => n.rel === "broader") ??
      ns.find((n) => n.rel === "narrower") ??
      ns.find((n) => n.rel === "related") ??
      ns[0]!;
    seen.add(pick.other_pub);
    const lbl =
      opts.lang === "en"
        ? pick.other_en ?? pick.other_ar ?? pick.other_pub
        : pick.other_ar ?? pick.other_en ?? pick.other_pub;
    nodes.push({ publicId: pick.other_pub, label: String(lbl), href: `${pick.other_url}${opts.langSuffix}`, rel: pick.rel });
    const next = conceptByPublicId(snapshot, pick.other_pub);
    if (!next) break;
    cur = next;
  }
  return nodes;
}
