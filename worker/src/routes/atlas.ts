import { renderAtlasPage, type AtlasData, type AtlasEdge, type AtlasNode } from "../lib/atlas";
import { snap, conceptByPublicId, labelIn, definitionIn, anyDefinition } from "../lib/snapshot-read";
import type { Snapshot, SnapshotConcept } from "../lib/snapshot";
import { busyPage } from "./preview";
import { isLanguage, languageCookieHeader, siteLanguage } from "../lib/i18n";
import type { Env } from "../types";

const LANGS = new Set(["ar", "en", "fr"]);
export const MAX_NEIGHBORS = 24;
export const MAX_NODES = 60;
export const PER_EXPAND = 12;

interface ConceptRow {
  id: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
  concept_class: string;
  lifecycle_state: string;
}

interface EdgeRow {
  id: number;
  relation_type: string;
  from_concept_id: number;
  to_concept_id: number;
  from_public_id: string;
  from_url: string;
  to_public_id: string;
  to_url: string;
}

interface TypeRow {
  code: string;
  label: string;
  vocabulary: string;
  color: string | null;
}

const TYPE_ORDER = [
  "broader",
  "narrower",
  "related",
  "exact_match",
  "close_match",
  "part_of",
  "used_in",
  "supports",
  "precedes",
  "translation_of"
];

function atlasQuery(params: {
  focus: string;
  relation?: string;
  branch?: string;
  lang?: string;
  expand?: string[];
}): string {
  const query = new URLSearchParams();
  query.set("focus", params.focus);
  if (params.relation) query.set("relation", params.relation);
  if (params.branch) query.set("branch", params.branch);
  if (params.lang && params.lang !== "ar") query.set("lang", params.lang);
  for (const id of params.expand ?? []) query.append("expand", id);
  const value = query.toString();
  return `/atlas${value ? `?${value}` : ""}`;
}

function branchSchemeId(snapshot: Snapshot, branch: string): number | null {
  const full = snapshot.schemes_full?.find((s) => s.code === branch);
  if (full) return full.id;
  const idx = snapshot.schemes.findIndex((s) => s.code === branch);
  return idx >= 0 ? idx + 1 : null;
}

function inBranch(snapshot: Snapshot, conceptPublicId: string, schemeId: number | null): boolean {
  if (schemeId === null) return true;
  const cid = conceptByPublicId(snapshot, conceptPublicId)?.id;
  if (cid === undefined) return false;
  return snapshot.placements.some((p) => p.concept_id === cid && p.scheme_id === schemeId);
}

function edgesAroundSnap(snapshot: Snapshot, focus: SnapshotConcept, relation: string, schemeId: number | null, limit: number): EdgeRow[] {
  const out: EdgeRow[] = [];
  for (const e of snapshot.relations) {
    if (e.from_id !== focus.public_id && e.to_id !== focus.public_id) continue;
    if (relation && e.type !== relation) continue;
    const otherId = e.from_id === focus.public_id ? e.to_id : e.from_id;
    if (!inBranch(snapshot, otherId, schemeId)) continue;
    const from = conceptByPublicId(snapshot, e.from_id);
    const to = conceptByPublicId(snapshot, e.to_id);
    if (!from || !to) continue;
    out.push({
      id: out.length + 1,
      relation_type: e.type,
      from_concept_id: from.id,
      to_concept_id: to.id,
      from_public_id: e.from_id,
      from_url: from.canonical_url,
      to_public_id: e.to_id,
      to_url: to.canonical_url,
    });
    if (out.length >= limit) break;
  }
  out.sort((a, b) => a.relation_type.localeCompare(b.relation_type) || a.id - b.id);
  return out;
}

export async function loadAtlas(env: Env, url: URL): Promise<AtlasData> {
  const langParam = url.searchParams.get("lang");
  const lang = langParam && LANGS.has(langParam) ? langParam : "ar";
  const relationFilter = url.searchParams.get("relation")?.trim() ?? "";
  const branchFilter = url.searchParams.get("branch")?.trim() ?? "";

  const requestedLimit = Number(url.searchParams.get("limit") ?? MAX_NEIGHBORS);
  const baseLimit =
    Number.isFinite(requestedLimit) && requestedLimit > 0
      ? Math.min(Math.floor(requestedLimit), MAX_NEIGHBORS)
      : MAX_NEIGHBORS;

  const data: AtlasData = {
    focus: null,
    nodes: [],
    edges: [],
    types: [],
    schemes: [],
    relation: relationFilter,
    branch: branchFilter,
    lang,
    shown: 0,
    total: 0,
    limit: baseLimit,
    maxNodes: MAX_NODES,
    perExpand: PER_EXPAND,
    expanded: [],
    expandTruncated: false,
    limitReached: false,
    expandedUrl: atlasQuery({
      focus: url.searchParams.get("focus") ?? "",
      relation: relationFilter,
      branch: branchFilter,
      lang
    }),
    resetUrl: "/atlas"
  };

  const snapshot = await snap(env);
  if (!snapshot) return data;

  const allTypes: TypeRow[] = snapshot.relation_types.map((r) => ({ code: r.code, label: r.label, vocabulary: r.vocabulary, color: r.color }));
  const sortedTypes = allTypes.slice().sort((left, right) => {
    const a = TYPE_ORDER.indexOf(left.code);
    const b = TYPE_ORDER.indexOf(right.code);
    return (a === -1 ? 99 : a) - (b === -1 ? 99 : b) || left.code.localeCompare(right.code);
  });

  data.schemes = snapshot.schemes.map((s) => ({ code: s.code, title: s.title }));

  let schemeId: number | null = null;
  if (branchFilter) {
    schemeId = branchSchemeId(snapshot, branchFilter);
    if (schemeId === null) data.branch = "";
  }

  const focusValue = url.searchParams.get("focus")?.trim() ?? "";
  let focusConcept: SnapshotConcept | null = null;
  if (focusValue) {
    if (/^SAL-CON-[0-9]{6}$/i.test(focusValue)) {
      focusConcept = conceptByPublicId(snapshot, focusValue.toUpperCase());
    } else {
      let best: { c: SnapshotConcept; exact: boolean; langOrder: number } | null = null;
      for (const c of snapshot.concepts) {
        for (const l of c.labels) {
          if (l.type !== "preferred") continue;
          const exact = l.text === focusValue;
          const hit = exact || l.text.includes(focusValue);
          if (!hit) continue;
          const order = l.lang === "ar" ? 0 : l.lang === "en" ? 1 : 2;
          if (!best || (exact && !best.exact) || (exact === best.exact && order < best.langOrder)) {
            best = { c, exact, langOrder: order };
          }
        }
      }
      focusConcept = best?.c ?? null;
    }
  }
  if (!focusConcept) {
    let bestCount = -1;
    for (const c of snapshot.concepts) {
      const n = c.relations.length;
      if (n > bestCount || (n === bestCount && focusConcept && c.public_id < focusConcept.public_id)) {
        bestCount = n;
        focusConcept = c;
      }
    }
  }
  if (!focusConcept) return data;
  const focusRow: ConceptRow = {
    id: focusConcept.id,
    public_id: focusConcept.public_id,
    canonical_url: focusConcept.canonical_url,
    page_title: focusConcept.page_title,
    concept_class: focusConcept.concept_class ?? "",
    lifecycle_state: "published",
  };

  const resetUrl = atlasQuery({ focus: focusRow.public_id, relation: relationFilter, branch: data.branch, lang });
  data.resetUrl = resetUrl;

  const baseEdgesAll = edgesAroundSnap(snapshot, focusConcept, relationFilter, schemeId, 100000);
  const neighbourIds = new Set(baseEdgesAll.map((e) => (e.from_concept_id === focusRow.id ? e.to_concept_id : e.from_concept_id)));
  const total = neighbourIds.size;
  const baseEdges = baseEdgesAll.slice(0, 200);

  const nodeMeta = new Map<number, { depth: number; parent: number | null }>();
  nodeMeta.set(focusRow.id, { depth: 0, parent: null });
  const edgesById = new Map<number, EdgeRow>();

  for (const edge of baseEdges) {
    const other = edge.from_concept_id === focusRow.id ? edge.to_concept_id : edge.from_concept_id;
    if (other === focusRow.id) continue;
    if (!nodeMeta.has(other)) {
      if (nodeMeta.size - 1 >= baseLimit) continue;
      nodeMeta.set(other, { depth: 1, parent: focusRow.id });
    }
    edgesById.set(edge.id, edge);
  }

  const publicById = new Map<number, string>();
  for (const edge of baseEdges) {
    publicById.set(edge.from_concept_id, edge.from_public_id);
    publicById.set(edge.to_concept_id, edge.to_public_id);
  }

  const requestedExpands = [...new Set(url.searchParams.getAll("expand").map((id) => id.trim()))];
  const expandedIds: number[] = [];
  const expandedPublic: string[] = [];

  for (const requested of requestedExpands) {
    let targetId: number | null = null;
    for (const [id, publicId] of publicById) {
      if (publicId === requested) {
        targetId = id;
        break;
      }
    }
    if (!targetId || targetId === focusRow.id) continue;
    if (!nodeMeta.has(targetId)) continue;
    if (expandedIds.includes(targetId)) continue;
    if (nodeMeta.size >= MAX_NODES) {
      data.limitReached = true;
      break;
    }

    const targetConcept = conceptByPublicId(snapshot, requested);
    if (!targetConcept) continue;
    const remaining = MAX_NODES - nodeMeta.size;
    const expansionEdges = edgesAroundSnap(snapshot, targetConcept, relationFilter, schemeId, 120);
    expandedIds.push(targetId);
    expandedPublic.push(requested);
    let added = 0;

    for (const edge of expansionEdges) {
      const other: number = edge.from_concept_id === targetId ? edge.to_concept_id : edge.from_concept_id;
      if (other === targetId) continue;
      edgesById.set(edge.id, edge);
      publicById.set(edge.from_concept_id, edge.from_public_id);
      publicById.set(edge.to_concept_id, edge.to_public_id);
      if (nodeMeta.has(other)) continue;
      if (added >= PER_EXPAND || added >= remaining) {
        data.expandTruncated = true;
        if (added >= remaining) data.limitReached = true;
        break;
      }
      nodeMeta.set(other, { depth: 2, parent: targetId });
      added += 1;
    }
  }

  data.expanded = expandedPublic;

  const ids = [...nodeMeta.keys()];
  const rowById = new Map<number, ConceptRow>();
  for (const id of ids) {
    const c = snapshot.concepts.find((x) => x.id === id);
    if (!c) continue;
    rowById.set(id, {
      id: c.id,
      public_id: c.public_id,
      canonical_url: c.canonical_url,
      page_title: c.page_title,
      concept_class: c.concept_class ?? "",
      lifecycle_state: "published",
    });
  }

  const degrees = new Map<number, number>();
  for (const id of ids) {
    const c = snapshot.concepts.find((x) => x.id === id);
    degrees.set(id, c?.relations.length ?? 0);
  }

  const buildNode = (id: number, isFocus: boolean): AtlasNode | null => {
    const row = rowById.get(id);
    if (!row) return null;
    const c = snapshot.concepts.find((x) => x.id === id);
    const titleText = c ? (labelIn(c, lang) || labelIn(c, "ar") || labelIn(c, "en") || row.page_title) : row.page_title;
    const titleLang = c && labelIn(c, lang) ? lang : (c && labelIn(c, "ar") ? "ar" : "ar");
    const defText = c ? (definitionIn(c, lang) || definitionIn(c, "ar") || anyDefinition(c) || null) : null;
    const defLang = c && definitionIn(c, lang) ? lang : "ar";
    const meta = nodeMeta.get(id) ?? { depth: 0, parent: null };
    const isExpanded = expandedIds.includes(id);
    const expandUrl =
      isFocus || isExpanded
        ? null
        : atlasQuery({
            focus: focusRow.public_id,
            relation: relationFilter,
            branch: data.branch,
            lang,
            expand: [...expandedPublic, row.public_id]
          });
    return {
      public_id: row.public_id,
      canonical_url: row.canonical_url,
      title: titleText,
      title_lang: titleLang,
      definition: defText,
      definition_lang: defLang,
      state: row.lifecycle_state,
      degree: degrees.get(id) ?? 0,
      is_focus: isFocus,
      depth: meta.depth,
      parent: meta.parent === null ? null : publicById.get(meta.parent) ?? null,
      expanded: isExpanded,
      expand_url: expandUrl
    };
  };

  const focusNode = buildNode(focusRow.id, true);
  if (!focusNode) return data;
  data.focus = focusNode;
  data.nodes = [focusNode];
  for (const id of ids) {
    if (id === focusRow.id) continue;
    const node = buildNode(id, false);
    if (node) data.nodes.push(node);
  }

  const visibleIds = new Set(data.nodes.map((node) => node.public_id));
  const titleById = new Map(data.nodes.map((node) => [node.public_id, node.title]));
  data.edges = [...edgesById.values()]
    .filter((edge) => visibleIds.has(edge.from_public_id) && visibleIds.has(edge.to_public_id))
    .map<AtlasEdge>((edge) => ({
      id: edge.id,
      type: edge.relation_type,
      from: edge.from_public_id,
      to: edge.to_public_id,
      from_title: titleById.get(edge.from_public_id) ?? edge.from_public_id,
      to_title: titleById.get(edge.to_public_id) ?? edge.to_public_id
    }));

  const usedCodes = [...new Set(data.edges.map((edge) => edge.type))];
  const legendTypes = sortedTypes.filter((type) => TYPE_ORDER.includes(type.code));
  for (const code of usedCodes) {
    if (!legendTypes.some((type) => type.code === code)) {
      const found = sortedTypes.find((type) => type.code === code);
      legendTypes.push(found ?? { code, label: code, vocabulary: "custom", color: null });
    }
  }
  data.types = legendTypes.map((type) => ({
    code: type.code,
    label: type.label,
    count: data.edges.filter((edge) => edge.type === type.code).length,
    color: type.color ?? "",
    dash: "",
    glyph: "",
    fixed: TYPE_ORDER.includes(type.code)
  }));

  data.shown = data.nodes.length - 1;
  data.total = Math.max(total, data.shown);
  data.expandedUrl = url.pathname + url.search;
  return data;
}

export async function atlasPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const hasSnapshot = (await snap(env)) !== null;
  if (!hasSnapshot) {
    const busy = busyPage(lang, request.headers.get("cookie") ? "light" : "light");
    return request.method === "HEAD" ? new Response(null, busy) : busy;
  }
  const data = await loadAtlas(env, url);
  const headers: Record<string, string> = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "public, max-age=60",
    vary: "Cookie"
  };
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);
  const response = new Response(renderAtlasPage(data, url.origin, lang), {
    status: 200,
    headers
  });
  return request.method === "HEAD" ? new Response(null, response) : response;
}
