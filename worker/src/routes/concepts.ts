import { apiError, json } from "../lib/responses";
import { conceptPlacements, type PlacementSummary } from "./schemes";
import { snap, conceptByPublicId, labelIn } from "../lib/snapshot-read";
import type { Snapshot, SnapshotConcept } from "../lib/snapshot";
import type { Env } from "../types";

function placementsFromSnapshot(snapshot: Snapshot, concept: SnapshotConcept): PlacementSummary[] {
  const out: PlacementSummary[] = [];
  const nodeById = new Map(snapshot.scheme_nodes.map((n) => [n.id, n] as const));
  for (const p of snapshot.placements) {
    if (p.concept_id !== concept.id) continue;
    const full = snapshot.schemes_full?.find((s) => s.id === p.scheme_id);
    const node = p.node_id !== undefined ? nodeById.get(p.node_id) : undefined;
    const path: Array<{ slug: string; node_label: string }> = [];
    let current = node;
    let guard = 0;
    while (current && guard < 100) {
      path.unshift({ slug: current.slug ?? "", node_label: current.node_label ?? "" });
      current = current.parent_id ? nodeById.get(current.parent_id) : undefined;
      guard += 1;
    }
    out.push({
      is_primary: Boolean(p.is_primary),
      node_id: p.node_id ?? 0,
      node_slug: node?.slug ?? "",
      node_label: node?.node_label ?? "",
      scheme_id: p.scheme_id,
      scheme_code: full?.code ?? "",
      scheme_title: full?.title ?? "",
      path,
    });
  }
  return out;
}

const LANGS = new Set(["ar", "en", "fr"]);

interface ConceptRow {
  id: number;
  public_id: string;
  canonical_slug: string;
  canonical_url: string;
  page_title: string;
  scope: string;
  concept_class: string;
  lifecycle_state: string;
  publication_date: string | null;
  version_identifier: string | null;
  updated_at: string;
}

interface LabelRow {
  concept_id: number;
  lang: string;
  label_type: string;
  text: string;
}

interface StatementRow {
  concept_id: number;
  lang: string;
  statement_type: string;
  authorship_type: string;
  text: string;
  status: string;
  reviewed_at: string | null;
  responsible_agent: string | null;
}

interface TagRow {
  concept_id: number;
  lang: string;
  text: string;
  text_normalized: string;
  reuse_count: number;
}

interface RelationRow {
  relation_type: string;
  from_concept_id: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
}

interface SourceRow {
  title: string;
  author: string | null;
  year: number | null;
  source_type: string;
  license: string | null;
  access_note: string | null;
}

const PUBLIC_CONCEPT_SELECT = `
  SELECT id, public_id, canonical_slug, canonical_url, page_title, scope,
         concept_class, lifecycle_state, publication_date, version_identifier,
         updated_at
  FROM concepts`;

function parseLimit(url: URL): number {
  const value = Number(url.searchParams.get("limit") ?? "20");
  if (!Number.isFinite(value) || value <= 0) return 20;
  return Math.min(Math.floor(value), 100);
}

function parseOffset(url: URL): number {
  const value = Number(url.searchParams.get("offset") ?? "0");
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

export interface PublicConcept {
  public_id: string;
  canonical_slug: string;
  canonical_url: string;
  page_title: string;
  scope: string;
  class: string;
  lifecycle_state: string;
  publication_date: string | null;
  version_identifier: string | null;
  updated_at: string;
  labels: Array<{ lang: string; label_type: string; text: string }>;
  statements: Array<{
    lang: string;
    statement_type: string;
    authorship_type: string;
    text: string;
    status: string;
    reviewed_at: string | null;
    responsible_agent: string | null;
  }>;
  tags: Array<{ lang: string; text: string; text_normalized: string; reuse_count: number; kind?: string }>;
  relations: Array<{
    type: string;
    direction: string;
    public_id: string;
    canonical_url: string;
    page_title: string;
    titles: Array<{ lang: string; text: string }>;
  }>;
  sources: SourceRow[];
  placements: PlacementSummary[];
  languages: string[];
  treeChildren?: Array<{ public_id: string; canonical_url: string; label: string; page_title: string }>;
}

function shape(concept: ConceptRow): PublicConcept {
  return {
    public_id: concept.public_id,
    canonical_slug: concept.canonical_slug,
    canonical_url: concept.canonical_url,
    page_title: concept.page_title,
    scope: concept.scope,
    class: concept.concept_class,
    lifecycle_state: concept.lifecycle_state,
    publication_date: concept.publication_date,
    version_identifier: concept.version_identifier,
    updated_at: concept.updated_at,
    labels: [],
    statements: [],
    tags: [],
    relations: [],
    sources: [],
    placements: [],
    languages: []
  };
}

function shapeFromSnapshot(c: SnapshotConcept, snapshot: Snapshot, lang: string | null): PublicConcept {
  const labels = c.labels
    .filter((l) => !lang || l.lang === lang)
    .map((l) => ({ lang: l.lang, label_type: l.type, text: l.text }));
  const statements = c.statements
    .filter((s) => !lang || s.lang === lang)
    .map((s) => ({
      lang: s.lang,
      statement_type: s.type,
      authorship_type: s.authorship,
      text: s.text,
      status: "approved",
      reviewed_at: s.reviewed_at ?? null,
      responsible_agent: s.responsible_agent ?? null,
    }));
  const tags = (c.tags ?? [])
    .map((tg) => ({
      lang: tg.lang ?? "",
      text: tg.text ?? tg.label ?? "",
      text_normalized: tg.text_normalized ?? "",
      reuse_count: tg.reuse_count ?? 0,
      kind: (tg as { kind?: string }).kind ?? "free",
    }));
  const languages = [...new Set(c.labels.filter((l) => l.type === "preferred").map((l) => l.lang))];
  const order: Record<string, number> = { ar: 0, en: 1, fr: 2 };
  languages.sort((a, b) => (order[a] ?? 3) - (order[b] ?? 3));
  // dedupe sources by title+year
  const seen = new Set<string>();
  const sources: SourceRow[] = [];
  for (const ev of c.evidence) {
    for (const s of ev.sources) {
      const key = `${s.title}|${s.year ?? ""}|${s.source_type}`;
      if (seen.has(key)) continue;
      seen.add(key);
      sources.push({ title: s.title, author: s.author ?? null, year: s.year, source_type: s.source_type, license: s.license ?? null, access_note: s.access_note ?? null });
    }
  }
  const relations = c.relations.map((r) => {
    const other = conceptByPublicId(snapshot, r.other_id);
    return {
      type: r.type,
      direction: r.direction,
      public_id: r.other_id,
      canonical_url: r.other_url,
      page_title: other?.page_title ?? "",
      titles: other ? other.labels.filter((l) => l.type === "preferred").map((l) => ({ lang: l.lang, text: l.text })) : [],
    };
  });
  return {
    public_id: c.public_id,
    canonical_slug: c.canonical_slug ?? c.public_id.toLowerCase(),
    canonical_url: c.canonical_url,
    page_title: c.page_title,
    scope: c.scope ?? "",
    class: c.concept_class ?? "",
    lifecycle_state: "published",
    publication_date: c.publication_date ?? null,
    version_identifier: c.version_identifier ?? null,
    updated_at: c.updated_at ?? "",
    labels,
    statements,
    tags,
    relations,
    sources,
    placements: placementsFromSnapshot(snapshot, c),
    languages,
  };
}

async function attachPublishedDetails(
  _env: Env,
  _rows: ConceptRow[],
  _lang: string | null
): Promise<PublicConcept[]> {
  return [];
}

export async function listConcepts(env: Env, url: URL): Promise<Response> {
  const lang = url.searchParams.get("lang");
  if (lang && !LANGS.has(lang)) {
    return apiError(400, "invalid_language", "lang must be ar, en or fr.");
  }
  const limit = parseLimit(url);
  const offset = parseOffset(url);
  const snapshot = await snap(env);
  if (!snapshot) return apiError(503, "snapshot_unavailable", "Catalogue snapshot is not available yet.");
  const sorted = [...snapshot.concepts].sort((a, b) => a.public_id.localeCompare(b.public_id));
  const items = sorted.slice(offset, offset + limit).map((c) => shapeFromSnapshot(c, snapshot, lang));
  return json({ items, limit, offset });
}

export async function loadConcept(env: Env | { SAL_SNAPSHOT?: KVNamespace }, publicId: string): Promise<PublicConcept | null> {
  if (!/^SAL-CON-[0-9]{6}$/.test(publicId)) return null;
  const snapshot = await snap(env as Env);
  if (!snapshot) return null;
  const c = conceptByPublicId(snapshot, publicId);
  if (!c) return null;
  return shapeFromSnapshot(c, snapshot, null);
}

export async function getConceptByPublicId(env: Env, publicId: string): Promise<Response> {
  const concept = await loadConcept(env, publicId);
  if (!concept) {
    return apiError(404, "concept_not_found", "No published concept has this public id.");
  }
  return json({ concept });
}
