import { renderAtlasPage, type AtlasData, type AtlasEdge, type AtlasNode } from "../lib/atlas";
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

async function focusConcept(env: Env, value: string): Promise<ConceptRow | null> {
  if (/^SAL-CON-[0-9]{6}$/i.test(value)) {
    return env.DB.prepare(
      `SELECT id, public_id, canonical_url, page_title, concept_class, lifecycle_state
       FROM concepts WHERE public_id = ? AND lifecycle_state = 'published'`
    )
      .bind(value.toUpperCase())
      .first<ConceptRow>();
  }

  return (
    (await env.DB.prepare(
      `SELECT c.id, c.public_id, c.canonical_url, c.page_title, c.concept_class, c.lifecycle_state
       FROM labels l
       JOIN concepts c ON c.id = l.concept_id
       WHERE l.status = 'approved' AND l.published_at IS NOT NULL
         AND c.lifecycle_state = 'published'
         AND (l.text = ? OR l.text LIKE ?)
       ORDER BY CASE WHEN l.text = ? THEN 0 ELSE 1 END,
                CASE l.lang WHEN 'ar' THEN 0 WHEN 'en' THEN 1 ELSE 2 END
       LIMIT 1`
    )
      .bind(value, `%${value}%`, value)
      .first<ConceptRow>()) ?? null
  );
}

async function busiestConcept(env: Env): Promise<ConceptRow | null> {
  return env.DB.prepare(
    `SELECT c.id, c.public_id, c.canonical_url, c.page_title, c.concept_class, c.lifecycle_state
     FROM concepts c
     LEFT JOIN relations r
       ON r.status = 'approved' AND (r.from_concept_id = c.id OR r.to_concept_id = c.id)
     WHERE c.lifecycle_state = 'published'
     GROUP BY c.id
     ORDER BY COUNT(r.id) DESC, c.public_id
     LIMIT 1`
  ).first<ConceptRow>();
}

async function edgesAround(
  env: Env,
  conceptId: number,
  relation: string,
  schemeId: number | null,
  limit: number
): Promise<EdgeRow[]> {
  const branchClause = `AND (? IS NULL OR EXISTS (
      SELECT 1 FROM concept_placements p
      JOIN knowledge_nodes n ON n.id = p.node_id AND n.deleted_at IS NULL
      WHERE p.concept_id = CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END
        AND n.scheme_id = ?
    ))`;

  const rows = await env.DB.prepare(
    `SELECT r.id, r.relation_type, r.from_concept_id, r.to_concept_id,
            f.public_id AS from_public_id, f.canonical_url AS from_url,
            t.public_id AS to_public_id, t.canonical_url AS to_url
     FROM relations r
     JOIN concepts f ON f.id = r.from_concept_id AND f.lifecycle_state = 'published'
     JOIN concepts t ON t.id = r.to_concept_id AND t.lifecycle_state = 'published'
     WHERE r.status = 'approved'
       AND (r.from_concept_id = ? OR r.to_concept_id = ?)
       AND (? IS NULL OR r.relation_type = ?)
       ${branchClause}
     ORDER BY r.relation_type, r.id
     LIMIT ?`
  )
    .bind(
      conceptId,
      conceptId,
      relation || null,
      relation || null,
      schemeId,
      conceptId,
      schemeId,
      limit
    )
    .all<EdgeRow>();
  return rows.results;
}

async function countNeighbors(
  env: Env,
  conceptId: number,
  relation: string,
  schemeId: number | null
): Promise<number> {
  const branchClause = `AND (? IS NULL OR EXISTS (
      SELECT 1 FROM concept_placements p
      JOIN knowledge_nodes n ON n.id = p.node_id AND n.deleted_at IS NULL
      WHERE p.concept_id = CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END
        AND n.scheme_id = ?
    ))`;

  const row = await env.DB.prepare(
    `SELECT COUNT(DISTINCT CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END) AS total
     FROM relations r
     JOIN concepts f ON f.id = r.from_concept_id AND f.lifecycle_state = 'published'
     JOIN concepts t ON t.id = r.to_concept_id AND t.lifecycle_state = 'published'
     WHERE r.status = 'approved'
       AND (r.from_concept_id = ? OR r.to_concept_id = ?)
       AND (? IS NULL OR r.relation_type = ?)
       ${branchClause}`
  )
    .bind(conceptId, conceptId, conceptId, relation || null, relation || null, schemeId, conceptId, schemeId)
    .first<{ total: number }>();
  return Number(row?.total ?? 0);
}

async function nodeDetails(
  env: Env,
  ids: number[],
  lang: string
): Promise<
  Map<
    number,
    { titles: Array<{ lang: string; text: string }>; definitions: Array<{ lang: string; text: string }> }
  >
> {
  const details = new Map<
    number,
    { titles: Array<{ lang: string; text: string }>; definitions: Array<{ lang: string; text: string }> }
  >();
  if (!ids.length) return details;
  const placeholders = ids.map(() => "?").join(", ");

  const labels = await env.DB.prepare(
    `SELECT concept_id, lang, text FROM labels
     WHERE concept_id IN (${placeholders})
       AND label_type = 'preferred'
       AND status = 'approved'
       AND published_at IS NOT NULL
     ORDER BY CASE lang WHEN ? THEN 0 WHEN 'ar' THEN 1 WHEN 'en' THEN 2 ELSE 3 END`
  )
    .bind(...ids, lang)
    .all<{ concept_id: number; lang: string; text: string }>();

  const statements = await env.DB.prepare(
    `SELECT concept_id, lang, text FROM statements
     WHERE concept_id IN (${placeholders})
       AND statement_type = 'definition'
       AND status = 'approved'
       AND published_at IS NOT NULL
       AND authorship_type <> 'ai_draft'
     ORDER BY CASE lang WHEN ? THEN 0 WHEN 'ar' THEN 1 WHEN 'en' THEN 2 ELSE 3 END`
  )
    .bind(...ids, lang)
    .all<{ concept_id: number; lang: string; text: string }>();

  for (const id of ids) details.set(id, { titles: [], definitions: [] });
  for (const row of labels.results) details.get(row.concept_id)?.titles.push({ lang: row.lang, text: row.text });
  for (const row of statements.results)
    details.get(row.concept_id)?.definitions.push({ lang: row.lang, text: row.text });
  return details;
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

  const typeRows = await env.DB.prepare(
    `SELECT code, label, vocabulary, color FROM relation_types WHERE is_active = 1`
  ).all<TypeRow>();
  const allTypes = typeRows.results.slice().sort((left, right) => {
    const a = TYPE_ORDER.indexOf(left.code);
    const b = TYPE_ORDER.indexOf(right.code);
    return (a === -1 ? 99 : a) - (b === -1 ? 99 : b) || left.code.localeCompare(right.code);
  });

  const schemes = await env.DB.prepare(
    `SELECT code, title FROM knowledge_schemes WHERE deleted_at IS NULL ORDER BY title`
  ).all<{ code: string; title: string }>();
  data.schemes = schemes.results;

  let schemeId: number | null = null;
  if (branchFilter) {
    const scheme = await env.DB.prepare(
      `SELECT id FROM knowledge_schemes WHERE code = ? AND deleted_at IS NULL`
    )
      .bind(branchFilter)
      .first<{ id: number }>();
    if (scheme) schemeId = scheme.id;
    else data.branch = "";
  }

  const focusValue = url.searchParams.get("focus")?.trim() ?? "";
  const focusRow = focusValue ? await focusConcept(env, focusValue) : await busiestConcept(env);
  if (!focusRow) return data;

  const resetUrl = atlasQuery({ focus: focusRow.public_id, relation: relationFilter, branch: data.branch, lang });
  data.resetUrl = resetUrl;

  const total = await countNeighbors(env, focusRow.id, relationFilter, schemeId);
  const baseEdges = await edgesAround(env, focusRow.id, relationFilter, schemeId, 200);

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

    const remaining = MAX_NODES - nodeMeta.size;
    const expansionEdges = await edgesAround(env, targetId, relationFilter, schemeId, 120);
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
  const placeholders = ids.map(() => "?").join(", ");
  const rows = await env.DB.prepare(
    `SELECT id, public_id, canonical_url, page_title, concept_class, lifecycle_state
     FROM concepts WHERE id IN (${placeholders}) AND lifecycle_state = 'published'`
  )
    .bind(...ids)
    .all<ConceptRow>();
  const rowById = new Map(rows.results.map((row) => [row.id, row]));

  const details = await nodeDetails(env, ids, lang);
  const degreeRows = await env.DB.prepare(
    `SELECT concept_id, COUNT(*) AS n FROM (
       SELECT from_concept_id AS concept_id FROM relations
       WHERE status = 'approved' AND from_concept_id IN (${placeholders})
       UNION ALL
       SELECT to_concept_id AS concept_id FROM relations
       WHERE status = 'approved' AND to_concept_id IN (${placeholders})
     ) GROUP BY concept_id`
  )
    .bind(...ids, ...ids)
    .all<{ concept_id: number; n: number }>();
  const degrees = new Map(degreeRows.results.map((row) => [row.concept_id, Number(row.n)]));

  const buildNode = (id: number, isFocus: boolean): AtlasNode | null => {
    const row = rowById.get(id);
    if (!row) return null;
    const detail = details.get(id);
    const title = detail?.titles[0];
    const definition = detail?.definitions[0];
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
      title: title?.text ?? row.page_title,
      title_lang: title?.lang ?? "ar",
      definition: definition?.text ?? null,
      definition_lang: definition?.lang ?? "ar",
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
  const legendTypes = allTypes.filter((type) => TYPE_ORDER.includes(type.code));
  for (const code of usedCodes) {
    if (!legendTypes.some((type) => type.code === code)) {
      const found = allTypes.find((type) => type.code === code);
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
